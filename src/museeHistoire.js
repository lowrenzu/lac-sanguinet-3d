import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement (design.md § Texte)
import './buttonSystem.css';
requestAnimationFrame(() => import('./uiTest.js'));
import {
  ACESFilmicToneMapping, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture,
  CatmullRomCurve3, ClampToEdgeWrapping, Color, ConeGeometry, CylinderGeometry,
  DirectionalLight, DoubleSide, Float32BufferAttribute, FogExp2, Group, HemisphereLight,
  InstancedMesh, LatheGeometry, LineBasicMaterial, LineSegments, LinearMipmapLinearFilter,
  MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PMREMGenerator,
  PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial, Raycaster,
  RingGeometry, SRGBColorSpace, Scene, ShaderMaterial, SphereGeometry, SpotLight,
  TextureLoader, Timer, Vector2, Vector3, WebGLRenderer,
} from 'three';
const THREE = {
  ACESFilmicToneMapping, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture,
  CatmullRomCurve3, ClampToEdgeWrapping, Color, ConeGeometry, CylinderGeometry,
  DirectionalLight, DoubleSide, Float32BufferAttribute, FogExp2, Group, HemisphereLight,
  InstancedMesh, LatheGeometry, LineBasicMaterial, LineSegments, LinearMipmapLinearFilter,
  MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PMREMGenerator,
  PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial, Raycaster,
  RingGeometry, SRGBColorSpace, Scene, ShaderMaterial, SphereGeometry, SpotLight,
  TextureLoader, Timer, Vector2, Vector3, WebGLRenderer,
};
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { APP_SCOPE } from './appScope.js';
import {
  MUSEE_LAC_POS, isMuseeDuLacBuilding,
  isSanguinetCenterBuilding, isCafeDuLacBuilding,
  isPlaceMairieBuilding, isExtraCenterBuilding,
} from './buildingFilters.js';

const decodeDbs1IfNeeded = bytes => {
  if (bytes.length < 4 || bytes[0] !== 0x44 || bytes[1] !== 0x42 || bytes[2] !== 0x53 || bytes[3] !== 0x31) return bytes;
  const payloadLen = bytes.length - 4;
  const n = payloadLen >>> 1;
  const out = new Uint8Array(payloadLen);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc = (acc + ((bytes[4 + i] << 8) | bytes[4 + n + i])) & 0xffff;
    out[i * 2] = acc & 0xff;
    out[i * 2 + 1] = acc >>> 8;
  }
  return out;
};
const gunzipIfNeeded = async bytes => {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b || typeof DecompressionStream === 'undefined') return decodeDbs1IfNeeded(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return decodeDbs1IfNeeded(new Uint8Array(await new Response(stream).arrayBuffer()));
};

// Métadonnées légères inline pour différer museeVitrine3D.js (~20 Ko) jusqu'à l'ouverture de la vitrine
const ARTIFACT_META = [
  { id: 'pirogue',   siteId: 'put-blanc',   short: 'Pirogue monoxyle' },
  { id: 'bronze',    siteId: 'matocq',      short: 'Armes en bronze' },
  { id: 'ceramique', siteId: 'la-foret',    short: 'Vase protohistorique' },
  { id: 'garluche',  siteId: 'estey-large', short: 'Garluche & Fer' },
  { id: 'monnaies',  siteId: 'losa',        short: 'Trésor de Losa' },
];
const artifactById = new Map(ARTIFACT_META.map(a => [a.id, a]));
const artifactBySiteId = new Map(ARTIFACT_META.map(a => [a.siteId, a]));

const REF_NGF = 20.70;
const EXAG = 3.5;
const ACT_SECONDS = 8.2; // ~8,2 s par chapitre historique (~49 s pour les 7 actes à ×1)

const $ = id => document.getElementById(id);
const setLoad = (pct, txt) => {
  const b = $('ld-bar'), s = $('ld-sub');
  if (b) b.style.width = `${Math.min(100, Math.round(pct))}%`;
  if (s && txt) s.textContent = txt;
};

let toastT = 0;
function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), 2600);
}

