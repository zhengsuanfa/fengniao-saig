// Floor coordinates are in metres from the plan's upper-left corner.
// Camera anchors use a separate 0..1000 image coordinate system.
const finite = (n, max=60) => Number.isFinite(n) && n >= 0 && n <= max;
const matrix = (a, length) => Array.isArray(a) ? a.slice(0,48).filter(row =>
  Array.isArray(row) && row.length === length && row.every(n=>finite(n)) && row.slice(2).every(n=>n>0)) : [];
export function siteFacts(data) {
  const site = {};
  if (finite(data?.height, 40) && data.height >= 2) site.height = data.height;
  if (finite(data?.entry, 30) && data.entry) site.entry = data.entry;
  const cam = data?.camera;
  if (Array.isArray(cam) && cam.length === 4 && cam.every(n=>finite(n,1000)) &&
      cam[1]-cam[0]>=100 && cam[2]-cam[3]>=45 && cam[2]>=220 && cam[2]<960) site.camera=cam;
  for(const [k,n] of [['columns',3],['keepClear',4]]){
    const list=matrix(data?.[k],n);
    if(list.length) site[k]=list;
  }
  return site;
}
function count(s) {
  const n=Number(s)||'零一二三四五六七八九十'.indexOf(s);
  return s==='两'?2:n>0&&n<=60?n:0;
}
export function specifications(brief, facts={}) {
  const txt=brief.normalize('NFKC').replace(/\s+/g,'');
  const s=siteFacts(facts);
  const height=txt.match(/净高(?:约|为)?([\d.]+)(?:米|m)/);
  if(height&&finite(+height[1],40)&&+height[1]>=2)s.height=+height[1];
  const vip=txt.match(/(?:首排|第一排)(\d+)(?:席|位|座)[^,。]{0,10}(?:嘉宾|贵宾|VIP)/i);
  if(vip)s.vip=+vip[1];
  const owned=txt.split(/[。;；\n]/).filter(line=>/(?:自带|甲方提供|客户提供|自备|我方提供|不计租金)/.test(line)&&!/(?:不自带|非自带)/.test(line)).join(' ');
  const robot=txt.match(/(\d+|[一二两三四五六七八九十])(?:台|个|部)机器人/);
  if(robot&&count(robot[1])&&owned.includes('机器人')) s.robots=count(robot[1]);
  const tables=txt.match(/(\d+|[一二两三四五六七八九十])(?:个|台|张|座)(?:尺寸为?)?([\d.]+)[米m]?[×xX*乘]([\d.]+)[米m]?(?:的)?体验台/);
  if(tables&&owned.includes('体验台')&&count(tables[1])&&[+tables[2],+tables[3]].every(n=>finite(n,10)&&n>0)){
    s.tables={count:count(tables[1]),w:+tables[2],d:+tables[3],side:/西侧[^。,]*体验台/.test(txt)?'west':/东侧[^。,]*体验台/.test(txt)?'east':''};
  }
  return s;
}
export function siteZones(p, zone, issues) {
  const {tables:t,columns=[]}=p.site||{};
  if(!t)return;
  const east=t.side==='east';
  const pair=columns.filter(([x])=>east?x>p.w/2:x<p.w/2).sort((a,b)=>a[1]-b[1]);
  if(!t.side||pair.length!==2){
    issues.push('体验台位置待核，请核对两根定位柱的尺寸标注及东西方位。');return;
  }
  const [u,v]=pair;
  const start=u[1]+u[2]/2,end=v[1]-v[2]/2;
  const gap=(end-start-t.d*t.count)/(t.count+1);
  if(gap<0){issues.push('体验台超出柱间净距。');return;}
  for(let i=0;i<t.count;i++)zone('E'+(i+1),'体验台',(u[0]+v[0]-t.w)/2,start+gap+i*(gap+t.d),t.w,t.d,null);
}
export function siteConflict(p,zones,chairs) {
  const {columns=[],keepClear=[]}=p.site||{};
  const rects=[...zones,...chairs.map(([x,y])=>({x:x-.25,y:y-.25,w:.5,d:.5,label:'座位'}))];
  for(const r of rects) {
    for(const [x,y,d] of columns)if(Math.hypot(Math.max(r.x-x,x-r.x-r.w,0),Math.max(r.y-y,y-r.y-r.d,0))<d/2-.001)return r.label+'与固定柱重叠。';
    for(const [x,y,w,h] of keepClear)if(r.x<x+w && r.x+r.w>x && r.y<y+h && r.y+r.d>y)return r.label+'占用门前留空区。';
  }
  if(p.site?.height && zones[0].h+p.bh>p.site.height)return '舞台与主屏总高超过场地净高。';
  return '';
}
export function sceneLayout(p) {
  const keys=['mode','w','d','n','sw','sd','bw','bh','gap','col','check','extra','flip','positions','site'];
  return Object.fromEntries(keys.map(k=>[k,p[k]]));
}
