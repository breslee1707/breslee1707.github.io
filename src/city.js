// Every tower is one TikTok video, one floor is 100,000 views, and the cloud deck sits at one million.
// Views come from videos.json; the first three entries are the towers that clear the clouds.
import {
  BoxGeometry, CanvasTexture, Color, Data3DTexture, DataTexture, DepthTexture, DirectionalLight, GLSL3, Group,
  HalfFloatType, HemisphereLight, InstancedMesh, LinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  OrthographicCamera, PerspectiveCamera, PlaneGeometry, Raycaster, RedFormat, RepeatWrapping, Scene, ShaderMaterial,
  SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import videos from './videos.json';

const FLOOR = 0.36; // world units per 100,000 views
const DECK = { base: 3, top: 4.7 }; // straddles floor ten
const GOLD = '#f7c600';
const TAN = Math.tan(Math.PI / 12); // half of the 30 degree lens
const SIGN = { w: 2.4, h: 3.8 };

const floorsOf = (views) => Math.max(1, Math.round(views / 1e5));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

// The three tall towers: x, z and rotation. In landscape x is where the tower stands on screen in the hero,
// in the same --u units that style.css uses to set the name around it.
const SPOTS = {
  wide: [[0.47, 0, 0.6], [5.17, -3.2, -0.5], [-6.19, -6, 0.75]],
  tall: [[0, 0, 0.6], [2.9, -6, -0.5], [-3.2, -10, 0.75]],
};

const time = { value: 0 };
const box = new BoxGeometry(1, 1, 1);
const concrete = new MeshStandardMaterial({ color: '#b4b6b5', roughness: 0.9 });
const steel = new MeshStandardMaterial({ color: '#232526', roughness: 0.6 });

const put = new Object3D();
function setBox(mesh, i, x, y, z, w, h, d) {
  put.position.set(x, y, z);
  put.scale.set(w, h, d);
  put.updateMatrix();
  mesh.setMatrixAt(i, put.matrix);
}

/* ---------- towers ---------- */

// Windows are drawn in the shader: dark below the clouds, lit from floor ten up.
function facade(width, seed) {
  const m = new MeshStandardMaterial({ color: '#3b3e40', roughness: 0.32 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = transformed; vO = objectNormal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec3 vP; varying vec3 vO;
        float hash(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x+p.y)*p.z); }`)
      .replace('#include <emissivemap_fragment>', `
        float side = abs(vO.x) > .5 ? 1. : 0.;
        float u = ((side > .5 ? vP.z : vP.x) + ${(width / 2).toFixed(3)}) / .122, v = vP.y / ${FLOOR};
        float col = floor(u), row = floor(v);
        vec2 cell = vec2(fract(u), fract(v));
        float r2 = hash(vec3(row, col + 11., side + ${seed}.));
        float shift = floor(uTime*.012 + r2*5.); // now and then someone switches a light
        float r = hash(vec3(col + side*37. + shift*3., row, ${seed}.));
        float idle = hash(vec3(row*1.7, ${seed}., side*3.));
        float pane = smoothstep(0., .1, cell.x) * smoothstep(1., .9, cell.x);
        float up = step(9.5, row), on = up * step(.1 + .34*step(.82, idle), r);
        float lamp = mix(.3, 1.2, r2*r2*.6 + r2*.4) * mix(.5, 1.08, smoothstep(.05, .95, cell.y));
        lamp *= mix(1., .55, step(cell.y, .22 + .2*r) * step(.55, r2));
        diffuseColor.rgb *= mix(.5, 1., pane);
        totalEmissiveRadiance += mix(vec3(.83, .40, 0.), vec3(1., .70, .10), r2) * on * lamp * mix(.22, 1., pane);
        totalEmissiveRadiance += vec3(.2) * (1. - up) * step(.92, r) * pane;`);
  };
  return m;
}

function tower(floors, seed) {
  const g = new Group(), w = 1.3, h = floors * FLOOR, c = w / 2 - 0.03;
  const glass = new BoxGeometry(w - 0.08, h, w - 0.08).translate(0, h / 2, 0);
  const frame = new InstancedMesh(box, concrete, floors + 5);
  for (let i = 0; i <= floors; i++) setBox(frame, i, 0, i * FLOOR, 0, w, i === floors ? 0.12 : 0.034, w);
  [[c, c], [c, -c], [-c, c], [-c, -c]].forEach(([x, z], i) => setBox(frame, floors + 1 + i, x, h / 2, z, 0.07, h, 0.07));
  g.add(new Mesh(glass, facade(w, seed)), frame);
  return g;
}

// Rooftop sign: the video's own cover with its view count underneath.
async function sign(id, label) {
  const img = new Image();
  img.src = '/assets/covers/' + id + '.webp';
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: 768, height: 1216 }), g = c.getContext('2d');
  g.drawImage(img, 0, 0, 768, 1024);
  g.fillStyle = GOLD;
  g.fillRect(0, 1024, 768, 192);
  g.fillStyle = '#0d0e0f';
  g.font = '700 124px "Be Vietnam Pro"';
  const size = Math.min(124, (124 * 690) / g.measureText(label).width);
  g.font = '700 ' + size + 'px "Be Vietnam Pro"';
  g.fillText(label, 38, 1120 + size * 0.36);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;

  const s = new Group();
  const face = new Mesh(new PlaneGeometry(SIGN.w, SIGN.h), new MeshBasicMaterial({ map }));
  face.position.z = 0.08;
  face.userData.id = id;
  const legs = new InstancedMesh(box, steel, 5);
  setBox(legs, 0, 0, 0, 0, SIGN.w + 0.12, SIGN.h + 0.12, 0.14);
  [-0.8, 0.8].forEach((x, i) => {
    setBox(legs, i * 2 + 1, x, -SIGN.h / 2 - 0.12, -0.05, 0.08, 0.5, 0.08);
    setBox(legs, i * 2 + 2, x * 0.8, -SIGN.h / 2 + 0.6, -0.28, 0.06, 1.9, 0.06);
  });
  s.add(face, legs);
  s.userData.face = face;
  return s;
}

/* ---------- clouds ---------- */

// Tiling field of overlapping domes: a 2D height map for the deck, a small volume to fray its edges.
// Size must be a power of two.
function domes(size, dims, octaves) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const deep = dims === 3, wrap = size - 1;
  const sum = new Float32Array(size ** dims);
  for (const [cells, weight] of octaves) {
    const top = new Float32Array(sum.length), step = size / cells, reach = Math.ceil(step * 0.81);
    for (let n = 0; n < cells ** dims; n++) {
      const x = ((n % cells) + rnd()) * step, y = ((Math.floor(n / cells) % cells) + rnd()) * step;
      const z = deep ? (Math.floor(n / cells / cells) + rnd()) * step : 0;
      const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z), dz = deep ? reach : 0;
      for (let c = fz - dz; c <= fz + dz; c++) for (let b = fy - reach; b <= fy + reach; b++) {
        const row = size * ((b & wrap) + size * (c & wrap)), r = (b - y) ** 2 + (deep ? (c - z) ** 2 : 0);
        for (let a = fx - reach; a <= fx + reach; a++) {
          const h = 1 - (1.55 * (r + (a - x) ** 2)) / (step * step), o = row + (a & wrap);
          if (h > top[o]) top[o] = h;
        }
      }
    }
    for (let o = 0; o < sum.length; o++) sum[o] += weight * Math.sqrt(top[o]);
  }
  const data = Uint8Array.from(sum, (v) => 255 * v);
  const t = deep ? new Data3DTexture(data, size, size, size) : new DataTexture(data, size, size);
  t.format = RedFormat;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

const screen = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// Ray-marched at half resolution against the scene's depth, then blended over it.
const cloudShader = `
precision highp float; precision highp sampler3D;
in vec2 vUv; out vec4 outColor;
uniform sampler2D tDepth, tPuff; uniform sampler3D tFray;
uniform mat4 uInvProj, uCamWorld; uniform vec3 uCam, uForward, uSun; uniform vec4 uHole;
uniform float uTime, uNear, uFar, uOpen; uniform vec3 uTower[3];
const float BASE = ${DECK.base.toFixed(1)}, TOP = ${DECK.top.toFixed(1)};
const vec3 HAZE = vec3(.894,.898,.89), LIT = vec3(1.,1.,.99), SHADE = vec3(.47,.49,.505), GOLD = vec3(1.,.74,.04);

float surface(vec2 p){
  vec2 q = p + vec2(uTime*.05, uTime*.012);
  float b = texture(tPuff, vec2(q.y, -q.x)*.019 + .37).r;
  float a = texture(tPuff, (q + (b - .5)*vec2(3.4, -2.6))*.052).r;
  float hole = length((p - uHole.xy)/uHole.zw) + (a - .5)*.35;
  return BASE + (TOP - BASE)*(a*.78 + b*.62 - .12) - uOpen*3.2*smoothstep(1.3, .74, hole);
}
float density(vec3 p, float s, float near){
  float f = (texture(tFray, p*.31 + vec3(uTime*.006, 0., 0.)).r - .5)*.5 + (texture(tFray, p*.93).r - .5)*.24*near;
  return smoothstep(0., .3, s + f - p.y) * smoothstep(BASE - .6, BASE + .1, p.y);
}

void main(){
  vec4 v = uInvProj * vec4(vUv*2. - 1., 1., 1.);
  vec3 rd = normalize((uCamWorld * vec4(v.xyz/v.w, 0.)).xyz);
  if (abs(rd.y) < 1e-4) rd.y = -1e-4;
  float d = texture(tDepth, vUv).r;
  float tScene = d >= 1. ? 1e4 : (uNear*uFar)/(uFar - d*(uFar - uNear)) / dot(rd, uForward);
  float a = (BASE - .8 - uCam.y)/rd.y, b = (TOP + .5 - uCam.y)/rd.y;
  float t0 = max(min(a, b), 0.), t1 = min(min(max(a, b), tScene), 150.);

  vec3 col = vec3(0.); float T = 1., tHit = tScene;
  float jitter = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float t = t0 + jitter*.16;
  for (int i = 0; i < 90; i++) {
    if (t > t1 || T < .02) break;
    vec3 p = uCam + rd*t;
    float s = surface(p.xz), gap = p.y - s;
    if (gap > .42) { t += max((gap - .3)/(abs(rd.y) + .75), .009*t); continue; }
    float st = max(.11, .009*t)*(1. + jitter*.4), den = density(p, s, smoothstep(60., 18., t));
    if (den > .01) {
      vec2 sd = uSun.xz;
      float occ = max(0., surface(p.xz + sd*.3) - p.y - uSun.y*.3)*1.5
        + max(0., surface(p.xz + sd*.8) - p.y - uSun.y*.8)*1.2
        + max(0., surface(p.xz + sd*1.9) - p.y - uSun.y*1.9)*.8;
      float slope = surface(p.xz + sd*.22) - surface(p.xz - sd*.22);
      float lit = exp(-occ*1.7) * clamp(.62 - slope*1.5, .12, 1.), glow = 0.;
      vec2 s2 = normalize(sd);
      for (int k = 0; k < 3; k++) {
        vec2 o = p.xz - uTower[k].xy;
        glow += (uTower[k].z - TOP)*.12/(.45 + dot(o, o));
        float along = -dot(o, s2), off = abs(o.x*s2.y - o.y*s2.x), reach = (uTower[k].z + 4. - p.y)/uSun.y*length(sd);
        lit *= 1. - .62*smoothstep(1.25, .45, off)*step(0., along)*smoothstep(reach, reach*.55, along);
      }
      vec3 c = mix(SHADE, LIT, clamp(lit*1.1 + .18*smoothstep(BASE, TOP, p.y), 0., 1.)) + GOLD*glow;
      c = mix(c, HAZE, 1. - exp(-t*.0125));
      float al = 1. - exp(-den*st*5.5);
      if (T > .6 && T*(1. - al) <= .6) tHit = t;
      col += T*al*c; T *= 1. - al;
    }
    t += st;
  }

  // a ray that slips between two puffs still ends in cloud, unless it goes down the opening
  float tDeck = (BASE - uCam.y)/rd.y;
  if (rd.y < 0. && tDeck < tScene) {
    vec2 g = uCam.xz + rd.xz*tDeck;
    float shut = 1. - uOpen*smoothstep(1.35, .9, length((g - uHole.xy)/uHole.zw));
    col += T*shut*mix(mix(SHADE, LIT, .5), HAZE, 1. - exp(-tDeck*.0125)); T *= 1. - shut;
  }

  // thin haze settling on the deck
  float far = min(tHit, tScene);
  if (rd.y < 0.) far = min(far, (TOP - uCam.y)/rd.y);
  float k = .5*rd.y, e = abs(k*far) < 1e-3 ? far : (1. - exp(-k*far))/k;
  float haze = 1. - exp(-.0105*exp(-.5*(uCam.y - TOP))*max(e, 0.));
  col = mix(col, HAZE, haze); T *= 1. - haze;

  // light from the lit floors, hanging in the air around each tower
  for (int i = 0; i < 3; i++) {
    vec2 o = uTower[i].xy - uCam.xz, r = rd.xz/length(rd.xz);
    float along = dot(o, r), off = o.x*r.y - o.y*r.x, y = uCam.y + rd.y*along/length(rd.xz);
    float band = smoothstep(TOP - 1., TOP + .6, y)*smoothstep(uTower[i].z + 1.4, uTower[i].z - .4, y);
    col += GOLD*step(0., along)*band*.045/(.4 + off*off);
  }
  outColor = vec4(col, 1. - T);
}`;

const blendShader = `
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D tScene, tCloud, tDepth; uniform vec2 uLow; uniform float uNear, uFar;
float lin(float d){ return (uNear*uFar)/(uFar - d*(uFar - uNear)); }
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, 0.), vec3(1./2.4)) - .055, step(.0031308, c)); }
vec4 clouds(){ // depth-aware 3x3 filter: hides the march jitter without bleeding over tower edges
  float z0 = lin(texture(tDepth, vUv).r), w = 0.;
  vec2 p = vUv*uLow, c = floor(p); vec4 sum = vec4(0.);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 m = c + vec2(float(x), float(y)) + .5, q = m/uLow, d = m - p;
    float wi = exp(-dot(d, d)*.9)/(.004 + abs(lin(texture(tDepth, q).r) - z0)/z0);
    sum += wi*texture(tCloud, q); w += wi;
  }
  return sum/w;
}
void main(){
  vec4 s = texture(tScene, vUv), k = clouds();
  vec3 c = (s.a > 0. ? srgb(s.rgb/s.a)*s.a : vec3(0.))*(1. - k.a) + k.rgb;
  float a = 1. - (1. - s.a)*(1. - k.a);
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453); // dither the sky's gradient
  outColor = vec4(c, max(a, n*.012));
}`;

/* ---------- the flight ---------- */

const pause = () => new Promise((done) => setTimeout(done)); // lets the page respond between heavy steps

export default async function city(canvas, stops) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // the check stalls the page while shaders link
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 1, 200);
  const sun = new DirectionalLight('#ffffff', 2.6);
  sun.position.set(-20, 11, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -14, near: 1, far: 60 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, new HemisphereLight('#ffffff', '#8d9092', 1.35));

  // over a million
  const labels = stops.map((el) => el.dataset.sign).filter(Boolean);
  await document.fonts.load('700 124px "Be Vietnam Pro"', labels.join(''));
  const giants = [];
  for (const [i, label] of labels.entries()) {
    const [id, views] = videos[i], floors = floorsOf(views);
    const g = new Group(), t = tower(floors, i + 1), s = await sign(id, label);
    s.position.y = floors * FLOOR + 0.3 + SIGN.h / 2;
    g.add(t, s);
    scene.add(g);
    giants.push(Object.assign(g, { tower: t, face: s.userData.face, height: floors * FLOOR }));
    renderer.initTexture(s.userData.face.material.map);
    await pause();
  }

  // still under the clouds: each block is a video's cover extruded to its view count
  const small = videos.slice(labels.length).map(([id, views]) => ({ id, floors: floorsOf(views) }));
  const atlas = await new TextureLoader().loadAsync('/assets/covers/atlas.webp');
  atlas.colorSpace = SRGBColorSpace;
  atlas.anisotropy = 8;
  renderer.initTexture(atlas);
  await pause();
  const roof = new MeshBasicMaterial({ map: atlas });
  const plates = new InstancedMesh(box, concrete, small.reduce((n, v) => n + v.floors + 1, 0));
  const bodies = new InstancedMesh(box, steel, small.length);
  plates.frustumCulled = bodies.frustumCulled = false;
  const tops = small.map(({ id }, i) => {
    const geo = new PlaneGeometry(1.62, 0.885).rotateX(-Math.PI / 2), uv = geo.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setXY(k, ((i % 6) + uv.getX(k)) / 6, 1 - (Math.floor(i / 6) + 1 - uv.getY(k)) / 5);
    const top = new Mesh(geo, roof);
    top.userData.id = id;
    return top;
  });
  const ground = new Mesh(new PlaneGeometry(240, 240).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#a5a8a8', roughness: 1 }));
  const town = new Group().add(plates, bodies);
  scene.add(town, ground);
  scene.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  town.add(...tops);

  // scene -> half-res clouds -> screen
  const target = new WebGLRenderTarget(2, 2, { samples: 4, type: HalfFloatType, depthTexture: new DepthTexture(2, 2) });
  const low = new WebGLRenderTarget(2, 2, { type: HalfFloatType, depthBuffer: false });
  const pass = (fragmentShader, uniforms) => new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: screen, fragmentShader, depthTest: false,
    uniforms: { tDepth: { value: target.depthTexture }, uNear: { value: camera.near }, uFar: { value: camera.far }, ...uniforms },
  });
  const clouds = pass(cloudShader, {
    tPuff: { value: domes(256, 2, [[5, 0.55], [12, 0.28], [29, 0.17]]) }, tFray: { value: domes(32, 3, [[4, 0.65], [8, 0.35]]) },
    uInvProj: { value: camera.projectionMatrixInverse }, uCamWorld: { value: camera.matrixWorld }, uCam: { value: camera.position },
    uForward: { value: new Vector3() }, uSun: { value: sun.position.clone().normalize() }, uTime: time,
    uTower: { value: giants.map(() => new Vector3()) }, uOpen: { value: 0 }, uHole: { value: new Vector4() },
  });
  const blend = pass(blendShader, { tScene: { value: target.texture }, tCloud: { value: low.texture }, uLow: { value: new Vector2() } });
  const quad = new Mesh(new PlaneGeometry(2, 2)), flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new Scene().add(quad);

  // One camera mark per section: position, yaw, pitch, lens shift (fractions of the frame), and how far the clouds part.
  let W = 0, H = 0, marks = [], anchors = [];
  let quality = Math.min(devicePixelRatio, 1.75), cloudScale = 0.5, sized = '';
  function layout() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    const tall = W <= H;
    // The hero frame is a fixed composition, so it scales with whichever side is short.
    const unit = tall ? Math.min(H / 17, W / 7.4) : Math.min(H / 11.8, W / 19);
    const hero = H / unit / (2 * TAN);
    const spots = tall ? SPOTS.tall : SPOTS.wide.map(([x, z, turn]) => [(x * (hero - z)) / hero - 0.47, z, turn]);
    giants.forEach((g, i) => {
      const [x, z, turn] = spots[i];
      g.position.set(x, 0, z);
      g.tower.rotation.y = turn;
      clouds.uniforms.uTower.value[i].set(x, z, g.height);
    });

    const cols = tall ? 4 : 6, rows = Math.ceil(small.length / cols), cx = tall ? 0 : 1.6, cz = tall ? 10 : 9.2;
    let p = 0;
    small.forEach(({ floors }, i) => {
      const x = cx + ((i % cols) - (cols - 1) / 2) * 2.06, z = cz + (Math.floor(i / cols) - (rows - 1) / 2) * 1.62, h = floors * FLOOR;
      setBox(bodies, i, x, h / 2, z, 1.6, h, 0.865);
      for (let f = 0; f <= floors; f++) setBox(plates, p++, x, f * FLOOR, z, 1.68, f === floors ? 0.07 : 0.04, 0.945);
      tops[i].position.set(x, h + 0.04, z);
    });
    plates.instanceMatrix.needsUpdate = bodies.instanceMatrix.needsUpdate = true;
    clouds.uniforms.uHole.value.set(cx, cz + (tall ? 1.6 : 0), tall ? 6.4 : 8.8, tall ? 8.8 : 7.6);

    const back = tall ? Math.max(1.9, H / W) : Math.max(1, (1.6 * H) / W); // stand further off when the grid would not fit
    const close = (i, side) => {
      const [x, z] = spots[i], y = giants[i].height;
      if (tall) { // sign in the top half, copy underneath; stand back on shorter phones
        const dist = 15 + Math.min(4, Math.max(0, (2.16 - H / W) * 7));
        return { x, y: y + 2.2, z: z + dist, sy: 3.66 / dist - 0.415 };
      }
      const off = side * 4.6, dist = 10.8 * Math.max(1, back * 0.92);
      return { x: x - off, y: y + 1.75, z: z + dist, yaw: -Math.atan2(off, dist), sx: 0.2 * side };
    };
    marks = [
      { x: tall ? 0 : -0.47, y: 5.6, z: hero, sy: tall ? 0.06 : 0.22 },
      close(0, 1), close(1, -1), close(2, 1),
      tall
        ? { y: 2 + 14 * back, z: cz + 0.6 + 9.1 * back, pitch: -0.99, sy: 0.195, open: 1 }
        : { x: 1.6, y: 18.8 * back, z: 9 + 12.6 * back, pitch: -0.95, sx: 0.155, open: 1 },
    ].map((m) => ({ x: 0, yaw: 0, pitch: 0, sx: 0, sy: 0, open: 0, ...m }));
    anchors = stops.map((el) => {
      const r = el.getBoundingClientRect();
      return Math.max(0, r.top + scrollY + r.height / 2 - innerHeight / 2);
    });

    renderer.shadowMap.needsUpdate = true;
    // resizing clears the canvas, and phones fire resize whenever the address bar moves
    const size = [W, H, quality, cloudScale].join();
    if (size === sized) return;
    sized = size;
    const w = Math.round(W * quality), h = Math.round(H * quality);
    renderer.setPixelRatio(quality);
    renderer.setSize(W, H, false);
    target.setSize(w, h);
    low.setSize(Math.round(w * cloudScale), Math.round(h * cloudScale));
    blend.uniforms.uLow.value.set(low.width, low.height);
  }

  const now = {}, mouse = { x: 0, y: 0 }, drift = { x: 0, y: 0 };
  function aim(dt) {
    let i = 0;
    while (i < anchors.length - 2 && scrollY > anchors[i + 1]) i++;
    const f = ease(Math.min(1, Math.max(0, (scrollY - anchors[i]) / (anchors[i + 1] - anchors[i] || 1))));
    const follow = dt ? 1 - Math.exp(-dt * 7) : 1;
    for (const k in marks[0]) now[k] = lerp(now[k] ?? 0, lerp(marks[i][k], marks[i + 1][k], f), follow);
    for (const k in drift) drift[k] = lerp(drift[k], mouse[k], follow * 0.4);
    camera.position.set(now.x + drift.x * 0.7, now.y - drift.y * 0.25, now.z);
    camera.rotation.set(now.pitch, now.yaw + drift.x * 0.02, 0, 'YXZ');
    camera.aspect = W / H;
    camera.setViewOffset(W, H, -now.sx * W, -now.sy * H, W, H);
    camera.updateMatrixWorld();
    camera.getWorldDirection(clouds.uniforms.uForward.value);
    clouds.uniforms.uOpen.value = now.open;
    town.position.y = renderer.shadowMap.needsUpdate ? 0 : now.open - 1; // rises as the clouds part
    canvas.dispatchEvent(new CustomEvent('flight', { detail: { progress: i + f, horizon: 0.5 + now.sy } }));
  }

  function draw(material, to) {
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(sheet, flat);
  }
  let last = 0, visible = true, raf = 0, frames = 0, pace = 0;
  function frame(t) {
    raf = visible ? requestAnimationFrame(frame) : 0;
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
    last = t;
    time.value += dt;
    aim(dt);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    draw(clouds, low);
    draw(blend, null);
    // trade sharpness for speed on slower machines; a steady 30 fps (battery saver) is fine as it is
    pace = lerp(pace || dt, dt, 0.06);
    if (++frames > 80 && pace > 1 / 27 && quality * cloudScale > 0.31) {
      quality = Math.max(1, quality * 0.75);
      cloudScale = Math.max(0.3, cloudScale * 0.8);
      frames = pace = 0;
      layout();
    }
  }

  // covers are clickable wherever they are visible
  const ray = new Raycaster(), flight = canvas.closest('.flight'), faces = giants.map((g) => g.face);
  function under(e) {
    if (e.target.closest('a, button')) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    return ray.intersectObjects(now.open > 0.6 ? [...faces, ...tops] : faces, false)[0]?.object.userData.id;
  }
  flight.addEventListener('click', (e) => {
    const id = under(e);
    if (id) canvas.dispatchEvent(new CustomEvent('pick', { detail: id }));
  });
  flight.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
    flight.style.cursor = under(e) ? 'pointer' : '';
  }, { passive: true });

  // compile and warm up one pass at a time, then swap the stills for the live scene
  layout();
  aim(0);
  await pause();
  renderer.setRenderTarget(target);
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  for (const [material, to] of [[clouds, low], [blend, null]]) {
    await pause();
    quad.material = material;
    renderer.setRenderTarget(to);
    await renderer.compileAsync(sheet, flat);
    draw(material, to);
  }
  document.documentElement.classList.add('live');
  layout();

  addEventListener('resize', layout);
  const watcher = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    last = 0;
    if (visible && !raf) raf = requestAnimationFrame(frame);
  });
  watcher.observe(canvas);
  canvas.addEventListener('webglcontextlost', () => { // back to the stills
    cancelAnimationFrame(raf);
    watcher.disconnect();
    document.documentElement.classList.remove('live');
  });
  frame(performance.now());
}
