/* Vasant Kunj Residence — interactive 3D showcase for ArchiTECH Design.
   Procedural house, four times of day, floor-lift cutaway, linked plan. */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 899px)').matches;
const lowPower = mobile || matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;

const canvas = document.getElementById('stage');
const preloader = document.getElementById('preloader');
const fallback = document.getElementById('fallback');

function cloneLogos() {
  const tpl = document.getElementById('logo-lockup');
  document.querySelectorAll('[data-logo-slot]').forEach(slot => {
    slot.replaceChildren(tpl.content.cloneNode(true));
  });
}
cloneLogos();

const params = new URLSearchParams(location.search);
const skipIntro = params.get('skip') === '1' || reduceMotion;

/* ---------- data: one set of metres for the model, the plan and the camera ---------- */
const HOUSE = { w: 16.8, d: 13.2, wall: 0.28 };
const LEVELS = [
  { id: 'ground', name: 'Ground', y: 0.42, h: 3.32 },
  { id: 'first', name: 'First', y: 3.74, h: 3.22 },
  { id: 'second', name: 'Second', y: 6.96, h: 3.08 },
  { id: 'terrace', name: 'Terrace', y: 10.04, h: 1.15 }
];

const ROOMS = {
  ground: [
    { id: 'mandir', name: 'Mandir', x: -6.2, z: -4.2, w: 3.4, d: 3.6, copy: 'A quiet room off the vestibule, kept apart from the arrival.' },
    { id: 'vestibule', name: 'Vestibule', x: -2.6, z: -4.2, w: 3.2, d: 3.6, copy: 'The first room inside the columned porch.' },
    { id: 'living', name: 'Living room', x: 1.8, z: -3.0, w: 6.8, d: 5.8, copy: 'The double-height room the rest of the house gathers around. 23′ × 19′.' },
    { id: 'kitchen', name: 'Kitchen', x: 6.6, z: -4.0, w: 2.8, d: 4.0, copy: 'A working kitchen opening to the living room and the side court.' },
    { id: 'dining', name: 'Dining', x: 1.8, z: 2.0, w: 6.8, d: 3.8, copy: 'The dining table sits between the living room and the garden doors. 23′ × 15′3″.' },
    { id: 'master', name: 'Master bedroom', x: -5.4, z: 3.4, w: 5.0, d: 5.2, copy: 'The principal bedroom, with its lounge and dresser beside it. 15′2″ × 18′7″.' },
    { id: 'bedroom', name: 'Bedroom', x: 0.2, z: 4.6, w: 4.4, d: 3.2, copy: 'A ground-floor bedroom facing the rear sit-out. 13′7″ × 16′8″.' },
    { id: 'stair', name: 'Stair and lift', x: 6.2, z: 4.2, w: 3.6, d: 4.0, copy: 'One stair and lift core serves every level.' }
  ],
  first: [
    { id: 'lounge', name: 'Family lounge', x: -1.4, z: -2.4, w: 7.2, d: 5.4, copy: 'The family room above the living room, open to the front balcony. 19′5″ × 17′8″.' },
    { id: 'bed-a', name: 'Bedroom', x: -5.6, z: 2.6, w: 4.6, d: 5.0, copy: 'A first-floor bedroom with its own bath. 15′2″ × 16′8″.' },
    { id: 'bed-b', name: 'Bedroom', x: -0.6, z: 3.4, w: 4.4, d: 4.2, copy: 'A quieter bedroom on the garden side. 15′2″ × 13′9″.' },
    { id: 'bed-c', name: 'Bedroom', x: 4.8, z: 2.8, w: 4.4, d: 4.8, copy: 'The third bedroom on this floor, beside the stair. 13′7″ × 16′8″.' },
    { id: 'balcony', name: 'Front balcony', x: 1.2, z: -6.6, w: 10.4, d: 2.0, copy: 'The cantilevered balcony that wraps the front of the house.' }
  ],
  second: [
    { id: 'theatre', name: 'Home theatre', x: -4.6, z: -1.6, w: 5.2, d: 5.6, copy: 'A darkened room for films, set back from the terrace.' },
    { id: 'gaming', name: 'Gaming zone', x: 1.2, z: -1.2, w: 6.0, d: 5.2, copy: 'A shared room for the upper floor, open toward the terrace.' },
    { id: 'bed-d', name: 'Bedroom', x: 5.4, z: 3.2, w: 4.2, d: 4.4, copy: 'The upper bedroom, with a bath beside the stair. 13′7″ × 16′8″.' },
    { id: 'terrace-edge', name: 'Roof terrace', x: -3.2, z: 3.6, w: 6.4, d: 3.6, copy: 'The open terrace beside the upper rooms, planted at the parapet.' }
  ],
  terrace: [
    { id: 'terrace', name: 'Terrace', x: -1.6, z: 0.4, w: 10.8, d: 8.4, copy: 'The roof terrace: stone paving, a low parapet, and the garden below.' },
    { id: 'planters', name: 'Planters', x: 5.6, z: -3.4, w: 3.2, d: 3.0, copy: 'Planted beds along the terrace edge.' }
  ]
};

