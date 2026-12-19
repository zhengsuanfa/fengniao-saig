import test from "node:test";
import assert from "node:assert/strict";
import { initial, bill } from "../src/engine.js";
import { printItems, minPPI } from "../src/printItems.js";

test("两个示例场地各生成 10 件印刷物料，编号挂在物料清单与报价的同一编号下", () => {
  for (const key of ["A", "B"]) {
    const p = initial(key);
    const items = printItems(p);
    assert.equal(items.length, 10);
    assert.equal(new Set(items.map((x) => x.id)).size, 10);
    const codes = new Set(bill(p).list.map((v) => v.code));
    for (const x of items) {
      assert.ok(codes.has(x.parent), x.id + " 的所属物料 " + x.parent + " 不在报价里");
      assert.ok(x.id.startsWith(x.parent + "-P"));
      assert.ok(x.w >= 30 && x.w <= 5000 && x.h >= 30 && x.h <= 5000);
      assert.ok(Math.max(x.w, x.h) + 2 * x.b + 24 <= 5080);
    }
  }
  const hall = printItems(initial("A"));
  assert.deepEqual(
    hall.slice(0, 2).map((x) => [x.id, x.w, x.h, x.b]),
    [["D-01-P1", 4000, 2500, 20], ["C-01-P1", 3000, 1000, 5]],
  );
  const g02 = bill(initial("A")).list.find((v) => v.code === "G-02");
  assert.match(g02.spec, /8 款/);
});

test("选配取消后印刷件同步减少，超宽画面自动分幅", () => {
  const hall = printItems({ ...initial("A"), extra: false, check: false });
  assert.ok(!hall.some((x) => x.parent === "D-01" || x.parent === "C-01"));
  const wide = printItems({ ...initial("B"), bw: 7.2 });
  const panels = wide.filter((x) => x.parent === "B-01");
  assert.deepEqual(panels.map((x) => [x.id, x.w]), [["B-01-P1-1", 3600], ["B-01-P1-2", 3600]]);
  const tall = printItems({ ...initial("B"), bw: 6, bh: 6 }).filter((x) => x.parent === "B-01");
  assert.equal(tall.length, 4);
  assert.ok(tall.every((x) => x.w === 3000 && x.h === 3000));
});

test("分辨率门槛随材质：喷绘 40、写真与板材 72、纸品 300", () => {
  assert.equal(minPPI("喷绘布 · 铝架包边"), 40);
  assert.equal(minPPI("写真 + 5mm KT 板"), 72);
  assert.equal(minPPI("5mm PVC 板"), 72);
  assert.equal(minPPI("300g 哑粉纸"), 300);
});
