// The workbench also runs from a single offline HTML file. Bundle the existing
// ZIP implementation and write only the public quotation, never the audit data.
import { strToU8, zipSync } from "three/addons/libs/fflate.module.js";
import { CODES } from "./codes.js";

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml";
const escape = (value) =>
  String(value ?? "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const money = (cents) => (Number(cents) / 100).toFixed(2);
const packageRels = (...files) =>
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${files
    .map(([type, dest], i) => `<Relationship Id="rId${i + 1}" Type="${rel}/${type}" Target="${dest}"/>`)
    .join("")}</Relationships>`;

function styles() {
  const fonts = [
    ["203452", 10],
    ["FFFFFF", 17, true],
    ["FFFFFF", 10, true],
    ["38516E", 10],
    ["104DBC", 12, true],
    ["FFFFFF", 14, true],
    ["0B4CBC", 11],
    ["0B6758", 11, true],
  ].map(
    ([color, size, bold]) =>
      `<font>${bold ? "<b/>" : ""}<sz val="${size}"/><color rgb="FF${color}"/><name val="Microsoft YaHei"/></font>`,
  );
  const fills = ["none", "gray125"].map(
    (pattern) => `<fill><patternFill patternType="${pattern}"/></fill>`,
  );
  for (const color of ["142F5E", "2453A0", "F2F6FB", "E4EFFF", "1358CF", "E1F5F0", "FFFFFF"])
    fills.push(
      `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`,
    );
  const xf = (font, fill, align = "left", num = 0) =>
    `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center" wrapText="1" indent="${align === "center" ? 0 : 1}"/></xf>`;
  const formats = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    xf(1, 2),
    xf(2, 2, "right"),
    xf(3, 4),
    xf(7, 7, "center", 164),
    xf(2, 3, "center"),
    xf(3, 4, "right"),
    xf(0, 4, "right", 4),
    xf(2, 6, "right"),
    xf(5, 6, "right", 4),
    xf(4, 5),
    xf(3, 8),
    ...[8, 4].flatMap((fill) => [
      xf(0, fill, "center"),
      xf(0, fill),
      xf(6, fill, "center", 165),
      xf(0, fill, "center", 166),
      xf(6, fill, "right", 4),
      xf(0, fill, "right", 4),
    ]),
  ];
  return `<styleSheet xmlns="${main}">
    <numFmts count="3"><numFmt numFmtId="164" formatCode="0.00##%"/><numFmt numFmtId="165" formatCode="0.00##"/><numFmt numFmtId="166" formatCode="#,##0.00######"/></numFmts>
    <fonts count="${fonts.length}">${fonts.join("")}</fonts><fills count="${fills.length}">${fills.join("")}</fills>
    <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="${formats.length}">${formats.join("")}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  </styleSheet>`;
}

// Use portable Excel functions for RMB words. Hidden M/N hold the 12 integer
// digits and the two decimal digits so recalculation needs no macro or locale.
function words(total) {
  const cells = new Map();
  const digit = (i) => `MID("零壹贰叁肆伍陆柒捌玖",M${i}+1,1)`;
  for (let i = 1; i <= 14; i++) {
    const unit = ["仟", "佰", "拾", ""][(i - 1) % 4];
    const zero =
      i === 9
        ? 'IF(AND(SUM(M1:M4)>0,SUM(M5:M8)=0),"零","")'
        : i % 4 === 1
          ? '""'
          : `IF(AND(M${i - 1}=0,SUM(M1:M${i - 1})>0),"零","")`;
    let piece = `IF(M${i}=0,"",${zero}&${digit(i)}&"${unit}")`;
    if (i === 4 || i === 8) piece += `&IF(SUM(M${i - 3}:M${i})>0,"${i === 4 ? "亿" : "万"}","")`;
    if (i === 13) piece = `IF(M13>0,${digit(i)}&"角",IF(AND(M14>0,SUM(M1:M12)>0),"零",""))`;
    if (i === 14) piece = `IF(M14>0,${digit(i)}&"分","整")`;
    cells.set(
      i,
      `<c r="M${i}"><f>IF(ISNUMBER(${total}),MOD(INT(ROUND(${total}*100,0)/10^${14 - i}),10),0)</f></c><c r="N${i}" t="str"><f>${escape(piece)}</f></c>`,
    );
  }
  const parts = Array.from({ length: 12 }, (_, i) => "N" + (i + 1)).join("&");
  return { cells, formula: `IF(ISNUMBER(${total}),IF(SUM(M1:M12)=0,"零",${parts})&"元"&N13&N14,"")` };
}

