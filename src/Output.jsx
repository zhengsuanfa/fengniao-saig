import { Gripper } from "./home/Resize";
import React from "react";
import { bill, plan, money, fmt } from "./engine";

export function Logo() {
  return (
    <svg
      width="34"
      height="31"
      viewBox="0 0 42 37"
      fill="none"
      aria-hidden="true"
    >
      <path
        fill="#0253f5"
        d="M0 2l17 4 7 6-6 6zM19 20l6-7 6-4 11 3-11 .9-7 12-16 10z"
      />
      <path fill="#3da2ff" d="M3 0l20 6 5 4-4 2zM20 21l4 4-16 10z" />
      <circle cx="30" cy="11.5" r=".95" fill="white" />
    </svg>
  );
}
export function Goods({ p, onQuantity, quote = false, change, resize = false }) {
  const labels = quote
    ? ["项目", "用量依据", "数量", "单价（元）", "小计（元）"]
    : ["项目", "尺寸 / 规格", "材质 / 配置", "数量"];
  const [widths, setWidths] = React.useState({});
  function resizeColumn(index, width) {
    setWidths((old) => ({ ...old, [index]: width }));
  }
  const { list, goods, total } = bill(p);
  return (
    <table className="grid">
      <thead>
        <tr>
          {labels.map((label, index) => (
            <th
              key={label}
              style={
                resize && widths[index]
                  ? { minWidth: widths[index], width: widths[index] }
                  : undefined
              }
            >
              {label}
              {resize && (
                <Gripper
                  label={"调整" + label + "列宽"}
                  min={78}
                  max={780}
                  read={(h) => h.parentElement.offsetWidth}
                  change={(n) => resizeColumn(index, n)}
                  reset={() => resizeColumn(index, 0)}
                />
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(quote ? list : goods).map((v) => (
          <tr key={v.id}>
            <td>{v.name}</td>
            <td>{v.spec}</td>
            {!quote && <td>{v.mat}</td>}
            <td>
              {v.suggested && <small className="amount-source">建议 </small>}
              {v.adjustable && onQuantity ? <input key={v.id+"-"+v.q} aria-label={v.name+"用量"} type="number" min="1" max="5000" step="1" defaultValue={v.q}
                onKeyDown={e=>{if(e.key==="Enter")e.target.blur()}}
                onBlur={e=>{
                  if(!e.target.value || !e.target.validity.valid) {e.target.value=v.q;return}
                  if(e.target.valueAsNumber!==v.q || v.suggested)onQuantity(v.id,e.target.valueAsNumber)
                }}/> : v.q} {v.unit}
            </td>
            {quote && (
              <>
                <td>
                  {change && !v.supplied ? (
                    <input
                      key={v.id + v.price}
                      type="number"
                      aria-label={v.name + "单价"}
                      defaultValue={v.price ?? ""} placeholder="待填"
                      step=".01"
                      min="0"
                      max="9999999"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.target.blur();
                      }}
                      onBlur={(e) => {
                        let n = e.target.valueAsNumber;
                        if (
                          !e.target.value ||
                          !e.target.validity.valid ||
                          !Number.isFinite(n)
                        ) {
                          e.target.value = v.price ?? "";
                          change(null);
                          return;
                        }
                        if (n !== v.price) change(v.id, n);
                      }}
                    />
                  ) : (
                    v.price == null ? "待填" : fmt(v.price)
                  )}
                </td>
                <td>{v.cost == null ? "—" : fmt(v.cost / 100)}</td>
              </>
            )}
          </tr>
        ))}
      </tbody>
      {quote && (
        <tfoot>
          <tr>
            <td colSpan={3}>预估合计 · 含税</td>
            <td colSpan="2">{money(total)}</td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}
export function Positions({ p, zones = plan(p).zones }) {
  return (
    <table className="points">
      <thead>
        <tr>
          <th>点位</th>
          <th>左上角 X, Y</th>
          <th>宽 × 深 × 高</th>
        </tr>
      </thead>
      <tbody>
        {zones.map((z) => (
          <tr key={z.id}>
            <td>
              {z.id} · {z.label}
            </td>
            <td>
              {z.x}, {z.y}
            </td>
            <td>
              {z.w} × {z.d} × {z.h ?? "待核"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export const warning = (p) =>
  p.key === "C"
    ? "按输入净尺寸和矩形区域估算，须现场核对出入口、障碍与电源。"
    : p.mode === "garden"
      ? "示例尺寸。请复核树冠、地面、天气及备用方案。"
      : "示例尺寸。请复核卷帘门、净高、配电及进场时间。";
export function csv(p, type) {
  const { list, total, goods } = bill(p),
    head =
      type === "报价单"
        ? ["项目", "规格", "数量", "单位", "含税单价（元）", "小计（元）"]
        : type === "物料清单"
          ? ["项目", "规格", "材质", "数量", "单位"]
          : [
              "对象",
              "横坐标 X (m)",
              "纵坐标 Y (m)",
              "宽 (m)",
              "深 (m)",
              "高 (m)",
            ];
  const rows =
    type === "报价单"
      ? [
          ...list.map((v) => [
            v.name,
            v.spec+(v.suggested?"（建议用量，待核）":""),
            v.q,
            v.unit,
            v.price ?? "",
            v.cost == null ? "" : v.cost / 100,
          ]),
          ["预估合计", "", "", "", "", total == null ? "待询价" : total / 100],
          ["范围说明", p.notes],
        ]
      : type === "物料清单"
        ? goods.map((v) => [v.name, v.spec+(v.suggested?"（建议用量，待核）":""), v.mat, v.q, v.unit])
        : [
            ...plan(p).zones.map((z) => [
              z.id + " " + z.label,
              z.x,
              z.y,
              z.w,
              z.d,
              z.h ?? "待核",
            ]),
            ...plan(p).chairs.map(([x, y], i) => [
              "座位中心 " + (i + 1),
              x,
              y,
              0.5,
              0.5,
              0.8,
            ]),
          ];
  return (
    "\uFEFF" +
    [head, ...rows]
      .map((r) =>
        r
          .map(
            (c) =>
              '"' +
              String(c)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n")
  );
}
