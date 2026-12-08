// Shaders PBR & textures architecturales partagées pour rendu jeu vidéo AAA (GTA / Forza) :
// - Façades : grain d'enduit triplanaire world-space, variations de talochage, coulures subtiles, AO d'avant-toits & corniches
// - Toitures : variations de teinte tuile par tuile, mousse & patine organique en world-space, ombrage des débords
// - Vitrages : parallaxe 3D d'intérieurs virtuels (stores, étagères commerces, éclairage chaud nuit/Golden Hour) + reflets ciel Fresnel Schlick
// - Haies : relief végétal dense multi-échelle, ombres internes profondes et cimes éclairées
// - Textures procédurales partagées <= 512px : volets à persiennes, portes moulurées vitrées, bardage commercial nervuré
import * as THREE from 'three';

const WORLD_POS_VERT_COMMON = /* glsl */`#include <common>
varying vec3 vGbWorldPos;
varying vec3 vGbWorldNormal;`;

const WORLD_POS_VERT_PROJ = /* glsl */`#include <project_vertex>
vec4 gbWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  gbWp = instanceMatrix * gbWp;
#endif
gbWp = modelMatrix * gbWp;
vGbWorldPos = gbWp.xyz;
vec3 gbN = normal;
#ifdef USE_INSTANCING
  gbN = mat3(instanceMatrix) * gbN;
#endif
vGbWorldNormal = normalize(mat3(modelMatrix) * gbN);`;

const FRAG_NOISE_COMMON = /* glsl */`#include <common>
varying vec3 vGbWorldPos;
varying vec3 vGbWorldNormal;
float gbHash21(vec2 p) {
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float gbNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = gbHash21(i);
  float b = gbHash21(i + vec2(1.0, 0.0));
  float c = gbHash21(i + vec2(0.0, 1.0));
  float d = gbHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`;

function chainOnBeforeCompile(mat, injectFn) {
  const prevCompile = typeof mat.onBeforeCompile === 'function' ? mat.onBeforeCompile.bind(mat) : null;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    injectFn(shader, renderer);
  };
}

function appendProgramCacheKey(mat, suffix) {
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => (prevKey ? `${prevKey()}|${suffix}` : suffix);
}

/**
 * Enrichit un matériau d'enduit/pierre/béton avec micro-relief triplanaire world-space,
 * bump Mikkelsen sans couture (insensible à l'étirement UV), patine humide/coulures et AO d'avant-toits.
 */