const PRESETS = {
  morning: {
    zenith: '#8fb4d8', horizon: '#f0d7b4', sun: '#ffe2b0', sunDir: [-0.72, 0.28, 0.42],
    sunInt: 2.15, hemiSky: '#ffe7c8', hemiGnd: '#cbb89a', hemiInt: 0.72,
    fill: '#d7e4f2', fillInt: 0.28, exposure: 1.02, glow: 0.18, lantern: 0.15,
    shadow: 0.28, fog: '#e7d3b8', stars: 0, glass: 0.22
  },
  afternoon: {
    zenith: '#6ea4d4', horizon: '#d7e4ef', sun: '#fff4dc', sunDir: [-0.28, 0.78, 0.38],
    sunInt: 2.55, hemiSky: '#f4f1ea', hemiGnd: '#d5c6ae', hemiInt: 0.82,
    fill: '#e8eef4', fillInt: 0.22, exposure: 1.0, glow: 0.04, lantern: 0.02,
    shadow: 0.34, fog: '#d5e0ea', stars: 0, glass: 0.16
  },
  dusk: {
    zenith: '#3d4d78', horizon: '#e39a62', sun: '#ffb067', sunDir: [0.78, 0.16, 0.28],
    sunInt: 1.15, hemiSky: '#c9a07a', hemiGnd: '#6a5344', hemiInt: 0.38,
    fill: '#6d5a78', fillInt: 0.16, exposure: 0.9, glow: 2.4, lantern: 2.2,
    shadow: 0.38, fog: '#c98462', stars: 0.15, glass: 0.42
  },
  night: {
    zenith: '#10182a', horizon: '#243044', sun: '#d5e2f6', sunDir: [-0.42, 0.48, -0.38],
    sunInt: 0.62, hemiSky: '#8ea0bc', hemiGnd: '#3a3228', hemiInt: 0.46,
    fill: '#6d7f9c', fillInt: 0.32, exposure: 0.96, glow: 2.6, lantern: 2.8,
    shadow: 0.4, fog: '#1c2838', stars: 1, glass: 0.55
  }
};

/* ---------- preloader: never blocks ---------- */
let introDone = false;
function finishIntro() {
  if (introDone) return;
  introDone = true;
  preloader.classList.add('is-done');
  preloader.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('intro-pending');
}
document.getElementById('pre-skip').addEventListener('click', finishIntro);
if (skipIntro) {
  preloader.querySelectorAll('.draw').forEach(p => { p.style.strokeDashoffset = '0'; });
  finishIntro();
} else {
  preloader.classList.add('is-drawing');
  preloader.querySelectorAll('.draw').forEach((path, i) => {
    path.style.animationDelay = `${Math.min(i * 0.07, 1.15)}s`;
  });
  setTimeout(finishIntro, 2800);
  setTimeout(finishIntro, 4200);
}

function showFallback() {
  finishIntro();
  fallback.classList.add('is-on');
  canvas.remove();
}
if (skipIntro) document.body.classList.remove('intro-pending');

if (!introDone) {
  await new Promise(resolve => {
    const id = setInterval(() => {
      if (introDone) {
        clearInterval(id);
        resolve();
      }
    }, 40);
  });
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance', alpha: false });
} catch (err) {
  showFallback();
}
if (!renderer.getContext()) {
  showFallback();
}

renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lowPower ? 1.4 : 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = lowPower ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = true;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
const porchLight = new THREE.PointLight(0xffc98a, 0, 16, 1.6);
porchLight.position.set(-3.2, 2.6, -8.2);
scene.add(porchLight);
pmrem.dispose();
scene.fog = new THREE.Fog('#d5e0ea', 96, 190);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 240);
const hemi = new THREE.HemisphereLight(0xf4f1ea, 0xd5c6ae, 0.82);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4dc, 2.55);
sun.castShadow = true;
const SM = lowPower ? 1024 : 2048;
sun.shadow.mapSize.set(SM, SM);
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 90 });
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 2.4;
scene.add(sun, sun.target);
sun.target.position.set(0, 2, 0);
const fill = new THREE.DirectionalLight(0xe8eef4, 0.22);
fill.position.set(8, 6, -10);
scene.add(fill);

/* ---------- procedural surfaces ---------- */
function canvasTex(draw, size = 512, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
function noise(ctx, size, alpha) {
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * alpha;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}
const plasterMap = canvasTex((ctx, s) => {
  ctx.fillStyle = '#efe4d2'; ctx.fillRect(0, 0, s, s); noise(ctx, s, 18);
}, 512, 3);
const stoneMap = canvasTex((ctx, s) => {
  ctx.fillStyle = '#d9cbb6'; ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(90,74,58,.28)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(i * s / 8, 0); ctx.lineTo(i * s / 8, s); ctx.stroke(); }
  for (let j = 0; j <= 8; j++) { ctx.beginPath(); ctx.moveTo(0, j * s / 8); ctx.lineTo(s, j * s / 8); ctx.stroke(); }
  noise(ctx, s, 12);
}, 512, 4);
const woodMap = canvasTex((ctx, s) => {
  ctx.fillStyle = '#b08968'; ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#a67c5d' : '#b89270';
    ctx.fillRect(0, i * s / 10, s, s / 10 - 1);
  }
  noise(ctx, s, 10);
}, 512, 2);
const grassMap = canvasTex((ctx, s) => {
  ctx.fillStyle = '#6f8a4e'; ctx.fillRect(0, 0, s, s); noise(ctx, s, 28);
}, 512, 18);

