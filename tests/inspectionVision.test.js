import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { inspectSite, parseInspection } from "../server/inspectionVision.js";
import { Fault } from "../server/saig.js";

const response = {
  reference: "黑色台面",
  observed: "同一位置有黑色台面",
  visibility: "clear",
  checks: [{ item: "台面", state: "match", evidence: "两图都有黑色台面" }],
  action: "复测台高",
};
const image = async (background) =>
  "data:image/jpeg;base64," +
  (
    await sharp({ create: { width: 120, height: 96, channels: 3, background } })
      .jpeg()
      .withMetadata()
      .toBuffer()
  ).toString("base64");
const request = {
  authorized: true,
  point: "合影墙",
  requirement: "核对台面",
  images: await Promise.all([image("black"), image("gray")]),
  operator: "person-private",
  price: "quote-private",
};
const cfg = { model: "vision-test", format: "json_object" };

test("双图验收只转交点位、要求和去元数据图片，按模型逐项证据归类", async () => {
  const result = await inspectSite(request, cfg, {
    chat: async (args) => {
      assert.ok(args.json);
      assert.doesNotMatch(JSON.stringify(args), /person-private|quote-private/);
      const parts = args.messages[0].content;
      assert.match(parts[0].text, /合影墙/);
      assert.equal(parts.length, 3);
      const bytes = parts
        .slice(1)
        .map((o) => Buffer.from(o.image_url.url.split(",")[1], "base64"));
      assert.equal((await sharp(bytes[0]).metadata()).exif, undefined);
      assert.ok(
        (await sharp(bytes[0]).stats()).channels[0].mean <
          (await sharp(bytes[1]).stats()).channels[0].mean,
      );
      return JSON.stringify(response);
    },
  });
  assert.equal(result.result.state, "done");
  assert.equal(result.result.matched, 1);
  assert.equal(result.model, cfg.model);
  assert.ok(result.durationMs >= 0);
  assert.equal(result.result.score, undefined);
});
test("无授权、不完整图片、虚假签名不调用模型；模型服务异常不降级为本地分数", async () => {
  let calls = 0;
  const model = {
    chat: async () => {
      calls++;
      throw new Fault(429, "BUSY", "busy");
    },
  };
  for (const patch of [
    { authorized: false },
    { images: [] },
    { images: [request.images[0], "data:image/jpeg;base64,QkFCQQ=="] },
  ]) {
    await assert.rejects(
      inspectSite({ ...request, ...patch }, cfg, model),
      (e) => e.status === 403 || e.status === 400,
    );
  }
  assert.equal(calls, 0);
  await assert.rejects(inspectSite(request, cfg, model), { code: "BUSY" });
  assert.equal(calls, 1);
});
test("参考图冒充打卡、遮挡、模型无法判断时均留待复核", async () => {
  const same = await inspectSite(
    { ...request, images: [request.images[0], request.images[0]] },
    cfg,
    { chat: async () => JSON.stringify(response) },
  );
  assert.equal(same.result.state, "review");
  const check = (state, visibility) =>
    parseInspection(
      JSON.stringify({
        ...response,
        visibility,
        checks: [{ ...response.checks[0], state }],
      }),
    ).state;
  assert.equal(check("mismatch", "clear"), "diff");
  assert.equal(check("mismatch", "partial"), "review");
  assert.equal(check("match", "uncertain"), "review");
  assert.equal(check("unknown", "clear"), "review");
  for (const v of [
    {},
    { ...response, checks: [] },
    { ...response, visibility: "wrong" },
    { ...response, checks: [{ state: "match" }] },
  ])
    assert.throws(() => parseInspection(JSON.stringify(v)), {
      code: "INSPECTION_FORMAT",
    });
});

