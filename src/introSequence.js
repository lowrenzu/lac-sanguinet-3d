// Séquence d'ouverture cinématique en 4 actes :
// Acte I   « Lac du portail » (0,00 → 0,24) : la cuvette 3D du lac de la page d'accueil sur fond #05080d,
//          sans terre, sans eau, sans couches 3D ; la caméra plonge et sculpte la bathymétrie.
// Acte II  « L'eau »          (0,22 → 0,45) : l'eau apparaît dans la cuvette et monte depuis −21,8 m (fosse &
//          canyon de la Gourgue) jusqu'à la cote réelle NGF avec front lumineux.
// Acte III « La terre »       (0,44 → 0,66) : le relief terrestre se matérialise radialement depuis les berges du lac,
//          le ciel et la lumière dorée s'ouvrent pendant l'approche vers Port de Beaurivage.
// Acte IV  « Maquette vivante » (0,63 → 0,985) : émergence radiale depuis la terre du premier plan vers l'horizon
//          (voirie tracée au sol → digue, quais & parcelles → villas & quartiers → église & patrimoine → bosquets & pinède),
//          zéro objet flottant dans le ciel.
import * as THREE from 'three';
import { animate, spring } from 'motion';
import { createIntroCameraPath } from './introCamera.js';

const cubicBezier = (x1, y1, x2, y2) => {
  const sampleX = t => ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
  const sampleY = t => ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;
  const slopeX = t => (3 * (1 - 3 * x2 + 3 * x1) * t + 2 * (3 * x2 - 6 * x1)) * t + 3 * x1;
  return x => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const dx = sampleX(t) - x;
      const d = slopeX(t);
      if (Math.abs(dx) < 1e-5 || Math.abs(d) < 1e-6) break;
      t = Math.min(1, Math.max(0, t - dx / d));
    }
    let lo = 0, hi = 1;
    if (Math.abs(sampleX(t) - x) > 1e-4) {
      for (let i = 0; i < 10; i++) {
        t = 0.5 * (lo + hi);
        if (sampleX(t) < x) lo = t; else hi = t;
      }
    }
    return sampleY(t);
  };
};
const easeInOut = cubicBezier(0.42, 0, 0.58, 1);

const INTRO_MS = 9800;
const INTRO_HOUR_FROM = 7.4;
const EXAG_PEAK = 34;
const DRY_DELTA = -21.8;

export const REVEAL = [
  ['ui', 20, 10], ['top-tools', 90, 10], ['zone-map-card', 140, 10],
  ['pois', 190, 0], ['bottom-bar', 240, 10], ['sonar-box', 290, 10],
];

const clamp01 = (a, b, x) => Math.min(Math.max((x - a) / (b - a), 0), 1);
const smooth01 = (a, b, x) => easeInOut(clamp01(a, b, x));
const easeLand = cubicBezier(0.16, 1, 0.3, 1);
const easeFill = cubicBezier(0.28, 0.08, 0.22, 1);
const easeRise = cubicBezier(0.16, 1, 0.3, 1);
const PREFERS_REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Jalons des 4 actes (fraction de INTRO_MS = 9,8 s)
const K_CAM_WIDE = 0.28;            // Acte I → II : vue large de la baie (focale, maillage fin)
const K_WATER0 = 0.22, K_WATER1 = 0.45; // Acte II : l'eau monte dans le lac 3D
const K_LAND0 = 0.44, K_LAND1 = 0.65;   // Acte III : la terre se matérialise depuis les berges
const K_GLIDE0 = 0.43, K_CAM_END = 0.66; // Approche de Port de Beaurivage (trajectoire : src/introCamera.js)
const K_DROP0 = 0.635;              // Acte IV : émergence radiale « maquette vivante » depuis la terre (3,4 s)

/**
 * Loi cinématique d'émergence architecturale & organique depuis la terre (« maquette vivante ») :
 * - Aucun élément ne flotte jamais dans le ciel : à localT <= 0, l'élément est replié sous le relief
 *   (scaleY = 0.02, offsetY = (1 - scaleY)*pivotY - buryDepth).
 * - 0..0.72 : poussée franche hors du sol jusqu'à un léger dépassement mécanique/organique (1 + overshootAmp),
 *   fondations verrouillées sur la cote terrain pivotY.
 * - 0.72..1.0 : stabilisation élastique amortie d'horlogerie sur sa hauteur réelle (scaleY = 1, offsetY = 0).
 */
export function evalGroundEmergence(localT, buryDepth = 2.4, overshootAmp = 0.052, pivotY = 0.4) {
  const minS = 0.02;
  if (localT <= 0) {
    return {
      started: false,
      emerged: false,
      landed: false,
      done: false,
      offsetY: (1 - minS) * pivotY - buryDepth,
      scaleY: minS,
      flashAlpha: 0,
      ringProgress: 0,
      ringAlpha: 0,
      dustProgress: 0,
      dustAlpha: 0,
    };
  }
  if (localT >= 1) {
    return {
      started: true,
      emerged: true,
      landed: true,
      done: true,
      offsetY: 0,
      scaleY: 1,
      flashAlpha: 0,
      ringProgress: 1,
      ringAlpha: 0,
      dustProgress: 1,
      dustAlpha: 0,
    };
  }
  const crestT = 0.72;
  // Halo au sol : une seule enveloppe sur toute l'émergence (avant : retombait à 0 à la crête puis se rallumait d'un coup)
  const waveEnv = Math.sin(Math.PI * Math.pow(localT, 0.7));
  const ringProgress = 1 - Math.pow(1 - localT, 1.8);
  const halo = {
    flashAlpha: waveEnv * 0.36,
    ringProgress,
    ringAlpha: waveEnv * 0.42,
    dustProgress: ringProgress,
    dustAlpha: waveEnv * 0.30,
  };
  if (localT < crestT) {
    const u = localT / crestT;
    const rise = 1 - Math.pow(1 - u, 2.75);
    const sink = buryDepth * Math.pow(1 - u, 2.35);
    const scaleY = minS + (1 + overshootAmp - minS) * rise;
    const crestGuard = Math.max(0, scaleY - 1) * 3.4;
    const offsetY = (1 - scaleY) * pivotY - sink - crestGuard;
    return {
      started: true,
      emerged: u > 0.55,
      landed: u > 0.55,
      done: false,
      offsetY,
      scaleY,
      ...halo,
    };
  }
  const v = (localT - crestT) / (1 - crestT);
  // Ressort amorti de vitesse nulle à la crête : pas de cassure entre la poussée et la stabilisation
  const w = Math.PI * 1.65;
  const scaleY = 1 + overshootAmp * (Math.cos(v * w) + (3.4 / w) * Math.sin(v * w)) * Math.exp(-v * 3.4);
  const crestGuard = Math.max(0, scaleY - 1) * 3.4;
  const offsetY = (1 - scaleY) * pivotY - crestGuard;
  return {
    started: true,
    emerged: true,
    landed: true,
    done: false,
    offsetY,
    scaleY,
    ...halo,
  };
}