export function enhanceGameWallMaterial(mat, {
  grain = 0.12,
  mottle = 0.18,
  streaks = 0.20,
  underAo = 0.38,
  bump = 0.14,
  key = 'wall',
} = {}) {
  if (!mat || mat.userData?.gbWallEnhanced) return mat;
  mat.userData.gbWallEnhanced = true;

  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  chainOnBeforeCompile(mat, shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', WORLD_POS_VERT_COMMON)
      .replace('#include <project_vertex>', WORLD_POS_VERT_PROJ);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAG_NOISE_COMMON)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
vec3 gbNA = abs(normalize(vGbWorldNormal));
vec2 gbP = mod(gbNA.y > 0.72 ? vGbWorldPos.xz : (gbNA.x > gbNA.z ? vGbWorldPos.zy : vGbWorldPos.xy), 256.0);
float gbG0 = gbNoise2(gbP * 14.0);
float gbG1 = gbNoise2(gbP * 5.2);
float gbG2 = gbNoise2(gbP * 1.65);
float gbG3 = gbNoise2(gbP * 0.42);
float gbSt1 = gbNoise2(vec2(gbP.x * 2.2, gbP.y * 0.22));
float gbSt2 = gbNoise2(vec2(gbP.x * 5.5, gbP.y * 0.34));
float gbStreakAmt = (1.0 - (gbSt1 * 0.65 + gbSt2 * 0.35)) * (1.0 - gbNA.y);
float gbNY = normalize(vGbWorldNormal).y;
vec3 gbAoCol = mix(vec3(${(1.0 - underAo * 0.58).toFixed(3)}, ${(1.0 - underAo * 0.62).toFixed(3)}, ${(1.0 - underAo * 0.68).toFixed(3)}), vec3(1.03, 1.02, 1.00), smoothstep(-0.55, 0.15, gbNY)) * (1.0 + smoothstep(0.55, 0.95, gbNY) * 0.03);
float gbShade = 1.03 + (gbG0 - 0.5) * ${(grain * 0.55).toFixed(3)} + (gbG1 - 0.5) * ${(grain * 0.85).toFixed(3)} + (gbG2 - 0.5) * ${(mottle * 0.72).toFixed(3)} + (gbG3 - 0.5) * ${(mottle * 0.60).toFixed(3)} - gbStreakAmt * ${(streaks * 0.45).toFixed(3)};
float gbGrimeMix = clamp(gbStreakAmt * ${(streaks * 0.40).toFixed(3)} + (1.0 - gbG3) * 0.06, 0.0, 0.18);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.91, 0.88, 0.82), gbGrimeMix);
diffuseColor.rgb *= clamp(gbShade, 0.86, 1.10) * gbAoCol;
float gbBumpH = gbG0 * 0.30 + gbG1 * 0.45 + gbG2 * 0.25;`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (gbG1 - 0.5) * 0.18 + (gbG2 - 0.5) * 0.12, 0.42, 0.98);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
float gbDistFade = mix(0.28, 1.0, smoothstep(110.0, 6.0, length(vViewPosition)));
if (gbDistFade > 0.01) {
  vec3 gbPosDx = dFdx(vViewPosition);
  vec3 gbPosDy = dFdy(vViewPosition);
  float gbHDx = dFdx(gbBumpH);
  float gbHDy = dFdy(gbBumpH);
  vec3 gbR1 = cross(gbPosDy, normal);
  vec3 gbR2 = cross(normal, gbPosDx);
  float gbDet = dot(gbPosDx, gbR1);
  if (abs(gbDet) > 1e-6) {
    vec3 gbSurfGrad = sign(gbDet) * (gbHDx * gbR1 + gbHDy * gbR2);
    normal = normalize(abs(gbDet) * normal - gbSurfGrad * (${bump.toFixed(3)} * gbDistFade));
  }
}`);
  });
  if (prevKey) appendProgramCacheKey(mat, `gb-wall3-${key}`);
  else mat.customProgramCacheKey = () => `gb-wall3-${key}`;
  mat.needsUpdate = true;
  return mat;
}

/**
 * Enrichit les sols & pelouses avec variation terre sèche / cailloux / herbe brûlée par le soleil
 * et micro-relief terrain (supprime l'aspect plastique vert uniforme).
 */
