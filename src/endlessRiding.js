/**
 * Route des Lacs · Endless Riding Parallax (MengTo/endless-riding-parallax) :
 * 1. Station cumulative unique (`distance += speed * dt`) -> route, roues, végétation recyclée, odomètre.
 * 2. Pool fini de décors de berge + modulo GPU (`distance % ROAD_PERIOD`) + cycle entier CPU pour seed stable.
 * 3. Un seul `landscapeGroup` (Lac, dunes, Église Saint-Sauveur, Mairie, Poste de Caton) synchronisé avec les ombres.
 * 4. Trajectoire fermée lisse de 140 s : x = 1.2*(1 - cos a), z = 12*sin a (continuité C1 à 140 s).
 * 5. Caméras Poursuite (Chase), Latérale Parallaxe 10:1 (Side) et Basse + contact roues vérifié à y = 0.
 */
import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement (design.md § Texte)
import './buttonSystem.css';
import './uiTest.js';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tree } from 'ez-tree-core';
import { getBarkTexture, getLeafTexture } from './ezTreeTextures.js';
import { createSharedGltfLoader, loadLandmarks } from './landmarks.js';

const ROAD_PERIOD = 80;
const VISTA_PERIOD = 140;
const VERGE_SPAN = 220;
const VERGE_BEHIND = 34;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function vistaOffset(t) {
  const a = (2 * Math.PI * (((t % VISTA_PERIOD) + VISTA_PERIOD) % VISTA_PERIOD)) / VISTA_PERIOD;
  return [1.2 * (1 - Math.cos(a)), 12 * Math.sin(a)];
}

const AMBIANCES = {
  golden: {
    top: '#183049', mid: '#6e5c62', horizon: '#f1b36b',
    fog: '#c99768', fogDensity: 0.0044,
    sunCol: '#ffd599', sunInt: 2.8, sunPos: [95, 34, -85],
    hemiSky: '#ffe3bf', hemiGround: '#2f2924', hemiInt: 1.05,
    exposure: 1.08, lightsOn: false,
  },
  day: {
    top: '#1f5e9c', mid: '#67a9d4', horizon: '#d8ebf5',
    fog: '#b9d8e8', fogDensity: 0.0036,
    sunCol: '#fff8e8', sunInt: 3.0, sunPos: [70, 95, -55],
    hemiSky: '#d9f0ff', hemiGround: '#3d4537', hemiInt: 1.2,
    exposure: 1.04, lightsOn: false,
  },
  dusk: {
    top: '#091124', mid: '#233252', horizon: '#c46c5e',
    fog: '#1c283d', fogDensity: 0.0056,
    sunCol: '#ff966b', sunInt: 1.45, sunPos: [110, 14, -95],
    hemiSky: '#6b85b3', hemiGround: '#141923', hemiInt: 0.68,
    exposure: 0.96, lightsOn: true,
  },
};

const CAMERA_MODES = [
  { id: 'chase', label: 'Poursuite', pos: [0, 3.3, 9.6], look: [0, 1.35, -16], fov: 46 },
  { id: 'side',  label: 'Latérale 10:1', pos: [-14.2, 2.75, 1.4], look: [18, 2.2, -3.5], fov: 42 },
  { id: 'low',   label: 'Contact Roues', pos: [-4.4, 0.86, 2.2], look: [0, 0.58, 0.0], fov: 42 },
];

const VEHICLES = [
  { id: 'cabrio', label: 'Cabriolet Sanguinet', file: '/models/car_sanguinet_cabrio.glb', len: 4.18, facePlusZ: false },
  { id: 'golf',   label: 'VW Golf R',           file: '/models/explorer_car.glb',         len: 4.55, facePlusZ: true },
  { id: 'ferrari', label: 'Ferrari Testarossa', file: '/models/car_ferrari_testarossa.glb', len: 4.48, facePlusZ: true },
  { id: 'moto',   label: 'Moto Côte Landaise',  file: null, len: 2.25, facePlusZ: true },
];

