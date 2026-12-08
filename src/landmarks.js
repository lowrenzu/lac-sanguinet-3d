// Monuments texturés (église Saint-Sauveur, poste de secours de Caton).
// Les GLB sont produits par tools/build_eglise_saint_sauveur.py et tools/build_poste_secours_caton.py :
// un mesh par classe de matériau (stone, roof, woodh, paint, glass, metal, ground, floor, misc), UV en mètres,
// teinte par sommet. Les textures sont générées ici (canvas, sans aucun fichier image) et se multiplient à la teinte.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { getSharedKTX2Loader } from './ktx2Loader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { applyPoliigonNormalRough } from './pbrTextures.js';

THREE.Cache.enabled = true;

export const loadingTelemetry = {
  active: 0,
  loaded: 0,
  total: 0,
  errors: 0,
  lastUrl: '',
};
globalThis.__loadingTelemetry = loadingTelemetry;

let sharedLoadingManager = null;
export const getSharedLoadingManager = () => {
  if (!sharedLoadingManager) {
    sharedLoadingManager = new THREE.LoadingManager(
      () => { loadingTelemetry.active = 0; },
      (url, itemsLoaded, itemsTotal) => {
        loadingTelemetry.loaded = itemsLoaded;
        loadingTelemetry.total = itemsTotal;
        loadingTelemetry.lastUrl = url;
      },
      url => {
        loadingTelemetry.errors++;
        loadingTelemetry.lastUrl = url;
      }
    );
    sharedLoadingManager.onStart = (url, itemsLoaded, itemsTotal) => {
      loadingTelemetry.active++;
      loadingTelemetry.loaded = itemsLoaded;
      loadingTelemetry.total = itemsTotal;
      loadingTelemetry.lastUrl = url;
    };
  }
  return sharedLoadingManager;
};

let sharedDraco = null;
export const getSharedDracoLoader = () => {
  if (!sharedDraco) {
    sharedDraco = new DRACOLoader(getSharedLoadingManager());
    sharedDraco.setDecoderPath('/draco/');
  }
  return sharedDraco;
};

let meshoptPromise = null;
export const loadMeshoptDecoder = () =>
  (meshoptPromise ??= import('three/addons/libs/meshopt_decoder.module.js').then(m => m.MeshoptDecoder));

function bufferUsesMeshopt(data) {
  if (typeof data === 'string') return data.includes('EXT_meshopt_compression');
  if (!(data instanceof ArrayBuffer) || data.byteLength < 20) return false;
  const view = new DataView(data);
  if (view.getUint32(0, true) !== 0x46546c67) return false;
  const jlen = view.getUint32(12, true);
  if (20 + jlen > data.byteLength) return false;
  const jsonText = new TextDecoder().decode(new Uint8Array(data, 20, jlen));
  return jsonText.includes('EXT_meshopt_compression');
}

export function attachMeshoptOnDemand(loader) {
  const origParse = loader.parse.bind(loader);
  loader.parse = (data, path, onLoad, onError) => {
    if (!loader.meshoptDecoder && bufferUsesMeshopt(data)) {
      loadMeshoptDecoder()
        .then(decoder => {
          loader.setMeshoptDecoder(decoder);
          origParse(data, path, onLoad, onError);
        })
        .catch(err => onError?.(err));
      return;
    }
    origParse(data, path, onLoad, onError);
  };
  return loader;
}

export const createSharedGltfLoader = () => {
  const loader = new GLTFLoader(getSharedLoadingManager()).setDRACOLoader(getSharedDracoLoader());
  const ktx2 = getSharedKTX2Loader();
  if (ktx2) loader.setKTX2Loader(ktx2);
  return attachMeshoptOnDemand(loader);
};