async function fetchBin(url) {
  let res = await fetch(`${url}.gz`).catch(() => null);
  if (!res || !res.ok) res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} (${url})`);
  const raw = new Uint8Array(await res.arrayBuffer());
  const decoded = await gunzipIfNeeded(raw);
  return decoded.buffer.slice(decoded.byteOffset, decoded.byteOffset + decoded.byteLength);
}
const fetchJson = url => fetch(url).then(r => {
  if (!r.ok) throw new Error(`HTTP ${r.status} (${url})`);
  return r.json();
});

// Courbe paléohydrologique calée sur les altitudes réelles des 5 villages (voir chaque site au sec avant submersion)
const WATER_CURVE = [
  [-1800, 5.90, 120],   // Acte 1 (-1800) : Matocq (7.57) à +1.67 m au sec (0/5 noyés)
  [-1250, 6.85, 260],
  [-950,  7.82, 440],   // Matocq ennoyé vers -1000
  [-700,  8.15, 580],   // Acte 2 (-700)  : Matocq noyé (-0.6 m), Put Blanc (9.45) à +1.30 m au sec (1/5 noyés)
  [-520,  9.05, 880],
  [-400,  9.95, 1180],  // Acte 3 (-400)  : Put Blanc noyé (-0.5 m), La Forêt (10.84) à +0.89 m au sec (2/5 noyés)
  [-240,  11.35, 1720], // La Forêt ennoyée vers -280
  [-100,  12.10, 2150], // Acte 4 (-100)  : La Forêt noyée (-1.3 m), Estey du Large (13.64) à +1.54 m au sec (3/5 noyés)
  [45,    13.80, 2820], // Estey du Large abandonné et ennoyé au Ier s. ap. J.-C.
  [200,   13.92, 2950], // Acte 5 (+200)  : Estey noyé (-0.3 m), Losa (14.38 fanum) AU SEC + 32 cm sous les Longs Ponts (4/5 noyés)
  [340,   14.22, 3180],
  [460,   16.85, 4250], // Submersion de Losa au Ve s.
  [550,   18.40, 4850], // Acte 6 (+550)  : 5/5 noyés + naissance du premier Sanguinet sur le plateau
  [1400,  20.15, 5580],
  [2026,  20.70, 5800], // Acte 7 (2026)  : Grand lac actuel & bourg complet de Sanguinet autour du Musée
];

function evalHydro(year) {
  if (year <= WATER_CURVE[0][0]) return { ngf: WATER_CURVE[0][1], area: WATER_CURVE[0][2] };
  for (let i = 1; i < WATER_CURVE.length; i++) {
    const [y0, n0, a0] = WATER_CURVE[i - 1];
    const [y1, n1, a1] = WATER_CURVE[i];
    if (year <= y1) {
      const t = (year - y0) / (y1 - y0);
      const s = t * t * (3 - 2 * t);
      return { ngf: n0 + (n1 - n0) * s, area: a0 + (a1 - a0) * s };
    }
  }
  return { ngf: REF_NGF, area: 5800 };
}

// 7 Actes documentaires : chaque village est cadré VIVANT AU SEC à son arrivée (camArrive), puis vu face à la montée des eaux (camDepart)
const EPOCHS = [
  {
    year: -1800, shortYear: '−1800', label: 'Matocq',
    era: 'Âge du Bronze',
    artifactId: 'bronze', siteId: 'matocq', alert: false,
    headline: 'Matocq : village de l’âge du Bronze au bord de la Gourgue',
    docSub: 'Au fond de la vallée boisée, la Gourgue coule au sec devant Matocq : ses maisons à toit de chaume dominent la berge.',
    cause: 'L’écoulement vers l’océan est libre : aucune dune côtière ne retient encore l’eau.',
    story: 'Il y a 3 800 ans, la Gourgue serpente librement vers l’Atlantique. Sur ses berges s’établit Matocq, un village de l’âge du Bronze utilisant des pirogues en chêne et des outils en bronze.',
    camArrive: [1325, -10, -1380], tgtArrive: [1200, -43, -1500],
    camDepart: [1540, 26, -1250],  tgtDepart: [1215, -40, -1485],
    sunElev: 18, sunAz: 108,
  },
  {
    year: -700, shortYear: '−700', label: 'Put Blanc',
    era: '1ᵉʳ Âge du Fer',
    artifactId: 'pirogue', siteId: 'put-blanc', alert: false,
    headline: 'Put Blanc : le village-port aux 23 pirogues',
    docSub: 'Matocq est englouti en aval, mais Put Blanc vit au sec (+1,3 m au-dessus de l’eau) au bord du premier lac primitif.',
    cause: 'Les dunes côtières à l’ouest freinent la sortie de la Gourgue et forment la retenue.',
    story: 'Le cordon dunaire commence à barrer l’exutoire à l’ouest. À la pointe du lac primitif s’épanouit Put Blanc (750–450 av. J.-C.), où le CRESS a retrouvé 23 pirogues.',
    camArrive: [1975, -2, -1310],  tgtArrive: [1850, -36, -1440],
    camDepart: [2110, 32, -1205],  tgtDepart: [1855, -35, -1435],
    sunElev: 26, sunAz: 135,
  },
  {
    year: -400, shortYear: '−400', label: 'La Forêt',
    era: '2ᵉ Âge du Fer',
    artifactId: 'ceramique', siteId: 'la-foret', alert: true,
    headline: 'La Forêt : nouvel habitat au sec face au lac qui gagne',
    docSub: 'L’eau approche 10 m NGF et noie Put Blanc ; les habitants bâtissent La Forêt plus haut à l’est, encore épargné.',
    cause: 'Le bouchon sableux s’épaissit : le lac monte chaque siècle et inonde le fond de vallée.',
    story: 'Inexorablement poussée par les dunes côtières, l’eau noie Matocq puis Put Blanc. Les communautés déplacent leurs foyers et poteries plus haut à l’est, à La Forêt.',
    camArrive: [2625, 4, -1050],   tgtArrive: [2500, -31, -1180],
    camDepart: [2755, 34, -970],   tgtDepart: [2515, -29, -1170],
    sunElev: 35, sunAz: 158,
  },
  {
    year: -100, shortYear: '−100', label: 'Estey du Large',
    era: 'Fin Âge du Fer',
    artifactId: 'garluche', siteId: 'estey-large', alert: false,
    headline: 'L’Estey du Large : enceinte fortifiée et forge sur la rive',
    docSub: 'Sur le haut de berge à 13,6 m NGF, la double palissade entoure maisons et forge bien au-dessus du lac (12,1 m NGF).',
    cause: 'Le lac se stabilise provisoirement à mi-vallée avant une nouvelle transgression.',
    story: 'À 13,6 m NGF, L’Estey du Large domine la rive gauche de la Gourgue. Plus de 30 000 tessons et une dalle de forge prouvent son activité intense avant son abandon au Iᵉʳ siècle.',
    camArrive: [3290, 20, -835],   tgtArrive: [3150, -21, -985],
    camDepart: [3450, 46, -805],   tgtDepart: [3175, -20, -980],
    sunElev: 42, sunAz: 178,
  },
  {
    year: 200, shortYear: '+200', label: 'Losa (Rome)',
    era: 'Époque romaine',
    artifactId: 'monnaies', siteId: 'losa', alert: false,
    headline: 'Losa : temple gallo-romain, villa et Longs Ponts en activité',
    docSub: 'Au sec sur la rive (14,4 m NGF), le fanum et le village prospèrent tandis que les Longs Ponts franchissent le marais.',
    cause: 'L’eau atteint ~13,9 m NGF dans le chenal : le village domine la rive, relié par les Longs Ponts.',
    story: 'Étape prospère de la voie littorale Bordeaux–Dax, Losa traverse la vallée grâce aux Longs Ponts (−35 av. J.-C.). Son fanum et ses monnaies du IIIᵉ siècle marquent l’apogée antique.',
    camArrive: [4335, 14, -875],   tgtArrive: [4215, -18, -990],
    camDepart: [4390, 62, -755],   tgtDepart: [4210, -14, -985],
    sunElev: 46, sunAz: 200,
  },
  {
    year: 550, shortYear: '+550', label: 'Submersion',
    era: 'Vᵉ–VIᵉ siècle',
    artifactId: 'monnaies', siteId: 'losa', alert: true,
    headline: 'Fermeture dunaire : les 5 villages engloutis, Sanguinet naît',
    docSub: 'L’eau dépasse 18 m NGF, recouvre Losa et pousse les derniers habitants sur le plateau : les premiers toits de Sanguinet apparaissent.',
    cause: 'Les dunes ferment complètement le passage vers l’océan, formant le grand lac actuel.',
    story: 'Les dunes scellent le cordon littoral. La vallée entière devient le grand lac de Cazaux-Sanguinet ; les habitants s’établissent sur le plateau oriental : c’est la naissance de Sanguinet.',
    camArrive: [3880, 290, 260],   tgtArrive: [3150, -8, -980],
    camDepart: [4520, 165, -520],  tgtDepart: [4915, 16, -275],
    sunElev: 14, sunAz: 242,
  },
  {
    year: 2026, shortYear: '2026', label: 'Aujourd’hui',
    era: 'CRESS & Musée',
    artifactId: 'pirogue', siteId: 'losa', alert: false,
    headline: 'Aujourd’hui : le Musée du Lac au cœur du bourg de Sanguinet',
    docSub: 'Place de la Mairie, le Musée du Lac expose 3 800 ans de trouvailles remontées des 5 villages engloutis par le CRESS.',
    cause: 'Les plongeurs du CRESS étudient ces sites depuis 1975 et exposent les trouvailles au Musée.',
    story: 'Depuis 1975, les plongeurs bénévoles du CRESS inventorient et protègent ces 5 sites subaquatiques exceptionnels. Leurs découvertes sont exposées au Musée du Lac, 112 Place de la Mairie.',
    camArrive: [4868, 54, -348],   tgtArrive: [4965, 17, -225],
    camDepart: [4868, 54, -348],   tgtDepart: [4965, 17, -225],
    sunElev: 34, sunAz: 218,
  },
];

// Courbe narrative non-linéaire u ∈ [0..6] (autant de temps par époque clé)
function progressToYear(u) {
  const c = THREE.MathUtils.clamp(u, 0, EPOCHS.length - 1);
  const i = Math.min(Math.floor(c), EPOCHS.length - 2);
  const f = c - i;
  const s = f * f * (3 - 2 * f);
  return EPOCHS[i].year + (EPOCHS[i + 1].year - EPOCHS[i].year) * s;
}

function yearToProgress(year) {
  const y = THREE.MathUtils.clamp(year, EPOCHS[0].year, EPOCHS[EPOCHS.length - 1].year);
  for (let i = 0; i < EPOCHS.length - 1; i++) {
    const y0 = EPOCHS[i].year, y1 = EPOCHS[i + 1].year;
    if (y <= y1) {
      const target = (y - y0) / (y1 - y0);
      // Inversion rapide par dichotomie de s = f*f*(3-2*f)
      let lo = 0, hi = 1;
      for (let k = 0; k < 14; k++) {
        const m = 0.5 * (lo + hi);
        if (m * m * (3 - 2 * m) < target) lo = m;
        else hi = m;
      }
      return i + 0.5 * (lo + hi);
    }
  }
  return EPOCHS.length - 1;
}

const SITE_HISTORY = {
  matocq:        { founded: -1950, badgeShort: 'Matocq',         eraShort: '−1800 à −950', artifactId: 'bronze' },
  'put-blanc':   { founded: -840,  badgeShort: 'Put Blanc',      eraShort: '−750 à −450',  artifactId: 'pirogue' },
  'la-foret':    { founded: -560,  badgeShort: 'La Forêt',       eraShort: '−550 à −260',  artifactId: 'ceramique' },
  'estey-large': { founded: -240,  badgeShort: 'Estey du Large', eraShort: '−220 à +30',   artifactId: 'garluche' },
  losa:          { founded: -90,   badgeShort: 'Losa',           eraShort: '−75 à +430',   artifactId: 'monnaies' },
};
const SITE_ORDER = ['matocq', 'put-blanc', 'la-foret', 'estey-large', 'losa'];
let SITES_CHRONO = [];
let siteById = new Map();

function formatYear(y) {
  const yr = Math.round(y);
  if (yr < 0) return `${Math.abs(yr)} av. J.-C.`;
  if (yr === 0) return 'An 1';
  return yr >= 1900 ? `${yr}` : `${yr} ap. J.-C.`;
}

// ---------- Ambiance sonore Web Audio synthétisée (0 Ko externe)
const soundscape = (() => {
  let ctx = null, gainMaster = null, filterWater = null, gainWater = null, gainFire = null;
  let enabled = false;
  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    gainMaster = ctx.createGain();
    gainMaster.gain.value = 0.0;
    gainMaster.connect(ctx.destination);

    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.05) * 0.35;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    filterWater = ctx.createBiquadFilter();
    filterWater.type = 'lowpass';
    filterWater.frequency.value = 520;
    gainWater = ctx.createGain();
    gainWater.gain.value = 0.32;
    src.connect(filterWater); filterWater.connect(gainWater); gainWater.connect(gainMaster);
    src.start();

    const fSrc = ctx.createBufferSource();
    fSrc.buffer = buf; fSrc.loop = true;
    const fBand = ctx.createBiquadFilter();
    fBand.type = 'bandpass'; fBand.frequency.value = 1850; fBand.Q.value = 2.4;
    gainFire = ctx.createGain();
    gainFire.gain.value = 0.05;
    fSrc.connect(fBand); fBand.connect(gainFire); gainFire.connect(gainMaster);
    fSrc.start();
  }
  return {
    toggle() {
      init();
      if (!ctx) return false;
      if (ctx.state === 'suspended') ctx.resume();
      enabled = !enabled;
      gainMaster.gain.setTargetAtTime(enabled ? 0.50 : 0.0, ctx.currentTime, 0.25);
      return enabled;
    },
    update(year, isDive, stormFactor) {
      if (!enabled || !ctx) return;
      const now = ctx.currentTime;
      const freq = isDive ? 180 : (360 + stormFactor * 480 + (year > 0 ? 140 : 0));
      filterWater.frequency.setTargetAtTime(freq, now, 0.25);
      gainWater.gain.setTargetAtTime(isDive ? 0.45 : (0.26 + stormFactor * 0.24), now, 0.25);
      gainFire.gain.setTargetAtTime(!isDive && year < 420 ? 0.06 : 0.0, now, 0.25);
    },
    sonarPing() {
      if (!enabled || !ctx) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(1180, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(840, ctx.currentTime + 0.42);
      g.gain.setValueAtTime(0.14, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 0.65);
      o.connect(g); g.connect(gainMaster);
      o.start(); o.stop(ctx.currentTime + 0.68);
    },
  };
})();

// ---------- Chargement terrain, ortho & bâti Sanguinet
setLoad(16, 'Chargement du relief de la vallée de la Gourgue…');
const texLoader = new THREE.TextureLoader();
const loadTex = url => new Promise((res, rej) => texLoader.load(url, res, undefined, rej));

const [
  zoneMeta, zoneDepthBuf, zoneSdfBuf, zoneReliefBuf,
  gourgueMeta, gourgueDepthBuf,
  wideMeta, orthoWideTex, sangMeta, orthoSangTex, buildingsAll,
  { Tree },
  { getBarkTexture, getLeafTexture },
  { Sky },
  { calibrateSkyVisuals },
  { createArchaeologyLayer, ARCHEO_SITES },
] = await Promise.all([
  fetchJson('/data/zone.json'),
  fetchBin('/data/zone_depth_u16.bin'),
  fetchBin('/data/zone_sdf_i16.bin'),
  fetchBin('/data/zone_relief_u16.bin'),
  fetchJson('/data/depth_gourgue.json'),
  fetchBin('/data/depth_gourgue_u16.bin'),
  fetchJson('/data/ortho_wide.json'),
  loadTex('/data/ortho_wide.webp'),
  fetchJson('/data/ortho_sanguinet.json'),
  loadTex('/data/ortho_sanguinet.webp'),
  fetchJson('/data/buildings.json').catch(() => []),
  import('ez-tree-core'),
  import('./ezTreeTextures.js'),
  import('three/addons/objects/Sky.js'),
  import('./environment.js'),
  import('./archaeology.js'),
]);
SITES_CHRONO = SITE_ORDER.map(id => ({ ...ARCHEO_SITES.find(s => s.id === id), ...SITE_HISTORY[id] }));
siteById = new Map(SITES_CHRONO.map(s => [s.id, s]));

setLoad(54, 'Sculpture du talweg, du cordon dunaire et des 5 villages…');

for (const tex of [orthoWideTex, orthoSangTex]) {
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
}

const zDepth = new Uint16Array(zoneDepthBuf);
const zSdf = new Int16Array(zoneSdfBuf);
const zRelief = new Uint16Array(zoneReliefBuf);
const gDepth = new Uint16Array(gourgueDepthBuf);
const { nx: znx, nz: znz, cell: zcell, xmin: zxmin, zmin: zzmin, scale: zscale } = zoneMeta;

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

const sampleRawDepthAt = (wx, wz) => {
  const dZone = sampleZoneBilin(zDepth, zscale, wx, wz);
  const gx = (wx - gourgueMeta.x0) / gourgueMeta.cell - 0.5;
  const gz = (wz - gourgueMeta.z0) / gourgueMeta.cell - 0.5;
  if (gx >= 1 && gz >= 1 && gx < gourgueMeta.nx - 2 && gz < gourgueMeta.nz - 2) {
    const i0 = gx | 0, j0 = gz | 0, u = gx - i0, v = gz - j0;
    const k00 = j0 * gourgueMeta.nx + i0, k10 = k00 + 1, k01 = k00 + gourgueMeta.nx, k11 = k01 + 1;
    const dG = ((gDepth[k00] * (1 - u) + gDepth[k10] * u) * (1 - v) + (gDepth[k01] * (1 - u) + gDepth[k11] * u) * v) / gourgueMeta.scale;
    const edge = Math.min(wx - gourgueMeta.x0, gourgueMeta.x0 + gourgueMeta.W - wx, wz - gourgueMeta.z0, gourgueMeta.z0 + gourgueMeta.D - wz);
    return dZone + (dG - dZone) * smooth(0, 120, edge);
  }
  return dZone;
};
const sampleSdfAt = (wx, wz) => sampleZoneBilin(zSdf, 10, wx, wz);
const sampleReliefAt = (wx, wz) => sampleZoneBilin(zRelief, 100, wx, wz);

const LAND_EXAG = 1.0 + (EXAG - 1.0) * 0.22;
const evalTerrainY = (wx, wz) => {
  const sd = sampleSdfAt(wx, wz);
  if (sd > 0) return -EXAG * Math.max(sampleRawDepthAt(wx, wz), 0.14) * smooth(0, 14, sd);
  return sampleReliefAt(wx, wz) * LAND_EXAG * smooth(0, 12, -sd);
};
const evalGroundNgf = (wx, wz) => {
  const sd = sampleSdfAt(wx, wz);
  if (sd > 0) return REF_NGF - Math.max(sampleRawDepthAt(wx, wz), 0.14) * smooth(0, 14, sd);
  return REF_NGF + sampleReliefAt(wx, wz) * smooth(0, 12, -sd);
};

for (const s of SITES_CHRONO) {
  s.rawDepth = sampleRawDepthAt(s.x, s.z);
  s.groundNgf = REF_NGF - s.rawDepth;
  s.groundY = -s.rawDepth * EXAG;
}

// ---------- Renderer, Scène, Ciel calibré & Éclairage
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
document.body.appendChild(renderer.domElement);
const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
orthoWideTex.anisotropy = maxAniso;
orthoSangTex.anisotropy = maxAniso;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#b8d6ef', 0.00014);

const cam = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 1.5, 24000);
const ctl = new OrbitControls(cam, renderer.domElement);
ctl.enableDamping = true;
ctl.dampingFactor = 0.068;
ctl.zoomToCursor = true;
ctl.maxPolarAngle = THREE.MathUtils.degToRad(86);
ctl.minDistance = 18;
ctl.maxDistance = 4800;

const sky = new Sky();
sky.scale.setScalar(18000);
scene.add(sky);
calibrateSkyVisuals(sky, {
  exposure: 0.19,
  horizonTint: '#b8d6ef',
  lowSkyTint: '#68aae4',
  cloudCoverage: 0.45,
  cloudDensity: 0.58,
  cloudElevation: 0.48,
});

const pmrem = new THREE.PMREMGenerator(renderer);
const sunDir = new THREE.Vector3(0.5, 0.45, 0.6).normalize();
const sunLight = new THREE.DirectionalLight('#fff2dc', 2.45);
scene.add(sunLight);
const fillLight = new THREE.DirectionalLight('#7ec8f2', 0.60);
fillLight.position.set(-2200, 1200, -1800);
scene.add(fillLight);
const hemiLight = new THREE.HemisphereLight('#cde6fa', '#283b28', 0.78);
scene.add(hemiLight);

const diveLight = new THREE.SpotLight('#c7f5ff', 0, 260, Math.PI * 0.34, 0.65, 1.2);
const diveTarget = new THREE.Object3D();
scene.add(diveLight, diveTarget);
diveLight.target = diveTarget;

let envRT = null;
{
  const skyScene = new THREE.Scene();
  const skyClone = new Sky();
  skyClone.scale.setScalar(400);
  calibrateSkyVisuals(skyClone, { exposure: 0.19, horizonTint: '#b8d6ef', lowSkyTint: '#68aae4' });
  skyClone.material.uniforms.turbidity.value = 2.0;
  skyClone.material.uniforms.rayleigh.value = 2.0;
  skyClone.material.uniforms.mieCoefficient.value = 0.003;
  skyClone.material.uniforms.mieDirectionalG.value = 0.82;
  skyClone.material.uniforms.sunPosition.value.copy(sunDir);
  skyScene.add(skyClone);
  envRT = pmrem.fromScene(skyScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.52;
  skyClone.geometry.dispose();
  skyClone.material.dispose();
  pmrem.dispose();
}

const tmpColH = new THREE.Color();
const tmpColL = new THREE.Color();
const tmpRgb = { r: 0, g: 0, b: 0 };
const COL_DIVE_BG = new THREE.Color('#042436');
const COL_WARM_H = new THREE.Color('#e6b68d');
const COL_STORM_H = new THREE.Color('#8e6e68');
const COL_WARM_L = new THREE.Color('#c28c9c');
const COL_WARM_SUN = new THREE.Color('#ffa85c');
const COL_WARM_HEMI = new THREE.Color('#f5c095');

function updateAtmosphere(elevDeg, azDeg, stormFactor, isDive) {
  const phi = THREE.MathUtils.degToRad(90 - elevDeg);
  const theta = THREE.MathUtils.degToRad(180 - azDeg);
  sunDir.setFromSphericalCoords(1, phi, theta).normalize();
  sunLight.position.copy(sunDir).multiplyScalar(4200);
  sunLight.position.x += 3000;
  sunLight.position.z -= 900;

  if (isDive) {
    sky.visible = false;
    scene.background = COL_DIVE_BG;
    scene.fog.color.set('#052c42');
    scene.fog.density = 0.0052;
    sunLight.intensity = 1.15;
    sunLight.color.set('#5eead4');
    hemiLight.color.set('#22d3ee');
    hemiLight.groundColor.set('#041b29');
    hemiLight.intensity = 0.92;
    return;
  }

  sky.visible = true;
  scene.background = null;
  const warmT = Math.max(1 - smooth(10, 32, elevDeg), stormFactor * 0.9);
  const su = sky.material.uniforms;
  su.turbidity.value = 1.85 + warmT * 2.4 + stormFactor * 2.2;
  su.rayleigh.value = 1.95 + warmT * 0.7;
  su.mieCoefficient.value = 0.0026 + warmT * 0.0038;
  su.mieDirectionalG.value = 0.82 + warmT * 0.04;
  su.sunPosition.value.copy(sunDir);
  if (su.uSkyExposure) su.uSkyExposure.value = 0.185 + warmT * 0.04 - stormFactor * 0.03;

  tmpColH.set('#b8d6ef').lerp(COL_WARM_H, warmT * 0.86);
  if (stormFactor > 0.05) tmpColH.lerp(COL_STORM_H, stormFactor * 0.48);
  tmpColL.set('#68aae4').lerp(COL_WARM_L, warmT * 0.82);
  if (su.uHorizonTint) su.uHorizonTint.value.copy(tmpColH);
  if (su.uHorizonSrgb) { tmpColH.getRGB(tmpRgb, THREE.SRGBColorSpace); su.uHorizonSrgb.value.set(tmpRgb.r, tmpRgb.g, tmpRgb.b); }
  if (su.uLowSkySrgb) { tmpColL.getRGB(tmpRgb, THREE.SRGBColorSpace); su.uLowSkySrgb.value.set(tmpRgb.r, tmpRgb.g, tmpRgb.b); }

  sunLight.color.set('#fff5e6').lerp(COL_WARM_SUN, warmT);
  sunLight.intensity = (2.05 + smooth(10, 38, elevDeg) * 0.65) * (1 - stormFactor * 0.28);
  hemiLight.color.set('#cde6fa').lerp(COL_WARM_HEMI, warmT * 0.72);
  hemiLight.groundColor.set('#283b28');
  hemiLight.intensity = 0.78;
  scene.fog.color.copy(tmpColH);
  scene.fog.density = 0.00014 + stormFactor * 0.00015;
}

// ---------- Maillage relief de la vallée (Gourgue + centre-bourg complet de Sanguinet)
const BLOCK_CX = 3130, BLOCK_CZ = -840, BLOCK_LEN = 4560, BLOCK_WID = 2060;
const BLOCK_THETA = THREE.MathUtils.degToRad(9.2);
const COS_T = Math.cos(BLOCK_THETA), SIN_T = Math.sin(BLOCK_THETA);
const localToWorld = (u, v) => [BLOCK_CX + u * COS_T - v * SIN_T, BLOCK_CZ + u * SIN_T + v * COS_T];
const worldToLocal = (wx, wz) => {
  const dx = wx - BLOCK_CX, dz = wz - BLOCK_CZ;
  return [dx * COS_T + dz * SIN_T, -dx * SIN_T + dz * COS_T];
};
const isInsideBlock = (wx, wz, margin = 22) => {
  const [u, v] = worldToLocal(wx, wz);
  return Math.abs(u) <= BLOCK_LEN * 0.5 - margin && Math.abs(v) <= BLOCK_WID * 0.5 - margin;
};

const NU = 240, NV = 110;
const vCount = (NU + 1) * (NV + 1);
const tPos = new Float32Array(vCount * 3);
const tNgf = new Float32Array(vCount);
const tSdf = new Float32Array(vCount);
for (let j = 0; j <= NV; j++) {
  const v = (j / NV - 0.5) * BLOCK_WID;
  for (let i = 0; i <= NU; i++) {
    const u = (i / NU - 0.5) * BLOCK_LEN;
    const k = j * (NU + 1) + i;
    const [wx, wz] = localToWorld(u, v);
    tPos[k * 3] = wx; tPos[k * 3 + 1] = evalTerrainY(wx, wz); tPos[k * 3 + 2] = wz;
    tNgf[k] = evalGroundNgf(wx, wz);
    tSdf[k] = sampleSdfAt(wx, wz);
  }
}
const sampleTerrainMeshY = (wx, wz) => {
  const [u, v] = worldToLocal(wx, wz);
  const gx = THREE.MathUtils.clamp((u / BLOCK_LEN + 0.5) * NU, 0, NU - 0.0001);
  const gz = THREE.MathUtils.clamp((v / BLOCK_WID + 0.5) * NV, 0, NV - 0.0001);
  const i = Math.min(NU - 1, gx | 0), j = Math.min(NV - 1, gz | 0);
  const fu = gx - i, fv = gz - j;
  const a = j * (NU + 1) + i, b = a + 1, c = a + (NU + 1), d = c + 1;
  const yA = tPos[a * 3 + 1], yB = tPos[b * 3 + 1], yC = tPos[c * 3 + 1], yD = tPos[d * 3 + 1];
  return (fu + fv <= 1)
    ? yA + fu * (yB - yA) + fv * (yC - yA)
    : yD + (1 - fu) * (yC - yD) + (1 - fv) * (yB - yD);
};
const tIdx = new Uint32Array(NU * NV * 6);
let pi = 0;
for (let j = 0; j < NV; j++) {
  for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + 1, c = a + (NU + 1), d = c + 1;
    tIdx[pi++] = a; tIdx[pi++] = c; tIdx[pi++] = b;
    tIdx[pi++] = b; tIdx[pi++] = c; tIdx[pi++] = d;
  }
}
const terrainGeo = new THREE.BufferGeometry();
terrainGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
terrainGeo.setAttribute('aNgf', new THREE.BufferAttribute(tNgf, 1));
terrainGeo.setAttribute('aSdf', new THREE.BufferAttribute(tSdf, 1));
terrainGeo.setIndex(new THREE.BufferAttribute(tIdx, 1));
terrainGeo.computeVertexNormals();

const terrainU = {
  uWaterNgf: { value: 5.90 },
  uTime: { value: 0 },
  uSunDir: { value: sunDir },
  uModernMix: { value: 0 },
  uXray: { value: 0 },
  uDive: { value: 0 },
  uOrtho: { value: orthoWideTex },
  uWideOrigin: { value: new THREE.Vector2(wideMeta.x0, wideMeta.z0) },
  uWideSize: { value: new THREE.Vector2(wideMeta.W, wideMeta.D) },
  uOrthoSang: { value: orthoSangTex },
  uSangOrigin: { value: new THREE.Vector2(sangMeta.x0, sangMeta.z0) },
  uSangSize: { value: new THREE.Vector2(sangMeta.W, sangMeta.D) },
  uFogColor: { value: scene.fog.color },
  uFogDensity: { value: 0.00014 },
};

const terrainMat = new THREE.ShaderMaterial({
  uniforms: terrainU,
  vertexShader: /* glsl */ `
    attribute float aNgf;
    attribute float aSdf;
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying float vNgf;
    varying float vSdf;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vNormalW = normalize(mat3(modelMatrix) * normal);
      vNgf = aNgf; vSdf = aSdf;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uWaterNgf;
    uniform float uTime;
    uniform vec3 uSunDir;
    uniform float uModernMix;
    uniform float uXray;
    uniform float uDive;
    uniform sampler2D uOrtho;
    uniform vec2 uWideOrigin;
    uniform vec2 uWideSize;
    uniform sampler2D uOrthoSang;
    uniform vec2 uSangOrigin;
    uniform vec2 uSangSize;
    uniform vec3 uFogColor;
    uniform float uFogDensity;

    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying float vNgf;
    varying float vSdf;

    float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                 mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.04; a *= 0.5; }
      return s;
    }

    vec3 srgbToLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

    // Palette DEPTH_STOPS conforme à design.md (convertie en espace de travail linéaire)
    vec3 sampleDepthStops(float d) {
      vec3 c0 = vec3(0.929, 0.878, 0.698); // #ede0b2 (0 m)
      vec3 c1 = vec3(0.710, 0.890, 0.800); // #b5e3cc (~1 m)
      vec3 c2 = vec3(0.345, 0.780, 0.796); // #58c7cb (~2 m)
      vec3 c3 = vec3(0.133, 0.604, 0.761); // #229ac2 (~4 m)
      vec3 c4 = vec3(0.071, 0.427, 0.659); // #126da8 (~7 m)
      vec3 c5 = vec3(0.039, 0.282, 0.525); // #0a4886 (~11 m)
      vec3 c6 = vec3(0.024, 0.169, 0.373); // #062b5f (15+ m)
      vec3 col = mix(c0, c1, smoothstep(0.0, 0.9, d));
      col = mix(col, c2, smoothstep(0.9, 2.0, d));
      col = mix(col, c3, smoothstep(2.0, 4.0, d));
      col = mix(col, c4, smoothstep(4.0, 7.2, d));
      col = mix(col, c5, smoothstep(7.2, 11.0, d));
      col = mix(col, c6, smoothstep(11.0, 16.0, d));
      return srgbToLin(col);
    }

    void main() {
      vec3 N = normalize(vNormalW);
      vec3 L = normalize(uSunDir);
      float ndl = max(dot(N, L), 0.0);
      float hemi = N.y * 0.5 + 0.5;
      float n1 = fbm(vWorldPos.xz * 0.0085);
      float n2 = fbm(vWorldPos.xz * 0.042);
      float slope = 1.0 - clamp(N.y, 0.0, 1.0);
      float hAbove = vNgf - uWaterNgf;

      vec3 wetSand = vec3(0.54, 0.44, 0.30);
      vec3 drySand = vec3(0.84, 0.76, 0.58);
      vec3 meadow = vec3(0.32, 0.46, 0.24);
      vec3 pineFloor = vec3(0.18, 0.30, 0.16);
      vec3 sandRidge = vec3(0.68, 0.59, 0.43);

      vec3 landCol = mix(meadow, pineFloor, smoothstep(0.32, 0.72, n1));
      landCol = mix(landCol, sandRidge, smoothstep(0.08, 0.32, slope) * 0.72);
      landCol *= (0.86 + 0.28 * n2);
      landCol = mix(landCol, drySand * (0.9 + 0.2 * n2), smoothstep(2.2, 0.30, hAbove) * 0.86);
      landCol = srgbToLin(mix(landCol, wetSand, smoothstep(0.55, 0.0, hAbove) * 0.75));

      if (uModernMix > 0.01 && vSdf < 25.0) {
        vec2 wg = (vWorldPos.xz - uWideOrigin) / uWideSize;
        vec3 orthoCol = texture2D(uOrtho, clamp(wg, 0.001, 0.999)).rgb;
        vec2 sg = (vWorldPos.xz - uSangOrigin) / uSangSize;
        float sangEdge = min(
          min(vWorldPos.x - uSangOrigin.x, uSangOrigin.x + uSangSize.x - vWorldPos.x),
          min(vWorldPos.z - uSangOrigin.y, uSangOrigin.y + uSangSize.y - vWorldPos.z)
        );
        float inS = step(0.0, sg.x) * step(sg.x, 1.0) * step(0.0, sg.y) * step(sg.y, 1.0) * smoothstep(0.0, 45.0, sangEdge);
        if (inS > 0.0) {
          orthoCol = mix(orthoCol, texture2D(uOrthoSang, clamp(sg, 0.001, 0.999)).rgb, inS);
        }
        landCol = mix(landCol, orthoCol * 1.04, smoothstep(25.0, -14.0, vSdf) * uModernMix * 0.92);
      }

      float subDepth = max(-hAbove, 0.0);
      vec3 subCol = sampleDepthStops(subDepth) * (0.88 + 0.24 * n2);

      vec2 cp = vWorldPos.xz * 0.055;
      float c1 = vnoise(cp + vec2(uTime * 0.42, uTime * 0.25));
      float c2 = vnoise(cp * 1.48 - vec2(uTime * 0.31, -uTime * 0.36));
      float caustic = pow(clamp(1.0 - abs(c1 - c2) * 3.1, 0.0, 1.0), 2.8);
      subCol += vec3(0.24, 0.52, 0.62) * caustic * smoothstep(14.5, 0.3, subDepth) * mix(0.45, 1.15, uDive);

      if (uXray > 0.01 && subDepth > 0.0) {
        subCol = mix(subCol, sampleDepthStops(subDepth * 0.55), uXray * 0.58);
      }

      float isSub = smoothstep(0.16, -0.16, hAbove);
      vec3 albedo = mix(landCol, subCol, isSub);

      float iso2 = abs(fract(vNgf * 0.5 + 0.5) - 0.5);
      float isoLine = 1.0 - smoothstep(0.0, 0.032, iso2);
      albedo = mix(albedo, srgbToLin(isSub > 0.5 ? vec3(0.45, 0.88, 1.0) : vec3(0.95, 0.90, 0.78)), isoLine * (isSub > 0.5 ? 0.14 : 0.05));
      float shoreGlow = 1.0 - smoothstep(0.0, 0.28, abs(hAbove));
      albedo = mix(albedo, srgbToLin(vec3(0.92, 0.96, 0.92)), shoreGlow * 0.32 * (1.0 - uDive));

      vec3 sunTint = srgbToLin(mix(vec3(1.0, 0.95, 0.88), vec3(0.42, 0.88, 0.92), uDive));
      vec3 skyTint = srgbToLin(mix(vec3(0.56, 0.74, 0.92), vec3(0.14, 0.45, 0.58), uDive));
      vec3 col = albedo * (skyTint * (0.58 + 0.38 * hemi) + sunTint * ndl * 1.12);

      if (uDive > 0.5) {
        float dCam = length(cameraPosition - vWorldPos);
        float torch = exp(-dCam * 0.016) * 0.55;
        col += albedo * srgbToLin(vec3(0.82, 0.96, 1.0)) * torch;
      }

      float dist = length(cameraPosition - vWorldPos);
      float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
      col = mix(col, uFogColor, clamp(fogF, 0.0, 0.94));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
terrainMesh.matrixAutoUpdate = false;
terrainMesh.updateMatrix();
scene.add(terrainMesh);

// Jupe du bloc maquette
{
  const sv = [], si = [], baseY = -68;
  const addEdge = (getK, count, flip) => {
    const st = sv.length / 3;
    for (let i = 0; i < count; i++) {
      const k = getK(i);
      sv.push(tPos[k * 3], tPos[k * 3 + 1], tPos[k * 3 + 2], tPos[k * 3], baseY, tPos[k * 3 + 2]);
      if (i < count - 1) {
        const a = st + i * 2, b = a + 1, c = a + 2, d = a + 3;
        if (flip) si.push(a, c, b, b, c, d); else si.push(a, b, c, b, d, c);
      }
    }
  };
  addEdge(i => i, NU + 1, false);
  addEdge(i => NV * (NU + 1) + i, NU + 1, true);
  addEdge(j => j * (NU + 1), NV + 1, true);
  addEdge(j => j * (NU + 1) + NU, NV + 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3));
  g.setIndex(si); g.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#101d2e', roughness: 0.92 }));
  skirtMesh.matrixAutoUpdate = false;
  skirtMesh.updateMatrix();
  scene.add(skirtMesh);
}

