import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement (design.md § Texte)
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { createLandesMaquetteEnv } from './environment.js';
import { createIGNBuildings, createSoundingCursor, createTransectTool } from './sceneObjects.js';
import { createArchaeologyLayer } from './archaeology.js';
import { createBeaurivageScenery } from './beaurivageProps.js';
import { createSanguinetPortsScenery } from './sanguinetPortsProps.js';
import { createRoadsAndCycleways } from './roadsLayer.js';
import { createAsphaltSurface } from './surfaces.js';
import { decoratePoi, selectPoiEl, POI_COLORS } from './poiLabel.js';
import { createSmoothFlight, createClickPing } from './cameraFlight.js';
import { clampControlTargetBounds } from './sceneControlsRig.js';
import { createAdaptiveQuality } from './quality.js';
import { createHeightfieldPicker } from './maquettePerf.js';
import {
  createViewShift, setupMaquetteTopBar,
  createPoiProjector, createInteractiveProfileChart, fillArcheoCard,
  syncLegendPalette, createIdleThrottle, mountMaquetteQuickActions,
  bindMaquetteAccessibility,
  DRY_LEGEND_STOPS, NATURAL_LEGEND_STOPS,
} from './maquetteUi.js';
import {
  createMaquetteLoader, createDepthRamp, configureOrthoTextures,
  createMaquetteCutawayShell, createWaterSliceUpdater,
} from './maquetteBlock.js';
import {
  createTweenBank, installPageTransitions,
  playMaquetteArrival, initSlidingSegmentedControls,
} from './transitions.js';
import { setupMaquetteXR } from './webxrMode.js';
import './uiRefresh.css';
import './buttonSystem.css';
requestAnimationFrame(() => import('./uiTest.js'));
import './rangeFill.js';

// ---------- Tracked asset loader (reuses existing .gz & .webp files from public/data)
const { wireLoad, loadBar, fetchT, loadOrtho } = createMaquetteLoader({
  label: 'Chargement de la maquette…',
  focusBox: { cx: 3050, cz: -850, len: 4200, wid: 1680, theta: (9.5 * Math.PI) / 180 },
});

const orthoPromise = Promise.all(['ortho_wide', 'ortho_sanguinet', 'ortho_ports'].map(loadOrtho));

const [
  zoneMeta, zoneDepthBuf, zoneSdfBuf, zoneReliefBuf,
  gourgueMeta, gourgueDepthBuf,
  buildingsAll, wideMeta, sangMeta, portsMeta, waterLevelData,
  beaurivageTreesAll, sangPortsTreesAll, roadsCyclewaysData,
] = await Promise.all([
  fetchT('/data/zone.json').then(r => r.json()),
  fetchT('/data/zone_depth_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/zone_sdf_i16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/zone_relief_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/depth_gourgue.json').then(r => r.json()),
  fetchT('/data/depth_gourgue_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/buildings.json').then(r => r.json()),
  fetchT('/data/ortho_wide.json').then(r => r.json()),
  fetchT('/data/ortho_sanguinet.json').then(r => r.json()),
  fetchT('/data/ortho_ports.json').then(r => r.json()),
  fetchT('/data/water_level.json').then(r => r.json()).catch(() => ({ ngf: 20.70, refNgf: 20.70 })),
  fetchT('/data/beaurivage_trees.json').then(r => r.json()).catch(() => []),
  fetchT('/data/sanguinet_ports_trees.json').then(r => r.json()).catch(() => []),
  fetchT('/data/roads_cycleways.json').then(r => r.json()).catch(() => ({ main: [], local: [], cycle: [] })),
]);

const [orthoWideTex, orthoSangTex, orthoPortsTex] = await orthoPromise;

// ---------- French formatting & user preferences (design.md)
const nf = (v, digits = 1) => v.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const CAN_HOVER = matchMedia('(hover: hover)').matches;
const IDLE_READ = CAN_HOVER ? 'Survolez la maquette' : 'Touchez la maquette';
const REDUCED_MOTION = new URLSearchParams(location.search).get('reduced') === '1';
document.getElementById('read-txt').textContent = IDLE_READ;

// ---------- Data grids
const zDepth = new Uint16Array(zoneDepthBuf);
const zSdf = new Int16Array(zoneSdfBuf);
const zRelief = new Uint16Array(zoneReliefBuf);
const gDepth = new Uint16Array(gourgueDepthBuf);
const { nx: znx, nz: znz, cell: zcell, xmin: zxmin, zmin: zzmin, scale: zscale } = zoneMeta;

const REF_NGF = Number.isFinite(waterLevelData.refNgf) ? waterLevelData.refNgf : 20.70;
let curNgf = Number.isFinite(waterLevelData.ngf) ? waterLevelData.ngf : REF_NGF;
let waterDelta = curNgf - REF_NGF;

// ---------- Rotated diorama block geometry (aligned along La Gourgue axis, ratio 2.5 : 1)
// All 4 corners stay strictly inside zone.json [800..5300] x [-2050..+350]
const BLOCK_CX = 3050;
const BLOCK_CZ = -850;
const BLOCK_LEN = 4200; // along Gourgue axis (West deep basin -> East Sanguinet)
const BLOCK_WID = 1680; // perpendicular width (ratio 2.50 : 1)
const BLOCK_THETA = THREE.MathUtils.degToRad(9.5);
const COS_T = Math.cos(BLOCK_THETA);
const SIN_T = Math.sin(BLOCK_THETA);

const localToWorld = (u, v) => [
  BLOCK_CX + u * COS_T - v * SIN_T,
  BLOCK_CZ + u * SIN_T + v * COS_T,
];
const worldToLocal = (wx, wz) => {
  const dx = wx - BLOCK_CX, dz = wz - BLOCK_CZ;
  return [dx * COS_T + dz * SIN_T, -dx * SIN_T + dz * COS_T];
};
const isInsideBlock = (wx, wz, margin = 0) => {
  const [u, v] = worldToLocal(wx, wz);
  return Math.abs(u) <= BLOCK_LEN * 0.5 - margin && Math.abs(v) <= BLOCK_WID * 0.5 - margin;
};

const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// Bilinear samplers on 3.0 m zone grid + 2.5 m Gourgue patch
const sampleZoneBilin = (arr, div, wx, wz) => {
  const fx = THREE.MathUtils.clamp((wx - zxmin) / zcell, 0, znx - 1.001);
  const fz = THREE.MathUtils.clamp((wz - zzmin) / zcell, 0, znz - 1.001);
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k00 = j0 * znx + i0, k10 = k00 + 1, k01 = k00 + znx, k11 = k01 + 1;
  return ((arr[k00] * (1 - u) + arr[k10] * u) * (1 - v) + (arr[k01] * (1 - u) + arr[k11] * u) * v) / div;
};

const sampleRawDepthAt = (wx, wz) => {
  const dZone = sampleZoneBilin(zDepth, zscale, wx, wz);
  const gx = (wx - gourgueMeta.x0) / gourgueMeta.cell - 0.5;
  const gz = (wz - gourgueMeta.z0) / gourgueMeta.cell - 0.5;
  if (gx >= 1 && gz >= 1 && gx < gourgueMeta.nx - 2 && gz < gourgueMeta.nz - 2) {
    const i0 = gx | 0, j0 = gz | 0, u = gx - i0, v = gz - j0;
    const k00 = j0 * gourgueMeta.nx + i0, k10 = k00 + 1, k01 = k00 + gourgueMeta.nx, k11 = k01 + 1;
    const dG = ((gDepth[k00] * (1 - u) + gDepth[k10] * u) * (1 - v) + (gDepth[k01] * (1 - u) + gDepth[k11] * u) * v) / gourgueMeta.scale;
    const edge = Math.min(
      wx - gourgueMeta.x0, gourgueMeta.x0 + gourgueMeta.W - wx,
      wz - gourgueMeta.z0, gourgueMeta.z0 + gourgueMeta.D - wz
    );
    const w = smooth(0, 120, edge);
    return dZone + (dG - dZone) * w;
  }
  return dZone;
};

