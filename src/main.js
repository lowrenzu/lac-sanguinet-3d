import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement (design.md § Texte)
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { createAdaptiveQuality } from './quality.js';
import { auditScenePerformance } from './perfMonitor.js';
import { initKTX2Loader, getKtx2Stats, loadTextureAdaptive } from './ktx2Loader.js';
import { createTiltShiftPost } from './tiltShiftPost.js';
import { createEnvironment, PRESETS } from './environment.js';
import { createTweenBank, installPageTransitions, initSlidingSegmentedControls } from './transitions.js';
import { createIGNBuildings, createSoundingCursor, createTransectTool } from './sceneObjects.js';
import { fetchT, baseReady, registerAppliers, setPaused as setLoaderPaused, waitUnpaused, getState, request as requestDataPart } from './dataLoader.js';
import { initLoadScreen, mountPartsList, mountSummary } from './loadingUi.js';
import { createPsConsole } from './psConsole.js';
import { createProfileController } from './lakeProfiles.js';
import { decoratePoi, selectPoiEl, POI_COLORS } from './poiLabel.js';
import { createSmoothFlight, createClickPing } from './cameraFlight.js';
import { createCameraRig } from './cameraRig.js';
import { clampControlTargetBounds, computeTerrainCameraFloorY, computeAdaptiveKeyPanSpeed } from './sceneControlsRig.js';
import { installDebugShaderErrorLogger } from './shaderUtils.js';
import { syncLegendPalette, createIdleThrottle, DRY_LEGEND_STOPS, NATURAL_LEGEND_STOPS } from './maquetteUi.js';
import { MAQUETTES_ACTIVES, zoneCameraView } from './maquettesConfig.js';
import { APP_SCOPE } from './appScope.js';
import { readLoadOptions, makeNullLayer } from './loadOptions.js';
// Cases cochées sur le portail (voir src/loadOptions.js) : seul ce qui est coché est téléchargé et construit
const OPT = readLoadOptions();
import { classifyRealHouseFootprint } from './houseClassify.js';
import { makeCollisionIndex, makeObstacleIndex } from './explorerPhysics.js';
import {
  buildSurroundGroundGeo, createGroundMaterial,
  createLakebedMaterial, createLakeWaterMaterial,
} from './lakeTerrainShaders.js';
import './uiRefresh.css';
import './modernLakeUi.css';
import './buttonSystem.css';
import './rangeFill.js';

const REVEAL = [
  ['ui', 20, 10], ['top-tools', 90, 10], ['zone-map-card', 140, 10],
  ['pois', 190, 0], ['bottom-bar', 240, 10], ['sonar-box', 290, 10],
];

// Chargement par parties (src/dataLoader.js, src/loadingUi.js) : la base du lac (≈ 12 Mo) s'affiche d'abord, le reste
// (profondeurs 5 m, photos haute définition) arrive selon les choix du visiteur.
const _fixedEdition = document.body.dataset.fixedEdition || null;
const _isConduireMod = document.documentElement.dataset.mod === 'conduire';
const _bootParams = new URLSearchParams(location.search);
const _bootSpace = _fixedEdition || _bootParams.get('v') || _bootParams.get('espace') || _bootParams.get('mode') || (_isConduireMod ? 'fun' : null);
const _bootDossierToken = _bootParams.get('dossier');
const _bootAutoPres = _bootParams.get('pres') === '1';
const _bootPackParam = _bootParams.get('pack');
const _bootVeh = _bootParams.get('veh');
const _bootRace = _bootParams.get('race') === '1';
const _bootAutoEnter = true;
const loadScreen = initLoadScreen({ initialProfile: _bootSpace, autoEnter: _bootAutoEnter, fixedEdition: _fixedEdition });
import('./uiTest.js').catch(() => {});

const _bootDomain0 = _bootParams.get('domaine');
const _needMetiers0 = _fixedEdition === 'metiers' || _bootSpace === 'metiers' || Boolean(_bootDossierToken) || Boolean(_bootDomain0);
const _needMvs0 = _isConduireMod || Boolean(_bootVeh);
const _preUiModPromise = _needMetiers0
  ? Promise.all([import('./hub/metiersTools.js'), import('./hub/hubPanel.js')])
  : _needMvs0
    ? import('./hub/multiVehicleSandbox.js')
    : import('./hub/editionsWorkspace.js');
const _preIntroPromise = (_fixedEdition === 'studio' || _fixedEdition === 'metiers' || _isConduireMod || Boolean(_bootVeh) || Boolean(_bootDossierToken) || Boolean(_bootPackParam) || _bootParams.has('cam'))
  ? null
  : import('./introSequence.js');
const _wantWebGPU = _bootParams.get('webgpu') !== '0';
const _tslEnginePromise = _wantWebGPU
  ? import('./tsl/lakeWebgpuEngine.js').catch(err => {
    console.warn('[WebGPU] repli WebGL2:', err);
    return null;
  })
  : Promise.resolve(null);

// Charge les modules de décors/outils en parallèle des données binaires sans alourdir la liste de preload HTML initiale
const sceneryModPromise = Promise.all([
  import('./buildingFilters.js'),
  import('./archaeology.js'),
  import('./catonProps.js'),
  import('./beaurivageProps.js'),
  import('./sanguinetPortsProps.js'),
  import('./surfaces.js'),
  import('./roadsLayer.js'),
  import('./sanguinetForestLayer.js'),
  import('./sanguinetGrass.js'),
  import('./shoreFoliage.js'),
  APP_SCOPE.birds
    ? import('./bayWildlife.js')
    : Promise.resolve({ createBayWildlife: () => ({ root: new THREE.Group(), update() {}, dispose() {} }) }),
  import('./adminBordersLayer.js'),
  import('./city/cityLayers.js'),
  import('./sonarProfile.js'),
]);
// Orthophotos IGN en WebP : décodage hors du fil principal (createImageBitmap). Seule la photo large fait partie
// de la base ; les autres remplacent des textures vides à leur arrivée (voir « parties facultatives » en bas).
// Appareils limités (GPU ≤ 4096 px ou ≤ 4 Go de RAM) : variantes *_4k.webp, 2 à 3× plus légères. Le calage passe
// par les emprises JSON (x0, z0, W, D), pas par les pixels : la taille de l'image peut changer sans décalage.
const ORTHO_4K = new Set(['ortho', 'ortho_wide', 'ortho_south', 'ortho_ports', 'ortho_north']);
const GPU_PROBE = (() => {
  const lowMem = (navigator.deviceMemory ?? 8) <= 4;
  try {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const gl = cv.getContext('webgl2') || cv.getContext('webgl');
    if (!gl) return { orthoLite: true, integrated: false };
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const integrated = /intel|iris|uhd|hd graphics|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic/.test(name)
      && !/nvidia|geforce|quadro|rtx|radeon rx|arc a\d/.test(name);
    return { orthoLite: max <= 4096 || lowMem, integrated };
  } catch {
    return { orthoLite: true, integrated: false };
  }
})();
const ORTHO_LITE = GPU_PROBE.orthoLite;
const IS_INTEGRATED_GPU = GPU_PROBE.integrated;
const orthoFile = name => (ORTHO_LITE && ORTHO_4K.has(name) ? name + '_4k' : name);
const loadOrthoBitmap = (name, part = 'base') => fetchT(`/data/${orthoFile(name)}.webp`, part)
  .then(r => r.blob())
  .then(b => createImageBitmap(new Blob([b], { type: 'image/webp' })));

let [meta, rawBuf, sdfBuf, reliefBuf, buildingsData, wideMeta, sangMeta, portsMeta, southMeta, northMeta, gourgueMeta, gourgueBuf, waterLevelData, catonTreesData, beaurivageTreesData, sanguinetPortsTreesData, roadsCyclewaysData, sanguinetForestTreesData, sanguinetParksData, adminBordersData, buildingTints, orthoWideBmp] = await Promise.all([
  fetchT('/data/lake.json').then(r => r.json()),
  fetchT('/data/depth_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/sdf_i16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/relief_u16.bin').then(r => r.arrayBuffer()),
  OPT.batiments ? fetchT('/data/buildings.json').then(r => r.json()) : Promise.resolve([]),
  fetchT('/data/ortho_wide.json').then(r => r.json()),
  fetchT('/data/ortho_sanguinet.json').then(r => r.json()),
  fetchT('/data/ortho_ports.json').then(r => r.json()),
  fetchT('/data/ortho_south.json').then(r => r.json()),
  fetchT('/data/ortho_north.json').then(r => r.json()),
  fetchT('/data/zone.json').then(r => r.json()),
  fetchT('/data/zone_depth_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/water_level.json').then(r => r.json()).catch(() => ({ ngf: 20.70, refNgf: 20.70 })),
  OPT.arbres ? fetchT('/data/caton_trees.json').then(r => r.json()).catch(() => []) : Promise.resolve([]),
  OPT.arbres ? fetchT('/data/beaurivage_trees.json').then(r => r.json()).catch(() => []) : Promise.resolve([]),
  OPT.arbres ? fetchT('/data/sanguinet_ports_trees.json').then(r => r.json()).catch(() => []) : Promise.resolve([]),
  OPT.routes ? fetchT('/data/roads_cycleways.json').then(r => r.json()).catch(() => ({ main: [], local: [], cycle: [] })) : Promise.resolve({ main: [], local: [], cycle: [], foot: [] }),
  OPT.arbres ? fetchT('/data/sanguinet_forest_trees.json').then(r => r.json()).catch(() => []) : Promise.resolve([]),
  OPT.decors ? fetchT('/data/sanguinet_parks.json').then(r => r.json()).catch(() => []) : Promise.resolve([]),
  OPT.decors ? fetchT('/data/admin_borders.json').then(r => r.json()).catch(() => ({ dept: [], commune: [] })) : Promise.resolve({ dept: [], commune: [] }),
  OPT.batiments ? fetchT('/data/building_tints.json').then(r => r.json()).catch(() => null) : Promise.resolve(null),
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
const lakePanBounds = { minX: xmin - 1200, maxX: xmin + W + 1200, minZ: zmin - 1200, maxZ: zmin + D + 1200 };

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

// ---------- renderer / scene (WebGPU + TSL avec repli automatique WebGL2) ----------
let tslEngine = await _tslEnginePromise;
let renderer = null;
let isWebGPUBackend = false;
if (tslEngine) {
  try {
    const res = await tslEngine.createWebgpuRenderer({
      antialias: !IS_INTEGRATED_GPU,
      powerPreference: 'high-performance',
    });
    renderer = res.renderer;
    isWebGPUBackend = res.isWebGPU;
    globalThis.__LAKE_TSL__ = tslEngine;
  } catch (err) {
    console.warn('[WebGPU] échec init, repli WebGL2:', err);
    tslEngine = null;
    globalThis.__LAKE_TSL__ = null;
    renderer = null;
  }
} else {
  globalThis.__LAKE_TSL__ = null;
}
if (!renderer) {
  renderer = new THREE.WebGLRenderer({ antialias: !IS_INTEGRATED_GPU, powerPreference: 'high-performance' });
  installDebugShaderErrorLogger(renderer, _bootParams.get('debugShaders') === '1');
}
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_INTEGRATED_GPU ? 1.25 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = Boolean(tslEngine);
document.body.appendChild(renderer.domElement);
const _backendLabel = isWebGPUBackend ? 'WebGPU · TSL' : (tslEngine ? 'WebGL2 · TSL' : 'WebGL2');
const _srcEl = document.getElementById('src');
if (_srcEl && !/WebGPU|WebGL2/.test(_srcEl.textContent || '')) {
  const _srcLong = _srcEl.querySelector('.src-long');
  const _srcShort = _srcEl.querySelector('.src-short');
  if (_srcLong) _srcLong.textContent = `${_srcLong.textContent.trim()} · ${_backendLabel}`;
  if (_srcShort) _srcShort.textContent = `${_srcShort.textContent.trim()} · ${_backendLabel}`;
  if (!_srcLong && !_srcShort) _srcEl.textContent = `${_srcEl.textContent.trim()} · ${_backendLabel}`;
}
initKTX2Loader(renderer);
window.__ktx2Stats = getKtx2Stats;
const IS_MOBILE_VIEW = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 768px), (pointer: coarse)').matches;
const _postEnabledInit = _bootParams.get('post') !== '0';
const _tsParam = _bootParams.get('tiltshift');
const _bloomParam = _bootParams.get('bloom');
const _gtaoParam = _bootParams.get('gtao');
let _curTiltUi = !_postEnabledInit || _tsParam === '0'
  ? 0
  : (_tsParam && Number.isFinite(Number(_tsParam)) ? THREE.MathUtils.clamp(Number(_tsParam), 0, 1.5) : 1.0);
let _curBloomUi = !_postEnabledInit || _bloomParam === '0'
  ? 0
  : (_bloomParam && Number.isFinite(Number(_bloomParam)) ? THREE.MathUtils.clamp(Number(_bloomParam), 0, 1.5) : 1.0);
const _canGtaoGpu = !IS_INTEGRATED_GPU && !IS_MOBILE_VIEW && Boolean(renderer.isWebGPURenderer || renderer.capabilities?.isWebGL2);
let _curGtaoUi = !_postEnabledInit
  ? false
  : (_gtaoParam === '0' ? false : (_gtaoParam === '1' ? _canGtaoGpu : _canGtaoGpu));

const tiltShift = tslEngine
  ? { update() {}, render: (sc, cm) => renderer.render(sc, cm), setEnabled() {}, setIntensity() {}, dispose() {} }
  : createTiltShiftPost(renderer, {
    integrated: IS_INTEGRATED_GPU,
    enabled: _postEnabledInit && _curTiltUi > 0,
    intensity: _curTiltUi,
  });
window.__tiltShift = tiltShift;
let postComposer = null;
let postComposerPromise = null;
let tiltShiftDisposed = Boolean(tslEngine);

const renderMainFrame = () => {
  const activeCam = camRig.getActiveCamera();
  if (postComposer?.isReady()) {
    postComposer.render(scene, activeCam);
  } else if (!tiltShiftDisposed) {
    tiltShift.render(scene, activeCam);
  } else {
    renderer.render(scene, activeCam);
  }
};

let mountPostComposerOnce = () => {};
const _tsInput = document.getElementById('tiltshift');
if (_tsInput) {
  const _tsVal = document.getElementById('tsv');
  const initPct = Math.round(_curTiltUi * 100);
  _tsInput.value = String(initPct);
  if (_tsVal) _tsVal.textContent = `${initPct} %`;
  _tsInput.oninput = () => {
    const pct = +_tsInput.value;
    _curTiltUi = pct / 100;
    if (_tsVal) _tsVal.textContent = `${pct} %`;
    if (!tiltShiftDisposed) {
      tiltShift.setEnabled(pct > 0);
      tiltShift.setIntensity(_curTiltUi);
    }
    if (postComposer) {
      if (pct > 0) postComposer.setPostEnabled(true);
      postComposer.setTiltIntensity(_curTiltUi);
    } else if (pct > 0) {
      mountPostComposerOnce();
    }
    idleGate?.wake?.();
  };
}
const _bloomInput = document.getElementById('bloom');
if (_bloomInput) {
  const _bloomVal = document.getElementById('bloomv');
  const initBloomPct = Math.round(_curBloomUi * 100);
  _bloomInput.value = String(initBloomPct);
  if (_bloomVal) _bloomVal.textContent = `${initBloomPct} %`;
  _bloomInput.oninput = () => {
    const pct = +_bloomInput.value;
    _curBloomUi = pct / 100;
    if (_bloomVal) _bloomVal.textContent = `${pct} %`;
    if (postComposer) {
      if (pct > 0) postComposer.setPostEnabled(true);
      postComposer.setBloomIntensity(_curBloomUi);
    } else if (pct > 0) {
      mountPostComposerOnce();
    }
    idleGate?.wake?.();
  };
}
const _gtaoInput = document.getElementById('gtao');
if (_gtaoInput) {
  _gtaoInput.checked = _curGtaoUi;
  if (!_canGtaoGpu) {
    _gtaoInput.disabled = true;
    if (_gtaoInput.parentElement) {
      _gtaoInput.parentElement.title = 'GTAO désactivé automatiquement sur GPU intégré ou mobile pour préserver la fluidité';
    }
  }
  _gtaoInput.onchange = () => {
    _curGtaoUi = Boolean(_gtaoInput.checked) && _canGtaoGpu;
    if (postComposer) {
      if (_curGtaoUi) postComposer.setPostEnabled(true);
      postComposer.setGtaoEnabled(_curGtaoUi);
    } else if (_curGtaoUi) {
      mountPostComposerOnce();
    }
    idleGate?.wake?.();
  };
}
const maxAniso = Math.min(renderer.getMaxAnisotropy?.() ?? renderer.capabilities?.getMaxAnisotropy?.() ?? 8, 8);

const scene = new THREE.Scene();
scene.name = 'LacCazauxSanguinetScene';
// Light aerial perspective only: 0.000033 put a white veil over the map (+18 % luminance, −30 % saturation)
scene.fog = new THREE.FogExp2('#c6dae9', 0.00001);

const R_EARTH = 6378137.0;
const toXZ = (lat, lon) => [
  (lon - meta.lon0) * Math.PI / 180 * R_EARTH * Math.cos(THREE.MathUtils.degToRad(meta.lat0)),
  -(lat - meta.lat0) * Math.PI / 180 * R_EARTH,
];
const toLatLon = (x, z) => ({
  lat: meta.lat0 - (z * 180) / (Math.PI * R_EARTH),
  lon: meta.lon0 + (x * 180) / (Math.PI * R_EARTH * Math.cos(THREE.MathUtils.degToRad(meta.lat0))),
});

const cam = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 4, 260000);
// Vue large de la baie (Port de Beaurivage en bas à gauche, Plage de Caton à droite, canyon de la Gourgue vers l'Atlantique) :
// point de passage de l'intro pendant la crue, et vue « Baie » d'ensemble.
const HOME_WIDE = { pos: new THREE.Vector3(6480, 1180, -960), target: new THREE.Vector3(3820, 0, -1060) };
// Vue d'accueil par défaut (fin de l'intro, bouton Accueil) : au ras du Port de Beaurivage, au coucher du soleil,
// le ponton et ses bateaux filant vers la baie, la plage à droite (validée par l'utilisateur le 06/12).
const HOME = { pos: new THREE.Vector3(5041, 41, -668), target: new THREE.Vector3(4960, 0, -860) };
const HOME_HOUR = 19.6;
// Portrait screens (phones, tablets upright): look from the east, steeper, so the lake's long
// east–west axis runs up the screen — bay in the foreground, Atlantic dunes at the top.
if (innerWidth / Math.max(innerHeight, 1) < 0.9) {
  HOME_WIDE.pos.set(7400, 9800, -200);
  HOME_WIDE.target.set(-900, 0, -1100);
  HOME.pos.y += 22;   // un peu plus haut en portrait pour garder le ponton et la plage dans le cadre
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
  minZoom: 0.08, maxZoom: 8,
});
// Arrow keys pan the map only when the 3D view has focus (click or Tab), so panel sliders keep their keys.
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Vue 3D du lac — flèches pour déplacer la carte');
ctl.listenToKeyEvents(renderer.domElement);
ctl.target.copy(HOME.target);
ctl.update();
window.__ctl = ctl;

