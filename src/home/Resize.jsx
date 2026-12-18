import React from "react";

// Use pointer capture so dragging stays continuous outside the original gutter.
export function Gripper({
  label,
  axis = "x",
  reverse = false,
  min,
  max,
  read,
  change,
  reset,
  extra = "",
}) {
  const sign = reverse ? -1 : 1;
  const limit = (v) =>
    Math.max(min, Math.min(typeof max === "function" ? max() : max, v));
  function start(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const h = e.currentTarget,
      prop = axis === "x" ? "clientX" : "clientY";
    const v = read(h),
      x = e[prop];
    h.setPointerCapture(e.pointerId);
    h.onpointermove = (ev) => change(limit(v + (ev[prop] - x) * sign));
    h.onlostpointercapture = () => {
      h.onpointermove = null;
      h.onlostpointercapture = null;
    };
  }
  return (
    <div
      role="separator"
      tabIndex={0}
      title={label + " · 拖动调整，双击复位"}
      aria-label={label}
      aria-orientation={axis === "x" ? "vertical" : "horizontal"}
      className={"fn-split fn-split-" + axis + " " + extra}
      onPointerDown={start}
      onKeyDown={(e) => {
        const i = (
          axis === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"]
        ).indexOf(e.key);
        if (i >= 0) {
          e.preventDefault();
          change(limit(read(e.currentTarget) + (i ? 1 : -1) * sign * 20));
        }
        if (e.key === "Home") reset();
      }}
      onDoubleClick={reset}
    />
  );
}
