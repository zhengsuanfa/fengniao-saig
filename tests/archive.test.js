import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, request } from "node:http";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import sharp from "sharp";
import { createArchive } from "../server/archive.js";
import { config } from "../server/config.js";
import { makeHandler } from "../api/saig.js";

const cfg = config({ SAIG_API_KEY: "fixture-not-a-real-key" });
const photo =
  "data:image/jpeg;base64," +
  (
    await sharp({
      create: { width: 360, height: 240, channels: 3, background: "#234678" },
    })
      .jpeg()
      .toBuffer()
  ).toString("base64");
const body = {
  task: "render",
  projectName: "场地 A",
  input: "蓝色主屏",
  images: [photo, photo],
  source: "scene",
};
const result = { image: photo, width: 360, height: 240, model: cfg.imageModel };
const list = { action: "list", task: "history" };
async function temp(t) {
  const root = await mkdtemp(join(tmpdir(), "fn-archive-"));
  t.after(() => rm(root, { force: true, recursive: true }));
  return root;
}
async function serverAt(t, a, render, options = cfg) {
  const server = createServer(
    makeHandler(
      () => options,
      () => ({}),
      a,
      render,
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return "http://127.0.0.1:" + server.address().port + "/api/saig";
}
const post = (url, body, extra = {}) =>
  fetch(url, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...extra },
  });
test("生成成功后重启仍保留需求、成图和双图，列表仅返回摘要，支持回收与恢复", async (t) => {
  const path = await temp(t);
  const store = createArchive(path);
  const record = await store.begin(
    { ...body, source: "home", brief: "客户原话", password: cfg.apiKey },
    cfg,
  );
  assert.equal((await store.handle(list)).rows[0].status, "pending");
  await assert.rejects(store.handle({ id: record.id, action: "trash" }), {
    status: 400,
  });
  await record.finish(result);
  const fresh = createArchive(path);
  const {
    rows: [row],
  } = await fresh.handle(list);
  assert.equal(row.status, "ready");
  assert.equal(row.brief, "客户原话");
  assert.ok(row.thumb && !row.image && !row.photo && !row.floor);
  const saved = await fresh.handle({ action: "get", id: row.id });
  assert.deepEqual(
    [saved.photo, saved.floor, saved.image],
    [photo, photo, result.image],
  );
  assert.ok(!JSON.stringify(saved).includes(cfg.apiKey));
  assert.equal((await stat(join(path, row.id, "data.json"))).mode & 0o077, 0);
  for (const action of ["trash", "restore"]) {
    await fresh.handle({ action, id: row.id });
    assert.equal(
      (await createArchive(path).handle(list)).rows[0].trashed,
      action === "trash",
    );
  }
  await assert.rejects(fresh.handle({ id: "../README", action: "get" }), {
    status: 400,
  });
});
test("中断、失败及找回的草稿均不冒充成图", async (t) => {
  const path = await temp(t),
    store = createArchive(path);
  await store.begin(body, cfg, 1234);
  await store.begin(body, cfg);
  await (await store.begin(body, cfg)).finish(null);
  assert.deepEqual(
    (await createArchive(path).handle(list)).rows.map((r) => r.status).sort(),
    ["failed", "interrupted", "recovered"],
  );
});
test("旧项目只导入有效图片且重复导入不会复制", async (t) => {
  const store = createArchive(await temp(t));
  const obj = { ...body, ...result, action: "import" };
  const saved = await store.handle(obj);
  const again = await store.handle(obj);
  assert.equal(again.id, saved.id);
  assert.equal(again.exists, true);
  assert.equal((await store.handle(list)).rows.length, 1);
  assert.equal(
    (await store.handle({ action: "get", id: saved.id })).source,
    "import",
  );
  await assert.rejects(
    store.handle({ ...obj, image: "https://example.com/xxx.jpg" }),
    { status: 400 },
  );
});
test(
  "本地客户端在生成中断开后，服务仍会完成存档",
  { timeout: 6000 },
  async (t) => {
    const path = await temp(t),
      store = createArchive(path);
    const start = Promise.withResolvers(),
      finish = Promise.withResolvers();
    let called = 0;
    const url = await serverAt(
      t,
      store,
      async (_body, _cfg, _service, signal) => {
        called++;
        start.resolve();
        await finish.promise;
        if (signal?.aborted) throw Error("request cancelled");
        return { ...result };
      },
    );
    const client = request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    client.on("error", () => {});
    client.end(JSON.stringify(body));
    await start.promise;
    client.destroy();
    await sleep(30);
    assert.equal((await store.handle(list)).rows[0].status, "pending");
    finish.resolve();
    for (let i = 0; i < 100; i++) {
      if ((await store.handle(list)).rows[0].status === "ready") break;
      await sleep(20);
    }
    const [row] = (await createArchive(path).handle(list)).rows;
    assert.equal(row.status, "ready");
    assert.equal(called, 1);
    assert.equal(
      (await store.handle({ action: "get", id: row.id })).image,
      photo,
    );
  },
);
test("跨站及团队部署不得读取本机历史，磁盘不可写时不调用模型", async (t) => {
  const path = await temp(t);
  const blocked = join(path, "file");
  await writeFile(blocked, "x");
  const store = createArchive(blocked);
  let calls = 0;
  const url = await serverAt(t, store, () => {
    calls++;
  });
  assert.equal(
    (await post(url, list, { origin: "https://remote.example" })).status,
    403,
  );
  assert.equal((await post(url, body)).status, 507);
  assert.equal(calls, 0);
  const token = "test-access-for-team";
  const remote = await serverAt(t, store, () => {}, { ...cfg, token });
  assert.equal((await (await fetch(remote)).json()).history, "browser");
  assert.equal(
    (await post(remote, list, { "x-team-access": token })).status,
    404,
  );
});
