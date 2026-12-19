import assert from "node:assert/strict";
import test from "node:test";
import { config, imageHostsOf, DEFAULTS } from "../server/config.js";

const key = { SAIG_API_KEY: "unit-test-model-key" };
test("模型与接口配置全部可由环境变量覆盖，默认值只在 DEFAULTS", () => {
  const c = config(key);
  assert.equal(c.model, DEFAULTS.model);
  assert.equal(c.imageModel, DEFAULTS.imageModel);
  assert.deepEqual([...c.imageHosts].sort(), ["aliyuncs.com", "dashscope.com", "markyin.com"]);
  const alt = config({
    ...key,
    SAIG_BASE_URL: "https://api.other-llm.cn/v1/",
    SAIG_MODEL: "vision-x",
    SAIG_IMAGE_MODEL: "img-y",
    SAIG_IMAGE_HOSTS: "cdn.example.net",
  });
  assert.equal(alt.baseURL, "https://api.other-llm.cn/v1");
  assert.equal(alt.model, "vision-x");
  assert.equal(alt.imageModel, "img-y");
  assert.equal(alt.format, "text");
  assert.deepEqual([...alt.imageHosts], ["cdn.example.net", "other-llm.cn"]);
  assert.throws(() => config({ ...key, SAIG_IMAGE_HOSTS: "bad host,/x" }), /SAIG_IMAGE_HOSTS/);
  assert.deepEqual(imageHostsOf({}), ["aliyuncs.com", "dashscope.com", "markyin.com"]);
});
