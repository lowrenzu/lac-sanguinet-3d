import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement (design.md § Texte)
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { createAdaptiveQuality } from './quality.js';
import { createEnvironment, PRESETS } from './environment.js';
import { createTweenBank, installPageTransitions, initSlidingSegmentedControls } from './transitions.js';
import { createIGNBuildings, createSoundingCursor, createTransectTool } from './sceneObjects.js';
import { createArchaeologyLayer } from './archaeology.js';
import { createCatonScenery } from './catonProps.js';
import { createBeaurivageScenery } from './beaurivageProps.js';
import { createSanguinetPortsScenery } from './sanguinetPortsProps.js';
import { createRoadsAndCycleways } from './roadsLayer.js';
import { createSanguinetForestAndParks } from './sanguinetForestLayer.js';
import { createSanguinetGrassLayer } from './sanguinetGrass.js';
import { createAdminBordersLayer } from './adminBordersLayer.js';
import { fetchT, baseReady, registerAppliers, setPaused as setLoaderPaused, waitUnpaused, getState, request as requestDataPart } from './dataLoader.js';
import { initLoadScreen, mountPartsList, mountSummary } from './loadingUi.js';
import { createPsConsole } from './psConsole.js';
import { createProfileController } from './lakeProfiles.js';
import { createTour } from './tour.js';
import {
  isReplacedBuilding, isCatonKioskBuilding, isCafeDuLacBuilding, isMuseeDuLacBuilding,
  isNauticalClubBuilding, isSanguinetCenterBuilding, isOreadesBuilding, isRueGrandsLacsBuilding,
  isExtraCenterBuilding, isRueEgliseBuilding, isSanguinetVilleBuilding, isSanguinetLakesideBuilding,
  MUSEE_LAC_POS, LE_SHERLOCK_POS, PHARMACIE_POS,
  RUE_EGLISE_CENTER, SANGUINET_VILLE_CENTER, SANGUINET_LAKESIDE_CENTER,
} from './buildingFilters.js';
import { createAsphaltSurface } from './surfaces.js';
import { decoratePoi, selectPoiEl, POI_COLORS } from './poiLabel.js';
import { createSmoothFlight, createClickPing } from './cameraFlight.js';
import { syncLegendPalette, createIdleThrottle, DRY_LEGEND_STOPS, NATURAL_LEGEND_STOPS } from './maquetteUi.js';
import {
  buildSurroundGroundGeo, createGroundMaterial,
  createLakebedMaterial, createLakeWaterMaterial,
} from './lakeTerrainShaders.js';
import { createSonarAndProfileController } from './sonarProfile.js';
import { createIntroController, REVEAL } from './introSequence.js';
import { createShoreFoliage } from './shoreFoliage.js';
import { createBayWildlife } from './bayWildlife.js';
import './uiRefresh.css';
import './modernLakeUi.css';
import './buttonSystem.css';
import './uiTest.js';
import './rangeFill.js';

// Chargement par parties (src/dataLoader.js, src/loadingUi.js) : la base du lac (≈ 12 Mo) s'affiche d'abord, le reste
// (profondeurs 5 m, photos haute définition) arrive selon les choix du visiteur.
const _bootParams = new URLSearchParams(location.search);
const loadScreen = initLoadScreen({ initialProfile: _bootParams.get('mode'), autoEnter: Boolean(_bootParams.get('mode') || _bootParams.has('cam')) });
// Orthophotos IGN en WebP : décodage hors du fil principal (createImageBitmap). Seule la photo large fait partie
// de la base ; les autres remplacent des textures vides à leur arrivée (voir « parties facultatives » en bas).
const loadOrthoBitmap = (name, part = 'base') => fetchT(`/data/${name}.webp`, part)
  .then(r => r.blob())
  .then(b => createImageBitmap(new Blob([b], { type: 'image/webp' })));

let [meta, rawBuf, sdfBuf, reliefBuf, buildingsData, wideMeta, sangMeta, portsMeta, southMeta, northMeta, gourgueMeta, gourgueBuf, waterLevelData, catonTreesData, beaurivageTreesData, sanguinetPortsTreesData, roadsCyclewaysData, sanguinetForestTreesData, sanguinetParksData, adminBordersData, orthoWideBmp] = await Promise.all([
  fetchT('/data/lake.json').then(r => r.json()),
  fetchT('/data/depth_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/sdf_i16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/relief_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/buildings.json').then(r => r.json()),
  fetchT('/data/ortho_wide.json').then(r => r.json()),
  fetchT('/data/ortho_sanguinet.json').then(r => r.json()),
  fetchT('/data/ortho_ports.json').then(r => r.json()),
  fetchT('/data/ortho_south.json').then(r => r.json()),
  fetchT('/data/ortho_north.json').then(r => r.json()),
  fetchT('/data/zone.json').then(r => r.json()),
  fetchT('/data/zone_depth_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/water_level.json').then(r => r.json()).catch(() => ({ ngf: 20.70, refNgf: 20.70 })),
  fetchT('/data/caton_trees.json').then(r => r.json()).catch(() => []),
  fetchT('/data/beaurivage_trees.json').then(r => r.json()).catch(() => []),
  fetchT('/data/sanguinet_ports_trees.json').then(r => r.json()).catch(() => []),
  fetchT('/data/roads_cycleways.json').then(r => r.json()).catch(() => ({ main: [], local: [], cycle: [] })),
  fetchT('/data/sanguinet_forest_trees.json').then(r => r.json()).catch(() => []),
  fetchT('/data/sanguinet_parks.json').then(r => r.json()).catch(() => []),
  fetchT('/data/admin_borders.json').then(r => r.json()).catch(() => ({ dept: [], commune: [] })),
  Promise.resolve(null),
]).catch(error => {
  loadScreen.showDownloadError();
  throw error;
});
// Displayed numbers follow French conventions (design.md § Nombres et profondeurs): "6,2 m", "20,70 m NGF".
const nf = (v, digits = 1) => v.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const CAN_HOVER = matchMedia('(hover: hover)').matches;
const IDLE_READ = CAN_HOVER ? 'Survolez le lac' : 'Touchez le lac';
const REDUCED_MOTION = new URLSearchParams(location.search).get('reduced') === '1';

const raw = new Uint16Array(rawBuf);
const sdf = new Int16Array(sdfBuf);
const reliefRaw = new Uint16Array(reliefBuf);
const gourgueRaw = new Uint16Array(gourgueBuf);
const { nx, nz, cell, xmin, zmin } = meta;
// Grille « fine » des profondeurs : la grille de 10 m au départ, remplacée par celle de 5 m quand la partie
// « Profondeurs détaillées » est chargée (voir « parties facultatives » en bas).
let G5 = { raw, sdf, nx, nz, cell, scale: meta.scale };
const depthAt = (i, j) => raw[j * nx + i] / meta.scale;
const sdAt = k => sdf[k] / 10;
const W = (nx - 1) * cell, D = (nz - 1) * cell;

const REF_NGF = Number.isFinite(waterLevelData.refNgf) ? waterLevelData.refNgf : 20.70;
let curNgf = Number.isFinite(waterLevelData.ngf) ? waterLevelData.ngf : REF_NGF;
let waterDelta = curNgf - REF_NGF;

const sampleRawDepthAt = (wx, wz) => {
  const gx = (wx - gourgueMeta.xmin) / gourgueMeta.cell;
  const gz = (wz - gourgueMeta.zmin) / gourgueMeta.cell;
  if (gx >= 2 && gz >= 2 && gx < gourgueMeta.nx - 3 && gz < gourgueMeta.nz - 3) {
    const i0 = gx | 0, j0 = gz | 0, u = gx - i0, v = gz - j0;
    const k00 = j0 * gourgueMeta.nx + i0, k10 = k00 + 1, k01 = k00 + gourgueMeta.nx, k11 = k01 + 1;
    const dB = (gourgueRaw[k00] * (1 - u) + gourgueRaw[k10] * u) * (1 - v)
             + (gourgueRaw[k01] * (1 - u) + gourgueRaw[k11] * u) * v;
    return dB / gourgueMeta.scale;
  }
  const fx = (wx - xmin) / G5.cell, fz = (wz - zmin) / G5.cell;
  if (fx < 0 || fz < 0 || fx >= G5.nx - 1 || fz >= G5.nz - 1) return 0;
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k00 = j0 * G5.nx + i0, k10 = k00 + 1, k01 = k00 + G5.nx, k11 = k01 + 1;
  const r5 = G5.raw;
  return ((r5[k00] * (1 - u) + r5[k10] * u) * (1 - v) + (r5[k01] * (1 - u) + r5[k11] * u) * v) / G5.scale;
};

const sampleDepthAt = (wx, wz) => {
  const rd = sampleRawDepthAt(wx, wz);
  if (rd > 0.02) return Math.max(0, rd + waterDelta);
  if (waterDelta > 0.02) {
    const i = Math.round((wx - xmin) / cell), j = Math.round((wz - zmin) / cell);
    if (i >= 0 && j >= 0 && i < nx && j < nz) {
      const relM = reliefRaw[j * nx + i] / 100;
      if (relM < waterDelta) return waterDelta - relM;
    }
  }
  return 0;
};

// ---------- renderer / scene (threejs-renderers)
// Détection GPU intégré avant création du WebGLRenderer : sur Intel Iris Xe / ANGLE D3D11, désactiver le MSAA 4×
// matériel tout en gardant une résolution plus nette divise par ~3 la bande passante ROP/fragment.
const IS_INTEGRATED_GPU = (() => {
  try {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const gl = cv.getContext('webgl2') || cv.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /intel|iris|uhd|hd graphics|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic/.test(name)
      && !/nvidia|geforce|quadro|rtx|radeon rx|arc a\d/.test(name);
  } catch {
    return false;
  }
})();
const renderer = new THREE.WebGLRenderer({ antialias: !IS_INTEGRATED_GPU, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_INTEGRATED_GPU ? 1 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
// Sur GPU intégré (Intel Iris Xe), BasicShadowMap (1 tap/px) au lieu de PCFShadowMap (9 taps/px) divise par 9 le coût d'ombres sur terrain + bâtiments
renderer.shadowMap.type = IS_INTEGRATED_GPU ? THREE.BasicShadowMap : THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
document.body.appendChild(renderer.domElement);
const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), IS_INTEGRATED_GPU ? 2 : 4);

const scene = new THREE.Scene();
// Light aerial perspective only: 0.000033 put a white veil over the map (+18 % luminance, −30 % saturation)
scene.fog = new THREE.FogExp2('#c6dae9', 0.00001);

const R_EARTH = 6378137.0;
const toXZ = (lat, lon) => [
  (lon - meta.lon0) * Math.PI / 180 * R_EARTH * Math.cos(THREE.MathUtils.degToRad(meta.lat0)),
  -(lat - meta.lat0) * Math.PI / 180 * R_EARTH,
];

const cam = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 4, 260000);
// Hero view: panoramic over Baie de Sanguinet (Port de Beaurivage bottom-left, Plage de Caton right,
// Pavillon & Estey left, straight down the drowned Gourgue canyon toward the Atlantic horizon)
const HOME = { pos: new THREE.Vector3(6480, 1180, -960), target: new THREE.Vector3(3820, 0, -1060) };
// Portrait screens (phones, tablets upright): look from the east, steeper, so the lake's long
// east–west axis runs up the screen — bay in the foreground, Atlantic dunes at the top.
if (innerWidth / Math.max(innerHeight, 1) < 0.9) {
  HOME.pos.set(7400, 9800, -200);
  HOME.target.set(-900, 0, -1100);
}
// Opening sequence starts from the 3/4 South-West wireframe silhouette (steep Atlantic dunes left, Gourgue canyon right)
const INTRO_FROM = { pos: new THREE.Vector3(980, 4950, 9650), target: new THREE.Vector3(-250, 0, -200) };
const BAY_VIEW = { pos: new THREE.Vector3(4292, 1328, 375), target: new THREE.Vector3(4163, 0, -757) };
const VAL_VIEW = { pos: new THREE.Vector3(2050, 1450, 720), target: new THREE.Vector3(1850, 0, -1080) };
const BOTH_VIEW = { pos: new THREE.Vector3(2950, 2150, 1450), target: new THREE.Vector3(3050, 0, -900) };
const [fx, fz] = toXZ(44.4907, -1.1819); // deepest cell of depth_u16.bin (21.6 m)
const DEEP_VIEW = { pos: new THREE.Vector3(fx + 1100, 1450, fz + 2550), target: new THREE.Vector3(fx, 0, fz) };
cam.position.copy(HOME.pos);
window.__cam = cam; window.__scene = scene;

const ctl = new MapControls(cam, renderer.domElement);
window.__ctl = ctl;
Object.assign(ctl, {
  enableDamping: true, dampingFactor: 0.072, screenSpacePanning: false, zoomToCursor: true,
  zoomSpeed: 1.25, rotateSpeed: 0.62, panSpeed: 1.0, keyPanSpeed: 25,
  minDistance: 12, maxDistance: 32000, maxPolarAngle: THREE.MathUtils.degToRad(86),
});
// Arrow keys pan the map only when the 3D view has focus (click or Tab), so panel sliders keep their keys.
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Vue 3D du lac — flèches pour déplacer la carte');
ctl.listenToKeyEvents(renderer.domElement);
ctl.target.copy(HOME.target);
ctl.update();
window.__ctl = ctl;

const yieldFrame = () => new Promise(r => requestAnimationFrame(r));
loadScreen.setStage('terrain', 'Construction du maillage 3D du lac (16 tuiles LOD)…', 0.38);
await yieldFrame();

// ---------- terrain mesh (one vertex per 10 m data cell, C1-continuous across shoreline with IGN MNT relief)
const geo = new THREE.PlaneGeometry(W, D, nx - 1, nz - 1);
geo.rotateX(-Math.PI / 2);
geo.translate(xmin + W / 2, 0, zmin + D / 2);
const pos = geo.attributes.position;
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const sdv = new Float32Array(pos.count), dv = new Float32Array(pos.count), rv = new Float32Array(pos.count);
for (let k = 0; k < pos.count; k++) {
  sdv[k] = sdAt(k);
  dv[k] = raw[k] / meta.scale;
  rv[k] = reliefRaw[k] / 100;
}
let exag = +document.getElementById('exag').value;

const GROUND_Y = 4.6;
const landScale = e => 1.0 + (e - 1.0) * 0.04;
const getWaterY = () => (waterDelta >= 0 ? waterDelta * landScale(exag) : waterDelta * exag);

const getLandInfoAt = (wx, wz) => {
  const fx = (wx - xmin) / cell, fz = (wz - zmin) / cell;
  if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return { relM: GROUND_Y, edgeBlend: 0 };
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k00 = j0 * nx + i0, k10 = k00 + 1, k01 = k00 + nx, k11 = k01 + 1;
  const relB = (rv[k00] * (1 - u) + rv[k10] * u) * (1 - v) + (rv[k01] * (1 - u) + rv[k11] * u) * v;
  const sdB = (sdv[k00] * (1 - u) + sdv[k10] * u) * (1 - v) + (sdv[k01] * (1 - u) + sdv[k11] * u) * v;
  const shoreTaper = smooth(0, 18, -sdB);
  const edgeCells = Math.min(fx, nx - 1 - fx, fz, nz - 1 - fz);
  const edgeBlend = sdB < -12 ? smooth(0, 12, edgeCells) : 1.0;
  return { relM: relB * shoreTaper, edgeBlend };
};

// Précalcul linéaire y(exag) = yBase0[k] + ySlope[k] * exag : recalcule les 1,32 M de sommets en < 2 ms au lieu de 22 ms
const yBase0 = new Float32Array(pos.count);
const ySlope = new Float32Array(pos.count);
for (let k = 0; k < pos.count; k++) {
  const sd = sdv[k];
  const i = k % nx, j = (k / nx) | 0;
  const edgeCells = Math.min(i, nx - 1 - i, j, nz - 1 - j);
  const edgeKeep = edgeCells < 26 ? smooth(0, 26, edgeCells) : 1;
  const edgeConst = GROUND_Y * (1 - edgeKeep);
  if (sd > 0) {
    yBase0[k] = edgeConst;
    ySlope[k] = -Math.max(dv[k], 0.22) * smooth(0, 32, sd) * edgeKeep;
  } else {
    const rt = rv[k] * smooth(0, 18, -sd) * edgeKeep;
    yBase0[k] = rt * 0.96 + edgeConst;
    ySlope[k] = rt * 0.04;
  }
}

// Même pente sur le GPU : l'ouverture exagère le relief au-delà du curseur sans réécrire les sommets (uExagBoost)
geo.setAttribute('aYSlope', new THREE.BufferAttribute(ySlope, 1));

