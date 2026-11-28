// Matières « couleur + relief + brillance » de l'avenue des Grands Lacs et asphalte des routes.
// Images : public/textures/rue/ (tools/prepare_textures_rue.py).
import * as THREE from 'three';

const DIR = '/textures/rue/';
// taille d'un carreau, dans l'unité des UV du modèle (mètres ; toiture : u = colonne de tuiles)
const TILES = {
  plaster: [2.0, 2.0],
  roof: [4.0, 1.44],
  brick: [1.38, 1.20],
  boards: [1.12, 1.12],
};
const ASPHALT_TILE = 3.0;                         // m
const RELIEF = { plaster: 0.45, roof: 0.8, brick: 0.8, boards: 0.8 };

const load = async (loader, file, { srgb = false, repeat = [1, 1], anisotropy = 8 } = {}) => {
  const t = await loader.loadAsync(DIR + file);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = anisotropy;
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
    const opts = { repeat: [1 / w, 1 / h], anisotropy: Math.min(8, maxAniso) };
    const results = await Promise.allSettled([
      load(loader, `${name}_color.jpg`, { ...opts, srgb: true }),
      load(loader, `${name}_normal.jpg`, opts),
      load(loader, `${name}_rough.jpg`, opts),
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
    const material = source.clone();
    Object.assign(material, { map, normalMap, roughnessMap, bumpMap: null, roughness: 1, metalness: 0 });
    material.normalScale.set(RELIEF[name], RELIEF[name]);
    if (name === 'brick') material.color.set('#ffffff');     // la couleur de la brique est dans l'image
    if (name === 'roof') {
      // Lissage des arêtes de tuiles 3D (supprime les grosses bandes noires en tôle ondulée) + fines tuiles canal patinées
      material.flatShading = false;
      material.normalScale.set(0.52, 0.52);
      material.roughness = 0.88;
      material.color.set('#f2e2d4');
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>
{
  // Cannelures fines de tuiles canal (~26 cm) & panachage terre cuite naturel sur les UV du pan
  float uCol = vMapUv.x * 11.0;
  float vRow = vMapUv.y * 4.5;
  float aaU = 1.0 - smoothstep(0.25, 0.80, fwidth(uCol));
  float aaV = 1.0 - smoothstep(0.25, 0.80, fwidth(vRow));
  float flute = 0.88 + 0.20 * sin(fract(uCol) * 3.14159265);
  float lip = mix(0.84, 1.04, smoothstep(0.0, 0.16, fract(vRow)));
  float rnd = fract(sin(dot(floor(vec2(uCol, vRow)), vec2(127.1, 311.7))) * 43758.5453);
  vec3 tint = mix(vec3(0.90, 0.84, 0.80), vec3(1.12, 1.04, 0.96), rnd);
  diffuseColor.rgb *= mix(vec3(1.0), tint, max(aaU, aaV) * 0.65);
  diffuseColor.rgb *= mix(1.0, flute, aaU * 0.78) * mix(1.0, lip, aaV * 0.70);
}`);
      };
      material.customProgramCacheKey = () => 'canal-roof-surface';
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
  const loadPbr = file => loader.loadAsync(`/textures/pbr/${file}`).then(t => {
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = opts.anisotropy;
    return t;
  });
  const maps = Promise.all(['asphalt_detail.webp', 'asphalt_normal.webp', 'asphalt_rough.webp'].map(loadPbr))
    .catch(() => Promise.all(['asphalt_detail.jpg', 'asphalt_normal.jpg', 'asphalt_rough.jpg'].map(file => load(loader, file, opts))))
    .then(list => { if (disposed) list.forEach(t => t.dispose()); else textures.push(...list); return list; });

  return {
    /** width, vScale : ceux du ruban (UV : u = 0..1 en travers, v = distance / vScale). */
    apply: async (material, { width, vScale, strength = 1, relief = 0.55 }) => {
      let list;
      try { list = await maps; } catch (e) { console.warn('[matières] asphalte : images absentes', e); return; }
      if (disposed) return;
      const [detail, normal, rough] = list;
      const repeat = new THREE.Vector2(width / ASPHALT_TILE, vScale / ASPHALT_TILE);
      const withRepeat = t => {
        const c = t.clone();                      // même image en mémoire graphique, répétition propre au ruban
        c.repeat.copy(repeat);
        textures.push(c);
        return c;
      };
      material.normalMap = withRepeat(normal);
      material.normalScale.set(relief, relief);
      material.roughnessMap = withRepeat(rough);
      material.roughness = 1;
      material.onBeforeCompile = shader => {
        shader.uniforms.asphaltDetail = { value: detail };
        shader.uniforms.asphaltRepeat = { value: repeat };
        shader.uniforms.asphaltStrength = { value: strength };
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
uniform sampler2D asphaltDetail;
uniform vec2 asphaltRepeat;
uniform float asphaltStrength;`)
          .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.rgb *= mix(1.0, texture2D(asphaltDetail, vMapUv * asphaltRepeat).g * 2.0, asphaltStrength);`);
      };
      material.customProgramCacheKey = () => 'asphalt-surface';
      material.needsUpdate = true;
    },
    dispose: () => {
      disposed = true;
      textures.forEach(t => t.dispose());
      textures.length = 0;
    },
  };
}
