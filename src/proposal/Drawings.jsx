import React from "react";
import { clean } from "../engine.js";

// Parallel projection, in metres. All boxes and seats share one transform.
export function Axon({ data }) {
  const { p, g, a, b, site, vip } = data;
  const height = Math.max(a.h + b.h, 3.2);
  const k = Math.min(
    574 / (p.w * 0.87 + p.d * 0.67),
    342 / (p.w * 0.34 + p.d * 0.45 + height * 0.86),
    22,
  );
  const originX = 335 - (k * (p.w * 0.87 - p.d * 0.67)) / 2,
    originY = 248 - (k * (p.w * 0.34 + p.d * 0.45 - height * 0.86)) / 2;
  const pt = (x, y, z = 0) => [
    clean(originX + k * (x * 0.87 - y * 0.67)),
    clean(originY + k * (x * 0.34 + y * 0.45 - z * 0.86)),
  ];
  const path = (...points) =>
    "M" + points.map((c) => pt(...c).join(",")).join("L");
  function slab(x, y, z, w, d, h, top, left, right) {
    return (
      <>
        <path
          d={
            path(
              [x, y + d, z],
              [x + w, y + d, z],
              [x + w, y + d, z + h],
              [x, y + d, z + h],
            ) + "Z"
          }
          fill={left}
        />
        <path
          d={
            path(
              [x + w, y, z],
              [x + w, y + d, z],
              [x + w, y + d, z + h],
              [x + w, y, z + h],
            ) + "Z"
          }
          fill={right}
        />
        <path
          d={
            path(
              [x, y, z + h],
              [x + w, y, z + h],
              [x + w, y + d, z + h],
              [x, y + d, z + h],
            ) + "Z"
          }
          fill={top}
        />
      </>
    );
  }
  const objects = [];
  function add(x, y, node) {
    objects.push({ depth: x * 0.34 + y * 0.45, node });
  }
  add(
    a.x,
    a.y,
    slab(a.x, a.y, 0, a.w, a.d, a.h, "#3868cb", "#193779", "#224da4"),
  );
  add(
    b.x + b.w,
    b.y + b.d,
    <>
      {slab(b.x, b.y, a.h, b.w, b.d, b.h, "#92beff", "#1453e5", "#07377d")}
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          stroke="#74c7ff"
          strokeWidth=".8"
          opacity=".66"
          d={path(
            [b.x, b.y + b.d, a.h + b.h * (0.08 + 0.037 * i)],
            [b.x + b.w * 0.46, b.y + b.d, a.h + b.h * (0.65 - 0.031 * i)],
            [b.x + b.w, b.y + b.d, a.h + b.h * (0.88 - 0.057 * i)],
          )}
          fill="none"
        />
      ))}
    </>,
  );
  for (const z of g.zones.slice(2))
    add(
      z.x + z.w / 2,
      z.y + z.d / 2,
      slab(z.x, z.y, 0, z.w, z.d, z.h ?? 0.04, "#66d7cd", "#14968f", "#167176"),
    );
  for (const [x, y, d] of site.columns || []) {
    const [X, Y] = pt(x, y),
      rx = k * d * 0.55,
      ry = rx * 0.49,
      H = Math.min(site.height || height, height) * k * 0.86;
    add(
      x,
      y,
      <g opacity=".72" stroke="#768ea8" strokeWidth=".7">
        <ellipse cx={X} cy={Y} rx={rx} ry={ry} fill="#b2c2d3" />
        <path
          d={"M" + (X - rx) + " " + Y + "v-" + H + "h" + 2 * rx + "v" + H}
          fill="#c8d5e5"
        />
        <ellipse cx={X} cy={Y - H} rx={rx} ry={ry} fill="#f3f8ff" />
      </g>,
    );
  }
  // Group repeated chair faces into paths so large projects stay fast to print.
  const seats = [
    ["", "", ""],
    ["", "", ""],
  ];
  g.chairs.forEach(([x, y], idx) => {
    const c = seats[Number(idx < vip)];
    c[0] +=
      path(
        [x - 0.23, y - 0.22, 0.46],
        [x + 0.23, y - 0.22, 0.46],
        [x + 0.23, y + 0.21, 0.46],
        [x - 0.23, y + 0.21, 0.46],
      ) + "Z";
    c[1] +=
      path(
        [x - 0.23, y + 0.21, 0.12],
        [x + 0.23, y + 0.21, 0.12],
        [x + 0.23, y + 0.21, 0.79],
        [x - 0.23, y + 0.21, 0.79],
      ) + "Z";
    c[2] +=
      path(
        [x + 0.23, y + 0.21, 0.12],
        [x + 0.23, y + 0.21, 0.79],
        [x + 0.23, y + 0.15, 0.79],
        [x + 0.23, y + 0.15, 0.45],
        [x + 0.23, y - 0.22, 0.45],
        [x + 0.23, y - 0.22, 0.12],
      ) + "Z";
  });
  const line = (x, y, x1, y1) => path([x, y], [x1, y1]);
  const mid = p.w / 2;
  const [sx, sy] = pt(b.x + b.w * 0.5, b.y + b.d, a.h + b.h);
  const [cx, cy] = pt(mid - p.gap / 2 - 0.31, g.first + (g.rows - 1) * 0.52);
  const callout = (label, x, y, endX, endY, isRight) => (
    <g
      fill="#174d9c"
      fontFamily="Arial,PingFang SC,sans-serif"
      fontSize="14"
      fontWeight="600"
    >
      <path
        d={"M" + x + " " + y + "V" + endY + "H" + endX}
        stroke="white"
        strokeWidth="3"
        fill="none"
      />
      <path
        d={"M" + x + " " + y + "V" + endY + "H" + endX}
        stroke="#517bb3"
        strokeWidth="1"
        fill="none"
      />
      <circle
        cx={x}
        cy={y}
        r="3.4"
        fill="#174d9c"
        stroke="white"
        strokeWidth="1.2"
      />
      <text x={endX} y={endY - 8} textAnchor={isRight ? "end" : "start"}>
        {label}
      </text>
    </g>
  );
  return (
    <svg
      viewBox="0 0 670 480"
      className="bk-axon"
      role="img"
      aria-label="按项目点位绘制的场地轴测图"
    >
      <g strokeLinejoin="round">
        {slab(0, 0, -0.35, p.w, p.d, 0.35, "#eef4ff", "#b0c6eb", "#a1bce9")}
        <g stroke="#c4d6eb" strokeWidth=".6">
          {Array.from({ length: Math.floor(p.w) }, (_, i) => (
            <path key={i} d={line(i, 0, i, p.d)} />
          ))}
          {Array.from({ length: Math.floor(p.d) }, (_, i) => (
            <path key={i} d={line(0, i, p.w, i)} />
          ))}
        </g>
        {(site.keepClear || []).map(([x, y, w, h], i) => (
          <path
            key={i}
            d={path([x, y], [x + w, y], [x + w, y + h], [x, y + h]) + "Z"}
            stroke="#ed9242"
            fill="#ffecce"
            strokeDasharray="3 2"
          />
        ))}
        <path
          d={
            path(
              [mid - p.gap / 2, g.first - 0.5],
              [mid + p.gap / 2, g.first - 0.5],
              [mid + p.gap / 2, p.d],
              [mid - p.gap / 2, p.d],
            ) + "Z"
          }
          fill="#c9deff"
        />
        <path
          d={line(mid, p.d, mid, g.first - 0.55)}
          stroke="#285fd8"
          strokeDasharray="6 4"
          strokeWidth="1.6"
        />
        <path
          d={
            path(
              [mid, g.first - 0.78],
              [mid - 0.4, g.first + 0.1],
              [mid + 0.4, g.first + 0.1],
            ) + "Z"
          }
          fill="#285fd8"
        />
        {seats.map((c, i) =>
          c.map((d, j) => (
            <path
              key={i + "-" + j}
              d={d}
              fill={
                (i
                  ? ["#ffcf8d", "#ef8430", "#af4f14"]
                  : ["#adccff", "#668ac4", "#335585"])[j]
              }
            />
          )),
        )}
        {objects
          .sort((u, v) => u.depth - v.depth)
          .map((o, i) => (
            <g key={i}>{o.node}</g>
          ))}
        {callout(
          "B   /   " + b.label + "  " + b.w + " × " + b.h + " m",
          sx,
          sy,
          628,
          Math.max(59, Math.min(sy - 54, 97)),
          true,
        )}
        {callout(
          "S   /   " + g.rows + " 排 · " + p.n + " 席",
          cx,
          cy,
          39,
          Math.max(94, Math.min(cy - 51, 135)),
          false,
        )}
        <g stroke="#6587b9" strokeWidth=".8" fill="none">
          <path
            d={
              line(0, p.d + 1.4, p.w, p.d + 1.4) +
              line(p.w + 1.4, 0, p.w + 1.4, p.d)
            }
          />
          {[0, p.w].map((x) => (
            <path key={x} d={line(x, p.d + 0.6, x, p.d + 1.8)} />
          ))}
          {[0, p.d].map((y) => (
            <path key={y} d={line(p.w + 0.6, y, p.w + 1.8, y)} />
          ))}
        </g>
        <g
          fontFamily="Arial"
          fontSize="14"
          fontWeight="bold"
          fill="#46628a"
          textAnchor="middle"
        >
          <text
            transform={"translate(" + pt(mid, p.d + 1.4) + ") rotate(21.35)"}
            dy="16"
          >
            {p.w} m
          </text>
          <text
            transform={
              "translate(" + pt(p.w + 1.4, p.d / 2) + ") rotate(-33.89)"
            }
            dy="16"
          >
            {p.d} m
          </text>
        </g>
      </g>
    </svg>
  );
}

