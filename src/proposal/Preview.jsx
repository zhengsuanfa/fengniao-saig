import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Printer,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { num } from "./content";

export const Preview = React.forwardRef(function Preview(
  { pages, name, renderPage },
  ref,
) {
  const [page, select] = useState(0),
    [scale, resize] = useState(1),
    [zoom, zoomTo] = useState(false);
  const [saving, setSaving] = useState(false),
    [error, warn] = useState("");
  const stage = useRef(),
    canvas = useRef();
  const i = Math.min(page, pages.length - 1);
  const go = (n) => select(Math.max(0, Math.min(pages.length - 1, n)));
  useLayoutEffect(() => {
    const el = stage.current,
      sheet = canvas.current;
    const update = () => {
      if (!el.clientWidth || !sheet.offsetWidth) return;
      const fit = Math.min(
        (el.clientWidth - 28) / sheet.offsetWidth,
        (el.clientHeight - 28) / sheet.offsetHeight,
      );
      resize(zoom ? Math.max(1, fit * 1.6) : Math.max(0.08, fit));
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    update();
    return () => observer.disconnect();
  }, [zoom]);
  useLayoutEffect(() => {
    stage.current.scrollTo(0, 0);
    ref.current
      .querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [i, ref]);
  async function save() {
    if (saving) return;
    const title = document.title;
    warn("");
    setSaving(true);
    try {
      await document.fonts.ready;
      await Promise.all(
        [...document.querySelectorAll(".paper img")].map((img) => img.decode()),
      );
      document.title = name + "-空间设计与活动执行提案";
      window.print();
    } catch {
      warn("图片或打印窗口加载失败，请检查项目图片后重试。");
    } finally {
      document.title = title;
      setSaving(false);
    }
  }
  return createPortal(
    <dialog
      ref={ref}
      className="book-preview"
      aria-label="提案预览"
      onClose={() => {
        select(0);
        zoomTo(false);
        warn("");
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          return;
        }
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          go(i + (e.key === "ArrowRight" ? 1 : -1));
        }
      }}
    >
      <div className="bp-top">
        <button aria-label="关闭预览" onClick={() => ref.current.close()}>
          <X />
        </button>
        <strong>提案预览</strong>
        <span>{name}</span>
        <button className="blue" disabled={saving} onClick={save}>
          <Printer />
          {saving ? "准备中…" : "打印 / 存为 PDF"}
        </button>
      </div>
      <div className="bp-list">
        <b>提案目录　/　{pages.length} 页</b>
        {pages.map(([title], j) => (
          <button
            key={j}
            aria-current={i === j ? "page" : undefined}
            onClick={() => go(j)}
          >
            <span>{num(j + 1)}</span>
            {title}
          </button>
        ))}
      </div>
      <div className="bp-stage" ref={stage}>
        <div
          style={{
            width: "calc(297mm * " + scale + ")",
            height: "calc(209.9mm * " + scale + ")",
          }}
        >
          <div
            ref={canvas}
            className="bk-book"
            style={{ transform: "scale(" + scale + ")" }}
          >
            {renderPage(pages[i], i)}
          </div>
        </div>
      </div>
      <div className="bp-controls">
        <button onClick={() => go(i - 1)} disabled={!i} aria-label="上一页">
          <ChevronLeft />
        </button>
        <span aria-live="polite">
          {num(i + 1)} / {num(pages.length)}
        </span>
        <button
          onClick={() => go(i + 1)}
          disabled={i === pages.length - 1}
          aria-label="下一页"
        >
          <ChevronRight />
        </button>
        <button
          aria-label={zoom ? "适合窗口" : "放大查阅"}
          onClick={() => zoomTo(!zoom)}
        >
          {zoom ? <ZoomOut /> : <ZoomIn />}
        </button>
        {error && <div role="alert">{error}</div>}
      </div>
    </dialog>,
    document.body,
  );
});
