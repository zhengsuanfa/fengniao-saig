import { readFileSync } from "node:fs";
const file = readFileSync("dist/index.html", "utf8");
if (!file.includes("/api/saig")) throw Error("网页未连接同源 SAIG 路由");
if (
  [
    "SAIG_API_KEY",
    process.env.SAIG_KEYCHAIN_SERVICE,
    "llm.markyin.com",
    process.env.SAIG_API_KEY,
    process.env.APP_ACCESS_TOKEN,
  ]
    .filter(Boolean)
    .some((v) => file.includes(v))
)
  throw Error("网页含有服务端信息，停止发布。");
console.log("浏览器产物检查通过。");
