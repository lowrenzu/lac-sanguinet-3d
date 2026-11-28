// Chargeur PBR léger & optimisé VRAM pour les packs Poliigon en WebP (public/textures/pbr/).
// Bonnes pratiques threejs-textures :
// - Partage du même ImageBitmap / Source GPU via cache mémoire (clonage léger pour repeat/aniso propres)
// - ColorSpace strict : SRGBColorSpace pour albedo, NoColorSpace pour normalMap / roughnessMap
// - Trilinéaire + mipmaps + filtrage anisotrope pour zéro scintillement en vue rasante
// - dispose() immédiat des textures procédurales remplacées pour éviter toute fuite VRAM
import * as THREE from 'three';

// Active le cache intégré Three.js (threejs-loaders) pour éviter tout re-téléchargement redondant
THREE.Cache.enabled = true;

const loader = new THREE.TextureLoader();
const basePromiseCache = new Map();

function loadBaseTex(url, srgb) {
  let p = basePromiseCache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then(t => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      return t;
    });
    basePromiseCache.set(url, p);
  }
  return p;
}

function loadTex(url, { srgb = false, repeat = [1, 1], maxAniso = 8 } = {}) {
  return loadBaseTex(url, srgb).then(base => {
    // clone() partage le même texture.source en VRAM tout en permettant repeat & anisotropy indépendants
    const t = base.clone();
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(8, maxAniso);
    t.needsUpdate = true;
    return t;
  });
}

/**
 * Applique un set PBR Poliigon (albedo + normal + roughness) sur un MeshStandardMaterial existant.
 * Libère proprement les anciennes textures procédurales remplacées (dispose) pour zéro fuite VRAM.
 */
export function applyPoliigonPbr(mat, setName, {
  repeat = [1, 1],
  maxAniso = 8,
  normalScale = 0.85,
  tint = '#ffffff',
  roughness = 1.0,
  trackArr = null,
} = {}) {
  const base = `/textures/pbr/${setName}`;
  const opts = { repeat, maxAniso };
  Promise.all([
    loadTex(`${base}_albedo.webp`, { ...opts, srgb: true }),
    loadTex(`${base}_normal.webp`, opts),
    loadTex(`${base}_rough.webp`, opts),
  ]).then(([map, normalMap, roughnessMap]) => {
    if (trackArr) trackArr.push(map, normalMap, roughnessMap);
    // Libère les textures procédurales de secours remplacées (threejs-textures § Disposal)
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
    if (oldMap && oldMap.isCanvasTexture) oldMap.dispose();
    if (oldBump && oldBump.isCanvasTexture) oldBump.dispose();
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
  const base = `/textures/pbr/${setName}`;
  const opts = { repeat, maxAniso };
  Promise.all([
    loadTex(`${base}_normal.webp`, opts),
    loadTex(`${base}_rough.webp`, opts),
  ]).then(([normalMap, roughnessMap]) => {
    if (trackArr) trackArr.push(normalMap, roughnessMap);
    mat.normalMap = normalMap;
    mat.normalScale.set(normalScale, normalScale);
    mat.roughnessMap = roughnessMap;
    mat.roughness = roughness;
    mat.needsUpdate = true;
  }).catch(() => {});
}
