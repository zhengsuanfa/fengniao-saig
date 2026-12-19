import { bill, plan, clean, money } from "../engine.js";

export const num = (n) => String(n).padStart(2, "0");
export const decimal = (n) =>
  n.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const cash = (cents) =>
  cents == null ? "待询价" : "¥" + decimal(cents / 100);

// Amounts are the same integer fen used by the bill. Do not derive totals from display strings.
export function amountInWords(cents) {
  if (cents == null) return "";
  if (!Number.isSafeInteger(cents) || cents < 0) throw RangeError("无效的分值");
  const digits = "零壹贰叁肆伍陆柒捌玖";
  const whole = Math.floor(cents / 100);
  let text = "",
    gap = false;
  for (let i = 3; i >= 0; i--) {
    const block = Math.floor(whole / 10000 ** i) % 10000;
    if (!block) {
      if (text) gap = true;
      continue;
    }
    if (text && (gap || block < 1000)) text += "零";
    let group = "";
    gap = false;
    for (let j = 3; j >= 0; j--) {
      const digit = Math.floor(block / 10 ** j) % 10;
      if (!digit) {
        if (group) gap = true;
        continue;
      }
      group += (gap ? "零" : "") + digits[digit] + ["", "拾", "佰", "仟"][j];
      gap = false;
    }
    text += group + ["", "万", "亿", "兆"][i];
    gap = false;
  }
  const jiao = Math.floor(cents / 10) % 10,
    fen = cents % 10;
  return (
    (text || "零") +
    "元" +
    (jiao ? digits[jiao] + "角" : whole && fen ? "零" : "") +
    (fen ? digits[fen] + "分" : "整")
  );
}

const colors = [
  [/深海蓝|深蓝|藏蓝|海军蓝/, "深海蓝", "#092E57"],
  [/银白|银色/, "银白", "#DFE7EE"],
  [/荧光橙|亮橙|橙色/, "亮橙", "#FF692C"],
  [/原木|木色/, "原木", "#BE9368"],
  [/绿植|草地|草坪|绿色|森系/, "叶绿", "#396350"],
  [/黑/, "墨黑", "#121621"],
  [/金色|香槟金/, "香槟金", "#C7A576"],
  [/暖白|奶油|米白/, "米白", "#F4EBDC"],
  [/红色|红金/, "朱红", "#BC3427"],
  [/紫色|光谱/, "紫罗兰", "#7551D7"],
  [/蓝/, "钴蓝", "#185BE3"],
  [/白/, "瓷白", "#EDF1F6"],
];
function palette(p) {
  const style = p.style || p.concept;
  const hits = colors
    .filter(
      ([re, label]) =>
        re.test(style) &&
        !(label === "钴蓝" && /深海蓝|深蓝|藏蓝|海军蓝/.test(style)) &&
        !(label === "瓷白" && /银白|暖白|米白/.test(style)),
    )
    .map(([, label, hex]) => [label, hex]);
  const defaults =
    p.mode === "garden"
      ? [
          ["叶绿", "#396350"],
          ["原木", "#BE9368"],
          ["米白", "#F4EBDC"],
        ]
      : [
          ["墨黑", "#121621"],
          ["钴蓝", "#185BE3"],
          ["瓷白", "#EDF1F6"],
        ];
  return [...new Map([...hits, ...defaults])].slice(0, 3);
}

