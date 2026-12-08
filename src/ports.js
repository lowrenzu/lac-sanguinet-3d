import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement (design.md § Texte)
import * as THREE from 'three';
import { isCatonKioskBuilding, isReplacedBuilding, isCafeDuLacBuilding, isNauticalClubBuilding, isSanguinetCenterBuilding } from './buildingFilters.js';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { clampControlTargetBounds } from './sceneControlsRig.js';
import { createIGNBuildings, createSoundingCursor, createTransectTool } from './sceneObjects.js';













import { decoratePoi, selectPoiEl, POI_COLORS, poiKind } from './poiLabel.js';
import { createSmoothFlight, createClickPing } from './cameraFlight.js';
import { createAdaptiveQuality } from './quality.js';
import { calibrateSkyVisuals, createLandesMaquetteEnv } from './environment.js';
import { createHeightfieldPicker } from './maquettePerf.js';
import {
  disposeSubtree, createViewShift, setupMaquetteTopBar,
  createPoiProjector, createInteractiveProfileChart, fillArcheoCard,
  syncLegendPalette, createIdleThrottle, mountMaquetteQuickActions,
  bindMaquetteAccessibility, observeInertPanel,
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

import './uiRefresh.css';
import './buttonSystem.css';
requestAnimationFrame(() => import('./uiTest.js'));
import './rangeFill.js';

// ---------- Tracked asset loader
const { wireLoad, loadBar, fetchT, loadOrtho } = createMaquetteLoader({
  label: 'Chargement des maquettes des ports…',
  focusBox: document.body.dataset.scope === 'sanguinet'
    ? { cx: 3820, cz: -760, len: 2880, wid: 1880, theta: 0 }
    : { cx: 4960, cz: -720, len: 680, wid: 420, theta: 0 },
});

// Page « Baie de Sanguinet » (sanguinet.html) : la baie entière en un bloc + ses 3 ports, rien d'autre
const SANG_ONLY = document.body.dataset.scope === 'sanguinet';
const PORT_ORTHO_KEY = {
  beaurivage: 'ortho_ports',
  estey: 'ortho_ports',
  pavillon: 'ortho_sanguinet',
  cazaux: 'ortho_north',
  navarrosse: 'ortho_south',
  ispe: 'ortho_south',
};
const PORT_USE_ZONE = { baie: true, beaurivage: true, pavillon: true, estey: true };
const urlPortInit = new URLSearchParams(location.search || (window.top && window.top.__lacQuery) || '').get('port');
const INITIAL_PORT = SANG_ONLY ? 'baie' : (PORT_ORTHO_KEY[urlPortInit] ? urlPortInit : 'beaurivage');
const INITIAL_NEED_5M = !SANG_ONLY && !PORT_USE_ZONE[INITIAL_PORT];

const dummyOrthoTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat);
dummyOrthoTex.colorSpace = THREE.SRGBColorSpace;
dummyOrthoTex.needsUpdate = true;

const orthoCache = new Map();
const orthoLoadPromises = new Map();
let maxAniso = 4;
const ensureOrtho = name => {
  if (orthoCache.has(name)) return Promise.resolve(orthoCache.get(name));
  if (!orthoLoadPromises.has(name)) {
    orthoLoadPromises.set(
      name,
      loadOrtho(name).then(tex => {
        configureOrthoTextures([tex], maxAniso);
        orthoCache.set(name, tex);
        return tex;
      })
    );
  }
  return orthoLoadPromises.get(name);
};

const sangExtraPromise = SANG_ONLY
  ? Promise.all([
    fetchT('/data/caton_trees.json').then(r => r.json()).catch(() => []),
    fetchT('/data/sanguinet_forest_trees.json').then(r => r.json()).catch(() => []),
    fetchT('/data/sanguinet_parks.json').then(r => r.json()).catch(() => []),
  ])
  : Promise.resolve([[], [], []]);
// Décors 3D différés après la 1re image / hors mode bathymétrie (évite 93 GLB au boot)
let decorPromise = null;
const initOrthoNames = SANG_ONLY
  ? ['ortho_sanguinet', 'ortho_ports']
  : ['ortho_wide_preview', PORT_ORTHO_KEY[INITIAL_PORT]];
const orthoPromise = Promise.all(initOrthoNames.map(ensureOrtho));

const emptyMeta = { x0: -99999, z0: -99999, W: 10, D: 10 };
const [
  zoneMeta, zoneDepthBuf, zoneSdfBuf, zoneReliefBuf,
  lake5Meta, depth5Buf, sdf5Buf,
  lakeMeta, relief10Buf,
  buildingsAll, beaurivageTreesAll, sangPortsTreesAll, roadsCyclewaysData,
  wideMetaRaw, portsMeta, sangMeta, southMeta, northMeta, waterLevelData,
  { createBeaurivageScenery }, { createSanguinetPortsScenery }, { createRoadsAndCycleways },
  { createNauticalClubs }, { createSanguinetCenter }, { ARCHEO_SITES },
  sangOnlyMods, genericPortMods,
] = await Promise.all([
  fetchT('/data/zone.json').then(r => r.json()),
  fetchT('/data/zone_depth_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/zone_sdf_i16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/zone_relief_u16.bin').then(r => r.arrayBuffer()),
  INITIAL_NEED_5M ? fetchT('/data/lake_5m.json').then(r => r.json()) : Promise.resolve(null),
  INITIAL_NEED_5M ? fetchT('/data/depth_5m_u16.bin').then(r => r.arrayBuffer()) : Promise.resolve(null),
  INITIAL_NEED_5M ? fetchT('/data/sdf_5m_i16.bin').then(r => r.arrayBuffer()) : Promise.resolve(null),
  fetchT('/data/lake.json').then(r => r.json()),
  INITIAL_NEED_5M ? fetchT('/data/relief_u16.bin').then(r => r.arrayBuffer()) : Promise.resolve(null),
  fetchT('/data/buildings.json').then(r => r.json()),
  fetchT('/data/beaurivage_trees.json').then(r => r.json()).catch(() => []),
  fetchT('/data/sanguinet_ports_trees.json').then(r => r.json()).catch(() => []),
  fetchT('/data/roads_cycleways.json').then(r => r.json()).catch(() => ({ main: [], local: [], cycle: [] })),
  SANG_ONLY ? Promise.resolve(null) : fetchT('/data/ortho_wide.json').then(r => r.json()),
  fetchT('/data/ortho_ports.json').then(r => r.json()),
  fetchT('/data/ortho_sanguinet.json').then(r => r.json()),
  SANG_ONLY ? Promise.resolve(emptyMeta) : fetchT('/data/ortho_south.json').then(r => r.json()),
  SANG_ONLY ? Promise.resolve(emptyMeta) : fetchT('/data/ortho_north.json').then(r => r.json()),
  fetchT('/data/water_level.json').then(r => r.json()).catch(() => ({ ngf: 20.70, refNgf: 20.70 })),
  import('./beaurivageProps.js'),
  import('./sanguinetPortsProps.js'),
  import('./roadsLayer.js'),
  import('./nauticalClubs.js'),
  import('./sanguinetCenter.js'),
  import('./archaeology.js'),
  SANG_ONLY ? Promise.all([import('./catonProps.js'), import('./sanguinetForestLayer.js'), import('./stadiumStand.js'), import('./cafeDuLac.js')]) : Promise.resolve([{}, {}, {}, {}]),
  !SANG_ONLY ? Promise.all([import('ez-tree-core'), import('./ezTreeTextures.js'), import('./boatModels.js')]) : Promise.resolve([{}, {}, {}]),
]);
const wideMeta = SANG_ONLY ? sangMeta : wideMetaRaw;
const [{ createCatonScenery }, { createSanguinetForestAndParks }, { createStadiumStand }, { createCafeDuLac }] = sangOnlyMods;
const [{ Tree }, { getBarkTexture, getLeafTexture }, { createDetailedBoatFleet }] = genericPortMods;

await orthoPromise;
const orthoWideTex = SANG_ONLY ? orthoCache.get('ortho_sanguinet') : orthoCache.get('ortho_wide_preview');
const orthoPortsTex = orthoCache.get('ortho_ports') || dummyOrthoTex;
const orthoSangTex = orthoCache.get('ortho_sanguinet') || dummyOrthoTex;
const orthoSouthTex = orthoCache.get('ortho_south') || dummyOrthoTex;
const orthoNorthTex = orthoCache.get('ortho_north') || dummyOrthoTex;
const [catonTreesAll, sangForestAll, sangParksAll] = await sangExtraPromise;

// ---------- Formatting & preferences
const nf = (v, digits = 1) => v.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const CAN_HOVER = matchMedia('(hover: hover)').matches;
const IDLE_READ = CAN_HOVER ? 'Survolez la maquette' : 'Touchez la maquette';
const REDUCED_MOTION = new URLSearchParams(location.search).get('reduced') === '1';
document.getElementById('read-txt').textContent = IDLE_READ;

// ---------- Data grids
const zDepth = new Uint16Array(zoneDepthBuf);
const zSdf = new Int16Array(zoneSdfBuf);
const zRelief = new Uint16Array(zoneReliefBuf);
const { nx: znx, nz: znz, cell: zcell, xmin: zxmin, zmin: zzmin, scale: zscale } = zoneMeta;

let d5 = depth5Buf ? new Uint16Array(depth5Buf) : null;
let s5 = sdf5Buf ? new Int16Array(sdf5Buf) : null;
let nx5 = lake5Meta?.nx || 0, nz5 = lake5Meta?.nz || 0, cell5 = lake5Meta?.cell || 5;
let xmin5 = lake5Meta?.xmin || 0, zmin5 = lake5Meta?.zmin || 0, scale5 = lake5Meta?.scale || 100;

let r10 = relief10Buf ? new Uint16Array(relief10Buf) : null;
const { nx: nx10, nz: nz10, cell: cell10, xmin: xmin10, zmin: zmin10 } = lakeMeta;

let fiveMeterPromise = null;
const ensureFiveMeterGrids = () => {
  if (d5 && s5 && r10) return Promise.resolve();
  if (!fiveMeterPromise) {
    fiveMeterPromise = Promise.all([
      fetchT('/data/lake_5m.json').then(r => r.json()),
      fetchT('/data/depth_5m_u16.bin').then(r => r.arrayBuffer()),
      fetchT('/data/sdf_5m_i16.bin').then(r => r.arrayBuffer()),
      fetchT('/data/relief_u16.bin').then(r => r.arrayBuffer()),
    ]).then(([l5m, db, sb, rb]) => {
      d5 = new Uint16Array(db);
      s5 = new Int16Array(sb);
      ({ nx: nx5, nz: nz5, cell: cell5, xmin: xmin5, zmin: zmin5, scale: scale5 } = l5m);
      r10 = new Uint16Array(rb);
    });
  }
  return fiveMeterPromise;
};

const REF_NGF = Number.isFinite(waterLevelData.refNgf) ? waterLevelData.refNgf : 20.70;
let curNgf = Number.isFinite(waterLevelData.ngf) ? waterLevelData.ngf : REF_NGF;
let waterDelta = curNgf - REF_NGF;

const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

const sampleGridBilin = (arr, nx, nz, cell, xmin, zmin, div, wx, wz) => {
  const fx = THREE.MathUtils.clamp((wx - xmin) / cell, 0, nx - 1.001);
  const fz = THREE.MathUtils.clamp((wz - zmin) / cell, 0, nz - 1.001);
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k00 = j0 * nx + i0, k10 = k00 + 1, k01 = k00 + nx, k11 = k01 + 1;
  return ((arr[k00] * (1 - u) + arr[k10] * u) * (1 - v) + (arr[k01] * (1 - u) + arr[k11] * u) * v) / div;
};

