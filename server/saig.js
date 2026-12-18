import OpenAI from "openai";
import { config } from "./config.js";
export class Fault extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export function classify(e) {
  if (e instanceof Fault) return e;
  if (
    e instanceof OpenAI.APIConnectionTimeoutError ||
    e?.name === "TimeoutError" ||
    e?.name === "AbortError" ||
    e?.status === 408 ||
    e?.status === 504
  )
    return new Fault(504, "TIMEOUT", "模型请求超时，请缩短内容后手动重试。");
  const n = e?.status;
  if (n === 401)
    return new Fault(
      401,
      "SAIG_AUTH",
      "模型鉴权失败，请管理员检查服务端密钥。",
    );
  if (n === 403)
    return new Fault(
      403,
      "SAIG_DENIED",
      "比赛授权、模型或接口权限不足，请核对分组。",
    );
  if (n === 429)
    return new Fault(
      429,
      "SAIG_LIMIT",
      "模型繁忙或额度不足，请稍后重试或核对额度。",
    );
  if (n === 413)
    return new Fault(413, "SIZE", "图片或文本过大，请缩小后重试。");
  if (n === 400 || n === 422 || n === 404)
    return new Fault(
      400,
      "SAIG_INPUT",
      "模型不支持当前参数或输入，请确认模型名称和图片格式。",
    );
  if (n >= 500)
    return new Fault(502, "SAIG_SERVER", "模型服务暂时异常，请稍后重试。");
  return new Fault(
    502,
    "CONNECTION",
    "连接模型服务失败，请检查网络和接口地址。",
  );
}
export function createService(cfg = config(), options = {}) {
  const sdk = new OpenAI({
    baseURL: cfg.baseURL,
    apiKey: cfg.apiKey,
    timeout: cfg.timeout,
    maxRetries: 0,
    logLevel: "off",
    organization: null,
    project: null,
    fetchOptions: { redirect: "error" },
    ...options,
  });
  let active = 0;
  async function chat({ system = "", messages, json = false, signal }) {
    if (active >= cfg.limit)
      throw new Fault(429, "BUSY", "正在处理其他请求，请等上一条完成。");
    ++active;
    const deadline = AbortSignal.timeout(cfg.timeout);
    try {
      const r = await sdk.chat.completions.create(
        {
          model: cfg.model,
          messages: [
            ...(system ? [{ role: "system", content: system }] : []),
            ...messages,
          ],
          ...(json ? { response_format: { type: "json_object" } } : {}),
        },
        { signal: signal ? AbortSignal.any([deadline, signal]) : deadline },
      );
      // SAIG can return a single JSON document labelled text/event-stream.
      // The SDK then yields a string. Never expose wire data or hidden reasoning.
      let data = r;
      if (typeof r === "string") {
        try {
          data = JSON.parse(r);
        } catch {
          throw new Fault(502, "FORMAT", "模型响应不是单条 JSON 消息。");
        }
      }
      const reply = data?.choices?.[0]?.message?.content;
      if (
        typeof reply !== "string" ||
        !reply.trim() ||
        reply.includes(cfg.apiKey) ||
        (cfg.token && reply.includes(cfg.token))
      )
        throw new Fault(502, "EMPTY", "模型未返回可展示的内容。");
      return reply.trim();
    } catch (e) {
      if (deadline.aborted || signal?.aborted)
        throw classify({ name: "AbortError" });
      throw classify(e);
    } finally {
      --active;
    }
  }
  // SAIG uses JSON for the image edit route, not multipart form data.
  async function image({ prompt, photo, signal, artwork = false }) {
    if (active >= cfg.limit)
      throw new Fault(429, "BUSY", "有其他任务进行中，请稍后再试。");
    ++active;
    const edit = !artwork && cfg.imageMode === "edit";
    try {
      const result = await sdk.post(
        edit ? "/images/edits" : "/images/generations",
        {
          body: {
            model: cfg.imageModel,
            prompt,
            n: 1,
            stream: false,
            response_format: "url",
            ...(edit ? { images: [{ image_url: photo }] } : {}),
          },
          timeout: cfg.renderTimeout,
          signal,
        },
      );
      let data = result;
      if (typeof result === "string") {
        try {
          data = JSON.parse(result);
        } catch {
          data = null;
        }
      }
      const url = data?.data?.[0]?.url;
      if (
        typeof url !== "string" ||
        !url ||
        url.includes(cfg.apiKey) ||
        (cfg.token && url.includes(cfg.token))
      )
        throw new Fault(
          502,
          "NO_IMAGE",
          "未拿到成图链接，请核对出图记录与额度，系统不会重复提交。",
        );
      return url;
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      if (
        edit &&
        [400, 422].includes(error?.status) &&
        /参考图|image.?url|https|base64|data uri/i.test(error?.message || "")
      )
        throw new Fault(
          400,
          "REFERENCE",
          "接口未接受本地参考图，请管理员切换至双图分析后文生图。",
        );
      throw classify(error);
    } finally {
      --active;
    }
  }
  return { chat, image };
}
