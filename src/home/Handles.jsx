import React, { useRef } from "react";
import { move } from "./arrange";
import { plan } from "../engine";
export function Handles({ project, zones, chairs, unit, preview, commit }) {
  const drag = useRef(null);
  const begin =
    (id, edge = "") =>
    (e) => {
      if (drag.current || e.button !== 0) return;
      e.preventDefault();
      const target = e.currentTarget;
      drag.current = {
        id,
        edge,
        x: e.clientX,
        y: e.clientY,
        unit: target.getScreenCTM().a * unit,
      };
      target.setPointerCapture(e.pointerId);
    };
  const update = (e) => {
    const d = drag.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const next = move(
      project,
      d.id,
      d.edge,
      (e.clientX - d.x) / d.unit,
      (e.clientY - d.y) / d.unit,
    );
    d.next = next;
    if (next) preview(next);
  };
  function end(e) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    preview(null);
    if (e.type === "pointercancel" || !d.next) return;
    const issues = plan(d.next).issues;
    commit(d.next, issues[0]);
  }
  function grip(id, title, x, y, width, height, edge) {
    const cursor = !edge
      ? id === "S"
        ? "ns-resize"
        : "move"
      : ["l", "r"].includes(edge)
        ? "ew-resize"
        : "ns-resize";
    return (
      <rect
        className="fn-handle"
        key={edge || "center"}
        x={x}
        y={y}
        width={width}
        height={height}
        fill="transparent"
        aria-label={title}
        style={{ cursor, touchAction: "none" }}
        onPointerDown={begin(id, edge)}
        onPointerMove={update}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <title>{title}</title>
      </rect>
    );
  }
  return (
    <g>
      {chairs.length > 0 &&
        grip(
          "S",
          "上下移动观众席",
          Math.min(...chairs.map((c) => c[0])) * unit - 0.25 * unit,
          (chairs[0][1] - 0.25) * unit,
          (Math.max(...chairs.map((c) => c[0])) -
            Math.min(...chairs.map((c) => c[0])) +
            0.5) *
            unit,
          (chairs.at(-1)[1] - chairs[0][1] + 0.5) * unit,
        )}
      {zones.map((z) => {
        const x = z.x * unit,
          y = z.y * unit,
          w = z.w * unit,
          h = z.d * unit;
        return (
          <g key={z.id}>
            {grip(z.id, "移动" + z.label, x, y - 1, w, h + 2)}
            {["A", "B"].includes(z.id) && (
              <>
                {grip(
                  z.id,
                  "调整" + z.label + "左边界",
                  x - 4,
                  y - 3,
                  8,
                  h + 6,
                  "l",
                )}
                {grip(
                  z.id,
                  "调整" + z.label + "右边界",
                  x + w - 4,
                  y - 3,
                  8,
                  h + 6,
                  "r",
                )}
              </>
            )}
            {z.id === "A" && (
              <>
                {grip(z.id, "调整舞台上边界", x, y - 6, w, 7, "t")}
                {grip(z.id, "调整舞台下边界", x, y + h - 4, w, 8, "b")}
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}
