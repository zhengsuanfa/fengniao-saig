import { ExecutionWorkspace } from "./ExecutionLauncher";
import { updateProjectQuote } from "./quoteSeed.js";
import { specifications } from "./site.js";
import { readText, crossCheck, assumedOf, summaryFor } from "./home/draft.js";
import { stampDraft } from "./stamp.js";
import { HistoryButton, Gallery } from "./History";
import { validPositions } from "./home/arrange";
import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  FileText,
  LayoutGrid,
  Monitor,
  Layers,
  Calculator,
  Camera, ShieldCheck,
  Download,
  ChevronDown,
  ArrowRight,
  Check,
  Maximize,
  Minimize,
  Upload,
  Undo2,
  RotateCcw,
  Settings2,
  Plus,
  Image as Picture,
  PackageCheck,
  AlertCircle,
  CheckCircle2,
  PenLine,
  Copy,
  X,
  Save,
  Printer,
  FolderOpen,
  CircleHelp,
  Box,
  Table2,
  Workflow,
} from "lucide-react";
import {
  initial,
  interpret,
  money,
  fmt,
  plan,
  bounds,
  checkVal,
  bill,
  suggest,
  signature,
  story,
  clean,
} from "./engine";
import { Floor, Scene, aiPhoto, original } from "./visual";
import { Proposal } from "./proposal/Book";
import { proposalStale, writeProposal } from "./proposal/ai.js";
import { Logo, Goods, PrintList, Positions, warning, csv } from "./Output";
import { Assistant, useConnection, vision } from "./assistant";
import "./style.css";
import { Home } from "./home/Home";
import { Overview } from "./Overview.jsx";
import { Gripper } from "./home/Resize";
import { playIntro } from "./intro/start";
const tabs = ["项目资料", "平面布局", "现场效果", "物料清单", "报价与复核", "现场验收", "印刷出件", "闭环总览"],
  icons = [FileText, LayoutGrid, Monitor, Layers, Calculator, Camera, Printer, Workflow];
