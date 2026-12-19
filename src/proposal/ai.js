// 请 SAIG 按项目事实撰写提案文字。结果连同事实一起存在项目上，事实变了就重新撰写。
import { proposalFacts } from "./content.js";

export function proposalStale(p) {
  return p.proposalText?.key !== JSON.stringify(proposalFacts(p));
}
export async function writeProposal(p, signal) {
  const facts = proposalFacts(p);
  const res = await fetch("/api/saig", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task: "proposal", facts }),
    signal: signal || AbortSignal.timeout(100000),
  });
  const out = await res.json().catch(() => null);
  if (!res.ok || !out?.text) throw Error(out?.error?.message || "提案文字暂时无法生成。");
  return { key: JSON.stringify(facts), model: out.model, data: out.text, at: Date.now() };
}