// ---------- 6 Port Maquette definitions
const PORTS = {
  baie: {
    name: 'Baie de Sanguinet',
    sub: 'Sanguinet · 2,9 × 1,9 km · 3 m LiDAR HD',
    cx: 3820, cz: -760, len: 2880, wid: 1880, useZone: true,
    homeOff: [-2770, 1750, 1660],
    harborPos: [2720, 86, -260], harborTgt: [2875, 2, -95],
    // paroi ouest : la vallée noyée de la Gourgue (≈ 11 m) en coupe
    wallView: { pos: [2060, 48, -1530], tgt: [2430, -22, -1320] },
    pois: [
      { label: "Port de l'Estey", x: 2875, z: -105, yOff: 16 },
      { label: 'Halte du Pavillon', x: 4195, z: -670, yOff: 16 },
      { label: 'Port de Beaurivage', x: 4985, z: -765, yOff: 16 },
      { label: 'Plage de Caton', x: 4640, z: -1410, yOff: 14 },
      { label: 'Sanguinet', x: 4118, z: -67, yOff: 30 },
    ],
  },
  beaurivage: {
    name: 'Port de Beaurivage',
    sub: 'Sanguinet · 680 × 420 m · 3 m LiDAR HD',
    cx: 4960, cz: -720, len: 680, wid: 420, useZone: true,
    homeOff: [-310, 440, 620],
    harborPos: [4845, 78, -830], harborTgt: [4995, 2, -735],
    pois: [
      { label: 'Port de Beaurivage', x: 4985, z: -765, yOff: 12 },
      { label: 'Plage de Beau-Rivage', x: 4945, z: -805, yOff: 10 },
      { label: 'Rivière La Gourgue', x: 5065, z: -675, yOff: 10 },
      { label: 'Pont en bois', x: 5022, z: -699, yOff: 10 },
    ],
  },
  pavillon: {
    name: 'Halte du Pavillon',
    sub: 'Sanguinet · 680 × 420 m · 3 m LiDAR HD',
    cx: 4180, cz: -670, len: 680, wid: 420, useZone: true,
    homeOff: [-320, 460, 640],
    harborPos: [4060, 82, -820], harborTgt: [4195, 2, -670],
    pois: [
      { label: 'Halte du Pavillon', x: 4195, z: -670, yOff: 12 },
      { label: 'Jetée du Pavillon', x: 4185, z: -705, yOff: 10 },
      { label: 'Plage du Pavillon', x: 4260, z: -740, yOff: 10 },
    ],
  },
  estey: {
    name: "Port de l'Estey",
    sub: 'Sanguinet · 720 × 440 m · 3 m LiDAR HD',
    cx: 2860, cz: -110, len: 720, wid: 440, useZone: true,
    homeOff: [-340, 480, 660],
    harborPos: [2720, 86, -260], harborTgt: [2875, 2, -95],
    pois: [
      { label: "Port de l'Estey", x: 2875, z: -105, yOff: 14 },
      { label: '5 Pontons & Flotte', x: 2870, z: -135, yOff: 10 },
      { label: 'Digue & Passe', x: 2830, z: -175, yOff: 10 },
    ],
  },
  navarrosse: {
    name: 'Port de Navarrosse',
    sub: 'Biscarrosse · 800 × 500 m · 5 m HD',
    cx: -3300, cz: 5320, len: 800, wid: 500, useZone: false,
    homeOff: [340, 480, -640],
    harborPos: [-3140, 90, 5120], harborTgt: [-3300, 2, 5330],
    pois: [
      { label: 'Port de Navarrosse', x: -3300, z: 5340, yOff: 14 },
      { label: 'Bassin & Plage', x: -3240, z: 5230, yOff: 10 },
    ],
  },
  ispe: {
    name: "Port d'Ispe",
    sub: 'Biscarrosse · 800 × 500 m · 5 m HD',
    cx: -1140, cz: 3580, len: 800, wid: 500, useZone: false,
    homeOff: [-360, 480, -640],
    harborPos: [-1290, 90, 3410], harborTgt: [-1120, 2, 3600],
    pois: [
      { label: "Port d'Ispe", x: -1110, z: 3610, yOff: 14 },
      { label: 'Anse & Mouillage', x: -1200, z: 3520, yOff: 10 },
    ],
  },
  cazaux: {
    name: 'Port de Cazaux',
    sub: 'La Teste-de-Buch · 880 × 520 m · 5 m HD',
    cx: -1550, cz: -5150, len: 880, wid: 520, useZone: false,
    homeOff: [360, 500, 680],
    harborPos: [-1380, 95, -4960], harborTgt: [-1560, 2, -5170],
    pois: [
      { label: 'Port de Cazaux', x: -1560, z: -5170, yOff: 14 },
      { label: 'Plage & Digue Nord', x: -1650, z: -5080, yOff: 10 },
    ],
  },
};

if (SANG_ONLY) for (const k of ['navarrosse', 'ispe', 'cazaux']) delete PORTS[k];
else delete PORTS.baie;
// Sites archéologiques de la baie : simples repères (nom court de la fiche), dans la maquette de la baie
if (PORTS.baie) {
  const b = PORTS.baie;
  for (const site of ARCHEO_SITES) {
    if (Math.abs(site.x - b.cx) < b.len / 2 - 20 && Math.abs(site.z - b.cz) < b.wid / 2 - 20) {
      b.pois.push({ label: site.short, x: site.x, z: site.z, yOff: 6, archeo: true, site });
    }
  }
}
const urlPort = new URLSearchParams(location.search || (window.top && window.top.__lacQuery) || '').get('port');
let curPortKey = (urlPort && PORTS[urlPort]) ? urlPort : (SANG_ONLY ? 'baie' : 'beaurivage');
let curPort = PORTS[curPortKey];
let zoneNav = null;

const isInsideBlock = (wx, wz, margin = 0) =>
  Math.abs(wx - curPort.cx) <= curPort.len * 0.5 - margin &&
  Math.abs(wz - curPort.cz) <= curPort.wid * 0.5 - margin;

// Digue de Beau-Rivage (photos du 24/11/2026) : remblai en herbe aux berges franches, trop étroit pour la grille
// de 3 m. Dans un couloir autour de son axe, son emprise réelle (terre des données IGN) devient un dessus plat à
// +0,7 m, l'eau voisine garde au moins 0,6 m de fond : berges verticales, contour fidèle (bouts compris). Le couloir
// s'arrête avant la plage et le départ de la jetée.
const DIKES = [{ pts: [[4900, -793], [4969, -756], [4990, -746]], half: 12, top: 0.7 }];
const dikeDist = (x, z) => {
  let best = Infinity, dk = null;
  for (const d of DIKES) {
    for (let i = 0; i < d.pts.length - 1; i++) {
      const [ax, az] = d.pts[i], [bx, bz] = d.pts[i + 1];
      const ex = bx - ax, ez = bz - az;
      const t = Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0), 1);
      const dist = Math.hypot(x - ax - ex * t, z - az - ez * t);
      if (dist < best) { best = dist; dk = d; }
    }
  }
  return [best, dk];
};
const sampleRawDepthBase = (wx, wz) => (
  curPort.useZone
    ? sampleGridBilin(zDepth, znx, znz, zcell, zxmin, zzmin, zscale, wx, wz)
    : sampleGridBilin(d5, nx5, nz5, cell5, xmin5, zmin5, scale5, wx, wz)
);
const sampleSdfBase = (wx, wz) => (
  curPort.useZone
    ? sampleGridBilin(zSdf, znx, znz, zcell, zxmin, zzmin, 10, wx, wz)
    : sampleGridBilin(s5, nx5, nz5, cell5, xmin5, zmin5, 10, wx, wz)
);
const sampleReliefBase = (wx, wz) => (
  curPort.useZone
    ? sampleGridBilin(zRelief, znx, znz, zcell, zxmin, zzmin, 100, wx, wz)
    : sampleGridBilin(r10, nx10, nz10, cell10, xmin10, zmin10, 100, wx, wz)
);
const sampleRawDepthAt = (wx, wz) => {
  const [d, dk] = dikeDist(wx, wz);
  const r = sampleRawDepthBase(wx, wz);
  if (d >= dk.half) return r;
  return sampleSdfBase(wx, wz) < 0 ? 0 : Math.max(r, 0.6);
};
const sampleSdfAt = (wx, wz) => {
  const [d, dk] = dikeDist(wx, wz);
  const s = sampleSdfBase(wx, wz);
  if (d >= dk.half) return s;
  return s < 0 ? -9 : Math.max(s, 9);              // terre ferme ou eau franche : pas d'adoucissement du bord
};
const sampleReliefAt = (wx, wz) => {
  const [d, dk] = dikeDist(wx, wz);
  return d < dk.half && sampleSdfBase(wx, wz) < 0 ? dk.top : sampleReliefBase(wx, wz);
};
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

const studioBg = new THREE.Color('#0a131f');
const scene = new THREE.Scene();
scene.background = studioBg;
scene.fog = new THREE.FogExp2('#0a131f', 0.00014);
scene.environment = createLandesMaquetteEnv(renderer);
scene.environmentIntensity = 1.04;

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

const dynamicPortGroup = new THREE.Group();
dynamicPortGroup.name = 'ActivePortProps';
scene.add(dynamicPortGroup);

const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 2, 16000);
const ctl = new MapControls(cam, renderer.domElement);
window.__cam = cam; window.__ctl = ctl;   // inspection (comme main.js)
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
renderer.domElement.setAttribute(
  'aria-label',
  SANG_ONLY
    ? 'Maquette 3D de la Baie de Sanguinet — flèches pour déplacer la carte'
    : 'Maquettes 3D des ports — flèches pour déplacer la carte'
);
ctl.listenToKeyEvents(renderer.domElement);
const quality = createAdaptiveQuality({ renderer, camera: cam });
maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), quality.state.integrated ? 4 : 8);
for (const tex of orthoCache.values()) configureOrthoTextures([tex], maxAniso);
ctl.addEventListener('start', () => quality.setInteracting(true));
ctl.addEventListener('end', () => quality.setInteracting(false));

// Studio / solar lighting
const sunLight = new THREE.DirectionalLight('#fff5e4', 2.45);
sunLight.castShadow = true;
const smSize = quality.state.integrated ? 1024 : 2048;
sunLight.shadow.mapSize.set(smSize, smSize);
sunLight.shadow.camera.left = -560;
sunLight.shadow.camera.right = 560;
sunLight.shadow.camera.top = 380;
sunLight.shadow.camera.bottom = -380;
sunLight.shadow.camera.near = 200;
sunLight.shadow.camera.far = 3600;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.035;
scene.add(sunLight, sunLight.target);
const fillLight = new THREE.DirectionalLight('#7cb8e8', 0.68);
scene.add(fillLight);
const hemiLight = new THREE.HemisphereLight('#cde4f8', '#152230', 0.88);
scene.add(hemiLight);
const sunDir = new THREE.Vector3(0.45, 0.72, 0.52).normalize();

// ---------- Depth colour ramp
const { DMAX, DEPTH_STOPS, rampTex, depthToHex } = createDepthRamp();
configureOrthoTextures([...orthoCache.values()], maxAniso);

// ---------- Local per-block GPU DataTexture (512 x 336 SANG_ONLY / 256 x 160 RG HalfFloat: depth + sdf)
const DNU = SANG_ONLY ? 512 : 256, DNV = SANG_ONLY ? 336 : 160;
const localHalf = new Uint16Array(DNU * DNV * 2);
const localDataTex = new THREE.DataTexture(localHalf, DNU, DNV, THREE.RGFormat, THREE.HalfFloatType);
localDataTex.minFilter = localDataTex.magFilter = THREE.LinearFilter;

// ---------- Reusable High-Res Block Terrain Mesh (400 x 260 SANG_ONLY / 240 x 150 quads)
const NU = SANG_ONLY ? 400 : 240, NV = SANG_ONLY ? 260 : 150;
const vertCount = (NU + 1) * (NV + 1);
const tPos = new Float32Array(vertCount * 3);
const tRawD = new Float32Array(vertCount);
const tSdf = new Float32Array(vertCount);
const tRel = new Float32Array(vertCount);
const tIdx = new Uint32Array(NU * NV * 6);
{
  let p = 0;
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i, b = a + 1, c = a + (NU + 1), d = c + 1;
      tIdx[p++] = a; tIdx[p++] = c; tIdx[p++] = b;
      tIdx[p++] = b; tIdx[p++] = c; tIdx[p++] = d;
    }
  }
}
const terrainGeo = new THREE.BufferGeometry();
terrainGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
terrainGeo.setIndex(new THREE.BufferAttribute(tIdx, 1));

// State
let exag = +document.getElementById('exag').value;
let waterAlpha = +document.getElementById('water-alpha').value / 100;
let renderMode = 'bathy';
let reliefMode = 'smooth';
let showIso = true;
let showPois = true;
let showScenery = true;
let showBuildings = true;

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

