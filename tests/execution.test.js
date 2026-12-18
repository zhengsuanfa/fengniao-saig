import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initial } from "../src/engine.js";
import { inspectionSeed, localTool } from "../src/execution.js";
test("现场验收继承当前几何和选配点位，不传原照、需求或报价", () => {
  const p = initial("A");
  const next = inspectionSeed(
    {
      ...p,
      check: false,
      photo: "private",
      brief: "private",
      prices: { back: 120 },
    },
    "https://example.invalid/blocked",
  );
  assert.deepEqual(
    next.points.map((v) => v.id),
    ["A", "B", "D", "S"],
  );
  assert.equal(next.ref, "");
  assert.ok(!JSON.stringify(next).includes("private"));
  assert.notEqual(inspectionSeed(p).key, inspectionSeed({ ...p, n: 85 }).key);
});
test("三件工具均在本机处理数据，项目名按纯文本传入", () => {
  for (const f of ["inspection28", "print29", "quote27"]) {
    const s = localTool(
      readFileSync(new URL("../src/" + f + ".html", import.meta.url), "utf8"),
      { name: "</script><b>$&</b>" },
    );
    assert.ok(s.includes("connect-src 'none'"));
    assert.ok(!s.includes("</script><b>"));
    const value = s.match(
      /<script id="seed" type="application\/json">(.+?)<\/script>/,
    )[1];
    assert.equal(JSON.parse(value).name, "</script><b>$&</b>");
  }
});