const mats = {
  plaster: new THREE.MeshStandardMaterial({ map: plasterMap, color: 0xf3eadc, roughness: 0.78, metalness: 0.02 }),
  plasterIn: new THREE.MeshStandardMaterial({ color: 0xcbb79e, roughness: 0.84 }),
  zoneA: new THREE.MeshStandardMaterial({ color: 0xd8c3a4, roughness: 0.8 }),
  zoneB: new THREE.MeshStandardMaterial({ color: 0xc9b08e, roughness: 0.8 }),
  stone: new THREE.MeshStandardMaterial({ map: stoneMap, color: 0xe4d5c0, roughness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ map: woodMap, color: 0xc4a07a, roughness: 0.62 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.38, metalness: 0.45 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x1a1917, roughness: 0.42, metalness: 0.55 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xa88752, roughness: 0.32, metalness: 0.82 }),
  column: new THREE.MeshStandardMaterial({ color: 0xf4eee4, roughness: 0.55 }),
  grass: new THREE.MeshStandardMaterial({ map: grassMap, color: 0x7d9a58, roughness: 0.95 }),
  hedge: new THREE.MeshStandardMaterial({ color: 0x4f6d3a, roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x5d7c42, roughness: 0.88 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6a5340, roughness: 0.95 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0xc4b09a, roughness: 0.9 }),
  fabric2: new THREE.MeshStandardMaterial({ color: 0x8d735c, roughness: 0.88 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xffd7a1, emissive: 0xffc27a, emissiveIntensity: 0.05, roughness: 0.6 }),
  lantern: new THREE.MeshStandardMaterial({ color: 0xffe1b0, emissive: 0xffc98a, emissiveIntensity: 0.1, roughness: 0.4 })
};
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0xb7cdd8, roughness: 0.05, metalness: 0.08, transparent: true, opacity: 0.42,
  transmission: lowPower ? 0 : 0.28, thickness: 0.18, envMapIntensity: 1.2
});

