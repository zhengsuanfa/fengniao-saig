import { bill } from "./engine.js";

// Use the tax-inclusive amounts displayed in the current project.
export function quoteSeed(project) {
  const { list, total } = bill(project);
  const needs = [],
    rates = [],
    rows = [];
  for (const v of list) {
    const point = v.name.match(/^([A-E]) · /)?.[1] || "全场";
    const sku = v.id;
    const spec = v.spec+(v.suggested ? "（建议用量）":"");
    const unit = v.unit;
    const dims =
      v.id === "deck"
        ? [project.sw, project.sd]
        : v.id === "back"
          ? [project.bw, project.bh]
          : null;
    const row = {
      point,
      sku,
      spec,
      unit,
      w: String(dims?.[0] ?? ""),
      h: String(dims?.[1] ?? ""),
      qty: String(dims ? 1 : v.q),
    };
    needs.push({ ...row, place: v.name });
    rates.push({
      sku,
      name: v.name,
      mat: v.mat,
      unit,
      price: v.base?.toFixed(2) ?? "",
    });
    rows.push({ ...row, price: v.price?.toFixed(2) ?? "" });
  }
  return {
    version: 1,
    name: project.name,
    sample: ["A", "B"].includes(project.key),
    kind: "gross",
    agreed: "0",
    rate: "0",
    written: total == null ? "" : (total / 100).toFixed(2),
    words: "",
    needs,
    rates,
    rows,
  };
}