export function enhanceGameGroundMaterial(mat, { key = 'ground' } = {}) {
  if (!mat || mat.userData?.gbGroundEnhanced) return mat;
  mat.userData.gbGroundEnhanced = true;

  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  chainOnBeforeCompile(mat, shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', WORLD_POS_VERT_COMMON)
      .replace('#include <project_vertex>', WORLD_POS_VERT_PROJ);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAG_NOISE_COMMON)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
vec2 gbGP = mod(vGbWorldPos.xz, 256.0);
float gbGd0 = gbNoise2(gbGP * 11.0);
float gbGd1 = gbNoise2(gbGP * 2.8);
float gbGd2 = gbNoise2(gbGP * 0.45);
float gbDryPatch = smoothstep(0.34, 0.78, gbGd2 * 0.65 + gbGd1 * 0.35);
vec3 gbDrySoil = vec3(0.62, 0.56, 0.44);
diffuseColor.rgb = mix(diffuseColor.rgb, gbDrySoil, gbDryPatch * 0.20);
float gbGdShade = 0.94 + gbGd0 * 0.11 + gbGd1 * 0.10;
diffuseColor.rgb *= clamp(gbGdShade, 0.86, 1.11);
float gbGdBump = gbGd0 * 0.55 + gbGd1 * 0.45;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
float gbGDistFade = mix(0.25, 1.0, smoothstep(95.0, 5.0, length(vViewPosition)));
if (gbGDistFade > 0.01) {
  vec3 gbGPosDx = dFdx(vViewPosition);
  vec3 gbGPosDy = dFdy(vViewPosition);
  float gbGHDx = dFdx(gbGdBump);
  float gbGHDy = dFdy(gbGdBump);
  vec3 gbGR1 = cross(gbGPosDy, normal);
  vec3 gbGR2 = cross(normal, gbGPosDx);
  float gbGDet = dot(gbGPosDx, gbGR1);
  if (abs(gbGDet) > 1e-6) {
    vec3 gbGSurfGrad = sign(gbGDet) * (gbGHDx * gbGR1 + gbGHDy * gbGR2);
    normal = normalize(abs(gbGDet) * normal - gbGSurfGrad * (0.14 * gbGDistFade));
  }
}`);
  });
  if (prevKey) appendProgramCacheKey(mat, `gb-gnd2-${key}`);
  else mat.customProgramCacheKey = () => `gb-gnd2-${key}`;
  mat.needsUpdate = true;
  return mat;
}

/**
 * Enrichit un matériau de toiture tuiles canal avec patine world-space,
 * nuance chaud/froid des tuiles et ombrage sous les débords.
 */
export function enhanceGameRoofMaterial(mat, { key = 'roof' } = {}) {
  if (!mat || mat.userData?.gbRoofEnhanced) return mat;
  mat.userData.gbRoofEnhanced = true;
  mat.bumpScale = Math.max(mat.bumpScale || 0, 0.13);

  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  chainOnBeforeCompile(mat, shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', WORLD_POS_VERT_COMMON)
      .replace('#include <project_vertex>', WORLD_POS_VERT_PROJ);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAG_NOISE_COMMON)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
vec2 gbRP = mod(vGbWorldPos.xz, 256.0);
float gbTileVar = gbNoise2(gbRP * 2.6);
float gbMoss = gbNoise2(gbRP * 0.65);
float gbNY = normalize(vGbWorldNormal).y;
float gbV = (gbTileVar - 0.5) * 0.7 + (gbMoss - 0.5) * 0.5;
vec3 gbHue = vec3(1.06 + gbV * 0.09, 1.00 + gbV * 0.03, 0.94 - gbV * 0.06);
float gbMossShade = mix(0.89, 1.07, smoothstep(0.20, 0.80, gbMoss));
float gbEaveAo = mix(0.80, 1.05, smoothstep(-0.30, 0.25, gbNY));
diffuseColor.rgb *= gbHue * gbMossShade * gbEaveAo;`);
  });
  if (prevKey) appendProgramCacheKey(mat, `gb-roof2-${key}`);
  else mat.customProgramCacheKey = () => `gb-roof2-${key}`;
  mat.needsUpdate = true;
  return mat;
}

/**
 * Vitrage AAA à parallaxe intérieure 3D (stores, vitrines, profondeur de pièce)
 * et reflets ciel réalistes selon la loi de Fresnel Schlick.
 */
