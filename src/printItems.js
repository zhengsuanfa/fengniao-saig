import { codeOf } from "./codes.js";

// 印刷件随方案生成（#26 → #29）。文件编号 = 所属物料编号 + "-P" + 序号，
// 与物料清单、报价共用同一套编号：画面类计入所属结构（D-01、C-01、B-01），
// 导视与证件计入 G-02「印刷物料」。尺寸单位 mm。
const MAX = 5000; // PDF 页面上限 5080 mm，扣除出血与标注边

// 按材质给出最低有效分辨率（PPI）：远看喷绘 40，近看写真与板材 72，纸品 300。
export function minPPI(mat = "") {
  if (/喷绘|喷印/.test(mat)) return 40;
  if (/写真|KT|PVC|背胶|PP|易拉宝|雪弗|亚克力/.test(mat)) return 72;
  return 300;
}

function panels(item) {
  // 超过单页上限的画面按等分分幅（宽、高均可），每幅单独出件，编号追加 -1、-2…
  const nx = Math.ceil(item.w / MAX), ny = Math.ceil(item.h / MAX), n = nx * ny;
  if (n <= 1) return [item];
  const part = (total, k, i) => (i === k - 1 ? total - Math.round(total / k) * (k - 1) : Math.round(total / k));
  const out = [];
  for (let r = 0; r < ny; r++)
    for (let c = 0; c < nx; c++) {
      const i = out.length + 1;
      out.push({
        ...item,
        id: item.id + "-" + i,
        name: item.name + "（第 " + i + "/" + n + " 幅）",
        w: part(item.w, nx, c),
        h: part(item.h, ny, r),
      });
    }
  return out;
}

export function printItems(p) {
  const garden = p.mode === "garden";
  const mm = (m) => Math.round(m * 1000);
  const title = (p.name || "活动").split(/\s*[·|｜]\s*/)[0].slice(0, 8) || "活动";
  const out = [];
  // at：现场安装位置（点位字母，或“入口”）；null 表示不在现场安装（如会前寄送的邀请函），不进验收清单。
  const add = (parent, name, w, h, b, mat, qty = 1, cn = name, en = "", at = parent[0]) => {
    const seq = out.filter((x) => x.parent === parent).length + 1;
    const item = { id: parent + "-P" + seq, parent, name, w, h, b, mat, qty, cn, en, at };
    out.push(...panels(item));
  };
  const G = codeOf("print");
  const desk = p.check ? "C" : "入口"; // 证件、书签随签到台发放；无签到台时在入口发放
  if (garden) {
    add(codeOf("back"), "书页背景画面", mm(p.bw), mm(p.bh), 20, "喷印布 · 木框包边", 1, title, "READING");
    if (p.check) add(codeOf("reg"), "签到台贴面", 1800, 1000, 5, "写真 + 5mm KT 板", 1, "签到处", "CHECK IN");
    if (p.extra) add(codeOf("side"), "换书区顶牌", 1600, 300, 3, "5mm PVC 板", 1, "图书交换", "BOOK SWAP");
    add(G, "入口导视易拉宝", 800, 2000, 5, "写真 PP 背胶", 1, title, "WELCOME", "入口");
    add(G, "草坪指示牌", 400, 600, 3, "5mm PVC 板", 2, "这边走", "THIS WAY", "S");
    add(G, "嘉宾证", 90, 120, 3, "300g 哑粉纸", 4, "嘉宾", "GUEST", desk);
    add(G, "读者书签", 50, 150, 3, "300g 白卡纸", p.n, "书签", "BOOKMARK", desk);
    add(G, "活动邀请函", 105, 148, 3, "270g 美术纸", p.n, "邀请函", "INVITATION", null);
    add(G, "主视觉海报", 600, 900, 5, "写真 PP 纸", 2, title, "POSTER", "入口");
    add(G, "座位贴", 100, 100, 3, "哑面不干胶", p.n, "座位", "SEAT", "S");
  } else {
    // 合影墙 4 × 0.6 × 2.5 m（见 engine.js），画面取正面 4 × 2.5 m。
    if (p.extra) add(codeOf("side"), "合影墙画面", 4000, 2500, 20, "喷绘布 · 铝架包边", 1, title, "PHOTO WALL");
    if (p.check) add(codeOf("reg"), "签到台前挡画面", 3000, 1000, 5, "写真 + 5mm KT 板", 1, "签到处", "CHECK IN");
    add(G, "入口导视易拉宝", 800, 2000, 5, "写真 PP 背胶", 1, title, "WELCOME", "入口");
    add(G, "通道指示牌", 400, 600, 3, "5mm PVC 板", 2, "入座", "SEATING", "S");
    if (p.check) add(G, "签到桌牌", 210, 100, 3, "350g 白卡纸", 2, "签到处", "CHECK IN", "C");
    add(G, "嘉宾证", 90, 120, 3, "300g 哑粉纸", Math.min(p.n, 20), "嘉宾", "GUEST", desk);
    add(G, "工作证", 90, 120, 3, "300g 铜版纸", 12, "执行", "CREW", desk);
    add(G, "邀请函", 105, 148, 3, "270g 美术纸", p.n, "邀请函", "INVITATION", null);
    add(G, "主视觉海报", 600, 900, 5, "写真 PP 纸", 2, title, "KEY VISUAL", "入口");
    add(G, "座位号贴", 100, 100, 3, "哑面不干胶", p.n, "座位", "SEAT", "S");
  }
  return out;
}
