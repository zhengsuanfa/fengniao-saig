import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { strToU8, zipSync } from "three/addons/libs/fflate.module.js";
import { initial } from "../src/engine.js";
import { projectQuote } from "../src/quoteSeed.js";
import { quoteWorkbook } from "../src/quoteWorkbook.js";
import { CODES } from "../src/codes.js";

const source = readFileSync(new URL("../src/quote27.html", import.meta.url), "utf8");
const module = {};
runInNewContext(
  source.match(/<script>("use strict";[^]*?module\.exports = Quote;)\s*<\/script>/)[1],
  { module, structuredClone, Blob, Response, DecompressionStream, TextDecoder },
  { timeout: 1000 },
);
const { audit, correct, readXlsx, csvTable, fromTable } = module.exports;
const plain = (x) => JSON.parse(JSON.stringify(x));
const project = () => projectQuote(initial("A")).data;
const exported = async (d) => plain(await readXlsx(quoteWorkbook(d, audit(d))));
// 表格里找到某物料所在行（项目列带编号，如“A-01 舞台台体”）。
const rowOf = (table, code) => table.find((r) => String(r[2] || "").startsWith(code + " "));
const cell = (table, label) => table.find((r) => r.find(Boolean) === label);
// 导回的明细带原单行金额（amount），对比明细本身时去掉它。
const lines = (rows) => plain(rows).map(({ amount, area, ...r }) => r);

test("导出的 Excel 原样导回：明细、税率与原单金额都对上，0 项异常", async () => {
  const d = project();
  const table = await exported(d);
  assert.equal(rowOf(table, "A-01")[3], "12 × 4 × 0.6 m · 钢架、黑毯含台阶");
  const back = fromTable(table, d, CODES);
  assert.deepEqual(lines(back.rows), plain(d.rows));
  assert.equal(back.rows.find((r) => r.sku === "deck").amount, "9600.00");
  assert.deepEqual([back.kind, back.rate, back.agreed], ["gross", "6", ""]);
  assert.deepEqual([back.written, back.words, back.taxed], ["99200.00", "玖万玖仟贰佰元整", "5615.09"]);
  const report = audit(back);
  assert.equal(report.ok, true, Array.from(report.issues, (it) => it.kind + " " + it.why).join("；"));
});

test("导师在 Excel 里改 5 处（单价、数量、删行、规格、大写），导回后逐处找出并可修正", async () => {
  const d = project();
  const table = await exported(d);
  rowOf(table, "A-02")[9] = "880"; // 灯组单价 800 → 880
  rowOf(table, "A-02")[10] = "10560"; // Excel 随之重算行金额
  rowOf(table, "S-01")[6] = "110"; // 观众椅 120 → 110
  rowOf(table, "S-01")[10] = "5500";
  rowOf(table, "A-01")[3] = "12 × 4 × 0.4 m · 钢架、黑毯含台阶"; // 台高
  table.splice(table.indexOf(rowOf(table, "C-01")), 1); // 删签到台
  cell(table, "人民币大写")[2] = "玖万捌仟元整";
  // Excel 重算后的合计：+960 −500 −2400 = ¥97,260
  cell(table, "含税合计")[10] = "97260";
  const back = fromTable(table, d, CODES);
  const report = audit(back);
  const kinds = Array.from(report.issues, (it) => it.kind);
  for (const kind of ["单价差异", "数量差异", "规格差异", "漏报", "大写不一致"])
    assert.ok(kinds.includes(kind), kind + " 未找出：" + kinds.join("、"));
  assert.ok(kinds.length <= 7, kinds.join("、"));
  let fixed = back;
  for (let n = 0; n < 10 && audit(fixed).issues.length; n++) fixed = correct(fixed, audit(fixed).issues[0]);
  assert.equal(audit(fixed).issues.length, 0);
});

test("直接改某行金额（不改数量单价）也能查出，修正后按明细重算", async () => {
  const d = project();
  const table = await exported(d);
  rowOf(table, "A-01")[10] = "9000"; // 台体 48 ㎡ × 200 应为 9,600
  const back = fromTable(table, d, CODES);
  const report = audit(back);
  const hit = Array.from(report.issues).find((it) => it.kind === "金额不一致");
  assert.ok(hit, Array.from(report.issues, (it) => it.kind).join("、"));
  assert.match(hit.why, /9,000\.00.*9,600\.00/);
  assert.equal(audit(correct(back, hit)).issues.filter((it) => it.kind === "金额不一致").length, 0);
});

test("直接改面积格也能查出", async () => {
  const d = project();
  const table = await exported(d);
  rowOf(table, "A-01")[8] = "50"; // 12 × 4 × 1 应为 48 ㎡
  const back = fromTable(table, d, CODES);
  const kinds = Array.from(audit(back).issues, (it) => it.kind);
  assert.deepEqual(kinds, ["面积不一致"]);
  const hit = Array.from(audit(back).issues)[0];
  assert.equal(audit(correct(back, hit)).issues.length, 0);
});

