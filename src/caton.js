import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement (design.md § Texte)
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { createIGNBuildings, createSoundingCursor, createTransectTool } from './sceneObjects.js';
import { createCatonScenery } from './catonProps.js';
import { isCatonKioskBuilding } from './lakeDecor.js';
import { loadLandmarks } from './landmarks.js';
import { createRoadsAndCycleways } from './roadsLayer.js';
import { createAsphaltSurface } from './surfaces.js';
import { decoratePoi, selectPoiEl, POI_COLORS } from './poiLabel.js';
import { createSmoothFlight, createClickPing } from './cameraFlight.js';
import { clampControlTargetBounds } from './sceneControlsRig.js';
import { createAdaptiveQuality } from './quality.js';
import { calibrateSkyVisuals, createLandesMaquetteEnv } from './environment.js';
import { createHeightfieldPicker } from './maquettePerf.js';
import {
  createViewShift, setupMaquetteTopBar,
  createPoiProjector, createInteractiveProfileChart,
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
import './uiTest.js';
import './rangeFill.js';

// ---------- Tracked asset loader (reuses existing public/data assets)
const { wireLoad, loadBar, fetchT, loadOrtho } = createMaquetteLoader({
  label: 'Chargement de la Plage de Caton…',
  focusBox: { cx: 4640, cz: -1410, len: 960, wid: 480, theta: 0 },
});

const orthoPromise = Promise.all(['ortho_wide', 'ortho_sanguinet'].map(loadOrtho));

const [
  zoneMeta, zoneDepthBuf, zoneSdfBuf, zoneReliefBuf,
  buildingsAll, treesData, wideMeta, sangMeta, waterLevelData, roadsCyclewaysData,
] = await Promise.all([
  fetchT('/data/zone.json').then(r => r.json()),
  fetchT('/data/zone_depth_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/zone_sdf_i16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/zone_relief_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/buildings.json').then(r => r.json()),
  fetchT('/data/caton_trees.json').then(r => r.json()),
  fetchT('/data/ortho_wide.json').then(r => r.json()),
  fetchT('/data/ortho_sanguinet.json').then(r => r.json()),
  fetchT('/data/water_level.json').then(r => r.json()).catch(() => ({ ngf: 20.70, refNgf: 20.70 })),
  fetchT('/data/roads_cycleways.json').then(r => r.json()).catch(() => ({ main: [], local: [], cycle: [] })),
]);

const [orthoWideTex, orthoSangTex] = await orthoPromise;

// ---------- French formatting & user preferences (design.md)
const nf = (v, digits = 1) => v.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const CAN_HOVER = matchMedia('(hover: hover)').matches;
const IDLE_READ = CAN_HOVER ? 'Survolez la maquette' : 'Touchez la maquette';
const REDUCED_MOTION = new URLSearchParams(location.search).get('reduced') === '1';
document.getElementById('read-txt').textContent = IDLE_READ;

// ---------- Data grids (3.0 m native LiDAR HD + OSM SDF + bathymetry)
const zDepth = new Uint16Array(zoneDepthBuf);
const zSdf = new Int16Array(zoneSdfBuf);
const zRelief = new Uint16Array(zoneReliefBuf);
const { nx: znx, nz: znz, cell: zcell, xmin: zxmin, zmin: zzmin, scale: zscale } = zoneMeta;

const REF_NGF = Number.isFinite(waterLevelData.refNgf) ? waterLevelData.refNgf : 20.70;
let curNgf = Number.isFinite(waterLevelData.ngf) ? waterLevelData.ngf : REF_NGF;
let waterDelta = curNgf - REF_NGF;

// ---------- Plage de Caton rectangular block (960 x 480 m, ratio 2:1, aligned North-South)
// Covers the two western coves, the wooded promontory, the main Caton beach crescent,
// the south-east reedbed cove, and the camping/road edge to the north-east.
const BLOCK_CX = 4640;
const BLOCK_CZ = -1410;
const BLOCK_LEN = 960; // East-West (x in [4160, 5120])
const BLOCK_WID = 480; // North-South (z in [-1650, -1170])

const isInsideBlock = (wx, wz, margin = 0) =>
  Math.abs(wx - BLOCK_CX) <= BLOCK_LEN * 0.5 - margin &&
  Math.abs(wz - BLOCK_CZ) <= BLOCK_WID * 0.5 - margin;

const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

const sampleZoneBilin = (arr, div, wx, wz) => {
  const fx = THREE.MathUtils.clamp((wx - zxmin) / zcell, 0, znx - 1.001);
  const fz = THREE.MathUtils.clamp((wz - zzmin) / zcell, 0, znz - 1.001);
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k00 = j0 * znx + i0, k10 = k00 + 1, k01 = k00 + znx, k11 = k01 + 1;
  return ((arr[k00] * (1 - u) + arr[k10] * u) * (1 - v) + (arr[k01] * (1 - u) + arr[k11] * u) * v) / div;
};

const sampleRawDepthAt = (wx, wz) => sampleZoneBilin(zDepth, zscale, wx, wz);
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

// ---------- Renderer & Studio Scene
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = false;
window.__renderer = renderer;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const requestShadowUpdate = () => { renderer.shadowMap.needsUpdate = true; };
document.body.appendChild(renderer.domElement);
const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0a131f');
scene.fog = new THREE.FogExp2('#0a131f', 0.00014);
scene.environment = createLandesMaquetteEnv(renderer);
scene.environmentIntensity = 1.04;

// Optional sunlit Landes summer sky (toggled via "Ciel jour" chip for eye-level beach views)
const skyMesh = new Sky();
skyMesh.scale.setScalar(14000);
skyMesh.visible = false;
skyMesh.material.uniforms.turbidity.value = 1.6;
skyMesh.material.uniforms.rayleigh.value = 1.90;
skyMesh.material.uniforms.mieCoefficient.value = 0.0022;
skyMesh.material.uniforms.mieDirectionalG.value = 0.80;
calibrateSkyVisuals(skyMesh, { exposure: 0.13, horizonTint: '#98bddc', cloudCoverage: 0.46, cloudDensity: 0.62 });
scene.add(skyMesh);
let daySkyMode = false;

// Dedicated group for future custom Three.js elements (trees, reedbeds, boats, beach props)
const customLayer = new THREE.Group();
customLayer.name = 'CatonCustomThreeJS';
scene.add(customLayer);

const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 2, 16000);
const ctl = new MapControls(cam, renderer.domElement);
Object.assign(ctl, {
  enableDamping: true,
  dampingFactor: 0.072,
  screenSpacePanning: false,
  zoomToCursor: true,
  zoomSpeed: 1.22,
  rotateSpeed: 0.64,
  panSpeed: 0.92,
  minDistance: 25,
  maxDistance: 3500,
  maxPolarAngle: THREE.MathUtils.degToRad(88),
});
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Maquette 3D de la Plage de Caton — flèches pour déplacer la carte');
ctl.listenToKeyEvents(renderer.domElement);
const quality = createAdaptiveQuality({ renderer, camera: cam });
ctl.addEventListener('start', () => quality.setInteracting(true));
ctl.addEventListener('end', () => quality.setInteracting(false));