// Texture procédurale haute netteté de la route D652 (asphalte + lignes discontinues + bas-côté sable)
function makeRoadTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 1024;
  const ctx = cv.getContext('2d');

  // Enrobé granuleux
  ctx.fillStyle = '#2d3238';
  ctx.fillRect(0, 0, 512, 1024);
  const rnd = mulberry32(88421);
  for (let i = 0; i < 16000; i++) {
    const x = rnd() * 512;
    const y = rnd() * 1024;
    const g = 34 + Math.floor(rnd() * 34);
    ctx.fillStyle = `rgba(${g},${g + 2},${g + 5},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Bandes de roulement légèrement lustrées
  ctx.fillStyle = 'rgba(18, 22, 26, 0.24)';
  ctx.fillRect(110, 0, 88, 1024);
  ctx.fillRect(314, 0, 88, 1024);

  // Rives de chaussée continues
  ctx.fillStyle = 'rgba(238, 236, 224, 0.82)';
  ctx.fillRect(28, 0, 8, 1024);
  ctx.fillRect(476, 0, 8, 1024);

  // Axe médian discontinu (4 traits par période de 80 m -> 20 m par cycle)
  ctx.fillStyle = 'rgba(246, 240, 218, 0.90)';
  for (let k = 0; k < 4; k++) {
    ctx.fillRect(251, k * 256 + 44, 10, 128);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeSandTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 512;
  const ctx = cv.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#c8b384');
  grad.addColorStop(0.32, '#9a8f63');
  grad.addColorStop(1, '#364d36');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);
  const rnd = mulberry32(41901);
  for (let i = 0; i < 5500; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,244,210,0.09)' : 'rgba(20,30,18,0.11)';
    ctx.fillRect(rnd() * 256, rnd() * 512, 2, 3);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// Moto procédurale légère (roues tournantes alignées exactement sur y = 0)
function buildMotorcycle() {
  const g = new THREE.Group();
  const wheels = [];
  const wheelR = 0.34;
  const tireMat = new THREE.MeshStandardMaterial({ color: '#181b1e', roughness: 0.85, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#d7dde3', roughness: 0.25, metalness: 0.88 });
  const paintMat = new THREE.MeshStandardMaterial({ color: '#c84b31', roughness: 0.26, metalness: 0.55 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#242b33', roughness: 0.42, metalness: 0.72 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#2b2019', roughness: 0.82, metalness: 0.04 });

  const makeWheel = (zPos) => {
    const wg = new THREE.Group();
    // Légère empreinte pneu (-0.015 m) pour contact franc avec le bitume y = 0
    wg.position.set(0, wheelR - 0.015, zPos);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(wheelR - 0.065, 0.065, 12, 28), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR - 0.125, 0.022, 8, 24), rimMat);
    rim.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.13, 12), rimMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(tire, rim, hub);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.015, (wheelR - 0.12) * 2, 0.015), rimMat);
      sp.rotation.x = (i * Math.PI) / 6;
      wg.add(sp);
    }
    g.add(wg);
    wheels.push(wg);
  };
  makeWheel(-0.76);
  makeWheel(0.76);
  // Ombre de contact douce au sol sous la moto (y = 0.008)
  const contactAO = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 2.25),
    new THREE.MeshBasicMaterial({ color: '#05080c', transparent: true, opacity: 0.42, depthWrite: false }),
  );
  contactAO.rotation.x = -Math.PI / 2;
  contactAO.position.set(0, 0.008, 0);
  g.add(contactAO);

  // Châssis, moteur, réservoir, selle, fourche, guidon, phare & feu arrière
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.34, 0.56), darkMetal);
  engine.position.set(0, 0.46, 0.02);
  engine.castShadow = true;
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.42, 8, 14), paintMat);
  tank.rotation.x = Math.PI / 2 - 0.18;
  tank.position.set(0, 0.80, -0.18);
  tank.castShadow = true;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.58), seatMat);
  seat.position.set(0, 0.76, 0.36);
  seat.castShadow = true;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.36), paintMat);
  tail.position.set(0, 0.78, 0.74);
  tail.rotation.x = 0.14;
  g.add(engine, tank, seat, tail);

  for (const sx of [-0.09, 0.09]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 8), rimMat);
    fork.position.set(sx, 0.64, -0.58);
    fork.rotation.x = -0.36;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.92, 10), rimMat);
    pipe.rotation.x = Math.PI / 2 - 0.08;
    pipe.position.set(sx * 1.65, 0.34, 0.34);
    g.add(fork, pipe);
  }

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 8), darkMetal);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.98, -0.44);
  const headlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 14, 10),
    new THREE.MeshStandardMaterial({ color: '#fff6d6', emissive: '#ffdf9e', emissiveIntensity: 1.6, roughness: 0.15 }),
  );
  headlight.position.set(0, 0.84, -0.68);
  const taillight = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.045, 0.03),
    new THREE.MeshStandardMaterial({ color: '#ff3b30', emissive: '#ff2d20', emissiveIntensity: 1.8 }),
  );
  taillight.position.set(0, 0.81, 0.93);
  g.add(bar, headlight, taillight);

  g.userData.wheels = wheels;
  g.userData.wheelRadius = wheelR;
  g.userData.isMoto = true;
  return g;
}

const canvas = document.getElementById('ride-canvas');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const fog = new THREE.FogExp2(AMBIANCES.golden.fog, AMBIANCES.golden.fogDensity);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.25, 620);

// Ciel dégradé atmosphérique
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTop: { value: new THREE.Color(AMBIANCES.golden.top) },
    uMid: { value: new THREE.Color(AMBIANCES.golden.mid) },
    uHorizon: { value: new THREE.Color(AMBIANCES.golden.horizon) },
    uSunDir: { value: new THREE.Vector3(...AMBIANCES.golden.sunPos).normalize() },
  },
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 uTop, uMid, uHorizon, uSunDir;
    varying vec3 vDir;
    void main() {
      float h = clamp(vDir.y, 0.0, 1.0);
      vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
      col = mix(col, uTop, smoothstep(0.20, 0.72, h));
      float sun = pow(max(dot(normalize(vDir), uSunDir), 0.0), 28.0);
      col += pow(vec3(1.0, 0.88, 0.65), vec3(2.2)) * sun * 0.75;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(520, 32, 20), skyMat));

const pmremGen = new THREE.PMREMGenerator(renderer);
pmremGen.compileEquirectangularShader();
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 14), skyMat));
let envRT = null;

const hemi = new THREE.HemisphereLight(AMBIANCES.golden.hemiSky, AMBIANCES.golden.hemiGround, AMBIANCES.golden.hemiInt);
scene.add(hemi);

const sunLight = new THREE.DirectionalLight(AMBIANCES.golden.sunCol, AMBIANCES.golden.sunInt);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 260;
sunLight.shadow.camera.left = -45;
sunLight.shadow.camera.right = 45;
sunLight.shadow.camera.top = 45;
sunLight.shadow.camera.bottom = -45;
sunLight.shadow.bias = -0.00018;
sunLight.shadow.normalBias = 0.02;
scene.add(sunLight);
scene.add(sunLight.target);

// ---------- 1. ROUTE & ACCOTEMENTS (repère fixe y = 0, défilement modulo GPU `distance % ROAD_PERIOD`)
const roadTex = makeRoadTexture();
roadTex.repeat.set(1, 4); // 320 m / 80 m = 4 répétitions exactes
const roadMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(8.6, ROAD_PERIOD * 4),
  new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.82, metalness: 0.05 }),
);
roadMesh.rotation.x = -Math.PI / 2;
roadMesh.position.set(0, 0, -ROAD_PERIOD * 1.5);
roadMesh.receiveShadow = true;
scene.add(roadMesh);

const sandTex = makeSandTexture();
sandTex.repeat.set(4, 16);
for (const side of [-1, 1]) {
  const verge = new THREE.Mesh(
    new THREE.PlaneGeometry(34, ROAD_PERIOD * 4),
    new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.95, metalness: 0.01 }),
  );
  verge.rotation.x = -Math.PI / 2;
  verge.position.set(side * (4.3 + 17), -0.02, -ROAD_PERIOD * 1.5);
  verge.receiveShadow = true;
  scene.add(verge);
}

// ---------- 2. PANORAMA LOINTAIN UNIFIÉ (`landscapeGroup` : Lac, Dunes, Église, Mairie, Caton)
const landscapeGroup = new THREE.Group();
scene.add(landscapeGroup);

// Nappe miroir du lac de Cazaux-Sanguinet (à droite x = +38..+340 m)
const lakeMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(...AMBIANCES.golden.sunPos).normalize() },
    uSkyHoriz: { value: new THREE.Color(AMBIANCES.golden.horizon) },
    uFogColor: { value: new THREE.Color(AMBIANCES.golden.fog) },
    uFogDensity: { value: AMBIANCES.golden.fogDensity },
  },
  vertexShader: `
    varying vec3 vW;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vW = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform float uTime, uFogDensity;
    uniform vec3 uSunDir, uSkyHoriz, uFogColor;
    varying vec3 vW;
    void main() {
      vec3 V = normalize(cameraPosition - vW);
      float w1 = sin(vW.z * 0.28 + uTime * 1.2 + vW.x * 0.14);
      float w2 = cos(vW.x * 0.34 - uTime * 0.9 + vW.z * 0.18);
      vec3 N = normalize(vec3((w1 + w2) * 0.025, 1.0, (w1 - w2) * 0.025));
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 deep = pow(vec3(0.05, 0.18, 0.25), vec3(2.2));
      vec3 col = mix(deep, uSkyHoriz * 0.82, clamp(fres * 0.85, 0.12, 0.86));
      vec3 H = normalize(uSunDir + V);
      col += pow(vec3(1.0, 0.88, 0.65), vec3(2.2)) * pow(max(dot(N, H), 0.0), 110.0) * 1.1;
      float d = length(cameraPosition - vW);
      float f = 1.0 - exp(-pow(d * uFogDensity, 2.0));
      col = mix(col, uFogColor, clamp(f, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
const lakePlane = new THREE.Mesh(new THREE.PlaneGeometry(360, 480), lakeMat);
lakePlane.rotation.x = -Math.PI / 2;
lakePlane.position.set(192, -0.35, -75);
landscapeGroup.add(lakePlane);

// Rive lointaine & dunes boisées (horizon ~120–240 m)
{
  const duneGeo = new THREE.PlaneGeometry(240, 440, 48, 64);
  duneGeo.rotateX(-Math.PI / 2);
  const pos = duneGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const rise = Math.max(0, (x + 110) * 0.075);
    const hills = Math.sin(z * 0.025) * 4.5 + Math.cos(x * 0.04 - z * 0.018) * 3.0;
    pos.setY(i, Math.max(-0.5, rise + hills * Math.min(1, rise * 0.2)));
  }
  duneGeo.computeVertexNormals();
  const duneMesh = new THREE.Mesh(
    duneGeo,
    new THREE.MeshStandardMaterial({ color: '#273d31', roughness: 0.94, metalness: 0.02 }),
  );
  duneMesh.position.set(220, 0, -75);
  landscapeGroup.add(duneMesh);
}

// Presqu'île d'ancrage pour les monuments de Sanguinet à ~100 m (repère de parallaxe 10:1!)
{
  const promGeo = new THREE.CylinderGeometry(42, 54, 2.8, 28);
  const prom = new THREE.Mesh(
    promGeo,
    new THREE.MeshStandardMaterial({ color: '#46583d', roughness: 0.92 }),
  );
  prom.position.set(104, -0.9, -22);
  prom.receiveShadow = true;
  landscapeGroup.add(prom);
}

// ---------- 3. CHARGEMENT DRACO : MONUMENTS LOINTAINS + POOL FINI BORD DE ROUTE + VÉHICULES
const loader = createSharedGltfLoader();

async function loadFirstMesh(url) {
  const gltf = await loader.loadAsync(url);
  let m = null;
  gltf.scene.traverse(o => { if (!m && o.isMesh) m = o; });
  if (!m) return null;
  let geo = m.geometry.clone();
  if (!geo.attributes.normal) {
    try { geo = toCreasedNormals(geo, Math.PI / 5); } catch { geo.computeVertexNormals(); }
  }
  geo.computeBoundingBox();
  const mat = m.material || new THREE.MeshStandardMaterial({
    vertexColors: Boolean(geo.attributes.color),
    color: geo.attributes.color ? '#ffffff' : '#8b7e6a',
    roughness: 0.78,
    metalness: 0.08,
  });
  return { geo, mat };
}

function buildEzPineAsset(seed = 44166) {
  const t = new Tree();
  t.loadFromJson({
    seed,
    type: 'deciduous',
    bark: { type: 'pine', tint: 0xd8c3b2, flatShading: false, textured: true, textureScale: { x: 1, y: 2 } },
    branch: {
      levels: 1,
      angle: { 1: 66, 2: 48 },
      children: { 0: 5, 1: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.015 },
      gnarliness: { 0: 0.05, 1: 0.08 },
      length: { 0: 34, 1: 12.5 },
      radius: { 0: 1.15, 1: 0.56 },
      sections: { 0: 4, 1: 2 },
      segments: { 0: 4, 1: 3 },
      start: { 1: 0.60 },
      taper: { 0: 0.52, 1: 0.68 },
      twist: { 0: 0.04, 1: 0.05 },
    },
    leaves: { type: 'pine', billboard: 'double', angle: 28, count: 5, start: 0.12, size: 8.8, sizeVariance: 0.36, tint: 0x9ab88a, alphaTest: 0.36 },
    trellis: { enabled: false },
  });
  const trunkGeo = t.branchesMesh.geometry.clone();
  const leafGeo = t.leavesMesh.geometry.clone();
  t.branchesMesh.geometry.dispose();
  t.leavesMesh.geometry.dispose();
  trunkGeo.computeBoundingBox();
  leafGeo.computeBoundingBox();
  const bb = trunkGeo.boundingBox.clone().union(leafGeo.boundingBox);
  const h = Math.max(0.01, bb.max.y - bb.min.y);
  const s = 12.8 / h;
  const y0 = bb.min.y;
  for (const g of [trunkGeo, leafGeo]) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i) * s, (p.getY(i) - y0) * s, p.getZ(i) * s);
    }
    p.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  const trunkMat = new THREE.MeshStandardMaterial({
    map: getBarkTexture('pine', 'color', { x: 1, y: 2 }),
    color: '#d4b8a4',
    roughness: 0.92,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    map: getLeafTexture('pine'),
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.84,
  });
  import('./foliageTreeUpgrade.js').then(m => m.upgradeTreeSets({ pine: { trunkGeo, crownGeo: leafGeo, trunkMat, crownMat: leafMat, scaleY: 12.8, scaleXZ: 4.2 } })).catch(() => {});
  return { trunkGeo, trunkMat, leafGeo, leafMat, boundingBox: trunkGeo.boundingBox.clone().union(leafGeo.boundingBox) };
}

