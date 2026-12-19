import assert from "node:assert/strict";
import test from "node:test";
import { parseProposalText, allowedNumbers, writeProposalText } from "../server/proposal.js";
import { proposalData, proposalFacts } from "../src/proposal/content.js";
import { initial } from "../src/engine.js";

const p = { ...initial("A") };
const facts = proposalFacts(p);
const good = {
  headline: "黑场里的一道光谱",
  colors: [["墨黑", "#121621"], ["光谱紫", "#7551d7"], ["瓷白", "#EDF1F6"]],
  arrive: "来宾在左侧签到台登记后，由引导员带往座区。",
  exit: "按排分批离场，引导员在出口疏导。",
  ending: "合影墙设在右侧，散场前开放。",
  stages: [
    ["进场定位", "搭建负责人", `放出 ${p.sw} × ${p.sd} m 舞台边线，标记 ${p.gap} m 中央通道。`, "点位与图纸一致"],
    ["联调与彩排", "导播、音响师", `按 ${p.bw} ∶ ${p.bh} 画幅检查主屏内容。`, "画面无裁切"],
    ["迎宾入座", "接待负责人", `核对 ${p.n} 席，引导入座。`, "来宾全部落座"],
    ["主场开幕", "舞台监督", "切换主画面，主持人开场。", "开场信号确认"],
    ["分批离场", "引导负责人", "按排引导离场。", "通道畅通"],
    ["撤场交接", "执行负责人", "清点租赁物料并恢复场地。", "交接清单签字"],
  ],
  checks: [
    ["场地方", "复核可用范围", "实测净高，确认配电位置。"],
    ["设计与制作", "确认画面", `核准 ${p.bw} × ${p.bh} m 主屏画面比例。`],
    ["现场执行", "确认动线", "复核场内动线。"],
    ["项目双方", "确认费用", "逐项确认用量、单价和税率。"],
  ],
};
test("提案文字：结构、长度合格且数字都来自项目事实才采用", () => {
  const out = parseProposalText(JSON.stringify(good), facts);
  assert.equal(out.colors[1][1], "#7551D7");
  assert.throws(() => parseProposalText(JSON.stringify({ ...good, arrive: "来宾提前 30 分钟到场签到。" }), facts), { code: "PROPOSAL_NUMBERS" });
  assert.throws(() => parseProposalText(JSON.stringify({ ...good, stages: good.stages.slice(0, 5) }), facts), { code: "PROPOSAL_FORMAT" });
  assert.throws(() => parseProposalText(JSON.stringify({ ...good, headline: "很".repeat(17) }), facts), { code: "PROPOSAL_FORMAT" });
  assert.throws(() => parseProposalText("不是 JSON", facts), { code: "PROPOSAL_FORMAT" });
  assert(allowedNumbers({ 预算: "¥100,000.00" }).has(10), "预算可写成 10 万");
});
test("提案数据：事实未变时用模型文字，事实变了或没撰写过时用模板并标明", async () => {
  assert.equal(proposalData(p).source.kind, "template");
  const service = { chat: async ({ messages }) => { assert(messages[0].content.includes(String(p.n))); return JSON.stringify(good); } };
  const { model, text } = await writeProposalText({ facts }, { model: "m-test", format: "json_object" }, service);
  const written = { ...p, proposalText: { key: JSON.stringify(facts), model, data: text } };
  const d = proposalData(written);
  assert.equal(d.source.kind, "model");
  assert.equal(d.headline, good.headline);
  assert.equal(d.stages.length, 6);
  assert.equal(proposalData({ ...written, n: p.n - 10 }).source.kind, "template", "人数变了，旧文字作废");
  const broken = { ...written, proposalText: { ...written.proposalText, data: { ...text, stages: "坏数据" } } };
  assert.equal(proposalData(broken).source.kind, "template", "项目文件里结构不对的文字不用");
});
