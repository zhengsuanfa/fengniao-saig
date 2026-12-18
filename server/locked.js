import sharp from "sharp";
import label from "./label.js";
import { checkVal, plan } from "../src/engine.js";
import { validPositions } from "../src/home/arrange.js";
import { specifications } from "../src/site.js";
import { Fault } from "./saig.js";
const invalid = msg => new Fault(400, "CALIBRATION", msg);
const bound=(x,a,b)=>Math.min(b,Math.max(a,x));

export function verifiedLayout(data,brief) {
  if(!data || !["hall","garden"].includes(data.mode) ||
      !["w","d","n","sw","sd","bw","bh","gap","col"].every(k=>checkVal(k,data[k])) ||
      !["check","extra","flip"].every(k=>typeof data[k]==="boolean") ||
      !validPositions(data.positions))throw invalid("请先核对净尺寸、舞台和座位参数。");
  const p={...data, key:"C", photo:true,base:true,site:specifications(brief,data.site)};
  const layout=plan(p);
  if(layout.issues.length)throw invalid(layout.issues[0]);
  return {p,layout};
}

// Use a long horizontal edge near the identified back wall, not a generic
// room template. Ignore isolated highlights, posts and short floor seams.
async function ground(photo,cam,width,height) {
  const [left,right,y,top]=cam.map(n=>n/1000);
  const {data,info}=await sharp(photo).resize({width:800}).greyscale().raw().toBuffer({resolveWithObject:true});
  const h=info.height, x1=Math.floor((left*.85+right*.15)*800), x2=Math.ceil((right*.85+left*.15)*800);
  let best=0,fit=y;
  for(let row=Math.max(3,Math.floor((y-.045)*h));row<Math.min(h-3,(y+.045)*h);row++){
    let count=0;
    for(let x=x1;x<x2;x++){
      const v=row*800+x;
      const edge=Math.max(Math.abs(data[v]-data[v-1600]),Math.abs(data[v]-data[v+1600]));
      count+=Math.min(edge,32);
    }
    const score=count/(x2-x1)-130*Math.abs(row/h-y);
    if(score>Math.max(6,best)){best=score;fit=row/h}
  }
  return {cx:width*(left+right)/2,span:width*(right-left),bottom:height*fit,top:height*top};
}
const fix=n=>Number(n.toFixed(2));
export async function compositeVenue(bytes,art,{p,layout}) {
  if(!p.site.camera)throw invalid("无法确认照片中的远端边界，未生成。请提供朝向舞台、可见墙脚的正面照片。");
  const {data:photo,info:{width:W,height:H}}=await sharp(bytes,{limitInputPixels:32000000}).rotate()
    .resize({width:2400,height:2400,fit:"inside",withoutEnlargement:true}).removeAlpha().png().toBuffer({resolveWithObject:true});
  const {cx,span,bottom,top}=await ground(photo,p.site.camera,W,H);
  const sx=span/p.w, sy=p.site.height?bound((bottom-top)/p.site.height,sx*.65,sx*1.35):sx;
  // Camera over the entry, looking perpendicular to the back wall.
  const eye=1.62, distance=p.d*1.035;
  const zoom=y=>distance/Math.max(.3,distance-y);
  const point=(x,y,z=0)=>[fix(cx+(x-p.w/2)*sx*zoom(y)),fix(bottom+sy*((eye-z)*zoom(y)-eye))];
  const [a,b,...props]=layout.zones;
  const layers=[], shadows=[];
  const poly=(corners,fill,extra="")=>'<polygon points="'+corners.map(v=>point(...v).join(',')).join(' ')+'" fill="'+fill+'" '+extra+'/>';
  const face=(x,y,w,z,h,c)=>poly([[x,y,z],[x+w,y,z],[x+w,y,z+h],[x,y,z+h]],c);
  const flat=(x,y,w,d,h,c)=>poly([[x,y,h],[x+w,y,h],[x+w,y+d,h],[x,y+d,h]],c);
  function box(x,y,w,d,z,h,c,cap,side){
    const u=x>p.w/2?x:x+w;
    return flat(x,y,w,d,z+h,cap)+poly([[u,y,z],[u,y+d,z],[u,y+d,z+h],[u,y,z+h]],side)+face(x,y+d,w,z,h,c);
  }
  const artBytes=await sharp(art,{limitInputPixels:32000000}).rotate().resize(1250,Math.round(bound(1250*b.h/b.w,250,1900)),{fit:'cover',position:'centre'}).jpeg({quality:94}).toBuffer();
  const [l,t]=point(b.x,b.y+b.d,a.h+b.h),[r,bottomScreen]=point(b.x+b.w,b.y+b.d,a.h);
  const screen='<image x="'+l+'" y="'+t+'" width="'+fix(r-l)+'" height="'+fix(bottomScreen-t)+'" preserveAspectRatio="none" xlink:href="data:image/jpeg;base64,'+artBytes.toString('base64')+'"/>';
  const garden=p.mode==="garden";
  const deck=box(a.x,a.y,a.w,a.d,0,a.h,"url(#skirt)",garden?"#bf9364":"url(#platform)","#1b2432");
  shadows.push(flat(a.x-.14,a.y,a.w+.28,a.d+.23,0,'#10182b'));
  let stage=deck+box(b.x-.045,b.y,b.w+.09,b.d,a.h,b.h+.045,'#0e1825','#283749','#253348')+screen;
  if(!garden){
    for(const x of [a.x,a.x+a.w-.06]){
      stage+=face(x,b.y+b.d,.06,a.h,b.h,'#deebff');
    }
    stage+=face(a.x,a.y+a.d,a.w,a.h-.07,.034,'#a2cfff');
    for(const x of [a.x+.16,a.x+a.w-.62]){
      stage+=box(x,a.y+a.d-.65,.46,.44,a.h,.72,"url(#speaker)","#262d33","#0a0d12");
    }
  }
  layers.push([a.y+a.d,stage]);
  for (const z of props){
    const isTable=z.id.startsWith("E");
    const h=z.h??.85;
    const depth=z.y+z.d;
    const [x1]=point(z.x,depth),[x2]=point(z.x+z.w,depth);
    if(x2<0||x1>W)continue;
    shadows.push(flat(z.x-.06,z.y,z.w+.12,z.d+.13,0,'#101624'));
    let block=box(z.x,z.y,z.w,z.d,0,h,isTable?'url(#white)':'url(#stand)','#e5eff9',isTable?'#aebbc8':'#111823');
    block+=face(z.x,depth,z.w,.08,.035,'#829fcb');
    layers.push([depth,block]);
  }
  for(const [i,[x,y]] of layout.chairs.entries()){
    const [X,Y]=point(x,y+.22);
    const w=fix(sx*zoom(y+.22)),h=fix(sy*zoom(y+.22));
    if(X+w<0||X-w>W)continue;
    shadows.push('<ellipse cx="'+fix(X-w*.04)+'" cy="'+fix(Y-h*.035)+'" rx="'+fix(.336*w)+'" ry="'+fix(.088*h)+'" fill="#150f10"/>');
    const chair='<g transform="translate('+X+' '+Y+') scale('+w+' '+h+')"><use xlink:href="#chair"/>'+
        (i<p.site.vip?'<rect x="-.145" y="-.73" width=".29" height=".071" fill="#e3b371" rx=".015"/>':'')+'</g>';
    layers.push([y+.22,chair]);
  }
  const gradient=(id,colors,vert=false)=>'<linearGradient id="'+id+'" '+(vert?'x2="0" y2="1"':'')+'>'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
  const defs=gradient('platform',['#536279','#1a2031'],true)+gradient('skirt',['#0d1018','#222733','#0a0e17'])+
    gradient('speaker',['#1b1e27','#08090d'],true)+gradient('stand',['#132d53','#122448','#163862'])+
    gradient('white',['#e8edf1','#cdd6e2'])+
    gradient('fabric',garden?['#825230','#dbb379','#eac798','#b78753']:['#15161a','#2f3034','#35383d','#53565b'],false)+
    gradient('metal',['#111317','#6a6d70','#121721'])+
    '<g id="chair"><path d="M-.206 -.02L-.171 -.47M.206 -.02L.171 -.47M-.18 -.07L-.147 -.49M.18 -.07L.147 -.49" fill="none" stroke="#1a1b1f" stroke-width=".036"/>'+
    '<rect x="-.215" y="-.448" width=".43" height=".066" rx=".018" fill="#131518"/>'+
    '<rect x="-.25" y="-.8" width=".5" height=".39" rx=".048" fill="url(#fabric)" stroke="#17191f" stroke-width=".013"/>'+
    '<path d="M-.232 -.75Q-.23 -.79 -.19 -.79H.2Q.244 -.79 .244 -.75V-.46" stroke="#9c9da0" fill="none" opacity=".78" stroke-width=".011"/>'+
    '<path d="M-.215 -.434H.218" stroke="#131518" stroke-width=".012"/><rect x="-.22" y="-.31" width=".44" height=".019" fill="url(#metal)"/></g>';
  const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+W+'" height="'+H+'"><defs>'+defs+
    '<filter id="soft"><feGaussianBlur stdDeviation="'+fix(W*.0023)+'"/></filter></defs><g filter="url(#soft)" opacity=".53">'+shadows.join('')+'</g>'+
    layers.sort((a,b)=>a[0]-b[0]).map(s=>s[1]).join('')+'</svg>');
  const margin=Math.round(W*.018);
  const stamp=await sharp(label).resize(Math.min(W-2*margin,Math.max(115,Math.round(W*.139)))).png().toBuffer();
  const render=sharp(photo).composite([{input:svg},{input:stamp,top:margin,left:margin}]);
  let data=await render.clone().webp({lossless:true,effort:3}).toBuffer();
  let lossless=true;
  if(data.length>3000000){data=await render.webp({quality:96}).toBuffer();lossless=false}
  if(data.length>3000000)throw invalid("成图超过存储上限，请缩小原图。");
  return {image:"data:image/webp;base64,"+data.toString('base64'),width:W,height:H,
    calibration:{cx:fix(cx),bottom:fix(bottom),span:fix(span),chairs:layout.chairs.length,lossless}};
}