// Terrain shader (exact Caton maquette quality + all 5 IGN HD orthos!)
const bedU = {
  uBlockData: { value: localDataTex },
  uBlockOrigin: { value: new THREE.Vector2() },
  uBlockSize: { value: new THREE.Vector2() },
  uBlockN: { value: new THREE.Vector2(DNU, DNV) },
  uRamp: { value: rampTex },
  uDMax: { value: DMAX },
  uExag: { value: exag },
  uWaterDelta: { value: waterDelta },
  uMode: { value: 0 },
  uDry: { value: 0 },
  uStepSize: { value: 0 },
  uIso: { value: 1 },
  uLand3D: { value: 0 },
  uSunDir: { value: sunDir.clone() },
  uOrthoWide: { value: orthoWideTex },
  uWideOrigin: { value: new THREE.Vector2(wideMeta.x0, wideMeta.z0) },
  uWideSize: { value: new THREE.Vector2(wideMeta.W, wideMeta.D) },
  uOrthoPorts: { value: orthoPortsTex },
  uPortsOrigin: { value: new THREE.Vector2(portsMeta.x0, portsMeta.z0) },
  uPortsSize: { value: new THREE.Vector2(portsMeta.W, portsMeta.D) },
  uOrthoSang: { value: orthoSangTex },
  uSangOrigin: { value: new THREE.Vector2(sangMeta.x0, sangMeta.z0) },
  uSangSize: { value: new THREE.Vector2(sangMeta.W, sangMeta.D) },
  uOrthoSouth: { value: orthoSouthTex },
  uSouthOrigin: { value: new THREE.Vector2(southMeta.x0, southMeta.z0) },
  uSouthSize: { value: new THREE.Vector2(southMeta.W, southMeta.D) },
  uOrthoNorth: { value: orthoNorthTex },
  uNorthOrigin: { value: new THREE.Vector2(northMeta.x0, northMeta.z0) },
  uNorthSize: { value: new THREE.Vector2(northMeta.W, northMeta.D) },
};

const terrainMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0.02 });
terrainMat.customProgramCacheKey = () => 'ports-terrain-v1';
terrainMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, bedU);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vW;
uniform sampler2D uBlockData, uRamp, uOrthoWide, uOrthoPorts, uOrthoSang, uOrthoSouth, uOrthoNorth;
uniform vec2 uBlockOrigin, uBlockSize, uBlockN, uWideOrigin, uWideSize, uPortsOrigin, uPortsSize, uSangOrigin, uSangSize, uSouthOrigin, uSouthSize, uNorthOrigin, uNorthSize;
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
  vec2 gz = (wxz - uBlockOrigin) / uBlockSize;
  vec2 uvz = (clamp(gz, 0.0, 1.0) * (uBlockN - 1.0) + 0.5) / uBlockN;
  return max(texture2D(uBlockData, uvz).r, 0.0);
}
// Pelouses relevées sur place (photos du 24/11/2026) trop étroites pour la grille de 3 m : digue de Beau-Rivage.
float distSeg(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  return length(p - a - ab * t);
}
float lawnMask(vec2 p) {
  float d = distSeg(p, vec2(4988.0, -736.0), vec2(4928.0, -781.0));
  return 1.0 - smoothstep(4.0, 4.7, d);
}
float isoline(float v, float period, float halfWidthPx) {
  float w = max(fwidth(v) / period, 1e-6);
  float distPx = abs(fract(v / period + 0.5) - 0.5) / w;
  return 1.0 - smoothstep(max(halfWidthPx - 0.5, 0.0), halfWidthPx + 0.5, distPx);
}`)
    .replace('#include <map_fragment>', `
vec2 gz = (vW.xz - uBlockOrigin) / uBlockSize;
vec2 uvz = (clamp(gz, 0.0, 1.0) * (uBlockN - 1.0) + 0.5) / uBlockN;
float sd = texture2D(uBlockData, uvz).g;
float rawDep = sampleDepthPx(vW.xz);
float dep = max(rawDep + uWaterDelta, 0.0);
float dispDep = dep;
if (uStepSize > 0.1) {
  dispDep = floor(dep / uStepSize) * uStepSize + 0.5 * uStepSize;
}

