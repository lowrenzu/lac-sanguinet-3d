// Tuiles canal terre cuite Poly Haven CC0 (clay_roof_tiles + clay_roof_tiles_03)
// et projection UV alignée sur la ligne de plus grande pente de chaque pan (TILE = 2,6 m),
// fidèle au traitement Blender de tools/build_sol_relief_coeur_bourg.py (Cam_09_Toits_Avenue.jpg).
import * as THREE from 'three';
import { loadTextureAdaptive } from './ktx2Loader.js';

export const ROOF_TILE_SCALE_M = 2.6;

const sharedTexPromises = new Map();

function loadTileSet(variant = 'a', maxAniso = 8) {
  const key = variant === 'b' ? 'clay_roof_tiles_03' : 'clay_roof_tiles';
  if (!sharedTexPromises.has(key)) {
    const loader = new THREE.TextureLoader();
    const aniso = Math.min(8, maxAniso || 8);
    const loadOne = (suffix, srgb) => loadTextureAdaptive(`/textures/pbr/${key}_${suffix}.webp`, {
      srgb,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: aniso,
      loader,
    }).then(t => {
      t.userData.shared = true;
      return t;
    });
    const p = Promise.all([
      loadOne('diff', true),
      loadOne('nor', false),
      loadOne('rough', false),
    ]).then(([map, normalMap, roughnessMap]) => ({ map, normalMap, roughnessMap }));
    sharedTexPromises.set(key, p);
  }
  return sharedTexPromises.get(key);
}

/**
 * Reprojette les UV d'un maillage de toiture selon la ligne de plus grande pente de chaque triangle
 * (identique à build_sol_relief_coeur_bourg.py : u = w·hvec / 2.6, v = -w·dvec / 2.6).
 * Convertit en géométrie non-indexée pour éviter tout étirement diagonal sur les arêtes de croupe/faîtage.
 */
export function projectSlopeRoofUVs(geometry, matrixWorld = null, tileM = ROOF_TILE_SCALE_M) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = g.attributes.position;
  if (!pos || pos.count < 3) return g;

  const uvs = new Float32Array(pos.count * 2);
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  const dvec = new THREE.Vector3();
  const hvec = new THREE.Vector3();
  const invTile = 1 / tileM;

  for (let i = 0; i + 2 < pos.count; i += 3) {
    p0.fromBufferAttribute(pos, i);
    p1.fromBufferAttribute(pos, i + 1);
    p2.fromBufferAttribute(pos, i + 2);
    if (matrixWorld) {
      p0.applyMatrix4(matrixWorld);
      p1.applyMatrix4(matrixWorld);
      p2.applyMatrix4(matrixWorld);
    }

    e1.subVectors(p1, p0);
    e2.subVectors(p2, p0);
    n.crossVectors(e1, e2);
    const len = n.length();
    if (len < 1e-8) {
      hvec.set(1, 0, 0);
      dvec.set(0, 0, 1);
    } else {
      n.divideScalar(len);
      if (Math.abs(n.y) > 0.97) {
        hvec.set(1, 0, 0);
        dvec.set(0, 0, 1);
      } else {
        // Ligne de plus grande pente (descente vers l'égout : Y décroissant)
        dvec.set(n.x * n.y, n.y * n.y - 1.0, n.z * n.y).normalize();
        hvec.crossVectors(n, dvec).normalize();
      }
    }

    uvs[i * 2] = p0.dot(hvec) * invTile;
    uvs[i * 2 + 1] = -p0.dot(dvec) * invTile;
    uvs[(i + 1) * 2] = p1.dot(hvec) * invTile;
    uvs[(i + 1) * 2 + 1] = -p1.dot(dvec) * invTile;
    uvs[(i + 2) * 2] = p2.dot(hvec) * invTile;
    uvs[(i + 2) * 2 + 1] = -p2.dot(dvec) * invTile;
  }

  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/**
 * Applique une variation douce de patine terre cuite en espace monde (fidèle à Seed_Toit + bruit 0,35 m),
 * sans aucune strie artificielle.
 */
export function enhancePolyhavenRoofMaterial(material, { cacheTag = 'polyhaven-roof-pbr' } = {}) {
  const tslMod = globalThis.__LAKE_TSL__;
  if (tslMod?.enhanceRoofMaterialTSL) {
    return tslMod.enhanceRoofMaterialTSL(material);
  }
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prev?.(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vRoofWorldPos;
varying vec3 vRoofWorldN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 rWp = modelMatrix * vec4(transformed, 1.0);
vRoofWorldPos = rWp.xyz;
vRoofWorldN = normalize(mat3(modelMatrix) * objectNormal);`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRoofWorldPos;
varying vec3 vRoofWorldN;
float roofHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float roofNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roofHash(i), roofHash(i + vec2(1.0, 0.0)), f.x),
             mix(roofHash(i + vec2(0.0, 1.0)), roofHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  // Patine douce par bâtiment (~16 m) + micro-variation organique de tuiles (~0,35 m)
  float houseVar = roofHash(floor(vRoofWorldPos.xz * 0.062));
  float weather = roofNoise(vRoofWorldPos.xz * 0.35) * 0.65 + roofNoise(vRoofWorldPos.xz * 1.15) * 0.35;
  float shade = mix(0.86, 1.12, houseVar) * mix(0.88, 1.08, weather);
  vec3 warmShift = mix(vec3(0.97, 0.94, 0.91), vec3(1.05, 1.00, 0.95), houseVar);
  // Évite d'assombrir les toits plats / terrasses (normale quasi verticale)
  float sloped = 1.0 - smoothstep(0.95, 0.99, abs(vRoofWorldN.y));
  diffuseColor.rgb *= mix(vec3(1.0), warmShift * shade, 0.78 * sloped + 0.22);
}`);
  };
  material.customProgramCacheKey = () => cacheTag;
  material.needsUpdate = true;
  return material;
}

/**
 * Crée un MeshStandardMaterial prêt à l'emploi avec les tuiles canal Poly Haven CC0.
 */
export async function createPolyhavenRoofMaterial({
  variant = 'a',
  maxAniso = 8,
  vertexColors = false,
  color = '#f4eae0',
  normalStrength = 1.28,
} = {}) {
  const { map, normalMap, roughnessMap } = await loadTileSet(variant, maxAniso);
  const mat = new THREE.MeshStandardMaterial({
    color,
    map,
    normalMap,
    normalScale: new THREE.Vector2(normalStrength, normalStrength),
    roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
    vertexColors,
    envMapIntensity: 1.08,
  });
  return enhancePolyhavenRoofMaterial(mat, { cacheTag: `polyhaven-roof-${variant}-${vertexColors ? 'vc' : 'nvc'}` });
}