// Monuments de Sanguinet texturés PBR dans `landscapeGroup` à ~100 m (repère de parallaxe 10:1!)
loadLandmarks(url => fetch(url)).then(lms => {
  const placements = [
    { key: 'eglise_saint_sauveur', x: 102, y: 0.4, z: -24, rotY: -1.1, scale: 1.05 },
    { key: 'mairie_sanguinet',     x: 112, y: 0.4, z: -64, rotY: -1.5, scale: 0.95 },
    { key: 'poste_secours_caton',  x: 68,  y: 0.0, z: 24,  rotY: -1.4, scale: 1.15 },
  ];
  for (const item of placements) {
    const src = lms[item.key];
    if (!src) continue;
    const obj = src.clone(true);
    obj.position.set(item.x, item.y, item.z);
    obj.rotation.y = item.rotY;
    obj.scale.setScalar(item.scale);
    landscapeGroup.add(obj);
  }
}).catch(err => console.warn('[EndlessRiding] Landmarks:', err));

// Pool fini recyclé de bord de route (pins maritimes EZ-Tree à ~10 m + lampadaires + ganivelles + bornes)
const vergePools = [];
const dummy = new THREE.Object3D();
const PINE_LEAF_TINTS = [
  new THREE.Color('#7a9984'),
  new THREE.Color('#8da67d'),
  new THREE.Color('#aab87a'),
  new THREE.Color('#bfd082'),
];

