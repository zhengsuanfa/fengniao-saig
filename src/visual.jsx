import { Handles } from "./home/Handles";
import React from "react";
import { plan, signature, initial, clean } from "./engine";
import hall from "./assets/hall.jpg";
import lawn from "./assets/lawn.jpg";
import garden from "./assets/garden.png";
import prism from "./assets/prism.png";
export const original = (p) =>
  p.photo || (p.key === "A" ? hall : p.key === "B" ? lawn : "");
export const aiPhoto = (p) =>
  p.custom && p.linked === signature(p)
    ? p.custom
    : !p.photo &&
        !p.base &&
        p.key !== "C" &&
        signature(initial(p.key)) === signature(p)
      ? p.key === "B"
        ? garden
        : prism
      : "";
// 示例项目未改动时显示的仓库预置图：不是本次实时生成的，界面上一律用中性标注。
export const presetPhoto = (p) => !!aiPhoto(p) && !(p.custom && p.linked === signature(p));
export const colmap = {
  A: "#1556e3",
  B: "#113ca4",
  C: "#008575",
  D: "#b75b13",
};
export function Floor({ p: source, raw = false, onArrange, publication = false }) {
  const [editing, preview] = React.useState(null);
  const p = editing || source;
  const { zones, chairs, by, first } = plan(p),
    b = p.mode === "garden";
  const sw = 860,
    sh = 630,
    k = Math.min(740 / p.w, 506 / p.d),
    w = p.w * k,
    d = p.d * k,
    x = (sw - w) / 2,
    y = (sh - d) / 2 + 6,
    mid = w / 2;
  const text = (x, y, s, size = 14, fill = "#233552", opts = {}) => (
    <text
      x={x}
      y={y}
      fontSize={size}
      fill={fill}
      textAnchor="middle"
      fontWeight="550"
      {...opts}
    >
      {s}
    </text>
  );
  const point = (u, v, s, align = "start") => (
    <g>
      <circle
        cx={u}
        cy={v}
        r="4"
        fill="#fff"
        stroke="#ed8a2b"
        strokeWidth="2"
      />
      {text(u + (align === "start" ? 9 : -9), v + 4, s, 12, "#925326", {
        textAnchor: align,
      })}
    </g>
  );
  const entry = p.site?.entry ?? (p.key === "C" ? null : 2.4);
  const c = mid - (entry||0)*k/2, e = mid + (entry||0)*k/2;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={publication ? [x-66,y-62,w+108,d+116].join(" ") : "0 0 860 630"}
      className="plan"
      role="img"
      aria-label={raw ? "原始点位图" : "功能分区图"}
      fontFamily="PingFang SC, Microsoft YaHei, sans-serif"
    >
      <g transform={"translate(" + x + " " + y + ")"}>
        <path
          d={
            "M0 -15V-32 M0 -23H" +
            w +
            " M" +
            w +
            " -15V-32 M-15 0H-32 M-23 0V" +
            d +
            " M-15 " +
            d +
            "H-32"
          }
          fill="none"
          stroke="#5a6b88"
        />
        {text(mid, -32, p.w + " m", 16)}
        {text(-32, d / 2, p.d + " m", 16, "#233552", {
          transform: "rotate(-90 -32 " + d / 2 + ")",
        })}
        <rect
          width={w}
          height={d}
          fill={b ? "#f6fbf6" : "white"}
          stroke={b ? "#689177" : "#283955"}
          strokeWidth="2"
          strokeDasharray={b ? "8 4" : ""}
        />
        {p.base ? (
          <image
            href={p.base}
            width={w}
            height={d}
            opacity={raw ? 0.95 : publication ? 0.14 : 0.38}
            preserveAspectRatio="none"
          />
        ) : b ? (
          <g>
            <rect
              x=".8"
              y=".8"
              width={w - 1.6}
              height={k - 1.6}
              fill="#ddebd9"
            />
            {text(mid, 0.5 * k + 5, "树冠侧 · 留空 1 m", 13, "#46704a")}
          </g>
        ) : (
          <g>
            <path
              d={"M4 4 H" + (w - 4) + "V" + (d - 4) + "H4 Z"}
              fill="none"
              stroke="#96a2b3"
            />
            {[0.17, 0.5, 0.83].map((i, j) => (
              <g key={j}>
                {[0, w].map((t) => (
                  <rect
                    key={t}
                    x={t - 5}
                    y={i * d - 7}
                    width="10"
                    height="14"
                    fill="#d2dbe6"
                    stroke="#384c69"
                  />
                ))}
              </g>
            ))}
            <rect
              x="-3"
              y={d * 0.6}
              width="10"
              height={k * 2.5}
              fill="#eff5fc"
              stroke="#657993"
            />
            {raw &&
              text(18, d * 0.6 + 1.25 * k, "卷帘门", 13, "#263952", {
                transform: "rotate(-90 18 " + (d * 0.6 + 1.25 * k) + ")",
              })}
            {raw && point(w - 12, d * 0.4, "配电箱 · 待核", "end")}
          </g>
        )}
        {entry && <g><path d={"M" + c + " " + d + "H" + e} stroke="#fff" strokeWidth="10" />
        <path
          d={
            "M" +
            c +
            " " +
            (d - 7) +
            "V" +
            (d + 6) +
            " M" +
            e +
            " " +
            (d - 7) +
            "V" +
            (d + 6)
          }
          stroke="#243f61"
          strokeWidth="3"
        />
        </g>}
        {text(mid, d + 25, entry ? "主入口  "+entry+" m" : "入口尺寸待核", 15)}
        {!raw && p.site?.columns?.map(([cx,cy,diam],i)=><circle key={i} cx={cx*k} cy={cy*k} r={diam*k/2} fill="#435a71" stroke="white" strokeWidth={1.5}/>)}
        {!raw && p.site?.keepClear?.map(([cx,cy,width,height],i)=><rect key={i} x={cx*k} y={cy*k} width={width*k} height={height*k} fill="#ff9b2818" stroke="#e28424" strokeDasharray="4 3"/>)}
        {publication && !raw && <path
          d={"M"+(mid-p.gap*k/2)+" "+d+"V"+((first-.5)*k)+"h"+(p.gap*k)+"V"+d}
          fill="#e8f1ff" stroke="none"/>}
        {raw && (
          <g>
            {text(mid, d / 2 - 6, p.w + " × " + p.d + " m", 24, "#243852", {
              stroke: "white",
              strokeWidth: 5,
              paintOrder: "stroke",
            })}
            {text(mid, d / 2 + 27, clean(p.w * p.d) + " ㎡", 17, "#4c617f", {
              stroke: "white",
              strokeWidth: 4,
              paintOrder: "stroke",
            })}
          </g>
        )}
        {!raw && (
          <>
            {zones.map((z) => {
              let x = z.x * k,
                y = z.y * k,
                ww = z.w * k,
                dd = z.d * k,
                color = colmap[z.id] || "#087e96";
              return (
                <g key={z.id}>
                  <rect
                    x={x}
                    y={y}
                    width={ww}
                    height={dd}
                    rx={z.id === "B" ? 1 : 3}
                    fill={z.id === "A" ? "#dae7ff" : color}
                    stroke={color}
                    strokeWidth={1.4}
                  />
                  {z.id === "A"
                    ? text(
                        x + ww / 2,
                        y + dd * 0.6 + 4,
                        "A  主舞台   " + z.w + " × " + z.d + " m",
                        Math.min(16, ww / 9, dd * 0.42),
                        "#143675",
                      )
                    : z.id === "B"
                      ? text(
                          x + ww / 2,
                          y - 6,
                          "B  " + (b ? "书页板" : "LED") + " " + z.w + " m",
                          Math.min(13, ww / 5.2),
                          color,
                        )
                      : text(
                          x + ww / 2,
                          y + dd + 15,
                          z.id.startsWith("E") ? z.id : z.id + " " + z.label,
                          publication ? Math.min(15, k * 0.58) : Math.min(13, k * 0.46),
                          color,
                          {
                            stroke: publication ? "none" : "#fff",
                            strokeWidth: 3,
                            paintOrder: "stroke",
                          },
                        )}
                </g>
              );
            })}
            {chairs.map(([a, f], i) => (
              <g
                className="seat"
                key={i}
                transform={
                  "translate(" + a * k + " " + f * k + ") scale(" + k + ")"
                }
              >
                <rect
                  x={-0.25}
                  y={-0.25}
                  width=".5"
                  height=".5"
                  rx=".085"
                  fill={i < p.site?.vip ? "#ffca72" : b ? "#f8e8cb" : "#e4eaf3"}
                  stroke={b ? "#91652e" : "#50627d"}
                  strokeWidth=".034"
                />
                <path
                  d="M-.21 .16H.21"
                  stroke={b ? "#91652e" : "#50627d"}
                  strokeWidth=".054"
                />
              </g>
            ))}
            <path
              d={"M" + mid + " " + (d - 5) + " V" + (first - 0.6) * k}
              stroke="#1761f6"
              strokeWidth={2.5}
              fill="none"
              strokeDasharray="7 6"
            />
            {[(first - 0.65) * k, d - 28].map((v, i) => (
              <path
                d={"M" + (mid - 6) + " " + (v + 6) + "l6 -10 6 10z"}
                fill="#1761f6"
                key={i}
              />
            ))}
            {publication && <rect x={mid-18} y={(d+(first-.5)*k)/2-11} width="36" height="15" fill="white"/>}
            {text(
              mid,
              (d + (first - 0.5) * k) / 2,
              p.gap + " m",
              12,
              "#1556e3",
              { stroke: publication ? "none" : "#fff", strokeWidth: 5, paintOrder: "stroke" },
            )}
          </>
        )}
        {!raw && onArrange && (
          <Handles
            project={source}
            zones={zones}
            chairs={chairs}
            unit={k}
            preview={preview}
            commit={onArrange}
          />
        )}
        <circle cx="0" cy="0" r="3.3" fill="#1556e3" />
        {text(-9, -6, "O", 12, "#1556e3")}
      </g>
    </svg>
  );
}
// A responsive stage projection uses the same chair and deck coordinates as the drawing.
export function Model({ p }) {
  let { chairs, zones } = plan(p),
    by = zones[0].y,
    b = p.mode === "garden";
  const img = original(p),
    cx = 600 + p.dx * 12,
    base = (b ? 508 : 480) + p.dy * 8,
    scale = p.scale / 100;
  const [ratio,setRatio]=React.useState(1.5);
  React.useEffect(()=>{
    if(!img)return;
    let cancelled=false;
    const bitmap=new Image();
    bitmap.onload=()=>{if(!cancelled)setRatio(bitmap.naturalWidth/bitmap.naturalHeight)};
    bitmap.src=img;
    return ()=>{cancelled=true}
  },[img]);
  const vh=1200/ratio;
  function pos(x, y, z = 0) {
    const cam=p.site?.camera;
    if(cam){
      const [left,right,ground,top]=cam.map(n=>n/1000);
      const factor=scale/(1-y/(p.d*1.035));
      const horizontal=1200*(right-left)/p.w;
      const vertical=p.site.height?(ground-top)*vh/p.site.height:horizontal;
      return [(left+right)*600+p.dx*12+(x-p.w/2)*horizontal*factor,
         vh*(ground+p.dy/100)+vertical*((1.62-z)*factor-1.62*scale),
         horizontal*factor];
    }
    const t = (y - by) / (p.d - by),
      m =
        scale *
        Math.min(
          ((b ? 56 : 49) * 16) / p.d,
          1100 / (p.w * (b ? 1.12 : 1.82)),
          (b ? 430 : 390) / (p.bh + (b ? 0.2 : 0.6)),
        ),
      f = 1 / (1 - 0.535 * t);
    return [
      cx + (x - p.w / 2) * m * f,
      base*vh/800 + 165 * (f - 1) * scale - z * m * f,
      m * f,
    ];
  }
  let mid = p.w / 2,
    left = zones[0].x,
    right = left + p.sw,
    h = b ? 0.2 : 0.6,
    front = by + p.sd;
  const poly = (pts, color) => (
    <polygon
      points={pts
        .map((a) =>
          pos(...a)
            .slice(0, 2)
            .join(","),
        )
        .join(" ")}
      fill={color}
    />
  );
  const face = (x, y, z, w, h, color) => (
    <>
      {poly(
        [
          [x, y, z],
          [x + w, y, z],
          [x + w, y, z + h],
          [x, y, z + h],
        ],
        color,
      )}
    </>
  );
  const [sx, sy, sm] = pos(zones[1].x, zones[1].y, h + p.bh);
  return (
    <svg
      className="model"
      viewBox={"0 0 1200 "+vh}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="效果图 · 示意"
    >
      <defs>
        <linearGradient id="prism" x1="0" y1="0" x2="1" y2=".2">
          {[
            "#22edfa",
            "#335cff",
            "#e16eef",
            "#feab54",
            "#d791fa",
            "#476fff",
            "#17cbfb",
          ].map((f, i) => (
            <stop offset={i / 6} stopColor={f} key={i} />
          ))}
        </linearGradient>
        <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#071737" stopOpacity=".2" />
          <stop offset="1" stopColor="#071324" stopOpacity=".74" />
        </linearGradient>
      </defs>
      <rect width="1200" height={vh} fill="#e8edf6" />
      {img && (
        <image
          href={img}
          width="1200"
          height={vh}
          preserveAspectRatio="xMidYMid meet"
        />
      )}
      {!b && p.key!=="C" && <rect width="1200" height={vh} fill="url(#fade)" />}
      {poly(
        [
          [left, by, h],
          [right, by, h],
          [right, front, h],
          [left, front, h],
        ],
        b ? "#c6a274" : "#454962",
      )}
      {face(left, front, 0, p.sw, h, b ? "#947550" : "#141624")}
      <svg
        x={sx}
        y={sy}
        width={p.bw * sm}
        height={p.bh * sm}
        viewBox="0 0 600 240"
        preserveAspectRatio="none"
      >
        <rect width="600" height="240" fill={b ? "#f6efde" : "#030613"} />
        {p.key!=="C" && Array.from({ length: 40 }, (_, i) => (
          <path
            key={i}
            d={
              "M-20 " +
              (25 + 3 * i) +
              " C230 " +
              (-92 + i * 2) +
              " 360 " +
              (350 - i * 3) +
              " 620 " +
              (80 + i * 2)
            }
            fill="none"
            stroke={b ? "#307449" : "url(#prism)"}
            opacity=".68"
            strokeWidth={1.6}
          />
        ))}
        <text
          x="300"
          y="130"
          textAnchor="middle"
          fill={b ? "#163820" : "white"}
          stroke={b ? "#efe9d7" : "#16203a"}
          strokeWidth="3"
          paintOrder="stroke"
          fontSize="28"
          fontWeight="600"
        >
          {p.name.split("·")[0].trim().slice(0, 14)}
        </text>
      </svg>
      {chairs.map(([x, y], i) => {
        let [u, v, k] = pos(x, y);
        return (
          <g
            key={i}
            transform={"translate(" + u + " " + v + ") scale(" + k + ")"}
          >
            <ellipse
              cx="0"
              cy="0"
              rx=".3"
              ry=".06"
              fill="#090e1f"
              opacity=".25"
            />
            <path
              d="M-.22 0L-.17 -.49M.22 0L.17 -.49"
              stroke={b ? "#7f5737" : "#202435"}
              strokeWidth=".035"
            />
            <rect
              width=".5"
              height=".42"
              x="-.25"
              y="-.82"
              fill={b ? "#c79b61" : "#191b2a"}
              stroke={b ? "#efce96" : "#727988"}
              strokeWidth=".014"
              rx=".05"
            />
          </g>
        );
      })}
      {plan(p)
        .zones.slice(2)
        .map((z) => (
          <g key={z.id}>
            {face(z.x, z.y + z.d, 0, z.w, z.h ?? 0.8, b ? "#c9a982" : "#222a46")}
            <text
              x={pos(z.x + z.w / 2, z.y + z.d)[0]}
              y={pos(z.x, z.y + z.d, (z.h ?? 0.8) * 0.43)[1]}
              textAnchor="middle"
              fill="white"
              fontSize="14"
            >
              {z.label}
            </text>
          </g>
        ))}
      <rect
        x="16"
        y="16"
        width="171"
        height="40"
        rx="4"
        fill="#0f172a"
        opacity=".85"
      />
      <text x="30" y="43" fontSize="19" fill="white">
        效果图 · 示意
      </text>
    </svg>
  );
}
function Comparison({p,src}){
  const [split,setSplit]=React.useState(48);
  return <div className="photo scene-split" style={{"--split":split+"%"}}>
    <img src={src} alt="原照合成 · 示意"/>
    <img className="before" src={original(p)} alt="原始场地"/>
    <span className="before-label">原照</span><span className="after-label">效果图 · 示意</span>
    <div className="divider"><span>↔</span></div>
    <input aria-label="原照与效果图对比" type="range" value={split} min="0" max="100" onChange={e=>setSplit(+e.target.value)}/>
  </div>
}
export function Scene({ p, view = "effect" }) {
  let src = aiPhoto(p);
  if(view==="compare" && src && p.calibration)return <Comparison p={p} src={src}/>;
  return view === "raw" ? (
    <img src={original(p)} alt="原始场地照片" />
  ) : src && view !== "model" ? (
    <div className="photo">
      <img src={src} alt="效果图 · 示意" />
      {p.custom && !p.renderedBy && (
        <strong className="stamp">效果图 · 示意</strong>
      )}
    </div>
  ) : (
    <Model p={p} />
  );
}
