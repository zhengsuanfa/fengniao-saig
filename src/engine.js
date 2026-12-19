import { siteZones, siteConflict } from "./site.js";
import { codeOf, pointOf } from "./codes.js";
import { printItems } from "./printItems.js";
export const rounded = (n) => Math.round(n * 100) / 100;
export const fmt = (n) =>
  n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
export const money = (c) => c == null ? "待询价" : "¥" + fmt(c / 100);
export const clean = (n) => +n.toFixed(2);
export const initial = (key = "A") => {
  const b = key === "B";
  return {
    key,
    mode: b ? "garden" : "hall",
    name: b
      ? "树下见 · 草坪读书会"
      : key === "A"
        ? "PRISM · 新品发布会"
        : "新场地活动",
    brief: b
      ? "48 人的户外读书会，预算 3 万。想在大树下对谈，用原木和绿植，留一个图书交换区。"
      : key === "A"
        ? "明天要看方案。新品发布会，120 人，预算 10 万。想要五彩斑斓的黑，现场要有签到区和合影区。"
        : "",
    concept: b
      ? "舞台设在树冠前，书页形背景靠右，给两位分享者留出树下对谈的空间。原木座椅分列两侧，中间保留一条草地通道。"
      : "哑光黑台面衬托流动的光谱丝带，让产品成为全场焦点。来宾沿中间通道入座，灯光聚焦舞台，两侧保持低亮度。",
    w: b ? 14 : 20,
    d: b ? 12 : 16,
    n: b ? 48 : 120,
    budget: b ? 30000 : 100000,
    sw: b ? 6 : 12,
    sd: b ? 2 : 4,
    bw: b ? 3 : 10,
    bh: b ? 2.4 : 4,
    gap: b ? 1.8 : 2,
    check: true,
    extra: true,
    flip: false,
    discount: false,
    prices: {},
    photo: "",
    base: "",
    custom: "",
    linked: "",
    angle: 0,
    scale: 100,
    dy: 0,
    dx: 0,
    col: b ? 12 : 20,
    notes: b
      ? "场租、餐饮、雨棚与备用场地另计。"
      : "场租、餐饮、拍摄与场馆加时另计。",
    style: b ? "原木与绿植" : "五彩斑斓的黑",
  };
};
export const signature = (p) =>
  JSON.stringify([
    p.mode,
    p.w,
    p.d,
    p.n,
    p.sw,
    p.sd,
    p.bw,
    p.bh,
    p.gap,
    p.col,
    p.check,
    p.extra,
    p.flip,
    p.style,
    p.name,
    ...(p.site ? [p.site] : []),
    ...(p.positions ? [p.positions] : []),
  ]);
