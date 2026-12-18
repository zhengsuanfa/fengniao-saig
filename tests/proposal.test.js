import test from "node:test";
import assert from "node:assert/strict";
import { initial, bill } from "../src/engine.js";
import { amountInWords, proposalData } from "../src/proposal/content.js";

test("提案尺寸随舞台与座席移动重算，末排余座按实标注", () => {
  const p = { ...initial(), n: 115 };
  const d = proposalData(p);
  assert.equal(d.seatNote, "前 5 排各 20 席，末排 15 席");
  assert.deepEqual([d.front, d.last], [5.3, 10.3]);
  const moved = proposalData({
    ...p,
    positions: { A: [0, 0.25], S: [0, 0.5] },
  });
  assert.deepEqual([moved.front, moved.last], [5.55, 10.55]);
  assert.equal(moved.b.y, 1.25);
  assert.equal(proposalData({ ...p, n: 1 }).seatNote, "单排 1 席");
});
test("分时图须有明确的机器人通道入场要求，普通活动和取消入场不套用", () => {
  const p = {
    ...initial("C"),
    site: { robots: 2, vip: 8 },
    brief: "两台机器人沿中央通道依次入场。",
    style: "深海蓝银白和荧光橙",
  };
  const d = proposalData(p);
  assert.equal(d.enters, true);
  assert.equal(d.g.chairs.length, p.n);
  assert.deepEqual(
    d.colors.map((v) => v[0]),
    ["深海蓝", "银白", "亮橙"],
  );
  assert.equal(
    proposalData({ ...p, brief: p.brief + "取消机器人入场。" }).enters,
    false,
  );
  assert.equal(
    proposalData({ ...p, brief: "机器人静态展示，观众入场。" }).enters,
    false,
  );
  assert.equal(proposalData(initial("B")).enters, false);
  assert.match(proposalData({ ...p, flip: true }).arrive, /右侧/);
});
test("报价页按含税分值列示，未询价不生成大写金额、合计或预算差", () => {
  const p = { ...initial("C"), site: { robots: 2 } };
  const d = proposalData(p);
  assert.equal(d.q.total, null);
  assert.equal(d.issues, d.outlay.length);
  assert.equal(d.owned[0].price, 0);
  assert.equal(d.balance, "");
  assert.equal(amountInWords(null), "");
  const priced = proposalData({
    ...p,
    prices: Object.fromEntries(bill(p).list.map((v) => [v.id, 123.45])),
  });
  assert.equal(
    priced.q.total,
    priced.q.list.reduce((n, v) => n + v.cost, 0),
  );
  assert.equal(priced.issues, 0);
  assert.match(priced.balance, /预算结余/);
  assert.equal(amountInWords(10160000), "壹拾万壹仟陆佰元整");
  assert.equal(amountInWords(10000000101), "壹亿零壹元零壹分");
  assert.equal(amountInWords(100001012), "壹佰万零壹拾元壹角贰分");
  assert.equal(amountInWords(0), "零元整");
});
