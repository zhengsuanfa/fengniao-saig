// 生成历史里保存的“项目快照”：只留重建工作台项目所需的参数，不含图片、访问码或对话。
import { checkVal } from "../src/engine.js";
import { sceneLayout } from "../src/site.js";

const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : undefined);

// 前端随出图请求附带的非布局字段（文案、预算、报价设置），逐项校验，不合格的直接丢弃。
export function projectMeta(m) {
  if (!m || typeof m !== "object" || Array.isArray(m)) return {};
  const out = {};
  for (const [k, max] of [
    ["concept", 300],
    ["style", 40],
    ["notes", 300],
  ]) {
    const v = text(m[k], max);
    if (v !== undefined) out[k] = v;
  }
  if (m.budget === 0 || checkVal("budget", m.budget)) out.budget = m.budget;
  // 只有 "sample" 会套用示例价格表；其他值一律记为 "none"，恢复时不套表。
  if ("priceBook" in m) out.priceBook = m.priceBook === "sample" ? "sample" : "none";
  if (typeof m.discount === "boolean") out.discount = m.discount;
  if (m.prices && typeof m.prices === "object" && !Array.isArray(m.prices)) {
    const prices = {};
    for (const [id, v] of Object.entries(m.prices).slice(0, 200))
      if (/^[A-Za-z0-9_-]{1,40}$/.test(id) && Number.isFinite(v) && v >= 0 && v <= 9999999)
        prices[id] = v;
    out.prices = prices;
  }
  return out;
}

// 由服务端实际用于合成的布局（已校验、含相机标定）加上项目文案组成快照。
export function projectSnapshot(p, { name, brief, meta }) {
  return {
    ...sceneLayout(p),
    name: text(name, 150) || "现场效果图",
    brief: text(brief, 2000) || "",
    ...projectMeta(meta),
  };
}

// 读取历史或导入备份时再校验一次：布局参数必须仍在支持范围内，否则视为旧记录。
export function validSnapshot(s) {
  if (!s || typeof s !== "object" || Array.isArray(s)) return null;
  if (!["hall", "garden"].includes(s.mode)) return null;
  if (!["w", "d", "n", "sw", "sd", "bw", "bh", "gap", "col"].every((k) => checkVal(k, s[k])))
    return null;
  if (!["check", "extra", "flip"].every((k) => typeof s[k] === "boolean")) return null;
  if (JSON.stringify(s).length > 64000) return null;
  return { ...sceneLayout(s), ...projectMeta(s), name: text(s.name, 150) || "现场效果图", brief: text(s.brief, 2000) || "" };
}