float hill = 1.0;
vec3 wcBathy = vec3(0.0), wcNat = vec3(0.0), wc = vec3(0.0);
if (sd > -1.8) {
  float st = 3.5;
  float dR = sampleDepthPx(vW.xz + vec2(st, 0.0));
  float dL = sampleDepthPx(vW.xz - vec2(st, 0.0));
  float dD = sampleDepthPx(vW.xz + vec2(0.0, st));
  float dU = sampleDepthPx(vW.xz - vec2(0.0, st));
  float shEx = max(uExag * 2.2, 12.0);
  vec3 bedN = normalize(vec3((dR - dL) * shEx / (2.0 * st), 1.0, (dD - dU) * shEx / (2.0 * st)));
  hill = mix(0.68, 1.22, clamp(dot(bedN, normalize(uSunDir)), 0.0, 1.0));

  wcBathy = texture2D(uRamp, vec2(clamp(dispDep / uDMax, 0.0, 1.0), 0.5)).rgb;
  // lac clair : sable vu sous l'eau près des plages, puis vert-bleu, puis bleu profond
  wcNat = mix(srgbL(vec3(0.66, 0.62, 0.48)), srgbL(vec3(0.30, 0.50, 0.48)), smoothstep(0.2, 1.4, dispDep));
  wcNat = mix(wcNat, srgbL(vec3(0.12, 0.30, 0.38)), smoothstep(1.2, 3.5, dispDep));
  wcNat = mix(wcNat, srgbL(vec3(0.04, 0.12, 0.22)), smoothstep(3.0, 8.0, dispDep));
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

// Highest-res IGN orthophoto stack with smooth 45 m edge feathering (conditional sampling saves 4× 4K fetches/px)
vec2 wg = (vW.xz - uWideOrigin) / uWideSize;
vec3 photo = texture2D(uOrthoWide, clamp(wg, 0.001, 0.999)).rgb;
vec2 sg = (vW.xz - uSangOrigin) / uSangSize;
float sangEdge = min(min(vW.x - uSangOrigin.x, uSangOrigin.x + uSangSize.x - vW.x), min(vW.z - uSangOrigin.y, uSangOrigin.y + uSangSize.y - vW.z));
float inS = step(0.0, sg.x) * step(sg.x, 1.0) * step(0.0, sg.y) * step(sg.y, 1.0) * smoothstep(0.0, 50.0, sangEdge);
if (inS > 0.0) photo = mix(photo, texture2D(uOrthoSang, clamp(sg, 0.001, 0.999), -0.5).rgb, inS);
vec2 sog = (vW.xz - uSouthOrigin) / uSouthSize;
float southEdge = min(min(vW.x - uSouthOrigin.x, uSouthOrigin.x + uSouthSize.x - vW.x), min(vW.z - uSouthOrigin.y, uSouthOrigin.y + uSouthSize.y - vW.z));
float inSo = step(0.0, sog.x) * step(sog.x, 1.0) * step(0.0, sog.y) * step(sog.y, 1.0) * smoothstep(0.0, 50.0, southEdge);
if (inSo > 0.0) photo = mix(photo, texture2D(uOrthoSouth, clamp(sog, 0.001, 0.999), -0.5).rgb, inSo);
vec2 ng = (vW.xz - uNorthOrigin) / uNorthSize;
float northEdge = min(min(vW.x - uNorthOrigin.x, uNorthOrigin.x + uNorthSize.x - vW.x), min(vW.z - uNorthOrigin.y, uNorthOrigin.y + uNorthSize.y - vW.z));
float inN = step(0.0, ng.x) * step(ng.x, 1.0) * step(0.0, ng.y) * step(ng.y, 1.0) * smoothstep(0.0, 50.0, northEdge);
if (inN > 0.0) photo = mix(photo, texture2D(uOrthoNorth, clamp(ng, 0.001, 0.999), -0.5).rgb, inN);
vec2 pg = (vW.xz - uPortsOrigin) / uPortsSize;
float portsEdge = min(min(vW.x - uPortsOrigin.x, uPortsOrigin.x + uPortsSize.x - vW.x), min(vW.z - uPortsOrigin.y, uPortsOrigin.y + uPortsSize.y - vW.z));
float inP = step(0.0, pg.x) * step(pg.x, 1.0) * step(0.0, pg.y) * step(pg.y, 1.0) * smoothstep(0.0, 45.0, portsEdge);
if (inP > 0.0) photo = mix(photo, texture2D(uOrthoPorts, clamp(pg, 0.001, 0.999), -0.6).rgb, inP);

// Procedural Landes beach sand & mossy pine-needle forest floor (exact Caton maquette look when Sol 3D is active)
float ld = max(-sd, 0.0);
float nMacro = vnoise(vW.xz * 0.045);
float nMid   = vnoise(vW.xz * 0.24);
float nFine  = vnoise(vW.xz * 1.45);
float nGrain = vnoise(vW.xz * 6.8);
float nMicro = hash21(floor(vW.xz * 18.0));

float beachW = 16.0 + (nMacro - 0.5) * 8.0;
float ripple = sin(sd * 2.2 + nMacro * 6.0 + nMid * 2.2) * 0.5 + 0.5;
float footprint = (nFine - 0.5) * 0.075 + (nGrain - 0.5) * 0.065 + (nMicro - 0.5) * 0.045;
float sandRelief = 0.96 + 0.045 * ripple + footprint;

// sable beige ocre (vue satellite et photos du 24/11/2026) : les teintes très claires sortaient blanches sous le soleil
vec3 wetSand  = srgbL(vec3(0.47, 0.40, 0.30)) * (0.94 + 0.12 * nFine);
vec3 paleSand = srgbL(vec3(0.74, 0.65, 0.50)) * sandRelief;
vec3 warmSand = srgbL(vec3(0.66, 0.55, 0.40)) * sandRelief;
vec3 sandCol  = mix(wetSand, paleSand, smoothstep(0.0, 2.4, ld));
sandCol = mix(sandCol, warmSand, smoothstep(8.0, 22.0, ld));
float camD = length(cameraPosition - vW);
float sparkle = step(0.985, nMicro) * (1.0 - smoothstep(35.0, 160.0, camD)) * smoothstep(2.5, 6.0, ld);
sandCol += vec3(0.18, 0.17, 0.14) * sparkle;

vec3 mossCol = mix(srgbL(vec3(0.22, 0.30, 0.17)), srgbL(vec3(0.35, 0.40, 0.24)), nMacro * 0.6 + nMid * 0.4);
vec3 needleCol = srgbL(vec3(0.36, 0.27, 0.18)) * (0.90 + 0.20 * nFine);
vec3 forestFloor = mix(mossCol, needleCol, smoothstep(0.45, 0.85, nMacro * 0.7 + nMid * 0.3) * 0.55);
forestFloor *= 0.92 + 0.16 * nGrain;

vec3 procLand = mix(sandCol, forestFloor, smoothstep(beachW * 0.55, beachW, ld));
// Always apply Caton-style golden sandy beach belt right along the shoreline, feathered cleanly into the IGN photo inland
float shoreSandBelt = 1.0 - smoothstep(beachW * 0.42, beachW * 0.95, ld);
// Comparaison avec Google Earth (Beaurivage) : la digue est en herbe, les rives boisées n'ont pas de plage.
float photoLum = dot(photo, vec3(0.299, 0.587, 0.114));
float sandLike = smoothstep(0.30, 0.46, photoLum) * (1.0 - smoothstep(-0.02, 0.01, photo.g - photo.r));   // herbe sèche exclue
shoreSandBelt *= sandLike;
// La photo IGN est déjà éclairée : sous le soleil de la maquette elle sortait surexposée (sol blanchi par rapport à
// Google Earth). On la ramène à un albédo plausible.
// un peu plus saturée : les pelouses et la digue sont vertes sur place (photos du 24/11/2026), pas blanchies
vec3 photoSat = max(mix(vec3(photoLum), photo, 1.35), vec3(0.0));
vec3 photoWithSand = mix(photoSat * 0.62 * (0.96 + 0.08 * nGrain), sandCol, shoreSandBelt * 0.94);
vec3 landCol = mix(photoWithSand, procLand, uLand3D);
float dikeZone = lawnMask(vW.xz);
float lawn = dikeZone * (1.0 - smoothstep(-0.6, 0.6, sd));   // emprise réelle de la digue
// herbe vert sombre un peu grisée (fin novembre), touffes, feuilles mortes et berges de terre nue
float tuft = vnoise(vW.xz * 3.2);
vec3 grassCol = mix(srgbL(vec3(0.17, 0.25, 0.11)), srgbL(vec3(0.26, 0.33, 0.15)), nMid * 0.6 + tuft * 0.4);
grassCol *= 0.86 + 0.26 * nGrain;
grassCol = mix(grassCol, srgbL(vec3(0.33, 0.27, 0.17)), smoothstep(0.6, 0.9, nFine) * 0.40);   // feuilles mortes
grassCol = mix(grassCol, srgbL(vec3(0.20, 0.30, 0.12)) * 0.8, smoothstep(0.65, 0.9, nMacro) * 0.5); // zones plus fraîches
grassCol = mix(grassCol, srgbL(vec3(0.30, 0.24, 0.16)), smoothstep(-5.0, -1.0, sd) * 0.85);   // berge de terre au bord
landCol = mix(landCol, grassCol, lawn);

float waterMask = smoothstep(-1.4, 1.4, sd) * (1.0 - lawn);
if (uWaterDelta < -0.05) waterMask *= smoothstep(0.0, 0.2, dep);
float foamLine = exp(-abs(sd) * 1.15) * (0.55 + 0.45 * nFine) * (1.0 - uDry) * 0.24 * (1.0 - lawn);
if (waterMask > 0.001 && uMode > 0.002 && uDry < 0.999) {
  vec3 photoB = texture2D(uOrthoWide, clamp(wg, 0.001, 0.999), 3.0).rgb;
  if (inS > 0.0) photoB = mix(photoB, texture2D(uOrthoSang, clamp(sg, 0.001, 0.999), 3.5).rgb, inS);
  if (inP > 0.0) photoB = mix(photoB, texture2D(uOrthoPorts, clamp(pg, 0.001, 0.999), 4.0).rgb, inP);
  float darkBed = 1.0 - smoothstep(0.10, 0.24, dot(photoB, vec3(0.299, 0.587, 0.114)));
  // Eau sombre (vase, herbiers) seulement dans le marais et le port de Beau-Rivage (Google Earth, photos du 24/11).
  // Ailleurs dans la baie, la photo floutée faisait des taches brun kaki en nuages : la couleur suit la profondeur.
  float brZone = smoothstep(0.0, 25.0, min(min(vW.x - 4870.0, 5080.0 - vW.x), min(vW.z + 840.0, -685.0 - vW.z)));
  darkBed = max(darkBed * brZone, dikeZone);   // au pied de la digue, la photo montre les bateaux, pas un fond de sable
  vec3 teaCol = mix(srgbL(vec3(0.09, 0.10, 0.10)), srgbL(vec3(0.03, 0.06, 0.10)), smoothstep(0.8, 4.0, dispDep));
  // Rendu « Naturel » des maquettes = rendu « Hybride » de la vue du lac (src/main.js) : la photo IGN colore l'eau,
  // 92 % sur les hauts-fonds, 28 % au large, sur la rampe de profondeur éclairée par le relief du fond. Comme dans la vue
  // du lac, pas de photo dans les ports modélisés (bateaux aplatis) : palette de profondeur, eau sombre à Beau-Rivage.
  #define PORT_BOX(lo, hi) smoothstep(0.0, 50.0, min(min(vW.x - (lo).x, (hi).x - vW.x), min(vW.z - (lo).y, (hi).y - vW.z)))
  float portB = max(PORT_BOX(vec2(2700.0, -225.0), vec2(3050.0, 55.0)),
                max(PORT_BOX(vec2(4895.0, -830.0), vec2(5065.0, -700.0)), PORT_BOX(vec2(4040.0, -840.0), vec2(4360.0, -500.0))));
  vec3 photoWater = pow(max(photo, vec3(0.0001)), vec3(0.92)) * 1.14 * mix(1.0, hill, 0.72);
  // même dosage que la vue du lac avec « Photo IGN (fond) » à 31 % (défaut) : × 0,31 / 0,65
  float photoMix = mix(0.92, 0.28, smoothstep(2.2, 6.5, dep)) * (0.31 / 0.65) * (1.0 - portB);
  vec3 natPort = mix(wcNat * hill, teaCol * hill, darkBed * 0.88);
  vec3 wcHyb = mix(mix(wcBathy * hill, photoWater, photoMix), natPort, portB);
  if (uIso > 0.005 && sd > 0.0 && dep > 0.15) {
    float isoSubN = isoline(dep, 0.5, 0.48) * 0.10;
    float iso1N = isoline(dep, 1.0, 0.75) * 0.20;
    wcHyb = mix(wcHyb, wcHyb * 0.72, clamp(max(isoSubN, iso1N), 0.0, 0.3) * uIso);   // lignes ton sur ton, comme le lac
  }
  // La maquette est plus éclairée que la vue du lac : légère compensation
  // ombre du bassin comme la vue du lac (plus sombre en profondeur) ; maquette plus éclairée : compensation
  wcHyb = max(mix(vec3(dot(wcHyb, vec3(0.299, 0.587, 0.114))), wcHyb, 1.4), vec3(0.0));   // saturation de la vue du lac
  wcHyb *= mix(1.0, 0.42, smoothstep(1.5, 12.0, dep)) * 0.46;
  wc = mix(wc, wcHyb, uMode * (1.0 - uDry));
}
vec3 finalCol = mix(landCol, wc, waterMask);diffuseColor.rgb = mix(finalCol, srgbL(vec3(0.92, 0.96, 0.98)), foamLine);
`);
};
const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
terrainMesh.receiveShadow = true;
scene.add(terrainMesh);

// ---------- Perimeter indices & geological cutaway skirt + cap + water volume
const PERIM = [[], [], [], []];
for (let i = 0; i <= NU; i++) PERIM[0].push(i);
for (let j = 0; j <= NV; j++) PERIM[1].push(j * (NU + 1) + NU);
for (let i = NU; i >= 0; i--) PERIM[2].push(NV * (NU + 1) + i);
for (let j = NV; j >= 0; j--) PERIM[3].push(j * (NU + 1));
const EDGE_NORMALS = [
  new THREE.Vector3(0, 0, -1),
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(-1, 0, 0),
];
const WNU = SANG_ONLY ? 320 : 140, WNV = SANG_ONLY ? 210 : 90;
const {
  skirtGeo, skirtPos, skirtTop, skirtSd, skirtU, skirtMat, skirtMesh,
  capGeo, capMesh,
  waterTopGeo, wtPos, wtDep, wtSdf, waterTopU, waterTopMat, waterTopMesh,
  waterWallGeo, wWallPos, waterWallU, waterWallMat, waterWallMesh,
  frameGeo, framePts, frameLines,
} = createMaquetteCutawayShell({
  scene, perim: PERIM, edgeNormals: EDGE_NORMALS,
  skirtBaseY: -42, capLen: 1, capWid: 1, capColor: '#0e1622',
  wnu: WNU, wnv: WNV, sunDir, waterAlpha, waterDelta, exag: 4, rampTex, dMax: DMAX,
  waterTopOpts: { hasNat: true },
});

// ---------- Coastal Pines + Boats + Buoys builder for Navarrosse, Ispe & Cazaux
function createGenericPortScenery(parentGroup, port, blockBuildings) {
  const root = new THREE.Group();
  parentGroup.add(root);

  let s = Math.abs(Math.round(port.cx * 13 + port.cz * 7)) + 101;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  const bldgPts = blockBuildings.map(b => [b[0] * 0.1, b[1] * 0.1]);
  const nearBldg = (x, z) => {
    for (let i = 0; i < bldgPts.length; i++) {
      const dx = x - bldgPts[i][0], dz = z - bldgPts[i][1];
      if (dx * dx + dz * dz < 16 * 16) return true;
    }
    return false;
  };

  // Seed realistic Landes maritime pines & coastal oaks strictly on land inside the block
  const trees = [];
  const x0 = port.cx - port.len * 0.5 + 14, x1 = port.cx + port.len * 0.5 - 14;
  const z0 = port.cz - port.wid * 0.5 + 14, z1 = port.cz + port.wid * 0.5 - 14;
  for (let i = 0; i < 620; i++) {
    const x = x0 + rnd() * (x1 - x0);
    const z = z0 + rnd() * (z1 - z0);
    const sd = sampleSdfAt(x, z);
    if (sd > -14) continue;
    if (nearBldg(x, z)) continue;
    // Cluster naturally with sinusoidal grove density
    const grove = Math.sin(x * 0.018) * Math.cos(z * 0.018) * 0.5 + 0.5;
    if (rnd() > 0.42 + grove * 0.48) continue;
    const h = 9 + rnd() * 14;
    trees.push({
      x, z, sd,
      rawD: sampleRawDepthAt(x, z),
      relM: sampleReliefAt(x, z),
      h, r: 2.2 + rnd() * 2.8,
      yaw: rnd() * Math.PI * 2,
      tone: rnd(),
    });
  }

  const pineTree = new Tree();
  pineTree.loadFromJson({
    seed: 44166,
    type: 'deciduous',
    bark: { type: 'pine', tint: 0xd8c3b2, flatShading: false, textured: true, textureScale: { x: 1, y: 2 } },
    branch: {
      levels: 1,
      angle: { 1: 68, 2: 48 },
      children: { 0: 5, 1: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.015 },
      gnarliness: { 0: 0.04, 1: 0.07 },
      length: { 0: 36, 1: 12 },
      radius: { 0: 1.15, 1: 0.56 },
      sections: { 0: 4, 1: 2 },
      segments: { 0: 5, 1: 3 },
      start: { 1: 0.62 },
      taper: { 0: 0.52, 1: 0.68 },
      twist: { 0: 0.04, 1: 0.05 },
    },
    leaves: { type: 'pine', billboard: 'double', angle: 28, count: 5, start: 0.12, size: 8.8, sizeVariance: 0.35, tint: 0x99b88a, alphaTest: 0.36 },
    trellis: { enabled: false },
  });
  const trunkGeo = pineTree.branchesMesh.geometry.clone();
  const crownGeo = pineTree.leavesMesh.geometry.clone();
  pineTree.branchesMesh.geometry.dispose();
  pineTree.leavesMesh.geometry.dispose();
  trunkGeo.computeBoundingBox();
  crownGeo.computeBoundingBox();
  const treeBb = trunkGeo.boundingBox.clone().union(crownGeo.boundingBox);
  const treeH = Math.max(0.01, treeBb.max.y - treeBb.min.y);
  const treeR = Math.max(Math.abs(treeBb.min.x), Math.abs(treeBb.max.x), Math.abs(treeBb.min.z), Math.abs(treeBb.max.z), 0.01);
  for (const g of [trunkGeo, crownGeo]) {
    const pAttr = g.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      pAttr.setXYZ(i, pAttr.getX(i) / treeR, (pAttr.getY(i) - treeBb.min.y) / treeH, pAttr.getZ(i) / treeR);
    }
    pAttr.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  const trunkMat = new THREE.MeshStandardMaterial({ map: getBarkTexture('pine', 'color', { x: 1, y: 2 }), color: '#d4b8a4', roughness: 0.94 });
  const crownMat = new THREE.MeshStandardMaterial({ map: getLeafTexture('pine'), alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.86 });

  import('./foliageTreeUpgrade.js').then(m => m.upgradeTreeSets({ pine: { trunkGeo, crownGeo, trunkMat, crownMat } })).catch(() => {});
  const tInst = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, trees.length));
  const cInst = new THREE.InstancedMesh(crownGeo, crownMat, Math.max(1, trees.length));
  const PINE_PALETTE = [
    new THREE.Color('#7a9984'),
    new THREE.Color('#8da67d'),
    new THREE.Color('#aab87a'),
    new THREE.Color('#c2c17b'),
  ];
  const tmpCol = new THREE.Color();
  for (let i = 0; i < trees.length; i++) {
    const f = trees[i].tone * (PINE_PALETTE.length - 1);
    const i0 = Math.floor(f), i1 = Math.min(PINE_PALETTE.length - 1, i0 + 1);
    tmpCol.copy(PINE_PALETTE[i0]).lerp(PINE_PALETTE[i1], f - i0).multiplyScalar(0.90 + ((i * 0.381966) % 1) * 0.18);
    cInst.setColorAt(i, tmpCol);
  }
  if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
  tInst.count = trees.length;
  cInst.count = trees.length;
  tInst.castShadow = false;
  cInst.castShadow = true;
  tInst.receiveShadow = cInst.receiveShadow = true;
  root.add(tInst, cInst);

  // Detailed 3D floating boats & channel buoys in sheltered harbor waters
  const buoyGeo = new THREE.SphereGeometry(0.65, 10, 8);
  const greenMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.4 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });

  const boatPlacements = [];
  for (let i = 0; i < 64; i++) {
    const x = x0 + 30 + rnd() * (x1 - x0 - 60);
    const z = z0 + 30 + rnd() * (z1 - z0 - 60);
    const sd = sampleSdfAt(x, z);
    const d = sampleRawDepthAt(x, z);
    if (sd < 12 || sd > 115 || d < 0.7) continue;
    boatPlacements.push({
      x, z, yaw: rnd() * Math.PI * 2,
      lenScale: 0.88 + rnd() * 0.24, widScale: 0.92 + rnd() * 0.14,
      phase: rnd() * Math.PI * 2, hasMast: boatPlacements.length % 4 === 1,
    });
    if (boatPlacements.length >= 18) break;
  }
  const boatFleet = createDetailedBoatFleet(root, boatPlacements);

  const buoys = [];
  for (let i = 0; i < 16; i++) {
    const x = x0 + 40 + rnd() * (x1 - x0 - 80);
    const z = z0 + 40 + rnd() * (z1 - z0 - 80);
    const sd = sampleSdfAt(x, z);
    if (sd < 35 || sd > 150) continue;
    const b = new THREE.Mesh(buoyGeo, i % 2 === 0 ? greenMat : redMat);
    b.position.set(x, 0, z);
    root.add(b);
    buoys.push({ mesh: b, x, z, phase: rnd() * Math.PI * 2 });
    if (buoys.length >= 6) break;
  }

  let curDryLocal = false;
  const dummy = new THREE.Object3D();
  const updateLayout = (isDry = false) => {
    curDryLocal = isDry;
    const wy = getWaterY();
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      const y = evalTerrainY(tr.sd, tr.rawD, tr.relM);
      dummy.position.set(tr.x, y - 0.35, tr.z);
      dummy.rotation.set(0, tr.yaw, 0);
      dummy.scale.set(tr.r * 1.12, tr.h, tr.r * 1.12);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
      cInst.setMatrixAt(i, dummy.matrix);
    }
    tInst.instanceMatrix.needsUpdate = true;
    cInst.instanceMatrix.needsUpdate = true;
    boatFleet.update(0, wy, isDry);
    for (const c of buoys) {
      c.mesh.visible = !isDry;
      c.mesh.position.y = wy + 0.18;
    }
  };
  const update = (elapsed, camPos) => {
    const wy = getWaterY();
    boatFleet.update(elapsed, wy, curDryLocal, camPos);
    for (const c of buoys) {
      if (!c.mesh.visible) continue;
      c.mesh.position.y = wy + 0.18 + Math.sin(elapsed * 1.6 + c.phase) * 0.05;
    }
  };
  const setVisible = v => { root.visible = v; };
  return { root, updateLayout, update, setVisible };
}

// ---------- Graduations de profondeur sur la paroi d'eau : « 1 m », « 2 m »… à l'endroit le plus profond du bord
const tickAnchor = { d: 0, x: 0, z: 0, nx: 0, nz: 0 };
const ticksEl = document.createElement('div');
ticksEl.id = 'depth-ticks';
ticksEl.setAttribute('aria-hidden', 'true');
document.body.appendChild(ticksEl);
let depthTicks = [];
const rebuildDepthTicks = () => {
  depthTicks = [];
  if (renderMode === 'dry' || waterAlpha <= 0.01 || tickAnchor.d < 1) {
    ticksEl.replaceChildren();
    return;
  }
  const step = tickAnchor.d > 12 ? 2 : 1;
  const nodes = [];
  for (let k = step; k <= tickAnchor.d; k += step) {
    const el = document.createElement('span');
    el.className = 'dtick';
    el.textContent = `${nf(k, 0)} m`;
    nodes.push(el);
    depthTicks.push({ el, k });
  }
  ticksEl.replaceChildren(...nodes);
};

// ---------- Sync active block geometry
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
  capMesh.scale.set(curPort.len, curPort.wid, 1);
  capMesh.position.set(curPort.cx, baseY, curPort.cz);
  waterTopMesh.position.y = wy;

  const sAttr = skirtGeo.attributes.position;
  tickAnchor.d = 0;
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
      const dHere = tRawD[k] + waterDelta;
      if (tSdf[k] > 0 && dHere > tickAnchor.d) Object.assign(tickAnchor, { d: dHere, x: wx, z: wz, nx: EDGE_NORMALS[e].x, nz: EDGE_NORMALS[e].z });
      const isWet = tSdf[k] > -1.0 && ty < wy - 0.03;
      wAttr.setXYZ(topI, wx, isWet ? wy : ty, wz);
      wAttr.setXYZ(botI, wx, ty, wz);
    }
    vOff += ids.length * 2;
  }
  sAttr.needsUpdate = true; skirtGeo.computeBoundingSphere();
  skirtGeo.attributes.aTop.needsUpdate = true;
  skirtGeo.attributes.aSd.needsUpdate = true;
  skirtU.uBaseY.value = baseY;
  waterWallU.uWaterY.value = wy;
  waterWallU.uExag.value = exag;
  rebuildDepthTicks();
  wAttr.needsUpdate = true; waterWallGeo.computeBoundingSphere();

  const x0 = curPort.cx - curPort.len * 0.5, x1 = curPort.cx + curPort.len * 0.5;
  const z0 = curPort.cz - curPort.wid * 0.5, z1 = curPort.cz + curPort.wid * 0.5;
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

// ---------- Active Port dynamic layers & POI elements
const buildingTints = await fetchT('/data/building_tints.json').then(r => r.json()).catch(() => null);   // couleurs relevées du centre
let activeBuildings = null;
let activeScenery = null;
let activeClubs = null;
let activeCenter = null;
let activeRoads = null;
let activeDecor = null;
let decorData = null;                 // [modèles, marine] une fois chargés
let activePoiEls = [];
const poisEl = document.getElementById('pois');
const cursor = createSoundingCursor(scene);
const transect = createTransectTool(scene, sampleDepthAt);

const bldgUniforms = {
  uExag: bedU.uExag,
  uOrtho: { value: orthoWideTex },
  uOrthoWide: { value: orthoWideTex },
  uOrthoSanguinet: { value: orthoPortsTex !== dummyOrthoTex ? orthoPortsTex : orthoSangTex },
  uOrthoSouth: { value: orthoSouthTex },
  uOrthoNorth: { value: orthoNorthTex },
  uOrigin: bedU.uWideOrigin,
  uSize: bedU.uWideSize,
  uSangOrigin: orthoPortsTex !== dummyOrthoTex ? bedU.uPortsOrigin : bedU.uSangOrigin,
  uSangSize: orthoPortsTex !== dummyOrthoTex ? bedU.uPortsSize : bedU.uSangSize,
  uSouthOrigin: bedU.uSouthOrigin,
  uSouthSize: bedU.uSouthSize,
  uNorthOrigin: bedU.uNorthOrigin,
  uNorthSize: bedU.uNorthSize,
  uPhotoLand: { value: 1 },
  uSunDir: bedU.uSunDir,
  uBldgGain: { value: 0.66 },   // éclairage des maquettes plus fort que celui du lac : toits et crépis sinon délavés
};

const clickPing = createClickPing(scene);
const camFlight = createSmoothFlight({ camera: cam, controls: ctl, reducedMotion: REDUCED_MOTION });
const flyTo = (pos, target, dur = null) => {
  camFlight.flyTo(target, pos, dur != null ? dur * 1000 : null, { maxArc: 320 });
};

const getViewsForPort = p => ({
  home: {
    pos: new THREE.Vector3(p.cx + p.homeOff[0], p.homeOff[1], p.cz + p.homeOff[2]),
    target: new THREE.Vector3(p.cx - 30, -18, p.cz),
  },
  top: {
    pos: new THREE.Vector3(p.cx, Math.max(p.len, p.wid) * 1.45, p.cz + 60),
    target: new THREE.Vector3(p.cx, -10, p.cz),
  },
  wall: p.wallView ? {
    pos: new THREE.Vector3(...p.wallView.pos),
    target: new THREE.Vector3(...p.wallView.tgt),
  } : {
    pos: new THREE.Vector3(p.cx + p.homeOff[0] * 1.65, 130, p.cz + p.homeOff[2] * 0.72),
    target: new THREE.Vector3(p.cx, -26, p.cz),
  },
  harbor: {
    pos: new THREE.Vector3(...p.harborPos),
    target: new THREE.Vector3(...p.harborTgt),
  },
});

const clearDynamicPort = () => {
  activeBuildings?.dispose?.();
  activeScenery?.dispose?.();
  activeClubs?.dispose?.();
  activeCenter?.dispose?.();
  activeRoads?.dispose?.();
  activeDecor?.dispose?.();
  disposeSubtree(dynamicPortGroup);
  while (dynamicPortGroup.children.length > 0) {
    dynamicPortGroup.remove(dynamicPortGroup.children[0]);
  }
  activeBuildings = null;
  activeScenery = null;
  activeClubs = null;
  activeCenter = null;
  activeRoads = null;
  activeDecor = null;
  poisEl.replaceChildren();
  activePoiEls = [];
};

// Fiche archéologique pour la maquette Baie de Sanguinet (créée à la demande si absente du HTML)
const ensureArcheoCard = () => {
  let card = document.getElementById('archeo-card');
  if (card) return card;
  card = document.createElement('aside');
  card.id = 'archeo-card';
  card.setAttribute('aria-live', 'polite');
  card.innerHTML = `
    <div id="archeo-head">
      <div id="archeo-title"></div>
      <button type="button" id="archeo-close" title="Fermer" aria-label="Fermer la fiche">✕</button>
    </div>
    <div id="archeo-meta"></div>
    <div id="archeo-desc"></div>
    <ul id="archeo-evidence"></ul>
  `;
  document.body.appendChild(card);
  card.querySelector('#archeo-close').addEventListener('click', () => {
    card.classList.remove('open');
    card.inert = true;
  });
  observeInertPanel(card);
  return card;
};

const R_EARTH = 6378137.0;
const toXZ = (lat, lon) => [
  (lon - lakeMeta.lon0) * Math.PI / 180 * R_EARTH * Math.cos(THREE.MathUtils.degToRad(lakeMeta.lat0)),
  -(lat - lakeMeta.lat0) * Math.PI / 180 * R_EARTH,
];
const buildDecor = () => {
  if (!decorData || activeDecor) return;
  const [models, marine, { createLakeDecor }] = decorData;
  activeDecor = createLakeDecor(dynamicPortGroup, {
    models, toXZ, sampleSdfAt, sampleRawDepthAt, getWaterY, marine,
    sampleGroundYAt: (wx, wz) => evalTerrainY(sampleSdfAt(wx, wz), sampleRawDepthAt(wx, wz), sampleReliefAt(wx, wz)),
    roads: roadsCyclewaysData,
    buildings: buildingsAll,
    clip: (x, z) => isInsideBlock(x, z, 4),
    lifeMaxCamH: 260,
  });
  activeDecor.upgradeReeds();
  activeDecor.setVisible(showScenery);
  requestShadowUpdate();
};
const ensureDecorLoaded = () => {
  if (decorData) { buildDecor(); return Promise.resolve(decorData); }
  if (!decorPromise) {
    decorPromise = Promise.all([
      import('./decorAssets.js').then(m => m.loadDecorModels(url => fetch(url))).catch(() => ({})),
      fetch('/data/marine.json').then(r => r.json()).catch(() => null),
      import('./lakeDecor.js'),
    ]).then(d => { decorData = d; buildDecor(); return d; });
  }
  return decorPromise;
};

let profileChart = null;
const syncAll = () => {
  updateBlockGeometry();
  if (activeScenery && activeScenery.updateLayout) activeScenery.updateLayout(renderMode === 'dry');
  if (activeClubs) activeClubs.updateLayout();
  if (activeCenter) activeCenter.updateLayout();
  if (activeRoads) activeRoads.updateLayout();
  if (activeDecor) activeDecor.updateLayout();
  const refreshed = transect.refreshExag(exag, getWaterY());
  if (refreshed && profileChart) profileChart.render(refreshed);
  requestShadowUpdate();
};

const updateSun = hour => {
  const t = (hour - 6) / 14;
  const elev = Math.max(0.14, Math.sin(t * Math.PI) * 1.12);
  const az = THREE.MathUtils.lerp(1.48, -1.48, t);
  sunDir.set(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev)).normalize();
  sunLight.position.set(curPort.cx + sunDir.x * 1600, sunDir.y * 1600, curPort.cz + sunDir.z * 1600);
  sunLight.target.position.set(curPort.cx, 0, curPort.cz);
  {
    const big = curPort.len > 1000;
    const half = Math.max(curPort.len, curPort.wid) * 0.62;
    const sc = sunLight.shadow.camera;
    sc.left = big ? -half : -560; sc.right = big ? half : 560;
    sc.top = big ? half : 380; sc.bottom = big ? -half : -380;
    sc.far = big ? 1600 + half * 1.5 : 3600;
    sc.updateProjectionMatrix();
  }
  fillLight.position.set(curPort.cx - 800, 500, curPort.cz - 700);
  bedU.uSunDir.value.copy(sunDir);
  waterTopU.uSunDir.value.copy(sunDir);
  waterWallU.uSunDir.value.copy(sunDir);
  skyMesh.material.uniforms.sunPosition.value.copy(sunDir);
  requestShadowUpdate();
};

const syncOrthoBindings = (name, tex) => {
  if (name === 'ortho_ports') {
    bedU.uOrthoPorts.value = tex;
    bldgUniforms.uOrthoSanguinet.value = tex;
    bldgUniforms.uSangOrigin = bedU.uPortsOrigin;
    bldgUniforms.uSangSize = bedU.uPortsSize;
  } else if (name === 'ortho_sanguinet') {
    bedU.uOrthoSang.value = tex;
  } else if (name === 'ortho_south') {
    bedU.uOrthoSouth.value = tex;
    bldgUniforms.uOrthoSouth.value = tex;
  } else if (name === 'ortho_north') {
    bedU.uOrthoNorth.value = tex;
    bldgUniforms.uOrthoNorth.value = tex;
  }
};

let selectReqId = 0;
const selectPort = async (key, instant = false) => {
  if (!PORTS[key]) return;
  const reqId = ++selectReqId;
  if (!PORTS[key].useZone && (!d5 || !s5 || !r10)) {
    await ensureFiveMeterGrids();
    if (reqId !== selectReqId) return;
  }
  const orthoKey = PORT_ORTHO_KEY[key];
  if (orthoKey && !orthoCache.has(orthoKey)) {
    const tex = await ensureOrtho(orthoKey);
    if (reqId !== selectReqId) return;
    syncOrthoBindings(orthoKey, tex);
  }
  curPortKey = key;
  curPort = PORTS[key];

  // Update URL & header
  const u = new URL(location.href);
  u.searchParams.set('port', key);
  history.replaceState(null, '', u);
  document.getElementById('port-title').textContent = curPort.name;
  document.getElementById('port-sub').textContent = curPort.sub;
  document.querySelectorAll('#port-list .pbtn').forEach(b => b.classList.toggle('active', b.dataset.port === key));
  if (zoneNav) zoneNav.setActive(key);
  document.getElementById('archeo-card')?.classList.remove('open');

  // Re-sample local GPU DataTexture (256 x 160)
  const x0 = curPort.cx - curPort.len * 0.5, z0 = curPort.cz - curPort.wid * 0.5;
  bedU.uBlockOrigin.value.set(x0, z0);
  bedU.uBlockSize.value.set(curPort.len, curPort.wid);
  for (let j = 0; j < DNV; j++) {
    const wz = z0 + (j / (DNV - 1)) * curPort.wid;
    for (let i = 0; i < DNU; i++) {
      const wx = x0 + (i / (DNU - 1)) * curPort.len;
      const k = j * DNU + i;
      localHalf[2 * k] = THREE.DataUtils.toHalfFloat(sampleRawDepthAt(wx, wz));
      localHalf[2 * k + 1] = THREE.DataUtils.toHalfFloat(sampleSdfAt(wx, wz));
    }
  }
  localDataTex.needsUpdate = true;

  // Re-sample terrain & water vertices
  const posAttr = terrainGeo.attributes.position;
  for (let j = 0; j <= NV; j++) {
    const wz = curPort.cz + (j / NV - 0.5) * curPort.wid;
    for (let i = 0; i <= NU; i++) {
      const wx = curPort.cx + (i / NU - 0.5) * curPort.len;
      const k = j * (NU + 1) + i;
      tPos[k * 3] = wx; tPos[k * 3 + 2] = wz;
      tRawD[k] = sampleRawDepthAt(wx, wz);
      tSdf[k] = sampleSdfAt(wx, wz);
      tRel[k] = sampleReliefAt(wx, wz);
    }
  }
  posAttr.needsUpdate = true;

  const wPosAttr = waterTopGeo.attributes.position;
  const wDepAttr = waterTopGeo.attributes.aDepth;
  const wSdfAttr = waterTopGeo.attributes.aSdf;
  for (let j = 0; j <= WNV; j++) {
    const wz = curPort.cz + (j / WNV - 0.5) * curPort.wid;
    for (let i = 0; i <= WNU; i++) {
      const wx = curPort.cx + (i / WNU - 0.5) * curPort.len;
      const k = j * (WNU + 1) + i;
      wtPos[k * 3] = wx; wtPos[k * 3 + 2] = wz;
      wtDep[k] = sampleRawDepthAt(wx, wz);
      wtSdf[k] = sampleSdfAt(wx, wz);
    }
  }
  wPosAttr.needsUpdate = true;
  wDepAttr.needsUpdate = true;
  wSdfAttr.needsUpdate = true;

  // Rebuild dynamic 3D buildings & port scenery strictly inside block
  clearDynamicPort();
  const blockBuildings = buildingsAll.filter(b => isInsideBlock(b[0] * 0.1, b[1] * 0.1, 8));
  activeBuildings = createIGNBuildings(dynamicPortGroup, {
    tints: buildingTints,
    buildingsData: blockBuildings.filter(b => !isReplacedBuilding(b) && !isCatonKioskBuilding(b) && !isCafeDuLacBuilding(b) && !isNauticalClubBuilding(b) && !isSanguinetCenterBuilding(b)),
    getLandInfoAt: (wx, wz) => ({
      relM: sampleReliefAt(wx, wz) * smooth(0, 8, -sampleSdfAt(wx, wz)),
      edgeBlend: 1.0,
    }),
    uniforms: bldgUniforms,
    groundU: { uWideOrigin: bedU.uWideOrigin, uWideSize: bedU.uWideSize },
    groundY: 0,
  });
  activeBuildings.mesh.visible = showBuildings;
  const blockGroundY = (wx, wz) => evalTerrainY(sampleSdfAt(wx, wz), sampleRawDepthAt(wx, wz), sampleReliefAt(wx, wz));
  activeClubs = createNauticalClubs(dynamicPortGroup, { buildingsData: blockBuildings, sampleGroundYAt: blockGroundY });
  activeClubs.setVisible(showScenery);
  activeCenter = createSanguinetCenter(dynamicPortGroup, { buildingsData: blockBuildings, sampleGroundYAt: blockGroundY });
  activeCenter.setVisible(showScenery);

  ctl.maxDistance = Math.max(3500, curPort.len * 2.2);
  if (key === 'baie') {
    const inB = (x, z) => isInsideBlock(x, z, 8);
    const groundY = (wx, wz) => evalTerrainY(sampleSdfAt(wx, wz), sampleRawDepthAt(wx, wz), sampleReliefAt(wx, wz));
    const parts = [
      createBeaurivageScenery(dynamicPortGroup, {
        treesData: beaurivageTreesAll.filter(t => inB(t[0], t[1])),
        sampleDepthAt, sampleRawDepthAt, sampleReliefAt, sampleSdfAt, evalTerrainY, sampleGroundYAt: groundY, getWaterY,
      }),
      createSanguinetPortsScenery(dynamicPortGroup, {
        treesData: sangPortsTreesAll.filter(t => inB(t[0], t[1])),
        sampleDepthAt, sampleRawDepthAt, sampleReliefAt, sampleSdfAt, evalTerrainY, getWaterY,
        boundsFilter: (x, z) => isInsideBlock(x, z, 6),
      }),
      createCatonScenery(dynamicPortGroup, {
        bounds: { cx: 4640, cz: -1410, len: 960, wid: 480 },
        treesData: catonTreesAll.filter(t => inB(t[0], t[1])),
        sampleDepthAt, sampleRawDepthAt, sampleReliefAt, sampleSdfAt, evalTerrainY, getWaterY,
      }),
    ];
    const forest = createSanguinetForestAndParks(dynamicPortGroup, {
      treesData: sangForestAll.filter(t => inB(t[0], t[1])),
      parksData: sangParksAll.filter(pk => pk.pts.every(([x, z]) => inB(x, z)))
        .filter(pk => !(pk.kind === 'pitch' && pk.pts.some(([x, z]) => sampleSdfAt(x, z) > -15))),
      sampleGroundYAt: groundY,
    });
    const stand = createStadiumStand(dynamicPortGroup, { buildingsData: blockBuildings, sampleGroundYAt: groundY });
    const cafe = createCafeDuLac(dynamicPortGroup, { buildingsData: blockBuildings, sampleGroundYAt: groundY });
    activeScenery = {
      updateLayout: dry => { for (const sc of parts) sc.updateLayout(dry); forest.updateLayout(); stand.updateLayout(); cafe.updateLayout(); },
      update: (t, cp) => { for (const sc of parts) if (sc.update) sc.update(t, cp); },
      setVisible: v => { for (const sc of parts) sc.setVisible(v); forest.setVisible(v); stand.setVisible(v); cafe.setVisible(v); },
      dispose: () => { for (const sc of parts) sc.dispose?.(); forest.dispose?.(); stand.dispose?.(); cafe.dispose?.(); },
    };
  } else if (key === 'beaurivage') {
    const clippedTrees = beaurivageTreesAll.filter(t => isInsideBlock(t[0], t[1], 8));
    activeScenery = createBeaurivageScenery(dynamicPortGroup, {
      treesData: clippedTrees,
      sampleDepthAt, sampleRawDepthAt, sampleReliefAt, sampleSdfAt, evalTerrainY,
      sampleGroundYAt: (wx, wz) => evalTerrainY(sampleSdfAt(wx, wz), sampleRawDepthAt(wx, wz), sampleReliefAt(wx, wz)),
      getWaterY,
    });
  } else if (key === 'pavillon' || key === 'estey') {
    const clippedTrees = sangPortsTreesAll.filter(t => isInsideBlock(t[0], t[1], 8));
    activeScenery = createSanguinetPortsScenery(dynamicPortGroup, {
      treesData: clippedTrees,
      sampleDepthAt, sampleRawDepthAt, sampleReliefAt, sampleSdfAt, evalTerrainY, getWaterY,
      boundsFilter: (x, z) => isInsideBlock(x, z, 6),
    });
    // Hide any child group/mesh belonging to the other port outside this block
    const tmpBox = new THREE.Box3();
    const tmpCtr = new THREE.Vector3();
    activeScenery.root.updateMatrixWorld(true);
    for (const ch of activeScenery.root.children) {
      if (ch.isInstancedMesh) continue;
      tmpBox.setFromObject(ch);
      if (!tmpBox.isEmpty()) {
        tmpBox.getCenter(tmpCtr);
        if (!isInsideBlock(tmpCtr.x, tmpCtr.z, 2)) ch.visible = false;
      }
    }
  } else {
    activeScenery = createGenericPortScenery(dynamicPortGroup, curPort, blockBuildings);
  }
  if (activeScenery && activeScenery.setVisible) activeScenery.setVisible(showScenery);

  activeRoads = createRoadsAndCycleways(dynamicPortGroup, {
    data: roadsCyclewaysData,
    sampleGroundYAt: (wx, wz) => evalTerrainY(sampleSdfAt(wx, wz), sampleRawDepthAt(wx, wz), sampleReliefAt(wx, wz)),
    clipFilter: (x, z) => isInsideBlock(x, z, 8),
  });
  activeRoads.setVisible(showScenery);
  buildDecor();

  // Local POI pins
  activePoiEls = curPort.pois.map(item => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const k = item.archeo ? 'archeo' : poiKind(item.label);
    decoratePoi(btn, item.label, k);
    btn.addEventListener('click', () => {
      selectPoiEl(btn);
      if (item.site) fillArcheoCard(ensureArcheoCard(), item.site);
      const bedY = item.archeo ? -sampleRawDepthAt(item.x, item.z) * exag : 2;
      clickPing.trigger(item.x, bedY, item.z, POI_COLORS[k] || '#38bdf8');
      flyTo(new THREE.Vector3(item.x - 120, Math.max(95, bedY + 95), item.z + 150), new THREE.Vector3(item.x, bedY, item.z));
    });
    poisEl.appendChild(btn);
    return { ...item, el: btn };
  });

  updateSun(+document.getElementById('sun-hour').value);
  syncAll();

  const v = getViewsForPort(curPort).home;
  if (instant) {
    tweens.cancel('portRise');
    dynamicPortGroup.position.y = 0;
    dynamicPortGroup.scale.y = 1;
    camFlight.cancel();
    const prevDamp = ctl.enableDamping;
    ctl.enableDamping = false;
    cam.position.copy(v.pos); ctl.target.copy(v.target); ctl.update();
    ctl.enableDamping = prevDamp;
  } else {
    dynamicPortGroup.position.y = -3.2;
    dynamicPortGroup.scale.y = 0.90;
    let midShadowDone = false;
    tweens.to('portRise', 0, 1, 380, k => {
      dynamicPortGroup.position.y = -3.2 * (1 - k);
      dynamicPortGroup.scale.y = 0.90 + 0.10 * k;
      if (!midShadowDone && k >= 0.55) { midShadowDone = true; requestShadowUpdate(); }
      if (k >= 0.999) {
        dynamicPortGroup.position.y = 0;
        dynamicPortGroup.scale.y = 1;
        requestShadowUpdate();
      }
    }, 'out');
    flyTo(v.pos, v.target, 0.9);
  }
};

// ---------- UI Controls & Mobile / Desktop ergonomics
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
let hasSharedCam = false;
const scheduleZoneNav = () => {
  import('./zoneMapNav.js').then(({ mountZoneMapNav }) => {
    zoneNav = mountZoneMapNav({
      activeZone: curPortKey,
      onSelectZone: z => {
        if (z.portKey && PORTS[z.portKey]) {
          selectPort(z.portKey, false);
          return true;
        }
        return false;
      },
    });
  }).catch(() => {});
};
if ('requestIdleCallback' in window) requestIdleCallback(scheduleZoneNav, { timeout: 1500 });
else setTimeout(scheduleZoneNav, 900);
const uiEl = document.getElementById('ui');
const uiToggleBtn = document.getElementById('ui-toggle');
const viewShift = createViewShift(cam, uiEl, REDUCED_MOTION);
if (innerWidth < 640 && uiEl && uiToggleBtn) {
  uiEl.classList.add('collapsed');
  uiToggleBtn.textContent = '+';
  uiToggleBtn.setAttribute('aria-expanded', 'false');
  viewShift.updateWant();
}
uiToggleBtn.addEventListener('click', e => {
  const collapsed = uiEl.classList.toggle('collapsed');
  e.currentTarget.textContent = collapsed ? '+' : '−';
  e.currentTarget.setAttribute('aria-expanded', String(!collapsed));
  viewShift.updateWant();
});

document.querySelectorAll('#port-list .pbtn').forEach(btn => {
  btn.addEventListener('click', () => selectPort(btn.dataset.port, false));
});

cancelWaterSlice = () => tweens.cancel('wlevel');
const setRenderMode = (mode, instant = false) => {
  const prevMode = renderMode;
  document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  renderMode = mode;
  if (mode !== 'bathy' && !instant) ensureDecorLoaded();
  const toMode = renderMode === 'nat' ? 1 : 0;
  const toDry = renderMode === 'dry' ? 1 : 0;
  const toAlpha = renderMode === 'dry' ? 0 : waterAlpha;
  syncLegendPalette({ mode: renderMode, depthStops: DEPTH_STOPS, dMax: DMAX });
  if (instant || REDUCED_MOTION) {
    tweens.cancel('mode'); tweens.cancel('dry'); tweens.cancel('walpha'); tweens.cancel('wlevel');
    syncAll();
    bedU.uMode.value = toMode;
    waterTopU.uNat.value = toMode;
    bedU.uDry.value = toDry;
    waterTopU.uAlpha.value = toAlpha;
    waterWallU.uAlpha.value = toAlpha;
    const vis = renderMode !== 'dry' && waterAlpha > 0.01;
    waterTopMesh.visible = vis;
    waterWallMesh.visible = vis;
    return;
  }
  tweens.to('mode', bedU.uMode.value, toMode, 420, v => {
    bedU.uMode.value = v;
    waterTopU.uNat.value = v;
  }, 'inout');

  const enteringDry = renderMode === 'dry' && prevMode !== 'dry';
  const leavingDry = renderMode !== 'dry' && prevMode === 'dry';
  if (enteringDry || leavingDry) {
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
      const curD = startD + (endD - startD) * e;
      applyWaterSliceDelta(curD);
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
        if (activeScenery && activeScenery.updateLayout) activeScenery.updateLayout(renderMode === 'dry');
        if (activeDecor && activeDecor.updateLayout) activeDecor.updateLayout();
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
};
document.querySelectorAll('[data-mode]').forEach(btn => {
  btn.addEventListener('click', () => setRenderMode(btn.dataset.mode, false));
});

document.querySelectorAll('[data-relief]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-relief]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    reliefMode = btn.dataset.relief;
    bedU.uStepSize.value = reliefMode === 'steps05' ? 0.5 : (reliefMode === 'steps1' ? 1.0 : 0);
    syncAll();
  });
});

let portSyncRaf = 0, portSettleTimer = 0;
const schedulePortFastSync = () => {
  if (!portSyncRaf) {
    portSyncRaf = requestAnimationFrame(() => {
      portSyncRaf = 0;
      updateBlockGeometry();
      const refreshed = transect.refreshExag(exag, getWaterY());
      if (refreshed && profileChart) profileChart.render(refreshed);
    });
  }
  clearTimeout(portSettleTimer);
  portSettleTimer = setTimeout(() => {
    if (activeScenery && activeScenery.updateLayout) activeScenery.updateLayout(renderMode === 'dry');
    if (activeRoads) activeRoads.updateLayout();
    if (activeDecor) activeDecor.updateLayout();
    requestShadowUpdate();
  }, 80);
};

document.getElementById('exag').addEventListener('input', e => {
  exag = +e.target.value;
  document.getElementById('exag-val').textContent = `×${exag}`;
  schedulePortFastSync();
});

document.getElementById('water-alpha').addEventListener('input', e => {
  tweens.cancel('walpha');
  waterAlpha = +e.target.value / 100;
  document.getElementById('water-alpha-val').textContent = `${Math.round(waterAlpha * 100)} %`;
  waterTopU.uAlpha.value = waterAlpha;
  waterWallU.uAlpha.value = waterAlpha;
  waterTopMesh.visible = renderMode !== 'dry' && waterAlpha > 0.01;
  waterWallMesh.visible = renderMode !== 'dry' && waterAlpha > 0.01;
});

const ngfSlider = document.getElementById('ngf');
const ngfVal = document.getElementById('ngf-val');
const setNgf = (v, fast = false) => {
  curNgf = THREE.MathUtils.clamp(v, 17.0, 21.5);
  waterDelta = curNgf - REF_NGF;
  ngfSlider.value = curNgf.toFixed(2);
  const isRef = Math.abs(waterDelta) < 0.03;
  const sign = waterDelta > 0 ? '+' : '−';
  ngfVal.textContent = isRef ? `${nf(curNgf, 2)} m NGF · réel` : `${nf(curNgf, 2)} m NGF (${sign}${nf(Math.abs(waterDelta), 2)} m)`;
  ngfVal.classList.toggle('ngf-ref', isRef);
  ngfVal.classList.toggle('ngf-low', !isRef && waterDelta < 0);
  if (fast) schedulePortFastSync();
  else syncAll();
};
ngfSlider.addEventListener('input', e => { tweens.cancel('ngf'); setNgf(+e.target.value, true); });
document.getElementById('btn-ngf-real').addEventListener('click', () => {
  tweens.to('ngf', curNgf, REF_NGF, 850, (v, k) => setNgf(v, k < 1), 'inout');
});
document.getElementById('btn-ngf-low').addEventListener('click', () => {
  tweens.to('ngf', curNgf, REF_NGF - 1.5, 850, (v, k) => setNgf(v, k < 1), 'inout');
});

document.getElementById('sun-hour').addEventListener('input', e => {
  const h = +e.target.value;
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  document.getElementById('sun-val').textContent = `${hh} h ${String(mm).padStart(2, '0')}`;
  updateSun(h);
});

document.getElementById('tog-scenery').addEventListener('click', e => {
  showScenery = !showScenery;
  e.currentTarget.classList.toggle('active', showScenery);
  if (activeScenery && activeScenery.setVisible) activeScenery.setVisible(showScenery);
  if (activeClubs) activeClubs.setVisible(showScenery);
  if (activeCenter) activeCenter.setVisible(showScenery);
  if (activeRoads) activeRoads.setVisible(showScenery);
  if (activeDecor) activeDecor.setVisible(showScenery);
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
    scene.fog.density = 0.00008;
    hemiLight.color.set('#dceeff');
    hemiLight.groundColor.set('#5a543f');
    hemiLight.intensity = 1.04;
  } else {
    scene.background = studioBg;
    scene.fog.color.copy(studioBg);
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
  showBuildings = e.currentTarget.classList.toggle('active');
  if (activeBuildings) activeBuildings.mesh.visible = showBuildings;
  requestShadowUpdate();
});
document.getElementById('tog-pois').addEventListener('click', e => {
  showPois = e.currentTarget.classList.toggle('active');
  poisEl.style.display = showPois ? '' : 'none';
});

document.querySelectorAll('[data-view]').forEach(btn => {
  btn.addEventListener('click', () => {
    const v = getViewsForPort(curPort)[btn.dataset.view];
    if (v) flyTo(v.pos, v.target);
  });
});

document.getElementById('compass').addEventListener('click', () => {
  const dist = cam.position.distanceTo(ctl.target);
  const dy = cam.position.y - ctl.target.y;
  const horiz = Math.sqrt(Math.max(10, dist * dist - dy * dy));
  flyTo(new THREE.Vector3(ctl.target.x, ctl.target.y + dy, ctl.target.z + horiz), ctl.target.clone(), 0.55);
});

// ---------- Hover sounding probe (throttled once per frame, O(1) analytical heightfield picker) & Interactive Transect
const readTxt = document.getElementById('read-txt');
const probeDot = document.getElementById('probe-dot');
const probeTip = document.getElementById('probe-tip');
const btnMeasure = document.getElementById('btn-measure');
const profileBox = document.getElementById('profile-box');
const profileStats = document.getElementById('profile-stats');
const profileCv = document.getElementById('profile-canvas');

let measureMode = false;
profileChart = createInteractiveProfileChart({
  canvas: profileCv,
  statsEl: profileStats,
  sites: ARCHEO_SITES,
  onFrameProfile: prof => {
    const a = prof.samples[0], b = prof.samples[prof.samples.length - 1];
    const d = Math.max(prof.dist, 20);
    const nxP = -(b.z - a.z) / d, nzP = (b.x - a.x) / d;
    const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
    const stand = THREE.MathUtils.clamp(d * 0.92, 95, 2200);
    clickPing.trigger(mx, getWaterY(), mz, '#ffd166');
    flyTo(new THREE.Vector3(mx + nxP * stand, Math.max(65, d * 0.45), mz + nzP * stand), new THREE.Vector3(mx, -prof.avgD * exag * 0.3, mz));
  },
  onClickSample: s => {
    clickPing.trigger(s.x, getWaterY(), s.z, '#ffd166');
    camFlight.focusPoint(new THREE.Vector3(s.x, getWaterY() - s.depth * exag, s.z), { zoomFactor: 0.78, minDist: 45, maxDist: 1100, maxArc: 160 });
  },
  onHoverSample: s => {
    cursor.setPoint(s.x, s.z, Math.max(s.depth, 0.08), exag, getWaterY());
    readTxt.textContent = `Coupe à ${nf(s.dist, 0)} m · Profondeur ${nf(s.depth, 1)} m`;
    probeDot.style.background = depthToHex(s.depth);
  },
  onLeave: () => cursor.hide(),
});

const closeMeasure = () => {
  measureMode = false;
  btnMeasure.classList.remove('active');
  document.body.classList.remove('measure-mode');
  transect.clear();
  profileChart.clear();
  profileBox.classList.remove('on');
};

btnMeasure.addEventListener('click', () => {
  if (measureMode) { closeMeasure(); return; }
  measureMode = true;
  btnMeasure.classList.add('active');
  document.body.classList.add('measure-mode');
  profileStats.textContent = 'Cliquez un 1ᵉʳ point sur la maquette…';
  profileBox.classList.add('on');
});
document.getElementById('profile-close').addEventListener('click', closeMeasure);

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (measureMode || profileBox.classList.contains('on')) closeMeasure();
    document.getElementById('archeo-card')?.classList.remove('open');
  }
});

const pickAt = createHeightfieldPicker({
  camera: cam,
  domElement: renderer.domElement,
  getBounds: () => ({
    minX: curPort.cx - curPort.len * 0.5, maxX: curPort.cx + curPort.len * 0.5,
    minY: getBaseY(), maxY: 60 * landScale(exag) + 12,
    minZ: curPort.cz - curPort.wid * 0.5, maxZ: curPort.cz + curPort.wid * 0.5,
  }),
  isInside: (x, z) => isInsideBlock(x, z, 0),
  evalY: (x, z) => evalTerrainY(sampleSdfAt(x, z), sampleRawDepthAt(x, z), sampleReliefAt(x, z)),
});
const pickTerrain = e => pickAt(e.clientX, e.clientY);

let hoverEv = null, downPos = null, downTime = 0, isDragging = false;
renderer.domElement.addEventListener('pointerdown', e => {
  downPos = { x: e.clientX, y: e.clientY };
  downTime = performance.now();
  isDragging = true;
  probeTip.classList.remove('on');
});
addEventListener('pointerup', () => { isDragging = false; });
renderer.domElement.addEventListener('pointermove', e => { if (!isDragging) hoverEv = e; });
renderer.domElement.addEventListener('pointerleave', () => {
  hoverEv = null;
  cursor.hide();
  transect.clearPreview();
  probeTip.classList.remove('on');
});

renderer.domElement.addEventListener('pointerup', e => {
  if (!downPos || Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 4.5) return;
  const heldMs = performance.now() - downTime;
  const p = pickTerrain(e);
  if (!measureMode) {
    hoverEv = e;
    if (p && e.button === 0 && heldMs < 260) {
      selectPoiEl(null);
      const dep = sampleDepthAt(p.x, p.z);
      clickPing.trigger(p.x, dep > 0.04 ? getWaterY() : p.y, p.z, dep > 0.04 ? '#38bdf8' : '#f5b971');
      tmpV.set(p.x, p.y, p.z);
      camFlight.focusPoint(tmpV, {
        zoomFactor: 0.84,
        minDist: 45,
        maxDist: 1400,
        maxArc: 180,
      });
    }
    return;
  }
  if (!p) return;
  const res = transect.addPoint(p, exag, getWaterY());
  if (res.state === 'first') {
    profileStats.textContent = 'Cliquez le 2ᵉ point sur la maquette…';
    profileBox.classList.add('on');
  } else if (res.state === 'complete') {
    profileBox.classList.add('on');
    profileChart.render(res.profile);
  }
});

renderer.domElement.addEventListener('dblclick', e => {
  if (measureMode) return;
  const p = pickTerrain(e);
  if (!p) return;
  selectPoiEl(null);
  const dep = sampleDepthAt(p.x, p.z);
  clickPing.trigger(p.x, dep > 0.04 ? getWaterY() : p.y, p.z, '#38bdf8');
  tmpV.set(p.x, p.y, p.z);
  camFlight.focusPoint(tmpV, {
    zoomFactor: 0.48,
    minDist: 38,
    maxDist: 900,
    maxArc: 220,
  });
});

const stepHover = () => {
  if (!hoverEv) return;
  const e = hoverEv;
  hoverEv = null;
  const p = pickTerrain(e);
  if (!p) {
    cursor.hide();
    transect.clearPreview();
    readTxt.textContent = IDLE_READ;
    probeTip.classList.remove('on');
    return;
  }
  const dep = sampleDepthAt(p.x, p.z);
  const rel = sampleReliefAt(p.x, p.z);
  if (measureMode) {
    const prev = transect.previewPoint(p, exag, getWaterY());
    if (prev) profileStats.textContent = `Aperçu : ${nf(prev.dist, 0)} m · Profondeur ${nf(prev.dEnd, 1)} m (cliquez pour valider)`;
  }
  if (dep > 0.04) {
    cursor.setPoint(p.x, p.z, dep, exag, getWaterY());
    readTxt.textContent = `Profondeur ≈ ${nf(dep, 1)} m · Fond ${nf(curNgf - dep, 1)} m NGF`;
    probeDot.style.background = depthToHex(dep);
    probeTip.textContent = `${nf(dep, 1)} m`;
  } else {
    cursor.hide();
    readTxt.textContent = `Berge +${nf(rel, 1)} m · ${nf(REF_NGF + rel, 1)} m NGF`;
    probeDot.style.background = '#d8c39a';
    probeTip.textContent = `+${nf(rel, 1)} m`;
  }
  const flipX = e.clientX > innerWidth - 110;
  const tx = flipX ? e.clientX - 12 : e.clientX + 14;
  const ty = e.clientY - 28;
  probeTip.style.transform = flipX ? `translate3d(${tx}px, ${ty}px, 0) translateX(-100%)` : `translate3d(${tx}px, ${ty}px, 0)`;
  probeTip.classList.add('on');
};

// Static matrix optimization for fixed block meshes
for (const m of [terrainMesh, skirtMesh, waterWallMesh, frameLines]) {
  m.matrixAutoUpdate = false;
  m.updateMatrix();
}

// ---------- Initialize first port & animation loop
await selectPort(curPortKey, true);
if (SANG_ONLY) setRenderMode('nat', true);
{
  const qa = mountMaquetteQuickActions({
    renderer,
    scene,
    camera: cam,
    controls: ctl,
    getTitle: () => (SANG_ONLY ? 'Baie de Sanguinet 3D' : `${curPort?.name || 'Port'} 3D`),
    getSubtitle: () => {
      const modeLabel = renderMode === 'dry' ? 'Asséché' : renderMode === 'nat' ? 'Naturel' : 'Bathymétrie';
      return `${modeLabel} · ${nf(curNgf, 2)} m NGF · Relief ×${exag}`;
    },
    getFilename: () => (SANG_ONLY ? 'baie_sanguinet_3d.png' : `port_${curPortKey}_3d.png`),
    getLegendStops: () => (renderMode === 'dry' ? DRY_LEGEND_STOPS : renderMode === 'nat' ? NATURAL_LEGEND_STOPS : DEPTH_STOPS),
    dMax: DMAX,
  });
  if (qa?.hasSharedCam) hasSharedCam = true;
}
await renderer.compileAsync(scene, cam).catch(() => {});
const loadEl = document.getElementById('load');
wireLoad.accelerateExit();
if (loadBar) loadBar.style.transform = 'scaleX(1)';
loadEl.classList.add('done');
setTimeout(() => {
  wireLoad.dispose();
  loadEl.remove();
  if (SANG_ONLY || renderMode !== 'bathy') ensureDecorLoaded();
}, 500);
const homeV = getViewsForPort(curPort).home;
const arrival = hasSharedCam
  ? { step: () => false }
  : playMaquetteArrival({
    camera: cam,
    controls: ctl,
    homePos: homeV.pos,
    homeTarget: homeV.target,
    reducedMotion: REDUCED_MOTION,
  });

const compassNeedle = document.getElementById('compass-needle');
const tmpV = new THREE.Vector3();
let maquetteXR = { presenting: false, step() {} };
if ('xr' in navigator || new URLSearchParams(location.search).get('xr') === '1') {
  import('./webxrMode.js').then(({ setupMaquetteXR }) => {
    maquetteXR = setupMaquetteXR({
      renderer, scene, camera: cam, controls: ctl,
      getBounds: () => ({ cx: curPort.cx, cz: curPort.cz, span: Math.max(curPort.len, curPort.wid) }),
    });
  }).catch(() => {});
}
const decorCamPos = new THREE.Vector3();
const camWorldPos = new THREE.Vector3();
const projectPois = createPoiProjector();
const idleGate = createIdleThrottle({ idleAfterMs: 2200, sleepIntervalMs: 220 });
const idleLastPos = new THREE.Vector3(), idleLastQuat = new THREE.Quaternion();
const timer = new THREE.Timer();
timer.connect(document);

renderer.setAnimationLoop((now, frame) => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);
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
    clampControlTargetBounds(ctl, cam, {
      minX: curPort.cx - curPort.len * 0.8,
      maxX: curPort.cx + curPort.len * 0.8,
      minZ: curPort.cz - curPort.wid * 0.8,
      maxZ: curPort.cz + curPort.wid * 0.8,
    });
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
  if (activeScenery && activeScenery.update) activeScenery.update(elapsed, camWorldPos);
  if (activeRoads && activeRoads.updateLod) activeRoads.updateLod(camWorldPos);
  if (activeDecor) {
    decorCamPos.set(xrPresenting ? curPort.cx : ctl.target.x, camWorldPos.y, xrPresenting ? curPort.cz : ctl.target.z);
    activeDecor.update(decorCamPos, elapsed);
  }
  cursor.update(elapsed, cam);
  clickPing.update(cam);

  const azDeg = THREE.MathUtils.radToDeg(ctl.getAzimuthalAngle()).toFixed(1);
  if (azDeg !== compassNeedle._az) {
    compassNeedle.style.transform = `rotate(${azDeg}deg)`;
    compassNeedle._az = azDeg;
  }
  if (zoneNav) zoneNav.setCameraPose(camWorldPos, xrPresenting ? camWorldPos : ctl.target);

  if (depthTicks.length) {
    if (!ticksEl._hudT || now - ticksEl._hudT > 400) {
      ticksEl._hudT = now;
      ticksEl._huds = [];
      for (const id of ['ui', 'top-tools', 'zone-map-card', 'hud-bottom', 'profile-box', 'archeo-card']) {
        const el = document.getElementById(id);
        if (!el) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) ticksEl._huds.push(r);
      }
    }
    const huds = ticksEl._huds;
    const wy = getWaterY();
    const wallVis = waterTopU.uAlpha.value > 0.08;
    let lastY = -1e9;
    for (const t of depthTicks) {
      let vis = wallVis;
      let sx = 0, sy = 0;
      if (vis) {
        tmpV.set(tickAnchor.x + tickAnchor.nx * 3, wy - t.k * exag, tickAnchor.z + tickAnchor.nz * 3).project(cam);
        sx = (tmpV.x * 0.5 + 0.5) * innerWidth;
        sy = (-tmpV.y * 0.5 + 0.5) * innerHeight;
        vis = tmpV.z < 1 && sx - 36 >= 6 && sx <= innerWidth - 6 && sy >= 12 && sy <= innerHeight - 12
          && Math.abs(sy - lastY) >= 14;
        if (vis) {
          for (let i = 0; i < huds.length; i++) {
            const h = huds[i];
            if (sx + 2 > h.left - 4 && sx - 36 < h.right + 4 && sy + 8 > h.top - 4 && sy - 8 < h.bottom + 4) {
              vis = false;
              break;
            }
          }
        }
      }
      if (vis !== t._vis) { t.el.style.display = vis ? '' : 'none'; t._vis = vis; }
      if (vis) {
        lastY = sy;
        if (!t._anchored) { t.el.style.left = '0px'; t.el.style.top = '0px'; t._anchored = true; }
        const tr = `${sx.toFixed(1)}px ${sy.toFixed(1)}px`;
        if (tr !== t._tr) { t.el.style.translate = tr; t._tr = tr; }
      }
    }
  }
  if (showPois && !xrPresenting) {
    projectPois(
      activePoiEls, cam, tmpV, now,
      p => evalTerrainY(sampleSdfAt(p.x, p.z), sampleRawDepthAt(p.x, p.z), sampleReliefAt(p.x, p.z)) + p.yOff
    );
  }

  if (!xrPresenting) quality.frame(dtMs, now, Boolean(flying || arriving || tweening));
  renderer.render(scene, cam);
});

addEventListener('resize', () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  quality.resize();
});

addEventListener('pagehide', () => {
  renderer.setAnimationLoop(null);
  ctl.dispose();
  maquetteXR?.dispose?.();
});
