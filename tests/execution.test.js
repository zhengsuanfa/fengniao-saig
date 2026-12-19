import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initial, bill } from "../src/engine.js";
import { printItems } from "../src/printItems.js";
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
  const ids = next.points.map((v) => v.id);
  // 取消签到台：签到台、前挡画面、签到桌牌一起退出验收清单；证件改在入口发放。
  assert.ok(!ids.some((id) => id.startsWith("C-01")));
  assert.ok(!next.points.some((v) => v.name === "签到桌牌"));
  assert.match(next.points.find((v) => v.name === "嘉宾证").task, /入口/);
  assert.ok(["A-01", "B-01", "D-01", "D-01-P1", "S-01", "Q-01"].every((id) => ids.includes(id)));
  assert.equal(next.ref, "");
  assert.ok(!JSON.stringify(next).includes("private"));
  // 同一项目改人数：存储键不变（记录不丢），布局指纹变化（工具据此同步点位）。
  assert.equal(inspectionSeed(p).key, inspectionSeed({ ...p, n: 85 }).key);
  assert.notEqual(inspectionSeed(p).layout, inspectionSeed({ ...p, n: 85 }).layout);
  assert.notEqual(inspectionSeed({ ...p, key: "C", uid: "a" }).key, inspectionSeed({ ...p, key: "C", uid: "b" }).key);
});
test("验收点位与物料清单、印刷件同一编号，示例场地均超过 20 个点位", () => {
  for (const key of ["A", "B"]) {
    const p = initial(key);
    const points = inspectionSeed(p).points;
    const ids = points.map((v) => v.id);
    assert.ok(points.length >= 20, key + " 仅 " + points.length + " 个点位");
    assert.equal(new Set(ids).size, ids.length);
    const site = bill(p).list.filter((v) => v.code[0] !== "F" && v.code !== "G-02").map((v) => v.code);
    assert.ok(site.every((code) => ids.includes(code)), "现场物料都要有验收点位");
    const prints = printItems(p);
    for (const x of prints) assert.equal(ids.includes(x.id), x.at != null, x.id);
    assert.ok(!points.some((v) => /邀请函/.test(v.name)), "会前寄送的邀请函不进现场验收");
    assert.deepEqual(ids.filter((id) => id[0] === "Q"), ["Q-01", "Q-02", "Q-03", "Q-04"]);
  }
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
    const byId = (id) => seed.points.find((p) => p.id === id);
    const main = ["A-01", "B-01", "C-01", "D-01", "S-01"].map((id) => byId(id));
    const refs = main.map((p) => p.ref || p.region?.join(","));
    assert(refs.every(Boolean));
    assert.equal(new Set(refs).size, 5);
    assert.equal(byId("C-01").ref, demo === "A" ? individual.C : "");
    // 同区域的物料共用该区域画面：灯组对照主舞台，合影墙画面对照合影墙。
    assert.deepEqual(byId("A-02").region, byId("A-01").region);
    assert.equal(byId("D-01-P1")?.ref || byId("D-01-P1")?.region?.join(","), refs[3]);
    assert(seed.points.filter((p) => p.id.startsWith("Q-0") && !["Q-01", "Q-03"].includes(p.id)).every((p) => !p.ref && !p.region));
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
  const [stage, screen, chairs] = ["A-01", "B-01", "S-01"].map((id) => byId(id).region);
  assert(stage[0] < screen[0] && stage[2] > screen[2]);
  assert(stage[1] < screen[1] && stage[3] > screen[3]);
  assert(chairs[1] > screen[1] && chairs[3] > stage[3]);
  assert(["C-01", "D-01", "R-01"].every((id) => !byId(id).ref && !byId(id).region));
  assert.notDeepEqual(byId("C-01").footprint, byId("D-01").footprint);
  for (const p of [project, { ...project, calibration: null }]) {
    assert(inspectionSeed(p, ref).points.every((z) => !z.ref && !z.region));
  }
});