const sampleSdfAt = (wx, wz) => sampleZoneBilin(zSdf, 10, wx, wz);
const sampleReliefAt = (wx, wz) => sampleZoneBilin(zRelief, 100, wx, wz);

const sampleDepthAt = (wx, wz) => {
  const rd = sampleRawDepthAt(wx, wz);
  if (rd > 0.02) return Math.max(0, rd + waterDelta);
  if (waterDelta > 0.02) {
    const relM = sampleReliefAt(wx, wz);
    if (relM < waterDelta) return waterDelta - relM;
  }
  return 0;
};

// ---------- Renderer & Studio Museum Scene
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = false;
window.__renderer = renderer;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
document.body.appendChild(renderer.domElement);
const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0a131f');
scene.fog = new THREE.FogExp2('#0a131f', 0.000045);
scene.environment = createLandesMaquetteEnv(renderer);
scene.environmentIntensity = 1.04;

const cam = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 5, 45000);
const ctl = new MapControls(cam, renderer.domElement);
Object.assign(ctl, {
  enableDamping: true,
  dampingFactor: 0.072,
  screenSpacePanning: false,
  zoomToCursor: true,
  zoomSpeed: 1.22,
  rotateSpeed: 0.64,
  panSpeed: 0.92,
  minDistance: 80,
  maxDistance: 12000,
  maxPolarAngle: THREE.MathUtils.degToRad(88),
});
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Maquette 3D de la vallée de la Gourgue — flèches pour déplacer la carte');
ctl.listenToKeyEvents(renderer.domElement);
const quality = createAdaptiveQuality({ renderer, camera: cam });
ctl.addEventListener('start', () => quality.setInteracting(true));
ctl.addEventListener('end', () => quality.setInteracting(false));

// Studio / museum lighting driven by sun-hour slider
const sunLight = new THREE.DirectionalLight('#fff5e4', 2.45);
scene.add(sunLight);
const fillLight = new THREE.DirectionalLight('#7cb8e8', 0.68);
fillLight.position.set(BLOCK_CX - 3500, 1800, BLOCK_CZ - 3000);
scene.add(fillLight);
const hemiLight = new THREE.HemisphereLight('#cde4f8', '#152230', 0.85);
scene.add(hemiLight);
const sunDir = new THREE.Vector3(0.45, 0.72, 0.52).normalize();

// ---------- Depth colour ramp (single source of truth, design.md § Profondeur)
const { DMAX, DEPTH_STOPS, rampTex, depthToHex } = createDepthRamp();
configureOrthoTextures([orthoWideTex, orthoSangTex, orthoPortsTex], maxAniso);

// GPU DataTextures for crisp per-pixel shading (3.0 m zone + 2.5 m Gourgue)
const zHalf = new Uint16Array(znx * znz * 2);
for (let k = 0; k < znx * znz; k++) {
  zHalf[2 * k] = THREE.DataUtils.toHalfFloat(zDepth[k] / zscale);
  zHalf[2 * k + 1] = THREE.DataUtils.toHalfFloat(zSdf[k] / 10);
}
const zoneDataTex = new THREE.DataTexture(zHalf, znx, znz, THREE.RGFormat, THREE.HalfFloatType);
zoneDataTex.minFilter = zoneDataTex.magFilter = THREE.LinearFilter;
zoneDataTex.needsUpdate = true;

const gHalf = new Uint16Array(gourgueMeta.nx * gourgueMeta.nz);
for (let k = 0; k < gHalf.length; k++) gHalf[k] = THREE.DataUtils.toHalfFloat(gDepth[k] / gourgueMeta.scale);
const gourgueDataTex = new THREE.DataTexture(gHalf, gourgueMeta.nx, gourgueMeta.nz, THREE.RedFormat, THREE.HalfFloatType);
gourgueDataTex.minFilter = gourgueDataTex.magFilter = THREE.LinearFilter;
gourgueDataTex.needsUpdate = true;

// ---------- Diorama Terrain Mesh (460 x 184 -> ~9.1 m real vertex spacing, smooth Gourgue canyon)
const NU = 460;
const NV = 184;
const terrainGeo = new THREE.BufferGeometry();
const vertCount = (NU + 1) * (NV + 1);
const tPos = new Float32Array(vertCount * 3);
const tRawD = new Float32Array(vertCount);
const tSdf = new Float32Array(vertCount);
const tRel = new Float32Array(vertCount);

for (let j = 0; j <= NV; j++) {
  const v = (j / NV - 0.5) * BLOCK_WID;
  for (let i = 0; i <= NU; i++) {
    const u = (i / NU - 0.5) * BLOCK_LEN;
    const k = j * (NU + 1) + i;
    const [wx, wz] = localToWorld(u, v);
    tPos[k * 3] = wx;
    tPos[k * 3 + 1] = 0;
    tPos[k * 3 + 2] = wz;
    tRawD[k] = sampleRawDepthAt(wx, wz);
    tSdf[k] = sampleSdfAt(wx, wz);
    tRel[k] = sampleReliefAt(wx, wz);
  }
}

const tIdx = new Uint32Array(NU * NV * 6);
let p = 0;
for (let j = 0; j < NV; j++) {
  for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i;
    const b = a + 1;
    const c = a + (NU + 1);
    const d = c + 1;
    tIdx[p++] = a; tIdx[p++] = c; tIdx[p++] = b;
    tIdx[p++] = b; tIdx[p++] = c; tIdx[p++] = d;
  }
}
terrainGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
terrainGeo.setIndex(new THREE.BufferAttribute(tIdx, 1));

// State
let exag = +document.getElementById('exag').value;
let waterAlpha = +document.getElementById('water-alpha').value / 100;
let renderMode = 'bathy'; // 'bathy' | 'nat' | 'dry'
let reliefMode = 'smooth'; // 'smooth' | 'steps1' | 'steps2'
let showIso = true;
let showPois = true;

const landScale = e => 1.0 + (e - 1.0) * 0.05;
const getWaterY = () => (waterDelta >= 0 ? waterDelta * landScale(exag) : waterDelta * exag);
const getBaseY = () => -Math.max(21 * exag + 45, 95);

// Terraced depth helper (for 'Gradins 1 m' / 'Gradins 2 m' museum maquette mode)
const quantizeDepth = d => {
  if (reliefMode === 'smooth' || d <= 0.02) return d;
  const step = reliefMode === 'steps1' ? 1.0 : 2.0;
  const q = Math.floor(d / step) * step;
  const frac = (d - q) / step;
  // Crisp bevelled step like laser-cut wood/foam layers
  return q + smooth(0.84, 1.0, frac) * step;
};

const evalTerrainY = (sd, rawD, relM) => {
  if (sd > 0) {
    const qd = quantizeDepth(rawD);
    return -exag * Math.max(qd, 0.14) * smooth(0, 14, sd);
  }
  return relM * landScale(exag) * smooth(0, 12, -sd);
};

// Terrain shader uniforms
const bedU = {
  uZoneData: { value: zoneDataTex },
  uZoneOrigin: { value: new THREE.Vector2(zxmin, zzmin) },
  uZoneSize: { value: new THREE.Vector2((znx - 1) * zcell, (znz - 1) * zcell) },
  uZoneN: { value: new THREE.Vector2(znx, znz) },
  uGourgueData: { value: gourgueDataTex },
  uGourgueOrigin: { value: new THREE.Vector2(gourgueMeta.x0, gourgueMeta.z0) },
  uGourgueSize: { value: new THREE.Vector2(gourgueMeta.W, gourgueMeta.D) },
  uGourgueN: { value: new THREE.Vector2(gourgueMeta.nx, gourgueMeta.nz) },
  uRamp: { value: rampTex },
  uDMax: { value: DMAX },
  uExag: { value: exag },
  uWaterDelta: { value: waterDelta },
  uMode: { value: 0 }, // 0 bathy, 1 nat
  uDry: { value: 0 },
  uStepSize: { value: 0 }, // 0 smooth, 1 or 2 gradins
  uIso: { value: 1 },
  uSunDir: { value: sunDir.clone() },
  uOrthoWide: { value: orthoWideTex },
  uWideOrigin: { value: new THREE.Vector2(wideMeta.x0, wideMeta.z0) },
  uWideSize: { value: new THREE.Vector2(wideMeta.W, wideMeta.D) },
  uOrthoSanguinet: { value: orthoSangTex },
  uSangOrigin: { value: new THREE.Vector2(sangMeta.x0, sangMeta.z0) },
  uSangSize: { value: new THREE.Vector2(sangMeta.W, sangMeta.D) },
  uOrthoPorts: { value: orthoPortsTex },
  uPortsOrigin: { value: new THREE.Vector2(portsMeta.x0, portsMeta.z0) },
  uPortsSize: { value: new THREE.Vector2(portsMeta.W, portsMeta.D) },
};

const terrainMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0.02 });
terrainMat.customProgramCacheKey = () => 'gourgue-terrain-v1';
terrainMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, bedU);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vW;
uniform sampler2D uZoneData, uGourgueData, uRamp, uOrthoWide, uOrthoSanguinet, uOrthoPorts;
uniform vec2 uZoneOrigin, uZoneSize, uZoneN, uGourgueOrigin, uGourgueSize, uGourgueN;
uniform vec2 uWideOrigin, uWideSize, uSangOrigin, uSangSize, uPortsOrigin, uPortsSize;
uniform float uDMax, uExag, uWaterDelta, uMode, uDry, uStepSize, uIso;
uniform vec3 uSunDir;

vec3 srgbL(vec3 c) { return pow(c, vec3(2.2)); }

float sampleDepthPx(vec2 wxz) {
  vec2 gz = (wxz - uZoneOrigin) / uZoneSize;
  vec2 uvz = (clamp(gz, 0.0, 1.0) * (uZoneN - 1.0) + 0.5) / uZoneN;
  float res = max(texture2D(uZoneData, uvz).r, 0.0);
  vec2 gg = (wxz - uGourgueOrigin) / uGourgueSize;
  float edge = min(min(wxz.x - uGourgueOrigin.x, uGourgueOrigin.x + uGourgueSize.x - wxz.x),
                   min(wxz.y - uGourgueOrigin.y, uGourgueOrigin.y + uGourgueSize.y - wxz.y));
  if (edge > 0.0) {
    vec2 uvg = (clamp(gg, 0.0, 1.0) * (uGourgueN - 1.0) + 0.5) / uGourgueN;
    float dG = max(texture2D(uGourgueData, uvg).r, 0.0);
    res = mix(res, dG, smoothstep(0.0, 120.0, edge));
  }
  return res;
}

float isoline(float v, float period, float halfWidthPx) {
  float w = max(fwidth(v) / period, 1e-6);
  float distPx = abs(fract(v / period + 0.5) - 0.5) / w;
  return 1.0 - smoothstep(max(halfWidthPx - 0.5, 0.0), halfWidthPx + 0.5, distPx);
}`)
    .replace('#include <map_fragment>', `
vec2 gz = (vW.xz - uZoneOrigin) / uZoneSize;
vec2 uvz = (clamp(gz, 0.0, 1.0) * (uZoneN - 1.0) + 0.5) / uZoneN;
float sd = texture2D(uZoneData, uvz).g;
float rawDep = sampleDepthPx(vW.xz);
float dep = max(rawDep + uWaterDelta, 0.0);
float dispDep = dep;
if (uStepSize > 0.5) {
  dispDep = floor(dep / uStepSize) * uStepSize + 0.5 * uStepSize;
}

float waterMask = smoothstep(-3.0, 3.0, sd);
if (uWaterDelta < -0.05) {
  waterMask *= smoothstep(0.0, 0.25, dep);
}

vec3 wc = vec3(0.0);
if (waterMask > 0.001) {
  float st = 4.0;
  float dR = sampleDepthPx(vW.xz + vec2(st, 0.0));
  float dL = sampleDepthPx(vW.xz - vec2(st, 0.0));
  float dD = sampleDepthPx(vW.xz + vec2(0.0, st));
  float dU = sampleDepthPx(vW.xz - vec2(0.0, st));
  float shEx = max(uExag * 1.4, 18.0);
  vec3 bedN = normalize(vec3((dR - dL) * shEx / (2.0 * st), 1.0, (dD - dU) * shEx / (2.0 * st)));
  float hill = mix(0.62, 1.24, clamp(dot(bedN, normalize(uSunDir)), 0.0, 1.0));

  vec3 wcBathy = texture2D(uRamp, vec2(clamp(dispDep / uDMax, 0.0, 1.0), 0.5)).rgb;
  vec3 wcNat = mix(srgbL(vec3(0.72, 0.63, 0.45)), srgbL(vec3(0.11, 0.25, 0.30)), smoothstep(0.3, 3.5, dispDep));
  wcNat = mix(wcNat, srgbL(vec3(0.03, 0.09, 0.16)), smoothstep(3.0, 12.0, dispDep));
  vec3 wcDry = mix(srgbL(vec3(0.84, 0.77, 0.60)), srgbL(vec3(0.56, 0.49, 0.36)), smoothstep(0.6, 5.5, dispDep));
  wcDry = mix(wcDry, srgbL(vec3(0.28, 0.24, 0.18)), smoothstep(6.0, 14.0, dispDep));

  wc = mix(wcBathy, wcNat, uMode);
  wc = mix(wc, wcDry, uDry) * hill;

  if (uIso > 0.005 && sd > 0.0 && dep > 0.25) {
    float iso1 = isoline(dep, uStepSize > 1.5 ? 2.0 : 1.0, 0.55) * 0.22;
    float iso5 = isoline(dep, 5.0, 0.85) * 0.36;
    wc = mix(wc, srgbL(vec3(0.86, 0.95, 1.0)), clamp(max(iso1, iso5), 0.0, 0.5) * uIso);
  }
}

