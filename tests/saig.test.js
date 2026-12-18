import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { makeHandler } from "../api/saig.js";
import { config } from "../server/config.js";
import { classify, createService } from "../server/saig.js";
import { parseProposal, requestFor } from "../server/business.js";
const env = { SAIG_API_KEY: "fake-for-unit-tests-only" };
const cfg = config(env);
const req = { messages: [{ role: "user", content: "你好" }] };
const json = (msg = "测试", mime = "application/json") =>
  new Response(
    JSON.stringify({
      choices: [{ message: { role: "assistant", content: msg } }],
    }),
    { headers: { "Content-Type": mime } },
  );
test("配置缺失、团队码误用和明文 HTTP 都不启动；兼容模型默认回退纯文本", () => {
  assert.throws(() => config({}), /SAIG_API_KEY/);
  assert.throws(() => config({ ...env, VERCEL: "1" }), /APP_ACCESS_TOKEN/);
  assert.throws(() => config({ ...env, APP_ACCESS_TOKEN: env.SAIG_API_KEY }));
  assert.throws(() =>
    config({ ...env, SAIG_BASE_URL: "http://invalid.example" }),
  );
  const alt = config({
    ...env,
    SAIG_MODEL: "other",
    SAIG_BASE_URL: "https://provider.example/v1/",
  });
  assert.equal(alt.format, "text");
  assert.equal(alt.baseURL, "https://provider.example/v1");
  assert.equal(cfg.model, "qwen4-max");
  assert.equal(cfg.format, "json_object");
});
test("生命周期不发送密钥至浏览器，拒绝模型回显，解析正常 JSON 和误标的单条响应", async () => {
  for (const mime of ["application/json", "text/event-stream;charset=utf-8"]) {
    const svc = createService(cfg, {
      fetch: async (url, init) => {
        assert.equal(String(url), cfg.baseURL + "/chat/completions");
        assert.equal(
          new Headers(init.headers).get("authorization"),
          "Bearer " + env.SAIG_API_KEY,
        );
        const body = JSON.parse(init.body);
        assert.deepEqual(body.messages, [
          { role: "system", content: "规则" },
          ...req.messages,
        ]);
        assert.equal(body.model, cfg.model);
        return json("通过", mime);
      },
    });
    assert.equal(await svc.chat({ ...req, system: "规则" }), "通过");
  }
  const svc = createService(cfg, { fetch: async () => json(cfg.apiKey) });
  await assert.rejects(svc.chat(req), { code: "EMPTY" });
});
test("系统提示词、多轮输入及图像；拒绝任意消息角色、过量图片和无内容输入", () => {
  const m = [
    ...req.messages,
    { role: "assistant", content: "答" },
    { role: "user", content: "追问" },
  ];
  const a = requestFor(
    { system: "角色", messages: m, images: ["data:image/png;base64,AAAA"] },
    cfg,
  );
  assert.equal(a.system, "角色");
  assert.equal(a.messages[1].content, "答");
  assert.equal(a.messages.at(-1).content[1].type, "image_url");
  assert.throws(() =>
    requestFor({ messages: [{ role: "system", content: "x" }, ...m] }, cfg),
  );
  assert.throws(() => requestFor({ input: "" }, cfg));
  assert.throws(() => requestFor({ input: "x", images: ["x", "y", "z"] }, cfg));
  assert.throws(() =>
    requestFor({ input: "x", images: ["https://invalid.example"] }, cfg),
  );
  assert.ok(requestFor({ task: "plan", input: "改主屏" }, cfg).json);
});
test("模型只可拟定有限的字段，不能传单价、总价、密钥或非法坐标", () => {
  const read = (patch) =>
    parseProposal(JSON.stringify({ summary: "参考", patch }));
  assert.equal(read({ bw: 8 }).patch.bw, 8);
  for (const patch of [
    { prices: {} },
    { total: 1 },
    { w: 40 },
    { gap: 0 },
    { n: 12.1 },
    { extra: "1" },
    { token: "not-allowed" },
  ])
    assert.throws(() => read(patch), { code: "SCHEMA" });
});
test("错误分类及零自动重试，抛出的消息不拼接供应商原文", async () => {
  for (const [status, code] of [
    [401, "SAIG_AUTH"],
    [403, "SAIG_DENIED"],
    [429, "SAIG_LIMIT"],
    [500, "SAIG_SERVER"],
    [504, "TIMEOUT"],
  ]) {
    let count = 0;
    const s = createService(cfg, {
      fetch: async () => {
        count++;
        return new Response(
          JSON.stringify({ error: { message: cfg.apiKey } }),
          { status, headers: { "Content-Type": "application/json" } },
        );
      },
    });
    await assert.rejects(
      s.chat(req),
      (e) => e.code === code && !e.message.includes(cfg.apiKey),
    );
    assert.equal(count, 1);
  }
  assert.equal(classify({ name: "TimeoutError" }).status, 504);
});
test("单实例并发限制、完结后释放名额", async () => {
  let next;
  const wait = new Promise((r) => {
    next = r;
  });
  const s = createService(
    { ...cfg, limit: 1 },
    {
      fetch: async () => {
        await wait;
        return json();
      },
    },
  );
  const first = s.chat(req);
  await assert.rejects(s.chat(req), { code: "BUSY" });
  next();
  await first;
  assert.equal(await s.chat(req), "测试");
});
test("超时中止一次请求", async () => {
  let count = 0;
  const svc = createService(
    { ...cfg, timeout: 60 },
    {
      fetch: (_url, init) =>
        new Promise((resolve, reject) => {
          count++;
          const timer = setTimeout(() => resolve(json()), 400);
          init.signal.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              reject(new DOMException("Timeout", "AbortError"));
            },
            { once: true },
          );
        }),
    },
  );
  await assert.rejects(svc.chat(req), { code: "TIMEOUT" });
  assert.equal(count, 1);
});
test("实际路由，团队访问控制、错误、状态与对话成功", async (t) => {
  const token = "only-for-integration-test";
  const server = createServer(
    makeHandler(
      () => ({ ...cfg, token }),
      () => ({ chat: async (opts) => opts.messages.at(-1).content }),
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/api/saig";
  const info = await (await fetch(url)).json();
  assert.equal(info.protected, true);
  assert.equal(info.apiKey, undefined);
  assert.equal(info.token, undefined);
  const call = (body, headers = {}) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  const auth = { "x-team-access": token };
  assert.equal((await call(req)).status, 401);
  assert.equal(
    (await call(req, { ...auth, origin: "https://other.example" })).status,
    403,
  );
  assert.equal((await call({}, auth)).status, 400);
  assert.deepEqual(await (await call(req, auth)).json(), {
    model: cfg.model,
    content: "你好",
  });
});
