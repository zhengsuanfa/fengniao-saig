import { sceneLayout } from "./site";
import { projectMetaOf } from "./projectSnapshot.js";
import { remember } from "./historyStore";
import React, { useState, useEffect, useRef } from "react";
import {
  Check,
  X,
  ArrowUp,
  Trash2,
  Sparkles,
  LoaderCircle,
  Image as ImageIcon,
} from "lucide-react";
import { plan, bill, money, isQuickEdit } from "./engine";
import { original } from "./visual";
import { ReferenceSlots, RenderWait, SceneResult } from "./SceneChat";
import "./scene-chat.css";
import hallPlan from "./assets/hall-floor.png";
import lawnPlan from "./assets/lawn-floor.png";

const labels = {
  n: "来宾人数",
  budget: "预算（元）",
  sw: "舞台宽",
  sd: "舞台深",
  bw: "背景宽",
  bh: "背景高",
  gap: "通道宽",
  col: "每排上限",
  extra: "合影 / 换书",
  check: "签到",
  flip: "左右对调",
  style: "视觉方向",
  concept: "布置说明",
};
const display = (v) => (v === true ? "保留" : v === false ? "关闭" : String(v));
export function useConnection() {
  const [conn, set] = useState(null);
  useEffect(() => {
    if (!/^https?:$/.test(location.protocol)) {
      set({
        error: "当前为离线文件。用 npm start 启动服务后访问工作台即可使用 AI。",
      });
      return;
    }
    const ac = new AbortController();
    fetch("/api/saig", {
      signal: AbortSignal.any([ac.signal, AbortSignal.timeout(6000)]),
      cache: "no-store",
    })
      .then(async (r) => {
        const obj = await r.json();
        if (!r.ok || !obj.ready) throw Error();
        if (!ac.signal.aborted) set(obj);
      })
      .catch(() => {
        if (!ac.signal.aborted)
          set({ error: "未连接 AI 服务，请检查后端配置或使用 npm start。" });
      });
    return () => ac.abort();
  }, []);
  return conn;
}
function context(p, brief) {
  if(p.unconfigured)return JSON.stringify({name:p.name,brief, ...Object.fromEntries(Object.keys(p.entered||{}).map(k=>[k,p[k]]))});
  const g = plan(p);
  return JSON.stringify({
    name: p.name,
    mode: p.mode,
    brief,
    confirmed: {
      w: p.w,
      d: p.d,
      ...Object.fromEntries(Object.keys(labels).map((k) => [k, p[k]])),
    },
    unit: "m",
    layout: g.zones,
    seats: g.chairs.length,
    issues: g.issues,
    pricing: "不向模型发送项目单价、合计或历史报价。",
    exclusions: p.notes,
  });
}
export async function vision(src) {
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(src))
    throw Error("请先选择有效的本地图片。");
  if(src.length < 1950000) return src;
  const im = new Image();
  im.src = src;
  await im.decode();
  const canvas = document.createElement("canvas"),
    k = Math.min(1, 1400 / Math.max(im.width, im.height));
  canvas.width = Math.max(1, Math.floor(im.width * k));
  canvas.height = Math.max(1, Math.floor(im.height * k));
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(im, 0, 0, canvas.width, canvas.height);
  let url = canvas.toDataURL("image/jpeg", 0.9);
  if (url.length > 1950000) url = canvas.toDataURL("image/jpeg", 0.75);
  if (url.length > 2000000) throw Error("图片过大，请先压缩后重试。");
  return url;
}
export function Assistant({
  p,
  brief,
  conn,
  apply,
  compact,
  command,
  reply,
  setReply,
  openChat,
  drawing,
  readFile,
  adopt,
  seed,
  consumed,
}) {
  const [turns, setTurns] = useState([]),
    [text, setText] = useState(""),
    [pending, setPending] = useState(null);
  const [photo, setPhoto] = useState(false),
    [base, setBase] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [pass, setPass] = useState(""),
    [system, setSystem] = useState("");
  const samplePlan =
    !p.photo && !p.base && p.key !== "C"
      ? p.key === "B"
        ? lawnPlan
        : hallPlan
      : "";
  const [refs, setRefs] = useState({});
  useEffect(() => {
    if (!seed || !drawing) return;
    setText(seed.input);
    setRefs({
      photo: { name: "历史原照", src: seed.photo },
      floor: seed.floor ? { name: "历史平面图", src: seed.floor } : null,
    });
    consumed();
  }, [seed, drawing]);
  const [reading, setReading] = useState(false);
  const [rendering, setRendering] = useState(false);
  const uploadSeq = useRef(0);
  async function pick(key, file) {
    if (reading || busy) return;
    const seq = ++uploadSeq.current;
    setError("");
    setReply("");
    setReading(true);
    openChat(true);
    try {
      const src = await vision(await readFile(file));
      if (seq === uploadSeq.current)
        setRefs((prev) => ({ ...prev, [key]: { src, name: file.name } }));
    } catch (e) {
      if (seq === uploadSeq.current)
        setError(e.message || "请改用 JPG 或 PNG 图片。");
    } finally {
      if (seq === uploadSeq.current) setReading(false);
    }
  }
  const slots = (
    <ReferenceSlots
      files={refs}
      compact={compact}
      pick={pick}
      busy={busy || reading}
      remove={(key) => {
        setRefs((old) => ({ ...old, [key]: null }));
        setError("");
      }}
    />
  );
  const task = useRef(null),
    area = useRef(null);
  useEffect(
    () => () => {
      uploadSeq.current++;
      task.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (area.current) area.current.scrollTop = area.current.scrollHeight;
  }, [turns, compact, error, busy]);
  useEffect(() => {
    setPhoto(false);
    setBase(false);
  }, [p.photo, p.base]);
  useEffect(() => {
    if (compact) {
      setPhoto(false);
      setBase(false);
    }
  }, [compact]);
  const next = pending ? { ...p, ...pending.proposal.patch, brief } : null;
  const stale = pending && (pending.project !== p || pending.brief !== brief);
  const problems = next ? plan(next).issues : [];
  const send = async (kind) => {
    const question =
      text.trim() ||
      (kind === "plan"
        ? "阅读客户需求与现场资料，拟定布局参数和提案文案，说明需要核实的事项。"
        : "");
    if (!question || task.current || reading) return;
    const render = kind === "render";
    if(render && !conn.preserveVenue){setError("当前服务不支持原照合成，请使用新版后端。未提交出图。");return;}
    if (render && (!refs.photo || !refs.floor)) {
      setError("请上传场地原照和平面图，或选择“用项目图片”。");
      return;
    }
    if (conn.protected && !/^[!-~]{16,256}$/.test(pass.trim())) {
      setError("请输入项目访问码。请勿粘贴 SAIG 密钥。");
      return;
    }
    setError("");
    setPending(null);
    setBusy(true);
    setRendering(render);
    const ac = new AbortController();
    task.current = ac;
    const timeout = AbortSignal.timeout(
      (render ? conn.renderTimeout : conn.timeout) + 6000,
    );
    try {
      const images = [];
      if (render) {
        images.push(refs.photo.src);
        if (refs.floor) images.push(refs.floor.src);
      } else {
        if (!compact && photo && original(p))
          images.push(await vision(original(p)));
        if (!compact && base && p.base) images.push(await vision(p.base));
      }
      ac.signal.throwIfAborted();
      const request = { role: "user", content: question };
      const messages = [
        ...turns.slice(-8).map(({ role, content }) => ({
          role,
          content: content.slice(0, 1900),
        })),
        request,
      ];
      const response = await fetch("/api/saig", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(conn.protected ? { "X-Team-Access": pass.trim() } : {}),
        },
        body: JSON.stringify(
          render
            ? {
                task: "render",
                preserveVenue: true,
                ...(!p.unconfigured && refs.photo.project && refs.floor?.project ? { layout: sceneLayout(p), meta: projectMetaOf(p), brief: p.brief || question } : {}),
                input: question,
                images,
                source: "scene",
                projectName: p.name.slice(0, 150),
              }
            : {
                task: kind,
                context: context(p, brief),
                messages,
                images,
                ...(kind === "chat" && system.trim()
                  ? { system: system.trim() }
                  : {}),
              },
        ),
        signal: AbortSignal.any([ac.signal, timeout]),
      });
      const out = await response.json().catch(() => null);
      if (!response.ok || !out)
        throw Error(
          out?.error?.message || "AI 服务未返回有效结果，原项目已保留。",
        );
      if (ac.signal.aborted) return;
      if (render) {
        if (out.mode !== "locked" || !out.image?.startsWith("data:image/webp;base64,"))
          throw Error("没有收到有效的成图。请先核实额度。");
        const archived = await remember(out, {
          input: question,
          images,
          projectName: p.name,
          source: "scene",
        });
        const item = {
          archived,
          calibration:out.calibration,
          geometry:out.geometry,
          sameProject: !p.unconfigured && refs.photo.project && refs.floor?.project,
          image: out.image,
          model: out.model,
          width: out.width,
          height: out.height,
          photo: images[0],
          floor: images[1],
          input: question,
        };
        setTurns((prev) => [
          ...prev.slice(-16),
          { ...request, photos: images.length },
          { role: "assistant", content: "现场效果图 · 示意", item },
        ]);
        setText("");
        return;
      }
      const answer = kind === "chat" ? out.content : out.proposal.summary;
      if (kind === "plan")
        setPending({ project: p, brief, proposal: out.proposal });
      setTurns((prev) => [
        ...prev.slice(-18),
        { ...request, photos: images.length },
        { role: "assistant", content: answer },
      ]);
      setText("");
      setPhoto(false);
      setBase(false);
    } catch (e) {
      if (!ac.signal.aborted)
        setError(
          timeout.aborted
            ? render
              ? "出图等待超时，请先核对图片额度。"
              : "请求超时，请手动重试。"
            : e.message || "网络异常，请重试。",
        );
    } finally {
      task.current = null;
      setBusy(false);
      setRendering(false);
    }
  };
  function submit() {
    if (!text.trim() || busy || task.current) return;
    if (compact) {
      if (isQuickEdit(text)) {
        if (command(text.trim())) setText("");
        return;
      }
      if (!conn?.ready) {
        setReply(conn?.error || "正在连接 SAIG，请稍后再发送。");
        return;
      }
      setReply("");
      openChat();
    }
    send(drawing ? "render" : "chat");
  }
  function onKeyDown(e) {
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing &&
      e.keyCode !== 229
    ) {
      e.preventDefault();
      submit();
    }
  }
  if (compact) {
    const local = isQuickEdit(text);
    const hint = busy
      ? "正在回复，点右上角查看对话"
      : local
        ? "本地修改 · 发送后立即生效，可撤销"
        : conn?.ready
          ? "发给 SAIG · 含需求、布局及近期对话"
          : conn
            ? "离线模式 · 仅支持本地修改"
            : "正在连接 SAIG…";
    return (
      <div className="composer">
        {reply && (
          <div className="reply" role="status">
            {reply}
            <button aria-label="关闭提示" onClick={() => setReply("")}>
              <X size={13} />
            </button>
          </div>
        )}
        {conn?.imageModel && (
          <div className="quick-draw">
            <button
              className="link"
              type="button"
              disabled={busy}
              onClick={() => openChat(true)}
            >
              <ImageIcon /> 生成效果图
            </button>
            <span>选图后输入活动需求</span>
          </div>
        )}
        {conn?.imageModel && slots}
        <div className="composer-hint" id="send-hint">
          {hint}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <textarea
            rows={1}
            placeholder={
              conn?.ready
                ? "问蜂鸟，或输入“主屏 8×4”"
                : p.mode === "garden"
                  ? "试试“人数改为 36 人”"
                  : "试试“主屏改为 8×4”"
            }
            aria-label="告诉蜂鸟怎么改"
            aria-describedby="send-hint"
            value={text}
            maxLength={2000}
            disabled={busy}
            onChange={(e) => {
              setText(e.target.value);
              setReply("");
            }}
            onKeyDown={onKeyDown}
          />
          <button
            className="send"
            type="submit"
            aria-label="发送"
            title={hint}
            disabled={busy || !text.trim()}
          >
            <ArrowUp />
          </button>
        </form>
      </div>
    );
  }
  return (
    <section className="ai-panel">
      <div className="ai-log" ref={area} aria-live="polite">
        <div className="ai-title">
          <span>{drawing ? conn.imageModel : conn?.model || "AI 助手"}</span>
          <button
            disabled={busy}
            title="清空对话，保留生成历史"
            aria-label="清空对话"
            onClick={() => {
              setPending(null);
              setError("");
              setTurns([]);
              setRefs({});
              setText("");
              setPhoto(false);
              setBase(false);
              ++uploadSeq.current;
              setReading(false);
            }}
          >
            <Trash2 />
          </button>
        </div>
        {drawing && !turns.length && !busy && (
          <div className="render-intro">
            <h3>把场地变成活动现场</h3>
            <p>
              上传原照与平面图，写下活动类型、人数、主视觉和希望保留的细节。图片在点击生成后发送。
            </p>
            {brief.trim() && <button className="idea" onClick={()=>setText(brief)}>使用本项目需求</button>}
          </div>
        )}
        {!drawing && !turns.length && (
          <>
            <h3>一起推敲这场活动</h3>
            <p>
              直接提问，或让 AI
              从客户原话拟定可应用的调整。方案应用前可以核对用量与总价。
            </p>
            <button
              className="idea"
              onClick={() =>
                setText("预算要减少 5%，不减座位，哪些项目值得先调整？")
              }
            >
              不减座位，如何省下 5%？
            </button>
            <button
              className="idea"
              onClick={() =>
                setText("请按来宾入场顺序指出三个最需要复核的点位。")
              }
            >
              按来宾动线复核点位
            </button>
          </>
        )}
        {turns.map((v, i) => (
          <div className={"turn " + v.role} key={i}>
            <small>
              {v.role === "user"
                ? "你" + (v.photos ? " · 附图 " + v.photos : "")
                : "蜂鸟助手"}
            </small>
            <div>{v.content}</div>
            {v.item?.archived && <small role="status">{v.item.archived}</small>}
            {v.item && (
              <SceneResult
                item={v.item}
                adopt={adopt}
                applied={p.custom === v.item.image}
                disabled={busy}
              />
            )}
          </div>
        ))}
        {pending && (
          <div className="change-set">
            <strong>待确认的建议</strong>
            {Object.entries(pending.proposal.patch)
              .filter(([k, v]) => p[k] !== v)
              .map(([k, v]) => (
                <p key={k}>
                  <b>{labels[k]}</b>　
                  {k === "concept" ? v : display(p[k]) + " → " + display(v)}
                </p>
              ))}
            {pending.proposal.questions.map((q, i) => (
              <p key={i}>待核　{q}</p>
            ))}
            <p>
              预估合计　{money(bill(p).total)} → {money(bill(next).total)}
            </p>
            {stale ? (
              <p className="red">项目已有变化，请重新拟定。</p>
            ) : (
              problems.map((s) => (
                <p className="red" key={s}>
                  {s}
                </p>
              ))
            )}
            <button
              className="blue big"
              disabled={!!stale || !!problems.length}
              onClick={() => {
                apply(next);
                setPending(null);
                setTurns((t) => [
                  ...t,
                  {
                    role: "assistant",
                    content:
                      "已经应用。当前报价 " + money(bill(next).total) + "。",
                  },
                ]);
              }}
            >
              <Check />
              应用到方案
            </button>
          </div>
        )}
        {rendering && (
          <RenderWait
            local={conn?.history === "disk"}
            stop={() => {
              task.current?.abort();
              setError(
                conn?.history === "disk"
                  ? "已停止等待，后台仍会尝试保存成图。请先查看生成历史，避免重复提交。"
                  : "已停止等待。请核对额度后再提交。",
              );
            }}
          />
        )}
        {busy && !rendering && (
          <p className="ai-loading">
            <LoaderCircle /> 正在分析…{" "}
            <button onClick={() => task.current?.abort()}>停止</button>
          </p>
        )}
        {error && (
          <p role="alert" className="errors">
            {error}
          </p>
        )}
      </div>
      <div className={"ai-action" + (drawing ? " drawing" : "")}>
        {conn?.imageModel && (
          <div className="chat-switch">
            <button
              type="button"
              disabled={busy || reading}
              aria-pressed={!drawing}
              onClick={() => {
                setError("");
                openChat(false);
              }}
            >
              对话与调整
            </button>
            <button
              type="button"
              disabled={busy || reading}
              aria-pressed={drawing}
              onClick={() => {
                setError("");
                openChat(true);
              }}
            >
              <ImageIcon /> 现场出图
            </button>
          </div>
        )}
        {conn?.protected && (
          <input
            type="password"
            autoComplete="off"
            className="textedit"
            aria-label="团队访问码"
            placeholder="团队访问码（非模型密钥）"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
          />
        )}
        {drawing ? (
          <>
            <div className="ref-heading">
              <span>参考图片 · JPG / PNG / WebP</span>
              {original(p) && (p.base||samplePlan) && (
                <button
                  disabled={busy || reading}
                  onClick={async () => {
                    setReading(true);
                    setError("");
                    const seq = ++uploadSeq.current;
                    try {
                      const project = {
                        photo: {
                          src: await vision(original(p)),project:true,
                          name: "项目照片",
                        },
                      };
                      if (p.base || samplePlan)
                        project.floor = {
                          src: await vision(p.base || samplePlan),project:true,
                          name: samplePlan ? "示例底图" : "项目平面图",
                        };
                      if (seq === uploadSeq.current) setRefs(project);
                    } catch (e) {
                      if (seq === uploadSeq.current) setError(e.message);
                    } finally {
                      if (seq === uploadSeq.current) setReading(false);
                    }
                  }}
                >
                  {"用项目图片"}
                </button>
              )}
            </div>
            {slots}
            <p className="render-note">
              保留正面原照，按平面点位透视叠加布置。请使用项目图片，或另传双图并注明尺寸和人数。
              每次生成 1 张，消耗图片额度。需求和配图会发送给模型，成图将存入
              {conn?.history === "disk" ? "本机" : "本浏览器"}生成历史。
            </p>
          </>
        ) : (
          <>
            <details>
              <summary>自定义对话提示词</summary>
              <textarea
                aria-label="系统提示词"
                maxLength={1800}
                value={system}
                onChange={(e) => setSystem(e.target.value)}
                placeholder="只用于对话，不改变方案校验规则。"
              />
            </details>
            <div className="opts">
              <ImageIcon />
              <label className="check">
                <input
                  type="checkbox"
                  disabled={busy || !original(p)}
                  checked={photo}
                  onChange={(e) => setPhoto(e.target.checked)}
                />
                附场地照片
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  disabled={busy || !p.base}
                  checked={base}
                  onChange={(e) => setBase(e.target.checked)}
                />
                附上传底图
              </label>
            </div>
            <p>发送需求、布局和最近对话至 SAIG，单价表留在本机，仅附上本次勾选的图片。</p>
          </>
        )}
        <textarea
          className={drawing ? "render-brief" : ""}
          aria-label={drawing ? "活动需求" : "AI 对话"}
          value={text}
          maxLength={2000}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            drawing
              ? "例如，80 人新品发布会，舞台靠北，保留原有门窗，暖白灯光…"
              : "输入问题，或留空按客户原话拟定…"
          }
          onKeyDown={onKeyDown}
        />
        {drawing ? (
          <button
            type="button"
            className="blue render-submit"
            disabled={busy || reading || !refs.photo || !refs.floor || !text.trim()}
            onClick={submit}
          >
            <Sparkles />
            {reading ? "正在读取图片…" : rendering ? "正在生成…" : "生成效果图"}
          </button>
        ) : (
          <div className="buttons">
            <button
              className="ghost"
              disabled={busy}
              onClick={() => send("plan")}
            >
              <Sparkles />
              AI 拟定调整
            </button>
            <button
              className="blue"
              aria-label="发送给 AI"
              disabled={busy || !text.trim()}
              onClick={submit}
            >
              发送 <ArrowUp />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
