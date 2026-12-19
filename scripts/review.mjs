// Read-only verifier. The operator chooses one local export at launch.
// No route accepts a file path, upload or external URL.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { createServer } from "node:http";
import { runInNewContext } from "node:vm";
import { bill, plan, checkVal, money } from "../src/engine.js";

function requireValid(ok) {
  if (!ok) throw new Error("文件格式不符，请使用对应模块的导出文件。");
}
function read(file, encoding = "utf8") {
  const s = statSync(file);
  requireValid(s.isFile() && s.size <= 64 * 1024 * 1024);
  return readFileSync(file, encoding);
}

function planning(file) {
  const p = JSON.parse(read(file));
  requireValid(
    p?.name &&
      ["w", "d", "n", "sw", "sd", "bw", "bh", "gap", "col"].every((k) =>
        checkVal(k, p[k]),
      ),
  );
  const g = plan(p),
    b = bill(p);
  return {
    title: "方案与点位复核",
    name: p.name,
    cards: [
      ["场地净尺寸", p.w + " × " + p.d + " m"],
      ["排入座席 / 计划", g.chairs.length + " / " + p.n],
      ["布局提示", g.issues.length + " 条"],
      ["预估合计", money(b.total)],
    ],
    section: "功能点位",
    description: "坐标原点为图纸左上角，单位为米",
    headers: ["点位", "功能", "横坐标 X", "纵坐标 Y", "宽度", "进深", "高度"],
    rows: g.zones.map((z) => [
      z.id,
      z.label,
      z.x,
      z.y,
      z.w,
      z.d,
      z.h ?? "待核",
    ]),
    note: [
      "按保存的项目重新排布与计价，共 " +
        b.list.length +
        " 项费用，" +
        b.missing.length +
        " 项待询价。",
      ...g.issues,
    ].join(" "),
  };
}

function quotation(file) {
  // Reuse the self-contained CommonJS calculation module in the shipped page.
  // Only the checked-in source is evaluated. User files are parsed as JSON.
  const html = read(new URL("../src/quote27.html", import.meta.url));
  const source = html.match(
    /<script>("use strict";[^]*?module\.exports = Quote;)\s*<\/script>/,
  );
  requireValid(source);
  const module = {};
  runInNewContext(source[1], { module, structuredClone }, { timeout: 1000 });
  const Q = module.exports,
    d = Q.restore(read(file), true),
    a = Q.audit(d);
  const amount = (x) => (x == null ? "待核" : "¥" + Q.money(x));
  return {
    title: "报价复核",
    name: d.name,
    cards: [
      ["基准需求", d.needs.length + " 项"],
      ["报价明细", d.rows.length + " 行"],
      ["复核异常", a.issues.length + " 处"],
      [a.ok ? "含税合计" : "含税试算", a.bad ? "待核" : amount(a.total)],
    ],
    section: "差异清单",
    description: "金额影响按原报价减基准计算",
    headers: ["问题", "对应物料", "原单行", "核对结果", "影响金额"],
    rows: a.issues.map((it) => {
      const r = d.rows[it.i] || it.ref;
      return [
        it.kind,
        d.rates.find((x) => x.sku === r?.sku)?.name || r?.sku || "整单",
        it.i < 0 ? "—" : it.i + 1,
        it.why,
        it.delta == null
          ? "—"
          : (it.delta < 0 ? "−" : it.delta > 0 ? "+" : "") +
            amount(Q.abs(it.delta)),
      ];
    }),
    note:
      "计算大写　" +
      (a.upper || "待完整计算") +
      "　　　原单大写　" +
      (d.words || "未填写"),
  };
}

// Quoted fields in the inspection CSV may contain line breaks, commas and double quotes.
function records(raw) {
  const out = [];
  let row = [],
    field = "",
    quoted = false;
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") + "\n";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n")) {
      row.push(field);
      field = "";
      if (c === "\n") {
        if (row.some(Boolean)) out.push(row);
        row = [];
      }
    } else field += c;
  }
  requireValid(!quoted);
  return out;
}
function inspection(file) {
  const [header, ...lines] = records(read(file));
  requireValid(
    header?.[0] === "项目" &&
      header.includes("功能分（100）") &&
      header.includes("点位编号") &&
      header.includes("状态"),
  );
  if (lines.at(-1)?.length === 2 && lines.at(-1)[0] === "合计") lines.pop();
  requireValid(lines.length && lines.every((r) => r.length === header.length));
  const data = lines.map((r) =>
    Object.fromEntries(header.map((k, i) => [k, r[i]])),
  );
  const count = (state) => data.filter((x) => x.状态 === state).length;
  const done = count("已完成"),
    empty = count("缺项");
  return {
    title: "现场验收进度",
    name: data[0].项目,
    cards: [
      ["完成率", Math.round((100 * done) / data.length) + "%"],
      ["完成 / 总数", done + " / " + data.length],
      ["尚未打卡", empty + " 项"],
      ["需处理", data.length - done - empty + " 项"],
    ],
    section: "点位明细",
    description: "功能得分仅反映画面证据",
    headers: ["点位", "名称", "状态", "功能分", "识别模型", "最近打卡"],
    rows: data.map((r) => [
      r.点位编号,
      r.点位名称,
      r.状态,
      r["功能分（100）"] || "—",
      r.识别模型 || "—",
      r.时间 || "—",
    ]),
    note:
      "明显不符 " +
      count("明显不符") +
      " 项，待复核 " +
      count("待复核") +
      " 项。最终验收及结构安全仍需负责人到场核实。",
  };
}

