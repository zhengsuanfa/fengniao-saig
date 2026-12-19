import { bill } from "./engine.js";

// Keep entered unit prices and the selected tax treatment together.
export function quoteSeed(project) {
  const { list, total, kind, rate } = bill(project);
  const needs = [],
    rates = [],
    rows = [];
  for (const v of list) {
    // 点位取统一物料编号的字母段；服务类不占场地点位，记为“全场”。
    const point = v.service ? "全场" : v.point;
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
    kind,
    agreed: "",
    rate,
    written: total == null ? "" : (total / 100).toFixed(2),
    words: "",
    needs,
    rates,
    rows,
  };
}

// A quote is editable independently of the floor plan. Remember the originating
// requirements so changing a price never silently changes its comparison price.
export function projectQuote(project) {
  const generated = quoteSeed(project);
  const basis = JSON.stringify([project.key, project.uid, generated.needs]);
  // A plan is not an independently supplied original invoice.
  generated.written = "";
  const saved = project.quotation;
  const previous = saved?.data;
  if (previous?.version !== 1 || previous.sample !== generated.sample ||
      !["gross", "net"].includes(previous.kind) ||
      !["rows", "rates", "needs"].every(k => Array.isArray(previous[k]) &&
        previous[k].length <= 500 && previous[k].every(r => typeof r?.sku === "string"))) {
    return { basis, data: generated };
  }
  const data = { ...previous, name: project.name };
  if (data.kind === "gross" && data.rate === "0" && data.agreed === "0") {
    data.agreed = "";
    data.rate = generated.rate;
  }
  if (saved.basis !== basis) {
    // Follow later changes to the plan while retaining manual discrepancies,
    // omitted lines and the independent reference prices already entered.
    let prior;
    try { prior = JSON.parse(saved.basis); } catch { return { basis, data: generated }; }
    if (!Array.isArray(prior) || prior[0] !== project.key || prior[1] !== (project.uid ?? null)
      || !Array.isArray(prior[2]) || !prior[2].every(r => typeof r?.sku === "string"))
      return { basis, data: generated };
    const old = new Map(prior[2].map(r => [r.sku, r]));
    const next = new Map(generated.needs.map(r => [r.sku, r]));
    for (const key of ["rows", "rates", "needs"]) {
      data[key] = previous[key].filter(r => !old.has(r.sku) || next.has(r.sku)).map(row => {
        const from = old.get(row.sku), to = next.get(row.sku);
        if (!from || !to || key === "rates") return row;
        const result = { ...row };
        for (const field of Object.keys(to)) {
          if (row[field] === from[field]) result[field] = to[field];
        }
        return result;
      });
      for (const row of generated[key]) {
        if (!old.has(row.sku) && !data[key].some(r => r.sku === row.sku)) data[key].push(row);
      }
    }
  }
  return { basis, data };
}

export function updateProjectQuote(project, data, basis) {
  const current = projectQuote(project);
  if (current.basis !== basis || !["gross", "net"].includes(data.kind) ||
      data.sample !== current.data.sample) return project;
  const prices = { ...project.prices };
  for (const item of bill(project).list) {
    if (item.supplied) continue;
    const matches = data.rows.filter(r => r.sku === item.id && r.unit === item.unit);
    if (matches.length !== 1) continue;
    const value = matches[0].price.trim();
    if (/^\d{1,7}(\.\d{1,2})?$/.test(value) && Number(value) <= 9999999)
      prices[item.id] = Number(value);
    else delete prices[item.id];
  }
  return { ...project, prices, quotation: { basis, data } };
}
