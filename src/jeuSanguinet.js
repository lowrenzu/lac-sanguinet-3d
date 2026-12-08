import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement
import './buttonSystem.css'; // thème « Portail » commun (boutons, panneaux, aucune graisse grasse)
// Sanguinet Drive 3D — GTA Edition (terrain 100 % Sanguinet, Sky + PMREM IBL, garage 10 voitures + peintures, radar GTA)
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { calibrateSkyVisuals } from './environment.js';
import { fetchT } from './dataLoader.js';
import { createAsphaltSurface } from './surfaces.js';
import { applyPoliigonPbr, applyPoliigonNormalRough, getSharedCanalTileTextures } from './pbrTextures.js';
import {
  PHARMACIE_POS, LE_SHERLOCK_POS, MUSEE_LAC_POS, RUE_EGLISE_CENTER, SANGUINET_VILLE_CENTER,
  isCafeDuLacBuilding, isMuseeDuLacBuilding, isSanguinetCenterBuilding, isRueGrandsLacsBuilding,
  isExtraCenterBuilding, isRueEgliseBuilding, isSanguinetVilleBuilding,
  isSanguinetLakesideBuilding, isOreadesBuilding, isReplacedBuilding, isNauticalClubBuilding, isPlaceMairieBuilding,
} from './buildingFilters.js';
import { makeCollisionIndex, makeObstacleIndex, nearestRoad, integrateSpeed } from './explorerPhysics.js';
import { vehicle, GARAGE_CARS } from './explorerVehicles.js';
import { createSpatialVehicleAudio } from './spatialVehicleAudio.js';
import { classifyRealHouseFootprint, createRoadPointLookup, mountRealHouses } from './houseFleetAssets.js';
import { createTerrainGroundTilesMaterial } from './groundTilesPbr.js';
import { createCsmRig, patchSceneForCsm, syncCsmAmbience, disposeCsmRig } from './csmBridge.js';

const CREDIT_AGRICOLE_POS = { x: 4935.92, z: -356.95 };
const submitArcadeScore = payload => import('./hub/supabaseClient.js').then(m => m.submitArcadeScore(payload)).catch(() => {});

const $ = id => document.getElementById(id);
const setLoad = (txt, frac) => {
  if ($('lg-txt')) $('lg-txt').textContent = txt;
  if ($('lg-fill')) $('lg-fill').style.transform = `scaleX(${Math.max(0.05, Math.min(1, frac))})`;
};

let toastT = null;
const showToast = msg => {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), 2500);
};

// Terrain de jeu 100 % concentré sur le Centre-Ville HD de Sanguinet (Intermarché -> Grands Lacs -> Mairie -> Église)
const PLAY_BOUNDS = { x0: 4475, x1: 5205, z0: -550, z1: 35 };
// Marge visuelle autour du centre-ville (+280 m) pour garder un horizon boisé et bâti naturel sans vide aux entrées de bourg
const inSanguinet = (x, z) => x >= PLAY_BOUNDS.x0 - 280 && x <= PLAY_BOUNDS.x1 + 280 && z >= PLAY_BOUNDS.z0 - 280 && z <= PLAY_BOUNDS.z1 + 280;
const inCenterDrive = (x, z) => x >= PLAY_BOUNDS.x0 && x <= PLAY_BOUNDS.x1 && z >= PLAY_BOUNDS.z0 && z <= PLAY_BOUNDS.z1;

const PLACES = [
  { name: '☕ Café du Lac · Place de la Mairie', x: 4963, z: -306, col: '#fbbf24' },
  { name: '💊 Pharmacie de Sanguinet', x: PHARMACIE_POS.x, z: PHARMACIE_POS.z, col: '#22c55e' },
  { name: '🏦 Crédit Agricole · Place de la Mairie', x: CREDIT_AGRICOLE_POS.x, z: CREDIT_AGRICOLE_POS.z, col: '#0ea5e9' },
  { name: '🏛️ Mairie & Musée du Lac', x: 4905, z: -328, col: '#38bdf8' },
  { name: '🏊 Clos du Musée · Résidence & Piscine', x: 5062, z: -262, col: '#38bdf8' },
  { name: '🥐 Chez Guillaume · Route de Cazaux', x: 4815, z: -314, col: '#f59e0b' },
  { name: '⛪ Église Saint-Sauveur', x: 5130, z: -487, col: '#f8fafc' },
  { name: '🎭 L\'Amassa · Place du Marché', x: 4867, z: -113, col: '#a855f7' },
  { name: '🏫 École de Sanguinet · City-Stade', x: 4968, z: -153, col: '#38bdf8' },
  { name: '🍺 Le Bargaim · Av. des Grands Lacs', x: 4814, z: -211, col: '#f59e0b' },
  { name: '🥖 Le Fournil de Losa · Av. Grands Lacs', x: 4808, z: -168, col: '#fbbf24' },
  { name: '🛍️ Galerie des Grands Lacs', x: 4771, z: -166, col: '#ec4899' },
  { name: '🔧 Garage des Grands Lacs · Lavage', x: 4681, z: -64, col: '#0ea5e9' },
  { name: '🛒 Intermarché SUPER · Station 24/24', x: 4568, z: -102, col: '#ef4444' },
  { name: '🍕 Le Kiosque à Pizzas · Av. Grands Lacs', x: 4531, z: -137, col: '#f97316' },
  { name: '🍺 Le Sherlock · 167 Av. Grands Lacs', x: LE_SHERLOCK_POS.x, z: LE_SHERLOCK_POS.z, col: '#f59e0b' },
];

// Profil mobile / tactile : budget GPU allégé (BasicShadowMap 1024, sans MSAA/Bloom lourd par défaut, LOD mobile)
const IS_MOBILE = matchMedia('(max-width: 860px), (pointer: coarse)').matches;

// Renderer & Scene (60 FPS : pixelRatio calibré, ACES Filmic, ombres figées sur demande)
const renderer = new THREE.WebGLRenderer({ antialias: !IS_MOBILE, powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = false;
if (import.meta.env.DEV) renderer.debug.checkShaderErrors = true;
const IS_INTEGRATED_GPU = (() => {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    return /intel|iris|uhd|hd graphics|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic/.test(name)
      && !/nvidia|geforce|quadro|rtx|radeon rx|arc a\d/.test(name);
  } catch {
    return false;
  }
})();
const SH_MAP_SIZE = (IS_MOBILE || IS_INTEGRATED_GPU) ? 1024 : 2048;
const MAX_PR = IS_MOBILE ? 1.25 : (IS_INTEGRATED_GPU ? 1.5 : 2.0);
const MAX_ANISO = Math.min((IS_MOBILE || IS_INTEGRATED_GPU) ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PR));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = IS_MOBILE ? THREE.BasicShadowMap : THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const fog = new THREE.FogExp2('#bed8ef', 0.00020);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.35, 1450);

