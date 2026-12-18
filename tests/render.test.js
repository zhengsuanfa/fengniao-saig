import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { config } from "../server/config.js";
import { createService } from "../server/saig.js";
import { renderScene } from "../server/render.js";

const cfg = config({ SAIG_API_KEY: "unit-test-model-key" });
const png = async (background) =>
  sharp({ create: { width: 960, height: 640, channels: 3, background } })
    .png()
    .toBuffer();
const photo = await png("#aaffdd"),
  floor = await png("#ffeedd");
const uri = (b) => "data:image/png;base64," + b.toString("base64");
const body = {
  task: "render",
  input: "展台靠北，蓝色为主色",
  images: [uri(photo), uri(floor)],
};
const resultURL =
  "https://example.oss-cn-hangzhou.aliyuncs.com/output.jpg?sign=temporary";
const reply = (data) =>
  new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json" },
  });
test("双图按照片、底图排序，场景描述传给 Qwen，下载结果固定标注示意", async () => {
  const calls = [];
  const service = createService(cfg, {
    fetch: async (url, opts) => {
      const payload = JSON.parse(opts.body);
      calls.push(url);
      if (calls.length === 1) {
        assert.equal(payload.model, "qwen4-max");
        assert.deepEqual(
          payload.messages
            .at(-1)
            .content.slice(1)
            .map((x) => x.image_url.url),
          body.images,
        );
        return reply({
          choices: [{ message: { content: "保留右侧立柱与靠窗过道" } }],
        });
      }
      assert.equal(payload.model, "qwen-image-3.0-pro");
      assert.equal(payload.n, 1);
      assert.equal(payload.stream, false);
      assert.equal(payload.response_format, "url");
      assert.equal(payload.images, undefined);
      assert.ok(payload.prompt.includes(body.input));
      assert.ok(payload.prompt.includes("保留右侧立柱"));
      return reply({ data: [{ url: resultURL }] });
    },
  });
  const out = await renderScene(
    body,
    cfg,
    service,
    undefined,
    async (url, opts) => {
      assert.equal(String(url), resultURL);
      assert.equal(opts.redirect, "error");
      assert.equal(opts.headers, undefined);
      return new Response(photo);
    },
  );
  assert.deepEqual(calls.map(String), [
    "https://llm.markyin.com/v1/chat/completions",
    "https://llm.markyin.com/v1/images/generations",
  ]);
  assert.ok(out.floor && out.image.startsWith("data:image/jpeg;base64,"));
  assert.ok(!JSON.stringify(out).includes("temporary"));
  const image = sharp(Buffer.from(out.image.split(",")[1], "base64"));
  assert.equal((await image.metadata()).width, 960);
  const px = await image
    .extract({ left: 30, top: 20, width: 1, height: 1 })
    .raw()
    .toBuffer();
  assert.ok(px[0] < 60 && px[1] < 60, "dark label is burned into the JPG");
});
test("缺图、图片损坏、超长需求和非本地文件均在模型调用前拦截", async () => {
  for (const images of [
    [],
    [uri(photo), uri(photo), uri(photo)],
    ["data:image/png;base64,AAAA"],
    ["https://example.com/user.png"],
  ])
    await assert.rejects(renderScene({ ...body, images }, cfg, {}), {
      status: 400,
    });
  await assert.rejects(
    renderScene({ ...body, input: "a".repeat(2001) }, cfg, {}),
    { status: 400 },
  );
});
test("拒绝未知成图域、临时票据和非图片，禁止二次提交", async () => {
  let fetches = 0,
    count = 0;
  for (const url of [
    "http://127.0.0.1/image",
    "https://cdn.aliyuncs.com.invalid/file",
    resultURL,
  ]) {
    const svc = {
      chat: async () => "场景",
      image: async () => {
        count++;
        return url;
      },
    };
    await assert.rejects(
      renderScene(body, cfg, svc, undefined, async () => {
        fetches++;
        return new Response("invalid");
      }),
      { code: "IMAGE_DELIVERY" },
    );
  }
  assert.equal(count, 3);
  assert.equal(fetches, 1);
});
test("兼容编辑模式只发送场地原照，限流后不切换接口重试", async () => {
  let n = 0;
  const s = createService(
    { ...cfg, imageMode: "edit" },
    {
      fetch: async (url, opts) => {
        n++;
        assert.equal(String(url), cfg.baseURL + "/images/edits");
        assert.deepEqual(JSON.parse(opts.body).images, [
          { image_url: body.images[0] },
        ]);
        return new Response("quota", { status: 429 });
      },
    },
  );
  await assert.rejects(s.image({ prompt: body.input, photo: body.images[0] }), {
    code: "SAIG_LIMIT",
  });
  assert.equal(n, 1);
});
test("停止与读图失败不会提交生图", async () => {
  const ac = new AbortController();
  const service = {
    chat: async () => {
      ac.abort();
      return "描述";
    },
    image: async () => {
      throw Error("不应调用");
    },
  };
  await assert.rejects(renderScene(body, cfg, service, ac.signal), {
    code: "RENDER_TIMEOUT",
  });
  await assert.rejects(
    renderScene(body, cfg, {
      chat: async () => {
        throw Error("读图失败");
      },
    }),
    /读图失败/,
  );
});
