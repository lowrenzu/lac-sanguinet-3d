// Chargeur PBR léger & optimisé VRAM pour les packs Poliigon en WebP (public/textures/pbr/).
// Bonnes pratiques threejs-textures :
// - Partage du même ImageBitmap / Source GPU via cache mémoire (clonage léger pour repeat/aniso propres)
// - ColorSpace strict : SRGBColorSpace pour albedo, NoColorSpace pour normalMap / roughnessMap
// - Trilinéaire + mipmaps + filtrage anisotrope pour zéro scintillement en vue rasante
// - dispose() immédiat des textures procédurales remplacées pour éviter toute fuite VRAM
import * as THREE from 'three';
import { loadTextureAdaptive } from './ktx2Loader.js';

// Active le cache intégré Three.js (threejs-loaders) pour éviter tout re-téléchargement redondant
THREE.Cache.enabled = true;

const loader = new THREE.TextureLoader();
const basePromiseCache = new Map();
const texCache = new Map();

export function downsampleTextureImage(tex, maxDim = 512) {
  if (!tex || tex.isCompressedTexture) return tex;
  const img = tex?.image;
  if (!img || typeof document === 'undefined') return tex;
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  if (Math.max(w, h) <= maxDim) return tex;
  const scale = maxDim / Math.max(w, h);
  const dw = Math.max(1, Math.round(w * scale));
  const dh = Math.max(1, Math.round(h * scale));
  const cv = document.createElement('canvas');
  cv.width = dw;
  cv.height = dh;
  const ctx = cv.getContext('2d');
  if (!ctx) return tex;
  ctx.drawImage(img, 0, 0, dw, dh);
  tex.image = cv;
  tex.needsUpdate = true;
  return tex;
}

function quantRepeat(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 1;
  if (n < 1.5) return 1;
  if (n < 3.0) return 2;
  return Math.max(2, Math.round(n / 2) * 2);
}

function loadBaseTex(url, srgb) {
  const key = `${url}|${srgb ? 1 : 0}`;
  let p = basePromiseCache.get(key);
  if (!p) {
    p = loadTextureAdaptive(url, {
      srgb,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: 8,
      loader,
    }).then(t => {
      if (!t.isCompressedTexture) downsampleTextureImage(t, 512);
      t.userData.shared = true;
      return t;
    });
    basePromiseCache.set(key, p);
  }
  return p;
}

function getRepeatTex(base, url, srgb, rx, ry, maxAniso = 8) {
  if (rx === 1 && ry === 1) {
    base.anisotropy = Math.min(base.anisotropy || 8, maxAniso);
    base.userData.shared = true;
    return base;
  }
  const key = `${url}|${srgb ? 1 : 0}|${rx}|${ry}`;
  let cached = texCache.get(key);
  if (!cached) {
    // clone() partage le même texture.source en VRAM tout en mettant en cache chaque répétition canonique
    const t = base.clone();
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.generateMipmaps = !base.isCompressedTexture;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(8, maxAniso);
    t.userData.shared = true;
    t.needsUpdate = true;
    cached = Promise.resolve(t);
    texCache.set(key, cached);
  }
  return cached;
}

export function convertPhysicalToStandard(mat) {
  if (!mat || !mat.isMeshPhysicalMaterial) return mat;
  const std = new THREE.MeshStandardMaterial({
    name: mat.name,
    color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
    emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
    emissiveIntensity: mat.emissiveIntensity ?? 1,
    emissiveMap: mat.emissiveMap || null,
    map: mat.map || null,
    normalMap: mat.normalMap || null,
    normalScale: mat.normalScale ? mat.normalScale.clone() : new THREE.Vector2(1, 1),
    roughnessMap: mat.roughnessMap || null,
    metalnessMap: mat.metalnessMap || null,
    roughness: mat.roughness ?? 0.5,
    metalness: mat.metalness ?? 0,
    alphaMap: mat.alphaMap || null,
    alphaTest: mat.alphaTest ?? 0,
    transparent: Boolean(mat.transparent),
    opacity: mat.opacity ?? 1,
    depthWrite: mat.depthWrite ?? true,
    depthTest: mat.depthTest ?? true,
    side: mat.side ?? THREE.FrontSide,
    vertexColors: Boolean(mat.vertexColors),
    envMapIntensity: mat.envMapIntensity ?? 1,
    polygonOffset: Boolean(mat.polygonOffset),
    polygonOffsetFactor: mat.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: mat.polygonOffsetUnits ?? 0,
  });
  if (mat.userData) std.userData = { ...mat.userData };
  return std;
}

