// 默认值只放这一处；部署时全部可用 .env.local / 平台环境变量覆盖。
export const DEFAULTS = Object.freeze({
  baseURL: "https://llm.markyin.com/v1",
  model: "qwen4-max",
  imageModel: "qwen-image-3.0-pro",
  // 成图结果所在的对象存储域名后缀（逗号分隔），接口自身域名会自动加入。
  imageHosts: "aliyuncs.com,dashscope.com",
});
export const defaultBase = DEFAULTS.baseURL;
const hostPattern = /^(?=.{3,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/;
export function imageHostsOf(cfg = {}) {
  if (cfg.imageHosts?.length) return cfg.imageHosts;
  return hostsFrom(DEFAULTS.imageHosts, cfg.baseURL || DEFAULTS.baseURL);
}
function hostsFrom(list, baseURL) {
  const own = new URL(baseURL).hostname.split(".").slice(-2).join(".");
  return [...new Set([...list.split(","), own].map((h) => h.trim().toLowerCase()).filter(Boolean))];
}
export function config(env = process.env) {
  const get = (k, fallback) => env[k]?.trim() || fallback;
  const int = (k, fallback, min, max) => {
    const n = Number(get(k, fallback));
    if (!Number.isInteger(n) || n < min || n > max)
      throw Error("请检查 " + k + " 配置");
    return n;
  };
  const baseURL = get("SAIG_BASE_URL", defaultBase).replace(/\/+$/, "");
  let address;
  try {
    address = new URL(baseURL);
  } catch {
    throw Error("请检查 SAIG_BASE_URL");
  }
  if (
    address.protocol !== "https:" ||
    address.username ||
    address.password ||
    address.search ||
    address.hash
  )
    throw Error("SAIG_BASE_URL 应为不含凭证的 HTTPS 地址");
  const apiKey = get("SAIG_API_KEY", "");
  if (!apiKey || /\s/.test(apiKey))
    throw Error("缺少有效的 SAIG_API_KEY，请在服务端配置");
  const token = get("APP_ACCESS_TOKEN", "");
  if (
    (env.VERCEL || env.SAIG_REQUIRE_AUTH === "1" || token) &&
    (!/^[!-~]{16,256}$/.test(token) || token === apiKey)
  )
    throw Error(
      "请设置独立的 APP_ACCESS_TOKEN，16 到 256 位非空格 ASCII 字符，不能使用模型密钥",
    );
  const format = get(
    "SAIG_PLAN_FORMAT",
    baseURL === DEFAULTS.baseURL && get("SAIG_MODEL", DEFAULTS.model) === DEFAULTS.model
      ? "json_object"
      : "text",
  );
  if (!["text", "json_object"].includes(format))
    throw Error("检查 SAIG_PLAN_FORMAT");
  const model = get("SAIG_MODEL", DEFAULTS.model);
  if (
    !/^[A-Za-z0-9_.:\/-]{1,128}$/.test(model) ||
    model.includes(apiKey) ||
    (token && model.includes(token))
  )
    throw Error("请检查 SAIG_MODEL");
  const imageModel = get("SAIG_IMAGE_MODEL", DEFAULTS.imageModel);
  if (
    !/^[a-zA-Z0-9._-]{1,100}$/.test(imageModel) ||
    imageModel.includes(apiKey) ||
    (token && imageModel.includes(token))
  )
    throw Error("请检查 SAIG_IMAGE_MODEL");
  const imageMode = get("SAIG_IMAGE_MODE", "generate");
  if (!["edit", "generate"].includes(imageMode))
    throw Error("请检查 SAIG_IMAGE_MODE");
  const imageHosts = hostsFrom(get("SAIG_IMAGE_HOSTS", DEFAULTS.imageHosts), baseURL);
  if (!imageHosts.every((h) => hostPattern.test(h)))
    throw Error("请检查 SAIG_IMAGE_HOSTS，应为逗号分隔的域名");
  return Object.freeze({
    imageModel,
    imageHosts: Object.freeze(imageHosts),
    imageMode,
    renderTimeout: int("SAIG_RENDER_TIMEOUT_MS", 275000, 15000, 285000),
    apiKey,
    model,
    baseURL,
    token,
    format,
    timeout: int("SAIG_TIMEOUT_MS", 90000, 1000, 110000),
    limit: int("SAIG_MAX_CONCURRENCY", 2, 1, 12),
  });
}