// Post-processing WebGL (threejs-postprocessing) : MSAA 4× + GTAO demi-res + Bloom subtil + SMAA + étalonnage filmique
const USE_GTAO = !IS_MOBILE && !IS_INTEGRATED_GPU;
let bloomRT = null, composer = null, gtaoPass = null, bloomPass = null, smaaPass = null, sanitizeHdrPass = null, postInitPromise = null;
async function initPostProcessing() {
  if (composer) return composer;
  if (!postInitPromise) {
    const msaaSamples = IS_MOBILE ? 0 : Math.min(4, renderer.capabilities.maxSamples || 4);
    const useSmaa = msaaSamples === 0;
    postInitPromise = Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      useSmaa ? import('three/addons/postprocessing/SMAAPass.js') : Promise.resolve(null),
      import('three/addons/postprocessing/OutputPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
      USE_GTAO ? import('three/addons/postprocessing/GTAOPass.js') : Promise.resolve(null),
    ]).then(([
      { EffectComposer },
      { RenderPass },
      { UnrealBloomPass },
      smaaMod,
      { OutputPass },
      { ShaderPass },
      gtaoMod,
    ]) => {
      bloomRT = new THREE.WebGLRenderTarget(innerWidth, innerHeight, {
        type: THREE.HalfFloatType,
        samples: msaaSamples,
      });
      composer = new EffectComposer(renderer, bloomRT);
      const renderPass = new RenderPass(scene, camera);
      if (USE_GTAO && gtaoMod?.GTAOPass) {
        const gtaoW = Math.max(1, Math.round(innerWidth * 0.5));
        const gtaoH = Math.max(1, Math.round(innerHeight * 0.5));
        gtaoPass = new gtaoMod.GTAOPass(scene, camera, gtaoW, gtaoH);
        gtaoPass.output = gtaoMod.GTAOPass.OUTPUT.Default;
        gtaoPass.blendIntensity = 0.52;
        gtaoPass.updateGtaoMaterial({
          radius: 0.95,
          distanceExponent: 1.5,
          thickness: 1.4,
          distanceFallOff: 0.85,
          scale: 1.15,
          samples: 12,
          screenSpaceRadius: false,
        });
        gtaoPass.updatePdMaterial({
          lumaPhi: 10,
          depthPhi: 2.0,
          normalPhi: 3.0,
          radius: 6,
          radiusExponent: 2,
          rings: 2,
          samples: 8,
        });
        const origGtaoSetSize = gtaoPass.setSize.bind(gtaoPass);
        gtaoPass.setSize = (w, h) => origGtaoSetSize(
          Math.max(1, Math.round(w * 0.5)),
          Math.max(1, Math.round(h * 0.5))
        );
        gtaoPass._overrideVisibility = function () {
          const cache = this._visibilityCache;
          this.scene.traverse(object => {
            if (!object.visible) return;
            const skipMat = object.isMesh && object.material && !Array.isArray(object.material)
              && object.material.transparent && !object.material.depthWrite;
            if (object.isPoints || object.isLine || object.isLine2 || object.userData?.noGtao || skipMat) {
              object.visible = false;
              cache.push(object);
            }
          });
        };
      }
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(innerWidth * 0.5)), Math.max(1, Math.floor(innerHeight * 0.5))),
        0.12,
        0.42,
        1.05
      );
      smaaPass = (useSmaa && smaaMod?.SMAAPass) ? new smaaMod.SMAAPass() : null;
      sanitizeHdrPass = new ShaderPass({
        uniforms: { tDiffuse: { value: null } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
          float cleanCh(float v){ return (v >= 0.0 && v <= 12.0) ? v : ((v > 12.0 && v < 65000.0) ? 12.0 : 0.0); }
          void main(){
            vec4 c = texture2D(tDiffuse, vUv);
            vec3 rgb = vec3(cleanCh(c.r), cleanCh(c.g), cleanCh(c.b));
            // Contraste filmique doux GTA 6 (ombres profondes propres + lumière chaude dorée + léger vignettage)
            vec3 graded = mix(rgb, rgb * rgb * (3.0 - 2.0 * clamp(rgb, 0.0, 1.0)), 0.14);
            graded *= mix(vec3(0.96, 0.99, 1.04), vec3(1.04, 1.01, 0.96), clamp(dot(graded, vec3(0.333)), 0.0, 1.0));
            vec2 vig = vUv - 0.5;
            graded *= clamp(1.0 - dot(vig, vig) * 0.16, 0.84, 1.0);
            gl_FragColor = vec4(max(graded, vec3(0.0)), (c.a >= 0.0 && c.a <= 1.0) ? c.a : 1.0);
          }`,
      });
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      if (gtaoPass) composer.addPass(gtaoPass);
      composer.addPass(sanitizeHdrPass);
      composer.addPass(bloomPass);
      if (smaaPass) composer.addPass(smaaPass);
      composer.addPass(outputPass);
      composer.setPixelRatio(Math.min(devicePixelRatio, MAX_PR));
      composer.setSize(innerWidth, innerHeight);
      return composer;
    });
  }
  return postInitPromise;
}
let bloomEnabled = !IS_MOBILE && !IS_INTEGRATED_GPU;
let userBloomOverride = null;
$('btn-bloom')?.classList.toggle('active', bloomEnabled);

// Vrai dôme atmosphérique Sky calibré (nuages dérivants + zéro surexposition ACES) + PMREM IBL dosé pour reflets carrosserie
const sky = new Sky();
sky.scale.setScalar(25000);
sky.matrixAutoUpdate = false;
sky.updateMatrix();
calibrateSkyVisuals(sky, {
  exposure: 0.16,
  horizonTint: '#e8b38e',
  lowSkyTint: '#c88ea4',
  cloudCoverage: 0.56,
  cloudDensity: 0.72,
  cloudElevation: 0.46,
  lowCostClouds: IS_INTEGRATED_GPU || IS_MOBILE,
});
if (sky.material.uniforms.showSunDisc) sky.material.uniforms.showSunDisc.value = 0;
sky.userData.noGtao = true;
scene.add(sky);

const skyEnvScene = new THREE.Scene();
const skyEnv = new Sky();
skyEnv.scale.setScalar(1000);
skyEnv.material.uniforms.showSunDisc.value = 0;
skyEnvScene.add(skyEnv);

// Anneaux spéculaires d'horizon + panneaux lumineux doux dans le PMREM pour de vrais reflets carrosserie & vitrines
const envBandGeo = new THREE.CylinderGeometry(380, 380, 56, 32, 1, true);
const envBandMat = new THREE.MeshBasicMaterial({ color: '#ffd9b0', side: THREE.BackSide });
const envBand = new THREE.Mesh(envBandGeo, envBandMat);
envBand.position.y = 44;
const envHighGeo = new THREE.CylinderGeometry(340, 340, 90, 24, 1, true);
const envHighMat = new THREE.MeshBasicMaterial({ color: '#8abbe6', side: THREE.BackSide });
const envHigh = new THREE.Mesh(envHighGeo, envHighMat);
envHigh.position.y = 148;
const envGndGeo = new THREE.SphereGeometry(420, 24, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
const envGndMat = new THREE.MeshBasicMaterial({ color: '#1b242c', side: THREE.BackSide });
const envGnd = new THREE.Mesh(envGndGeo, envGndMat);
skyEnvScene.add(envBand, envHigh, envGnd);
for (let pi = 0; pi < 6; pi++) {
  const ang = (pi / 6) * Math.PI * 2 + 0.35;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(58, 22), new THREE.MeshBasicMaterial({ color: pi % 2 === 0 ? '#ffe5be' : '#b4dcff', side: THREE.DoubleSide }));
  p.position.set(Math.cos(ang) * 280, 36 + (pi % 2) * 22, Math.sin(ang) * 280);
  p.lookAt(0, 20, 0);
  skyEnvScene.add(p);
}

const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
let envRT = null;

const hemi = new THREE.HemisphereLight('#b5cdef', '#243020', 0.68);
scene.add(hemi);
const USE_CSM = !IS_MOBILE;
const sun = new THREE.DirectionalLight('#ffb86e', 1.85);
sun.castShadow = true;
sun.shadow.mapSize.set(SH_MAP_SIZE, SH_MAP_SIZE);
sun.shadow.camera.near = 8;
sun.shadow.camera.far = 300;
const S_EXT = 54;
sun.shadow.camera.left = -S_EXT;
sun.shadow.camera.right = S_EXT;
sun.shadow.camera.top = S_EXT;
sun.shadow.camera.bottom = -S_EXT;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.045;
sun.shadow.radius = 2.4;
const csmRig = USE_CSM ? createCsmRig({
  camera,
  scene,
  cascades: IS_INTEGRATED_GPU ? 2 : 3,
  maxFar: 320,
  shadowMapSize: SH_MAP_SIZE,
  fade: true,
}) : null;
if (!csmRig) scene.add(sun, sun.target);

const sunVec = new THREE.Vector3();
const AMBIENCES = [
  { label: 'Plein Jour',  elev: 41.0, azim: -38, turb: 1.85, ray: 1.95, mie: 0.0020, mieG: 0.76, skyExp: 0.16, fog: '#c6daf0', fogDensity: 0.00022, lowSky: '#6eaee6', sunCol: '#ffeed4', sunI: 3.20, hemiSky: '#90bce8', hemiGnd: '#1e1c18', hemiI: 0.46, exp: 1.04, envI: 0.80, envBand: '#e8f4ff', envGnd: '#222620' },
  { label: 'Heure Dorée', elev: 16.5, azim: -68, turb: 2.50, ray: 2.15, mie: 0.0026, mieG: 0.78, skyExp: 0.16, fog: '#dfba96', fogDensity: 0.00030, lowSky: '#bd92a4', sunCol: '#ffb870', sunI: 2.35, hemiSky: '#b8d4f6', hemiGnd: '#2d3326', hemiI: 0.85, exp: 1.04, envI: 0.72, envBand: '#f2c89e', envGnd: '#262328' },
  { label: 'Nuit Néon',   elev: -2.0, azim: -74, turb: 1.50, ray: 0.60, mie: 0.0040, mieG: 0.82, skyExp: 0.12, fog: '#0b1426', fogDensity: 0.00042, lowSky: '#162848', sunCol: '#7ea8e6', sunI: 0.62, hemiSky: '#223c66', hemiGnd: '#0d1626', hemiI: 0.50, exp: 1.02, envI: 0.44, envBand: '#5ea4e6', envGnd: '#0b101a' },
];
let ambIdx = 0;
const getNightGlowLevel = () => (ambIdx === 2 ? 1.0 : (ambIdx === 1 ? 0.42 : 0.0));
let shadowDirty = true;
let windowGlowTarget = 0.10;
let genericWallMat = null;
let leSherlock = null;
let sanguinetAssetsHD = null;
let placeMairieHD = null;
let sanguinetVille = null;
let rueEglise = null;
let streetScenery = null;
let realHouses = null;
let gameWaterUniforms = null;

const _ambColH = new THREE.Color();
const _ambColL = new THREE.Color();
const _ambRgbTmp = { r: 0, g: 0, b: 0 };

const applyAmbience = idx => {
  ambIdx = idx % AMBIENCES.length;
  const a = AMBIENCES[ambIdx];
  if (userBloomOverride === null) {
    bloomEnabled = ambIdx >= 1 || (!IS_MOBILE && !IS_INTEGRATED_GPU);
    if (bloomEnabled && !composer) initPostProcessing();
    $('btn-bloom')?.classList.toggle('active', bloomEnabled);
  }
  windowGlowTarget = ambIdx === 2 ? 1.25 : ambIdx === 1 ? 0.38 : 0.0;
  const nightLvl = getNightGlowLevel();
  leSherlock?.setNightGlow?.(nightLvl);
  sanguinetAssetsHD?.setNightGlow?.(nightLvl);
  placeMairieHD?.setNightGlow?.(nightLvl);
  sanguinetVille?.setNightGlow?.(nightLvl);
  rueEglise?.setNightGlow?.(nightLvl);
  streetScenery?.setNightGlow?.(nightLvl);
  realHouses?.setNightGlow?.(nightLvl);
  const phi = THREE.MathUtils.degToRad(90 - Math.max(a.elev, 1.5));
  const theta = THREE.MathUtils.degToRad(a.azim);
  sunVec.setFromSphericalCoords(1, phi, theta).normalize();

  for (const sObj of [sky, skyEnv]) {
    const u = sObj.material.uniforms;
    u.sunPosition.value.copy(sunVec);
    u.turbidity.value = a.turb;
    u.rayleigh.value = a.ray;
    u.mieCoefficient.value = a.mie;
    u.mieDirectionalG.value = a.mieG;
  }
  const su = sky.material.uniforms;
  if (su.uSkyExposure) su.uSkyExposure.value = a.skyExp;
  _ambColH.set(a.fog); _ambColL.set(a.lowSky);
  if (su.uHorizonSrgb) { _ambColH.getRGB(_ambRgbTmp, THREE.SRGBColorSpace); su.uHorizonSrgb.value.set(_ambRgbTmp.r, _ambRgbTmp.g, _ambRgbTmp.b); }
  if (su.uLowSkySrgb) { _ambColL.getRGB(_ambRgbTmp, THREE.SRGBColorSpace); su.uLowSkySrgb.value.set(_ambRgbTmp.r, _ambRgbTmp.g, _ambRgbTmp.b); }
  sky.visible = a.elev > 0;
  scene.background = a.elev > 0 ? null : new THREE.Color('#091122');

  envBandMat.color.set(a.envBand);
  envHighMat.color.set(a.lowSky);
  envGndMat.color.set(a.envGnd);
  if (envRT) envRT.dispose();
  envRT = pmrem.fromScene(skyEnvScene, 0.035, 0.1, 1000);
  scene.environment = envRT.texture;
  scene.environmentIntensity = a.envI;

  fog.color.set(a.fog);
  fog.density = a.fogDensity ?? 0.00024;
  if (csmRig) {
    syncCsmAmbience(csmRig, { sunVec, color: a.sunCol, intensity: a.sunI });
  } else {
    sun.color.set(a.sunCol);
    sun.intensity = a.sunI;
  }
  hemi.color.set(a.hemiSky);
  hemi.groundColor.set(a.hemiGnd);
  hemi.intensity = a.hemiI;
  renderer.toneMappingExposure = a.exp;
  if (gameWaterUniforms) {
    gameWaterUniforms.uSunDir.value.copy(sunVec);
    gameWaterUniforms.uSunCol.value.set(a.sunCol);
    gameWaterUniforms.uSkyH.value.set(a.fog);
    gameWaterUniforms.uSkyZ.value.set(a.lowSky);
    gameWaterUniforms.uFogColor.value.set(a.fog);
    gameWaterUniforms.uFogDensity.value = fog.density;
    gameWaterUniforms.uDeepCol.value.set(ambIdx === 2 ? '#05192b' : ambIdx === 1 ? '#063d57' : '#084b68');
    gameWaterUniforms.uShallowCol.value.set(ambIdx === 2 ? '#0a3e54' : ambIdx === 1 ? '#0e7880' : '#12898e');
  }
  shadowDirty = true;
  if ($('btn-time')) $('btn-time').textContent = a.label.replace(/^[^\p{L}]+/u, '');
};
applyAmbience(0);

// Atlas architectural PBR 4 styles pour les maisons de Sanguinet (512 × 2048 : 4 bandes horizontales indépendantes
// permettant le tuilage libre sur X sans aucune couture d'atlas :
// 0 = Villa Landaise crépi pierre & volets rouge basque + porte chêne
// 1 = Villa Côte d'Argent enduit blanc & volets bleu océan + baie vitrée
// 2 = Maison Forestière soubassement pierre + bardage bois pin des Landes & volets vert forêt
// 3 = Villa Contemporaine enduit sable + parement brique claire & menuiseries gris anthracite)
function makeLandesFacadeTex(maxAniso = 8) {
  const W = 512, BAND = 512, H = BAND * 4;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const eCv = document.createElement('canvas'); eCv.width = W; eCv.height = H;
  const eCtx = eCv.getContext('2d');
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, W, H);

  let s = 2713;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  const STYLES = [
    { wall: '#efe6d5', plinth: '#bfb29f', shutter: '#7a2620', frame: '#f6f3ec', door: '#5c3824', timber: false, modern: false },
    { wall: '#f5f6f7', plinth: '#cbd0d6', shutter: '#35658a', frame: '#ffffff', door: '#2c4f6b', timber: false, modern: false },
    { wall: '#e8dcc8', plinth: '#a89882', shutter: '#2b5236', frame: '#f2ede2', door: '#4a3222', timber: true,  modern: false },
    { wall: '#ece5db', plinth: '#b8947c', shutter: null,      frame: '#272e36', door: '#363d47', timber: false, modern: true  },
  ];

  const winGlows = [
    ['#ffe3a3', '#f5a64c', 0.90],
    ['#ffd580', '#e88c38', 0.55],
    ['#ffe0a0', '#f0a046', 0.25],
    ['#ffe8b5', '#f7b458', 0.82],
  ];

  for (let stIdx = 0; stIdx < 4; stIdx++) {
    const st = STYLES[stIdx];
    const y0 = stIdx * BAND;

    // Fond enduit / bardage
    ctx.fillStyle = st.wall;
    ctx.fillRect(0, y0, W, BAND);

    if (st.timber) {
      // Bardage horizontal pin des Landes en partie haute + colombages verticaux
      ctx.fillStyle = '#8b5c38';
      ctx.fillRect(0, y0, W, 236);
      for (let py = y0; py < y0 + 236; py += 16) {
        const sh = Math.round((rnd() - 0.5) * 18);
        ctx.fillStyle = `rgb(${142 + sh},${94 + Math.round(sh * 0.7)},${58 + Math.round(sh * 0.5)})`;
        ctx.fillRect(0, py + 1, W, 13.5);
        ctx.fillStyle = 'rgba(32,16,8,0.36)';
        ctx.fillRect(0, py, W, 1.5);
      }
      ctx.fillStyle = '#6d4428';
      ctx.fillRect(0, y0 + 234, W, 10);
      for (const tx of [8, 252, 500]) ctx.fillRect(tx, y0 + 236, 10, 214);
    } else {
      // Bandeau d'étage mouluré en pierre claire
      ctx.fillStyle = 'rgba(120,108,92,0.18)';
      ctx.fillRect(0, y0 + 244, W, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(0, y0 + 240, W, 4);
    }

    // Grain minéral subtil
    for (let i = 0; i < 2400; i++) {
      const gx = rnd() * W, gy = y0 + rnd() * BAND;
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,252,245,0.07)' : 'rgba(78,66,52,0.06)';
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Génoise / ombre sous débord de toit en haut de chaque bande
    const eaveG = ctx.createLinearGradient(0, y0, 0, y0 + 42);
    eaveG.addColorStop(0, 'rgba(30,22,16,0.38)');
    eaveG.addColorStop(0.6, 'rgba(30,22,16,0.12)');
    eaveG.addColorStop(1, 'rgba(30,22,16,0)');
    ctx.fillStyle = eaveG;
    ctx.fillRect(0, y0, W, 42);

    // Soubassement pierre / brique + AO de sol en bas de chaque bande
    ctx.fillStyle = st.plinth;
    ctx.fillRect(0, y0 + 448, W, 64);
    if (st.modern) {
      // Parement brique claire sur le soubassement contemporain
      for (let by = y0 + 450; by < y0 + 510; by += 12) {
        const off = ((by / 12) | 0) % 2 ? 16 : 0;
        for (let bx = -16; bx < W; bx += 32) {
          ctx.strokeStyle = 'rgba(80,60,48,0.28)';
          ctx.strokeRect(bx + off, by, 31, 11);
        }
      }
    }
    const aoG = ctx.createLinearGradient(0, y0 + 462, 0, y0 + BAND);
    aoG.addColorStop(0, 'rgba(20,18,14,0)');
    aoG.addColorStop(1, 'rgba(20,18,14,0.44)');
    ctx.fillStyle = aoG;
    ctx.fillRect(0, y0 + 462, W, 50);

    // Rangée haute (étage : 2 fenêtres) + Rangée basse (RDC : 1 porte d'entrée / baie + 1 fenêtre !)
    const rows = [
      { wy: y0 + 78, isGround: false },
      { wy: y0 + 286, isGround: true },
    ];
    for (let r = 0; r < rows.length; r++) {
      const { wy, isGround } = rows[r];
      for (let c = 0; c < 2; c++) {
        const isDoorSlot = isGround && c === 0;
        const wx = c === 0 ? 66 : 302;

        if (isDoorSlot && !st.modern) {
          // Vraie porte d'entrée landaise avec perron pierre, encadrement, imposte vitrée et lanterne !
          const dw = 92, dh = 186, dx = wx + 10, dy = y0 + 312;
          ctx.fillStyle = '#cfc6b6';
          ctx.fillRect(dx - 10, dy - 8, dw + 20, dh + 10);
          ctx.fillStyle = st.door;
          ctx.fillRect(dx, dy, dw, dh);
          // Panneaux moulurés de porte
          ctx.strokeStyle = 'rgba(255,240,220,0.22)';
          ctx.lineWidth = 3;
          ctx.strokeRect(dx + 12, dy + 48, dw - 24, 54);
          ctx.strokeRect(dx + 12, dy + 114, dw - 24, 56);
          // Imposte vitrée lumineuse en haut de la porte
          ctx.fillStyle = '#263849';
          ctx.fillRect(dx + 10, dy + 10, dw - 20, 28);
          ctx.fillStyle = '#ffe29a';
          eCtx.fillStyle = 'rgba(255,214,130,0.75)';
          eCtx.fillRect(dx + 12, dy + 12, dw - 24, 24);
          // Petite applique extérieure chaude à côté de la porte
          ctx.fillStyle = '#222831';
          ctx.fillRect(dx + dw + 14, dy + 34, 10, 16);
          eCtx.fillStyle = '#ffbe66';
          eCtx.fillRect(dx + dw + 15, dy + 38, 8, 10);
          continue;
        }

        const ww = st.modern && isGround && c === 0 ? 156 : 112;
        const wh = st.modern && isGround && c === 0 ? 158 : 124;
        const wxx = st.modern && isGround && c === 0 ? 46 : wx;
        const wyy = st.modern && isGround && c === 0 ? y0 + 316 : wy;

        // Ombre sous appui
        ctx.fillStyle = 'rgba(34,26,20,0.26)';
        ctx.fillRect(wxx - 6, wyy + wh + 2, ww + 12, 12);
        // Tableau creusé + vitrage avec reflet ciel & rideaux discrets
        ctx.fillStyle = '#1b2836';
        ctx.fillRect(wxx, wyy, ww, wh);
        const glG = ctx.createLinearGradient(wxx, wyy, wxx + ww, wyy + wh);
        glG.addColorStop(0, 'rgba(168,214,245,0.38)');
        glG.addColorStop(0.5, 'rgba(84,126,162,0.18)');
        glG.addColorStop(1, 'rgba(24,36,48,0.32)');
        ctx.fillStyle = glG;
        ctx.fillRect(wxx + 6, wyy + 6, ww - 12, wh - 12);
        // Voilage intérieur doux sur 1 fenêtre sur 2
        if ((stIdx + c + r) % 2 === 0) {
          ctx.fillStyle = 'rgba(245,240,230,0.22)';
          ctx.fillRect(wxx + 8, wyy + 8, (ww - 16) * 0.34, wh - 16);
        }

        // Menuiseries
        ctx.strokeStyle = st.frame;
        ctx.lineWidth = 6;
        ctx.strokeRect(wxx, wyy, ww, wh);
        ctx.fillStyle = st.frame;
        ctx.fillRect(wxx + ww * 0.5 - 3, wyy + 3, 6, wh - 6);
        if (!st.modern) ctx.fillRect(wxx + 3, wyy + wh * 0.48, ww - 6, 4.5);

        // Appui pierre + linteau bois/pierre
        ctx.fillStyle = '#dcd4c4';
        ctx.fillRect(wxx - 8, wyy + wh - 2, ww + 16, 9);
        if (!st.modern) {
          ctx.fillStyle = st.timber ? '#6e4528' : '#dfd8ca';
          ctx.fillRect(wxx - 6, wyy - 9, ww + 12, 7);
        } else {
          // Coffre de volet roulant anthracite contemporain
          ctx.fillStyle = '#222830';
          ctx.fillRect(wxx - 2, wyy - 10, ww + 4, 10);
        }

        // Volets battants persiennés (sauf style contemporain)
        if (st.shutter) {
          for (const sx of [wxx - 36, wxx + ww + 4]) {
            ctx.fillStyle = st.shutter;
            ctx.fillRect(sx, wyy, 32, wh);
            ctx.fillStyle = 'rgba(16,10,8,0.28)';
            for (let ly = wyy + 9; ly < wyy + wh - 8; ly += 9) ctx.fillRect(sx + 4, ly, 24, 2.2);
            // Pentures noires de volets landais
            ctx.fillStyle = 'rgba(24,24,28,0.65)';
            ctx.fillRect(sx, wyy + 16, 26, 3);
            ctx.fillRect(sx, wyy + wh - 20, 26, 3);
          }
        }

        // Émission nocturne chaleureuse
        const [gTop, gBot, gAlpha] = winGlows[(stIdx * 3 + r * 2 + c) % winGlows.length];
        const eg = eCtx.createLinearGradient(wxx, wyy, wxx, wyy + wh);
        eg.addColorStop(0, gTop);
        eg.addColorStop(1, gBot);
        eCtx.save();
        eCtx.globalAlpha = gAlpha;
        eCtx.fillStyle = eg;
        eCtx.fillRect(wxx + 8, wyy + 8, ww * 0.5 - 12, wh - 16);
        eCtx.fillRect(wxx + ww * 0.5 + 4, wyy + 8, ww * 0.5 - 12, wh - 16);
        eCtx.restore();
      }
    }
  }

  const wrap = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = maxAniso;
    return t;
  };
  return {
    map: wrap(cv, true),
    emissiveMap: wrap(eCv, true),
  };
}


setLoad('Chargement du relief & du bourg de Sanguinet…', 0.25);

const [
  meta, sdfBuf, reliefBuf, sangMeta, buildingsAll, roadsData, forestData,
  { createRoadsAndCycleways },
  { createSanguinetStreetScenery },
  { createCafeDuLac },
  { createMuseeDuLac },
  { createSanguinetCenter },
  { createRueGrandsLacs },
  { createLeSherlock },
  { createSanguinetAssetsHD },
  { createPlaceMairieHD },
  { createTownSidewalks },
  { createRueEgliseSanguinet },
  { createSanguinetVilleHD },
  { loadLandmarks },
  { createSanguinetForestAndParks },
  { createGameAudio },
  { createAiTraffic, createCheckpointRace, formatRaceTime, formatRaceDelta },
  { createSanguinetLivingWorld },
  { createSanguinetGrassLayer, createGrassFieldNear },
  { mountRetroFoliageV2, mountRetroUrbanPropsV2 },
] = await Promise.all([
  fetchT('/data/lake.json').then(r => r.json()),
  fetchT('/data/sdf_i16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/relief_u16.bin').then(r => r.arrayBuffer()),
  fetchT('/data/ortho_sanguinet.json').then(r => r.json()),
  fetchT('/data/buildings.json').then(r => r.json()),
  fetchT('/data/roads_cycleways.json').then(r => r.json()).catch(() => ({ main: [], local: [], service: [], cycle: [], foot: [] })),
  fetchT('/data/sanguinet_forest_trees.json').then(r => r.json()).catch(() => []),
  import('./roadsLayer.js'),
  import('./sanguinetStreetScenery.js'),
  import('./cafeDuLac.js'),
  import('./museeDuLacBuilding.js'),
  import('./sanguinetCenter.js'),
  import('./rueGrandsLacs.js'),
  import('./leSherlockBuilding.js'),
  import('./sanguinetAssetsHD.js'),
  import('./placeMairieHD.js'),
  import('./townSidewalks.js'),
  import('./rueEgliseSanguinet.js'),
  import('./sanguinetVilleHD.js'),
  import('./landmarks.js'),
  import('./sanguinetForestLayer.js'),
  import('./jeuAudio.js'),
  import('./jeuTrafficAndRace.js'),
  import('./sanguinetLivingWorld.js'),
  import('./sanguinetGrass.js'),
  import('./retroWorldPropsV2.js'),
]);

setLoad('Construction de Sanguinet & des routes PBR…', 0.52);

const { nx, nz, cell, xmin, zmin } = meta;
const sdfArr = new Int16Array(sdfBuf);
const relArr = new Uint16Array(reliefBuf);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const sampleSdfAt = (wx, wz) => {
  const fx = (wx - xmin) / cell, fz = (wz - zmin) / cell;
  if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return -50;
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k = j0 * nx + i0;
  return ((sdfArr[k] * (1 - u) + sdfArr[k + 1] * u) * (1 - v) + (sdfArr[k + nx] * (1 - u) + sdfArr[k + nx + 1] * u) * v) / 10;
};

const sampleReliefAt = (wx, wz) => {
  const fx = (wx - xmin) / cell, fz = (wz - zmin) / cell;
  if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return 2.5;
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k = j0 * nx + i0;
  const r00 = (relArr[k] / 65535) * 40, r10 = (relArr[k + 1] / 65535) * 40;
  const r01 = (relArr[k + nx] / 65535) * 40, r11 = (relArr[k + nx + 1] / 65535) * 40;
  return (r00 * (1 - u) + r10 * u) * (1 - v) + (r01 * (1 - u) + r11 * u) * v;
};

const sampleGroundYAt = (wx, wz) => {
  const sd = sampleSdfAt(wx, wz);
  if (sd > 0) return -0.8 * smooth(0, 28, sd);
  return sampleReliefAt(wx, wz) * smooth(0, 14, -sd);
};

// Terrain Sanguinet haute densité (256×256 = ~11 m/sommet) + Ground Tiles V2 PBR height-blended (4 biomes)
const tSeg = IS_MOBILE ? 128 : (IS_INTEGRATED_GPU ? 192 : 256);
const tGeo = new THREE.PlaneGeometry(sangMeta.W, sangMeta.D, tSeg, tSeg);
tGeo.rotateX(-Math.PI / 2);
const tPos = tGeo.attributes.position;
const tCx = sangMeta.x0 + sangMeta.W * 0.5;
const tCz = sangMeta.z0 + sangMeta.D * 0.5;
const sangBuildings = buildingsAll.filter(b => inSanguinet(b[0] / 10, b[1] / 10));

// Grille rapide de densité forestière (128×128) pour piloter le splat humus de pinède vs pelouses
const BIO_N = 128;
const bioForest = new Float32Array(BIO_N * BIO_N);
const bioInvW = (BIO_N - 1) / sangMeta.W;
const bioInvD = (BIO_N - 1) / sangMeta.D;
if (Array.isArray(forestData)) {
  for (let i = 0; i < forestData.length; i++) {
    const gx = Math.round((forestData[i][0] - sangMeta.x0) * bioInvW);
    const gz = Math.round((forestData[i][1] - sangMeta.z0) * bioInvD);
    if (gx >= 0 && gx < BIO_N && gz >= 0 && gz < BIO_N) {
      const k = gz * BIO_N + gx;
      bioForest[k] = Math.min(1, bioForest[k] + 0.24);
    }
  }
}

for (let i = 0; i < tPos.count; i++) {
  const wx = tPos.getX(i) + tCx;
  const wz = tPos.getZ(i) + tCz;
  tPos.setXYZ(i, wx, sampleGroundYAt(wx, wz), wz);
}
tGeo.computeVertexNormals();
const maxAnisoTerrain = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const terrainTiles = createTerrainGroundTilesMaterial({
  sangMeta,
  sampleSdfAt,
  roadsData,
  buildingsData: sangBuildings,
  bioForest,
  bioN: BIO_N,
  maxAniso: maxAnisoTerrain,
  isMobile: IS_MOBILE,
});
const terrainMat = terrainTiles.material;
const terrainPbrTex = [];
const terrainMesh = new THREE.Mesh(tGeo, terrainMat);
terrainMesh.receiveShadow = true;
terrainMesh.matrixAutoUpdate = false;
terrainMesh.updateMatrix();
scene.add(terrainMesh);

// Eau du lac animée en GLSL temps réel (vagues multi-échelles, Fresnel ciel/soleil, hauts-fonds turquoise, scintillement GGX & écume de rivage)
const shoreN = 256;
const shoreData = new Uint8Array(shoreN * shoreN);
for (let j = 0; j < shoreN; j++) {
  const wz = sangMeta.z0 + (j / (shoreN - 1)) * sangMeta.D;
  for (let i = 0; i < shoreN; i++) {
    const wx = sangMeta.x0 + (i / (shoreN - 1)) * sangMeta.W;
    const sd = sampleSdfAt(wx, wz); // > 0 dans l'eau, < 0 sur terre
    // Encode sd ∈ [-4 m .. +40 m] -> 0..255 (0..23 = terre, 23..255 = eau)
    const v = Math.max(0, Math.min(255, Math.round(((sd + 4.0) / 44.0) * 255)));
    shoreData[j * shoreN + i] = v;
  }
}
const shoreSdfTex = new THREE.DataTexture(shoreData, shoreN, shoreN, THREE.RedFormat);
shoreSdfTex.minFilter = shoreSdfTex.magFilter = THREE.LinearFilter;
shoreSdfTex.wrapS = shoreSdfTex.wrapT = THREE.ClampToEdgeWrapping;
shoreSdfTex.needsUpdate = true;
terrainPbrTex.push(shoreSdfTex);

gameWaterUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: sunVec.clone() },
  uSunCol: { value: new THREE.Color(AMBIENCES[ambIdx].sunCol) },
  uSkyH: { value: new THREE.Color(AMBIENCES[ambIdx].fog) },
  uSkyZ: { value: new THREE.Color(AMBIENCES[ambIdx].lowSky) },
  uDeepCol: { value: new THREE.Color('#084b68') },
  uShallowCol: { value: new THREE.Color('#12898e') },
  uFogColor: { value: new THREE.Color(AMBIENCES[ambIdx].fog) },
  uFogDensity: { value: fog.density },
  uShoreTex: { value: shoreSdfTex },
  uOrigin: { value: new THREE.Vector2(sangMeta.x0, sangMeta.z0) },
  uSize: { value: new THREE.Vector2(sangMeta.W, sangMeta.D) },
};
const waterMat = new THREE.ShaderMaterial({
  uniforms: gameWaterUniforms,
  transparent: true,
  depthWrite: false,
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
    uniform vec3 uSunDir, uSunCol, uSkyH, uSkyZ, uDeepCol, uShallowCol, uFogColor;
    uniform sampler2D uShoreTex;
    uniform vec2 uOrigin, uSize;
    varying vec3 vW;

    float h21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
        mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }

    void main() {
      vec2 uvS = (vW.xz - uOrigin) / uSize;
      float sd = texture2D(uShoreTex, clamp(uvS, 0.001, 0.999)).r * 44.0 - 4.0;
      if (sd < -0.6) discard;

      vec3 toCam = cameraPosition - vW;
      float dist = length(toCam);
      vec3 V = toCam / max(dist, 0.001);
      vec2 p = vW.xz;

      // Vagues multi-échelles animées (houle douce + clapot croisé + rides fines)
      float calm = smoothstep(0.0, 10.0, sd);
      float w1 = sin(p.x * 0.14 + p.y * 0.09 + uTime * 1.45) * 0.5;
      float w2 = cos(p.x * 0.23 - p.y * 0.19 - uTime * 1.85) * 0.35;
      float nA = vnoise(p * 0.18 + vec2(uTime * 0.38, uTime * 0.24));
      float nB = vnoise(p * 0.42 - vec2(uTime * 0.52, -uTime * 0.31));
      vec2 slope = vec2(w1 + (nA - 0.5) * 1.15, w2 + (nB - 0.5) * 1.15) * (0.11 * calm + 0.025);
      vec3 N = normalize(vec3(slope.x, 1.0, slope.y));

      // Fresnel & reflet ciel + coucher de soleil
      float cosT = max(dot(N, V), 0.0);
      float F = 0.03 + 0.97 * pow(1.0 - cosT, 4.6);
      vec3 R = reflect(-V, N);
      R.y = max(R.y, 0.0);
      vec3 skyCol = mix(uSkyH, uSkyZ, pow(clamp(R.y, 0.0, 1.0), 0.55));
      float sunAlign = max(dot(normalize(R), normalize(uSunDir)), 0.0);
      skyCol += uSunCol * pow(sunAlign, 6.0) * 0.24;

      // Scintillement solaire GGX (traînée dorée sur le lac)
      vec3 H = normalize(V + normalize(uSunDir));
      float NoH = max(dot(N, H), 0.0);
      float glint = pow(NoH, 240.0) * 1.65 + pow(NoH, 32.0) * 0.18;
      vec3 glintCol = mix(uSunCol, vec3(1.0, 0.95, 0.82), 0.5) * glint;

      // Dégradé turquoise des hauts-fonds vers émeraude/bleu profond
      float depthT = smoothstep(0.4, 20.0, sd);
      vec3 bodyCol = mix(uShallowCol, uDeepCol, depthT);
      vec3 col = mix(bodyCol, skyCol, clamp(F * 1.25, 0.0, 0.92)) + glintCol;

      // Écume animée de ressac sur le sable des plages
      float swash = sin(uTime * 1.55 + p.x * 0.08 + p.y * 0.06) * 0.5 + 0.5;
      float fNoise = vnoise(p * 0.34 + vec2(uTime * 0.22, -uTime * 0.16));
      float foam = (1.0 - smoothstep(0.0, 2.8, sd - swash * 0.7)) * smoothstep(0.32, 0.75, fNoise) * smoothstep(-0.3, 0.4, sd);
      col = mix(col, pow(vec3(0.95, 0.97, 0.99), vec3(2.2)), foam * 0.72);

      // Brouillard atmosphérique exponentiel synchronisé à la scène
      float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
      col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

      float alpha = clamp(smoothstep(-0.3, 1.8, sd) * (0.42 + 0.48 * depthT + F * 0.45 + foam * 0.5), 0.0, 0.96);
      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
const waterMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(sangMeta.W, sangMeta.D),
  waterMat
);
waterMesh.rotation.x = -Math.PI / 2;
waterMesh.position.set(tCx, 0.04, tCz);
waterMesh.renderOrder = 2;
waterMesh.userData.noGtao = true;
waterMesh.matrixAutoUpdate = false;
waterMesh.updateMatrix();
scene.add(waterMesh);

// Routes PBR améliorées (clippées à Sanguinet)
const asphalt = createAsphaltSurface({ maxAniso: renderer.capabilities.getMaxAnisotropy() });
const roadsLayer = createRoadsAndCycleways(scene, {
  data: roadsData,
  sampleGroundYAt,
  clipFilter: inSanguinet,
  maxAniso: renderer.capabilities.getMaxAnisotropy(),
  asphalt,
});
roadsLayer.updateLayout();
roadsLayer.setPhotoLand(0);

// Vrais trottoirs surélevés & bordures granit/béton sur toutes les rues bâties de Sanguinet (2 draw calls)
const townSidewalks = createTownSidewalks(scene, {
  roadsData,
  buildingsData: sangBuildings,
  sampleGroundYAt,
  maxAniso: Math.min(IS_MOBILE ? 2 : 8, renderer.capabilities.getMaxAnisotropy()),
});

// Décor de rue réaliste (haies taillées, clôtures bois landaises, allées gravillonnées, boîtes aux lettres, lampadaires, voitures garées & lignes blanches)
streetScenery = createSanguinetStreetScenery(scene, {
  roadsData,
  buildingsData: sangBuildings,
  sampleGroundYAt,
  isMobile: IS_MOBILE,
  maxAniso: Math.min(IS_MOBILE ? 2 : 8, renderer.capabilities.getMaxAnisotropy()),
});
streetScenery.setNightGlow(getNightGlowLevel());

setLoad('Chargement du Café du Lac, Mairie & voitures…', 0.76);

const cafeDuLac = createCafeDuLac(scene, { buildingsData: sangBuildings, sampleGroundYAt });
cafeDuLac.updateLayout?.();
const museeDuLac = createMuseeDuLac(scene, { sampleGroundYAt, maxAniso: Math.min(renderer.capabilities.getMaxAnisotropy(), 4) });
museeDuLac.updateLayout?.();
const sanguinetCenter = createSanguinetCenter(scene, { buildingsData: sangBuildings, sampleGroundYAt });
sanguinetCenter.updateLayout?.();
// IMPORTANT : passer fetcher: url => fetch(url) (sinon fetchT('decor') attend le dataLoader de index.html!)
const directFetch = url => fetch(url);
const rueGrandsLacs = createRueGrandsLacs(scene, {
  sampleGroundYAt,
  fetcher: directFetch,
  surfaces: true,
  maxAniso: Math.min(renderer.capabilities.getMaxAnisotropy(), 8),
});
rueGrandsLacs.ready.then(() => { rueGrandsLacs.updateLayout?.(); shadowDirty = true; });

// Bar / Tabac / Laverie Le Sherlock (167 Av. des Grands Lacs — modèle 3D Draco)
leSherlock = createLeSherlock(scene, {
  sampleGroundYAt,
  fetcher: directFetch,
  maxAniso: Math.min(renderer.capabilities.getMaxAnisotropy(), 8),
  nightLight: true,
});
leSherlock.setNightGlow(getNightGlowLevel());
leSherlock.ready.then(() => { leSherlock.updateLayout?.(); shadowDirty = true; });

// Pharmacie HD, Crédit Agricole HD & Kit Voirie Sanguinet v2 (Carrefour Mairie / D652)
sanguinetAssetsHD = createSanguinetAssetsHD(scene, {
  sampleGroundYAt,
  fetcher: directFetch,
  maxAniso: Math.min(renderer.capabilities.getMaxAnisotropy(), 8),
  nightLights: true,
  onPharmacieReady: () => {
    const oldP = sanguinetCenter.root.getObjectByName('pharmacie-sanguinet');
    if (oldP) oldP.visible = false;
    shadowDirty = true;
  },
});
sanguinetAssetsHD.setNightGlow(getNightGlowLevel());
sanguinetAssetsHD.ready.then(() => { sanguinetAssetsHD.updateLayout?.(); shadowDirty = true; });

// Place de la Mairie HD : commerces PBR, vitrines réfléchissantes, marché & demeures patrimoniales
placeMairieHD = createPlaceMairieHD(scene, {
  sampleGroundYAt,
  fetcher: directFetch,
  maxAniso: Math.min(renderer.capabilities.getMaxAnisotropy(), 8),
  nightLights: true,
});
placeMairieHD.setNightGlow(getNightGlowLevel());
placeMairieHD.ready.then(() => { placeMairieHD.updateLayout?.(); shadowDirty = true; });

// Avenue de la Côte d'Argent / D652 (16 bâtiments réels Street View jusqu'au parvis de l'Église Saint-Sauveur)
rueEglise = createRueEgliseSanguinet(scene, {
  sampleGroundYAt,
  maxAniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
});
rueEglise.setNightGlow?.(getNightGlowLevel());
// Supermarché Intermarché SUPER, Kiosque à Pizzas, bars, boutiques & lampadaires de l'Av. des Grands Lacs
sanguinetVille = createSanguinetVilleHD(scene, {
  sampleGroundYAt,
  roadsData,
  buildingsData: sangBuildings,
  maxAniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
});
sanguinetVille.setNightGlow?.(getNightGlowLevel());

// Monuments HD texturés (Mairie de Sanguinet & Église Saint-Sauveur GLB Draco) : remplacent la version procédurale
const landmarksRoot = new THREE.Group();
landmarksRoot.name = 'GameLandmarksHD';
scene.add(landmarksRoot);
loadLandmarks(directFetch).then(lms => {
  const mairie = lms.mairie_sanguinet;
  if (mairie) {
    const mObj = mairie.clone(true);
    const pts = [[4880.2, -299.3], [4873.0, -305.5], [4879.7, -305.7], [4882.6, -309.1], [4913.9, -334.6],
      [4905.3, -304.7], [4889.2, -299.3], [4871.7, -324.4], [4880.8, -336.5], [4904.1, -350.8]];
    const yMax = Math.max(...pts.map(([gx, gz]) => sampleGroundYAt(gx, gz))) + 0.02;
    mObj.position.set(4905.4, yMax, -328.2);
    landmarksRoot.add(mObj);
    const oldM = sanguinetCenter.root.getObjectByName('mairie-musee-sanguinet');
    if (oldM) oldM.visible = false;
  }
  const eglise = lms.eglise_saint_sauveur;
  if (eglise) {
    const eObj = eglise.clone(true);
    eObj.position.set(5129.5, sampleGroundYAt(5129.5, -486.7), -486.7);
    eObj.rotation.y = 0.467;
    landmarksRoot.add(eObj);
    const oldE = sanguinetCenter.root.getObjectByName('eglise-saint-sauveur');
    if (oldE) oldE.visible = false;
  }
  shadowDirty = true;
}).catch(e => console.warn('[jeu landmarks]', e));

// Maisons génériques IGN texturées PBR (façades landaises + AO sol/débord + fenêtres lumineuses nuit + toitures tuiles canal bumpMap)
const gameDisposables = [];
{
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const facadeTex = makeLandesFacadeTex(maxAniso);
  const roofTex = getSharedCanalTileTextures({ variant: 'warm', maxAniso });

  const wallMat = new THREE.MeshStandardMaterial({
    map: facadeTex.map,
    emissive: new THREE.Color('#ffbd6b'),
    emissiveMap: facadeTex.emissiveMap,
    emissiveIntensity: windowGlowTarget,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.22,
  });
  // Vrai grain d'enduit Poliigon PBR (normalMap + roughnessMap partagés en VRAM)
  applyPoliigonNormalRough(wallMat, 'stucco', {
    repeat: [3, 12],
    maxAniso,
    normalScale: 0.46,
    roughness: 0.90,
    trackArr: gameDisposables,
  });
  // AO de contact au sol + ombre sous débord de toiture exacte quelle que soit la hauteur du bâtiment
  wallMat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aWallH;\nvarying float vWallH;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWallH = aWallH;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vWallH;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float gndAo = mix(0.66, 1.0, smoothstep(0.0, 0.16, vWallH));
float eaveAo = mix(1.0, 0.72, smoothstep(0.84, 1.0, vWallH));
diffuseColor.rgb *= gndAo * eaveAo;`);
  };
  wallMat.customProgramCacheKey = () => 'landes-generic-wall-ao';
  genericWallMat = wallMat;

  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex.map,
    bumpMap: roofTex.bumpMap,
    bumpScale: 0.11,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.02,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.08,
  });

  const genBldgs = sangBuildings.filter(b =>
    !isReplacedBuilding(b) && !isCafeDuLacBuilding(b) && !isMuseeDuLacBuilding(b) && !isNauticalClubBuilding(b)
    && !isSanguinetCenterBuilding(b) && !isOreadesBuilding(b) && !isRueGrandsLacsBuilding(b)
    && !isExtraCenterBuilding(b) && !isRueEgliseBuilding(b) && !isSanguinetVilleBuilding(b)
    && !isSanguinetLakesideBuilding(b) && !isPlaceMairieBuilding(b)
  );
  const roadPtLookup = createRoadPointLookup(roadsData);
  const realHousePlacements = [];
  const fallbackGenBldgs = [];
  for (let i = 0; i < genBldgs.length; i++) {
    const placed = classifyRealHouseFootprint(genBldgs[i], {
      sampleGroundYAt,
      nearestRoadPointFn: roadPtLookup,
    });
    if (placed) realHousePlacements.push(placed);
    else fallbackGenBldgs.push(genBldgs[i]);
  }
  if (realHousePlacements.length) {
    realHouses = mountRealHouses(scene, realHousePlacements, {
      name: 'SanguinetRealHouses3D',
      castShadow: !IS_MOBILE,
      receiveShadow: true,
      maxAniso,
    });
    realHouses.setNightGlow(getNightGlowLevel());
  }
  const wPos = [], wUv = [], wCol = [], wH = [], rPos = [], rUv = [], rCol = [], trPos = [], trCol = [];
  const wallTints = [
    [1.00, 0.99, 0.97], // crépi blanc chaud
    [0.98, 0.95, 0.90], // sable landais doux
    [1.02, 0.97, 0.92], // ocre pâle ensoleillé
    [0.95, 0.95, 0.93], // pierre claire neutre
  ];
  const roofTints = [
    [1.06, 0.96, 0.90], // terre cuite lumineuse
    [0.94, 0.84, 0.76], // tuile canal patinée
    [1.08, 1.00, 0.88], // ocre sable chaud
    [0.86, 0.76, 0.70], // tuile ancienne
  ];
  const pushTrimQuad = (x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, cr, cg, cb) => {
    trPos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x0, y0, z0, x2, y2, z2, x3, y3, z3);
    for (let k = 0; k < 6; k++) trCol.push(cr, cg, cb);
  };
  for (let bIdx = 0; bIdx < fallbackGenBldgs.length; bIdx++) {
    const [cxDm, czDm, hDm, pts] = fallbackGenBldgs[bIdx];
    const cx = cxDm / 10, cz = czDm / 10, h = Math.max(2.85, Math.min(8.4, (hDm / 10) * 0.72));
    const gy = sampleGroundYAt(cx, cz) - 0.15;
    const n = pts.length >> 1;
    if (n < 3) continue;
    const styleIdx = (bIdx * 7 + Math.abs(cxDm)) % 4;
    const bandTopV = 1.0 - styleIdx * 0.25 - 0.004;
    const bandBotV = 1.0 - (styleIdx + 1) * 0.25 + 0.004;
    const floors = h > 4.6 ? 2 : 1;
    // Si maison R+0 (1 seul niveau), on n'affiche que la moitié basse de la bande (RDC avec porte d'entrée + soubassement !)
    const vTop = floors === 2 ? bandTopV : (bandBotV + (bandTopV - bandBotV) * 0.50);
    const vBot = bandBotV;

    const tint = wallTints[bIdx % wallTints.length];
    const rTint = roofTints[(bIdx * 3) % roofTints.length];
    const ring = [];
    for (let i = 0; i < n; i++) ring.push([cx + pts[i * 2] / 10, cz + pts[i * 2 + 1] / 10]);

    let bestLen = 0, ux = 1, uz = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len > bestLen && len > 0.01) { bestLen = len; ux = dx / len; uz = dz / len; }
      // Pour éviter d'avoir une porte d'entrée sur chaque mur court, on décale u0 de 0.5 sur les pignons secondaires
      const isMainWall = len >= 5.6 && (i % 2 === 0);
      const u0 = isMainWall ? 0.0 : 0.48;
      const u1 = u0 + Math.max(0.45, Math.round(len / 5.8 * 2) * 0.5);
      wPos.push(a[0], gy, a[1], b[0], gy, b[1], b[0], gy + h, b[1], a[0], gy, a[1], b[0], gy + h, b[1], a[0], gy + h, a[1]);
      wUv.push(u0, vBot, u1, vBot, u1, vTop, u0, vBot, u1, vTop, u0, vTop);
      wH.push(0, 0, 1, 0, 1, 1);
      for (let k = 0; k < 6; k++) wCol.push(tint[0], tint[1], tint[2]);
    }
    const vx = -uz, vz = ux;
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    for (let i = 0; i < n; i++) {
      const rx = ring[i][0] - cx, rz = ring[i][1] - cz;
      const pu = rx * ux + rz * uz, pv = rx * vx + rz * vz;
      if (pu < uMin) uMin = pu; if (pu > uMax) uMax = pu;
      if (pv < vMin) vMin = pv; if (pv > vMax) vMax = pv;
    }
    const uSpan = uMax - uMin, vSpan = vMax - vMin;
    const uMid = 0.5 * (uMin + uMax), vMid = 0.5 * (vMin + vMax);
    const ridgeHalf = Math.max(0.0, (uSpan - vSpan * 0.88) * 0.5);
    const eaveY = gy + h - 0.02;
    const fasciaBotY = eaveY - 0.17;
    const peakY = gy + h + Math.min(2.65, Math.max(0.95, Math.min(uSpan, vSpan) * 0.23));
    const rA = [cx + (uMid - ridgeHalf) * ux + vMid * vx, cz + (uMid - ridgeHalf) * uz + vMid * vz];
    const rB = [cx + (uMid + ridgeHalf) * ux + vMid * vx, cz + (uMid + ridgeHalf) * uz + vMid * vz];
    const eaveRing = ring.map(([px, pz]) => {
      const dx = px - cx, dz = pz - cz;
      const d = Math.hypot(dx, dz) || 1;
      return [px + (dx / d) * 0.38, pz + (dz / d) * 0.38];
    });
    const projRidge = ([px, pz]) => {
      if (ridgeHalf < 0.15) return [0.5 * (rA[0] + rB[0]), 0.5 * (rA[1] + rB[1])];
      const tu = ((px - cx) * ux + (pz - cz) * uz - uMid);
      const cl = Math.max(-ridgeHalf, Math.min(ridgeHalf, tu));
      return [cx + (uMid + cl) * ux + vMid * vx, cz + (uMid + cl) * uz + vMid * vz];
    };
    const fCol = styleIdx === 3 ? [0.20, 0.24, 0.28] : styleIdx === 2 ? [0.42, 0.28, 0.18] : [0.92, 0.90, 0.86];
    for (let i = 0; i < n; i++) {
      const a = eaveRing[i], b = eaveRing[(i + 1) % n];
      const wa = ring[i], wb = ring[(i + 1) % n];
      const ra = projRidge(a), rb = projRidge(b);
      // UVs de toiture orientés dans le sens réel de la pente (tuiles canal toujours parallèles à la ligne de plus grande pente !)
      const edx = b[0] - a[0], edz = b[1] - a[1];
      const elen = Math.hypot(edx, edz) || 1;
      const ex = edx / elen, ez = edz / elen;
      const sx = -ez, sz = ex;
      const pushSlopeTri = (p0, y0, p1, y1, p2, y2) => {
        rPos.push(p0[0], y0, p0[1], p1[0], y1, p1[1], p2[0], y2, p2[1]);
        for (const [p, py] of [[p0, y0], [p1, y1], [p2, y2]]) {
          const uCoord = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) * 0.26;
          const vHoriz = (p[0] - a[0]) * sx + (p[1] - a[1]) * sz;
          const vCoord = Math.hypot(vHoriz, py - eaveY) * 0.26;
          rUv.push(uCoord, vCoord);
        }
        for (let k = 0; k < 3; k++) rCol.push(rTint[0], rTint[1], rTint[2]);
      };
      if (Math.hypot(ra[0] - rb[0], ra[1] - rb[1]) < 0.12) {
        pushSlopeTri(a, eaveY, b, eaveY, ra, peakY);
      } else {
        pushSlopeTri(a, eaveY, b, eaveY, rb, peakY);
        pushSlopeTri(a, eaveY, rb, peakY, ra, peakY);
      }
      // Bandeau de rive / gouttière 3D + sous-face d'avant-toit
      pushTrimQuad(a[0], fasciaBotY, a[1], b[0], fasciaBotY, b[1], b[0], eaveY, b[1], a[0], eaveY, a[1], fCol[0], fCol[1], fCol[2]);
      pushTrimQuad(wa[0], fasciaBotY, wa[1], wb[0], fasciaBotY, wb[1], b[0], fasciaBotY, b[1], a[0], fasciaBotY, a[1], fCol[0] * 0.72, fCol[1] * 0.72, fCol[2] * 0.72);
    }

    // Cheminée 3D landaise en crépi/brique sur 65 % des maisons (taille suffisante > 6 m)
    if (uSpan > 6.0 && vSpan > 5.0 && (bIdx % 3) !== 1) {
      const chX = cx + ux * (ridgeHalf * 0.45) + vx * 0.55;
      const chZ = cz + uz * (ridgeHalf * 0.45) + vz * 0.55;
      const chBot = eaveY + 0.25;
      const chTop = peakY + 0.72;
      const hw = 0.28;
      const cc = [0.88, 0.83, 0.76];
      pushTrimQuad(chX - hw, chBot, chZ + hw, chX + hw, chBot, chZ + hw, chX + hw, chTop, chZ + hw, chX - hw, chTop, chZ + hw, cc[0], cc[1], cc[2]);
      pushTrimQuad(chX + hw, chBot, chZ - hw, chX - hw, chBot, chZ - hw, chX - hw, chTop, chZ - hw, chX + hw, chTop, chZ - hw, cc[0], cc[1], cc[2]);
      pushTrimQuad(chX + hw, chBot, chZ + hw, chX + hw, chBot, chZ - hw, chX + hw, chTop, chZ - hw, chX + hw, chTop, chZ + hw, cc[0] * 0.92, cc[1] * 0.92, cc[2] * 0.92);
      pushTrimQuad(chX - hw, chBot, chZ - hw, chX - hw, chBot, chZ + hw, chX - hw, chTop, chZ + hw, chX - hw, chTop, chZ - hw, cc[0] * 0.92, cc[1] * 0.92, cc[2] * 0.92);
      // Chapeau terre cuite de cheminée
      const cp = hw + 0.06;
      pushTrimQuad(chX - cp, chTop + 0.06, chZ + cp, chX + cp, chTop + 0.06, chZ + cp, chX + cp, chTop + 0.06, chZ - cp, chX - cp, chTop + 0.06, chZ - cp, 0.76, 0.42, 0.30);
    }
  }
  gameDisposables.push(facadeTex.map, facadeTex.emissiveMap, wallMat, roofMat, trimMat);
  if (wPos.length) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    wg.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
    wg.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
    wg.setAttribute('aWallH', new THREE.Float32BufferAttribute(wH, 1));
    wg.computeVertexNormals();
    wg.computeBoundingSphere();
    const wm = new THREE.Mesh(wg, wallMat);
    wm.castShadow = true; wm.receiveShadow = true;
    wm.matrixAutoUpdate = false; wm.updateMatrix();
    scene.add(wm);
    gameDisposables.push(wg);
  }
  if (rPos.length) {
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rg.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
    rg.setAttribute('color', new THREE.Float32BufferAttribute(rCol, 3));
    rg.computeVertexNormals();
    rg.computeBoundingSphere();
    const rm = new THREE.Mesh(rg, roofMat);
    rm.castShadow = true; rm.receiveShadow = true;
    rm.matrixAutoUpdate = false; rm.updateMatrix();
    scene.add(rm);
    gameDisposables.push(rg);
  }
  if (trPos.length) {
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(trPos, 3));
    tg.setAttribute('color', new THREE.Float32BufferAttribute(trCol, 3));
    tg.computeVertexNormals();
    tg.computeBoundingSphere();
    const tm = new THREE.Mesh(tg, trimMat);
    tm.castShadow = !IS_MOBILE; tm.receiveShadow = true;
    tm.matrixAutoUpdate = false; tm.updateMatrix();
    scene.add(tm);
    gameDisposables.push(tg);
  }
}

