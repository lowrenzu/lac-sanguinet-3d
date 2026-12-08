// Matières « couleur + relief + brillance » de l'avenue des Grands Lacs et asphalte des routes.
// Images : public/textures/rue/ (tools/prepare_textures_rue.py).
import * as THREE from 'three';
import { downsampleTextureImage } from './pbrTextures.js';
import { enhancePolyhavenRoofMaterial } from './roofTilesPbr.js';
import { loadTextureAdaptive } from './ktx2Loader.js';

const DIR = '/textures/rue/';
// taille d'un carreau, dans l'unité des UV du modèle (mètres ; toiture déjà projetée à 2,6 m par projectSlopeRoofUVs)
const TILES = {
  plaster: [2.0, 2.0],
  roof: [1.0, 1.0],
  brick: [1.38, 1.20],
  boards: [1.12, 1.12],
};
const ASPHALT_TILE = 3.0;                         // m
const RELIEF = { plaster: 0.45, roof: 1.28, brick: 0.8, boards: 0.8 };

const load = async (loader, file, { dir = DIR, srgb = false, repeat = [1, 1], anisotropy = 8, maxDim = 512 } = {}) => {
  // KTX2 (compressé VRAM) en priorité si supporté, sinon WebP pré-réduit.
  const webp = file.replace(/\.jpg$/, '.webp');
  const primary = dir + webp;
  const t = await loadTextureAdaptive(primary, {
    srgb,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    repeat,
    anisotropy,
    fallbackUrl: null,
    loader,
  });
  if (!t.isCompressedTexture) downsampleTextureImage(t, maxDim);
  return t;
};

/**
 * Matériaux de la rue : `base` (matériaux des monuments) dont enduit, tuiles, brique et bardage sont remplacés.
 * Une matière dont les images manquent est simplement absente du résultat (le matériau d'origine reste).
 */
export async function createStreetSurfaces(base, { maxAniso = 8 } = {}) {
  const loader = new THREE.TextureLoader();
  const materials = {};
  const textures = [];
  await Promise.all(Object.entries(TILES).map(async ([name, [w, h]]) => {
    const opts = { repeat: [1 / w, 1 / h], anisotropy: Math.min(8, maxAniso), maxDim: name === 'roof' ? 1024 : 512 };
    const mapFiles = name === 'roof'
      ? { dir: '/textures/pbr/', files: ['clay_roof_tiles_diff.webp', 'clay_roof_tiles_nor.webp', 'clay_roof_tiles_rough.webp'] }
      : { dir: DIR, files: [`${name}_color.webp`, `${name}_normal.webp`, `${name}_rough.webp`] };
    const results = await Promise.allSettled([
      load(loader, mapFiles.files[0], { ...opts, dir: mapFiles.dir, srgb: true }),
      load(loader, mapFiles.files[1], { ...opts, dir: mapFiles.dir }),
      load(loader, mapFiles.files[2], { ...opts, dir: mapFiles.dir }),
    ]);
    const maps = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    if (maps.length < 3) {
      maps.forEach(t => t.dispose());
      console.warn(`[matières] ${name} : images absentes`);
      return;
    }
    const [map, normalMap, roughnessMap] = maps;
    textures.push(...maps);
    const source = base[name] || (name === 'boards' ? base.woodh : base.plaster) || base.misc;
    let material = source.clone();
    Object.assign(material, { map, normalMap, roughnessMap, bumpMap: null, roughness: 1, metalness: 0 });
    material.normalScale.set(RELIEF[name], RELIEF[name]);
    if (name === 'brick') material.color.set('#ffffff');     // la couleur de la brique est dans l'image
    if (name === 'roof') {
      // Vraies tuiles canal Poly Haven CC0 (clay_roof_tiles 1024 px) : la couleur terre cuite vient de la photo,
      // on désactive vertexColors (qui contenait l'ancienne teinte sombre) comme dans build_sol_relief_coeur_bourg.py.
      material.vertexColors = false;
      material.flatShading = false;
      material.normalScale.set(1.28, 1.28);
      material.roughness = 0.95;
      material.envMapIntensity = 1.08;
      material.color.set('#ffffff');
      material = enhancePolyhavenRoofMaterial(material, { cacheTag: 'polyhaven-rue-roof-pbr' });
    }
    material.needsUpdate = true;
    materials[name] = material;
  }));
  return {
    materials,
    dispose: () => {
      textures.forEach(t => t.dispose());
      Object.values(materials).forEach(m => m.dispose());
    },
  };
}

/**
 * Asphalte des rubans routiers : grain, relief et brillance répétés tous les 3 m, par-dessus la texture
 * existante (peintures et bords fondus conservés). `apply` s'appelle une fois par matériau de route.
 */