function registerVergePool(asset, count, { sideMode, xMin, xMax, scaleMin, scaleMax, yawFixed = null, useVertexColor = false }) {
  if (!asset) return;
  let inst = null;
  let instSecondary = null;
  let minY = 0;

  if (asset.trunkGeo && asset.leafGeo) {
    inst = new THREE.InstancedMesh(asset.trunkGeo, asset.trunkMat, count);
    instSecondary = new THREE.InstancedMesh(asset.leafGeo, asset.leafMat, count);
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      tint.copy(PINE_LEAF_TINTS[i % PINE_LEAF_TINTS.length]);
      instSecondary.setColorAt(i, tint);
    }
    if (instSecondary.instanceColor) instSecondary.instanceColor.needsUpdate = true;
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    instSecondary.castShadow = true;
    instSecondary.receiveShadow = true;
    instSecondary.frustumCulled = false;
    scene.add(inst, instSecondary);
    minY = asset.boundingBox ? asset.boundingBox.min.y : 0;
  } else {
    const mat = useVertexColor
      ? new THREE.MeshStandardMaterial({
          vertexColors: Boolean(asset.geo.attributes.color),
          color: asset.geo.attributes.color ? '#ffffff' : '#3a543a',
          roughness: 0.88,
          metalness: 0.04,
        })
      : asset.mat;
    inst = new THREE.InstancedMesh(asset.geo, mat, count);
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    scene.add(inst);
    minY = asset.geo.boundingBox ? asset.geo.boundingBox.min.y : 0;
  }

  const slots = Array.from({ length: count }, (_, i) => ({
    baseOffset: (i / count) * VERGE_SPAN,
    side: sideMode === 'both' ? (i % 2 === 0 ? -1 : 1) : sideMode,
    lastCycle: -999999,
    x: 0, sx: 1, sy: 1, sz: 1, ry: 0,
  }));

  vergePools.push({ inst, instSecondary, slots, minY, xMin, xMax, scaleMin, scaleMax, yawFixed, seedBase: count * 997 + xMin * 31 });
}