// Forêt de Sanguinet (coordonnées en mètres + vent GPU + sous-bois landais + jardins résidentiels)
let forest = null;
let sangTrees = [];
if (Array.isArray(forestData) && forestData.length) {
  sangTrees = forestData.filter((t, i) => inSanguinet(t[0], t[1]) && (!IS_MOBILE || (i % 2 === 0)));
  forest = createSanguinetForestAndParks(scene, {
    treesData: sangTrees,
    parksData: [],
    buildingsData: sangBuildings,
    roadsData,
    sampleSdfAt,
    sampleGroundYAt,
    maxAniso: Math.min(IS_MOBILE ? 2 : 8, renderer.capabilities.getMaxAnisotropy()),
  });
  forest.updateLayout();
}

const cullMul = IS_MOBILE ? 0.72 : 1.0;
const gameCull = [
  { obj: cafeDuLac.root, x: 4963, z: -306, dist: 450 * cullMul },
  { obj: museeDuLac.root, x: MUSEE_LAC_POS.x, z: MUSEE_LAC_POS.z, dist: 480 * cullMul },
  { obj: placeMairieHD.root, x: 4935, z: -330, dist: 500 * cullMul },
  { obj: sanguinetCenter.root, x: 5015, z: -395, dist: 560 * cullMul },
  { obj: landmarksRoot, x: 5015, z: -405, dist: 640 * cullMul },
  { obj: rueGrandsLacs.root, x: 4800, z: -135, dist: 620 * cullMul },
  { obj: leSherlock.root, x: LE_SHERLOCK_POS.x, z: LE_SHERLOCK_POS.z, dist: 500 * cullMul },
  { obj: sanguinetAssetsHD.root, x: PHARMACIE_POS.x, z: PHARMACIE_POS.z, dist: 560 * cullMul },
  { obj: rueEglise.root, x: RUE_EGLISE_CENTER.x, z: RUE_EGLISE_CENTER.z, dist: 560 * cullMul },
  { obj: sanguinetVille.root, x: SANGUINET_VILLE_CENTER.x, z: SANGUINET_VILLE_CENTER.z, dist: 760 * cullMul },
  { obj: townSidewalks.root, x: PHARMACIE_POS.x, z: PHARMACIE_POS.z, dist: 900 * cullMul },
];