// Studio / solar lighting with soft directional shadows over the 960 x 480 m beach block
const sunLight = new THREE.DirectionalLight('#fff5e4', 2.45);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -560;
sunLight.shadow.camera.right = 560;
sunLight.shadow.camera.top = 360;
sunLight.shadow.camera.bottom = -360;
sunLight.shadow.camera.near = 200;
sunLight.shadow.camera.far = 3600;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.035;
sunLight.target.position.set(BLOCK_CX, 0, BLOCK_CZ);
scene.add(sunLight, sunLight.target);
const fillLight = new THREE.DirectionalLight('#7cb8e8', 0.68);
fillLight.position.set(BLOCK_CX - 900, 500, BLOCK_CZ - 800);
scene.add(fillLight);
const hemiLight = new THREE.HemisphereLight('#cde4f8', '#152230', 0.88);
scene.add(hemiLight);
const sunDir = new THREE.Vector3(0.45, 0.72, 0.52).normalize();

// ---------- Depth colour ramp (single source of truth, design.md § Profondeur)
const { DMAX, DEPTH_STOPS, rampTex, depthToHex } = createDepthRamp();
configureOrthoTextures([orthoWideTex, orthoSangTex], maxAniso);

// GPU DataTexture (3.0 m zone)
const zHalf = new Uint16Array(znx * znz * 2);
for (let k = 0; k < znx * znz; k++) {
  zHalf[2 * k] = THREE.DataUtils.toHalfFloat(zDepth[k] / zscale);
  zHalf[2 * k + 1] = THREE.DataUtils.toHalfFloat(zSdf[k] / 10);
}
const zoneDataTex = new THREE.DataTexture(zHalf, znx, znz, THREE.RGFormat, THREE.HalfFloatType);
zoneDataTex.minFilter = zoneDataTex.magFilter = THREE.LinearFilter;
zoneDataTex.needsUpdate = true;

// ---------- Native 3.0 m Terrain Mesh (320 x 160 quads -> 1 vertex per 3 m LiDAR HD cell!)
const NU = 320;
const NV = 160;
const terrainGeo = new THREE.BufferGeometry();
const vertCount = (NU + 1) * (NV + 1);
const tPos = new Float32Array(vertCount * 3);
const tRawD = new Float32Array(vertCount);
const tSdf = new Float32Array(vertCount);
const tRel = new Float32Array(vertCount);

for (let j = 0; j <= NV; j++) {
  const wz = BLOCK_CZ + (j / NV - 0.5) * BLOCK_WID;
  for (let i = 0; i <= NU; i++) {
    const wx = BLOCK_CX + (i / NU - 0.5) * BLOCK_LEN;
    const k = j * (NU + 1) + i;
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
    const a = j * (NU + 1) + i, b = a + 1, c = a + (NU + 1), d = c + 1;
    tIdx[p++] = a; tIdx[p++] = c; tIdx[p++] = b;
    tIdx[p++] = b; tIdx[p++] = c; tIdx[p++] = d;
  }
}
terrainGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
terrainGeo.setIndex(new THREE.BufferAttribute(tIdx, 1));

// State
let exag = +document.getElementById('exag').value;
let waterAlpha = +document.getElementById('water-alpha').value / 100;
let renderMode = 'bathy';
let reliefMode = 'smooth';
let showIso = true;
let showPois = true;

const landScale = e => 1.0 + (e - 1.0) * 0.12;
const getWaterY = () => (waterDelta >= 0 ? waterDelta * landScale(exag) : waterDelta * exag);
const getBaseY = () => -Math.max(7.5 * exag + 24, 42);

const quantizeDepth = d => {
  if (reliefMode === 'smooth' || d <= 0.02) return d;
  const step = reliefMode === 'steps05' ? 0.5 : 1.0;
  const q = Math.floor(d / step) * step;
  const frac = (d - q) / step;
  return q + smooth(0.84, 1.0, frac) * step;
};

const evalTerrainY = (sd, rawD, relM) => {
  if (sd > 0) {
    const qd = quantizeDepth(rawD);
    return -exag * Math.max(qd, 0.08) * smooth(0, 8, sd);
  }
  return relM * landScale(exag) * smooth(0, 8, -sd);
};