export function plan(p) {
  const b = p.mode === "garden",
    { w, d, n, sw, sd, gap, bw, bh, flip } = p;
  const issues = [];
  const by = b ? 1.3 : 1,
    a = w / 2,
    pitch = 0.62,
    rowStep = 1,
    rear = b ? 1.2 : p.extra || p.check ? 3 : 1.4;
  const first = clean(by + sd + 1.6 + (p.positions?.S?.[1] || 0)),
    end = d - rear,
    avail = Math.max(
      0,
      1 + Math.floor((end - first - 0.3) * 100 + 0.001) / 100,
    );
  const maxRows = Math.max(0, Math.floor(avail)),
    maxCols =
      2 * Math.max(0, Math.floor(((w - gap) / 2 - 1.1 + 0.00001) / pitch));
  const cols = Math.min(maxCols, p.col),
    capacity = cols * maxRows,
    rows = cols ? Math.ceil(n / cols) : 0;
  const chairs = [];
  for (let i = 0; i < Math.min(n, capacity); i++) {
    const row = Math.floor(i / cols),
      m = i % cols,
      sign = m % 2 ? -1 : 1;
    chairs.push([
      clean(a + sign * (gap / 2 + pitch * (0.5 + Math.floor(m / 2)))),
      clean(first + row * rowStep),
    ]);
  }
  const zones = [];
  function zone(id, label, x, y, width, depth, h) {
    const [dx, dy] = p.positions?.[id] || [0, 0];
    const [ax, ay] = id === "B" ? p.positions?.A || [0, 0] : [0, 0];
    zones.push({
      id,
      label,
      x: clean(x + dx + ax),
      y: clean(y + dy + ay),
      w: width,
      d: depth,
      h,
    });
  }
  zone("A", "主舞台", a - sw / 2, by, sw, sd, b ? 0.2 : 0.6);
  zone(
    "B",
    b ? "书页背景" : "LED 主屏",
    b ? a + sw / 2 - bw : a - bw / 2,
    by,
    bw,
    0.3,
    bh,
  );
  const lside = flip ? 1 : -1;
  const place = (id, title, side, width, dep, h) =>
    zone(
      id,
      title,
      side < 0
        ? b
          ? a - sw / 2 - 0.6 - width
          : 1.1
        : b
          ? a + sw / 2 + 0.6
          : w - 1.1 - width,
      b ? by + sd - dep : d - 1.1 - dep,
      width,
      dep,
      h,
    );
  if (p.check) place("C", "签到台", lside, b ? 1.8 : 3, b ? 0.65 : 0.75, 1);
  if (p.extra)
    place(
      "D",
      b ? "换书架" : "合影墙",
      -lside,
      b ? 1.6 : 4,
      b ? 0.5 : 0.6,
      b ? 1.3 : 2.5,
    );
  siteZones(p, zone, issues);
  if (p.site) {
    const issue = siteConflict(p, zones, chairs);
    if (issue) issues.push(issue);
  }
  if (p.positions || p.site) {
    const conflict = collision(zones, chairs, p);
    if (conflict) issues.push(conflict);
  }
  if (bw > sw || (b && bw > sw - 2.5))
    issues.push(b ? "书页板旁需留出 2.5 m 对谈区。" : "主屏宽度超过舞台。");
  if (sw > w - 2) issues.push("舞台两侧预留不足，请缩短台宽。");
  if (n > capacity)
    issues.push(
      "当前排法最多放 " +
        capacity +
        " 席，还差 " +
        (n - capacity) +
        " 席。请调整每排上限、舞台或人数。",
    );
  if (
    zones.some(
      (z) =>
        z.x < 0 || z.y < 0 || z.x + z.w > w + 0.001 || z.y + z.d > d + 0.001,
    )
  )
    issues.push("设施超出场地边界。");
  if (
    !b &&
    zones.slice(2).some((z) => z.x < a + gap / 2 && z.x + z.w > a - gap / 2)
  )
    issues.push("入口物料与主通道重叠。");
  if (p.key === "C" && !p.photo) issues.push("请先导入场地照片。");
  if (p.key === "C" && !p.base)
    issues.push("请先导入平面图，并填写净宽与进深。");
  return { zones, issues, chairs, rows, cols, capacity, by, first, maxCols };
}
// Rates are percentages with four decimal places. Calculate once on the sum
// of rounded line amounts, in fen. A blank rate never means a zero rate.
export function quoteAmounts(subtotal, kind, rate) {
  const valid = /^\d{1,16}(?:\.\d{1,4})?$/.test(String(rate).trim()) && Number(rate) <= 100;
  const included = kind === "gross";
  if (!valid || subtotal == null) {
    return { net: included ? null : subtotal, tax: null, total: included && !String(rate).trim() ? subtotal : null };
  }
  const scale = 1000000n;
  const pct = BigInt(Math.round(Number(rate) * 10000));
  const sum = BigInt(subtotal);
  const divisor = included ? scale + pct : scale;
  const net = included ? (sum * scale + divisor / 2n) / divisor : sum;
  const tax = included ? sum - net : (sum * pct + scale / 2n) / scale;
  return { net: Number(net), tax: Number(tax), total: Number(net + tax) };
}

