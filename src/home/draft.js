import { specifications } from "../site.js";
import {
  initial,
  interpret,
  checkVal,
  bounds,
  plan,
  signature,
  clean,
} from "../engine.js";

export const inputs = {
  w: ["场地净宽", "米"],
  d: ["场地进深", "米"],
  n: ["来宾人数", "人"],
  budget: ["预算上限", "元"],
};
export function fieldsOf(values) {
  const form = {};
  for (const [key, [label]] of Object.entries(inputs)) {
    if (values[key] == null || String(values[key]).trim() === "") continue;
    const n = Number(values[key]);
    if (!checkVal(key, n))
      throw Error(
        label +
          "请填写 " +
          bounds[key][0] +
          " 至 " +
          bounds[key][1] +
          "，步长 " +
          bounds[key][2] +
          "。",
      );
    form[key] = n;
  }
  return form;
}
export function readText(text, p) {
  const s = text
    .normalize("NFKC")
    .replace(/平米|平方米|㎡/g, "平方")
    .replace(/(场地|展厅|草坪)([0-9.]+)平方/g, "$1面积$2平方");
  const edits = interpret(s, p).edits;
  // Match explicit venue measurements only. Stage and screen sizes cannot calibrate a floor.
  const pair = s.match(
    /(?:场地|空间|场馆|会场|净空|大厅|会厅|场内|草坪|展厅|净尺寸|场地尺寸)[的净宽为约有是: \t]{0,7}(\d+(?:\.\d+)?)\s*[米m]?\s*(?:[×xX*乘]|[，, ]*(?:进深|深度?|纵深|长))\s*(\d+(?:\.\d+)?)\s*(?:米|m)?/i,
  );
  if (pair) {
    edits.w = Number(pair[1]);
    edits.d = Number(pair[2]);
  }
  return edits;
}
// 模型识别结果为准，正则读到的明示数字只做交叉核对；两者不一致时列出来请用户确认。
export const paramNames = {
  w: ["场地净宽", "m"],
  d: ["场地进深", "m"],
  n: ["来宾人数", "人"],
  budget: ["预算", "元"],
  sw: ["舞台宽", "m"],
  sd: ["舞台深", "m"],
  bw: ["背景宽", "m"],
  bh: ["背景高", "m"],
  gap: ["中央通道", "m"],
  col: ["每排上限", "席"],
};
export function crossCheck(text, model) {
  return Object.keys(paramNames)
    .filter((k) => typeof text[k] === "number" && typeof model[k] === "number" && text[k] !== model[k])
    .map((k) => paramNames[k][0] + "：文字里是 " + text[k] + "，模型识别为 " + model[k] + paramNames[k][1] + "，已按模型");
}
// 新项目里没有来自需求、图纸或手填的参数由系统补默认值，结果里逐项标“默认值，待确认”。
export function assumedOf(p, given) {
  const garden = p.mode === "garden";
  const out = [];
  const pairs = [
    [["sw", "sd"], "舞台 " + p.sw + " × " + p.sd + " m"],
    [["bw", "bh"], (garden ? "背景板 " : "主屏 ") + p.bw + " × " + p.bh + " m"],
    [["gap"], "中央通道 " + p.gap + " m"],
  ];
  for (const [keys, text] of pairs) if (keys.some((k) => given[k] == null)) out.push(text);
  if (given.style == null) out.push("视觉方向「" + p.style + "」");
  if (given.check == null) out.push(p.check ? "设签到台" : "不设签到台");
  if (given.extra == null) out.push((p.extra ? "设" : "不设") + (garden ? "换书架" : "合影墙"));
  return out;
}
export function proposalFrom({
  current,
  brief,
  files,
  proposal,
  overrides = {},
}) {
  const mode = proposal.mode;
  const base = initial(mode === "garden" ? "B" : "A");
  const same = current?.mode === mode;
  const local = readText(brief, current || base);
  // 新项目按模型从图纸读到的净尺寸；修改已有项目时沿用当前尺寸，除非文字明确改了。
  const model = { ...(current ? {} : proposal.measures), ...proposal.patch };
  const conflicts = crossCheck(local, model);
  const edits = { ...local, ...model, ...fieldsOf(overrides) };
  if (
    current &&
    /^预算[\s调整改为成设至到:：]*[\d,.]+\s*[万千元wW]*[。！! ]*$/.test(brief)
  ) {
    if (
      edits.budget != null &&
      Object.keys(fieldsOf(overrides)).every((k) => k === "budget")
    ) {
      const revised = {
        ...current,
        budget: edits.budget,
        brief: (current.brief + "\n" + brief).slice(-1500),
      };
      if (
        current.photo === files.photo.src &&
        current.base === files.base.src &&
        current.linked === signature(current) &&
        !plan(revised).issues.length
      )
        return { project: revised, geometry: plan(revised), facts: edits };
    }
  }
  const facts = {
    ...proposal.measures,
    ...(current
      ? { w: current.w, d: current.d, n: current.n, budget: current.budget }
      : {}),
    ...edits,
  };
  for (const k of ["w", "d", "n", "budget"])
    if (facts[k] != null && !checkVal(k, facts[k]))
      throw Error(inputs[k][0] + "超出支持范围，请按实际尺寸复核。");
  const missing = ["w", "d", "n"].filter((k) => !facts[k]);
  if (missing.length) return { missing, facts };
  const p = {
    ...(same ? current : base),
    ...facts,
    key: "C",
    mode,
    name: proposal.name,
    brief: current ? (current.brief + "\n" + brief).slice(-1500) : brief,
    budget: facts.budget ?? 0,
    photo: files.photo.src,
    base: files.base.src,
    style: edits.style || current?.style || "简洁明快",
    concept: edits.concept || current?.concept || proposal.summary.slice(0, 92),
    prices: current?.prices || {},
    // 新方案默认按示例价格表出报价，30 分钟内四样齐全；单价可在报价页逐项修改。
    priceBook: current?.key === "C" ? current.priceBook : "sample",
    check: edits.check ?? current?.check ?? false,
    extra: edits.extra ?? current?.extra ?? false,
    notes: current?.notes || (brief.match(/[^。，,；]*另计/)?.[0] ?? "报价范围待确认"),
    custom: "",
    linked: "",
    calibration: undefined,
    renderedBy: "",
    renderBrief: "",
  };
  if (same && current.base !== p.base) p.positions = undefined;
  const sameSite = same && current.base === p.base && current.photo === p.photo;
  p.site = specifications(p.brief, {...(sameSite ? current.site : {}), ...proposal.site});
  if (!sameSite && current) p.prices = {};
  // Choose dimensions only for unspecified hardware. Never shrink the venue, guest count or an explicit request.
  if (!same) {
    const garden = mode === "garden";
    const side = garden ? Math.max(p.check ? 4.8 : 2, p.extra ? 4.4 : 2) : 2;
    p.sw =
      edits.sw ??
      Math.max(
        3,
        Math.min(
          Math.max(base.sw, (edits.bw || 1) + (garden ? 2.5 : 0)),
          clean(p.w - side),
        ),
      );
    p.bw =
      edits.bw ??
      Math.max(1, Math.min(base.bw, clean(p.sw - (garden ? 2.5 : 0))));
    if (!edits.col && plan(p).capacity < p.n)
      p.col = Math.max(2, Math.min(60, plan(p).maxCols));
    if (!edits.sd && plan(p).capacity < p.n) {
      while (p.sd > 1 && plan(p).capacity < p.n) p.sd = clean(p.sd - 0.5);
    }
  }
  const geometry = plan(p);
  if (geometry.issues.length)
    return { problem: geometry.issues.join(" "), facts };
  if (
    current &&
    signature(p) === current.linked &&
    current.photo === p.photo &&
    current.base === p.base &&
    current.concept === p.concept
  ) {
    for (const k of ["custom", "linked", "renderedBy", "renderBrief","calibration"])
      p[k] = current[k];
  }
  return { project: p, geometry, facts, conflicts, assumed: same ? [] : assumedOf(p, edits) };
}
export function designBrief(p) {
  const g = plan(p);
  return [
    p.name,
    p.style,
    p.concept,
    "以下量化参数以本次排布为准。场地净宽 " +
      p.w +
      " m，进深 " +
      p.d +
      " m，入口位于图下方。" +
      p.n +
      " 席分 " +
      g.rows +
      " 排，每排上限 " +
      g.cols +
      "，中央通道 " +
      p.gap +
      " m。",
    ...g.zones.slice(0,12).map(
      (z) =>
        z.label +
        " " +
        z.w +
        "×" +
        z.d +
        (z.h == null ? "（高度待核）" : "×" + z.h) +
        " m，左上点 (" +
        z.x +
        ", " +
        z.y +
        ") m。",
    ),
    "客户原话：" + p.brief.slice(-740),
  ].join("\n");
}
export function summaryFor(p) {
  if (!p) return {};
  const { photo, base, custom, linked, renderBrief, prices, ...small } = p;
  return small;
}
export function classifyFiles(list, slot, current) {
  if (!list.length || list.length > 2)
    throw Error("请一次选择一张场地原照和一张平面图。");
  if (list.length === 2) {
    const looksLikePlan = (f) =>
      /平面|底图|户型|布局|floor|plan|cad|layout/i.test(f.name);
    const flip = looksLikePlan(list[0]) && !looksLikePlan(list[1]);
    return { photo: list[+flip], base: list[1 - Number(flip)] };
  }
  const fallback =
    current.photo && !current.base
      ? "base"
      : current.base && !current.photo
        ? "photo"
        : /平面|底图|户型|布局|floor|plan|cad|layout/i.test(list[0].name)
          ? "base"
          : "photo";
  return { [slot || fallback]: list[0] };
}
