import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  ShaderMaterial,
  DoubleSide,
  Vector3,
  CubicBezierCurve3,
} from "three";

// The bird faces +X. Each plume is a curved surface with a convex spine.
// The near and far wings are separate local rigs rotating at the shoulder.
const xyz = (a) => new Vector3(...a);
const curve = (a) => new CubicBezierCurve3(...a.map(xyz));
const sin = Math.sin,
  PI = Math.PI;
const tint = (n) => [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
const vertex = `
attribute vec3 baseC, tipC;
attribute float kind;
varying vec3 vColor, vNormal, vLocal;
varying vec2 vUv;
varying float vKind;
void main(){
 vUv=uv; vKind=kind; vLocal=position;
 vNormal=normalMatrix*normal;
 vColor=mix(baseC,tipC,smoothstep(.04,1.,uv.x));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragment = `
uniform float clock, reveal;
varying vec3 vColor, vNormal, vLocal;
varying vec2 vUv;
varying float vKind;
void main(){
 float u=vUv.x, v=vUv.y, t=clock;
 float wave = vLocal.x + .16*sin(vLocal.y*6. + clock*4.);
 float mask = reveal*4.9 - wave - 2.58;
 if(mask<0.)discard;
 vec3 n=normalize(vNormal);
 if(n.z<0.)n=-n;
 vec3 reflected=reflect(vec3(0,0,-1),n);
 float band=reflected.y+.48*reflected.x+sin(clock*3.+u*3.)*.17;
 float rim=pow(1.-abs(n.z),2.);
 float key=max(0.,dot(n,normalize(vec3(-.65,.85,.6))));
 float spec=pow(max(0.,1.-abs(band-.34)),9.);
 float shine=pow(max(0.,1.-abs(band+.5)),15.);
 float edge=pow(abs(v*2.-1.),13.);
 float sweep=exp(-pow(abs(wave-((t-2.06)*3.4)) * 2.8,2.));
 vec3 col=vColor*(.36+key*.52+v*.24+rim*.56);
 col+=vec3(.68,.95,1.)*(spec*.53+rim*.36+edge*.7);
 col+=vec3(.63,.54,1.)*shine*.44;
 if(vKind<.5){
   float vane=fract(15.*v+.6*sin(4.*u)+.35*u);
   float groove=.07*pow(max(0.,sin(v*60.+u*2.)),5.)+.12*pow(max(0.,1.-vane),6.);
   col+=vec3(.35,.85,1.)*(groove+exp(-abs(v-.51)*140.)*.41);
   col=mix(col,vec3(.68,.95,1.),pow(u,16.)*.56);
 }
 if(vKind>1.5)col=vColor;
 col+=vec3(.55,.9,1.)*(.46*sweep+.93*exp(-abs(mask)*12.));
 gl_FragColor=vec4(col,1.);
}`;
function surfaceBatch() {
  const pos = [],
    uv = [],
    base = [],
    tip = [],
    kind = [],
    indices = [];
  function strip(rows, cols, a, b, type, fn) {
    const start = pos.length / 3,
      c0 = tint(a),
      c1 = tint(b);
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const u = i / rows,
          v = j / cols,
          p = fn(u, v);
        pos.push(p.x, p.y, p.z);
        uv.push(u, v);
        base.push(...c0);
        tip.push(...c1);
        kind.push(type);
        const k = start + i * (cols + 1) + j;
        if (i && j)
          indices.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
      }
  }
  function plume(path, width, a, b, depth = 0.32, bias = 0, sharp = 0.78) {
    const spine = curve(path);
    strip(34, 8, a, b, 0, (u, v) => {
      const center = spine.getPoint(u),
        dir = spine.getTangent(u);
      const size =
        width *
        Math.pow(Math.max(0.0001, sin(PI * u)), sharp) *
        (1 + bias * (0.5 - u));
      const d = (v - 0.5) * size;
      center.x -= dir.y * d;
      center.y += dir.x * d;
      center.z +=
        size *
          depth *
          (0.5 - Math.abs(v - 0.5) * 0.74 - 0.21 * Math.pow(2 * v - 1, 2)) +
        d * 0.27 * sin(u * PI);
      return center;
    });
  }
  function skin(lo, hi, a, b, depth) {
    const bottom = curve(lo),
      top = curve(hi);
    strip(42, 20, a, b, 1, (u, v) => {
      const p = bottom.getPoint(u).lerp(top.getPoint(u), v);
      p.z += depth * Math.pow(sin(u * PI) * sin(v * PI), 0.54);
      return p;
    });
  }
  function lens(x, y, z, r, c0, c1) {
    strip(
      10,
      32,
      c0,
      c1,
      2,
      (s, v) =>
        new Vector3(
          x + r * s * Math.cos(2 * PI * v),
          y + r * s * sin(2 * PI * v),
          z + 0.004 * (1 - s),
        ),
    );
  }
  function build(material) {
    const g = new BufferGeometry();
    for (const [n, arr, k] of [
      ["position", pos, 3],
      ["uv", uv, 2],
      ["baseC", base, 3],
      ["tipC", tip, 3],
      ["kind", kind, 1],
    ])
      g.setAttribute(n, new Float32BufferAttribute(arr, k));
    g.setIndex(indices);
    g.computeVertexNormals();
    return new Mesh(g, material);
  }
  return { plume, skin, lens, build };
}

export function hummingbird(uniforms) {
  const mat = new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms,
    side: DoubleSide,
  });
  const group = new Group(),
    chest = surfaceBatch(),
    far = surfaceBatch(),
    near = surfaceBatch();
  // Long forked rectrices emerge from one tapered rump.
  const tail = [
    [-2.11, -1.33, -0.12, 0x8026fd, 0x3ebafe],
    [-1.87, -1.39, -0.06, 0x511ff3, 0x6d7dff],
    [-1.47, -1.68, 0.01, 0x2013e2, 0xfa78cf],
    [-1.17, -1.56, 0.055, 0x4333fa, 0xffc192],
    [-0.92, -1.27, 0.09, 0x181891, 0xff618e],
  ];
  tail.forEach(([x, y, z, c1, c2], i) => {
    chest.plume(
      [
        [-0.31, -0.24, 0],
        [-0.69, -0.59 - i * 0.035, z],
        [-0.74 + x * 0.18, -1.04, z],
        [x, y, z],
      ],
      0.195 - i * 0.013,
      c1,
      c2,
      0.42,
      0.64,
    );
  });
  // Rump, chest, throat and crown.
  chest.skin(
    [
      [-0.79, -0.78, 0],
      [0.2, -0.53, 0.05],
      [0.39, -0.31, 0.03],
      [0.68, 0.4, 0],
    ],
    [
      [-0.79, -0.78, 0],
      [-0.27, 0.24, 0.02],
      [-0.09, 0.19, 0],
      [0.68, 0.4, 0],
    ],
    0x2d24d6,
    0x00edff,
    0.305,
  );
  chest.skin(
    [
      [0.0, -0.31, 0.07],
      [0.49, -0.1, 0.03],
      [0.55, 0.22, 0.035],
      [0.83, 0.39, 0],
    ],
    [
      [0.0, -0.31, 0.07],
      [0.25, 0.69, 0.08],
      [0.57, 0.95, 0.05],
      [0.83, 0.39, 0],
    ],
    0x0233af,
    0x1afcec,
    0.285,
  );
  chest.plume(
    [
      [0.762, 0.408, 0.113],
      [1.08, 0.49, 0.098],
      [1.7, 0.555, 0.06],
      [2.153, 0.518, 0.02],
    ],
    0.067,
    0x4affff,
    0x9fdcfe,
    0.32,
    1.5,
    0.38,
  );
  chest.plume(
    [
      [0.74, 0.366, 0.11],
      [1.1, 0.45, 0.1],
      [1.6, 0.516, 0.06],
      [2.15, 0.518, 0.02],
    ],
    0.041,
    0x1777e8,
    0x99b8ff,
    0.24,
    1.25,
    0.41,
  );
  chest.plume(
    [
      [0.82, 0.385, 0.13],
      [0.578, 0.735, 0.32],
      [0.36, 0.647, 0.31],
      [0.016, 0.133, 0.28],
    ],
    0.109,
    0x4afffc,
    0x1973ef,
  );
  chest.plume(
    [
      [0.783, 0.396, 0.201],
      [0.586, 0.466, 0.35],
      [0.489, 0.375, 0.365],
      [0.209, 0.212, 0.34],
    ],
    0.095,
    0x0e4e98,
    0x001452,
  );
  chest.plume(
    [
      [0.74, 0.36, 0.19],
      [0.5, 0.266, 0.366],
      [0.48, 0.22, 0.36],
      [0.16, -0.19, 0.27],
    ],
    0.136,
    0xf8ffda,
    0xff4cbb,
    0.41,
    0.4,
  );
  chest.plume(
    [
      [0.628, 0.26, 0.206],
      [0.446, 0.049, 0.303],
      [0.35, -0.415, 0.28],
      [-0.44, -0.556, 0.14],
    ],
    0.18,
    0xffbb5b,
    0xdf17be,
    0.28,
    0.3,
  );
  chest.plume(
    [
      [0.322, 0.274, 0.31],
      [0.28, -0.13, 0.36],
      [0.03, -0.4, 0.31],
      [-0.594, -0.65, 0.1],
    ],
    0.212,
    0x12eafc,
    0x4531eb,
  );
  chest.plume(
    [
      [0.15, 0.17, 0.318],
      [-0.12, -0.15, 0.41],
      [-0.23, -0.33, 0.32],
      [-0.65, -0.687, 0.143],
    ],
    0.155,
    0x00acff,
    0x240abd,
  );
  chest.lens(0.581, 0.433, 0.385, 0.059, 0x95ffff, 0x42affd);
  chest.lens(0.581, 0.433, 0.394, 0.047, 0x00071a, 0x01112b);
  chest.lens(0.594, 0.449, 0.402, 0.013, 0xffffff, 0xebffff);

  // Far wing is foreshortened, its teal leading edge separated from the near wing.
  function primaries(s, back) {
    const palette = back
      ? [
          0x93fff8, 0x00fdee, 0x10c6ff, 0x0289ff, 0x3c4fff, 0x815bfc, 0x8346ff,
          0x9c23ff,
        ]
      : [
          0x7dffff, 0x0bfaff, 0x05affd, 0x1173ff, 0x5234fd, 0x7e38ff, 0xac37fd,
          0xfa5dad, 0xff9575, 0xffcd9a,
        ];
    palette.forEach((c, i) => {
      const t = i / (palette.length - 1);
      const end = back
        ? [-0.64 - 0.77 * t, 2.04 - 1.29 * t, -0.44 - 0.21 * t]
        : [
            -2.38 + 0.58 * t + 0.96 * t * t,
            1.82 - 1.86 * t + 0.055 * sin(t * PI),
            0.24 + 0.6 * t,
          ];
      const path = back
        ? [
            [0, 0, -0.045 * i],
            [-0.27 - 0.32 * t, 0.85 - 0.23 * t, -0.045 * i],
            [-0.52 - 0.78 * t, 1.32 - 0.64 * t, -0.33],
            end,
          ]
        : [
            [0, 0, -0.02 * i],
            [-0.68 - 0.05 * t, 0.98 - 0.92 * t, 0.21 - i * 0.022],
            [-1.51 + 0.41 * t, 1.25 - 1.26 * t, 0.09 + t * 0.44],
            end,
          ];
      s.plume(
        path,
        (back ? 0.243 : 0.305) * (1 - 0.31 * t),
        back ? 0x095aca : 0x3a25c9,
        c,
        0.42,
        -0.06,
        0.65,
      );
    });
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const path = back
        ? [
            [0, 0, 0.04],
            [-0.25, 0.42, 0.055],
            [-0.38, 0.73, -0.1],
            [-0.49 - 0.32 * t, 1.33 - t * 0.85, -0.17],
          ]
        : [
            [0.045, -0.01, 0.05],
            [-0.21, 0.29 - 0.21 * t, 0.34],
            [-0.55, 0.65 - 0.76 * t, 0.38],
            [-1.43 + 0.72 * t, 1.16 - 1.25 * t, 0.38 + t * 0.34],
          ];
      s.plume(
        path,
        back ? 0.122 : 0.175,
        0x029fea,
        back ? 0x6aebff : palette[i + 1],
        0.42,
        0.1,
      );
    }
  }
  primaries(near, false);
  primaries(far, true);
  const body = chest.build(mat),
    left = near.build(mat),
    right = far.build(mat);
  left.position.set(-0.052, -0.023, 0.348);
  right.position.set(0.027, 0.029, -0.37);
  group.add(right, body, left);
  return { group, body, left, right };
}