// Voiture & Physique (100 % Centre-Ville HD, départ devant le Café du Lac)
const roadPaths = [...(roadsData.main || []), ...(roadsData.local || []), ...(roadsData.service || []), ...(roadsData.cycle || []), ...(roadsData.foot || [])]
  .filter(p => p.length >= 2 && p.some(([x, z]) => inCenterDrive(x, z)));
const grassLayer = createSanguinetGrassLayer(scene, {
  bounds: { x0: PLAY_BOUNDS.x0 - 140, x1: PLAY_BOUNDS.x1 + 140, z0: PLAY_BOUNDS.z0 - 140, z1: PLAY_BOUNDS.z1 + 140 },
  sampleGroundYAt,
  sampleSdfAt,
  roadPaths,
  buildingsData: sangBuildings,
  grassCount: IS_MOBILE ? 1200 : (IS_INTEGRATED_GPU ? 3500 : 6000),
  flowerCount: IS_MOBILE ? 180 : 480,
  fadeRange: IS_MOBILE ? [95, 140] : [155, 225],
});
const grassNear = createGrassFieldNear(scene, {
  bounds: { x0: PLAY_BOUNDS.x0 - 140, x1: PLAY_BOUNDS.x1 + 140, z0: PLAY_BOUNDS.z0 - 140, z1: PLAY_BOUNDS.z1 + 140 },
  sampleGroundYAt,
  sampleSdfAt,
  roadPaths,
  buildingsData: sangBuildings,
  radius: IS_MOBILE ? 34 : (IS_INTEGRATED_GPU ? 42 : 55),
  density: IS_MOBILE ? 0.5 : (IS_INTEGRATED_GPU ? 0.8 : 1.2),
});
if (import.meta.env.DEV) {
  window.__grass = grassLayer;
  window.__grassNear = grassNear;
}
const retroFoliage = mountRetroFoliageV2(scene, {
  bounds: { x0: PLAY_BOUNDS.x0 - 140, x1: PLAY_BOUNDS.x1 + 140, z0: PLAY_BOUNDS.z0 - 140, z1: PLAY_BOUNDS.z1 + 140 },
  sampleGroundYAt,
  sampleSdfAt,
  roadPaths,
  buildingsData: sangBuildings,
  maxAniso: maxAnisoTerrain,
  isMobile: IS_MOBILE,
});
retroFoliage.ready?.then(() => {
  if (csmRig) patchSceneForCsm(csmRig, retroFoliage.root);
  shadowDirty = true;
});
const retroUrban = mountRetroUrbanPropsV2(scene, {
  sampleGroundYAt,
  roadPaths,
  buildingsData: sangBuildings,
  maxAniso: maxAnisoTerrain,
  isMobile: IS_MOBILE,
});
retroUrban.ready?.then(() => {
  if (csmRig) patchSceneForCsm(csmRig, retroUrban.root);
  shadowDirty = true;
});
const collision = makeCollisionIndex(sangBuildings);
// Structures sur-mesure hors emprises IGN (Fontaine Sainte-Rose & stands du marché Place de la Mairie)
collision.addBoxCollider?.(4923.5, -286.5, 4.4, 4.4, 0, 3.8);
for (const [sx, sz, syaw] of [
  [4882.0, -108.0, 0.18],
  [4876.5, -112.5, 0.18],
  [4871.0, -117.0, 0.18],
  [4885.5, -116.5, -1.38],
  [4879.5, -121.0, -1.38],
]) {
  collision.addBoxCollider?.(sx, sz, 3.2, 2.2, syaw, 2.8);
}