const applyExag = (fast = false) => {
  const arr = pos.array;
  const ex = exag;
  for (let k = 0, n = pos.count; k < n; k++) {
    arr[k * 3 + 1] = yBase0[k] + ySlope[k] * ex;
  }
  pos.needsUpdate = true;
  if (!fast) {
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
};
applyExag(false);
await new Promise(r => requestAnimationFrame(r)); // laisse le filaire de chargement tourner à 60 ips pendant le montage

// Audit perf + 16 tuiles LOD 3 km × 3 km : au lieu d'un maillage monolithique de 2,4 M triangles,
// le terrain est découpé en 4×4 tuiles partageant le même buffer de sommets (`geo.attributes`).
// Chaque tuile dispose de 3 niveaux de détail (10 m / 20 m / 40 m) + frustum culling individuel.
const PHONE = matchMedia('(max-width: 640px), (pointer: coarse)').matches;
const TILE_STEP = 300; // 3 000 m par tuile (multiple de 4 -> raccords exacts entre LOD 1 / 2 / 4)
const buildTileIndex = (i0, i1, j0, j1, stride) => {
  const cols = [], rows = [];
  for (let i = i0; i < i1; i += stride) cols.push(i);
  cols.push(i1);
  for (let j = j0; j < j1; j += stride) rows.push(j);
  rows.push(j1);
  const idx = new Uint32Array((rows.length - 1) * (cols.length - 1) * 6);
  let p = 0;
  for (let r = 0; r < rows.length - 1; r++) {
    const r0 = rows[r] * nx, r1 = rows[r + 1] * nx;
    for (let c = 0; c < cols.length - 1; c++) {
      const a = r0 + cols[c], d = r0 + cols[c + 1];
      const b = r1 + cols[c], cc = r1 + cols[c + 1];
      idx[p++] = a; idx[p++] = b; idx[p++] = d;
      idx[p++] = b; idx[p++] = cc; idx[p++] = d;
    }
  }
  return new THREE.BufferAttribute(idx, 1);
};
const terrainTiles = [];
for (let j0 = 0; j0 < nz - 1; j0 += TILE_STEP) {
  const j1 = Math.min(nz - 1, j0 + TILE_STEP);
  for (let i0 = 0; i0 < nx - 1; i0 += TILE_STEP) {
    const i1 = Math.min(nx - 1, i0 + TILE_STEP);
    const tGeo = new THREE.BufferGeometry();
    tGeo.attributes = geo.attributes;
    const idx4 = buildTileIndex(i0, i1, j0, j1, 4);
    const idx2 = buildTileIndex(i0, i1, j0, j1, 2);
    tGeo.setIndex(idx4);
    const x0 = xmin + i0 * cell, x1 = xmin + i1 * cell;
    const z0 = zmin + j0 * cell, z1 = zmin + j1 * cell;
    const box3 = new THREE.Box3(new THREE.Vector3(x0, -2400, z0), new THREE.Vector3(x1, 200, z1));
    tGeo.boundingBox = box3;
    tGeo.boundingSphere = box3.getBoundingSphere(new THREE.Sphere());
    terrainTiles.push({
      i0, i1, j0, j1, tGeo, box3,
      indices: { 4: idx4, 2: idx2 },
      stride: 4,
      mesh: null,
    });
  }
}
const getTileIndex = (tile, stride) => {
  if (!tile.indices[stride]) tile.indices[stride] = buildTileIndex(tile.i0, tile.i1, tile.j0, tile.j1, stride);
  return tile.indices[stride];
};
let terrainHalf = false;
const _lodFrustum = new THREE.Frustum();
const _lodProj = new THREE.Matrix4();
const _lodPt = new THREE.Vector3();
const updateTerrainTiles = (forceCoarse = terrainHalf, lockLow = false, isMoving = false) => {
  cam.updateMatrixWorld();
  _lodProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  _lodFrustum.setFromProjectionMatrix(_lodProj);
  // Jamais d'allocation/montée stride 1 pendant un déplacement : le fragment shader échantillonne déjà à 5 m / 4K
  const allowFull = !lockLow && !forceCoarse && !PHONE && !isMoving && cam.position.y < 750;
  for (let t = 0; t < terrainTiles.length; t++) {
    const tile = terrainTiles[t];
    if (!tile.mesh) continue;
    const inView = _lodFrustum.intersectsBox(tile.box3);
    tile.mesh.visible = inView;
    if (!inView) continue;
    let desired = tile.stride;
    if (lockLow) {
      desired = 4;
    } else {
      tile.box3.clampPoint(cam.position, _lodPt);
      const dist = cam.position.distanceTo(_lodPt);
      // Hystérésis pour éviter tout basculement répété en bord de seuil pendant la navigation
      const d2In = IS_INTEGRATED_GPU ? 3400 : 5600;
      const d2Out = IS_INTEGRATED_GPU ? 4200 : 6600;
      if (allowFull && (tile.stride === 1 ? dist < 2400 : dist < 1800)) desired = 1;
      else if (tile.stride === 4 ? dist < d2In : dist < d2Out) desired = 2;
      else desired = 4;
    }
    if (desired !== tile.stride) {
      tile.stride = desired;
      tile.tGeo.setIndex(getTileIndex(tile, desired));
    }
  }
};
const setTerrainDetail = (half, lockLow = false, isMoving = false) => {
  terrainHalf = Boolean(half);
  updateTerrainTiles(terrainHalf, lockLow, isMoving);
};

// ---------- GPU textures (5.0 m full-lake data, vector shoreline mask, depth ramp, noise, IGN orthos)
const SDF_HALF_LUT = (() => {
  const lut = new Uint16Array(65536);
  for (let i = -32768; i <= 32767; i++) lut[i + 32768] = THREE.DataUtils.toHalfFloat(i / 10);
  return lut;
})();
const rawHalfLutCache = new Map();
const getRawHalfLut = scale => {
  let lut = rawHalfLutCache.get(scale);
  if (!lut) {
    lut = new Uint16Array(65536);
    for (let i = 0; i < 65536; i++) lut[i] = THREE.DataUtils.toHalfFloat(i / scale);
    rawHalfLutCache.set(scale, lut);
  }
  return lut;
};
const gridImage = g => {
  const n = g.nx * g.nz;
  const half = new Uint16Array(n * 2);
  const rLut = getRawHalfLut(g.scale);
  const rawArr = g.raw, sdfArr = g.sdf;
  for (let k = 0; k < n; k++) {
    half[2 * k] = rLut[rawArr[k]];
    half[2 * k + 1] = SDF_HALF_LUT[sdfArr[k] + 32768];
  }
  return { data: half, width: g.nx, height: g.nz };
};
const gridImageAsync = async g => {
  const n = g.nx * g.nz;
  const half = new Uint16Array(n * 2);
  const rLut = getRawHalfLut(g.scale);
  const rawArr = g.raw, sdfArr = g.sdf;
  const CHUNK = 900000;
  for (let k0 = 0; k0 < n; k0 += CHUNK) {
    const k1 = Math.min(n, k0 + CHUNK);
    for (let k = k0; k < k1; k++) {
      half[2 * k] = rLut[rawArr[k]];
      half[2 * k + 1] = SDF_HALF_LUT[sdfArr[k] + 32768];
    }
    if (k1 < n) await new Promise(r => setTimeout(r, 0));
  }
  return { data: half, width: g.nx, height: g.nz };
};
const dataTex = new THREE.DataTexture(gridImage(G5).data, G5.nx, G5.nz, THREE.RGFormat, THREE.HalfFloatType);
dataTex.minFilter = dataTex.magFilter = THREE.LinearFilter;
dataTex.needsUpdate = true;
const uNVec = new THREE.Vector2(G5.nx, G5.nz);   // taille de la grille fine (change quand les profondeurs 5 m arrivent)
const uCellU = { value: G5.cell };

const gHalf = new Uint16Array(gourgueMeta.nx * gourgueMeta.nz);
{
  const gLut = getRawHalfLut(gourgueMeta.scale);
  for (let k = 0; k < gHalf.length; k++) gHalf[k] = gLut[gourgueRaw[k]];
}
const gourgueTex = new THREE.DataTexture(gHalf, gourgueMeta.nx, gourgueMeta.nz, THREE.RedFormat, THREE.HalfFloatType);
gourgueTex.minFilter = gourgueTex.magFilter = THREE.LinearFilter;
gourgueTex.needsUpdate = true;

// Masque vectoriel du rivage : T = 2 (2 198 × 2 398, ~5 m) sur GPU intégré divise par 4 la VRAM (28 Mo vs 112 Mo) et le temps de boot
const T = IS_INTEGRATED_GPU ? 2 : (renderer.capabilities.maxTextureSize >= 8192 ? 4 : 3);
const mc = document.createElement('canvas');
mc.width = (nx - 1) * T; mc.height = (nz - 1) * T;
const mx = mc.getContext('2d');
mx.fillStyle = '#000'; mx.fillRect(0, 0, mc.width, mc.height);
const shore = new Path2D();
for (const P of [meta.outer, meta.inner]) {
  P.forEach(([x, z], n) => {
    const X = (x - xmin) / cell * T, Y = (z - zmin) / cell * T;
    n ? shore.lineTo(X, Y) : shore.moveTo(X, Y);
  });
  shore.closePath();
}
mx.fillStyle = '#fff'; mx.fill(shore, 'evenodd');
const maskTex = new THREE.CanvasTexture(mc);
maskTex.flipY = false;
maskTex.minFilter = THREE.LinearMipmapLinearFilter;
maskTex.generateMipmaps = true;
maskTex.anisotropy = maxAniso;
await new Promise(r => requestAnimationFrame(r));

const rc = document.createElement('canvas'); rc.width = 512; rc.height = 1;
const rx = rc.getContext('2d', { willReadFrequently: true }), grd = rx.createLinearGradient(0, 0, 512, 0), DMAX = 22;
// Single source of truth for depth colours (design.md § Profondeur): terrain, legend and probe dot all derive from it.
const DEPTH_STOPS = [
  [0.0, '#ede0b2'], [0.7, '#b5e3cc'], [1.6, '#58c7cb'], [3.0, '#229ac2'],
  [5.5, '#126da8'], [9.0, '#0a4886'], [14.0, '#062b5f'], [22.0, '#03122c'],
];
DEPTH_STOPS.forEach(([d, c]) => grd.addColorStop(d / DMAX, c));
rx.fillStyle = grd; rx.fillRect(0, 0, 512, 1);
const rampPx = rx.getImageData(0, 0, 512, 1).data;
const rampTex = new THREE.CanvasTexture(rc);
rampTex.colorSpace = THREE.SRGBColorSpace;
rampTex.generateMipmaps = false;
rampTex.minFilter = THREE.LinearFilter;
rampTex.magFilter = THREE.LinearFilter;
rampTex.wrapS = rampTex.wrapT = THREE.ClampToEdgeWrapping;

const noiseCanvas = (N, octaves, seed) => {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const acc = new Float32Array(N * N);
  for (let o = 0; o < octaves; o++) {
    const g = 4 << o, grid = Array.from({ length: g * g }, rnd), amp = 1 / (1 << o);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * g, fy = y / N * g, i = fx | 0, j = fy | 0, u = fx - i, v = fy - j;
      const sm = t => t * t * (3 - 2 * t);
      const a = grid[j % g * g + i % g], b = grid[j % g * g + (i + 1) % g];
      const c = grid[(j + 1) % g * g + i % g], d = grid[(j + 1) % g * g + (i + 1) % g];
      acc[y * N + x] += amp * ((a + (b - a) * sm(u)) * (1 - sm(v)) + (c + (d - c) * sm(u)) * sm(v));
    }
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of acc) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return { N, h: acc.map(v => (v - lo) / (hi - lo)) };
};
const ln = noiseCanvas(256, 5, 12345), lcv = document.createElement('canvas'); lcv.width = lcv.height = 256;
const lid = lcv.getContext('2d').createImageData(256, 256);
for (let i = 0, d = lid.data; i < ln.h.length; i++) {
  const b = ln.h[i] * 255, p4 = i * 4;
  d[p4] = b; d[p4 + 1] = b; d[p4 + 2] = b; d[p4 + 3] = 255;
}
lcv.getContext('2d').putImageData(lid, 0, 0);
const landNoise = new THREE.CanvasTexture(lcv);
landNoise.wrapS = landNoise.wrapT = THREE.RepeatWrapping;
landNoise.anisotropy = maxAniso;

// La photo large est déjà là ; les autres photos sont des textures d'1 pixel, remplacées à leur arrivée.
const blankPx = document.createElement('canvas'); blankPx.width = blankPx.height = 1;
const mkOrthoTex = bmp => {
  const t = new THREE.Texture(bmp || blankPx);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
};
const orthoWideTex = mkOrthoTex(orthoWideBmp);
const [orthoTex, orthoSangTex, orthoPortsTex, orthoSouthTex, orthoNorthTex] = Array.from({ length: 5 }, () => mkOrthoTex());
// 1 = photo haute définition présente : les shaders ne la mélangent qu'à ce moment-là (partagé par tous les matériaux)
const photoFlags = { uHasOrtho: { value: 0 }, uHasSang: { value: 0 }, uHasPorts: { value: 0 }, uHasSouth: { value: 0 }, uHasNorth: { value: 0 } };
// Uniformes partagés pour la métamorphose d'ouverture : 3D filaire sur fond nuit -> cristallisation -> montée réelle des eaux
const morphShared = { uMorph: { value: 1 }, uMorphRadius: { value: 40000 }, uFillGlow: { value: 0 } };

// ---------- Carte de biomes terrestres & occlusion ambiante de contact (512×512, calculée en ~3 ms au démarrage) :
// R = occlusion douce sous chaque bâtiment, G = jardins et pelouses de bourg, B = humus d'aiguilles de pin sous futaie
const biomeTex = (() => {
  const N = 512;
  const rCh = new Float32Array(N * N);
  const gCh = new Float32Array(N * N);
  const bCh = new Float32Array(N * N);
  const invW = (N - 1) / W, invD = (N - 1) / D;
  for (let i = 0; i < buildingsData.length; i++) {
    const bx = buildingsData[i][0] * 0.1, bz = buildingsData[i][1] * 0.1;
    const cx = Math.round((bx - xmin) * invW), cz = Math.round((bz - zmin) * invD);
    if (cx < 2 || cx >= N - 2 || cz < 2 || cz >= N - 2) continue;
    const k = cz * N + cx;
    rCh[k] = Math.min(1.0, rCh[k] + 0.95);
    gCh[k] = Math.min(1.0, gCh[k] + 0.85);
    rCh[k - 1] = Math.max(rCh[k - 1], 0.45); rCh[k + 1] = Math.max(rCh[k + 1], 0.45);
    rCh[k - N] = Math.max(rCh[k - N], 0.45); rCh[k + N] = Math.max(rCh[k + N], 0.45);
  }
  const fTrees = Array.isArray(sanguinetForestTreesData) ? sanguinetForestTreesData : [];
  for (let i = 0; i < fTrees.length; i++) {
    const cx = Math.round((fTrees[i][0] - xmin) * invW), cz = Math.round((fTrees[i][1] - zmin) * invD);
    if (cx < 1 || cx >= N - 1 || cz < 1 || cz >= N - 1) continue;
    bCh[cz * N + cx] = Math.min(1.0, bCh[cz * N + cx] + 0.42);
  }
  // Lissage séparable 3×3 léger sur G (jardins de bourg) et B (sous-bois de pinède)
  const blurPass = src => {
    const tmp = new Float32Array(N * N), out = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      const row = y * N;
      for (let x = 1; x < N - 1; x++) tmp[row + x] = (src[row + x - 1] + src[row + x] * 2 + src[row + x + 1]) * 0.25;
    }
    for (let y = 1; y < N - 1; y++) {
      const row = y * N;
      for (let x = 0; x < N; x++) out[row + x] = (tmp[row - N + x] + tmp[row + x] * 2 + tmp[row + N + x]) * 0.25;
    }
    return out;
  };
  let gSmooth = blurPass(blurPass(gCh));
  let bSmooth = blurPass(blurPass(bCh));
  const rgba = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    const p4 = k * 4;
    rgba[p4] = Math.min(255, Math.round(rCh[k] * 255));
    rgba[p4 + 1] = Math.min(255, Math.round(Math.min(1, gSmooth[k] * 2.4) * 255));
    rgba[p4 + 2] = Math.min(255, Math.round(Math.min(1, bSmooth[k] * 1.9) * 255));
    rgba[p4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(rgba, N, N, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
})();

// ---------- horizon ground (src/lakeTerrainShaders.js)
const { groundU, groundMat } = createGroundMaterial({
  photoFlags, morphShared, landNoise,
  orthoWideTex, wideMeta,
  orthoSangTex, sangMeta,
  orthoSouthTex, southMeta,
  orthoNorthTex, northMeta,
});
const ground = new THREE.Mesh(buildSurroundGroundGeo({ xmin, zmin, W, D }), groundMat);
ground.position.y = GROUND_Y;
ground.matrixAutoUpdate = false;
ground.updateMatrix();
scene.add(ground);

// ---------- lakebed & shoreline material (src/lakeTerrainShaders.js)
const { uniforms, bedMat } = createLakebedMaterial({
  photoFlags, morphShared,
  dataTex, gourgueTex, biomeTex, maskTex, rampTex, landNoise,
  xmin, zmin, W, D, uNVec, gourgueMeta, DMAX,
  orthoTex, orthoWideTex, orthoSangTex, orthoPortsTex, orthoSouthTex, orthoNorthTex,
  wideMeta, sangMeta, portsMeta, southMeta, northMeta,
  exag, uCellU, waterDelta,
});
window.__u = uniforms;
const bedGroup = new THREE.Group();
bedGroup.matrixAutoUpdate = false;
bedGroup.updateMatrix();
for (const tile of terrainTiles) {
  const m = new THREE.Mesh(tile.tGeo, bedMat);
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  m.frustumCulled = false; // géré explicitement par updateTerrainTiles()
  tile.mesh = m;
  bedGroup.add(m);
}
scene.add(bedGroup);
setTerrainDetail(PHONE);

// ---------- water surface shader (src/lakeTerrainShaders.js)
const { waterU, wmat } = createLakeWaterMaterial({
  morphShared, landNoise, dataTex, gourgueTex, maskTex,
  xmin, zmin, W, D, uNVec, gourgueMeta, waterDelta,
});
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(xmin + W / 2, 0, zmin + D / 2),
  wmat
);
water.renderOrder = 1;
scene.add(water);

// ---------- sky, sun & PMREM atmospheric environment
const env = createEnvironment(scene, renderer, waterU, uniforms, { integrated: IS_INTEGRATED_GPU });
env.applyHour(+document.getElementById('hour').value);

// ---------- adaptive resolution (direct hardware MSAA + ACESFilmic output: zero extra render targets/passes)
const quality = createAdaptiveQuality({ renderer, camera: cam });
ctl.addEventListener('start', () => quality.setInteracting(true));
ctl.addEventListener('end', () => quality.setInteracting(false));
window.__quality = quality; window.__renderer = renderer;

// ---------- lean lake-centric 3D tools & IGN BD TOPO 3D buildings
loadScreen.setStage('buildings', 'Construction des bâtiments IGN BD TOPO & sites archéologiques…', 0.54);
await yieldFrame();
const buildingTints = await fetchT('/data/building_tints.json').then(r => r.json()).catch(() => null);   // couleurs relevées du centre (tools/build_building_tints.py)
const ignBuildings = createIGNBuildings(scene, {
  tints: buildingTints,
  buildingsData: buildingsData.filter(b => !isReplacedBuilding(b) && !isCatonKioskBuilding(b) && !isCafeDuLacBuilding(b) && !isMuseeDuLacBuilding(b) && !isNauticalClubBuilding(b) && !isSanguinetCenterBuilding(b) && !isOreadesBuilding(b) && !isRueGrandsLacsBuilding(b) && !isExtraCenterBuilding(b) && !isRueEgliseBuilding(b) && !isSanguinetVilleBuilding(b) && !isSanguinetLakesideBuilding(b)),   // repères bourg, ports, paillotes & camping Les Oréades modélisés à part
  getLandInfoAt, uniforms, groundU, groundY: GROUND_Y,
});
if (IS_INTEGRATED_GPU) ignBuildings.mesh.receiveShadow = false;
await yieldFrame();
const cursor3D = createSoundingCursor(scene);
const transect = createTransectTool(scene, sampleDepthAt);
const archeo = createArchaeologyLayer(scene, sampleRawDepthAt);
archeo.updateExag(exag, getWaterY(), Boolean(document.getElementById('drylake') && document.getElementById('drylake').checked));
await yieldFrame();