const lensBtns = [...document.querySelectorAll('#cam-lenses .pill')];
const syncLensBtns = id => {
  for (const b of lensBtns) b.classList.toggle('active', b.dataset.lens === id);
  for (const b of document.querySelectorAll('[data-vlens]')) b.classList.toggle('active', b.dataset.vlens === id);
};
const camRig = createCameraRig({
  perspCam: cam,
  controls: ctl,
  initialLens: 'wide',
  onChange: id => {
    syncLensBtns(id);
    idleGate?.wake?.();
  },
});
window.__camRig = camRig;
for (const b of lensBtns) {
  b.onclick = () => camRig.setLens(b.dataset.lens);
}

const yieldFrame = () => (_bootAutoEnter ? new Promise(r => setTimeout(r, 0)) : new Promise(r => requestAnimationFrame(r)));
const nextFrame = () => new Promise(r => requestAnimationFrame(r));
loadScreen.setStage('terrain', 'Construction du maillage 3D du lac (16 tuiles LOD)…', 0.30);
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
  // Sous la digue de Beaurivage orientée à 41,3° (PA(4940,-786) -> PB(4985.8,-745.8)) et la langue SO immergée,
  // aligne la maille terrain 10 m sur dikeWaterFix / swSpitFix (<= -0,28..-0,80 m) : zéro triangle en dents de scie à gauche de la digue.
  const wxK = xmin + i * cell, wzK = zmin + j * cell;
  if (wxK >= 4830 && wxK <= 5022 && wzK >= -812 && wzK <= -718) {
    const dxD = wxK - 4940.0, dzD = wzK + 786.0;
    const tDk = dxD * 0.75156 + dzD * 0.65967;
    const sDk = dxD * -0.65967 + dzD * 0.75156;
    const basinS = -5 - 17 * smooth(20, 45, tDk); // bassin du port : en eau jusqu'au ponton
    const dikeW = smooth(-18.0, -11.0, tDk) * (1.0 - smooth(78.0, 84.0, tDk))
      * smooth(basinS - 5, basinS, sDk) * (1.0 - smooth(17.0, 26.0, sDk));
    const eSw = Math.hypot((wxK - 4878.0) / 44.0, (wzK + 756.0) / 30.0);
    const swW = (1.0 - smooth(0.68, 1.0, eSw)) * (1.0 - smooth(-733.0, -722.0, wzK));
    const fixW = Math.max(dikeW, swW);
    if (fixW > 0.01) {
      const targetDep = Math.max(dikeW * (0.38 + 0.55 * smooth(basinS - 2, -6, sDk)), swW * 0.45);
      const maxY = -Math.max(0.28, targetDep);
      if (yBase0[k] > maxY) {
        yBase0[k] = Math.min(-0.18, yBase0[k] * (1.0 - fixW) + maxY * fixW);
        ySlope[k] = Math.min(ySlope[k], 0);
      }
    }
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
    const nAttr = geo.attributes.normal;
    if (nAttr) {
      const nArr = nAttr.array;
      const inv2c = 1 / (2 * cell), inv1c = 1 / cell;
      for (let j = 0; j < nz; j++) {
        const jU = j > 0 ? j - 1 : 0, jD = j < nz - 1 ? j + 1 : nz - 1;
        const dzScale = (j > 0 && j < nz - 1) ? inv2c : inv1c;
        const row = j * nx, rowU = jU * nx, rowD = jD * nx;
        for (let i = 0; i < nx; i++) {
          const iL = i > 0 ? i - 1 : 0, iR = i < nx - 1 ? i + 1 : nx - 1;
          const dxScale = (i > 0 && i < nx - 1) ? inv2c : inv1c;
          const k = row + i, k3 = k * 3;
          const gx = -(arr[(row + iR) * 3 + 1] - arr[(row + iL) * 3 + 1]) * dxScale;
          const gz = -(arr[(rowD + i) * 3 + 1] - arr[(rowU + i) * 3 + 1]) * dzScale;
          const invLen = 1 / Math.hypot(gx, 1, gz);
          nArr[k3] = gx * invLen;
          nArr[k3 + 1] = invLen;
          nArr[k3 + 2] = gz * invLen;
        }
      }
      nAttr.needsUpdate = true;
    } else {
      geo.computeVertexNormals();
    }
    geo.computeBoundingSphere();
  }
};
applyExag(false);
await yieldFrame(); // laisse le filaire de chargement tourner pendant le montage

