import { sceneViews } from "./pointViews.js";
import { bill, plan, signature } from "./engine.js";
import { printItems } from "./printItems.js";

// 验收点位与物料清单、报价、印刷件共用同一套编号（#26 → #28）：
// 每条现场物料一个点位，现场安装的印刷件各一个点位，另加不计价的安全与收尾检查。
// 只传方案几何、规格与已批准的示意图，不传原照、需求或报价。
const AREA = "ABCDESGRQ";
const SAFETY = [
  ["Q-01", "通道与安全出口", (p) => "中通道净宽 ≥ " + p.gap + " m，安全出口与消防通道无遮挡，指示灯可见", "S"],
  ["Q-02", "线缆与电源", () => "线缆走线槽或压线板，配电箱有专人看管，无裸露接头", null],
  ["Q-03", "舞台安全", () => "台口与台阶贴警示条，台阶稳固，台面无晃动、无尖角", "A"],
  ["Q-04", "清场与收尾", () => "包装与余料清出，地面无钉子、扎带等尖锐物，灭火器可见", null],
];
export function inspectionPoints(project, layout = plan(project)) {
  const zones = Object.fromEntries(layout.zones.map((z) => [z.id, z]));
  const seats = layout.chairs;
  const seatX = seats.map(([x]) => x), seatY = seats.map(([, y]) => y);
  const S = seats.length
    ? { x: +(Math.min(...seatX) - 0.25).toFixed(2), y: +(Math.min(...seatY) - 0.25).toFixed(2),
        w: +(Math.max(...seatX) - Math.min(...seatX) + 0.5).toFixed(2), d: +(Math.max(...seatY) - Math.min(...seatY) + 0.5).toFixed(2) }
    : null;
  const at = (zone) => (zone === "S" ? S : zones[zone] || null);
  const where = (zone) => {
    const z = at(zone);
    return z ? " · 位置 " + z.x + ", " + z.y + " m" : zone === "入口" ? " · 位置 入口" : "";
  };
  const points = [];
  const push = (id, name, task, zone) =>
    points.push({ id, name, task: task + where(zone), zone: at(zone) ? zone : null });
  const lines = bill(project).list.filter((v) => v.code[0] !== "F" && v.code !== "G-02");
  for (const v of lines) {
    const name = v.name.replace(/^[A-Z][0-9]* · /, "").replace(/（客户自带）$/, "");
    const own = v.supplied ? " · 客户自带" : "";
    if (v.code === "E-01") {
      const tables = layout.zones.filter((z) => /^E\d+$/.test(z.id));
      tables.forEach((z, i) => push(v.code + "-" + (i + 1), name + " " + (i + 1), z.w + " × " + z.d + " m · " + v.mat + own, z.id));
      // 体验台位置未能落到平面图上时，仍留一个不带位置的点位，避免清单里有、验收里漏。
      if (!tables.length) push(v.code, name, v.spec + " · " + v.mat + " · " + v.q + " " + v.unit + own + " · 位置待核", null);
      continue;
    }
    if (v.code === "S-01") {
      push(v.code, name, "计划 " + project.n + " 席 · " + layout.rows + " 排 · 中通道 " + project.gap + " m · " + v.spec, "S");
      continue;
    }
    // 音响架在舞台两侧；机器人按通道演示，无固定位置。
    const zone = v.code[0] === "G" ? "A" : v.code[0] === "R" ? null : v.code[0];
    push(v.code, name, v.spec + " · " + v.mat + " · " + v.q + " " + v.unit + own, zone);
  }
  for (const x of printItems(project).filter((x) => x.at))
    push(x.id, x.name, x.w + " × " + x.h + " mm · " + x.mat + " · " + x.qty + " 件 · 计入 " + x.parent, x.at);
  for (const [id, name, task, zone] of SAFETY) push(id, name, task(project), zone);
  const rank = (id) => AREA.indexOf(id[0]);
  return points
    .sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id, "en"))
    .map((v) => ({ ...v, footprint: v.zone ? [at(v.zone).x, at(v.zone).y, at(v.zone).w, at(v.zone).d] : null }));
}

const fnv = (chunks) => {
  let hash = 2166136261;
  for (const chunk of chunks)
    for (let i = 0; i < chunk.length; i++) hash = Math.imul(hash ^ chunk.charCodeAt(i), 16777619);
  return String(hash >>> 0);
};

// 同一项目在验收、印刷与总览中共用的存储键：示例为 demo-A/B，正式项目按 uid。
export const projectKey = (project) =>
  project.key === "C" ? "p" + fnv([project.uid || project.name || ""]) : "demo-" + project.key;
// 现场验收工具在 IndexedDB 中的记录键（与 inspection28.html 的 dbKey 一致）。
export const inspectionStore = (project) =>
  (["A", "B"].includes(project.key) ? "demo-" : "site-") + projectKey(project);

// Scope inspections to the project geometry and the selected reference image.
// Only the approved visual and inspection list are carried across.
export function inspectionSeed(project, image = "", options = {}) {
  const layout = plan(project);
  const ref = /^data:image\/(png|jpeg|webp);base64,/.test(image) ? image : "";
  const views = ref ? sceneViews(project, layout, options) : {};
  const individual =
    options.demo === "A" && views.A && project.key === "A"
      ? options.individual
      : null;
  const points = inspectionPoints(project, layout).map((v) => {
    // 同一区域的点位共用该区域的示意画面（例如 A-01 台体、A-02 灯组都对照主舞台）。
    const zone = v.zone && /^E\d+$/.test(v.zone) ? v.zone : v.zone?.[0];
    const point = { id: v.id, name: v.name, task: v.task, region: (zone && views[zone]) || null, ref: (zone && individual?.[zone]) || "", footprint: v.footprint };
    if (v.id === "S-01") point.seats = layout.chairs;
    return point;
  });
  return {
    // 打卡记录按项目保存：同一项目改布局、改人数不会丢记录，由工具按编号同步点位。
    key: projectKey(project),
    // 点位要求（含数量）也进签名：只改了数量时工具同样会同步点位、把已打卡的转为待复核。
    layout: fnv([signature(project), ref, points.map((v) => v.id + "|" + v.name + "|" + v.task).join("\n")]),
    name: project.name,
    sample: ["A", "B"].includes(project.key),
    // 示例照片只给两个模拟项目（示例场地原照与效果图，均为内置素材），正式项目为空。
    samples: ["A", "B"].includes(project.key) && Array.isArray(options.samples) ? options.samples : [],
    points,
    floor: [project.w, project.d],
    ref,
  };
}

export function localTool(source, data) {
  const marker = '<script id="seed" type="application/json">null</script>';
  if (!source.includes(marker)) throw Error("离线工具缺少数据入口");
  const seed = JSON.stringify(data ?? null).replaceAll("<", "\\u003c");
  return source.replace(
    marker,
    () => '<script id="seed" type="application/json">' + seed + "</script>",
  );
}