// Plage de Caton 3D scenery (1 248 real IGN LiDAR HD trees, reedbeds, kiosk, footpath & boats)
const sampleSdfAt = (wx, wz) => {
  const fx = (wx - xmin) / G5.cell, fz = (wz - zmin) / G5.cell;
  if (fx < 0 || fz < 0 || fx >= G5.nx - 1 || fz >= G5.nz - 1) return -50;
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k00 = j0 * G5.nx + i0, k10 = k00 + 1, k01 = k00 + G5.nx, k11 = k01 + 1;
  const s5 = G5.sdf;
  return ((s5[k00] * (1 - u) + s5[k10] * u) * (1 - v) + (s5[k01] * (1 - u) + s5[k11] * u) * v) / 10;
};
const sampleReliefAt = (wx, wz) => {
  const fx = (wx - xmin) / cell, fz = (wz - zmin) / cell;
  if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return GROUND_Y;
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k00 = j0 * nx + i0, k10 = k00 + 1, k01 = k00 + nx, k11 = k01 + 1;
  return (rv[k00] * (1 - u) + rv[k10] * u) * (1 - v) + (rv[k01] * (1 - u) + rv[k11] * u) * v;
};
const evalCatonTerrainY = (sd, rawD, relM) => (
  sd > 0
    ? -exag * Math.max(rawD, 0.22) * smooth(0, 32, sd)
    : relM * landScale(exag) * smooth(0, 18, -sd)
);
const sampleGroundYAt = (wx, wz) => {
  const fx = (wx - xmin) / cell, fz = (wz - zmin) / cell;
  if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return GROUND_Y;
  const sd = sampleSdfAt(wx, wz);
  const rawD = sampleRawDepthAt(wx, wz);
  const relM = sampleReliefAt(wx, wz);
  let y = evalCatonTerrainY(sd, rawD, relM);
  const edgeCells = Math.min(fx, nx - 1 - fx, fz, nz - 1 - fz);
  if (edgeCells < 26) y = y + (GROUND_Y - y) * (1 - smooth(0, 26, edgeCells));
  return y;
};
loadScreen.setStage('ports', 'Construction des ports & plages 3D (Caton, Beau-Rivage, Estey)…', 0.68);
await yieldFrame();
const catonScenery = createCatonScenery(scene, {
  bounds: { cx: 4640, cz: -1410, len: 960, wid: 480 },
  treesData: Array.isArray(catonTreesData) ? catonTreesData : [],
  sampleDepthAt,
  sampleRawDepthAt,
  sampleReliefAt,
  sampleSdfAt,
  evalTerrainY: evalCatonTerrainY,
  getWaterY,
});
catonScenery.updateLayout(Boolean(document.getElementById('drylake') && document.getElementById('drylake').checked));
await yieldFrame();

// Port de Beaurivage 3D scenery (Street View + Z=18 ortho + 1 895 real IGN LiDAR HD trees)
const beaurivageScenery = createBeaurivageScenery(scene, {
  treesData: Array.isArray(beaurivageTreesData) ? beaurivageTreesData : [],
  sampleDepthAt,
  sampleRawDepthAt,
  sampleReliefAt,
  sampleSdfAt,
  evalTerrainY: evalCatonTerrainY,
  sampleGroundYAt,
  getWaterY,
});
beaurivageScenery.updateLayout(Boolean(document.getElementById('drylake') && document.getElementById('drylake').checked));
await yieldFrame();

// Halte du Pavillon + Port de l'Estey 3D beaches, borders, dikes, 5 pontoons, boats & 2 145 real LiDAR trees
const sanguinetPortsScenery = createSanguinetPortsScenery(scene, {
  treesData: Array.isArray(sanguinetPortsTreesData) ? sanguinetPortsTreesData : [],
  sampleDepthAt,
  sampleRawDepthAt,
  sampleReliefAt,
  sampleSdfAt,
  evalTerrainY: evalCatonTerrainY,
  getWaterY,
});
sanguinetPortsScenery.updateLayout(Boolean(document.getElementById('drylake') && document.getElementById('drylake').checked));
await yieldFrame();

// Enveloppe supérieure exacte des maillages Terrain 10 m (fullIndex) et 20 m (halfIndex) : garantit qu'aucune route,
// place, piste ou dalle de parking ne passe sous une facette du terrain quelle que soit la distance caméra ou l'exagération.
const evalTerrainVertexY = (i, j) => {
  const k = j * nx + i;
  return yBase0[k] + ySlope[k] * exag;
};
const sampleTriGridY = (fx, fz, stepC) => {
  const i0 = Math.min(nx - 1 - stepC, Math.max(0, Math.floor(fx / stepC) * stepC));
  const j0 = Math.min(nz - 1 - stepC, Math.max(0, Math.floor(fz / stepC) * stepC));
  const i1 = Math.min(nx - 1, i0 + stepC), j1 = Math.min(nz - 1, j0 + stepC);
  const u = Math.max(0, Math.min(1, (fx - i0) / Math.max(1, i1 - i0)));
  const v = Math.max(0, Math.min(1, (fz - j0) / Math.max(1, j1 - j0)));
  const yA = evalTerrainVertexY(i0, j0), yD = evalTerrainVertexY(i1, j0);
  const yB = evalTerrainVertexY(i0, j1), yC = evalTerrainVertexY(i1, j1);
  // Même diagonale (a, b, d) / (b, c, d) que PlaneGeometry et halfIndex
  return (u + v <= 1)
    ? yA + u * (yD - yA) + v * (yB - yA)
    : yC + (1 - u) * (yB - yC) + (1 - v) * (yD - yC);
};
const sampleSurfaceYAt = (wx, wz) => {
  const fx = (wx - xmin) / cell, fz = (wz - zmin) / cell;
  if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return GROUND_Y;
  return Math.max(sampleTriGridY(fx, fz, 1), sampleTriGridY(fx, fz, 2));
};

// 3D Roads, Cycleways, Parkings, Cars, Plazas, Cemetery & Streetlamps
loadScreen.setStage('land', 'Construction des routes, pistes cyclables & forêt des Landes…', 0.80);
await yieldFrame();
const asphalt = IS_INTEGRATED_GPU ? null : createAsphaltSurface({ maxAniso });
const roadsLayer = createRoadsAndCycleways(scene, {
  data: roadsCyclewaysData,
  sampleGroundYAt: sampleSurfaceYAt,
  maxAniso,
  asphalt,
});
roadsLayer.updateLayout();
await yieldFrame();

// Sanguinet 3D woodland (maritime pines, oaks & town umbrella pines) + vector sports pitches & tennis courts
const sanguinetForestLayer = createSanguinetForestAndParks(scene, {
  treesData: Array.isArray(sanguinetForestTreesData)
    ? (PHONE ? sanguinetForestTreesData.filter((_, i) => i % 2 === 0) : sanguinetForestTreesData)
    : [],
  parksData: (Array.isArray(sanguinetParksData) ? sanguinetParksData : [])
    .filter(p => !(p.kind === 'pitch' && p.pts.some(([x, z]) => sampleSdfAt(x, z) > -15))),
  sampleGroundYAt: sampleSurfaceYAt,
});
sanguinetForestLayer.updateLayout();
// Oyats / herbes dunaires animées au vent + bois flotté sur les 4 plages (Caton, Beau-Rivage, Pavillon, Estey)
const shoreFoliage = createShoreFoliage(scene, { sampleSdfAt, sampleGroundYAt: sampleSurfaceYAt });
const sanguinetGrassLayer = createSanguinetGrassLayer(scene, {
  sampleGroundYAt: sampleSurfaceYAt,
  sampleSdfAt,
  roadPaths: [...(roadsCyclewaysData?.main || []), ...(roadsCyclewaysData?.local || [])],
  buildingsData,
  grassCount: PHONE ? 1400 : 3600,
  flowerCount: PHONE ? 250 : 700,
});
// Vie côtière animée (12 goélands landais pilotés par THREE.AnimationMixer au-dessus de la baie)
const bayWildlife = createBayWildlife(scene);

