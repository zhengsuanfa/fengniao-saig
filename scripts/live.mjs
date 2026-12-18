import assert from "node:assert/strict";
const url = "http://127.0.0.1:" + (process.env.PORT || 4316) + "/api/saig";
const res = await fetch(url, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    ...(process.env.APP_ACCESS_TOKEN
      ? { "x-team-access": process.env.APP_ACCESS_TOKEN }
      : {}),
  },
  body: JSON.stringify({
    system: "你是一个专业的AI助手。",
    messages: [{ role: "user", content: "只回复 SAIG OK" }],
  }),
  signal: AbortSignal.timeout(115000),
});
const data = await res.json();
if (!res.ok) {
  console.error(res.status, data.error?.code);
  process.exit(1);
}
assert.ok(data.content === "SAIG OK", "未得到要求的精确回复");
console.log(res.status, data.model, data.content);