export function downgradePhysicalMaterials(root, { maxTexDim = 1024 } = {}) {
  if (!root) return;
  const converted = new Map();
  const toDispose = new Set();
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    if (Array.isArray(o.material)) {
      o.material = o.material.map(m => {
        if (!m?.isMeshPhysicalMaterial) return m;
        let std = converted.get(m.uuid);
        if (!std) { std = convertPhysicalToStandard(m); converted.set(m.uuid, std); toDispose.add(m); }
        return std;
      });
    } else if (o.material.isMeshPhysicalMaterial) {
      let std = converted.get(o.material.uuid);
      if (!std) { std = convertPhysicalToStandard(o.material); converted.set(o.material.uuid, std); toDispose.add(o.material); }
      o.material = std;
    }
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (!m) continue;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
        if (m[k] && m[k].isTexture) downsampleTextureImage(m[k], maxTexDim);
      }
    }
  });
  for (const m of toDispose) m.dispose();
}

/**
 * Applique un set PBR Poliigon (albedo + normal + roughness) sur un MeshStandardMaterial existant.
 * Tamponne `mat.userData.pbrKey` de façon synchrone pour empêcher toute fusion prématurée avant chargement.
 */
function resolvePbrBase(setName) {
  return setName.startsWith('gt:')
    ? `/textures_v2/ground_tiles/${setName.slice(3)}`
    : `/textures/pbr/${setName}`;
}

export function applyPoliigonPbr(mat, setName, {
  repeat = [1, 1],
  maxAniso = 8,
  normalScale = 0.85,
  tint = '#ffffff',
  roughness = 1.0,
  trackArr = null,
} = {}) {
  const rx = quantRepeat(repeat[0]);
  const ry = quantRepeat(repeat[1]);
  mat.userData.pbrSet = setName;
  mat.userData.pbrMode = 'pbr';
  mat.userData.pbrRepeat = [rx, ry];
  mat.userData.pbrOpts = { maxAniso, normalScale, roughness };
  mat.userData.pbrKey = mat.userData.pbrBaked ? `baked:pbr:${setName}` : `${setName}|${rx}|${ry}`;
  const base = resolvePbrBase(setName);
  return Promise.all([
    loadBaseTex(`${base}_albedo.webp`, true),
    loadBaseTex(`${base}_normal.webp`, false),
    loadBaseTex(`${base}_rough.webp`, false),
  ]).then(async ([bMap, bNormal, bRough]) => {
    if (mat.userData?.disposed) return;
    const ux = mat.userData?.pbrBaked ? 1 : rx;
    const uy = mat.userData?.pbrBaked ? 1 : ry;
    const [map, normalMap, roughnessMap] = await Promise.all([
      getRepeatTex(bMap, `${base}_albedo.webp`, true, ux, uy, maxAniso),
      getRepeatTex(bNormal, `${base}_normal.webp`, false, ux, uy, maxAniso),
      getRepeatTex(bRough, `${base}_rough.webp`, false, ux, uy, maxAniso),
    ]);
    if (mat.userData?.disposed) return;
    if (trackArr) {
      if (!map.userData?.shared) trackArr.push(map);
      if (!normalMap.userData?.shared) trackArr.push(normalMap);
      if (!roughnessMap.userData?.shared) trackArr.push(roughnessMap);
    }
    const oldMap = mat.map;
    const oldBump = mat.bumpMap;
    mat.map = map;
    mat.normalMap = normalMap;
    mat.normalScale.set(normalScale, normalScale);
    mat.roughnessMap = roughnessMap;
    mat.roughness = roughness;
    mat.bumpMap = null;
    if (tint) mat.color.set(tint);
    mat.needsUpdate = true;
    if (oldMap && oldMap.isCanvasTexture && !oldMap.userData?.shared) oldMap.dispose();
    if (oldBump && oldBump.isCanvasTexture && !oldBump.userData?.shared) oldBump.dispose();
  }).catch(() => {
    // Fallback procédural conservé silencieusement si hors-ligne
  });
}

/**
 * Applique uniquement normalMap + roughnessMap Poliigon (sans remplacer mat.map),
 * en partageant le même Source GPU via basePromiseCache (idéal pour routes, pistes & carrefours).
 */