export function createAsphaltSurface({ maxAniso = 8 } = {}) {
  const loader = new THREE.TextureLoader();
  const opts = { anisotropy: Math.min(8, maxAniso) };
  let disposed = false;
  const textures = [];
  const repeatCache = new Map();
  const loadPbr = file => loadTextureAdaptive(`/textures/pbr/${file}`, {
    srgb: false,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: opts.anisotropy,
    loader,
  }).then(t => {
    if (!t.isCompressedTexture) downsampleTextureImage(t, 512);
    return t;
  });
  const maps = Promise.all(['asphalt_detail.webp', 'asphalt_normal.webp', 'asphalt_rough.webp'].map(loadPbr))
    .then(list => { if (disposed) list.forEach(t => t.dispose()); else textures.push(...list); return list; });

  return {
    /** width, vScale : ceux du ruban (UV : u = 0..1 en travers, v = distance / vScale). */
    apply: async (material, { width, vScale, strength = 1, relief = 0.55 }) => {
      let list;
      try { list = await maps; } catch (e) { console.warn('[matières] asphalte : images absentes', e); return; }
      if (disposed) return;
      const [detail, normal, rough] = list;
      const quantAsph = v => (v <= 1.25 ? 1 : v <= 2.75 ? 2 : 4);
      const rx = quantAsph(width / ASPHALT_TILE);
      const ry = quantAsph(vScale / ASPHALT_TILE);
      const repeat = new THREE.Vector2(rx, ry);
      const withRepeat = t => {
        if (rx === 1 && ry === 1) return t;
        const k = `${t.uuid}|${rx}|${ry}`;
        let c = repeatCache.get(k);
        if (!c) {
          c = t.clone();                      // même image en mémoire graphique, répétition mise en cache
          c.repeat.copy(repeat);
          c.userData.shared = true;
          repeatCache.set(k, c);
          textures.push(c);
        }
        return c;
      };
      material.normalMap = withRepeat(normal);
      material.normalScale.set(relief, relief);
      material.roughnessMap = withRepeat(rough);
      material.roughness = 1;
      material.bumpMap = null;
      material.onBeforeCompile = shader => {
        shader.uniforms.asphaltDetail = { value: detail };
        shader.uniforms.asphaltRepeat = { value: repeat };
        shader.uniforms.asphaltStrength = { value: strength };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\nvarying vec3 vAsphWp;`)
          .replace('#include <project_vertex>', `#include <project_vertex>\nvec4 asphW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n  asphW = instanceMatrix * asphW;\n#endif\nvAsphWp = (modelMatrix * asphW).xyz;`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
uniform sampler2D asphaltDetail;
uniform vec2 asphaltRepeat;
uniform float asphaltStrength;
varying vec3 vAsphWp;
float asphHash(vec2 p) {
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float asphNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(asphHash(i), asphHash(i + vec2(1.0, 0.0)), f.x),
    mix(asphHash(i + vec2(0.0, 1.0)), asphHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`)
          .replace('#include <map_fragment>', `#include <map_fragment>
vec2 ap = mod(vAsphWp.xz, 256.0);
float asphRut = clamp(exp(-pow((vMapUv.x - 0.28) * 9.5, 2.0)) + exp(-pow((vMapUv.x - 0.72) * 9.5, 2.0)), 0.0, 1.0);
float asphCr1 = abs(asphNoise(ap * 0.55) - 0.5);
float asphCr2 = abs(asphNoise(ap * 1.65 + 7.3) - 0.5);
float asphCrack = smoothstep(0.022, 0.0, asphCr1) * smoothstep(0.18, 0.02, asphCr2);
float asphGutter = clamp(smoothstep(0.11, 0.0, vMapUv.x) + smoothstep(0.89, 1.0, vMapUv.x), 0.0, 1.0);
float asphPatch = asphNoise(ap * 0.28);
diffuseColor.rgb *= mix(1.0, texture2D(asphaltDetail, vMapUv * asphaltRepeat).g * 2.0, asphaltStrength)
  * (0.94 + asphPatch * 0.12)
  * (1.0 - asphRut * 0.09)
  * (1.0 - asphCrack * 0.28)
  * (1.0 - asphGutter * 0.18);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor - asphRut * 0.14 - asphCrack * 0.25 + (asphPatch - 0.5) * 0.10, 0.34, 0.98);`);
      };
      material.customProgramCacheKey = () => 'asphalt-surface-v2';
      material.needsUpdate = true;
    },
    dispose: () => {
      disposed = true;
      repeatCache.clear();
      textures.forEach(t => t.dispose());
      textures.length = 0;
    },
  };
}
