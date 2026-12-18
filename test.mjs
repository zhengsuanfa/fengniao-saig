import assert from "node:assert/strict";
import { initial, plan, bill, interpret, suggest } from "./src/engine.js";
for (const [k, n, t] of [
  ["A", 120, 9680000],
  ["B", 48, 2692000],
]) {
  const p = initial(k),
    g = plan(p);
  assert.equal(g.chairs.length, n);
  assert.equal(new Set(g.chairs.map((a) => a.join(","))).size, n);
  assert.equal(g.issues.length, 0);
  assert.equal(bill(p).total, t);
  assert.equal(plan({ ...p, n: 800 }).issues.length > 0, true);
  for (const [x, y] of g.chairs) {
    assert(x >= 0.25 && x <= p.w - 0.25 && y >= 0.25 && y <= p.d - 0.25);
    assert(Math.abs(x - p.w / 2) >= p.gap / 2 + 0.249);
    for (const z of g.zones)
      assert(
        x + 0.25 <= z.x ||
          x - 0.25 >= z.x + z.w ||
          y + 0.25 <= z.y ||
          y - 0.25 >= z.y + z.d,
      );
  }
  console.log(k, n, "seats", t / 100, "CNY", g.zones);
}
let p = initial("A");
assert.equal(
  bill({ ...p, ...interpret("主屏改为 8×4", p).edits }).total,
  9200000,
);
assert.equal(bill({ ...p, prices: { back: 650 } }).total, 9880000);
assert.equal(bill({ ...p, prices: { back: 650.03 } }).total, 9880120);
assert.equal(bill({ ...p, extra: false }).total, 9080000);
assert.equal(interpret("预算改成9万，人数改为80人", p).edits.budget, 90000);
assert.equal(suggest({ ...p, budget: 92000 })[0].total, 9200000);
console.log("PASS");
