import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { bill, initial } from "../src/engine.js";
import { projectQuote } from "../src/quoteSeed.js";
import { inspectionPoints, inspectionStore, projectKey } from "../src/execution.js";
import { printItems } from "../src/printItems.js";
import { proposalFrom } from "../src/home/draft.js";
import { inspectionStatus, quoteStatus, printStatus, loopRows, summarize, minutes } from "../src/loopStatus.js";

const source = readFileSync(new URL("../src/quote27.html", import.meta.url), "utf8");
const module = {};
runInNewContext(
  source.match(/<script>("use strict";[^]*?module\.exports = Quote;)\s*<\/script>/)[1],
  { module, structuredClone },
  { timeout: 1000 },
);
const { audit } = module.exports;

test("总览与各工具共用同一项目键", () => {
  const a = initial("A");
  assert.equal(projectKey(a), "demo-A");
  assert.equal(inspectionStore(a), "demo-demo-A");
  const c = { ...initial("A"), key: "C", uid: "u-1" };
  assert.match(projectKey(c), /^p[0-9a-z]+$/);
  assert.equal(inspectionStore(c), "site-" + projectKey(c));
});

test("验收进度按当前方案点位统计，与工具同步规则一致", () => {
  const p = initial("A");
  const points = inspectionPoints(p);
  const ids = points.map((v) => v.id);
  const c01 = points.find((v) => v.id === "C-01");
  const stored = {
    points: [
      { id: "A-01", result: { state: "done" } },
      { id: "D-01", result: { state: "diff" } },
      { id: "B-01", result: { state: "review" } },
      { id: "X-99", result: { state: "done" } }, // 方案外：不计
      { id: "A-02", removed: true, result: { state: "done" } }, // 移除后又回到方案：工具恢复原记录
      { id: "C-01", name: c01.name, task: "旧要求 · 2 座", result: { state: "done" } }, // 要求变了：待复核
      { id: "S-01", name: "观众椅", task: points.find((v) => v.id === "S-01").task, result: { state: "done" } },
    ],
  };
  const s = inspectionStatus(p, stored);
  assert.equal(s.all, ids.length);
  assert.deepEqual([s.done, s.diff, s.review, s.empty], [3, 1, 2, ids.length - 6]);
  assert.equal(s.rows.find((r) => r.id === "C-01").state, "review");
  assert.equal(s.percent, Math.round((3 * 100) / ids.length));
  assert.equal(inspectionStatus(p, null).opened, false);
});

test("报价复核问题按物料编号归行，整单问题单列", () => {
  const p = initial("A");
  const { data } = projectQuote(p);
  const clean = quoteStatus(data, audit(data));
  assert.equal(clean.ok, true);
  assert.equal(clean.matched, data.needs.length);
  assert.equal(clean.total, 9920000);
  const edited = structuredClone(data);
  edited.rows.find((r) => r.sku === "deck").price = "210.00";
  edited.rows = edited.rows.filter((r) => r.sku !== "chair");
  edited.words = "玖万玖仟贰佰元整";
  const s = quoteStatus(edited, audit(edited));
  assert.equal(s.ok, false);
  assert.deepEqual(s.bySku.get("deck"), ["单价差异"]);
  assert.deepEqual(s.bySku.get("chair"), ["漏报"]);
  assert.ok(s.whole.includes("大写不一致"));
});

test("印刷状态只认当前清单里的编号", () => {
  const p = initial("A");
  const items = printItems(p);
  const s = printStatus(p, { ready: 99, done: [items[0].id, "Z-09-P1"], demo: true, exportedAt: 1 });
  assert.equal(s.total, items.length);
  assert.equal(s.ready, items.length);
  assert.equal(s.done, 1);
  assert.equal(printStatus(p, null).opened, false);
});

test("一码贯通明细：每条物料一行，附安全与收尾检查", () => {
  const p = initial("A");
  const fees = bill(p);
  const quote = quoteStatus(projectQuote(p).data, audit(projectQuote(p).data));
  const inspection = inspectionStatus(p, { points: [{ id: "D-01", result: { state: "done" } }] });
  const items = printItems(p);
  const print = printStatus(p, { ready: items.length, done: items.map((x) => x.id) });
  const rows = loopRows(p, { quote, inspection, print });
  const safety = rows.filter((r) => r.safety);
  assert.equal(rows.length - safety.length, fees.list.length);
  assert.deepEqual(safety.map((r) => r.code), ["Q-01", "Q-02", "Q-03", "Q-04"]);
  assert.equal(rows[0].code, "A-01");
  const wall = rows.find((r) => r.code === "D-01");
  assert.deepEqual(summarize(wall.inspect), { state: "done", text: "已完成" });
  assert.equal(wall.prints.length, 1);
  assert.equal(wall.printed, 1);
  assert.ok(rows.filter((r) => r.service).every((r) => r.inspect.length === 0));
  const all = new Set(rows.flatMap((r) => [...r.inspect, ...r.printInspect].map((v) => v.id)));
  assert.deepEqual([...inspection.rows.map((r) => r.id)].filter((id) => !all.has(id)), []);
});

test("拆分点位与客户自带物料也归到同一编号", () => {
  const brief = "场地26×22米，216人，预算10.5万。舞台12×4米，主屏10×4米。每排18席，首排18席为嘉宾。通道2.4米。两台机器人沿通道入场，东侧柱间放4个1.2×1.2米体验台。机器人和体验台由客户自带。";
  const site = { height: 7.5, entry: 2.4, camera: [301, 700, 578, 423], columns: [[4.5, 4, 1], [21.5, 4, 1], [4.5, 15, 1], [21.5, 15, 1]], keepClear: [[0, 1.5, 2.5, 3], [0, 7.5, 2.5, 3]] };
  const { project: p } = proposalFrom({ brief, proposal: { name: "联调测试", mode: "hall", patch: { check: true, extra: true, flip: true }, site, summary: "活动测试" }, files: { photo: { src: "p" }, base: { src: "f" } } });
  const inspection = inspectionStatus(p, { points: [{ id: "E-01-2", result: { state: "done" } }] });
  const rows = loopRows(p, { quote: null, inspection, print: printStatus(p, null) });
  const tables = rows.find((r) => r.code === "E-01");
  assert.deepEqual(tables.inspect.map((r) => r.id), ["E-01-1", "E-01-2", "E-01-3", "E-01-4"]);
  assert.deepEqual(summarize(tables.inspect), { state: "review", text: "1/4 完成" });
  const robots = rows.find((r) => r.code === "R-01");
  assert.equal(robots.supplied, true);
  assert.equal(robots.quote, null);
  assert.deepEqual(robots.inspect.map((r) => r.id), ["R-01"]);
  const all = new Set(rows.flatMap((r) => [...r.inspect, ...r.printInspect].map((v) => v.id)));
  assert.deepEqual(inspection.rows.map((r) => r.id).filter((id) => !all.has(id)), []);
});

test("验收概况与用时", () => {
  assert.equal(summarize([]), null);
  assert.deepEqual(summarize([{ state: "done" }, { state: "empty" }]), { state: "review", text: "1/2 完成" });
  assert.deepEqual(summarize([{ state: "diff" }, { state: "review" }]), { state: "diff", text: "1 处不符" });
  assert.deepEqual(summarize([{ state: "empty" }]), { state: "empty", text: "缺项" });
  assert.equal(minutes({ start: 1000, done: 1000 + 12 * 60000 }), 12);
  assert.equal(minutes({ start: 5 }), null);
});