// Index spatial des chaussées, bordures de trottoirs & parkings (0 allocation/frame) :
// empêche la voiture de dépasser les trottoirs tout en la freinant réalistement au contact des bordures.
const ROAD_GRID_CELL = 36;
const roadGrid = new Map();
const addRoadSegsToGrid = (lines, asphaltHW, yOff) => {
  if (!Array.isArray(lines)) return;
  for (let li = 0; li < lines.length; li++) {
    const pts = lines[li];
    if (!pts || pts.length < 2) continue;
    for (let k = 0; k < pts.length - 1; k++) {
      const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
      if (!inSanguinet(ax, az) && !inSanguinet(bx, bz)) continue;
      const seg = { ax, az, bx, bz, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2, hw: asphaltHW, yOff };
      const x0 = Math.floor(Math.min(ax, bx) / ROAD_GRID_CELL);
      const x1 = Math.floor(Math.max(ax, bx) / ROAD_GRID_CELL);
      const z0 = Math.floor(Math.min(az, bz) / ROAD_GRID_CELL);
      const z1 = Math.floor(Math.max(az, bz) / ROAD_GRID_CELL);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = `${gx},${gz}`;
          let arr = roadGrid.get(key);
          if (!arr) { arr = []; roadGrid.set(key, arr); }
          arr.push(seg);
        }
      }
    }
  }
};
addRoadSegsToGrid(roadsData.main, 3.55, 0.23);
addRoadSegsToGrid(roadsData.local, 2.65, 0.20);
addRoadSegsToGrid(roadsData.service, 2.15, 0.17);

// Parkings & places publiques autorisés (ex. Place de la Mairie)
const drivablePolys = [];
for (const [src, polyYOff] of [[roadsData.parkings, 0.16], [roadsData.plazas, 0.135]]) {
  if (!Array.isArray(src)) continue;
  for (const item of src) {
    const pts = item?.pts || item;
    if (!Array.isArray(pts) || pts.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1];
    }
    if (!inSanguinet((minX + maxX) * 0.5, (minZ + maxZ) * 0.5)) continue;
    drivablePolys.push({ pts, minX, maxX, minZ, maxZ, yOff: polyYOff });
  }
}
const getDrivablePolyYOff = (x, z) => {
  for (let i = 0; i < drivablePolys.length; i++) {
    const p = drivablePolys[i];
    if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
    let inside = false;
    const ring = p.pts;
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const xi = ring[a][0], zi = ring[a][1], xj = ring[b][0], zj = ring[b][1];
      if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi)) inside = !inside;
    }
    if (inside) return p.yOff;
  }
  return null;
};
const curbQueryOut = { excess: 0, clampX: 0, clampZ: 0, yOff: 0.23, found: false };
const queryRoadCurb = (x, z, out) => {
  out.found = false;
  out.excess = 0;
  out.yOff = 0.23;
  const polyY = getDrivablePolyYOff(x, z);
  if (polyY !== null) { out.found = true; out.excess = -1; out.yOff = polyY; return out; }
  const gx = Math.floor(x / ROAD_GRID_CELL), gz = Math.floor(z / ROAD_GRID_CELL);
  let bestExcess = Infinity, bestDist = 0, bestPx = x, bestPz = z, bestHw = 3.55, bestYOff = 0.23;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const arr = roadGrid.get(`${gx + dx},${gz + dz}`);
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        const t = s.l2 > 1e-4 ? Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2)) : 0;
        const px = s.ax + s.dx * t;
        const pz = s.az + s.dz * t;
        const dist = Math.hypot(x - px, z - pz);
        const ex = dist - s.hw;
        if (ex < bestExcess) {
          bestExcess = ex; bestDist = dist; bestPx = px; bestPz = pz; bestHw = s.hw; bestYOff = s.yOff;
          out.found = true;
        }
      }
    }
  }
  if (out.found) {
    out.excess = bestExcess;
    out.yOff = bestYOff;
    const maxR = bestHw + 0.95; // limite extérieure du trottoir (ne peut pas le dépasser)
    if (bestDist > maxR && bestDist > 1e-4) {
      const k = maxR / bestDist;
      out.clampX = bestPx + (x - bestPx) * k;
      out.clampZ = bestPz + (z - bestPz) * k;
    } else {
      out.clampX = x;
      out.clampZ = z;
    }
  }
  return out;
};
let lastCurbBump = 0;
let curbLift = 0;
let roadBaseLift = 0.23;

const obstacleIndex = makeObstacleIndex([], 18);
obstacleIndex.addMany(roadsLayer.colliders);
obstacleIndex.addMany(streetScenery.colliders);
obstacleIndex.addMany(sanguinetVille.colliders);
obstacleIndex.addMany(sanguinetAssetsHD.colliders);
obstacleIndex.addMany(sanguinetCenter.colliders);
obstacleIndex.addMany(rueEglise.colliders);
obstacleIndex.addMany(retroUrban.colliders);
// Ajoute aussi les troncs d'arbres forestiers dans PLAY_BOUNDS (hors chaussée)
for (let i = 0; i < sangTrees.length; i++) {
  const tx = sangTrees[i][0], tz = sangTrees[i][1];
  if (!inCenterDrive(tx, tz)) continue;
  const cbT = queryRoadCurb(tx, tz, curbQueryOut);
  if (cbT.found && cbT.excess < 0.35) continue;
  obstacleIndex.add(tx, tz, 0.30, 'tree');
}
const poleHitOut = { hit: false, pushX: 0, pushZ: 0, nx: 0, nz: 0, kind: '', count: 0 };
const bldgHitOut = { hit: false, pushX: 0, pushZ: 0, nx: 0, nz: 0 };
let lastPoleBump = 0;

const car = vehicle('drive', '#e2b66b', true);
scene.add(car);

// Faisceaux de phares additifs + SpotLight physique sans ombre (visible=true permanent => 0 recompilation shader runtime)
const headBeamGroup = new THREE.Group();
headBeamGroup.visible = false;
scene.add(headBeamGroup);
const headSpot = new THREE.SpotLight('#fff2d6', 0, 54, 0.54, 0.46, 1.5);
headSpot.castShadow = false;
scene.add(headSpot, headSpot.target);
const beamPoolTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 114, 4, 32, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 244, 210, 0.56)');
  g.addColorStop(0.45, 'rgba(255, 232, 178, 0.22)');
  g.addColorStop(1.0, 'rgba(255, 224, 160, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const beamPoolGeo = new THREE.PlaneGeometry(6.4, 22.0).rotateX(-Math.PI * 0.5);
const beamPoolMat = new THREE.MeshBasicMaterial({
  map: beamPoolTex, transparent: true, opacity: 0, depthWrite: false,
  blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
});
const beamPoolMesh = new THREE.Mesh(beamPoolGeo, beamPoolMat);
beamPoolMesh.position.set(0, 0.06, 12.6);
beamPoolMesh.renderOrder = 11;
const beamConeGeo = new THREE.ConeGeometry(1.35, 13.5, 12, 1, true);
beamConeGeo.translate(0, -6.75, 0);
beamConeGeo.rotateX(-Math.PI * 0.5 + 0.08);
const beamConeMat = new THREE.MeshBasicMaterial({
  color: '#fff2cf', transparent: true, opacity: 0, depthWrite: false,
  side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
});
for (const sx of [-0.62, 0.62]) {
  const cone = new THREE.Mesh(beamConeGeo, beamConeMat);
  cone.position.set(sx, 0.72, 1.95);
  headBeamGroup.add(cone);
}
headBeamGroup.add(beamPoolMesh);
let headBeamLevel = 0;

// Trafic routier IA concentré dans le Centre-Ville de Sanguinet
const trafficRoads = [
  ...(roadsData.main || []).map(pts => ({ pts, kind: 'main' })),
  ...(roadsData.local || []).map(pts => ({ pts, kind: 'local' })),
].filter(r => Array.isArray(r.pts) && r.pts.length >= 2 && r.pts.some(([x, z]) => inCenterDrive(x, z)));
const cycleRadarPaths = (roadsData.cycle || [])
  .filter(p => p.length >= 2 && inSanguinet(p[0][0], p[0][1]));
const aiTraffic = createAiTraffic(scene, {
  roadPaths: trafficRoads,
  sampleGroundYAt,
  maxCars: IS_MOBILE ? 7 : 14,
});

// Vie urbaine 3D : piétons articulés sur les trottoirs + PNJ de place + cyclistes sur la Vélodyssée
const livingWorld = createSanguinetLivingWorld(scene, {
  roadsData,
  buildingsData: sangBuildings,
  sampleGroundYAt,
  pedCount: IS_MOBILE ? 28 : 44,
  cyclistCount: IS_MOBILE ? 6 : 12,
  carCount: 0,
  enableCastShadow: !IS_MOBILE && !IS_INTEGRATED_GPU,
});

// Flaques d'asphalte réfléchissantes Place de la Mairie / Café du Lac (reflets ciel + soleil couchant)
{
  const pCv = document.createElement('canvas');
  pCv.width = pCv.height = 128;
  const pCtx = pCv.getContext('2d');
  const pg = pCtx.createRadialGradient(64, 64, 14, 64, 64, 60);
  pg.addColorStop(0.0, 'rgba(255,255,255,1)');
  pg.addColorStop(0.65, 'rgba(255,255,255,0.82)');
  pg.addColorStop(1.0, 'rgba(255,255,255,0)');
  pCtx.fillStyle = pg;
  pCtx.fillRect(0, 0, 128, 128);
  const pAlpha = new THREE.CanvasTexture(pCv);
  const puddleMat = new THREE.MeshStandardMaterial({
    color: '#182433',
    alphaMap: pAlpha,
    transparent: true,
    opacity: 0.46,
    roughness: 0.12,
    metalness: 0.18,
    envMapIntensity: 1.6,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const puddleGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI * 0.5);
  const PUDDLE_SPOTS = [
    [4951.2, -304.5, 2.6, 1.5, 0.42],
    [4942.5, -312.8, 2.2, 1.2, -0.35],
    [4936.0, -327.0, 2.9, 1.7, -1.04],
    [4945.5, -334.0, 2.0, 1.1, 0.52],
    [4924.8, -311.5, 2.4, 1.4, 0.18],
    [4888.0, -248.0, 2.8, 1.6, -0.78],
    [4860.0, -210.0, 2.5, 1.3, -0.72],
    [4815.0, -142.0, 2.7, 1.4, -0.74],
  ];
  const puddleInst = new THREE.InstancedMesh(puddleGeo, puddleMat, PUDDLE_SPOTS.length);
  const _pmDummy = new THREE.Object3D();
  PUDDLE_SPOTS.forEach(([px, pz, rx, rz, rotY], idx) => {
    _pmDummy.position.set(px, sampleGroundYAt(px, pz) + 0.055, pz);
    _pmDummy.rotation.set(0, rotY, 0);
    _pmDummy.scale.set(rx, 1, rz);
    _pmDummy.updateMatrix();
    puddleInst.setMatrixAt(idx, _pmDummy.matrix);
  });
  puddleInst.instanceMatrix.needsUpdate = true;
  puddleInst.renderOrder = 1;
  puddleInst.matrixAutoUpdate = false;
  puddleInst.updateMatrix();
  scene.add(puddleInst);
  gameDisposables.push(pAlpha, puddleMat, puddleGeo);
}

// Synthétiseur audio procédural Web Audio (moteur, turbo, drift, klaxon & chrono) + Audio 3D spatialisé Three.js (chocs)
const gameAudio = createGameAudio();
const spatialAudio = createSpatialVehicleAudio({ camera, scene, enableEngine: false });
spatialAudio.setMuted(!gameAudio.isEnabled());
spatialAudio.setActive(true);

// Mode Chrono · Tour de la Mairie (multi-tours) & Grand Tour de Sanguinet (7 balises)
const raceHudEl = $('race-hud');
const raceStepEl = $('race-step');
const raceTargetEl = $('race-target');
const raceDistEl = $('race-dist');
const raceTimerEl = $('race-timer');
const raceBestEl = $('race-best');
const raceLastRowEl = $('race-last-row');
const raceLastEl = $('race-last');
const raceDeltaEl = $('race-delta');
const raceCompassArrowEl = $('race-compass-arrow');

const syncRaceButtons = () => {
  const actRace = checkpointRace.isActive();
  const cid = checkpointRace.getCircuitId();
  $('btn-race')?.classList.toggle('active', actRace && cid === 'mairie');
  $('btn-grand-tour')?.classList.toggle('active', actRace && cid === 'grand_tour');
  raceHudEl?.classList.toggle('active', actRace);
};

const checkpointRace = createCheckpointRace(scene, {
  roadPaths: trafficRoads,
  sampleGroundYAt,
  onCheckpoint: ({ circuitId, lap, nextIdx, nextName, total }) => {
    gameAudio.checkpoint(nextIdx, total);
    const prefix = circuitId === 'mairie' ? `Tour ${lap} · ${nextIdx + 1}/${total}` : `Étape ${nextIdx + 1}/${total}`;
    showToast(`${prefix} · ${nextName}`);
  },
  onLapComplete: ({ lap, lapTime, bestTime, delta, isNewBest }) => {
    if (isNewBest) gameAudio.victory();
    else gameAudio.checkpoint(5, 6);
    submitArcadeScore({
      boardId: 'tour_mairie',
      metricValue: lapTime,
      lowerIsBetter: true,
      vehicleLabel: GARAGE_CARS[curCarIdx]?.label || 'Voiture',
    });
    const txt = formatRaceTime(lapTime);
    if (raceBestEl) raceBestEl.textContent = `Record : ${formatRaceTime(bestTime)}`;
    if (raceLastRowEl && raceLastEl && raceDeltaEl) {
      raceLastRowEl.style.display = 'flex';
      raceLastEl.textContent = `T${lap} : ${txt}`;
      if (delta !== null) {
        raceDeltaEl.textContent = formatRaceDelta(delta);
        raceDeltaEl.className = `race-delta ${delta <= 0 ? 'fast' : 'slow'}`;
        raceDeltaEl.style.display = 'inline-block';
      } else {
        raceDeltaEl.style.display = 'none';
      }
    }
    showToast(
      isNewBest
        ? `Record Tour de la Mairie (Tour ${lap}) : ${txt}`
        : `Tour ${lap} en ${txt} (${formatRaceDelta(delta)})`
    );
  },
  onFinish: ({ time, bestTime, isNewBest }) => {
    gameAudio.victory();
    submitArcadeScore({
      boardId: 'grand_tour',
      metricValue: time,
      lowerIsBetter: true,
      vehicleLabel: GARAGE_CARS[curCarIdx]?.label || 'Voiture',
    });
    syncRaceButtons();
    const txt = formatRaceTime(time);
    showToast(isNewBest ? `Record Grand Tour : ${txt}` : `Grand Tour en ${txt}`);
  },
});

const player = new THREE.Vector3();
let speed = 0, heading = 0, camMode = 0, headlights = false, curCarIdx = 2;
let camOrbitYaw = 0, camOrbitPitch = 0, camDrag = false, camDragX = 0, camDragY = 0, camDragIdle = 99;
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.pointerType === 'touch') return;
  camDrag = true;
  camDragX = e.clientX;
  camDragY = e.clientY;
  camDragIdle = 0;
});
addEventListener('pointermove', e => {
  if (!camDrag) return;
  const dx = e.clientX - camDragX;
  const dy = e.clientY - camDragY;
  camDragX = e.clientX;
  camDragY = e.clientY;
  camOrbitYaw = THREE.MathUtils.clamp(camOrbitYaw - dx * 0.0045, -2.4, 2.4);
  camOrbitPitch = THREE.MathUtils.clamp(camOrbitPitch + dy * 0.0032, -0.12, 0.55);
  camDragIdle = 0;
});
const endCamDrag = () => { camDrag = false; };
addEventListener('pointerup', endCamDrag);
addEventListener('pointercancel', endCamDrag);
let lastBumpToast = 0;
const keys = new Set();