export function enhanceGameGlassMaterial(mat, {
  variant = 'residential',
  nightUniform = { value: 0 },
  key = null,
} = {}) {
  if (!mat || mat.userData?.gbGlassEnhanced) return { mat, nightUniform };
  mat.userData.gbGlassEnhanced = true;
  mat.userData.nightUniform = nightUniform;
  mat.roughness = 0.07;
  mat.metalness = 0.18;
  mat.envMapIntensity = 2.15;

  const isShop = variant === 'shopfront';
  const cellW = isShop ? '2.6' : '1.45';
  const cellH = isShop ? '2.8' : '2.6';
  const suffix = `gb-glass-${key || variant}`;

  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  chainOnBeforeCompile(mat, shader => {
    shader.uniforms.uGbNightGlow = nightUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', WORLD_POS_VERT_COMMON)
      .replace('#include <project_vertex>', WORLD_POS_VERT_PROJ);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${FRAG_NOISE_COMMON}\nuniform float uGbNightGlow;`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
vec3 gbN = normalize(vGbWorldNormal);
vec3 gbV = normalize(cameraPosition - vGbWorldPos);
vec3 gbT = abs(gbN.y) < 0.92 ? normalize(cross(vec3(0.0, 1.0, 0.0), gbN)) : vec3(1.0, 0.0, 0.0);
float gbUW = mod(dot(vGbWorldPos, gbT), 256.0);
float gbVW = mod(vGbWorldPos.y, 256.0);
vec2 gbCellSz = vec2(${cellW}, ${cellH});
vec2 gbCell = floor(vec2(gbUW, gbVW) / gbCellSz);
vec2 gbUvIn = fract(vec2(gbUW, gbVW) / gbCellSz);
float gbRnd = gbHash21(gbCell);
float gbRnd2 = gbHash21(gbCell + 17.3);

float gbVZ = max(0.25, abs(dot(gbV, gbN)));
vec3 gbB = cross(gbN, gbT);
vec2 gbPOff = vec2(dot(-gbV, gbT), dot(-gbV, gbB)) * (0.55 / gbVZ);
vec2 gbRoomUv = clamp(gbUvIn + gbPOff * 0.35, 0.0, 1.0);

vec3 gbRoomCol = mix(vec3(0.025, 0.042, 0.068), vec3(0.11, 0.095, 0.075), gbRnd * 0.72);
if (gbRoomUv.y > 0.78) {
  gbRoomCol = mix(gbRoomCol, vec3(0.19, 0.16, 0.13), 0.55);
}
${isShop ? /* glsl */`
// Vitrines commerciales : étagères illuminées et profondeur boutique
float gbShelf = smoothstep(0.08, 0.0, abs(fract(gbRoomUv.y * 3.2) - 0.5));
float gbDisplay = step(0.18, gbRoomUv.x) * step(gbRoomUv.x, 0.86) * step(0.18, gbRoomUv.y) * step(gbRoomUv.y, 0.76);
gbRoomCol = mix(gbRoomCol, vec3(0.26, 0.22, 0.17), gbShelf * gbDisplay * 0.75);
float gbSpot = exp(-pow((gbRoomUv.x - 0.5) * 2.4, 2.0)) * smoothstep(0.15, 0.92, gbRoomUv.y);
gbRoomCol += vec3(0.16, 0.12, 0.08) * gbSpot * 0.65;
` : /* glsl */`
// Fenêtres résidentielles : stores vénitiens ou voilages latéraux
if (gbRnd > 0.58) {
  float gbBlindH = step(0.46, gbRoomUv.y);
  float gbSlats = 0.74 + 0.26 * sin(gbRoomUv.y * 74.0);
  gbRoomCol = mix(gbRoomCol, vec3(0.22, 0.20, 0.17) * gbSlats, gbBlindH * 0.78);
} else if (gbRnd < 0.35) {
  float gbCurtain = smoothstep(0.28, 0.06, gbRoomUv.x) + smoothstep(0.72, 0.94, gbRoomUv.x);
  gbRoomCol = mix(gbRoomCol, vec3(0.26, 0.23, 0.19), clamp(gbCurtain, 0.0, 1.0) * 0.68);
}
`}
float gbEdgeVig = smoothstep(0.0, 0.14, gbUvIn.x) * smoothstep(1.0, 0.86, gbUvIn.x) * smoothstep(0.0, 0.14, gbUvIn.y) * smoothstep(1.0, 0.86, gbUvIn.y);
gbRoomCol *= mix(0.42, 1.0, gbEdgeVig);

float gbNdv = max(dot(gbN, gbV), 0.0);
float gbFres = 0.09 + 0.91 * pow(1.0 - gbNdv, 3.8);
vec3 gbReflDir = reflect(-gbV, gbN);
vec3 gbDaySky = mix(vec3(0.68, 0.80, 0.92), vec3(0.24, 0.46, 0.74), clamp(gbReflDir.y * 1.5 + 0.15, 0.0, 1.0));
vec3 gbDuskSky = mix(vec3(0.88, 0.56, 0.36), vec3(0.22, 0.24, 0.42), clamp(gbReflDir.y * 1.5 + 0.15, 0.0, 1.0));
float gbDuskMix = clamp(uGbNightGlow * 1.4, 0.0, 1.0);
vec3 gbReflSky = mix(gbDaySky, gbDuskSky, gbDuskMix);
float gbCloud = gbNoise2(mod(gbReflDir.xz * 2.5 + vGbWorldPos.xz * 0.015, 256.0));
gbReflSky += vec3(0.14, 0.15, 0.16) * smoothstep(0.48, 0.82, gbCloud) * (1.0 - gbDuskMix * 0.5);
gbReflSky *= mix(1.0, 0.28, smoothstep(0.55, 1.0, uGbNightGlow));

diffuseColor.rgb = mix(gbRoomCol, gbReflSky, clamp(gbFres, 0.0, 0.94));`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
float gbLitMask = ${isShop ? '0.82' : 'step(0.42, gbRnd) * (0.55 + 0.45 * gbRnd2)'};
vec3 gbWarmTint = ${isShop ? 'vec3(1.0, 0.88, 0.68)' : 'vec3(1.0, 0.76, 0.44)'};
float gbLampGrad = mix(0.45, 1.15, smoothstep(0.1, 0.85, gbRoomUv.y));
float gbGlowAmt = ${isShop ? '(0.20 + uGbNightGlow * 1.65)' : '(0.04 + uGbNightGlow * 2.00)'};
totalEmissiveRadiance += gbWarmTint * gbLitMask * gbLampGrad * gbGlowAmt;`);
  });
  if (prevKey) appendProgramCacheKey(mat, suffix);
  else mat.customProgramCacheKey = () => suffix;
  mat.needsUpdate = true;
  return { mat, nightUniform };
}

/**
 * Enrichit un matériau de haie taillée avec texture organique world-space multi-échelle
 * et ombrage profond entre les feuillages.
 */
export function enhanceGameHedgeMaterial(mat, { key = 'hedge' } = {}) {
  if (!mat || mat.userData?.gbHedgeEnhanced) return mat;
  mat.userData.gbHedgeEnhanced = true;

  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  chainOnBeforeCompile(mat, shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', WORLD_POS_VERT_COMMON)
      .replace('#include <project_vertex>', WORLD_POS_VERT_PROJ);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAG_NOISE_COMMON)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
vec3 gbNA = abs(normalize(vGbWorldNormal));
vec2 gbP = mod(gbNA.y > 0.7 ? vGbWorldPos.xz : (gbNA.x > gbNA.z ? vGbWorldPos.zy : vGbWorldPos.xy), 256.0);
float gbLeaf1 = gbNoise2(gbP * 8.5);
float gbLeaf2 = gbNoise2(gbP * 21.0);
float gbDapple = gbNoise2(mod(vGbWorldPos.xz, 256.0) * 1.2);
float gbDepth = clamp(gbLeaf1 * 0.55 + gbLeaf2 * 0.45, 0.0, 1.0);
float gbNY = normalize(vGbWorldNormal).y;
float gbCrevice = mix(0.42, 1.14, smoothstep(0.18, 0.85, gbDepth));
float gbTopSun = mix(0.86, 1.16, smoothstep(-0.2, 0.55, gbNY));
vec3 gbLeafHue = mix(vec3(0.86, 0.96, 0.82), vec3(1.10, 1.04, 0.88), gbDapple);
diffuseColor.rgb *= gbCrevice * gbTopSun * gbLeafHue;`);
  });
  if (prevKey) appendProgramCacheKey(mat, `gb-hedge-${key}`);
  else mat.customProgramCacheKey = () => `gb-hedge-${key}`;
  mat.needsUpdate = true;
  return mat;
}

