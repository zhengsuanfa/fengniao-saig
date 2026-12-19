import test from "node:test";
import assert from "node:assert/strict";
import { initial, bill, plan, signature } from "../src/engine.js";
import { proposalFrom, classifyFiles, designBrief } from "../src/home/draft.js";
import { move, validPositions } from "../src/home/arrange.js";
import { intake, parseIntake } from "../server/intake.js";

const files = { photo: { src: "photo" }, base: { src: "base" } };
const response = {
  mode: "hall",
  name: "江岸设计交流会",
  summary: "保留梁架",
  evidence: "",
  width: null,
  depth: null,
  patch: { style: "青绿", concept: "采光带下设置舞台" },
};
const options = {
  files,
  brief:
    "场地 20×16 米，86 人，预算 9 万元。需要签到台，取消合影墙。舞台 9×3 米，主屏 7×3 米。",
  proposal: parseIntake(JSON.stringify(response)),
};
test("对话先收齐两图，传给智能体的图片按照场地、底图排序", async () => {
  const floor = { name: "平面图.png" },
    photo = { name: "室内.jpg" };
  assert.deepEqual(classifyFiles([floor, photo], null, {}), {
    photo,
    base: floor,
  });
  const images = ["data:image/jpeg;base64,AQ==", "data:image/png;base64,Ag=="];
  const agent = {
    chat: async (arg) => {
      assert.deepEqual(
        arg.messages
          .at(-1)
          .content.slice(1)
          .map((x) => x.image_url.url),
        images,
      );
      assert.equal(arg.json, true);
      return JSON.stringify(response);
    },
  };
  const out = await intake(
    { images, input: "交流会" },
    { format: "json_object", model: "test" },
    agent,
  );
  assert.equal(out.proposal.name, response.name);
  await assert.rejects(
    intake({ images: images.slice(0, 1), input: "交流会" }, {}, agent),
    (e) => e.code === "ATTACHMENTS",
  );
});
test("无标注时不套用场地尺寸，无预算时只给估价", () => {
  const noProof = parseIntake(
    JSON.stringify({ ...response, width: 20, depth: 16 }),
  );
  assert.deepEqual(
    proposalFrom({ ...options, brief: "举办交流会", proposal: noProof })
      .missing,
    ["w", "d", "n"],
  );
  const got = proposalFrom({
    ...options,
    brief: "86 人交流会",
    overrides: { w: 20, d: 16 },
  });
  assert.equal(got.project.budget, 0);
  assert.equal(bill(got.project).balance, null);
  assert.throws(() =>
    parseIntake(
      JSON.stringify({ ...response, patch: { prices: { chair: 1 } } }),
    ),
  );
});
test("模型读到的图上净尺寸为准，文字不一致时列出核对；手填参数优先，报价按清单逐笔计算", () => {
  const proposal = parseIntake(
    JSON.stringify({
      ...response,
      width: 22,
      depth: 18,
      evidence: "标注22×18",
    }),
  );
  const checked = proposalFrom({ ...options, proposal });
  assert.deepEqual([checked.project.w, checked.project.d], [22, 18]);
  assert.match(checked.conflicts.join("；"), /场地净宽：文字里是 20，模型识别为 22m，已按模型/);
  assert.equal(proposalFrom({ ...options, proposal, overrides: { w: 20, d: 16 } }).conflicts.length, 2, "手填只改结果，核对照常列出");
  assert.deepEqual(proposalFrom({ ...options, proposal, overrides: { w: 20, d: 16 } }).project.w, 20);
  // 模型没有从图纸读出尺寸时，用需求文字里明示的尺寸。
  const { project: p, assumed } = proposalFrom(options);
  assert.deepEqual(assumed, ["中央通道 2 m"], "需求和模型都没给的参数标为默认值");
  assert.deepEqual(
    proposalFrom({ ...options, brief: "场地 20×16 米，86 人。" }).assumed,
    ["舞台 12 × 4 m", "主屏 10 × 4 m", "中央通道 2 m", "不设签到台", "不设合影墙"],
  );
  assert.equal(p.w, 20);
  assert.equal(p.d, 16);
  assert.equal(p.n, 86);
  assert.equal(plan(p).chairs.length, 86);
  assert.equal(bill(p).total, 7590000);
  assert.equal(bill({ ...p, priceBook: undefined }).total, null);
  assert.equal(bill({ ...p, priceBook: undefined }).balance, null);
  p.prices = {design:12800, deck:200, back:600, lights:800, drape:900, pa:3300, chair:50, reg:2400, print:2400, staff:1500, trans:3000};
  assert.equal(bill(p).total, 7590000);
  assert.equal(bill(p).goods.length, 8);
  assert.equal(bill(p).balance, 1410000);
  assert.match(designBrief(p), /86 席/);
  assert.equal(
    proposalFrom({ ...options, overrides: { n: 72 } }).project.n,
    72,
  );
  assert.match(
    proposalFrom({ ...options, overrides: { n: 790 } }).problem,
    /最多放/,
  );
});
test("手动拖动更新坐标和报价，拒绝冲突、越界和无效的项目文件", () => {
  const p = initial("A");
  const wider = move(p, "A", "r", 1, 0);
  assert.equal(plan(wider).zones[0].x, 4);
  assert.equal(bill(wider).total - bill(p).total, 80000);
  assert.notEqual(signature(wider), signature(p));
  const shifted = move(p, "C", "", 0.6, -0.1);
  assert.equal(plan(shifted).zones[2].x, 1.7);
  assert.equal(bill(shifted).total, bill(p).total);
  assert.ok(plan(move(p, "A", "", 0, 2)).issues.length > 0);
  assert.ok(plan(move(p, "C", "", -4, 0)).issues.length > 0);
  assert.ok(plan(move(p, "B", "", 5, 0)).issues.length > 0);
  assert.equal(validPositions({ A: [2, "0"] }), false);
  assert.equal(validPositions({ A: [1, 2] }), true);
});
