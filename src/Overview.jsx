import React, { useEffect, useState } from "react";
import { ArrowRight, CircleCheck, CircleDashed, CircleAlert, Clock, LockKeyhole } from "lucide-react";
import { plan, bill, money } from "./engine";
import { projectQuote } from "./quoteSeed.js";
import { quoteCore } from "./quoteAudit.js";
import { inspectionStore, projectKey } from "./execution.js";
import { STATES, inspectionStatus, quoteStatus, printStatus, loopRows, summarize, minutes } from "./loopStatus.js";

// 现场验收工具把记录存在同源 IndexedDB，这里只读，不改动。
function readInspection(key) {
  return new Promise((done) => {
    let req;
    try {
      req = indexedDB.open("fengniao-inspection-v1", 1);
    } catch {
      return done(null);
    }
    req.onupgradeneeded = () => req.result.createObjectStore("local");
    req.onerror = () => done(null);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const r = db.transaction("local").objectStore("local").get(key);
        r.onsuccess = () => { done(r.result || null); db.close(); };
        r.onerror = () => { done(null); db.close(); };
      } catch {
        done(null);
        db.close();
      }
    };
  });
}
function readPrint(key) {
  try {
    return JSON.parse(localStorage.getItem("fengniao-print:" + key) || "null");
  } catch {
    return null;
  }
}
const yuan = (fen) => (fen == null ? "待询价" : money(fen));
const Mark = ({ state }) =>
  state === "done" ? <CircleCheck className="ok" /> : state === "warn" ? <CircleAlert className="warn" /> : <CircleDashed className="todo" />;
const Pill = ({ state, children }) => <span className={"pill " + (state || "empty")}>{children}</span>;

