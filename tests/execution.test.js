import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initial } from "../src/engine.js";
import { inspectionSeed, localTool } from "../src/execution.js";
test("现场验收继承当前几何和选配点位，不传原照、需求或报价", () => {
  const p = initial("A");
  const next = inspectionSeed(
    {
      ...p,
      check: false,
      photo: "private",
      brief: "private",
      prices: { back: 120 },
    },
    "https://example.invalid/blocked",
  );
  assert.deepEqual(
    next.points.map((v) => v.id),
    ["A", "B", "D", "S"],
  );
  assert.equal(next.ref, "");
  assert.ok(!JSON.stringify(next).includes("private"));
  assert.notEqual(inspectionSeed(p).key, inspectionSeed({ ...p, n: 85 }).key);
});
test("三件工具均在本机处理数据，项目名按纯文本传入", () => {
  for (const f of ["inspection28", "print29", "quote27"]) {
    const s = localTool(
      readFileSync(new URL("../src/" + f + ".html", import.meta.url), "utf8"),
      { name: "</script><b>$&</b>" },
    );
    assert.ok(s.includes("connect-src 'none'"));
    assert.ok(!s.includes("</script><b>"));
    const value = s.match(
      /<script id="seed" type="application\/json">(.+?)<\/script>/,
    )[1];
    assert.equal(JSON.parse(value).name, "</script><b>$&</b>");
  }
});

test("两套模拟场景各自解析五处参考，签到与合影特写仅限原始 PRISM", () => {
  const ref = "data:image/jpeg;base64,AABB";
  const individual = {
    C: "data:image/jpeg;base64,CCDD",
    D: "data:image/jpeg;base64,EEFF",
  };
  for (const demo of ["A", "B"]) {
    const project = initial(demo);
    const seed = inspectionSeed(project, ref, { demo, individual });
    const refs = seed.points.map((p) => p.ref || p.region?.join(","));
    assert.equal(refs.length, 5);
    assert(refs.every(Boolean));
    assert.equal(new Set(refs).size, 5);
    assert.equal(seed.points[2].ref, demo === "A" ? individual.C : "");
    assert.equal(seed.key, inspectionSeed(project, ref).key);
    const edited = inspectionSeed({ ...project, custom: ref }, ref, {
      demo,
      individual,
    });
    assert(edited.points.every((p) => !p.ref && !p.region));
  }
});

test("真实项目根据出图相机计算三个独立画面，画面外点位和客户提供的设备不借用全景", () => {
  const ref = "data:image/webp;base64,AABB";
  const project = {
    ...initial("C"),
    site: { camera: [304, 716, 581, 426], height: 7.5, robots: 2 },
    calibration: { cx: 783.36, bottom: 593.65, span: 632.83 },
    custom: ref,
  };
  const seed = inspectionSeed(project, ref, {
    size: [1536, 1024],
    demo: "A",
    individual: { C: ref },
  });
  const byId = (id) => seed.points.find((p) => p.id === id);
  const [stage, screen, chairs] = ["A", "B", "S"].map((id) => byId(id).region);
  assert(stage[0] < screen[0] && stage[2] > screen[2]);
  assert(stage[1] < screen[1] && stage[3] > screen[3]);
  assert(chairs[1] > screen[1] && chairs[3] > stage[3]);
  assert(["C", "D", "R"].every((id) => !byId(id).ref && !byId(id).region));
  assert.notDeepEqual(byId("C").footprint, byId("D").footprint);
  for (const p of [project, { ...project, calibration: null }]) {
    assert(inspectionSeed(p, ref).points.every((z) => !z.ref && !z.region));
  }
});
