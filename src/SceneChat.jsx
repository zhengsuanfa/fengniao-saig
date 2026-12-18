import React, { useEffect, useRef, useState } from "react";
import {
  ImagePlus,
  Map,
  X,
  Download,
  Maximize,
  Check,
  LoaderCircle,
} from "lucide-react";

export function ReferenceSlots({ files, pick, remove, busy, compact }) {
  return (
    <div className={"ref-slots" + (compact ? " ref-quick" : "")}>
      {[
        ["photo", "场地照片", ImagePlus],
        ["floor", "平面图", Map],
      ].map(([key, name, Icon]) => {
        const item = files[key];
        return (
          <div className="ref-cell" key={key}>
            <label title={item ? item.name + " · 点击替换" : "上传" + name}>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={"上传" + name}
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) pick(key, file);
                }}
              />
              {item ? <img alt={name + "缩略图"} src={item.src} /> : <Icon />}
              <span>
                {name}
                {!compact && (
                  <small>
                    {item
                      ? item.name
                      : key === "photo"
                        ? "点击上传"
                        : "点击上传"}
                  </small>
                )}
              </span>
            </label>
            {item && (
              <button
                type="button"
                disabled={busy}
                aria-label={"移除" + name}
                onClick={() => remove(key)}
              >
                <X />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function RenderWait({ stop, local }) {
  const [elapsed, tick] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(
      () => tick(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="render-wait">
      <div className="ai-loading">
        <LoaderCircle /> 正在分析场地并出图 · {elapsed} 秒
        <button onClick={stop}>停止等待</button>
      </div>
      <small>
        {local
          ? "停止等待后，后台仍会继续出图并消耗额度。请在生成历史中查看进度。"
          : "请保留此页直到保存完成。停止等待仍可能消耗额度。"}
      </small>
    </div>
  );
}

export function SceneResult({ item, adopt, applied, disabled }) {
  const dialog = useRef(null);
  const { image, model, width, height } = item;
  const controls = (
    <div className="render-controls">
      <a
        className="download-scene"
        download={"蜂鸟-现场效果图-示意."+(image.startsWith("data:image/webp")?"webp":"jpg")}
        href={image}
      >
        <Download /> 下载示意图
      </a>
      <button
        type="button"
        className="blue"
        disabled={disabled || applied}
        onClick={() => {
          dialog.current?.close();
          adopt(item);
        }}
      >
        <Check />
        {applied ? "已采用" : "采用到项目"}
      </button>
    </div>
  );
  return (
    <div className="render-result">
      <button
        type="button"
        className="scene-thumb"
        aria-label="放大现场效果图"
        onClick={() => dialog.current.showModal()}
      >
        <img
          src={image}
          alt="现场效果图 · 示意"
          onLoad={(e) => {
            const log = e.currentTarget.closest(".ai-log");
            if (log) {
              log.scrollTop = log.scrollHeight;
            }
          }}
        />
        <Maximize />
      </button>
      <small>
        {model}　·　{width} × {height}
      </small>
      {controls}
      <small>采用会替换项目原照、底图和效果图，保留现有布局参数与报价。</small>
      <dialog className="scene-dialog" ref={dialog} aria-label="现场效果图预览">
        <div className="scene-head">
          现场效果图 · 示意
          <button
            aria-label="关闭效果图预览"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <img src={image} alt="放大效果图 · 示意" />
        {controls}
      </dialog>
    </div>
  );
}