function Dim({ x, x2, y, caption, vertical = false }) {
  return (
    <g
      transform={
        vertical ? "translate(0 " + (x + x2) + ") rotate(-90)" : undefined
      }
    >
      <path
        stroke="#91b6e3"
        strokeWidth="1"
        d={
          "M" +
          x +
          " " +
          y +
          "H" +
          x2 +
          " M" +
          x +
          " " +
          (y - 5) +
          "v10 M" +
          x2 +
          " " +
          (y - 5) +
          "v10"
        }
      />
      <text
        x={(x + x2) / 2}
        y={y - 7}
        fill="white"
        fontSize="14"
        textAnchor="middle"
      >
        {caption}
      </text>
    </g>
  );
}
export function Front({ data: { a, b } }) {
  const left = Math.min(a.x, b.x),
    right = Math.max(a.x + a.w, b.x + b.w);
  const k = Math.min(570 / (right - left), 190 / (a.h + b.h));
  const x = 350 - ((right - left) * k) / 2,
    deckX = x + k * (a.x - left),
    screenX = x + k * (b.x - left);
  const y = 248 - k * a.h,
    top = y - k * b.h;
  return (
    <svg viewBox="0 0 700 310" role="img" aria-label="舞台台口及背景正立面示意">
      <path stroke="#76a7df" d="M16 248H684" />
      <rect
        x={screenX}
        y={top}
        width={b.w * k}
        height={b.h * k}
        stroke="#8ccaff"
        strokeWidth="1.5"
        fill="#174ca9"
      />
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          d={
            "M" +
            screenX +
            " " +
            (top + b.h * k * (0.51 + 0.03 * i)) +
            "c" +
            [
              b.w * k * 0.27,
              b.h * k * (0.6 - 0.04 * i),
              b.w * k * 0.56,
              -b.h * k * (0.8 - 0.06 * i),
              b.w * k,
              -b.h * k * (0.32 - 0.012 * i),
            ].join(" ")
          }
          stroke="#95dcff"
          opacity=".57"
          fill="none"
        />
      ))}
      <rect
        x={deckX}
        y={y}
        width={k * a.w}
        height={k * a.h}
        stroke="#c3e5ff"
        fill="#6b9fdd"
      />
      <path
        d={"M" + (deckX + (k * a.w) / 2) + " 32V260"}
        stroke="#b7d6ff"
        strokeDasharray="8 3 2 3"
        opacity=".62"
      />
      <Dim x={deckX} x2={deckX + a.w * k} y={282} caption={a.w + " m"} />
      <Dim
        x={screenX}
        x2={screenX + b.w * k}
        y={top - 14}
        caption={b.w + " m"}
      />
      <Dim vertical x={top} x2={y} y={x - 21} caption={b.h + " m"} />
      <Dim
        vertical
        x={top}
        x2={248}
        y={700 - x + 33}
        caption={clean(a.h + b.h) + " m"}
      />
    </svg>
  );
}

