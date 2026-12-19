import { Gripper } from "./home/Resize";
import React from "react";
import { bill, plan, money, fmt } from "./engine";
import { printItems } from "./printItems.js";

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
// 印刷制作件：由方案物料生成，编号挂在所属物料下，与「印刷出件」逐件对应。
export function PrintList({ p, onOpen }) {
  const items = printItems(p);
  const owner = Object.fromEntries(bill(p).list.map((v) => [v.code, v.name.replace(/^[A-Z][0-9]* · /, "")]));
  return (
    <section className="print-list">
      <div className="bar minor">
        <h3>印刷制作件 <span className="tag">{items.length} 件</span></h3>
        {onOpen && <button className="link" onClick={onOpen}>去印刷出件</button>}
      </div>
      <table className="grid coded">
        <thead>
          <tr>{["编号", "名称", "成品尺寸 mm", "出血", "材质", "数量", "计入"].map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {items.map((x) => (
            <tr key={x.id}>
              <td className="code">{x.id}</td>
              <td>{x.name}</td>
              <td>{x.w} × {x.h}</td>
              <td>{x.b} mm</td>
              <td>{x.mat}</td>
              <td>{x.qty}</td>
              <td>{x.parent} {owner[x.parent]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
// 展示与导出按物料编号排序，计价顺序保持不变。
export const byCode = (rows) =>
  [...rows].sort((a, b) => a.code.localeCompare(b.code, "en"));
export function Goods({ p, onQuantity, quote = false, change, resize = false }) {
  const labels = quote
    ? ["项目", "用量依据", "数量", "单价（元）", "小计（元）"]
    : ["编号", "项目", "尺寸 / 规格", "材质 / 配置", "数量"];
  const [widths, setWidths] = React.useState({});
  function resizeColumn(index, width) {
    setWidths((old) => ({ ...old, [index]: width }));
  }
  const { list, goods, total } = bill(p);
  return (
    <table className={quote ? "grid" : "grid coded"}>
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
        {(quote ? list : byCode(goods)).map((v) => (
          <tr key={v.id}>
            {!quote && <td className="code">{v.code}</td>}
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
  const { goods } = bill(p),
    head = type === "物料清单"
          ? ["物料编号", "点位", "项目", "规格", "材质", "数量", "单位"]
          : [
              "对象",
              "横坐标 X (m)",
              "纵坐标 Y (m)",
              "宽 (m)",
              "深 (m)",
              "高 (m)",
            ];
  const rows = type === "物料清单"
        ? [...byCode(goods).map((v) => [v.code, v.point, v.name, v.spec+(v.suggested?"（建议用量，待核）":""), v.mat, v.q, v.unit]), ...printItems(p).map((x) => [x.id, x.parent, x.name, x.w + " × " + x.h + " mm，出血 " + x.b + " mm", x.mat, x.qty, "件"])]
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