// ---------- Rivière La Gourgue calée sur le talweg bathymétrique + recul sous le lac montant
const gourgueRiver = (() => {
  const seedPts = [
    new THREE.Vector3(4680, 0, -820),
    new THREE.Vector3(4225, 0, -990),
    new THREE.Vector3(3680, 0, -965),
    new THREE.Vector3(3150, 0, -985),
    new THREE.Vector3(2500, 0, -1180),
    new THREE.Vector3(1850, 0, -1440),
    new THREE.Vector3(1200, 0, -1500),
    new THREE.Vector3(900,  0, -1480),
  ];
  const baseCurve = new THREE.CatmullRomCurve3(seedPts);
  const N = 180;
  const rawPts = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const p = baseCurve.getPoint(u);
    const t = baseCurve.getTangent(u);
    const nx = -t.z, nz = t.x;
    const nLen = Math.hypot(nx, nz) || 1;
    const ux = nx / nLen, uz = nz / nLen;
    let bestX = p.x, bestZ = p.z, bestY = evalTerrainY(p.x, p.z);
    for (let s = -6; s <= 6; s++) {
      const cx = p.x + ux * (s * 6), cz = p.z + uz * (s * 6);
      const cy = evalTerrainY(cx, cz);
      if (cy < bestY) { bestY = cy; bestX = cx; bestZ = cz; }
    }
    rawPts.push([bestX, bestZ]);
  }
  // Lissage doux sur 3 passes pour éviter toute brisure locale
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < N; i++) {
      rawPts[i][0] = 0.25 * rawPts[i - 1][0] + 0.5 * rawPts[i][0] + 0.25 * rawPts[i + 1][0];
      rawPts[i][1] = 0.25 * rawPts[i - 1][1] + 0.5 * rawPts[i][1] + 0.25 * rawPts[i + 1][1];
    }
  }
  const smoothCurve = new THREE.CatmullRomCurve3(rawPts.map(([x, z]) => new THREE.Vector3(x, evalTerrainY(x, z), z)));
  const samples = smoothCurve.getPoints(N);
  const pos = [], uvs = [], bedNgf = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const p = samples[i];
    const u = i / N;
    const t = smoothCurve.getTangent(u);
    const nx = -t.z, nz = t.x;
    const len = Math.hypot(nx, nz) || 1;
    const halfW = 4.5 + u * 5.0; // Largeur réaliste 9 m en amont -> 19 m à l'embouchure
    const lx = p.x + (nx / len) * halfW, lz = p.z + (nz / len) * halfW;
    const rx = p.x - (nx / len) * halfW, rz = p.z - (nz / len) * halfW;
    const cy = evalTerrainY(p.x, p.z) + 0.65;
    const cNgf = evalGroundNgf(p.x, p.z);
    pos.push(lx, Math.max(evalTerrainY(lx, lz) + 0.35, cy), lz, rx, Math.max(evalTerrainY(rx, rz) + 0.35, cy), rz);
    bedNgf.push(cNgf, cNgf);
    uvs.push(u * 42, 0, u * 42, 1);
    if (i < N) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aBedNgf', new THREE.Float32BufferAttribute(bedNgf, 1));
  geo.setIndex(idx);
  const u = { uTime: { value: 0 }, uWaterNgf: { value: 6.40 }, uSunDir: { value: sunDir } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      attribute float aBedNgf;
      varying vec2 vUv; varying float vBedNgf; varying vec3 vWorldPos;
      void main() {
        vUv = uv; vBedNgf = aBedNgf;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime; uniform float uWaterNgf; uniform vec3 uSunDir;
      varying vec2 vUv; varying float vBedNgf; varying vec3 vWorldPos;
      void main() {
        // Efface la rivière dès que le lac montant dépasse son lit : on voit le lac avaler le cours d'eau
        float dryMargin = vBedNgf - uWaterNgf;
        if (dryMargin < -0.25) discard;
        float bank = sin(vUv.y * 3.14159);
        float flow1 = sin(vUv.x * 4.5 + uTime * 2.6 + sin(vUv.y * 5.0)) * 0.5 + 0.5;
        float flow2 = sin(vUv.x * 10.5 + uTime * 4.1 - vUv.y * 3.5) * 0.5 + 0.5;
        vec3 deep = pow(vec3(0.05, 0.28, 0.40), vec3(2.2));
        vec3 shimmer = pow(vec3(0.24, 0.56, 0.68), vec3(2.2));
        vec3 col = mix(deep, shimmer, flow1 * 0.45 + flow2 * 0.30);
        float glint = pow(flow2, 5.0) * 0.28 * max(uSunDir.y, 0.2);
        col += pow(vec3(0.88, 0.96, 1.0), vec3(2.2)) * glint;
        float joinFade = smoothstep(-0.25, 0.35, dryMargin);
        gl_FragColor = vec4(col, bank * bank * 0.84 * joinFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  scene.add(mesh);
  return { mesh, u };
})();

// ---------- Cordon dunaire côtier continu à profil éolien asymétrique (cause visuelle de la montée du lac)
const coastalDunes = (() => {
  const grp = new THREE.Group();
  const DU = 80, DV = 44;
  const SPAN_U = 460, SPAN_V = 780;
  const duneU0 = -2180; // À l'exutoire ouest de la Gourgue
  const g = new THREE.BufferGeometry();
  const verts = new Float32Array((DU + 1) * (DV + 1) * 3);
  const heights = new Float32Array((DU + 1) * (DV + 1));
  const indices = [];

  for (let j = 0; j <= DV; j++) {
    const fv = j / DV;
    const v = (fv - 0.5) * SPAN_V;
    const envV = Math.sin(fv * Math.PI);
    const vFade = envV * envV;
    for (let i = 0; i <= DU; i++) {
      const fu = i / DU;
      const uLoc = (fu - 0.5) * SPAN_U;
      const [wx, wz] = localToWorld(duneU0 + uLoc, v);
      const baseY = evalTerrainY(wx, wz) - 5;
      // Profil dunaire asymétrique : pente océan douce à l'ouest, crête haute décalée à l'est
      const crestPos = 0.64 + Math.sin(v * 0.011) * 0.07;
      const du = fu < crestPos ? (fu / crestPos) : (1 - (fu - crestPos) / (1 - crestPos));
      const slopeShape = fu < crestPos ? Math.pow(Math.max(0, du), 1.45) : Math.pow(Math.max(0, du), 0.72);
      const ridgeVar = 0.80 + 0.22 * Math.sin(v * 0.018 + fu * 2.1) + 0.10 * Math.cos(v * 0.042 - fu * 3.5);
      const hPeak = vFade * slopeShape * ridgeVar;
      const k = j * (DU + 1) + i;
      verts[k * 3] = wx;
      verts[k * 3 + 1] = baseY;
      verts[k * 3 + 2] = wz;
      heights[k] = hPeak;
      if (i < DU && j < DV) {
        const a = k, b = a + 1, c = a + (DU + 1), d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const baseCopy = new Float32Array(verts);
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const duneMat = new THREE.MeshStandardMaterial({ color: '#dcc491', roughness: 0.94, metalness: 0.0 });
  const mesh = new THREE.Mesh(g, duneMat);
  grp.add(mesh);

  // Voile léger de sable soufflé par le vent d'ouest sur la crête
  const N_SAND = 160;
  const sPos = new Float32Array(N_SAND * 3);
  const sSeed = [];
  for (let i = 0; i < N_SAND; i++) {
    const u0 = duneU0 + (Math.random() - 0.4) * 220;
    const v0 = (Math.random() - 0.5) * 600;
    const [wx0, wz0] = localToWorld(u0, v0);
    sPos[i * 3] = wx0; sPos[i * 3 + 1] = 2 + Math.random() * 14; sPos[i * 3 + 2] = wz0;
    sSeed.push({ wx0, wz0, ph: Math.random() });
  }
  const sandGeo = new THREE.BufferGeometry();
  sandGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const sandMat = new THREE.PointsMaterial({ color: '#eedab0', size: 4.2, transparent: true, opacity: 0.0, depthWrite: false });
  const sandPts = new THREE.Points(sandGeo, sandMat);
  sandPts.frustumCulled = false;
  grp.add(sandPts);

  let lastProg = -1;
  const update = (prog, sec) => {
    const p = THREE.MathUtils.clamp(prog, 0, 1);
    const activeWind = p > 0.04 && p < 0.96 ? Math.sin(p * Math.PI) : 0;
    sandPts.visible = activeWind > 0.05 && !isDiveMode;
    if (sandPts.visible) {
      sandMat.opacity = activeWind * 0.45;
      for (let i = 0; i < N_SAND; i++) {
        const s = sSeed[i];
        const t = (sec * 0.35 + s.ph) % 1;
        const drift = t * 180 + p * 120;
        sPos[i * 3] = s.wx0 + COS_T * drift;
        sPos[i * 3 + 1] = -38 + p * 46 + Math.sin(t * Math.PI) * 10;
        sPos[i * 3 + 2] = s.wz0 + SIN_T * drift;
      }
      sandGeo.attributes.position.needsUpdate = true;
    }

    if (Math.abs(p - lastProg) < 0.002) return;
    lastProg = p;
    const hGain = 8 + p * 74; // De 8 m discret à 82 m scellant complètement l'exutoire (> +20.7 m NGF)
    const eastShift = p * 145;
    const shiftX = eastShift * COS_T, shiftZ = eastShift * SIN_T;
    const posAttr = g.attributes.position;
    for (let k = 0; k < heights.length; k++) {
      posAttr.array[k * 3] = baseCopy[k * 3] + shiftX;
      posAttr.array[k * 3 + 1] = baseCopy[k * 3 + 1] + heights[k] * hGain;
      posAttr.array[k * 3 + 2] = baseCopy[k * 3 + 2] + shiftZ;
    }
    posAttr.needsUpdate = true;
    g.computeVertexNormals();
  };

  scene.add(grp);
  return { grp, duneGeo: g, duneMat, sandGeo, sandMat, update };
})();

// ---------- Surface d'eau dynamique du lac (DEPTH_STOPS + rivage progressif)
const W_NU = 180, W_NV = 84;
const wCount = (W_NU + 1) * (W_NV + 1);
const wPos = new Float32Array(wCount * 3);
const wBedNgf = new Float32Array(wCount);
for (let j = 0; j <= W_NV; j++) {
  const v = (j / W_NV - 0.5) * (BLOCK_WID - 8);
  for (let i = 0; i <= W_NU; i++) {
    const u = (i / W_NU - 0.5) * (BLOCK_LEN - 8);
    const k = j * (W_NU + 1) + i;
    const [wx, wz] = localToWorld(u, v);
    wPos[k * 3] = wx; wPos[k * 3 + 1] = 0; wPos[k * 3 + 2] = wz;
    wBedNgf[k] = evalGroundNgf(wx, wz);
  }
}
const wIdx = new Uint32Array(W_NU * W_NV * 6);
let wi = 0;
for (let j = 0; j < W_NV; j++) {
  for (let i = 0; i < W_NU; i++) {
    const a = j * (W_NU + 1) + i, b = a + 1, c = a + (W_NU + 1), d = c + 1;
    wIdx[wi++] = a; wIdx[wi++] = c; wIdx[wi++] = b;
    wIdx[wi++] = b; wIdx[wi++] = c; wIdx[wi++] = d;
  }
}
const waterGeo = new THREE.BufferGeometry();
waterGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
waterGeo.setAttribute('aBedNgf', new THREE.BufferAttribute(wBedNgf, 1));
waterGeo.setIndex(new THREE.BufferAttribute(wIdx, 1));

const waterU = {
  uTime: { value: 0 },
  uWaterNgf: { value: 6.40 },
  uWaterY: { value: (6.40 - REF_NGF) * EXAG },
  uSunDir: { value: sunDir },
  uXray: { value: 0 },
  uStorm: { value: 0 },
  uFogColor: { value: scene.fog.color },
  uFogDensity: { value: 0.00014 },
};
const waterMat = new THREE.ShaderMaterial({
  uniforms: waterU, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  vertexShader: /* glsl */ `
    attribute float aBedNgf;
    uniform float uTime; uniform float uWaterY; uniform float uStorm;
    varying vec3 vWorldPos; varying float vBedNgf;
    void main() {
      vec3 p = position;
      float amp = 0.85 + uStorm * 1.45;
      float w1 = sin(p.x * 0.028 + uTime * 1.55) * cos(p.z * 0.025 + uTime * 1.2) * 0.24 * amp;
      float w2 = sin((p.x - p.z) * 0.06 - uTime * 2.2) * 0.10 * amp;
      p.y = uWaterY + w1 + w2;
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldPos = wp.xyz; vBedNgf = aBedNgf;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform float uWaterNgf; uniform vec3 uSunDir;
    uniform float uXray; uniform float uStorm; uniform vec3 uFogColor; uniform float uFogDensity;
    varying vec3 vWorldPos; varying float vBedNgf;
    void main() {
      float depth = uWaterNgf - vBedNgf;
      if (depth < -0.05) discard;
      vec2 p = vWorldPos.xz;
      float nx = cos(p.x * 0.07 + uTime * 1.9) * 0.06 + cos((p.x + p.y) * 0.14 - uTime * 2.4) * 0.04;
      float nz = sin(p.y * 0.072 - uTime * 1.7) * 0.06 + sin((p.x - p.y) * 0.15 + uTime * 2.1) * 0.04;
      vec3 N = normalize(vec3(nx, 1.0, nz));
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec3 L = normalize(uSunDir);
      vec3 H = normalize(L + V);
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
      float spec = pow(max(dot(N, H), 0.0), 96.0) * 1.25;
      // Palette DEPTH_STOPS (#58c7cb -> #126da8 -> #062b5f)
      vec3 shallow = pow(vec3(0.345, 0.780, 0.796), vec3(2.2));
      vec3 deep = pow(vec3(0.039, 0.282, 0.525), vec3(2.2));
      vec3 col = mix(shallow, deep, smoothstep(0.0, 9.5, depth));
      col = mix(col, mix(pow(vec3(0.55, 0.80, 0.96), vec3(2.2)), uFogColor, 0.55), fresnel * 0.58);
      col += vec3(1.0, 0.96, 0.88) * spec;

      float foamWave = sin(p.x * 0.10 + p.y * 0.09 - uTime * 2.8) * 0.12;
      float foam = smoothstep(0.65 + foamWave + uStorm * 0.30, 0.02, depth);
      col = mix(col, pow(vec3(0.94, 0.98, 0.99), vec3(2.2)), foam * 0.58);

      float alpha = max(mix(0.26, 0.70, smoothstep(0.0, 8.5, depth)), foam * 0.52);
      alpha *= mix(1.0, 0.28, uXray) * smoothstep(-0.05, 0.16, depth);

      float dist = length(cameraPosition - vWorldPos);
      float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
      col = mix(col, uFogColor, clamp(fogF, 0.0, 0.88));
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
const waterMesh = new THREE.Mesh(waterGeo, waterMat);
waterMesh.renderOrder = 4;
scene.add(waterMesh);

// ---------- Pluie du Vᵉ siècle & bulles / rayons sous-marins (Mode Plongée CRESS)
const rainSys = (() => {
  const N = 650;
  const arr = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const x = (Math.random() - 0.5) * 420;
    const y = Math.random() * 210;
    const z = (Math.random() - 0.5) * 420;
    arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z;
    arr[i * 6 + 3] = x + 2.2; arr[i * 6 + 4] = y - 12; arr[i * 6 + 5] = z + 1.4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.LineBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.0 });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  scene.add(lines);
  return { lines, geo, mat };
})();

const diveFX = (() => {
  const grp = new THREE.Group();
  grp.visible = false;
  const bCount = 240;
  const bPos = new Float32Array(bCount * 3);
  for (let i = 0; i < bCount; i++) {
    bPos[i * 3] = (Math.random() - 0.5) * 140;
    bPos[i * 3 + 1] = (Math.random() - 0.5) * 65;
    bPos[i * 3 + 2] = (Math.random() - 0.5) * 140;
  }
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  const bubbleTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(24, 22, 3, 32, 32, 28);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.55, 'rgba(165,243,252,0.55)');
    g.addColorStop(0.85, 'rgba(56,189,248,0.32)');
    g.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(32, 32, 28, 0, Math.PI * 2); ctx.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const bubbles = new THREE.Points(
    bGeo,
    new THREE.PointsMaterial({ map: bubbleTex, color: '#e0f2fe', size: 2.3, transparent: true, opacity: 0.85, depthWrite: false, alphaTest: 0.02 })
  );
  grp.add(bubbles);

  const rayMat = new THREE.MeshBasicMaterial({
    color: '#67e8f9', transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
  });
  const sharedRayGeo = new THREE.CylinderGeometry(3.5, 16, 75, 12, 1, true);
  for (let i = 0; i < 6; i++) {
    const ray = new THREE.Mesh(sharedRayGeo, rayMat);
    const a = (i / 6) * Math.PI * 2;
    ray.position.set(Math.cos(a) * 32, 18, Math.sin(a) * 32);
    ray.rotation.z = 0.22;
    ray.updateMatrix();
    ray.matrixAutoUpdate = false;
    grp.add(ray);
  }
  scene.add(grp);
  return { grp, bubbles, bPos, bCount, bGeo, bubbleTex, sharedRayGeo, rayMat };
})();

// ---------- 5 sites archéologiques CRESS : cycle de vie réaliste + petits foyers (zéro faisceau laser)
setLoad(74, 'Activation des 5 sites archéologiques et foyers…');
const archeo = createArchaeologyLayer(scene, sampleRawDepthAt, { merge: false });
archeo.setVisible(true);
archeo.setRestitutionMode('domaine');
archeo.updateExag(EXAG, 0, true);

const smokeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,244,220,0.88)');
  g.addColorStop(0.45, 'rgba(220,228,238,0.38)');
  g.addColorStop(1, 'rgba(200,215,235,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

const sharedEmberGeo = new THREE.SphereGeometry(0.95, 8, 6);
sharedEmberGeo.scale(1.2, 0.45, 1.2);
const sharedFocusRingGeo = new THREE.RingGeometry(20, 21.4, 48);

const SMOKE_PER_SITE = 9;
const SPARK_PER_SITE = 4;
const smokePosArr = new Float32Array(SITES_CHRONO.length * SMOKE_PER_SITE * 3);
const sparkPosArr = new Float32Array(SITES_CHRONO.length * SPARK_PER_SITE * 3);
const smokeMeta = [], sparkMeta = [];

const smokeGeo = new THREE.BufferGeometry();
smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePosArr, 3));
const smokePoints = new THREE.Points(
  smokeGeo,
  new THREE.PointsMaterial({ map: smokeTex, color: '#e9dfd0', size: 11, transparent: true, opacity: 0.34, depthWrite: false, alphaTest: 0.01 })
);
smokePoints.frustumCulled = false;
scene.add(smokePoints);

const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPosArr, 3));
const sparkPoints = new THREE.Points(
  sparkGeo,
  new THREE.PointsMaterial({ map: smokeTex, color: '#ffad48', size: 3.4, transparent: true, opacity: 0.78, depthWrite: false, alphaTest: 0.01 })
);
sparkPoints.frustumCulled = false;
scene.add(sparkPoints);

const siteVisuals = new Map();
SITES_CHRONO.forEach((s, sIdx) => {
  const grp = new THREE.Group();
  grp.position.set(s.x, s.groundY, s.z);
  scene.add(grp);

  // Discret anneau de sélection uniquement sur le site ciblé
  const focusMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true });
  const focusRing = new THREE.Mesh(sharedFocusRingGeo, focusMat);
  focusRing.rotation.x = -Math.PI / 2;
  focusRing.position.y = 1.2;
  grp.add(focusRing);

  // Petit foyer de braises réaliste (~1,8 m au lieu de l'ancien cône géant de 6 m)
  const fireLight = new THREE.PointLight('#ff8b3d', 0, 75, 1.6);
  fireLight.position.y = 4.5;
  grp.add(fireLight);
  const emberMat = new THREE.MeshBasicMaterial({ color: '#ff8e36', transparent: true, opacity: 0.90 });
  const fire = new THREE.Mesh(sharedEmberGeo, emberMat);
  fire.position.y = 1.0;
  grp.add(fire);

  for (let i = 0; i < SMOKE_PER_SITE; i++) {
    smokeMeta.push({ s, idx: sIdx * SMOKE_PER_SITE + i, phase: i / SMOKE_PER_SITE, ox: (Math.random() - 0.5) * 9, oz: (Math.random() - 0.5) * 9 });
  }
  for (let i = 0; i < SPARK_PER_SITE; i++) {
    sparkMeta.push({ s, idx: sIdx * SPARK_PER_SITE + i, phase: i / SPARK_PER_SITE, ox: (Math.random() - 0.5) * 5, oz: (Math.random() - 0.5) * 5 });
  }
  siteVisuals.set(s.id, { grp, focusRing, focusMat, smokeOn: false, fire, emberMat, fireLight });
});

// ---------- Sanguinet médiéval (Vᵉ -> XIXᵉ s.) + Sanguinet moderne & Place de la Mairie autour du Musée du Lac
let isPageDisposed = false;

const sanguinetMedievalGroup = new THREE.Group();
sanguinetMedievalGroup.visible = false;
scene.add(sanguinetMedievalGroup);
{
  const medHouses = [];
  if (Array.isArray(buildingsAll)) {
    for (const b of buildingsAll) {
      if (!b || b.length < 4 || isMuseeDuLacBuilding(b)) continue;
      const bx = b[0] * 0.1, bz = b[1] * 0.1;
      if (bx > 4880 && bx < 5190 && bz > -540 && bz < -240 && sampleSdfAt(bx, bz) < -4) {
        const pts = b[3] || [];
        let maxR = 4.2;
        for (let i = 0; i < pts.length; i += 2) {
          maxR = Math.max(maxR, Math.hypot((pts[i] || 0) * 0.1, (pts[i + 1] || 0) * 0.1));
        }
        const side = Math.min(11, Math.max(5.5, maxR * 1.15));
        medHouses.push({ x: bx, z: bz, w: side, d: side * 0.85, h: 3.4, rot: (bx + bz) * 0.1, y: sampleTerrainMeshY(bx, bz) });
      }
      if (medHouses.length >= 22) break;
    }
  }
  if (medHouses.length > 0) {
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#dfd3bc', roughness: 0.92 }), medHouses.length);
    const roofGeo = new THREE.ConeGeometry(0.76, 0.62, 4); roofGeo.rotateY(Math.PI / 4);
    const roofs = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ color: '#9c5a3c', roughness: 0.88 }), medHouses.length);
    const dummy = new THREE.Object3D();
    medHouses.forEach((h, i) => {
      dummy.position.set(h.x, h.y + h.h * 0.5 - 0.3, h.z); dummy.rotation.set(0, h.rot, 0); dummy.scale.set(h.w, h.h, h.d); dummy.updateMatrix();
      walls.setMatrixAt(i, dummy.matrix);
      dummy.position.set(h.x, h.y + h.h + h.h * 0.25 - 0.3, h.z); dummy.scale.set(h.w * 1.06, h.h * 0.95, h.d * 1.06); dummy.updateMatrix();
      roofs.setMatrixAt(i, dummy.matrix);
    });
    walls.instanceMatrix.needsUpdate = true; roofs.instanceMatrix.needsUpdate = true;
    walls.computeBoundingSphere(); roofs.computeBoundingSphere();
    sanguinetMedievalGroup.add(walls, roofs);
  }
  // Chapelle romane primitive sur l'emprise historique de l'église Saint-Sauveur
  const cx = 5129.5, cz = -486.7, cy = sampleTerrainMeshY(cx, cz);
  const chapelMat = new THREE.MeshStandardMaterial({ color: '#d7cab1', roughness: 0.9 });
  const chapelRoofMat = new THREE.MeshStandardMaterial({ color: '#9e5134', roughness: 0.85 });
  const nave = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, 16), chapelMat);
  nave.position.set(cx, cy + 2.0, cz);
  const naveRoof = new THREE.Mesh(new THREE.ConeGeometry(7.6, 3.2, 4), chapelRoofMat);
  naveRoof.rotation.y = Math.PI / 4;
  naveRoof.scale.set(0.9, 1, 1.5);
  naveRoof.position.set(cx, cy + 5.7, cz);
  const belfry = new THREE.Mesh(new THREE.BoxGeometry(3.4, 9.2, 3.4), chapelMat);
  belfry.position.set(cx - 5.5, cy + 4.4, cz);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.7, 3.6, 4), chapelRoofMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(cx - 5.5, cy + 10.6, cz);
  sanguinetMedievalGroup.add(nave, naveRoof, belfry, spire);
}

const sanguinetModernGroup = new THREE.Group();
sanguinetModernGroup.visible = false;
scene.add(sanguinetModernGroup);

const museeHalo = new THREE.Mesh(
  new THREE.RingGeometry(13.5, 15.2, 48),
  new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true })
);
museeHalo.rotation.x = -Math.PI / 2;
museeHalo.position.set(MUSEE_LAC_POS.x, sampleTerrainMeshY(MUSEE_LAC_POS.x, MUSEE_LAC_POS.z) + 0.9, MUSEE_LAC_POS.z);
sanguinetModernGroup.add(museeHalo);

function clipRoadsToBlock(rc) {
  if (!rc) return null;
  const clipPolyline = pts => {
    const out = [];
    let cur = [];
    for (const pt of pts) {
      if (isInsideBlock(pt[0], pt[1], 24)) cur.push(pt);
      else if (cur.length >= 2) { out.push(cur); cur = []; }
      else cur = [];
    }
    if (cur.length >= 2) out.push(cur);
    return out;
  };
  const clipPolyList = arr => (Array.isArray(arr) ? arr.flatMap(clipPolyline) : []);
  const clipArea = arr => (Array.isArray(arr) ? arr.filter(it => it?.pts?.length >= 3 && it.pts.every(([x, z]) => isInsideBlock(x, z, 24))) : []);
  return {
    main: clipPolyList(rc.main),
    local: clipPolyList(rc.local),
    service: clipPolyList(rc.service),
    foot: clipPolyList(rc.foot),
    cycle: clipPolyList(rc.cycle),
    roundabouts: (rc.roundabouts || []).filter(r => isInsideBlock(r[0], r[1], 36)),
    crosswalks: (rc.crosswalks || []).filter(c => isInsideBlock(c[0], c[1], 24)),
    parkings: clipArea(rc.parkings),
    plazas: clipArea(rc.plazas),
    cemeteries: clipArea(rc.cemeteries),
    hedges: clipArea(rc.hedges),
  };
}

let modernDecorRefs = null;
let modernDecorPromise = null;
function loadModernSanguinetDecor() {
  if (modernDecorPromise) return modernDecorPromise;
  modernDecorPromise = (async () => {
    try {
      const [
        { createIGNBuildings },
        { createRoadsAndCycleways },
        { createSanguinetCenter },
        { createCafeDuLac },
        { createPlaceMairieHD },
        { createMuseeDuLac },
        roadsData,
        buildingTints,
      ] = await Promise.all([
        import('./sceneObjects.js'),
        import('./roadsLayer.js'),
        import('./sanguinetCenter.js'),
        import('./cafeDuLac.js'),
        import('./placeMairieHD.js'),
        import('./museeDuLacBuilding.js'),
        fetchJson('/data/roads_cycleways.json').catch(() => null),
        fetchJson('/data/building_tints.json').catch(() => null),
      ]);
      if (isPageDisposed) return null;
      const museeBuilding = createMuseeDuLac(sanguinetModernGroup, { sampleGroundYAt: sampleTerrainMeshY, maxAniso });

      const blockBuildings = Array.isArray(buildingsAll)
        ? buildingsAll.filter(b => b && b.length >= 4 && isInsideBlock(b[0] * 0.1, b[1] * 0.1, 24) && sampleSdfAt(b[0] * 0.1, b[1] * 0.1) < -3)
        : [];
      const genericBuildings = blockBuildings.filter(b => (
        !isMuseeDuLacBuilding(b) &&
        !isSanguinetCenterBuilding(b) &&
        !isCafeDuLacBuilding(b) &&
        !isPlaceMairieBuilding(b) &&
        !isExtraCenterBuilding(b)
      ));

      let ignBldgs = null;
      if (genericBuildings.length > 0) {
        const bldgUniforms = {
          uExag: { value: 1 },
          uOrtho: { value: orthoWideTex },
          uOrthoWide: { value: orthoWideTex },
          uOrthoSanguinet: { value: orthoSangTex },
          uOrthoSouth: { value: orthoWideTex },
          uOrthoNorth: { value: orthoWideTex },
          uOrigin: terrainU.uWideOrigin,
          uSize: terrainU.uWideSize,
          uSangOrigin: terrainU.uSangOrigin,
          uSangSize: terrainU.uSangSize,
          uSouthOrigin: terrainU.uWideOrigin,
          uSouthSize: terrainU.uWideSize,
          uNorthOrigin: terrainU.uWideOrigin,
          uNorthSize: terrainU.uWideSize,
          uHasOrtho: { value: 0 },
          uHasSang: { value: 1 },
          uHasSouth: { value: 0 },
          uHasNorth: { value: 0 },
          uPhotoLand: { value: 1 },
          uSunDir: { value: sunDir },
          uBldgGain: { value: 1 },
        };
        ignBldgs = createIGNBuildings(sanguinetModernGroup, {
          tints: buildingTints,
          buildingsData: genericBuildings,
          getLandInfoAt: (cx, cz) => ({ relM: sampleTerrainMeshY(cx, cz), edgeBlend: 1 }),
          uniforms: bldgUniforms,
          groundU: { uWideOrigin: terrainU.uWideOrigin, uWideSize: terrainU.uWideSize },
          groundY: 0,
        });
      }

      const clippedRoads = clipRoadsToBlock(roadsData);
      const roads = clippedRoads ? createRoadsAndCycleways(sanguinetModernGroup, {
        data: clippedRoads,
        sampleGroundYAt: sampleTerrainMeshY,
        maxAniso,
      }) : null;
      if (roads) {
        roads.updateLayout();
        roads.setPhotoLand(0.85);
      }

      const sangCenter = createSanguinetCenter(sanguinetModernGroup, {
        buildingsData: buildingsAll,
        sampleGroundYAt: sampleTerrainMeshY,
      });
      const cafe = createCafeDuLac(sanguinetModernGroup, {
        buildingsData: buildingsAll,
        sampleGroundYAt: sampleTerrainMeshY,
      });
      const placeMairie = createPlaceMairieHD(sanguinetModernGroup, {
        sampleGroundYAt: sampleTerrainMeshY,
        maxAniso,
      });

      modernDecorRefs = { ignBldgs, roads, sangCenter, cafe, placeMairie, museeBuilding };
      if (isPageDisposed) {
        ignBldgs?.dispose?.();
        roads?.dispose?.();
        sangCenter?.dispose?.();
        cafe?.dispose?.();
        placeMairie?.dispose?.();
        museeBuilding?.dispose?.();
        modernDecorRefs = null;
      }
      return modernDecorRefs;
    } catch (err) {
      console.warn('[museeHistoire] Décor moderne différé :', err);
      return null;
    }
  })();
  return modernDecorPromise;
}

// ---------- Pinède landaise réaliste EZ-Tree (pins maritimes -> souches noyées sous le lac)
function buildEzPineProto() {
  const t = new Tree();
  t.loadFromJson({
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
    leaves: { type: 'pine', billboard: 'double', angle: 28, count: 4, start: 0.12, size: 8.8, sizeVariance: 0.35, tint: 0x99b88a, alphaTest: 0.36 },
    trellis: { enabled: false },
  });
  const bGeo = t.branchesMesh.geometry.clone();
  const lGeo = t.leavesMesh.geometry.clone();
  t.branchesMesh.geometry.dispose();
  t.leavesMesh.geometry.dispose();
  bGeo.computeBoundingBox();
  lGeo.computeBoundingBox();
  const bb = bGeo.boundingBox.clone().union(lGeo.boundingBox);
  const h = Math.max(0.01, bb.max.y - bb.min.y);
  const rx = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z), 0.01);
  for (const g of [bGeo, lGeo]) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i) / rx, (p.getY(i) - bb.min.y) / h, p.getZ(i) / rx);
    }
    p.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  return { trunkGeo: bGeo, crownGeo: lGeo };
}

{
  const bldgCellSize = 14;
  const bldgHash = new Set();
  if (Array.isArray(buildingsAll)) {
    for (const b of buildingsAll) {
      if (!b || b.length < 4) continue;
      const bx = b[0] * 0.1, bz = b[1] * 0.1;
      if (!isInsideBlock(bx, bz, 8)) continue;
      const cx = Math.floor(bx / bldgCellSize), cz = Math.floor(bz / bldgCellSize);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) bldgHash.add(`${cx + dx},${cz + dz}`);
    }
  }
  const landmarksAvoid = [
    [MUSEE_LAC_POS.x, MUSEE_LAC_POS.z],
    [4905.4, -328.2], // Mairie
    [4963.0, -306.0], // Café du Lac
    [5129.5, -486.7], // Église
  ];
  const pineCoords = [];
  let seed = 1337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 2400 && pineCoords.length < 1200; i++) {
    const u = (rnd() - 0.5) * (BLOCK_LEN - 140), v = (rnd() - 0.5) * (BLOCK_WID - 140);
    const [wx, wz] = localToWorld(u, v);
    const ngf = evalGroundNgf(wx, wz);
    if (ngf < 6.2) continue;
    let skip = false;
    for (const s of SITES_CHRONO) if (Math.hypot(wx - s.x, wz - s.z) < 75) { skip = true; break; }
    if (!skip) {
      for (const [lx, lz] of landmarksAvoid) if (Math.hypot(wx - lx, wz - lz) < 28) { skip = true; break; }
    }
    if (!skip && bldgHash.has(`${Math.floor(wx / bldgCellSize)},${Math.floor(wz / bldgCellSize)}`)) skip = true;
    if (skip) continue;
    pineCoords.push({ x: wx, z: wz, y: sampleTerrainMeshY(wx, wz), ngf, h: 10 + rnd() * 8, r: 0.78 + rnd() * 0.52, rot: rnd() * Math.PI * 2, tone: rnd() });
  }
  const ezPine = buildEzPineProto();
  const stumpGeo = new THREE.CylinderGeometry(0.22, 0.42, 1.0, 6);
  stumpGeo.translate(0, 0.5, 0);
  const pineBarkMat = new THREE.MeshStandardMaterial({ map: getBarkTexture('pine', 'color', { x: 1, y: 2 }), color: '#d4b8a4', roughness: 0.94 });
  const pineFolMat = new THREE.MeshStandardMaterial({ map: getLeafTexture('pine'), alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.86 });
  import('./foliageTreeUpgrade.js').then(m => m.upgradeTreeSets({ pine: { trunkGeo: ezPine.trunkGeo, crownGeo: ezPine.crownGeo, trunkMat: pineBarkMat, crownMat: pineFolMat } })).catch(() => {});
  const trunks = new THREE.InstancedMesh(ezPine.trunkGeo, pineBarkMat, pineCoords.length);
  const crowns = new THREE.InstancedMesh(ezPine.crownGeo, pineFolMat, pineCoords.length);
  const stumps = new THREE.InstancedMesh(stumpGeo, pineBarkMat, pineCoords.length);
  const PINE_PALETTE = [
    new THREE.Color('#7a9984'),
    new THREE.Color('#8da67d'),
    new THREE.Color('#aab87a'),
    new THREE.Color('#b8bf7a'),
  ];
  const pCol = new THREE.Color();
  for (let idx = 0; idx < pineCoords.length; idx++) {
    const f = pineCoords[idx].tone * (PINE_PALETTE.length - 1);
    const i0 = Math.floor(f), i1 = Math.min(PINE_PALETTE.length - 1, i0 + 1);
    pCol.copy(PINE_PALETTE[i0]).lerp(PINE_PALETTE[i1], f - i0).multiplyScalar(0.9 + ((idx * 0.381966) % 1) * 0.18);
    crowns.setColorAt(idx, pCol);
  }
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  scene.add(trunks, crowns, stumps);
  let pinesSphereReady = false;
  const pineDummy = new THREE.Object3D();
  scene.userData.updatePines = curNgf => {
    for (let idx = 0; idx < pineCoords.length; idx++) {
      const p = pineCoords[idx];
      // Vivant au sec -> souche noyée (~1,6 m) une fois submergé
      const crownAlive = smooth(p.ngf + 0.55, p.ngf - 0.20, curNgf);
      const sx = p.r * 3.4;
      pineDummy.rotation.set(0, p.rot, 0);
      if (crownAlive > 0.04) {
        const sy = p.h * (0.45 + 0.55 * crownAlive);
        pineDummy.position.set(p.x, p.y - 0.35, p.z);
        pineDummy.scale.set(sx, sy, sx);
        pineDummy.updateMatrix();
        trunks.setMatrixAt(idx, pineDummy.matrix);
        pineDummy.scale.set(sx * crownAlive, sy * crownAlive, sx * crownAlive);
        pineDummy.updateMatrix();
        crowns.setMatrixAt(idx, pineDummy.matrix);
        pineDummy.position.set(p.x, p.y - 200, p.z);
        pineDummy.scale.set(0.001, 0.001, 0.001);
        pineDummy.updateMatrix();
        stumps.setMatrixAt(idx, pineDummy.matrix);
      } else {
        pineDummy.position.set(p.x, p.y - 200, p.z);
        pineDummy.scale.set(0.001, 0.001, 0.001);
        pineDummy.updateMatrix();
        trunks.setMatrixAt(idx, pineDummy.matrix);
        crowns.setMatrixAt(idx, pineDummy.matrix);
        pineDummy.position.set(p.x, p.y - 0.1, p.z);
        pineDummy.scale.set(p.r, 1.6, p.r);
        pineDummy.updateMatrix();
        stumps.setMatrixAt(idx, pineDummy.matrix);
      }
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    stumps.instanceMatrix.needsUpdate = true;
    if (!pinesSphereReady) {
      pinesSphereReady = true;
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      stumps.computeBoundingSphere();
    }
  };
}

// ---------- Pirogues monoxyles sculptées & voiliers avec contrôle réel de hauteur d'eau
function buildMonoxyleGeo() {
  const pts = [
    new THREE.Vector2(0.01, -4.8),
    new THREE.Vector2(0.85, -3.2),
    new THREE.Vector2(1.05, 0.0),
    new THREE.Vector2(0.85, 3.2),
    new THREE.Vector2(0.01, 4.9),
  ];
  const lathe = new THREE.LatheGeometry(pts, 10, 0, Math.PI);
  lathe.rotateZ(Math.PI / 2);
  lathe.scale(1, 0.65, 1.0);
  lathe.rotateY(Math.PI / 2);
  return lathe;
}

const pirogueFleet = [];
{
  const hullGeo = buildMonoxyleGeo();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#6b4222', roughness: 0.86 });
  const rowerMat = new THREE.MeshStandardMaterial({ color: '#cfa37a', roughness: 0.9 });
  const rowerGeo = new THREE.CylinderGeometry(0.32, 0.42, 1.8, 6);
  for (const pt of [
    { cx: 1450, cz: -1460, rx: 145, rz: 36, sp: 0.22, ph: 0.2, minY: -1800, maxY: -320 },
    { cx: 1920, cz: -1410, rx: 135, rz: 48, sp: 0.26, ph: 1.9, minY: -800, maxY: -120 },
    { cx: 2620, cz: -1150, rx: 165, rz: 46, sp: 0.22, ph: 3.4, minY: -550, maxY: 80 },
    { cx: 3350, cz: -970,  rx: 175, rz: 55, sp: 0.24, ph: 4.8, minY: -220, maxY: 420 },
    { cx: 4120, cz: -990,  rx: 135, rz: 52, sp: 0.25, ph: 0.9, minY: -70, maxY: 500 },
  ]) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(hullGeo, hullMat));
    const r = new THREE.Mesh(rowerGeo, rowerMat);
    r.position.set(0, 1.15, 0.3);
    g.add(r);
    scene.add(g); pirogueFleet.push({ g, ...pt });
  }
}

const sailFleet = [];
{
  const hullMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
  const sailMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65, side: THREE.DoubleSide });
  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.8, 0, 0, 17, -1, 0, 2.8, 7.5], 3));
  sailGeo.computeVertexNormals();
  const hullGeo = new THREE.BoxGeometry(3.2, 1.6, 11.5);
  const mastGeo = new THREE.CylinderGeometry(0.14, 0.18, 16, 6);
  for (const sp of [
    { cx: 3650, cz: -920, rx: 420, rz: 220, sp: 0.13, ph: 0.4 },
    { cx: 2550, cz: -1180, rx: 480, rz: 240, sp: 0.10, ph: 2.5 },
    { cx: 4320, cz: -650, rx: 240, rz: 190, sp: 0.15, ph: 4.1 },
  ]) {
    const g = new THREE.Group();
    const mast = new THREE.Mesh(mastGeo, hullMat); mast.position.set(0, 9.2, -0.5);
    g.add(new THREE.Mesh(hullGeo, hullMat), mast, new THREE.Mesh(sailGeo, sailMat));
    scene.add(g); sailFleet.push({ g, ...sp });
  }
}

const birds = [];
if (APP_SCOPE.birds) {
  const wingGeo = new THREE.PlaneGeometry(5.2, 1.7);
  const birdMat = new THREE.MeshBasicMaterial({ color: '#f8fafc', side: THREE.DoubleSide });
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, birdMat); lw.position.x = -2.6; lw.rotation.x = Math.PI / 2;
    const rw = new THREE.Mesh(wingGeo, birdMat); rw.position.x = 2.6; rw.rotation.x = Math.PI / 2;
    g.add(lw, rw); scene.add(g);
    birds.push({ g, lw, rw, cx: 1400 + i * 310, cz: -1250 + Math.sin(i * 1.7) * 320, r: 170 + (i % 3) * 85, y: 115 + (i % 4) * 32, sp: 0.24 + (i % 3) * 0.05, ph: i * 0.85 });
  }
}

// ---------- UI Wiring : Frise 7 actes, Fiches sites, Plongée CRESS, Coupe SVG
const epochsRow = $('epochs-row');
const epochBtns = [];
EPOCHS.forEach((ep, idx) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ep-btn';
  b.innerHTML = `<span class="ep-y">${idx + 1} · ${ep.shortYear}</span><span class="ep-l">${ep.label}</span><span class="ep-n">${evalHydro(ep.year).ngf.toFixed(1).replace('.', ',')} m NGF</span>`;
  b.onclick = () => goToEpochIdx(idx);
  epochsRow.appendChild(b);
  epochBtns.push(b);
});

const sitesListEl = $('sites-list');
const pinsLayer = $('pins-layer');
const dhSitesEl = $('dh-sites');
const siteCards = new Map();
const diveBtns = new Map();
const pinBySiteId = new Map();
const pinItems = [];
let selectedSiteId = 'matocq';
let currentDiveSiteId = 'losa';
let restitMode = 'auto';

function selectSite(siteId, fly = true) {
  selectedSiteId = siteId;
  for (const [id, card] of siteCards) card.classList.toggle('selected', id === siteId);
  for (const [id, vis] of siteVisuals) vis.focusMat.opacity = id === siteId && !isDiveMode ? 0.34 : 0.0;
  const s = siteById.get(siteId);
  const det = $('site-detail');
  if (!s) { det.classList.remove('open'); return; }
  $('sd-title').textContent = `${s.name} (${s.period})`;
  $('sd-desc').textContent = s.desc;
  const artMatch = artifactBySiteId.get(s.id);
  const vitBtn = $('sd-vitrine-btn');
  if (vitBtn && artMatch) {
    vitBtn.textContent = `${artMatch.short} 3D`;
    vitBtn.onclick = () => { stopPlay(); openShowcase(artMatch.id); };
  }
  const diveBtn = $('sd-dive-btn');
  if (diveBtn) diveBtn.onclick = () => enterDiveMode(s.id);

  const ul = $('sd-ev'); ul.replaceChildren();
  const LBL = { A: 'Attesté CRESS', R: 'Restitution', H: 'Hypothèse' };
  for (const [lvl, txt] of (s.evidence || []).slice(0, 5)) {
    const li = document.createElement('li');
    const tag = document.createElement('span'); tag.className = `ev-tag ev-${lvl}`; tag.textContent = LBL[lvl] || lvl;
    li.append(tag, document.createTextNode(txt));
    ul.appendChild(li);
  }
  det.classList.add('open');
  det.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  if (fly && !isDiveMode) {
    stopPlay();
    flyCamera([s.x - 105, Math.max(s.groundY + 72, currentWaterY + 52), s.z + 130], [s.x, s.groundY + 6, s.z], 950);
    showToast(s.name);
  }
}

for (const s of SITES_CHRONO) {
  const card = document.createElement('div');
  card.className = 'site-card';
  card.innerHTML = `<div class="sc-top"><span class="sc-name">${s.badgeShort}</span><span class="sc-badge st-future" data-badge>À venir</span></div><div class="sc-meta"><span>${s.eraShort}</span><span>Sol : ${s.groundNgf.toFixed(1).replace('.', ',')} m NGF</span></div>`;
  card.onclick = () => selectSite(s.id, true);
  sitesListEl.appendChild(card);
  siteCards.set(s.id, card);

  const dBtn = document.createElement('button');
  dBtn.type = 'button'; dBtn.className = 'dh-site-btn';
  dBtn.textContent = `${s.badgeShort} (−${s.rawDepth.toFixed(0)} m)`;
  dBtn.onclick = () => enterDiveMode(s.id);
  dhSitesEl.appendChild(dBtn);
  diveBtns.set(s.id, dBtn);

  // Pastilles 3D sobres style Maquette A (zéro émoji)
  const pin = document.createElement('button');
  pin.type = 'button'; pin.className = 'pin st-future';
  pin.innerHTML = `<span class="pin-dot" aria-hidden="true"></span><span>${s.badgeShort}</span><span data-st style="opacity:0.82;font-family:'Geist Mono Variable','Geist Mono',monospace;font-size:10.5px;"></span>`;
  pin.onclick = () => (isDiveMode ? enterDiveMode(s.id) : selectSite(s.id, true));
  pinsLayer.appendChild(pin);
  pinItems.push({
    el: pin, stEl: pin.querySelector('[data-st]'), kind: 'site', site: s,
    pos: new THREE.Vector3(s.x, s.groundY + 22, s.z), shown: true, tr: '',
  });
  pinBySiteId.set(s.id, pinItems[pinItems.length - 1]);
}

// Repère 3D du cordon dunaire à l'exutoire ouest
let dunePinObj = null;
{
  const [dx, dz] = localToWorld(-2080, -40);
  const dPin = document.createElement('button');
  dPin.type = 'button'; dPin.className = 'pin pin-dune';
  dPin.innerHTML = `<span class="pin-dot" aria-hidden="true"></span><span>Cordon dunaire</span><span data-dst style="opacity:0.84;font-size:10.5px;">Ouvert</span>`;
  dPin.onclick = () => {
    exitDiveMode(); stopPlay();
    flyCamera([dx + 460, 128, dz + 380], [dx, 0, dz], 950);
    showToast('Cordon dunaire · ferme progressivement l’exutoire de la Gourgue');
  };
  pinsLayer.appendChild(dPin);
  dunePinObj = {
    el: dPin, stEl: dPin.querySelector('[data-dst]'), kind: 'dune',
    pos: new THREE.Vector3(dx, 14, dz), shown: true, tr: '',
  };
  pinItems.push(dunePinObj);
}

// Repères 3D du Musée du Lac (112 Place de la Mairie) et de la Mairie de Sanguinet
{
  const mPin = document.createElement('button');
  mPin.type = 'button'; mPin.className = 'pin pin-musee';
  mPin.innerHTML = `<span class="pin-dot" aria-hidden="true"></span><span>Musée du Lac</span><span style="opacity:0.78;font-size:10.5px;">112 Pl. Mairie</span>`;
  mPin.onclick = () => {
    exitDiveMode(); stopPlay();
    const my = sampleTerrainMeshY(MUSEE_LAC_POS.x, MUSEE_LAC_POS.z);
    flyCamera([MUSEE_LAC_POS.x - 52, my + 30, MUSEE_LAC_POS.z - 58], [MUSEE_LAC_POS.x, my + 5, MUSEE_LAC_POS.z], 1000);
    showToast('Musée du Lac de Sanguinet — 112 Place de la Mairie');
  };
  pinsLayer.appendChild(mPin);
  pinItems.push({ el: mPin, kind: 'musee', isMusee: true, pos: new THREE.Vector3(MUSEE_LAC_POS.x, sampleTerrainMeshY(MUSEE_LAC_POS.x, MUSEE_LAC_POS.z) + 18, MUSEE_LAC_POS.z), shown: true, tr: '' });

  const townPin = document.createElement('button');
  townPin.type = 'button'; townPin.className = 'pin';
  townPin.innerHTML = `<span class="pin-dot" aria-hidden="true"></span><span>Mairie de Sanguinet</span>`;
  townPin.onclick = () => {
    exitDiveMode(); stopPlay();
    const ty = sampleTerrainMeshY(4905.4, -328.2);
    flyCamera([4830, ty + 36, -405], [4905.4, ty + 6, -328.2], 950);
    showToast('Mairie de Sanguinet · Place de la Mairie');
  };
  pinsLayer.appendChild(townPin);
  pinItems.push({ el: townPin, kind: 'mairie', isMairie: true, pos: new THREE.Vector3(4905.4, sampleTerrainMeshY(4905.4, -328.2) + 18, -328.2), shown: true, tr: '' });
}

const stratSvg = $('strat-svg');
function renderStratSvg(curNgf, siteStates) {
  if (!stratSvg) return;
  const ngfToY = ngf => 120 - ((ngf - 5.5) / (22.5 - 5.5)) * 104;
  const wy = ngfToY(curNgf);
  const pts = [
    [6, ngfToY(6.2)],
    [32, ngfToY(SITES_CHRONO[0].groundNgf)],
    [66, ngfToY(SITES_CHRONO[1].groundNgf)],
    [100, ngfToY(SITES_CHRONO[2].groundNgf)],
    [134, ngfToY(SITES_CHRONO[3].groundNgf)],
    [166, ngfToY(SITES_CHRONO[4].groundNgf)],
    [194, ngfToY(22.2)],
  ];
  const poly = pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' 194,134 6,134';
  const dots = SITES_CHRONO.map((s, idx) => {
    const [px, py] = pts[idx + 1];
    const st = siteStates[s.id];
    const fill = st === 'active' ? '#fbbf24' : st === 'threat' ? '#fb7185' : st === 'submerged' ? '#38bdf8' : '#64748b';
    return `<circle cx="${px}" cy="${py - 3}" r="${st === 'active' || st === 'threat' ? 4.4 : 3.2}" fill="${fill}" stroke="#08111d" stroke-width="1.2" />
            <text x="${px}" y="${Math.min(130, py + 11)}" font-size="7.2" fill="#cbd5e1" text-anchor="middle">${s.badgeShort.split(' ')[0]}</text>`;
  }).join('');
  stratSvg.innerHTML = `
    <defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.62"/><stop offset="100%" stop-color="#1e3a8a" stop-opacity="0.76"/></linearGradient></defs>
    <rect x="6" y="${wy.toFixed(1)}" width="188" height="${Math.max(0, 134 - wy).toFixed(1)}" fill="url(#wg)" />
    <line x1="6" y1="${wy.toFixed(1)}" x2="194" y2="${wy.toFixed(1)}" stroke="#7dd3fc" stroke-width="1.8" />
    <polygon points="${poly}" fill="#2b3d2b" stroke="#94a3b8" stroke-width="1.2" />
    ${dots}
    <text x="12" y="${Math.min(86, Math.max(13, wy - 4)).toFixed(1)}" font-size="8.2" fill="#7dd3fc">${curNgf.toFixed(1).replace('.', ',')} m NGF</text>
  `;
}

// ---------- Mode Plongée sous-marine CRESS
let isDiveMode = false;
function enterDiveMode(siteId = null) {
  stopPlay();
  isDiveMode = true;
  document.body.classList.add('dive-mode');
  $('btn-dive').classList.add('active');
  diveFX.grp.visible = true;
  diveLight.intensity = 95;
  terrainU.uDive.value = 1;
  ctl.maxPolarAngle = Math.PI * 0.92;

  jumpToYear(2026, true);
  currentDiveSiteId = siteId || selectedSiteId || 'losa';
  const s = siteById.get(currentDiveSiteId) || SITES_CHRONO[4];
  selectedSiteId = s.id;
  for (const [id, b] of diveBtns) b.classList.toggle('active', id === s.id);
  for (const [, vis] of siteVisuals) vis.focusMat.opacity = 0;
  $('dh-depth').textContent = `Prof. −${s.rawDepth.toFixed(1)} m`;
  $('dh-site-name').textContent = s.name;
  const art = artifactBySiteId.get(s.id);
  $('dh-open-vitrine').textContent = art ? `Examiner « ${art.short} » en 3D` : 'Vitrine 3D';

  const diveCamY = Math.min(currentWaterY - 6, s.groundY + 13);
  flyCamera([s.x - 36, diveCamY, s.z + 44], [s.x, s.groundY + 4, s.z], 1050);
  soundscape.sonarPing();
  showToast(`Plongée CRESS sur ${s.badgeShort} (−${s.rawDepth.toFixed(1)} m)`);
}

function exitDiveMode() {
  if (!isDiveMode) return;
  isDiveMode = false;
  document.body.classList.remove('dive-mode');
  $('btn-dive').classList.remove('active');
  diveFX.grp.visible = false;
  diveLight.intensity = 0;
  terrainU.uDive.value = 0;
  ctl.maxPolarAngle = THREE.MathUtils.degToRad(85);
  const s = siteById.get(currentDiveSiteId) || SITES_CHRONO[4];
  flyCamera([s.x - 140, 88, s.z + 185], [s.x, s.groundY + 4, s.z], 900);
}

$('btn-dive').onclick = () => (isDiveMode ? exitDiveMode() : enterDiveMode(selectedSiteId || 'losa'));
$('dh-surface').onclick = exitDiveMode;
$('dh-open-vitrine').onclick = () => {
  const art = artifactBySiteId.get(currentDiveSiteId);
  openShowcase(art ? art.id : 'pirogue');
};

// ---------- Chorégraphie caméra documentaire continue (13 nœuds alignés : arrivée au sec -> montée des eaux -> site suivant)
const camWaypoints = [];
const tgtWaypoints = [];
for (let i = 0; i < EPOCHS.length; i++) {
  const ep = EPOCHS[i];
  camWaypoints.push(new THREE.Vector3(...ep.camArrive));
  tgtWaypoints.push(new THREE.Vector3(...ep.tgtArrive));
  if (i < EPOCHS.length - 1) {
    camWaypoints.push(new THREE.Vector3(...ep.camDepart));
    tgtWaypoints.push(new THREE.Vector3(...ep.tgtDepart));
  }
}
const camSpline = new THREE.CatmullRomCurve3(camWaypoints, false, 'catmullrom', 0.35);
const tgtSpline = new THREE.CatmullRomCurve3(tgtWaypoints, false, 'catmullrom', 0.35);
const tmpCamPos = new THREE.Vector3();
const tmpTgtPos = new THREE.Vector3();

function evalEpochCam(ep) {
  return { p: [...ep.camArrive], t: [...ep.tgtArrive] };
}

function sampleCinematicPose(uProgress) {
  const u = THREE.MathUtils.clamp(uProgress, 0, EPOCHS.length - 1);
  const i = Math.min(Math.floor(u), EPOCHS.length - 2);
  const f = u - i;
  const kFloat = f <= 0.48 ? (2 * i + f / 0.48) : (2 * i + 1 + (f - 0.48) / 0.52);
  const tNorm = THREE.MathUtils.clamp(kFloat / 12, 0, 1);
  camSpline.getPoint(tNorm, tmpCamPos);
  tgtSpline.getPoint(tNorm, tmpTgtPos);
  tmpCamPos.y = Math.max(tmpCamPos.y, currentWaterY + 18);

  const s = f * f * (3 - 2 * f);
  const se = EPOCHS[i].sunElev + (EPOCHS[i + 1].sunElev - EPOCHS[i].sunElev) * s;
  const sa = EPOCHS[i].sunAz + (EPOCHS[i + 1].sunAz - EPOCHS[i].sunAz) * s;
  return { p: tmpCamPos, t: tmpTgtPos, se, sa };
}

let flight = null;
function flyCamera(toPos, toTarget, dur = 950) {
  flight = { t0: performance.now(), dur, fromP: cam.position.clone(), toP: new THREE.Vector3(...toPos), fromT: ctl.target.clone(), toT: new THREE.Vector3(...toTarget) };
}
ctl.addEventListener('start', () => {
  flight = null;
  if (isPlaying && camFollow) { camFollow = false; $('btn-camfollow').classList.remove('active'); }
});

// ---------- Moteur temporel (7 actes pondérés + cycle de vie des sites)
let curYear = -1800, narrativeU = 0, currentWaterNgf = 5.90, currentWaterY = (5.90 - REF_NGF) * EXAG;
let isPlaying = false, playSpeed = 1, playHoldTimer = 0, camFollow = true, xrayOn = false, xrayVal = 0;
let lastPineNgf = -999, lastUiYear = -9999, lastEpochIdx = -1;

function getSiteState(s, year, waterNgf) {
  if (year < s.founded) return { code: 'future', label: 'À venir', subDepth: 0 };
  const subDepth = waterNgf - s.groundNgf;
  if (subDepth >= 0.22) return { code: 'submerged', label: `Noyé (−${subDepth.toFixed(1).replace('.', ',')} m)`, subDepth };
  if (subDepth >= -0.40) return { code: 'threat', label: 'Menacé', subDepth };
  return { code: 'active', label: 'Habité', subDepth: 0 };
}

function getActiveEpochIdx(year) {
  let best = 0;
  for (let i = 0; i < EPOCHS.length; i++) if (year >= EPOCHS[i].year - 60) best = i;
  return best;
}

function applyYear(year, forceUi = false, syncU = true) {
  curYear = THREE.MathUtils.clamp(year, -1800, 2026);
  if (syncU) narrativeU = yearToProgress(curYear);
  const hydro = evalHydro(curYear);
  currentWaterNgf = hydro.ngf;
  currentWaterY = (currentWaterNgf - REF_NGF) * EXAG;

  const stormFactor = !isDiveMode ? Math.exp(-Math.pow((curYear - 515) / 85, 2)) : 0;

  terrainU.uWaterNgf.value = currentWaterNgf;
  terrainU.uModernMix.value = smooth(1500, 1980, curYear);
  waterU.uWaterNgf.value = currentWaterNgf;
  waterU.uWaterY.value = currentWaterY;
  waterU.uStorm.value = stormFactor;
  rainSys.mat.opacity = stormFactor * 0.40;

  // Rivière Gourgue calée sur le talweg et coupée dynamiquement par uWaterNgf
  gourgueRiver.u.uWaterNgf.value = currentWaterNgf;
  gourgueRiver.mesh.visible = currentWaterNgf < 18.6;

  // Cordon dunaire à l'ouest (−1350 -> +560)
  const duneProg = smooth(-1350, 560, curYear);
  coastalDunes.update(duneProg, performance.now() * 0.001);
  if (dunePinObj) {
    dunePinObj.pos.y = -32 + duneProg * 54 + 14;
    dunePinObj.stEl.textContent = duneProg < 0.2 ? 'Ouvert' : duneProg < 0.85 ? 'Freine la rivière' : 'Exutoire fermé';
  }

  if (Math.abs(currentWaterNgf - lastPineNgf) > 0.10) {
    lastPineNgf = currentWaterNgf;
    scene.userData.updatePines?.(currentWaterNgf);
  }

  // Bourg médiéval (+460 -> 1930) puis Sanguinet contemporain (1780 -> 2026) autour du Musée du Lac
  const medProg = smooth(460, 620, curYear) * (1 - smooth(1800, 1930, curYear));
  sanguinetMedievalGroup.visible = medProg > 0.01;
  if (sanguinetMedievalGroup.visible) {
    sanguinetMedievalGroup.position.y = -(1 - smooth(460, 620, curYear)) * 12;
  }

  const modernProg = smooth(1780, 1980, curYear);
  sanguinetModernGroup.visible = modernProg > 0.01;
  if (sanguinetModernGroup.visible) {
    sanguinetModernGroup.position.y = -(1 - modernProg) * 16;
    loadModernSanguinetDecor();
  }

  const siteStates = {};
  let activeCount = 0, sunkCount = 0;
  const keepRestit = restitMode === 'domaine' || restitMode === 'strict';
  for (const s of SITES_CHRONO) {
    const built = smooth(s.founded - 80, s.founded + 60, curYear);
    const submergence = smooth(0.05, 0.55, currentWaterNgf - s.groundNgf);
    archeo.setSiteLifecycle(s.id, { built, submergence, keepRestitUnderwater: keepRestit });

    const st = getSiteState(s, curYear, currentWaterNgf);
    siteStates[s.id] = st.code;
    if (st.code === 'active' || st.code === 'threat') activeCount++;
    if (st.code === 'submerged') sunkCount++;

    const vis = siteVisuals.get(s.id);
    if (vis) {
      vis.focusMat.opacity = s.id === selectedSiteId && !isDiveMode ? 0.34 : 0.0;
      const aliveFire = !isDiveMode && (st.code === 'active' || st.code === 'threat');
      vis.smokeOn = aliveFire;
      vis.fire.visible = aliveFire;
      vis.fireLight.intensity = aliveFire ? (st.code === 'threat' ? 28 : 22) : 0;
    }
  }

  const pose = sampleCinematicPose(narrativeU);
  updateAtmosphere(pose.se, pose.sa, stormFactor, isDiveMode);
  terrainU.uFogDensity.value = scene.fog.density;
  waterU.uFogDensity.value = scene.fog.density;
  soundscape.update(curYear, isDiveMode, stormFactor);

  if (forceUi || Math.abs(curYear - lastUiYear) >= 1.8) {
    lastUiYear = curYear;
    $('year-slider').value = String(Math.round(curYear));
    $('year-display').textContent = formatYear(curYear);
    $('ngf-display').textContent = `${currentWaterNgf.toFixed(2).replace('.', ',')} m NGF`;
    const diff = currentWaterNgf - REF_NGF;
    $('ngf-delta').textContent = Math.abs(diff) < 0.08 ? 'Niveau actuel (2026)' : `−${Math.abs(diff).toFixed(1).replace('.', ',')} m vs 2026`;
    $('dl-ngf-mini').textContent = `${currentWaterNgf.toFixed(1).replace('.', ',')} m`;
    $('kpi-area').textContent = `${Math.round(hydro.area).toLocaleString('fr-FR')} ha`;
    $('kpi-sunk').textContent = `${sunkCount} / 5 noyés`;
    $('water-tube-fill').style.width = `${THREE.MathUtils.clamp(((currentWaterNgf - 6.0) / (REF_NGF - 6.0)) * 100, 6, 100).toFixed(1)}%`;

    const epIdx = getActiveEpochIdx(curYear);
    const ep = EPOCHS[epIdx];
    $('kicker-era').textContent = ep.era;
    $('epoch-name').textContent = ep.label;
    if ($('db-step')) $('db-step').textContent = `Étape ${epIdx + 1} / ${EPOCHS.length}`;
    if ($('db-cause')) $('db-cause').textContent = ep.cause;
    if ($('btn-prev-ep')) $('btn-prev-ep').disabled = epIdx === 0;
    if ($('btn-next-ep')) $('btn-next-ep').disabled = epIdx === EPOCHS.length - 1;
    $('story-era').textContent = `${ep.era} · ${formatYear(curYear)}`;
    $('story-headline').textContent = ep.headline;
    $('story-text').textContent = ep.story;
    $('active-count').textContent = activeCount > 0 ? `${activeCount} habité${activeCount > 1 ? 's' : ''}` : '5 sites immergés';
    epochBtns.forEach((b, i) => b.classList.toggle('active', i === epIdx));

    if (epIdx !== lastEpochIdx || forceUi) {
      lastEpochIdx = epIdx;
      const ban = $('doc-banner');
      ban.classList.toggle('alert', Boolean(ep.alert));
      $('db-title').textContent = ep.headline;
      $('db-sub').textContent = ep.docSub;
      const art = artifactById.get(ep.artifactId);
      const actBtn = $('db-action');
      if (ep.year === 2026) {
        actBtn.textContent = 'Plonger sur Losa';
        actBtn.onclick = () => enterDiveMode('losa');
      } else if (art) {
        actBtn.textContent = `${art.short} 3D`;
        actBtn.onclick = () => { stopPlay(); openShowcase(art.id); };
      }
    }

    for (const s of SITES_CHRONO) {
      const st = getSiteState(s, curYear, currentWaterNgf);
      const card = siteCards.get(s.id);
      if (card) {
        const badge = card.querySelector('[data-badge]');
        badge.className = `sc-badge st-${st.code}`;
        badge.textContent = st.label;
      }
      const piItem = pinBySiteId.get(s.id);
      if (piItem) {
        piItem.el.className = `pin st-${st.code}`;
        piItem.stEl.textContent = st.code === 'submerged' ? `−${st.subDepth.toFixed(1).replace('.', ',')} m` : st.code === 'active' ? 'Habité' : st.code === 'threat' ? 'Menacé' : '';
      }
    }
    renderStratSvg(currentWaterNgf, siteStates);
  }
}

function jumpToYear(y, forceUi = true) { applyYear(y, forceUi, true); }

function goToEpochIdx(idx) {
  const i = THREE.MathUtils.clamp(idx, 0, EPOCHS.length - 1);
  const ep = EPOCHS[i];
  selectedSiteId = ep.siteId;
  exitDiveMode();
  stopPlay();
  jumpToYear(ep.year, true);
  const { p, t } = evalEpochCam(ep);
  flyCamera(p, t, 950);
}

// ---------- Lecture & Contrôles
const btnPlay = $('btn-play');
function startPlay() {
  exitDiveMode();
  if (narrativeU >= EPOCHS.length - 1.05 || curYear >= 2020) {
    narrativeU = 0;
    jumpToYear(EPOCHS[0].year, true);
  }
  playHoldTimer = 0.85;
  isPlaying = true;
  camFollow = true;
  $('btn-camfollow').classList.add('active');
  btnPlay.classList.add('playing');
  btnPlay.textContent = 'Pause';
}
function stopPlay() {
  isPlaying = false;
  btnPlay.classList.remove('playing');
  btnPlay.textContent = 'Lancer le récit';
}

btnPlay.onclick = () => (isPlaying ? stopPlay() : startPlay());
if ($('btn-prev-ep')) $('btn-prev-ep').onclick = () => goToEpochIdx(getActiveEpochIdx(curYear) - 1);
if ($('btn-next-ep')) $('btn-next-ep').onclick = () => goToEpochIdx(getActiveEpochIdx(curYear) + 1);
$('btn-speed').onclick = () => { playSpeed = playSpeed === 1 ? 2 : playSpeed === 2 ? 0.5 : 1; $('btn-speed').textContent = `×${playSpeed}`; };
$('btn-camfollow').onclick = () => { camFollow = !camFollow; $('btn-camfollow').classList.toggle('active', camFollow); };
$('year-slider').addEventListener('input', e => { exitDiveMode(); stopPlay(); jumpToYear(Number(e.target.value), true); });
$('btn-overview').onclick = () => { exitDiveMode(); stopPlay(); flyCamera([2980, 1080, 1420], [3420, -14, -900], 1050); showToast('Panorama de la vallée de la Gourgue'); };
$('btn-xray').onclick = () => { xrayOn = !xrayOn; $('btn-xray').classList.toggle('active', xrayOn); showToast(xrayOn ? 'Eau cristalline activée' : 'Eau naturelle'); };
$('btn-audio').onclick = () => {
  const on = soundscape.toggle();
  $('btn-audio').textContent = on ? 'Son actif' : 'Son';
  $('btn-audio').classList.toggle('active', on);
  if (on) showToast('Ambiance sonore activée');
};
$('btn-panel').onclick = () => {
  const c = $('history-panel').classList.toggle('collapsed');
  $('btn-panel').classList.toggle('active', !c);
  if (!c) { $('depth-legend')?.classList.add('collapsed'); $('btn-cutaway')?.classList.remove('active'); }
};
if ($('btn-cutaway')) {
  $('btn-cutaway').onclick = () => {
    const c = $('depth-legend').classList.toggle('collapsed');
    $('btn-cutaway').classList.toggle('active', !c);
    if (!c) { $('history-panel')?.classList.add('collapsed'); $('btn-panel')?.classList.remove('active'); }
  };
}

document.querySelectorAll('[data-restit]').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('[data-restit]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    restitMode = btn.dataset.restit;
    archeo.setRestitutionMode(restitMode === 'auto' ? 'domaine' : restitMode);
    applyYear(curYear, true, false);
  };
});

// Vitrine 3D chargée dynamiquement à la demande
let showcaseInstance = null;
let showcasePromise = null;
function preloadShowcase() {
  if (!showcasePromise) {
    showcasePromise = import('./museeVitrine3D.js').then(({ createMuseumShowcase }) => {
      showcaseInstance = createMuseumShowcase({
        onVisitSite: art => {
          exitDiveMode(); stopPlay();
          jumpToYear(art.year, true);
          selectSite(art.siteId, true);
          showToast(`${art.short} · ${formatYear(art.year)}`);
        },
      });
      return showcaseInstance;
    });
  }
  return showcasePromise;
}
function openShowcase(idOrSite) {
  if (showcaseInstance) { showcaseInstance.open(idOrSite); return; }
  preloadShowcase().then(sc => sc.open(idOrSite));
}
const isShowcaseOpen = () => Boolean(showcaseInstance?.isOpen?.());

const btnVitrine = $('btn-vitrine');
btnVitrine.addEventListener('pointerenter', preloadShowcase, { once: true, passive: true });
btnVitrine.addEventListener('focus', preloadShowcase, { once: true });
btnVitrine.onclick = () => { stopPlay(); openShowcase(selectedSiteId || 'pirogue'); };

window.addEventListener('keydown', e => {
  if (e.code === 'Space' && e.target.tagName !== 'INPUT' && !isShowcaseOpen()) {
    e.preventDefault(); isPlaying ? stopPlay() : startPlay();
  }
});

// ---------- Sélection 3D directe sur la scène via couche Raycaster dédiée
const LAYER_PICK = 1;
const pickTargets = [];
const pickHitMat = new THREE.MeshBasicMaterial({ visible: false });
const pickSphereGeo = new THREE.SphereGeometry(42, 10, 8);
for (const s of SITES_CHRONO) {
  const hit = new THREE.Mesh(pickSphereGeo, pickHitMat);
  hit.position.set(s.x, s.groundY + 12, s.z);
  hit.layers.enable(LAYER_PICK);
  hit.userData = { pickKind: 'site', siteId: s.id };
  hit.updateMatrix(); hit.matrixAutoUpdate = false;
  scene.add(hit); pickTargets.push(hit);
}
{
  const mHit = new THREE.Mesh(new THREE.BoxGeometry(24, 18, 24), pickHitMat);
  mHit.position.set(MUSEE_LAC_POS.x, evalTerrainY(MUSEE_LAC_POS.x, MUSEE_LAC_POS.z) + 8, MUSEE_LAC_POS.z);
  mHit.layers.enable(LAYER_PICK);
  mHit.userData = { pickKind: 'musee' };
  mHit.updateMatrix(); mHit.matrixAutoUpdate = false;
  scene.add(mHit); pickTargets.push(mHit);
}

const raycaster = new THREE.Raycaster();
raycaster.layers.set(LAYER_PICK);
const ptrNdc = new THREE.Vector2();
let ptrDownXY = null;
renderer.domElement.addEventListener('pointerdown', e => { ptrDownXY = [e.clientX, e.clientY]; }, { passive: true });
renderer.domElement.addEventListener('pointermove', e => {
  if (isShowcaseOpen()) return;
  ptrNdc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ptrNdc, cam);
  renderer.domElement.style.cursor = raycaster.intersectObjects(pickTargets, false).length ? 'pointer' : '';
}, { passive: true });
renderer.domElement.addEventListener('pointerup', e => {
  if (!ptrDownXY || isShowcaseOpen()) return;
  const dist = Math.hypot(e.clientX - ptrDownXY[0], e.clientY - ptrDownXY[1]);
  ptrDownXY = null;
  if (dist > 6) return;
  ptrNdc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ptrNdc, cam);
  const hits = raycaster.intersectObjects(pickTargets, false);
  if (!hits.length) return;
  const info = hits[0].object.userData;
  if (info.pickKind === 'musee' && curYear >= 460 && !isDiveMode) {
    stopPlay(); openShowcase(selectedSiteId || 'pirogue');
  } else if (info.pickKind === 'site') {
    if (isDiveMode) enterDiveMode(info.siteId);
    else selectSite(info.siteId, true);
  }
}, { passive: true });

// ---------- Boucle d'animation via THREE.Timer
const timer = new THREE.Timer();
timer.connect(document);
const projV = new THREE.Vector3();

function animate(now) {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.08);
  const sec = timer.getElapsed();

  xrayVal += ((xrayOn ? 1 : 0) - xrayVal) * Math.min(1, dt * 6);
  terrainU.uXray.value = xrayVal;
  waterU.uXray.value = xrayVal;
  terrainU.uTime.value = sec;
  waterU.uTime.value = sec;
  gourgueRiver.u.uTime.value = sec;
  coastalDunes.update(smooth(-1350, 560, curYear), sec);

  // Avance narrative pondérée : ~7,2 s par chapitre (total ~43 s à ×1)
  if (isPlaying) {
    if (playHoldTimer > 0) {
      playHoldTimer -= dt;
    } else {
      const nextU = narrativeU + (playSpeed / ACT_SECONDS) * dt;
      if (nextU >= EPOCHS.length - 1) {
        narrativeU = EPOCHS.length - 1;
        applyYear(2026, true, false);
        stopPlay();
        showToast('Arrivée en 2026 · Explorez la Vitrine 3D ou plongez avec le CRESS');
      } else {
        narrativeU = nextU;
        applyYear(progressToYear(narrativeU), false, false);
        if (camFollow && !flight) {
          const pose = sampleCinematicPose(narrativeU);
          cam.position.lerp(pose.p, Math.min(1, dt * 2.8));
          ctl.target.lerp(pose.t, Math.min(1, dt * 3.2));
        }
      }
    }
  }

  if (flight) {
    const u = Math.min(1, (now - flight.t0) / flight.dur);
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    cam.position.lerpVectors(flight.fromP, flight.toP, e);
    ctl.target.lerpVectors(flight.fromT, flight.toT, e);
    if (u >= 1) flight = null;
  }

  ctl.update();

  if (rainSys.mat.opacity > 0.01) {
    rainSys.lines.position.set(cam.position.x, cam.position.y - 60 - ((sec * 165) % 80), cam.position.z);
  }

  if (isDiveMode) {
    diveLight.position.copy(cam.position);
    diveTarget.position.copy(ctl.target);
    diveFX.grp.position.copy(ctl.target);
    const bp = diveFX.bPos;
    for (let i = 0; i < diveFX.bCount; i++) {
      bp[i * 3 + 1] += dt * (5.5 + (i % 5) * 1.4);
      if (bp[i * 3 + 1] > 32) bp[i * 3 + 1] = -32;
    }
    diveFX.bubbles.geometry.attributes.position.needsUpdate = true;
  }

  // Petits foyers animés + fumée légère sur les seuls sites habités
  let anySmoke = false;
  for (const s of SITES_CHRONO) {
    const vis = siteVisuals.get(s.id);
    if (!vis) continue;
    if (vis.fire.visible) {
      const flk = 0.85 + Math.sin(sec * 13 + s.x) * 0.18 + Math.cos(sec * 21) * 0.08;
      vis.fire.scale.set(0.92, flk, 0.92);
      vis.fireLight.intensity = 22 * flk;
    }
    if (vis.smokeOn) anySmoke = true;
  }
  smokePoints.visible = anySmoke && !isDiveMode;
  sparkPoints.visible = anySmoke && !isDiveMode;
  if (smokePoints.visible) {
    for (const p of smokeMeta) {
      const vis = siteVisuals.get(p.s.id);
      const i3 = p.idx * 3;
      if (!vis?.smokeOn) { smokePosArr[i3 + 1] = -9999; continue; }
      const t = (sec * 0.22 + p.phase) % 1;
      smokePosArr[i3]     = p.s.x + p.ox + Math.sin(sec * 1.2 + p.phase * 6) * 3.5 + t * 12;
      smokePosArr[i3 + 1] = p.s.groundY + 3.5 + t * 32;
      smokePosArr[i3 + 2] = p.s.z + p.oz + Math.cos(sec * 0.8 + p.phase * 5) * 2.5;
    }
    smokeGeo.attributes.position.needsUpdate = true;
    for (const p of sparkMeta) {
      const vis = siteVisuals.get(p.s.id);
      const i3 = p.idx * 3;
      if (!vis?.smokeOn) { sparkPosArr[i3 + 1] = -9999; continue; }
      const t = (sec * 0.55 + p.phase) % 1;
      sparkPosArr[i3]     = p.s.x + p.ox + Math.sin(sec * 2.2 + p.phase * 6) * 2.2 + t * 6;
      sparkPosArr[i3 + 1] = p.s.groundY + 2.5 + t * 18;
      sparkPosArr[i3 + 2] = p.s.z + p.oz + Math.cos(sec * 1.7 + p.phase * 5) * 2.0;
    }
    sparkGeo.attributes.position.needsUpdate = true;
  }

  // Pirogues monoxyles contrôlant la profondeur d'eau réelle sous leur coque
  for (const pt of pirogueFleet) {
    let vis = curYear >= pt.minY && curYear <= pt.maxY;
    if (vis) {
      const a = sec * pt.sp + pt.ph;
      const px = pt.cx + Math.cos(a) * pt.rx;
      const pz = pt.cz + Math.sin(a) * pt.rz;
      const wDepth = currentWaterNgf - evalGroundNgf(px, pz);
      if (wDepth < 0.75) {
        vis = false;
      } else {
        pt.g.position.set(px, currentWaterY + 0.32 + Math.sin(sec * 2.4 + pt.ph) * 0.14, pz);
        pt.g.rotation.y = Math.atan2(-Math.sin(a) * pt.rx, Math.cos(a) * pt.rz) + Math.PI / 2;
      }
    }
    pt.g.visible = vis;
  }
  for (const sp of sailFleet) {
    sp.g.visible = curYear >= 1880;
    if (sp.g.visible) {
      const a = sec * sp.sp + sp.ph;
      sp.g.position.set(sp.cx + Math.cos(a) * sp.rx, currentWaterY + 0.5 + Math.sin(sec * 2 + sp.ph) * 0.18, sp.cz + Math.sin(a) * sp.rz);
      sp.g.rotation.y = Math.atan2(-Math.sin(a) * sp.rx, Math.cos(a) * sp.rz);
    }
  }
  for (const b of birds) {
    b.g.visible = !isDiveMode;
    if (b.g.visible) {
      const a = sec * b.sp + b.ph;
      b.g.position.set(b.cx + Math.cos(a) * b.r, b.y + Math.sin(sec * 1.4 + b.ph) * 6, b.cz + Math.sin(a) * b.r * 0.72);
      b.g.rotation.y = -a;
      const flap = Math.sin(sec * 6.8 + b.ph * 3) * 0.48;
      b.lw.rotation.z = flap; b.rw.rotation.z = -flap;
    }
  }

  // Projection GPU des pastilles 3D
  cam.updateMatrixWorld();
  for (const item of pinItems) {
    let vis = true;
    if (item.isMusee) vis = curYear >= 1780 && !isDiveMode;
    else if (item.isMairie) vis = curYear >= 1880 && !isDiveMode;
    else if (item.kind === 'dune') vis = curYear >= -1800 && curYear <= 900 && !isDiveMode;
    let sx = 0, sy = 0;
    if (vis) {
      projV.copy(item.pos).project(cam);
      vis = projV.z < 1 && Math.abs(projV.x) <= 1.04 && Math.abs(projV.y) <= 1.04;
      if (vis) {
        sx = (projV.x * 0.5 + 0.5) * innerWidth;
        sy = (-projV.y * 0.5 + 0.5) * innerHeight;
      }
    }
    if (vis !== item.shown) {
      item.el.style.display = vis ? '' : 'none';
      item.shown = vis;
    }
    if (vis) {
      const tr = `${sx.toFixed(1)}px ${sy.toFixed(1)}px`;
      if (tr !== item.tr) { item.el.style.translate = tr; item.tr = tr; }
    }
  }

  renderer.render(scene, cam);
  window.__perfStats = {
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    programs: renderer.info.programs?.length || 0,
  };
}

window.addEventListener('resize', () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// Position initiale sur l'Acte 1 (Matocq · vallée ouverte, au sec) + préchargement non-bloquant du décor Sanguinet
const initPose = evalEpochCam(EPOCHS[0]);
cam.position.set(...initPose.p);
ctl.target.set(...initPose.t);
ctl.update();
applyYear(-1800, true);
setLoad(92, 'Précompilation des shaders GPU…');
await renderer.compileAsync(scene, cam);
setLoad(100, 'Prêt !');
setTimeout(() => { $('loader')?.classList.add('done'); }, 220);
setTimeout(() => { if (!isPageDisposed) loadModernSanguinetDecor(); }, 180);
renderer.setAnimationLoop(animate);

window.addEventListener('pagehide', () => {
  isPageDisposed = true;
  renderer.setAnimationLoop(null);
  ctl.dispose();
  timer.dispose();
  showcaseInstance?.dispose?.();
  archeo.dispose?.();
  if (modernDecorRefs) {
    modernDecorRefs.ignBldgs?.dispose?.();
    modernDecorRefs.roads?.dispose?.();
    modernDecorRefs.sangCenter?.dispose?.();
    modernDecorRefs.cafe?.dispose?.();
    modernDecorRefs.placeMairie?.dispose?.();
    modernDecorRefs.museeBuilding?.dispose?.();
    modernDecorRefs = null;
  }
  terrainGeo.dispose(); terrainMat.dispose();
  waterGeo.dispose(); waterMat.dispose();
  gourgueRiver.mesh.geometry.dispose(); gourgueRiver.mesh.material.dispose();
  coastalDunes.duneGeo.dispose(); coastalDunes.duneMat.dispose();
  coastalDunes.sandGeo.dispose(); coastalDunes.sandMat.dispose();
  rainSys.geo.dispose(); rainSys.mat.dispose();
  diveFX.bGeo.dispose(); diveFX.bubbleTex.dispose(); diveFX.sharedRayGeo.dispose(); diveFX.rayMat.dispose();
  smokeGeo.dispose(); sparkGeo.dispose(); smokeTex.dispose();
  sharedEmberGeo.dispose(); sharedFocusRingGeo.dispose(); pickSphereGeo.dispose(); pickHitMat.dispose();
  envRT?.dispose();
  orthoWideTex.dispose();
  orthoSangTex.dispose();
  renderer.dispose();
});