export function Section({ data: { a, b, p, g, front, last } }) {
  const k = Math.min(898 / p.d, 103 / (a.h + b.h)),
    origin = (972 - p.d * k) / 2;
  const x = (y) => origin + y * k,
    floor = 131;
  return (
    <svg
      viewBox="0 0 972 188"
      aria-label="主屏至各排座椅中心纵向尺寸示意"
      role="img"
    >
      <rect
        x={x(a.y)}
        y={floor - a.h * k}
        width={a.d * k}
        height={a.h * k}
        fill="#4c87cf"
        stroke="#b1d2ff"
      />
      <rect
        x={x(b.y)}
        y={floor - (b.h + a.h) * k}
        width={b.d * k}
        height={b.h * k}
        fill="#88caff"
        stroke="#b1d2ff"
      />
      <path stroke="#849fc9" d={"M" + origin + " " + floor + "H" + x(p.d)} />
      {Array.from({ length: g.rows }, (_, i) => (
        <g
          key={i}
          transform={
            "translate(" + x(g.first + i) + " " + floor + ") scale(" + k + ")"
          }
        >
          <path
            d="M-.23 0V-.43H.22V0M.22-.43L.25-.8"
            strokeWidth=".058"
            stroke={i ? "#b1d2ff" : "#ffab61"}
            fill="none"
          />
          <path
            d="M-.23-.45H.21V-.77"
            stroke={i ? "#b1d2ff" : "#ffab61"}
            strokeWidth=".09"
            fill="none"
          />
        </g>
      ))}
      <Dim x={x(b.y + b.d)} x2={x(g.first)} y={158} caption={front + " m"} />
      {g.rows > 1 && (
        <Dim
          x={x(b.y + b.d)}
          x2={x(g.first + g.rows - 1)}
          y={20}
          caption={last + " m"}
        />
      )}
      {[g.first, ...(g.rows > 1 ? [g.first + g.rows - 1] : [])].map((v, i) => (
        <path
          key={i}
          stroke="#98b8e1"
          strokeDasharray="4 4"
          d={
            "M" +
            x(v) +
            " " +
            (i ? 24 : 135) +
            "V" +
            (i ? floor - 1.1 * k : 159)
          }
        />
      ))}
    </svg>
  );
}