test("改税率、改合计数字也能查出", async () => {
  const d = project();
  const table = await exported(d);
  const rate = table.find((r) => r[3] === "税率");
  rate[4] = "0.03";
  cell(table, "税额")[10] = "2889.32";
  let back = fromTable(table, d, CODES);
  assert.deepEqual([back.rate, back.agreed], ["3", "6"]);
  assert.ok(Array.from(audit(back).issues).some((it) => it.kind === "税率差异"));
  const again = await exported(d);
  cell(again, "含税合计")[10] = "92900";
  back = fromTable(again, d, CODES);
  assert.ok(Array.from(audit(back).issues).some((it) => /小写/.test(it.kind)));
});

test("Excel / WPS 另存后改用共享字符串、按编号列与改名也能对回物料", async () => {
  const strings = ["物料编号", "项目名称", "规格", "数量", "单位", "含税单价", "含税合计", "人民币大写", "舞台灯（改名）", "200 W / 组", "组", "侧幕布", "1 × 4 m", "幅", "玖仟陆佰元整"];
  const s = (i) => `<c r="REF" t="s"><v>${i}</v></c>`;
  const row = (n, ...cells) =>
    `<row r="${n}">` + cells.map((c, j) => c.replace("REF", "ABCDEF"[j] + n)).join("") + "</row>";
  const num = (v) => `<c r="REF"><v>${v}</v></c>`;
  const inline = (t) => `<c r="REF" t="inlineStr"><is><r><t>${t}</t></r></is></c>`;
  const sheet = `<worksheet><sheetData>${[
    row(1, s(0), s(1), s(2), s(3), s(4), s(5)),
    row(2, inline("A-02"), s(8), s(9), num(12), s(10), num("800.0000000000001")),
    row(3, inline("A-03"), s(11), s(12), num(2), s(13), num(900)),
    `<row r="4"/>`,
    row(5, s(6), `<c r="REF"/>`, `<c r="REF"/>`, `<c r="REF"/>`, `<c r="REF"/>`, num(11400)),
    row(6, s(7), s(14)),
  ].join("")}</sheetData></worksheet>`;
  const shared = `<sst>${strings.map((t) => `<si><t>${t.replace("&", "&amp;")}</t></si>`).join("")}</sst>`;
  const bytes = zipSync({ "xl/worksheets/sheet1.xml": strToU8(sheet), "xl/sharedStrings.xml": strToU8(shared) });
  const table = plain(await readXlsx(bytes));
  assert.deepEqual(table[1], ["A-02", "舞台灯（改名）", "200 W / 组", "12", "组", "800.0000000000001"]);
  const d = project();
  const back = fromTable(table, d, CODES);
  assert.deepEqual(plain(back.rows.map((r) => [r.sku, r.qty, r.price, r.point])), [["lights", "12", "800.00", "A"], ["drape", "2", "900.00", "A"]]);
  assert.deepEqual([back.written, back.words], ["11400.00", "玖仟陆佰元整"]);
  const kinds = Array.from(audit(back).issues, (it) => it.kind);
  assert.ok(kinds.includes("漏报"), kinds.join("、"));
  assert.ok(kinds.includes("大写不一致"), kinds.join("、"));
  assert.ok(!kinds.some((k) => /点位/.test(k)), kinds.join("、"));
});

test("CSV：引号、逗号、制表符与千分位金额", () => {
  const csv = '\uFEFF序号,点位,项目,规格及材质,宽 m,高 / 深 m,数量,单位,面积 ㎡,含税单价,含税金额\r\n' +
    '1,A,A-01 舞台台体,"12 × 4 × 0.6 m · 钢架、黑毯含台阶",12,4,1,㎡,48,200,"9,600.00"\r\n' +
    '含税合计,,,,,,,,,,"¥9,600.00"\r\n人民币大写,,玖仟陆佰元整\r\n';
  const table = plain(csvTable(csv));
  assert.equal(table[1][3], "12 × 4 × 0.6 m · 钢架、黑毯含台阶");
  const back = fromTable(table, project(), CODES);
  assert.deepEqual(plain(back.rows), [{ point: "A", sku: "deck", spec: "12 × 4 × 0.6 m", unit: "㎡", w: "12", h: "4", qty: "1", price: "200.00", amount: "9600.00", area: "48" }]);
  assert.equal(back.written, "9600.00");
  const tsv = plain(csvTable("项目\t数量\t单价\n侧幕\t2\t900\n"));
  assert.deepEqual(tsv[1], ["侧幕", "2", "900"]);
  assert.throws(() => fromTable([["名称", "金额"]], project(), CODES), /表头/);
  assert.throws(() => fromTable(table, { ...project(), needs: [] }, CODES), /点位清单/);
});

test("仓库样例：导师改 5 处的 Excel 导回后正好报出 5 处", async () => {
  const bytes = readFileSync(new URL("../docs/样例/PRISM-报价单-导师改5处.xlsx", import.meta.url));
  const back = fromTable(plain(await readXlsx(new Uint8Array(bytes))), project(), CODES);
  const kinds = Array.from(audit(back).issues, (it) => it.kind).sort();
  assert.deepEqual(kinds, ["单价差异", "大写不一致", "数量差异", "漏报", "规格差异"].sort());
});
