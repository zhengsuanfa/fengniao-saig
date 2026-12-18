import { clean, checkVal } from "../engine.js";
export function validPositions(value) {
  if (value === undefined) return true;
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([id, v]) =>
        (["A", "B", "C", "D", "S"].includes(id) || /^E[1-9]\d?$/.test(id)) &&
        Array.isArray(v) &&
        v.length === 2 &&
        v.every((n) => Number.isFinite(n) && Math.abs(n) <= 60),
    )
  );
}
const tenth = (x) => Math.round(x * 10) / 10;
// Store offsets from the calculated layout so changing the venue still recenters it.
export function move(p, id, edge, dx, dy) {
  const r = { ...p, positions: { ...p.positions } };
  const [ox, oy] = p.positions?.[id] || [0, 0];
  let x = tenth(dx),
    y = tenth(dy);
  if (edge) {
    const w = id === "A" ? "sw" : "bw";
    if (edge === "l" || edge === "r") {
      const width = tenth(p[w] + (edge === "l" ? -x : x));
      r[w] = width;
      x = id === "B" && p.mode === "garden" ? (edge === "l" ? 0 : x) : x / 2;
      y = 0;
    } else {
      r.sd = tenth(p.sd + (edge === "t" ? -y : y));
      x = 0;
      if (edge === "b") y = 0;
    }
  }
  if (id === "S") x = 0;
  r.positions[id] = [clean(ox + x), clean(oy + y)];
  if (!r.positions[id].some(Boolean)) delete r.positions[id];
  if (!Object.keys(r.positions).length) delete r.positions;
  if (["sw", "sd", "bw"].some((k) => !checkVal(k, r[k]))) return null;
  return r;
}