// Phase overlays use the same venue coordinates. Only the aisle is directional.
// Highlight reception and post-show areas without inventing surveyed walking paths.
export function PhasePlan({ data: { g, p, site }, phase, tone }) {
  const scale = Math.min(274 / p.w, 220 / p.d);
  const mid = p.w / 2,
    front = g.first - 0.54,
    rear = p.d - 0.35;
  const aisle = p.gap * scale;
  const start = phase === 2 ? front : rear,
    end = phase === 2 ? rear : front;
  const sign = phase === 2 ? 1 : -1;
  const tip = scale * end;
  const half = Math.min(5, aisle * 0.37);
  const seats = g.chairs
    .map(
      ([x, y]) =>
        "M" +
        clean((x - 0.25) * scale) +
        " " +
        clean((y - 0.25) * scale) +
        "h" +
        scale * 0.5 +
        "v" +
        scale * 0.5 +
        "h-" +
        scale * 0.5 +
        "Z",
    )
    .join("");
  return (
    <svg
      role="img"
      aria-label={["来宾入座示意", "机器人入场示意", "散场分流示意"][phase]}
      viewBox="0 0 310 264"
    >
      <g
        transform={
          "translate(" +
          (155 - mid * scale) +
          " " +
          (124 - (p.d * scale) / 2) +
          ")"
        }
      >
        <rect
          width={p.w * scale}
          height={p.d * scale}
          fill="white"
          stroke="#8397b1"
          strokeWidth="1.5"
        />
        {(site.keepClear || []).map(([x, y, w, h], i) => (
          <rect
            key={i}
            x={x * scale}
            y={y * scale}
            width={w * scale}
            height={h * scale}
            fill="#fff2e6"
            stroke="#c4803a"
            strokeDasharray="2 2"
          />
        ))}
        {(site.columns || []).map(([x, y, d], i) => (
          <circle
            key={i}
            cx={x * scale}
            cy={y * scale}
            r={(d * scale) / 2}
            fill="#788697"
          />
        ))}
        {g.zones.map((z) => {
          const active =
            phase === 0
              ? z.id === "C"
              : phase === 1
                ? z.id === "B"
                : z.id === "D" || z.id.startsWith("E");
          return (
            <rect
              key={z.id}
              x={z.x * scale}
              y={z.y * scale}
              width={z.w * scale}
              height={z.d * scale}
              fill={active ? tone : z.id === "A" ? "#304968" : "#a2b2c9"}
              stroke={active ? tone : "none"}
              strokeWidth="1.8"
            />
          );
        })}
        <path
          d={seats}
          fill={phase === 0 ? tone : "#c9d4e4"}
          opacity={phase === 0 ? 0.76 : 1}
        />
        <g transform={"translate(" + mid * scale + " 0)"}>
          <rect
            x={-aisle / 2}
            y={front * scale}
            width={aisle}
            height={(p.d - front) * scale}
            fill={tone}
            opacity=".12"
          />
          <path
            d={"M0 " + scale * start + "V" + tip}
            stroke={tone}
            strokeWidth="2.3"
            strokeDasharray="5 3"
          />
          <path
            d={
              "M0 " +
              tip +
              "l" +
              half +
              " " +
              -sign * half * 2 +
              "h-" +
              2 * half +
              "Z"
            }
            fill={tone}
          />
          <circle cy={start * scale} r="3.4" fill={tone} />
          <text
            y={p.d * scale + 17}
            fontSize="11"
            textAnchor="middle"
            fill="#334f73"
          >
            主入口
          </text>
        </g>
      </g>
    </svg>
  );
}