function updateVergePools(dist) {
  for (const pool of vergePools) {
    for (let i = 0; i < pool.slots.length; i++) {
      const slot = pool.slots[i];
      const total = dist + slot.baseOffset;
      const cycle = Math.floor(total / VERGE_SPAN);
      const rem = ((total % VERGE_SPAN) + VERGE_SPAN) % VERGE_SPAN;
      const z = rem - (VERGE_SPAN - VERGE_BEHIND);

      // Seed déterministe basé sur l'indice de cycle entier (Règle 2 du skill)
      if (cycle !== slot.lastCycle) {
        slot.lastCycle = cycle;
        const r = mulberry32((cycle * 73856093) ^ (i * 19349663) ^ pool.seedBase);
        slot.x = slot.side * (pool.xMin + r() * (pool.xMax - pool.xMin));
        const sc = pool.scaleMin + r() * (pool.scaleMax - pool.scaleMin);
        slot.sx = sc * (0.92 + r() * 0.16);
        slot.sy = sc * (0.90 + r() * 0.24);
        slot.sz = sc * (0.92 + r() * 0.16);
        slot.ry = pool.yawFixed !== null ? pool.yawFixed : r() * Math.PI * 2;
      }

      dummy.position.set(slot.x, -pool.minY * slot.sy - 0.04, z);
      dummy.rotation.set(0, slot.ry, 0);
      dummy.scale.set(slot.sx, slot.sy, slot.sz);
      dummy.updateMatrix();
      pool.inst.setMatrixAt(i, dummy.matrix);
      if (pool.instSecondary) pool.instSecondary.setMatrixAt(i, dummy.matrix);
    }
    pool.inst.instanceMatrix.needsUpdate = true;
    if (pool.instSecondary) pool.instSecondary.instanceMatrix.needsUpdate = true;
  }
}

{
  const ezPineEast = buildEzPineAsset(44166);
  const ezPineWest = buildEzPineAsset(77319);
  registerVergePool(ezPineEast, 22, { sideMode: 1, xMin: 8.8, xMax: 13.5, scaleMin: 0.78, scaleMax: 1.12 });
  registerVergePool(ezPineWest, 46, { sideMode: -1, xMin: 8.5, xMax: 27.5, scaleMin: 0.82, scaleMax: 1.28 });
}