vec3 photo = vec3(0.0);
if (waterMask < 0.999) {
  vec2 wg = (vW.xz - uWideOrigin) / uWideSize;
  photo = texture2D(uOrthoWide, clamp(wg, 0.001, 0.999)).rgb;
  vec2 sg = (vW.xz - uSangOrigin) / uSangSize;
  float sEdge = min(min(vW.x - uSangOrigin.x, uSangOrigin.x + uSangSize.x - vW.x),
                    min(vW.z - uSangOrigin.y, uSangOrigin.y + uSangSize.y - vW.z));
  float inS = step(0.0, sg.x) * step(sg.x, 1.0) * step(0.0, sg.y) * step(sg.y, 1.0) * smoothstep(0.0, 140.0, sEdge);
  if (inS > 0.0) photo = mix(photo, texture2D(uOrthoSanguinet, clamp(sg, 0.001, 0.999)).rgb, inS);
  vec2 pg = (vW.xz - uPortsOrigin) / uPortsSize;
  float pEdge = min(min(vW.x - uPortsOrigin.x, uPortsOrigin.x + uPortsSize.x - vW.x),
                    min(vW.z - uPortsOrigin.y, uPortsOrigin.y + uPortsSize.y - vW.z));
  float inP = step(0.0, pg.x) * step(pg.x, 1.0) * step(0.0, pg.y) * step(pg.y, 1.0) * smoothstep(0.0, 100.0, pEdge);
  if (inP > 0.0) photo = mix(photo, texture2D(uOrthoPorts, clamp(pg, 0.001, 0.999)).rgb, inP);
}
diffuseColor.rgb = mix(photo, wc, waterMask);
`);
};

const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
scene.add(terrainMesh);

// ---------- Perimeter edge index lists (CCW outward normals around the block)
// Edge 0 (North, j=0, i=0..NU): outward normal points -V
// Edge 1 (East/Sanguinet, i=NU, j=0..NV): outward normal points +U
// Edge 2 (South, j=NV, i=NU..0): outward normal points +V
// Edge 3 (West/Deep basin, i=0, j=NV..0): outward normal points -U
const buildPerimeterIndices = () => {
  const edges = [[], [], [], []];
  for (let i = 0; i <= NU; i++) edges[0].push(i);
  for (let j = 0; j <= NV; j++) edges[1].push(j * (NU + 1) + NU);
  for (let i = NU; i >= 0; i--) edges[2].push(NV * (NU + 1) + i);
  for (let j = NV; j >= 0; j--) edges[3].push(j * (NU + 1));
  return edges;
};
const PERIM = buildPerimeterIndices();
const EDGE_NORMALS = [
  new THREE.Vector3(SIN_T, 0, -COS_T),  // North (-V)
  new THREE.Vector3(COS_T, 0, SIN_T),   // East (+U)
  new THREE.Vector3(-SIN_T, 0, COS_T),  // South (+V)
  new THREE.Vector3(-COS_T, 0, -SIN_T), // West (-U)
];

// ---------- Geological Cutaway Skirt + Bottom Cap + Water Volume
const WNU = 160, WNV = 64;
const {
  skirtGeo, skirtPos, skirtTop, skirtSd, skirtU, skirtMat, skirtMesh,
  capGeo, capMesh,
  waterTopGeo, wtPos, wtDep, wtSdf, waterTopU, waterTopMat, waterTopMesh,
  waterWallGeo, wWallPos, waterWallU, waterWallMat, waterWallMesh,
  frameGeo, framePts, frameLines,
} = createMaquetteCutawayShell({
  scene, perim: PERIM, edgeNormals: EDGE_NORMALS,
  skirtBaseY: -95, capLen: BLOCK_LEN, capWid: BLOCK_WID, capTheta: BLOCK_THETA,
  capColor: '#0d141e', capPos: [BLOCK_CX, getBaseY(), BLOCK_CZ],
  wnu: WNU, wnv: WNV,
  fillWaterTop: (pos, dep, sdf) => {
    for (let j = 0; j <= WNV; j++) {
      const v = (j / WNV - 0.5) * BLOCK_WID;
      for (let i = 0; i <= WNU; i++) {
        const u = (i / WNU - 0.5) * BLOCK_LEN;
        const k = j * (WNU + 1) + i;
        const [wx, wz] = localToWorld(u, v);
        pos[k * 3] = wx; pos[k * 3 + 1] = 0; pos[k * 3 + 2] = wz;
        dep[k] = sampleRawDepthAt(wx, wz);
        sdf[k] = sampleSdfAt(wx, wz);
      }
    }
  },
  sunDir, waterAlpha, waterDelta, exag, rampTex, dMax: DMAX,
  waterTopOpts: {
    sdfCut: -1.5, depCut: 0.04, freqX: 0.055, freqZ: 0.048, freqD: 0.09,
    speedZ: 0.85, speedD: 1.35, normAmp: 0.018, fresnelPow: 3.2,
    shallowCol: 'vec3(0.28, 0.78, 0.84)', deepCol: 'vec3(0.05, 0.28, 0.48)',
    colDepLo: 0.4, colDepHi: 11.0, skyCol: 'vec3(0.75, 0.92, 1.0)',
    shoreSdfHi: 4.0, shoreDepHi: 0.35, alphaBase: 0.24, alphaDepHi: 12.0,
    alphaFresnel: 0.32, alphaMax: 0.88,
  },
  waterWallOpts: {
    meniscusCol: 'vec3(0.84, 0.96, 1.0)', alphaBase: 0.28, alphaMax: 0.86,
  },
});

// ---------- Sync all dynamic geometries (terrain, cutaway skirts, water top, transparent water walls, frame)
let blockMaxDep = 14.5;
let cancelWaterSlice = () => {};
const updateBlockGeometry = () => {
  cancelWaterSlice();
  const posAttr = terrainGeo.attributes.position;
  let md = 0;
  for (let k = 0; k < vertCount; k++) {
    posAttr.setY(k, evalTerrainY(tSdf[k], tRawD[k], tRel[k]));
    if (tSdf[k] > 0 && tRawD[k] > md) md = tRawD[k];
  }
  blockMaxDep = Math.max(4.0, md);
  posAttr.needsUpdate = true;
  terrainGeo.computeVertexNormals();
  terrainGeo.computeBoundingSphere();

  const wy = getWaterY();
  const baseY = getBaseY();
  capMesh.position.y = baseY;
  waterTopMesh.position.y = wy;

  const sAttr = skirtGeo.attributes.position;
  const wAttr = waterWallGeo.attributes.position;
  let vOff = 0;
  for (let e = 0; e < 4; e++) {
    const ids = PERIM[e];
    for (let m = 0; m < ids.length; m++) {
      const k = ids[m];
      const wx = tPos[k * 3];
      const ty = posAttr.getY(k);
      const wz = tPos[k * 3 + 2];

      // Solid geological skirt from terrain edge down to baseY
      const topI = vOff + m * 2;
      const botI = topI + 1;
      sAttr.setXYZ(topI, wx, ty, wz);
      sAttr.setXYZ(botI, wx, baseY, wz);
      skirtTop[topI] = skirtTop[botI] = ty;
      skirtSd[topI] = skirtSd[botI] = tSdf[k];

      // Transparent water wall from water surface wy down to terrain edge ty (collapsed if land)
      const isWet = tSdf[k] > -1.0 && ty < wy - 0.05;
      wAttr.setXYZ(topI, wx, isWet ? wy : ty, wz);
      wAttr.setXYZ(botI, wx, ty, wz);
    }
    vOff += ids.length * 2;
  }
  sAttr.needsUpdate = true;
  skirtGeo.attributes.aTop.needsUpdate = true;
  skirtGeo.attributes.aSd.needsUpdate = true;
  skirtGeo.computeBoundingSphere();
  skirtU.uBaseY.value = baseY;
  waterWallU.uWaterY.value = wy;
  waterWallU.uExag.value = exag;
  wAttr.needsUpdate = true;
  waterWallGeo.computeBoundingSphere();

  // Update outer glass frame corners (base -> top water/land rim)
  const hw = BLOCK_LEN * 0.5, hd = BLOCK_WID * 0.5;
  const corners = [
    localToWorld(-hw, -hd), localToWorld(hw, -hd),
    localToWorld(hw, hd), localToWorld(-hw, hd),
  ];
  const topY = wy + 2;
  const segs = [
    // Bottom rectangle
    [corners[0][0], baseY, corners[0][1], corners[1][0], baseY, corners[1][1]],
    [corners[1][0], baseY, corners[1][1], corners[2][0], baseY, corners[2][1]],
    [corners[2][0], baseY, corners[2][1], corners[3][0], baseY, corners[3][1]],
    [corners[3][0], baseY, corners[3][1], corners[0][0], baseY, corners[0][1]],
    // Top glass water rim rectangle
    [corners[0][0], topY, corners[0][1], corners[1][0], topY, corners[1][1]],
    [corners[1][0], topY, corners[1][1], corners[2][0], topY, corners[2][1]],
    [corners[2][0], topY, corners[2][1], corners[3][0], topY, corners[3][1]],
    [corners[3][0], topY, corners[3][1], corners[0][0], topY, corners[0][1]],
    // 4 vertical pillars
    [corners[0][0], baseY, corners[0][1], corners[0][0], topY, corners[0][1]],
    [corners[1][0], baseY, corners[1][1], corners[1][0], topY, corners[1][1]],
    [corners[2][0], baseY, corners[2][1], corners[2][0], topY, corners[2][1]],
    [corners[3][0], baseY, corners[3][1], corners[3][0], topY, corners[3][1]],
  ];
  const fAttr = frameGeo.attributes.position;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    fAttr.setXYZ(i * 2, s[0], s[1], s[2]);
    fAttr.setXYZ(i * 2 + 1, s[3], s[4], s[5]);
  }
  fAttr.needsUpdate = true;
  frameGeo.computeBoundingSphere();

  bedU.uExag.value = exag;
  bedU.uWaterDelta.value = waterDelta;
  waterTopU.uWaterDelta.value = waterDelta;
  const visWater = (renderMode !== 'dry' && waterAlpha > 0.01) || waterTopU.uAlpha.value > 0.01;
  waterTopMesh.visible = visWater;
  waterWallMesh.visible = visWater;
};

// ---------- Filtered IGN 3D Buildings (only buildings inside the diorama block)
const blockBuildings = buildingsAll.filter(b => isInsideBlock(b[0] * 0.1, b[1] * 0.1, 14));
const bldgUniforms = {
  uExag: bedU.uExag,
  uOrtho: { value: orthoWideTex },
  uOrthoWide: { value: orthoWideTex },
  uOrthoSanguinet: { value: orthoSangTex },
  uOrthoSouth: { value: orthoWideTex },
  uOrthoNorth: { value: orthoWideTex },
  uOrigin: bedU.uWideOrigin,
  uSize: bedU.uWideSize,
  uSangOrigin: bedU.uSangOrigin,
  uSangSize: bedU.uSangSize,
  uSouthOrigin: bedU.uWideOrigin,
  uSouthSize: bedU.uWideSize,
  uNorthOrigin: bedU.uWideOrigin,
  uNorthSize: bedU.uWideSize,
  uPhotoLand: { value: 1 },
  uSunDir: bedU.uSunDir,
  uHasOrtho: { value: 0 },
  uHasSang: { value: 1 },
  uHasSouth: { value: 0 },
  uHasNorth: { value: 0 },
  uBldgGain: { value: 0.66 },
};
const buildingsLayer = createIGNBuildings(scene, {
  buildingsData: blockBuildings,
  getLandInfoAt: (wx, wz) => ({
    relM: sampleReliefAt(wx, wz) * smooth(0, 12, -sampleSdfAt(wx, wz)),
    edgeBlend: 1.0,
  }),
  uniforms: bldgUniforms,
  groundU: { uWideOrigin: bedU.uWideOrigin, uWideSize: bedU.uWideSize },
  groundY: 0,
});

// ---------- 5 Submerged Archaeological Sites along La Gourgue
const archeoLayer = createArchaeologyLayer(scene, sampleRawDepthAt);
archeoLayer.setRestitutionMode('vestiges');

// ---------- Shared Live-Synced 3D Scenery (Beaurivage + Estey + Pavillon + PBR Boats + Roads & Cycleways)
const sampleGroundYAt = (wx, wz) => evalTerrainY(sampleSdfAt(wx, wz), sampleRawDepthAt(wx, wz), sampleReliefAt(wx, wz));
const beaurivageScenery = createBeaurivageScenery(scene, {
  treesData: beaurivageTreesAll.filter(t => isInsideBlock(t[0], t[1], 10)),
  sampleDepthAt, sampleRawDepthAt, sampleReliefAt, sampleSdfAt, evalTerrainY, sampleGroundYAt, getWaterY,
});
const sangPortsScenery = createSanguinetPortsScenery(scene, {
  treesData: sangPortsTreesAll.filter(t => isInsideBlock(t[0], t[1], 10)),
  sampleDepthAt, sampleRawDepthAt, sampleReliefAt, sampleSdfAt, evalTerrainY, getWaterY,
  boundsFilter: (x, z) => isInsideBlock(x, z, 10),
});
const roadsLayer = createRoadsAndCycleways(scene, {
  data: roadsCyclewaysData,
  sampleGroundYAt,
  clipFilter: (x, z) => isInsideBlock(x, z, 10),
  asphalt: createAsphaltSurface({ maxAniso }),
});

const syncSharedScenery = () => {
  const isDry = renderMode === 'dry';
  beaurivageScenery.updateLayout(isDry);
  sangPortsScenery.updateLayout(isDry);
  roadsLayer.updateLayout();
};

// ---------- Sounding cursor & Transect tool
const cursor = createSoundingCursor(scene);
const transect = createTransectTool(scene, sampleDepthAt);

// Initial geometry build
updateBlockGeometry();
archeoLayer.updateExag(exag, getWaterY(), renderMode === 'dry');
syncSharedScenery();

// ---------- Camera presets & smooth flights
const VIEWS = {
  // 3/4 view framing the entire rectangular diorama cleanly in the open viewport right of the panel
  home: {
    pos: new THREE.Vector3(BLOCK_CX + 1350, 2950, BLOCK_CZ + 3750),
    target: new THREE.Vector3(BLOCK_CX - 320, -140, BLOCK_CZ - 60),
  },
  top: {
    pos: new THREE.Vector3(BLOCK_CX - 250, 5600, BLOCK_CZ + 420),
    target: new THREE.Vector3(BLOCK_CX - 250, -100, BLOCK_CZ),
  },
  // Low grazing cutaway angle looking directly into the deepest transparent water wall (West / Matocq canyon mouth)
  wall: {
    pos: new THREE.Vector3(BLOCK_CX - 3650, 520, BLOCK_CZ + 1350),
    target: new THREE.Vector3(BLOCK_CX - 1150, -190, BLOCK_CZ - 360),
  },
  sanguinet: {
    pos: new THREE.Vector3(4650, 920, 420),
    target: new THREE.Vector3(4350, -40, -820),
  },
};

cam.position.copy(VIEWS.home.pos);
ctl.target.copy(VIEWS.home.target);
ctl.update();

const clickPing = createClickPing(scene);
const camFlight = createSmoothFlight({ camera: cam, controls: ctl, reducedMotion: REDUCED_MOTION });
const flyTo = (pos, target, dur = null) => {
  camFlight.flyTo(target, pos, dur != null ? dur * 1000 : null, { maxArc: 620 });
};

// ---------- POI markers (5 archaeological sites + Sanguinet)
const poisEl = document.getElementById('pois');
const archeoCard = document.getElementById('archeo-card');
const openArcheoCard = site => fillArcheoCard(archeoCard, site);
document.getElementById('archeo-close').addEventListener('click', () => archeoCard.classList.remove('open'));

const poiItems = [
  { label: 'Sanguinet', kind: 'ville', x: 5050, z: -760, yOff: 26, archeo: false, onClick: () => flyTo(VIEWS.sanguinet.pos, VIEWS.sanguinet.target) },
  ...archeoLayer.sites.map(site => ({
    label: site.short,
    kind: 'archeo',
    x: site.x, z: site.z, yOff: 18, archeo: true, site,
    onClick: () => {
      openArcheoCard(site);
      const d = sampleRawDepthAt(site.x, site.z);
      const ty = -d * exag;
      flyTo(
        new THREE.Vector3(site.x + site.camDist * 1.4, ty + site.camDist * 1.15, site.z + site.camDist * 1.8),
        new THREE.Vector3(site.x, ty, site.z)
      );
    },
  })),
];
poiItems.forEach(item => {
  const btn = document.createElement('button');
  btn.type = 'button';
  decoratePoi(btn, item.label, item.kind);
  btn.addEventListener('click', () => {
    selectPoiEl(btn);
    const d = sampleRawDepthAt(item.x, item.z);
    const py = item.archeo ? -d * exag : sampleReliefAt(item.x, item.z) * landScale(exag);
    clickPing.trigger(item.x, py, item.z, POI_COLORS[item.kind] || '#fbbf24');
    item.onClick();
  });
  poisEl.appendChild(btn);
  item.el = btn;
});

const tmpV = new THREE.Vector3();
const _tmpFocus = new THREE.Vector3();
const sunWarmCol = new THREE.Color('#ffbe7b');
const projectPois = createPoiProjector();

// ---------- Sun lighting control
const updateSun = hour => {
  const t = THREE.MathUtils.clamp((hour - 7) / 13, 0, 1);
  const elev = 14 + Math.sin(t * Math.PI) * 38;
  const azim = 95 + t * 155;
  const phi = THREE.MathUtils.degToRad(90 - elev);
  const theta = THREE.MathUtils.degToRad(180 - azim);
  sunDir.setFromSphericalCoords(1, phi, theta).normalize();
  sunLight.position.set(BLOCK_CX + sunDir.x * 6500, sunDir.y * 6500, BLOCK_CZ + sunDir.z * 6500);
  const warm = Math.abs(t - 0.5) * 2;
  sunLight.color.set('#fff6e8').lerp(sunWarmCol, warm * 0.65);
  bedU.uSunDir.value.copy(sunDir);
  waterTopU.uSunDir.value.copy(sunDir);
  waterWallU.uSunDir.value.copy(sunDir);
  const h = Math.floor(hour), m = Math.round((hour - h) * 60);
  document.getElementById('sun-val').textContent = `${h} h ${String(m).padStart(2, '0')}`;
};
updateSun(+document.getElementById('sun-hour').value);

// ---------- Hover probing (throttled once per frame) & Interactive Transect
const probeTip = document.getElementById('probe-tip');
const readTxt = document.getElementById('read-txt');
const probeDot = document.getElementById('probe-dot');
const profileStats = document.getElementById('profile-stats');
let measureMode = false;

const profileChart = createInteractiveProfileChart({
  canvas: document.getElementById('profile-canvas'),
  statsEl: profileStats,
  sites: archeoLayer.sites,
  onFrameProfile: prof => {
    const a = prof.samples[0], b = prof.samples[prof.samples.length - 1];
    const d = Math.max(prof.dist, 30);
    const nxP = -(b.z - a.z) / d, nzP = (b.x - a.x) / d;
    const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
    const stand = THREE.MathUtils.clamp(d * 0.90, 140, 3800);
    clickPing.trigger(mx, getWaterY(), mz, '#ffd166');
    flyTo(new THREE.Vector3(mx + nxP * stand, Math.max(95, d * 0.45), mz + nzP * stand), new THREE.Vector3(mx, -prof.avgD * exag * 0.35, mz));
  },
  onClickSample: s => {
    clickPing.trigger(s.x, getWaterY(), s.z, '#ffd166');
    camFlight.focusPoint(new THREE.Vector3(s.x, getWaterY() - s.depth * exag, s.z), { zoomFactor: 0.78, minDist: 90, maxDist: 2000, maxArc: 280 });
  },
  onHoverSample: s => {
    cursor.setPoint(s.x, s.z, Math.max(s.depth, 0.08), exag, getWaterY());
    readTxt.textContent = `Coupe à ${nf(s.dist, 0)} m · Profondeur ${nf(s.depth, 1)} m`;
    probeDot.style.background = depthToHex(s.depth);
  },
  onLeave: () => cursor.hide(),
});

const gourgueHalfX = (BLOCK_LEN * Math.abs(COS_T) + BLOCK_WID * Math.abs(SIN_T)) * 0.5;
const gourgueHalfZ = (BLOCK_LEN * Math.abs(SIN_T) + BLOCK_WID * Math.abs(COS_T)) * 0.5;
const pickAt = createHeightfieldPicker({
  camera: cam,
  domElement: renderer.domElement,
  getBounds: () => ({
    minX: BLOCK_CX - gourgueHalfX, maxX: BLOCK_CX + gourgueHalfX,
    minY: -20 * exag - 30, maxY: 60 * landScale(exag) + 15,
    minZ: BLOCK_CZ - gourgueHalfZ, maxZ: BLOCK_CZ + gourgueHalfZ,
  }),
  isInside: (x, z) => isInsideBlock(x, z, 0),
  evalY: (x, z) => evalTerrainY(sampleSdfAt(x, z), sampleRawDepthAt(x, z), sampleReliefAt(x, z)),
});

let hoverEv = null, downPos = null, downTime = 0, isDragging = false;
renderer.domElement.addEventListener('pointerdown', e => {
  downPos = { x: e.clientX, y: e.clientY };
  downTime = performance.now();
  isDragging = true;
  probeTip.classList.remove('show');
});
addEventListener('pointerup', () => { isDragging = false; });
renderer.domElement.addEventListener('pointermove', e => { if (!isDragging) hoverEv = e; });
renderer.domElement.addEventListener('pointerleave', () => {
  hoverEv = null;
  cursor.hide();
  transect.clearPreview();
  probeTip.classList.remove('show');
});
renderer.domElement.addEventListener('pointerup', e => {
  if (!downPos || Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 4.5) return;
  const heldMs = performance.now() - downTime;
  const pt = pickAt(e.clientX, e.clientY);
  if (!measureMode) {
    hoverEv = e;
    if (pt && e.button === 0 && heldMs < 260) {
      selectPoiEl(null);
      const dep = sampleDepthAt(pt.x, pt.z);
      clickPing.trigger(pt.x, dep > 0.05 ? getWaterY() : pt.y, pt.z, dep > 0.05 ? '#38bdf8' : '#f5b971');
      _tmpFocus.set(pt.x, pt.y, pt.z);
      camFlight.focusPoint(_tmpFocus, {
        zoomFactor: 0.84,
        minDist: 95,
        maxDist: 3200,
        maxArc: 360,
      });
    }
    return;
  }
  if (!pt) return;
  const res = transect.addPoint(pt, exag, getWaterY());
  if (res.state === 'first') {
    profileStats.textContent = 'Cliquez le 2ᵉ point sur la maquette…';
    document.getElementById('profile-box').classList.add('open');
  } else if (res.state === 'complete') {
    document.getElementById('profile-box').classList.add('open');
    profileChart.render(res.profile);
  }
});
renderer.domElement.addEventListener('dblclick', e => {
  if (measureMode) return;
  const pt = pickAt(e.clientX, e.clientY);
  if (!pt) return;
  selectPoiEl(null);
  const dep = sampleDepthAt(pt.x, pt.z);
  clickPing.trigger(pt.x, dep > 0.05 ? getWaterY() : pt.y, pt.z, '#38bdf8');
  _tmpFocus.set(pt.x, pt.y, pt.z);
  camFlight.focusPoint(_tmpFocus, {
    zoomFactor: 0.48,
    minDist: 85,
    maxDist: 1800,
    maxArc: 420,
  });
});

const stepHover = () => {
  if (!hoverEv) return;
  const e = hoverEv;
  hoverEv = null;
  const pt = pickAt(e.clientX, e.clientY);
  if (!pt) {
    probeTip.classList.remove('show');
    transect.clearPreview();
    readTxt.textContent = IDLE_READ;
    cursor.hide();
    return;
  }
  const dep = sampleDepthAt(pt.x, pt.z);
  if (measureMode) {
    const prev = transect.previewPoint(pt, exag, getWaterY());
    if (prev) profileStats.textContent = `Aperçu : ${nf(prev.dist, 0)} m · Profondeur ${nf(prev.dEnd, 1)} m (cliquez pour valider)`;
  }
  if (dep > 0.05) {
    const col = depthToHex(dep);
    probeDot.style.background = col;
    readTxt.textContent = `Profondeur ≈ ${nf(dep, 1)} m · Fond ${nf(curNgf - dep, 2)} m NGF`;
    probeTip.textContent = `${nf(dep, 1)} m`;
    const flipX = e.clientX > innerWidth - 110;
    const tx = flipX ? e.clientX - 12 : e.clientX + 14;
    const ty = e.clientY - 28;
    probeTip.style.transform = flipX ? `translate3d(${tx}px, ${ty}px, 0) translateX(-100%)` : `translate3d(${tx}px, ${ty}px, 0)`;
    probeTip.classList.add('show');
    cursor.setPoint(pt.x, pt.z, dep, exag, getWaterY());
  } else {
    const rel = sampleReliefAt(pt.x, pt.z);
    probeDot.style.background = '#d6c89d';
    readTxt.textContent = `Rive · Altitude ≈ ${nf(REF_NGF + rel, 1)} m NGF`;
    probeTip.classList.remove('show');
    cursor.hide();
  }
};

// ---------- UI Wiring
setupMaquetteTopBar();
const tweens = createTweenBank(REDUCED_MOTION);
initSlidingSegmentedControls();
bindMaquetteAccessibility();
installPageTransitions({
  reducedMotion: REDUCED_MOTION,
  onBeforeLeave: () => {
    const lift = cam.position.clone();
    lift.y += 280;
    flyTo(lift, ctl.target.clone(), 0.34);
  },
});
const { hasSharedCam } = mountMaquetteQuickActions({
  renderer,
  scene,
  camera: cam,
  controls: ctl,
  getTitle: () => 'Vallée engloutie de la Gourgue 3D',
  getSubtitle: () => {
    const modeLabel = renderMode === 'dry' ? 'Asséché' : renderMode === 'nat' ? 'Naturel' : 'Bathymétrie';
    return `${modeLabel} · ${nf(curNgf, 2)} m NGF · Relief ×${exag}`;
  },
  getFilename: () => 'vallee_gourgue_3d.png',
  getLegendStops: () => (renderMode === 'dry' ? DRY_LEGEND_STOPS : renderMode === 'nat' ? NATURAL_LEGEND_STOPS : DEPTH_STOPS),
  dMax: DMAX,
}) || {};
let zoneNav = null;
const scheduleZoneNav = () => {
  import('./zoneMapNav.js').then(({ mountZoneMapNav }) => {
    zoneNav = mountZoneMapNav({
      activeZone: 'gourgue',
      onSelectZone: z => {
        if (z.id === 'gourgue') { flyTo(VIEWS.home.pos, VIEWS.home.target); return true; }
        return false;
      },
    });
  }).catch(() => {});
};
if ('requestIdleCallback' in window) requestIdleCallback(scheduleZoneNav, { timeout: 1500 });
else setTimeout(scheduleZoneNav, 900);
const uiEl = document.getElementById('ui');
const uiToggle = document.getElementById('ui-toggle');
const viewShift = createViewShift(cam, uiEl, REDUCED_MOTION);
if (innerWidth < 640) {
  uiEl.classList.add('collapsed');
  uiToggle.textContent = '+';
  uiToggle.setAttribute('aria-expanded', 'false');
  viewShift.updateWant();
}
uiToggle.addEventListener('click', () => {
  const c = uiEl.classList.toggle('collapsed');
  uiToggle.textContent = c ? '+' : '−';
  uiToggle.setAttribute('aria-expanded', String(!c));
  viewShift.updateWant();
});

// Render mode (Bathymétrie / Naturel / Asséché)
cancelWaterSlice = () => tweens.cancel('wlevel');
const applyWaterSliceDelta = createWaterSliceUpdater({
  perim: PERIM, terrainGeo, tPos, tSdf, waterTopMesh, waterWallGeo, waterWallU, waterTopU, bedU,
  getExag: () => exag, landScale, eps: 0.05,
});

document.querySelectorAll('[data-mode]').forEach(btn => {
  btn.addEventListener('click', () => {
    const prevMode = renderMode;
    document.querySelectorAll('[data-mode]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderMode = btn.dataset.mode;
    const toMode = renderMode === 'nat' ? 1 : 0;
    const toDry = renderMode === 'dry' ? 1 : 0;
    const toAlpha = renderMode === 'dry' ? 0 : waterAlpha;
    syncLegendPalette({ mode: renderMode, depthStops: DEPTH_STOPS, dMax: DMAX });
    tweens.to('mode', bedU.uMode.value, toMode, 420, v => { bedU.uMode.value = v; }, 'inout');

    const enteringDry = renderMode === 'dry' && prevMode !== 'dry';
    const leavingDry = renderMode !== 'dry' && prevMode === 'dry';
    if (!REDUCED_MOTION && (enteringDry || leavingDry)) {
      tweens.cancel('dry'); tweens.cancel('walpha'); tweens.cancel('wlevel');
      const floorD = -(blockMaxDep + 0.45);
      const curVisD = bedU.uWaterDelta.value;
      const startD = enteringDry
        ? (curVisD > floorD + 0.2 ? curVisD : waterDelta)
        : (curVisD < waterDelta - 0.2 ? curVisD : floorD);
      const endD = enteringDry ? floorD : waterDelta;
      const dry0 = bedU.uDry.value;
      if (waterAlpha > 0.01) {
        waterTopMesh.visible = true;
        waterWallMesh.visible = true;
      }
      tweens.to('wlevel', 0, 1, 1550, k => {
        const e = enteringDry ? Math.pow(k, 1.32) : Math.pow(k, 0.74);
        applyWaterSliceDelta(startD + (endD - startD) * e);
        bedU.uDry.value = enteringDry
          ? dry0 + (1 - dry0) * THREE.MathUtils.smoothstep(k, 0.45, 1.0)
          : dry0 * (1 - THREE.MathUtils.smoothstep(k, 0.0, 0.38));
        const aScale = enteringDry
          ? 1 - THREE.MathUtils.smoothstep(k, 0.84, 1.0)
          : THREE.MathUtils.smoothstep(k, 0.0, 0.14);
        const a = waterAlpha * aScale;
        waterTopU.uAlpha.value = a;
        waterWallU.uAlpha.value = a;
        const vis = a > 0.01 && (k < 1 || !enteringDry);
        waterTopMesh.visible = vis;
        waterWallMesh.visible = vis;
        if (k >= 1) {
          if (enteringDry) {
            bedU.uWaterDelta.value = waterDelta;
            waterTopU.uWaterDelta.value = waterDelta;
            waterTopMesh.position.y = getWaterY();
            waterWallU.uWaterY.value = getWaterY();
          }
          archeoLayer.updateExag(exag, getWaterY(), renderMode === 'dry');
          syncSharedScenery();
        }
      }, 'inout');
      return;
    }

    updateBlockGeometry();
    archeoLayer.updateExag(exag, getWaterY(), renderMode === 'dry');
    syncSharedScenery();
    if (waterAlpha > 0.01 && (waterTopU.uAlpha.value > 0.01 || toAlpha > 0.01)) {
      waterTopMesh.visible = true;
      waterWallMesh.visible = true;
    }
    tweens.to('dry', bedU.uDry.value, toDry, 420, v => { bedU.uDry.value = v; }, 'inout');
    tweens.to('walpha', waterTopU.uAlpha.value, toAlpha, 420, (a, k) => {
      waterTopU.uAlpha.value = a;
      waterWallU.uAlpha.value = a;
      const vis = a > 0.01 && (k < 1 || renderMode !== 'dry');
      waterTopMesh.visible = vis;
      waterWallMesh.visible = vis;
    }, 'inout');
  });
});

// Relief style (Lisse / Gradins 1 m / Gradins 2 m)
document.querySelectorAll('[data-relief]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-relief]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    reliefMode = btn.dataset.relief;
    bedU.uStepSize.value = reliefMode === 'steps1' ? 1 : reliefMode === 'steps2' ? 2 : 0;
    updateBlockGeometry();
  });
});

let gourgueSyncRaf = 0, gourgueSettleTimer = 0;
const scheduleGourgueFastSync = () => {
  if (!gourgueSyncRaf) {
    gourgueSyncRaf = requestAnimationFrame(() => {
      gourgueSyncRaf = 0;
      updateBlockGeometry();
      archeoLayer.updateExag(exag, getWaterY(), renderMode === 'dry');
      const refreshed = transect.refreshExag(exag, getWaterY());
      if (refreshed) profileChart.render(refreshed);
    });
  }
  clearTimeout(gourgueSettleTimer);
  gourgueSettleTimer = setTimeout(syncSharedScenery, 80);
};

// Exaggeration slider
document.getElementById('exag').addEventListener('input', e => {
  exag = +e.target.value;
  document.getElementById('exag-val').textContent = `×${exag}`;
  scheduleGourgueFastSync();
});

// Water & transparent walls opacity
document.getElementById('water-alpha').addEventListener('input', e => {
  tweens.cancel('walpha');
  waterAlpha = +e.target.value / 100;
  document.getElementById('water-alpha-val').textContent = `${e.target.value} %`;
  waterTopU.uAlpha.value = waterAlpha;
  waterWallU.uAlpha.value = waterAlpha;
  waterTopMesh.visible = renderMode !== 'dry' && waterAlpha > 0.01;
  waterWallMesh.visible = renderMode !== 'dry' && waterAlpha > 0.01;
});

// Water level NGF
const ngfInput = document.getElementById('ngf');
const ngfVal = document.getElementById('ngf-val');
const setNgf = (val, fast = false) => {
  curNgf = THREE.MathUtils.clamp(val, 13.0, 21.5);
  waterDelta = curNgf - REF_NGF;
  ngfInput.value = Math.max(16.0, curNgf).toFixed(2);
  const diff = waterDelta;
  if (Math.abs(diff) < 0.015) {
    ngfVal.textContent = `${nf(curNgf, 2)} m NGF · réel`;
    ngfVal.className = 'row-val ngf-ref';
  } else {
    const sign = diff > 0 ? '+' : '−';
    ngfVal.textContent = `${nf(curNgf, 2)} m NGF (${sign}${nf(Math.abs(diff), 2)} m)`;
    ngfVal.className = diff < 0 ? 'row-val ngf-low' : 'row-val';
  }
  if (fast) {
    scheduleGourgueFastSync();
  } else {
    updateBlockGeometry();
    archeoLayer.updateExag(exag, getWaterY(), renderMode === 'dry');
    syncSharedScenery();
    const refreshed = transect.refreshExag(exag, getWaterY());
    if (refreshed) profileChart.render(refreshed);
  }
};
ngfInput.addEventListener('input', e => { tweens.cancel('ngf'); setNgf(+e.target.value, true); });
document.getElementById('btn-ngf-real').addEventListener('click', () => {
  tweens.to('ngf', curNgf, REF_NGF, 850, (v, k) => setNgf(v, k < 1), 'inout');
});
document.getElementById('btn-ngf-iron').addEventListener('click', () => {
  tweens.to('ngf', curNgf, REF_NGF - 7.0, 850, (v, k) => setNgf(v, k < 1), 'inout');
});

// Sun hour
document.getElementById('sun-hour').addEventListener('input', e => updateSun(+e.target.value));

// Layer toggles
document.getElementById('tog-iso').addEventListener('click', e => {
  showIso = e.currentTarget.classList.toggle('active');
  tweens.to('iso', bedU.uIso.value, showIso ? 1 : 0, 300, v => { bedU.uIso.value = v; });
});
document.getElementById('tog-archeo').addEventListener('click', e => {
  const on = e.currentTarget.classList.toggle('active');
  archeoLayer.setVisible(on);
  document.getElementById('archeo-mode-wrap').style.display = on ? '' : 'none';
  if (!on) archeoCard.classList.remove('open');
});
document.getElementById('tog-bldg').addEventListener('click', e => {
  buildingsLayer.mesh.visible = e.currentTarget.classList.toggle('active');
});
document.getElementById('tog-pois').addEventListener('click', e => {
  showPois = e.currentTarget.classList.toggle('active');
  poisEl.style.display = showPois ? '' : 'none';
});

// Archaeology restitution mode
document.querySelectorAll('[data-amode]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-amode]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    archeoLayer.setRestitutionMode(btn.dataset.amode);
  });
});

// Quick camera views
document.querySelectorAll('[data-view]').forEach(btn => {
  btn.addEventListener('click', () => {
    const v = VIEWS[btn.dataset.view];
    if (v) flyTo(v.pos, v.target);
  });
});

// Transect tool toggle
const btnMeasure = document.getElementById('btn-measure');
const profileBox = document.getElementById('profile-box');
const closeMeasure = () => {
  measureMode = false;
  btnMeasure.classList.remove('active');
  document.body.classList.remove('measure-mode');
  transect.clear();
  profileChart.clear();
  profileBox.classList.remove('open');
};
btnMeasure.addEventListener('click', () => {
  if (measureMode) { closeMeasure(); return; }
  measureMode = true;
  btnMeasure.classList.add('active');
  document.body.classList.add('measure-mode');
  profileBox.classList.add('open');
  profileStats.textContent = 'Cliquez un 1ᵉʳ point sur la maquette…';
});
document.getElementById('profile-close').addEventListener('click', closeMeasure);
addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (measureMode || profileBox.classList.contains('open')) closeMeasure();
    archeoCard.classList.remove('open');
  }
});

// Compass reset North
const compassNeedle = document.getElementById('compass-needle');
document.getElementById('compass').addEventListener('click', () => {
  const dist = cam.position.distanceTo(ctl.target);
  const polar = ctl.getPolarAngle();
  flyTo(
    new THREE.Vector3(ctl.target.x, ctl.target.y + Math.cos(polar) * dist, ctl.target.z + Math.sin(polar) * dist),
    ctl.target.clone(),
    0.55
  );
});

// Resize
addEventListener('resize', () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  quality.resize();
});

for (const m of [terrainMesh, skirtMesh, waterWallMesh, frameLines]) {
  m.matrixAutoUpdate = false;
  m.updateMatrix();
}

await renderer.compileAsync(scene, cam).catch(() => {});
const loadEl = document.getElementById('load');
wireLoad.accelerateExit();
if (loadBar) loadBar.style.transform = 'scaleX(1)';
loadEl.classList.add('done');
setTimeout(() => { wireLoad.dispose(); loadEl.remove(); }, 500);
const arrival = hasSharedCam
  ? { step: () => false }
  : playMaquetteArrival({
    camera: cam,
    controls: ctl,
    homePos: VIEWS.home.pos,
    homeTarget: VIEWS.home.target,
    reducedMotion: REDUCED_MOTION,
  });

// ---------- Render loop
const maquetteXR = setupMaquetteXR({
  renderer, scene, camera: cam, controls: ctl,
  getBounds: () => ({ cx: BLOCK_CX, cz: BLOCK_CZ, span: Math.max(BLOCK_LEN, BLOCK_WID) }),
});
const blockPanBounds = {
  minX: BLOCK_CX - BLOCK_LEN * 0.75,
  maxX: BLOCK_CX + BLOCK_LEN * 0.75,
  minZ: BLOCK_CZ - BLOCK_WID * 0.75,
  maxZ: BLOCK_CZ + BLOCK_WID * 0.75,
};
const idleGate = createIdleThrottle({ idleAfterMs: 2200, sleepIntervalMs: 220 });
const idleLastPos = new THREE.Vector3(), idleLastQuat = new THREE.Quaternion(), camWorldPos = new THREE.Vector3();
const timer = new THREE.Timer();
timer.connect(document);
renderer.setAnimationLoop((now, frame) => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.08);
  const dtMs = dt * 1000;
  const elapsed = timer.getElapsed();
  const xrPresenting = maquetteXR.presenting;
  if (xrPresenting) maquetteXR.step?.(dt, frame);

  if (!xrPresenting) {
    viewShift.step();
    stepHover();
  }

  const arriving = arrival.step(dtMs);
  const tweening = tweens.step(dtMs);
  const flying = camFlight.step(dtMs);
  if (!flying && !arriving && !xrPresenting) {
    ctl.update();
    clampControlTargetBounds(ctl, cam, blockPanBounds);
  }

  if (xrPresenting) {
    const xrCam = renderer.xr.getCamera?.();
    if (xrCam) xrCam.getWorldPosition(camWorldPos);
    if (!xrCam || camWorldPos.lengthSq() < 1e-4) cam.getWorldPosition(camWorldPos);
  } else {
    camWorldPos.copy(cam.position);
  }

  const camMoved = camWorldPos.distanceToSquared(idleLastPos) > 1e-4
    || 1 - Math.abs(cam.quaternion.dot(idleLastQuat)) > 1e-10;
  idleLastPos.copy(camWorldPos);
  idleLastQuat.copy(cam.quaternion);
  if (!xrPresenting && !idleGate.shouldRender(now, Boolean(camMoved || flying || arriving || tweening || cursor.group.visible || clickPing.group.visible))) return;

  waterTopU.uTime.value = elapsed;
  beaurivageScenery.update(elapsed, camWorldPos);
  sangPortsScenery.update(elapsed, camWorldPos);
  roadsLayer.updateLod(camWorldPos);
  cursor.update(elapsed, cam);
  clickPing.update(cam);
  zoneNav?.setCameraPose(camWorldPos, xrPresenting ? camWorldPos : ctl.target);
  if (showPois && !xrPresenting) {
    projectPois(poiItems, cam, tmpV, now, item => {
      const d = sampleRawDepthAt(item.x, item.z);
      return item.archeo ? -d * exag + item.yOff : sampleReliefAt(item.x, item.z) * landScale(exag) + item.yOff;
    });
  }

  const azDeg = THREE.MathUtils.radToDeg(ctl.getAzimuthalAngle()).toFixed(1);
  if (azDeg !== compassNeedle._az) {
    compassNeedle.style.transform = `rotate(${azDeg}deg)`;
    compassNeedle._az = azDeg;
  }

  if (!xrPresenting) quality.frame(dtMs, now, Boolean(flying || arriving || tweening));
  renderer.render(scene, cam);
});

addEventListener('pagehide', () => {
  renderer.setAnimationLoop(null);
  ctl.dispose();
  maquetteXR?.dispose?.();
});