// 示例价格表：赛题要求“价格表自己拟一份示例，系统里能改”。正式项目默认套用，
// 单价可在「报价与复核」逐项改；未选价格表的旧项目仍保留“待询价”。
export const PRICE_BOOK = "蜂鸟示例价格表（2026 版）";
export const usesBook = (p) => p.key !== "C" || p.priceBook === "sample";
export function bill(p) {
  const { sw, sd, bw, bh, n, prices } = p,
    b = p.mode === "garden",
    list = [],
    book = usesBook(p);
  const add = (id, name, spec, mat, qty, unit, base, service = false) => {
    const adjustable = p.key==="C" && ["lights","drape","pa","staff","trans"].includes(id);
    const q = rounded(adjustable ? p.overrides?.[id] ?? qty : qty),
      supplied = id === "robots" || id === "tables",
      price = supplied ? 0 : prices[id] ?? (book ? base : null),
      cents = price == null ? null : Math.round(price * 100);
    list.push({
      id,
      code: codeOf(id),
      point: pointOf(codeOf(id)),
      name,
      spec,
      mat,
      q,
      unit,
      price: cents == null ? null : cents / 100,
      supplied,
      adjustable,
      suggested:adjustable && p.overrides?.[id]==null,
      base: book ? base : price,
      service,
      cost: cents == null ? null : Math.round((Math.round(q * 100) * cents) / 100),
    });
  };
  add(
    "design",
    "策划与设计",
    "流程、主视觉与空间方案",
    "创意服务",
    1,
    "项",
    b ? 5800 : 12800,
    true,
  );
  add(
    "deck",
    "A · 舞台台体",
    sw + " × " + sd + " × " + (b ? "0.2" : "0.6") + " m",
    b ? "钢架、原木饰面" : "钢架、黑毯含台阶",
    sw * sd,
    "㎡",
    b ? 220 : 200,
  );
  add(
    "back",
    b ? "B · 书页背景" : "B · LED 主屏",
    bw + " × " + bh + " m",
    b ? "木框、喷印布" : "P2.6 租赁屏",
    bw * bh,
    "㎡",
    b ? 500 : 600,
  );
  if (b) {
    add("arm", "A · 嘉宾椅", "0.7 × 0.7 × 0.8 m", "木架、棉麻", 2, "把", 350);
    add("tea", "A · 茶几", "Φ 0.6 × 0.5 m", "原木", 1, "张", 200);
    add("floral", "A · 花草组", "1.2 × 0.5 m", "时令花草", 2, "组", 650);
    add("pa", "便携扩声", "10 英寸，含双麦", "有源音箱", 1, "套", 2200);
  } else {
    add(
      "lights",
      "A · 舞台灯组",
      "200 W / 组",
      "LED 灯，含架体",
      12,
      "组",
      800,
    );
    add("drape", "A · 侧幕", "1 × " + bh + " m", "黑色幕布", 2, "幅", 900);
    add(
      "pa",
      "主扩音响",
      "12 英寸，含调音台",
      "有源音箱，含双麦",
      2,
      "组",
      3300,
    );
  }
  add(
    "chair",
    "观众椅",
    "0.5 × 0.5 × 0.8 m",
    b ? "原木折叠椅" : "黑色软包椅",
    n,
    "把",
    b ? 35 : 50,
  );
  if (p.check)
    add(
      "reg",
      "C · 签到台",
      b ? "1.8 × 0.65 × 1 m" : "3 × 0.75 × 1 m",
      b ? "原木饰面" : "木作、黑色烤漆",
      1,
      "座",
      b ? 1600 : 2400,
    );
  if (p.extra)
    add(
      "side",
      b ? "D · 换书架" : "D · 合影墙",
      b ? "1.6 × 0.5 × 1.3 m" : "4 × 0.6 × 2.5 m",
      b ? "木作层板" : "铝架、喷绘画面",
      1,
      "座",
      b ? 1200 : 6000,
    );
  // 印刷物料：导视、证件、桌牌与海报，逐件尺寸见印刷出件（#29），编号 G-02-P*。
  const prints = printItems(p).filter((x) => x.parent === "G-02");
  add(
    "print",
    "印刷物料",
    "导视、证件与海报 " + prints.length + " 款，见印刷清单",
    "写真、PVC 板与纸品",
    1,
    "套",
    b ? 1200 : 2400,
  );
  add(
    "staff",
    "搭撤与现场执行",
    "含进场、彩排与撤场",
    "执行服务",
    b ? 4 : 8,
    "人日",
    b ? 1000 : 1500,
    true,
  );
  add(
    "trans",
    "物料运输",
    "市内送达与回收",
    "运输服务",
    2,
    "车次",
    b ? 1000 : 3000,
    true,
  );
  if(p.site?.robots) add("robots","机器人 · 客户自带","平地演示，不计租金","规格待确认",p.site.robots,"台",0);
  const t = p.site?.tables;
  if(t) add("tables","E · 体验台（客户自带）",t.w+" × "+t.d+" m，不计租金","材质及高度待确认",t.count,"个",0);
  const missing=list.filter(l=>l.price==null);
  const subtotal = missing.length ? null : list.reduce((s, l) => s + l.cost, 0);
  const saved = p.quotation?.data;
  const kind = saved?.kind === "net" ? "net" : "gross";
  const legacyGross = kind === "gross" && saved?.agreed === "0" && saved.rate === "0";
  const rate = !legacyGross && typeof saved?.rate === "string"
    ? saved.rate : book ? "6" : "";
  const { net, tax, total } = quoteAmounts(subtotal, kind, rate);
  return {
    list, kind, rate, subtotal, net, tax, total,
    missing,
    balance: p.budget && total!=null ? Math.round(p.budget * 100) - total : null,
    goods: list.filter((x) => !x.service),
  };
}
export const bounds = {
  w: [8, 60, 0.1],
  d: [8, 60, 0.1],
  sw: [3, 30, 0.1],
  sd: [1, 12, 0.1],
  bw: [1, 30, 0.1],
  bh: [1, 10, 0.1],
  n: [1, 800, 1],
  col: [2, 60, 2],
  gap: [1, 5, 0.1],
  budget: [0, 99999999, 1],
  scale: [40, 160, 1],
  dy: [-35, 35, 1],
  dx: [-35, 35, 1],
};
export function checkVal(key, num) {
  const [min, max, step] = bounds[key];
  return (
    Number.isFinite(num) &&
    num >= min &&
    num <= max &&
    Math.abs(num / step - Math.round(num / step)) < 0.00001
  );
}
export function interpret(input, p) {
  const s = input
      .replace(/[,，](?=\d{3}\b)/g, "")
      .replaceAll("，", " ")
      .trim(),
    edits = {},
    seen = [];
  function set(k, n, t) {
    if (!checkVal(k, n))
      throw Error(
        t + "超出范围，支持 " + bounds[k][0] + " 至 " + bounds[k][1] + "。",
      );
    edits[k] = n;
    seen.push(t + " " + n);
  }
  let m = s
    .replace(/每排[^0-9]{0,4}\d+\s*(?:人|位|席)?/g, "")
    .match(/(\d+)\s*(?:人(?!民)|位|席)/);
  if (m) set("n", +m[1], "人数");
  m = s.match(
    /(?:预算|控制在|不超过|总价|限额)[^0-9]{0,8}(\d+(?:\.\d+)?)\s*(万|[wW]|千|元)?/,
  );
  if (m)
    set(
      "budget",
      Math.round(
        +m[1] * (/万|[wW]/.test(m[2]) ? 10000 : m[2] === "千" ? 1000 : 1),
      ),
      "预算",
    );
  for (const [name, x, y, label] of [
    ["舞台|台面", "sw", "sd", "舞台"],
    ["主屏|屏幕|LED|背景板", "bw", "bh", "背景"],
    ["场地|展厅|草坪", "w", "d", "场地"],
  ]) {
    const r = new RegExp(
      "(?:" +
        name +
        ")[宽度尺寸为改成长调至到约是 ：:]{0,7}([0-9.]+) *[米m]? *(?:[×Xx*乘] *([0-9.]+)|(?=[米m]|$))",
      "i",
    );
    m = s.match(r);
    if (m) {
      set(x, +m[1], label + "宽");
      if (m[2]) set(y, +m[2], label + (x === "bw" ? "高" : "深"));
    }
  }
  m = s.match(/每排[^0-9]{0,4}(\d+)/);
  if (m) set("col", +m[1], "每排上限");
  m = s.match(/通道[^0-9]{0,5}([\d.]+)\s*[m米]/);
  if (m) set("gap", +m[1], "通道宽");
  for (const [k, re, title] of [
    ["check", "签到", "签到台"],
    [
      "extra",
      "合影|拍照|换书|图书交换",
      p.mode === "garden" ? "换书架" : "合影墙",
    ],
  ]) {
    // 同一分句内“动词 + 若干并列项 + 关键词”都算，如“要签到台和合影墙”；
    // 否定词放在前面优先匹配，避免“不需要”被当成“需要”。
    const verbs = "不需要|无需|不用|取消|去掉|不要|保留|增加|恢复|加上|需要|要有|留一个|留一|开启|设置|安排|要";
    // 用原文匹配：前面已把中文逗号换成空格，会丢掉分句边界。
    const raw = String(input);
    if (new RegExp(verbs).test(raw) && new RegExp(re).test(raw)) {
      const ops = [
        ...raw.matchAll(
          new RegExp(
            // 间隔里不许再出现动词，取离关键词最近的那个：“要求取消合影墙”按“取消”算。
            "(" + verbs + ")(?:(?!" + verbs + ")[^，。,；;！!？?\\n]){0,10}?(?:" + re + ")",
            "g",
          ),
        ),
      ];
      if (ops.length) {
        edits[k] = !/^(不需要|无需|不用|取消|去掉|不要)$/.test(ops.at(-1)[1]);
        seen.push((edits[k] ? "保留" : "取消") + title);
      }
    }
  }
  if (/对调|互换|交换位置/.test(s)) {
    edits.flip = !p.flip;
    seen.push("两侧点位已对调");
  }
  if (/五彩斑斓的黑/.test(s)) edits.style = "五彩斑斓的黑";
  if (/原木与绿植/.test(s)) edits.style = "原木与绿植";
  return { edits, seen };
}
export function suggest(p) {
  const current = bill(p);
  const options = [];
  if (current.total == null) return options;
  const push = (label, edits) => {
    const newP = { ...p, ...edits },
      newB = bill(newP);
    if (plan(newP).issues.length === 0 && newB.total != null && newB.total < current.total)
      options.push({
        label,
        edits,
        diff: current.total - newB.total,
        total: newB.total,
      });
  };
  if (p.bw >= 3)
    push(p.mode === "garden" ? "背景缩窄 1 m" : "主屏缩窄 2 m", {
      bw: clean(p.bw - (p.mode === "garden" ? 1 : 2)),
    });
  if (p.extra)
    push(p.mode === "garden" ? "取消换书架" : "取消合影墙", { extra: false });
  if (p.sd >= 2.5) push("舞台进深减 1 m", { sd: clean(p.sd - 1) });
  return options.sort((a, b) => {
    const under = (v) => v.total <= p.budget * 100;
    return under(a) !== under(b)
      ? under(a)
        ? -1
        : 1
      : under(a)
        ? a.diff - b.diff
        : b.diff - a.diff;
  });
}
export function story(p) {
  const side = (id) => {
    const z = plan(p).zones.find((v) => v.id === id);
    return z && z.x + z.w / 2 > p.w / 2 ? "右" : "左";
  };
  const b = p.mode === "garden";
  return [
    p.check
      ? "从主入口进入，在" + side("C") + "侧签到。"
      : "来宾从主入口直接入场。",
    "沿 " +
      p.gap +
      " m 中间通道入座，面向" +
      (b ? "树下对谈区。" : "发布舞台。"),
    p.extra
      ? "结束后移步" +
        side("D") +
        "侧" +
        (b ? "挑选、交换图书。" : "合影，再分批离场。")
      : "活动结束后分批离场。",
  ];
}