function box(w, h, d, mat, x, y, z, parent, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/* ---------- sky ---------- */
const skyUniforms = {
  uZenith: { value: new THREE.Color('#6ea4d4') },
  uHorizon: { value: new THREE.Color('#d7e4ef') },
  uSunDir: { value: new THREE.Vector3(-0.28, 0.78, 0.38) },
  uSunColor: { value: new THREE.Color('#fff4dc') },
  uStars: { value: 0 }
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(160, 32, 20),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uZenith, uHorizon, uSunDir, uSunColor;
      uniform float uStars;
      varying vec3 vDir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 0.85 + 0.18, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.62));
        float sun = pow(max(dot(d, normalize(uSunDir)), 0.0), 220.0);
        col += uSunColor * sun * 1.8;
        float haze = pow(1.0 - abs(d.y), 2.4);
        col = mix(col, uHorizon, haze * 0.28);
        if (uStars > 0.01 && d.y > 0.08) {
          float s = step(0.9965, hash(floor(d * 280.0)));
          col += vec3(0.85, 0.9, 1.0) * s * uStars;
        }
        gl_FragColor = vec4(col, 1.0);
      }`
  })
);
scene.add(sky);

/* ---------- landscape ---------- */
const ground = new THREE.Group();
scene.add(ground);
const lawn = new THREE.Mesh(new THREE.CircleGeometry(70, 48), mats.grass);
lawn.rotation.x = -Math.PI / 2;
lawn.receiveShadow = true;
ground.add(lawn);
const court = box(28, 0.08, 22, mats.stone, 0, 0.04, 1.2, ground, false);
court.receiveShadow = true;
const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(40, 34), new THREE.ShadowMaterial({ opacity: 0.32 }));
shadowCatcher.rotation.x = -Math.PI / 2;
shadowCatcher.position.y = 0.09;
shadowCatcher.receiveShadow = true;
ground.add(shadowCatcher);

function addTree(x, z, s) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 2.2 * s, 7), mats.trunk);
  trunk.position.y = 1.1 * s;
  trunk.castShadow = true;
  t.add(trunk);
  [[0, 2.5, 0, 1.15], [0.55, 2.3, 0.2, 0.8], [-0.5, 2.35, -0.15, 0.78], [0.1, 3.05, -0.25, 0.7]].forEach(([lx, ly, lz, ls]) => {
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(ls * s, 1), mats.leaf);
    c.position.set(lx * s, ly * s, lz * s);
    c.castShadow = true;
    t.add(c);
  });
  t.position.set(x, 0, z);
  ground.add(t);
}
[[-20, -3, 1.15], [-17, 4, 1.35], [-14, 11, 1.15], [14, -7, 1.4], [16, 3, 1.6], [13, 11, 1.25], [-8, 14, 1.1], [7, 14.5, 1.2], [2, -18, 1.2]].forEach(p => addTree(...p));
for (let i = -10; i <= 10; i += 1.3) {
  box(1.05, 0.55, 0.45, mats.hedge, i, 0.32, 10.6, ground);
}
box(34, 1.4, 0.28, mats.plaster, 0, 0.7, 16.4, ground);
[[-34, -54, 5, 6], [-22, -58, 6, 7.5], [18, -56, 5.5, 6.5], [32, -50, 4.5, 5.5], [40, -42, 4, 5]].forEach(([x, z, w, h]) => {
  box(w, h, w * 0.7, new THREE.MeshStandardMaterial({ color: 0xc4b7a6, roughness: 0.92 }), x, h / 2, z, ground, false);
});

/* ---------- residence ---------- */
const house = new THREE.Group();
scene.add(house);
const floorGroups = LEVELS.map(() => {
  const g = new THREE.Group();
  house.add(g);
  return g;
});
const interiors = LEVELS.map(() => {
  const g = new THREE.Group();
  g.visible = false;
  house.add(g);
  return g;
});
const glowMats = [mats.glow, mats.lantern];
const windowGlows = [];

function addWindow(parent, x, y, z, w, h, rotY) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  box(w + 0.16, h + 0.16, 0.1, mats.plaster, 0, 0, -0.02, g, false);
  const frame = box(w, h, 0.08, mats.frame, 0, 0, 0.02, g);
  frame.castShadow = false;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, h - 0.12), glassMat);
  glass.position.z = 0.07;
  g.add(glass);
  const mullV = box(0.04, h - 0.14, 0.05, mats.frame, 0, 0, 0.06, g, false);
  const mullH = box(w - 0.14, 0.04, 0.05, mats.frame, 0, 0, 0.06, g, false);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x3a2a1c, toneMapped: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, h - 0.2), glowMat);
  glow.position.z = 0.045;
  glowMat.side = THREE.DoubleSide;
  g.add(glow);
  windowGlows.push(glowMat);
  parent.add(g);
  return g;
}

function addLantern(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  box(0.12, 0.22, 0.12, mats.iron, 0, 0, 0, g, false);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.1), mats.lantern);
  lamp.position.y = -0.02;
  g.add(lamp);
  parent.add(g);
}

function addColumn(parent, x, z, h) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.22, 16), mats.column);
  base.position.y = 0.53;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, h, 18), mats.column);
  shaft.position.y = 0.64 + h / 2;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.18, 16), mats.column);
  cap.position.y = 0.64 + h + 0.08;
  [base, shaft, cap].forEach(m => { m.castShadow = true; m.receiveShadow = true; g.add(m); });
  parent.add(g);
}

function addCornice(parent, w, d, y, x = 0, z = 0) {
  const t = 0.22;
  box(w, 0.16, t, mats.plaster, x, y, z - d / 2 + t / 2, parent, false);
  box(w, 0.16, t, mats.plaster, x, y, z + d / 2 - t / 2, parent, false);
  box(t, 0.16, d, mats.plaster, x - w / 2 + t / 2, y, z, parent, false);
  box(t, 0.16, d, mats.plaster, x + w / 2 - t / 2, y, z, parent, false);
}

function addRail(parent, x, z, w, rotY, y) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  box(w, 0.05, 0.05, mats.iron, 0, 0.92, 0, g, false);
  const n = Math.max(4, Math.round(w / 0.28));
  for (let i = 0; i <= n; i++) {
    const px = -w / 2 + (i * w) / n;
    box(0.03, 0.9, 0.03, mats.iron, px, 0.45, 0, g, false);
  }
  parent.add(g);
}

function buildShell() {
  const W = HOUSE.w, D = HOUSE.d, t = HOUSE.wall;
  // plinth
  box(W + 0.5, 0.42, D + 0.5, mats.stone, 0, 0.21, 0, floorGroups[0]);

  // ground walls
  const g0 = floorGroups[0];
  const y0 = 0.42 + 3.32 / 2;
  box(W, 3.32, t, mats.plaster, 0, y0, -D / 2, g0);
  box(W, 3.32, t, mats.plaster, 0, y0, D / 2, g0);
  box(t, 3.32, D, mats.plaster, -W / 2, y0, 0, g0);
  box(t, 3.32, D, mats.plaster, W / 2, y0, 0, g0);
  // porch slab and columns
  box(8.4, 0.28, 3.4, mats.stone, -3.4, 3.62, -D / 2 - 1.5, g0);
  box(8.6, 0.16, 3.6, mats.plaster, -3.4, 3.82, -D / 2 - 1.5, g0);
  [[-6.6, -D / 2 - 2.6], [-3.6, -D / 2 - 2.6], [-0.6, -D / 2 - 2.6]].forEach(([x, z]) => addColumn(g0, x, z, 2.85));
  const front = -D / 2 - t / 2 - 0.12;
  const back = D / 2 + t / 2 + 0.12;
  const right = W / 2 + t / 2 + 0.12;
  const left = -W / 2 - t / 2 - 0.12;
  addWindow(g0, -6.5, 2.15, front, 1.7, 2.45, Math.PI);
  addWindow(g0, 1.5, 2.2, front, 2.8, 2.6, Math.PI);
  addWindow(g0, 5.7, 2.15, front, 1.8, 2.45, Math.PI);
  addWindow(g0, right, 2.15, -2.4, 1.7, 2.35, Math.PI / 2);
  addWindow(g0, right, 2.15, 2.2, 1.8, 2.35, Math.PI / 2);
  addWindow(g0, left, 2.15, 1.6, 1.5, 2.2, -Math.PI / 2);
  addWindow(g0, -2.2, 2.15, back, 2.0, 2.3, 0);
  addLantern(g0, -7.5, 2.55, front - 0.08);
  addLantern(g0, 7.5, 2.55, front - 0.08);
  addLantern(g0, 0.1, 2.55, front - 0.08);
  // cornice
  addCornice(g0, W + 0.35, D + 0.35, 3.7);

  // first floor + cantilevered balcony
  const g1 = floorGroups[1];
  const y1 = 3.74 + 3.22 / 2;
  box(W + 2.4, 0.28, D + 2.6, mats.stone, 0.4, 3.74, -0.4, g1);
  box(W, 3.22, t, mats.plaster, 0, y1, -D / 2, g1);
  box(W, 3.22, t, mats.plaster, 0, y1, D / 2, g1);
  box(t, 3.22, D, mats.plaster, -W / 2, y1, 0, g1);
  box(t, 3.22, D, mats.plaster, W / 2, y1, 0, g1);
  addRail(g1, 0.2, -D / 2 - 1.35, 14.6, 0, 3.88);
  addRail(g1, W / 2 + 1.15, 0.2, 10.4, Math.PI / 2, 3.88);
  addWindow(g1, -5.8, 5.4, front, 1.6, 2.3, Math.PI);
  addWindow(g1, -2.5, 5.45, front, 2.4, 2.5, Math.PI);
  addWindow(g1, 2.1, 5.45, front, 2.6, 2.5, Math.PI);
  addWindow(g1, 6.1, 5.4, front, 1.6, 2.3, Math.PI);
  addWindow(g1, right, 5.4, 1.2, 1.9, 2.3, Math.PI / 2);
  addWindow(g1, left, 5.4, -1.4, 1.5, 2.2, -Math.PI / 2);
  addLantern(g1, -7.3, 5.75, front - 0.08);
  addLantern(g1, 7.3, 5.75, front - 0.08);
  addCornice(g1, W + 0.3, D + 0.3, 6.92);

  // second floor, set back
  const g2 = floorGroups[2];
  const y2 = 6.96 + 3.08 / 2;
  box(W - 1.6, 0.26, D - 1.2, mats.stone, 0.6, 6.96, 0.3, g2);
  box(W - 2.2, 3.08, t, mats.plaster, 0.7, y2, -D / 2 + 0.7, g2);
  box(W - 2.2, 3.08, t, mats.plaster, 0.7, y2, D / 2 - 0.5, g2);
  box(t, 3.08, D - 1.4, mats.plaster, -W / 2 + 1.1, y2, 0.2, g2);
  box(t, 3.08, D - 1.4, mats.plaster, W / 2 - 0.4, y2, 0.2, g2);
  const secondFront = -D / 2 + 0.7 - t / 2 - 0.12;
  addWindow(g2, -3.4, 8.5, secondFront, 1.45, 2.05, Math.PI);
  addWindow(g2, 0.3, 8.5, secondFront, 1.45, 2.05, Math.PI);
  addWindow(g2, 4.1, 8.55, secondFront, 1.6, 2.15, Math.PI);
  addLantern(g2, -5.4, 8.75, secondFront - 0.08);
  addCornice(g2, W - 1.8, D - 0.8, 10.02, 0.6, 0.3);

  // terrace
  const g3 = floorGroups[3];
  box(W - 1.4, 0.18, D - 0.6, mats.stone, 0.5, 10.12, 0.2, g3);
  box(W - 1.4, 0.85, 0.16, mats.plaster, 0.5, 10.58, -D / 2 + 0.4, g3);
  box(W - 1.4, 0.85, 0.16, mats.plaster, 0.5, 10.58, D / 2 - 0.2, g3);
  box(0.16, 0.85, D - 0.6, mats.plaster, -W / 2 + 1.2, 10.58, 0.2, g3);
  box(0.16, 0.85, D - 0.6, mats.plaster, W / 2 - 0.2, 10.58, 0.2, g3);
  box(1.4, 0.42, 0.7, mats.hedge, 5.4, 10.42, -3.2, g3);
  box(1.4, 0.42, 0.7, mats.hedge, 5.4, 10.42, -1.6, g3);
}

function furnish(levelIndex, rooms, y) {
  const g = interiors[levelIndex];
  const floor = box(HOUSE.w - 0.5, 0.06, HOUSE.d - 0.5, mats.wood, 0, y + 0.04, 0, g, false);
  box(HOUSE.w - 0.42, 0.02, HOUSE.d - 0.42, mats.stone, 0, y + 0.01, 0, g, false);
  floor.receiveShadow = true;
  rooms.forEach((room, ri) => {
    box(Math.max(1.2, room.w - 0.28), 0.03, Math.max(1.2, room.d - 0.28), ri % 2 ? mats.zoneA : mats.zoneB, room.x, y + 0.09, room.z, g, false);
    // low partitions so the plan reads when the floor is open
    const h = levelIndex === 3 ? 0.28 : 1.28;
    box(room.w, h, 0.12, mats.plasterIn, room.x, y + h / 2, room.z - room.d / 2, g, false);
    box(0.12, h, room.d, mats.plasterIn, room.x - room.w / 2, y + h / 2, room.z, g, false);
    if (levelIndex === 3) return;
    if (/living|lounge|dining|gaming|theatre/.test(room.id) || /Living|lounge|Dining|Gaming|theatre/i.test(room.name)) {
      box(2.4, 0.46, 1.0, mats.fabric, room.x - 0.6, y + 0.3, room.z + 0.4, g);
      box(2.4, 0.62, 0.2, mats.fabric2, room.x - 0.6, y + 0.58, room.z + 0.82, g);
      box(1.2, 0.1, 0.75, mats.wood, room.x + 0.9, y + 0.4, room.z - 0.2, g);
    } else if (/bed|master/.test(room.id) || /Bedroom|Master/.test(room.name)) {
      box(2.0, 0.42, 2.3, mats.fabric, room.x, y + 0.28, room.z, g);
      box(2.0, 0.18, 0.42, mats.fabric2, room.x, y + 0.54, room.z - 0.88, g);
    } else if (room.id === 'kitchen') {
      box(2.4, 0.95, 0.75, mats.stone, room.x, y + 0.52, room.z, g);
    } else if (room.id === 'stair') {
      for (let i = 0; i < 8; i++) box(1.3, 0.16, 0.34, mats.stone, room.x, y + 0.12 + i * 0.18, room.z - 1.2 + i * 0.28, g);
    } else if (room.id === 'vestibule' || room.id === 'mandir') {
      box(1.1, 0.72, 0.42, mats.wood, room.x, y + 0.42, room.z, g);
    }
    const cove = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.4, room.w * 0.4), 0.04, 0.12), mats.glow.clone());
    cove.position.set(room.x, y + 2.4, room.z);
    g.add(cove);
    windowGlows.push(cove.material);
  });
}

buildShell();
LEVELS.forEach((level, i) => furnish(i, ROOMS[level.id], level.y));

/* ---------- state ---------- */
const state = {
  floor: null,
  room: null,
  time: PRESETS[params.get('time')] ? params.get('time') : 'afternoon',
  lift: [0, 0, 0, 0],
  drawer: false
};
const HERO = mobile
  ? { radius: 82, phi: 1.18, target: new THREE.Vector3(0.1, -3.2, 0.2) }
  : { radius: 36, phi: 1.36, target: new THREE.Vector3(0, 3.4, -0.6) };
const cam = {
  theta: Math.PI - 0.62,
  phi: HERO.phi,
  radius: HERO.radius,
  target: HERO.target.clone(),
  goalTheta: Math.PI - 0.62,
  goalPhi: HERO.phi,
  goalRadius: HERO.radius,
  goalTarget: HERO.target.clone(),
  flying: 0
};

const floorBar = document.getElementById('floors');
const timeBar = document.getElementById('times');
const markersEl = document.getElementById('markers');
const planSvg = document.getElementById('plan-svg');
const planTitle = document.getElementById('plan-title');
const planCaption = document.getElementById('plan-caption');
const roomCard = document.getElementById('room-card');

function setPressed(bar, attr, value) {
  [...bar.querySelectorAll('button')].forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset[attr] === value)));
}

function buildControls() {
  const whole = document.createElement('button');
  whole.className = 'floor-btn';
  whole.type = 'button';
  whole.dataset.floor = '';
  whole.textContent = 'House';
  whole.setAttribute('aria-pressed', 'true');
  whole.addEventListener('click', () => selectFloor(null));
  floorBar.append(whole);
  LEVELS.forEach(level => {
    const b = document.createElement('button');
    b.className = 'floor-btn';
    b.type = 'button';
    b.dataset.floor = level.id;
    b.textContent = level.name;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => selectFloor(level.id));
    floorBar.append(b);
  });
  [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['dusk', 'Dusk'], ['night', 'Night']].forEach(([id, label]) => {
    const b = document.createElement('button');
    b.className = 'time-btn';
    b.type = 'button';
    b.dataset.time = id;
    b.textContent = label;
    b.setAttribute('aria-pressed', String(id === state.time));
    b.addEventListener('click', () => setTime(id));
    timeBar.append(b);
  });
}
buildControls();

function currentRooms() {
  return state.floor ? ROOMS[state.floor] : [];
}
function roomById(id) {
  return currentRooms().find(r => r.id === id) || Object.values(ROOMS).flat().find(r => r.id === id);
}

function drawPlan() {
  const floorId = state.floor || 'ground';
  const rooms = ROOMS[floorId];
  planTitle.textContent = `${LEVELS.find(l => l.id === floorId).name} floor`;
  const minX = -9, maxX = 9, minZ = -8, maxZ = 8;
  const sx = x => ((x - minX) / (maxX - minX)) * 200 + 10;
  const sz = z => ((z - minZ) / (maxZ - minZ)) * 160 + 10;
  planSvg.replaceChildren();
  rooms.forEach(room => {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const x = sx(room.x - room.w / 2);
    const y = sz(room.z - room.d / 2);
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', Math.max(8, sx(room.x + room.w / 2) - x));
    rect.setAttribute('height', Math.max(8, sz(room.z + room.d / 2) - y));
    rect.setAttribute('class', 'plan-room' + (state.room === room.id ? ' is-active' : ''));
    rect.setAttribute('tabindex', '0');
    rect.setAttribute('role', 'button');
    rect.setAttribute('aria-label', room.name);
    rect.addEventListener('click', () => selectRoom(room.id));
    rect.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectRoom(room.id); } });
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('x', sx(room.x));
    label.setAttribute('y', sz(room.z));
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('class', 'plan-label');
    label.textContent = room.name;
    planSvg.append(rect, label);
  });
}

function rebuildMarkers() {
  markersEl.replaceChildren();
  if (!state.floor) return;
  currentRooms().forEach(room => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'marker' + (state.room === room.id ? ' is-active' : '');
    b.dataset.room = room.id;
    b.textContent = room.name;
    b.addEventListener('click', () => selectRoom(room.id));
    markersEl.append(b);
  });
}

function flyTo(target, radius, phi, theta) {
  cam.goalTarget.copy(target);
  cam.goalRadius = radius;
  cam.goalPhi = phi;
  cam.goalTheta = theta;
  cam.flying = 1;
}

function selectFloor(id) {
  state.floor = id;
  state.room = null;
  roomCard.classList.remove('is-open');
  document.body.classList.remove('room-open');
  setPressed(floorBar, 'floor', id || '');
  const idx = id ? LEVELS.findIndex(l => l.id === id) : -1;
  interiors.forEach((g, i) => { g.visible = i === idx; });
  document.body.classList.toggle('floor-open', idx >= 0);
  rebuildMarkers();
  drawPlan();
  if (idx < 0) {
    flyTo(HERO.target.clone(), HERO.radius, mobile ? HERO.phi : 1.34, Math.PI - 0.7);
    planCaption.textContent = 'Choose a floor, then a room.';
    document.getElementById('plan-panel').classList.remove('is-open');
  } else {
    flyTo(new THREE.Vector3(-0.4, LEVELS[idx].y + 4.6, 0.6), mobile ? 58 : 44, 0.78, Math.PI - 0.42);
    planCaption.textContent = 'The same room is marked on this plan.';
    document.getElementById('plan-panel').classList.add('is-open');
  }
}

function selectRoom(id) {
  const room = roomById(id);
  if (!room) return;
  if (!state.floor) {
    const found = Object.entries(ROOMS).find(([, rooms]) => rooms.some(r => r.id === id));
    if (found) selectFloor(found[0]);
  }
  state.room = id;
  const level = LEVELS.find(l => l.id === state.floor) || LEVELS[0];
  flyTo(new THREE.Vector3(room.x, level.y + 1.5, room.z), mobile ? 12 : 11, 0.92, 0.55);
  roomCard.classList.add('is-open');
  document.body.classList.add('room-open');
  document.getElementById('room-floor').textContent = level.name;
  document.getElementById('room-name').textContent = room.name;
  document.getElementById('room-copy').textContent = room.copy;
  planCaption.textContent = room.name;
  rebuildMarkers();
  drawPlan();
  if (mobile) document.getElementById('plan-panel').classList.add('is-open');
}

function setTime(id) {
  state.time = id;
  setPressed(timeBar, 'time', id);
}

document.getElementById('room-back').addEventListener('click', () => {
  state.room = null;
  roomCard.classList.remove('is-open');
  document.body.classList.remove('room-open');
  if (state.floor) selectFloor(state.floor);
});
document.getElementById('room-book').addEventListener('click', () => openDrawer());
document.getElementById('plan-toggle').addEventListener('click', () => {
  const panel = document.getElementById('plan-panel');
  const open = !panel.classList.contains('is-open');
  panel.classList.toggle('is-open', open);
  document.getElementById('plan-toggle').setAttribute('aria-expanded', String(open));
});

/* ---------- drawer ---------- */
const drawer = document.getElementById('drawer');
const scrim = document.getElementById('drawer-scrim');
function openDrawer() {
  state.drawer = true;
  drawer.hidden = false;
  scrim.hidden = false;
  requestAnimationFrame(() => { drawer.classList.add('is-open'); scrim.classList.add('is-open'); });
  document.getElementById('f-name').focus();
}
function closeDrawer() {
  state.drawer = false;
  drawer.classList.remove('is-open');
  scrim.classList.remove('is-open');
  setTimeout(() => { if (!state.drawer) { drawer.hidden = true; scrim.hidden = true; } }, 420);
}
document.getElementById('open-drawer').addEventListener('click', openDrawer);
document.getElementById('drawer-close').addEventListener('click', closeDrawer);
document.getElementById('thanks-close').addEventListener('click', closeDrawer);
scrim.addEventListener('click', closeDrawer);
document.getElementById('consult-form').addEventListener('submit', e => {
  e.preventDefault();
  const name = document.getElementById('f-name').value.trim();
  const email = document.getElementById('f-email').value.trim();
  const eName = document.getElementById('e-name');
  const eEmail = document.getElementById('e-email');
  eName.hidden = true; eEmail.hidden = true;
  let ok = true;
  if (!name) { eName.hidden = false; eName.textContent = 'Please add a name.'; ok = false; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { eEmail.hidden = false; eEmail.textContent = 'Please add an email the studio can read.'; ok = false; }
  if (!ok) return;
  document.getElementById('form-block').classList.add('is-hidden');
  document.getElementById('thanks').classList.add('is-open');
  document.getElementById('thanks-name').textContent = `, ${name.split(' ')[0]}`;
});

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (state.drawer) closeDrawer();
    else if (state.room) document.getElementById('room-back').click();
    else if (state.floor) selectFloor(null);
  }
});

/* ---------- orbit ---------- */
const pointer = { down: false, x: 0, y: 0, moved: false, id: null };
canvas.addEventListener('pointerdown', e => {
  pointer.down = true; pointer.moved = false; pointer.x = e.clientX; pointer.y = e.clientY; pointer.id = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!pointer.down) return;
  const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
  if (Math.hypot(dx, dy) > 3) pointer.moved = true;
  cam.theta -= dx * 0.005;
  cam.phi = THREE.MathUtils.clamp(cam.phi + dy * 0.004, 0.28, 1.42);
  cam.goalTheta = cam.theta;
  cam.goalPhi = cam.phi;
  pointer.x = e.clientX; pointer.y = e.clientY;
});
canvas.addEventListener('pointerup', () => { pointer.down = false; });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  cam.radius = THREE.MathUtils.clamp(cam.radius + e.deltaY * 0.02, 7, 96);
  cam.goalRadius = cam.radius;
}, { passive: false });

let pinch = 0;
canvas.addEventListener('touchstart', e => {
  if (e.touches.length === 2) pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
}, { passive: true });
canvas.addEventListener('touchmove', e => {
  if (e.touches.length === 2) {
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    if (pinch) {
      cam.radius = THREE.MathUtils.clamp(cam.radius * (pinch / d), 7, 96);
      cam.goalRadius = cam.radius;
    }
    pinch = d;
  }
}, { passive: true });

/* ---------- lighting ---------- */
const live = {
  zenith: new THREE.Color(PRESETS.afternoon.zenith),
  horizon: new THREE.Color(PRESETS.afternoon.horizon),
  sun: new THREE.Color(PRESETS.afternoon.sun),
  sunDir: new THREE.Vector3().fromArray(PRESETS.afternoon.sunDir),
  fog: new THREE.Color(PRESETS.afternoon.fog),
  sunInt: PRESETS.afternoon.sunInt,
  hemiInt: PRESETS.afternoon.hemiInt,
  fillInt: PRESETS.afternoon.fillInt,
  exposure: PRESETS.afternoon.exposure,
  glow: PRESETS.afternoon.glow,
  lantern: PRESETS.afternoon.lantern,
  shadow: PRESETS.afternoon.shadow,
  stars: PRESETS.afternoon.stars,
  glass: PRESETS.afternoon.glass
};
function lerpLighting(dt) {
  const p = PRESETS[state.time];
  const k = reduceMotion ? 1 : 1 - Math.exp(-3.4 * dt);
  live.zenith.lerp(new THREE.Color(p.zenith), k);
  live.horizon.lerp(new THREE.Color(p.horizon), k);
  live.sun.lerp(new THREE.Color(p.sun), k);
  live.sunDir.lerp(new THREE.Vector3().fromArray(p.sunDir), k);
  live.fog.lerp(new THREE.Color(p.fog), k);
  live.sunInt += (p.sunInt - live.sunInt) * k;
  live.hemiInt += (p.hemiInt - live.hemiInt) * k;
  live.fillInt += (p.fillInt - live.fillInt) * k;
  live.exposure += (p.exposure - live.exposure) * k;
  live.glow += (p.glow - live.glow) * k;
  live.lantern += (p.lantern - live.lantern) * k;
  live.shadow += (p.shadow - live.shadow) * k;
  live.stars += (p.stars - live.stars) * k;
  live.glass += (p.glass - live.glass) * k;
  skyUniforms.uZenith.value.copy(live.zenith);
  skyUniforms.uHorizon.value.copy(live.horizon);
  skyUniforms.uSunColor.value.copy(live.sun);
  skyUniforms.uSunDir.value.copy(live.sunDir).normalize();
  skyUniforms.uStars.value = live.stars;
  sun.color.copy(live.sun);
  sun.intensity = live.sunInt;
  sun.position.copy(live.sunDir).normalize().multiplyScalar(36);
  hemi.intensity = live.hemiInt;
  hemi.color.set(p.hemiSky);
  hemi.groundColor.set(p.hemiGnd);
  fill.intensity = live.fillInt;
  renderer.toneMappingExposure = live.exposure;
  scene.fog.color.copy(live.fog);
  scene.background = live.horizon;
  document.body.style.background = `#${live.horizon.getHexString()}`;
  mats.glow.emissiveIntensity = live.glow;
  mats.lantern.emissiveIntensity = live.lantern;
  porchLight.intensity = live.lantern * 1.4;
  windowGlows.forEach(m => {
    const warm = Math.min(1, live.glow / 2.4);
    m.color.setRGB(0.18 + warm * 0.82, 0.14 + warm * 0.62, 0.1 + warm * 0.28);
  });
  const nightish = state.time === 'night' || state.time === 'dusk';
  glassMat.opacity = nightish ? 0.82 : 0.46;
  glassMat.transmission = 0;
  glassMat.color.set(nightish ? 0xffc27a : 0xb7cdd8);
  glassMat.emissive = glassMat.emissive || new THREE.Color();
  glassMat.emissive.set(nightish ? 0xffb15a : 0x000000);
  glassMat.emissiveIntensity = nightish ? (state.time === 'night' ? 1.4 : 0.9) : 0;
  scene.environment = envTex;
  scene.environmentIntensity = state.time === 'night' ? 0.12 : 1;
  shadowCatcher.material.opacity = live.shadow;
  sun.shadow.radius = state.time === 'afternoon' ? 1.6 : 3.2;
}

