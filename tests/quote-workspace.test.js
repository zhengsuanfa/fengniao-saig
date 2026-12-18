import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { unzipSync, strFromU8 } from "three/addons/libs/fflate.module.js";
import { quoteWorkbook } from "../src/quoteWorkbook.js";
import { readRates } from "../src/rates.js";
import { bill, initial, quoteAmounts } from "../src/engine.js";
import { projectQuote, updateProjectQuote } from "../src/quoteSeed.js";

const source = readFileSync(new URL("../src/quote27.html", import.meta.url), "utf8");
const module = {};
runInNewContext(
  source.match(/<script>("use strict";[^]*?module\.exports = Quote;)\s*<\/script>/)[1],
  { module, structuredClone },
  { timeout: 1000 },
);
const { audit, correct } = module.exports;
const sample = (name) =>
  JSON.parse(readFileSync(new URL("../src/samples/quote-" + name + ".json", import.meta.url)));
const row = (data, sku) => data.rows.find((r) => r.sku === sku);

test("报价单只改当前单价，独立基准仍可查错，修正结果回写到方案", () => {
  const original = initial("A");
  const { data, basis } = projectQuote(original);
  row(data, "back").price = "660.00";
  const edited = updateProjectQuote(original, data, basis);
  const reopened = projectQuote(JSON.parse(JSON.stringify(edited))).data;
  const report = audit(reopened);
  assert.equal(report.matched, data.needs.length - 1);
  assert.equal(report.total, BigInt(bill(edited).total));
  assert.equal(report.issues[0].key, "price");
  assert.equal(report.issues[0].delta, 240000n);
  const fixed = correct(reopened, report.issues[0]);
  assert.equal(audit(fixed).ok, true);
  assert.equal(bill(updateProjectQuote(edited, fixed, basis)).total, bill(original).total);
  const other = initial("C");
  assert.equal(updateProjectQuote(other, data, basis), other);
});

test("正式项目尚未填价时仍查数量和漏项，不把缺失单价当零元", () => {
  const { data } = projectQuote(initial("C"));
  row(data, "chair").qty = "1";
  data.rows = data.rows.filter((r) => r.sku !== "reg");
  const result = audit(data);
  assert.equal(result.total, null);
  assert.equal(result.upper, "");
  assert.equal(result.matched, 0);
  assert.ok(result.issues.some((it) => it.key === "qty"));
  const missing = result.issues.find((it) => it.key === "missing");
  assert.equal(missing.delta, null);
  const restored = correct(data, missing);
  assert.equal(row(restored, "reg").price, "");
  assert.equal(audit(restored).ok, false);
});

test("改动方案后同步尺寸、选配与人数，保留未解决的漏报、手填金额和改价", () => {
  const original = { ...initial("A"), extra: false };
  const { data, basis } = projectQuote(original);
  data.rows = data.rows.filter((r) => r.sku !== "reg");
  row(data, "back").price = "660";
  data.words = "壹万元整";
  const edited = updateProjectQuote(original, data, basis);
  const next = { ...edited, n: 150, sw: 11, extra: true };
  const quote = projectQuote(next);
  assert.equal(row(quote.data, "chair").qty, "150");
  assert.equal(row(quote.data, "deck").w, "11");
  assert.equal(row(quote.data, "side").qty, "1");
  assert.equal(row(quote.data, "reg"), undefined);
  assert.equal(row(quote.data, "back").price, "660");
  assert.equal(quote.data.words, "壹万元整");
  assert.equal(audit(quote.data).issues.length, 3);
  assert.equal(updateProjectQuote(next, data, basis), next);
});

test("明细匹配数按需求去重，含税错单总额相抵仍显示五处问题", () => {
  let doc = sample("review");
  const result = audit(doc);
  assert.equal(result.total, 10160000n);
  assert.equal(result.matched, 9);
  assert.equal(result.issues.length, 5);
  for (const key of ["w", "price", "qty", "missing", "words"]) {
    doc = correct(
      doc,
      audit(doc).issues.find((issue) => issue.key === key),
    );
  }
  assert.equal(audit(doc).matched, 13);
  assert.ok(audit(doc).ok);
  doc.rows.push({ ...row(doc, "chair") });
  assert.equal(audit(doc).matched, 12);
});

test("未税示例改税率时明细仍全匹配，税额、原单大小写单独核对", () => {
  const data = sample("tax");
  assert.equal(audit(data).total, 4960800n);
  const changed = audit({ ...data, rate: "3" });
  assert.equal(changed.matched, 4);
  assert.equal(changed.total, 4820400n);
  assert.equal(changed.tax, 140400n);
  assert.equal(changed.issues.length, 3);
});