// Only complete parameter commands may change the project from the quick box.
// The looser brief parser alone would also match questions like “预算 9 万够吗？”.
const quickEdits = [
  /^(?:人数|来宾人数|到场人数)?(?:改为|改成|调整为|设为|调至|为|到|[:：])?\d+(?:人|位|席)$/,
  /^(?:预算|总价|限额)(?:改为|改成|调整为|调至|设为|控制在|不超过|为|[:：])?\d+(?:\.\d+)?(?:万|万元|w|千|元)?$/i,
  /^(?:舞台|台面|主屏|屏幕|LED|背景板|场地|展厅|草坪)(?:宽度?|尺寸)?(?:改为|改成|调至|为|[:：])?\d+(?:\.\d+)?[米m]?(?:[×x*乘]\d+(?:\.\d+)?[米m]?)?$/i,
  /^每排(?:上限|改为|改成|设为|为)?\d+(?:人|位|席)?$/,
  /^(?:中间)?通道(?:宽度?)?(?:改为|改成|为)?\d+(?:\.\d+)?[米m]$/,
  /^(?:取消|去掉|不要|保留|增加|恢复|加上|需要|要有|留一个|开启)(?:一个)?(?:签到[台区]?|合影[墙区]?|拍照区?|换书[架区]?|图书交换区?)$/,
  /^(?:对调两侧|对调|互换|左右对调|两侧对调|交换位置|五彩斑斓的黑|原木与绿植)$/,
];
export function isQuickEdit(text) {
  const parts = text
    .trim()
    .replace(/[,，](?=\d{3}\b)/g, "")
    .replace(/\s/g, "")
    .replace(/。$/, "")
    .split(/[,，、;；]/);
  return parts.every((part) => quickEdits.some((re) => re.test(part)));
}

