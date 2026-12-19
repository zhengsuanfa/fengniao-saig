import { sceneLayout } from "../site";
import { projectMetaOf } from "../projectSnapshot.js";
import { HistoryButton } from "../History";
import { remember } from "../historyStore";
import React, { useState, useEffect, useRef } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  FlaskConical, FileText,
  CircleHelp,
  PanelLeft,
  SquarePen,
  FolderOpen,
  MessageSquare,
  LayoutDashboard,
  ImagePlus,
  Map,
  SlidersHorizontal,
  LoaderCircle,
  X,
  ArrowLeftRight,
  Printer,
  Square,
  Boxes,
  Calculator,
  ArrowRight,
  Image as Picture,
} from "lucide-react";
import { Logo } from "../Output";
import { Proposal } from "../proposal/Book";
import { proposalStale, writeProposal } from "../proposal/ai.js";
import { Floor, Scene, aiPhoto } from "../visual";
import { bill, plan, money, signature } from "../engine";
import { vision } from "../assistant";
import { playIntro } from "../intro/start";
import {
  inputs,
  fieldsOf,
  proposalFrom,
  designBrief,
  summaryFor,
  classifyFiles,
} from "./draft";
import { Gripper } from "./Resize";
import mark from "../assets/flight-mark.png";
import "./home.css";