Promise.all([
  loadFirstMesh('/models/lampadaire_promenade.glb'),
  loadFirstMesh('/models/ganivelle_module.glb'),
  loadFirstMesh('/models/borne_bois.glb'),
]).then(([lamp, ganivelle, borne]) => {
  registerVergePool(lamp, 12, { sideMode: -1, xMin: 5.1, xMax: 5.1, scaleMin: 1.0, scaleMax: 1.0, yawFixed: Math.PI * 0.5, useVertexColor: false });
  registerVergePool(ganivelle, 26, { sideMode: 1, xMin: 5.4, xMax: 5.4, scaleMin: 1.0, scaleMax: 1.0, yawFixed: Math.PI * 0.5, useVertexColor: false });
  registerVergePool(borne, 16, { sideMode: 1, xMin: 4.7, xMax: 4.7, scaleMin: 1.0, scaleMax: 1.0, useVertexColor: false });
  updateVergePools(distance);
}).catch(err => console.warn('[EndlessRiding] Verge pools:', err));

// ---------- 4. VÉHICULE ANCRÉ SUR LA CHAUSSÉE (y = 0, indépendant de `landscapeGroup`)
const vehicleRoot = new THREE.Group();
scene.add(vehicleRoot);

// Phares additifs + halo sur chaussée pour le mode Crépuscule (0 SpotLight shader overhead)
const headlightPoolGroup = (() => {
  const grp = new THREE.Group();
  grp.visible = false;
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 112, 4, 32, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 244, 210, 0.55)');
  g.addColorStop(0.45, 'rgba(255, 234, 182, 0.22)');
  g.addColorStop(1.0, 'rgba(255, 224, 160, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const poolTex = new THREE.CanvasTexture(cv);
  poolTex.colorSpace = THREE.SRGBColorSpace;
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex, transparent: true, opacity: 0.85, depthWrite: false,
    blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 18.0).rotateX(-Math.PI / 2), poolMat);
  poolMesh.position.set(0, 0.03, -10.8);
  const coneGeo = new THREE.ConeGeometry(1.15, 11.5, 12, 1, true);
  coneGeo.translate(0, -5.75, 0);
  coneGeo.rotateX(Math.PI * 0.5 - 0.08);
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#fff1cc', transparent: true, opacity: 0.09, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  for (const sx of [-0.62, 0.62]) {
    const beam = new THREE.Mesh(coneGeo, coneMat);
    beam.position.set(sx, 0.68, -1.75);
    grp.add(beam);
  }
  grp.add(poolMesh);
  return grp;
})();
vehicleRoot.add(headlightPoolGroup);

const vehicleCache = new Map();
let activeVehicle = null;

async function selectVehicle(id) {
  const spec = VEHICLES.find(v => v.id === id) || VEHICLES[0];
  let obj = vehicleCache.get(spec.id);
  if (!obj) {
    if (!spec.file) {
      obj = buildMotorcycle();
    } else {
      const gltf = await loader.loadAsync(spec.file);
      const m = gltf.scene;
      const b0 = new THREE.Box3().setFromObject(m);
      const s0 = b0.getSize(new THREE.Vector3());
      const wrap = new THREE.Group();
      wrap.add(m);
      if (s0.x > s0.z) m.rotation.y = Math.PI * 0.5;
      if (spec.facePlusZ) m.rotation.y += Math.PI; // orienter l'avant vers -Z (sens de marche)
      wrap.updateMatrixWorld(true);
      const b1 = new THREE.Box3().setFromObject(wrap);
      const s1 = b1.getSize(new THREE.Vector3());
      const sc = spec.len / Math.max(s1.z, s1.x, 0.001);
      wrap.scale.setScalar(sc);
      wrap.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(wrap);
      const c2 = b2.getCenter(new THREE.Vector3());
      // Contact roues exact sur y = 0 (chaussée)
      wrap.position.set(-c2.x, -b2.min.y, -c2.z);
      wrap.traverse(o => {
        if (!o.isMesh) return;
        if (o.geometry && !o.geometry.attributes.normal) {
          try { o.geometry = toCreasedNormals(o.geometry, Math.PI / 5); } catch { o.geometry.computeVertexNormals(); }
        }
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        let isGlassMesh = false;
        const upgraded = mats.map(m => {
          if (!m || !m.isMeshStandardMaterial) return m;
          const tag = `${m.name || ''} ${o.name || ''}`;
          const isGlass = /glass|window|windshield|vitr/i.test(tag) && !/redglass|taillight|headlight/i.test(tag);
          const isBody = !isGlass && (/carpaint|paint|body|shell|hood|door|fender|roof|ext/i.test(tag)
            || (!m.transparent && m.opacity > 0.95 && m.roughness < 0.52 && (m.color.r + m.color.g + m.color.b) > 0.22));
          if (isGlass) {
            isGlassMesh = true;
            return new THREE.MeshStandardMaterial({
              color: m.color, map: m.map, transparent: true,
              opacity: Math.min(m.opacity < 0.92 ? m.opacity : 0.34, 0.42),
              roughness: 0.10, metalness: 0.08, envMapIntensity: 1.75, depthWrite: false,
            });
          }
          if (isBody) {
            return new THREE.MeshStandardMaterial({
              color: m.color, map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap,
              roughness: Math.max(0.16, Math.min(m.roughness, 0.24)), metalness: Math.max(m.metalness, 0.55),
              envMapIntensity: 1.65,
            });
          }
          m.envMapIntensity = Math.max(m.envMapIntensity || 1, 1.35);
          return m;
        });
        o.material = Array.isArray(o.material) ? upgraded : upgraded[0];
        o.castShadow = !isGlassMesh;
        o.receiveShadow = true;
      });
      obj = new THREE.Group();
      obj.add(wrap);
      obj.userData.wheelRadius = 0.34;
    }
    vehicleCache.set(spec.id, obj);
  }
  vehicleRoot.children.filter(c => c !== headlightPoolGroup).forEach(c => vehicleRoot.remove(c));
  vehicleRoot.add(obj);
  activeVehicle = obj;
}
selectVehicle('cabrio').catch(err => console.warn('[EndlessRiding] Vehicle:', err));