function collision(zones, chairs, venue) {
  const [deck, back, ...props] = zones;
  const overlaps = (a, b) =>
    a.x < b.x + b.w - 0.001 &&
    a.x + a.w > b.x + 0.001 &&
    a.y < b.y + b.d - 0.001 &&
    a.y + a.d > b.y + 0.001;
  if (deck.x < 1 - 0.001 || deck.x + deck.w > venue.w - 1 + 0.001)
    return "请给舞台左右各留出 1 米。";
  if (
    back.x < deck.x - 0.001 ||
    back.y < deck.y - 0.001 ||
    back.x + back.w > deck.x + deck.w + 0.001 ||
    back.y + back.d > deck.y + deck.d + 0.001
  )
    return "主背景须位于舞台内。";
  if (
    props.some(
      (z, i) =>
        overlaps(deck, z) || props.slice(i + 1).some((t) => overlaps(z, t)),
    )
  )
    return "设施发生重叠，请重新调整。";
  if (
    chairs.some(
      ([x, y]) =>
        y < 0.25 ||
        y > venue.d - 1.2 ||
        zones.some((z) =>
          overlaps(z, { x: x - 0.25, y: y - 0.25, w: 0.5, d: 0.5 }),
        ),
    )
  )
    return "座位超出可用区域或与设施重叠。";
  return "";
}