/* ---------- frame ---------- */
const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
function resize() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
addEventListener('resize', resize);
resize();
drawPlan();

function applyCamera(dt) {
  const k = reduceMotion ? 1 : 1 - Math.exp(-7.5 * dt);
  if (!pointer.down) {
    cam.theta += (cam.goalTheta - cam.theta) * k;
    cam.phi += (cam.goalPhi - cam.phi) * k;
  }
  cam.radius += (cam.goalRadius - cam.radius) * k;
  cam.target.lerp(cam.goalTarget, k);
  const sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
  camera.position.set(
    cam.target.x + cam.radius * sp * Math.sin(cam.theta),
    cam.target.y + cam.radius * cp,
    cam.target.z + cam.radius * sp * Math.cos(cam.theta)
  );
  camera.lookAt(cam.target);
}

function applyLift(dt) {
  const idx = state.floor ? LEVELS.findIndex(l => l.id === state.floor) : -1;
  const k = reduceMotion ? 1 : 1 - Math.exp(-4.2 * dt);
  LEVELS.forEach((level, i) => {
    const extra = idx >= 0 && i > idx ? (i - idx) * 9.4 : 0;
    state.lift[i] += (extra - state.lift[i]) * k;
    floorGroups[i].position.y = state.lift[i];
    floorGroups[i].position.x = state.lift[i] * 0.12;
    floorGroups[i].position.z = state.lift[i] * 0.28;
    interiors[i].position.y = state.lift[i];
    interiors[i].position.z = 0;
    // hide the shell of a lifted floor's interior; keep exterior mass
    floorGroups[i].visible = true;
  });
}