// ---------- 5. ÉTAT DE SIMULATION, CONTRÔLES & AMBIANCES
let distance = 0;         // Règle 1 : station cumulative en mètres
let vistaTime = 0;        // Temps de boucle panorama (0..140 s)
let targetSpeedKmh = 72;  // Vitesse de croisière par défaut
let speedMs = targetSpeedKmh / 3.6;
let laneX = 1.65;         // Voie de droite
let targetLaneX = 1.65;
let camIdx = 0;
let paused = false;
let currentAmbiance = 'golden';

const keys = new Set();
window.addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.code === 'KeyC') setCameraMode((camIdx + 1) % CAMERA_MODES.length);
  if (e.code === 'Space') { e.preventDefault(); togglePause(); }
});
window.addEventListener('keyup', e => keys.delete(e.code));

const hudSpeed = document.getElementById('hud-speed');
const hudOdo = document.getElementById('hud-odo');
const hudLoop = document.getElementById('hud-loop');
const speedRange = document.getElementById('speed-range');
const pauseBtn = document.getElementById('btn-pause');

function applyAmbiance(name) {
  const a = AMBIANCES[name] || AMBIANCES.golden;
  currentAmbiance = name;
  skyMat.uniforms.uTop.value.set(a.top);
  skyMat.uniforms.uMid.value.set(a.mid);
  skyMat.uniforms.uHorizon.value.set(a.horizon);
  skyMat.uniforms.uSunDir.value.set(...a.sunPos).normalize();
  lakeMat.uniforms.uSunDir.value.set(...a.sunPos).normalize();
  lakeMat.uniforms.uSkyHoriz.value.set(a.horizon);
  lakeMat.uniforms.uFogColor.value.set(a.fog);
  lakeMat.uniforms.uFogDensity.value = a.fogDensity;
  fog.color.set(a.fog);
  fog.density = a.fogDensity;
  sunLight.color.set(a.sunCol);
  sunLight.intensity = a.sunInt;
  hemi.color.set(a.hemiSky);
  hemi.groundColor.set(a.hemiGround);
  hemi.intensity = a.hemiInt;
  renderer.toneMappingExposure = a.exposure;
  headlightPoolGroup.visible = Boolean(a.lightsOn);
  const nextRT = pmremGen.fromScene(envScene, 0.03);
  scene.environment = nextRT.texture;
  scene.environmentIntensity = name === 'dusk' ? 0.52 : 0.72;
  envRT?.dispose?.();
  envRT = nextRT;
  document.querySelectorAll('[data-amb]').forEach(b => b.classList.toggle('active', b.dataset.amb === name));
}
applyAmbiance('golden');

const curCamPos = new THREE.Vector3(...CAMERA_MODES[0].pos);
const curCamLook = new THREE.Vector3(...CAMERA_MODES[0].look);

function setCameraMode(idx) {
  camIdx = idx;
  document.querySelectorAll('[data-cam]').forEach((b, i) => b.classList.toggle('active', i === idx));
}

function togglePause() {
  paused = !paused;
  if (pauseBtn) {
    pauseBtn.textContent = paused ? 'Lecture' : 'Pause';
    pauseBtn.classList.toggle('active', paused);
  }
}

document.querySelectorAll('[data-cam]').forEach((b, i) => b.addEventListener('click', () => setCameraMode(i)));
document.querySelectorAll('[data-veh]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('[data-veh]').forEach(n => n.classList.toggle('active', n === b));
  selectVehicle(b.dataset.veh);
}));
document.querySelectorAll('[data-amb]').forEach(b => b.addEventListener('click', () => applyAmbiance(b.dataset.amb)));
speedRange?.addEventListener('input', () => { targetSpeedKmh = Number(speedRange.value); });
pauseBtn?.addEventListener('click', togglePause);
document.getElementById('btn-test-seam')?.addEventListener('click', () => { vistaTime = 138.0; });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