export const evalSkyDropStratum = evalGroundEmergence;

const _tmpQuat = new THREE.Quaternion();
const _tmpUp = new THREE.Vector3();

function applyObjectEmergence(obj, saved, offsetY, scaleFactor) {
  if (!obj || !saved) return;
  obj.position.y = saved.baseY + offsetY;
  obj.scale[saved.scaleAxis] = saved.baseScale * scaleFactor;
  obj.updateMatrix();
  obj.matrixWorldNeedsUpdate = true;
}

export function createIntroController({
  $, cam, ctl, renderer, scene, env, studioBg, HOME, HOME_WIDE = HOME, INTRO_FROM,
  ground = null, underKey = null, underRim = null, underKeyInt = 2.2, underRimInt = 1.35,
  sampleGroundYAt = null, getSkyDropStrata = null,
  prefetchHd = null, homeHour = null, setHour = null,
  uniforms, waterU, water, morphShared, geo, ignBuildings, roadsLayer, riseRoots, archeo,
  getLakeDecor, getExag, setExag, getCurNgf, setCurNgf, getWaterDelta, setWaterDelta,
  getWaterY, isLakeOnly, applyExag, setTerrainDetail, syncArcheoExag, syncSceneryVisibility,
  syncLakeOnly, setLoaderPaused, updateViewShiftWant, getViewShiftWant, setViewShift, getLoadEl,
  willAutoStartTour, onIntroDone,
}) {
  const DEFAULT_FOV = cam.fov;
  const titleEl = $('intro-title');
  const introBg = new THREE.Color('#05080d');
  let intro = null, sunAnim = null, titleAnim = null;
  let phase2TerrainUpgraded = false;
  let fullTerrain = false;
  let lastCamFov = -1, lastOffX = 1e9, lastOffY = 1e9;
  const tmpPos = new THREE.Vector3(), tmpTgt = new THREE.Vector3();
  const fs0 = { r: 0, g: 0, b: 0 }, fs1 = { r: 0, g: 0, b: 0 };

  // Effets GPU 3D cinématiques de l'Acte IV : voile lumineux atmosphérique descendant + flash d'impact + double onde radiale
  let fxGroup = null;
  const fxPool = [];
  let ringGeo = null, veilGeo = null, flashGeo = null;

  const buildFeatheredRingGeo = () => {
    const segs = 64;
    const radii = [0.74, 0.91, 1.0];
    const weights = [0.0, 1.0, 0.0];
    const verts = [];
    const norms = [];
    const cols = [];
    const idx = [];
    for (let r = 0; r < radii.length; r++) {
      const rad = radii[r];
      const w = weights[r];
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        verts.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
        norms.push(0, 1, 0);
        cols.push(w, w, w);
      }
    }
    const row = segs + 1;
    for (let r = 0; r < radii.length - 1; r++) {
      for (let s = 0; s < segs; s++) {
        const a = r * row + s;
        const b = a + 1;
        const c = (r + 1) * row + s;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    return g;
  };

  const buildSoftDiscGeo = () => {
    const segs = 48;
    const rings = [
      [0.0, 1.0],
      [0.32, 0.72],
      [0.68, 0.24],
      [1.0, 0.0],
    ];
    const verts = [0, 0, 0];
    const norms = [0, 1, 0];
    const cols = [1, 1, 1];
    const idx = [];
    for (let r = 1; r < rings.length; r++) {
      const [rad, w] = rings[r];
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        verts.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
        norms.push(0, 1, 0);
        cols.push(w, w, w);
      }
    }
    const row = segs + 1;
    for (let s = 0; s < segs; s++) {
      idx.push(0, 1 + s + 1, 1 + s);
    }
    for (let r = 0; r < rings.length - 2; r++) {
      const r0 = 1 + r * row;
      const r1 = r0 + row;
      for (let s = 0; s < segs; s++) {
        idx.push(r0 + s, r1 + s, r0 + s + 1, r0 + s + 1, r1 + s, r1 + s + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    return g;
  };

  const buildAtmosphericVeilGeo = () => {
    // Voile volumétrique doux et large (aucune ligne fine ni cône dur : fondu gaussien sur les 4 bords)
    const verts = [];
    const norms = [];
    const cols = [];
    const idx = [];
    const nx = 8, ny = 8;
    let baseV = 0;
    for (const ang of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let iy = 0; iy <= ny; iy++) {
        const v = iy / ny;
        const wy = Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(v, 0.72))), 1.35) * Math.pow(Math.max(0, 1 - v), 1.45);
        for (let ix = 0; ix <= nx; ix++) {
          const u = ix / nx;
          const wx = Math.pow(Math.sin(Math.PI * u), 2.35);
          const w = wx * wy;
          const lx = (u - 0.5) * 2.0;
          verts.push(lx * ca, v, lx * sa);
          norms.push(-sa, 0, ca);
          cols.push(w, w, w);
        }
      }
      const stride = nx + 1;
      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < nx; ix++) {
          const a = baseV + iy * stride + ix;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      baseV += (nx + 1) * (ny + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    return g;
  };

  const makeAdditiveFxMat = hex => new THREE.MeshBasicMaterial({
    color: hex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    fog: false,
  });

  const ensureFxPool = count => {
    if (!fxGroup) {
      fxGroup = new THREE.Group();
      fxGroup.name = 'IntroSkyDropFX';
      fxGroup.renderOrder = 8;
      scene.add(fxGroup);
    }
    if (!ringGeo) ringGeo = buildFeatheredRingGeo();
    if (!veilGeo) veilGeo = buildAtmosphericVeilGeo();
    if (!flashGeo) flashGeo = buildSoftDiscGeo();
    while (fxPool.length < count) {
      const ringMat = makeAdditiveFxMat('#7dd3fc');
      const dustMat = makeAdditiveFxMat('#fde68a');
      const veilMat = makeAdditiveFxMat('#bae6fd');
      const flashMat = makeAdditiveFxMat('#fef3c7');
      const ring = new THREE.Mesh(ringGeo, ringMat);
      const dust = new THREE.Mesh(ringGeo, dustMat);
      const veil = new THREE.Mesh(veilGeo, veilMat);
      const flash = new THREE.Mesh(flashGeo, flashMat);
      for (const m of [ring, dust, veil, flash]) {
        m.visible = false;
        m.frustumCulled = false;
      }
      fxGroup.add(veil, flash, dust, ring);
      fxPool.push({ ring, ringMat, dust, dustMat, veil, veilMat, flash, flashMat });
    }
  };

  const clearFx = () => {
    for (const item of fxPool) {
      item.ring.visible = false;
      item.dust.visible = false;
      item.veil.visible = false;
      item.flash.visible = false;
      item.ringMat.opacity = 0;
      item.dustMat.opacity = 0;
      item.veilMat.opacity = 0;
      item.flashMat.opacity = 0;
    }
    if (fxGroup) fxGroup.visible = false;
  };

  const prewarmFx = () => {
    ensureFxPool(4);
    fxGroup.visible = true;
    const first = fxPool[0];
    if (first) {
      for (const [m, mat] of [[first.ring, first.ringMat], [first.dust, first.dustMat], [first.veil, first.veilMat], [first.flash, first.flashMat]]) {
        m.visible = true;
        mat.opacity = 0.001;
        m.position.set(HOME.target.x, 0.5, HOME.target.z);
        m.scale.set(24, 24, 24);
      }
    }
    // L'intro ne rend l'eau, le sol et le ciel que plus tard : sans cette passe, leurs pipelines GPU se compilent en plein vol (gels de 1 à 4 s)
    const wasWater = water?.visible, wasGround = ground?.visible, wasSky = env?.skyObj?.visible;
    if (water) water.visible = true;
    if (ground) ground.visible = true;
    if (env?.skyObj) env.skyObj.visible = true;
    return () => {
      clearFx();
      if (water && wasWater !== undefined) water.visible = wasWater;
      if (ground && wasGround !== undefined) ground.visible = wasGround;
      if (env?.skyObj && wasSky !== undefined) env.skyObj.visible = wasSky;
    };
  };

  // État des strates 3D de l'Acte IV (sauvegarde exacte des positions/échelles d'origine)
  let activeStrata = [];
  const startedStrataIds = new Set();
  const startedObjects = new Set();
  const controlledContainers = new Set();
  const savedObjects = new Map(); // Object3D -> { baseY, baseScaleY, tilted }

  const snapshotAndHideAllStrata = () => {
    savedObjects.clear();
    startedStrataIds.clear();
    startedObjects.clear();
    controlledContainers.clear();
    activeStrata = [];

    const rawStrata = typeof getSkyDropStrata === 'function' ? getSkyDropStrata() : null;
    const list = Array.isArray(rawStrata) && rawStrata.length
      ? rawStrata
      : [
          { id: 'roads', dropHeight: 150, squash: 0.015, color: '#7dd3fc', objects: [roadsLayer?.group], anchors: [[4985, -740]] },
          { id: 'world', dropHeight: 175, squash: 0.055, color: '#fbbf24', objects: [...(riseRoots || []), getLakeDecor()?.root], anchors: [[4960, -805]] },
        ];

    // Ordre d'apparition voulu : relief (déjà révélé) → forêts → villages (ports, maisons, monuments) → détails (routes, vie)
    const STRATA_ORDER = ['forest', 'ports', 'houses', 'monuments', 'roads', 'life'];
    const rank = id => { const r = STRATA_ORDER.indexOf(id); return r < 0 ? STRATA_ORDER.length : r; };
    list.sort((a, b) => rank(a.id) - rank(b.id));

    const n = list.length;
    const spanStart = K_DROP0;
    const spanEnd = 0.985;
    const durK = 0.118; // ~1,15 s d'éclosion souple par strate, en tuilage radial continu du port vers l'horizon
    const stepK = n > 1 ? (spanEnd - spanStart - durK) / (n - 1) : 0;

    list.forEach((st, idx) => {
      const rawItems = (st.items || st.objects || []).filter(Boolean);
      const items = [];
      for (let oi = 0; oi < rawItems.length; oi++) {
        const entry = rawItems[oi];
        const obj = entry?.isObject3D ? entry : entry?.obj;
        if (!obj) continue;
        if (!savedObjects.has(obj)) {
          let scaleAxis = 'y';
          if (obj.quaternion) {
            _tmpUp.set(0, 1, 0).applyQuaternion(_tmpQuat.copy(obj.quaternion).invert());
            const ax = Math.abs(_tmpUp.x), ay = Math.abs(_tmpUp.y), az = Math.abs(_tmpUp.z);
            scaleAxis = (ay >= ax && ay >= az) ? 'y' : (az >= ax ? 'z' : 'x');
          }
          const rawS = obj.scale?.[scaleAxis] ?? 1;
          savedObjects.set(obj, {
            baseY: obj.position.y,
            baseScale: rawS > 0.05 ? rawS : 1,
            scaleAxis,
          });
        }
        obj.visible = false;
        const autoDelay = rawItems.length > 1 ? (oi / (rawItems.length - 1)) * 0.22 : 0;
        const defaultPivot = Math.abs(obj.position.y) > 0.35 ? 0 : (st.pivotY ?? 0.35);
        items.push({
          obj,
          delay: Number.isFinite(entry?.delay) ? THREE.MathUtils.clamp(entry.delay, 0, 0.42) : autoDelay,
          buryDepth: Number.isFinite(entry?.buryDepth) ? entry.buryDepth : (st.buryDepth ?? 2.4),
          overshoot: Number.isFinite(entry?.overshoot) ? entry.overshoot : (st.overshoot ?? 0.052),
          pivotY: Number.isFinite(entry?.pivotY) ? entry.pivotY : defaultPivot,
        });
      }
      const containers = [
        ...(st.parentContainer ? [st.parentContainer] : []),
        ...(Array.isArray(st.parentContainers) ? st.parentContainers.filter(Boolean) : []),
      ];
      for (const c of containers) {
        controlledContainers.add(c);
        if (!savedObjects.has(c)) c.visible = false;
      }
      const waterYNow = getWaterY();
      const anchors = [];
      for (const [ax, az, rMax = 44] of (st.anchors || [])) {
        const rawGy = typeof sampleGroundYAt === 'function' ? sampleGroundYAt(ax, az) : (waterYNow + 2.0);
        // Garde uniquement les ancres franchement terrestres (> +1,2 m au-dessus du plan d'eau) pour qu'aucun halo ne déborde sur l'eau
        if (typeof sampleGroundYAt === 'function' && rawGy < waterYNow + 1.2) continue;
        anchors.push({ x: ax, y: rawGy + 0.10, z: az, rMax });
      }
      activeStrata.push({
        id: st.id || `s${idx}`,
        k0: spanStart + idx * stepK,
        k1: spanStart + idx * stepK + durK,
        buryDepth: st.buryDepth ?? 2.4,
        overshoot: st.overshoot ?? 0.052,
        pivotY: st.pivotY ?? 0.35,
        color: st.color || '#fde68a',
        dustColor: st.dustColor || '#fef3c7',
        items,
        containers,
        anchors,
        impacted: false,
        settled: false,
      });
    });

    // Compte total d'ancres FX nécessaires simultanément
    const totalAnchors = activeStrata.reduce((acc, s) => acc + s.anchors.length, 0);
    ensureFxPool(Math.max(4, totalAnchors));
    for (const s of activeStrata) s.fxOffset = 0;
    let cursor = 0;
    for (const s of activeStrata) {
      s.fxOffset = cursor;
      cursor += s.anchors.length;
    }
    clearFx();
  };

  const restoreAllStrataTransforms = () => {
    for (const st of activeStrata) {
      if (st.containers) {
        for (const c of st.containers) c.visible = true;
      }
    }
    for (const [obj, st] of savedObjects.entries()) {
      obj.visible = true;
      obj.position.y = st.baseY;
      obj.scale[st.scaleAxis] = st.baseScale;
      obj.updateMatrix();
      obj.matrixWorldNeedsUpdate = true;
    }
    savedObjects.clear();
    activeStrata = [];
    startedStrataIds.clear();
    startedObjects.clear();
    controlledContainers.clear();
    clearFx();
  };

  // Pastille discrète « Passer l'intro » (transition plein écran sans barres noires cinémascope)
  let skipPill = document.getElementById('intro-skip-pill');
  if (!skipPill) {
    skipPill = document.createElement('button');
    skipPill.id = 'intro-skip-pill';
    skipPill.type = 'button';
    skipPill.textContent = 'Passer l’intro · Échap';
    skipPill.style.cssText = 'position:fixed;left:50%;bottom:64px;transform:translate(-50%,10px);z-index:26;padding:7px 14px;border-radius:11px;border:1px solid rgba(186,230,253,0.28);background:var(--glass-bg-strong);backdrop-filter:blur(10px);color:rgba(224,242,254,0.92);font:300 11.5px/1 "IBM Plex Sans",system-ui,sans-serif;letter-spacing:0.04em;cursor:pointer;opacity:0;pointer-events:none;';
    document.body.appendChild(skipPill);
  }
  let skipCtrl = null;

  // Intro passée : la vue d'accueil sort d'un voile sombre au lieu d'apparaître par une coupe sèche
  const softenSkipCut = () => {
    const veil = document.createElement('div');
    veil.style.cssText = 'position:fixed;inset:0;z-index:30;background:#05080d;pointer-events:none;';
    document.body.appendChild(veil);
    veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 480, delay: 60, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' })
      .finished.catch(() => {}).then(() => veil.remove());
  };

  const setSkipVisible = show => {
    if (!skipPill) return;
    skipCtrl?.stop?.();
    skipPill.style.pointerEvents = show ? 'auto' : 'none';
    if (PREFERS_REDUCED_MOTION) {
      skipPill.style.opacity = show ? '1' : '0';
      skipPill.style.transform = 'translate(-50%, 0px)';
      return;
    }
    skipPill.style.willChange = 'transform, opacity';
    skipCtrl = show
      ? animate(
          skipPill,
          { opacity: [0, 1], transform: ['translate(-50%, 10px)', 'translate(-50%, 0px)'] },
          { type: spring, stiffness: 320, damping: 28, delay: 0.2 },
        )
      : animate(
          skipPill,
          { opacity: 0, transform: 'translate(-50%, 8px)' },
          { duration: 0.22, ease: [0.4, 0, 1, 1] },
        );
    skipCtrl.then(() => { skipPill.style.willChange = 'auto'; }, () => {});
  };

  const setShownExag = (shown, baseExag) => {
    uniforms.uExag.value = baseExag;
    uniforms.uExagBoost.value = shown - baseExag;
    $('exv').textContent = '×' + Math.round(shown);
  };

  const startIntro = wireState => {
    const goalExag = +$('exag').value;
    const uiEl = $('ui');
    const uiPanelW = innerWidth >= 640 && uiEl && !uiEl.classList.contains('collapsed') ? uiEl.getBoundingClientRect().right / 2 : 0;
    const fromPos = wireState?.pos ? new THREE.Vector3(...wireState.pos) : INTRO_FROM.pos.clone();
    const fromTgt = wireState?.target ? new THREE.Vector3(...wireState.target) : INTRO_FROM.target.clone();
    const startExag = wireState ? 1.0 : EXAG_PEAK;

    // Cadrage de début d'Acte IV : plus bas et un peu en recul sur le port, puis lent travelling jusqu'à HOME
    const hero = {
      pos: HOME.pos.clone().add(new THREE.Vector3(1.8, -2.4, 6.8)),
      target: HOME.target.clone().add(new THREE.Vector3(0, 5.8, 0)),
    };

    intro = {
      elapsed: 0,
      camAt: createIntroCameraPath({ from: { pos: fromPos, target: fromTgt }, wide: HOME_WIDE, hero, home: HOME }),
      fov0: wireState?.fov || 40,
      fov1: DEFAULT_FOV,
      offX0: wireState?.offsetX || 0,
      offY0: wireState?.offsetY || 0,
      offX1: -uiPanelW,
      exag0: startExag,
      exag1: goalExag,
      exagPeak: Math.max(goalExag, EXAG_PEAK),
      goalNgf: getCurNgf(),
      goalDelta: getWaterDelta(),
      bootSceneryExag: getExag(),
      bootSceneryDelta: getWaterDelta(),
    };

    ctl.target.copy(fromTgt);
    cam.position.copy(fromPos);
    cam.lookAt(ctl.target);
    cam.fov = intro.fov0;
    if (Math.abs(intro.offX0) > 0.5 || Math.abs(intro.offY0) > 0.5) {
      cam.setViewOffset(innerWidth, innerHeight, intro.offX0, intro.offY0, innerWidth, innerHeight);
    } else {
      cam.clearViewOffset();
    }
    cam.updateProjectionMatrix();
    setShownExag(intro.exag0, goalExag);

    // ── ACTE I : UNIQUEMENT LE LAC DE LA HOMEPAGE EN 3D (isobathes & comètes du portail, zéro grille carrée filaire) ──
    setWaterDelta(DRY_DELTA);
    uniforms.uWaterDelta.value = DRY_DELTA;
    waterU.uWaterDelta.value = DRY_DELTA;
    water.position.y = DRY_DELTA * intro.exag0;
    water.visible = false;

    uniforms.uLakeOnly.value = 1;
    waterU.uLakeOnly.value = 1;
    uniforms.uWire.value = Boolean($('wire') && $('wire').checked) ? 1 : 0;
    if (uniforms.uPortalLake) uniforms.uPortalLake.value = 1;
    uniforms.uIntroDry.value = 1;
    if (ground) ground.visible = false;
    if (underKey) underKey.intensity = underKeyInt;
    if (underRim) underRim.intensity = underRimInt;

    // Acte I : onde de cristallisation filaire → vrai lac (uMorph/uMorphRadius pilotés dans stepIntro) ; terminé (uMorph = 1) avant l'Acte II
    morphShared.uMorph.value = PREFERS_REDUCED_MOTION ? 1 : 0;
    morphShared.uMorphRadius.value = PREFERS_REDUCED_MOTION ? 200000 : -950;
    morphShared.uFillGlow.value = 0;

    setLoaderPaused(true);
    phase2TerrainUpgraded = false;
    fullTerrain = false;
    renderer.shadowMap.needsUpdate = false;
    setTerrainDetail(true, true);

    env.skyObj.visible = false;
    env.setSkyAlpha(0);
    scene.background = introBg;
    scene.fog.color.copy(introBg);
    scene.fog.density = 0;

    // Masque toutes les strates 3D jusqu'à la fin du mouvement de caméra (Acte IV)
    roadsLayer?.setVisible?.(false);
    if (ignBuildings?.mesh) ignBuildings.mesh.visible = false;
    getLakeDecor()?.setVisible?.(false);
    snapshotAndHideAllStrata();

    if (Number.isFinite(homeHour)) setHour?.(homeHour);
    sunAnim = { elapsed: 0, from: INTRO_HOUR_FROM, to: +$('hour').value };
    env.applyHour(INTRO_HOUR_FROM, true, true);
    env.setSkyAlpha(0);
    scene.fog.color.copy(introBg);
    scene.fog.density = 0;

    if (titleEl) {
      titleAnim?.stop?.();
      titleEl.style.opacity = '0';
    }
    lastCamFov = -1; lastOffX = 1e9; lastOffY = 1e9;
    setSkipVisible(true);
  };

  const endIntro = () => {
    if (!intro) return;
    const { exag1: finalExag, goalNgf, goalDelta, elapsed, bootSceneryExag, bootSceneryDelta } = intro;
    const skippedEarly = elapsed < INTRO_MS * 0.96;
    intro = null;
    if (skippedEarly) softenSkipCut();

    restoreAllStrataTransforms();

    cam.up.set(0, 1, 0);
    cam.fov = DEFAULT_FOV;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    ctl.target.copy(HOME.target);
    cam.position.copy(HOME.pos);
    ctl.update();

    uniforms.uExagBoost.value = 0;
    uniforms.uIntroDry.value = 0;
    if (uniforms.uPortalLake) uniforms.uPortalLake.value = 0;
    const wantWire = Boolean($('wire') && $('wire').checked);
    uniforms.uWire.value = wantWire ? 1 : 0;
    const lakeOnlyNow = isLakeOnly();
    uniforms.uLakeOnly.value = lakeOnlyNow ? 1 : 0;
    waterU.uLakeOnly.value = lakeOnlyNow ? 1 : 0;
    if (ground) ground.visible = !lakeOnlyNow;
    if (underKey) underKey.intensity = lakeOnlyNow ? underKeyInt : 0;
    if (underRim) underRim.intensity = lakeOnlyNow ? underRimInt : 0;

    if (Math.abs(getExag() - finalExag) > 0.02) {
      setExag(finalExag);
      applyExag(true);
    }
    uniforms.uExag.value = finalExag;
    $('exv').textContent = '×' + Math.round(finalExag);
    if (Math.abs(finalExag - bootSceneryExag) > 0.02) {
      setTimeout(() => {
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
      }, 260);
    }
    setCurNgf(goalNgf);
    setWaterDelta(goalDelta);
    uniforms.uWaterDelta.value = goalDelta;
    waterU.uWaterDelta.value = goalDelta;
    water.position.y = getWaterY();
    const dryNow = Boolean($('drylake') && $('drylake').checked);
    waterU.uFade.value = dryNow ? 0 : 1;
    water.visible = !dryNow;

    morphShared.uMorph.value = 1;
    morphShared.uMorphRadius.value = 200000;
    morphShared.uFillGlow.value = 0;
    if (skippedEarly || sunAnim) {
      sunAnim = null;
      env.applyHour(+$('hour').value, false, true);
    }
    env.setSkyAlpha(lakeOnlyNow ? 0 : 1);
    env.skyObj.visible = !lakeOnlyNow;
    scene.background = lakeOnlyNow ? studioBg : null;

    const deferToTour = !skippedEarly && Boolean(willAutoStartTour?.());
    phase2TerrainUpgraded = false;
    if (!deferToTour) {
      for (const r of riseRoots || []) {
        if (r) r.scale.y = 1;
      }
      if (ignBuildings?.mesh) ignBuildings.mesh.visible = !lakeOnlyNow && Boolean($('bldg')?.checked);
      if (Math.abs(finalExag - bootSceneryExag) > 0.02 || Math.abs(goalDelta - bootSceneryDelta) > 0.01) {
        syncArcheoExag();
      } else {
        archeo.updateExag(getExag(), getWaterY(), dryNow);
        syncSceneryVisibility(true);
      }
      syncLakeOnly();
    }
    setTerrainDetail(false, false, false);
    requestAnimationFrame(() => env.updateShadowFocus(cam.position, ctl.target, true));
    setTimeout(() => setLoaderPaused(false), 650);
    setTimeout(() => { const loadEl = getLoadEl(); if (loadEl && loadEl.isConnected) loadEl.remove(); }, 400);
    setSkipVisible(false);

    document.body.classList.remove('intro');
    updateViewShiftWant();
    const want = getViewShiftWant();
    setViewShift(want);
    if (want > 0.25) cam.setViewOffset(innerWidth, innerHeight, -want, 0, innerWidth, innerHeight);
    else cam.clearViewOffset();

    if (!deferToTour && !PREFERS_REDUCED_MOTION) {
      for (const [id, delay, dy] of REVEAL) {
        const el = $(id);
        if (!el) continue;
        el.style.willChange = 'transform, opacity';
        const ctrl = animate(
          el,
          {
            opacity: [0, 1],
            transform: [dy ? `translateY(${dy}px)` : 'translateY(0px)', 'translateY(0px)'],
          },
          { type: spring, stiffness: 280, damping: 28, mass: 0.9, delay: delay / 1000 },
        );
        ctrl.then(() => {
          el.style.willChange = 'auto';
          el.style.transform = '';
          el.style.opacity = '';
        }, () => {});
      }
    }
    if (titleEl) {
      titleAnim?.stop?.();
      titleAnim = null;
      titleEl.style.willChange = 'auto';
      titleEl.style.opacity = '0';
    }
    onIntroDone?.({ skippedEarly, deferToTour });
  };

  const cancelSun = () => { sunAnim = null; };
  skipPill?.addEventListener('click', endIntro);
  renderer.domElement.addEventListener('wheel', endIntro, { passive: true });
  const PASSIVE_KEYS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'Tab', 'PrintScreen']);
  addEventListener('keydown', e => {
    if (!intro || e.repeat || e.ctrlKey || e.metaKey || e.altKey || PASSIVE_KEYS.has(e.key) || /^F\d+$/.test(e.key)) return;
    endIntro();
  });

  const stepIntro = dt => {
    const dtClamped = Math.min(dt, 50);
    intro.elapsed += dtClamped;
    if (typeof window.__introFreeze === 'number') intro.elapsed = window.__introFreeze * INTRO_MS;
    const k = Math.min(Math.max(intro.elapsed / INTRO_MS, 0), 1);

    // ── CAMÉRA : un seul mouvement continu du dessin du lac à HOME (src/introCamera.js) ──
    intro.camAt(k, tmpPos, tmpTgt);
    ctl.target.copy(tmpTgt);
    cam.position.copy(tmpPos);
    cam.lookAt(ctl.target);

    // Focale : respiration optique cinématique (+1,5° à l'entrée de l'Acte IV qui se resserre doucement sur DEFAULT_FOV)
    const fovK = smooth01(0.03, K_CAM_WIDE, k);
    const heroFovBreath = k >= K_CAM_END && !PREFERS_REDUCED_MOTION ? 1.5 * (1 - smooth01(K_CAM_END, 0.992, k)) : 0;
    const nextFov = k >= K_CAM_END
      ? intro.fov1 + heroFovBreath
      : intro.fov0 + (intro.fov1 + 1.5 - intro.fov0) * fovK
        + 4.5 * Math.sin(Math.PI * smooth01(0.04, K_CAM_WIDE - 0.01, k))
        + 1.6 * Math.sin(Math.PI * smooth01(K_GLIDE0, K_CAM_END, k));
    const offDecay = 1 - smooth01(0.02, 0.24, k);
    const landShiftK = smooth01(0.26, 0.38, k);
    const curOffX = intro.offX0 * offDecay + intro.offX1 * landShiftK;
    const curOffY = intro.offY0 * offDecay;
    if (Math.abs(nextFov - lastCamFov) > 0.015 || Math.abs(curOffX - lastOffX) > 0.2 || Math.abs(curOffY - lastOffY) > 0.2) {
      lastCamFov = nextFov; lastOffX = curOffX; lastOffY = curOffY;
      cam.fov = nextFov;
      if (Math.abs(curOffX) > 0.25 || Math.abs(curOffY) > 0.25) {
        cam.setViewOffset(innerWidth, innerHeight, curOffX, curOffY, innerWidth, innerHeight);
      } else {
        cam.clearViewOffset();
      }
      cam.updateProjectionMatrix();
    }

    // ── ACTE I (0.00 → 0.24) : LAC DE LA HOMEPAGE EN 3D SEUL (part à plat sur le tracé du portail puis s'extrude en relief 3D) ──
    const up = easeRise(clamp01(0.02, 0.20, k));
    const down = smooth01(0.38, 0.66, k);
    const shownExag = intro.exag0 + (intro.exagPeak - intro.exag0) * up + (intro.exag1 - intro.exagPeak) * down * up;
    setShownExag(shownExag, intro.exag1);

    if (k >= K_CAM_WIDE - 0.02 && !phase2TerrainUpgraded) {
      phase2TerrainUpgraded = true;
      setTerrainDetail(false, false, true);
    }
    if (k >= K_CAM_END - 0.04 && !fullTerrain) {
      fullTerrain = true;
      setTerrainDetail(false, false, false);
    }

    // ── ACTE II (K_WATER0 = 0.23 → K_WATER1 = 0.47) : L'EAU APPARAÎT ET REMPLIT LE LAC 3D ──
    const fillRaw = clamp01(K_WATER0, K_WATER1, k);
    const fillCurve = easeFill(fillRaw);
    const nextDelta = DRY_DELTA * (1 - fillCurve) + intro.goalDelta * fillCurve;
    setWaterDelta(nextDelta);
    uniforms.uWaterDelta.value = nextDelta;
    waterU.uWaterDelta.value = nextDelta;
    water.position.y = nextDelta >= 0 ? nextDelta * (1 + (shownExag - 1) * 0.04) : nextDelta * shownExag;
    waterU.uFade.value = smooth01(K_WATER0, K_WATER0 + 0.04, k);
    water.visible = !($('drylake') && $('drylake').checked) && k > K_WATER0 + 0.005 && nextDelta > DRY_DELTA + 0.10;
    morphShared.uFillGlow.value = Math.sin(Math.PI * fillRaw) * 1.45 * (1 - smooth01(K_WATER1 - 0.04, K_WATER1 + 0.04, k));

    // ── ACTE I : ONDE DE CRISTALLISATION (effet des premières versions, intro_lab) : le filaire se fige en vrai lac depuis le centre ──
    if (!PREFERS_REDUCED_MOTION) {
      // Rayon calé sur l'emprise du lac (~5 km autour du centre de l'onde) : balayage lent et lisible de k = 0,02 à 0,21
      const waveK = smooth01(0.02, 0.21, k);
      morphShared.uMorph.value = clamp01(0, 0.24, k);
      morphShared.uMorphRadius.value = -950 + waveK * 7600 + smooth01(0.20, 0.26, k) * 195000;
    }
    uniforms.uIntroDry.value = 1 - smooth01(K_WATER0 + 0.03, K_WATER1 - 0.02, k);

    // ── ACTE III (K_LAND0 = 0.46 → K_LAND1 = 0.70) : LA TERRE APPARAÎT AUTOUR DU LAC + CIEL & LUMIÈRE ──
    const lakeOnlyUser = isLakeOnly();
    const landReveal = lakeOnlyUser ? 0 : smooth01(K_LAND0, K_LAND1 - 0.05, k);
    const lakeOnlyVal = 1 - landReveal;
    uniforms.uLakeOnly.value = lakeOnlyVal;
    waterU.uLakeOnly.value = lakeOnlyVal;

    const wantWireUser = Boolean($('wire') && $('wire').checked);
    uniforms.uWire.value = wantWireUser ? 1 : 0;
    if (uniforms.uPortalLake) {
      uniforms.uPortalLake.value = 1 - smooth01(K_LAND0, K_LAND1 - 0.02, k);
    }

    if (underKey) underKey.intensity = underKeyInt * (lakeOnlyUser ? 1 : lakeOnlyVal);
    if (underRim) underRim.intensity = underRimInt * (lakeOnlyUser ? 1 : lakeOnlyVal);
    if (ground) ground.visible = !lakeOnlyUser && landReveal > 0.68;

    if (!lakeOnlyUser) {
      // Le ciel s'ouvre juste avant la terre : jamais de sol en plein jour sous un ciel noir
      const skyK = smooth01(K_LAND0 - 0.02, K_LAND0 + 0.10, k);
      const showSky = skyK > 0.002;
      if (env.skyObj.visible !== showSky) {
        env.skyObj.visible = showSky;
        scene.background = showSky ? null : introBg;
      }
      if (showSky) env.setSkyAlpha(skyK);
      const outCS = renderer.outputColorSpace || THREE.SRGBColorSpace;
      introBg.getRGB(fs0, outCS);
      env.fogColor.getRGB(fs1, outCS);
      scene.fog.color.setRGB(
        fs0.r + (fs1.r - fs0.r) * skyK,
        fs0.g + (fs1.g - fs0.g) * skyK,
        fs0.b + (fs1.b - fs0.b) * skyK,
        outCS,
      );
      // Brume d'approche : fond l'océan sombre du décor lointain dans l'horizon, puis se dissipe près du port
      const haze = 1 + 2.6 * (1 - smooth01(K_CAM_END - 0.06, 0.82, k));
      scene.fog.density = env.getFogDensity() * skyK * haze;
    }

    // ── ACTE IV (k >= K_DROP0) : ÉMERGENCE RADIALE « MAQUETTE VIVANTE » DEPUIS LA TERRE ──
    if (k >= K_DROP0 - 0.01 && !lakeOnlyUser && !willAutoStartTour?.()) {
      if (fxGroup) fxGroup.visible = true;
      let anyLandedThisFrame = false;

      for (let i = 0; i < activeStrata.length; i++) {
        const st = activeStrata[i];
        const localT = clamp01(st.k0, st.k1, k);
        const em = evalGroundEmergence(localT, st.buryDepth, st.overshoot, st.pivotY);

        if (em.started) {
          startedStrataIds.add(st.id);
          if (st.containers) {
            for (let ci = 0; ci < st.containers.length; ci++) {
              const c = st.containers[ci];
              startedObjects.add(c);
              if (!c.visible) c.visible = true;
            }
          }
          for (let oi = 0; oi < st.items.length; oi++) {
            const it = st.items[oi];
            const saved = savedObjects.get(it.obj);
            if (!saved) continue;
            const subT = it.delay > 0 ? clamp01(it.delay, 1, localT) : localT;
            const subEm = (it.delay > 0 || it.buryDepth !== st.buryDepth || it.overshoot !== st.overshoot || it.pivotY !== st.pivotY)
              ? evalGroundEmergence(subT, it.buryDepth, it.overshoot, it.pivotY)
              : em;
            if (!subEm.started) continue;
            if (!startedObjects.has(it.obj)) {
              startedObjects.add(it.obj);
              it.obj.visible = true;
            }
            applyObjectEmergence(it.obj, saved, subEm.offsetY, subEm.scaleY);
          }
        }

        if (em.emerged && !st.impacted) {
          st.impacted = true;
          anyLandedThisFrame = true;
        }
        if (em.done && !st.settled) {
          st.settled = true;
          anyLandedThisFrame = true;
        }

        // Halo doré rasant purement terrestre accompagnant l'onde d'émergence (zéro cercle sur l'eau)
        for (let a = 0; a < st.anchors.length; a++) {
          const anchor = st.anchors[a];
          const fx = fxPool[st.fxOffset + a];
          if (!fx) continue;

          if (fx.veil.visible) fx.veil.visible = false;

          if (em.flashAlpha > 0.006) {
            fx.flash.visible = true;
            fx.flashMat.color.set(st.dustColor);
            fx.flashMat.opacity = em.flashAlpha * 0.22;
            const flashR = Math.max(12, anchor.rMax * 0.48);
            fx.flash.position.set(anchor.x, anchor.y + 0.06, anchor.z);
            fx.flash.scale.set(flashR, 1, flashR);
          } else {
            fx.flash.visible = false;
          }

          if (em.ringAlpha > 0.005) {
            fx.ring.visible = true;
            fx.ringMat.color.set(st.color);
            fx.ringMat.opacity = em.ringAlpha * 0.24;
            const rad = 6 + anchor.rMax * em.ringProgress;
            fx.ring.position.set(anchor.x, anchor.y + 0.05, anchor.z);
            fx.ring.scale.set(rad, 1, rad);
          } else {
            fx.ring.visible = false;
          }

          if (fx.dust.visible) fx.dust.visible = false;
        }
      }

      if (anyLandedThisFrame) {
        env.updateShadowFocus(cam.position, ctl.target, true);
      }
    }

    // Les ombres suivent la caméra dès l'approche. Sous 400 m seulement : au-dessus de 420 m, les cascades d'ombres se
    // détachent (lakeEnvironmentTSL.js) et leur retour recompilerait les matériaux en plein vol.
    if (k > K_DROP0 - 0.08 && cam.position.y < 400) {
      env.updateShadowFocus(cam.position, ctl.target);
    }

    if (k >= 1) endIntro();
  };

  let sunThrottle = 0;
  const stepSun = dt => {
    sunAnim.elapsed += Math.min(dt, 50);
    sunThrottle += dt;
    // La course du soleil se cale sur l'arrivée de la caméra (K_CAM_END) pour que les strates tombent dans la vraie lumière dorée
    const k = Math.min(Math.max(sunAnim.elapsed / (INTRO_MS * K_CAM_END), 0), 1);
    if (k < 1 && sunThrottle < 45) return;
    sunThrottle = 0;
    env.applyHour(sunAnim.from + (sunAnim.to - sunAnim.from) * easeLand(k), k < 1, Boolean(intro));
    if (k >= 1) sunAnim = null;
  };

  return {
    startIntro,
    endIntro,
    stepIntro,
    stepSun,
    cancelSun,
    prewarmFx,
    isActive: () => Boolean(intro),
    isFillPhase: () => Boolean(intro) && phase2TerrainUpgraded,
    isRevealPhase: () => Boolean(intro) && intro.elapsed >= INTRO_MS * (K_DROP0 - 0.015),
    isStratumStarted: id => !intro || startedStrataIds.has(id),
    isObjectControlled: obj => Boolean(intro && obj && (savedObjects.has(obj) || controlledContainers.has(obj))),
    isObjectStarted: obj => !intro || Boolean(obj && startedObjects.has(obj)),
    hasSunAnim: () => Boolean(sunAnim),
  };
}