export function Overview({ p, onGo, hasRender }) {
  const [saved, setSaved] = useState(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      readInspection(inspectionStore(p)).then((inspection) => {
        if (live) setSaved({ key: projectKey(p), inspection, print: readPrint(projectKey(p)) });
      });
    load();
    // 印刷工具在同源 iframe 中写入 localStorage，会触发本页的 storage 事件。
    const onStorage = (e) => e.key?.startsWith("fengniao-print:") && load();
    addEventListener("storage", onStorage);
    addEventListener("focus", load);
    return () => {
      live = false;
      removeEventListener("storage", onStorage);
      removeEventListener("focus", load);
    };
  }, [p]);
  // 切换项目后，新项目的记录读回来之前不显示上一个项目的状态（两个项目共用 A-01 这类编号）。
  const mine = saved?.key === projectKey(p) ? saved : null;
  const geo = plan(p), fees = bill(p);
  let quote = null;
  try {
    const { data } = projectQuote(p);
    quote = quoteStatus(data, quoteCore().audit(data));
  } catch {
    quote = null;
  }
  const inspection = inspectionStatus(p, mine?.inspection);
  const print = printStatus(p, mine?.print);
  const rows = loopRows(p, { quote, inspection, print });
  const demo = p.key !== "C";
  const took = minutes(p.timing);
  const seats = geo.chairs.length;
  const steps = [
    {
      tab: 0, no: "资料", title: "客户资料",
      state: demo || (p.photo && p.base && p.brief) ? "done" : "todo",
      metric: p.w + " × " + p.d + " m · " + p.n + " 人",
      lines: [
        demo ? "示例场地照片与平面图" : ["场地照片", "平面图", "客户需求"].map((t, i) => t + ([p.photo, p.base, p.brief][i] ? " ✓" : " 待补")).join("　"),
        p.budget ? "预算 " + money(p.budget * 100) : "预算待定",
      ],
      go: "项目资料",
    },
    {
      tab: 1, no: "#26", title: "布置方案",
      state: geo.issues.length ? "warn" : hasRender && seats >= p.n ? "done" : "doing",
      metric: geo.zones.length + " 个分区 · " + seats + " 席",
      lines: [
        geo.issues.length ? geo.issues[0] : "点位图、效果图、物料清单、报价单已出齐",
        (hasRender ? "效果图已标注“示意”" : "效果图待生成") + " · 物料 " + fees.list.length + " 项",
        took != null ? "四项初稿用时 " + (took < 1 ? "不到 1 分钟" : Math.round(took) + " 分钟") + (took <= 30 ? "（≤ 30 分钟）" : "（超过 30 分钟）") : demo ? "示例项目，预置成品" : "从新建到出齐的用时将在生成后记录",
      ],
      go: "平面布局",
    },
    {
      tab: 4, no: "#27", title: "报价复核",
      state: !quote ? "todo" : quote.ok ? "done" : quote.total == null ? "todo" : "warn",
      metric: quote?.total != null ? money(quote.total) : yuan(fees.total),
      lines: quote
        ? [
            "明细匹配 " + quote.matched + " / " + quote.needs + " 项",
            quote.ok ? "合计、税点与大写复核通过" : quote.issues + " 项待处理" + (quote.whole.length ? "（含" + [...new Set(quote.whole)].join("、") + "）" : ""),
          ]
        : ["报价尚未生成"],
      go: "报价与复核",
    },
    {
      tab: 5, no: "#28", title: "现场验收",
      state: inspection.done === inspection.all ? "done" : inspection.diff ? "warn" : inspection.done || inspection.review ? "doing" : "todo",
      metric: inspection.percent + "% · " + inspection.done + " / " + inspection.all,
      lines: [
        "明显不符 " + inspection.diff + " · 待复核 " + inspection.review + " · 缺项 " + inspection.empty,
        inspection.opened ? "按同一编号打卡，照片仅限项目内部" : "尚未开始打卡",
      ],
      go: "现场验收",
    },
    {
      tab: 6, no: "#29", title: "印刷出件",
      // 正式项目用示例稿导出的 PDF 只算进行中，换成定稿后才算完成；模拟项目本身就用内置示例稿。
      state: print.total && print.done >= print.total && (demo || !print.demo) ? "done" : print.ready || print.done ? "doing" : "todo",
      metric: print.done + " / " + print.total + " 件已出 PDF",
      lines: [
        print.opened ? "通过预检 " + print.ready + " / " + print.total + (print.demo ? (demo ? " · 内置示例稿" : " · 含示例稿，需换定稿") : "") : "打开后按材质自动预检",
        print.at ? "最近导出 " + new Date(print.at).toLocaleString("zh-CN", { hour12: false, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "文件按编号命名，如 D-01-P1.pdf",
      ],
      go: "印刷出件",
    },
  ];
  // 新建项目在导入双图、填写需求前只有占位参数，各环节一律显示“待资料”，不给出数字。
  if (p.unconfigured)
    steps.forEach((s, i) => {
      s.state = "todo";
      if (i) {
        s.metric = "待资料";
        s.lines = ["导入场地照片、平面图并填写需求后自动生成"];
      } else {
        s.metric = "待填写";
        s.lines[1] = "场地尺寸、人数、预算待填写";
      }
    });
  const finished = steps.filter((s) => s.state === "done").length;
  return (
    <section className="overview">
      <div className="ov-head">
        <div>
          <p className="eyebrow"><LockKeyhole size={14} /> {demo ? "模拟项目" : "项目内部"} · 一套物料编号贯通四个环节</p>
          <h2>{p.name}</h2>
        </div>
        <div className="ov-score">
          <b>{finished}</b>/{steps.length}<small>环节完成</small>
        </div>
      </div>
      <ol className="ov-loop">
        {steps.map((s, i) => (
          <li key={s.no} className={s.state}>
            <div className="ov-step">
              <span className="no">{s.no}</span>
              <Mark state={s.state} />
            </div>
            <h3>{s.title}</h3>
            <strong>{s.metric}</strong>
            {s.lines.map((t) => <p key={t}>{t}</p>)}
            <button className="link" onClick={() => onGo(s.tab)}>
              打开{s.go} <ArrowRight size={14} />
            </button>
            {i < steps.length - 1 && <ArrowRight className="ov-arrow" />}
          </li>
        ))}
      </ol>
      {p.unconfigured ? (
        <p className="sub ov-legend">一码贯通明细会在方案生成后出现：每件物料一行，横向看报价、现场验收与印刷件。</p>
      ) : <div className="ov-table">
        <div className="bar minor">
          <h3>一码贯通明细 <span className="tag">{rows.length} 项</span></h3>
          <span className="sub"><Clock size={14} /> 报价按当前报价单实时复核；验收与印刷读取各工具在本机的最近记录</span>
        </div>
        <table className="grid coded">
          <thead>
            <tr>{["编号", "物料 / 检查项", "规格 · 数量", "报价", "现场验收", "印刷件"].map((h) => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const own = summarize(r.inspect);
              const printed = summarize(r.printInspect);
              return (
                <tr key={r.code}>
                  <td className="code">{r.code}</td>
                  <td>{r.name}</td>
                  <td>{r.spec}{r.qty ? " · " + r.qty : ""}</td>
                  <td>
                    {r.safety ? <span className="sub">不计价</span> : (
                      <>
                        {r.supplied ? "客户自带" : yuan(r.cost)}{" "}
                        {r.quote?.length ? <Pill state="diff">{[...new Set(r.quote)].join("、")}</Pill> : quote?.ok ? <Pill state="done">已复核</Pill> : null}
                      </>
                    )}
                  </td>
                  <td>{r.service ? <span className="sub">服务项，不打卡</span> : own ? <Pill state={own.state}>{own.text}</Pill> : <span className="sub">—</span>}</td>
                  <td>
                    {r.prints.length ? (
                      <>
                        {r.prints.length} 件 · 已出 {r.printed}
                        {printed && printed.state !== "empty" && <> <Pill state={printed.state}>安装{printed.text}</Pill></>}
                      </>
                    ) : <span className="sub">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="sub ov-legend">验收状态：{Object.values(STATES).join(" · ")}。效果图均为示意；报价、照片与设计稿只在本机和项目内部使用。</p>
      </div>}
    </section>
  );
}
