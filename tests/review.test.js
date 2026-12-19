import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { initial } from "../src/engine.js";
import { review, createReviewServer, render } from "../scripts/review.mjs";

function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), "fn-report-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("复核后台从保存项目重算座席和总额，响应排除照片和需求", (t) => {
  const file = join(sandbox(t), "sample.json");
  writeFileSync(
    file,
    JSON.stringify({
      ...initial("A"),
      name: "<b>活动</b>",
      brief: "hidden-input",
      photo: "hidden-photo",
    }),
  );
  const r = review("26", file);
  assert.equal(r.cards[1][1], "120 / 120");
  assert.equal(r.cards[3][1], "¥99,200");
  const html = render("26", r);
  assert.ok(html.includes("&lt;b&gt;活动&lt;/b&gt;"));
  assert.doesNotMatch(html, /hidden-input|hidden-photo|<b>活动/);
});
test("后台按同一报价引擎复查相同合计的两份报价", () => {
  const [wrong, right] = ["review", "correct"].map((k) =>
    review(
      "27",
      new URL("../src/samples/quote-" + k + ".json", import.meta.url),
    ),
  );
  assert.equal(wrong.cards[3][1], right.cards[3][1]);
  assert.equal(wrong.rows.length, 5);
  assert.equal(right.rows.length, 0);
});
test("进度 CSV 保留引号与换行，零分不会变为缺失", (t) => {
  const file = join(sandbox(t), "inspection.csv");
  writeFileSync(
    file,
    '\uFEFF项目,点位编号,点位名称,状态,功能分（100）,说明\r\n"活动","A","主舞台","已完成","95","一,二\n三"\r\n"活动","C","签到台","明显不符","0","工位""测试"\r\n"合计","结果"',
  );
  const r = review("28", file);
  assert.equal(r.rows.length, 2);
  assert.equal(r.cards[0][1], "50%");
  assert.equal(r.rows[1][3], "0");
});
test("核对印刷文件名、成品框、出血框与裁切线，拒绝无关 PDF", (t) => {
  const dir = sandbox(t);
  const subject = Buffer.from(
    "M01  /  证件  /  哑粉纸  90 × 120 mm    四边出血 3 mm    381 PPI",
    "utf16le",
  )
    .swap16()
    .toString("hex");
  const data =
    "%PDF-1.7\n/TrimBox [10 10 265.1181 350.1575] /BleedBox [1.496 1.496 273.6221 358.6615]\n" +
    "0 0 m 10 0 l S\n".repeat(8) +
    "/Subject <FEFF" +
    subject +
    "> /Producer (Fengniao Print Studio)";
  writeFileSync(join(dir, "M01.pdf"), data);
  writeFileSync(join(dir, "M02.pdf"), data);
  const r = review("29", dir);
  assert.deepEqual(r.rows[0].slice(2), ["90 × 120", "3", "381 / 300", 8, "一致"]);
  assert.equal(r.rows[1].at(-1), "待核");
  writeFileSync(join(dir, "other.pdf"), "other");
  assert.throws(() => review("29", dir));
});
test("大幅面喷绘按材质门槛核对，低于门槛判待核", (t) => {
  const dir = sandbox(t);
  const file = (id, ppi) => {
    const subject = Buffer.from(
      id + "  /  合影墙画面  /  喷绘布 · 铝架包边  4000 × 2500 mm    四边出血 20 mm    数量 1    " + ppi + " PPI ≥ 40",
      "utf16le",
    ).swap16().toString("hex");
    // 4000 × 2500 mm trim, 20 mm bleed, 12 mm slug: page 4064 × 2564 mm
    const pt = (v) => (v * 72 / 25.4).toFixed(4);
    return "%PDF-1.7\n/TrimBox [" + [32, 32, 4032, 2532].map(pt).join(" ") + "] /BleedBox [" +
      [12, 12, 4052, 2552].map(pt).join(" ") + "]\n" + "0 0 m 10 0 l S\n".repeat(8) +
      "/Subject <FEFF" + subject + "> /Producer (Fengniao Print Studio)";
  };
  writeFileSync(join(dir, "D-01-P1.pdf"), file("D-01-P1", 50));
  writeFileSync(join(dir, "D-01-P2.pdf"), file("D-01-P2", 30));
  const r = review("29", dir);
  assert.deepEqual(r.rows[0].slice(2), ["4000 × 2500", "20", "50 / 40", 8, "一致"]);
  assert.equal(r.rows[1].at(-1), "待核");
  assert.equal(r.cards.find((c) => c[0] === "低于材质门槛")[1], "1 份");
});
test("复核后台仅展示启动时选择的文件，不接受路径或上传", async (t) => {
  const server = createReviewServer(
    "27",
    new URL("../src/samples/quote-review.json", import.meta.url),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const resp = await fetch(url);
  assert.equal(resp.status, 200);
  assert.match(await resp.text(), /单价差异/);
  assert.equal(resp.headers.get("cache-control"), "no-store");
  assert.equal((await fetch(url + "?file=other.json")).status, 404);
  assert.equal((await fetch(url, { method: "POST" })).status, 404);
});