export function applyPoliigonNormalRough(mat, setName, {
  repeat = [1, 1],
  maxAniso = 8,
  normalScale = 0.55,
  roughness = 0.94,
  trackArr = null,
} = {}) {
  const rx = quantRepeat(repeat[0]);
  const ry = quantRepeat(repeat[1]);
  mat.userData.pbrSet = setName;
  mat.userData.pbrMode = 'nr';
  mat.userData.pbrRepeat = [rx, ry];
  mat.userData.pbrOpts = { maxAniso, normalScale, roughness };
  mat.userData.pbrKey = mat.userData.pbrBaked ? `baked:nr:${setName}` : `nr:${setName}|${rx}|${ry}`;
  const base = resolvePbrBase(setName);
  return Promise.all([
    loadBaseTex(`${base}_normal.webp`, false),
    loadBaseTex(`${base}_rough.webp`, false),
  ]).then(async ([bNormal, bRough]) => {
    if (mat.userData?.disposed) return;
    const ux = mat.userData?.pbrBaked ? 1 : rx;
    const uy = mat.userData?.pbrBaked ? 1 : ry;
    const [normalMap, roughnessMap] = await Promise.all([
      getRepeatTex(bNormal, `${base}_normal.webp`, false, ux, uy, maxAniso),
      getRepeatTex(bRough, `${base}_rough.webp`, false, ux, uy, maxAniso),
    ]);
    if (mat.userData?.disposed) return;
    if (trackArr) {
      if (!normalMap.userData?.shared) trackArr.push(normalMap);
      if (!roughnessMap.userData?.shared) trackArr.push(roughnessMap);
    }
    const oldBump = mat.bumpMap;
    mat.normalMap = normalMap;
    mat.normalScale.set(normalScale, normalScale);
    mat.roughnessMap = roughnessMap;
    mat.roughness = roughness;
    mat.bumpMap = null;
    mat.needsUpdate = true;
    if (oldBump && oldBump.isCanvasTexture && !oldBump.userData?.shared) oldBump.dispose();
  }).catch(() => {});
}

// --- Générateurs procéduraux partagés (singletons `userData.shared = true`) ---
const sharedProcCache = new Map();

function withSharedRepeat(baseTex, cachePrefix, rx, ry, maxAniso = 8) {
  const qx = quantRepeat(rx);
  const qy = quantRepeat(ry);
  if (qx === 1 && qy === 1) {
    baseTex.userData.shared = true;
    return baseTex;
  }
  const key = `${cachePrefix}|${qx}|${qy}`;
  let cached = sharedProcCache.get(key);
  if (!cached) {
    cached = baseTex.clone();
    cached.wrapS = cached.wrapT = THREE.RepeatWrapping;
    cached.repeat.set(qx, qy);
    cached.anisotropy = Math.min(8, maxAniso);
    cached.userData.shared = true;
    cached.needsUpdate = true;
    sharedProcCache.set(key, cached);
  }
  return cached;
}

