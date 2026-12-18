import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
export default defineConfig({
  base: "./",
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.fengniao-history/**",
        "**/.fengniao-samples/**",
      ],
    },
  },
  plugins: [viteSingleFile()],
  build: { target: "es2020", assetsInlineLimit: 30000000 },
});
