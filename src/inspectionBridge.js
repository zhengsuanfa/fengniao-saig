// The iframe cannot fetch. Only the visible inspection frame can use these two narrow bridges.
import { vision } from "./assistant.jsx";
async function request(action, data) {
  const r = await fetch("/api/inspection/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Fn-Inspection": "1" },
    body: JSON.stringify(data),
    keepalive: action === "stop",
    signal: AbortSignal.timeout(10000),
  });
  const result = await r
    .json()
    .catch(() => ({ error: "请用最新版工作台本机服务启动扫码功能" }));
  if (!r.ok || result.error) throw Error(result.error || "接收服务不可用");
  return result;
}
export function connectInspection() {
  let active;
  const lifecycle = new AbortController();
  async function inspect(data, port) {
    try {
      if (!/^https?:$/.test(location.protocol))
        throw Error("请在已启动 AI 服务的工作台使用视觉识别");
      const signal = AbortSignal.any([
        lifecycle.signal,
        AbortSignal.timeout(125000),
      ]);
      if (data.action === "examples") {
        if (
          data.sample !== true ||
          location.protocol !== "http:" ||
          !["localhost", "127.0.0.1"].includes(location.hostname)
        )
          throw Error("内部实拍样例仅限本机模拟项目使用");
        port.postMessage(await request("examples", { sample: true }));
        return;
      }
      if (data.action === "info") {
        const r = await fetch("/api/saig", { cache: "no-store", signal });
        if (!r.ok) throw Error("AI 服务未连接，请启动完整版工作台");
        const info = await r.json();
        if (!info.ready) throw Error("视觉模型未就绪");
        port.postMessage({ model: info.model, protected: info.protected });
      } else {
        if (data.authorized !== true) throw Error("需授权本项目进行双图识别");
        const images = await Promise.all([
          vision(data.reference),
          vision(data.shot),
        ]);
        const r = await fetch("/api/saig", {
          method: "POST",
          signal,
          headers: {
            "Content-Type": "application/json",
            ...(data.pass ? { "X-Team-Access": data.pass } : {}),
          },
          body: JSON.stringify({
            task: "inspection",
            authorized: true,
            point: data.point,
            requirement: data.requirement,
            images,
          }),
        });
        const value = await r.json().catch(() => null);
        if (!r.ok || !value?.result)
          throw Error(
            value?.error?.message || "模型检测失败，请检查网络或服务状态",
          );
        port.postMessage(value);
      }
    } catch (e) {
      port.postMessage({
        error: lifecycle.signal.aborted
          ? "已离开验收页，任务中断"
          : e.name === "TimeoutError"
            ? "识别超时，请手动重试"
            : e.message,
      });
    } finally {
      port.close();
    }
  }
  const stop = (msg = "") => {
    const s = active;
    if (!s) return;
    active = null;
    clearTimeout(s.timer);
    s.port.postMessage({ action: "closed", msg });
    s.port.close();
    if (s.owner) request("stop", { owner: s.owner }).catch(() => {});
  };
  async function receive(e) {
    if (
      !["fn28-connect", "fn28-vision"].includes(e.data?.type) ||
      !e.ports[0] ||
      e.origin !== location.origin ||
      e.source !==
        document.querySelector('iframe[name="fn-inline-28"]:not([hidden])')
          ?.contentWindow
    )
      return;
    if (e.data.type === "fn28-vision") return inspect(e.data, e.ports[0]);
    stop();
    const port = e.ports[0],
      s = { port };
    active = s;
    const schedule = () => {
      s.timer = setTimeout(poll, 1300);
    };
    const poll = async () => {
      if (active !== s) return;
      try {
        const { item } = await request("poll", {
          owner: s.owner,
          pause: s.pause,
        });
        if (active !== s) return;
        if (item) {
          s.ticket = item.ticket;
          port.postMessage({ action: "photo", item });
          s.timer = setTimeout(() => stop("未能确认保存，请重新扫码"), 45000);
        } else schedule();
      } catch (err) {
        if (active === s) stop(err.message);
      }
    };
    port.onmessage = async ({ data }) => {
      if (active !== s) return;
      if (data.action === "stop") return stop();
      if (data.action === "review") {
        try {
          await request("review", {
            owner: s.owner,
            ticket: data.ticket,
            vision: data.vision,
            points: data.points,
          });
        } catch {
          if (active === s) stop("手机回执未送达，请重新开码");
        }
        return;
      }
      if (data.action === "pause") {
        s.pause = data.value;
        return;
      }
      if (!s.ticket || s.ticket !== data.ticket) return;
      clearTimeout(s.timer);
      s.ticket = null;
      try {
        if (data.action === "ack")
          await request("ack", {
            owner: s.owner,
            ticket: data.ticket,
            saved: data.saved,
            vision: data.vision,
            points: data.points,
          });
        if (active === s) schedule();
      } catch (err) {
        if (active === s) stop(err.message);
      }
    };
    try {
      if (
        location.protocol !== "http:" ||
        !["127.0.0.1", "localhost"].includes(location.hostname)
      )
        throw Error("手机接收需要在电脑上启动本机版工作台");
      const { owner, qr, ip, expires } = await request("start", e.data.project);
      if (s !== active) {
        await request("stop", { owner });
        return;
      }
      s.owner = owner;
      port.postMessage({ action: "ready", qr, ip, expires });
      schedule();
    } catch (err) {
      if (active === s) stop(err.message);
    }
  }
  const cleanup = () => stop();
  window.addEventListener("message", receive);
  window.addEventListener("pagehide", cleanup);
  return () => {
    lifecycle.abort();
    window.removeEventListener("message", receive);
    window.removeEventListener("pagehide", cleanup);
    stop();
  };
}
