// Splatting GPU 4-tuiles à mélange par hauteur (Height-Blending) + anti-tiling multi-échelle
// pour le terrain de Sanguinet (pelouse, humus de pinède landaise, sable du lac & gravier d'accotement).
// Zéro débordement WebGL : 9 samplers fragment max (1 masque biome RGBA + 4 albedos + 4 NRH packed RGBA).
import * as THREE from 'three';
import { loadTextureAdaptive } from './ktx2Loader.js';

const TILE_DIR = '/textures_v2/ground_tiles/';
const SPLAT_TILES = ['lawn_meadow', 'pine_humus', 'beach_sand', 'gravel_verge'];

function makeFallbackDataTex(r, g, b, a, srgb) {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function bilSample(arr, n, fx, fz) {
  if (!arr || fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return 0;
  const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
  const k = j0 * n + i0;
  return (arr[k] * (1 - u) + arr[k + 1] * u) * (1 - v) + (arr[k + n] * (1 - u) + arr[k + n + 1] * u) * v;
}

function paintRadialMax(grid, n, wx, wz, x0, z0, invW, invD, radiusM, strength, scaleX, scaleZ) {
  const gx = (wx - x0) * invW;
  const gz = (wz - z0) * invD;
  const rx = Math.ceil(radiusM * invW) + 1;
  const rz = Math.ceil(radiusM * invD) + 1;
  const iMin = Math.max(0, Math.floor(gx) - rx), iMax = Math.min(n - 1, Math.ceil(gx) + rx);
  const jMin = Math.max(0, Math.floor(gz) - rz), jMax = Math.min(n - 1, Math.ceil(gz) + rz);
  const r2 = radiusM * radiusM;
  for (let j = jMin; j <= jMax; j++) {
    const dz = (j - gz) * scaleZ;
    const dz2 = dz * dz;
    if (dz2 >= r2) continue;
    for (let i = iMin; i <= iMax; i++) {
      const dx = (i - gx) * scaleX;
      const d2 = dx * dx + dz2;
      if (d2 >= r2) continue;
      const t = 1.0 - Math.sqrt(d2) / radiusM;
      const w = t * t * (3.0 - 2.0 * t) * strength;
      const idx = j * n + i;
      if (w > grid[idx]) grid[idx] = w;
    }
  }
}

/**
 * Construit le masque RGBA 256x256 des 4 biomes du sol :
 * R = sable plage/dunes, G = humus de pinède, B = gravier/accotement routes & bâtis, A = humidité rivage + variation sèche.
 */
function buildBiomeMaskTexture({ sangMeta, sampleSdfAt, roadsData, buildingsData, bioForest, bioN }) {
  const N = 256;
  const invW = (N - 1) / sangMeta.W;
  const invD = (N - 1) / sangMeta.D;
  const scaleX = sangMeta.W / (N - 1);
  const scaleZ = sangMeta.D / (N - 1);
  const gravel = new Float32Array(N * N);

  const roadSpecs = [
    [roadsData?.main, 7.2, 0.92],
    [roadsData?.local, 5.4, 0.85],
    [roadsData?.service, 4.8, 0.78],
    [roadsData?.cycle, 3.6, 0.65],
    [roadsData?.foot, 3.2, 0.55],
  ];
  for (const [lines, rad, str] of roadSpecs) {
    if (!Array.isArray(lines)) continue;
    for (let l = 0; l < lines.length; l++) {
      const pts = lines[l];
      if (!Array.isArray(pts) || pts.length < 2) continue;
      for (let p = 0; p < pts.length - 1; p++) {
        const ax = pts[p][0], az = pts[p][1];
        const bx = pts[p + 1][0], bz = pts[p + 1][1];
        if (Math.max(ax, bx) < sangMeta.x0 - rad || Math.min(ax, bx) > sangMeta.x0 + sangMeta.W + rad) continue;
        if (Math.max(az, bz) < sangMeta.z0 - rad || Math.min(az, bz) > sangMeta.z0 + sangMeta.D + rad) continue;
        const len = Math.hypot(bx - ax, bz - az);
        const steps = Math.max(1, Math.ceil(len / 4.0));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          paintRadialMax(gravel, N, ax + (bx - ax) * t, az + (bz - az) * t, sangMeta.x0, sangMeta.z0, invW, invD, rad, str, scaleX, scaleZ);
        }
      }
    }
  }

  if (Array.isArray(buildingsData)) {
    for (let i = 0; i < buildingsData.length; i++) {
      const b = buildingsData[i];
      const wx = b[0] * 0.1, wz = b[1] * 0.1;
      paintRadialMax(gravel, N, wx, wz, sangMeta.x0, sangMeta.z0, invW, invD, 6.2, 0.72, scaleX, scaleZ);
    }
  }

  const rgba = new Uint8Array(N * N * 4);
  const bioInvW = (bioN - 1) / sangMeta.W;
  const bioInvD = (bioN - 1) / sangMeta.D;
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  for (let j = 0; j < N; j++) {
    const wz = sangMeta.z0 + j * scaleZ;
    const bfz = (wz - sangMeta.z0) * bioInvD;
    for (let i = 0; i < N; i++) {
      const wx = sangMeta.x0 + i * scaleX;
      const bfx = (wx - sangMeta.x0) * bioInvW;
      const sd = sampleSdfAt(wx, wz);
      const ld = Math.max(-sd, 0);
      const sandW = 1.0 - smooth(8.5, 29.0, ld);
      const fRaw = bilSample(bioForest, bioN, bfx, bfz);
      const humusW = Math.min(1.0, fRaw * 1.15) * (1.0 - sandW * 0.75);
      const gravW = Math.min(1.0, gravel[j * N + i]) * (1.0 - sandW * 0.65);
      const wetShore = ld < 5.5 ? (1.0 - smooth(0.4, 5.2, ld)) * 0.92 : 0.0;
      const dryVar = 0.25 + 0.25 * Math.sin(wx * 0.017 + Math.cos(wz * 0.013) * 1.6);
      const k = (j * N + i) * 4;
      rgba[k] = Math.round(sandW * 255);
      rgba[k + 1] = Math.round(humusW * 255);
      rgba[k + 2] = Math.round(gravW * 255);
      rgba[k + 3] = Math.round(Math.max(wetShore, dryVar * 0.55) * 255);
    }
  }

  const tex = new THREE.DataTexture(rgba, N, N, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createTerrainGroundTilesMaterial({
  sangMeta,
  sampleSdfAt,
  roadsData,
  buildingsData,
  bioForest,
  bioN = 128,
  maxAniso = 8,
  isMobile = false,
}) {
  const maskTex = buildBiomeMaskTexture({ sangMeta, sampleSdfAt, roadsData, buildingsData, bioForest, bioN });
  const fallbackAlb = [
    makeFallbackDataTex(112, 134, 62, 255, true),
    makeFallbackDataTex(124, 92, 64, 255, true),
    makeFallbackDataTex(212, 192, 148, 255, true),
    makeFallbackDataTex(166, 154, 132, 255, true),
  ];
  const fallbackNrh = makeFallbackDataTex(128, 128, 228, 150, false);

  const uniforms = {
    uGtMask: { value: maskTex },
    uGtOrigin: { value: new THREE.Vector2(sangMeta.x0, sangMeta.z0) },
    uGtInvSize: { value: new THREE.Vector2(1 / sangMeta.W, 1 / sangMeta.D) },
    uGtAlb0: { value: fallbackAlb[0] },
    uGtAlb1: { value: fallbackAlb[1] },
    uGtAlb2: { value: fallbackAlb[2] },
    uGtAlb3: { value: fallbackAlb[3] },
    uGtNrh0: { value: fallbackNrh },
    uGtNrh1: { value: fallbackNrh },
    uGtNrh2: { value: fallbackNrh },
    uGtNrh3: { value: fallbackNrh },
  };

  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: false,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });

  const normalStr = isMobile ? 0.42 : 0.62;
  material.customProgramCacheKey = () => `gt-terrain-splat-v1-${isMobile ? 'm' : 'd'}`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
varying vec3 vGtWorldPos;
varying vec3 vGtViewT;
varying vec3 vGtViewB;`)
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
vec4 gtWp = modelMatrix * vec4(transformed, 1.0);
vGtWorldPos = gtWp.xyz;
vGtViewT = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
vGtViewB = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
varying vec3 vGtWorldPos;
varying vec3 vGtViewT;
varying vec3 vGtViewB;
uniform sampler2D uGtMask;
uniform vec2 uGtOrigin;
uniform vec2 uGtInvSize;
uniform sampler2D uGtAlb0, uGtAlb1, uGtAlb2, uGtAlb3;
uniform sampler2D uGtNrh0, uGtNrh1, uGtNrh2, uGtNrh3;

float gtHash21(vec2 p) {
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float gtNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(gtHash21(i), gtHash21(i + vec2(1.0, 0.0)), f.x),
    mix(gtHash21(i + vec2(0.0, 1.0)), gtHash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
void sampleGtTile(sampler2D albTex, sampler2D nrhTex, vec2 wp, float scaleM, float antiMix, out vec3 alb, out vec4 nrh) {
  vec2 uv1 = wp / scaleM;
  // Octave secondaire tournée (cos=0.8, sin=0.6) et désaccordée pour briser toute grille de répétition
  vec2 uvr = vec2(wp.x * 0.8 - wp.y * 0.6, wp.x * 0.6 + wp.y * 0.8) / (scaleM * 2.73) + vec2(0.37, 0.71);
  vec3 a1 = texture2D(albTex, uv1).rgb;
  vec3 a2 = texture2D(albTex, uvr).rgb;
  vec4 n1 = texture2D(nrhTex, uv1);
  vec4 n2 = texture2D(nrhTex, uvr);
  vec2 d1 = n1.xy * 2.0 - 1.0;
  vec2 d2r = n2.xy * 2.0 - 1.0;
  // Rotation inverse du vecteur normal tangent (R^T) pour garder un éclairage solaire cohérent
  vec2 d2 = vec2(d2r.x * 0.8 + d2r.y * 0.6, -d2r.x * 0.6 + d2r.y * 0.8);
  alb = mix(a1, a2, antiMix);
  vec2 dMix = mix(d1, d2, antiMix);
  nrh = vec4(dMix * 0.5 + 0.5, mix(n1.b, n2.b, antiMix), mix(n1.a, n2.a, antiMix));
}`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
vec2 gtW = mod(vGtWorldPos.xz, 256.0);
vec2 gtMaskUv = clamp((vGtWorldPos.xz - uGtOrigin) * uGtInvSize, 0.0, 1.0);
vec4 gtM = texture2D(uGtMask, gtMaskUv);

float gtMacroA = gtNoise2(gtW * 0.068);
float gtMacroB = gtNoise2(gtW * 0.21 + 11.4);
float gtAnti = clamp(0.24 + gtMacroA * 0.44, 0.15, 0.72);

vec3 a0, a1, a2, a3;
vec4 n0, n1, n2, n3;
sampleGtTile(uGtAlb0, uGtNrh0, gtW, 3.6, gtAnti, a0, n0);
sampleGtTile(uGtAlb1, uGtNrh1, gtW, 3.4, gtAnti, a1, n1);
sampleGtTile(uGtAlb2, uGtNrh2, gtW, 4.6, gtAnti, a2, n2);
sampleGtTile(uGtAlb3, uGtNrh3, gtW, 3.1, gtAnti, a3, n3);

float h0 = clamp((n0.a - 0.17) * 1.205, 0.0, 1.0);
float h1 = clamp((n1.a - 0.17) * 1.205, 0.0, 1.0);
float h2 = clamp((n2.a - 0.17) * 1.205, 0.0, 1.0);
float h3 = clamp((n3.a - 0.17) * 1.205, 0.0, 1.0);

// Modulation organique des lisières pinède / accotements gravillonnés
float wSand = clamp(gtM.r + (gtMacroB - 0.5) * 0.10 * gtM.r, 0.0, 1.0);
float wHumus = clamp(gtM.g * 0.90 + (gtMacroB - 0.5) * 0.18 * step(0.05, gtM.g), 0.0, 1.0);
float wGravel = clamp(gtM.b * 0.80 + (gtMacroB - 0.5) * 0.16 * step(0.05, gtM.b), 0.0, 1.0);
float wGrass = max(0.06, 1.0 - max(wSand, max(wHumus * 0.84, wGravel * 0.78)));

float s0 = wGrass + h0 * 0.30;
float s1 = wHumus + h1 * 0.30;
float s2 = wSand + h2 * 0.30;
float s3 = wGravel + h3 * 0.30;
float mH = max(max(s0, s1), max(s2, s3)) - 0.22;
vec4 bw = max(vec4(s0, s1, s2, s3) - mH, 0.0);
bw /= (bw.x + bw.y + bw.z + bw.w + 1e-5);

vec3 gtCol = a0 * bw.x + a1 * bw.y + a2 * bw.z + a3 * bw.w;
// Patine paysagère douce macro (soleil / terre sèche) sans altérer les micro-détails
float gtWarm = 0.93 + gtMacroA * 0.14 + (gtMacroB - 0.5) * 0.06;
gtCol *= gtWarm;

// Sable mouillé réaliste en bord de lac
float gtWet = smoothstep(0.55, 0.92, gtM.a) * smoothstep(0.30, 0.80, gtM.r);
gtCol = mix(gtCol, gtCol * vec3(0.56, 0.53, 0.48), gtWet * 0.75);
diffuseColor.rgb = gtCol;

vec2 gtNrmXY = (n0.xy * bw.x + n1.xy * bw.y + n2.xy * bw.z + n3.xy * bw.w) * 2.0 - 1.0;
float gtRough = n0.b * bw.x + n1.b * bw.y + n2.b * bw.z + n3.b * bw.w;
gtRough = mix(gtRough, 0.24, gtWet * 0.85);`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
roughnessFactor *= clamp(gtRough, 0.22, 0.98);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
float gtNStr = ${normalStr.toFixed(2)} * mix(0.35, 1.0, smoothstep(170.0, 10.0, length(vViewPosition)));
if (gtNStr > 0.01) {
  normal = normalize(normal + (vGtViewT * gtNrmXY.x + vGtViewB * gtNrmXY.y) * gtNStr);
}`);
  };

  let disposed = false;
  const loader = new THREE.TextureLoader();
  const ownedTex = [maskTex, ...fallbackAlb, fallbackNrh];
  const aniso = Math.min(8, maxAniso);

  const loadTileTex = (url, srgb, uniformTarget) => {
    loadTextureAdaptive(url, {
      srgb,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: aniso,
      loader,
    }).then(tex => {
      if (disposed) { tex.dispose(); return; }
      uniformTarget.value = tex;
      ownedTex.push(tex);
    }).catch(() => { /* Garde la texture fallback proprement */ });
  };

  SPLAT_TILES.forEach((name, idx) => {
    loadTileTex(`${TILE_DIR}${name}_albedo.webp`, true, uniforms[`uGtAlb${idx}`]);
    loadTileTex(`${TILE_DIR}${name}_nrh.webp`, false, uniforms[`uGtNrh${idx}`]);
  });

  return {
    material,
    dispose: () => {
      disposed = true;
      material.dispose();
      for (const t of ownedTex) t?.dispose?.();
    },
  };
}
