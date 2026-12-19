import { snapshotOf } from "./projectSnapshot.js";
// Store only scene inputs and results. Never persist request headers or access codes.
let database;
function openStore() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open("fengniao-scenes", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("rows", { keyPath: "id" });
        request.result.createObjectStore("files", { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error("历史库正忙"));
    }).catch((e) => {
      database = null;
      throw e;
    });
  return database;
}
async function run(write, operation) {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      ["rows", "files"],
      write ? "readwrite" : "readonly",
    );
    tx.onabort = tx.onerror = () => reject(tx.error);
    const req = operation(tx.objectStore("rows"), tx.objectStore("files"));
    tx.oncomplete = () => resolve(req?.result);
  });
}
async function thumb(image) {
  const img = new Image();
  img.src = image;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = Math.max(1, Math.round((320 * img.height) / img.width));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.76);
}
export async function remember(
  out,
  { input, images, projectName, source, brief },
) {
  let saved = "已存入本机历史";
  if (!out.archived) {
    try {
      const id = out.archiveId || crypto.randomUUID();
      const row = {
        id,
        input,
        brief,
        name: projectName,
        source,
        createdAt: Date.now(),
        status: "ready",
        model: out.model,
        width: out.width,
        height: out.height,
        hasFloor: !!images[1],
        restorable: !!out.project,
        thumb: await thumb(out.image).catch(() => ""),
      };
      await run(true, (rows, files) => {
        rows.put(row);
        files.put({
          id,
          image: out.image,
          photo: images[0],
          floor: images[1] || "",
          ...(out.project ? { project: out.project } : {}),
          ...(out.calibration ? { calibration: out.calibration } : {}),
        });
      });
      saved = "已存入本浏览器历史";
    } catch {
      saved = "未能自动保存，请立即下载图片";
    }
  }
  window.dispatchEvent(new Event("fn-history"));
  return saved;
}
async function disk(action, id, extra = {}) {
  const res = await fetch("/api/saig", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(action === "import" ? { "X-History-Import": "1" } : {}),
    },
    body: JSON.stringify({ task: "history", action, id, ...extra }),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw Error(data?.error?.message || "本机历史暂时不可用");
  return data;
}
export async function listHistory(local) {
  const [a, b] = await Promise.allSettled([
    local ? disk("list") : Promise.resolve({ rows: [] }),
    run(false, (rows) => rows.getAll()),
  ]);
  const items = new Map();
  for (const r of a.value?.rows || []) items.set(r.id, { ...r, local: true });
  for (const r of b.value || []) items.set(r.id, { ...r, local: false });
  return {
    records: [...items.values()].sort((x, y) => y.createdAt - x.createdAt),
    warning: [
      a.status === "rejected" ? "本机记录读取失败，请检查服务后刷新。" : "",
      a.value?.unreadable ? "有记录暂时无法读取，请检查本机存储。" : "",
      b.status === "rejected" ? "浏览器存储不可用。" : "",
    ]
      .filter(Boolean)
      .join(" "),
  };
}
export async function getHistory(row) {
  const files = row.local
    ? await disk("get", row.id)
    : await run(false, (_, files) => files.get(row.id));
  if (!files) throw Error("没有找到图片，请刷新历史。");
  return { ...row, ...files };
}
export async function trashHistory(row) {
  if (row.local) return disk(row.trashed ? "restore" : "trash", row.id);
  const { local, ...data } = row;
  return run(true, (rows) => rows.put({ ...data, trashed: !row.trashed }));
}

export function exportScene({
  photo,
  floor,
  image,
  input,
  name,
  brief,
  model,
  createdAt,
  project,
  calibration,
}) {
  const data = {
    format: "fengniao-image-v1",
    project,
    calibration,
    name,
    renderedBy: model,
    renderBrief: input,
    brief,
    photo,
    base: floor,
    custom: image,
    createdAt,
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download =
    "蜂鸟出图记录-" + name.slice(0, 42) + "-" + createdAt + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
// Only extract image-related fields from an older project. Never
// upload the whole project (which can contain pricing and private notes).
export async function importScene(file, local, resize) {
  if (file.size > 45000000)
    throw Error("项目文件过大。请使用蜂鸟导出的 JSON 文件。");
  const data = JSON.parse(await file.text());
  const {
    custom: image,
    renderedBy: model,
    renderBrief,
    brief,
    photo,
    base,
  } = data || {};
  if (
    (data?.format !== "fengniao-image-v1" &&
      !["A", "B", "C"].includes(data?.key)) ||
    typeof image !== "string" ||
    !/^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image) ||
    image.length > 4000032 ||
    typeof model !== "string" ||
    !/^[A-Za-z0-9._-]{1,100}$/.test(model) ||
    !photo
  )
    throw Error(
      "项目中没有已采用的蜂鸟 AI 效果图，请选择包含成图的项目 JSON。",
    );
  const decoded = new Image();
  decoded.src = image;
  await decoded.decode();
  const images = await Promise.all(
    [photo, base].filter(Boolean).map(async (src) => {
      if (
        typeof src !== "string" ||
        !/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/]+=*$/.test(src)
      )
        throw Error("项目中的参考图无效。");
      return src.length > 2000000 ? resize(src) : src;
    }),
  );
  const input = String(renderBrief || brief || "早期项目未记录需求").slice(
    0,
    2000,
  );
  const originalBrief =
    typeof brief === "string" && brief !== input
      ? brief.slice(0, 2000)
      : undefined;
  const projectName = String(data.name || "已导入项目").slice(0, 150);
  // 备份文件自带快照；完整项目文件（A/B/C）本身就是项目，直接取它的参数。
  const project =
    data.format === "fengniao-image-v1"
      ? data.project
      : snapshotOf({ ...data, name: projectName });
  const calibration = data.calibration;
  if (local) {
    const out = await disk("import", undefined, {
      input,
      projectName,
      model,
      image,
      images,
      brief: originalBrief,
      project,
      calibration,
    });
    window.dispatchEvent(new Event("fn-history"));
    return {
      trashed: out.trashed,
      message: out.exists
        ? out.trashed
          ? "相同图片已在回收站，可点开恢复。"
          : "这张图已在历史中，无需重复导入。"
        : "已导入本机历史。",
    };
  }
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(image),
  );
  const archiveId =
    "import-" +
    Array.from(new Uint8Array(bytes), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
  const existing = await run(false, (rows) => rows.get(archiveId));
  if (existing)
    return {
      trashed: existing.trashed,
      message: existing.trashed ? "这张图已在回收站。" : "这张图已经导入。",
    };
  const message = await remember(
    {
      archiveId,
      image,
      model,
      width: decoded.naturalWidth,
      height: decoded.naturalHeight,
      project,
      calibration,
    },
    { images, input, brief: originalBrief, projectName, source: "import" },
  );
  if (message.startsWith("未能"))
    throw Error("浏览器存储不可用，导入失败，请保留原文件。");
  return { message };
}
