import React, { useEffect, useRef, useState } from "react";
import {
  History,
  X,
  Search,
  RotateCcw,
  Trash2,
  Download,
  Images,
  ChevronLeft,
  RefreshCw,
  Copy,
  PencilLine,
  Clock3,
} from "lucide-react";
import { vision } from "./assistant";
import {
  importScene,
  exportScene,
  getHistory,
  listHistory,
  trashHistory,
} from "./historyStore";
import "./history.css";
export function HistoryButton({ onClick }) {
  return (
    <button
      type="button"
      className="history-open"
      onClick={onClick}
      title="生成历史"
      aria-label="生成历史"
    >
      <History />
      <span>生成历史</span>
    </button>
  );
}
const status = {
  pending: "正在生成",
  failed: "未成功",
  interrupted: "生成中断",
  recovered: "已找回需求",
  ready: "效果图 · 示意",
};
const when = (time) =>
  new Date(time).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
export function Gallery({ conn, close, reuse }) {
  const dialog = useRef(null),
    seq = useRef(0),
    picker = useRef(null);
  const [notice, notify] = useState("");
  async function takeFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    notify("");
    load(true);
    try {
      const result = await importScene(file, local, vision);
      setQuery("");
      choose(result.trashed ? "trash" : "all");
      await refresh();
      notify(result.message);
    } catch (err) {
      warn(
        err instanceof SyntaxError
          ? "请用蜂鸟工作台保存的 JSON 项目文件。"
          : err.message || "无法导入该项目。",
      );
    } finally {
      load(false);
    }
  }
  const [query, setQuery] = useState(""),
    [filter, choose] = useState("all");
  const [records, setRecords] = useState(null),
    [focus, see] = useState(null);
  const [error, warn] = useState(""),
    [loading, load] = useState(false),
    [copied, copy] = useState(false);
  const local = conn?.history === "disk";
  const refresh = async () => {
    const n = ++seq.current;
    const data = await listHistory(local);
    if (n === seq.current) {
      setRecords(data.records);
      warn(data.warning);
    }
  };
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    refresh();
    window.addEventListener("fn-history", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      seq.current++;
      window.removeEventListener("fn-history", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [local]);
  // A bookmarked local detail can be reopened without calling the model.
  const linked = useRef(new URLSearchParams(location.search).get("record"));
  useEffect(() => {
    if (!linked.current || !records || !conn) return;
    const target = records.find((r) => r.id === linked.current);
    if (!target) return;
    linked.current = null;
    if (target.trashed) choose("trash");
    select(target);
  }, [records, conn]);
  useEffect(() => {
    if (location.protocol === "file:" || linked.current) return;
    const url = new URL(location.href);
    url.searchParams.set("history", "1");
    if (focus) url.searchParams.set("record", focus.id);
    else url.searchParams.delete("record");
    window.history.replaceState(null, "", url);
  }, [focus?.id]);
  const pending = records?.some((r) => r.status === "pending");
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(refresh, 3500);
    return () => clearInterval(t);
  }, [pending, local]);
  useEffect(() => {
    if (focus?.status !== "pending") return;
    const row = records?.find((r) => r.id === focus.id);
    if (!row || row.status === "pending") return;
    let live = true;
    getHistory(row)
      .then((detail) => {
        if (live) see(detail);
      })
      .catch(() => warn("请返回列表后重新打开。"));
    return () => {
      live = false;
    };
  }, [records, focus]);
  const rows = (records || []).filter(
    (r) =>
      (filter === "trash" ? r.trashed : !r.trashed) &&
      (filter === "done"
        ? r.status === "ready"
        : filter === "other"
          ? r.status !== "ready"
          : true) &&
      [r.name, r.input, r.brief, r.model, when(r.createdAt)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  async function select(r) {
    if (loading) return;
    linked.current = null;
    load(true);
    copy(false);
    notify("");
    try {
      see(await getHistory(r));
    } catch {
      warn("记录读取失败，请刷新后再试。");
    } finally {
      load(false);
    }
  }
  async function trash(r) {
    if (!r.trashed && !confirm("将这条记录移入回收站？之后可以恢复。")) return;
    try {
      await trashHistory(r);
      see(null);
      await refresh();
    } catch {
      warn("记录还未变更，请刷新重试。");
    }
  }
  return (
    <dialog
      className="history-modal"
      aria-label="生成历史"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (focus) see(null);
        else close();
      }}
    >
      <div className="history-header">
        {focus ? (
          <button onClick={() => see(null)} aria-label="返回历史列表">
            <ChevronLeft />
          </button>
        ) : (
          <History />
        )}
        <strong>{focus ? "生成详情" : "生成历史"}</strong>
        {!focus && (
          <span>{(records || []).filter((r) => !r.trashed).length} 条</span>
        )}
        <i />
        {!focus && (
          <>
            <button
              className="history-import"
              disabled={loading || !conn}
              onClick={() => picker.current.click()}
              title="选择蜂鸟项目或出图记录 JSON 文件，不会调用模型"
            >
              导入旧图
            </button>
            <input
              ref={picker}
              type="file"
              hidden
              aria-label="导入已保存的项目 JSON"
              accept=".json,application/json"
              onChange={takeFile}
            />
          </>
        )}
        {!focus && (
          <button title="刷新记录" aria-label="刷新记录" onClick={refresh}>
            <RefreshCw />
          </button>
        )}
        <button title="关闭历史" aria-label="关闭历史" onClick={close}>
          <X />
        </button>
      </div>
      {conn?.error && (
        <p role="alert" className="hist-warn">
          未连接本机服务，仅显示当前浏览器中的记录。请启动服务后刷新页面。
        </p>
      )}
      {notice && !focus && !error && (
        <p className="hist-success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="hist-warn" role="alert">
          {error}
        </p>
      )}
      {!focus ? (
        <>
          <div className="history-tools">
            <div className="history-filters">
              {[
                ["all", "全部"],
                ["done", "已出图"],
                ["other", "待完成"],
                ["trash", "回收站"],
              ].map(([key, t]) => (
                <button
                  key={key}
                  aria-pressed={filter === key}
                  onClick={() => choose(key)}
                >
                  {t}
                </button>
              ))}
            </div>
            <label>
              <Search />
              <input
                type="search"
                value={query}
                placeholder="搜索项目或活动需求"
                aria-label="搜索生成历史"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>
          <div className="history-body">
            {rows.length ? (
              <div className="history-grid">
                {rows.map((r) => (
                  <button
                    className="history-card"
                    key={r.id}
                    disabled={loading}
                    onClick={() => select(r)}
                  >
                    <div className="hist-thumb">
                      {r.thumb ? (
                        <img
                          alt={
                            r.status === "ready" ? "效果图 · 示意" : "场地原照"
                          }
                          src={r.thumb}
                        />
                      ) : (
                        <Clock3 />
                      )}
                      <span>
                        {r.status === "recovered" ? "场地原照 · " : ""}
                        {status[r.status]}
                      </span>
                    </div>
                    <div className="hist-text">
                      <strong>{r.name}</strong>
                      <p>{r.brief || r.input}</p>
                      <small>
                        {when(r.createdAt)} ·{" "}
                        {r.source === "home"
                          ? "首页方案"
                          : r.source === "import"
                            ? "项目导入"
                            : "对话出图"}
                        {r.restorable ? " · 可恢复为项目" : " · 旧记录"}
                      </small>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="history-empty">
                <Images />
                <strong>
                  {!conn || !records
                    ? "正在读取记录…"
                    : query
                      ? "未找到匹配记录"
                      : filter === "trash"
                        ? "回收站为空"
                        : filter === "all"
                          ? "还没有生成记录"
                          : "暂无此类记录"}
                </strong>
                {records && conn?.ready && filter === "all" && !query && (
                  <p>首页和对话框生成的效果图都会自动保存在这里。</p>
                )}
              </div>
            )}
          </div>
          <div className="history-note">
            {local
              ? "本机自动保存，重启服务后仍可查看。"
              : "记录保存在当前浏览器，清除网站数据前请下载。"}
            清空对话不影响生成历史。「导入旧图」支持蜂鸟项目或出图记录 JSON。
          </div>
        </>
      ) : (
        <div className="history-body history-detail">
          <div className="history-art">
            {focus.image ? (
              <img alt="历史效果图 · 示意" src={focus.image} />
            ) : (
              <div>
                <Clock3 />
                <h3>{status[focus.status]}</h3>
                <p>
                  {focus.status === "pending"
                    ? "服务仍在处理中，完成后将自动显示。"
                    : focus.status === "recovered"
                      ? "旧版未保存成图，已找回当时的活动需求与参考素材。"
                      : "未取得成图，已保留需求和附件，请先核对额度。"}
                </p>
              </div>
            )}
          </div>
          <div className="history-info">
            <h3>{focus.name}</h3>
            <small>
              {when(focus.createdAt)} · {focus.local ? "本机" : "本浏览器"}
            </small>
            <small>
              {focus.model}
              {focus.width ? " · " + focus.width + " × " + focus.height : ""}
            </small>
            {focus.brief && (
              <>
                <div className="history-prompt">
                  <b>活动需求</b>
                </div>
                <p>{focus.brief}</p>
              </>
            )}
            <div className="history-prompt">
              <b>{focus.brief ? "出图指令" : "活动需求"}</b>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(focus.input);
                    copy(true);
                  } catch {
                    warn("请选中文字手动复制。");
                  }
                }}
              >
                <Copy />
                {copied ? "已复制" : "复制"}
              </button>
            </div>
            <p>{focus.input}</p>
            <div className="history-refs">
              {[
                [focus.photo, "场地照片"],
                [focus.floor, "平面图"],
              ]
                .filter(([v]) => v)
                .map(([v, name]) => (
                  <a
                    href={v}
                    download={
                      name +
                      "-" +
                      focus.createdAt +
                      "." +
                      (v.startsWith("data:image/png")
                        ? "png"
                        : v.startsWith("data:image/webp")
                          ? "webp"
                          : "jpg")
                    }
                    key={name}
                  >
                    <img src={v} alt={name} />
                    {name} <Download />
                  </a>
                ))}
            </div>
            {focus.image && (
              <a
                className="history-save"
                href={focus.image}
                download={
                  "蜂鸟-" + focus.name + "-" + focus.createdAt + "-示意." + (focus.image.startsWith("data:image/webp")?"webp":"jpg")
                }
              >
                <Download />
                下载效果图
              </a>
            )}
            {focus.image && (
              <button
                type="button"
                className="history-backup"
                onClick={() => exportScene(focus)}
                title="包含成图、需求和参考图，可用「导入旧图」恢复"
              >
                <Download />
                备份出图记录
              </button>
            )}
            {!focus.trashed && focus.status !== "pending" && (
              <button className="history-reuse" onClick={() => reuse(focus)}>
                <PencilLine />
                在工作台打开
              </button>
            )}
            {!focus.trashed && focus.status !== "pending" && (
              <small style={{ marginTop: 6 }}>
                {focus.project
                  ? "按生成时的布局、效果图、物料清单和报价恢复为工作台项目，不会调用模型。"
                  : "旧版记录没保存布局参数：打开后按需求文字重建，缺的尺寸需补，效果图要重新生成。"}
              </small>
            )}
            {focus.status !== "pending" && (
              <button className="history-trash" onClick={() => trash(focus)}>
                {focus.trashed ? <RotateCcw /> : <Trash2 />}
                {focus.trashed ? "恢复记录" : "移入回收站"}
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