// ---------- 6. BOUCLE TEMPS RÉEL (60 FPS)
let lastT = performance.now();
const goalPos = new THREE.Vector3();
const goalLook = new THREE.Vector3();

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;

  if (!paused) {
    // Contrôles clavier vitesse & voie
    if (keys.has('ArrowUp') || keys.has('KeyW')) targetSpeedKmh = Math.min(130, targetSpeedKmh + 45 * dt);
    if (keys.has('ArrowDown') || keys.has('KeyS')) targetSpeedKmh = Math.max(0, targetSpeedKmh - 65 * dt);
    if (keys.has('ArrowLeft') || keys.has('KeyA')) targetLaneX = Math.max(-2.1, targetLaneX - 4.2 * dt);
    if (keys.has('ArrowRight') || keys.has('KeyD')) targetLaneX = Math.min(2.1, targetLaneX + 4.2 * dt);
    if (speedRange && (keys.has('ArrowUp') || keys.has('KeyW') || keys.has('ArrowDown') || keys.has('KeyS'))) {
      speedRange.value = String(Math.round(targetSpeedKmh));
    }

    const wantMs = (reducedMotion ? Math.min(targetSpeedKmh, 36) : targetSpeedKmh) / 3.6;
    speedMs += (wantMs - speedMs) * (1 - Math.exp(-dt * 4.5));
    distance += speedMs * dt;
    vistaTime += dt;
  }

  // Règle 2 : décalage GPU modulo ROAD_PERIOD (précision constante même après 24 h)
  const modRoad = ((distance % ROAD_PERIOD) + ROAD_PERIOD) % ROAD_PERIOD;
  roadTex.offset.y = modRoad / ROAD_PERIOD;
  sandTex.offset.y = (modRoad / ROAD_PERIOD) * 4;
  updateVergePools(distance);

  // Règle 3 & 4 : un seul `landscapeGroup` sur la boucle fermée 140 s + ombres synchronisées dans la même frame
  const [vx, vz] = vistaOffset(vistaTime);
  landscapeGroup.position.set(vx, 0, vz);
  const amb = AMBIANCES[currentAmbiance];
  sunLight.target.position.set(laneX + vx * 0.15, 0, vz * 0.15);
  sunLight.position.set(amb.sunPos[0] + vx * 0.15, amb.sunPos[1], amb.sunPos[2] + vz * 0.15);
  sunLight.target.updateMatrixWorld();
  lakeMat.uniforms.uTime.value = vistaTime;

  // Règle 5 : véhicule & roues ancrés sur la chaussée y = 0 (indépendant du panorama)
  const prevLane = laneX;
  laneX += (targetLaneX - laneX) * (1 - Math.exp(-dt * 7));
  const steerVel = (laneX - prevLane) / Math.max(dt, 0.001);
  vehicleRoot.position.set(laneX, 0, 0);
  vehicleRoot.rotation.z = activeVehicle?.userData?.isMoto
    ? THREE.MathUtils.clamp(-steerVel * 0.08, -0.28, 0.28)
    : THREE.MathUtils.clamp(-steerVel * 0.015, -0.05, 0.05);
  vehicleRoot.rotation.y = THREE.MathUtils.clamp(-steerVel * 0.03, -0.10, 0.10);
  if (activeVehicle?.userData?.wheels) {
    const rot = -distance / (activeVehicle.userData.wheelRadius || 0.34);
    for (const w of activeVehicle.userData.wheels) w.rotation.x = rot;
  }

  // Caméra amortie (Poursuite / Latérale 10:1 / Contact Roues centrée sur le véhicule)
  const mode = CAMERA_MODES[camIdx];
  const xTrackPos = camIdx === 0 ? laneX * 0.72 : (camIdx === 2 ? laneX : 0);
  const xTrackLook = camIdx === 0 ? laneX * 0.45 : (camIdx === 2 ? laneX : 0);
  goalPos.set(mode.pos[0] + xTrackPos, mode.pos[1], mode.pos[2]);
  goalLook.set(mode.look[0] + xTrackLook, mode.look[1], mode.look[2]);
  const camAlpha = reducedMotion ? 1 : 1 - Math.exp(-dt * 6.5);
  curCamPos.lerp(goalPos, camAlpha);
  curCamLook.lerp(goalLook, camAlpha);
  camera.position.copy(curCamPos);
  const wantFov = mode.fov + (camIdx === 0 ? Math.min(7, (speedMs / 36) * 6) : 0);
  if (Math.abs(camera.fov - wantFov) > 0.04) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, wantFov, camAlpha);
    camera.updateProjectionMatrix();
  }
  camera.lookAt(curCamLook);

  // Télémétrie HUD
  if (hudSpeed) hudSpeed.textContent = String(Math.round(speedMs * 3.6));
  if (hudOdo) hudOdo.textContent = `${(distance / 1000).toFixed(2).replace('.', ',')} km`;
  if (hudLoop) hudLoop.textContent = `${(vistaTime % VISTA_PERIOD).toFixed(1).replace('.', ',')} / 140 s`;

  renderer.render(scene, camera);
}
requestAnimationFrame(tick);