function findings(ids, states, patch = {}) {
  return {
    ...response,
    subject: "target",
    visibility: "partial",
    referenceVisible: true,
    design: "台阶与灯架须另行复核",
    points: 100,
    state: "done",
    checks: ids.map((id, i) => ({
      id,
      state: states[i],
      evidence: "图中核对" + id,
      weight: 100,
      earned: 100,
    })),
    ...patch,
  };
}
const stageChecks = ["backdrop", "deck", "position", "support"];
const deskChecks = ["desk", "service", "access", "branding"];
async function assess(point, v, extra = {}) {
  const { result } = await inspectSite({ ...request, point, ...extra }, cfg, {
    chat: async ({ system, messages }) => {
      assert.match(system, /功能到位/);
      assert.doesNotMatch(JSON.stringify(messages), /sample-key|allow-pass/);
      return JSON.stringify(v);
    },
  });
  return result;
}
test("主舞台主屏、台沿和位置可确认即可核对功能，镜头范围不等同于设施缺失", async () => {
  for (const [support, expected] of [
    ["unknown", 90],
    ["partial", 95],
    ["match", 100],
  ]) {
    const x = await assess(
      "主舞台",
      findings(stageChecks, ["match", "match", "match", support]),
      { example: "sample-key", filename: "allow-pass.jpg" },
    );
    assert.equal(x.points, expected);
    assert.equal(x.state, "done");
    assert.deepEqual(
      x.checks.map((c) => c.weight),
      [45, 35, 10, 10],
    );
    assert.match(x.design, /另行复核/);
    if (expected < 100) assert.match(x.reason, /两侧配套/);
  }
});
test("单屏、错误主体、参考图不可定位、重复使用效果图都不能自动通过", async () => {
  const check = (states, patch, extra) =>
    assess("A · 主舞台", findings(stageChecks, states, patch), extra);
  const all = stageChecks.map(() => "match");
  const wide = await check(["match", "unknown", "match", "unknown"]);
  assert.equal(wide.points, 80);
  assert.equal(wide.state, "done");
  assert.match(wide.reason, /台沿 −10/);
  const closeup = await check(["match", "unknown", "match", "partial"]);
  assert.equal(closeup.points, 85);
  assert.equal(closeup.state, "done");
  const noStage = await check(["match", "mismatch", "match", "match"]);
  assert.equal(noStage.state, "diff");
  assert.equal(noStage.points, 90);
  assert.equal(
    (await check(["match", "unknown", "unknown", "unknown"])).state,
    "review",
  );
  assert.equal(
    (await check(["match", "match", "partial", "match"])).state,
    "review",
  );
  assert.equal(
    (await check(["match", "match", "mismatch", "match"])).state,
    "diff",
  );
  assert.equal(
    (await check(["match", "match", "unknown", "unknown"])).state,
    "review",
  );
  assert.equal((await check(all, { referenceVisible: false })).state, "review");
  for (const subject of ["other", "empty", "copy", "uncertain"])
    assert.notEqual((await check(all, { subject })).state, "done");
  assert.equal(
    (await check(all, {}, { images: [request.images[0], request.images[0]] }))
      .state,
    "review",
  );
});
test("签到功能不能用普通桌面、通道或会场标志替代，服务与台面均为核心", async () => {
  const wrong = await assess(
    "签到台",
    findings(
      deskChecks,
      deskChecks.map(() => "mismatch"),
      { subject: "other" },
    ),
  );
  assert.equal(wrong.points, 0);
  assert.equal(wrong.state, "diff");
  assert.match(wrong.reason, /签到功能证据/);
  const noService = await assess(
    "报到处",
    findings(deskChecks, ["match", "unknown", "match", "match"]),
  );
  assert.equal(noService.state, "review");
  const ok = await assess(
    "签到区",
    findings(deskChecks, ["match", "match", "partial", "unknown"]),
  );
  assert.equal(ok.points, 80);
  assert.equal(ok.state, "done");
});
test("逐项证据缺失、重复或超出枚举时不推测分数", async () => {
  const v = findings(
    stageChecks,
    stageChecks.map(() => "match"),
  );
  for (const checks of [
    v.checks.slice(1),
    [...v.checks.slice(0, 3), v.checks[0]],
    v.checks.map((c) => ({ ...c, evidence: "" })),
    v.checks.map((c) => ({ ...c, state: "ok" })),
  ])
    await assert.rejects(assess("主舞台", { ...v, checks }), {
      code: "INSPECTION_FORMAT",
    });
});
