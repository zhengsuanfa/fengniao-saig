import {
  WebGLRenderer,
  PerspectiveCamera,
  Scene,
  BufferGeometry,
  Float32BufferAttribute,
  ShaderMaterial,
  Points,
  AdditiveBlending,
  Mesh,
  PlaneGeometry,
} from "three";
import { hummingbird } from "./bird.js";
const clamp = (x) => Math.max(0, Math.min(1, x));
export const ease = (a, b, x) => {
  const p = clamp((x - a) / (b - a));
  return p * p * (3 - 2 * p);
};

// One layer of additive, flowing interference lines in screen space.
function lightField(uniforms) {
  const material = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 v;
   void main(){v=position.xy;gl_Position=vec4(position.xy,.999,1.);}`,
    fragmentShader: `
   varying vec2 v;
   uniform float clock, aspect, strength;
   float G(float d){return exp(-d*d);}
   void main(){
    float t=clock;
    float x=v.x*aspect,y=v.y-.245;
    vec3 indigo=vec3(.13,.18,1.),aqua=vec3(.05,.78,1.),purple=vec3(.48,.08,.86);
    vec3 c=vec3(0.);
    float fade=smoothstep(.0,.9,t);
    float displacement=1.1*(1.-smoothstep(0.,1.4,t))+.6*smoothstep(3.08,3.72,t);
    float phi=x*2.-t*1.5;
    float envelope=.09+.19*smoothstep(.0,1.2,abs(x))+.2*displacement;
    float wave=sin(2.3*x+.86*t)*.12+sin(x*1.5-1.7*t)*.07;
    float d=y-wave;
    float beamX=-aspect-.8+(aspect+1.)*smoothstep(-.2,1.25,t)+(aspect+.7)*smoothstep(3.04,3.62,t);
    float bright=G((x-beamX)*2.);
    vec3 ink=mix(aqua,indigo,smoothstep(-1.,.18,x));
    ink=mix(ink,purple,smoothstep(.14,1.02,x));
    float pressure=.13+.49*smoothstep(.28,.97,abs(x))+.7*displacement;
    for(int i=0;i<4;i++){
      float f=float(i)*.55;
      float dist=(d+envelope*.7*sin(phi+f+.3*sin(3.*x+t)))/envelope;
      float palette=.5+.5*cos(f+phi*.61);
      vec3 k=mix(ink,vec3(.3,.39,1.),palette*.54);
      float glow=.14*G(dist*4.)+.057*G(dist*1.74)+.23*G(dist*135.);
      glow+=.029*G(dist*2.)*pow(.5+.5*cos(225.*dist),4.);
      c+=k*pressure*glow*(.42+palette*.64);
    }
    c+=ink*bright*G(d*4.)*.27;
    c+=vec3(.26,.72,1.)*G(length(vec2(x-beamX,d))*8.)*displacement;
    c+=vec3(.11,.4,1.)*G(y*2.65)*G(x*1.8)*.26*fade;
    c+=vec3(.47,.045,.86)*G(length(vec2(x+.31,y+.13))*4.)*.19;
    c+=vec3(.037,.29,.64)*G(length(vec2(x-.09,y-.18))*4.)*.22;
    c+=vec3(.3,.4,1.)*G((y+.425)*92.)*G(x*5.)*.21*fade;
    // Paint the backdrop in the opaque pass so it never washes out the bird.
    vec3 sky=vec3(.006,.014,.046)+vec3(.021,.058,.128)*G(y*1.9)*G(x*1.16);
    sky+=vec3(.045,.01,.089)*G(y*2.)*G((x-.94)*1.3);
    gl_FragColor=vec4(sky+c*strength,1.);
   }`,
  });
  const plane = new Mesh(new PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  plane.renderOrder = -4;
  return plane;
}

function sparks(bird, uniforms, low) {
  const pos = [],
    rand = [],
    colors = [],
    ids = [];
  let seed = 41317;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  }
  const parts = [bird.body, bird.left, bird.right];
  function add(x, y, z, id, c) {
    pos.push(x, y, z);
    ids.push(id);
    rand.push(random(), random(), random(), random());
    colors.push(...c);
  }
  for (let i = 0; i < (low ? 4500 : 11800); i++) {
    const id = i % 3,
      g = parts[id].geometry,
      attr = g.attributes.position;
    const j = Math.floor(random() * attr.count);
    add(
      attr.getX(j),
      attr.getY(j),
      attr.getZ(j),
      id,
      Array.from(g.attributes.tipC.array.subarray(3 * j, 3 * j + 3)),
    );
  }
  for (let i = 0; i < (low ? 1200 : 3500); i++)
    add(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1, 3, [
      0.45 + 0.55 * random(),
      0.65 + 0.35 * random(),
      1,
    ]);
  const geo = new BufferGeometry();
  for (const [name, a, n] of [
    ["position", pos, 3],
    ["seed", rand, 4],
    ["tint", colors, 3],
    ["part", ids, 1],
  ])
    geo.setAttribute(name, new Float32BufferAttribute(a, n));
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
    uniforms: {
      ...uniforms,
      nearWing: { value: bird.left.matrix },
      farWing: { value: bird.right.matrix },
    },
    vertexShader: `
   attribute vec4 seed;
   attribute vec3 tint;
   attribute float part;
   uniform mat4 nearWing,farWing;
   uniform float clock,dpr,aspect,scale,scatter;
   varying vec3 ink;
   varying float alpha,star;
   void main(){
    float t=clock;
    float burst=smoothstep(3.05,3.71,t);
    float r=seed.y*6.283;
    float big=pow(seed.w,13.);
    star=big;
    if(part>2.5){
      vec2 p=position.xy;
      p.x=mod(p.x+1.+(.012+.06*seed.z)*t/aspect,2.)-1.;
      p.y+=sin(t*.62+r)*.024;
      float twinkle=.5+.5*sin(2.4*t+seed.x*30.);
      float factor=1.-smoothstep(.25,1.,abs(p.y-.25));
      gl_Position=vec4(p,.1,1.);
      gl_PointSize=(1.4+2.3*seed.x+4.*big)*dpr;
      ink=mix(tint,vec3(.19,.48,1.),seed.y);
      alpha=(.13+.55*twinkle)*factor*(.22+seed.z*.7);
    }else{
      vec4 p=vec4(position,1.);
      if(part>.5)p=(part>1.5?farWing:nearWing)*p;
      float gather=smoothstep(.045+seed.x*.49,1.03+.65*seed.x,t);
      float drift=1.-gather;
      float s=seed.z;
      float flutter=sin(r+4.*t+.91*p.x);
      float diff=pow(s,6.);
      float sweep=drift*(4.+10.*s);
      vec3 start=vec3(-sweep+.4*p.x, (1.6+diff*4.)*sin(sweep*.7+r*.42-t*2.)+flutter*.42,(seed.z-.55)*6.+sin(r+t));
      if(seed.w>.76)start.x*=-1.;
      vec3 around=vec3(cos(r),sin(r),cos(r*.5))*diff*(.17+seed.x*.83);
      vec3 target=p.xyz+around*scatter;
      vec3 result=mix(target,start,drift);
      result+=vec3(sin(r+t),flutter,sin(r*.8-t))*diff*.116;
      result+=burst*vec3(-4.-9.*s,2.*sin(2.*r)-s*2.,3.*cos(r));
      vec4 view=modelViewMatrix*vec4(result,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=(1.5+seed.w*1.5+big*5.+drift*1.8)*dpr*clamp(scale,.65,1.2);
      ink=mix(tint,vec3(.34,.88,1.),seed.x*.64);
      float flash=.4+.6*pow(.5+.5*sin(5.*t+r),4.);
      alpha=(.09+.92*drift+.59*diff+.37*burst)*flash*smoothstep(.0,.33,t);
    }
   }`,
    fragmentShader: `
   varying vec3 ink;
   varying float alpha,star;
   void main(){
    vec2 p=gl_PointCoord-.5;
    float rs=dot(p,p);
    float g=exp(-rs*26.)+.29*exp(-rs*8.)+star*.58*(exp(-abs(p.x)*45.)+exp(-abs(p.y)*45.))*(1.-smoothstep(.03,.5,length(p)));
    gl_FragColor=vec4(ink,g*alpha);
   }`,
  });
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;
  return points;
}

export function createFlight(canvas) {
  const low =
    matchMedia("(max-width: 700px)").matches ||
    navigator.hardwareConcurrency <= 4;
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: !low,
    powerPreference: "low-power",
    premultipliedAlpha: true,
  });
  if (!gl) return null;
  const renderer = new WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    antialias: !low,
  });
  renderer.setClearColor(0, 0);
  const scene = new Scene(),
    camera = new PerspectiveCamera(36, 1, 0.1, 70);
  camera.position.set(0, 0, 13);
  const uniforms = Object.fromEntries(
    ["clock", "reveal", "dpr", "scale", "aspect", "scatter", "strength"].map(
      (key) => [key, { value: 1 }],
    ),
  );
  const bird = hummingbird(uniforms);
  bird.group.add(sparks(bird, uniforms, low));
  scene.add(lightField(uniforms), bird.group);
  const worldHeight =
    2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
  let size = 1,
    ox = 0,
    oy = 0,
    px = 0,
    py = 0,
    elapsed = 0,
    slow = 0;
  function resize() {
    const w = canvas.clientWidth || 1,
      h = canvas.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    uniforms.aspect.value = w / h;
    size = worldHeight * Math.min(0.119, (0.17 * w) / h);
    const dpr = Math.min(
      devicePixelRatio || 1,
      low ? 1.25 : 1.75,
      Math.sqrt(2600000 / (w * h)),
    );
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    uniforms.dpr.value = dpr;
  }
  resize();
  function position(e) {
    ox = (e.clientX / innerWidth - 0.5) * 2;
    oy = (e.clientY / innerHeight - 0.5) * 2;
  }
  function render(t) {
    // Reduce the pixel workload when frames repeatedly miss the budget.
    const dt = Math.min(0.12, t - elapsed);
    if (dt > 0.054 && t > 0.3 && ++slow === 5 && uniforms.dpr.value > 0.82) {
      uniforms.dpr.value *= 0.75;
      renderer.setPixelRatio(uniforms.dpr.value);
    }
    elapsed = t;
    const fade = ease(0.04, 1.19, t),
      lift = ease(2.97, 3.66, t),
      inertia = 1 - Math.exp(-dt * 6);
    px += (ox - px) * inertia;
    py += (oy - py) * inertia;
    uniforms.clock.value = t;
    uniforms.reveal.value = ease(0.55, 1.49, t);
    uniforms.scatter.value = 0.63 + 0.11 * Math.sin(t * 3.66);
    uniforms.strength.value = 0.62 + 0.38 * fade;
    const beat = Math.sin(12.65 * t + Math.sin(3.35 * t) * 0.6);
    const body = bird.group;
    const scale = size * (0.75 + 0.25 * fade + 0.33 * lift);
    uniforms.scale.value = scale;
    body.scale.setScalar(scale);
    body.position.set(
      0.07 * size -
        0.69 * (1 - fade) +
        0.036 * Math.sin(t * 5.3) +
        lift * lift * worldHeight * (1 + camera.aspect * 0.6),
      worldHeight * 0.126 +
        size * (0.04 * Math.sin(t * 5.3) + 0.02 * beat - 0.06 * lift) +
        lift * lift * 3,
      0,
    );
    body.rotation.set(
      0.036 + py * 0.09,
      0.065 * Math.sin(t * 2.6) + px * 0.22 - 0.12 * lift,
      -0.038 * Math.sin(t * 3.4) + lift * 0.25,
    );
    bird.left.rotation.set(
      0.12 + 0.49 * beat,
      0.21 + 0.44 * beat,
      0.04 + beat * 0.158,
      "ZXY",
    );
    bird.right.rotation.set(
      -0.21 - 0.41 * beat,
      -0.13 - 0.31 * beat,
      0.075 + beat * 0.106,
      "ZXY",
    );
    renderer.render(scene, camera);
  }
  function dispose() {
    const materials = new Set();
    scene.traverse((obj) => {
      obj.geometry?.dispose();
      if (obj.material) materials.add(obj.material);
    });
    materials.forEach((m) => m.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { render, resize, position, dispose };
}
