import assert from "node:assert/strict";
import { initial, plan, bill, interpret, suggest } from "./src/engine.js";
for (const [k, n, t] of [
  ["A", 120, 9920000],
  ["B", 48, 2812000],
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
  9440000,
);
assert.equal(bill({ ...p, prices: { back: 650 } }).total, 10120000);
assert.equal(bill({ ...p, prices: { back: 650.03 } }).total, 10120120);
assert.equal(bill({ ...p, extra: false }).total, 9320000);
assert.equal(interpret("预算改成9万，人数改为80人", p).edits.budget, 90000);
assert.equal(suggest({ ...p, budget: 94400 })[0].total, 9440000);
{
  const off = { ...initial("A"), check: false, extra: false };
  const on = interpret("下周五开幕式，100 人，预算 9 万，要签到台和合影墙。", off).edits;
  assert.equal(on.check, true);
  assert.equal(on.extra, true);
  const mixed = interpret("不需要签到台，保留合影墙", initial("A")).edits;
  assert.equal(mixed.check, false);
  assert.equal(mixed.extra, true);
  assert.equal(interpret("现场要有签到区和合影区", off).edits.extra, true);
  assert.equal(interpret("取消合影墙", initial("A")).edits.extra, false);
  // 动词取离关键词最近的：前面的“要”“需要”不能盖过后面的“取消”。
  assert.equal(interpret("客户要求取消合影墙", initial("A")).edits.extra, false);
  assert.equal(interpret("需要取消合影墙", initial("A")).edits.extra, false);
  assert.equal(interpret("主要是取消签到台", initial("A")).edits.check, false);
  assert.equal(interpret("要在入口设置合影墙", off).edits.extra, true);
}
console.log("PASS");