export function getSharedCanalTileTextures({ variant = 'warm', repeat = [1, 1], maxAniso = 8 } = {}) {
  const vKey = `canalBase:${variant}`;
  let base = sharedProcCache.get(vKey);
  if (!base) {
    const N = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const ctx = cv.getContext('2d');
    const isAged = variant === 'aged';
    const isTerra = variant === 'terracotta';
    ctx.fillStyle = isAged ? '#b7744c' : isTerra ? '#c25b32' : '#a85233';
    ctx.fillRect(0, 0, N, N);
    const cols = 12, rows = 8, cw = N / cols, rh = N / rows;
    let s = isAged ? 91 : isTerra ? 307 : 47;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = (rnd() - 0.5) * 32;
        const cr = Math.max(60, Math.min(228, Math.round((isAged ? 192 : isTerra ? 188 : 176) + t)));
        const cg = Math.max(40, Math.min(190, Math.round((isAged ? 124 : isTerra ? 96 : 92) + t * 0.68)));
        const cb = Math.max(30, Math.min(155, Math.round((isAged ? 82 : isTerra ? 56 : 58) + t * 0.48)));
        const x = c * cw, y = r * rh;
        const g = ctx.createLinearGradient(x, 0, x + cw, 0);
        g.addColorStop(0.0, `rgb(${cr - 28},${cg - 20},${cb - 14})`);
        g.addColorStop(0.48, `rgb(${Math.min(242, cr + 16)},${Math.min(218, cg + 12)},${Math.min(192, cb + 10)})`);
        g.addColorStop(1.0, `rgb(${cr - 30},${cg - 22},${cb - 16})`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, cw, rh);
        ctx.fillStyle = 'rgba(28,16,10,0.28)';
        ctx.fillRect(x, y + rh - 2.6, cw, 2.6);
      }
    }
    const mapBase = new THREE.CanvasTexture(cv);
    mapBase.colorSpace = THREE.SRGBColorSpace;
    mapBase.wrapS = mapBase.wrapT = THREE.RepeatWrapping;
    mapBase.generateMipmaps = true;
    mapBase.minFilter = THREE.LinearMipmapLinearFilter;
    mapBase.anisotropy = Math.min(8, maxAniso);
    mapBase.userData.shared = true;

    let bumpBase = sharedProcCache.get('canalBumpBase');
    if (!bumpBase) {
      const bCv = document.createElement('canvas');
      bCv.width = bCv.height = N;
      const bCtx = bCv.getContext('2d');
      let bs = 47;
      const bRnd = () => ((bs = (bs * 16807) % 2147483647) - 1) / 2147483646;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const jitter = Math.round((bRnd() - 0.5) * 16);
          const x = c * cw, y = r * rh;
          const bg = bCtx.createLinearGradient(x, 0, x + cw, 0);
          bg.addColorStop(0.0, 'rgb(38,38,38)');
          bg.addColorStop(0.26, `rgb(${168 + jitter},${168 + jitter},${168 + jitter})`);
          bg.addColorStop(0.50, `rgb(${238 + Math.min(14, jitter)},${238 + Math.min(14, jitter)},${238 + Math.min(14, jitter)})`);
          bg.addColorStop(0.74, `rgb(${168 + jitter},${168 + jitter},${168 + jitter})`);
          bg.addColorStop(1.0, 'rgb(34,34,34)');
          bCtx.fillStyle = bg;
          bCtx.fillRect(x, y, cw, rh);
          bCtx.fillStyle = 'rgb(28,28,28)';
          bCtx.fillRect(x, y + rh - 3, cw, 3);
        }
      }
      bumpBase = new THREE.CanvasTexture(bCv);
      bumpBase.colorSpace = THREE.NoColorSpace;
      bumpBase.wrapS = bumpBase.wrapT = THREE.RepeatWrapping;
      bumpBase.generateMipmaps = true;
      bumpBase.minFilter = THREE.LinearMipmapLinearFilter;
      bumpBase.anisotropy = Math.min(8, maxAniso);
      bumpBase.userData.shared = true;
      sharedProcCache.set('canalBumpBase', bumpBase);
    }

    base = { mapBase, bumpBase };
    sharedProcCache.set(vKey, base);
  }
  return {
    map: withSharedRepeat(base.mapBase, `canalMap:${variant}`, repeat[0], repeat[1], maxAniso),
    bumpMap: withSharedRepeat(base.bumpBase, 'canalBump', repeat[0], repeat[1], maxAniso),
  };
}

