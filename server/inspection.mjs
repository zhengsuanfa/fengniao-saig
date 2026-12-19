import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";
import sharp from "sharp";

const page = readFileSync(new URL("./phone.html", import.meta.url));
const secret = () => randomBytes(24).toString("base64url");
const fail = (code, message) => {
  throw Object.assign(new Error(message), { status: code });
};
const text = (v, n) =>
  typeof v === "string" && v.trim() && v.length <= n
    ? v
    : fail(400, "请检查项目名、点位和班组信息");
function address() {
  const hosts = Object.entries(networkInterfaces())
    .filter(
      ([k]) =>
        !/^(utun|tun|tap|vpn|docker|veth|vmnet|tailscale|wg|br-)/i.test(k),
    )
    .flatMap(([k, ips]) =>
      ips
        .filter(
          (i) =>
            i.family === "IPv4" &&
            !i.internal &&
            /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
        )
        .map((i) => ({ ip: i.address, wifi: /^(en0|wl|wi-?fi)/i.test(k) })),
    );
  return (hosts.find((h) => h.wifi) || hosts[0])?.ip;
}
function send(res, data, code = 200) {
  res.writeHead(code, {
    "Content-Type": "application/json;charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(data));
}
function safe(handler) {
  return (req, res) =>
    handler(req, res).catch((e) => {
      if (res.headersSent || res.destroyed) return;
      const code = e.status || 500;
      send(
        res,
        { error: e.status ? e.message : "接收服务异常，请关闭后重新扫码" },
        code,
      );
    });
}
async function body(req, limit) {
  if (
    req.method !== "POST" ||
    !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "")
  )
    fail(405, "仅支持 JSON 请求");
  if (Number(req.headers["content-length"]) > limit)
    fail(413, "数据过大，请换一张照片");
  const chunks = [];
  let length = 0;
  for await (const part of req) {
    length += part.length;
    if (length > limit) fail(413, "数据过大，请重拍");
    chunks.push(part);
  }
  try {
    const obj = JSON.parse(Buffer.concat(chunks).toString());
    if (obj && typeof obj === "object" && !Array.isArray(obj)) return obj;
  } catch {}
  fail(400, "上传内容不完整");
}
async function sanitize(photo) {
  if (typeof photo !== "string" || !photo.startsWith("data:image/jpeg;base64,"))
    fail(400, "请选择现场照片");
  try {
    const image = sharp(Buffer.from(photo.slice(23), "base64"), {
      limitInputPixels: 5000000,
      failOn: "error",
    });
    const { format, width, height } = await image.metadata();
    if (format !== "jpeg" || Math.min(width, height) < 32) throw Error();
    const bin = await image
      .rotate()
      .resize(1440, 1440, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer();
    return "data:image/jpeg;base64," + bin.toString("base64");
  } catch {
    fail(400, "照片损坏或尺寸不合适，请重拍");
  }
}
// The phone only sees this session's point list and its own receipt, never a read route for photos.
function receiver(s) {
  return safe(async (req, res) => {
    if (
      req.headers.host !== s.host ||
      (req.headers.origin && req.headers.origin !== "http://" + s.host)
    )
      fail(403, "无效的扫码地址");
    if (!s.live()) fail(410, "二维码已过期，请重新扫码");
    if (req.method === "GET" && req.url === "/checkin") {
      res.writeHead(200, {
        "Content-Type": "text/html;charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy":
          "default-src 'none'; connect-src 'self'; img-src blob: data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      });
      return res.end(page);
    }
    if (req.headers["x-fn-code"] !== s.code)
      fail(403, "请使用工作台最新的二维码");
    if (!["/points", "/upload", "/status"].includes(req.url))
      fail(404, "无此接口");
    const upload = req.url === "/upload";
    if (upload && s.busy >= 2) fail(429, "其他照片正在上传，请稍后重试");
    if (upload) s.busy++;
    try {
      const v = await body(req, upload ? 4 * 1024 * 1024 : 512);
      if (req.url === "/points")
        return send(res, {
          name: s.name,
          points: s.points,
          expires: s.expires,
          sample: s.sample,
          ai: s.ai,
        });
      const ticket = v.ticket;
      if (typeof ticket !== "string" || !/^[a-f0-9]{32}$/.test(ticket))
        fail(400, "上传编号无效");
      const previous = s.receipts.get(ticket);
      if (previous) return send(res, previous);
      if (!upload) fail(404, "未收到这张照片");
      if (!s.points.some((p) => p.id === v.id))
        fail(400, "此点位不在当前清单中");
      const user = text(v.user || "未填写", 32);
      const photo = await sanitize(v.photo);
      if (!s.live()) fail(410, "工作台已停止接收");
      if (s.receipts.has(ticket)) return send(res, s.receipts.get(ticket));
      if (s.queue.length >= 10 || s.receipts.size >= 500)
        fail(429, "工作台待接收照片较多，请稍后重试或重新开码");
      const receipt = { id: v.id, state: "queued" };
      s.queue.push({ ticket, id: v.id, user, photo });
      s.receipts.set(ticket, receipt);
      send(res, receipt, 202);
    } finally {
      if (upload) s.busy--;
    }
  });
}
export function createInspection({
  resolveAddress = address,
  encodeQR = (url) =>
    QRCode.toDataURL(url, {
      margin: 4,
      width: 328,
      errorCorrectionLevel: "M",
    }),
  ttl = 30 * 60 * 1000,
  idle = 120000,
} = {}) {
  const sessions = new Map();
  function close(s) {
    sessions.delete(s.owner);
    clearInterval(s.timer);
    s.queue.length = 0;
    s.receipts.clear();
    s.server.close();
    s.server.closeAllConnections();
  }
  return safe(async (req, res) => {
    if (
      !/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host) ||
      req.headers.origin !== "http://" + req.headers.host ||
      req.headers["x-fn-inspection"] !== "1"
    )
      fail(403, "仅限本机工作台");
    const action = req.url.split("/").pop();
    const v = await body(req, action === "start" ? 512 * 1024 : 512);
    // Project-private files. Never serve a caller-supplied path or expose these from the phone receiver.
    if (action === "examples") {
      if (v.sample !== true) fail(403, "实拍样例仅在模拟项目内使用");
      const gallery = [
        ["wide", "A-01", "主舞台 · 全景"],
        ["detail", "A-01", "主舞台 · 近景"],
        ["counter", "C-01", "签到台 · 待验照片"],
      ];
      try {
        const photos = gallery.map(([key, point, title]) => {
          const bytes = readFileSync(
            new URL("../.fengniao-samples/" + key + ".jpg", import.meta.url),
          );
          return {
            key,
            point,
            title,
            src: "data:image/jpeg;base64," + bytes.toString("base64"),
          };
        });
        return send(res, { photos });
      } catch {
        fail(404, "本机未安装完整实拍样例，请从点位中选择项目照片");
      }
    }
    if (action === "start") {
      const ip = resolveAddress();
      if (!ip)
        fail(503, "未找到局域网，请让电脑和手机连接同一 Wi-Fi 或热点后重试");
      if (sessions.size >= 4) fail(429, "接收窗口过多，请先关闭其他接收窗口");
      if (!Array.isArray(v.points) || !v.points.length || v.points.length > 500)
        fail(400, "需要 1 至 500 个点位");
      const points = v.points.map((p) => ({
        id: text(p?.id, 64),
        name: text(p.name, 150),
        task: text(p.task || "现场拍照", 300),
      }));
      if (new Set(points.map((p) => p.id)).size !== points.length)
        fail(400, "点位编号不能重复");
      const s = {
        name: text(v.name, 180),
        points,
        sample: v.sample === true,
        ai: v.ai === true,
        owner: secret(),
        code: secret(),
        busy: 0,
        queue: [],
        receipts: new Map(),
        expires: Date.now() + ttl,
        last: Date.now(),
      };
      s.live = () =>
        sessions.has(s.owner) &&
        Date.now() < Math.min(s.expires, s.last + idle);
      s.server = createServer(
        {
          requestTimeout: 30000,
          headersTimeout: 10000,
          connectionsCheckingInterval: 5000,
        },
        receiver(s),
      );
      s.server.maxConnections = 32;
      s.server.setTimeout(30000, (conn) => conn.destroy());
      sessions.set(s.owner, s);
      try {
        await new Promise((ok, err) =>
          s.server.once("error", err).listen(0, ip, ok),
        );
        s.host = ip + ":" + s.server.address().port;
        const url = "http://" + s.host + "/checkin#" + s.code;
        const qr = await encodeQR(url);
        s.timer = setInterval(
          () => {
            if (!s.live()) close(s);
          },
          Math.min(ttl, 5000),
        ).unref();
        return send(res, { owner: s.owner, qr, ip, expires: s.expires });
      } catch {
        close(s);
        fail(503, "无法开启局域网端口，请检查电脑网络和防火墙");
      }
    }
    const s = sessions.get(v.owner);
    if (!s?.live()) fail(410, "接收已结束，请重新开码");
    if (action === "stop") {
      close(s);
      return send(res, { ok: true });
    }
    if (action === "poll") {
      s.last = Date.now();
      return send(res, {
        item: v.pause ? null : s.queue[0] || null,
        waiting: s.queue.length,
      });
    }
    if (action === "ack") {
      const item = s.queue[0];
      if (item && item.ticket === v.ticket) {
        s.queue.shift();
        const receipt = s.receipts.get(item.ticket);
        s.receipts.set(item.ticket, {
          id: item.id,
          state: v.saved === true ? "saved" : "failed",
          ...(s.ai && v.saved === true
            ? {
                ...(Number.isFinite(receipt.points)
                  ? { points: receipt.points }
                  : {}),
                vision:
                  receipt.vision ||
                  (v.vision === "pending" ? "pending" : "manual"),
              }
            : {}),
        });
      }
      return send(res, { ok: true });
    }
    if (action === "review") {
      const receipt = s.receipts.get(v.ticket);
      if (
        !s.ai ||
        !receipt ||
        !["done", "review", "diff", "failed", "replaced"].includes(v.vision)
      )
        fail(400, "无效识别回执");
      if (
        v.points !== undefined &&
        !(Number.isFinite(v.points) && v.points >= 0 && v.points <= 100)
      )
        fail(400, "无效功能分");
      receipt.vision = v.vision;
      if (
        v.points !== undefined &&
        ["done", "diff", "review"].includes(v.vision)
      )
        receipt.points = v.points;
      else delete receipt.points;
      return send(res, { ok: true });
    }
    fail(404, "无此接口");
  });
}