test("同张单切换计价和税率，合计与项目预算同步，含税价不重复加税", () => {
  const source = initial("A");
  const { data, basis } = projectQuote(source);
  assert.equal(data.kind, "gross");
  assert.equal(data.rate, "6");
  for (const [kind, rate, net, tax, total] of [
    ["gross", "6", 9132075, 547925, 9680000],
    ["gross", "0", 9680000, 0, 9680000],
    ["net", "6", 9680000, 580800, 10260800],
    ["net", "3", 9680000, 290400, 9970400],
    ["net", "100", 9680000, 9680000, 19360000],
  ]) {
    const project = updateProjectQuote(source, { ...data, kind, rate }, basis);
    const saved = projectQuote(JSON.parse(JSON.stringify(project))).data;
    const result = audit(saved);
    assert.equal(result.ok, true);
    assert.deepEqual([result.net, result.tax, result.total], [net, tax, total].map(BigInt));
    const budget = bill(project);
    assert.deepEqual([budget.net, budget.tax, budget.total], [net, tax, total]);
    assert.equal(budget.balance, project.budget * 100 - total);
    assert.deepEqual(saved.rows, data.rows);
  }
  assert.deepEqual(quoteAmounts(1, "gross", "100"), { net: 1, tax: 0, total: 1 });
  assert.deepEqual(quoteAmounts(1, "net", "50"), { net: 1, tax: 1, total: 2 });
});

test("正式项目不继承演示税率，缺失或无效的税率不能导出，显式零可以", () => {
  assert.equal(projectQuote(initial("C")).data.rate, "");
  const source = sample("correct");
  for (const rate of ["", "101", "-1", "1.23456", "6abc"]) {
    const d = { ...source, rate };
    const result = audit(d);
    assert.equal(result.ok, false);
    assert.equal(result.tax, null);
    assert.ok(result.issues.some((it) => it.key === "rate"));
    assert.throws(() => quoteWorkbook(d, result), /税率/);
  }
  assert.equal(audit({ ...source, rate: "0" }).tax, 0n);
  const old = { ...source, rate: "0", agreed: "0" };
  assert.equal(module.exports.restore(JSON.stringify(old)).rate, "6");
  assert.equal(module.exports.restore(JSON.stringify({ ...old, sample: false })).rate, "");
  assert.equal(module.exports.restore(JSON.stringify({ ...source, rate: "0" })).rate, "0");
});

test("含税总额反推未税清单的税率，只在明细一致、金额能精确回算时建议", () => {
  const d = { ...sample("correct"), kind: "net", rate: "", written: "￥107,696.00", words: "" };
  const suggestion = (doc) => audit(doc).issues.find((i) => i.key === "rate");
  const item = suggestion(d);
  assert.equal(item.want, "6");
  const updated = correct(d, item);
  assert.equal(audit(updated).ok, true);
  assert.equal(audit(updated).net, 10160000n);
  assert.equal(audit(updated).tax, 609600n);
  assert.equal(audit(updated).total, 10769600n);
  assert.equal(suggestion({ ...d, rows: d.rows.slice(1) }).want, undefined);
  assert.equal(suggestion({ ...d, kind: "gross" }).want, undefined);
  assert.equal(suggestion({ ...d, written: "107696.01" }).want, undefined);
  assert.equal(suggestion({ ...d, agreed: "3" }).want, "3");
  assert.ok(audit({ ...updated, rate: "3" }).issues.some((it) => it.key === "written"));
});

test("导入价格表核对含税口径，避免重复加税", () => {
  const list = bill(initial("A")).list;
  const csv = "物料编号,项目,单位,未税单价（元）\ndesign,策划与设计,项,12500";
  assert.throws(() => readRates(csv, list, "gross"), /含税/);
  assert.equal(readRates(csv, list, "net").design, 12500);
  assert.throws(() => readRates(csv.replace("未税", "含税"), list, "net"), /未税/);
});

test("一次只生成一张 Excel 报价单，带可改税率和联动公式，保护原单与基准数据", () => {
  for (const kind of ["gross", "net"]) {
    const d = { ...sample("correct"), kind, words: "", written: "", name: "=1+2 & <a>" };
    const report = audit(d);
    const files = unzipSync(quoteWorkbook(d, report, "含设计 & 搭建"));
    assert.deepEqual(
      Object.keys(files).filter((k) => k.startsWith("xl/worksheets/")),
      ["xl/worksheets/sheet1.xml"],
    );
    const book = strFromU8(files["xl/workbook.xml"]);
    assert.equal(book.match(/<sheet /g).length, 1);
    assert.match(book, /name="报价单"/);
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    assert.match(sheet, /<c r="E3"[^>]*><v>0\.06<\/v>/);
    assert.match(sheet, /t="inlineStr"><is><t xml:space="preserve">=1\+2 &amp; &lt;a&gt;/);
    assert.match(sheet, /E7\*F7\*G7/);
    assert.match(sheet, /I7\*J7/);
    assert.match(sheet, /G6\*J6/);
    assert.match(sheet, kind === "gross" ? /K21\/\(1\+\$E\$3\)/ : /K19\*\$E\$3/);
    assert.match(sheet, /<c r="C22"[^>]*><f>IF\(ISNUMBER\(K21\)/);
    for (const [i, cents] of [report.net, report.tax, report.total].entries()) {
      const cell = sheet.split('<c r="K' + (19 + i) + '"')[1].split("</c>")[0];
      assert.ok(cell.includes("<v>" + (Number(cents) / 100).toFixed(2) + "</v>"));
    }
    assert.ok(sheet.includes("<v>" + report.upper + "</v>"));
    assert.doesNotMatch(sheet, /复核异常|原单大写|核对基准|标准价格|价格表|原单金额/);
  }
  const bad = sample("review");
  assert.match(strFromU8(unzipSync(quoteWorkbook(bad, audit(bad)))["xl/worksheets/sheet1.xml"]), /待复核/);
});