function worksheet(d, state, scope, date) {
  const gross = d.kind === "gross",
    label = gross ? "含税" : "未税";
  const end = d.rows.length + 5,
    net = "K" + (end + 1),
    tax = "K" + (end + 2),
    total = "K" + (end + 3);
  const upper = words(total);
  const rows = [],
    merges = [];
  // Always use inline text for customer input, including strings starting with "=".
  const txt = (ref, v, s) =>
    `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${escape(v)}</t></is></c>`;
  const number = (ref, v, s) => `<c r="${ref}" s="${s}"><v>${Number(v)}</v></c>`;
  const formula = (ref, f, v, s, string = false) =>
    `<c r="${ref}" s="${s}"${string ? ' t="str"' : ""}><f>${escape(f)}</f><v>${escape(v)}</v></c>`;
  function row(i, height, ...values) {
    rows.push(
      `<row r="${i}" ht="${height}" customHeight="1">${values.join("")}${upper.cells.get(i) || ""}</row>`,
    );
  }
  const merge = (range, v, s) => {
    merges.push(range);
    return txt(range.split(":")[0], v, s);
  };
  const title = ["活动报价单", d.sample && "模拟", !state.ok && "待复核"].filter(Boolean).join(" · ");
  row(1, 40, merge("A1:H1", title, 1), merge("I1:K1", "蜂鸟创意   /   " + date, 2));
  row(2, Math.max(33, Math.ceil(d.name.length / 65) * 23), merge("A2:K2", d.name, 10));
  row(
    3,
    28,
    merge("A3:C3", "计价方式　" + label + "单价", 3),
    txt("D3", "税率", 6),
    number("E3", (Number(d.rate) / 100).toFixed(6), 4),
    merge(
      "F3:K3",
      gross ? "明细金额均含税，税额已计入含税合计。" : "明细金额均未含税，税额按未税小计计算。",
      3,
    ),
  );
  row(
    4,
    Math.max(23, Math.ceil(scope?.length / 50) * 19 || 0),
    merge("A4:H4", scope || "报价范围以本表明细为准", 11),
    merge("I4:K4", "金额单位　人民币元", 6),
  );
  row(
    5,
    28,
    ...[
      "序号",
      "点位",
      "项目",
      "规格及材质",
      "宽 m",
      "高 / 深 m",
      "数量",
      "单位",
      "面积 ㎡",
      label + "单价",
      label + "金额",
    ].map((v, j) => txt("ABCDEFGHIJK"[j] + 5, v, 5)),
  );
  d.rows.forEach((r, i) => {
    const n = 6 + i,
      s = 12 + (i % 2) * 6,
      area = r.unit === "㎡",
      l = state.lines[i];
    const m = state.base.catalog.get(r.sku.trim());
    const spec = [r.spec, m?.mat].filter(Boolean).join(" · ");
    // 项目名前带统一物料编号（如 A-01），与方案、验收、印刷对得上，导回复核时也按编号匹配。
    const sku = r.sku.trim();
    const name = (CODES[sku] ? CODES[sku] + " " : "") + (m?.name?.replace(/^[A-Z][0-9]*(-\d+)? · /, "") || r.sku);
    const input = area ? "I" + n : "G" + n;
    const height = Math.max(
      32,
      15 *
        Math.max(Math.ceil(spec.length / 18), Math.ceil(name.length / 11), Math.ceil(r.point.length / 5)) +
        7,
    );
    row(
      n,
      Math.min(400, height),
      number("A" + n, i + 1, s),
      txt("B" + n, r.point, s),
      txt("C" + n, name, s + 1),
      txt("D" + n, spec, s + 1),
      area ? number("E" + n, r.w, s + 2) : txt("E" + n, "", s),
      area ? number("F" + n, r.h, s + 2) : txt("F" + n, "", s),
      number("G" + n, r.qty, s),
      txt("H" + n, r.unit, s),
      area
        ? formula(
            "I" + n,
            `IF(AND(COUNT(E${n}:G${n})=3,MIN(E${n}:G${n})>0),ROUND(E${n}*F${n}*G${n},8),"")`,
            Number(l.surface) / 1e8,
            s + 3,
          )
        : txt("I" + n, "", s),
      number("J" + n, r.price, s + 4),
      formula(
        "K" + n,
        `IFERROR(IF(AND(COUNT(${input},J${n})=2,${input}>0,J${n}>=0,INT(G${n})=G${n}),ROUND(${input}*J${n},2),""),"")`,
        money(l.cents),
        s + 5,
      ),
    );
  });
  const range = "K6:K" + end;
  const sum = `IF(COUNT(${range})=ROWS(${range}),ROUND(SUM(${range}),2),"")`;
  const withRate = (ref, expression) =>
    `IF(AND(ISNUMBER(${ref}),ISNUMBER($E$3),$E$3>=0,$E$3<=1),ROUND(${expression},2),"")`;
  const split = withRate(total, total + "/(1+$E$3)");
  const delta = gross ? total + "-" + net : net + "*$E$3";
  const summary = (n, text, ref, f, value, bold = false) =>
    row(
      n,
      bold ? 34 : 25,
      merge("A" + n + ":J" + n, text, bold ? 8 : 6),
      formula(ref, f, money(value), bold ? 9 : 7),
    );
  summary(end + 1, "未税小计", net, gross ? split : sum, state.net);
  summary(end + 2, "税额", tax, withRate(net, delta), state.tax);
  summary(end + 3, "含税合计", total, gross ? sum : withRate(tax, net + "+" + tax), state.total, true);
  const u = end + 4;
  merges.push("C" + u + ":K" + u);
  row(
    u,
    31,
    merge("A" + u + ":B" + u, "人民币大写", 6),
    formula("C" + u, upper.formula, state.upper, 10, true),
  );
  row(
    u + 1,
    38,
    merge(`A${u + 1}:D${u + 1}`, "报价方确认　________________", 11),
    merge(`E${u + 1}:K${u + 1}`, "客户确认　________________　　 日期　________________", 11),
  );
  for (let i = u + 2; i <= 14; i++) row(i, 15);
  const cols = [7, 10, 24, 39, 11, 12, 9, 9, 15, 16, 20]
    .map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`)
    .join("");
  return `<worksheet xmlns="${main}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>${cols}<col min="13" max="14" hidden="1" width="0" customWidth="1"/></cols>
  <sheetData>${rows.join("")}</sheetData>
  <mergeCells count="${merges.length}">${merges.map((r) => `<mergeCell ref="${r}"/>`).join("")}</mergeCells>
  <dataValidations count="1"><dataValidation type="decimal" operator="between" showErrorMessage="1" errorTitle="税率超出范围" error="请填写百分比，例如 6%" sqref="E3"><formula1>0</formula1><formula2>1</formula2></dataValidation></dataValidations>
  <pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.1" footer="0.1"/>
  <pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="${end <= 20 ? 1 : 0}"/></worksheet>`;
}

export function quoteWorkbook(d, state, scope = "") {
  if (!state.complete || state.tax == null || !d.rows.length) throw Error("请补齐单价、明细和税率");
  const date = new Date().toLocaleDateString("sv-SE");
  const book = `<workbook xmlns="${main}" xmlns:r="${rel}">
    <sheets><sheet name="报价单" sheetId="1" r:id="rId1"/></sheets>
    <definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">'报价单'!$A$1:$K$${d.rows.length + 10}</definedName>
    <definedName name="_xlnm.Print_Titles" localSheetId="0">'报价单'!$1:$5</definedName></definedNames>
    <calcPr calcId="0" calcMode="auto" fullCalcOnLoad="1"/></workbook>`;
  const types = `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/>
    <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/></Types>`;
  return zipSync({
    "[Content_Types].xml": strToU8(xml + types),
    "_rels/.rels": strToU8(xml + packageRels(["officeDocument", "xl/workbook.xml"])),
    "xl/workbook.xml": strToU8(xml + book),
    "xl/_rels/workbook.xml.rels": strToU8(
      xml + packageRels(["worksheet", "worksheets/sheet1.xml"], ["styles", "styles.xml"]),
    ),
    "xl/styles.xml": strToU8(xml + styles()),
    "xl/worksheets/sheet1.xml": strToU8(xml + worksheet(d, state, scope, date)),
  });
}

export function exportQuote(d, state, scope) {
  const file = new Blob([quoteWorkbook(d, state, scope)], { type: mime + ".sheet" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download =
    d.name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 60) + "-报价单" + (state.ok ? "" : "-待复核") + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