function printBatch(dir) {
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && /\.pdf$/i.test(f.name))
    .map((f) => f.name)
    .sort();
  requireValid(files.length && files.length <= 500);
  const rows = files.map((file) => {
    const pdf = read(join(dir, file), "latin1");
    const info = pdf.match(
      /\/Subject <FEFF([\da-f]+)> \/Producer \(Fengniao Print Studio\)/i,
    );
    requireValid(pdf.startsWith("%PDF-1.7") && info);
    const subject = Buffer.from(info[1], "hex").swap16().toString("utf16le");
    const box = (type) => {
      const raw = pdf
        .slice(0, 1500)
        .match(new RegExp("/" + type + " +\\[([^\\]]+)\\]"));
      requireValid(raw);
      const v = raw[1].split(/\s+/).map((n) => (Number(n) * 25.4) / 72);
      requireValid(v.length === 4 && v.every(Number.isFinite));
      return v;
    };
    const t = box("TrimBox"),
      b = box("BleedBox");
    const f = (x) => Math.round(x * 100) / 100;
    const margins = t.map((v, i) => f(i < 2 ? v - b[i] : b[i] - v));
    const count = (pdf.match(/^[\d.]+ [\d.]+ m [\d.]+ [\d.]+ l S$/gm) || [])
      .length;
    const [id, name] = subject.split(/\s+\/\s+/);
    // 新版标注带材质门槛“120 PPI ≥ 72”；旧版只有“360 PPI”，按纸品 300 核对。
    const level = subject.match(/(\d+) PPI(?: ≥ (\d+))?$/);
    const ppi = Number(level?.[1] || 0);
    const need = Number(level?.[2] || 300);
    const ok =
      file === id + ".pdf" &&
      count === 8 &&
      ppi >= need &&
      margins.every((m) => m === margins[0] && m > 0) &&
      t[2] > t[0] &&
      t[3] > t[1];
    return [
      file,
      name,
      f(t[2] - t[0]) + " × " + f(t[3] - t[1]),
      [...new Set(margins)].join(" / "),
      ppi + " / " + need,
      count,
      ok ? "一致" : "待核",
    ];
  });
  const passed = rows.filter((r) => r.at(-1) === "一致").length;
  return {
    title: "印刷出件核验",
    name: "批量 PDF 交付检查",
    cards: [
      ["成品文件", rows.length + " 份"],
      ["规则一致", passed + " 份"],
      ["待核", rows.length - passed + " 份"],
      ["低于材质门槛", rows.filter((r) => { const [a, b] = String(r[4]).split(" / ").map(Number); return a < b; }).length + " 份"],
    ],
    section: "成品明细",
    description: "读取成品框与出血框，长度单位为毫米",
    headers: [
      "文件名",
      "物料",
      "净尺寸",
      "单边出血",
      "PPI / 门槛",
      "裁切线",
      "核对",
    ],
    rows,
    note: "核对编号、成品框、四边出血、分辨率标注与八条裁切线。色彩、材质适用性和印厂要求需另行确认。",
  };
}

const functions = {
  26: planning,
  27: quotation,
  28: inspection,
  29: printBatch,
};
export function review(id, file) {
  requireValid(Object.hasOwn(functions, id) && file);
  return functions[id](file);
}
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const css = read(new URL("./review.css", import.meta.url));
export function render(id, d) {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>蜂鸟 · ${esc(d.title)}</title><style>${css}</style>
<header><div><strong><b>◢</b> 蜂鸟工作台</strong><span>交付复核后台</span><small>本机只读</small></div></header>
<main><p class="label">SAIG　/　${esc(id)}</p><h1>${esc(d.title)}</h1><p>${esc(d.name)}</p>
<section>${d.cards.map(([k, v]) => `<article>${esc(k)}<strong>${esc(v)}</strong></article>`).join("")}</section>
<div class="sheet"><h2>${esc(d.section)}<span>${esc(d.description)}</span></h2>
<table><thead><tr>${d.headers.map((h) => "<th>" + esc(h) + "</th>").join("")}</tr></thead>
<tbody>${
    d.rows
      .map(
        (row) =>
          "<tr>" + row.map((x) => "<td>" + esc(x) + "</td>").join("") + "</tr>",
      )
      .join("") ||
    '<tr><td colspan="' + d.headers.length + '">未发现差异</td></tr>'
  }</tbody></table>
<footer>${esc(d.note)}</footer></div><p class="hint">根据本机导出文件核对，刷新页面可重新读取。</p></main></html>`;
}
export function createReviewServer(id, file) {
  review(id, file);
  const server = createServer((req, res) => {
    if (
      req.headers.host !== "127.0.0.1:" + server.address().port ||
      req.method !== "GET" ||
      req.url !== "/"
    ) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    );
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    try {
      res.end(render(id, review(id, file)));
    } catch {
      res.writeHead(422);
      res.end("无法读取本次导出的文件，请检查后刷新。");
    }
  });
  return server;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , id, file] = process.argv;
  try {
    const server = createReviewServer(id, file);
    server.listen(0, "127.0.0.1", () =>
      console.log(
        "本机复核后台 http://127.0.0.1:" + server.address().port + "/",
      ),
    );
  } catch {
    console.error(
      "请确认文件格式。用法 node scripts/review.mjs 题号 项目JSON或复核JSON或进度CSV或解压后的PDF目录",
    );
    process.exitCode = 1;
  }
}
