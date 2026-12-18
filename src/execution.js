import { plan, signature } from "./engine.js";

// Scope inspections to the project geometry and the selected reference image.
// Only the approved visual and inspection list are carried across.
export function inspectionSeed(project, image = "") {
  const { zones, rows } = plan(project);
  const anchors=project.site?.camera;
  // A normalized inspection region includes only the projected screen or chair rows.
  // Do not forward the venue photo, floor plan or budget to the check-in workspace.
  function inspectRegion(seats=false){
    if(!anchors || !project.calibration)return null;
    const [left,right,bottom,top]=anchors.map(x=>x/1000);
    const sy=(bottom-top)/(project.site.height || Math.max(project.bh*1.6,4));
    const screen=zones[1], deck=zones[0];
    const zoom=y=>1/(1-y/(project.d*1.035));
    const edge=(x,y)=>(left+right)/2+(right-left)*(x/project.w-.5)*zoom(y);
    const floor=(y,z)=>bottom+sy*((1.62-z)*zoom(y)-1.62);
    if(seats){
      const last=plan(project).first+rows-1;
      return [.08,floor(plan(project).first,.8),.92,floor(last,0)].map(n=>Math.max(0,Math.min(1,n)));
    }
    const y=screen.y+screen.d;
    return [edge(screen.x,y),floor(y,deck.h+screen.h),edge(screen.x+screen.w,y),floor(y,deck.h)].map(n=>Math.max(0,Math.min(1,n)));
  }
  const points = zones.map((z) => ({
    id: z.id,
    name: z.label,
    task:
      "宽 " +
      z.w +
      " m · 深 " +
      z.d +
      (z.h == null ? " m · 高度待核" : " m · 高 "+z.h+" m") +
      " · 坐标 " +
      z.x +
      ", " +
      z.y +
      " m",
    region: ["A","B"].includes(z.id) ? inspectRegion() : null,
    useRef: z.id === "A" || z.id === "B",
  }));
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
    region: inspectRegion(true),
    useRef: true,
  });
  if(project.site?.robots) points.push({id:"R",name:"机器人",task:project.site.robots+" 台 · 客户自带，核对平地演示通道"});
  const ref = /^data:image\/(png|jpeg|webp);base64,/.test(image) ? image : "";
  let hash = 2166136261;
  for (const chunk of [project.key, project.uid || project.name, signature(project), ref]) {
    for (let i = 0; i < chunk.length; i++)
      hash = Math.imul(hash ^ chunk.charCodeAt(i), 16777619);
  }
  return {
    key: String(hash >>> 0),
    name: project.name,
    sample: ["A", "B"].includes(project.key),
    points,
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
