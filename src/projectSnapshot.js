// 生成历史里的项目快照（前端侧）。布局参数 + 文案、预算、报价设置，不含任何图片。
import { sceneLayout } from "./site.js";
import { usesBook } from "./engine.js";

export const projectMetaOf = (p) => ({
  concept: p.concept || "",
  style: p.style || "",
  notes: p.notes || "",
  budget: p.budget || 0,
  priceBook: usesBook(p) ? "sample" : "none",
  discount: !!p.discount,
  prices: p.prices || {},
});

export const snapshotOf = (p) => ({
  ...sceneLayout(p),
  name: p.name || "",
  brief: p.brief || "",
  ...projectMetaOf(p),
});
