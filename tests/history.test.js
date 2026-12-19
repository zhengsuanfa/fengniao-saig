import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { createArchive } from "../server/archive.js";
import { projectMeta, projectSnapshot, validSnapshot } from "../server/snapshot.js";
import { initial, signature } from "../src/engine.js";
import { sceneLayout } from "../src/site.js";
import { snapshotOf } from "../src/projectSnapshot.js";

const p = { ...initial("A"), key: "C", priceBook: "sample" };
test("项目快照只留布局与文案，非法字段丢弃，价格表按 sample/none 归一", () => {
  const m = projectMeta({ concept: "x".repeat(500), style: "黑", budget: -1, priceBook: "own", discount: "yes", prices: { stage: 800, "bad key!": 1, neg: -5 }, photo: "data:image/png;base64,AAAA" });
  assert.equal(m.concept.length, 300);
  assert.equal(m.budget, undefined);
  assert.equal(m.priceBook, "none");
  assert.equal(m.discount, undefined);
  assert.deepEqual(m.prices, { stage: 800 });
  assert.equal("photo" in m, false);
  const s = projectSnapshot({ ...p, photo: true, base: true }, { name: "新品发布会", brief: "120 人", meta: snapshotOf(p) });
  assert.deepEqual(sceneLayout(s), sceneLayout(p));
  assert.equal(s.priceBook, "sample");
  assert.equal(validSnapshot({ ...s, w: 999 }), null, "超范围的尺寸视为旧记录");
  assert.equal(validSnapshot(null), null);
  // 恢复后签名与生成时一致，效果图才会被认作“与布局对应”
  const back = { ...initial("C"), ...validSnapshot(s), key: "C" };
  assert.equal(signature(back), signature({ ...p, name: "新品发布会" }));
});

test("生成历史保存快照与标定，读取时再校验；旧记录没有快照", async () => {
  const root = await mkdtemp(join(tmpdir(), "fn-history-"));
  try {
    const archive = createArchive(root);
    const img = "data:image/png;base64," + (await sharp({ create: { width: 96, height: 64, channels: 3, background: "#888" } }).png().toBuffer()).toString("base64");
    const cfg = { imageModel: "img-test", format: "text" };
    const body = { input: "出图", images: [img, img], projectName: "新品发布会", source: "home", brief: "120 人" };
    const rec = await archive.begin(body, cfg);
    const project = projectSnapshot({ ...p, photo: true }, { name: "新品发布会", brief: "120 人", meta: snapshotOf(p) });
    await rec.finish({ image: img, width: 96, height: 64, project, calibration: { cx: 0.5, chairs: 120, lossless: true } });
    const { rows } = await archive.handle({ action: "list" });
    assert.equal(rows[0].restorable, true);
    const got = await archive.handle({ action: "get", id: rec.id });
    assert.equal(got.project.n, p.n);
    assert.equal(got.calibration.chairs, 120);
    // 旧版记录：data.json 里没有 project
    const old = await archive.begin(body, cfg);
    await old.finish({ image: img, width: 96, height: 64 });
    const legacy = await archive.handle({ action: "get", id: old.id });
    assert.equal(legacy.project, undefined);
    assert.equal((await archive.handle({ action: "list" })).rows.find((r) => r.id === old.id).restorable, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
