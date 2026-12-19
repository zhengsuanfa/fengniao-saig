// 物料编号 = 点位字母 + 两位序号。四个模块共用同一套编号：
// 物料清单（#26）→ 报价复核（#27）→ 现场验收（#28）→ 印刷出件（#29）。
// 内部键（deck、back…）保持不变，兼容已保存的项目与报价 JSON。
export const POINTS = {
  A: "主舞台",
  B: "主屏 / 背景",
  C: "签到区",
  D: "合影 / 互动区",
  E: "体验区",
  S: "观众席",
  G: "全场设备与导视",
  R: "机器人",
  F: "策划与执行服务",
  Q: "安全与收尾（不计价，仅验收）",
};

export const CODES = {
  deck: "A-01",
  lights: "A-02",
  drape: "A-03",
  arm: "A-02",
  tea: "A-03",
  floral: "A-04",
  back: "B-01",
  reg: "C-01",
  side: "D-01",
  tables: "E-01",
  chair: "S-01",
  pa: "G-01",
  print: "G-02",
  robots: "R-01",
  design: "F-01",
  staff: "F-02",
  trans: "F-03",
};

export const codeOf = (sku) => CODES[sku] || String(sku || "");
export const pointOf = (code) => String(code).split("-")[0];