const deepLink = Number(new URLSearchParams(location.search).get("tool"));
const toolTabs = [27, 28, 29];
const startTool = toolTabs.includes(deepLink) ? deepLink : 0;
function blankProject() {
  return {...initial("C"),name:"新建项目",budget:0,check:false,extra:false,concept:"",style:"",notes:"报价范围待确认",priceBook:"sample",unconfigured:true,entered:{},uid:crypto.randomUUID()};
}
function save(data, name, mime = "text/plain;charset=utf-8") {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([data], { type: mime }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function Seg({ items, value, change }) {
  return (
    <div className="seg">
      {Object.entries(items).map(([k, v]) => (
        <button
          key={k}
          className={value === k ? "active" : ""}
          onClick={() => change(k)}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
function Picker({ label, children, on, special = false }) {
  return (
    <label className={"pick " + (children ? "has" : "")}>
      <input
        type="file"
        aria-label={label}
        accept={special ? ".json" : "image/png,image/jpeg,image/webp"}
        onChange={(e) => {
          if (e.target.files[0]) on(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {children || (
        <>
          <Upload size={15} />
          {label}
        </>
      )}
    </label>
  );
}
function loadImage(file) {
  if (
    !/^image\/(png|jpeg|webp)$/.test(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error("请选择小于 10 MB 的 JPG、PNG 或 WebP 图片。");
  return new Promise((res, rej) => {
    const f = new FileReader();
    f.onload = () => {
      const img = new Image();
      img.onload = () => res(f.result);
      img.onerror = () => rej(Error("无法解码图片"));
      img.src = f.result;
    };
    f.onerror = () => rej(Error("无法读取图片"));
    f.readAsDataURL(file);
  });
}
const fields = {
  n: "来宾人数",
  budget: "预算上限",
  w: "场地净宽",
  d: "场地进深",
  sw: "舞台宽",
  sd: "舞台进深",
  bw: "背景宽",
  bh: "背景高",
  col: "每排上限",
  gap: "中间通道",
};
function App() {
  const [home, showHome] = useState(
    () => !startTool && new URLSearchParams(location.search).get("scene") !== "1",
  );
  const [gallery, setGallery] = useState(
    () => new URLSearchParams(location.search).get("history") === "1",
  );
  const [seed, setSeed] = useState(null);
  function closeHistory() {
    setGallery(false);
    const url = new URL(location.href);
    if (url.searchParams.has("history")) {
      url.searchParams.delete("history");
      url.searchParams.delete("record");
      window.history.replaceState(null, "", url);
    }
  }
  // 生成历史 → 工作台项目。新记录带生成时的项目快照，按原参数恢复布局、效果图、清单和报价；
  // 旧记录没有快照，只能从需求文字和原图重建，缺的尺寸由用户补，效果图需重新生成。
  function openHistory(item) {
    closeHistory();
    const id = "history-" + item.id;
    if (projects[id]) {
      switchProject(id);
      go(projects[id].unconfigured ? 0 : 2);
      toast("已切换到这条记录的项目，保留了你之后的修改。");
      return;
    }
    const files = { photo: item.photo || "", base: item.floor || "" };
    let scene, note;
    const restored = item.project && { ...blankProject(), ...item.project };
    if (restored && !plan({ ...restored, key: "C", ...files }).issues.length) {
      scene = {
        ...restored,
        key: "C",
        unconfigured: false,
        entered: { w: true, d: true, n: true },
        ...files,
        historyId: item.id,
      };
      if (item.image) {
        Object.assign(scene, {
          custom: item.image,
          calibration: item.calibration,
          renderedBy: item.model,
          renderBrief: item.input,
        });
        scene.linked = signature(scene);
      }
      note = item.image
        ? "已按生成时的参数恢复：平面布局、效果图、物料清单和报价与当时一致。"
        : "已按当时的参数恢复布局；这次出图没有成功，可在「现场效果」重新生成。";
    } else {
      const brief = item.brief || item.input || "";
      const mode = /草坪|草地|户外|露天|花园/.test(brief) ? "garden" : "hall";
      const base = {
        ...blankProject(),
        mode,
        name: (item.name || "历史项目").slice(0, 40),
        brief,
        ...files,
        historyId: item.id,
      };
      const edits = readText(brief, base);
      scene = { ...base, ...edits, site: specifications(brief) };
      const missing = ["w", "d", "n"].filter((k) => !edits[k]);
      scene.entered = Object.fromEntries(
        ["w", "d", "n"].filter((k) => edits[k]).map((k) => [k, true]),
      );
      if (!missing.length && !plan(scene).issues.length) scene.unconfigured = false;
      note =
        "这条是旧版记录，生成时没有保存布局参数。已恢复照片、平面图和需求" +
        (edits.n ? "、人数" : "") +
        (edits.budget ? "、预算" : "") +
        "；" +
        (missing.length
          ? (conn?.ready && !conn.protected
            ? "缺" + missing.map((k) => fields[k]).join("、") + "，可直接点「生成四项初稿」由模型从平面图读取，或按图手填，"
            : "请按平面图补" + missing.map((k) => fields[k]).join("、") + "后点「按参数本地排布」，")
          : "布局已按需求文字重排，") +
        "效果图需要重新生成（原图仍可在生成历史下载）。";
    }
    switchProject(id);
    setProjects((all) => ({ ...all, [id]: scene }));
    go(scene.unconfigured ? 0 : 2);
    toast(note);
  }
  const [topHeight, setTopHeight] = useState(0);
  const [inspectorWidth, setInspectorWidth] = useState(0);
  const [tileWidth, setTileWidth] = useState(0);
  const [tileHeight, setTileHeight] = useState(0);
  const [panelHeight, setPanelHeight] = useState(0);
  const [attachmentHeight, setAttachmentHeight] = useState(0);
  const conn = useConnection();
  const [aiOpen, setAiOpen] = useState(false);
  const [sessionEpoch, bump] = useState(0);
  useEffect(() => {
    if (
      conn?.imageModel &&
      new URLSearchParams(location.search).get("scene") === "1"
    )
      setAiOpen("render");
  }, [conn]);
  function flipAI() {
    if (!conn?.ready) {
      toast(conn?.error || "正在连接服务，请稍候。");
      return;
    }
    setAiOpen((v) => !v);
  }

  const [projects, setProjects] = useState(() =>
    Object.fromEntries(["A", "B", "C"].map((k) => [k, k==="C"?blankProject():initial(k)])),
  );
  const [key, choose] = useState("C"),
    [tab, go] = useState(startTool ? toolTabs.indexOf(startTool) + 4 : 0),
    [view, show] = useState("effect"),
    [layer, showLayer] = useState("layout"),
    [wide, expand] = useState(false),
    [popup, open] = useState(""),
    [msg, setMsg] = useState(""),
    [past, back] = useState([]),
    [reply, setReply] = useState(""),
    [brief, write] = useState(null);
  const proposalRef = useRef();
  const timer = useRef(),
    p = projects[key],
    b = p.mode === "garden",
    geo = plan(p),
    fees = bill(p),
    ideas = suggest(p),
    base = initial(p.key),
    draft = brief ?? p.brief;
  const blank=!!p.unconfigured;
  const tool = toolTabs[tab - 4] || 0;
  const alt = b ? "换书架" : "合影墙",
    price = !fees.missing.length && fees.total == null ? "待确认税率" : money(fees.total);
  const toast = (s) => {
    clearTimeout(timer.current);
    setMsg(s);
    timer.current = setTimeout(() => setMsg(""), 3800);
  };
  function put(next, undo = true) {
    if (undo) back((s) => [...s.slice(-12), p]);
    setProjects((all) => ({ ...all, [key]: next }));
  }
  function patch(obj) {
    const entered=blank ? {entered:{...p.entered,...Object.fromEntries(Object.keys(obj).filter(k=>["w","d","n"].includes(k)).map(k=>[k,true]))}}:{};
    put({ ...p, ...obj,...entered });
    setReply("");
  }
  function nav(i) {
    if (blank && i>0 && i<4){toast("先导入双图并填写场地尺寸、人数和需求，或从首页生成。");go(0);return;}
    setReply("");
    if (brief !== null) {
      try {
        patch({ brief, ...interpret(brief, p).edits });
        write(null);
      } catch (e) {
        toast(e.message);
        return;
      }
    }
    go(i);
    show("effect");
    showLayer("layout");
    expand(false);
    open("");
  }
  function switchProject(k) {
    showHome(false);
    show("effect");
    showLayer("layout");
    window.scrollTo(0, 0);
    bump((v) => v + 1);
    setAiOpen(false);
    if (brief !== null)
      setProjects((all) => ({ ...all, [key]: { ...p, brief } }));
    back([]);
    setReply("");
    write(null);
    choose(k);
    go(0);
    open("");
    expand(false);
  }
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape") {
        expand(false);
        open("");
      }
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const num = (id) => (
    <label key={id} className="field">
      <span>{fields[id]}</span>
      <span className="in">
        <input
          aria-label={fields[id]}
          key={id + p[id]}
          type="number"
          defaultValue={blank && ["w","d","n"].includes(id) && !p.entered?.[id] ? "" : p[id]}
          placeholder="待填"
          min={bounds[id][0]}
          max={bounds[id][1]}
          step={bounds[id][2]}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.target.blur();
          }}
          onBlur={(e) => {
            const n = e.target.valueAsNumber;
            if (!checkVal(id, n)) {
              toast(
                "请输入 " +
                  bounds[id][0] +
                  " 到 " +
                  bounds[id][1] +
                  " 之间的数，步长 " +
                  bounds[id][2],
              );
              e.target.value = p[id];
            } else if (p[id] !== n || blank && !p.entered[id]) patch({ [id]: n });
          }}
        />
        <i>
          {id === "n"
            ? "人"
            : id === "col"
              ? "席"
              : id === "budget"
                ? "元"
                : "m"}
        </i>
      </span>
    </label>
  );
  const toggle = (id, name) => (
    <label className="check" key={id}>
      <input
        type="checkbox"
        checked={p[id]}
        onChange={() => patch({ [id]: !p[id] })}
      />
      {name}
    </label>
  );
  const line = (k, v) => (
    <div className="line">
      <span>{k}</span>
      <strong>{v}</strong>
    </div>
  );
  const budget = (
    <div className="budget">
      <small>预估报价 · 含税</small>
      <div className="amount">
        {price}
        {tab !== 4 && (
          <button className="link" onClick={() => nav(4)}>
            查看明细 <ArrowRight size={15} />
          </button>
        )}
      </div>
      {fees.missing.length ? <span>{fees.missing.length} 项待询价</span> : fees.tax == null ? <span>税率待确认</span> : !p.budget ? (
        <span>预算待定</span>
      ) : (
        <span className={fees.balance < 0 ? "red" : "green"}>
          {fees.balance < 0 ? "超出预算 " : "预算余量 "}
          {money(Math.abs(fees.balance))}
        </span>
      )}
    </div>
  );
  // 有 AI 服务且两张图齐全时，先由模型识别需求和图纸，参数以模型为准、正则只做交叉核对；
  // 否则按左栏参数与需求文字本地排布，按钮也如实写“按参数本地排布”。
  const aiArrange = !!(conn?.ready && !conn.protected && p.key === "C" && p.photo && p.base);
  const [arranging, setArranging] = useState(false);
  async function run() {
    if (arranging) return;
    try {
      if (!draft.trim()) {
        toast("请填写客户需求");
        return;
      }
      const parsed =
        brief !== null ? interpret(draft, p) : { edits: {}, seen: [] };
      const userSet = blank
        ? Object.fromEntries(["w", "d", "n"].filter((k) => p.entered?.[k]).map((k) => [k, p[k]]))
        : {};
      let model = {}, site = {}, named = "", aiNote = "", conflicts = [];
      if (aiArrange) {
        setArranging(true);
        try {
          const images = await Promise.all([vision(p.photo), vision(p.base)]);
          const res = await fetch("/api/saig", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              task: "intake",
              input: draft,
              images,
              context: JSON.stringify({ previous: summaryFor(p), manual: userSet, unit: "米、元、人" }),
            }),
            signal: AbortSignal.timeout((conn.timeout || 90000) + 7000),
          });
          const out = await res.json().catch(() => null);
          if (!res.ok || !out?.proposal?.patch)
            throw Error(out?.error?.message || "智能体没有返回有效结果。");
          const pr = out.proposal;
          model = { ...(blank ? pr.measures : {}), ...pr.patch };
          site = pr.site || {};
          named = pr.name || "";
          conflicts = crossCheck(parsed.edits, model);
          aiNote = "参数由 " + out.model + " 识别。";
        } catch (e) {
          aiNote = (e.name === "TimeoutError" ? "识别超时" : e.message.replace(/[。.]$/, "")) + "，本次按文字参数本地排布。";
        } finally {
          setArranging(false);
        }
      }
      const { style, concept, ...numbers } = model;
      const edits = {
        ...parsed.edits,
        ...numbers,
        ...userSet,
        ...(style && !p.style ? { style } : {}),
        ...(concept && !p.concept ? { concept } : {}),
      };
      if (blank && ["w", "d", "n"].some((k) => !edits[k])) {
        toast("请补充净宽、进深和来宾人数。" + aiNote);
        return;
      }
      let np = {
        ...p,
        brief: draft,
        ...edits,
        ...(blank && named && p.name === "新建项目" ? { name: named } : {}),
        unconfigured: false,
        site: specifications(draft, { ...p.site, ...site }),
      };
      const g = plan(np);
      if (g.issues.length) {
        toast(g.issues[0]);
        return;
      }
      put(np);
      const assumed = blank ? assumedOf(np, edits) : [];
      setReply(
        "已排入 " +
          g.chairs.length +
          " 席，生成 " +
          bill(np).goods.length +
          " 项物料和报价。" +
          aiNote +
          (conflicts.length ? "文字与模型不一致：" + conflicts.join("；") + "。" : "") +
          (assumed.length ? "默认值，待确认：" + assumed.join("、") + "。" : ""),
      );
      write(null);
      go(1);
      showLayer("layout");
      open("");
    } catch (e) {
      setArranging(false);
      toast(e.message);
    }
  }
  function command(text) {
    try {
      const { edits, seen } = interpret(text, p);
      if (!seen.length && !Object.keys(edits).length) {
        setReply(
          "试试“人数改为 80 人”“预算 9 万”“主屏 8×4”“取消签到台”或“对调两侧”。",
        );
        return;
      }
      let np = { ...p, ...edits };
      if (plan(np).issues.length) {
        setReply("未调整。" + plan(np).issues[0]);
        return;
      }
      put(np);
      const dif = bill(np).total - fees.total;
      setReply(
        seen.join("，") +
          "。" +
          (fees.total == null || bill(np).total == null ? "单价或税率未齐，暂不计算差额。" : dif === 0
            ? "总价不变。"
            : "总价" +
              (dif > 0 ? "增加 " : "减少 ") +
              money(Math.abs(dif)) +
              "。"),
      );
      show("effect");
      return true;
    } catch (e) {
      setReply(e.message);
    }
  }
  async function upload(file, id) {
    try {
      let value = await loadImage(file);
      // 红线：外部导入的效果图先在像素里烧录“效果图 · 示意”。
      if (id === "custom") value = await stampDraft(value);
      patch(
        id === "custom"
          ? {
              custom: value,
              calibration:undefined,
              linked: signature(p),
              renderedBy: "",
              renderBrief: "",
            }
          : {
              [id]: value,
              site: id === "base" ? specifications(p.brief) : {...p.site,camera:undefined},
              calibration:undefined,
              custom: "",
              linked: "",
              renderedBy: "",
              renderBrief: "",
            },
      );
      show("effect");
      toast(
        id === "base"
          ? "请按底图的净尺寸填写宽和深。"
          : "已在本机导入，在对话或出图中选用并发送才会上传。",
      );
    } catch (e) {
      toast(e.message);
    }
  }
  const source = (type, label) => {
    const isPic = type === "photo",
      ok = isPic ? !!original(p) : !!p.base || p.key !== "C";
    return (
      <Picker label={label} on={(file) => upload(file, type)}>
        <div className="tile">
          <div className="tileimage">
            {ok ? (
              isPic ? (
                <Scene p={p} view="raw" />
              ) : (
                <Floor p={p} raw />
              )
            ) : (
              <span>
                <Plus />
                {label}
              </span>
            )}
          </div>
          <div className="tileinfo">
            {isPic ? <Picture /> : <FileText />}
            {label}
            <span>
              {ok ? "替换" : "上传"} <Upload size={14} />
            </span>
          </div>
        </div>
      </Picker>
    );
  };
  const prompt = [
    "请将我附上的场地原照改成客户提案用的写实活动效果图，保留建筑、地貌、机位和真实比例。",
    "左上角必须清晰标注“效果图 · 示意”。",
    p.name + "，" + p.style + "。",
    p.brief,
    "以这些最新参数为准，场地 " + p.w + " × " + p.d + " 米，入口居中在下方。",
    ...geo.zones.map(
      (z) =>
        z.label +
        " " +
        z.w +
        " × " +
        z.d +
        " × " +
        (z.h ?? "高度待核") +
        " m，左上点 (" +
        z.x +
        ", " +
        z.y +
        ")。",
    ),
    "坐标原点在图左上。" +
      p.n +
      " 席，共 " +
      geo.rows +
      " 排，每排最多 " +
      geo.cols +
      " 位，中间留 " +
      p.gap +
      " 米通道。",
    ...story(p),
    "画面不出现其他水印、界面、坐标线或尺寸标记。",
  ].join("\n");
  async function loadProject(f) {
    try {
      const o = JSON.parse(await f.text()),
        v = initial(o.key);
      if (
        !["A", "B", "C"].includes(o.key) ||
        !["garden", "hall"].includes(o.mode) ||
        !validPositions(o.positions) ||
        Object.keys(v).some((k) => typeof v[k] !== typeof o[k]) ||
        Object.keys(bounds).some((k) => !checkVal(k, o[k])) ||
        ["base", "photo", "custom"].some(
          (k) => o[k] && !/^data:image\/(png|jpeg|webp);base64,/.test(o[k]),
        ) ||
        !o.prices ||
        Object.values(o.prices).some(
          (n) => !Number.isFinite(n) || n < 0 || n > 9999999,
        )
      )
        throw Error();
      if(o.key==="C") {
        o.uid=typeof o.uid==="string" ? o.uid : crypto.randomUUID();
        if(o.site) o.site=specifications(o.brief,o.site);
      }
      if (o.overrides && (typeof o.overrides!=="object" || Object.entries(o.overrides).some(([id,v])=>!["lights","drape","pa","staff","trans"].includes(id)||!Number.isInteger(v)||v<1||v>5000)))throw Error();
      const destination =
        o.key === "C" && o.photo && o.base ? "draft-" + Date.now() : o.key;
      if (
        destination === o.key &&
        !confirm("载入后将替换对应项目的工作副本，继续吗？")
      )
        return;
      switchProject(destination);
      setProjects((all) => ({ ...all, [destination]: o }));
      toast("项目已载入");
    } catch {
      toast("不是有效的蜂鸟项目文件。");
    }
  }
  function enter(k, t) {
    switchProject(k);
    go(t);
  }
  function goHome() {
    if (brief !== null) {
      put({ ...p, brief });
      write(null);
    }
    showHome(true);
    open("");
    expand(false);
    setAiOpen(false);
    window.scrollTo(0, 0);
  }
  const errors = blank || geo.issues.length > 0;
  function output(fn) {
    if (errors) {
      toast(geo.issues[0]);
      return;
    }
    fn();
    open("");
  }
  // 提案文字默认由 SAIG 按项目事实撰写；服务不可用或输出未通过核对时用模板，页脚标“模板文案”。
  const [writing, setWriting] = useState(false);
  async function exportProposal() {
    if (errors) {
      toast(geo.issues[0]);
      return;
    }
    open("");
    if (writing) return;
    if (conn?.ready && !conn.protected && proposalStale(p)) {
      const id = key;
      setWriting(true);
      toast("正在请 SAIG 按项目参数撰写提案文字…");
      try {
        const text = await writeProposal(p);
        setProjects((all) => ({ ...all, [id]: { ...all[id], proposalText: text } }));
        toast("提案文字已由 " + text.model + " 撰写，数字已与方案核对。");
      } catch (e) {
        toast((e.name === "TimeoutError" ? "撰写超时" : e.message) + " 本次使用模板文案。");
      } finally {
        setWriting(false);
      }
    } else if (!conn?.ready) toast("AI 服务未连接，提案使用模板文案。");
    proposalRef.current?.show();
  }
  function download(type) {
    output(() =>
      save(
        csv(p, type),
        p.name + "-" + type + ".csv",
        "text/csv;charset=utf-8",
      ),
    );
  }
  function downloadPlan(raw) {
    output(() => {
      const node = document.querySelectorAll(".paper .plan")[raw ? 0 : 1];
      save(
        new XMLSerializer().serializeToString(node),
        p.name + (raw ? "-原始点位" : "-功能分区") + ".svg",
        "image/svg+xml",
      );
    });
  }
  const iconBtn = (label, click, I, disabled = false) => (
    <button
      title={label}
      aria-label={label}
      className="icon"
      disabled={disabled}
      onClick={click}
    >
      <I size={19} />
    </button>
  );
  const header = (
    <>
      <header>
        <button
          className="fn-return"
          aria-label="返回首页"
          title="返回首页"
          onClick={goHome}
        >
          <House />
          <span>首页</span>
        </button>
        <button
          type="button"
          className="brand"
          title="重播启动动画"
          aria-label="蜂鸟 · 重播启动动画"
          onClick={playIntro}
        >
          <Logo />
          蜂鸟
        </button>
        <span className="sep" />
        <button
          className="project"
          onClick={() => open(popup === "projects" ? "" : "projects")}
        >
          {p.name} <ChevronDown size={16} />
        </button>
        <span className="tag">
          {p.key === "C" ? "自建项目" : "模拟项目 " + p.key}
        </span>
        <span className="fill" />
        <HistoryButton onClick={() => setGallery(true)} />
        {iconBtn("使用说明", () => open("help"), CircleHelp)}
        {iconBtn(
          "撤销",
          () => {
            put(past.at(-1), false);
            back(past.slice(0, -1));
            write(null);
            setReply("已撤销上一步。");
          },
          Undo2,
          !past.length,
        )}
        {tool !== 27 && (
          <>
            <button
              className="ghost"
              onClick={() => {
                save(JSON.stringify({ ...p, brief: draft }), p.name + ".json", "application/json");
              }}
            >
              <Save />
              保存项目
            </button>
            <button
              className="blue"
              disabled={blank}
              onClick={() => open(popup === "export" ? "" : "export")}
            >
              <Download />
              导出提案
              <ChevronDown size={14} />
            </button>
          </>
        )}
        {popup === "projects" && (
          <div className="menu left">
            {Object.keys(projects).filter(k=>projects[k].key==="C" || p.key!=="C").map((k) => (
              <button key={k} onClick={() => switchProject(k)}>
                {k === "C" ? <Plus /> : <LayoutGrid />}
                {projects[k].name}
                {k === key && <Check />}
              </button>
            ))}
            <Picker label="打开项目文件" on={loadProject} special />
            <button
              onClick={() => {
                if (confirm("重置当前项目到初始状态？")) {
                  put(p.key==="C" ? blankProject() : initial(p.key));
                  bump((v) => v + 1);
                  setAiOpen(false);
                  write(null);
                  setReply("");
                  open("");
                  go(0);
                }
              }}
            >
              <RotateCcw />
              重置当前项目
            </button>
          </div>
        )}
        {tool !== 27 && popup === "export" && (
          <div className="menu right">
            <button onClick={exportProposal}>
              <Printer />
              完整提案 · 预览与导出 PDF
            </button>
            {["物料清单", "点位坐标"].map((t) => (
              <button key={t} onClick={() => download(t)}>
                <Table2 />
                {t} · CSV
              </button>
            ))}
            <button onClick={() => downloadPlan(true)}>
              <LayoutGrid />
              原始点位图 · SVG
            </button>
            <button onClick={() => downloadPlan(false)}>
              <LayoutGrid />
              功能分区图 · SVG
            </button>
          </div>
        )}
      </header>
      <nav className="workspace-tabs" aria-label="工作台">
        {tabs.map((t, i) => {
          const I = icons[i];
          return (
            <button
              key={t}
              aria-current={tab===i?"page":undefined} className={tab === i ? "sel" : ""}
              onClick={() => nav(i)}
            >
              <I />
              {t}
            </button>
          );
        })}
        <div className="fill" />
        <span>
          <ShieldCheck />
          {p.key!=="C"?"模拟数据":tool?"项目内部":"蜂鸟工作台"}
        </span>
      </nav>
    </>
  );
  const editable = (id, label, max = 30) => (
    <input
      aria-label={label}
      className="textedit"
      key={id + p[id]}
      defaultValue={p[id]}
      maxLength={max}
      onBlur={(e) => {
        const t = e.target.value.trim();
        if (t && t !== p[id]) patch({ [id]: t });
        else e.target.value = p[id];
      }}
    />
  );
  const form = (
    <>
      <div className="bar">
        <h2>场地资料</h2>
        <button className="link" onClick={() => open("help")}>
          <CircleHelp />
          导入说明
        </button>
      </div>
      <div
        className="tiles fn-tiles"
        style={{
          "--photo-width": tileWidth ? tileWidth + "px" : undefined,
          "--picture-height": tileHeight ? tileHeight + "px" : undefined,
        }}
      >
        {source("photo", "场地原照")}
        <Gripper
          label="调整两张图片的分隔线"
          min={110}
          max={() =>
            Math.max(110, document.querySelector(".fn-tiles").clientWidth - 128)
          }
          read={(h) => h.previousElementSibling.clientWidth}
          change={setTileWidth}
          reset={() => setTileWidth(0)}
        />
        {source("base", "基础平面图")}
      </div>
      <Gripper
        axis="y"
        label="调整场地资料高度"
        min={110}
        max={620}
        read={(h) =>
          h.previousElementSibling.querySelector(".tileimage").clientHeight
        }
        change={setTileHeight}
        reset={() => setTileHeight(0)}
      />
      <div className="bar">
        <h2>客户需求</h2>
        {conn?.ready ? (
          <button className="link" onClick={() => setAiOpen(true)}>
            用 AI 分析需求 <ArrowRight />
          </button>
        ) : (
          <span className="muted">可直接粘贴客户原话</span>
        )}
      </div>
      <textarea
        className="brief"
        placeholder="例如，80 人发布会，预算 9 万，主屏 8×4 米，保留合影区。"
        value={draft}
        maxLength={1500}
        onChange={(e) => write(e.target.value)}
      />
      <div className="bar smaller">
        <b>首稿内容</b>
        <span className="muted">按同一份尺寸和价格表生成</span>
      </div>
      <div className="tasks">
        {tabs.slice(1,5).map((t) => (
          <span key={t}>
            {blank ? <Layers/> : <CheckCircle2 />}
            {t}
          </span>
        ))}
      </div>
      <div className="sourcehint">
        {p.key === "C" || p.base || p.photo
          ? "底图请先裁到矩形边界，入口朝下，按右边的净宽和进深校准。"
          : "示例照片来自 Unsplash · " +
            (b ? "Dawn McDonald" : "Brian Wangenheim") +
            "。平面尺寸为演示假设。"}
      </div>
    </>
  );
  const layout = (
    <>
      <div className="bar">
        <h2>场地平面图</h2>
        <Seg
          items={{ raw: "原始点位图", layout: "功能分区图" }}
          value={layer}
          change={showLayer}
        />
        {iconBtn("放大或还原", () => expand(!wide), wide ? Minimize : Maximize)}
      </div>
      <div className="draw">
        <Floor
          p={p}
          raw={layer === "raw"}
          onArrange={(next, error) => {
            if (error) {
              toast(error + " 已还原。");
              return;
            }
            if (signature(next) === signature(p)) return;
            put(next);
            show("effect");
            setReply("点位已更新，已重算清单和报价。可撤销。");
          }}
        />
      </div>
      <div className="caption">
        <span>左上角为原点 · 单位 m {p.site?.vip?" · 金色为嘉宾席":""}{p.site?.tables?" · E 体验台":""}</span>
        <button className="link" onClick={() => open("points")}>
          点位坐标 <ArrowRight />
        </button>
      </div>
    </>
  );
  const effect = (
    <>
      <div className="bar">
        <h2>
          主视角<span className="tag">示意</span>
        </h2>
        <Seg
          items={{ raw: "原始照片", effect: "效果图", ...(p.calibration && aiPhoto(p) ? {compare:"对比"} : {}), model: "实时排布" }}
          value={view}
          change={show}
        />
        {iconBtn("放大或还原", () => expand(!wide), wide ? Minimize : Maximize)}
      </div>
      <div className="stage">
        {!original(p) ? (
          <button className="blue" onClick={() => nav(0)}>
            请先添加场地原照
          </button>
        ) : (
          <Scene p={p} view={view} />
        )}
      </div>
      <div className="caption">
        <span>
          {view === "compare" ? "拖动分隔线查看原照与合成示意" : view === "raw"
            ? "原始场地照片"
            : (view === "effect" && aiPhoto(p)
                ? p.custom
                  ? p.renderedBy
                    ? p.calibration?"原照合成 · AI 主视觉":"AI 效果图"
                    : "导入效果图"
                  : "预置示例图（非实时生成）"
                : "实时透视排布") + " · 示意　/　数量与尺寸以平面图、清单为准"}
        </span>
        {aiPhoto(p) && p.calibration && <a className="link" href={aiPhoto(p)} download={p.name+"-效果图-示意.webp"}><Download/>下载示意图</a>}
        <button className="link" onClick={() => open("prompt")}>
          <PenLine />
          写实出图
        </button>
      </div>
    </>
  );
  const table = (
    <>
      <div className="bar">
        <h2>活动物料清单 <span className="tag">{fees.goods.length} 项</span></h2>
        <button className="ghost" onClick={() => download("物料清单")}>
          <Download />导出 CSV
        </button>
      </div>
      <div className="tablearea">
        <Goods resize p={p} onQuantity={(id,value)=>patch({overrides:{...p.overrides,[id]:value}})} />
        <PrintList p={p} onOpen={() => nav(6)} />
      </div>
      <div className="caption">
        <span>舞台与主屏按面积计。未指定的配置和用量为布置建议，待现场复核。</span>
        <button className="link" onClick={() => nav(4)}>报价与复核 <ArrowRight /></button>
      </div>
    </>
  );
  const controls = (
    <>
      <div className="twocol">
        {["sw", "sd", "bw", "bh", "gap", "col"].map(num)}
      </div>
      <div className="opts">
        {toggle("check", "签到台")}
        {toggle("extra", alt)}
        {toggle("flip", "左右对调")}
      </div>
    </>
  );
  const r0 = (
    <>
      <div className="bar minor">
        <h3>项目参数</h3>
        <span className="muted">可修改</span>
      </div>
      {blank && <button className="blue big" onClick={goHome}>从首页导入并用 AI 生成 <ArrowRight/></button>}
      {editable("name", "项目名称", 22)}
      <div className="modes">
        <Seg
          items={{ hall: "室内发布会", garden: "户外读书会" }}
          value={p.mode}
          change={(mode) => {
            if (p.mode === mode) return;
            const o = initial(mode === "hall" ? "A" : "B");
            put({
              ...o,
              key: p.key, uid:p.uid, unconfigured:blank,entered:p.entered,site:p.site,
              ...(p.key==="C"?{check:p.check,extra:p.extra,notes:p.notes,style:p.style,concept:p.concept}:{}),
              name: p.name,
              photo: original(p),
              base: p.base,
              brief: draft,
              w: p.w,
              d: p.d,
              n: p.n,
              budget: p.budget,
            });
            toast("已切换布置模板，请核对参数。");
          }}
        />
      </div>
      <div className="twocol">{["w", "d", "n", "budget"].map(num)}</div>
      <div className="sub">视觉方向</div>
      {editable("style", "视觉方向", 18)}
      <details>
        <summary>舞台、通道与点位</summary>
        {controls}
      </details>
      <div className="notice">
        {p.base
          ? "底图按矩形净尺寸映射，请核实现场障碍。"
          : "默认按矩形净区域排布，入口居中朝下。"}
        <br />
        可识别阿拉伯数字人数、预算及舞台规格。
      </div>
      <button className="blue big" onClick={run} disabled={arranging}>
        {arranging ? "正在识别需求和图纸…" : aiArrange ? "生成四项初稿" : "按参数本地排布"} <ArrowRight />
      </button>
    </>
  );
  const r1 = (
    <>
      <div className="fn-arrange-heading">
        <h3>布局说明</h3>
        {p.positions && (
          <button
            className="link"
            onClick={() => patch({ positions: undefined })}
          >
            重置点位
          </button>
        )}
      </div>

      <p className="fn-hint">
        拖动设施或座席可移动，拖动舞台和主背景边缘可调整尺寸。
      </p>
      {line("可用场地", p.w + " × " + p.d + " m")}
      {line("观众席", geo.rows + " 排 · " + geo.chairs.length + " 席")}
      {line("舞台面积", clean(p.sw * p.sd) + " ㎡")}
      <p className="copytext">{story(p).join("")}</p>
      <div className="sub">布局参数</div>
      {controls}
      <p className="notice">{warning(p)}</p>
      <button className="blue big" onClick={() => nav(2)}>
        查看现场效果 <ArrowRight />
      </button>
    </>
  );
  const manual = view === "model" || (view === "effect" && !aiPhoto(p));
  const r2 = (
    <>

      <small className="muted">视觉方向</small>
      <h2 className="theme">“{p.style}”</h2>
      <textarea
        key={p.concept}
        className="concept"
        aria-label="设计说明"
        maxLength={92}
        defaultValue={p.concept}
        onBlur={(e) => {
          let text = e.target.value.trim();
          if (text && text !== p.concept) patch({ concept: text });
          else e.target.value = p.concept;
        }}
      />
      {line("观众席", p.n + " 席")}
      {line(b ? "书页背景" : "LED 主屏", p.bw + " × " + p.bh + " m")}
      {line("预算上限", p.budget ? money(p.budget * 100) : "待定")}
      {budget}
      {manual && (
        <div className="adjust">
          <h4>透视排布 · 手动对位</h4>
          {[
            ["scale", "缩放"],
            ["dx", "水平"],
            ["dy", "垂直"],
          ].map(([id, label]) => (
            <label key={id}>
              {label}
              <input
                type="range"
                aria-label={label}
                value={p[id]}
                min={bounds[id][0]}
                max={bounds[id][1]}
                onChange={(e) => put({ ...p, [id]: +e.target.value }, false)}
              />
            </label>
          ))}
          <small>
            此视图按点位投影。在对话中选择“现场出图”，也可手动导入。
          </small>
        </div>
      )}
      <button className="ghost big" onClick={() => nav(1)}>
        <Settings2 />
        调整平面布局
      </button>
    </>
  );
  const r3 = (
    <>

      <h3>用量核对</h3>
      {line(
        "舞台台体",
        p.sw + " × " + p.sd + " = " + clean(p.sw * p.sd) + " ㎡",
      )}
      {line(
        b ? "书页背景" : "LED 主屏",
        p.bw + " × " + p.bh + " = " + clean(p.bw * p.bh) + " ㎡",
      )}
      {line("观众椅", p.n + " 把")}
      <p className="copytext">
        观众椅按每位来宾一把计算。台体按占地面积计，背景按正面面积计。
      </p>
      <div className="sub">选配物料</div>
      <div className="opts">
        {toggle("check", "签到台")}
        {toggle("extra", alt)}
      </div>
      {budget}
      <button className="blue big" onClick={() => nav(4)}>
        报价与复核 <ArrowRight />
      </button>
    </>
  );
  const r7 = (
    <>
      <h3>闭环怎么走</h3>
      <p className="copytext">
        客户需求进来后，方案里的每件物料都有一个编号（如 A-01 舞台台体、D-01 合影墙）。报价单、现场打卡点位和印刷文件都沿用这个编号，所以任何一个环节改了，其它环节能对上。
      </p>
      {line("报价", "按同一清单逐项复核")}
      {line("验收", "按同一编号打卡、复核")}
      {line("印刷", "按编号出 PDF，如 D-01-P1")}
      <div className="sub">红线</div>
      <ul className="redlines">
        <li><CheckCircle2 size={15} />效果图带“示意”标注</li>
        <li><CheckCircle2 size={15} />历史报价单只在本机核对，不外传</li>
        <li><CheckCircle2 size={15} />现场照片只用于项目内部</li>
        <li><CheckCircle2 size={15} />设计稿只在本机出件，不外传</li>
      </ul>
      <button className="blue big" onClick={() => nav(0)}>
        从项目资料开始 <ArrowRight />
      </button>
    </>
  );
  const quoteBudget = (
    <>
      {budget}

      {line(
        "物料制作与租赁",
        fees.goods.some(v=>v.price==null) ? "待询价" : money(fees.goods.reduce((a, v) => a + v.cost, 0)),
      )}
      {line(
        "策划、执行与运输",
        fees.list.some(v=>v.service&&v.price==null) ? "待询价" : money(
          fees.list.filter((v) => v.service).reduce((a, v) => a + v.cost, 0),
        ),
      )}
      <div className="sub">{num("budget")}</div>
      {ideas.length > 0 && (
        <>
          <div className="sub">可选调整 · 点击应用</div>
          {ideas.slice(0, 2).map((i) => (
            <button
              key={i.label}
              className="idea"
              onClick={() => {
                patch(i.edits);
                setReply(
                  i.label +
                    "，节省 " +
                    money(i.diff) +
                    "。平面图与物料已更新，请复核设计说明。",
                );
              }}
            >
              {i.label}
              <strong>−{money(i.diff)}</strong>
            </button>
          ))}
        </>
      )}
      <div className="sub">报价范围</div>
      {editable("notes", "报价范围", 48)}
      <p className="notice">
        {fees.missing.length ? "请填入实际单价，补齐前不生成总价。价格表仅在本机处理。" : fees.kind === "net" ? "未税单价，按报价单税率加税。" : "含税单价，税额已计入总价。"}
      </p>
    </>
  );
  const panel = (
    <aside
      className="inspector"
      style={{
        "--assistant-height": attachmentHeight
          ? attachmentHeight + "px"
          : undefined,
      }}
    >
      <div className="assistant">
        <Logo />
        蜂鸟助手
        <span className="fill" />
        <button className="ai-toggle" onClick={flipAI} aria-expanded={aiOpen}>
          {aiOpen
            ? "返回参数"
            : conn?.ready
              ? "SAIG 对话"
              : conn
                ? "离线模式"
                : "连接中…"}
        </button>
      </div>
      {!aiOpen && (
        <div className="scroll" key={`params-${key}-${tab}`}>
          {errors && !blank && (
            <div className="errors">
              <AlertCircle size={17} /> {geo.issues.join(" ")}
            </div>
          )}
          {tab === 7 ? r7 : [r0, r1, r2, r3][tab]}
        </div>
      )}
      {!aiOpen && (
        <Gripper
          axis="y"
          reverse
          label="调整助手输入区高度"
          min={116}
          max={() => Math.max(155, innerHeight * 0.52)}
          read={(h) => h.nextElementSibling.clientHeight}
          change={setAttachmentHeight}
          reset={() => setAttachmentHeight(0)}
        />
      )}
      <Assistant
        key={`assistant-${key}-${sessionEpoch}`}
        p={p}
        brief={draft}
        conn={conn}
        seed={seed}
        consumed={() => setSeed(null)}
        compact={!aiOpen}
        reply={reply}
        setReply={setReply}
        command={command}
        openChat={(draw = false) => setAiOpen(draw ? "render" : true)}
        drawing={aiOpen === "render"}
        readFile={loadImage}
        adopt={(item) => {
          if(!item.sameProject && item.geometry) {
            const id="draft-"+Date.now();
            const next={...blankProject(),...item.geometry,brief:item.input,unconfigured:false,
              name:item.geometry.name || "新场地",photo:item.photo,base:item.floor,custom:item.image,
              calibration:item.calibration,renderedBy:item.model,renderBrief:item.input};
            next.linked=signature(next);
            switchProject(id);setProjects(all=>({...all,[id]:next}));go(2);
            toast("已按新上传的双图另建项目，原项目保持不变。");return;
          }
          put({
            ...p,
            photo: item.sameProject ? p.photo : item.photo,
            base: item.sameProject ? p.base : item.floor || "",
            calibration:item.calibration,
            custom: item.image,
            linked: signature(p),
            renderedBy: item.model,
            renderBrief: item.input,
          });
          setAiOpen(false);
          go(2);
          show("effect");
          expand(false);
          setReply(
            "已采用本次场地资料与效果图，未改动报价和布局参数。请核实场地尺寸，可撤销。",
          );
        }}
        apply={(next) => {
          put(next);
          write(null);
          setAiOpen(false);
          go(1);
          showLayer("layout");
          show("effect");
          setReply("AI 建议已应用。布局和报价已重算，可撤销。");
        }}
      />
    </aside>
  );
  const modals = {
    quoteBudget: ["项目预算与报价范围", quoteBudget],
    points: [
      "点位坐标",
      <>
        <Positions p={p} />
        <p>
          单位为米。设施取左上角坐标，椅子取中心点坐标。首排中心 Y = {geo.first}
          ，前后间距 1，左右间距 0.62。
        </p>
        <button className="blue" onClick={() => download("点位坐标")}>
          导出含每把座椅的坐标表
        </button>
      </>,
    ],
    help: [
      "使用说明",
      <>
        <h4>准备资料</h4>
        <p>
          从首页发起项目，或点击“数据模拟”后再切换两个案例。支持 10 MB 以内
          JPEG、PNG、WebP。请将底图裁到无障碍矩形净区域，入口居中朝下。输入宽、深，不自动识别
          CAD、比例或内柱。
        </p>
        <h4>生成与修改</h4>
        <p>
          选择模板，填写客户需求。数字用阿拉伯数字，例如“120 人，预算 10
          万，舞台 12×4，主屏
          10×4”。重新编辑原话后，识别到的数值优先。支持“取消签到台”“对调两侧”“每排
          16”等本地规则指令。请人工复核创意、文案和现场条件。
        </p>
        <h4>SAIG 对话与方案调整</h4>
        <p>
          联网时，右下角输入问题后按回车或点蓝色箭头，即可进入 SAIG
          对话。显示“本地修改”时直接改参数，可撤销。想先咨询或附图，请点右上“SAIG
          对话”。发送会带上项目需求、布局和最近对话，图片只在勾选后发送。“AI
          拟定调整”只给出改动预览，确认应用后才改变项目。返回参数可继续用本地规则。
        </p>
        <h4>效果图与保存</h4>
        <p>
          在右下角点“场地照片”和“平面图”直接选图，输入活动要求，按“生成效果图”。出图会消耗图片额度。可放大、下载或将本次照片、底图和效果图一起采用到项目。另传双图出图会新建方案。
          原照合成只生成屏幕画面，布置依据平面点位投影。更改布局或使用新场地时，显示可调的透视示意。写实出图可复制需求供外部工具使用，再导入成图。生成历史自动保留每张效果图及配图与需求。完整方案关闭前请点“保存项目”，下次用项目菜单打开
          JSON。
        </p>
      </>,
    ],
    prompt: [
      "写实出图",
      <>
        {conn?.imageModel && (
          <button
            className="blue big"
            onClick={() => {
              open("");
              expand(false);
              setAiOpen("render");
            }}
          >
            <Picture /> 到对话框生成效果图
          </button>
        )}
        <p>
          在对话中上传场地照片和平面图，或选用当前项目图片。也可以复制以下说明供外部工具使用，再导入成图。
        </p>
        <textarea
          readOnly
          className="instructions"
          value={prompt}
          onFocus={(e) => e.target.select()}
        />
        <div className="buttons">
          <button
            className="blue"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(prompt);
                toast("已复制");
              } catch {
                save(prompt, "效果图提示词.txt");
              }
            }}
          >
            <Copy />
            复制说明
          </button>
          <Picker
            label="导入效果图"
            on={async (f) => {
              await upload(f, "custom");
              open("");
            }}
          />
        </div>
      </>,
    ],
  };
  return (
    <>
      {gallery && (
        <Gallery conn={conn} close={closeHistory} reuse={openHistory} />
      )}
      <Home
        openHistory={() => setGallery(true)}
        visible={home}
        projects={projects}
        conn={conn}
        currentKey={key}
        enter={enter}
        readFile={loadImage}
        loadProject={loadProject}
        saveProject={(id, project) =>
          setProjects((prev) => ({ ...prev, [id]: project }))
        }
      />
      <div hidden={home} className="workspace-shell">
          <div
            className={"screen " + (wide ? "wide" : "")+(tool?" with-tool":"")}
            style={{
              "--nav-height": topHeight ? topHeight + "px" : undefined,
              "--inspector-width": inspectorWidth
                ? inspectorWidth + "px"
                : undefined,
              "--workspace-height": panelHeight
                ? panelHeight + "px"
                : undefined,
            }}
          >
            {["projects", "export"].includes(popup) && (
              <button
                className="dismiss"
                aria-label="关闭菜单"
                onClick={() => open("")}
              />
            )}
            {!home && header}
            {!home && !wide && (
              <Gripper
                extra="fn-top-grip"
                label="调整顶部导航高度"
                axis="y"
                min={43}
                max={138}
                read={(h) => h.previousElementSibling.clientHeight}
                change={setTopHeight}
                reset={() => setTopHeight(0)}
              />
            )}
            <ExecutionWorkspace
              tool={home ? 0 : tool} project={blank ? null : p} projectId={key}
              openBudget={() => open("quoteBudget")}
              onQuote={(id, doc, basis) => setProjects(all => {
                const project = all[id];
                if (!project || project.unconfigured) return all;
                const updated = updateProjectQuote(project, doc, basis);
                return updated === project ? all : { ...all, [id]: updated };
              })}
            />
            {!home && <main hidden={!!tool}>
              <article className={"tab" + tab}>
                {tab === 7 ? <Overview p={p} onGo={nav} hasRender={!!aiPhoto(p)} /> : [form, layout, effect, table][tab]}
              </article>
              {!wide && (
                <Gripper
                  label="调整工作台与助手宽度"
                  reverse
                  min={285}
                  max={() => innerWidth - 420}
                  read={(h) =>
                    h.parentElement.querySelector(".inspector").clientWidth
                  }
                  change={setInspectorWidth}
                  reset={() => setInspectorWidth(0)}
                />
              )}
              {!wide && (
                <Gripper
                  label="调整工作区高度"
                  axis="y"
                  min={305}
                  max={1250}
                  read={(h) =>
                    h.parentElement.querySelector("article").clientHeight
                  }
                  change={setPanelHeight}
                  reset={() => setPanelHeight(0)}
                />
              )}
              {panel}
            </main>}
            {modals[popup] && (
              <div className="overlay" onClick={() => open("")}>
                <section
                  className="dialog"
                  role="dialog"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="bar">
                    <h2>{modals[popup][0]}</h2>
                    {iconBtn("关闭", () => open(""), X)}
                  </div>
                  {modals[popup][1]}
                </section>
              </div>
            )}
            {msg && (
              <div className="toast" role="alert">
                {msg}
              </div>
            )}
          </div>
          {!home && (!errors ? (
            <Proposal ref={proposalRef} p={p} />
          ) : (
            <div className="paper">{geo.issues.join(" ")}</div>
          ))}
      </div>
      {home && msg && (
        <div className="toast" role="alert">
          {msg}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
if (new URLSearchParams(location.search).get("history") === "1" || ["27","28","29"].includes(new URLSearchParams(location.search).get("tool"))) {
  document.getElementById("fn-flight").hidden = true;
} else playIntro();