export function getSharedPlasterTextures({ repeat = [3, 1.5], maxAniso = 8 } = {}) {
  let base = sharedProcCache.get('plasterBase');
  if (!base) {
    const N = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#efe5d1';
    ctx.fillRect(0, 0, N, N);
    let s = 811;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 650; i++) {
      const v = Math.round(225 + (rnd() - 0.5) * 24);
      ctx.fillStyle = `rgba(${v},${v - 10},${v - 26},0.35)`;
      ctx.fillRect(rnd() * N, rnd() * N, 3 + rnd() * 6, 3 + rnd() * 6);
    }
    const mapBase = new THREE.CanvasTexture(cv);
    mapBase.colorSpace = THREE.SRGBColorSpace;
    mapBase.wrapS = mapBase.wrapT = THREE.RepeatWrapping;
    mapBase.anisotropy = Math.min(8, maxAniso);
    mapBase.userData.shared = true;

    const bCv = document.createElement('canvas');
    bCv.width = bCv.height = N;
    const bCtx = bCv.getContext('2d');
    bCtx.fillStyle = 'rgb(128,128,128)';
    bCtx.fillRect(0, 0, N, N);
    let bs = 517;
    const bRnd = () => ((bs = (bs * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 160; i++) {
      const v = Math.round(110 + bRnd() * 36);
      bCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
      bCtx.beginPath();
      bCtx.arc(bRnd() * N, bRnd() * N, 8 + bRnd() * 18, 0, Math.PI * 2);
      bCtx.fill();
    }
    for (let i = 0; i < 3200; i++) {
      const v = Math.round(86 + bRnd() * 84);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(bRnd() * N, bRnd() * N, 1.5 + bRnd() * 2.2, 1.5 + bRnd() * 2.2);
    }
    const bumpBase = new THREE.CanvasTexture(bCv);
    bumpBase.colorSpace = THREE.NoColorSpace;
    bumpBase.wrapS = bumpBase.wrapT = THREE.RepeatWrapping;
    bumpBase.anisotropy = Math.min(8, maxAniso);
    bumpBase.userData.shared = true;

    base = { mapBase, bumpBase };
    sharedProcCache.set('plasterBase', base);
  }
  return {
    map: withSharedRepeat(base.mapBase, 'plasterMap', repeat[0], repeat[1], maxAniso),
    bumpMap: withSharedRepeat(base.bumpBase, 'plasterBump', repeat[0], repeat[1], maxAniso),
  };
}

export function getSharedBrickTextures({ repeat = [1.5, 2], maxAniso = 8 } = {}) {
  let base = sharedProcCache.get('brickBase');
  if (!base) {
    const N = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#c8baa2';
    ctx.fillRect(0, 0, N, N);

    const bCv = document.createElement('canvas');
    bCv.width = bCv.height = N;
    const bCtx = bCv.getContext('2d');
    bCtx.fillStyle = 'rgb(46,46,46)';
    bCtx.fillRect(0, 0, N, N);

    const rows = 16, cols = 6, bh = N / rows, bw = N / cols;
    let s = 61;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const t = (rnd() - 0.5) * 32;
        const x = c * bw + off + 1.5, y = r * bh + 1.5, w = bw - 3, h = bh - 3;
        ctx.fillStyle = `rgb(${Math.round(165 + t)},${Math.round(92 + t * 0.6)},${Math.round(60 + t * 0.4)})`;
        ctx.fillRect(x, y, w, h);
        const v = Math.round(195 + (rnd() - 0.5) * 38);
        bCtx.fillStyle = `rgb(${v},${v},${v})`;
        bCtx.fillRect(x, y, w, h);
      }
    }
    const mapBase = new THREE.CanvasTexture(cv);
    mapBase.colorSpace = THREE.SRGBColorSpace;
    mapBase.wrapS = mapBase.wrapT = THREE.RepeatWrapping;
    mapBase.anisotropy = Math.min(8, maxAniso);
    mapBase.userData.shared = true;

    const bumpBase = new THREE.CanvasTexture(bCv);
    bumpBase.colorSpace = THREE.NoColorSpace;
    bumpBase.wrapS = bumpBase.wrapT = THREE.RepeatWrapping;
    bumpBase.anisotropy = Math.min(8, maxAniso);
    bumpBase.userData.shared = true;

    base = { mapBase, bumpBase };
    sharedProcCache.set('brickBase', base);
  }
  return {
    map: withSharedRepeat(base.mapBase, 'brickMap', repeat[0], repeat[1], maxAniso),
    bumpMap: withSharedRepeat(base.bumpBase, 'brickBump', repeat[0], repeat[1], maxAniso),
  };
}

export function getSharedLampGlowTexture() {
  let tex = sharedProcCache.get('lampGlow');
  if (!tex) {
    const N = 128;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(N / 2, N / 2, 2, N / 2, N / 2, N * 0.48);
    g.addColorStop(0.0, 'rgba(255, 248, 224, 0.95)');
    g.addColorStop(0.28, 'rgba(255, 214, 138, 0.55)');
    g.addColorStop(0.60, 'rgba(255, 180, 88, 0.18)');
    g.addColorStop(1.0, 'rgba(255, 160, 64, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, N, N);
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;
    sharedProcCache.set('lampGlow', tex);
  }
  return tex;
}

export function getSharedHedgeTexture({ repeat = [1, 1], maxAniso = 8 } = {}) {
  let base = sharedProcCache.get('hedgeBase');
  if (!base) {
    const N = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#2d4c23';
    ctx.fillRect(0, 0, N, N);
    let s = 7321;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const cols = ['#1f331a', '#2b4322', '#39572b', '#4a6b34', '#607f3e'];
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = cols[(rnd() * cols.length) | 0];
      ctx.beginPath();
      ctx.ellipse(rnd() * N, rnd() * N, 3 + rnd() * 5, 2 + rnd() * 4, rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    base = new THREE.CanvasTexture(cv);
    base.colorSpace = THREE.SRGBColorSpace;
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    base.anisotropy = Math.min(8, maxAniso);
    base.userData.shared = true;
    sharedProcCache.set('hedgeBase', base);
  }
  return withSharedRepeat(base, 'hedgeMap', repeat[0], repeat[1], maxAniso);
}