// Terrain shader
const bedU = {
  uZoneData: { value: zoneDataTex },
  uZoneOrigin: { value: new THREE.Vector2(zxmin, zzmin) },
  uZoneSize: { value: new THREE.Vector2((znx - 1) * zcell, (znz - 1) * zcell) },
  uZoneN: { value: new THREE.Vector2(znx, znz) },
  uRamp: { value: rampTex },
  uDMax: { value: DMAX },
  uExag: { value: exag },
  uWaterDelta: { value: waterDelta },
  uMode: { value: 0 },
  uDry: { value: 0 },
  uStepSize: { value: 0 },
  uIso: { value: 1 },
  uLand3D: { value: 1 },
  uSunDir: { value: sunDir.clone() },
  uOrthoWide: { value: orthoWideTex },
  uWideOrigin: { value: new THREE.Vector2(wideMeta.x0, wideMeta.z0) },
  uWideSize: { value: new THREE.Vector2(wideMeta.W, wideMeta.D) },
  uOrthoSanguinet: { value: orthoSangTex },
  uSangOrigin: { value: new THREE.Vector2(sangMeta.x0, sangMeta.z0) },
  uSangSize: { value: new THREE.Vector2(sangMeta.W, sangMeta.D) },
};

const terrainMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0.02 });
terrainMat.customProgramCacheKey = () => 'caton-terrain-v1';
terrainMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, bedU);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vW;
uniform sampler2D uZoneData, uRamp, uOrthoWide, uOrthoSanguinet;
uniform vec2 uZoneOrigin, uZoneSize, uZoneN, uWideOrigin, uWideSize, uSangOrigin, uSangSize;
uniform float uDMax, uExag, uWaterDelta, uMode, uDry, uStepSize, uIso, uLand3D;
uniform vec3 uSunDir;