let cachedShutterTex = null;
/** Textures partagées (albedo neutralisée teintable + bumpMap) de volets français à persiennes. */
export function getSharedShutterTextures(maxAniso = 8) {
  if (cachedShutterTex) return cachedShutterTex;
  const W = 256, H = 256;
  const cMap = document.createElement('canvas'); cMap.width = W; cMap.height = H;
  const cBump = document.createElement('canvas'); cBump.width = W; cBump.height = H;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');

  ctxM.fillStyle = '#e6e6e6';
  ctxM.fillRect(0, 0, W, H);
  ctxB.fillStyle = '#c8c8c8';
  ctxB.fillRect(0, 0, W, H);

  // Encadrement extérieur (montants gauche/droit + traverses haute/basse/centrale)
  ctxM.strokeStyle = '#ffffff';
  ctxM.lineWidth = 22;
  ctxM.strokeRect(11, 11, W - 22, H - 22);
  ctxB.strokeStyle = '#ececec';
  ctxB.lineWidth = 22;
  ctxB.strokeRect(11, 11, W - 22, H - 22);

  // Bordure intérieure ombrée
  ctxM.strokeStyle = '#9a9a9a';
  ctxM.lineWidth = 3;
  ctxM.strokeRect(23, 23, W - 46, H - 46);
  ctxB.strokeStyle = '#505050';
  ctxB.lineWidth = 4;
  ctxB.strokeRect(23, 23, W - 46, H - 46);

  // 18 lames de persiennes avec ombre portée sous chaque lame
  const innerTop = 26, innerBot = H - 26;
  const louverCount = 18;
  const step = (innerBot - innerTop) / louverCount;
  for (let i = 0; i < louverCount; i++) {
    const y = innerTop + i * step;
    const midY = H * 0.5;
    if (Math.abs(y + step * 0.5 - midY) < 10) continue; // traverse centrale
    ctxM.fillStyle = '#f2f2f2';
    ctxM.fillRect(26, y, W - 52, step * 0.58);
    ctxM.fillStyle = '#808080';
    ctxM.fillRect(26, y + step * 0.58, W - 52, step * 0.42);

    ctxB.fillStyle = '#e0e0e0';
    ctxB.fillRect(26, y, W - 52, step * 0.55);
    ctxB.fillStyle = '#383838';
    ctxB.fillRect(26, y + step * 0.55, W - 52, step * 0.45);
  }

  // Traverse médiane
  ctxM.fillStyle = '#ffffff';
  ctxM.fillRect(22, H * 0.5 - 9, W - 44, 18);
  ctxM.fillStyle = '#999999';
  ctxM.fillRect(22, H * 0.5 + 8, W - 44, 3);
  ctxB.fillStyle = '#f0f0f0';
  ctxB.fillRect(22, H * 0.5 - 9, W - 44, 18);

  // Pentures fer forgé sombres sur le côté gauche
  for (const hy of [38, H - 52]) {
    ctxM.fillStyle = '#363a40';
    ctxM.fillRect(10, hy, 78, 12);
    ctxB.fillStyle = '#ffffff';
    ctxB.fillRect(10, hy, 78, 12);
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = Math.min(8, maxAniso);
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = Math.min(8, maxAniso);
  bumpMap.userData.shared = true;

  cachedShutterTex = { map, bumpMap };
  return cachedShutterTex;
}

let cachedDoorTex = null;
/** Textures partagées de porte d'entrée moulurée à panneau bois et imposte vitrée 4 carreaux. */
export function getSharedDoorTextures(maxAniso = 8) {
  if (cachedDoorTex) return cachedDoorTex;
  const W = 256, H = 512;
  const cMap = document.createElement('canvas'); cMap.width = W; cMap.height = H;
  const cBump = document.createElement('canvas'); cBump.width = W; cBump.height = H;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');

  // Bois chêne/noyer chaud structuré
  ctxM.fillStyle = '#5a3b26';
  ctxM.fillRect(0, 0, W, H);
  ctxB.fillStyle = '#c8c8c8';
  ctxB.fillRect(0, 0, W, H);

  for (let x = 0; x < W; x += 6) {
    const tint = (Math.sin(x * 0.37) * 8) | 0;
    ctxM.fillStyle = `rgb(${88 + tint},${58 + Math.round(tint * 0.7)},${38 + Math.round(tint * 0.5)})`;
    ctxM.fillRect(x, 0, 5, H);
  }

  // Cadre extérieur sombre
  ctxM.strokeStyle = '#332014';
  ctxM.lineWidth = 22;
  ctxM.strokeRect(11, 11, W - 22, H - 22);
  ctxB.strokeStyle = '#f2f2f2';
  ctxB.lineWidth = 22;
  ctxB.strokeRect(11, 11, W - 22, H - 22);

  // Partie haute vitrée 4 carreaux (petits bois blancs)
  const gx = 42, gy = 40, gw = W - 84, gh = 180;
  ctxM.fillStyle = '#1d3242';
  ctxM.fillRect(gx, gy, gw, gh);
  const gGrad = ctxM.createLinearGradient(gx, gy, gx + gw, gy + gh);
  gGrad.addColorStop(0, 'rgba(180,220,248,0.34)');
  gGrad.addColorStop(0.55, 'rgba(40,65,90,0.08)');
  gGrad.addColorStop(1, 'rgba(15,25,36,0.45)');
  ctxM.fillStyle = gGrad;
  ctxM.fillRect(gx, gy, gw, gh);
  ctxB.fillStyle = '#303030';
  ctxB.fillRect(gx, gy, gw, gh);

  ctxM.strokeStyle = '#e5ded2';
  ctxM.lineWidth = 8;
  ctxM.strokeRect(gx, gy, gw, gh);
  ctxM.fillStyle = '#e5ded2';
  ctxM.fillRect(W * 0.5 - 4, gy, 8, gh);
  ctxM.fillRect(gx, gy + gh * 0.5 - 4, gw, 8);
  ctxB.fillStyle = '#d8d8d8';
  ctxB.fillRect(W * 0.5 - 4, gy, 8, gh);
  ctxB.fillRect(gx, gy + gh * 0.5 - 4, gw, 8);

  // Deux panneaux bois moulurés en partie basse
  for (const [px, pw] of [[36, 82], [138, 82]]) {
    const py = 258, ph = 186;
    ctxM.fillStyle = '#3c2516';
    ctxM.fillRect(px, py, pw, ph);
    ctxM.fillStyle = '#6c472f';
    ctxM.fillRect(px + 8, py + 8, pw - 16, ph - 16);
    ctxM.strokeStyle = '#855a3d';
    ctxM.lineWidth = 3;
    ctxM.strokeRect(px + 10, py + 10, pw - 20, ph - 20);

    ctxB.fillStyle = '#505050';
    ctxB.fillRect(px, py, pw, ph);
    ctxB.fillStyle = '#e8e8e8';
    ctxB.fillRect(px + 8, py + 8, pw - 16, ph - 16);
  }

  // Plinthe de protection métal brossé en bas + poignée laiton à droite
  ctxM.fillStyle = '#7e8690';
  ctxM.fillRect(22, H - 44, W - 44, 24);
  ctxB.fillStyle = '#ececec';
  ctxB.fillRect(22, H - 44, W - 44, 24);

  ctxM.fillStyle = '#e0b84e';
  ctxM.fillRect(W - 42, 232, 12, 34);
  ctxM.fillRect(W - 56, 244, 22, 8);
  ctxB.fillStyle = '#ffffff';
  ctxB.fillRect(W - 42, 232, 12, 34);

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = Math.min(8, maxAniso);
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = Math.min(8, maxAniso);
  bumpMap.userData.shared = true;

  cachedDoorTex = { map, bumpMap };
  return cachedDoorTex;
}

let cachedCladdingTex = null;
/** Textures partagées de bardage architectural métallique nervuré (bâtiments commerciaux). */
export function getSharedCladdingTextures(maxAniso = 8) {
  if (cachedCladdingTex) return cachedCladdingTex;
  const W = 256, H = 256;
  const cMap = document.createElement('canvas'); cMap.width = W; cMap.height = H;
  const cBump = document.createElement('canvas'); cBump.width = W; cBump.height = H;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');

  const ribs = 16;
  const rw = W / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * rw;
    ctxM.fillStyle = '#f4f6f8';
    ctxM.fillRect(x, 0, rw * 0.65, H);
    ctxM.fillStyle = '#d4dae0';
    ctxM.fillRect(x + rw * 0.65, 0, rw * 0.35, H);

    ctxB.fillStyle = '#eaeaea';
    ctxB.fillRect(x, 0, rw * 0.65, H);
    ctxB.fillStyle = '#484848';
    ctxB.fillRect(x + rw * 0.65, 0, rw * 0.35, H);
  }
  // Joints horizontaux de panneaux
  for (const y of [0, H * 0.5]) {
    ctxM.fillStyle = '#b4bcc4';
    ctxM.fillRect(0, y, W, 3);
    ctxB.fillStyle = '#303030';
    ctxB.fillRect(0, y, W, 3);
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 2);
  map.anisotropy = Math.min(8, maxAniso);
  map.userData.shared = true;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 2);
  bumpMap.anisotropy = Math.min(8, maxAniso);
  bumpMap.userData.shared = true;

  cachedCladdingTex = { map, bumpMap };
  return cachedCladdingTex;
}

let cachedGroundAoMat = null;
/** Décalcomanie d'occlusion ambiante douce au pied des bâtiments, haies et arbres. */
export function getSharedGroundAoMaterial() {
  if (cachedGroundAoMat && !cachedGroundAoMat.userData?.disposed) return cachedGroundAoMat;
  const N = 128;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const cx = N * 0.5, cy = N * 0.5;
  ctx.clearRect(0, 0, N, N);
  const g = ctx.createRadialGradient(cx, cy, N * 0.12, cx, cy, N * 0.49);
  g.addColorStop(0.0, 'rgba(14, 16, 18, 0.52)');
  g.addColorStop(0.55, 'rgba(14, 16, 18, 0.28)');
  g.addColorStop(1.0, 'rgba(14, 16, 18, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, N, N);

  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.userData.shared = true;

  cachedGroundAoMat = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  cachedGroundAoMat.userData.shared = true;
  return cachedGroundAoMat;
}
