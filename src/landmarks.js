// Monuments texturés (église Saint-Sauveur, poste de secours de Caton).
// Les GLB sont produits par tools/build_eglise_saint_sauveur.py et tools/build_poste_secours_caton.py :
// un mesh par classe de matériau (stone, roof, woodh, paint, glass, metal, ground, floor, misc), UV en mètres,
// teinte par sommet. Les textures sont générées ici (canvas, sans aucun fichier image) et se multiplient à la teinte.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { fetchT, waitUnpaused } from './dataLoader.js';

let sharedDraco = null;
export const getSharedDracoLoader = () => {
  if (!sharedDraco) {
    sharedDraco = new DRACOLoader();
    sharedDraco.setDecoderPath('/draco/');
  }
  return sharedDraco;
};

export const LANDMARK_MODELS = ['eglise_saint_sauveur', 'poste_secours_caton', 'mairie_sanguinet'];
// Niveaux de détail : [suffixe du fichier, distance caméra (m) à partir de laquelle il remplace le niveau précédent]
export const LANDMARK_LODS = {
  eglise_saint_sauveur: [['_lod1', 180], ['_lod2', 550]],
  mairie_sanguinet: [['_lod1', 170], ['_lod2', 520]],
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

// ---- pierre de taille : 5 assises de 0,40 m, joints de mortier (période 2 m)
export const stoneMaps = () => {
  const N = 512, col = newCanvas(N), hgt = newCanvas(N);
  const c = col.getContext('2d'), h = hgt.getContext('2d');
  c.fillStyle = grey(150); c.fillRect(0, 0, N, N);
  h.fillStyle = grey(60); h.fillRect(0, 0, N, N);
  const rnd = mulberry(1853), courses = 5, ch = N / courses;
  for (let r = 0; r < courses; r++) {
    const y0 = r * ch, blocks = 3 + (rnd() < 0.5 ? 1 : 0);
    const widths = Array.from({ length: blocks }, () => 0.7 + rnd() * 0.6);
    const sum = widths.reduce((a, b) => a + b, 0);
    let x = rnd() * N;
    for (const w of widths) {
      const bw = (w / sum) * N, tone = 205 + rnd() * 40;
      for (const off of [-N, 0, N]) {
        c.fillStyle = grey(tone); c.fillRect(x + off + 2, y0 + 2, bw - 4, ch - 4);
        h.fillStyle = grey(190 + rnd() * 30); h.fillRect(x + off + 2, y0 + 2, bw - 4, ch - 4);
      }
      x += bw;
    }
  }
  blotches(col, 38, 20, 70, true, 0.07, 11);
  blotches(col, 22, 18, 60, false, 0.08, 12);
  addNoise(col, 26, 3); addNoise(hgt, 30, 4);
  return { col, hgt, period: 2.0, bump: 1.4 };
};

// ---- enduit à la chaux : grain fin, taches d'humidité, légères coulures (période 2 m)
const plasterMaps = () => {
  const N = 512, col = newCanvas(N), hgt = newCanvas(N);
  const c = col.getContext('2d');
  c.fillStyle = grey(238); c.fillRect(0, 0, N, N);
  const rnd = mulberry(404);
  for (let k = 0; k < 60; k++) {
    const x = rnd() * N, w = 2 + rnd() * 6, y = rnd() * N, l = 40 + rnd() * 160;
    c.fillStyle = `rgba(60,50,30,${0.03 + rnd() * 0.05})`; c.fillRect(x, y, w, l);
  }
  blotches(col, 36, 30, 90, true, 0.07, 14);
  blotches(col, 20, 30, 80, false, 0.06, 15);
  addNoise(col, 22, 16);
  hgt.getContext('2d').drawImage(col, 0, 0);
  return { col, hgt, period: 2.0, bump: 0.5 };
};

// ---- toiture : micro-variations de terre cuite, coulures, mousse
const roofMaps = () => {
  const N = 256, col = newCanvas(N), hgt = newCanvas(N);
  const c = col.getContext('2d');
  c.fillStyle = grey(225); c.fillRect(0, 0, N, N);
  const rnd = mulberry(77);
  for (let k = 0; k < 90; k++) {                       // coulures verticales
    const x = rnd() * N, w = 1 + rnd() * 4, y = rnd() * N, l = 30 + rnd() * 120;
    c.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.08})`; c.fillRect(x, y, w, l);
  }
  blotches(col, 40, 10, 40, true, 0.12, 5);
  blotches(col, 20, 8, 30, false, 0.14, 6);
  addNoise(col, 34, 9);
  hgt.getContext('2d').drawImage(col, 0, 0);
  return { col, hgt, period: 1.0, bump: 0.8 };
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
  glass: { roughness: 0.18, metalness: 0.05, emissive: '#0a1a38' },
  metal: { roughness: 0.4, metalness: 0.55 },
  misc: { roughness: 0.8 },
};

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
    const p = { vertexColors: true, flatShading: cls !== 'roof', side: THREE.DoubleSide, roughness: spec.roughness, metalness: spec.metalness || 0 };
    if (spec.emissive) p.emissive = new THREE.Color(spec.emissive);
    if (spec.maps) {
      const m = spec.maps();
      p.map = toTexture(m.col, m.period, true);
      p.bumpMap = toTexture(m.hgt, m.period, false);
      p.bumpScale = m.bump;
    }
    materialCache[cls] = new THREE.MeshStandardMaterial(p);
  }
  return materialCache;
};

const loadGroup = async (loader, fetcher, file) => {
  await waitUnpaused();
  const buf = await fetcher(`/models/${file}.glb`).then(r => r.arrayBuffer());
  const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
  const mats = landmarkMaterials();
  const group = new THREE.Group();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const cls = o.name in mats ? o.name : 'misc';
    const mesh = new THREE.Mesh(o.geometry, mats[cls]);
    mesh.name = cls;
    mesh.castShadow = cls !== 'glass';
    mesh.receiveShadow = true;
    o.geometry.computeBoundingSphere();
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
    const loader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());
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
