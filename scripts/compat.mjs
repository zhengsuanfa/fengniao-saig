import { createService } from "../server/saig.js";
import { readFileSync } from "node:fs";
const ai = createService();
const sample = readFileSync(
  new URL("../src/assets/hall.jpg", import.meta.url),
).toString("base64");
for (const [label, content, json] of [
  ["json", "只输出一个 JSON 对象，唯一字段为 check，其值为数字 26。", true],
  [
    "vision",
    [
      {
        type: "text",
        text: "这张照片实际是何种场地，屋顶支撑结构是什么？仅答一句。",
      },
      {
        type: "image_url",
        image_url: { url: "data:image/jpeg;base64," + sample },
      },
    ],
    false,
  ],
]) {
  try {
    const r = await ai.chat({ messages: [{ role: "user", content }], json });
    const ok = json ? JSON.parse(r).check === 26 : /钢|仓库|厂房|梁/.test(r);
    console.log(label, ok ? "PASS" : "CHECK");
    if (!ok) process.exitCode = 1;
  } catch (e) {
    process.exitCode = 1;
    console.log(label, "failed", e.status, e.code || "format");
    if (e.status === 401 || e.status === 403 || e.status === 429) break;
  }
}
