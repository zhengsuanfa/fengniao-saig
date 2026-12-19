// Local entry only. Production reads the provider secret from the host.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { config } from "../server/config.js";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
// 可选：macOS 钥匙串取密钥。仅在 .env.local 设置了 SAIG_KEYCHAIN_SERVICE 且未直接给出密钥时使用。
const keychain = process.env.SAIG_KEYCHAIN_SERVICE?.trim();
if (keychain && !process.env.SAIG_API_KEY?.trim() && process.platform === "darwin") {
  const account = process.env.SAIG_KEYCHAIN_ACCOUNT?.trim();
  const result = spawnSync(
    "/usr/bin/security",
    ["find-generic-password", ...(account ? ["-a", account] : []), "-s", keychain, "-w"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  if (result.status === 0) process.env.SAIG_API_KEY = result.stdout.trim();
}
try {
  config();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
switch (process.argv[2]) {
  case "compat":
    await import("./compat.mjs");
    break;
  case "dev": {
    const { createServer } = await import("vite");
    const { makeHandler } = await import("../api/saig.js");
    const { createArchive } = await import("../server/archive.js");
    const { createInspection } = await import("../server/inspection.mjs");
    const api = makeHandler(undefined, undefined, createArchive());
    const vite = await createServer({
      server: {
        host: "127.0.0.1",
        port: Number(process.env.PORT || 4316),
        strictPort: true,
        cors: false,
      },
      plugins: [
        {
          name: "saig-local",
          configureServer(v) {
            v.middlewares.use("/api/saig", api);
            v.middlewares.use("/api/inspection", createInspection());
          },
        },
      ],
    });
    await vite.listen();
    vite.printUrls();
    break;
  }
  default:
    await import("./check-dist.mjs");
    await import("../server/local.mjs");
}
