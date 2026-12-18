import { config } from "../server/config.js";
import { existsSync } from "node:fs";
try {
  config({ ...process.env, SAIG_REQUIRE_AUTH: "1" });
  for (const part of [
    "api/saig.js",
    "server/config.js",
    "server/saig.js",
    "server/render.js",
    "server/locked.js",
    "server/intake.js",
    "src/site.js",
    "src/rates.js",
    "src/inspection28.html",
    "src/quote27.html",
    "src/print29.html",
    "server/label.js",
    "server/business.js",
    "src/assistant.jsx",
    "src/History.jsx",
    "src/historyStore.js",
    "src/history.css",
    "server/archive.js",
    "vercel.json",
    "package-lock.json",
  ]) {
    if (!existsSync(part)) throw Error("迁移不完整，缺少 " + part);
  }
  console.log("服务端部署配置和必要文件检查通过。");
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
