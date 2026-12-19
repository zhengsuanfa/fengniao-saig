import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  rename,
  unlink,
} from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { Fault } from "./saig.js";
import { requestFor, plain } from "./business.js";
import { validSnapshot } from "./snapshot.js";
const validCalibration = (c) =>
  c && typeof c === "object" && !Array.isArray(c) && JSON.stringify(c).length < 2000
    ? c
    : undefined;

const localFolder = fileURLToPath(
  new URL("../.fengniao-history/", import.meta.url),
);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const isId = (id) =>
  typeof id === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
async function atomic(path, obj) {
  const tmp = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(tmp, JSON.stringify(obj), {
      mode: 0o600,
      flag: "wx",
      flush: true,
    });
    await rename(tmp, path);
  } finally {
    await unlink(tmp).catch(() => {});
  }
}
async function thumbnail(uri) {
  if (!uri) return "";
  const data = await sharp(Buffer.from(uri.split(",")[1], "base64"), {
    limitInputPixels: 32000000,
  })
    .resize(370, 225, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 72 })
    .toBuffer();
  return "data:image/jpeg;base64," + data.toString("base64");
}

// A local-only archive. Each generation is immutable apart from status and trash.
export function createArchive(root = localFolder) {
  const active = new Set();
  const dir = (id) => join(root, id);
  const file = (id, part) => join(dir(id), part + ".json");
  const read = async (id, part) =>
    JSON.parse(await readFile(file(id, part), "utf8"));
  async function info(id) {
    const row = await read(id, "summary");
    if (row.status === "pending" && !active.has(id)) {
      // A process may have stopped between flushing the result and its summary.
      const { image, width, height } = await read(id, "data");
      row.status = image ? "ready" : "interrupted";
      if (image)
        Object.assign(row, {
          width,
          height,
          hash: hash(image),
          thumb: await thumbnail(image).catch(() => ""),
        });
    }
    return row;
  }
  async function begin(body, cfg, restoredAt, imported = false) {
    const input = plain(body.input, 2000, true);
    if (!Array.isArray(body.images) || !body.images.length)
      throw new Fault(400, "BAD_REFERENCE", "请上传场地照片。");
    requestFor({ input, images: body.images }, cfg);
    const id = randomUUID();
    const row = {
      id,
      createdAt: restoredAt || Date.now(),
      input,
      name: plain(body.projectName, 150) || "现场效果图",
      model: cfg.imageModel,
      source: imported ? "import" : body.source === "home" ? "home" : "scene",
      status: restoredAt ? "recovered" : "pending",
      hasFloor: !!body.images[1],
    };
    const detail = { photo: body.images[0], floor: body.images[1] || "" };
    if ((body.source === "home" || imported) && body.brief)
      row.brief = plain(body.brief, 2000);
    if (restoredAt) row.thumb = await thumbnail(detail.photo).catch(() => "");
    await mkdir(root, { mode: 0o700, recursive: true });
    await mkdir(dir(id), { mode: 0o700 });
    await atomic(file(id, "data"), detail);
    if (!restoredAt) active.add(id);
    try {
      await atomic(file(id, "summary"), row);
    } catch (e) {
      active.delete(id);
      throw e;
    }
    return {
      id,
      async finish(out) {
        try {
          if (out) {
            const { image, width, height } = out;
            const project = validSnapshot(out.project);
            const calibration = validCalibration(out.calibration);
            await atomic(file(id, "data"), {
              ...detail,
              image,
              width,
              height,
              ...(project ? { project } : {}),
              ...(calibration ? { calibration } : {}),
            });
            Object.assign(row, {
              restorable: !!project,
              status: "ready",
              hash: hash(image),
              width,
              height,
              thumb: await thumbnail(image).catch(() => ""),
            });
          } else row.status = "failed";
          await atomic(file(id, "summary"), row);
        } finally {
          active.delete(id);
        }
      },
    };
  }
  async function importImage(body) {
    const { image, model } = body;
    if (
      typeof image !== "string" ||
      image.length > 4000032 ||
      !/^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image) ||
      typeof model !== "string" ||
      !/^[a-zA-Z0-9._-]{1,100}$/.test(model)
    )
      throw new Fault(400, "IMPORT", "需要含有蜂鸟生成效果图的项目文件。");
    let meta;
    try {
      meta = await sharp(Buffer.from(image.split(",")[1], "base64"), {
        limitInputPixels: 32000000,
      }).metadata();
      if (!["jpeg","webp"].includes(meta.format) || !meta.width || !meta.height) throw Error();
    } catch {
      throw new Fault(400, "IMPORT", "无法读取项目内的效果图。");
    }
    const fingerprint = hash(image);
    const existing = (await handle({ action: "list" })).rows.find(
      (r) => r.hash === fingerprint,
    );
    if (existing)
      return { id: existing.id, exists: true, trashed: !!existing.trashed };
    const record = await begin(
      body,
      { imageModel: model, format: "text" },
      undefined,
      true,
    );
    await record.finish({
      image,
      width: meta.width,
      height: meta.height,
      project: body.project,
      calibration: body.calibration,
    });
    return { id: record.id };
  }
  async function handle(body) {
    const { action, id } = body;
    if (action === "import") return importImage(body);
    if (action === "list") {
      const ids = (
        await readdir(root).catch((e) => {
          if (e.code === "ENOENT") return [];
          throw e;
        })
      ).filter(isId);
      const rows = [];
      let unreadable = 0;
      for (const key of ids) {
        try {
          rows.push(await info(key));
        } catch {
          unreadable++;
        }
      }
      return { rows, unreadable };
    }
    if (!isId(id)) throw new Fault(400, "BAD_ID", "记录编号有误。");
    const row = await info(id);
    if (action === "get") {
      const data = await read(id, "data");
      const project = validSnapshot(data.project);
      return { ...row, ...data, project: project || undefined, calibration: validCalibration(data.calibration) };
    }
    if (["trash", "restore"].includes(action) && row.status !== "pending") {
      row.trashed = action === "trash";
      await atomic(file(id, "summary"), row);
      return { ok: true };
    }
    throw new Fault(400, "BAD_ACTION", "该记录暂时无法更改。");
  }
  return { begin, handle };
}
