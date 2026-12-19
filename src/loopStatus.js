// 闭环总览（#26 → #27 → #28 → #29）：同一套物料编号下，汇总方案、报价复核、现场验收与印刷出件的状态。
// 纯函数，输入为项目与各工具在本机保存的状态，便于测试。
import { bill } from "./engine.js";
import { inspectionPoints } from "./execution.js";
import { printItems } from "./printItems.js";

export const STATES = { done: "已完成", empty: "缺项", diff: "明显不符", review: "待复核" };
const ORDER = "ABCDESGRFQ";
const rank = (code) => ORDER.indexOf(code[0]);

// 验收记录按当前方案点位读取，与工具打开时的同步规则一致：新点位按缺项计；
// 不在方案里的不计；要求（名称、规格、数量）变了的已打卡点位按待复核计。
export function inspectionStatus(p, stored) {
  const saved = new Map((stored?.points || []).map((v) => [v.id, v]));
  const rows = inspectionPoints(p).map((v) => {
    const s = saved.get(v.id), result = s?.result;
    const changed = typeof s?.task === "string" && (s.task !== v.task || s.name !== v.name);
    return { id: v.id, name: v.name, state: result ? (changed ? "review" : result.state || "empty") : "empty" };
  });
  const count = (k) => rows.filter((r) => r.state === k).length;
  const all = rows.length, done = count("done");
  return {
    rows, all, done,
    empty: count("empty"), diff: count("diff"), review: count("review"),
    percent: all ? Math.round((done / all) * 100) : 0,
    opened: !!stored,
  };
}

// 报价复核结果按物料归类：行内问题按该行物料，漏报按缺失的需求物料，其余（大小写、税额）为整单问题。
export function quoteStatus(data, report) {
  const bySku = new Map();
  const whole = [];
  for (const it of report.issues) {
    const sku = it.i >= 0 ? data.rows[it.i]?.sku : it.ref?.sku;
    if (sku) bySku.set(sku, [...(bySku.get(sku) || []), it.kind]);
    else whole.push(it.kind);
  }
  return {
    ok: !!report.ok,
    issues: report.issues.length,
    matched: report.matched,
    needs: data.needs.length,
    total: report.total == null ? null : Number(report.total),
    bySku,
    whole,
  };
}

export function printStatus(p, stored) {
  const items = printItems(p);
  const ids = new Set(items.map((x) => x.id));
  const done = new Set((stored?.done || []).filter((id) => ids.has(id)));
  return {
    items,
    total: items.length,
    ready: stored ? Math.min(Number(stored.ready) || 0, items.length) : 0,
    done: done.size,
    doneIds: done,
    opened: !!stored,
    demo: !!stored?.demo,
    at: stored?.exportedAt || null,
  };
}

// 一码贯通明细：每条物料一行，横向看报价、验收与印刷；最后附不计价的安全与收尾检查。
export function loopRows(p, { quote, inspection, print }) {
  const rows = bill(p).list.map((v) => {
    const own = inspection.rows.filter((r) => r.id === v.code || (r.id.startsWith(v.code + "-") && !/-P\d/.test(r.id)));
    const prints = print.items.filter((x) => x.parent === v.code);
    return {
      code: v.code,
      name: v.name.replace(/^[A-Z][0-9]* · /, "").replace(/（客户自带）$/, ""),
      spec: v.spec,
      qty: v.q + " " + v.unit,
      cost: v.cost,
      supplied: !!v.supplied,
      service: v.code[0] === "F",
      quote: quote ? quote.bySku.get(v.id) || [] : null,
      inspect: own,
      prints,
      printed: prints.filter((x) => print.doneIds.has(x.id)).length,
      printInspect: inspection.rows.filter((r) => prints.some((x) => x.id === r.id)),
    };
  });
  const safety = inspection.rows
    .filter((r) => r.id[0] === "Q")
    .map((r) => ({
      code: r.id, name: r.name, spec: "安全与收尾，不计价", qty: "", cost: null, safety: true,
      quote: null, inspect: [r], prints: [], printed: 0, printInspect: [],
    }));
  return [...rows.sort((a, b) => rank(a.code) - rank(b.code) || a.code.localeCompare(b.code, "en")), ...safety];
}

// 一组点位的验收概况：全部完成 / 有不符 / 有待复核 / 部分完成 / 缺项。
export function summarize(points) {
  if (!points.length) return null;
  const n = (k) => points.filter((r) => r.state === k).length;
  if (n("done") === points.length) return { state: "done", text: "已完成" };
  if (n("diff")) return { state: "diff", text: n("diff") + " 处不符" };
  if (n("review")) return { state: "review", text: n("review") + " 处待复核" };
  if (n("done")) return { state: "review", text: n("done") + "/" + points.length + " 完成" };
  return { state: "empty", text: "缺项" };
}

export function minutes(timing) {
  if (!timing?.start || !timing?.done || timing.done < timing.start) return null;
  return (timing.done - timing.start) / 60000;
}
