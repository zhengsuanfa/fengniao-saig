import { sceneViews } from "./pointViews.js";
import { plan, signature } from "./engine.js";

// Scope inspections to the project geometry and the selected reference image.
// Only the approved visual and inspection list are carried across.
export function inspectionSeed(project, image = "", options = {}) {
  const layout = plan(project);
  const { zones, rows } = layout;
  const ref = /^data:image\/(png|jpeg|webp);base64,/.test(image) ? image : "";
  const views = ref ? sceneViews(project, layout, options) : {};
  const individual =
    options.demo === "A" && views.A && project.key === "A"
      ? options.individual
      : null;
  const points = zones.map((z) => ({
    id: z.id,
    name: z.label,
    task:
      "宽 " +
      z.w +
      " m · 深 " +
      z.d +
      (z.h == null ? " m · 高度待核" : " m · 高 " + z.h + " m") +
      " · 坐标 " +
      z.x +
      ", " +
      z.y +
      " m",
    region: views[z.id] || null,
    ref: individual?.[z.id] || "",
    footprint: [z.x, z.y, z.w, z.d],
  }));
  const seatX = layout.chairs.map(([x]) => x);
  const seatY = layout.chairs.map(([, y]) => y);
  points.push({
    id: "S",
    name: "观众席",
    task:
      "计划 " +
      project.n +
      " 席 · " +
      rows +
      " 排 · 中通道 " +
      project.gap +
      " m",
    region: views.S || null,
    footprint: seatX.length
      ? [
          Math.min(...seatX) - 0.25,
          Math.min(...seatY) - 0.25,
          Math.max(...seatX) - Math.min(...seatX) + 0.5,
          Math.max(...seatY) - Math.min(...seatY) + 0.5,
        ]
      : null,
    seats: layout.chairs,
  });
  if (project.site?.robots)
    points.push({
      id: "R",
      name: "机器人",
      task: project.site.robots + " 台 · 客户自带，核对平地演示通道",
    });
  let hash = 2166136261;
  for (const chunk of [
    project.key,
    project.uid || project.name,
    signature(project),
    ref,
  ]) {
    for (let i = 0; i < chunk.length; i++)
      hash = Math.imul(hash ^ chunk.charCodeAt(i), 16777619);
  }
  return {
    key: String(hash >>> 0),
    name: project.name,
    sample: ["A", "B"].includes(project.key),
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