export const LANDMARK_MODELS = ['eglise_saint_sauveur', 'poste_secours_caton', 'mairie_sanguinet'];
// Niveaux de détail : [suffixe du fichier, distance caméra (m) à partir de laquelle il remplace le niveau précédent]
export const LANDMARK_LODS = {
  eglise_saint_sauveur: [['_lod1', 180], ['_lod2', 550]],
  mairie_sanguinet: [['_lod1', 170], ['_lod2', 520]],
  poste_secours_caton: [['_lod1', 160], ['_lod2', 480]],
};
const LOD_HYSTERESIS = 0.06;                     // évite le va-et-vient autour d'une distance de bascule

export const mulberry = seed => () => {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const newCanvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
export const grey = v => { const g = Math.max(0, Math.min(255, Math.round(v))); return `rgb(${g},${g},${g})`; };

// bruit fin tuilable appliqué à un canvas (pixel par pixel)
export const addNoise = (cv, amount, seed) => {
  const ctx = cv.getContext('2d');
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  const rnd = mulberry(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * amount;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
};

// taches douces qui se recollent aux bords (tuilage)
export const blotches = (cv, count, rMin, rMax, dark, alpha, seed) => {
  const ctx = cv.getContext('2d');
  const rnd = mulberry(seed), n = cv.width;
  for (let k = 0; k < count; k++) {
    const x = rnd() * n, y = rnd() * n, r = rMin + rnd() * (rMax - rMin);
    for (const dx of [-n, 0, n]) {
      for (const dy of [-n, 0, n]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        const c = dark ? '0,0,0' : '255,255,255';
        g.addColorStop(0, `rgba(${c},${alpha})`);
        g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
    }
  }
};

// ---- pierre de taille : 5 assises de 0,40 m, joints de mortier ciselés lumineux (période 2 m)
export const stoneMaps = () => {
  const N = 1024, col = newCanvas(N), hgt = newCanvas(N);
  const c = col.getContext('2d'), h = hgt.getContext('2d');
  c.fillStyle = 'rgb(196,190,178)'; c.fillRect(0, 0, N, N);
  h.fillStyle = grey(64); h.fillRect(0, 0, N, N);
  const rnd = mulberry(1853), courses = 5, ch = N / courses;
  for (let r = 0; r < courses; r++) {
    const y0 = r * ch, blocks = 3 + (rnd() < 0.5 ? 1 : 0);
    const widths = Array.from({ length: blocks }, () => 0.7 + rnd() * 0.6);
    const sum = widths.reduce((a, b) => a + b, 0);
    let x = rnd() * N;
    for (const w of widths) {
      const bw = (w / sum) * N, tone = 232 + rnd() * 22;
      const warm = Math.round((rnd() - 0.4) * 8);
      const rC = Math.min(255, Math.max(0, Math.round(tone + warm)));
      const gC = Math.min(255, Math.max(0, Math.round(tone + warm * 0.4)));
      const bC = Math.min(255, Math.max(0, Math.round(tone - warm * 0.6)));
      for (const off of [-N, 0, N]) {
        const bx = x + off + 3, by = y0 + 3, bww = bw - 6, bhh = ch - 6;
        c.fillStyle = `rgb(${rC},${gC},${bC})`;
        c.fillRect(bx, by, bww, bhh);
        // Chanfrein subtil haut clair / bas ombré pour sculpter les joints de pierre sans assombrir
        c.fillStyle = 'rgba(255,253,246,0.22)';
        c.fillRect(bx, by, bww, 3);
        c.fillStyle = 'rgba(65,58,46,0.12)';
        c.fillRect(bx, by + bhh - 2, bww, 2);
        h.fillStyle = grey(196 + rnd() * 30);
        h.fillRect(bx, by, bww, bhh);
      }
      x += bw;
    }
  }
  blotches(col, 32, 42, 130, true, 0.032, 11);
  blotches(col, 24, 36, 115, false, 0.055, 12);
  addNoise(col, 14, 3); addNoise(hgt, 24, 4);
  return { col, hgt, period: 2.0, bump: 1.4 };
};

// ---- enduit à la chaux : grain fin lumineux des Landes, nuances chaudes subtiles (période 2 m)
const plasterMaps = () => {
  const N = 512, col = newCanvas(N), hgt = newCanvas(N);
  const c = col.getContext('2d');
  c.fillStyle = 'rgb(245,240,230)'; c.fillRect(0, 0, N, N);
  const rnd = mulberry(404);
  for (let k = 0; k < 28; k++) {
    const x = rnd() * N, w = 4 + rnd() * 14, y = rnd() * N, l = 24 + rnd() * 70;
    c.fillStyle = `rgba(165,148,122,${0.012 + rnd() * 0.015})`; c.fillRect(x, y, w, l);
  }
  blotches(col, 16, 36, 95, true, 0.020, 14);
  blotches(col, 14, 34, 88, false, 0.028, 15);
  addNoise(col, 10, 16);
  hgt.getContext('2d').drawImage(col, 0, 0);
  return { col, hgt, period: 2.0, bump: 0.3 };
};

// ---- toiture : terre cuite ensoleillée, patine douce et traces d'eau subtiles (période 1 m)
const roofMaps = () => {
  const N = 512, col = newCanvas(N), hgt = newCanvas(N);
  const c = col.getContext('2d'), h = hgt.getContext('2d');
  c.fillStyle = 'rgb(248,242,235)'; c.fillRect(0, 0, N, N);
  h.fillStyle = grey(150); h.fillRect(0, 0, N, N);
  const rnd = mulberry(77);
  for (let k = 0; k < 100; k++) {
    const x = rnd() * N, w = 2 + rnd() * 6, y = rnd() * N, l = 45 + rnd() * 180;
    c.fillStyle = `rgba(92,58,36,${0.025 + rnd() * 0.045})`;
    c.fillRect(x, y, w, l);
  }
  for (let k = 0; k < 18; k++) {
    const x = rnd() * N, y = rnd() * N, r = 14 + rnd() * 36;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(96,102,68,0.08)');
    g.addColorStop(1, 'rgba(96,102,68,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  blotches(col, 32, 18, 66, true, 0.055, 5);
  blotches(col, 26, 16, 56, false, 0.09, 6);
  addNoise(col, 18, 9);
  h.drawImage(col, 0, 0);
  return { col, hgt, period: 1.0, bump: 0.80 };
};

// ---- vitraux néo-romans : résille de plombs en losanges + verres cathédrale lumineux (période 0,72 m)
const stainedGlassMaps = () => {
  const N = 512, col = newCanvas(N), hgt = newCanvas(N), rgh = newCanvas(N);
  const c = col.getContext('2d'), h = hgt.getContext('2d'), r = rgh.getContext('2d');
  c.fillStyle = '#294866'; c.fillRect(0, 0, N, N);
  h.fillStyle = grey(75); h.fillRect(0, 0, N, N);
  r.fillStyle = grey(22); r.fillRect(0, 0, N, N);
  const rnd = mulberry(185307);
  const cells = 4, step = N / cells;
  const panes = [
    '#274562', '#305475', '#223d57', '#355873',
    '#395368', '#2c4c6a', '#425560', '#314b68',
  ];
  // Losanges de verre soufflé avec nuances subtiles
  for (let iy = -1; iy <= cells; iy++) {
    for (let ix = -1; ix <= cells; ix++) {
      const cx = (ix + 0.5) * step, cy = (iy + 0.5) * step;
      for (const [ox, oy] of [[0, 0], [step * 0.5, step * 0.5]]) {
        const px = cx + ox, py = cy + oy;
        const fill = panes[Math.floor(rnd() * panes.length)];
        c.fillStyle = fill;
        c.beginPath();
        c.moveTo(px, py - step * 0.5);
        c.lineTo(px + step * 0.5, py);
        c.lineTo(px, py + step * 0.5);
        c.lineTo(px - step * 0.5, py);
        c.closePath();
        c.fill();
      }
    }
  }
  addNoise(col, 14, 18531);
  // Réseau de plombs (diagonales + barlotières horizontales)
  const drawLeads = (ctx, style, lw) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = lw;
    for (let i = -cells; i <= cells * 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step + N, N); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step - N, N); ctx.stroke();
    }
    ctx.lineWidth = lw * 1.35;
    for (let j = 0; j <= cells; j++) {
      const y = j * step;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(N, y); ctx.stroke();
    }
  };
  drawLeads(c, '#0b1017', 6);
  drawLeads(h, grey(235), 6);   // plombs en relief
  drawLeads(r, grey(195), 7);   // plombs mats (~0.76)
  return { col, hgt, rgh, period: 0.72 };
};

// ---- bois : fil le long de U, nœuds, fentes (période 1 m)
export const woodMaps = (contrast, seed) => {
  const N = 512, col = newCanvas(N), hgt = newCanvas(N);
  const c = col.getContext('2d'), h = hgt.getContext('2d');
  const rnd = mulberry(seed);
  for (let y = 0; y < N; y++) {
    const base = 205 + (rnd() - 0.5) * 70 * contrast + Math.sin(y * 0.11) * 14 * contrast;
    c.fillStyle = grey(base); c.fillRect(0, y, N, 1);
    h.fillStyle = grey(110 + (base - 205) * 1.2); h.fillRect(0, y, N, 1);
  }
  for (let k = 0; k < 40; k++) {                       // veines
    const y = rnd() * N, len = 80 + rnd() * 300, x = rnd() * N;
    c.fillStyle = `rgba(0,0,0,${0.10 * contrast})`; c.fillRect(x, y, len, 1 + rnd() * 2);
  }
  for (let k = 0; k < 4; k++) {                        // nœuds
    const x = rnd() * N, y = rnd() * N, r = 6 + rnd() * 10;
    for (const dx of [-N, 0, N]) {
      const g = c.createRadialGradient(x + dx, y, 0, x + dx, y, r * 2.4);
      g.addColorStop(0, `rgba(0,0,0,${0.5 * contrast})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x + dx - r * 3, y - r * 3, r * 6, r * 6);
    }
  }
  addNoise(col, 18, seed + 1); addNoise(hgt, 18, seed + 2);
  return { col, hgt, period: 1.0, bump: 0.9 };
};

// ---- dallage / béton : dalles de 0,5 m, joints, grain (période 2 m)
export const slabMaps = (cells, joint, seed) => {
  const N = 512, col = newCanvas(N), hgt = newCanvas(N), s = N / cells;
  const c = col.getContext('2d'), h = hgt.getContext('2d');
  const rnd = mulberry(seed);
  c.fillStyle = grey(110); c.fillRect(0, 0, N, N);
  h.fillStyle = grey(50); h.fillRect(0, 0, N, N);
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      c.fillStyle = grey(200 + rnd() * 40); c.fillRect(i * s + joint, j * s + joint, s - 2 * joint, s - 2 * joint);
      h.fillStyle = grey(180 + rnd() * 30); h.fillRect(i * s + joint, j * s + joint, s - 2 * joint, s - 2 * joint);
    }
  }
  blotches(col, 30, 20, 60, true, 0.08, seed + 3);
  addNoise(col, 30, seed + 4); addNoise(hgt, 24, seed + 5);
  return { col, hgt, period: 2.0, bump: 1.0 };
};

// classe de matériau -> { carte, propriétés }
const SPECS = {
  stone: { maps: stoneMaps, roughness: 0.92 },
  plaster: { maps: plasterMaps, roughness: 0.95 },
  roof: { maps: roofMaps, roughness: 0.82 },
  woodh: { maps: () => woodMaps(1.0, 31), roughness: 0.88 },
  paint: { maps: () => ({ ...woodMaps(0.35, 61), period: 0.6 }), roughness: 0.78 },
  ground: { maps: () => slabMaps(4, 3, 101), roughness: 0.95 },
  floor: { maps: () => slabMaps(8, 2, 131), roughness: 0.55 },
  glass: { roughness: 0.07, metalness: 0.28, envMapIntensity: 2.0, emissive: '#0a1a38' },
  lantern: { roughness: 0.22, metalness: 0.05, envMapIntensity: 1.4 },
  metal: { roughness: 0.44, metalness: 0.62, envMapIntensity: 1.25 },
  misc: { maps: () => ({ ...plasterMaps(), bump: 0.35 }), roughness: 0.88 },
};

export function prepareLandmarkGeometry(geo) {
  if (!geo) return geo;
  let g = geo;
  if (!g.attributes.uv) {
    const pos = g.attributes.position;
    if (!pos) return g;
    g = g.index ? g.toNonIndexed() : g.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
      if (ny >= nx && ny >= nz) {
        uv[i * 2] = x; uv[i * 2 + 1] = z;
      } else if (nx >= nz) {
        uv[i * 2] = z; uv[i * 2 + 1] = y;
      } else {
        uv[i * 2] = x; uv[i * 2 + 1] = y;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  try {
    return toCreasedNormals(g, Math.PI / 5);
  } catch {
    const fallback = g === geo ? g.clone() : g;
    if (!fallback.attributes.normal) fallback.computeVertexNormals();
    return fallback;
  }
}

export const toTexture = (cv, period, srgb, renderer) => {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / period, 1 / period);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

let materialCache = null;
export const landmarkMaterials = () => {
  if (materialCache) return materialCache;
  materialCache = {};
  for (const [cls, spec] of Object.entries(SPECS)) {
    if (cls === 'glass') {
      // Vitrage architectural clair réfléchissant (mairie, vitrines Grands Lacs, poste de secours)
      materialCache.glass = new THREE.MeshStandardMaterial({
        color: '#2c4c69',
        emissive: new THREE.Color('#132c45'),
        emissiveIntensity: 0.22,
        roughness: 0.06,
        metalness: 0.28,
        envMapIntensity: 2.35,
        side: THREE.DoubleSide,
      });
      materialCache.glass.userData.shared = true;
      // Vitraux néo-romans à réseau de plombs réservés à l'église Saint-Sauveur
      const sg = stainedGlassMaps();
      const sgMap = toTexture(sg.col, sg.period, true);
      const sgBump = toTexture(sg.hgt, sg.period, false);
      const sgRough = toTexture(sg.rgh, sg.period, false);
      sgMap.userData.shared = true;
      sgBump.userData.shared = true;
      sgRough.userData.shared = true;
      materialCache.stainedGlass = new THREE.MeshStandardMaterial({
        color: '#eef5fc',
        map: sgMap,
        bumpMap: sgBump,
        bumpScale: 0.50,
        roughnessMap: sgRough,
        roughness: 1.0,
        metalness: 0.22,
        emissive: new THREE.Color('#132c45'),
        emissiveIntensity: 0.24,
        envMapIntensity: 2.3,
        side: THREE.DoubleSide,
      });
      materialCache.stainedGlass.userData.shared = true;
      continue;
    }
    if (cls === 'lantern') {
      materialCache.lantern = new THREE.MeshStandardMaterial({
        color: '#ffe8b6',
        emissive: new THREE.Color('#ffbe58'),
        emissiveIntensity: 1.35,
        roughness: 0.20,
        metalness: 0.05,
        envMapIntensity: 1.5,
        side: THREE.DoubleSide,
      });
      materialCache.lantern.userData.shared = true;
      continue;
    }
    const p = {
      vertexColors: true,
      flatShading: false,
      side: THREE.DoubleSide,
      roughness: cls === 'paint' ? 0.52 : spec.roughness,
      metalness: cls === 'paint' ? 0.08 : (spec.metalness || 0),
    };
    if (cls === 'paint') p.color = new THREE.Color('#d8dee6');
    if (spec.envMapIntensity !== undefined) p.envMapIntensity = spec.envMapIntensity;
    if (spec.emissive) p.emissive = new THREE.Color(spec.emissive);
    if (spec.maps) {
      const m = spec.maps();
      p.map = toTexture(m.col, m.period, true);
      p.map.userData.shared = true;
      if (cls !== 'plaster' && cls !== 'misc' && cls !== 'stone') {
        p.bumpMap = toTexture(m.hgt, m.period, false);
        p.bumpMap.userData.shared = true;
        p.bumpScale = m.bump;
      }
    }
    materialCache[cls] = new THREE.MeshStandardMaterial(p);
    materialCache[cls].userData.shared = true;
  }
  applyPoliigonNormalRough(materialCache.plaster, 'stucco', { repeat: [1.35, 1.35], normalScale: 0.36, roughness: 0.88 });
  applyPoliigonNormalRough(materialCache.misc, 'stucco', { repeat: [1.35, 1.35], normalScale: 0.28, roughness: 0.88 });
  applyPoliigonNormalRough(materialCache.stone, 'stone', { repeat: [0.90, 0.90], normalScale: 0.66, roughness: 0.82 });
  applyPoliigonNormalRough(materialCache.roof, 'brick', { repeat: [1.35, 1.35], normalScale: 0.54, roughness: 0.74 });
  applyPoliigonNormalRough(materialCache.woodh, 'wood_shingle', { repeat: [1.20, 1.20], normalScale: 0.58, roughness: 0.82 });
  applyPoliigonNormalRough(materialCache.metal, 'zinc', { repeat: [1.50, 1.50], normalScale: 0.44, roughness: 0.40 });
  applyPoliigonNormalRough(materialCache.ground, 'gt:limestone_pavers', { repeat: [0.55, 0.55], normalScale: 0.50, roughness: 0.88 });
  return materialCache;
};

const loadGroup = async (loader, fetcher, file) => {
  await waitUnpaused();
  const buf = await fetcher(`/models/${file}.glb`).then(r => r.arrayBuffer());
  const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
  const mats = landmarkMaterials();
  const group = new THREE.Group();
  const isChurch = file.startsWith('eglise_saint_sauveur');
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const cls = o.name in mats ? o.name : 'misc';
    const mat = (cls === 'glass' && isChurch && mats.stainedGlass) ? mats.stainedGlass : mats[cls];
    const geom = prepareLandmarkGeometry(o.geometry);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = cls;
    mesh.castShadow = cls !== 'glass';
    mesh.receiveShadow = true;
    geom.computeBoundingSphere();
    group.add(mesh);
  });
  return group.children.length ? group : null;
};

// Plusieurs niveaux : THREE.LOD (mis à jour par le renderer). Un niveau illisible est sauté.
const withLods = async (loader, fetcher, name, full) => {
  const lod = new THREE.LOD();
  lod.addLevel(full, 0);
  for (const [suffix, distance] of LANDMARK_LODS[name] || []) {
    try {
      const group = await loadGroup(loader, fetcher, name + suffix);
      if (group) lod.addLevel(group, distance, LOD_HYSTERESIS);
    } catch (e) {
      console.warn(`[monument] ${name}${suffix} : illisible`, e);
    }
  }
  return lod.levels.length > 1 ? lod : full;
};

// Renvoie { nom: THREE.Group | THREE.LOD } (prototype à cloner). Un fichier illisible est ignoré.
let cachedPromise = null;
export const loadLandmarks = (fetcher = url => fetchT(url, 'decor')) => {
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    const loader = createSharedGltfLoader();
    const out = {};
    for (const name of LANDMARK_MODELS) {
      try {
        const full = await loadGroup(loader, fetcher, name);
        if (full) out[name] = await withLods(loader, fetcher, name, full);
      } catch (e) {
        console.warn(`[monument] ${name} : illisible`, e);
      }
      await new Promise(r => setTimeout(r, 0));
    }
    return out;
  })();
  return cachedPromise;
};