vec3 srgbL(vec3 c) { return pow(c, vec3(2.2)); }
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float sampleDepthPx(vec2 wxz) {
  vec2 gz = (wxz - uZoneOrigin) / uZoneSize;
  vec2 uvz = (clamp(gz, 0.0, 1.0) * (uZoneN - 1.0) + 0.5) / uZoneN;
  return max(texture2D(uZoneData, uvz).r, 0.0);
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
if (uStepSize > 0.1) {
  dispDep = floor(dep / uStepSize) * uStepSize + 0.5 * uStepSize;
}

float waterMask = smoothstep(-1.4, 1.4, sd);
if (uWaterDelta < -0.05) {
  waterMask *= smoothstep(0.0, 0.2, dep);
}

vec3 wc = vec3(0.0);
if (waterMask > 0.001) {
  float st = 3.0;
  float dR = sampleDepthPx(vW.xz + vec2(st, 0.0));
  float dL = sampleDepthPx(vW.xz - vec2(st, 0.0));
  float dD = sampleDepthPx(vW.xz + vec2(0.0, st));
  float dU = sampleDepthPx(vW.xz - vec2(0.0, st));
  float shEx = max(uExag * 2.2, 12.0);
  vec3 bedN = normalize(vec3((dR - dL) * shEx / (2.0 * st), 1.0, (dD - dU) * shEx / (2.0 * st)));
  float hill = mix(0.68, 1.22, clamp(dot(bedN, normalize(uSunDir)), 0.0, 1.0));

  vec3 wcBathy = texture2D(uRamp, vec2(clamp(dispDep / uDMax, 0.0, 1.0), 0.5)).rgb;
  vec3 wcNat = mix(srgbL(vec3(0.76, 0.68, 0.50)), srgbL(vec3(0.14, 0.30, 0.34)), smoothstep(0.25, 2.8, dispDep));
  wcNat = mix(wcNat, srgbL(vec3(0.04, 0.11, 0.19)), smoothstep(2.5, 7.0, dispDep));
  vec3 wcDry = mix(srgbL(vec3(0.86, 0.79, 0.63)), srgbL(vec3(0.60, 0.53, 0.40)), smoothstep(0.5, 4.0, dispDep));
  wcDry = mix(wcDry, srgbL(vec3(0.36, 0.31, 0.24)), smoothstep(4.0, 7.5, dispDep));

  wc = mix(wcBathy, wcNat, uMode);
  wc = mix(wc, wcDry, uDry) * hill;

  if (uIso > 0.005 && sd > 0.0 && dep > 0.15) {
    float isoSub = isoline(dep, 0.5, 0.48) * 0.18;
    float iso1 = isoline(dep, 1.0, 0.75) * 0.34;
    wc = mix(wc, srgbL(vec3(0.88, 0.96, 1.0)), clamp(max(isoSub, iso1), 0.0, 0.48) * uIso);
  }
}

vec3 landCol = vec3(0.0);
float nFine = vnoise(vW.xz * 1.45);
if (waterMask < 0.999) {
  vec2 wg = (vW.xz - uWideOrigin) / uWideSize;
  vec3 photo = texture2D(uOrthoWide, clamp(wg, 0.001, 0.999)).rgb;
  vec2 sg = (vW.xz - uSangOrigin) / uSangSize;
  float inS = step(0.0, sg.x) * step(sg.x, 1.0) * step(0.0, sg.y) * step(sg.y, 1.0);
  if (inS > 0.0) photo = mix(photo, texture2D(uOrthoSanguinet, clamp(sg, 0.001, 0.999)).rgb, inS);

  float ld = max(-sd, 0.0);
  float nMacro = vnoise(vW.xz * 0.045);
  float nMid   = vnoise(vW.xz * 0.24);
  float nGrain = vnoise(vW.xz * 6.8);
  float nMicro = hash21(floor(vW.xz * 18.0));

  float isCrescent = smoothstep(4680.0, 4745.0, vW.x) * (1.0 - smoothstep(4975.0, 5030.0, vW.x))
                   * smoothstep(-1590.0, -1535.0, vW.z) * (1.0 - smoothstep(-1265.0, -1215.0, vW.z));
  float isCoves = smoothstep(4235.0, 4285.0, vW.x) * (1.0 - smoothstep(4525.0, 4565.0, vW.x))
                * smoothstep(-1598.0, -1555.0, vW.z);
  float beachW = 12.0 + 30.0 * max(isCrescent, isCoves * 0.72) + (nMacro - 0.5) * 9.0;

  float ripple = sin(sd * 2.2 + nMacro * 6.0 + nMid * 2.2) * 0.5 + 0.5;
  float footprint = (nFine - 0.5) * 0.075 + (nGrain - 0.5) * 0.065 + (nMicro - 0.5) * 0.045;
  float sandRelief = 0.96 + 0.045 * ripple + footprint;

  vec3 wetSand  = srgbL(vec3(0.56, 0.52, 0.43)) * (0.93 + 0.14 * nFine);
  vec3 paleSand = srgbL(vec3(0.84, 0.80, 0.71)) * sandRelief;
  vec3 warmSand = srgbL(vec3(0.76, 0.71, 0.60)) * sandRelief;
  vec3 sandCol = mix(wetSand, paleSand, smoothstep(0.0, 2.8, ld));
  sandCol = mix(sandCol, warmSand, smoothstep(10.0, 28.0, ld));
  // Subtle pine-needle & twig litter near the upper beach / tree line (real Caton photos)
  float litterZone = smoothstep(beachW * 0.42, beachW * 0.82, ld) * (1.0 - smoothstep(beachW * 0.82, beachW * 1.05, ld));
  vec3 litterCol = srgbL(vec3(0.50, 0.43, 0.33)) * (0.88 + 0.24 * nGrain);
  sandCol = mix(sandCol, litterCol, litterZone * smoothstep(0.35, 0.82, nMid * 0.65 + nFine * 0.35) * 0.55);
  float camD = length(cameraPosition - vW);
  float sparkle = step(0.988, nMicro) * (1.0 - smoothstep(35.0, 150.0, camD)) * smoothstep(2.5, 6.0, ld);
  sandCol += vec3(0.12, 0.11, 0.09) * sparkle;

  vec3 mossCol = mix(srgbL(vec3(0.24, 0.31, 0.18)), srgbL(vec3(0.36, 0.39, 0.23)), nMacro * 0.6 + nMid * 0.4);
  vec3 needleCol = srgbL(vec3(0.35, 0.27, 0.19)) * (0.90 + 0.20 * nFine);
  vec3 forestFloor = mix(mossCol, needleCol, smoothstep(0.40, 0.82, nMacro * 0.65 + nMid * 0.35) * 0.62);
  forestFloor *= 0.92 + 0.16 * nGrain;

  vec3 procLand = mix(sandCol, forestFloor, smoothstep(beachW * 0.62, beachW, ld));
  landCol = mix(photo, procLand, uLand3D);
}

// Delicate thin white lake-edge swash foam where water meets the sand
float foamLine = exp(-abs(sd) * 1.15) * (0.55 + 0.45 * nFine) * (1.0 - uDry) * 0.28;
vec3 finalCol = mix(landCol, wc, waterMask);
diffuseColor.rgb = mix(finalCol, srgbL(vec3(0.92, 0.96, 0.98)), foamLine * uLand3D);
`);
};

const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
terrainMesh.receiveShadow = true;
scene.add(terrainMesh);

// ---------- Perimeter indices & normals (axis-aligned North-South rectangle)
const PERIM = [[], [], [], []];
for (let i = 0; i <= NU; i++) PERIM[0].push(i);
for (let j = 0; j <= NV; j++) PERIM[1].push(j * (NU + 1) + NU);
for (let i = NU; i >= 0; i--) PERIM[2].push(NV * (NU + 1) + i);
for (let j = NV; j >= 0; j--) PERIM[3].push(j * (NU + 1));
const EDGE_NORMALS = [
  new THREE.Vector3(0, 0, -1), // North
  new THREE.Vector3(1, 0, 0),  // East
  new THREE.Vector3(0, 0, 1),  // South
  new THREE.Vector3(-1, 0, 0), // West
];

// ---------- Geological Cutaway Skirt + Bottom Cap + Transparent Water Volume
const WNU = 160, WNV = 80;
const {
  skirtGeo, skirtPos, skirtTop, skirtSd, skirtU, skirtMat, skirtMesh,
  capGeo, capMesh,
  waterTopGeo, wtPos, wtDep, wtSdf, waterTopU, waterTopMat, waterTopMesh,
  waterWallGeo, wWallPos, waterWallU, waterWallMat, waterWallMesh,
  frameGeo, framePts, frameLines,
} = createMaquetteCutawayShell({
  scene, perim: PERIM, edgeNormals: EDGE_NORMALS,
  skirtBaseY: -42, capLen: BLOCK_LEN, capWid: BLOCK_WID, capColor: '#0e1622',
  capPos: [BLOCK_CX, getBaseY(), BLOCK_CZ],
  wnu: WNU, wnv: WNV,
  fillWaterTop: (pos, dep, sdf) => {
    for (let j = 0; j <= WNV; j++) {
      const wz = BLOCK_CZ + (j / WNV - 0.5) * BLOCK_WID;
      for (let i = 0; i <= WNU; i++) {
        const wx = BLOCK_CX + (i / WNU - 0.5) * BLOCK_LEN;
        const k = j * (WNU + 1) + i;
        pos[k * 3] = wx; pos[k * 3 + 1] = 0; pos[k * 3 + 2] = wz;
        dep[k] = sampleRawDepthAt(wx, wz);
        sdf[k] = sampleSdfAt(wx, wz);
      }
    }
  },
  sunDir, waterAlpha, waterDelta, exag, rampTex, dMax: DMAX,
});

// ---------- Sync all dynamic geometries
let blockMaxDep = 6.0;
let cancelWaterSlice = () => {};
const updateBlockGeometry = () => {
  cancelWaterSlice();
  const posAttr = terrainGeo.attributes.position;
  let md = 0;
  for (let k = 0; k < vertCount; k++) {
    posAttr.setY(k, evalTerrainY(tSdf[k], tRawD[k], tRel[k]));
    if (tSdf[k] > 0 && tRawD[k] > md) md = tRawD[k];
  }
  blockMaxDep = Math.max(2.4, md);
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
      const wx = tPos[k * 3], ty = posAttr.getY(k), wz = tPos[k * 3 + 2];
      const topI = vOff + m * 2, botI = topI + 1;
      sAttr.setXYZ(topI, wx, ty, wz);
      sAttr.setXYZ(botI, wx, baseY, wz);
      skirtTop[topI] = skirtTop[botI] = ty;
      skirtSd[topI] = skirtSd[botI] = tSdf[k];
      const isWet = tSdf[k] > -1.0 && ty < wy - 0.03;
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
  wAttr.needsUpdate = true; waterWallGeo.computeBoundingSphere();

  const x0 = BLOCK_CX - BLOCK_LEN * 0.5, x1 = BLOCK_CX + BLOCK_LEN * 0.5;
  const z0 = BLOCK_CZ - BLOCK_WID * 0.5, z1 = BLOCK_CZ + BLOCK_WID * 0.5;
  const topY = wy + 0.6;
  const segs = [
    [x0, baseY, z0, x1, baseY, z0], [x1, baseY, z0, x1, baseY, z1],
    [x1, baseY, z1, x0, baseY, z1], [x0, baseY, z1, x0, baseY, z0],
    [x0, topY, z0, x1, topY, z0],   [x1, topY, z0, x1, topY, z1],
    [x1, topY, z1, x0, topY, z1],   [x0, topY, z1, x0, topY, z0],
    [x0, baseY, z0, x0, topY, z0],  [x1, baseY, z0, x1, topY, z0],
    [x1, baseY, z1, x1, topY, z1],  [x0, baseY, z1, x0, topY, z1],
  ];
  const fAttr = frameGeo.attributes.position;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    fAttr.setXYZ(i * 2, s[0], s[1], s[2]);
    fAttr.setXYZ(i * 2 + 1, s[3], s[4], s[5]);
  }
  fAttr.needsUpdate = true; frameGeo.computeBoundingSphere();

  bedU.uExag.value = exag;
  bedU.uWaterDelta.value = waterDelta;
  waterTopU.uWaterDelta.value = waterDelta;
  const visWater = (renderMode !== 'dry' && waterAlpha > 0.01) || waterTopU.uAlpha.value > 0.01;
  waterTopMesh.visible = visWater;
  waterWallMesh.visible = visWater;
};

const applyWaterSliceDelta = createWaterSliceUpdater({
  perim: PERIM, terrainGeo, tPos, tSdf, waterTopMesh, waterWallGeo, waterWallU, waterTopU, bedU,
  getExag: () => exag, landScale, eps: 0.03,
});

// ---------- Filtered IGN 3D Buildings inside Plage de Caton block (exclude octagonal kiosk replaced by GLB)
const blockBuildings = buildingsAll.filter(b => isInsideBlock(b[0] * 0.1, b[1] * 0.1, 8) && !isCatonKioskBuilding(b));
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
    relM: sampleReliefAt(wx, wz) * smooth(0, 8, -sampleSdfAt(wx, wz)),
    edgeBlend: 1.0,
  }),
  uniforms: bldgUniforms,
  groundU: { uWideOrigin: bedU.uWideOrigin, uWideSize: bedU.uWideSize },
  groundY: 0,
});

// ---------- Real IGN LiDAR HD Trees + Beach Scenery + Roads/Cycleways + Photo-built Octagonal Kiosk GLB
const scenery = createCatonScenery(customLayer, {
  bounds: { cx: BLOCK_CX, cz: BLOCK_CZ, len: BLOCK_LEN, wid: BLOCK_WID },
  treesData,
  sampleDepthAt, sampleRawDepthAt, sampleReliefAt, sampleSdfAt, evalTerrainY, getWaterY,
});
const roadsLayer = createRoadsAndCycleways(customLayer, {
  data: roadsCyclewaysData,
  sampleGroundYAt: (wx, wz) => evalTerrainY(sampleSdfAt(wx, wz), sampleRawDepthAt(wx, wz), sampleReliefAt(wx, wz)),
  clipFilter: (x, z) => isInsideBlock(x, z, 8),
  asphalt: createAsphaltSurface({ maxAniso }),
});

// Load real octagonal kiosk GLB (poste_secours_caton.glb built from Nov 2026 photos)
let kioskLandmark = null;
const KIOSK_X = 4883.8, KIOSK_Z = -1456.7;
const syncKioskLandmark = () => {
  if (!kioskLandmark) return;
  const y = evalTerrainY(sampleSdfAt(KIOSK_X, KIOSK_Z), sampleRawDepthAt(KIOSK_X, KIOSK_Z), sampleReliefAt(KIOSK_X, KIOSK_Z));
  kioskLandmark.position.set(KIOSK_X, y - 0.05, KIOSK_Z);
};
loadLandmarks(url => fetchT(url)).then(lms => {
  if (!lms || !lms.poste_secours_caton) return;
  const gx = sampleSdfAt(KIOSK_X + 4, KIOSK_Z) - sampleSdfAt(KIOSK_X - 4, KIOSK_Z);
  const gz = sampleSdfAt(KIOSK_X, KIOSK_Z + 4) - sampleSdfAt(KIOSK_X, KIOSK_Z - 4);
  const gn = Math.hypot(gx, gz) || 1;
  kioskLandmark = lms.poste_secours_caton.clone();
  kioskLandmark.name = 'monument:poste_secours_caton';
  kioskLandmark.rotation.y = Math.atan2(gx / gn, gz / gn) - 1.375 * Math.PI;
  kioskLandmark.visible = scenery.root.visible;
  customLayer.add(kioskLandmark);
  // Hide fallback procedural kiosk inside catonProps
  scenery.root.traverse(o => {
    if (o.userData && o.userData.catonPavilion) o.visible = false;
  });
  syncKioskLandmark();
  requestShadowUpdate();
}).catch(e => console.warn('[caton] poste_secours_caton:', e));

// ---------- Sounding cursor & Transect tool
const cursor = createSoundingCursor(scene);
const transect = createTransectTool(scene, sampleDepthAt);

let profileChart = null;
const syncAll = () => {
  updateBlockGeometry();
  scenery.updateLayout(renderMode === 'dry');
  syncKioskLandmark();
  roadsLayer.updateLayout();
  const refreshed = transect.refreshExag(exag, getWaterY());
  if (refreshed && profileChart) profileChart.render(refreshed);
  requestShadowUpdate();
};
syncAll();

// ---------- Camera presets
const VIEWS = {
  // 3/4 diorama view framed cleanly right of the left control panel
  home: {
    pos: new THREE.Vector3(BLOCK_CX - 380, 740, BLOCK_CZ + 1040),
    target: new THREE.Vector3(BLOCK_CX - 90, -24, BLOCK_CZ - 10),
  },
  // Top-down view matching the uploaded satellite photo
  top: {
    pos: new THREE.Vector3(BLOCK_CX - 90, 1380, BLOCK_CZ + 90),
    target: new THREE.Vector3(BLOCK_CX - 90, -10, BLOCK_CZ),
  },
  // Grazing cutaway looking right through the deep SW transparent water walls
  wall: {
    pos: new THREE.Vector3(BLOCK_CX - 760, 145, BLOCK_CZ + 490),
    target: new THREE.Vector3(BLOCK_CX - 140, -32, BLOCK_CZ - 40),
  },
  // Low beach-level view across the Caton crescent
  beach: {
    pos: new THREE.Vector3(4680, 95, -1190),
    target: new THREE.Vector3(4820, 4, -1450),
  },
  // Exact Viewsurf panoramic webcam vantage point (just lakeward of the beach kiosk, clear of the pines behind it)
  webcam: {
    pos: new THREE.Vector3(4882, 10.5, -1454),
    target: new THREE.Vector3(4680, 1.5, -1434),
  },
};

cam.position.copy(VIEWS.home.pos);
ctl.target.copy(VIEWS.home.target);
ctl.update();

// Expose clean hook for future Three.js scene building
window.__caton = {
  scene, cam, ctl, customLayer,
  sampleDepthAt, sampleRawDepthAt, sampleReliefAt, sampleSdfAt, evalTerrainY, getWaterY,
  bounds: { cx: BLOCK_CX, cz: BLOCK_CZ, len: BLOCK_LEN, wid: BLOCK_WID },
};

const clickPing = createClickPing(scene);
const camFlight = createSmoothFlight({ camera: cam, controls: ctl, reducedMotion: REDUCED_MOTION });
const flyTo = (pos, target, dur = null) => {
  camFlight.flyTo(target, pos, dur != null ? dur * 1000 : null, { maxArc: 260 });
};

// ---------- Local POI markers
const poisEl = document.getElementById('pois');
const poiItems = [
  { label: 'Plage de Caton', kind: 'plage', x: 4865, z: -1455, yOff: 12, onClick: () => flyTo(VIEWS.beach.pos, VIEWS.beach.target) },
  { label: 'Spot 1', kind: 'plage', x: 4724, z: -1478, yOff: 10, onClick: () => flyTo(new THREE.Vector3(4630, 125, -1330), new THREE.Vector3(4720, 0, -1488)) },
  { label: 'Parking', kind: 'lieu', x: 4785, z: -1610, yOff: 16, onClick: () => flyTo(new THREE.Vector3(4720, 210, -1420), new THREE.Vector3(4785, 6, -1610)) },
  { label: 'Yak Ocean', kind: 'port', x: 4285, z: -1585, yOff: 14, onClick: () => flyTo(new THREE.Vector3(4260, 210, -1350), new THREE.Vector3(4285, 0, -1585)) },
  { label: 'Roselière Sud-Est', kind: 'eau', x: 4915, z: -1255, yOff: 10, onClick: () => flyTo(new THREE.Vector3(4720, 190, -1110), new THREE.Vector3(4915, 0, -1255)) },
];
poiItems.forEach(item => {
  const btn = document.createElement('button');
  btn.type = 'button';
  decoratePoi(btn, item.label, item.kind);
  btn.addEventListener('click', () => {
    selectPoiEl(btn);
    clickPing.trigger(item.x, sampleReliefAt(item.x, item.z) * landScale(exag), item.z, POI_COLORS[item.kind] || '#38bdf8');
    item.onClick();
  });
  poisEl.appendChild(btn);
  item.el = btn;
});

const tmpV = new THREE.Vector3();
const _tmpFocus = new THREE.Vector3();
const sunWarmCol = new THREE.Color('#ffbe7b');
const projectPois = createPoiProjector();

// ---------- Sun lighting
const updateSun = hour => {
  const t = THREE.MathUtils.clamp((hour - 7) / 13, 0, 1);
  const elev = 14 + Math.sin(t * Math.PI) * 38;
  const azim = 95 + t * 155;
  const phi = THREE.MathUtils.degToRad(90 - elev);
  const theta = THREE.MathUtils.degToRad(180 - azim);
  sunDir.setFromSphericalCoords(1, phi, theta).normalize();
  sunLight.position.set(BLOCK_CX + sunDir.x * 2000, sunDir.y * 2000, BLOCK_CZ + sunDir.z * 2000);
  const warm = Math.abs(t - 0.5) * 2;
  sunLight.color.set('#fff6e8').lerp(sunWarmCol, warm * 0.65);
  bedU.uSunDir.value.copy(sunDir);
  waterTopU.uSunDir.value.copy(sunDir);
  waterWallU.uSunDir.value.copy(sunDir);
  skyMesh.material.uniforms.sunPosition.value.copy(sunDir);
  const h = Math.floor(hour), m = Math.round((hour - h) * 60);
  document.getElementById('sun-val').textContent = `${h} h ${String(m).padStart(2, '0')}`;
  requestShadowUpdate();
};
updateSun(+document.getElementById('sun-hour').value);

// ---------- Hover probing (throttled once per frame) & Interactive Transect
const probeTip = document.getElementById('probe-tip');
const readTxt = document.getElementById('read-txt');
const probeDot = document.getElementById('probe-dot');
const profileStats = document.getElementById('profile-stats');
let measureMode = false;

profileChart = createInteractiveProfileChart({
  canvas: document.getElementById('profile-canvas'),
  statsEl: profileStats,
  onFrameProfile: prof => {
    const a = prof.samples[0], b = prof.samples[prof.samples.length - 1];
    const d = Math.max(prof.dist, 20);
    const nxP = -(b.z - a.z) / d, nzP = (b.x - a.x) / d;
    const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
    const stand = THREE.MathUtils.clamp(d * 0.92, 80, 1200);
    clickPing.trigger(mx, getWaterY(), mz, '#ffd166');
    flyTo(new THREE.Vector3(mx + nxP * stand, Math.max(55, d * 0.45), mz + nzP * stand), new THREE.Vector3(mx, -prof.avgD * exag * 0.3, mz));
  },
  onClickSample: s => {
    clickPing.trigger(s.x, getWaterY(), s.z, '#ffd166');
    camFlight.focusPoint(new THREE.Vector3(s.x, getWaterY() - s.depth * exag, s.z), { zoomFactor: 0.78, minDist: 40, maxDist: 900, maxArc: 140 });
  },
  onHoverSample: s => {
    cursor.setPoint(s.x, s.z, Math.max(s.depth, 0.08), exag, getWaterY());
    readTxt.textContent = `Coupe à ${nf(s.dist, 0)} m · Profondeur ${nf(s.depth, 1)} m`;
    probeDot.style.background = depthToHex(s.depth);
  },
  onLeave: () => cursor.hide(),
});

const pickAt = createHeightfieldPicker({
  camera: cam,
  domElement: renderer.domElement,
  getBounds: () => ({
    minX: BLOCK_CX - BLOCK_LEN * 0.5, maxX: BLOCK_CX + BLOCK_LEN * 0.5,
    minY: getBaseY(), maxY: 60 * landScale(exag) + 10,
    minZ: BLOCK_CZ - BLOCK_WID * 0.5, maxZ: BLOCK_CZ + BLOCK_WID * 0.5,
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
      clickPing.trigger(pt.x, dep > 0.04 ? getWaterY() : pt.y, pt.z, dep > 0.04 ? '#38bdf8' : '#f5b971');
      _tmpFocus.set(pt.x, pt.y, pt.z);
      camFlight.focusPoint(_tmpFocus, {
        zoomFactor: 0.84,
        minDist: 42,
        maxDist: 1200,
        maxArc: 160,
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
  clickPing.trigger(pt.x, dep > 0.04 ? getWaterY() : pt.y, pt.z, '#38bdf8');
  _tmpFocus.set(pt.x, pt.y, pt.z);
  camFlight.focusPoint(_tmpFocus, {
    zoomFactor: 0.48,
    minDist: 36,
    maxDist: 800,
    maxArc: 200,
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
  if (dep > 0.04) {
    probeDot.style.background = depthToHex(dep);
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
    readTxt.textContent = `Plage / rive · Altitude ≈ ${nf(REF_NGF + rel, 1)} m NGF`;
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
    lift.y += 140;
    flyTo(lift, ctl.target.clone(), 0.34);
  },
});
const { hasSharedCam } = mountMaquetteQuickActions({
  renderer,
  scene,
  camera: cam,
  controls: ctl,
  getTitle: () => 'Plage de Caton 3D',
  getSubtitle: () => {
    const modeLabel = renderMode === 'dry' ? 'Asséché' : renderMode === 'nat' ? 'Naturel' : 'Bathymétrie';
    return `${modeLabel} · ${nf(curNgf, 2)} m NGF · Relief ×${exag}`;
  },
  getFilename: () => 'plage_caton_3d.png',
  getLegendStops: () => (renderMode === 'dry' ? DRY_LEGEND_STOPS : renderMode === 'nat' ? NATURAL_LEGEND_STOPS : DEPTH_STOPS),
  dMax: DMAX,
}) || {};
let zoneNav = null;
const scheduleZoneNav = () => {
  import('./zoneMapNav.js').then(({ mountZoneMapNav }) => {
    zoneNav = mountZoneMapNav({
      activeZone: 'caton',
      onSelectZone: z => {
        if (z.id === 'caton') { flyTo(VIEWS.home.pos, VIEWS.home.target); return true; }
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

cancelWaterSlice = () => tweens.cancel('wlevel');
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
      const floorD = -(blockMaxDep + 0.35);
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
      tweens.to('wlevel', 0, 1, 1450, k => {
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
          scenery.updateLayout(renderMode === 'dry');
        }
      }, 'inout');
      return;
    }

    syncAll();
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

document.querySelectorAll('[data-relief]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-relief]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    reliefMode = btn.dataset.relief;
    bedU.uStepSize.value = reliefMode === 'steps05' ? 0.5 : reliefMode === 'steps1' ? 1.0 : 0;
    syncAll();
  });
});

let catonSyncRaf = 0, catonSettleTimer = 0;
const scheduleCatonFastSync = () => {
  if (!catonSyncRaf) {
    catonSyncRaf = requestAnimationFrame(() => {
      catonSyncRaf = 0;
      updateBlockGeometry();
      const refreshed = transect.refreshExag(exag, getWaterY());
      if (refreshed && profileChart) profileChart.render(refreshed);
    });
  }
  clearTimeout(catonSettleTimer);
  catonSettleTimer = setTimeout(() => {
    scenery.updateLayout(renderMode === 'dry');
    syncKioskLandmark();
    roadsLayer.updateLayout();
    requestShadowUpdate();
  }, 80);
};

document.getElementById('exag').addEventListener('input', e => {
  exag = +e.target.value;
  document.getElementById('exag-val').textContent = `×${exag}`;
  scheduleCatonFastSync();
});

document.getElementById('water-alpha').addEventListener('input', e => {
  tweens.cancel('walpha');
  waterAlpha = +e.target.value / 100;
  document.getElementById('water-alpha-val').textContent = `${e.target.value} %`;
  waterTopU.uAlpha.value = waterAlpha;
  waterWallU.uAlpha.value = waterAlpha;
  waterTopMesh.visible = renderMode !== 'dry' && waterAlpha > 0.01;
  waterWallMesh.visible = renderMode !== 'dry' && waterAlpha > 0.01;
});

const ngfInput = document.getElementById('ngf');
const ngfVal = document.getElementById('ngf-val');
const setNgf = (val, fast = false) => {
  curNgf = THREE.MathUtils.clamp(val, 17.0, 21.5);
  waterDelta = curNgf - REF_NGF;
  ngfInput.value = curNgf.toFixed(2);
  if (Math.abs(waterDelta) < 0.015) {
    ngfVal.textContent = `${nf(curNgf, 2)} m NGF · réel`;
    ngfVal.className = 'row-val ngf-ref';
  } else {
    const sign = waterDelta > 0 ? '+' : '−';
    ngfVal.textContent = `${nf(curNgf, 2)} m NGF (${sign}${nf(Math.abs(waterDelta), 2)} m)`;
    ngfVal.className = waterDelta < 0 ? 'row-val ngf-low' : 'row-val';
  }
  if (fast) scheduleCatonFastSync();
  else syncAll();
};
ngfInput.addEventListener('input', e => { tweens.cancel('ngf'); setNgf(+e.target.value, true); });
document.getElementById('btn-ngf-real').addEventListener('click', () => {
  tweens.to('ngf', curNgf, REF_NGF, 850, (v, k) => setNgf(v, k < 1), 'inout');
});
document.getElementById('btn-ngf-low').addEventListener('click', () => {
  tweens.to('ngf', curNgf, REF_NGF - 1.5, 850, (v, k) => setNgf(v, k < 1), 'inout');
});

document.getElementById('sun-hour').addEventListener('input', e => updateSun(+e.target.value));
document.getElementById('tog-scenery').addEventListener('click', e => {
  const on = e.currentTarget.classList.toggle('active');
  scenery.setVisible(on);
  if (kioskLandmark) kioskLandmark.visible = on;
  roadsLayer.setVisible(on);
  requestShadowUpdate();
});
document.getElementById('tog-land3d').addEventListener('click', e => {
  const on = e.currentTarget.classList.toggle('active');
  tweens.to('land3d', bedU.uLand3D.value, on ? 1 : 0, 320, v => { bedU.uLand3D.value = v; });
});
document.getElementById('tog-sky').addEventListener('click', e => {
  daySkyMode = e.currentTarget.classList.toggle('active');
  skyMesh.visible = daySkyMode;
  if (daySkyMode) {
    scene.background = null;
    scene.fog.color.set('#98bddc');
    scene.fog.density = 0.00009;
    hemiLight.color.set('#dceeff');
    hemiLight.groundColor.set('#5a543f');
    hemiLight.intensity = 1.05;
  } else {
    scene.background = new THREE.Color('#0a131f');
    scene.fog.color.set('#0a131f');
    scene.fog.density = 0.00014;
    hemiLight.color.set('#cde4f8');
    hemiLight.groundColor.set('#152230');
    hemiLight.intensity = 0.88;
  }
});
document.getElementById('tog-iso').addEventListener('click', e => {
  showIso = e.currentTarget.classList.toggle('active');
  tweens.to('iso', bedU.uIso.value, showIso ? 1 : 0, 300, v => { bedU.uIso.value = v; });
});
document.getElementById('tog-bldg').addEventListener('click', e => {
  buildingsLayer.mesh.visible = e.currentTarget.classList.toggle('active');
  requestShadowUpdate();
});
document.getElementById('tog-pois').addEventListener('click', e => {
  showPois = e.currentTarget.classList.toggle('active');
  poisEl.style.display = showPois ? '' : 'none';
});

document.querySelectorAll('[data-view]').forEach(btn => {
  btn.addEventListener('click', () => {
    const v = VIEWS[btn.dataset.view];
    if (v) flyTo(v.pos, v.target);
  });
});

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
  if (e.key === 'Escape' && (measureMode || profileBox.classList.contains('open'))) closeMeasure();
});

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
  if (daySkyMode && skyMesh.material.uniforms.time) skyMesh.material.uniforms.time.value = elapsed;
  scenery.update(elapsed, camWorldPos);
  roadsLayer.updateLod(camWorldPos);
  cursor.update(elapsed, cam);
  clickPing.update(cam);
  zoneNav?.setCameraPose(camWorldPos, xrPresenting ? camWorldPos : ctl.target);
  if (showPois && !xrPresenting) {
    projectPois(poiItems, cam, tmpV, now, item => sampleReliefAt(item.x, item.z) * landScale(exag) + item.yOff);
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
