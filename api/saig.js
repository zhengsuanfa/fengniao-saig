import { intake } from "../server/intake.js";
import { inspectSite } from "../server/inspectionVision.js";
import { timingSafeEqual, createHash } from "node:crypto";
import { config } from "../server/config.js";
import { Fault, createService, classify } from "../server/saig.js";
import { requestFor, parseProposal } from "../server/business.js";
import { renderScene } from "../server/render.js";
import { writeProposalText } from "../server/proposal.js";
const MAX = 4 * 1024 * 1024;
const digest = (v) => createHash("sha256").update(v).digest();
async function bodyOf(req, max = MAX) {
  const limit = () => {
    throw new Fault(413, "SIZE", "请求过大，请缩小图片。");
  };
  if (Number(req.headers["content-length"]) > max) limit();
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || ""))
    throw new Fault(415, "JSON", "只接受 JSON。");
  try {
    let raw = req.body;
    if (raw === undefined) {
      const chunks = [];
      let size = 0;
      for await (const c of req) {
        size += c.length;
        if (size > max) limit();
        chunks.push(c);
      }
      raw = Buffer.concat(chunks);
    }
    if (Buffer.isBuffer(raw)) raw = raw.toString("utf8");
    if (typeof raw !== "string") raw = JSON.stringify(raw);
    if (Buffer.byteLength(raw) > max) limit();
    return JSON.parse(raw);
  } catch (e) {
    if (e instanceof Fault) throw e;
    throw new Fault(400, "JSON", "请求格式错误。");
  }
}
export function makeHandler(
  read = config,
  serviceFactory = createService,
  localArchive = null,
  render = renderScene,
) {
  let state;
  return async function handler(req, res) {
    const send = (status, data) => {
      if (res.writableEnded || res.destroyed) return;
      res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
      res.end(JSON.stringify(data));
    };
    const abort = new AbortController();
    res.once("close", () => {
      if (!res.writableEnded) abort.abort();
    });
    try {
      if (!state) {
        try {
          const cfg = read();
          state = { cfg, service: serviceFactory(cfg) };
        } catch {
          throw new Fault(
            503,
            "CONFIG",
            "服务端 AI 配置不完整，请检查部署环境。",
          );
        }
      }
      const { cfg, service } = state;
      const history = cfg.token ? null : localArchive;
      const host = req.headers.host || "";
      const origin = req.headers.origin;
      if (origin && origin !== "https://" + host && origin !== "http://" + host)
        throw new Fault(403, "ORIGIN", "请从工作台同一站点请求。");
      if (!cfg.token && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host))
        throw new Fault(403, "PRIVATE", "远程访问需要配置团队访问码。");
      if (req.method === "GET")
        return send(200, {
          ready: true,
          history: history ? "disk" : "browser",
          model: cfg.model,
          protected: !!cfg.token,
          timeout: cfg.timeout,
          imageModel: cfg.imageModel,
          imageMode: cfg.imageMode,
          preserveVenue:true,
          renderTimeout: cfg.renderTimeout,
        });
      if (req.method !== "POST")
        throw new Fault(405, "METHOD", "请使用 POST。");
      if (
        cfg.token &&
        !timingSafeEqual(
          digest(req.headers["x-team-access"] || ""),
          digest(cfg.token),
        )
      )
        throw new Fault(
          401,
          "TEAM_ACCESS",
          "请核对蜂鸟团队访问码。不要输入 SAIG 密钥。",
        );
      const importing = history && req.headers["x-history-import"] === "1";
      const body = await bodyOf(req, importing ? 2 * MAX : MAX);
      if (importing && (body?.task !== "history" || body.action !== "import"))
        throw new Fault(400, "IMPORT", "仅可导入项目成图。");
      if (body?.task === "inspection")
        return send(200,await inspectSite(body,cfg,service,abort.signal));
      if (body?.task === "proposal")
        return send(200, await writeProposalText(body, cfg, service, abort.signal));
      if (body?.task === "intake")
        return send(200, await intake(body, cfg, service, abort.signal));
      if (body?.task === "history") {
        if (!history)
          throw new Fault(404, "NO_ARCHIVE", "当前服务只支持本浏览器历史。");
        try {
          return send(200, await history.handle(body));
        } catch (e) {
          if (e instanceof Fault) throw e;
          throw new Fault(
            500,
            "ARCHIVE",
            "无法读取本机历史，请检查存储目录和权限。",
          );
        }
      }
      if (body?.task === "render") {
        let record;
        if (history) {
          try {
            record = await history.begin(body, cfg);
          } catch (e) {
            if (e instanceof Fault) throw e;
            throw new Fault(
              507,
              "DISK",
              "无法保存出图记录，已暂停生成。请检查本机可用空间及写入权限。",
            );
          }
        }
        // A local job survives tab changes, reloads and closed connections.
        let result;
        try {
          result = await render(
            body,
            cfg,
            service,
            record ? undefined : abort.signal,
          );
        } catch (e) {
          if (record) await record.finish(null).catch(() => {});
          throw e;
        }
        if (record) {
          result.archiveId = record.id;
          result.archived = await record.finish(result).then(
            () => true,
            () => false,
          );
        }
        return send(200, result);
      }
      const args = requestFor(body, cfg);
      const raw = await service.chat({ ...args, signal: abort.signal });
      return send(
        200,
        body.task === "plan"
          ? { model: cfg.model, proposal: parseProposal(raw) }
          : { model: cfg.model, content: raw },
      );
    } catch (e) {
      const v = classify(e);
      return send(v.status, { error: { code: v.code, message: v.message } });
    }
  };
}
export default makeHandler();