const parts = [
  ["photo", "场地照片", ImagePlus],
  ["base", "平面图", Map],
];
const shortName = (s) => (s?.length > 20 ? s.slice(0, 18) + "…" : s);
function Spinner({ text, stop, step }) {
  const [seconds, count] = useState(0);
  useEffect(() => {
    const now = Date.now(),
      id = setInterval(
        () => count(Math.floor((Date.now() - now) / 1000)),
        1000,
      );
    return () => clearInterval(id);
  }, []);
  return (
    <div className="fn-progress" role="status">
      <div className="fn-track" aria-hidden="true">
        {["需求", "排布", "效果图", "物料", "报价"].map((title, i) => (
          <span
            key={title}
            className={step > i ? "done" : step === i ? "now" : ""}
          >
            {title}
          </span>
        ))}
      </div>
      <div className="fn-working">
        <LoaderCircle />
        {text}
        <small>{seconds} 秒</small>
        <button onClick={stop}>
          <Square />
          停止等待
        </button>
      </div>
    </div>
  );
}
function Step({ children, label, Icon, open }) {
  return (
    <div className="fn-step">
      <button className="fn-step-top" disabled={!open} onClick={open}>
        <Icon />
        {label}
        {open && <ArrowUpRight />}
      </button>
      {children}
    </div>
  );
}
function Result({ p, step, open, notes, issue, preview }) {
  const g = plan(p),
    q = step >= 4 ? bill(p) : null;
  return (
    <div className="fn-steps">
      <div className="fn-answer">
        <Logo />
        <div>
          <strong>{p.name}</strong>
          <p>{p.concept}</p>
          <small>
            {p.w} × {p.d} m　·　{p.n} 人　·　
            {p.budget ? "预算 " + money(p.budget * 100) : "预算待定"}
          </small>
        </div>
      </div>
      {notes?.evidence && (
        <div className="fn-check">图纸与尺寸核对　{notes.evidence}</div>
      )}
      {notes?.conflicts?.length > 0 && (
        <div className="fn-check">文字与模型不一致　{notes.conflicts.join("；")}。如不对，请在输入框写明后重发或手填。</div>
      )}
      {notes?.assumed?.length > 0 && (
        <div className="fn-check">默认值，待确认　{notes.assumed.join("、")}</div>
      )}
      {g.issues.length > 0 ? (
        <div className="fn-warn">
          {g.issues.join(" ")}
          <button onClick={() => open(0)}>进入工作台调整</button>
        </div>
      ) : (
        <>
          {step >= 2 && (
            <Step
              label={
                "平面布局 · " + g.chairs.length + " 席 / " + g.rows + " 排"
              }
              Icon={Map}
              open={open && (() => open(1))}
            >
              <div className="fn-plans">
                <div>
                  <Floor p={p} raw />
                  <small>原始点位图</small>
                </div>
                <div>
                  <Floor p={p} />
                  <small>功能分区图</small>
                </div>
              </div>
            </Step>
          )}
          {step >= 3 && (
            <Step
              label={(aiPhoto(p) ? "现场效果图" : "现场透视排布") + " · 示意"}
              Icon={Picture}
              open={open && (() => open(2))}
            >
              <div className="fn-result-view">
                <Scene p={p} />
              </div>
              {p.calibration && aiPhoto(p) && <small>原照合成 · AI 主视觉 · 布置按点位投影，实际尺寸以复核后的平面图为准</small>}
              {p.historyNote && aiPhoto(p) && (
                <small role="status"> · {p.historyNote}</small>
              )}
              {issue && <div className="fn-warn">{issue}</div>}
            </Step>
          )}
          {step >= 4 && (
            <Step
              label={"物料清单 · " + q.goods.length + " 项"}
              Icon={Boxes}
              open={open && (() => open(3))}
            >
              <div className="fn-lines">
                {q.goods.slice(0, 3).map((row) => (
                  <div key={row.id}>
                    <span>{row.name}</span>
                    <span>{row.spec}</span>
                    <b>
                      {row.q} {row.unit}
                    </b>
                  </div>
                ))}
              </div>
            </Step>
          )}
          {step >= 5 && (
            <Step
              label={q.missing.length ? "报价与复核 · 待补单价" : q.tax == null ? "报价与复核 · 待填税率" : "活动报价 · 含税估算"}
              Icon={Calculator}
              open={open && (() => open(4))}
            >
              <div className="fn-amount">
                <strong>{!q.missing.length && q.total == null ? "待确认税率" : money(q.total)}</strong>
                <span>
                  {q.missing.length ? q.missing.length+" 项待询价" : q.tax == null ? "税率待确认" : !p.budget
                    ? "预算待定"
                    : q.balance < 0
                      ? "超出预算 " + money(-q.balance)
                      : "预算余量 " + money(q.balance)}
                </span>
              </div>
              <small>
                {q.missing.length ? "打开「报价与复核」，填写单价与税率。客户自带物料不计租金。" : "按项目价格表逐项计算，含策划、运输及现场执行。"}
              </small>
            </Step>
          )}
          {step >= 5 && notes?.questions?.length > 0 && (
            <details className="fn-check">
              <summary>待复核事项 · {notes.questions.length}</summary>
              {notes.questions.map((q, i) => (
                <p key={i}>{q}</p>
              ))}
            </details>
          )}
          {open && (
            <div className="fn-results-actions">
              <button className="ghost" onClick={preview}>
                <Printer />
                预览与导出 PDF
              </button>
              <button className="blue" onClick={() => open(1)}>
                进入工作台调整 <ArrowRight />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
const nextPaint = () =>
  new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
export function Home({
  openHistory,
  visible,
  projects,
  conn,
  saveProject,
  enter,
  readFile,
  loadProject,
  currentKey,
}) {
  const [mini, collapse] = useState(false),
    [menu, toggle] = useState(false),
    [side, resize] = useState(234);
  const [show, setShow] = useState(false),
    [files, attach] = useState({}),
    [text, write] = useState(""),
    [values, edit] = useState({}),
    [pass, unlock] = useState("");
  const [error, warn] = useState(""),
    [hover, drag] = useState(false),
    [busy, work] = useState(""),
    [stage, publish] = useState(null);
  const [id, select] = useState(""),
    [logs, record] = useState({}),
    [reading, read] = useState(false),
    [help, guide] = useState(false);
  const [message, setMessage] = useState(""),
    [size, grow] = useState(0),
    [column, setColumn] = useState(766);
  const proposalRef = useRef();
  const panel = useRef(),
    area = useRef(),
    task = useRef(),
    helpBox = useRef(),
    pending = useRef(null);
  const current = projects[id],
    log = logs[id],
    active = !!busy || reading,
    view = stage?.project || current;
  const already = !!current,
    chat = !!(view || message);
  const entries = Object.keys(projects)
    .filter((k) => k.startsWith("draft-"))
    .reverse();
  // 提案文字默认由 SAIG 撰写（与工作台“导出提案”同一逻辑），失败时用模板并在页脚标注。
  async function previewProposal() {
    if (current && conn?.ready && !conn.protected && proposalStale(current) && !active) {
      work("正在请 SAIG 撰写提案文字");
      try {
        saveProject(id, { ...current, proposalText: await writeProposal(current) });
      } catch (e) {
        warn(e.message + " 本次使用模板文案。");
      } finally {
        work("");
      }
    }
    proposalRef.current?.show();
  }
  const open = (k, t = 0) => {
    if (active) return;
    toggle(false);
    enter(k, t);
  };
  const flip = () =>
    matchMedia("(max-width: 780px)").matches ? toggle(!menu) : collapse(!mini);
  function reset(k = "") {
    if (active) return;
    const p = projects[k];
    attach(
      p
        ? {
            photo: { name: "场地原照", src: p.photo },
            base: { name: "场地底图", src: p.base },
          }
        : {},
    );
    edit({});
    setShow(false);
    write("");
    warn("");
    select(k);
    toggle(false);
    publish(null);
    setMessage("");
    pending.current = null;
    requestAnimationFrame(() => area.current?.focus({ preventScroll: true }));
  }
  useEffect(() => {
    if (!visible) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        toggle(false);
        guide(false);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [visible]);
  useEffect(() => {
    if (help) helpBox.current?.showModal();
    else helpBox.current?.close();
  }, [help]);
  useEffect(() => {
    if (!visible) return;
    if (
      currentKey.startsWith("draft-") &&
      currentKey !== id &&
      projects[currentKey]?.base
    ) {
      reset(currentKey);
      return;
    }
    if (id && projects[id])
      attach({
        photo: { name: "场地原照", src: projects[id].photo },
        base: { name: "场地底图", src: projects[id].base },
      });
  }, [visible]);
  useEffect(() => {
    if (!panel.current || !visible) return;
    const el = panel.current;
    if (!chat) {
      el.scrollTop = 0;
      return;
    }
    if (stage || busy || error || (!message && log && el.scrollTop > 0))
      el.scrollTo({
        top: el.scrollHeight,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    else if (!active) el.scrollTop = 0;
  }, [busy, stage?.step, error, id, visible]);
  async function pick(list, slot) {
    if (active || !list?.length) return;
    read(true);
    warn("");
    pending.current = null;
    try {
      const docs=[...list].filter(f=>/\.txt$/i.test(f.name));
      let instructions;
      if(docs.length){
        if(docs.length>1||docs[0].size>12000) throw Error("请选择一份 UTF-8 活动需求 TXT。");
        instructions=(await docs[0].text()).trim();
        if(!instructions||instructions.length>1500||instructions.includes("\uFFFD")) throw Error("请提供 1 至 1500 字的 UTF-8 需求文本。");
      }
      const pics=[...list].filter(f=>!docs.includes(f));
      const chosen = pics.length ? classifyFiles(pics, slot, files) : {};
      const saved = await Promise.all(
        Object.entries(chosen).map(async ([k, f]) => [
          k,
          { name: f.name, src: await readFile(f) },
        ]),
      );
      if(instructions) write(instructions);
      attach({ ...files, ...Object.fromEntries(saved) });
    } catch (e) {
      warn(e.message);
    } finally {
      read(false);
    }
  }
  const stop = () => task.current?.abort();
  async function submit() {
    if (active || task.current) return;
    warn("");
    // 记录从提交资料到四样初稿出齐的用时，项目总览据此核对“30 分钟内出齐”。
    const started = Date.now();
    const brief =
      text.trim() ||
      (already && Object.values(values).some(Boolean)
        ? "根据我填写的参数调整方案。"
        : "");
    const absent = parts.filter(([k]) => !files[k]?.src).map(([, label]) => label);
    if (!brief) absent.push("活动需求");
    if (absent.length) {
      warn("还需要" + absent.join("、") + "，补充后就可以生成。");
      return;
    }
    if (!conn?.ready) {
      warn(conn?.error || "正在连接智能体，请稍后再试。");
      return;
    }
    if (conn.protected && !/^[!-~]{16,256}$/.test(pass.trim())) {
      warn("请输入团队访问码。");
      setShow(true);
      return;
    }
    const ac = new AbortController();
    task.current = ac;
    let job = null,
      filesSent,
      notes,
      problem = "",
      changes,
      progress = 0;
    const post = async (type, body) => {
      const limit = type === "render" ? conn.renderTimeout : conn.timeout;
      const res = await fetch("/api/saig", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(conn.protected ? { "X-Team-Access": pass.trim() } : {}),
        },
        body: JSON.stringify({ task: type, ...body, images: filesSent }),
        signal: AbortSignal.any([
          ac.signal,
          AbortSignal.timeout((limit || 90000) + 7000),
        ]),
      });
      const ans = await res.json().catch(() => null);
      if (!res.ok || !ans)
        throw Error(
          ans?.error?.message || "智能体没有返回有效结果，请检查服务。",
        );
      return ans;
    };
    const reveal = async (step, label) => {
      progress = step;
      publish({ project: job, step, notes, issue: problem });
      work(label);
      await nextPaint();
      const last = panel.current?.querySelector(
        step === 1 ? ".fn-answer" : ".fn-step:last-of-type",
      );
      if (last && step < 5 && last.getAnimations)
        await Promise.allSettled(last.getAnimations().map((a) => a.finished));
    };
    try {
      const manual = fieldsOf(values);
      work("正在处理两张附件");
      setMessage(brief);
      publish(null);
      setShow(false);
      filesSent = await Promise.all([
        vision(files.photo.src),
        vision(files.base.src),
      ]);
      if (ac.signal.aborted) return;
      if (
        pending.current?.brief === brief &&
        pending.current.current === current
      )
        notes = pending.current.notes;
      else {
        work("正在识别场地、平面图和客户需求");
        const out = await post("intake", {
          input: brief,
          context: JSON.stringify({
            previous: summaryFor(current),
            manual,
            unit: "米、元、人",
          }),
        });
        notes = out.proposal;
        if (!notes || !notes.patch)
          throw Error("请重启新版后端以使用首页智能体。");
      }
      if (ac.signal.aborted) return;
      pending.current = { brief, notes, current };
      const result = proposalFrom({
        current,
        brief,
        files,
        proposal: notes,
        overrides: manual,
      });
      if (!result.project) {
        setShow(true);
        edit(
          Object.fromEntries(
            Object.keys(inputs).map((k) => [k, result.facts[k] || ""]),
          ),
        );
        warn(
          result.problem ||
            "还缺" +
              result.missing.map((k) => inputs[k][0]).join("、") +
              "。补全后继续，已读的两张图会保留。",
        );
        return;
      }
      notes = { ...notes, conflicts: result.conflicts, assumed: result.assumed };
      job = {...result.project,uid:current?.uid||crypto.randomUUID()};
      changes = Object.keys(manual)
        .map((k) => inputs[k][0] + " " + manual[k] + inputs[k][1])
        .join(" · ");
      await reveal(1, "正在校核场地边界和座位");
      await reveal(
        2,
        job.custom ? "正在匹配已生成的效果图" : "正在根据两张图生成现场效果图",
      );
      if (!job.custom && !ac.signal.aborted) {
        try {
          if(!conn.preserveVenue)throw Error("当前服务不支持原照合成，未提交出图，请启动新版后端");
          const input = designBrief(job);
          const out = await post("render", {
            input,
            brief: job.brief.slice(-2000),
            projectName: job.name.slice(0, 150),
            source: "home",
            preserveVenue:true, layout:sceneLayout(job), meta:projectMetaOf(job),
          });
          if (out.mode !== "locked" || !/^data:image\/webp;base64,/.test(out.image))
            throw Error("未取得可用的效果图。");
          job = {
            ...job,
            custom: out.image,
            calibration:out.calibration,
            linked: signature(job),
            historyNote: await remember(out, {
              input,
              brief: job.brief.slice(-2000),
              images: filesSent,
              projectName: job.name,
              source: "home",
            }),
            renderedBy: out.model,
            renderBrief: input,
          };
        } catch (e) {
          problem =
            (ac.signal.aborted
              ? "已停止等待出图。"
              : e.name === "TimeoutError"
                ? "等待效果图超时。"
                : e.message.replace(/[。.]+$/, "") + "。") +
            "当前为本地透视示意。请先核对出图记录和额度，系统不会自动重试。";
        }
      } else if (ac.signal.aborted) problem = "已停止出图，保留透视示意。";
      await reveal(3, "正在按舞台和座位计算用量");
      await reveal(4, "正在核对价格表和含税合计");
      const key = id || "draft-" + Date.now();
      const line = { text: brief, changes, notes, issue: problem };
      record((all) => ({
        ...all,
        [key]: {
          ...line,
          history: log
            ? [
                ...(log.history || []),
                {
                  text: log.text,
                  changes: log.changes,
                  summary: log.notes?.summary,
                },
              ].slice(-10)
            : [],
        },
      }));
      job = { ...job, timing: { start: started, done: Date.now() } };
      saveProject(key, job);
      select(key);
      write("");
      edit({});
      pending.current = null;
      publish(null);
    } catch (e) {
      if (!ac.signal.aborted)
        warn(
          e.name === "TimeoutError"
            ? "等待识别超时，请稍后再试。"
            : e.message || "暂时无法生成。",
        );
    } finally {
      if (ac.signal.aborted && !progress) warn("已停止等待，资料已保留。");
      setMessage("");
      task.current = null;
      work("");
    }
  }
  if (!visible) return null;
  const toolbar = (
    <div className="fn-composer">
      {error && (
        <div className="fn-warn" role="alert">
          {error}
        </div>
      )}
      <div className={"fn-box" + (hover ? " fn-hover" : "")}>
        {Object.keys(files).length > 0 && !busy && (
          <div className="fn-picks">
            {parts.map(
              ([k, label]) =>
                files[k] && (
                  <div className="fn-file" key={k}>
                    <img alt={label + "预览"} src={files[k].src} />
                    <div>
                      {label}
                      <small>{shortName(files[k].name)}</small>
                    </div>
                    <button
                      disabled={active}
                      aria-label={"移除" + label}
                      onClick={() => {
                        const o = { ...files };
                        delete o[k];
                        attach(o);
                        pending.current = null;
                      }}
                    >
                      <X />
                    </button>
                  </div>
                ),
            )}
            {files.photo && files.base && (
              <button
                className="fn-swap"
                aria-label="互换两张图片"
                title="互换两张图片"
                disabled={active}
                onClick={() => {
                  attach({ base: files.photo, photo: files.base });
                  pending.current = null;
                }}
              >
                <ArrowLeftRight />
              </button>
            )}
          </div>
        )}
        {show && (
          <div className="fn-fields">
            {Object.entries(inputs).map(([k, [label, unit]]) => (
              <label key={k}>
                {label}（{unit}）
                <input
                  type="number"
                  disabled={active}
                  placeholder={
                    current?.[k] || (k === "budget" ? "选填" : "自动识别")
                  }
                  value={values[k] ?? ""}
                  onChange={(e) => {
                    edit({ ...values, [k]: e.target.value });
                    warn("");
                  }}
                />
              </label>
            ))}
            {conn?.protected && (
              <label className="fn-team">
                团队访问码
                <input
                  type="password"
                  autoComplete="off"
                  value={pass}
                  onChange={(e) => unlock(e.target.value)}
                />
              </label>
            )}
          </div>
        )}
        <textarea
          ref={area}
          disabled={active}
          rows={2}
          maxLength={1500}
          aria-label="活动需求"
          value={text}
          style={size ? { height: size } : undefined}
          onChange={(e) => {
            write(e.target.value);
            warn("");
          }}
          placeholder={
            already
              ? "继续告诉我想怎么改，例如减少到 80 人，取消合影墙…"
              : "粘贴客户的活动需求，或拖入原照、平面图和需求 TXT…"
          }
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              pick(e.clipboardData.files);
            }
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              e.keyCode !== 229
            ) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="fn-controls">
          {parts.map(([k, title, Icon]) => (
            <label key={k} className={files[k] ? "filled" : ""}>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={active}
                aria-label={"上传" + title}
                onChange={(e) => {
                  pick(e.target.files, k);
                  e.target.value = "";
                }}
              />
              {files[k] ? <Check /> : <Icon />}
              {title}
            </label>
          ))}
          <label className={text.trim()?"filled":""} title="导入客户需求 TXT">
            <input type="file" accept=".txt,text/plain" disabled={active} aria-label="上传客户需求" onChange={e=>{pick([...e.target.files]);e.target.value=""}}/>
            {text.trim()?<Check/>:<FileText/>}需求
          </label>
          <button
            className="fn-settings"
            aria-label="场地参数"
            aria-expanded={show}
            onClick={() => setShow(!show)}
            disabled={active}
          >
            <SlidersHorizontal />
            <span>参数</span>
          </button>
          <button
            aria-label="生成方案"
            title="生成方案 · Enter"
            className="fn-send"
            onClick={submit}
            disabled={active}
          >
            {active ? <LoaderCircle /> : <ArrowUp />}
          </button>
        </div>
        {["左", "右"].map((name, i) => (
          <Gripper
            key={i}
            extra={i ? "fn-right" : "fn-left"}
            label={"调整对话框" + name + "边界"}
            reverse={!i}
            min={228}
            max={() => Math.max(228, (panel.current.clientWidth - 70) / 2)}
            read={(h) => h.parentElement.clientWidth / 2}
            change={(v) => setColumn(v * 2)}
            reset={() => setColumn(766)}
          />
        ))}
        <Gripper
          axis="y"
          label="调整输入框高度"
          min={52}
          max={() => innerHeight * 0.35}
          read={() => area.current.clientHeight}
          change={grow}
          reset={() => grow(0)}
        />
      </div>
      {(text || files.photo || files.base || chat) && (
        <div className="fn-privacy">
          {busy
            ? conn?.history === "disk"
              ? "已提交的出图任务会在本机后台继续，请到生成历史查看结果。"
              : "请等成图保存后再离开。停止等待仍可能消耗额度。"
            : "双图和需求将交给 SAIG 分析。出图消耗额度，价格和验收资料留在本机。"}
        </div>
      )}
    </div>
  );
  return (
    <div
      hidden={!visible}
      className={
        "fn-home" + (mini ? " fn-mini" : "") + (menu ? " fn-mobile-menu" : "")
      }
      style={{ "--side": side + "px", "--fn-column": column + "px" }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          drag(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) drag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        drag(false);
        pick(e.dataTransfer.files);
      }}
    >
      <button
        className="fn-shade"
        aria-label="收起菜单"
        onClick={() => toggle(false)}
      />
      <aside className="fn-library">
        <div className="fn-row">
          <button className="fn-logo" onClick={playIntro} title="重播启动动画">
            <Logo />
            蜂鸟创意
          </button>
          <button className="fn-fold" aria-label="收起侧栏" onClick={flip}>
            <PanelLeft />
          </button>
        </div>
        <button className="fn-new" disabled={active} onClick={() => reset()}>
          <SquarePen />
          新建方案
        </button>
        <label className="fn-import">
          <FolderOpen />
          打开项目文件
          <input
            aria-label="导入项目文件"
            type="file"
            accept=".json"
            disabled={active}
            onChange={async (e) => {
              const file = e.target.files[0];
              e.target.value = "";
              if (file) {
                toggle(false);
                await loadProject(file);
              }
            }}
          />
        </label>
        <div className="fn-subhead">当前会话</div>
        <div className="fn-recent">
          {!current && (
            <button
              className="selected"
              onClick={() => {
                toggle(false);
                area.current?.focus();
              }}
            >
              <MessageSquare />
              新方案
            </button>
          )}
          {entries.map((k) => (
            <button
              key={k}
              className={k === id ? "selected" : ""}
              disabled={active}
              onClick={() => {
                reset(k);
                panel.current.scrollTop = 0;
              }}
            >
              <MessageSquare />
              <span>{projects[k].name}</span>
            </button>
          ))}
        </div>
        <div className="fn-foot">
          <button onClick={() => guide(true)}>
            <CircleHelp />
            使用说明
          </button>
          <small>效果图自动保存到生成历史，完整项目请另存</small>
        </div>
        <Gripper
          label="调整首页侧栏宽度"
          min={182}
          max={() => Math.min(440, innerWidth * 0.4)}
          read={() => side}
          change={resize}
          reset={() => resize(234)}
        />
      </aside>
      <div className="fn-space">
        <div className="fn-top">
          <button className="fn-unfold" aria-label="展开侧栏" onClick={flip}>
            <PanelLeft />
          </button>
          <div
            className="fn-statusbox"
            title={conn?.ready ? conn.model : conn?.error}
          >
            <span className={conn?.ready ? "on" : ""} />
            蜂鸟助手
            <small>
              {conn?.ready ? conn.model : conn ? "离线预览" : "连接中"}
            </small>
          </div>
          <HistoryButton onClick={openHistory} />
          <button
            className="fn-desk"
            onClick={() => open(id || "C")}
            disabled={active}
          >
            <LayoutDashboard />
            工作台
            <ArrowUpRight />
          </button>
        </div>
        <div
          ref={panel}
          className={"fn-pane " + (chat ? "fn-conversation" : "fn-empty")}
        >
          {!chat ? (
            <div className="fn-center">
              <div className="fn-hero">
                <img src={mark} alt="" />
                <h1>这次，想办一场什么活动？</h1>
                <p>发来场地照片、平面图和需求，我来做布置方案和报价。</p>
              </div>
              {toolbar}
              <div className="fn-sim-row">
                <button className="fn-sim" disabled={active} onClick={()=>open("A",1)}><FlaskConical/>数据模拟</button>
              </div>
            </div>
          ) : (
            <div className="fn-thread">
              {log?.history?.map((v, i) => (
                <React.Fragment key={i}>
                  <div className="fn-bubble">
                    {v.text}
                    <small>{v.changes}</small>
                  </div>
                  <p className="fn-past">{v.summary}</p>
                </React.Fragment>
              ))}
              {log && message && (
                <>
                  <div className="fn-bubble">{log.text}</div>
                  <p className="fn-past">{log.notes?.summary}</p>
                </>
              )}
              <div className="fn-bubble">
                {message || log?.text || current?.brief}
                {!message && <small>{log?.changes}</small>}
              </div>
              {view && (!message || stage) && (
                <Result
                  preview={previewProposal}
                  p={view}
                  step={stage?.step || 5}
                  notes={stage?.notes || log?.notes}
                  issue={stage?.issue || (!stage ? log?.issue : "")}
                  open={active ? null : (t) => open(id, t)}
                />
              )}
              {busy && (
                <Spinner
                  key={busy}
                  text={busy}
                  step={stage?.step || 0}
                  stop={stop}
                />
              )}
            </div>
          )}
        </div>
        {chat && <div className="fn-bottom">{toolbar}</div>}
        {!chat && (
          <div className="fn-bottom-note">
            方案为设计初稿，场地尺寸与报价请在交付前复核。
          </div>
        )}
      </div>
      {hover && (
        <div className="fn-drop">
          <ImagePlus />
          松开以添加照片、图纸或需求 TXT
        </div>
      )}
      <dialog className="fn-help" ref={helpBox} onCancel={() => guide(false)}>
        <button aria-label="关闭说明" onClick={() => guide(false)}>
          <X />
        </button>
        <h2>从客户资料到方案</h2>
        <p>
          选择或拖入一张原照和一张平面图，每张不超过 10 MB，支持
          JPG、PNG、WebP。图纸请裁到矩形可用区，入口朝下。可点击双箭头互换两张图。
        </p>
        <p>
          导入需求 TXT 或粘贴客户原话，按 Enter 发送，Shift + Enter
          换行。图纸没有净尺寸时，可在参数里填写净宽和进深。预算可留空。现场项目需联网使用
          SAIG，上传前请确认可向模型发送这些资料。
        </p>
        <p>
          打开结果可拖动工作区分隔线和点位，再核对示意图、数量与单价。关闭前请在工作台保存项目。仅首页“数据模拟”使用预置案例。
        </p>
      </dialog>
      {visible && current && !active && !plan(current).issues.length && (
        <Proposal ref={proposalRef} p={current} />
      )}
    </div>
  );
}