const resetToCafe = () => {
  const n = nearestRoad(4950, -304, roadPaths);
  player.set(n.x, sampleGroundYAt(n.x, n.z) + 0.23, n.z);
  heading = n.heading;
  speed = 0;
  camOrbitYaw = 0;
  camOrbitPitch = 0;
  showToast('Départ devant le Café du Lac');
};
resetToCafe();

// Traces de gomme persistantes sur le bitume lors des drifts & virages appuyés (zéro allocation)
const skidGeo = new THREE.PlaneGeometry(0.24, 1.05).rotateX(-Math.PI * 0.5);
const skidPool = Array.from({ length: 120 }, () => {
  const m = new THREE.Mesh(
    skidGeo,
    new THREE.MeshBasicMaterial({
      color: '#0e1116',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  m.visible = false;
  m.renderOrder = 9;
  scene.add(m);
  return { m, life: 0 };
});
let skidIdx = 0, skidCool = 0;
const spawnSkidPair = (x, y, z, yaw, halfTrack = 0.78, rearOff = 1.38) => {
  const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
  const rx = -cosY, rz = sinY;
  const bx = x - sinY * rearOff, bz = z - cosY * rearOff;
  for (const side of [-1, 1]) {
    const sk = skidPool[skidIdx++ % skidPool.length];
    sk.m.position.set(bx + rx * halfTrack * side, y + 0.03, bz + rz * halfTrack * side);
    sk.m.rotation.set(0, yaw, 0);
    sk.m.material.opacity = 0.52;
    sk.m.visible = true;
    sk.life = 16.0;
  }
};

// Fumée de drift & turbo
const smokeGeo = new THREE.SphereGeometry(0.32, 6, 5);
const smokePool = Array.from({ length: 28 }, () => {
  const m = new THREE.Mesh(smokeGeo, new THREE.MeshBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0, depthWrite: false }));
  m.visible = false; scene.add(m);
  return { m, life: 0, vx: 0, vy: 0, vz: 0 };
});
let smokeIdx = 0, smokeCool = 0;
const spawnSmoke = (x, y, z, tint = '#e2e8f0') => {
  const p = smokePool[smokeIdx++ % smokePool.length];
  p.m.material.color.set(tint);
  p.m.position.set(x, y + 0.25, z);
  p.m.scale.setScalar(0.55);
  p.m.visible = true;
  p.life = 0.55;
  p.vx = (Math.random() - 0.5) * 1.4;
  p.vy = 0.75 + Math.random() * 0.7;
  p.vz = (Math.random() - 0.5) * 1.4;
};

const playHorn = () => {
  gameAudio.unlock();
  gameAudio.horn();
  livingWorld.onHorn(player);
};

const toggleSound = () => {
  const on = gameAudio.toggle();
  spatialAudio.setMuted(!on);
  const btn = $('btn-sound');
  if (btn) {
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  showToast(on ? 'Audio moteur et effets 3D activés' : 'Audio coupé');
};

const toggleRace = (circuitId = 'mairie') => {
  gameAudio.unlock();
  const started = checkpointRace.toggle(circuitId);
  syncRaceButtons();
  if (raceLastRowEl) raceLastRowEl.style.display = 'none';
  if (started) {
    gameAudio.startRace();
    const best = checkpointRace.getBestTime(circuitId);
    if (raceBestEl) raceBestEl.textContent = `Record : ${formatRaceTime(best)}`;
    if (circuitId === 'mairie') {
      // Positionne proprement sur la ligne de départ devant le Café du Lac face à la Pharmacie si loin de la boucle
      if (Math.hypot(player.x - 4948.3, player.z + 301.0) > 160) {
        player.set(4948.3, sampleGroundYAt(4948.3, -301.0) + 0.23, -301.0);
        heading = Math.atan2(4933.0 - 4948.3, -327.3 - (-301.0));
        speed = 0;
      }
      showToast('Chrono Tour de la Mairie lancé · Cap sur la Pharmacie');
    } else {
      showToast('Grand Tour de Sanguinet lancé · Cap sur le Musée du Lac');
    }
  } else {
    showToast('Chrono arrêté');
  }
};

// Sélecteur visuel de voitures + peinture
const carBtns = [...document.querySelectorAll('.car-btn')];
const paintBtns = [...document.querySelectorAll('.swatch')];

const selectCar = (idx, silent = false) => {
  curCarIdx = ((idx % GARAGE_CARS.length) + GARAGE_CARS.length) % GARAGE_CARS.length;
  const spec = car.userData?.setCarModel?.(curCarIdx) || GARAGE_CARS[0];
  if ($('car-name')) $('car-name').textContent = spec.label;
  carBtns.forEach(b => b.classList.toggle('active', +b.dataset.car === curCarIdx));
  shadowDirty = true;
  setTimeout(() => { shadowDirty = true; }, 450);
  if (!silent) {
    showToast(`Véhicule : ${spec.label}`);
  }
};
selectCar(2, true);
$('garage-dock')?.addEventListener('click', e => {
  const carBtn = e.target.closest('.car-btn');
  if (carBtn) {
    selectCar(+carBtn.dataset.car);
    $('garage-dock')?.classList.remove('open');
    $('btn-garage-toggle')?.classList.remove('active');
    return;
  }
  const paintBtn = e.target.closest('.swatch');
  if (paintBtn) {
    paintBtns.forEach(x => x.classList.toggle('active', x === paintBtn));
    car.userData?.setCarPaint?.(paintBtn.dataset.paint || null);
    showToast(`Peinture : ${paintBtn.title}`);
  }
});
$('btn-garage-toggle')?.addEventListener('click', () => {
  const open = $('garage-dock')?.classList.toggle('open');
  $('btn-garage-toggle')?.classList.toggle('active', Boolean(open));
});

const updateInteriorLight = () => {
  // Midi Landes = 0.45, Golden Hour = 1.25, Nuit Néon = 2.3 (boosté quand phares allumés)
  const base = ambIdx === 2 ? 2.35 : (ambIdx === 1 ? 1.25 : 0.45);
  car.userData?.setInteriorLighting?.(headlights ? Math.max(base, 1.85) : base);
};

const toggleLights = () => {
  headlights = !headlights;
  car.userData?.setHeadlights?.(headlights);
  updateInteriorLight();
  $('btn-lights')?.classList.toggle('active', headlights);
  showToast(headlights ? 'Phares et habitacle allumés' : 'Phares éteints');
};

const cycleCam = () => {
  camMode = (camMode + 1) % 3;
  showToast(['Vue poursuite', 'Vue capot', 'Vue aérienne'][camMode]);
};
const cycleTime = () => {
  applyAmbience(ambIdx + 1);
  const wantLights = ambIdx === 2;
  if (headlights !== wantLights) {
    headlights = wantLights;
    car.userData?.setHeadlights?.(headlights);
  }
  updateInteriorLight();
};

$('btn-race')?.addEventListener('click', () => toggleRace('mairie'));
$('btn-sound')?.addEventListener('click', toggleSound);
$('btn-time')?.addEventListener('click', cycleTime);
const toggleBloom = () => {
  userBloomOverride = !bloomEnabled;
  bloomEnabled = userBloomOverride;
  $('btn-bloom')?.classList.toggle('active', bloomEnabled);
  if (bloomEnabled && !composer) initPostProcessing();
  showToast(bloomEnabled
    ? (gtaoPass ? 'Post-FX (GTAO + Bloom) activé' : 'Bloom cinématique activé')
    : 'Post-FX désactivé (rendu direct)');
};
$('btn-bloom')?.addEventListener('click', toggleBloom);
updateInteriorLight();

addEventListener('keydown', e => {
  keys.add(e.code);
  if (gameAudio.isEnabled() && (e.code === 'KeyW' || e.code === 'KeyZ' || e.code === 'ArrowUp' || e.code === 'KeyS' || e.code === 'ArrowDown')) {
    gameAudio.unlock();
  }
  if (e.repeat) return;
  if (e.code === 'KeyG') selectCar(curCarIdx + 1);
  else if (/^Digit[1-9]$/.test(e.code)) selectCar(Number(e.code.slice(5)) - 1);
  else if (e.code === 'KeyF') toggleRace('mairie');
  else if (e.code === 'KeyM') toggleSound();
  else if (e.code === 'KeyV') cycleCam();
  else if (e.code === 'KeyT') cycleTime();
  else if (e.code === 'KeyL') toggleLights();
  else if (e.code === 'KeyB') toggleBloom();
  else if (e.code === 'KeyH') playHorn();
  else if (e.code === 'KeyR') resetToCafe();
});
addEventListener('keyup', e => keys.delete(e.code));

// Commandes tactiles GTA Mobile : volant analogique progressif (pouce gauche) + pédales multi-touch (pouce droit)
const touchActions = new Set();
const activePointers = new Map();
let analogSteer = 0; // [-1 = droite .. +1 = gauche]
let steerPtrId = null;
const touchRoot = $('touch-controls');
const steerPad = $('steer-pad');
const steerKnob = $('steer-knob');
if (touchRoot) {
  const syncTouchClasses = () => {
    touchActions.clear();
    for (const act of activePointers.values()) {
      if (act) touchActions.add(act);
    }
    for (const btn of touchRoot.querySelectorAll('[data-touch]')) {
      btn.classList.toggle('pressed', touchActions.has(btn.dataset.touch));
    }
  };
  const updateAnalogSteer = clientX => {
    if (!steerPad) return;
    const rect = steerPad.getBoundingClientRect();
    const half = Math.max(24, rect.width * 0.42);
    const dx = clientX - (rect.left + rect.width * 0.5);
    const norm = THREE.MathUtils.clamp(dx / half, -1, 1);
    // Courbe progressive douce autour du centre pour garder le cap à 250 km/h
    const shaped = Math.sign(norm) * Math.pow(Math.abs(norm), 1.25);
    analogSteer = -shaped; // gauche = +1, droite = -1
    if (steerKnob) {
      steerKnob.style.transform = `translateX(${(norm * half * 0.78).toFixed(1)}px)`;
    }
  };
  const resetAnalogSteer = () => {
    steerPtrId = null;
    analogSteer = 0;
    steerPad?.classList.remove('active');
    if (steerKnob) steerKnob.style.transform = 'translateX(0px)';
  };
  const resolveTouchBtn = e => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    return el?.closest?.('[data-touch]')?.dataset?.touch || null;
  };
  touchRoot.addEventListener('pointerdown', e => {
    if (steerPad && e.target.closest('#steer-pad')) {
      e.preventDefault();
      if (gameAudio.isEnabled()) gameAudio.unlock();
      steerPtrId = e.pointerId;
      steerPad.classList.add('active');
      updateAnalogSteer(e.clientX);
      return;
    }
    const act = e.target.closest('[data-touch]')?.dataset?.touch;
    if (!act) return;
    e.preventDefault();
    if (gameAudio.isEnabled()) gameAudio.unlock();
    try { e.target.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
    activePointers.set(e.pointerId, act);
    syncTouchClasses();
  }, { passive: false });
  window.addEventListener('pointermove', e => {
    if (e.pointerId === steerPtrId) {
      updateAnalogSteer(e.clientX);
      return;
    }
    if (!activePointers.has(e.pointerId)) return;
    const act = resolveTouchBtn(e);
    if (act && activePointers.get(e.pointerId) !== act) {
      activePointers.set(e.pointerId, act);
      syncTouchClasses();
    }
  }, { passive: true });
  const endPtr = e => {
    if (e.pointerId === steerPtrId) resetAnalogSteer();
    if (activePointers.delete(e.pointerId)) syncTouchClasses();
  };
  window.addEventListener('pointerup', endPtr);
  window.addEventListener('pointercancel', endPtr);
  touchRoot.addEventListener('contextmenu', e => e.preventDefault());
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (csmRig) {
    csmRig.updateFrustums();
    shadowDirty = true;
  }
  const pr = Math.min(devicePixelRatio, MAX_PR);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  if (composer && bloomPass) {
    composer.setPixelRatio(pr);
    composer.setSize(innerWidth, innerHeight);
    bloomPass.resolution.set(Math.max(1, Math.floor(innerWidth * 0.5)), Math.max(1, Math.floor(innerHeight * 0.5)));
  }
});

// Mini-radar GTA (dessiné à 15 Hz sur un canvas 220×220)
const radarCv = $('radar-cv');
const rCtx = radarCv ? radarCv.getContext('2d') : null;
const drawRadar = () => {
  if (!rCtx) return;
  const W = 220, H = 220, cx = W / 2, cy = H / 2, scale = 0.36; // ~300 m de rayon centré sur le bourg
  rCtx.fillStyle = '#0a1424';
  rCtx.fillRect(0, 0, W, H);

  // Eau à l'ouest de la baie (x < 4550 approx)
  rCtx.fillStyle = '#123a56';
  const shoreX = cx + (4580 - player.x) * scale;
  if (shoreX > 0) rCtx.fillRect(0, 0, Math.min(W, shoreX), H);

  // Pistes cyclables Vélodyssée (ocre chaud discret)
  if (cycleRadarPaths.length) {
    rCtx.strokeStyle = 'rgba(245, 198, 128, 0.36)';
    rCtx.lineWidth = 1.6;
    rCtx.beginPath();
    for (let i = 0; i < cycleRadarPaths.length; i++) {
      const pts = cycleRadarPaths[i];
      if (Math.abs(pts[0][0] - player.x) > 750 && Math.abs(pts[pts.length - 1][0] - player.x) > 750) continue;
      for (let k = 0; k < pts.length; k++) {
        const rx = cx + (pts[k][0] - player.x) * scale;
        const ry = cy + (pts[k][1] - player.z) * scale;
        if (k === 0) rCtx.moveTo(rx, ry); else rCtx.lineTo(rx, ry);
      }
    }
    rCtx.stroke();
  }

  // Routes autour du joueur
  rCtx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
  rCtx.lineWidth = 2.4;
  rCtx.beginPath();
  for (let i = 0; i < roadPaths.length; i++) {
    const pts = roadPaths[i];
    if (Math.abs(pts[0][0] - player.x) > 750 && Math.abs(pts[pts.length - 1][0] - player.x) > 750) continue;
    for (let k = 0; k < pts.length; k++) {
      const rx = cx + (pts[k][0] - player.x) * scale;
      const ry = cy + (pts[k][1] - player.z) * scale;
      if (k === 0) rCtx.moveTo(rx, ry); else rCtx.lineTo(rx, ry);
    }
  }
  rCtx.stroke();

  // Points d'intérêt
  for (const pl of PLACES) {
    const rx = cx + (pl.x - player.x) * scale;
    const ry = cy + (pl.z - player.z) * scale;
    if (rx < 6 || rx > W - 6 || ry < 6 || ry > H - 6) continue;
    rCtx.fillStyle = pl.col;
    rCtx.beginPath(); rCtx.arc(rx, ry, 4, 0, Math.PI * 2); rCtx.fill();
  }

  // Cyclistes Vélodyssée sur le mini-radar (points émeraude)
  const cycPos = livingWorld.getCyclistPositions();
  rCtx.fillStyle = '#34d399';
  for (let i = 0; i < cycPos.length; i++) {
    const rx = cx + (cycPos[i].x - player.x) * scale;
    const ry = cy + (cycPos[i].z - player.z) * scale;
    if (rx < 4 || rx > W - 4 || ry < 4 || ry > H - 4) continue;
    rCtx.beginPath();
    rCtx.arc(rx, ry, 2.2, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Voitures IA sur le mini-radar
  const aiPos = aiTraffic.getPositions();
  rCtx.fillStyle = '#38bdf8';
  rCtx.strokeStyle = '#07111d';
  rCtx.lineWidth = 1.2;
  for (let i = 0; i < aiPos.length; i++) {
    const rx = cx + (aiPos[i].x - player.x) * scale;
    const ry = cy + (aiPos[i].z - player.z) * scale;
    if (rx < 4 || rx > W - 4 || ry < 4 || ry > H - 4) continue;
    rCtx.beginPath();
    rCtx.arc(rx, ry, 3.1, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.stroke();
  }

  // Balise checkpoint actif (avec tracé boucle Tour de la Mairie + clamp sur le bord du radar si loin)
  if (lastRaceState && lastRaceState.active) {
    if (lastRaceState.loop && Array.isArray(lastRaceState.checkpoints) && lastRaceState.checkpoints.length > 2) {
      rCtx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      rCtx.lineWidth = 2.2;
      rCtx.setLineDash([5, 3]);
      rCtx.beginPath();
      for (let i = 0; i < lastRaceState.checkpoints.length; i++) {
        const cp = lastRaceState.checkpoints[i];
        const lx = cx + (cp.x - player.x) * scale;
        const ly = cy + (cp.z - player.z) * scale;
        if (i === 0) rCtx.moveTo(lx, ly); else rCtx.lineTo(lx, ly);
      }
      rCtx.closePath();
      rCtx.stroke();
      rCtx.setLineDash([]);
    }
    const rawDx = (lastRaceState.targetX - player.x) * scale;
    const rawDy = (lastRaceState.targetZ - player.z) * scale;
    const maxR = W * 0.44;
    const mag = Math.hypot(rawDx, rawDy);
    const clampK = mag > maxR ? maxR / mag : 1;
    const tx = cx + rawDx * clampK;
    const ty = cy + rawDy * clampK;

    rCtx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    rCtx.lineWidth = 1.6;
    rCtx.setLineDash([4, 4]);
    rCtx.beginPath();
    rCtx.moveTo(cx, cy);
    rCtx.lineTo(tx, ty);
    rCtx.stroke();
    rCtx.setLineDash([]);

    const pulseR = 6 + Math.sin(timer.getElapsed() * 6.5) * 2;
    rCtx.strokeStyle = '#fde047';
    rCtx.lineWidth = 2.2;
    rCtx.beginPath(); rCtx.arc(tx, ty, pulseR, 0, Math.PI * 2); rCtx.stroke();
    rCtx.fillStyle = '#facc15';
    rCtx.beginPath(); rCtx.arc(tx, ty, 3.8, 0, Math.PI * 2); rCtx.fill();
  }

  // Flèche joueur orientée
  rCtx.save();
  rCtx.translate(cx, cy);
  rCtx.rotate(Math.PI - heading);
  rCtx.fillStyle = '#fb923c';
  rCtx.strokeStyle = '#ffffff';
  rCtx.lineWidth = 1.8;
  rCtx.beginPath();
  rCtx.moveTo(0, -9); rCtx.lineTo(6.5, 7); rCtx.lineTo(0, 3.5); rCtx.lineTo(-6.5, 7);
  rCtx.closePath(); rCtx.fill(); rCtx.stroke();
  rCtx.restore();
};

setLoad('Prêt !', 1);
const splashEl = $('gta-splash');
const menuEl = $('gta-menu');
let menuPhase = 'loading'; // 'loading' -> 'splash' -> 'menu' -> 'playing'

const openMenu = () => {
  menuPhase = 'menu';
  splashEl?.classList.remove('show');
  menuEl?.classList.add('show');
  const best = checkpointRace.getBestTime('mairie');
  if ($('menu-race-best')) {
    $('menu-race-best').textContent = best ? `Record : ${formatRaceTime(best)}` : 'Pas encore de record';
  }
  if (camera.fov !== 56) {
    camera.fov = 56;
    curFov = 56;
    camera.updateProjectionMatrix();
  }
  $('menu-play')?.focus();
  gameAudio.unlock();
};

const startDriving = (mode = 'free') => {
  menuPhase = 'playing';
  splashEl?.classList.remove('show');
  menuEl?.classList.remove('show');
  shadowDirty = true;
  gameAudio.unlock();
  if (mode === 'race') {
    if (!checkpointRace.isActive()) toggleRace('mairie');
  } else {
    showToast('Bienvenue au Centre-Ville de Sanguinet');
  }
};

splashEl?.addEventListener('click', openMenu);
$('menu-play')?.addEventListener('click', () => startDriving('free'));
$('menu-race')?.addEventListener('click', () => startDriving('race'));
$('btn-menu')?.addEventListener('click', () => {
  if (menuPhase === 'menu') startDriving('free');
  else openMenu();
});
window.addEventListener('keydown', e => {
  if (menuPhase === 'splash' && (e.code === 'Enter' || e.code === 'Space')) {
    e.preventDefault();
    openMenu();
  } else if (menuPhase === 'menu' && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
    const signs = [...(menuEl?.querySelectorAll('.menu-sign') || [])];
    if (!signs.length) return;
    e.preventDefault();
    const cur = signs.indexOf(document.activeElement);
    const dir = e.code === 'ArrowDown' ? 1 : -1;
    const next = cur < 0 ? 0 : (cur + dir + signs.length) % signs.length;
    signs[next]?.focus();
  } else if (menuPhase === 'menu' && (e.code === 'Enter' || e.code === 'Space')) {
    const active = document.activeElement;
    if (active?.classList?.contains('menu-sign')) {
      if (e.code === 'Space' && active.tagName === 'A') {
        e.preventDefault();
        active.click();
      }
      return;
    }
    e.preventDefault();
    startDriving('free');
  } else if (e.code === 'Escape') {
    if (menuPhase === 'playing') { e.preventDefault(); openMenu(); }
    else if (menuPhase === 'menu') { e.preventDefault(); startDriving('free'); }
  }
});

const camTarget = new THREE.Vector3();
const camWanted = new THREE.Vector3();
// Vecteurs & quaternions réutilisés pour l'inclinaison 3D sur la pente du relief (threejs-math, 0 allocation/frame)
const _upAxis = new THREE.Vector3(0, 1, 0);
const _carNormal = new THREE.Vector3(0, 1, 0);
const _qYaw = new THREE.Quaternion();
const _qTilt = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();
const turboFill = $('turbo-fill');
const spdEl = $('spd');
const gearEl = $('gear-el');
const placeEl = $('place-name');
const timer = new THREE.Timer();
timer.connect(document);
let placeTick = 0, radarTick = 0;
let lastShX = 1e9, lastShZ = 1e9, lastShYaw = 1e9, lastShTime = -1;
let lastCamShX = 1e9, lastCamShZ = 1e9, lastCsmFov = 56;
let csmSweepTimer = 0, csmSweepCount = 0;
let curFov = 56;
let perfAvgDt = 0.016, perfCheckT = 0, gtaoSlowStreak = 0;
let dynPr = Math.min(devicePixelRatio, MAX_PR);
const maxPr = dynPr;
const minPr = IS_MOBILE ? 0.72 : 1.0;
let pendingPr = null;
let lastRaceState = null;

// Précompilation asynchrone des shaders + décodage des visuels GTA VI avant d'afficher l'écran titre (0 flash, 0 saccade)
car.position.copy(player);
car.rotation.y = heading;
camera.position.set(player.x - Math.sin(heading) * 7.4, player.y + 2.95, player.z - Math.cos(heading) * 7.4);
camera.lookAt(player.x + Math.sin(heading) * 5.5, player.y + 1.25, player.z + Math.cos(heading) * 5.5);
camera.updateMatrixWorld();
if (csmRig) {
  patchSceneForCsm(csmRig, scene);
  csmRig.update();
  for (let i = 0; i < csmRig.lights.length; i++) csmRig.lights[i].target.updateMatrixWorld();
}
const CINE_CENTER = new THREE.Vector3(4985, 0, -360); // entre la Mairie, le Café du Lac et l'église
const cineLook = new THREE.Vector3();
let cineShadowT = 0;
const updateCinematic = (t, dt) => {
  const ang = 0.6 + t * 0.045;
  const rad = 135 + Math.sin(t * 0.07) * 18;
  const gy = sampleGroundYAt(CINE_CENTER.x, CINE_CENTER.z);
  camera.position.set(
    CINE_CENTER.x + Math.cos(ang) * rad,
    gy + 46 + Math.sin(t * 0.11) * 6,
    CINE_CENTER.z + Math.sin(ang) * rad
  );
  cineLook.set(CINE_CENTER.x, gy + 9, CINE_CENTER.z);
  camera.lookAt(cineLook);
  camera.updateMatrixWorld();
  if ((cineShadowT += dt) > 0.12) {
    cineShadowT = 0;
    if (csmRig) {
      csmRig.update();
      for (let i = 0; i < csmRig.lights.length; i++) csmRig.lights[i].target.updateMatrixWorld();
    }
    renderer.shadowMap.needsUpdate = true;
  }
};

await Promise.all([
  renderer.compileAsync(scene, camera),
  bloomEnabled ? initPostProcessing() : Promise.resolve(),
]);
// 1re image pré-rendue en coulisse sur l'orbite cinématique pour un fondu instantané
if (camera.fov !== 56) {
  camera.fov = 56;
  curFov = 56;
  camera.updateProjectionMatrix();
}
updateCinematic(0, 1);
grassNear.update(0, null, sunVec, AMBIENCES[ambIdx].sunCol, CINE_CENTER);
if (csmRig) patchSceneForCsm(csmRig, grassNear.group);
renderer.shadowMap.needsUpdate = true;
if (bloomEnabled && composer) composer.render();
else renderer.render(scene, camera);
$('load-game')?.classList.add('done');
menuPhase = 'splash';
splashEl?.classList.add('show');

renderer.setAnimationLoop(now => {
  timer.update(now);
  if (menuPhase === 'splash' || menuPhase === 'menu') {
    const cdt = Math.min(timer.getDelta(), 0.05);
    const ct = timer.getElapsed();
    if (gameWaterUniforms) gameWaterUniforms.uTime.value = ct;
    if (sky.visible && sky.material.uniforms.time) sky.material.uniforms.time.value = ct;
    if (forest) forest.updateWind(ct);
    grassLayer.update(ct, null, sunVec, AMBIENCES[ambIdx].sunCol);
    grassNear.update(ct, null, sunVec, AMBIENCES[ambIdx].sunCol, CINE_CENTER);
    updateCinematic(ct, cdt);
    if (bloomEnabled && composer) composer.render();
    else renderer.render(scene, camera);
    return;
  }
  if (menuPhase !== 'playing') return;
  const dt = Math.min(timer.getDelta(), 0.05);
  const elapsedSec = timer.getElapsed();
  if (gameWaterUniforms) gameWaterUniforms.uTime.value = elapsedSec;
  if (sky.visible && sky.material.uniforms.time) sky.material.uniforms.time.value = elapsedSec;
  if (forest) forest.updateWind(elapsedSec);
  grassLayer.update(elapsedSec, player, sunVec, AMBIENCES[ambIdx].sunCol);
  grassNear.update(elapsedSec, player, sunVec, AMBIENCES[ambIdx].sunCol);
  if (import.meta.env.DEV) {
    const nc = grassNear.getCounts();
    document.body.dataset.grassDebug = `${grassLayer.counts.grass}|${nc.cells}|${nc.tufts}`;
  }
  if (genericWallMat && Math.abs(genericWallMat.emissiveIntensity - windowGlowTarget) > 0.002) {
    genericWallMat.emissiveIntensity += (windowGlowTarget - genericWallMat.emissiveIntensity) * (1 - Math.exp(-dt * 3.5));
  }

  const fwd = (keys.has('KeyW') || keys.has('KeyZ') || keys.has('ArrowUp') || touchActions.has('up') ? 1 : 0)
            - (keys.has('KeyS') || keys.has('ArrowDown') || touchActions.has('down') ? 1 : 0);
  const kbSteer = (keys.has('KeyA') || keys.has('KeyQ') || keys.has('ArrowLeft') || touchActions.has('left') ? 1 : 0)
                - (keys.has('KeyD') || keys.has('ArrowRight') || touchActions.has('right') ? 1 : 0);
  const steer = steerPtrId !== null ? analogSteer : kbSteer;
  const brake = keys.has('Space') || touchActions.has('brake');
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || touchActions.has('boost');

  const spec = GARAGE_CARS[curCarIdx] || GARAGE_CARS[0];
  const maxMul = spec.maxMul || 1;
  speed = integrateSpeed(speed, fwd * (spec.accelMul || 1), dt, 'drive', brake, boost, maxMul);
  const maxSpd = 56 * maxMul * (boost ? 1.55 : 1);
  if (speed > maxSpd) speed = maxSpd;

  if (Math.abs(speed) > 0.25) {
    // Direction précise et stable même au-delà de 200–300 km/h
    const hiSpdDamp = 1 / (1 + Math.max(0, Math.abs(speed) - 24) * 0.016);
    const turnRate = (brake ? 2.65 : 1.95 * hiSpdDamp) * Math.min(1, Math.abs(speed) / 6) * Math.sign(speed);
    heading += steer * turnRate * dt;
  }

  const cSzPhys = car.userData?.getCarSize?.();
  const carHalfW = Math.max(0.58, (cSzPhys?.w || 1.85) * 0.46);
  const carHalfL = Math.max(1.15, (cSzPhys?.l || spec.len || 4.4) * 0.47);
  const moveDist = Math.abs(speed * dt);
  const subSteps = Math.max(1, Math.min(8, Math.ceil(moveDist / 0.40)));
  const subDt = dt / subSteps;
  let wantCurbLift = 0;

  for (let step = 0; step < subSteps; step++) {
    const nxP = player.x + Math.sin(heading) * speed * subDt;
    const nzP = player.z + Math.cos(heading) * speed * subDt;

    if (nxP < PLAY_BOUNDS.x0 || nxP > PLAY_BOUNDS.x1 || nzP < PLAY_BOUNDS.z0 || nzP > PLAY_BOUNDS.z1) {
      speed *= -0.35;
      showToast('Fin du centre-ville · Demi-tour');
      break;
    }
    if (sampleSdfAt(nxP, nzP) > 1.2) {
      speed *= -0.35;
      showToast('Bord du lac · La voiture ne flotte pas');
      break;
    }
    // Contention & ralentissement réaliste sur les bordures de trottoirs (impossible de sortir hors trottoir)
    let candX = nxP, candZ = nzP;
    const cb = queryRoadCurb(nxP, nzP, curbQueryOut);
    if (cb.found && cb.excess > 0.0) {
      if (cb.excess > 1.35) {
        // Bloque le dépassement lointain du trottoir en glissant le long de la bordure sans brider à basse vitesse sur route
        candX = cb.clampX;
        candZ = cb.clampZ;
        speed *= Math.exp(-subDt * 3.8);
        wantCurbLift = 0.13;
        if (Math.abs(speed) > 12 && elapsedSec - lastCurbBump > 0.65) {
          lastCurbBump = elapsedSec;
          gameAudio.bump(0.32);
        }
      } else {
        // Roues mordant légèrement le trottoir : légère friction naturelle sans plafond de vitesse
        speed *= Math.exp(-subDt * 1.1);
        wantCurbLift = 0.13 * Math.min(1, cb.excess / 0.55);
      }
    }

    // Résolution SAT OBB continue contre toutes les façades & porches (glissement latéral + rebond franc de face)
    if (collision.resolveBuildingOBB) {
      const bh = collision.resolveBuildingOBB(candX, candZ, heading, carHalfW, carHalfL, 0.36, bldgHitOut);
      if (bh.hit) {
        candX += bh.pushX;
        candZ += bh.pushZ;
        const absSpd = Math.abs(speed);
        const vx = Math.sin(heading) * speed;
        const vz = Math.cos(heading) * speed;
        const vn = vx * bh.nx + vz * bh.nz;
        const headOnRatio = absSpd > 0.05 ? Math.abs(vn) / absSpd : 1;
        if (absSpd > 2.4 && elapsedSec - lastPoleBump > 0.25) {
          lastPoleBump = elapsedSec;
          const imp = Math.min(1, absSpd / 18);
          gameAudio.bump(imp);
          spatialAudio.playImpactAt(
            candX + Math.sin(heading) * carHalfL,
            player.y + 0.65,
            candZ + Math.cos(heading) * carHalfL,
            imp,
          );
        }
        if (vn < 0) {
          if (headOnRatio > 0.55) {
            player.x = candX;
            player.z = candZ;
            speed = absSpd > 3.5 ? -speed * 0.24 : 0;
            break;
          }
          speed *= 0.78;
        }
      }
    } else if (collision(candX, candZ, 1.15)) {
      if (Math.abs(speed) > 4.5) gameAudio.bump(Math.min(1, Math.abs(speed) / 18));
      speed *= -0.25;
      break;
    }

    // Collision OBB voiture vs poteaux / lampadaires / potelets / panneaux / arbres
    const ph = obstacleIndex.resolveCarOBB(candX, candZ, heading, carHalfW, carHalfL, poleHitOut);
    if (ph.hit) {
      const resX = candX + ph.pushX;
      const resZ = candZ + ph.pushZ;
      const hitBldg = collision.hitsOBB ? collision.hitsOBB(resX, resZ, heading, carHalfW, carHalfL, 0.32) : collision(resX, resZ, 1.05);
      if (!hitBldg) {
        player.x = resX;
        player.z = resZ;
      }
      const absSpd = Math.abs(speed);
      const vx = Math.sin(heading) * speed;
      const vz = Math.cos(heading) * speed;
      const vn = vx * ph.nx + vz * ph.nz;
      const headOnRatio = absSpd > 0.05 ? Math.abs(vn) / absSpd : 1;
      if (vn < 0) {
        if (headOnRatio > 0.52) {
          speed = absSpd > 3.5 ? -speed * 0.24 : 0;
        } else {
          speed *= 0.68;
          const sideSign = Math.sign(Math.cos(heading) * ph.nx - Math.sin(heading) * ph.nz);
          heading += sideSign * Math.min(0.14, absSpd * 0.004) * Math.sign(speed || 1);
        }
      }
      if (absSpd > 2.2 && elapsedSec - lastPoleBump > 0.28) {
        lastPoleBump = elapsedSec;
        const imp = Math.min(1, absSpd / 16);
        gameAudio.bump(imp);
        spatialAudio.playImpactAt(player.x, player.y + 0.6, player.z, imp);
      }
      if (headOnRatio > 0.52) break;
    } else {
      player.x = candX;
      player.z = candZ;
    }
  }
  curbLift += (wantCurbLift - curbLift) * Math.min(1, dt * 14);

  // Trafic IA + accrochage doux
  const isNight = ambIdx === 2 || headlights;
  const trafficHit = aiTraffic.update(dt, player, isNight);
  livingWorld.update(dt, player, isNight);
  if (trafficHit.hit) {
    const tx = player.x + trafficHit.pushX * 0.65;
    const tz = player.z + trafficHit.pushZ * 0.65;
    const txHitsBldg = collision.hitsOBB ? collision.hitsOBB(tx, tz, heading, carHalfW, carHalfL) : collision(tx, tz, 1.05);
    if (!txHitsBldg) {
      player.x = tx;
      player.z = tz;
    }
    const phAfter = obstacleIndex.resolveCarOBB(player.x, player.z, heading, carHalfW, carHalfL, poleHitOut);
    const phHitsBldg = phAfter.hit && (collision.hitsOBB
      ? collision.hitsOBB(player.x + phAfter.pushX, player.z + phAfter.pushZ, heading, carHalfW, carHalfL)
      : collision(player.x + phAfter.pushX, player.z + phAfter.pushZ, 1.05));
    if (phAfter.hit && !phHitsBldg) {
      player.x += phAfter.pushX;
      player.z += phAfter.pushZ;
    }
    speed *= -0.25;
    gameAudio.bump(0.85);
    spatialAudio.playImpactAt(player.x, player.y + 0.65, player.z, 0.85);
    if (elapsedSec - lastBumpToast > 1.6) {
      lastBumpToast = elapsedSec;
      showToast('Accrochage');
    }
  }

  const gy = sampleGroundYAt(player.x, player.z);
  const cbPos = queryRoadCurb(player.x, player.z, curbQueryOut);
  const wantRoadBase = cbPos.found ? cbPos.yOff : 0.02;
  roadBaseLift += (wantRoadBase - roadBaseLift) * Math.min(1, dt * 12);
  player.y = gy + roadBaseLift + curbLift;

  // Alignement 3D fluide de la voiture sur la normale réelle du terrain via Quaternion (threejs-math, sans gimbal lock)
  const sinH = Math.sin(heading), cosH = Math.cos(heading);
  const gyF = sampleGroundYAt(player.x + sinH * 1.4, player.z + cosH * 1.4);
  const gyB = sampleGroundYAt(player.x - sinH * 1.4, player.z - cosH * 1.4);
  const gyR = sampleGroundYAt(player.x - cosH * 0.9, player.z + sinH * 0.9);
  const gyL = sampleGroundYAt(player.x + cosH * 0.9, player.z - sinH * 0.9);
  const slopeF = THREE.MathUtils.clamp((gyF - gyB) / 2.8, -0.22, 0.22);
  const slopeR = THREE.MathUtils.clamp((gyR - gyL) / 1.8, -0.22, 0.22);
  _carNormal.set(-sinH * slopeF + cosH * slopeR, 1.0, -cosH * slopeF - sinH * slopeR).normalize();
  _qYaw.setFromAxisAngle(_upAxis, heading);
  _qTilt.setFromUnitVectors(_upAxis, _carNormal);
  _qTarget.multiplyQuaternions(_qTilt, _qYaw);

  car.position.copy(player);
  car.quaternion.slerp(_qTarget, Math.min(1, dt * 12));
  car.userData?.updateSuspension?.(dt, speed, steer, brake || fwd < 0, boost);
  car.userData?.setBraking?.(brake || (fwd < 0 && speed > 0.5));
  car.userData?.setReversing?.(speed < -0.45);

  // Mise à jour des faisceaux additifs + SpotLight physique des phares avant (zéro allocation, zéro recompilation)
  const wantBeam = headlights ? (ambIdx === 2 ? 1.0 : 0.45) : 0;
  headBeamLevel += (wantBeam - headBeamLevel) * Math.min(1, dt * 10);
  const beamOn = headBeamLevel > 0.02;
  headBeamGroup.visible = beamOn;
  headSpot.intensity = beamOn ? headBeamLevel * 20 : 0;
  if (beamOn) {
    headBeamGroup.position.copy(player);
    headBeamGroup.quaternion.copy(car.quaternion);
    beamPoolMat.opacity = 0.72 * headBeamLevel;
    beamConeMat.opacity = 0.095 * headBeamLevel;
    headSpot.position.set(player.x + sinH * 1.75, player.y + 0.82, player.z + cosH * 1.75);
    headSpot.target.position.set(player.x + sinH * 20, player.y - 0.35, player.z + cosH * 20);
    headSpot.target.updateMatrixWorld();
  }

  // Audio DSP moteur / rapports / drift + retour de flamme échappement
  const isDrifting = Math.abs(speed) > 8.5 && (brake || Math.abs(steer) > 0.55);
  const audioTelemetry = gameAudio.update(dt, { speed, maxSpd, fwd, boost, drifting: isDrifting, audioType: spec.audio || 'sport4' });
  if (audioTelemetry?.popped) car.userData?.triggerExhaustPop?.(0.95);

  // Traces de gomme sur le bitume
  skidCool -= dt;
  if (isDrifting && skidCool <= 0) {
    skidCool = 0.045;
    const cSz = car.userData?.getCarSize?.();
    spawnSkidPair(player.x, gy + roadBaseLift + 0.02, player.z, heading, (cSz?.w || 1.9) * 0.39, (cSz?.l || 4.4) * 0.31);
  }
  for (let i = 0; i < skidPool.length; i++) {
    const sk = skidPool[i];
    if (sk.life <= 0) continue;
    sk.life -= dt;
    if (sk.life <= 0) { sk.m.visible = false; continue; }
    if (sk.life < 4.0) sk.m.material.opacity = (sk.life / 4.0) * 0.52;
  }

  // Défi Chrono checkpoints
  lastRaceState = checkpointRace.update(dt, player, elapsedSec);
  if (lastRaceState.active) {
    if (raceStepEl) {
      raceStepEl.textContent = lastRaceState.loop
        ? `${lastRaceState.title} · TOUR ${lastRaceState.lap} · ${lastRaceState.index + 1}/${lastRaceState.total}`
        : `${lastRaceState.title} · ${lastRaceState.index + 1}/${lastRaceState.total}`;
    }
    if (raceTargetEl) raceTargetEl.textContent = lastRaceState.name;
    if (raceDistEl) raceDistEl.textContent = `${Math.round(lastRaceState.dist)} m`;
    if (raceTimerEl) raceTimerEl.textContent = formatRaceTime(lastRaceState.elapsed);
    if (raceCompassArrowEl) {
      // Angle relatif au cap de la voiture : 0° = droit devant, +90° = droite, -90° = gauche
      const relDeg = ((heading - lastRaceState.targetYaw) * 180) / Math.PI;
      raceCompassArrowEl.style.transform = `rotate(${relDeg.toFixed(1)}deg)`;
    }
  }

  // Fumée de drift & turbo
  smokeCool -= dt;
  if (((brake || Math.abs(steer) > 0.5) && Math.abs(speed) > 9 || (boost && speed > 14)) && smokeCool <= 0) {
    smokeCool = 0.045;
    const rx = player.x - Math.sin(heading) * 1.55, rz = player.z - Math.cos(heading) * 1.55;
    spawnSmoke(rx, player.y, rz, boost && !brake ? '#bae6fd' : '#e2e8f0');
  }
  for (const p of smokePool) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.m.visible = false; continue; }
    p.m.position.x += p.vx * dt;
    p.m.position.y += p.vy * dt;
    p.m.position.z += p.vz * dt;
    p.m.scale.addScalar(dt * 1.5);
    p.m.material.opacity = (p.life / 0.55) * 0.36;
  }

  // Résolution adaptative fluide + garde-fou GTAO (verrouille 60 FPS même sur GPU modeste)
  perfAvgDt = perfAvgDt * 0.94 + dt * 0.06;
  if ((perfCheckT += dt) > 1.5) {
    perfCheckT = 0;
    if (gtaoPass) {
      if (perfAvgDt > 0.026) {
        gtaoSlowStreak++;
        if (gtaoSlowStreak >= 2) gtaoPass.enabled = false;
      } else {
        gtaoSlowStreak = 0;
        if (perfAvgDt < 0.017) gtaoPass.enabled = true;
      }
    }
    if (perfAvgDt > 0.025 && dynPr > minPr) pendingPr = Math.max(minPr, +(dynPr - 0.16).toFixed(2));
    else if (perfAvgDt < 0.0175 && dynPr < maxPr) pendingPr = Math.min(maxPr, +(dynPr + 0.10).toFixed(2));
    else if (perfAvgDt < 0.0175) pendingPr = null;
  }
  if (pendingPr !== null && Math.abs(speed) < 0.25) {
    if (Math.abs(pendingPr - dynPr) > 0.04) {
      dynPr = pendingPr;
      renderer.setPixelRatio(dynPr);
      if (bloomEnabled && composer) composer.setPixelRatio(dynPr);
    }
    pendingPr = null;
  }

  // Balayage CSM léger pendant le streaming initial (asphalte, maisons, voitures GLB)
  if (csmRig && csmSweepCount < 10) {
    csmSweepTimer += dt;
    if (csmSweepTimer >= 1.2) {
      csmSweepTimer = 0;
      csmSweepCount++;
      if (patchSceneForCsm(csmRig, scene) > 0) shadowDirty = true;
    }
  }

  // Distance culling par quartier
  for (let i = 0; i < gameCull.length; i++) {
    const c = gameCull[i];
    if (!c.obj) continue;
    const want = Math.hypot(player.x - c.x, player.z - c.z) < c.dist;
    if (c.obj.visible !== want) c.obj.visible = want;
  }

  // Caméra poursuite GTA anti-collision (spring-arm) + orbite souris + FOV dynamique vitesse/turbo
  if (!camDrag) {
    camDragIdle += dt;
    if (Math.abs(speed) > 1.2 && camDragIdle > 1.5) {
      const kRecenter = 1 - Math.exp(-dt * 2.8);
      camOrbitYaw += (0 - camOrbitYaw) * kRecenter;
      camOrbitPitch += (0 - camOrbitPitch) * kRecenter;
    }
  } else {
    camDragIdle = 0;
  }
  const backX = Math.sin(heading), backZ = Math.cos(heading);
  const camYaw = heading + camOrbitYaw;
  const armX = Math.sin(camYaw), armZ = Math.cos(camYaw);
  const spdAbs = Math.abs(speed);
  const wantFov = camMode === 2 ? 54 : 55 + Math.min(13, spdAbs * 0.28 + (boost && spdAbs > 6 ? 5.5 : 0));
  if (Math.abs(wantFov - curFov) > 0.05) {
    curFov += (wantFov - curFov) * Math.min(1, dt * 6);
    camera.fov = curFov;
    camera.updateProjectionMatrix();
  }
  if (camMode === 0) {
    const wantDist = 7.4 + spdAbs * 0.12 + (boost ? 1.0 : 0);
    let safeDist = wantDist;
    const baseCamH = 2.85 + camOrbitPitch * 5.2 + spdAbs * 0.015;
    if (collision.castCameraRay) {
      const rayT = collision.castCameraRay(
        player.x, player.y + 1.25, player.z,
        player.x - armX * wantDist, player.y + baseCamH, player.z - armZ * wantDist,
        gy, 0.82,
      );
      if (rayT < 1) {
        safeDist = Math.max(2.35, wantDist * rayT);
      }
    } else {
      let prevD = 0.25 * wantDist;
      for (let s = 0; s < 14; s++) {
        const t = 0.25 + (s / 13) * 0.75;
        const d = wantDist * t;
        const sx = player.x - armX * d;
        const sz = player.z - armZ * d;
        if (collision(sx, sz, 0.95)) {
          safeDist = Math.max(2.35, prevD - 0.5);
          break;
        }
        prevD = d;
      }
    }
    const lift = safeDist < 4.2 ? (4.2 - safeDist) * 0.72 : 0;
    const camH = baseCamH + lift;
    camWanted.set(player.x - armX * safeDist, player.y + camH, player.z - armZ * safeDist);
    camTarget.set(player.x + armX * 4.5, player.y + 1.25, player.z + armZ * 4.5);
  } else if (camMode === 1) {
    const carH = car.userData?.getCarSize?.()?.h || 1.35;
    camWanted.set(player.x + backX * 0.65, player.y + Math.max(1.22, carH * 0.92 + 0.14), player.z + backZ * 0.65);
    camTarget.set(player.x + backX * 20, player.y + 1.2, player.z + backZ * 20);
  } else {
    camWanted.set(player.x - armX * 22, player.y + 24, player.z - armZ * 22);
    camTarget.copy(player);
  }
  const minCamY = sampleGroundYAt(camWanted.x, camWanted.z) + 1.4;
  if (camWanted.y < minCamY) camWanted.y = minCamY;
  camera.position.lerp(camWanted, 1 - Math.exp(-dt * 9.5));
  if (camMode === 0 && collision(camera.position.x, camera.position.z, 0.65)) {
    camera.position.copy(camWanted);
  }
  camera.lookAt(camTarget);
  camera.updateMatrixWorld();

  // Ombres solaires (CSM 3 cascades sur desktop ou DirectionalLight texel-snapped sur mobile) synchronisées APRÈS la caméra
  const movedSh = Math.hypot(player.x - lastShX, player.z - lastShZ) > 1.15;
  const turnedSh = Math.abs(heading - lastShYaw) > 0.12;
  const camMoved = Math.hypot(camera.position.x - lastCamShX, camera.position.z - lastCamShZ) > 1.15;
  const shInterval = (IS_MOBILE || IS_INTEGRATED_GPU) ? 0.14 : 0.048;
  if (shadowDirty || ((movedSh || turnedSh || camMoved) && elapsedSec - lastShTime > shInterval)) {
    const wasDirty = shadowDirty;
    shadowDirty = false;
    lastShX = player.x; lastShZ = player.z; lastShYaw = heading; lastShTime = elapsedSec;
    lastCamShX = camera.position.x; lastCamShZ = camera.position.z;
    if (csmRig) {
      if (wasDirty) patchSceneForCsm(csmRig, scene);
      if (Math.abs(camera.fov - lastCsmFov) > 2.0) {
        csmRig.updateFrustums();
        lastCsmFov = camera.fov;
      }
      csmRig.update();
      for (let i = 0; i < csmRig.lights.length; i++) {
        csmRig.lights[i].target.updateMatrixWorld();
      }
    } else {
      const texel = (S_EXT * 2) / SH_MAP_SIZE;
      const shX = Math.round(player.x / texel) * texel;
      const shZ = Math.round(player.z / texel) * texel;
      sun.position.set(shX + sunVec.x * 140, player.y + Math.max(36, sunVec.y * 140), shZ + sunVec.z * 140);
      sun.target.position.set(shX, player.y, shZ);
      sun.target.updateMatrixWorld();
    }
    renderer.shadowMap.needsUpdate = true;
  }

  if (spdEl) spdEl.textContent = Math.round(spdAbs * 3.6);
  if (gearEl && audioTelemetry) gearEl.textContent = audioTelemetry.gear;
  if (turboFill && audioTelemetry) {
    const barFrac = Math.max(Math.min(1, spdAbs / Math.max(38, maxSpd)), audioTelemetry.rpmNorm * 0.92);
    turboFill.style.transform = `scaleX(${barFrac.toFixed(3)})`;
  }
  if ((radarTick += dt) > 0.065) { radarTick = 0; drawRadar(); }
  if ((placeTick += dt) > 0.4) {
    placeTick = 0;
    let best = PLACES[0], bestD = Infinity;
    for (const pl of PLACES) {
      const d = Math.hypot(player.x - pl.x, player.z - pl.z);
      if (d < bestD) { bestD = d; best = pl; }
    }
    if (placeEl) placeEl.textContent = best.name.replace(/^[^\p{L}\d]+/u, '');
  }

  if (bloomEnabled && composer && bloomPass && !renderer.xr.isPresenting) {
    // Bloom plus prononcé la nuit & au coucher de soleil, très subtil en plein midi
    bloomPass.strength = ambIdx === 2 ? 0.38 : (ambIdx === 1 ? 0.20 : 0.08);
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
});

window.addEventListener('pagehide', () => {
  renderer.setAnimationLoop(null);
  timer.dispose();
  gameAudio.dispose();
  spatialAudio.dispose();
  aiTraffic.dispose();
  livingWorld.dispose();
  checkpointRace.dispose();
  beamPoolTex.dispose();
  beamPoolGeo.dispose();
  beamPoolMat.dispose();
  beamConeGeo.dispose();
  beamConeMat.dispose();
  for (const res of gameDisposables) if (!res?.userData?.shared) res?.dispose?.();
  roadsLayer.dispose?.();
  townSidewalks.dispose?.();
  streetScenery?.dispose?.();
  asphalt.dispose?.();
  leSherlock?.dispose?.();
  sanguinetAssetsHD?.dispose?.();
  placeMairieHD?.dispose?.();
  rueEglise?.dispose?.();
  sanguinetVille?.dispose?.();
  realHouses?.dispose?.();
  retroFoliage?.dispose?.();
  retroUrban?.dispose?.();
  forest?.dispose?.();
  grassLayer.dispose?.();
  grassNear.dispose?.();
  for (const t of terrainPbrTex) t?.dispose?.();
  tGeo.dispose();
  terrainTiles.dispose();
  waterMesh.geometry.dispose();
  waterMesh.material.dispose();
  smokeGeo.dispose();
  for (const p of smokePool) p.m.material.dispose();
  skidGeo.dispose();
  for (const sk of skidPool) sk.m.material.dispose();
  envBandGeo.dispose();
  envBandMat.dispose();
  envHighGeo.dispose();
  envHighMat.dispose();
  envGndGeo.dispose();
  envGndMat.dispose();
  envRT?.dispose();
  pmrem.dispose();
  if (csmRig) disposeCsmRig(csmRig);
  gtaoPass?.dispose();
  composer?.dispose();
  smaaPass?.dispose();
  sanitizeHdrPass?.dispose();
  bloomRT?.dispose();
  renderer.dispose();
});