// The plan is the source of truth even when the designer has dragged a point.
// 模板文案：模型不可用或输出未通过核对时才使用，提案页脚会标“模板文案”。
function templateData(p) {
  const g = plan(p),
    q = bill(p),
    site = p.site || {},
    garden = p.mode === "garden";
  const [a, b] = g.zones;
  const position = (id) => g.zones.find((z) => z.id === id);
  const side = (id) => {
    const z = position(id);
    return z && z.x + z.w / 2 > p.w / 2 ? "右" : "左";
  };
  const service = position("D");
  const tables = g.zones.filter((z) => z.id.startsWith("E")).length;
  const robot = site.robots || 0;
  const route =
    p.brief
      .split(/[。；\n]/)
      .filter(
        (line) => line.includes("机器人") && /通道|入场|登场|中轴/.test(line),
      )
      .at(-1) || "";
  const enters =
    robot > 0 &&
    /通道|中轴/.test(route) &&
    /入场|登场|进入/.test(route) &&
    !/取消|不走|不经|不再|不入场|不登场|侧门|侧通道|禁止/.test(route);
  const vip = Math.min(site.vip || 0, p.n);
  const vipNote = vip
    ? (vip <= g.cols ? "首排" : "前区") + "含 " + vip + " 个嘉宾席。"
    : "";
  const countAtEnd = p.n - (g.rows - 1) * g.cols;
  const seatNote =
    g.rows === 1
      ? "单排 " + p.n + " 席"
      : countAtEnd === g.cols
        ? g.rows + " 排，每排 " + g.cols + " 席"
        : "前 " +
          (g.rows - 1) +
          " 排各 " +
          g.cols +
          " 席，末排 " +
          countAtEnd +
          " 席";
  const front = clean(g.first - (b.y + b.d)),
    last = clean(front + g.rows - 1);
  const keep = site.keepClear?.length || 0,
    columns = site.columns?.length || 0;
  const owned = q.list.filter((v) => v.supplied);
  const outlay = q.list.filter((v) => !v.supplied);
  const issues = q.missing.length;
  const budget = p.budget ? money(p.budget * 100) : "待确认";
  const balance =
    q.balance == null
      ? ""
      : q.balance < 0
        ? "超出预算 " + cash(-q.balance)
        : "预算结余 " + cash(q.balance);
  const narrative = p.concept
    .replace(/[，,。]?效果图[^。！？\n]{0,24}标注[“「"]?示意[”」"]?。?$/u, "。")
    .replace(/[；;]/g, "。")
    .replace(/^。+/, "")
    .replace(/。{2,}/g, "。");
  const headline = enters
    ? "让机器人沿中轴登场"
    : garden
      ? /树/.test(p.concept + p.brief)
        ? "把对谈带到树下"
        : "围绕舞台布置户外座区"
      : tables
        ? "从舞台延伸到体验区"
        : p.check && p.extra
          ? "签到与散场分区引导"
          : "让视线集中在舞台";
  const arrive = p.check
    ? "来宾在" + side("C") + "侧签到台登记，再由引导员带往座区。"
    : "入口核对来宾信息，引导来宾按座区入场。";
  const exit = tables
    ? "散场后开放" + side("E1") + "侧 " + tables + " 个体验台，按桌分流。"
    : "按排引导来宾分批离场。";
  const ending = service
    ? garden
      ? "来宾可在" + side("D") + "侧换书架交换图书。"
      : "合影区设在" + side("D") + "侧。"
    : "引导员在出口确认通道畅通。";
  const stages = [
    [
      "进场定位",
      "搭建负责人",
      "先放出 " +
        a.w +
        " × " +
        a.d +
        " m 舞台边线，标记 " +
        p.gap +
        " m 中央通道。" +
        (keep ? "圈出 " + keep + " 处留空区。" : "复核出入口位置。"),
      "点位、尺寸与图纸逐项核对",
    ],
    [
      "联调与彩排",
      garden ? "音响师、主持人" : "导播、音响师",
      garden
        ? "在首排和末排试听人声，检查嘉宾座位与背景板之间的空间。"
        : "按 " +
          b.w +
          " ∶ " +
          b.h +
          " 的画幅检查主屏内容，联调灯光和话筒。" +
          (enters ? "空场走一遍入场路线。" : "核对开场画面。"),
      garden ? "确认扩声覆盖与天气预案" : "确认画面无裁切，话筒可用",
    ],
    [
      "迎宾入座",
      "接待负责人",
      arrive + vipNote,
      "核对 " + p.n + " 席，留出中间通道",
    ],
    [
      enters ? "机器人入场" : garden ? "开场对谈" : "主场开幕",
      enters ? "舞台监督、操作员" : "舞台监督、主持人",
      enters
        ? "来宾落座后，" +
          robot +
          " 台机器人沿中央通道依次入场，在舞台前平地演示。"
        : garden
          ? "主持人介绍嘉宾，引导分享者进入对谈区，扩声切换到发言话筒。"
          : "引导员确认来宾落座，导播切换主画面，主持人按彩排顺序开场。",
      enters ? "操作员复核起止点与停机条件" : "舞台监督确认开场信号",
    ],
    [
      tables ? "散场与体验" : "分批离场",
      "引导负责人",
      exit + ending,
      tables ? "确认体验台有人值守" : "确认来宾离场，回收导视",
    ],
    [
      "撤场交接",
      "执行负责人",
      owned.length
        ? "先由客户清点自带物料，再按清单回收租赁设备，记录场地恢复情况。"
        : "清点租赁物料，确认设备撤离，按场地要求恢复现场。",
      "核对交接清单，留存场内记录",
    ],
  ];
  const checks = [
    [
      "场地方",
      "复核可用范围",
      (site.height
        ? "按 " + site.height + " m 净高复测舞台上方空间。"
        : "实测可用净高。") +
        (keep
          ? "现场标出 " + keep + " 处门前留空区，核对边界。"
          : "确认配电位置和进撤场时间。"),
    ],
    [
      "设计与制作",
      "确认画面与尺寸",
      "核准 " +
        b.w +
        " × " +
        b.h +
        " m " +
        b.label +
        "的画面比例，" +
        (garden ? "确认喷印材质及固定方式。" : "确认屏体分辨率和播放文件。"),
    ],
    [
      "现场执行",
      robot ? "核对自带设备" : "确认来宾动线",
      robot
        ? "客户确认 " +
          robot +
          " 台机器人规格" +
          (tables ? "及 " + tables + " 个体验台的高度、材质" : "") +
          "，与执行方完成试运行。"
        : arrive + (garden ? "落实雨天转场条件。" : "复核场内动线。"),
    ],
    [
      "项目双方",
      issues ? "补齐报价依据" : "确认费用范围",
      issues
        ? "还需取得 " +
          issues +
          " 项单价。补齐后核对税率、合计与预算，再确认采购范围。"
        : (balance ? balance + "。" : "") +
          "逐项确认用量、单价、税率及另计费用。",
    ],
  ];
  // 交给模型撰写提案文字的“项目事实”。数字全部来自方案计算，模型只能引用这些数字。
  const facts = {
    项目: p.name,
    类型: garden ? "户外活动" : "室内活动",
    客户需求: (p.brief || "").slice(-600),
    设计说明: p.concept || "",
    视觉方向: p.style || "",
    场地: { 净宽米: p.w, 进深米: p.d, 净高米: site.height || "需现场确认", 立柱: columns, 门前留空区: keep },
    来宾人数: p.n,
    座位: seatNote,
    嘉宾席: vip,
    舞台: { 宽米: a.w, 深米: a.d },
    [b.label]: { 宽米: b.w, 高米: b.h },
    中央通道宽米: p.gap,
    签到台: p.check ? side("C") + "侧" : "无",
    [garden ? "换书架" : "合影墙"]: service ? side("D") + "侧" : "无",
    体验台: tables || "无",
    机器人: robot ? robot + " 台" + (enters ? "，沿中央通道入场" : "") : "无",
    预算: budget,
    预算情况: balance || "待确认",
    待补单价: issues,
    客户自带物料: owned.map((v) => v.name),
    租赁与制作物料: outlay.map((v) => v.name),
  };
  return {
    facts,
    p,
    g,
    q,
    site,
    garden,
    a,
    b,
    seatNote,
    front,
    last,
    vip,
    vipNote,
    keep,
    columns,
    owned,
    outlay,
    issues,
    budget,
    balance,
    headline,
    stages,
    checks,
    arrive,
    exit,
    ending,
    enters,
    robot,
    tables,
    narrative,
    colors: palette(p),
  };
}

