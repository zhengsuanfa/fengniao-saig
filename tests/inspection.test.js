import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { createInspection } from "../server/inspection.mjs";
import sharp from "sharp";

const input = {
  name: "场地",
  points: [
    { id: "A", name: "舞台", task: "拍照", ref: "internal", photo: "internal" },
  ],
  budget: 10000,
};
async function desktop(t, opts = {}) {
  let url;
  const handler = createInspection({
    resolveAddress: () => "127.0.0.1",
    encodeQR: async (u) => {
      url = new URL(u);
      return "test";
    },
    ...opts,
  });
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  async function post(route, obj, headers, host = origin) {
    const r = await fetch(host + route, {
      method: "POST",
      headers: { "content-type": "application/json", origin: host, ...headers },
      body: JSON.stringify(obj),
      signal: AbortSignal.timeout(2500),
    });
    return { status: r.status, ...(await r.json()) };
  }
  const control = (action, obj = {}, headers = {}) =>
    post("/api/inspection/" + action, obj, {
      "x-fn-inspection": "1",
      ...headers,
    });
  const phone = (path, data = {}, headers = {}) =>
    post(
      path,
      data,
      { "x-fn-code": url.hash.slice(1), ...headers },
      url.origin,
    );
  const start = async () => {
    const { owner, status } = await control("start", input);
    assert.equal(status, 200);
    const session = (a, b = {}) => control(a, { owner, ...b });
    t.after(() => session("stop").catch(() => {}));
    return session;
  };
  return { start, control, phone };
}

test("扫码只带当前点位，电脑授权与手机授权各自独立", async (t) => {
  const { start, control, phone } = await desktop(t);
  assert.equal(
    (await control("start", input, { origin: "http://invalid.local" })).status,
    403,
  );
  assert.equal((await control("start", { ...input, points: [] })).status, 400);
  assert.equal(
    (
      await control("start", {
        ...input,
        points: [...input.points, ...input.points],
      })
    ).status,
    400,
  );
  const admin = await start();
  assert.equal((await control("poll")).status, 410);
  assert.equal(
    (await phone("/points", {}, { "x-fn-code": "invalid" })).status,
    403,
  );
  const result = await phone("/points");
  assert.deepEqual(result.points, [{ id: "A", name: "舞台", task: "拍照" }]);
  assert.deepEqual(Object.keys(result).sort(), [
    "ai",
    "expires",
    "name",
    "points",
    "sample",
    "status",
  ]);
  for (const route of [
    "/api/saig",
    "/api/inspection/poll",
    "/api/inspection/examples",
    "/.fengniao-samples/wide.jpg",
    "/",
  ])
    assert.equal((await phone(route)).status, 404);
  assert.equal((await admin("stop")).status, 200);
  assert.equal((await admin("poll")).status, 410);
});
test("真实 JPEG 上传、重复提交、暂停接收、落盘回执及关闭", async (t) => {
  const { start, phone } = await desktop(t);
  const admin = await start();
  const jpeg = await sharp({
    create: { width: 1600, height: 1200, channels: 3, background: "blue" },
  })
    .jpeg()
    .withMetadata()
    .toBuffer();
  const ticket = "f".repeat(32);
  const payload = {
    id: "A",
    ticket,
    user: "现场组",
    photo: "data:image/jpeg;base64," + jpeg.toString("base64"),
  };
  assert.equal((await phone("/upload", { ...payload, id: "B" })).status, 400);
  assert.equal(
    (
      await phone("/upload", {
        ...payload,
        photo: "data:image/jpeg;base64,abcd",
      })
    ).status,
    400,
  );
  const uploads = await Promise.all([
    phone("/upload", payload),
    phone("/upload", payload),
  ]);
  assert.deepEqual(
    uploads.map((x) => x.state),
    ["queued", "queued"],
  );
  const paused = await admin("poll", { pause: true });
  assert.equal(paused.waiting, 1);
  assert.equal(paused.item, null);
  const { item } = await admin("poll");
  assert.equal(item.user, "现场组");
  assert.equal(item.id, "A");
  const meta = await sharp(
    Buffer.from(item.photo.split(",")[1], "base64"),
  ).metadata();
  assert.equal(meta.width, 1440);
  assert.equal(meta.exif, undefined);
  await admin("ack", { ticket: "wrong", saved: true });
  assert.equal((await phone("/status", { ticket })).state, "queued");
  await admin("ack", { ticket, saved: true });
  assert.equal((await admin("poll")).waiting, 0);
  assert.deepEqual(await phone("/status", { ticket }), {
    id: "A",
    state: "saved",
    status: 200,
  });
  assert.equal((await phone("/upload", payload)).state, "saved");
  const next = "a".repeat(32);
  await phone("/upload", { ...payload, ticket: next });
  await admin("ack", { ticket: next, saved: false });
  assert.equal((await phone("/status", { ticket: next })).state, "failed");
  await admin("stop");
  await assert.rejects(phone("/points"));
});
test("未连局域网、接收过期和电脑失联不允许继续打卡", async (t) => {
  const missing = await desktop(t, { resolveAddress: () => undefined });
  assert.equal((await missing.control("start", input)).status, 503);
  for (const opts of [{ ttl: 120 }, { idle: 120 }]) {
    const { start, phone } = await desktop(t, opts);
    const admin = await start();
    await wait(165);
    assert.equal((await admin("poll")).status, 410);
    const status = await phone("/points")
      .then((r) => r.status)
      .catch(() => 410);
    assert.equal(status, 410);
  }
});

test("样例读取仅限本机模拟项目。手机打卡分数限定在本人回执", async (t) => {
  const { control, phone } = await desktop(t);
  assert.equal(
    (
      await control(
        "examples",
        { sample: true },
        { origin: "http://invalid.local" },
      )
    ).status,
    403,
  );
  assert.equal((await control("examples", { sample: false })).status, 403);
  const { owner } = await control("start", { ...input, ai: true });
  const photo =
    "data:image/jpeg;base64," +
    (
      await sharp({
        create: { width: 120, height: 120, channels: 3, background: "white" },
      })
        .jpeg()
        .toBuffer()
    ).toString("base64");
  try {
    for (const [i, points] of [0, 95].entries()) {
      const ticket = String(i + 1).repeat(32);
      await phone("/upload", { id: "A", user: "班组", ticket, photo });
      const review = { ticket, owner, vision: i ? "done" : "diff", points };
      assert.equal(
        (await control("review", { ...review, points: 110 })).status,
        400,
      );
      if (!i) await control("review", review);
      await control("ack", { ticket, owner, vision: "pending", saved: true });
      if (i) await control("review", review);
      const receipt = await phone("/status", { ticket });
      assert.equal(receipt.points, points);
      assert.equal(receipt.vision, review.vision);
      assert.equal(receipt.photo, undefined);
    }
  } finally {
    await control("stop", { owner });
  }
});