// Tous les quartiers HD du bourg, rochers côtiers & piétons/cyclistes sont masqués par farCull à HOME (> 1,9 km)
// et pendant l'intro : ils sont chargés en différé après l'intro (−270 Ko JS brut, −95 Ko gz & boot 100 % fluide).
let townSidewalks = null, lakeRocksHD = null, stadiumStand = null, cafeDuLac = null, museeDuLac = null;
let nauticalClubs = null, sanguinetCenter = null, rueGrandsLacs = null, leSherlock = null, sanguinetAssetsHD = null;
let rueEglise = null, sanguinetVille = null, sanguinetLakeside = null, sanguinetLivingWorld = null, campingOreades = null;
let sanguinetHdPromise = null, sanguinetHdDone = false, lakeDecorDone = false;
const releaseDeferredGeoData = () => {
  const decorWanted = Boolean(getState('decor')?.wanted);
  if (sanguinetHdDone && (lakeDecorDone || !decorWanted)) {
    buildingsData = null;
    roadsCyclewaysData = null;
  }
};
const ensureSanguinetHdPack = () => {
  if (sanguinetHdPromise) return sanguinetHdPromise;
  sanguinetHdPromise = (async () => {
    const [
      { createTownSidewalks },
      { createLakeRocksHD },
      { createStadiumStand },
      { createCafeDuLac },
      { createMuseeDuLac },
      { createNauticalClubs },
      { createSanguinetCenter },
      { createRueGrandsLacs },
      { createLeSherlock },
      { createSanguinetAssetsHD },
      { createCampingOreades },
      { createRueEgliseSanguinet },
      { createSanguinetVilleHD },
      { createSanguinetLakesideHD },
      { createSanguinetLivingWorld },
    ] = await Promise.all([
      import('./townSidewalks.js'),
      import('./lakeRocksHD.js'),
      import('./stadiumStand.js'),
      import('./cafeDuLac.js'),
      import('./museeDuLacBuilding.js'),
      import('./nauticalClubs.js'),
      import('./sanguinetCenter.js'),
      import('./rueGrandsLacs.js'),
      import('./leSherlockBuilding.js'),
      import('./sanguinetAssetsHD.js'),
      import('./campingOreades.js'),
      import('./rueEgliseSanguinet.js'),
      import('./sanguinetVilleHD.js'),
      import('./sanguinetLakesideHD.js'),
      import('./sanguinetLivingWorld.js'),
    ]);
    // Étale la construction par frames sans bloquer sur waitUnpaused() :
    // garantit que les 15 quartiers HD sont prêts avant la scène « Centre-ville » de la visite guidée (27,6 s).
    await nextFrame();
    townSidewalks = createTownSidewalks(scene, { roadsData: roadsCyclewaysData, buildingsData, sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(townSidewalks.root, PHARMACIE_POS.x, PHARMACIE_POS.z, 1850);
    lakeRocksHD = createLakeRocksHD(scene, { sampleSdfAt, sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(lakeRocksHD.root, 4350, -820, 2900);
    await nextFrame();

    stadiumStand = createStadiumStand(scene, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    cullByDistance(stadiumStand.root, 4244, -282, 2100);
    cafeDuLac = createCafeDuLac(scene, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    cullByDistance(cafeDuLac.root, 4963, -306, 1800);
    museeDuLac = createMuseeDuLac(scene, { sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(museeDuLac.root, MUSEE_LAC_POS.x, MUSEE_LAC_POS.z, 1950);
    nauticalClubs = createNauticalClubs(scene, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    cullByDistance(nauticalClubs.root, 3950, -700, 2450);
    await nextFrame();

    sanguinetCenter = createSanguinetCenter(scene, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    cullByDistance(sanguinetCenter.root, 5015, -395, 1850);
    rueGrandsLacs = createRueGrandsLacs(scene, { sampleGroundYAt: sampleSurfaceYAt, surfaces: !IS_INTEGRATED_GPU, maxAniso });
    cullByDistance(rueGrandsLacs.root, 4800, -135, 1850);
    leSherlock = createLeSherlock(scene, { sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(leSherlock.root, LE_SHERLOCK_POS.x, LE_SHERLOCK_POS.z, 1850);
    sanguinetAssetsHD = createSanguinetAssetsHD(scene, {
      sampleGroundYAt: sampleSurfaceYAt,
      maxAniso,
      onPharmacieReady: () => {
        const oldP = sanguinetCenter?.root?.getObjectByName('pharmacie-sanguinet');
        if (oldP) oldP.visible = false;
      },
    });
    cullByDistance(sanguinetAssetsHD.root, PHARMACIE_POS.x, PHARMACIE_POS.z, 1850);
    campingOreades = createCampingOreades(scene, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    cullByDistance(campingOreades.root, 4860, -1710, 2050);
    await nextFrame();

    rueEglise = createRueEgliseSanguinet(scene, { sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(rueEglise.root, RUE_EGLISE_CENTER.x, RUE_EGLISE_CENTER.z, 1850);
    await nextFrame();
    sanguinetVille = createSanguinetVilleHD(scene, { sampleGroundYAt: sampleSurfaceYAt, roadsData: roadsCyclewaysData, buildingsData, maxAniso });
    cullByDistance(sanguinetVille.root, SANGUINET_VILLE_CENTER.x, SANGUINET_VILLE_CENTER.z, 2200);
    await nextFrame();
    sanguinetLakeside = createSanguinetLakesideHD(scene, { sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(sanguinetLakeside.root, SANGUINET_LAKESIDE_CENTER.x, SANGUINET_LAKESIDE_CENTER.z, 2700);
    await nextFrame();
    sanguinetLivingWorld = createSanguinetLivingWorld(scene, {
      roadsData: roadsCyclewaysData,
      sampleGroundYAt: sampleSurfaceYAt,
      pedCount: 48,
      cyclistCount: 18,
      enableCastShadow: false,
    });
    cullByDistance(sanguinetLivingWorld.root, SANGUINET_VILLE_CENTER.x, SANGUINET_VILLE_CENTER.z, 1350);

    const refScaleY = riseRoots[0]?.scale?.y ?? 1;
    for (const r of [
      stadiumStand.root, cafeDuLac.root, museeDuLac.root, nauticalClubs.root,
      sanguinetCenter.root, rueGrandsLacs.root, leSherlock.root, sanguinetAssetsHD.root, campingOreades.root,
    ]) {
      if (!r) continue;
      r.scale.y = refScaleY;
      riseRoots.push(r);
    }
    syncSceneryVisibility(true);
    sanguinetHdDone = true;
    releaseDeferredGeoData();
  })().catch(e => {
    console.warn('[SanguinetHD] chargement différé :', e);
    sanguinetHdDone = true;
    releaseDeferredGeoData();
  });
  return sanguinetHdPromise;
};

// Audit perf (24/11) : vus du lac entier, les décors détaillés des ports (≈ 1 500 appels de dessin) et la forêt du
// bourg (≈ 720 000 triangles) restaient dessinés alors qu'ils font moins d'un pixel. Chaque décor est rangé dans un
// groupe masqué au-delà d'une distance de caméra ; son propre réglage de visibilité (couches) reste inchangé.
const farCull = [];
const cullByDistance = (obj, x, z, dist) => {
  if (!obj) return;
  const g = new THREE.Group();
  g.name = `distance:${obj.name || 'décor'}`;
  g.matrixAutoUpdate = false;
  g.updateMatrix();
  scene.add(g);
  g.add(obj);
  farCull.push({ g, x, z, dist });
};
// Distances recalibrées sur HOME (6480, 1180, -960) : masqués depuis la vue d'accueil (−2 M triangles, −150 draw calls),
// visibles dès qu'on s'approche ou depuis la vue « Baie » (BAY_VIEW : 1 380–1 590 m de chaque centre).
cullByDistance(sanguinetPortsScenery.root, 3500, -400, 2400);   // Estey + Pavillon (HOME : 3 255 m)
cullByDistance(beaurivageScenery.root, 4980, -760, 1750);       // HOME : 1 919 m · BAY : 1 590 m
cullByDistance(catonScenery.root, 4640, -1410, 2050);           // HOME : 2 231 m · BAY : 1 470 m
cullByDistance(sanguinetForestLayer.root, 2200, -400, 3400);    // HOME : 4 328 m

// Official Landes (40) / Gironde (33) departmental & commune borders
const adminBordersLayer = createAdminBordersLayer(scene, {
  data: adminBordersData,
  sampleGroundYAt,
  getWaterY,
});
adminBordersLayer.updateLayout();
// Libère immédiatement les gros tableaux JSON d'arbres/parcs/frontières désormais convertis en maillages GPU
catonTreesData = beaurivageTreesData = sanguinetPortsTreesData = sanguinetForestTreesData = sanguinetParksData = adminBordersData = null;

// Carte 3D filaire des zones chargée en différé après le rendu initial (économie ~50 Ko gz)
let zoneNav = null;
const scheduleZoneNav = () => {
  import('./zoneMapNav.js').then(({ mountZoneMapNav }) => {
    zoneNav = mountZoneMapNav({
      activeZone: 'lac',
      initialCollapsed: true,
      onSelectZone: z => {
        if (z.id === 'lac') {
          if ($('z-all') && !$('z-all').checked) {
            $('z-all').checked = true;
            if ($('z-bay')) $('z-bay').checked = false;
            if ($('z-val')) $('z-val').checked = false;
            applyZoneSelection(false);
          }
          selectPoiEl(null);
          flyTo(HOME.target, HOME.pos, 1200);
          return true;
        }
        return false;
      },
      onClickLakePoint: ({ x, z }) => {
        if ($('z-all') && !$('z-all').checked) {
          $('z-all').checked = true;
          if ($('z-bay')) $('z-bay').checked = false;
          if ($('z-val')) $('z-val').checked = false;
          applyZoneSelection(false);
        }
        selectPoiEl(null);
        const d = sampleDepthAt(x, z);
        clickPing.trigger(x, getWaterY(), z, d > 0.05 ? '#38bdf8' : '#f5b971');
        updateSonar(x, z, true);
        const tgt = new THREE.Vector3(x, 0, z);
        const dir = cam.position.clone().sub(ctl.target);
        dir.y = 0;
        if (dir.lengthSq() < 1) dir.set(0.35, 0, 0.94);
        dir.normalize();
        const pos = new THREE.Vector3(x + dir.x * 1650, 980, z + dir.z * 1650);
        flyTo(tgt, pos, 1150);
      },
    });
  }).catch(() => {});
};
if ('requestIdleCallback' in window) requestIdleCallback(scheduleZoneNav, { timeout: 1800 });
else setTimeout(scheduleZoneNav, 1200);

// ---------- clickable 3D POI markers (full lake)
const POIS = [
  { name: 'Plage de Caton', lat: 44.4937, lon: -1.0772, dist: 520, kind: 'plage' },
  { name: 'Port de Beaurivage', lat: 44.4876, lon: -1.0748, dist: 340, kind: 'port' },
  { name: "Port de l'Estey", lat: 44.4808, lon: -1.0998, dist: 850, kind: 'port' },
  { name: 'Halte du Pavillon', lat: 44.4859, lon: -1.0842, dist: 700, kind: 'port' },
  { name: 'Baie de Sanguinet', lat: 44.4912, lon: -1.0792, dist: 1400, kind: 'ville' },
  { name: 'Vallée engloutie de la Gourgue (14 m)', lat: 44.4945, lon: -1.1140, dist: 1650, kind: 'fond' },
  { name: 'Plage de Cazaux', lat: 44.5250, lon: -1.1480, dist: 2200, kind: 'plage' },
  { name: 'Port de Navarrosse', lat: 44.4368, lon: -1.1795, dist: 1350, kind: 'port' },
  { name: "Port d'Ispe", lat: 44.4465, lon: -1.1475, dist: 1350, kind: 'port' },
  { name: 'Fosse centrale (21 m)', lat: 44.4907, lon: -1.1819, dist: 3200, kind: 'fond' },
];
const poiRoot = document.getElementById('pois');
const clickPing = createClickPing(scene);
const poiItems = POIS.map(p => {
  const [px, pz] = toXZ(p.lat, p.lon);
  const el = document.createElement('button');
  decoratePoi(el, p.name, p.kind);
  el.onclick = () => {
    if (p.name === 'Plage de Caton' && new URLSearchParams(location.search).has('perf')) {
      const frames = [];
      const start = performance.now();
      let previous = start;
      const sample = time => {
        if (time > previous) frames.push(time - previous);
        previous = time;
        if (time - start < 3000) return requestAnimationFrame(sample);
        frames.sort((a, b) => a - b);
        console.table({
          'Carte prête (s)': performance.getEntriesByName('lac-interactif')[0]?.startTime / 1000,
          'Caton (images/s)': Math.round(frames.length * 1000 / (time - start)),
          'Intervalle p95 (ms)': Math.round(frames[Math.floor(frames.length * 0.95)]),
        });
      };
      requestAnimationFrame(sample);
    }
    selectPoiEl(el);
    const tgt = new THREE.Vector3(px, 0, pz);
    const off = cam.position.clone().sub(ctl.target).normalize().multiplyScalar(p.dist);
    off.y = Math.max(off.y, p.dist * 0.48);
    clickPing.trigger(px, getWaterY(), pz, POI_COLORS[p.kind] || '#38bdf8');
    flyTo(tgt, tgt.clone().add(off));
  };
  poiRoot.appendChild(el);
  return { el, pos: new THREE.Vector3(px, 14, pz), isArcheo: false, kind: p.kind };
});
const archeoCard = document.getElementById('archeo-card');
const archeoClose = document.getElementById('archeo-close');
if (archeoClose) archeoClose.onclick = () => archeoCard.classList.remove('open');

// Closed floating panels are inert: their buttons leave the Tab order while invisible.
for (const panel of [archeoCard, document.getElementById('profile-box')]) {
  if (!panel) continue;
  const syncInert = () => { panel.inert = !panel.classList.contains('open'); };
  syncInert();
  new MutationObserver(syncInert).observe(panel, { attributes: true, attributeFilter: ['class'] });
}

// Sliders announce the same formatted value the panel shows (e.g. "15h54", "20.70 m NGF").
for (const input of document.querySelectorAll('.srow input[type="range"]')) {
  const out = input.closest('.srow').querySelector('.sval');
  if (!out) continue;
  const syncText = () => input.setAttribute('aria-valuetext', out.textContent.trim());
  syncText();
  new MutationObserver(syncText).observe(out, { childList: true, characterData: true, subtree: true });
}
// Vol de caméra vers un site immergé (utilisé par le bouton du site et par la visite guidée)
const flySite = s => {
  const bedY = -sampleRawDepthAt(s.x, s.z) * exag;
  const tgt = new THREE.Vector3(s.x, bedY, s.z);
  const off = new THREE.Vector3(s.camDist * 0.45, Math.max(s.camDist * 0.52, 26), s.camDist * 0.72);
  clickPing.trigger(s.x, bedY, s.z, '#fbbf24');
  flyTo(tgt, tgt.clone().add(off), 1050);
};
for (const s of archeo.sites) {
  const el = document.createElement('button');
  el.className = 'poi archeo';
  decoratePoi(el, s.short, 'archeo');
  el.onclick = () => {
    selectPoiEl(el);
    flySite(s);
    if (archeoCard) {
      document.getElementById('archeo-title').textContent = s.name;
      document.getElementById('archeo-meta').textContent = `${s.period} · Prof. ${s.depthLabel}`;
      document.getElementById('archeo-desc').textContent = s.desc;
      const ev = document.getElementById('archeo-evidence');
      if (ev) {
        const LABEL = { A: 'Attesté', R: 'Restitution', H: 'Hypothèse' };
        ev.replaceChildren();
        for (const [lvl, txt] of s.evidence || []) {
          const li = document.createElement('li');
          li.className = `ev ev-${lvl}`;
          const tag = document.createElement('span');
          tag.className = 'ev-tag';
          tag.textContent = LABEL[lvl] || lvl;
          li.append(tag, document.createTextNode(txt));
          ev.appendChild(li);
        }
      }
      archeoCard.classList.add('open');
    }
  };
  poiRoot.appendChild(el);
  poiItems.push({ el, pos: new THREE.Vector3(s.x, 8, s.z), isArcheo: true });
}
// Préchargement au survol/focus (bundle-preload) pour ouverture quasi-instantanée des expériences annexes
const prefetchedHrefs = new Set();
const prefetchPage = href => {
  if (prefetchedHrefs.has(href)) return;
  prefetchedHrefs.add(href);
  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.href = href;
  document.head.appendChild(link);
};
// Bouton 3D interactif au-dessus du Café du Lac (182 Place de la Mairie) : lance le jeu de voiture
{
  const cafeBtn = document.createElement('button');
  cafeBtn.type = 'button';
  cafeBtn.className = 'poi cafe-game';
  cafeBtn.title = 'Lancer le jeu de voiture (Café du Lac)';
  decoratePoi(cafeBtn, 'Café du Lac', 'cafe', 'Jouer');
  cafeBtn.classList.add('cafe-game');
  cafeBtn.addEventListener('pointerenter', () => prefetchPage('./jeu.html'), { once: true, passive: true });
  cafeBtn.addEventListener('focus', () => prefetchPage('./jeu.html'), { once: true });
  cafeBtn.onclick = e => {
    e.stopPropagation();
    showToast('🎮 Lancement du jeu de voiture · Sanguinet Drive !');
    window.open('./jeu.html', '_blank', 'noopener');
  };
  poiRoot.appendChild(cafeBtn);
  const cafeY = sampleSurfaceYAt(4963, -306) + 10;
  poiItems.unshift({ el: cafeBtn, pos: new THREE.Vector3(4963, cafeY, -306), isCafeGame: true });
}
// Bouton 3D interactif au-dessus du VRAI bâtiment du Musée du Lac (112 Place de la Mairie / Allée de la Pirogue)
{
  const museeBtn = document.createElement('button');
  museeBtn.type = 'button';
  museeBtn.className = 'poi musee-hist';
  museeBtn.title = 'Ouvrir l’expérience historique 3D du Musée du Lac (3 800 ans)';
  decoratePoi(museeBtn, 'Musée du Lac', 'musee', 'Histoire 3D');
  museeBtn.classList.add('musee-hist');
  museeBtn.addEventListener('pointerenter', () => prefetchPage('./musee.html'), { once: true, passive: true });
  museeBtn.addEventListener('focus', () => prefetchPage('./musee.html'), { once: true });
  museeBtn.onclick = e => {
    e.stopPropagation();
    showToast('🏛️ Ouverture du voyage historique 3D · Musée du Lac !');
    window.open('./musee.html', '_blank', 'noopener');
  };
  poiRoot.appendChild(museeBtn);
  const museeY = sampleSurfaceYAt(MUSEE_LAC_POS.x, MUSEE_LAC_POS.z) + 14;
  poiItems.unshift({ el: museeBtn, pos: new THREE.Vector3(MUSEE_LAC_POS.x, museeY, MUSEE_LAC_POS.z), isMuseeHist: true });
}
const projV = new THREE.Vector3();

// survey frames (optional)
const line = (P, c) => {
  const v = []; P.forEach(([x, z]) => v.push(x, 6, z));
  return new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)),
    new THREE.LineBasicMaterial({ color: c })
  );
};
const mz = new THREE.Group(); mz.visible = false; scene.add(mz);
for (const [x0, x1, z0, z1] of meta.measured) {
  mz.add(line([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], '#ffd23f'));
}

// ---------- UI wiring
const $ = id => document.getElementById(id);
const tweens = createTweenBank(REDUCED_MOTION);
initSlidingSegmentedControls();
installPageTransitions({
  reducedMotion: REDUCED_MOTION,
  onBeforeLeave: zone => {
    if (zone?.box && Number.isFinite(zone.box.cx) && Number.isFinite(zone.box.cz)) {
      const { cx, cz } = zone.box;
      clickPing.trigger(cx, getWaterY(), cz, '#38bdf8');
      flyTo(new THREE.Vector3(cx, 0, cz), cam.position.clone().lerp(new THREE.Vector3(cx, 320, cz + 420), 0.28), 320);
    }
  },
});
const fmtHour = h => {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  const hAdj = mm === 60 ? hh + 1 : hh, mAdj = mm === 60 ? 0 : mm;
  return `${String(hAdj).padStart(2, '0')} h ${String(mAdj).padStart(2, '0')}`;
};

let toastTimer = 0;
const showToast = (msg, { persist = false, hydro = false, progress = null } = {}) => {
  const el = $('app-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('hydro', Boolean(hydro));
  if (progress !== null) {
    el.style.setProperty('--toast-prog', THREE.MathUtils.clamp(progress, 0, 1).toFixed(4));
  } else {
    el.style.removeProperty('--toast-prog');
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  if (!persist) {
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
      if (hydro) setTimeout(() => { if (!el.classList.contains('show')) el.classList.remove('hydro'); }, 260);
    }, hydro ? 1850 : 2400);
  }
};

$('toggle-ui').onclick = () => {
  const collapsed = $('ui').classList.toggle('collapsed');
  $('toggle-ui').textContent = collapsed ? '⚙ Réglages' : '✕';
  $('toggle-ui').setAttribute('aria-expanded', String(!collapsed));
};
// Sections repliables du panneau : l'état ouvert/fermé est retenu d'une visite à l'autre
const SEC_KEY = 'lac-sanguinet:panel-sections';
let secState = {};
try { secState = JSON.parse(localStorage.getItem(SEC_KEY) || '{}'); } catch { secState = {}; }
for (const d of document.querySelectorAll('#ui-body details.sec')) {
  if (secState[d.dataset.sec]) d.open = true;
  d.addEventListener('toggle', () => {
    secState[d.dataset.sec] = d.open;
    try { localStorage.setItem(SEC_KEY, JSON.stringify(secState)); } catch { /* stockage bloqué */ }
  });
}
// Panneau replié par défaut pour laisser toute la vue 3D dégagée dès l'arrivée (clic sur « + » pour ouvrir).
$('ui').classList.add('collapsed'); $('toggle-ui').textContent = '⚙ Réglages'; $('toggle-ui').setAttribute('aria-expanded', 'false');
$('read').textContent = IDLE_READ;

const lightPresetBtns = [...document.querySelectorAll('#light-presets .pill')];
const waterStyleBtns = [...document.querySelectorAll('#water-styles .pill')];
lightPresetBtns.forEach(btn => {
  btn.onclick = () => {
    for (const b of lightPresetBtns) b.classList.remove('active');
    btn.classList.add('active');
    cancelSun();
    const targetH = PRESETS[btn.dataset.light]?.hour ?? 13.5;
    const startH = +$('hour').value;
    let lastSunStep = 0;
    tweens.to('hour', startH, targetH, 680, (h, k) => {
      $('hour').value = h;
      $('hourv').textContent = fmtHour(h);
      const nowS = performance.now();
      if (k >= 1) {
        env.applyPreset(btn.dataset.light);
      } else if (nowS - lastSunStep >= 32) {
        lastSunStep = nowS;
        env.applyHour(h, true, true);
      }
      if (isLakeOnly()) scene.fog.density = 0.0;
    }, 'inout');
  };
});

let orthoRequestedOnce = false;
const ensureOrthoLoaded = () => {
  if (orthoRequestedOnce) return;
  orthoRequestedOnce = true;
  loadOrthoBitmap('ortho_wide_preview')
    .catch(() => loadOrthoBitmap('ortho_wide'))
    .then(bmp => {
      if (bmp && orthoWideTex.image === blankPx) {
        orthoWideTex.image = bmp;
        orthoWideTex.dispose();
        orthoWideTex.needsUpdate = true;
      }
    })
    .catch(() => {});
  requestDataPart('sang', true);
  if (!PHONE) {
    requestDataPart('photo', true);
    requestDataPart('nord', true);
    requestDataPart('sud', true);
  }
};

const photoWater = v => { if (v > 0) ensureOrthoLoaded();
  uniforms.uPhotoWater.value = v / 100;
  $('pwater').value = v;
  $('pwv').textContent = `${Math.round(v)} %`;
};

let curWaterStyle = 'hybrid';
const syncLegend = () => {
  const mode = ($('drylake') && $('drylake').checked) ? 'dry' : curWaterStyle;
  syncLegendPalette({ mode, depthStops: DEPTH_STOPS, dMax: DMAX });
};
const setWaterStyle = (st, instant = false) => { if (st === 'natural') ensureOrthoLoaded();
  if (!['bathy', 'natural', 'hybrid'].includes(st)) return;
  for (const b of waterStyleBtns) b.classList.toggle('active', b.dataset.style === st);
  curWaterStyle = st;
  uniforms.uMode.value = st === 'natural' ? 1 : st === 'hybrid' ? 2 : 0;
  const toNat = st === 'natural' ? 1 : 0;
  const toHyb = st === 'hybrid' ? 1 : 0;
  const toPW = 0;
  const toTintHex = st === 'natural' ? '#061524' : '#074458';
  $('pwater').value = toPW;
  $('pwv').textContent = `${toPW} %`;
  if (instant) {
    tweens.cancel('natMix'); tweens.cancel('hybMix'); tweens.cancel('pwater'); tweens.cancel('wtint');
    uniforms.uNatMix.value = toNat;
    uniforms.uHybMix.value = toHyb;
    uniforms.uPhotoWater.value = toPW / 100;
    waterU.uTint.value.set(toTintHex);
  } else {
    tweens.to('natMix', uniforms.uNatMix.value, toNat, 420, v => { uniforms.uNatMix.value = v; }, 'inout');
    tweens.to('hybMix', uniforms.uHybMix.value, toHyb, 420, v => { uniforms.uHybMix.value = v; }, 'inout');
    tweens.to('pwater', uniforms.uPhotoWater.value, toPW / 100, 420, v => { uniforms.uPhotoWater.value = v; }, 'inout');
    tweens.color('wtint', waterU.uTint.value, toTintHex, 420, waterU.uTint.value, 'inout');
  }
  syncLegend();
};
for (const btn of waterStyleBtns) {
  btn.onclick = () => setWaterStyle(btn.dataset.style, false);
}

let hourIblTimer = 0;
$('hour').oninput = e => {
  tweens.cancel('hour');
  cancelSun();
  const h = +e.target.value;
  $('hourv').textContent = fmtHour(h);
  for (const b of lightPresetBtns) b.classList.remove('active');
  env.applyHour(h, true); // mise à jour immédiate du ciel/soleil sans reconstruire le cubemap PMREM à chaque pixel
  if (isLakeOnly()) scene.fog.density = 0.0;
  clearTimeout(hourIblTimer);
  hourIblTimer = setTimeout(() => {
    env.applyHour(h, false);
    if (isLakeOnly()) scene.fog.density = 0.0;
  }, 110);
};

const REAL_NGF = curNgf;
const syncNgfMarker = () => {
  const inp = $('ngf');
  const mark = $('ngf-ref-mark');
  if (inp && mark) {
    const lo = +inp.min, hi = +inp.max;
    const pct = Math.min(Math.max((REAL_NGF - lo) / (hi - lo), 0), 1);
    mark.style.left = `calc(6px + (100% - 12px) * ${pct.toFixed(4)})`;
    mark.title = `Niveau réel : ${nf(REAL_NGF, 2)} m NGF (${waterLevelData.source || 'SMBVLB / SIRIL'})`;
  }
  if ($('ngf-ref-txt')) $('ngf-ref-txt').textContent = `Réel · ${nf(REAL_NGF, 2)} m`;
};

let sonarFn = null;
let lakeDecor = null;                // Décors 3D : créés quand la partie « Décors 3D » arrive
const syncSceneryVisibility = (needShadow = true) => {
  const lakeOnlyNow = Boolean($('lakeonly') && $('lakeonly').checked);
  const showRoads = !$('roads') || $('roads').checked;
  const showDecor = !$('decor') || $('decor').checked;
  const showBorders = Boolean($('adminborders') && $('adminborders').checked);
  catonScenery.setVisible(!lakeOnlyNow);
  beaurivageScenery.setVisible(!lakeOnlyNow);
  sanguinetPortsScenery.setVisible(!lakeOnlyNow);
  roadsLayer.setVisible(!lakeOnlyNow && showRoads);
  stadiumStand?.setVisible?.(!lakeOnlyNow);
  cafeDuLac?.setVisible?.(!lakeOnlyNow);
  museeDuLac?.setVisible?.(!lakeOnlyNow);
  nauticalClubs?.setVisible?.(!lakeOnlyNow);
  sanguinetCenter?.setVisible?.(!lakeOnlyNow);
  rueGrandsLacs?.setVisible?.(!lakeOnlyNow);
  leSherlock?.setVisible?.(!lakeOnlyNow);
  sanguinetAssetsHD?.setVisible?.(!lakeOnlyNow);
  rueEglise?.setVisible?.(!lakeOnlyNow);
  sanguinetVille?.setVisible?.(!lakeOnlyNow);
  if (sanguinetLakeside) sanguinetLakeside.root.visible = !lakeOnlyNow;
  if (townSidewalks) townSidewalks.root.visible = !lakeOnlyNow;
  if (lakeRocksHD) lakeRocksHD.root.visible = !lakeOnlyNow;
  campingOreades?.setVisible?.(!lakeOnlyNow);
  sanguinetForestLayer.setVisible(!lakeOnlyNow && uniforms.uPhotoLand.value < 0.55);
  adminBordersLayer.setVisible(showBorders);
  specialistCtrl?.updateLayout();
  if (lakeDecor) lakeDecor.setVisible(!lakeOnlyNow && showDecor);
  if (needShadow) renderer.shadowMap.needsUpdate = true;
};
const syncWaterDryScenery = () => {
  const isDry = Boolean($('drylake') && $('drylake').checked);
  archeo.updateExag(exag, getWaterY(), isDry);
  catonScenery.updateLayout(isDry);
  beaurivageScenery.updateLayout(isDry);
  sanguinetPortsScenery.updateLayout(isDry);
  syncSceneryVisibility();
};
const syncArcheoExag = () => {
  const isDry = Boolean($('drylake') && $('drylake').checked);
  archeo.updateExag(exag, getWaterY(), isDry);
  catonScenery.updateLayout(isDry);
  beaurivageScenery.updateLayout(isDry);
  sanguinetPortsScenery.updateLayout(isDry);
  roadsLayer.updateLayout();
  townSidewalks?.updateLayout?.();
  sanguinetForestLayer.updateLayout();
  stadiumStand?.updateLayout?.();
  cafeDuLac?.updateLayout?.();
  museeDuLac?.updateLayout?.();
  nauticalClubs?.updateLayout?.();
  sanguinetCenter?.updateLayout?.();
  rueGrandsLacs?.updateLayout?.();
  leSherlock?.updateLayout?.();
  sanguinetAssetsHD?.updateLayout?.();
  rueEglise?.updateLayout?.();
  sanguinetVille?.updateLayout?.();
  lakeRocksHD?.updateLayout?.();
  adminBordersLayer.updateLayout();
  if (lakeDecor) lakeDecor.updateLayout();
  syncSceneryVisibility();
};
let ngfSettleTimer = 0;
let ngfAnim = null;
let dryAnim = null; // « Sans eau » ; déclaré ici car setWaterLevel() le lit dès le démarrage
const eraBtns = [...document.querySelectorAll('#ngf-eras .era-btn')];
const syncEraButtons = val => {
  for (const b of eraBtns) {
    const target = b.dataset.ngf === 'real' ? REAL_NGF : +b.dataset.ngf;
    b.classList.toggle('active', Math.abs(val - target) < 0.18);
  }
};

const setWaterLevel = (ngfVal, fast = false) => {
  curNgf = ngfVal;
  if ($('ngf')) $('ngf').value = curNgf.toFixed(2);
  if ($('ngfv')) $('ngfv').textContent = `${nf(curNgf, 2)} m NGF`;
  if ($('ngf-delta')) {
    const diff = curNgf - REAL_NGF;
    if (Math.abs(diff) < 0.005) {
      $('ngf-delta').textContent = 'réel';
      $('ngf-delta').style.color = 'rgba(110, 231, 183, 0.85)';
    } else {
      $('ngf-delta').textContent = `${diff > 0 ? '+' : '−'}${nf(Math.abs(diff), 2)} m`;
      $('ngf-delta').style.color = diff > 0 ? '#7dd3fc' : '#fb923c';
    }
  }
  syncEraButtons(curNgf);
  if (dryAnim) return; // stepDryAnim pilote waterDelta vers la nouvelle cible curNgf - REF_NGF
  waterDelta = curNgf - REF_NGF;
  const wy = getWaterY();
  water.position.y = wy;
  uniforms.uWaterDelta.value = waterDelta;
  waterU.uWaterDelta.value = waterDelta;
  archeo.updateExag(exag, wy, Boolean($('drylake') && $('drylake').checked));
  transect.refreshExag(exag, wy);
  if (sonarFn) sonarFn();
  if (fast) {
    clearTimeout(ngfSettleTimer);
    ngfSettleTimer = setTimeout(syncArcheoExag, 85);
  } else {
    syncArcheoExag();
  }
};

const animateWaterLevel = (toNgf, ms = 1100) => {
  if (REDUCED_MOTION) {
    ngfAnim = null;
    setWaterLevel(toNgf, false);
    return;
  }
  ngfAnim = { from: curNgf, to: toNgf, elapsed: 0, ms };
};

let exagRaf = 0, exagSettleTimer = 0;
$('exag').oninput = e => {
  exag = +e.target.value;
  uniforms.uExag.value = exag;
  $('exv').textContent = '×' + exag;
  water.position.y = getWaterY();
  if (!exagRaf) {
    exagRaf = requestAnimationFrame(() => {
      exagRaf = 0;
      applyExag(true);
      archeo.updateExag(exag, getWaterY(), Boolean($('drylake') && $('drylake').checked));
      transect.refreshExag(exag, getWaterY());
      if (sonarFn) sonarFn();
    });
  }
  clearTimeout(exagSettleTimer);
  exagSettleTimer = setTimeout(() => {
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    syncArcheoExag();
  }, 90);
};

syncNgfMarker();
setWaterLevel(curNgf, false);
if ($('ngf')) $('ngf').oninput = e => { ngfAnim = null; if (dryAnim) syncDryLake(true); setWaterLevel(+e.target.value, true); };
if ($('ngf-ref-btn')) $('ngf-ref-btn').onclick = () => animateWaterLevel(REAL_NGF, 850);

const ERA_VIEWS = {
  losa:   { pos: new THREE.Vector3(4920, 620, -260), target: new THREE.Vector3(4225, -20, -990) },
  estey:  { pos: new THREE.Vector3(3980, 760, -80),  target: new THREE.Vector3(3150, -35, -985) },
  matocq: { pos: new THREE.Vector3(3650, 1450, 680), target: new THREE.Vector3(1950, -60, -1280) },
};
for (const btn of eraBtns) {
  btn.onclick = () => {
    const toNgf = btn.dataset.ngf === 'real' ? REAL_NGF : +btn.dataset.ngf;
    animateWaterLevel(toNgf, 1150);
    const era = btn.dataset.era;
    if (era) {
      if ($('drylake') && $('drylake').checked) {
        $('drylake').checked = false;
        syncDryLake();
      }
      if ($('archeo') && !$('archeo').checked) {
        $('archeo').checked = true;
        syncArcheo();
      }
      const v = ERA_VIEWS[era];
      if (v) flyTo(v.target, v.pos, 1200);
    }
  };
}

const clarity = v => {
  const t = v / 100;
  uniforms.uAbsorb.value = 1 / (1.8 + t * t * 65);
  waterU.uClear.value = t;
  $('opv').textContent = `${Math.round(v)} %`;
};
clarity(+$('op').value);
$('op').oninput = e => clarity(+e.target.value);

photoWater(+$('pwater').value);
$('pwater').oninput = e => { tweens.cancel('pwater'); photoWater(+e.target.value); };


const syncZone = () => { mz.visible = $('zone') ? $('zone').checked : false; };
syncZone();
if ($('zone')) $('zone').onchange = syncZone;

const photoLand = v => { if (v > 0) ensureOrthoLoaded();
  const k = THREE.MathUtils.clamp(v / 100, 0, 1);
  uniforms.uPhotoLand.value = k;
  groundU.uPhotoLand.value = k;
  roadsLayer.setPhotoLand(k);
  if (typeof sanguinetForestLayer !== 'undefined') sanguinetForestLayer.setVisible(!($('lakeonly') && $('lakeonly').checked) && k < 0.55);
  if ($('pland')) $('pland').value = Math.round(v);
  if ($('plv')) $('plv').textContent = `${Math.round(v)} %`;
};
photoLand($('pland') ? +$('pland').value : 0);
if ($('pland')) $('pland').oninput = e => photoLand(+e.target.value);

// Toujours visibles (intensity 0 hors « Lac seul ») pour éviter de changer NUM_DIR_LIGHTS et de recompiler les shaders au basculement
const UNDER_KEY_INT = 2.2, UNDER_RIM_INT = 1.35;
const underKey = new THREE.DirectionalLight('#7dd3fc', 0);
underKey.position.set(-4000, -5200, 3500);
scene.add(underKey);
const underRim = new THREE.DirectionalLight('#e0f2fe', 0);
underRim.position.set(4500, -2800, -4000);
scene.add(underRim);

const riseRoots = [
  ignBuildings.mesh,
  sanguinetForestLayer.root,
  catonScenery.root,
  beaurivageScenery.root,
  sanguinetPortsScenery.root,
].filter(Boolean);

const studioBg = new THREE.Color('#060f1a');
const isLakeOnly = () => Boolean($('lakeonly') && $('lakeonly').checked);
const syncLakeOnly = (instant = true) => {
  const on = isLakeOnly();
  const finish = () => {
    document.body.classList.toggle('lake-only', on);
    uniforms.uLakeOnly.value = on ? 1 : 0;
    waterU.uLakeOnly.value = on ? 1 : 0;
    const nextSide = on ? THREE.DoubleSide : THREE.FrontSide;
    const nextDepthWrite = !on || !($('wire') && $('wire').checked);
    const matChanged = bedMat.transparent !== on || bedMat.side !== nextSide || bedMat.depthWrite !== nextDepthWrite;
    bedMat.transparent = on;
    bedMat.side = nextSide;
    bedMat.depthWrite = nextDepthWrite;
    if (matChanged) bedMat.needsUpdate = true;
    ground.visible = !on;
    ignBuildings.mesh.visible = !on && $('bldg').checked;
    env.skyObj.visible = !on;
    env.setSkyAlpha(on ? 0 : 1);
    underKey.intensity = on ? UNDER_KEY_INT : 0;
    underRim.intensity = on ? UNDER_RIM_INT : 0;
    scene.background = on ? studioBg : null;
    if (on) scene.fog.density = 0.0;
    else env.applyHour(+$('hour').value, true, true);
    for (const r of riseRoots) r.scale.y = 1;
    ctl.maxPolarAngle = THREE.MathUtils.degToRad(on ? 152 : 86);
  };
  if (instant || REDUCED_MOTION) {
    tweens.cancel('lakeOnly');
    finish();
    return;
  }
  bedMat.transparent = true;
  bedMat.needsUpdate = true;
  ground.visible = true;
  ignBuildings.mesh.visible = $('bldg').checked;
  env.skyObj.visible = true;
  scene.background = null;
  if (!on) env.applyHour(+$('hour').value, true, true);
  const targetFog = on ? 0 : scene.fog.density;
  const startFog = on ? scene.fog.density : 0;
  ctl.maxPolarAngle = THREE.MathUtils.degToRad(on ? 152 : 86);
  tweens.to('lakeOnly', uniforms.uLakeOnly.value, on ? 1 : 0, 520, (v, k) => {
    uniforms.uLakeOnly.value = v;
    waterU.uLakeOnly.value = v;
    underKey.intensity = UNDER_KEY_INT * v;
    underRim.intensity = UNDER_RIM_INT * v;
    env.setSkyAlpha(1 - v);
    scene.fog.density = startFog + (targetFog - startFog) * k;
    const sy = Math.max(0.02, 1 - v);
    for (const r of riseRoots) r.scale.y = sy;
    if (k >= 1) {
      finish();
      syncSceneryVisibility();
    }
  }, 'inout');
};

const syncWire = (instant = false) => {
  const w = Boolean($('wire') && $('wire').checked);
  if (instant) {
    uniforms.uWire.value = w ? 1 : 0;
    if (isLakeOnly()) {
      bedMat.depthWrite = !w;
      bedMat.needsUpdate = true;
    }
    return;
  }
  tweens.to('wire', uniforms.uWire.value, w ? 1 : 0, 320, (v, k) => {
    uniforms.uWire.value = v;
    if (isLakeOnly() && (k >= 1 || !w)) {
      bedMat.depthWrite = !w;
      bedMat.needsUpdate = true;
    }
  });
};

const DRY_MS = 2000;
const DRY_FLOOR = -21.2;
const smoothStep01 = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

const syncDryLake = (instant = false) => {
  const dry = Boolean($('drylake') && $('drylake').checked);
  const chip = $('dry-chip');
  const goal = curNgf - REF_NGF;
  if (instant || REDUCED_MOTION) {
    dryAnim = null;
    tweens.cancel('dry');
    morphShared.uFillGlow.value = 0;
    chip?.classList.remove('animating');
    waterDelta = goal;
    uniforms.uWaterDelta.value = waterDelta;
    waterU.uWaterDelta.value = waterDelta;
    water.position.y = getWaterY();
    uniforms.uDry.value = dry ? 1 : 0;
    waterU.uFade.value = dry ? 0 : 1;
    water.visible = !dry;
    syncLegend();
    syncWaterDryScenery();
    return;
  }
  // Vidange / remplissage physique 3D continu (inversible instantanément sans à-coup)
  const curDelta = dryAnim ? waterDelta : (dry ? goal : DRY_FLOOR);
  const targetDelta = dry ? DRY_FLOOR : goal;
  const totalSpan = Math.max(1, Math.abs(goal - DRY_FLOOR));
  const remFrac = THREE.MathUtils.clamp(Math.abs(targetDelta - curDelta) / totalSpan, 0.28, 1);
  dryAnim = {
    dry,
    elapsed: 0,
    ms: Math.round(DRY_MS * remFrac),
    from: curDelta,
    to: targetDelta,
    dry0: uniforms.uDry.value,
    lastToastT: -1e9,
  };
  waterDelta = curDelta;
  uniforms.uWaterDelta.value = waterDelta;
  waterU.uWaterDelta.value = waterDelta;
  water.position.y = getWaterY();
  water.visible = waterDelta > -21.05;
  waterU.uFade.value = dry ? 1 : 0.15;
  chip?.classList.add('animating');
  syncLegend();
  const fill0 = THREE.MathUtils.clamp((curDelta - DRY_FLOOR) / totalSpan, 0, 1);
  showToast(dry ? 'Vidange du lac…' : 'Remplissage du lac…', { persist: true, hydro: true, progress: fill0 });
};

const stepDryAnim = dt => {
  if (!dryAnim) return;
  const goal = curNgf - REF_NGF;
  if (!dryAnim.dry) dryAnim.to = goal;
  dryAnim.elapsed += dt;
  const k = Math.min(dryAnim.elapsed / dryAnim.ms, 1);
  const s = smoothStep01(0, 1, k);
  const e = dryAnim.dry ? Math.pow(s, 1.38) : Math.pow(s, 0.72);
  waterDelta = dryAnim.from + (dryAnim.to - dryAnim.from) * e;
  uniforms.uWaterDelta.value = waterDelta;
  waterU.uWaterDelta.value = waterDelta;
  const wy = getWaterY();
  water.position.y = wy;
  water.visible = waterDelta > -21.05;
  uniforms.uDry.value = dryAnim.dry
    ? dryAnim.dry0 + (1 - dryAnim.dry0) * smoothStep01(0.50, 1.0, k)
    : dryAnim.dry0 * (1 - smoothStep01(0.0, 0.36, k));
  waterU.uFade.value = dryAnim.dry
    ? 1 - smoothStep01(0.86, 1.0, k)
    : smoothStep01(0.0, 0.12, k);
  morphShared.uFillGlow.value = Math.sin(Math.PI * k) * (1 - smoothStep01(0.88, 1.0, k));

  const now = performance.now();
  if (now - dryAnim.lastToastT > 65 || k >= 1) {
    dryAnim.lastToastT = now;
    const totalSpan = Math.max(0.5, goal - DRY_FLOOR);
    const fillFrac = THREE.MathUtils.clamp((waterDelta - DRY_FLOOR) / totalSpan, 0, 1);
    const dispNgf = REF_NGF + waterDelta;
    const txt = dryAnim.dry
      ? `Vidange · ${dispNgf > 0.2 ? `${nf(dispNgf, 1)} m NGF` : 'fosse centrale'}`
      : `Remplissage · ${nf(Math.max(0, dispNgf), 1)} m NGF`;
    showToast(txt, { persist: k < 1, hydro: true, progress: fillFrac });
    if (sonarFn) sonarFn();
  }

  if (k >= 1) {
    const wasDry = dryAnim.dry;
    dryAnim = null;
    morphShared.uFillGlow.value = 0;
    $('dry-chip')?.classList.remove('animating');
    waterDelta = curNgf - REF_NGF;
    uniforms.uWaterDelta.value = waterDelta;
    waterU.uWaterDelta.value = waterDelta;
    water.position.y = getWaterY();
    uniforms.uDry.value = wasDry ? 1 : 0;
    waterU.uFade.value = wasDry ? 0 : 1;
    water.visible = !wasDry;
    syncWaterDryScenery();
    if (sonarFn) sonarFn();
    showToast(wasDry ? 'Vallée asséchée · fond visible' : `Lac rempli · ${nf(curNgf, 2)} m NGF`, { hydro: true, progress: wasDry ? 0 : 1 });
  }
};
syncDryLake(true);
if ($('drylake')) $('drylake').onchange = () => syncDryLake(false);

const syncBldg = () => { const on = $('bldg').checked && !isLakeOnly(); ignBuildings.mesh.visible = on; if (on) ensureSanguinetHdPack(); renderer.shadowMap.needsUpdate = true; };
syncBldg();
$('bldg').onchange = syncBldg;

syncLakeOnly(true);
if ($('lakeonly')) $('lakeonly').onchange = () => { syncLakeOnly(false); if (!isLakeOnly()) syncSceneryVisibility(); };

syncWire(true);
if ($('wire')) $('wire').onchange = () => syncWire(false);

const isArcheoOn = () => Boolean($('archeo') && $('archeo').checked);
const syncArcheo = () => {
  const on = isArcheoOn();
  archeo.setVisible(on);
  if (!on && archeoCard) archeoCard.classList.remove('open');
  renderer.shadowMap.needsUpdate = true;
};
syncArcheo();
if ($('archeo')) $('archeo').onchange = syncArcheo;
if ($('roads')) $('roads').onchange = () => syncSceneryVisibility(true);
if ($('decor')) $('decor').onchange = () => syncSceneryVisibility(true);
if ($('adminborders')) $('adminborders').onchange = () => syncSceneryVisibility(false);

let restitMode = 'vestiges';
const setRestitMode = (mode, instant = false) => {
  const prevMode = restitMode;
  restitMode = mode;
  if (mode !== 'vestiges' && $('archeo') && !$('archeo').checked) {
    $('archeo').checked = true;
    syncArcheo();
  }
  archeo.setRestitutionMode(mode);
  archeo.updateExag(exag, getWaterY(), Boolean($('drylake') && $('drylake').checked));
  if (!instant && !REDUCED_MOTION && mode !== 'vestiges' && prevMode !== mode) {
    archeo.setElevationProgress(0);
    tweens.to('archeoRise', 0, 1, 520, p => archeo.setElevationProgress(p), 'out');
    // Onde dorée sur le site archéologique le plus proche de la cible caméra
    let best = archeo.sites[0], bestD = Infinity;
    for (const s of archeo.sites) {
      const d = Math.hypot(s.x - ctl.target.x, s.z - ctl.target.z);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (best) clickPing.trigger(best.x, -sampleRawDepthAt(best.x, best.z) * exag + 1.2, best.z, '#fbbf24');
  } else {
    tweens.cancel('archeoRise');
    archeo.setElevationProgress(1);
  }
  renderer.shadowMap.needsUpdate = true;
  for (const b of archeoModeBtns) {
    b.classList.toggle('active', b.dataset.restit === mode);
  }
};
const archeoModeBtns = [...document.querySelectorAll('#archeo-modes .pill')];
setRestitMode('vestiges', true);
for (const b of archeoModeBtns) {
  b.onclick = () => setRestitMode(b.dataset.restit, false);
}

const applyZoneSelection = (fly = true) => {
  const allOn = $('z-all') ? $('z-all').checked : true;
  const bayOn = $('z-bay') ? $('z-bay').checked : false;
  const valOn = $('z-val') ? $('z-val').checked : false;
  const tx = allOn ? 1 : 0, ty = bayOn ? 1 : 0, tz = valOn ? 1 : 0;
  if (!fly) {
    uniforms.uZoneMask.value.set(tx, ty, tz);
    waterU.uZoneMask.value.set(tx, ty, tz);
    return;
  }
  tweens.to('zx', uniforms.uZoneMask.value.x, tx, 460, v => { uniforms.uZoneMask.value.x = v; waterU.uZoneMask.value.x = v; }, 'inout');
  tweens.to('zy', uniforms.uZoneMask.value.y, ty, 460, v => { uniforms.uZoneMask.value.y = v; waterU.uZoneMask.value.y = v; }, 'inout');
  tweens.to('zz', uniforms.uZoneMask.value.z, tz, 460, v => { uniforms.uZoneMask.value.z = v; waterU.uZoneMask.value.z = v; }, 'inout');
  if (allOn) flyTo(HOME.target, HOME.pos, 1200);
  else if (bayOn && valOn) flyTo(BOTH_VIEW.target, BOTH_VIEW.pos, 1200);
  else if (bayOn) flyTo(BAY_VIEW.target, BAY_VIEW.pos, 1100);
  else if (valOn) flyTo(VAL_VIEW.target, VAL_VIEW.pos, 1100);
};
if ($('z-all')) $('z-all').onchange = () => {
  if ($('z-all').checked) {
    if ($('z-bay')) $('z-bay').checked = false;
    if ($('z-val')) $('z-val').checked = false;
  } else if (!$('z-bay').checked && !$('z-val').checked) {
    $('z-all').checked = true;
  }
  applyZoneSelection(true);
};
for (const id of ['z-bay', 'z-val']) {
  if ($(id)) $(id).onchange = () => {
    const anySub = ($('z-bay') && $('z-bay').checked) || ($('z-val') && $('z-val').checked);
    if ($('z-all')) $('z-all').checked = !anySub;
    applyZoneSelection(true);
  };
}
applyZoneSelection(false);

const syncIso = (instant = false) => {
  const to = $('iso').checked ? 1 : 0;
  if (instant) uniforms.uLines.value = to;
  else tweens.to('iso', uniforms.uLines.value, to, 300, v => { uniforms.uLines.value = v; });
};
syncIso(true);
$('iso').onchange = () => syncIso(false);

const syncCaust = (instant = false) => {
  const to = $('caust') ? ($('caust').checked ? 1 : 0) : 0;
  if (instant) uniforms.uCaustics.value = to;
  else tweens.to('caust', uniforms.uCaustics.value, to, 320, v => { uniforms.uCaustics.value = v; });
};
syncCaust(true);
if ($('caust')) $('caust').onchange = () => syncCaust(false);

const syncPoi = () => { poiRoot.style.display = $('showpoi').checked ? '' : 'none'; };
syncPoi();
$('showpoi').onchange = syncPoi;

$('compass').onclick = () => {
  const off = cam.position.clone().sub(ctl.target);
  const horiz = Math.hypot(off.x, off.z);
  flyTo(ctl.target, new THREE.Vector3(ctl.target.x, cam.position.y, ctl.target.z + horiz), 700);
};

// smooth camera flights (parabolic arc + shortest spherical orbit + instant user cancel)
// Créé avant le sondeur, qui le reçoit en paramètre.
const camFlight = createSmoothFlight({
  camera: cam,
  controls: ctl,
  reducedMotion: REDUCED_MOTION,
  minY: () => (isLakeOnly() ? null : 12),
});

// Coupe bathymétrique interactive & sondeur temps réel SVG (src/sonarProfile.js)
const {
  isMeasureMode, getLastProfile, closeMeasurePanel,
  renderProfileSVG, updateSonar, refreshSonar,
} = createSonarAndProfileController({
  $, nf, cam, transect, cursor3D, clickPing, camFlight, archeo, poiItems,
  getExag: () => exag, getWaterY, sampleDepthAt, flyTo: (t, p, ms) => flyTo(t, p, ms),
  flySite, syncArcheo, showToast, homeTarget: HOME.target,
});
sonarFn = refreshSonar;

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (isMeasureMode() || $('profile-box').classList.contains('open')) closeMeasurePanel();
    if (archeoCard && archeoCard.classList.contains('open')) archeoCard.classList.remove('open');
  }
});

// ---------- picking against water plane (zéro allocation par mouvement souris)
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
const pickHit = { point: hitP };
const _focusTmp = new THREE.Vector3();
const pick = e => {
  waterPlane.constant = -getWaterY();
  mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, cam);
  return ray.ray.intersectPlane(waterPlane, hitP) ? pickHit : null;
};

const probeTip = $('probe-tip');
const probeDot = $('probe-dot');
const probeVal = $('probe-val');
const probeTag = $('probe-tag');
const hideProbe = () => { cursor3D.hide(); transect.clearPreview(); probeTip.classList.remove('show'); };
// Probe dot samples the terrain ramp itself (no separate palette).
const depthDotColor = d => {
  const k = Math.min(511, Math.max(0, Math.round(d / DMAX * 511))) * 4;
  return `rgb(${rampPx[k]}, ${rampPx[k + 1]}, ${rampPx[k + 2]})`;
};

// Legend: gradient and tick positions generated from DEPTH_STOPS so it always matches the terrain.
if ($('legend-bar')) {
  $('legend-bar').style.background = `linear-gradient(90deg, ${DEPTH_STOPS
    .map(([d, c]) => `${c} ${(d / DMAX * 100).toFixed(2)}%`).join(', ')})`;
}
if ($('legend-ticks')) {
  $('legend-ticks').innerHTML = [0, 5, 10, 15, DMAX]
    .map(d => `<span style="left:${(d / DMAX * 100).toFixed(2)}%">${d} m</span>`).join('');
}

let hoverEv = null, downPos = null, downTime = 0, isDragging = false;
renderer.domElement.addEventListener('pointerdown', e => {
  if (introCtrl.isActive()) {
    downPos = null;
    isDragging = true;
    hideProbe();
    endIntro();
    return;
  }
  downPos = { x: e.clientX, y: e.clientY };
  downTime = performance.now();
  isDragging = true;
  hideProbe();
});
window.addEventListener('pointerup', () => { isDragging = false; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!downPos) return;
  const movePx = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  const heldMs = performance.now() - downTime;
  if (movePx > 4.5) return;
  const h = pick(e);
  if (!isMeasureMode()) {
    hoverEv = e;
    if (h && e.button === 0 && heldMs < 260) {
      selectPoiEl(null);
      const d = sampleDepthAt(h.point.x, h.point.z);
      clickPing.trigger(h.point.x, getWaterY(), h.point.z, d > 0.05 ? '#38bdf8' : '#f5b971');
      _focusTmp.set(h.point.x, 0, h.point.z);
      camFlight.focusPoint(_focusTmp, {
        zoomFactor: 0.84,
        minDist: 220,
        maxDist: 5200,
        maxArc: 520,
      });
    }
    return;
  }
  if (!h) return;
  const res = transect.addPoint(h.point, exag, getWaterY());
  if (res.state === 'first') {
    $('profile-info').innerHTML = '<b>Coupe bathymétrique</b> — cliquez le 2ᵉ point sur le lac';
  } else if (res.state === 'complete') {
    renderProfileSVG(res.profile);
  }
});
renderer.domElement.addEventListener('pointermove', e => { if (!isDragging) hoverEv = e; });
renderer.domElement.addEventListener('pointerleave', hideProbe);
addEventListener('pointermove', e => { if (e.target !== renderer.domElement) hideProbe(); }, { passive: true });

const updateHover = () => {
  if (!hoverEv) return;
  const e = hoverEv; hoverEv = null;
  const h = pick(e); if (!h) { hideProbe(); return; }
  const i = Math.round((h.point.x - xmin) / cell), j = Math.round((h.point.z - zmin) / cell);
  if (i < 0 || j < 0 || i >= nx || j >= nz) { hideProbe(); return; }
  const d = sampleDepthAt(h.point.x, h.point.z);
  const relH = rv[j * nx + i];
  const inz = meta.measured.some(([x0, x1, z0, z1]) => h.point.x > x0 && h.point.x < x1 && h.point.z > z0 && h.point.z < z1);
  if (isMeasureMode()) {
    const prev = transect.previewPoint(h.point, exag, getWaterY());
    if (prev && !getLastProfile()) {
      $('profile-info').innerHTML = `<b>Aperçu</b> · Distance <b>${nf(prev.dist, 0)} m</b> · Profondeur <b>${nf(prev.dEnd)} m</b> (cliquez pour valider)`;
    }
  }
  $('read').textContent = d > 0
    ? `Profondeur ≈ ${nf(d)} m — ${inz ? 'relevée' : 'estimée'}`
    : (isLakeOnly() ? IDLE_READ : `Terre (+${nf(relH)} m IGN)`);
  cursor3D.setPoint(h.point.x, h.point.z, d, exag, getWaterY());
  if (d > 0.05) updateSonar(h.point.x, h.point.z);

  if (d > 0.05) {
    const col = depthDotColor(d);
    probeDot.style.background = col;
    probeDot.style.boxShadow = `0 0 0 1px rgba(224, 242, 254, 0.55), 0 0 8px ${col}`;
    probeVal.textContent = `${nf(d)} m`;
    probeTag.textContent = inz ? 'relevée' : 'estimée';
    const flipX = e.clientX > innerWidth - 160;
    const tx = flipX ? e.clientX - 18 : e.clientX + 20;
    const ty = Math.max(58, Math.min(innerHeight - 62, e.clientY - 14));
    probeTip.style.transform = flipX ? `translate3d(${tx}px, ${ty}px, 0) translateX(-100%)` : `translate3d(${tx}px, ${ty}px, 0)`;
    probeTip.classList.add('show');
  } else {
    probeTip.classList.remove('show');
  }
};

addEventListener('resize', () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  quality.resize();
});

// ---------- Séquence d'ouverture cinématique en 3 actes continus (src/introSequence.js)
let lastT = 0;
let specialistCtrl = null;
let specialistPromise = null;
const ensureSpecialistCtrl = () => {
  if (specialistCtrl) return Promise.resolve(specialistCtrl);
  if (!specialistPromise) {
    specialistPromise = import('./specialistModes.js').then(({ createSpecialistController }) => {
      specialistCtrl = createSpecialistController({
        $, scene, toXZ, sampleGroundYAt, sampleRawDepthAt, getWaterY, getExag: () => exag,
        poiRoot, poiItems, flyTo: (...a) => flyTo(...a), flySite, archeo, clickPing,
        requestDataPart, setWaterStyle, photoLand, syncBldg, syncSceneryVisibility, syncArcheoVisibility: syncArcheo, forceRender: () => renderer.render(scene, cam), showToast,
      });
      return specialistCtrl;
    });
  }
  return specialistPromise;
};
const profileCtrl = createProfileController({
  $, setWaterStyle, syncBldg, syncSceneryVisibility, syncArcheoVisibility: syncArcheo,
  updateViewShiftWant: () => updateViewShiftWant(), requestDataPart, showToast,
  onProfileChange: (id, opts) => {
    if (id === 'specialistes') {
      const urlSub = _bootParams.get('sub');
      ensureSpecialistCtrl().then(ctrl => { ctrl.setActive(true, { initialSub: urlSub || null, openDrawer: opts?.openDrawer !== false }); renderer.render(scene, cam); });
    } else if (specialistCtrl) {
      specialistCtrl.setActive(false);
    }
  },
});
const introCtrl = createIntroController({
  $, cam, ctl, renderer, scene, env, studioBg, HOME, INTRO_FROM,
  uniforms, waterU, water, morphShared, geo, ignBuildings, roadsLayer, riseRoots, archeo,
  getLakeDecor: () => lakeDecor,
  getExag: () => exag, setExag: v => { exag = v; },
  getCurNgf: () => curNgf, setCurNgf: v => { curNgf = v; },
  getWaterDelta: () => waterDelta, setWaterDelta: v => { waterDelta = v; },
  getWaterY, isLakeOnly, applyExag, setTerrainDetail, syncArcheoExag, syncSceneryVisibility,
  syncLakeOnly, setLoaderPaused,
  updateViewShiftWant: () => updateViewShiftWant(),
  getViewShiftWant: () => viewShiftWant,
  setViewShift: v => { viewShift = v; },
  getLoadEl: () => loadEl,
  willAutoStartTour: () => {
    if (hasSharedCam || profileCtrl.getCurrent() !== 'touriste') return false;
    try { return localStorage.getItem(FIRST_TOUR_KEY) !== '1'; } catch { return false; }
  },
  onIntroDone: ({ skippedEarly, deferToTour }) => {
    if (profileCtrl.getCurrent() === 'projet') profileCtrl.openProjectCard();
    if (skippedEarly || hasSharedCam || !deferToTour || profileCtrl.getCurrent() !== 'touriste') return;
    if (typeof tour?.start === 'function') {
      try { localStorage.setItem(FIRST_TOUR_KEY, '1'); } catch { /* stockage bloqué */ }
      tour.start();
    }
  },
});
const { startIntro, endIntro, stepIntro, stepSun, cancelSun } = introCtrl;

const flyTo = (target, pos, ms = null) => {
  endIntro();
  camFlight.flyTo(target, pos, ms);
};
renderer.domElement.addEventListener('dblclick', e => {
  if (isMeasureMode()) return;
  const h = pick(e); if (!h) return;
  selectPoiEl(null);
  clickPing.trigger(h.point.x, getWaterY(), h.point.z, '#38bdf8');
  _focusTmp.set(h.point.x, 0, h.point.z);
  camFlight.focusPoint(_focusTmp, {
    zoomFactor: 0.46,
    minDist: 160,
    maxDist: 2200,
    maxArc: 620,
  });
});
$('home').onclick = () => { selectPoiEl(null); flyTo(HOME.target, HOME.pos, 1250); };
$('bay').onclick = () => { selectPoiEl(null); flyTo(BAY_VIEW.target, BAY_VIEW.pos, 1100); };
$('deep').onclick = () => { selectPoiEl(null); flyTo(DEEP_VIEW.target, DEEP_VIEW.pos, 1200); };
// Mode Cinéma « Golden Hour GTA 6 » activé par défaut (1 clic ON/OFF)
let cinemaOn = false;
let preCinema = { style: 'natural', hour: 15, clear: 0.45 };
const setCinemaMode = (on, silent = false) => {
  cinemaOn = Boolean(on);
  if ($('btn-cinema')) $('btn-cinema').classList.toggle('active', cinemaOn);
  document.body.classList.toggle('cinema-mode', cinemaOn);
  if (cinemaOn) {
    if (!silent) preCinema = { style: curWaterStyle, hour: +$('hour').value, clear: waterU.uClear.value };
    setWaterStyle('natural', true);
    waterU.uClear.value = 0.62;
    waterU.uCinema.value = 1;
    const h = env.applyPreset('cinema');
    if ($('hour')) $('hour').value = h;
    if ($('hourv')) $('hourv').textContent = fmtHour(h);
    if (!silent) showToast('Mode Cinéma · Golden Hour activé');
  } else {
    waterU.uCinema.value = 0;
    const prev = preCinema || { style: 'natural', hour: 15, clear: 0.45 };
    setWaterStyle(prev.style, true);
    waterU.uClear.value = prev.clear;
    if ($('hour')) $('hour').value = prev.hour;
    if ($('hourv')) $('hourv').textContent = fmtHour(prev.hour);
    env.applyHour(prev.hour);
    if (!silent) showToast('Mode Cinéma désactivé');
  }
};
if ($('btn-cinema')) {
  $('btn-cinema').onclick = () => setCinemaMode(!cinemaOn, false);
}
setCinemaMode(true, true);

// Visite guidée Motion Design 30 s (src/tour.js) — synchronisée dans la boucle WebGL pour 60 FPS constants
const tour = createTour({
  camera: cam,
  controls: ctl,
  sampleGroundYAt,
  setWaterStyle,
  getWaterStyle: () => curWaterStyle,
  applyHour: h => env.applyHour(h, true, true),
  getHour: () => +$('hour').value,
  setClarity: v => {
    const t = Math.max(0, Math.min(1, v));
    uniforms.uAbsorb.value = 1 / (1.8 + t * t * 65);
    waterU.uClear.value = t;
  },
  getClarity: () => waterU.uClear.value,
  setWire: v => { uniforms.uWire.value = v; },
  getWire: () => uniforms.uWire.value,
  setPhotoLandFast: v => {
    const k = Math.max(0, Math.min(1, v));
    uniforms.uPhotoLand.value = k;
    groundU.uPhotoLand.value = k;
    roadsLayer.setPhotoLand(k);
  },
  getPhotoLand: () => uniforms.uPhotoLand.value,
  setExagBoost: v => { uniforms.uExagBoost.value = v; },
  setExagDiscrete: v => {
    exag = v;
    uniforms.uExag.value = v;
    uniforms.uExagBoost.value = 0;
    applyExag(true);
    syncArcheoExag();
  },
  getExag: () => exag,
  setLakeOnly: on => {
    const cb = $('lakeonly');
    if (!cb || cb.checked === Boolean(on)) return;
    cb.checked = Boolean(on);
    syncLakeOnly(true);
  },
  getLakeOnly: () => isLakeOnly(),
  setDryLakeFast: on => {
    water.visible = !on;
    waterU.uFade.value = on ? 0 : 1;
  },
  setSceneDecorVisible: (on, forceBldg = false) => {
    const show = Boolean(on) && !isLakeOnly();
    const showBldg = show && (forceBldg || Boolean($('bldg')?.checked));
    roadsLayer.setVisible(show && (forceBldg || !$('roads') || $('roads').checked));
    if (lakeDecor) lakeDecor.setVisible(show && (!$('decor') || $('decor').checked));
    for (const r of riseRoots) {
      if (!r) continue;
      const rShow = r === ignBuildings.mesh ? showBldg : show;
      r.scale.y = rShow ? 1 : 0.02;
      r.visible = rShow;
    }
    ignBuildings.mesh.visible = showBldg;
    if (show) syncSceneryVisibility(true);
  },
  setWaterLevelFast: ngfVal => {
    curNgf = ngfVal;
    waterDelta = curNgf - REF_NGF;
    water.position.y = getWaterY();
    uniforms.uWaterDelta.value = waterDelta;
    waterU.uWaterDelta.value = waterDelta;
  },
  restoreWaterLevel: ngfVal => setWaterLevel(ngfVal, false),
  getNgf: () => curNgf,
  refNgf: REAL_NGF,
  setFillGlow: v => { morphShared.uFillGlow.value = v; },
  onTourToggle: active => {
    setLoaderPaused(active);
    if (active) {
      endIntro();
      hideProbe();
      viewShift = 0;
      viewShiftWant = 0;
      cam.clearViewOffset();
      cam.updateProjectionMatrix();
      setTerrainDetail(true, false, true); // verrouille le maillage 20 m pendant le vol fluide
    } else {
      updateViewShiftWant();
      setTerrainDetail(PHONE, false, false);
      env.updateShadowFocus(cam.position, ctl.target, true);
    }
  },
});

const compassNeedle = $('compass-needle');

// Keep the scene centred in the free area right of the open control panel (desktop):
// the projection is shifted by half the panel width and eases when the panel opens/closes.
let viewShift = 0, viewShiftWant = 0;
const updateViewShiftWant = () => {
  if (document.body.classList.contains('intro') || document.body.classList.contains('tour-on')) {
    viewShiftWant = 0;
    return;
  }
  const ui = $('ui');
  viewShiftWant = innerWidth >= 640 && !ui.classList.contains('collapsed') ? ui.getBoundingClientRect().right / 2 : 0;
};
updateViewShiftWant();
addEventListener('resize', () => {
  updateViewShiftWant();
  if (!introCtrl.isActive() && !document.body.classList.contains('tour-on') && viewShift > 0.25) cam.setViewOffset(innerWidth, innerHeight, -viewShift, 0, innerWidth, innerHeight);
});
$('toggle-ui').addEventListener('click', updateViewShiftWant);
document.getElementById('qd-home')?.addEventListener('click', () => $('home')?.click());
document.getElementById('qd-bay')?.addEventListener('click', () => $('bay')?.click());
document.getElementById('qd-gourgue')?.addEventListener('click', () => { const [gx, gz] = toXZ(44.4945, -1.1140); const t = new THREE.Vector3(gx, 0, gz); flyTo(t, t.clone().add(new THREE.Vector3(580, 620, 920)), 1150); });
document.getElementById('qd-deep')?.addEventListener('click', () => $('deep')?.click());
document.getElementById('qd-ngf')?.addEventListener('click', () => { if ($('ui')?.classList.contains('collapsed')) $('toggle-ui')?.click(); });
const qdNgfEl = document.getElementById('qd-ngf');
const ngfvEl = $('ngfv');
if (qdNgfEl && ngfvEl) {
  const syncQdNgf = () => { qdNgfEl.textContent = ngfvEl.textContent.trim(); };
  syncQdNgf();
  new MutationObserver(syncQdNgf).observe(ngfvEl, { childList: true, characterData: true, subtree: true });
}
const stepViewShift = dt => {
  if (introCtrl.isActive()) return;
  if (document.body.classList.contains('tour-on')) {
    if (viewShift !== 0) { viewShift = 0; cam.clearViewOffset(); }
    return;
  }
  if (Math.abs(viewShiftWant - viewShift) < 0.25 && viewShift === viewShiftWant) return;
  // Lissage indépendant du framerate (identique à 30, 60 ou 120 FPS)
  const alpha = REDUCED_MOTION ? 1 : 1 - Math.exp(-Math.min(dt, 50) * 0.011);
  viewShift += (viewShiftWant - viewShift) * alpha;
  if (Math.abs(viewShiftWant - viewShift) < 0.25) viewShift = viewShiftWant;
  if (viewShift > 0.25) cam.setViewOffset(innerWidth, innerHeight, -viewShift, 0, innerWidth, innerHeight);
  else cam.clearViewOffset();
};

// Zones d'interface au-dessus de la carte : un libellé qui tomberait dessous est masqué
let hudRects = [], hudRectsT = -1e9;
const HUD_IDS = ['ui', 'top-tools', 'zone-map-card', 'hud-left', 'src', 'sonar-box', 'archeo-card', 'profile-box', 'spec-drawer', 'project-card', 'ps-console'];
const refreshHudRects = t => {
  hudRectsT = t;
  hudRects = [];
  for (const id of HUD_IDS) {
    const el = document.getElementById(id);
    if (!el) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) hudRects.push(r);
  }
};
const boxHitsHud = (l, top, r, b) => {
  for (const h of hudRects) {
    if (r > h.left - 6 && l < h.right + 6 && b > h.top - 6 && top < h.bottom + 6) return true;
  }
  return false;
};

const psConsole = createPsConsole({
  toggleBtn: $('btn-ps'),
  getProfileLabel: () => {
    const p = document.body.dataset.profile || 'touriste';
    const sub = document.body.dataset.specSub;
    return sub ? `${p}/${sub}` : p;
  },
  getWaterNgf: () => $('ngfv')?.textContent?.trim() || '20,70 m NGF',
});
const SHOW_PERF = new URLSearchParams(location.search).get('perf') === '1';
let perfEl = null, perfFrames = 0, perfLastT = performance.now(), perfFrameT = 0, perfRenderMs = 0;
if (SHOW_PERF) {
  perfEl = document.createElement('div');
  perfEl.style.cssText = 'position:fixed;bottom:44px;right:14px;z-index:60;padding:6px 10px;border-radius:11px;font:500 11px/1.35 ui-monospace,Consolas,monospace;color:#e2f1ff;background:var(--glass-bg-strong,rgba(8,16,28,0.82));border:1px solid rgba(125,211,252,0.22);pointer-events:none;white-space:pre;';
  document.body.appendChild(perfEl);
}

const idleGate = createIdleThrottle({ idleAfterMs: 1650, sleepIntervalMs: 240 });
const idleLastPos = new THREE.Vector3(), idleLastQuat = new THREE.Quaternion();
// Import conditionnel WebXR (bundle-conditional) : évite de charger le module VR sur les appareils sans navigator.xr
let lakeXR = { presenting: false, step() {} };
if (typeof navigator !== 'undefined' && 'xr' in navigator) {
  import('./webxrMode.js').then(({ setupLakeVR }) => {
    lakeXR = setupLakeVR({
      renderer, scene, camera: cam, controls: ctl,
      homePos: HOME.pos, homeTarget: HOME.target,
      onEnter: () => { endIntro(); hideProbe(); },
    });
  }).catch(() => {});
}
let entered = false, lastCamMoveT = -1e9;

renderer.setAnimationLoop(t => {
  if (!entered) { lastT = t; return; }
  const dt = Math.min(Math.max(t - lastT, 0), 50); lastT = t;   // clamped: a hitch never skips part of the opening
  const xrPresenting = lakeXR.presenting;
  if (xrPresenting) lakeXR.step(dt / 1000);
  if (introCtrl.hasSunAnim()) stepSun(dt);
  if (introCtrl.isActive()) stepIntro(dt);
  const introActive = introCtrl.isActive();
  const sunActive = introCtrl.hasSunAnim();
  const tweening = tweens.step(dt);
  if (ngfAnim) {
    ngfAnim.elapsed += dt;
    const k = Math.min(ngfAnim.elapsed / ngfAnim.ms, 1);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    const val = ngfAnim.from + (ngfAnim.to - ngfAnim.from) * e;
    if (k >= 1) {
      const doneVal = ngfAnim.to;
      ngfAnim = null;
      setWaterLevel(doneVal, false);
    } else {
      setWaterLevel(val, true);
    }
  }
  if (dryAnim) stepDryAnim(dt);
  const specAnimating = !introActive && Boolean(specialistCtrl?.step(dt * 0.001));
  stepViewShift(dt);
  if (!introActive) updateHover();

  const tourActive = tour.step(dt);
  const flying = !tourActive && camFlight.step(dt);
  if (!tourActive && !flying && !introActive && !xrPresenting) ctl.update();
  if (!tourActive && !introActive && !xrPresenting && ctl.target.y > 0) ctl.target.y = 0;
  if (!tourActive && !isLakeOnly() && !xrPresenting && cam.position.y < 12) cam.position.y = 12;

  const camMoved = cam.position.distanceToSquared(idleLastPos) > 1e-4
    || 1 - Math.abs(cam.quaternion.dot(idleLastQuat)) > 1e-10;
  if (camMoved || isDragging) lastCamMoveT = performance.now();
  idleLastPos.copy(cam.position);
  idleLastQuat.copy(cam.quaternion);

  for (const c of farCull) {
    const near = !introActive
      && Math.hypot(cam.position.x - c.x, cam.position.y, cam.position.z - c.z) < c.dist;
    if (c.g.visible !== near) c.g.visible = near;
  }

  // Au-delà de 750 m d'altitude, les bateaux gèlent leurs matrices et les caustiques sont fondues : laisse le GPU respirer au repos
  const livingClose = Boolean(sanguinetLivingWorld) && cam.position.y < 420 && Boolean(sanguinetLivingWorld.root.parent?.visible);
  if (sanguinetLivingWorld && sanguinetLivingWorld.root.visible !== livingClose) sanguinetLivingWorld.root.visible = livingClose;
  const nearAnimated = cam.position.y < 750 && (
    farCull[0].g.visible || farCull[1].g.visible || farCull[2].g.visible
    || livingClose
    || (uniforms.uCaustics.value > 0.5 && !($('drylake') && $('drylake').checked))
  );
  const busyNow = Boolean(
    tourActive || xrPresenting || camMoved || introActive || flying || sunActive || ngfAnim || dryAnim || tweening || nearAnimated || specAnimating
    || cursor3D.group.visible || clickPing.group.visible || Math.abs(viewShiftWant - viewShift) > 0.25
  );
  if (!xrPresenting && !idleGate.shouldRender(t, busyNow)) return;

  const sec = t / 1000;
  waterU.uTime.value = sec;
  uniforms.uTime.value = sec;
  if (farCull[3]?.g.visible) {
    sanguinetForestLayer.updateWind(sec);
    sanguinetGrassLayer.update(sec);
  }
  if (!introActive) bayWildlife.update(Math.min(dt, 50) / 1000, sec, cam.position, isLakeOnly());
  if (!introActive && livingClose) {
    const hVal = $('hour') ? +$('hour').value : 14;
    const isEve = hVal < 7.5 || hVal > 18.8;
    sanguinetLivingWorld.update(Math.min(dt, 50) / 1000, cam.position, isEve);
    sanguinetLakeside?.setNightGlow?.(isEve ? 0.85 : 0.15);
    sanguinetVille?.setNightGlow?.(isEve ? 0.85 : 0.12);
  }
  if (env.skyObj.visible && !introActive) env.updateClouds(sec);
  if (!introActive) roadsLayer.updateLod(cam.position);
  cursor3D.update(sec, cam);
  clickPing.update(cam);
  const movingNow = isDragging || camMoved || flying;
  // Pendant l'intro : tuiles verrouillées à 40 m (zéro allocation d'index en vol, fragment shader 5 m net)
  // En navigation : recalcul uniquement quand la caméra bouge ou juste après l'arrêt, sans jamais allouer stride 1 en plein drag
  if (tourActive || introActive || movingNow || performance.now() - lastCamMoveT < 350) {
    setTerrainDetail(
      tourActive || PHONE || introActive || (terrainHalf ? cam.position.y > 480 : cam.position.y > 580),
      introActive,
      tourActive || movingNow || quality.state.integrated
    );
  }
  if (farCull[2].g.visible) catonScenery.update(sec, cam.position);          // animations (bateaux, eau) seulement si visibles
  if (farCull[1].g.visible) beaurivageScenery.update(sec, cam.position);
  if (farCull[0].g.visible) sanguinetPortsScenery.update(sec, cam.position);
  shoreFoliage.update(sec, cam.position);
  if (lakeDecor) lakeDecor.update(cam.position, sec);    // vie du lac + flotte amarrée hors baie de Sanguinet

  const azStr = THREE.MathUtils.radToDeg(ctl.getAzimuthalAngle()).toFixed(1);
  if (azStr !== compassNeedle._az) {
    compassNeedle.style.transform = `rotate(${azStr}deg)`;
    compassNeedle._az = azStr;
  }
  if (!introActive && !tourActive) {
    zoneNav?.setCameraPose(cam.position, ctl.target);
    // Ne jamais re-rendre la shadowMap 2048² pendant un drag actif (évite un freeze de 30–80 ms toutes les 240 ms)
    if (!isDragging && performance.now() - lastCamMoveT > 220) {
      env.updateShadowFocus(cam.position, ctl.target);
    }
  }

  if (!introActive && poiRoot.style.display !== 'none') {
    // Synchroniser matrixWorldInverse avant project(cam) pour éviter 1 frame de décalage/glissement sur les boutons POI
    cam.updateMatrixWorld();
    if (!isDragging && (!hudRects.length || t - hudRectsT > 1200)) refreshHudRects(t);
    const showArcheo = isArcheoOn();
    // Audit (24/11) : sur téléphone les repères proches se recouvraient. Une étiquette qui en chevauche une déjà placée
    // est masquée ; elle revient dès qu'il y a la place (zoom). Archéologie d'abord quand la couche est affichée.
    const placed = [];
    if (!poiRoot._archeoFirst) poiRoot._archeoFirst = [...poiItems.filter(p => p.isArcheo), ...poiItems.filter(p => !p.isArcheo)];
    const order = showArcheo ? poiRoot._archeoFirst : poiItems;
    for (const item of order) {
      let visible = (!specialistCtrl || specialistCtrl.shouldShowPoi(item)) && !(item.isArcheo && !showArcheo)
        && !(item.isCafeGame && (isLakeOnly() || cam.position.distanceTo(item.pos) > 2600))
        && !(item.isMuseeHist && (isLakeOnly() || cam.position.distanceTo(item.pos) > 3200));
      let x = 0, y = 0, dx = 0, dy = 0;
      if (visible) {
        projV.copy(item.pos).project(cam);
        visible = projV.z < 1 && projV.x >= -1.02 && projV.x <= 1.02 && projV.y >= -1.02 && projV.y <= 1.02;
        x = (projV.x * 0.5 + 0.5) * innerWidth;
        y = (-projV.y * 0.5 + 0.5) * innerHeight;
      }
      if (visible) {
        if (item.shown && !item.w) { item.w = item.el.offsetWidth; item.h = item.el.offsetHeight; }
        const w = item.w || 42 + item.el.textContent.length * 7.2, h = item.h || 26;
        const halfW = w * 0.5;
        const maxShift = Math.max(0, halfW - 10);
        if (x - halfW < 8) dx = Math.min(maxShift, 8 - (x - halfW));
        else if (x + halfW > innerWidth - 8) dx = -Math.min(maxShift, (x + halfW) - (innerWidth - 8));

        const l = x + dx - halfW;
        const rgt = x + dx + halfW;
        const top = y - 15 - h;
        const bot = y + 3;
        if (l < 4 || rgt > innerWidth - 4 || top < 6 || bot > innerHeight - 6) {
          visible = false;
        } else if (boxHitsHud(l - 2, top - 2, rgt + 2, bot + 2)) {
          visible = false;
        } else {
          let box = [l - 3, top - 3, rgt + 3, bot];
          const hit = placed.find(q => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]);
          if (hit) {
            // Les 2 boutons interactifs phares (Musée du Lac & Café du Lac) se décalent au lieu de se masquer mutuellement
            if (item.isCafeGame || item.isMuseeHist) {
              dy = Math.min(0, (hit[1] - 4) - bot);
              box = [l - 3, top + dy - 3, rgt + 3, bot + dy];
              placed.push(box);
            } else {
              visible = false;
            }
          } else {
            placed.push(box);
          }
        }
      }
      if (visible !== item.shown) {
        item.el.style.display = visible ? '' : 'none';
        item.shown = visible;
        if (visible && !item.w) {
          item.w = item.el.offsetWidth;
          item.h = item.el.offsetHeight;
        }
      }
      if (visible) {
        const dxStr = `${dx.toFixed(1)}px`;
        if (dxStr !== item.dxStr) {
          item.el.style.setProperty('--poi-dx', dxStr);
          item.dxStr = dxStr;
        }
        const dyStr = `${dy.toFixed(1)}px`;
        if (dyStr !== item.dyStr) {
          item.el.style.setProperty('--poi-dy', dyStr);
          item.dyStr = dyStr;
        }
        // `translate` se compose avec le transform CSS du libellé : pas de recalcul de mise en page
        const tr = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
        if (tr !== item.tr) { item.el.style.translate = tr; item.tr = tr; }
      }
    }
  }

  if (!xrPresenting) quality.frame(dt, t, Boolean(introActive || flying || sunActive || ngfAnim || dryAnim || tweening));
  const tRender0 = performance.now();
  renderer.render(scene, cam);
  const renderMsNow = performance.now() - tRender0;
  psConsole.tick(renderMsNow, renderer, quality.state, busyNow, cam.position);
  if (perfEl) {
    const nowP = performance.now();
    perfFrames++;
    perfRenderMs += nowP - tRender0;
    const elapsed = nowP - perfLastT;
    if (elapsed >= 500) {
      const fps = Math.round((perfFrames * 1000) / elapsed);
      const cpuMs = (perfRenderMs / perfFrames).toFixed(1);
      const ri = renderer.info.render;
      const rm = renderer.info.memory;
      const qs = quality.state;
      const modeTag = !busyNow ? ' (veille)' : '';
      perfEl.textContent = `${fps} FPS${modeTag} · ${cpuMs} ms · PR ${qs.pixelRatio.toFixed(2)} (${renderer.domElement.width}×${renderer.domElement.height})\n${ri.calls} draws · ${(ri.triangles / 1000).toFixed(0)}k tri · ${rm.geometries} geo · ${rm.textures} tex · ${renderer.info.programs?.length || 0} prog`;
      perfFrames = 0; perfRenderMs = 0; perfLastT = nowP;
    }
  }
});

addEventListener('beforeunload', () => {
  renderer.setAnimationLoop(null);
  env.dispose();
  ignBuildings.dispose();
  cursor3D.dispose();
  clickPing.dispose();
  transect.dispose();
  archeo.dispose();
  roadsLayer.dispose?.();
  asphalt?.dispose();
  adminBordersLayer.dispose?.();
  specialistCtrl?.dispose?.();
  stadiumStand?.dispose?.();
  cafeDuLac?.dispose?.();
  museeDuLac?.dispose?.();
  nauticalClubs?.dispose?.();
  sanguinetCenter?.dispose?.();
  rueGrandsLacs?.dispose?.();
  leSherlock?.dispose?.();
  sanguinetAssetsHD?.dispose?.();
  rueEglise?.dispose?.();
  sanguinetVille?.dispose?.();
  sanguinetLakeside?.dispose?.();
  sanguinetLivingWorld?.dispose?.();
  townSidewalks?.dispose?.();
  lakeRocksHD?.dispose?.();
  campingOreades?.dispose?.();
  catonScenery.dispose?.();
  beaurivageScenery.dispose?.();
  sanguinetPortsScenery.dispose?.();
  sanguinetForestLayer.dispose?.();
  lakeDecor?.dispose?.();
  for (const tile of terrainTiles) tile.tGeo.dispose();
  geo.dispose();
  ground.geometry.dispose();
  water.geometry.dispose();
  bedMat.dispose();
  wmat.dispose();
  groundMat.dispose();
  dataTex.dispose();
  gourgueTex.dispose();
  biomeTex.dispose();
  maskTex.dispose();
  rampTex.dispose();
  landNoise.dispose();
  orthoTex.dispose();
  orthoWideTex.dispose();
  orthoSangTex.dispose();
  orthoPortsTex.dispose();
  orthoSouthTex.dispose();
  orthoNorthTex.dispose();
  renderer.dispose();
});

// ---------- Partage d'URL d'état & capture PNG haute définition sans HUD
let hasSharedCam = false;
{
  const rawHash = location.hash.startsWith('#') ? location.hash.slice(1) : '';
  if (rawHash.includes('=')) {
    const p = new URLSearchParams(rawHash);
    const st = p.get('m');
    if (st && ['bathy', 'natural', 'hybrid'].includes(st)) {
      setWaterStyle(st, true);
    }
    if (p.has('ngf')) {
      const n = parseFloat(p.get('ngf'));
      if (Number.isFinite(n)) setWaterLevel(THREE.MathUtils.clamp(n, 7.0, 21.6));
    }
    if (p.has('h')) {
      const h = parseFloat(p.get('h'));
      if (Number.isFinite(h)) {
        const hc = THREE.MathUtils.clamp(h, 6.5, 20.5);
        $('hour').value = hc;
        $('hourv').textContent = fmtHour(hc);
        env.applyHour(hc);
      }
    }
    if (p.has('ex')) {
      const ex = parseInt(p.get('ex'), 10);
      if (Number.isFinite(ex) && ex >= 1 && ex <= 30) {
        $('exag').value = ex;
        $('exag').dispatchEvent(new Event('input'));
      }
    }
    if (p.get('dry') === '1' && $('drylake')) {
      $('drylake').checked = true;
      syncDryLake(true);
    }
    const ar = p.get('ar');
    if (ar && ['vestiges', 'strict', 'domaine'].includes(ar)) {
      if ($('archeo')) { $('archeo').checked = true; syncArcheo(); }
      setRestitMode(ar);
    }
    const v = p.get('v')?.split(',').map(Number);
    if (v && v.length === 5 && v.every(Number.isFinite)) {
      ctl.target.set(v[0], 0, v[1]);
      cam.position.set(v[2], Math.max(12, v[3]), v[4]);
      ctl.update();
      updateSonar(v[0], v[1]);
      hasSharedCam = true;
    }
  }
}

if ($('btn-share')) {
  $('btn-share').onclick = async () => {
    const p = new URLSearchParams();
    p.set('v', [
      Math.round(ctl.target.x),
      Math.round(ctl.target.z),
      Math.round(cam.position.x),
      Math.round(cam.position.y),
      Math.round(cam.position.z),
    ].join(','));
    if (curWaterStyle !== 'hybrid') p.set('m', curWaterStyle);
    if (Math.abs(curNgf - REAL_NGF) >= 0.01) p.set('ngf', curNgf.toFixed(2));
    const h = +$('hour').value;
    if (Math.abs(h - 17) >= 0.05) p.set('h', h.toFixed(1));
    if (exag !== 1) p.set('ex', String(exag));
    if ($('drylake')?.checked) p.set('dry', '1');
    if (isArcheoOn()) p.set('ar', restitMode);
    const hash = `#${p.toString()}`;
    try { history.replaceState(null, '', hash); } catch { /* ignore */ }
    const shareUrl = `${location.origin}${location.pathname}${location.search}${hash}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Lien de la vue copié dans le presse-papiers');
    } catch {
      showToast('Lien mis à jour dans la barre d’adresse');
    }
  };
}

if ($('btn-shot')) {
  $('btn-shot').title = 'Télécharger une capture PNG haute définition avec cartouche (Maj+Clic : image brute sans cartouche)';
  $('btn-shot').onclick = ev => {
    const prevPR = renderer.getPixelRatio();
    const hdPR = Math.min(window.devicePixelRatio || 1, 2);
    if (hdPR > prevPR) renderer.setPixelRatio(hdPR);
    renderer.render(scene, cam);

    const srcCv = renderer.domElement;
    const outCv = document.createElement('canvas');
    outCv.width = srcCv.width;
    outCv.height = srcCv.height;
    const ctx = outCv.getContext('2d');
    ctx.drawImage(srcCv, 0, 0);
    if (hdPR !== prevPR) renderer.setPixelRatio(prevPR);

    if (!ev.shiftKey) {
      const s = outCv.width / Math.max(innerWidth, 1);
      const pad = Math.round(18 * s);
      const isDry = Boolean($('drylake') && $('drylake').checked);
      const modeLabel = isDry ? 'Lac asséché' : (curWaterStyle === 'bathy' ? 'Bathymétrie' : curWaterStyle === 'natural' ? 'Naturel' : 'Hybride IGN');
      const diff = curNgf - REAL_NGF;
      const ngfStr = Math.abs(diff) < 0.02
        ? `${nf(curNgf, 2)} m NGF (réel)`
        : `${nf(curNgf, 2)} m NGF (${diff > 0 ? '+' : '−'}${nf(Math.abs(diff), 2)} m)`;
      const subtitle = `${modeLabel} · ${ngfStr} · Relief ×${exag} · ${fmtHour(+$('hour').value)}`;

      ctx.save();
      ctx.font = `300 ${Math.round(13 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      const titleW = ctx.measureText('Lac de Cazaux-Sanguinet 3D').width;
      ctx.font = `300 ${Math.round(11 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      const subW = ctx.measureText(subtitle).width;
      const rampW = Math.round(148 * s);
      const boxW = Math.round(Math.max(titleW, subW, rampW) + 28 * s);
      const boxH = Math.round(58 * s);
      const bx = pad, by = outCv.height - boxH - pad;

      ctx.fillStyle = 'rgba(10, 17, 27, 0.80)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = Math.max(1, s);
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, Math.round(11 * s));
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#eef5fc';
      ctx.font = `300 ${Math.round(13 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.fillText('Lac de Cazaux-Sanguinet 3D', bx + Math.round(14 * s), by + Math.round(9 * s));

      ctx.fillStyle = 'rgba(203, 219, 236, 0.88)';
      ctx.font = `300 ${Math.round(10.5 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      ctx.fillText(subtitle, bx + Math.round(14 * s), by + Math.round(26 * s));

      const activeStops = isDry ? DRY_LEGEND_STOPS : (curWaterStyle === 'natural' ? NATURAL_LEGEND_STOPS : DEPTH_STOPS);
      const rx0 = bx + Math.round(14 * s), ry0 = by + Math.round(43 * s), rh = Math.round(5 * s);
      const grad = ctx.createLinearGradient(rx0, 0, rx0 + rampW, 0);
      for (const [d, c] of activeStops) grad.addColorStop(Math.min(1, Math.max(0, d / DMAX)), c);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(rx0, ry0, rampW, rh, rh * 0.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(203, 219, 236, 0.82)';
      ctx.font = `300 ${Math.round(9.5 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText('0 → 22 m', rx0 + rampW + Math.round(7 * s), ry0 + rh * 0.5);

      // Cartouche d'attribution des sources en bas à droite
      const srcTxt = '© IGN (LiDAR HD · BD ORTHO) · OpenStreetMap · i-Boating · CRESS';
      ctx.font = `300 ${Math.round(10 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      const sw = Math.round(ctx.measureText(srcTxt).width + 20 * s);
      const sh = Math.round(24 * s);
      const sx = outCv.width - sw - pad, sy = outCv.height - sh - pad;
      if (sx > bx + boxW + Math.round(12 * s)) {
        ctx.fillStyle = 'rgba(10, 17, 27, 0.72)';
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, Math.round(9 * s));
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(203, 219, 236, 0.85)';
        ctx.fillText(srcTxt, sx + Math.round(10 * s), sy + sh * 0.5);
      }
      ctx.restore();
    }

    outCv.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lac_cazaux_sanguinet_3d.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(ev.shiftKey ? 'Capture PNG brute enregistrée' : 'Capture PNG avec cartouche enregistrée');
    }, 'image/png');
  };
}

// ---------- parties facultatives : arrivent après la base (selon les choix du visiteur) et remplacent des textures
// d'1 pixel ou la grille de 10 m. Voir PARTS dans src/dataLoader.js.
const setOrtho = (tex, bmp, flag) => {
  const prev = tex.image;
  tex.image = bmp;
  tex.dispose();               // libère la texture GPU précédente avant d'envoyer la nouvelle photo
  if (prev && prev !== blankPx && typeof prev.close === 'function') prev.close(); // libère l'ancien ImageBitmap (preview)
  tex.needsUpdate = true;
  if (flag) photoFlags[flag].value = 1;   // la photo large remplace son aperçu : aucun drapeau à lever
};
const nextFrame = () => new Promise(r => requestAnimationFrame(r));
const waitTransitionIdle = async () => {
  await waitUnpaused();
  while (
    tweens.active || camFlight.active || Boolean(ngfAnim) || Boolean(dryAnim)
    || isDragging || performance.now() - lastCamMoveT < 850
  ) {
    await nextFrame();
    await waitUnpaused();
  }
};
let orthoQueue = Promise.resolve();
const queueOrthoUpload = (tex, bmp, flag) => {
  orthoQueue = orthoQueue.then(async () => {
    await waitTransitionIdle();
    await nextFrame();
    await waitTransitionIdle();
    setOrtho(tex, bmp, flag);
    await nextFrame();
  });
  return orthoQueue;
};
registerAppliers({
  decor: async () => {
    const [{ loadDecorModels }, { loadLandmarks }, { createLakeDecor }] = await Promise.all([
      import('./decorAssets.js'),
      import('./landmarks.js'),
      import('./lakeDecor.js'),
    ]);
    const [models, marine, landmarks] = await Promise.all([
      loadDecorModels(),
      fetchT('/data/marine.json', 'decor').then(r => r.json()).catch(() => null),   // pontons et balisage OSM
      loadLandmarks().catch(() => ({})),                                              // monuments texturés (église, poste de secours)
    ]);
    await waitTransitionIdle();
    await nextFrame();
    const dec = createLakeDecor(scene, {
      models, landmarks, toXZ, sampleSdfAt, sampleGroundYAt, sampleSurfaceYAt, sampleRawDepthAt, getWaterY,
      roads: roadsCyclewaysData, buildings: buildingsData, marine,
    });
    lakeDecorDone = true;
    releaseDeferredGeoData();
    dec.setVisible(false);
    await waitTransitionIdle();
    await nextFrame();
    dec.upgradePirogues();
    dec.upgradeReeds();                         // roselières de Caton et Beau Rivage
    await renderer.compileAsync(dec.root, cam, scene).catch(() => {});
    await waitTransitionIdle();
    await nextFrame();
    lakeDecor = dec;
    lakeDecor.setVisible(!isLakeOnly() && (!$('decor') || $('decor').checked));
    await nextFrame();
    await waitTransitionIdle();
    renderer.shadowMap.needsUpdate = true;
  },
  sang: async () => {
    const [sg, pt] = await Promise.all([loadOrthoBitmap('ortho_sanguinet', 'sang'), loadOrthoBitmap('ortho_ports', 'sang')]);
    await queueOrthoUpload(orthoSangTex, sg, 'uHasSang');
    await queueOrthoUpload(orthoPortsTex, pt, 'uHasPorts');
  },
  photo: async () => {
    const [wideHd, fineHd] = await Promise.all([
      loadOrthoBitmap('ortho_wide', 'photo'),
      loadOrthoBitmap('ortho', 'photo'),
    ]);
    await queueOrthoUpload(orthoWideTex, wideHd, null);
    await queueOrthoUpload(orthoTex, fineHd, 'uHasOrtho');
  },
  nord: async () => queueOrthoUpload(orthoNorthTex, await loadOrthoBitmap('ortho_north', 'nord'), 'uHasNorth'),
  sud: async () => queueOrthoUpload(orthoSouthTex, await loadOrthoBitmap('ortho_south', 'sud'), 'uHasSouth'),
  detail: async () => {
    const [m5, rb, sb] = await Promise.all([
      fetchT('/data/lake_5m.json', 'detail').then(r => r.json()),
      fetchT('/data/depth_5m_u16.bin', 'detail').then(r => r.arrayBuffer()),
      fetchT('/data/sdf_5m_i16.bin', 'detail').then(r => r.arrayBuffer()),
    ]);
    const g = { raw: new Uint16Array(rb), sdf: new Int16Array(sb), nx: m5.nx, nz: m5.nz, cell: m5.cell, scale: m5.scale };
    await waitTransitionIdle();
    const img = await gridImageAsync(g);
    await waitTransitionIdle();
    await nextFrame();
    dataTex.image = img;
    dataTex.dispose();
    dataTex.needsUpdate = true;
    uNVec.set(g.nx, g.nz);
    uCellU.value = g.cell;
    G5 = g;
  },
});

const FIRST_TOUR_KEY = 'lac-sanguinet:first-tour-v10';
const loadEl = $('load');
const enterLake = (wireState = null, profileId = 'touriste') => {
  performance.mark('lac-interactif');
  entered = true;
  lastT = performance.now();
  loadEl.classList.add('done');
  profileCtrl.apply(profileId, { openProjectCard: false });
  photoLand(92);
  if (hasSharedCam || REDUCED_MOTION) {
    renderer.shadowMap.needsUpdate = true;
    document.body.classList.remove('intro');
    updateViewShiftWant();
    if (profileId === 'projet') profileCtrl.openProjectCard();
    loadEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: 'ease', fill: 'forwards' }).onfinish = () => loadEl.remove();
    for (const [id, delay, dy] of REVEAL) {
      const el = $(id);
      if (el) el.animate(
        [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 700, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' });
    }
    return;
  }
  startIntro(wireState);
  renderer.render(scene, cam);
  loadEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease', fill: 'forwards' }).onfinish = () => loadEl.remove();
};
// Section « Données » du panneau : les mêmes parties, pour compléter le lac après l'entrée
mountPartsList($('data-parts'));
mountSummary($('data-state'));
// Pastille HD remplacée par la console technique PowerShell (#ps-console)
// Préchauffage asynchrone des shaders (la shadowMap 4096² sera rendue à la fin de l'intro pour ne pas geler le chargement)
loadScreen.setStage('shaders', 'Compilation des shaders WebGL & initialisation GPU…', 0.92);
await yieldFrame();
await renderer.compileAsync(scene, cam).catch(() => {});
renderer.shadowMap.needsUpdate = false;
renderer.render(scene, cam);
// Ne pas mettre en pause avant baseReady() : les couches HD & Décors 3D préchargent réellement pendant l'écran #load
loadScreen.sceneReady(enterLake);
baseReady();