export function proposalFacts(p) {
  return templateData(p).facts;
}
// 项目文件可能来自别处：结构不对的文字一律不用。
const str = (v, max) => typeof v === "string" && v.length <= max;
const rows = (v, n, limits) =>
  Array.isArray(v) && v.length === n &&
  v.every((r) => Array.isArray(r) && r.length === limits.length && r.every((x, i) => str(x, limits[i]) && x));
export function validText(t) {
  return (
    !!t && typeof t === "object" &&
    str(t.headline, 16) && str(t.arrive, 60) && str(t.exit, 60) && str(t.ending ?? "", 40) &&
    Array.isArray(t.colors) && t.colors.length === 3 &&
    t.colors.every((c) => Array.isArray(c) && str(c[0], 4) && /^#[0-9A-F]{6}$/i.test(c[1])) &&
    rows(t.stages, 6, [8, 12, 90, 30]) && rows(t.checks, 4, [8, 10, 90])
  );
}
// 项目事实没变时使用模型撰写的文字；否则（或从未撰写过）用模板，并标明来源。
export function proposalData(p) {
  const d = templateData(p);
  const t = p.proposalText;
  if (t && validText(t.data) && typeof t.model === "string" && t.key === JSON.stringify(d.facts)) {
    const { headline, colors, arrive, exit, ending, stages, checks } = t.data;
    return { ...d, headline, colors, arrive, exit, ending: ending || "", stages, checks, source: { kind: "model", model: t.model.slice(0, 40) } };
  }
  return { ...d, source: { kind: "template" } };
}