// Audit perf + 16 tuiles LOD 3 km × 3 km : au lieu d'un maillage monolithique de 2,4 M triangles,
// le terrain est découpé en 4×4 tuiles partageant le même buffer de sommets (`geo.attributes`).
// Chaque tuile dispose de 3 niveaux de détail (10 m / 20 m / 40 m) + frustum culling individuel.
const SMALL_SCREEN = matchMedia('(max-width: 640px)').matches;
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
  const c = camRig.getActiveCamera();
  c.updateMatrixWorld();
  _lodProj.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  _lodFrustum.setFromProjectionMatrix(_lodProj);
  // Jamais d'allocation/montée stride 1 pendant un déplacement : le fragment shader échantillonne déjà à 5 m / 4K
  const allowFull = !lockLow && !forceCoarse && !PHONE && !isMoving && c.position.y < 750;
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
      tile.box3.clampPoint(c.position, _lodPt);
      const dist = c.position.distanceTo(_lodPt);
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
  const CHUNK = 120000;
  for (let k0 = 0; k0 < n; k0 += CHUNK) {
    const k1 = Math.min(n, k0 + CHUNK);
    for (let k = k0; k < k1; k++) {
      half[2 * k] = rLut[rawArr[k]];
      half[2 * k + 1] = SDF_HALF_LUT[sdfArr[k] + 32768];
    }
    if (k1 < n) await new Promise(r => setTimeout(r, 4));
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

// Masque vectoriel du rivage : T = 2 (2 198 × 2 398, ~5 m) divise par 4 la VRAM (28 Mo vs 112 Mo) et accélère le boot
const T = 2;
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
await yieldFrame();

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
  const sm = t => t * t * (3 - 2 * t);
  for (let o = 0; o < octaves; o++) {
    const g = 4 << o, grid = new Float32Array(g * g), amp = 1 / (1 << o);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * g, j = fy | 0, sv = sm(fy - j), j0 = (j % g) * g, j1 = ((j + 1) % g) * g;
      const row = y * N;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * g, i = fx | 0, su = sm(fx - i), i0 = i % g, i1 = (i + 1) % g;
        const a = grid[j0 + i0], b = grid[j0 + i1], c = grid[j1 + i0], d = grid[j1 + i1];
        acc[row + x] += amp * ((a + (b - a) * su) * (1 - sv) + (c + (d - c) * su) * sv);
      }
    }
  }
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < acc.length; i++) { const v = acc[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const inv = 1 / Math.max(hi - lo, 1e-6);
  for (let i = 0; i < acc.length; i++) acc[i] = (acc[i] - lo) * inv;
  return { N, h: acc };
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
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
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
  const rSmooth = blurPass(rCh);
  let gSmooth = blurPass(blurPass(gCh));
  let bSmooth = blurPass(blurPass(bCh));
  const rgba = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    const p4 = k * 4;
    rgba[p4] = Math.min(255, Math.round(rSmooth[k] * 255));
    rgba[p4 + 1] = Math.min(255, Math.round(Math.min(1, gSmooth[k] * 2.4) * 255));
    rgba[p4 + 2] = Math.min(255, Math.round(Math.min(1, bSmooth[k] * 1.9) * 255));
    rgba[p4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(rgba, N, N, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
})();

// ---------- texture PBR prairie haute netteté partagée entre lac & horizon Sanguinet
const grassDetailTex = new THREE.Texture(blankPx);
grassDetailTex.wrapS = grassDetailTex.wrapT = THREE.RepeatWrapping;
grassDetailTex.colorSpace = THREE.SRGBColorSpace;
grassDetailTex.needsUpdate = true;

// ---------- horizon ground (TSL / WebGL2)
const { groundU, groundMat } = (tslEngine ? tslEngine.createGroundMaterialTSL : createGroundMaterial)({
  photoFlags, morphShared, landNoise, grassDetailTex,
  orthoWideTex, wideMeta,
  orthoSangTex, sangMeta,
  orthoSouthTex, southMeta,
  orthoNorthTex, northMeta,
});
const ground = new THREE.Mesh(buildSurroundGroundGeo({ xmin, zmin, W, D }), groundMat);
ground.name = 'LandesSurroundHorizon';
ground.position.y = GROUND_Y;
ground.receiveShadow = true;
ground.matrixAutoUpdate = false;
ground.updateMatrix();
scene.add(ground);

// ---------- lakebed & shoreline material (TSL / WebGL2)
const { uniforms, bedMat } = (tslEngine ? tslEngine.createLakebedMaterialTSL : createLakebedMaterial)({
  photoFlags, morphShared,
  dataTex, gourgueTex, biomeTex, maskTex, rampTex, landNoise, grassDetailTex,
  xmin, zmin, W, D, uNVec, gourgueMeta, DMAX,
  orthoTex, orthoWideTex, orthoSangTex, orthoPortsTex, orthoSouthTex, orthoNorthTex,
  wideMeta, sangMeta, portsMeta, southMeta, northMeta,
  exag, uCellU, waterDelta,
});
const applyGrassDetailTex = tex => {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (!tex.isCompressedTexture) {
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  const prev = uniforms.uGrassDetail.value;
  uniforms.uGrassDetail.value = tex;
  uniforms.uHasGrassDetail.value = 1;
  groundU.uGrassDetail.value = tex;
  groundU.uHasGrassDetail.value = 1;
  if (prev && prev !== tex) prev.dispose?.();
};
if (OPT.terre) loadTextureAdaptive('/textures_v2/ground_tiles/lawn_meadow_albedo.webp', {
  srgb: true,
  wrapS: THREE.RepeatWrapping,
  wrapT: THREE.RepeatWrapping,
  anisotropy: maxAniso,
  fallbackUrl: '/textures/pbr/grass_albedo.webp',
}).then(applyGrassDetailTex).catch(() => {});
window.__u = uniforms;
const bedGroup = new THREE.Group();
bedGroup.name = 'LakebedTerrainLOD';
bedGroup.matrixAutoUpdate = false;
bedGroup.updateMatrix();
for (const tile of terrainTiles) {
  const m = new THREE.Mesh(tile.tGeo, bedMat);
  m.name = `LakebedTile_${tile.i0}_${tile.j0}`;
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  m.frustumCulled = false; // géré explicitement par updateTerrainTiles()
  tile.mesh = m;
  bedGroup.add(m);
}
scene.add(bedGroup);
setTerrainDetail(PHONE);

// ---------- water surface shader (TSL / WebGL2)
const { waterU, wmat } = (tslEngine ? tslEngine.createLakeWaterMaterialTSL : createLakeWaterMaterial)({
  morphShared, landNoise, dataTex, gourgueTex, maskTex,
  xmin, zmin, W, D, uNVec, gourgueMeta, waterDelta, maxAnisotropy: maxAniso,
});
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(xmin + W / 2, 0, zmin + D / 2),
  wmat
);
water.name = 'LakeWaterSurface';
water.renderOrder = 1;
scene.add(water);

// ---------- sky, sun & PMREM atmospheric environment
const env = tslEngine
  ? tslEngine.createEnvironmentTSL(scene, renderer, waterU, uniforms, { integrated: IS_INTEGRATED_GPU, camera: cam })
  : createEnvironment(scene, renderer, waterU, uniforms, { integrated: IS_INTEGRATED_GPU });
env.applyHour(+document.getElementById('hour').value);

// ---------- adaptive resolution (direct hardware MSAA + ACESFilmic output: zero extra render targets/passes)
const quality = createAdaptiveQuality({ renderer, camera: cam });
quality.setResizeHook((w, h, pr) => postComposer?.setSize?.(w, h, pr));
ctl.addEventListener('start', () => quality.setInteracting(true));
ctl.addEventListener('end', () => quality.setInteracting(false));
window.__quality = quality; window.__renderer = renderer;

mountPostComposerOnce = () => {
  if (postComposerPromise) return postComposerPromise;
  if (tslEngine) {
    postComposer = tslEngine.createLakePostTSL(renderer, scene, camRig.getActiveCamera(), {
      integrated: IS_INTEGRATED_GPU,
      isMobile: IS_MOBILE_VIEW,
      postEnabled: _postEnabledInit || _curTiltUi > 0 || _curBloomUi > 0 || _curGtaoUi,
      tiltIntensity: _curTiltUi,
      bloomIntensity: _curBloomUi,
      gtaoEnabled: _curGtaoUi,
    });
    window.__postComposer = postComposer;
    postComposerPromise = postComposer.ready;
    return postComposerPromise;
  }
  postComposerPromise = import('./lakePostComposer.js').then(({ createLakePostComposer }) => {
    postComposer = createLakePostComposer(renderer, scene, camRig.getActiveCamera(), {
      integrated: IS_INTEGRATED_GPU,
      isMobile: IS_MOBILE_VIEW,
      postEnabled: _postEnabledInit || _curTiltUi > 0 || _curBloomUi > 0 || _curGtaoUi,
      tiltIntensity: _curTiltUi,
      bloomIntensity: _curBloomUi,
      gtaoEnabled: _curGtaoUi,
    });
    window.__postComposer = postComposer;
    return postComposer.ready.then(comp => {
      if (comp && !tiltShiftDisposed) {
        postComposer.setSize(innerWidth, innerHeight, renderer.getPixelRatio());
        tiltShift.dispose();
        tiltShiftDisposed = true;
        idleGate?.wake?.();
      }
      return comp;
    });
  }).catch(() => null);
  return postComposerPromise;
};
if (_postEnabledInit) {
  setTimeout(mountPostComposerOnce, 60);
}

// ---------- lean lake-centric 3D tools & IGN BD TOPO 3D buildings
loadScreen.setStage('buildings', 'Construction des bâtiments IGN BD TOPO & sites archéologiques…', 0.42);
await yieldFrame();
let [
  buildingFiltersMod,
  { createArchaeologyLayer },
  { createCatonScenery },
  { createBeaurivageScenery },
  { createSanguinetPortsScenery },
  { createAsphaltSurface },
  { createRoadsAndCycleways },
  { createSanguinetForestAndParks },
  { createSanguinetGrassLayer },
  { createShoreFoliage },
  { createBayWildlife },
  { createAdminBordersLayer },
  { createCityLayers },
  { createSonarAndProfileController },
] = await sceneryModPromise;
// Couches non cochées sur le portail : fabrique « vide » (rien n'est téléchargé ni construit)
if (!OPT.decors) createCatonScenery = createBeaurivageScenery = createSanguinetPortsScenery = createArchaeologyLayer = createBayWildlife = createAdminBordersLayer = makeNullLayer;
if (!OPT.routes) createRoadsAndCycleways = createAsphaltSurface = makeNullLayer;
if (!OPT.arbres) createSanguinetForestAndParks = makeNullLayer;
if (!OPT.vegetation) createSanguinetGrassLayer = createShoreFoliage = makeNullLayer;
if (!OPT.batiments) createCityLayers = makeNullLayer;
const {
  isReplacedBuilding, isCatonKioskBuilding, isCafeDuLacBuilding, isMuseeDuLacBuilding,
  isNauticalClubBuilding, isSanguinetCenterBuilding, isOreadesBuilding, isRueGrandsLacsBuilding,
  isExtraCenterBuilding, isRueEgliseBuilding, isSanguinetVilleBuilding, isSanguinetLakesideBuilding,
  isPlaceMairieBuilding, isSanguinetQuartiersHDBuilding, isSanguinetPatrimoineBuilding,
  MUSEE_LAC_POS, LE_SHERLOCK_POS, PHARMACIE_POS,
  RUE_EGLISE_CENTER, SANGUINET_VILLE_CENTER, SANGUINET_LAKESIDE_CENTER,
} = buildingFiltersMod;
const isNonHdSanguinetBuilding = b => (
  !isReplacedBuilding(b) && !isCatonKioskBuilding(b) && !isCafeDuLacBuilding(b) && !isMuseeDuLacBuilding(b)
  && !isNauticalClubBuilding(b) && !isSanguinetCenterBuilding(b) && !isOreadesBuilding(b) && !isRueGrandsLacsBuilding(b)
  && !isExtraCenterBuilding(b) && !isRueEgliseBuilding(b) && !isSanguinetVilleBuilding(b)
  && !isSanguinetLakesideBuilding(b) && !isPlaceMairieBuilding(b) && !isSanguinetQuartiersHDBuilding(b)
  && !isSanguinetPatrimoineBuilding(b)
);
const isSanguinetRealHouse = b => {
  const cx = b[0] * 0.1, cz = b[1] * 0.1;
  return cx >= 4150 && cx <= 5450 && cz >= -1350 && cz <= 220 && isNonHdSanguinetBuilding(b) && classifyRealHouseFootprint(b) !== null;
};
const ignBuildings = createIGNBuildings(scene, {
  tints: buildingTints,
  buildingsData: buildingsData.filter(b => isNonHdSanguinetBuilding(b) && !isSanguinetRealHouse(b)),   // repères bourg, ports, paillotes, camping Les Oréades & maisons 3D modélisés à part
  getLandInfoAt, uniforms, groundU, groundY: GROUND_Y,
});
ignBuildings.mesh.name = 'IGNBuildings3D';
ignBuildings.mesh.receiveShadow = true;
const worldBounds = { x0: xmin + 40, x1: xmin + W - 40, z0: zmin + 40, z1: zmin + D - 40 };
const lakeBuildingCollision = makeCollisionIndex(buildingsData, 40);
for (const [bx, bz, bw, bd, byaw, bh] of [
  [4923.5, -286.5, 3.6, 3.6, 0.42, 2.8],
  [4918.0, -282.0, 3.8, 2.6, 0.42, 2.8],
  [4924.0, -279.0, 3.8, 2.6, 0.42, 2.8],
  [4930.0, -276.0, 3.8, 2.6, 0.42, 2.8],
  [4921.0, -272.0, 3.8, 2.6, -2.72, 2.8],
  [4927.0, -269.0, 3.8, 2.6, -2.72, 2.8],
]) lakeBuildingCollision.addBoxCollider(bx, bz, bw, bd, byaw, bh);
const lakeObstacleIndex = makeObstacleIndex([], 24);
for (const treeArr of [sanguinetForestTreesData, catonTreesData, beaurivageTreesData, sanguinetPortsTreesData]) {
  if (!Array.isArray(treeArr)) continue;
  for (let i = 0; i < treeArr.length; i++) {
    const t = treeArr[i];
    if (!t || !Number.isFinite(t[0]) || !Number.isFinite(t[1])) continue;
    if (!lakeBuildingCollision(t[0], t[1], 0.35)) lakeObstacleIndex.add(t[0], t[1], 0.30, 'tree');
  }
}
const walkBuildingColliders = [];
for (let i = 0; i < buildingsData.length; i++) {
  const [cxDm, czDm, , relPts] = buildingsData[i];
  const cx = cxDm * 0.1, cz = czDm * 0.1;
  if (cx < 2600 || cx > 6300 || cz < -2100 || cz > 950) continue;
  const nPts = relPts.length >> 1;
  if (nPts < 3) continue;
  const pts = new Float32Array(nPts * 2);
  let maxR2 = 0;
  for (let k = 0; k < nPts; k++) {
    const px = cx + relPts[2 * k] * 0.1;
    const pz = cz + relPts[2 * k + 1] * 0.1;
    pts[2 * k] = px;
    pts[2 * k + 1] = pz;
    const d2 = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
    if (d2 > maxR2) maxR2 = d2;
  }
  const rMax = Math.sqrt(maxR2) + 0.55;
  walkBuildingColliders.push({ cx, cz, rMaxSq: rMax * rMax, pts });
}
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
loadScreen.setStage('ports', 'Construction des ports & plages 3D (Caton, Beau-Rivage, Estey)…', 0.52);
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

// Port de Beaurivage : remplacé dans carte.html par l'asset HD complet port_beaurivage_port/veg.glb
// (chargé dans sanguinetQuartiersHD.js à 4850, 0, -280 ; beaurivageProps.js conservé intact pour ports.html/gourgue.js).
const beaurivageScenery = (() => {
  const root = new THREE.Group();
  root.name = 'BeaurivageSceneryReplacedStub';
  return { root, setVisible() {}, updateLayout() {}, update() {}, dispose() {} };
})();
/* const beaurivageScenery = createBeaurivageScenery(scene, {
  treesData: Array.isArray(beaurivageTreesData) ? beaurivageTreesData : [],
  sampleDepthAt,
  sampleRawDepthAt,
  sampleReliefAt,
  sampleSdfAt,
  evalTerrainY: evalCatonTerrainY,
  sampleGroundYAt,
  getWaterY,
});
beaurivageScenery.updateLayout(Boolean(document.getElementById('drylake') && document.getElementById('drylake').checked)); */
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
loadScreen.setStage('land', 'Construction des routes, pistes cyclables & forêt des Landes…', 0.62);
await yieldFrame();
const asphalt = createAsphaltSurface({ maxAniso });
// Exclut la voirie procédurale à l'intérieur de port_beaurivage HD (qui possède déjà ses propres routes OSM & parking),
// et exclut les dalles de parking/places procédurales superposées sur les quartiers HD du bourg (zéro tache noire / doublon).
const inPortBeaurivageHd = (x, z) => x >= 4782 && x <= 5158 && z >= -928 && z <= -602;
const inBourgHdParkingZone = (x, z) =>
  (x >= 4465 && x <= 4625 && z >= -155 && z <= -32)       // Intermarché SUPER HD
  || (x >= 4825 && x <= 5000 && z >= -390 && z <= -80)    // Place de la Mairie + Place du Marché + L'Amassa + École + Café du Lac
  || (x >= 4670 && x <= 4765 && z >= -180 && z <= 5)      // Parkings rue_mairie_intermarche HD
  || (x >= 5050 && x <= 5130 && z >= -475 && z <= -395)   // Parkings rue_cafe_eglise HD
  || (x >= 5185 && x <= 5225 && z >= -720 && z <= -680);  // Parking rue_eglise_lac HD
const roadsLayer = createRoadsAndCycleways(scene, {
  data: roadsCyclewaysData,
  sampleGroundYAt: sampleSurfaceYAt,
  clipFilter: (x, z) => !inPortBeaurivageHd(x, z),
  parkingClipFilter: (x, z) => !inBourgHdParkingZone(x, z),
  maxAniso,
  asphalt,
});
roadsLayer.updateLayout();
lakeObstacleIndex.addMany(roadsLayer.colliders);
await yieldFrame();

// Sanguinet 3D woodland (maritime pines, oaks & town umbrella pines) + vector sports pitches & tennis courts
const isInsideHdCoveredForest = t =>
  (t[0] >= 4840 && t[0] <= 4955 && t[1] >= -235 && t[1] <= -105) // Place du Marché + L'Amassa + École
  || inPortBeaurivageHd(t[0], t[1])                               // Port de Beaurivage HD (arbres LiDAR + fond déjà dans le GLB)
  || (t[0] >= 4920 && t[0] <= 5185 && t[1] >= -525 && t[1] <= -265); // Corridor HD Mairie → Café du Lac → Église (arbres déjà instanciés dans les GLB)
const cleanForestTrees = Array.isArray(sanguinetForestTreesData)
  ? sanguinetForestTreesData.filter(t => !isInsideHdCoveredForest(t))
  : [];
const sanguinetForestLayer = createSanguinetForestAndParks(scene, {
  treesData: PHONE ? cleanForestTrees.filter((_, i) => i % 2 === 0) : cleanForestTrees,
  parksData: (Array.isArray(sanguinetParksData) ? sanguinetParksData : [])
    .filter(p => !(p.kind === 'pitch' && p.pts.some(([x, z]) => sampleSdfAt(x, z) > -15))),
  buildingsData,
  roadsData: roadsCyclewaysData,
  sampleSdfAt,
  sampleGroundYAt: sampleSurfaceYAt,
});
sanguinetForestLayer.updateLayout();
// Oyats / herbes dunaires animées au vent + bois flotté sur les 4 plages (Caton, Beau-Rivage, Pavillon, Estey)
const shoreFoliage = createShoreFoliage(scene, { sampleSdfAt, sampleGroundYAt: sampleSurfaceYAt });
const sanguinetGrassLayer = createSanguinetGrassLayer(scene, {
  sampleGroundYAt: sampleSurfaceYAt,
  sampleSdfAt,
  roadPaths: [
    ...(roadsCyclewaysData?.main || []),
    ...(roadsCyclewaysData?.local || []),
    ...(roadsCyclewaysData?.cycle || []),
    ...(roadsCyclewaysData?.foot || []),
  ],
  buildingsData,
  grassCount: PHONE ? 1800 : 6500,
  flowerCount: PHONE ? 250 : 850,
  fadeRange: PHONE ? [180, 260] : [260, 390],
});
// Vie côtière animée (12 goélands landais pilotés par THREE.AnimationMixer au-dessus de la baie)
const bayWildlife = createBayWildlife(scene);

// Tous les quartiers HD du bourg, rochers côtiers & piétons/cyclistes sont masqués par farCull à HOME (> 1,9 km)
// et pendant l'intro : ils sont chargés en différé après l'intro (−270 Ko JS brut, −95 Ko gz & boot 100 % fluide).
let townSidewalks = null, lakeRocksHD = null, lakeShorePropsHQ = null, stadiumStand = null, cafeDuLac = null, museeDuLac = null;
let nauticalClubs = null, sanguinetCenter = null, rueGrandsLacs = null, leSherlock = null, sanguinetAssetsHD = null;
let rueEglise = null, sanguinetVille = null, sanguinetLakeside = null, sanguinetLivingWorld = null, campingOreades = null;
let placeMairieHD = null, placeDuMarcheHD = null, sanguinetStreetScenery = null, sanguinetRealHouses = null, landmarksHdRoot = null;
let sanguinetQuartiersHD = null, sanguinetPatrimoine = null, sanguinetCadastrePlots = null, retroFoliage = null;
let sanguinetHdPromise = null, sanguinetHdDone = false, lakeDecorDone = false;
const releaseDeferredGeoData = () => {
  const decorWanted = Boolean(getState('decor')?.wanted);
  if (sanguinetHdDone && (lakeDecorDone || !decorWanted)) {
    buildingsData = null;
    roadsCyclewaysData = null;
  }
};
const ensureSanguinetHdPack = (onStageProgress = null) => {
  if (sanguinetHdPromise) return sanguinetHdPromise;
  sanguinetHdPromise = (async () => {
    const report = (stage, label, frac) => {
      try { onStageProgress?.(stage, label, frac); } catch {}
    };
    report('bourg', 'Chargement des modules 3D du bourg de Sanguinet…', 0.68);
    let [
      { createTownSidewalks },
      { createLakeRocksHD },
      { createLakeShorePropsHQ },
      { createStadiumStand },
      { createMuseeDuLac },
      { createNauticalClubs },
      { createRueGrandsLacs },
      { createLeSherlock },
      { createSanguinetAssetsHD },
      { createCampingOreades },
      { createSanguinetQuartiersHD },
      { createSanguinetLakesideHD },
      { createSanguinetLivingWorld },
      { createPlaceMairieHD },
      { createPlaceDuMarcheHD },
      { createSanguinetStreetScenery },
      { createSanguinetPatrimoineDecors },
      { createSanguinetCadastrePlots },
      houseFleetMod,
      landmarksMod,
      foliageMod,
      { mountRetroFoliageV2 },
    ] = await Promise.all([
      import('./townSidewalks.js'),
      import('./lakeRocksHD.js'),
      import('./lakeShorePropsHQ.js'),
      import('./stadiumStand.js'),
      import('./museeDuLacBuilding.js'),
      import('./nauticalClubs.js'),
      import('./rueGrandsLacs.js'),
      import('./leSherlockBuilding.js'),
      import('./sanguinetAssetsHD.js'),
      import('./campingOreades.js'),
      import('./sanguinetQuartiersHD.js'),
      import('./sanguinetLakesideHD.js'),
      import('./sanguinetLivingWorld.js'),
      import('./placeMairieHD.js'),
      import('./placeDuMarcheHD.js'),
      import('./sanguinetStreetScenery.js'),
      import('./sanguinetPatrimoineDecors.js'),
      import('./sanguinetCadastrePlots.js'),
      import('./houseFleetAssets.js'),
      import('./landmarks.js'),
      import('./foliageTreeUpgrade.js'),
      import('./retroWorldPropsV2.js'),
    ]);
    if (!OPT.routes) createTownSidewalks = makeNullLayer;
    if (!OPT.batiments) createStadiumStand = createMuseeDuLac = createNauticalClubs = createRueGrandsLacs = createLeSherlock = createSanguinetAssetsHD = createCampingOreades = createSanguinetQuartiersHD = createSanguinetLakesideHD = createPlaceMairieHD = createPlaceDuMarcheHD = makeNullLayer;
    if (!OPT.decors) createLakeRocksHD = createLakeShorePropsHQ = createSanguinetStreetScenery = createSanguinetPatrimoineDecors = createSanguinetCadastrePlots = createSanguinetLivingWorld = makeNullLayer;
    if (!OPT.arbres) mountRetroFoliageV2 = makeNullLayer;
    let { loadLandmarks, loadingTelemetry } = landmarksMod;
    if (!OPT.batiments) loadLandmarks = async () => ({});
    if (loadingTelemetry) globalThis.__loadingTelemetry = loadingTelemetry;
    report('bourg', 'Construction de la Place du Marché, des quartiers HD & voirie…', 0.73);
    await new Promise(r => setTimeout(r, 4));
    townSidewalks = createTownSidewalks(scene, { roadsData: roadsCyclewaysData, buildingsData, sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(townSidewalks.root, 4850, -350, 1650);
    lakeRocksHD = createLakeRocksHD(scene, { sampleSdfAt, sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(lakeRocksHD.root, 4350, -820, 2200);
    lakeShorePropsHQ = createLakeShorePropsHQ(scene, { sampleGroundYAt: sampleSurfaceYAt, getWaterY, maxAniso });
    cullByDistance(lakeShorePropsHQ.root, 4100, -900, 3200);
    await new Promise(r => setTimeout(r, 4));

    stadiumStand = createStadiumStand(scene, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    cullByDistance(stadiumStand.root, 4244, -282, 3600);
    museeDuLac = createMuseeDuLac(scene, { sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(museeDuLac.root, MUSEE_LAC_POS.x, MUSEE_LAC_POS.z, 3800);
    nauticalClubs = createNauticalClubs(scene, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    cullByDistance(nauticalClubs.root, 3950, -700, 3800);
    await new Promise(r => setTimeout(r, 4));

    // Nouveaux quartiers HD GLB du bourg (Café du Lac → Église, Rond-point Mairie, Mairie → Intermarché, Église → Lac, Intermarché SUPER)
    sanguinetQuartiersHD = createSanguinetQuartiersHD(scene, { sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    cullByDistance(sanguinetQuartiersHD.root, 4920, -340, 4400);
    rueGrandsLacs = createRueGrandsLacs(scene, { sampleGroundYAt: sampleSurfaceYAt, surfaces: true, maxAniso });
    cullByDistance(rueGrandsLacs.root, 4800, -135, 4200);
    leSherlock = createLeSherlock(scene, { sampleGroundYAt: sampleSurfaceYAt, maxAniso, nightLight: true });
    cullByDistance(leSherlock.root, LE_SHERLOCK_POS.x, LE_SHERLOCK_POS.z, 3800);
    sanguinetAssetsHD = createSanguinetAssetsHD(scene, {
      sampleGroundYAt: sampleSurfaceYAt,
      maxAniso,
      nightLights: true,
      skipOverlappedPavillon: true,
    });
    cullByDistance(sanguinetAssetsHD.root, PHARMACIE_POS.x, PHARMACIE_POS.z, 3800);
    placeMairieHD = createPlaceMairieHD(scene, {
      sampleGroundYAt: sampleSurfaceYAt,
      maxAniso,
      nightLights: true,
      skipOverlappedQuartiers: true,
    });
    cullByDistance(placeMairieHD.root, 4915, -325, 3800);
    placeDuMarcheHD = createPlaceDuMarcheHD(scene, {
      sampleGroundYAt: sampleSurfaceYAt,
      maxAniso,
      nightLights: true,
    });
    cullByDistance(placeDuMarcheHD.root, 4870.5, -136.5, 3800);
    campingOreades = createCampingOreades(scene, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    cullByDistance(campingOreades.root, 4860, -1710, 3400);
    await new Promise(r => setTimeout(r, 4));
    sanguinetStreetScenery = createSanguinetStreetScenery(scene, {
      roadsData: roadsCyclewaysData,
      buildingsData,
      sampleGroundYAt: sampleSurfaceYAt,
      isMobile: PHONE,
      maxAniso,
      skipResidentialFences: true,
    });
    cullByDistance(sanguinetStreetScenery.root, 4550, -250, 3600);
    sanguinetCadastrePlots = createSanguinetCadastrePlots(scene, {
      sampleGroundYAt: sampleSurfaceYAt,
      cullByDistance,
      isMobile: PHONE,
      maxAniso,
    });
    sanguinetPatrimoine = createSanguinetPatrimoineDecors(scene, {
      sampleGroundYAt: sampleSurfaceYAt,
      getWaterY,
      cullByDistance,
    });
    for (const mod of [sanguinetAssetsHD, placeDuMarcheHD, sanguinetStreetScenery, sanguinetPatrimoine]) {
      lakeObstacleIndex.addMany(mod?.colliders);
    }
    {
      const roadPtLookup = houseFleetMod.createRoadPointLookup(roadsCyclewaysData);
      const houseSpecs = buildingsData
        .filter(b => isSanguinetRealHouse(b))
        .map(b => houseFleetMod.classifyRealHouseFootprint(b, {
          sampleGroundYAt: sampleSurfaceYAt,
          nearestRoadPointFn: roadPtLookup,
          buildingTints,
        }))
        .filter(Boolean);
      if (houseSpecs.length) {
        sanguinetRealHouses = houseFleetMod.mountRealHouses(scene, houseSpecs, {
          name: 'SanguinetRealHouses3D',
          castShadow: !PHONE,
          receiveShadow: true,
          maxAniso,
        });
        cullByDistance(sanguinetRealHouses.root, 4850, -350, 4200);
      }
    }
    await new Promise(r => setTimeout(r, 4));
    sanguinetLakeside = createSanguinetLakesideHD(scene, { sampleGroundYAt: sampleSurfaceYAt, maxAniso, skipBeaurivage: true });
    cullByDistance(sanguinetLakeside.root, SANGUINET_LAKESIDE_CENTER.x, SANGUINET_LAKESIDE_CENTER.z, 3600);
    await new Promise(r => setTimeout(r, 4));
    // Piétons, cyclistes et circulation : désactivés pour l'instant (src/appScope.js)
    sanguinetLivingWorld = (APP_SCOPE.people || APP_SCOPE.cars) ? createSanguinetLivingWorld(scene, {
      roadsData: roadsCyclewaysData,
      buildingsData,
      sampleGroundYAt: sampleSurfaceYAt,
      pedCount: PHONE ? 38 : 76,
      cyclistCount: PHONE ? 12 : 24,
      enableCastShadow: !PHONE,
    }) : null;
    if (sanguinetLivingWorld) cullByDistance(sanguinetLivingWorld.root, 4350, -550, 2000);
    retroFoliage = mountRetroFoliageV2(scene, {
      bounds: { x0: 4100, x1: 5440, z0: -1600, z1: 300 },
      sampleGroundYAt: sampleSurfaceYAt,
      sampleSdfAt,
      roadPaths: [
        ...(roadsCyclewaysData?.main || []),
        ...(roadsCyclewaysData?.local || []),
        ...(roadsCyclewaysData?.cycle || []),
        ...(roadsCyclewaysData?.foot || []),
      ],
      buildingsData,
      skipZones: [{ x0: 4780, x1: 5160, z0: -930, z1: -600 }],
      maxAniso,
      isMobile: PHONE,
    });
    cullByDistance(retroFoliage.root, 4850, -550, 2200);

    // Modèles GLB sculptés Mairie de Sanguinet & Église Saint-Sauveur chargés avant ouverture de la carte
    const landmarksTask = loadLandmarks().then(lms => {
      if (lakeDecor) return;
      landmarksHdRoot = new THREE.Group();
      landmarksHdRoot.name = 'SanguinetLandmarksHD';
      scene.add(landmarksHdRoot);
      if (lms.mairie_sanguinet) {
        const mObj = lms.mairie_sanguinet.clone(true);
        const pts = [[4880.2, -299.3], [4873.0, -305.5], [4879.7, -305.7], [4882.6, -309.1], [4913.9, -334.6],
          [4905.3, -304.7], [4889.2, -299.3], [4871.7, -324.4], [4880.8, -336.5], [4904.1, -350.8]];
        const yMax = Math.max(...pts.map(([gx, gz]) => sampleSurfaceYAt(gx, gz))) + 0.02;
        mObj.position.set(4905.4, yMax, -328.2);
        landmarksHdRoot.add(mObj);
        const oldM = sanguinetCenter?.root?.getObjectByName('mairie-musee-sanguinet');
        if (oldM) oldM.visible = false;
      }
      if (lms.eglise_saint_sauveur) {
        const eObj = lms.eglise_saint_sauveur.clone(true);
        eObj.position.set(5129.5, sampleSurfaceYAt(5129.5, -486.7), -486.7);
        eObj.rotation.y = 0.467;
        landmarksHdRoot.add(eObj);
        const oldE = sanguinetCenter?.root?.getObjectByName('eglise-saint-sauveur');
        if (oldE) oldE.visible = false;
      }
      cullByDistance(landmarksHdRoot, 5015, -405, 4600);
      renderer.shadowMap.needsUpdate = true;
    }).catch(() => {});

    // Attend tous les GLB, textures PBR (tuiles Poly Haven, façades, rues) et arbres du pack avant d'ouvrir la carte
    report('textures', 'Chargement des modèles 3D, tuiles canal PBR & végétation…', 0.78);
    const assetTasks = [
      { label: 'Église & Mairie HD', p: landmarksTask },
      { label: 'Quartiers HD du bourg (GLB)', p: sanguinetQuartiersHD?.ready },
      { label: 'Avenue des Grands Lacs & textures PBR', p: rueGrandsLacs?.ready },
      { label: 'Place du Marché & halle', p: placeDuMarcheHD?.ready },
      { label: 'Place de la Mairie & décors', p: placeMairieHD?.ready },
      { label: 'Commerces HD & voirie', p: sanguinetAssetsHD?.ready },
      { label: 'Patrimoine, villas & équipements de Sanguinet', p: sanguinetPatrimoine?.ready },
      { label: 'Parcelles cadastrales, haies, murets & piscines', p: sanguinetCadastrePlots?.ready },
      { label: 'Musée du Lac & Le Sherlock', p: Promise.all([museeDuLac?.ready, leSherlock?.ready]) },
      { label: 'Arbres & végétation 3D', p: Promise.all([OPT.arbres ? foliageMod?.getPackTrees?.() : null, retroFoliage?.ready]) },
    ].filter(t => t.p);

    let doneAssets = 0;
    const totalAssets = Math.max(1, assetTasks.length);
    const trackedAll = Promise.allSettled(assetTasks.map(t =>
      Promise.resolve(t.p).finally(() => {
        doneAssets++;
        const frac = 0.78 + (doneAssets / totalAssets) * 0.14;
        report('textures', `Assets & textures PBR (${doneAssets}/${totalAssets}) : ${t.label}…`, frac);
      })
    ));
    // Garde-fou : ne bloque jamais indéfiniment si une ressource réseau échoue
    await Promise.race([trackedAll, new Promise(r => setTimeout(r, 14000))]);

    placeMairieHD?.updateLayout?.();
    placeDuMarcheHD?.updateLayout?.();
    sanguinetQuartiersHD?.updateLayout?.();
    sanguinetPatrimoine?.updateLayout?.();
    sanguinetCadastrePlots?.updateLayout?.();
    rueGrandsLacs?.updateLayout?.();

    const refScaleY = riseRoots[0]?.scale?.y ?? 1;
    for (const r of [
      stadiumStand?.root, cafeDuLac?.root, museeDuLac?.root, nauticalClubs?.root,
      sanguinetCenter?.root, sanguinetQuartiersHD?.root, sanguinetPatrimoine?.root, sanguinetCadastrePlots?.root, rueGrandsLacs?.root, leSherlock?.root, sanguinetAssetsHD?.root,
      placeMairieHD?.root, placeDuMarcheHD?.root, sanguinetStreetScenery?.root, campingOreades?.root,
    ]) {
      if (!r) continue;
      r.scale.y = refScaleY;
      riseRoots.push(r);
    }
    if (!introCtrl.isActive()) syncSceneryVisibility(true);
    sanguinetHdDone = true;
    releaseDeferredGeoData();
  })().catch(e => {
    console.warn('[SanguinetHD] chargement :', e);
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
  farCull.push({ g, x, z, dist, distSq: dist * dist });
};
// Distances élargies pour éviter tout pop-in au zoom depuis HOME (les modèles GLB utilisent leurs LOD2 légers au loin)
cullByDistance(sanguinetPortsScenery.root, 3500, -400, 4200);   // Estey + Pavillon
cullByDistance(beaurivageScenery.root, 4980, -760, 3800);       // Port de Beaurivage
cullByDistance(catonScenery.root, 4640, -1410, 3800);           // Plage de Caton
cullByDistance(sanguinetForestLayer.root, 4100, -550, 5600);    // Couvre tout le bourg, Caton, Beaurivage et l'Estey sans coupure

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
        // Maquettes retirées : on survole l'emprise de la zone dans la carte au lieu d'ouvrir une autre page
        if (!MAQUETTES_ACTIVES && z.box) {
          if ($('z-all') && !$('z-all').checked) {
            $('z-all').checked = true;
            if ($('z-bay')) $('z-bay').checked = false;
            if ($('z-val')) $('z-val').checked = false;
            applyZoneSelection(false);
          }
          selectPoiEl(null);
          const v = zoneCameraView(z.box);
          flyTo(new THREE.Vector3(v.target[0], 0, v.target[1]), new THREE.Vector3(v.pos[0], v.pos[1], v.pos[2]), 1300);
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
  // Plage de Caton & Port de Beaurivage disposent déjà de leur portail interactif dédié dans EXTRA_PORTALS (zéro doublon d'étiquette)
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
// Portails 3D interactifs dans le décor (accessibles au clic ou en approchant à pied < 34 m)
const IN_WORLD_PORTALS = [];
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
    showToast('Ouverture de Sanguinet Drive (GTA Sanguinet)');
    window.open('./jeu.html', '_blank', 'noopener');
  };
  poiRoot.appendChild(cafeBtn);
  const cafeY = sampleSurfaceYAt(4963, -306) + 10;
  poiItems.unshift({ el: cafeBtn, pos: new THREE.Vector3(4963, cafeY, -306), isCafeGame: true });
  IN_WORLD_PORTALS.push({ label: 'Café du Lac', actionLabel: 'Lancer Sanguinet Drive', href: './jeu.html', x: 4963, z: -306 });
}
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
    showToast('Ouverture du voyage historique 3D · Musée du Lac');
    window.open('./musee.html', '_blank', 'noopener');
  };
  poiRoot.appendChild(museeBtn);
  const museeY = sampleSurfaceYAt(MUSEE_LAC_POS.x, MUSEE_LAC_POS.z) + 14;
  poiItems.unshift({ el: museeBtn, pos: new THREE.Vector3(MUSEE_LAC_POS.x, museeY, MUSEE_LAC_POS.z), isMuseeHist: true });
  IN_WORLD_PORTALS.push({ label: 'Musée du Lac', actionLabel: 'Ouvrir Histoire 3D', href: './musee.html', x: MUSEE_LAC_POS.x, z: MUSEE_LAC_POS.z });
}
{
  const [bx, bz] = toXZ(44.4876, -1.0748);
  const [cx, cz] = toXZ(44.4937, -1.0772);
  const [gx, gz] = toXZ(44.4945, -1.1140);
  const EXTRA_PORTALS = [
    ...(MAQUETTES_ACTIVES ? [
      { label: 'Port de Beaurivage', kind: 'port', badge: 'Maquette 3D', actionLabel: 'Ouvrir maquette Ports', href: './ports.html', x: bx + 22, z: bz + 12 },
      { label: 'Plage de Caton', kind: 'plage', badge: 'Maquette Plage', actionLabel: 'Ouvrir Plage de Caton', href: './caton.html', x: cx - 18, z: cz + 14 },
    ] : []),
    { label: 'La Gourgue', kind: 'eau', badge: 'Station terrain', actionLabel: 'Ouvrir Station Gourgue', href: './guide.html', x: gx, z: gz },
    { label: 'Av. des Grands Lacs', kind: 'ville', badge: 'Route des Lacs', actionLabel: 'Lancer Route des Lacs', href: './balade.html', x: 4760, z: -160 },
  ];
  for (const ep of EXTRA_PORTALS) {
    const pBtn = document.createElement('button');
    pBtn.type = 'button';
    pBtn.className = 'poi visite-portal';
    decoratePoi(pBtn, ep.label, ep.kind, ep.badge);
    pBtn.addEventListener('pointerenter', () => prefetchPage(ep.href), { once: true, passive: true });
    pBtn.onclick = e => {
      e.stopPropagation();
      showToast(`Ouverture : ${ep.label}`);
      window.open(ep.href, '_blank', 'noopener');
    };
    poiRoot.appendChild(pBtn);
    const py = sampleSurfaceYAt(ep.x, ep.z) + 10;
    poiItems.push({ el: pBtn, pos: new THREE.Vector3(ep.x, py, ep.z), isVisitePortal: true });
    IN_WORLD_PORTALS.push(ep);
  }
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
let orthoFullRequested = false;
const ensureOrthoLoaded = (loadFull = false) => {
  return; // photos IGN : jamais chargées (demande de Low, 08/12/2026) ; le sol utilise les textures d'herbe
  if (!orthoRequestedOnce) {
    orthoRequestedOnce = true;
    loadOrthoBitmap('ortho_wide_preview')
      .catch(() => loadOrthoBitmap('ortho_wide'))
      .then(bmp => {
        if (bmp && orthoWideTex.image === blankPx) {
          setOrtho(orthoWideTex, bmp, null);
        }
      })
      .catch(() => {});
  }
  if (loadFull && !orthoFullRequested) {
    orthoFullRequested = true;
    requestDataPart('sang', true);
    if (!SMALL_SCREEN) {
      requestDataPart('photo', true);
      requestDataPart('nord', true);
      requestDataPart('sud', true);
    }
  }
};

const photoWater = (v, fromUser = false) => { if (v > 0) ensureOrthoLoaded(fromUser);
  uniforms.uPhotoWater.value = v / 100;
  $('pwater').value = v;
  $('pwv').textContent = `${Math.round(v)} %`;
};

let curWaterStyle = 'hybrid';
const syncLegend = () => {
  const mode = ($('drylake') && $('drylake').checked) ? 'dry' : curWaterStyle;
  syncLegendPalette({ mode, depthStops: DEPTH_STOPS, dMax: DMAX });
};
const setWaterStyle = (st, instant = false) => { if (st === 'natural') ensureOrthoLoaded(!instant);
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

const isDecorFarHome = () => cam.position.y > 950 && Math.hypot(cam.position.x - 4350, cam.position.y, cam.position.z + 700) > 2200;
let sonarFn = null;
let lakeDecor = null;                // Décors 3D : créés quand la partie « Décors 3D » arrive
let specialistCtrl = null;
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
  sanguinetQuartiersHD?.setVisible?.(!lakeOnlyNow);
  rueGrandsLacs?.setVisible?.(!lakeOnlyNow);
  leSherlock?.setVisible?.(!lakeOnlyNow);
  sanguinetAssetsHD?.setVisible?.(!lakeOnlyNow);
  placeMairieHD?.root && (placeMairieHD.root.visible = !lakeOnlyNow);
  sanguinetPatrimoine?.root && (sanguinetPatrimoine.root.visible = !lakeOnlyNow);
  sanguinetCadastrePlots?.setVisible?.(!lakeOnlyNow);
  placeDuMarcheHD?.setVisible?.(!lakeOnlyNow);
  sanguinetStreetScenery?.root && (sanguinetStreetScenery.root.visible = !lakeOnlyNow && showRoads);
  if (landmarksHdRoot) landmarksHdRoot.visible = !lakeOnlyNow && !lakeDecor;
  rueEglise?.setVisible?.(!lakeOnlyNow);
  sanguinetVille?.setVisible?.(!lakeOnlyNow);
  sanguinetRealHouses?.setVisible?.(!lakeOnlyNow);
  if (sanguinetLakeside) sanguinetLakeside.root.visible = !lakeOnlyNow;
  if (townSidewalks) townSidewalks.root.visible = !lakeOnlyNow;
  if (lakeRocksHD) lakeRocksHD.root.visible = !lakeOnlyNow;
  if (lakeShorePropsHQ) lakeShorePropsHQ.root.visible = !lakeOnlyNow;
  campingOreades?.setVisible?.(!lakeOnlyNow);
  sanguinetForestLayer.setVisible(!lakeOnlyNow && showDecor);
  shoreFoliage.setVisible(!lakeOnlyNow && showDecor);
  if (retroFoliage) retroFoliage.root.visible = !lakeOnlyNow && showDecor;
  adminBordersLayer.setVisible(showBorders);
  specialistCtrl?.updateLayout();
  if (lakeDecor) lakeDecor.setVisible(!lakeOnlyNow && showDecor && !isDecorFarHome());
  if (needShadow) renderer.shadowMap.needsUpdate = true;
};
const syncWaterDryScenery = () => {
  const isDry = Boolean($('drylake') && $('drylake').checked);
  archeo.updateExag(exag, getWaterY(), isDry);
  catonScenery.updateLayout(isDry);
  beaurivageScenery.updateLayout(isDry);
  sanguinetPortsScenery.updateLayout(isDry);
  lakeShorePropsHQ?.updateLayout?.(isDry);
  sanguinetPatrimoine?.updateLayout?.();
  sanguinetCadastrePlots?.updateLayout?.();
  syncSceneryVisibility();
};
const syncArcheoExag = () => {
  const isDry = Boolean($('drylake') && $('drylake').checked);
  archeo.updateExag(exag, getWaterY(), isDry);
  catonScenery.updateLayout(isDry);
  beaurivageScenery.updateLayout(isDry);
  sanguinetPortsScenery.updateLayout(isDry);
  lakeShorePropsHQ?.updateLayout?.(isDry);
  roadsLayer.updateLayout();
  townSidewalks?.updateLayout?.();
  sanguinetForestLayer.updateLayout();
  stadiumStand?.updateLayout?.();
  cafeDuLac?.updateLayout?.();
  museeDuLac?.updateLayout?.();
  nauticalClubs?.updateLayout?.();
  sanguinetCenter?.updateLayout?.();
  sanguinetQuartiersHD?.updateLayout?.();
  rueGrandsLacs?.updateLayout?.();
  leSherlock?.updateLayout?.();
  sanguinetAssetsHD?.updateLayout?.();
  placeMairieHD?.updateLayout?.();
  sanguinetPatrimoine?.updateLayout?.();
  sanguinetCadastrePlots?.updateLayout?.();
  placeDuMarcheHD?.updateLayout?.();
  rueEglise?.updateLayout?.();
  sanguinetVille?.updateLayout?.();
  sanguinetRealHouses?.refresh?.(list => list.map(p => ({ ...p, y: p.computeY ? p.computeY() : p.y })));
  lakeRocksHD?.updateLayout?.();
  lakeShorePropsHQ?.updateLayout?.(isDry);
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

photoWater(+$('pwater').value, false);
$('pwater').oninput = e => { tweens.cancel('pwater'); photoWater(+e.target.value, true); };


const syncZone = () => { mz.visible = $('zone') ? $('zone').checked : false; };
syncZone();
if ($('zone')) $('zone').onchange = syncZone;

const photoLand = (v, fromUser = false) => { if (v > 0) ensureOrthoLoaded(fromUser);
  const k = THREE.MathUtils.clamp(v / 100, 0, 1);
  uniforms.uPhotoLand.value = k;
  groundU.uPhotoLand.value = k;
  roadsLayer.setPhotoLand(k);
  if (typeof sanguinetForestLayer !== 'undefined') sanguinetForestLayer.setVisible(!($('lakeonly') && $('lakeonly').checked) && (!$('decor') || $('decor').checked));
  if ($('pland')) $('pland').value = Math.round(v);
  if ($('plv')) $('plv').textContent = `${Math.round(v)} %`;
};
photoLand($('pland') ? +$('pland').value : 0, false);
if ($('pland')) $('pland').oninput = e => photoLand(+e.target.value, true);

// Toujours visibles (intensity 0 hors « Lac seul ») pour éviter de changer NUM_DIR_LIGHTS et de recompiler les shaders au basculement
const UNDER_KEY_INT = 2.2, UNDER_RIM_INT = 1.35;
const underKey = new THREE.DirectionalLight('#7dd3fc', 0);
underKey.name = 'LakeOnlyUnderKeyLight';
underKey.position.set(-4000, -5200, 3500);
scene.add(underKey);
const underRim = new THREE.DirectionalLight('#e0f2fe', 0);
underRim.name = 'LakeOnlyUnderRimLight';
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

const syncBldg = () => {
  const on = $('bldg').checked && !isLakeOnly();
  ignBuildings.mesh.visible = on;
  if (on && cam.position.y < 850 && Math.hypot(cam.position.x - 4950, cam.position.z + 350) < 1350) ensureSanguinetHdPack();
  renderer.shadowMap.needsUpdate = true;
};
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
  ray.setFromCamera(mouse, camRig.getActiveCamera());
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

let mapClickInterceptor = null;
const setMapClickInterceptor = fn => {
  mapClickInterceptor = fn;
  renderer.domElement.style.cursor = fn ? 'crosshair' : '';
};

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
    if (e.button === 0 && heldMs < 260 && editionsWorkspace?.tryPickStudioEntity?.(e)) {
      return;
    }
    if (h && e.button === 0 && heldMs < 260) {
      if (mapClickInterceptor) {
        mapClickInterceptor(h.point);
        return;
      }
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

// Gestionnaire resize unifié placé après updateViewShiftWant (threejs-camera)
// ---------- Séquence d'ouverture cinématique en 3 actes continus (src/introSequence.js)
let lastT = 0;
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
let hubPanel = null;
let metiersTools = null;
let metiersHubPromise = null;
let editionsWorkspace = null;
let editionsPromise = null;
let walkMode = null;
let walkPromise = null;
let multiVehicleSandbox = null;
let mvsPromise = null;
let tour = null;
let tourPromise = null;
let introCtrl = {
  isActive: () => false,
  hasSunAnim: () => false,
  startIntro() {},
  endIntro() {},
  stepIntro() {},
  stepSun() {},
  cancelSun() {},
};
let introLoaded = false;
let introPromise = null;
const startIntro = (...a) => introCtrl.startIntro(...a);
const endIntro = (...a) => introCtrl.endIntro(...a);
const stepIntro = (...a) => introCtrl.stepIntro(...a);
const stepSun = (...a) => introCtrl.stepSun(...a);
const cancelSun = (...a) => introCtrl.cancelSun(...a);

const ensureTour = () => {
  if (tour) return Promise.resolve(tour);
  if (!tourPromise) {
    tourPromise = import('./tour.js').then(({ createTour }) => {
      tour = createTour({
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
          if (lakeDecor) lakeDecor.setVisible(show && (!$('decor') || $('decor').checked) && !isDecorFarHome());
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
            camRig.ensurePerspective();
            camRig.applyViewOffset(innerWidth, innerHeight, 0);
            setTerrainDetail(true, false, true);
          } else {
            updateViewShiftWant();
            setTerrainDetail(PHONE, false, false);
            env.updateShadowFocus(cam.position, ctl.target, true);
          }
        },
      });
      return tour;
    });
  }
  return tourPromise;
};
// Visite guidée désactivée pour l'instant (src/appScope.js) : bouton masqué, rien n'est chargé
if (!APP_SCOPE.guidedTour) $('btn-tour')?.style.setProperty('display', 'none');
if (APP_SCOPE.guidedTour) $('btn-tour')?.addEventListener('click', () => {
  if (!tour) ensureTour().then(t => t.start());
}, { once: true });

const ensureWalkMode = () => {
  if (walkMode) return Promise.resolve(walkMode);
  if (!walkPromise) {
    walkPromise = import('./walkMode.js').then(({ createWalkMode }) => {
      walkMode = createWalkMode({
        camera: cam,
        controls: ctl,
        domElement: renderer.domElement,
        sampleSurfaceYAt,
        sampleSdfAt,
        getWaterY,
        portals: IN_WORLD_PORTALS,
        buildingColliders: walkBuildingColliders,
        buildingCollision: lakeBuildingCollision,
        worldBounds,
        onEnter: () => {
          camRig.ensurePerspective();
          cam.near = 0.25;
          cam.updateProjectionMatrix();
          editionsWorkspace?.syncWalkUi?.(true);
          ensureSanguinetHdPack();
          env.updateShadowFocus(cam.position, ctl.target, true);
        },
        onExit: () => editionsWorkspace?.syncWalkUi?.(false),
      });
      walkMode.setUiVisible(profileCtrl.getCurrent() === 'visite');
      return walkMode;
    });
  }
  return walkPromise;
};
const walkProxy = {
  get active() { return Boolean(walkMode?.active); },
  enter: (...a) => ensureWalkMode().then(w => { w.enter(...a); editionsWorkspace?.syncWalkUi?.(w.active); }),
  exit: () => walkMode?.exit?.(),
  setPreferredSpawn: s => {
    if (walkMode) walkMode.setPreferredSpawn?.(s);
    else ensureWalkMode().then(w => w.setPreferredSpawn?.(s));
  },
  setUiVisible: v => walkMode?.setUiVisible?.(v),
};

const ensureMultiVehicleSandbox = () => {
  if (multiVehicleSandbox) return Promise.resolve(multiVehicleSandbox);
  if (!mvsPromise) {
    const p = _needMvs0 ? _preUiModPromise : import('./hub/multiVehicleSandbox.js');
    mvsPromise = p.then(({ createMultiVehicleSandbox }) => {
      multiVehicleSandbox = createMultiVehicleSandbox({
        scene,
        camera: cam,
        controls: ctl,
        domElement: renderer.domElement,
        sampleSurfaceYAt,
        sampleSdfAt,
        sampleDepthAt,
        getWaterY,
        buildingCollision: lakeBuildingCollision,
        obstacleIndex: lakeObstacleIndex,
        worldBounds,
        onEnter: () => {
          camRig.ensurePerspective();
          cam.near = 0.25;
          cam.updateProjectionMatrix();
          if (walkMode?.active) walkMode.exit();
          ensureSanguinetHdPack();
          env.updateShadowFocus(cam.position, ctl.target, true);
        },
        showToast,
      });
      return multiVehicleSandbox;
    });
  }
  return mvsPromise;
};
const sandboxProxy = {
  get active() { return Boolean(multiVehicleSandbox?.active); },
  get kind() { return multiVehicleSandbox?.kind || 'drive'; },
  enter: (...a) => ensureMultiVehicleSandbox().then(m => m.enter(...a)),
  exit: () => multiVehicleSandbox?.exit?.(),
  switchVehicle: (...a) => ensureMultiVehicleSandbox().then(m => m.switchVehicle(...a)),
  startRegatta: (...a) => ensureMultiVehicleSandbox().then(m => m.startRegatta(...a)),
  stopRegatta: () => multiVehicleSandbox?.stopRegatta?.(),
  step: (dt, sec) => multiVehicleSandbox?.step?.(dt, sec) || false,
};

const ensureEditionsWorkspace = () => {
  if (editionsWorkspace) return Promise.resolve(editionsWorkspace);
  if (!editionsPromise) {
    const p = (!_needMetiers0 && !_needMvs0) ? _preUiModPromise : import('./hub/editionsWorkspace.js');
    editionsPromise = p.then(({ createEditionsWorkspace }) => {
      editionsWorkspace = createEditionsWorkspace({
        scene,
        camera: cam,
        controls: ctl,
        renderer,
        sunLight: env.dl,
        flyTo: (t, p, ms) => flyTo(new THREE.Vector3(t.x, t.y, t.z), new THREE.Vector3(p.x, p.y, p.z), ms),
        clickPing,
        toXZ,
        toLatLon,
        sampleDepthAt,
        sampleSurfaceYAt,
        getLandInfoAt,
        getWaterY,
        getExag: () => exag,
        getCurNgf: () => curNgf,
        animateWaterLevel,
        getWaterStyle: () => curWaterStyle,
        setWaterStyle,
        // menu « Eau du lac » (07/12/2026) : vagues et écume
        setWaveStrength: v => { waterU.uWave.value = v; },
        getWaveStrength: () => waterU.uWave.value,
        setFoam: v => { waterU.uFoam.value = v; },
        walkMode: walkProxy,
        multiVehicleSandbox: sandboxProxy,
        setMapInterceptor: setMapClickInterceptor,
        onSelectEdition: id => profileCtrl.apply(id, { notify: true }),
        forceRender: () => renderer.render(scene, cam),
        showToast,
      });
      editionsWorkspace.setEdition(profileCtrl.getCurrent());
      return editionsWorkspace;
    });
  }
  return editionsPromise;
};

const ensureMetiersHub = () => {
  if (hubPanel) return Promise.resolve({ hubPanel, metiersTools });
  if (!metiersHubPromise) {
    const p = _needMetiers0 ? _preUiModPromise : Promise.all([
      import('./hub/metiersTools.js'),
      import('./hub/hubPanel.js'),
    ]);
    metiersHubPromise = p.then(([{ createMetiersToolsController }, { createHubPanelController }]) => {
      metiersTools = createMetiersToolsController({
        scene,
        camera: cam,
        controls: ctl,
        toXZ,
        toLatLon,
        sampleDepthAt,
        getLandInfoAt,
        getWaterY,
        getExag: () => exag,
        getCurNgf: () => curNgf,
        animateWaterLevel,
        getWaterStyle: () => curWaterStyle,
        setWaterStyle,
        flyTo: (t, p, ms) => flyTo(new THREE.Vector3(t.x, t.y, t.z), new THREE.Vector3(p.x, p.y, p.z), ms),
        clickPing,
        setMapClickInterceptor,
        forceRender: () => renderer.render(scene, cam),
        showToast,
      });
      hubPanel = createHubPanelController({
        flyTo: (t, p, ms) => flyTo(new THREE.Vector3(t.x, t.y, t.z), new THREE.Vector3(p.x, p.y, p.z), ms),
        clickPing,
        getWaterY,
        requestMapPick: setMapClickInterceptor,
        metiersTools,
        toLatLon,
        sampleDepthAt,
        getLandInfoAt,
        getCurNgf: () => curNgf,
        onDomainSwitch: domId => {
          const needSpec = profileCtrl.getCurrent() === 'metiers' && domId === 'associations';
          if (needSpec) {
            ensureSpecialistCtrl().then(ctrl => { ctrl.setActive(true, { openDrawer: true }); renderer.render(scene, cam); });
          } else if (specialistCtrl) {
            specialistCtrl.setActive(false);
          }
        },
        showToast,
      });
      return { hubPanel, metiersTools };
    });
  }
  return metiersHubPromise;
};

const buildSkyDropStrata = () => {
  const showRoads = !$('roads') || $('roads').checked;
  const showDecor = !$('decor') || $('decor').checked;
  const showBldg = Boolean($('bldg')?.checked);
  const showBorders = Boolean($('adminborders')?.checked);
  const qRoot = sanguinetQuartiersHD?.root || null;
  const qChildren = qRoot ? [...qRoot.children] : [];
  const resQuarterNames = new Set([
    'quartier-quartier_caton_sud', 'quartier-quartier_pavillon_lac', 'quartier-quartier_estey_ouest',
    'quartier-quartier_bourg_est', 'quartier-quartier_bourg_nord', 'quartier-quartier_bourg_ouest',
    'quartier-quartier_nord_est', 'quartier-quartier_nord_ouest',
  ]);
  const qPort = qChildren.find(c => c.name === 'quartier-port_beaurivage_port') || null;
  const qVeg = qChildren.find(c => c.name === 'quartier-port_beaurivage_veg') || null;
  const qRes = qChildren.filter(c => resQuarterNames.has(c.name));
  const qCore = qChildren.filter(c => c !== qPort && c !== qVeg && !resQuarterNames.has(c.name));

  // Onde radiale « maquette vivante » du premier plan (Port de Beaurivage) vers le bourg et l'horizon forestier
  const HERO_X = 4992, HERO_Z = -752;
  const objWorldXZ = obj => {
    if (!obj) return [HERO_X, -520];
    if (Math.hypot(obj.position.x, obj.position.z) > 10) return [obj.position.x, obj.position.z];
    const bs = obj.children?.[0]?.geometry?.boundingSphere || obj.geometry?.boundingSphere;
    if (bs) return [bs.center.x, bs.center.z];
    const fc = obj.children?.[0];
    if (fc && Math.hypot(fc.position.x, fc.position.z) > 10) return [fc.position.x, fc.position.z];
    return [HERO_X, -520];
  };
  const distFromHero = obj => {
    const [wx, wz] = objWorldXZ(obj);
    return Math.hypot(wx - HERO_X, wz - HERO_Z);
  };
  const radialDelay = (obj, minD = 0.04, maxD = 0.30) => {
    const t = THREE.MathUtils.clamp((distFromHero(obj) - 70) / 1450, 0, 1);
    return minD + (maxD - minD) * t;
  };
  const groundPivotOf = obj => {
    if (!obj || Math.abs(obj.position.y) > 0.35) return 0;
    const [wx, wz] = objWorldXZ(obj);
    return Math.max(0.25, sampleSurfaceYAt(wx, wz) - 1.15);
  };
  const emergeSpec = (obj, delay, buryDepth = 2.6, overshoot = 0.054, fixedPivot = null) => ({
    obj,
    delay,
    buryDepth,
    overshoot,
    pivotY: fixedPivot !== null ? fixedPivot : groundPivotOf(obj),
  });
  const sortFrontToBack = arr => [...arr].filter(Boolean).sort((a, b) => distFromHero(a) - distFromHero(b));

  const plotTiles = sanguinetCadastrePlots?.root?.children?.length
    ? sortFrontToBack(sanguinetCadastrePlots.root.children)
    : [];

  const patClusters = sanguinetPatrimoine?.root?.children?.length
    ? sortFrontToBack(sanguinetPatrimoine.root.children)
    : [];

  // Bosquets & arbres de la digue/plage de Beaurivage regroupés par espèce (tronc + houppier solidaires)
  // afin que chaque essence pousse et se déploie depuis le sol en salves organiques successives
  const qVegScene = qVeg?.levels?.[0]?.object || null;
  const visVegKids = (showDecor && qVegScene?.children?.length)
    ? qVegScene.children.filter(c => c.visible)
    : [];
  const vegSpeciesOrder = [];
  const vegSpeciesMap = new Map();
  for (const c of visVegKids) {
    const key = (c.name || 'veg').replace(/_\d+$/, '');
    if (!vegSpeciesMap.has(key)) {
      vegSpeciesMap.set(key, []);
      vegSpeciesOrder.push(key);
    }
    vegSpeciesMap.get(key).push(c);
  }
  const vegItems = [];
  if (vegSpeciesOrder.length > 1) {
    vegSpeciesOrder.forEach((key, idx) => {
      const frac = idx / (vegSpeciesOrder.length - 1);
      const delay = frac * 0.26;
      for (const mesh of vegSpeciesMap.get(key)) {
        vegItems.push({ obj: mesh, delay, buryDepth: 2.8, overshoot: 0.068, pivotY: 0.30 });
      }
    });
  } else if (showDecor && qVeg) {
    vegItems.push({ obj: qVeg, delay: 0, buryDepth: 2.8, overshoot: 0.064, pivotY: 0.30 });
  }

  const qResSorted = sortFrontToBack(qRes);
  const qCoreSorted = sortFrontToBack(qCore);

  return [
    {
      id: 'roads',
      buryDepth: 0.38,
      overshoot: 0.008,
      pivotY: 0.30,
      sunBoost: 0.03,
      color: '#fde68a',
      dustColor: '#fef3c7',
      items: showRoads
        ? [
            { obj: roadsLayer.group, delay: 0.00, buryDepth: 0.36, overshoot: 0.006, pivotY: 0.30 },
            { obj: townSidewalks?.root, delay: 0.10, buryDepth: 0.42, overshoot: 0.010, pivotY: 0.35 },
          ]
        : [],
      anchors: [[5036, -678, 36]],
    },
    {
      id: 'ports',
      buryDepth: 2.1,
      overshoot: 0.038,
      pivotY: 0.25,
      sunBoost: 0.05,
      color: '#fde68a',
      dustColor: '#fef3c7',
      parentContainers: [
        qPort ? qRoot : null,
        plotTiles.length ? sanguinetCadastrePlots?.root : null,
      ],
      items: [
        { obj: qPort, delay: 0.00, buryDepth: 2.2, overshoot: 0.042, pivotY: 0.25 },
        { obj: lakeRocksHD?.root, delay: 0.06, buryDepth: 1.1, overshoot: 0.025, pivotY: 0.20 },
        { obj: lakeShorePropsHQ?.root, delay: 0.09, buryDepth: 1.4, overshoot: 0.035, pivotY: 0.25 },
        ...(plotTiles.length
          ? plotTiles.map(tile => emergeSpec(tile, radialDelay(tile, 0.08, 0.30), 1.4, 0.042))
          : [emergeSpec(sanguinetCadastrePlots?.root, 0.10, 1.4, 0.038, 0.35)]),
        { obj: sanguinetPortsScenery.root, delay: 0.20, buryDepth: 2.0, overshoot: 0.040, pivotY: 0.25 },
      ],
      anchors: [[5032, -684, 38]],
    },
    {
      id: 'houses',
      buryDepth: 2.8,
      overshoot: 0.056,
      pivotY: 0.35,
      sunBoost: 0.06,
      color: '#fde68a',
      dustColor: '#fef3c7',
      parentContainers: [qResSorted.length ? qRoot : null],
      items: [
        emergeSpec(rueEglise?.root, 0.00, 2.6, 0.058, 0.45),
        ...qResSorted.map((q, idx) => emergeSpec(
          q,
          qResSorted.length > 1 ? 0.03 + (idx / (qResSorted.length - 1)) * 0.26 : 0.04,
          2.8,
          0.058,
        )),
        emergeSpec(campingOreades?.root, 0.12, 2.4, 0.050, 0.40),
        emergeSpec(sanguinetRealHouses?.root, 0.15, 2.6, 0.052, 0.45),
        emergeSpec(sanguinetVille?.root, 0.18, 2.6, 0.052, 0.45),
        ...(showBldg ? [emergeSpec(ignBuildings.mesh, 0.20, 2.4, 0.040, 0.40)] : []),
      ],
      anchors: [[5044, -648, 44]],
    },
    {
      id: 'monuments',
      buryDepth: 3.2,
      overshoot: 0.064,
      pivotY: 0.35,
      sunBoost: 0.07,
      color: '#fbbf24',
      dustColor: '#fef3c7',
      parentContainers: [
        qCoreSorted.length ? qRoot : null,
        patClusters.length ? sanguinetPatrimoine?.root : null,
      ],
      items: [
        emergeSpec(nauticalClubs?.root, 0.00, 2.6, 0.060, 0.30),
        emergeSpec(cafeDuLac?.root, 0.03, 2.6, 0.062, 0.35),
        ...qCoreSorted.map((q, idx) => emergeSpec(
          q,
          qCoreSorted.length > 1 ? 0.04 + (idx / (qCoreSorted.length - 1)) * 0.22 : 0.05,
          3.0,
          0.062,
        )),
        ...(!lakeDecor && landmarksHdRoot ? [emergeSpec(landmarksHdRoot, 0.08, 3.6, 0.072, 0.55)] : []),
        emergeSpec(museeDuLac?.root, 0.10, 3.0, 0.062, 0.50),
        emergeSpec(placeMairieHD?.root, 0.12, 2.8, 0.058, 0.50),
        emergeSpec(sanguinetCenter?.root, 0.14, 2.8, 0.058, 0.50),
        emergeSpec(rueGrandsLacs?.root, 0.15, 2.6, 0.054, 0.45),
        emergeSpec(placeDuMarcheHD?.root, 0.17, 2.8, 0.058, 0.50),
        emergeSpec(leSherlock?.root, 0.18, 2.8, 0.058, 0.50),
        emergeSpec(sanguinetAssetsHD?.root, 0.20, 2.6, 0.054, 0.45),
        ...(patClusters.length
          ? patClusters.map(cl => emergeSpec(cl, radialDelay(cl, 0.05, 0.26), 2.6, 0.056))
          : [emergeSpec(sanguinetPatrimoine?.root, 0.12, 2.6, 0.054, 0.45)]),
        emergeSpec(stadiumStand?.root, 0.24, 2.8, 0.054, 0.50),
      ],
      anchors: [[5056, -602, 50]],
    },
    {
      id: 'forest',
      buryDepth: 3.0,
      overshoot: 0.064,
      pivotY: 0.25,
      sunBoost: 0.06,
      color: '#fde68a',
      dustColor: '#fef3c7',
      parentContainers: (showDecor && qVeg)
        ? (vegSpeciesOrder.length > 1 ? [qRoot, qVeg, qVegScene] : [qRoot])
        : [],
      items: showDecor
        ? [
            ...vegItems,
            { obj: beaurivageScenery.root, delay: 0.06, buryDepth: 3.0, overshoot: 0.062, pivotY: 0.25 },
            { obj: sanguinetLakeside?.root, delay: 0.09, buryDepth: 3.0, overshoot: 0.062, pivotY: 0.30 },
            { obj: catonScenery.root, delay: 0.13, buryDepth: 3.0, overshoot: 0.058, pivotY: 0.25 },
            { obj: retroFoliage?.root, delay: 0.15, buryDepth: 3.0, overshoot: 0.056, pivotY: 0.35 },
            { obj: shoreFoliage.group, delay: 0.17, buryDepth: 2.2, overshoot: 0.048, pivotY: 0.20 },
            { obj: sanguinetForestLayer.root, delay: 0.19, buryDepth: 3.4, overshoot: 0.048, pivotY: 0.25 },
            { obj: cityLayers?.root, delay: 0.22, buryDepth: 3.2, overshoot: 0.042, pivotY: 0.30 },
            { obj: sanguinetGrassLayer.group, delay: 0.24, buryDepth: 0.55, overshoot: 0.025, pivotY: 0.25 },
          ]
        : [],
      anchors: [],
    },
    {
      id: 'life',
      buryDepth: 1.6,
      overshoot: 0.042,
      pivotY: 0.30,
      sunBoost: 0.02,
      color: '#fde68a',
      dustColor: '#fef3c7',
      items: [
        ...(showRoads ? [{ obj: sanguinetStreetScenery?.root, delay: 0.00, buryDepth: 1.6, overshoot: 0.044, pivotY: 0.35 }] : []),
        ...(showDecor ? [
          { obj: lakeDecor?.root, delay: 0.08, buryDepth: 1.8, overshoot: 0.042, pivotY: 0.20 },
          ...(APP_SCOPE.birds ? [{ obj: bayWildlife.root, delay: 0.12, buryDepth: 1.2, overshoot: 0.025, pivotY: 0.20 }] : []),
        ] : []),
        ...(isArcheoOn() ? [{ obj: archeo.root, delay: 0.10, buryDepth: 1.2, overshoot: 0.030, pivotY: 0.0 }] : []),
        ...(showBorders ? [{ obj: adminBordersLayer.root, delay: 0.12, buryDepth: 0.45, overshoot: 0.015, pivotY: 0.25 }] : []),
      ],
      anchors: [],
    },
  ];
};

const ensureIntroCtrl = () => {
  if (introLoaded) return Promise.resolve(introCtrl);
  if (!introPromise) {
    introPromise = (_preIntroPromise || import('./introSequence.js')).then(({ createIntroController }) => {
      introCtrl = createIntroController({
        $, cam, ctl, renderer, scene, env, studioBg, HOME, HOME_WIDE, INTRO_FROM,
        ground, underKey, underRim, underKeyInt: UNDER_KEY_INT, underRimInt: UNDER_RIM_INT,
        sampleGroundYAt: sampleSurfaceYAt,
        getSkyDropStrata: buildSkyDropStrata,
        homeHour: HOME_HOUR,
        setHour: h => {
          if ($('hour')) $('hour').value = h;
          if ($('hourv')) $('hourv').textContent = fmtHour(h);
        },
        // Précharge les quartiers HD (port de Beaurivage, bourg) pendant le survol de l'intro
        prefetchHd: () => {
          if ($('bldg')?.checked !== false && !isLakeOnly()) ensureSanguinetHdPack();
        },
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
        willAutoStartTour: () => false,
        onIntroDone: ({ skippedEarly, deferToTour }) => {
          idleGate?.wake?.();
          const _bootLens = _bootParams.get('lens');
          if (_bootLens) camRig.setLens(_bootLens);
          if (!APP_SCOPE.guidedTour || skippedEarly || hasSharedCam || !deferToTour || profileCtrl.getCurrent() !== 'visite') return;
          ensureTour().then(t => {
            try { localStorage.setItem(FIRST_TOUR_KEY, '1'); } catch { /* stockage bloqué */ }
            t.start();
          });
        },
      });
      introLoaded = true;
      return introCtrl;
    });
  }
  return introPromise;
};

const profileCtrl = createProfileController({
  $, setWaterStyle, syncBldg, syncSceneryVisibility, syncArcheoVisibility: syncArcheo,
  updateViewShiftWant: () => updateViewShiftWant(), requestDataPart, showToast,
  onProfileChange: id => {
    setMapClickInterceptor(null);
    if (!_fixedEdition) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('v', id);
        history.replaceState(null, '', url.toString());
      } catch {}
    }
    if (id === 'studio' || id === 'visite' || id === 'fun') {
      if (editionsWorkspace) editionsWorkspace.setEdition(id);
      else ensureEditionsWorkspace().then(ew => ew.setEdition(id));
    } else {
      editionsWorkspace?.setEdition(id);
    }
    if (id === 'visite') {
      if (walkMode) walkMode.setUiVisible(true);
      else ensureWalkMode().then(w => w.setUiVisible(profileCtrl.getCurrent() === 'visite'));
    } else {
      walkMode?.setUiVisible?.(false);
    }
    photoLand(0, false);
    if (id === 'metiers') {
      ensureMetiersHub().then(() => {
        const needSpec = profileCtrl.getCurrent() === 'metiers' && hubPanel?.getDomain?.() === 'associations';
        if (needSpec) {
          const urlSub = _bootParams.get('sub');
          ensureSpecialistCtrl().then(ctrl => { ctrl.setActive(true, { initialSub: urlSub || null, openDrawer: false }); renderer.render(scene, cam); });
        } else if (specialistCtrl) {
          specialistCtrl.setActive(false);
        }
      });
    } else if (specialistCtrl) {
      specialistCtrl.setActive(false);
    }
  },
});

const flyTo = (target, pos, ms = null) => {
  endIntro();
  camRig.ensurePerspective();
  if (walkMode?.active) walkMode.exit();
  camFlight.flyTo(target, pos, ms);
};
renderer.domElement.addEventListener('dblclick', e => {
  if (isMeasureMode() || mapClickInterceptor) return;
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
setCinemaMode(false, true);
env.applyPreset('afternoon');
if ($('hour')) $('hour').value = PRESETS.afternoon.hour;
if ($('hourv')) $('hourv').textContent = fmtHour(PRESETS.afternoon.hour);

const compassNeedle = $('compass-needle');

// Keep the scene centred in the free area right of the open control panel (desktop):
// the projection is shifted by half the panel width and eases when the panel opens/closes.
let viewShift = 0, viewShiftWant = 0;
const updateViewShiftWant = () => {
  if (document.body.classList.contains('intro') || document.body.classList.contains('tour-on') || document.body.classList.contains('pres-on')) {
    viewShiftWant = 0;
    return;
  }
  const ui = $('ui');
  viewShiftWant = innerWidth >= 640 && !ui.classList.contains('collapsed') ? ui.getBoundingClientRect().right / 2 : 0;
};
updateViewShiftWant();
const handleWindowResize = () => {
  updateViewShiftWant();
  const activeShift = (!introCtrl.isActive() && !document.body.classList.contains('tour-on') && !document.body.classList.contains('pres-on'))
    ? viewShiftWant : 0;
  viewShift = activeShift;
  camRig.handleResize(innerWidth, innerHeight, activeShift);
  quality.resize();
  idleGate?.wake?.();
};
addEventListener('resize', handleWindowResize);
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
  if (document.body.classList.contains('tour-on') || document.body.classList.contains('pres-on')) {
    if (viewShift !== 0) { viewShift = 0; camRig.applyViewOffset(innerWidth, innerHeight, 0); }
    return;
  }
  if (Math.abs(viewShiftWant - viewShift) < 0.25 && viewShift === viewShiftWant) return;
  // Lissage indépendant du framerate (identique à 30, 60 ou 120 FPS)
  const alpha = REDUCED_MOTION ? 1 : 1 - Math.exp(-Math.min(dt, 50) * 0.011);
  viewShift += (viewShiftWant - viewShift) * alpha;
  if (Math.abs(viewShiftWant - viewShift) < 0.25) viewShift = viewShiftWant;
  camRig.applyViewOffset(innerWidth, innerHeight, viewShift > 0.25 ? viewShift : 0);
};

// Zones d'interface au-dessus de la carte : un libellé qui tomberait dessous est masqué
let hudRects = [], hudRectsT = -1e9;
const HUD_IDS = ['ui', 'top-tools', 'zone-map-card', 'hud-left', 'src', 'sonar-box', 'archeo-card', 'profile-box', 'spec-drawer', 'project-card', 'hub-panel', 'visite-panel', 'studio-panel', 'studio-custom-banner', 'fun-panel', 'metiers-pres-bar', 'mvs-hud', 'ps-console'];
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

const idleGate = createIdleThrottle({ idleAfterMs: 650, sleepIntervalMs: 250 });
const idleLastPos = new THREE.Vector3(), idleLastQuat = new THREE.Quaternion(), camWorldPos = new THREE.Vector3();
let idleLastZoom = 1;
// Import conditionnel WebXR (bundle-conditional) : évite de charger le module VR sur les appareils sans navigator.xr (sauf ?xr=1)
let lakeXR = { presenting: false, step() {} };
if (typeof navigator !== 'undefined' && ('xr' in navigator || _bootParams.get('xr') === '1')) {
  import('./webxrMode.js').then(({ setupLakeVR }) => {
    lakeXR = setupLakeVR({
      renderer, scene, camera: cam, controls: ctl,
      homePos: HOME.pos, homeTarget: HOME.target,
      sampleSurfaceYAt, getWaterY,
      beforeEnter: () => { camRig.ensurePerspective(); endIntro(); hideProbe(); },
      onEnter: () => { camRig.ensurePerspective(); endIntro(); hideProbe(); },
      onExit: () => { handleWindowResize(); idleGate?.wake?.(); },
    });
  }).catch(() => {});
}
let entered = false, enteredAt = 0, lastCamMoveT = -1e9, sangOrthoRequested = false;

let lastNightKey = '';
window.__perfReport = () => {
  const ri = renderer.info.render;
  const rm = renderer.info.memory;
  return {
    calls: ri.calls,
    triangles: ri.triangles,
    geometries: rm.geometries,
    textures: rm.textures,
    programs: renderer.info.programs?.length || 0,
    pixelRatio: quality.state.pixelRatio,
    ...auditScenePerformance(scene),
  };
};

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

  const tourActive = Boolean(tour?.step(dt));
  const sandboxDriving = !introActive && !tourActive && Boolean(multiVehicleSandbox?.step(dt, t / 1000));
  const walking = !introActive && !tourActive && !sandboxDriving && Boolean(walkMode?.step(dt));
  const flying = !tourActive && !walking && !sandboxDriving && camFlight.step(dt);
  if (!tourActive && !walking && !flying && !sandboxDriving && !introActive && !xrPresenting) ctl.update();
  const activeCam = camRig.getActiveCamera();
  if (!tourActive && !walking && !flying && !sandboxDriving && !introActive && !xrPresenting) {
    clampControlTargetBounds(ctl, activeCam, lakePanBounds);
    ctl.keyPanSpeed = computeAdaptiveKeyPanSpeed(activeCam.position.distanceTo(ctl.target));
  }
  if (!tourActive && !walking && !sandboxDriving && !introActive && !xrPresenting && ctl.target.y > 0) ctl.target.y = 0;
  if (!tourActive && !walking && !sandboxDriving && !isLakeOnly() && !xrPresenting) {
    const floorY = computeTerrainCameraFloorY(activeCam.position.x, activeCam.position.z, { sampleSurfaceYAt, getWaterY });
    if (activeCam.position.y < floorY) activeCam.position.y = floorY;
  }

  if (xrPresenting) {
    const xrCam = renderer.xr.getCamera?.();
    if (xrCam) xrCam.getWorldPosition(camWorldPos);
    if (!xrCam || camWorldPos.lengthSq() < 1e-4) activeCam.getWorldPosition(camWorldPos);
  } else {
    camWorldPos.copy(activeCam.position);
  }
  if (!introActive && !xrPresenting) {
    env.updateFogForCamera({ camY: camWorldPos.y, isOrtho: camRig.isOrtho(), isLakeOnly: isLakeOnly() });
  }

  if (!xrPresenting) {
    const surfH = Math.max(getWaterY(), sampleSurfaceYAt(camWorldPos.x, camWorldPos.z));
    const agl = camWorldPos.y - surfH;
    camRig.updateNearFar({ agl, walking, sandboxDriving });
  }

  const camMoved = camWorldPos.distanceToSquared(idleLastPos) > 1e-3
    || 1 - Math.abs(activeCam.quaternion.dot(idleLastQuat)) > 1e-8
    || (activeCam.isOrthographicCamera && Math.abs((activeCam.zoom || 1) - (idleLastZoom || 1)) > 1e-4);
  if (camMoved || isDragging) lastCamMoveT = performance.now();
  idleLastPos.copy(camWorldPos);
  idleLastQuat.copy(activeCam.quaternion);
  idleLastZoom = activeCam.zoom || 1;

  // Pendant l'intro, aucun groupe farCull ne doit s'allumer au sol avant l'instant exact où sa propre vague céleste démarre
  const cullAllowed = !introActive || Boolean(introCtrl?.isRevealPhase?.());
  for (const c of farCull) {
    if (introActive) {
      if (!cullAllowed || (introCtrl?.isObjectControlled?.(c.g) && !introCtrl?.isObjectStarted?.(c.g))) {
        if (c.g.visible) c.g.visible = false;
        continue;
      }
    }
    const dx = camWorldPos.x - c.x;
    const dy = camWorldPos.y;
    const dz = camWorldPos.z - c.z;
    const near = cullAllowed && (dx * dx + dy * dy + dz * dz) < c.distSq;
    if (c.g.visible !== near) c.g.visible = near;
  }

  if (!introActive && camWorldPos.y < 850) {
    const distSangXZ = Math.hypot(camWorldPos.x - 4950, camWorldPos.z + 350);
    if (distSangXZ < 1350) {
      if (!sanguinetHdPromise && $('bldg')?.checked && !isLakeOnly()) ensureSanguinetHdPack();
      if (!sangOrthoRequested) {
        sangOrthoRequested = true;
        requestDataPart('sang', true);
      }
    }
  }

  // Au-delà de 480 m d'altitude, les piétons/cyclistes sont masqués ; idleGate endort la boucle quand la caméra est immobile même à TOWN
  const livingClose = Boolean(sanguinetLivingWorld) && camWorldPos.y < 480 && Boolean(sanguinetLivingWorld.root.parent?.visible);
  if (sanguinetLivingWorld && sanguinetLivingWorld.root.visible !== livingClose) sanguinetLivingWorld.root.visible = livingClose;
  const studioAnimActive = Boolean(editionsWorkspace?.isStudioAnimActive?.());
  const busyNow = Boolean(
    tourActive || walking || sandboxDriving || xrPresenting || camMoved || introActive || flying || sunActive || ngfAnim || dryAnim || tweening || specAnimating || studioAnimActive
    || cursor3D.group.visible || clickPing.group.visible || Math.abs(viewShiftWant - viewShift) > 0.25
  );
  if (!xrPresenting && !idleGate.shouldRender(t, busyNow)) return;

  const sec = t / 1000;
  waterU.uTime.value = 0; // eau figée : plus de vagues ni de clapot animé
  uniforms.uTime.value = sec;
  if (farCull[3]?.g.visible) {
    sanguinetForestLayer.updateWind(sec);
    sanguinetGrassLayer.update(sec);
  }
  if (APP_SCOPE.birds && (!introActive || introCtrl?.isStratumStarted?.('life'))) {
    bayWildlife.update(Math.min(dt, 50) / 1000, sec, camWorldPos, isLakeOnly());
  }
  if (!introActive && livingClose) {
    const hVal = $('hour') ? +$('hour').value : 14;
    const isEve = hVal < 7.5 || hVal > 18.8;
    sanguinetLivingWorld.update(Math.min(dt, 50) / 1000, camWorldPos, isEve, { vehicleAvoid: sandboxDriving });
    const nightKey = `${isEve ? 1 : 0}:${sanguinetHdDone ? 1 : 0}`;
    if (nightKey !== lastNightKey) {
      lastNightKey = nightKey;
      const nightLvl = isEve ? 0.85 : 0.12;
      sanguinetLakeside?.setNightGlow?.(isEve ? 0.85 : 0.15);
      sanguinetVille?.setNightGlow?.(nightLvl);
      placeMairieHD?.setNightGlow?.(nightLvl);
      placeDuMarcheHD?.setNightGlow?.(nightLvl);
      sanguinetStreetScenery?.setNightGlow?.(nightLvl);
      sanguinetRealHouses?.setNightGlow?.(nightLvl);
      leSherlock?.setNightGlow?.(nightLvl);
      sanguinetAssetsHD?.setNightGlow?.(nightLvl);
    }
  }
  if (env.skyObj.visible && !introActive) env.updateClouds(sec);
  if (!introActive) roadsLayer.updateLod(camWorldPos);
  cursor3D.update(sec, activeCam);
  clickPing.update(activeCam);
  const movingNow = isDragging || camMoved || flying;
  // Pendant l'intro : tuiles verrouillées à 40 m (zéro allocation d'index en vol, fragment shader 5 m net)
  // En navigation : recalcul uniquement quand la caméra bouge ou juste après l'arrêt, sans jamais allouer stride 1 en plein drag
  if (tourActive || introActive || movingNow || performance.now() - lastCamMoveT < 350) {
    const lockIntroLow = introActive && !introCtrl.isFillPhase();
    setTerrainDetail(
      tourActive || PHONE || lockIntroLow || (terrainHalf ? camWorldPos.y > 480 : camWorldPos.y > 580),
      lockIntroLow,
      tourActive || movingNow || quality.state.integrated
    );
  }
  if (farCull[2].g.visible) catonScenery.update(sec, camWorldPos);          // animations (bateaux, eau) seulement si visibles
  if (farCull[1].g.visible) beaurivageScenery.update(sec, camWorldPos);
  if (farCull[0].g.visible) sanguinetPortsScenery.update(sec, camWorldPos);
  if (!introActive || introCtrl?.isObjectStarted?.(shoreFoliage.group)) {
    shoreFoliage.update(sec, camWorldPos);
  }
  if (introActive && !introCtrl?.isObjectStarted?.(cityLayers?.root)) {
    cityLayers?.update(sec, HOME.pos, false);
    if (cityLayers?.root) cityLayers.root.visible = false;
  } else {
    cityLayers?.update(sec, camWorldPos, isLakeOnly() || Boolean($('decor') && !$('decor').checked));
  }
  if (lakeDecor) {
    if (!introActive) {
      const decorWant = !isLakeOnly() && (!$('decor') || $('decor').checked) && !isDecorFarHome();
      if (lakeDecor.root.visible !== decorWant) lakeDecor.setVisible(decorWant);
      if (decorWant) lakeDecor.update(camWorldPos, sec);
    } else if (lakeDecor.root.visible) {
      lakeDecor.update(camWorldPos, sec);
    }
  }

  const azStr = THREE.MathUtils.radToDeg(ctl.getAzimuthalAngle()).toFixed(1);
  if (azStr !== compassNeedle._az) {
    compassNeedle.style.transform = `rotate(${azStr}deg)`;
    compassNeedle._az = azStr;
  }
  if (!introActive && !tourActive) {
    zoneNav?.setCameraPose(camWorldPos, xrPresenting ? camWorldPos : ctl.target);
    env.setActiveCamera?.(activeCam);
    if (!isDragging || xrPresenting) {
      env.updateShadowFocus(camWorldPos, xrPresenting ? camWorldPos : ctl.target);
    }
  }

  if (!xrPresenting && !introActive && poiRoot.style.display !== 'none') {
    // Synchroniser matrixWorldInverse avant project(activeCam) pour éviter 1 frame de décalage/glissement sur les boutons POI
    activeCam.updateMatrixWorld();
    if (!isDragging && (!hudRects.length || t - hudRectsT > 1200)) refreshHudRects(t);
    const showArcheo = isArcheoOn();
    // Audit (24/11) : sur téléphone les repères proches se recouvraient. Une étiquette qui en chevauche une déjà placée
    // est masquée ; elle revient dès qu'il y a la place (zoom). Archéologie d'abord quand la couche est affichée.
    const placed = [];
    if (!poiRoot._archeoFirst) poiRoot._archeoFirst = [...poiItems.filter(p => p.isArcheo), ...poiItems.filter(p => !p.isArcheo)];
    const order = showArcheo ? poiRoot._archeoFirst : poiItems;
    const toMeasure = [];
    for (const item of order) {
      let visible = (!specialistCtrl || specialistCtrl.shouldShowPoi(item)) && !(item.isArcheo && !showArcheo)
        && !(item.isVisitePortal && (profileCtrl.getCurrent() !== 'visite' || isLakeOnly() || activeCam.position.distanceTo(item.pos) > 3200))
        && !(item.isCafeGame && (isLakeOnly() || activeCam.position.distanceTo(item.pos) > 2600))
        && !(item.isMuseeHist && (isLakeOnly() || activeCam.position.distanceTo(item.pos) > 3200))
        && !(activeCam.position.y < 28 && ((!item.isVisitePortal && !item.isCafeGame && !item.isMuseeHist) || activeCam.position.distanceTo(item.pos) > 160))
        && !(activeCam.position.y < 80 && activeCam.position.distanceTo(item.pos) > 320);
      let x = 0, y = 0, dx = 0, dy = 0;
      if (visible) {
        projV.copy(item.pos).project(activeCam);
        visible = projV.z < 1 && projV.x >= -1.02 && projV.x <= 1.02 && projV.y >= -1.02 && projV.y <= 1.02;
        x = (projV.x * 0.5 + 0.5) * innerWidth;
        y = (-projV.y * 0.5 + 0.5) * innerHeight;
      }
      if (visible) {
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
      }
      if (visible) {
        if (!item.w) toMeasure.push(item);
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
    if (toMeasure.length) {
      for (let i = 0; i < toMeasure.length; i++) {
        const item = toMeasure[i];
        item.w = item.el.offsetWidth;
        item.h = item.el.offsetHeight;
      }
    }
  }

  if (!xrPresenting) {
    quality.frame(dt, t, Boolean(introActive || flying || sunActive || ngfAnim || dryAnim || tweening));
    const camDistTs = activeCam.position.distanceTo(ctl.target);
    const camHorizTs = Math.hypot(activeCam.position.x - ctl.target.x, activeCam.position.z - ctl.target.z);
    const camPitchTs = Math.atan2(Math.max(0, activeCam.position.y - ctl.target.y), Math.max(1, camHorizTs));
    const postCtx = {
      camY: activeCam.position.y,
      camDist: camDistTs,
      pitchRad: camPitchTs,
      hour: +($('hour')?.value || HOME_HOUR),
      walking: Boolean(walking || sandboxDriving),
      isOrtho: camRig.isOrtho(),
      isLakeOnly: isLakeOnly(),
      introActive,
      introReveal: Boolean(introCtrl?.isRevealPhase?.()),
    };
    if (postComposer?.isReady()) {
      postComposer.update(postCtx, dt);
    } else if (!tiltShiftDisposed) {
      tiltShift.update(postCtx, dt);
    }
  }
  const tRender0 = performance.now();
  renderMainFrame();
  const renderMsNow = performance.now() - tRender0;
  editionsWorkspace?.stepTelemetry?.(dt, t);
  psConsole.tick(renderMsNow, renderer, quality.state, busyNow, camWorldPos);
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
      const aud = auditScenePerformance(scene);
      const warnTag = (aud.transmissionMats || aud.doublePassTransparent)
        ? ` · WARN trans:${aud.transmissionMats} 2pass:${aud.doublePassTransparent}`
        : ` · cast:${aud.shadowCasters} · 0 trans`;
      perfEl.textContent = `${fps} FPS${modeTag} · ${cpuMs} ms · ${_backendLabel} · PR ${qs.pixelRatio.toFixed(2)} (${renderer.domElement.width}×${renderer.domElement.height})\n${ri.calls} draws · ${(ri.triangles / 1000).toFixed(0)}k tri · ${rm.geometries} geo · ${rm.textures} tex · ${renderer.info.programs?.length || 0} prog${warnTag}`;
      perfFrames = 0; perfRenderMs = 0; perfLastT = nowP;
    }
  }
});

addEventListener('pagehide', () => {
  renderer.setAnimationLoop(null);
  ctl.dispose();
  lakeXR?.dispose?.();
  env.dispose();
  ignBuildings.dispose();
  cursor3D.dispose();
  if (!tiltShiftDisposed) {
    tiltShift.dispose();
    tiltShiftDisposed = true;
  }
  postComposer?.dispose?.();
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
  sanguinetQuartiersHD?.dispose?.();
  sanguinetPatrimoine?.dispose?.();
  sanguinetCadastrePlots?.dispose?.();
  rueGrandsLacs?.dispose?.();
  leSherlock?.dispose?.();
  sanguinetAssetsHD?.dispose?.();
  placeMairieHD?.dispose?.();
  placeDuMarcheHD?.dispose?.();
  sanguinetStreetScenery?.dispose?.();
  sanguinetRealHouses?.dispose?.();
  rueEglise?.dispose?.();
  sanguinetVille?.dispose?.();
  sanguinetLakeside?.dispose?.();
  sanguinetLivingWorld?.dispose?.();
  townSidewalks?.dispose?.();
  lakeRocksHD?.dispose?.();
  lakeShorePropsHQ?.dispose?.();
  campingOreades?.dispose?.();
  catonScenery.dispose?.();
  beaurivageScenery.dispose?.();
  sanguinetPortsScenery.dispose?.();
  sanguinetForestLayer.dispose?.();
  retroFoliage?.dispose?.();
  cityLayers?.dispose?.();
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
  grassDetailTex.dispose();
  uniforms.uGrassDetail.value?.dispose?.();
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
    if (hdPR > prevPR) {
      renderer.setPixelRatio(hdPR);
      postComposer?.setSize?.(innerWidth, innerHeight, hdPR);
    }
    renderMainFrame();

    const srcCv = renderer.domElement;
    const outCv = document.createElement('canvas');
    outCv.width = srcCv.width;
    outCv.height = srcCv.height;
    const ctx = outCv.getContext('2d');
    ctx.drawImage(srcCv, 0, 0);
    if (hdPR !== prevPR) {
      renderer.setPixelRatio(prevPR);
      postComposer?.setSize?.(innerWidth, innerHeight, prevPR);
    }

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
const yieldMacro = (ms = 16) => new Promise(r => setTimeout(r, ms));
const waitTransitionIdle = async (maxWaitMs = 2400) => {
  await waitUnpaused();
  const t0 = performance.now();
  while (
    (tweens.active || camFlight.active || Boolean(ngfAnim) || Boolean(dryAnim) || isDragging || (performance.now() - lastCamMoveT < 900))
    && performance.now() - t0 < maxWaitMs
  ) {
    await yieldMacro(40);
    await waitUnpaused();
  }
};
let orthoQueue = Promise.resolve();
const queueOrthoUpload = (tex, bmp, flag) => {
  orthoQueue = orthoQueue.then(async () => {
    await waitTransitionIdle();
    await yieldMacro(16);
    await waitTransitionIdle();
    setOrtho(tex, bmp, flag);
    await yieldMacro(16);
  });
  return orthoQueue;
};
registerAppliers({
  decor: async () => {
    // À HOME (> 2,2 km), lakeDecor est masqué par isDecorFarHome() : diffère le téléchargement/construction 19 Mo
    // tant que la caméra reste au-dessus du panorama initial (réveille immédiatement dès approche baie/bourg).
    while (isDecorFarHome() && enteredAt > 0 && performance.now() - enteredAt < 12000) {
      await yieldMacro(350);
    }
    const [{ loadDecorModels }, landmarksMod, { createLakeDecor }] = await Promise.all([
      import('./decorAssets.js'),
      import('./landmarks.js'),
      import('./lakeDecor.js'),
    ]);
    const { loadLandmarks, loadingTelemetry } = landmarksMod;
    if (loadingTelemetry) globalThis.__loadingTelemetry = loadingTelemetry;
    const [models, marine, landmarks] = await Promise.all([
      loadDecorModels(),
      fetchT('/data/marine.json', 'decor').then(r => r.json()).catch(() => null),   // pontons et balisage OSM
      loadLandmarks().catch(() => ({})),                                              // monuments texturés (église, poste de secours)
    ]);
    await waitTransitionIdle(4000);
    await yieldMacro(16);
    const dec = createLakeDecor(scene, {
      models, landmarks, toXZ, sampleSdfAt, sampleGroundYAt, sampleSurfaceYAt, sampleRawDepthAt, getWaterY,
      roads: roadsCyclewaysData, buildings: buildingsData, marine, skipBeaurivage: true,
    });
    lakeDecorDone = true;
    releaseDeferredGeoData();
    dec.setVisible(false);
    await waitTransitionIdle(4000);
    await yieldMacro(20);
    dec.upgradePirogues();
    await yieldMacro(20);
    dec.upgradeReeds();                         // roselières de Caton et Beau Rivage
    await waitTransitionIdle(4000);
    await yieldMacro(16);
    lakeDecor = dec;
    if (landmarksHdRoot) landmarksHdRoot.visible = false;
    const showDec = !isLakeOnly() && (!$('decor') || $('decor').checked) && !isDecorFarHome();
    if (showDec) {
      lakeDecor.update(cam.position, performance.now() / 1000);
      await renderer.compileAsync(dec.root, cam, scene).catch(() => {});
    }
    lakeDecor.setVisible(showDec);
    await yieldMacro(16);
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
    await waitTransitionIdle(4000);
    const img = await gridImageAsync(g);
    await waitTransitionIdle(4000);
    await yieldMacro(16);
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
const cityLayers = createCityLayers(scene, {
  sdf,
  relief: reliefRaw,
  nx,
  nz,
  cell,
  xmin,
  zmin,
  getExag: () => exag,
  getWaterY,
  sampleSurfaceYAt,
});
// Lance immédiatement la génération Worker des tuiles forestières autour de HOME pendant le chargement du pack HD
cityLayers?.update(0.3, HOME.pos, false);
const _bootDomain = _bootParams.get('domaine');
const _needMetiersBoot = _fixedEdition === 'metiers' || _bootSpace === 'metiers' || Boolean(_bootDossierToken) || Boolean(_bootDomain);
const _needMvsBoot = _isConduireMod || Boolean(_bootVeh);
const _willSkipIntro = hasSharedCam || Boolean(_bootDossierToken) || Boolean(_bootPackParam) || _isConduireMod || Boolean(_bootVeh) || _fixedEdition === 'studio' || _fixedEdition === 'metiers' || REDUCED_MOTION;

const bootUiPromises = [];
if (_needMetiersBoot) {
  bootUiPromises.push(
    ensureMetiersHub().then(({ hubPanel: hp }) => {
      if (_bootDomain && (_fixedEdition === 'metiers' || _bootSpace === 'metiers')) hp.setDomain(_bootDomain);
    })
  );
} else if (_needMvsBoot) {
  bootUiPromises.push(ensureMultiVehicleSandbox());
} else {
  bootUiPromises.push(ensureEditionsWorkspace());
}
if (!_willSkipIntro) bootUiPromises.push(ensureIntroCtrl());
await Promise.all(bootUiPromises);

const enterLake = (wireState = null, profileId = 'visite') => {
  performance.mark('lac-interactif');
  entered = true;
  enteredAt = performance.now();
  lastT = enteredAt;
  if (loadEl) loadEl.classList.add('done');
  const targetProfile = _bootDossierToken && !_fixedEdition && !_bootSpace
    ? 'metiers'
    : _bootPackParam && !_fixedEdition && !_bootSpace
      ? 'studio'
      : _isConduireMod && !_fixedEdition
        ? 'fun'
        : profileId;
  const applied = profileCtrl.apply(targetProfile, { openProjectCard: false });
  photoLand(0, false);
  if (_bootDossierToken) {
    setTimeout(() => {
      ensureMetiersHub().then(({ hubPanel: hp }) => hp?.openSharedDossier?.(_bootDossierToken, { autoPresent: _bootAutoPres }));
    }, 180);
  }
  if (_bootPackParam) {
    setTimeout(() => {
      Promise.all([import('./hub/studioFormats.js'), ensureEditionsWorkspace()])
        .then(([{ decodePackFromUrlParam }, ew]) => {
          const pack = decodePackFromUrlParam(_bootPackParam);
          if (pack) ew?.loadStudioPack?.(pack);
        })
        .catch(() => {});
    }, 180);
  }
  if (_isConduireMod || _bootVeh) {
    ensureSanguinetHdPack();
    sangOrthoRequested = true;
    requestDataPart('sang', true);
    if (multiVehicleSandbox) {
      multiVehicleSandbox.enter(_bootVeh || 'drive', { startRegatta: _bootRace });
      env.updateShadowFocus(cam.position, ctl.target, true);
    } else {
      ensureMultiVehicleSandbox().then(mvs => {
        mvs.enter(_bootVeh || 'drive', { startRegatta: _bootRace });
        env.updateShadowFocus(cam.position, ctl.target, true);
      });
    }
  }
  if (_willSkipIntro) {
    const _bootLens = _bootParams.get('lens');
    if (_bootLens) camRig.setLens(_bootLens);
    document.body.classList.remove('intro');
    setTerrainDetail(PHONE, false, false);
    if (!introCtrl.isActive()) syncSceneryVisibility(true);
    env.updateShadowFocus(cam.position, ctl.target, true);
    renderer.shadowMap.needsUpdate = true;
    updateViewShiftWant();
    if (loadEl && !loadEl.hidden && getComputedStyle(loadEl).display !== 'none') {
      loadEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: 'ease', fill: 'forwards' }).onfinish = () => {
        loadEl.remove();
        if (!introCtrl.isActive()) setLoaderPaused(false);
      };
    } else {
      loadEl?.remove?.();
      if (!introCtrl.isActive()) setLoaderPaused(false);
    }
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
  if (loadEl && !loadEl.hidden && getComputedStyle(loadEl).display !== 'none') {
    loadEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease', fill: 'forwards' }).onfinish = () => loadEl.remove();
  } else {
    loadEl?.remove?.();
  }
};
// Section « Données » du panneau : les mêmes parties, pour compléter le lac après l'entrée
mountPartsList($('data-parts'));
mountSummary($('data-state'));
// Préchargement complet des quartiers HD, monuments, Place du Marché, textures PBR et végétation AVANT ouverture
setLoaderPaused(false);
loadScreen.setStage('bourg', 'Chargement du bourg HD, Place du Marché & monuments…', 0.68);
await yieldFrame();
await ensureSanguinetHdPack((stage, label, frac) => loadScreen.setStage(stage, label, frac));
loadScreen.setStage('textures', 'Textures PBR, végétation & modèles 3D…', 0.90);
await yieldFrame();

// Préchauffage GPU complet : tous les groupes HD + textures + post-traitement TSL sont compilés AVANT de fermer le loader
// (supprime 100 % des gels WebGPU pendant l'intro, l'Acte IV et l'arrivée sur HOME)
loadScreen.setStage('shaders', 'Compilation des pipelines WebGPU & transfert textures GPU…', 0.94);
await yieldFrame();
await mountPostComposerOnce();
const cleanupFxWarmup = introCtrl?.prewarmFx?.();

// Pré-alloue les buffers d'index 10 m (stride 1) des tuiles proches de HOME et finalise le packing Worker cityLayers
setTerrainDetail(PHONE, false, false);
for (let w = 0; w < 10; w++) {
  cityLayers?.update(0.6 + w * 0.05, HOME.pos, false);
}

for (const c of farCull) c.g.visible = true;
if (archeo?.root) archeo.root.visible = true;
if (sanguinetLivingWorld?.root) sanguinetLivingWorld.root.visible = true;
if (ignBuildings?.mesh) ignBuildings.mesh.visible = true;
roadsLayer?.setVisible?.(true);
sanguinetQuartiersHD?.setVisible?.(true);
if (cityLayers?.root) cityLayers.root.visible = true;

// Version sans arbres (APP_SCOPE.trees=false) : les grappes d'arbres instanciés ne sont ni dessinées ni compilées
if (!OPT.arbres) {
  const TREE_NAME = /Trees?LOD|ForestLOD|TreeLod|\(autumn\)|ez-(crown|trunk)|Pine|Oak|Hornbeam|Poplar|Birch|Willow|Plane_tree/i;
  const TREE_MAT = /^(needles|leaves|bark)/i;
  const hideTrees = () => scene.traverse(o => {
    if (o.visible === false) return;
    if (o.isLOD ? TREE_NAME.test(o.name) : (o.isMesh && (TREE_NAME.test(o.name || '') || [].concat(o.material || []).some(m => TREE_MAT.test(m?.name || ''))))) o.visible = false;
  });
  hideTrees();
  // les arbres du pack et du décor arrivent parfois après : on repasse quelques fois
  for (const ms of [1500, 5000, 12000]) setTimeout(hideTrees, ms);
}

// Upload explicite de toutes les textures chargées vers le GPU pendant l'écran de chargement
const texQueue = [];
if (typeof renderer.initTexture === 'function') {
  const seenTex = new Set();

  const mapKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'aoMap', 'emissiveMap', 'alphaMap'];
  scene.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      for (const k of mapKeys) {
        const tex = m[k];
        if (tex && tex.isTexture && tex.image && !seenTex.has(tex)) {
          seenTex.add(tex);
          texQueue.push(tex);
        }
      }
    }
  });
}

// Upload des textures par tranches de ~8 ms : la boucle synchrone bloquait le fil principal (et l'animation du portail) plusieurs secondes
if (texQueue.length) {
  const yieldTask = () => new Promise(res => { const ch = new MessageChannel(); ch.port1.onmessage = () => res(); ch.port2.postMessage(0); });
  let sliceStart = performance.now();
  for (const tex of texQueue) {
    try { renderer.initTexture(tex); } catch {}
    if (performance.now() - sliceStart > 8) { await yieldTask(); sliceStart = performance.now(); }
  }
}
await renderer.compileAsync(scene, cam).catch(() => {});
loadScreen.setStage('shaders', 'Préparation des passes d’ombres & post-traitement 3D…', 0.98);
await yieldFrame();
env.updateShadowFocus(cam.position, ctl.target, true);
renderer.shadowMap.needsUpdate = true;
renderer.render(scene, cam);
postComposer?.prewarm?.(scene, camRig.getActiveCamera());
cleanupFxWarmup?.();
await renderer.backend?.device?.queue?.onSubmittedWorkDone?.()?.catch?.(() => {});
await nextFrame();

for (const c of farCull) {
  c.g.visible = Math.hypot(cam.position.x - c.x, cam.position.y, cam.position.z - c.z) < c.dist;
}
if (archeo?.root && Math.hypot(cam.position.x - 2780, cam.position.z + 1200) >= 2700) {
  archeo.root.visible = false;
}
if (isDecorFarHome() && lakeDecor) lakeDecor.setVisible(false);
setLoaderPaused(true);
loadScreen.sceneReady(enterLake);
baseReady();