function placeMarkers() {
  if (!state.floor) return;
  const idx = LEVELS.findIndex(l => l.id === state.floor);
  const y = LEVELS[idx].y + state.lift[idx] + 1.5;
  [...markersEl.children].forEach(el => {
    const room = roomById(el.dataset.room);
    if (!room) return;
    tmp.set(room.x, y, room.z).project(camera);
    const x = (tmp.x * 0.5 + 0.5) * innerWidth;
    const y2 = (-tmp.y * 0.5 + 0.5) * innerHeight;
    const visible = tmp.z < 1 && x > 20 && x < innerWidth - 20 && y2 > 70 && y2 < innerHeight - 90;
    el.style.display = visible ? 'block' : 'none';
    el.style.left = `${x}px`;
    el.style.top = `${y2}px`;
  });
}

function tick() {
  const dt = Math.min(0.25, clock.getDelta());
  lerpLighting(dt);
  applyLift(dt);
  applyCamera(dt);
  placeMarkers();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

if (!skipIntro) setTimeout(finishIntro, 2600);

const startFloor = params.get('floor');
const startRoom = params.get('room');
if (startFloor && ROOMS[startFloor]) selectFloor(startFloor);
if (startRoom) selectRoom(startRoom);

window.__showcase = {
  setTime,
  selectFloor,
  selectRoom,
  state,
  camera: () => ({
    x: camera.position.x, y: camera.position.y, z: camera.position.z,
    radius: cam.radius, phi: cam.phi, theta: cam.theta,
    tx: cam.target.x, ty: cam.target.y, tz: cam.target.z,
    lift: [...state.lift]
  }),
  ready: true
};
