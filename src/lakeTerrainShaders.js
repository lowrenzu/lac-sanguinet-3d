// Shaders du terrain principal, de l'horizon terrestre et de la surface d'eau du lac (extraits de src/main.js).
// Chaque fabrique reçoit explicitement ses textures/métadonnées et renvoie { uniforms, material }.
import * as THREE from 'three';
import { getWaterNormalTexture } from './waterNormalMap.js';

/**
 * 4 bandes rectangulaires propres autour du terrain principal (zéro diagonale parasite Earcut).
 */
export function buildSurroundGroundGeo({ xmin, zmin, W, D }) {
  const EXT = 130000, inset = 15;
  const x0 = xmin + inset, x1 = xmin + W - inset;
  const z0 = zmin + inset, z1 = zmin + D - inset;
  const rects = [
    [-EXT, x0, -EXT, EXT],
    [x1, EXT, -EXT, EXT],
    [x0, x1, -EXT, z0],
    [x0, x1, z1, EXT],
  ];
  const v = [], n = [];
  for (const [ax, bx, az, bz] of rects) {
    v.push(ax, 0, az,  ax, 0, bz,  bx, 0, bz,  ax, 0, az,  bx, 0, bz,  bx, 0, az);
    for (let k = 0; k < 6; k++) n.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return g;
}

/**
 * Matériau de l'horizon terrestre (forêt des Landes + océan Atlantique à l'ouest + orthophotos IGN + onde d'intro).
 */
export function createGroundMaterial({
  photoFlags, morphShared, landNoise, grassDetailTex,
  orthoWideTex, wideMeta,
  orthoSangTex, sangMeta,
  orthoSouthTex, southMeta,
  orthoNorthTex, northMeta,
}) {
  const groundU = {
    ...photoFlags,
    ...morphShared,
    uNoise: { value: landNoise },
    uGrassDetail: { value: grassDetailTex },
    uHasGrassDetail: { value: 0 },
    uOrthoWide: { value: orthoWideTex },
    uWideOrigin: { value: new THREE.Vector2(wideMeta.x0, wideMeta.z0) },
    uWideSize: { value: new THREE.Vector2(wideMeta.W, wideMeta.D) },
    uOrthoSanguinet: { value: orthoSangTex },
    uSangOrigin: { value: new THREE.Vector2(sangMeta.x0, sangMeta.z0) },
    uSangSize: { value: new THREE.Vector2(sangMeta.W, sangMeta.D) },
    uOrthoSouth: { value: orthoSouthTex },
    uSouthOrigin: { value: new THREE.Vector2(southMeta.x0, southMeta.z0) },
    uSouthSize: { value: new THREE.Vector2(southMeta.W, southMeta.D) },
    uOrthoNorth: { value: orthoNorthTex },
    uNorthOrigin: { value: new THREE.Vector2(northMeta.x0, northMeta.z0) },
    uNorthSize: { value: new THREE.Vector2(northMeta.W, northMeta.D) },
    uPhotoLand: { value: 0.0 },
  };
  const groundMat = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.FrontSide });
  groundMat.customProgramCacheKey = () => 'landes-surround-ground-v2';
  groundMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, groundU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vW;
uniform sampler2D uNoise, uGrassDetail, uOrthoWide, uOrthoSanguinet, uOrthoSouth, uOrthoNorth;
uniform vec2 uWideOrigin, uWideSize, uSangOrigin, uSangSize, uSouthOrigin, uSouthSize, uNorthOrigin, uNorthSize;
uniform float uPhotoLand, uHasGrassDetail;
uniform float uHasSang, uHasSouth, uHasNorth, uMorph, uMorphRadius;
vec3 srgbG(vec3 c) { return pow(c, vec3(2.2)); }`)
      .replace('#include <map_fragment>', `
        mat2 R = mat2(0.8, -0.6, 0.6, 0.8);
        mat2 R2 = mat2(-0.5299, 0.8480, -0.8480, -0.5299);
        float w1 = texture2D(uNoise, vW.xz / 4300.0).r;
        float w2 = texture2D(uNoise, R2 * vW.xz / 3700.0 + 0.41).r;
        vec2 wpG = vW.xz + vec2(w1 - 0.5, w2 - 0.5) * 620.0;
        float n1 = texture2D(uNoise, wpG / 2350.0).r;
        float n2 = texture2D(uNoise, R * wpG / 610.0 + 0.37).r;
        float n3 = texture2D(uNoise, R2 * wpG / 165.0 + 0.71).r;
        // Palette landaise ensoleillée & lisible (strictement synchronisée avec createLakebedMaterial)
        vec3 pineDark = srgbG(vec3(0.24, 0.37, 0.20));
        vec3 pineMid  = srgbG(vec3(0.35, 0.48, 0.27));
        vec3 clearing = srgbG(vec3(0.56, 0.57, 0.37));
        vec3 gcol = mix(pineDark, pineMid, smoothstep(0.20, 0.80, n1 * 0.55 + n2 * 0.45));
        gcol = mix(gcol, clearing, smoothstep(0.68, 0.90, n1 * 0.58 + n2 * 0.42) * 0.52);
        gcol *= 0.90 + 0.20 * n3;

        // Sol PBR lawn_meadow continu sur l'est de Sanguinet (au-delà du bord x=5232 de la grille lac)
        float camDistSang = length(cameraPosition - vW);
        float sangOuterMask = smoothstep(2700.0, 2820.0, vW.x) * (1.0 - smoothstep(5620.0, 5780.0, vW.x))
                            * smoothstep(-1980.0, -1860.0, vW.z) * (1.0 - smoothstep(1450.0, 1600.0, vW.z));
        if (uHasGrassDetail > 0.5 && sangOuterMask > 0.005 && camDistSang < 1250.0) {
          float grassCloseG = (1.0 - smoothstep(420.0, 1250.0, camDistSang)) * sangOuterMask;
          vec3 gA = texture2D(uGrassDetail, vW.xz / 6.0).rgb;
          vec3 gB = texture2D(uGrassDetail, (R * vW.xz) / 15.9 + vec2(0.37, 0.19)).rgb;
          float blendW = 0.5 + 0.35 * sin(vW.x * 0.095 + vW.z * 0.068) * cos(vW.z * 0.082 - vW.x * 0.044);
          vec3 colW = mix(gA, gB, clamp(blendW, 0.15, 0.85));
          float macro = 0.5 + 0.5 * (0.62 * sin(vW.x * 0.042 + sin(vW.z * 0.029) * 1.4) + 0.38 * cos(vW.z * 0.051 - vW.x * 0.024));
          colW *= mix(vec3(0.88, 0.94, 0.84), vec3(1.16, 1.13, 0.96), smoothstep(0.18, 0.82, macro));
          float mFineG = texture2D(uNoise, R2 * vW.xz / 2.8 + 0.61).r;
          float lawnCellG = texture2D(uNoise, R * vW.xz / 46.0 + 0.21).r;
          vec3 qMeadowG = colW * srgbG(vec3(0.812, 0.878, 0.635)) * (0.94 + 0.12 * mFineG) * mix(vec3(0.94, 0.98, 0.92), vec3(1.07, 1.03, 0.93), lawnCellG);
          gcol = mix(gcol, qMeadowG, grassCloseG * 0.95);
        }

        // West of the Atlantic coastline (~x = -9050 m), transition horizon fallback to natural Atlantic Ocean water (not green forest)
        float oceanCoastX = -9050.0 + vW.z * 0.055;
        float oceanMask = smoothstep(oceanCoastX + 350.0, oceanCoastX - 450.0, vW.x);
        float oceanOffshore = smoothstep(oceanCoastX - 1500.0, oceanCoastX - 24000.0, vW.x);
        vec3 oceanNear = mix(srgbG(vec3(0.08, 0.22, 0.35)), srgbG(vec3(0.05, 0.17, 0.29)), smoothstep(0.0, 1.0, n1 * 0.6 + n2 * 0.4));
        vec3 oceanFar  = srgbG(vec3(0.22, 0.42, 0.58));
        float grazingOcean = pow(1.0 - clamp((cameraPosition.y - vW.y) / max(length(cameraPosition - vW), 1.0), 0.0, 1.0), 3.0);
        vec3 oceanDeep = mix(oceanNear, oceanFar, oceanOffshore * 0.72) * (0.95 + 0.10 * n3 * (1.0 - oceanOffshore));
        oceanDeep = mix(oceanDeep, srgbG(vec3(0.50, 0.68, 0.84)), grazingOcean * 0.55);
        gcol = mix(gcol, oceanDeep, oceanMask);

        vec2 wg = (vW.xz - uWideOrigin) / uWideSize;
        float edgeDist = min(
          min(vW.x - uWideOrigin.x, uWideOrigin.x + uWideSize.x - vW.x),
          min(vW.z - uWideOrigin.y, uWideOrigin.y + uWideSize.y - vW.z)
        );
        float edgeWarp = (n1 - 0.5) * 700.0 + (n2 - 0.5) * 200.0;
        float wideFade = smoothstep(100.0, 1800.0, edgeDist + edgeWarp) * uPhotoLand * (1.0 - sangOuterMask);
        vec3 widePhoto = gcol;
        float microFactorG = 1.0;
        if (wideFade > 0.003) {
          widePhoto = texture2D(uOrthoWide, clamp(wg, 0.001, 0.999), -0.25).rgb;

          vec2 sg = (vW.xz - uSangOrigin) / uSangSize;
          float inSang = step(0.0, sg.x) * step(sg.x, 1.0) * step(0.0, sg.y) * step(sg.y, 1.0) * uHasSang;
          if (inSang > 0.0) {
            float sangEdge = min(min(vW.x - uSangOrigin.x, uSangOrigin.x + uSangSize.x - vW.x), min(vW.z - uSangOrigin.y, uSangOrigin.y + uSangSize.y - vW.z));
            widePhoto = mix(widePhoto, texture2D(uOrthoSanguinet, clamp(sg, 0.001, 0.999), -0.25).rgb, inSang * smoothstep(0.0, 80.0, sangEdge));
          }

          vec2 sog = (vW.xz - uSouthOrigin) / uSouthSize;
          float inSouth = step(0.0, sog.x) * step(sog.x, 1.0) * step(0.0, sog.y) * step(sog.y, 1.0) * uHasSouth;
          if (inSouth > 0.0) {
            float southEdge = min(min(vW.x - uSouthOrigin.x, uSouthOrigin.x + uSouthSize.x - vW.x), min(vW.z - uSouthOrigin.y, uSouthOrigin.y + uSouthSize.y - vW.z));
            widePhoto = mix(widePhoto, texture2D(uOrthoSouth, clamp(sog, 0.001, 0.999), -0.25).rgb, inSouth * smoothstep(0.0, 120.0, southEdge));
          }

          vec2 nog = (vW.xz - uNorthOrigin) / uNorthSize;
          float inNorth = step(0.0, nog.x) * step(nog.x, 1.0) * step(0.0, nog.y) * step(nog.y, 1.0) * uHasNorth;
          if (inNorth > 0.0) {
            float northEdge = min(min(vW.x - uNorthOrigin.x, uNorthOrigin.x + uNorthSize.x - vW.x), min(vW.z - uNorthOrigin.y, uNorthOrigin.y + uNorthSize.y - vW.z));
            widePhoto = mix(widePhoto, texture2D(uOrthoNorth, clamp(nog, 0.001, 0.999), -0.25).rgb, inNorth * smoothstep(0.0, 120.0, northEdge));
          }

          float camDistG = length(cameraPosition - vW);
          float closeG = 1.0 - smoothstep(350.0, 2200.0, camDistG);
          float inHiG = max(inSang, max(inSouth, inNorth));
          if (inHiG < 0.98 && closeG > 0.55) {
            vec2 wDx = vec2(1.0 / 6144.0, 0.0), wDy = vec2(0.0, 1.0 / 6396.0);
            vec3 wBlur = 0.25 * (
              texture2D(uOrthoWide, clamp(wg + wDx, 0.001, 0.999)).rgb +
              texture2D(uOrthoWide, clamp(wg - wDx, 0.001, 0.999)).rgb +
              texture2D(uOrthoWide, clamp(wg + wDy, 0.001, 0.999)).rgb +
              texture2D(uOrthoWide, clamp(wg - wDy, 0.001, 0.999)).rgb
            );
            widePhoto = clamp(widePhoto + (widePhoto - wBlur) * (0.38 * (1.0 - inHiG) * smoothstep(0.55, 0.95, closeG)), vec3(0.0), vec3(1.5));
          }
          if (closeG > 0.01) {
            float nCanopyG = texture2D(uNoise, R * vW.xz / 14.0 + 0.43).r;
            float nMicroG = texture2D(uNoise, R * R * vW.xz / 3.2 + 0.19).r;
            microFactorG = mix(1.0, (0.91 + 0.18 * nCanopyG) * (0.95 + 0.10 * nMicroG), closeG);
          }
        }
        diffuseColor.rgb = mix(gcol, widePhoto * microFactorG, wideFade);
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uPortalLake > 0.002) {
  float lakeCovP = smoothstep(0.03, 0.58, m) * smoothstep(0.02, 0.95, rawDep);
  if (lakeCovP > 0.005) {
    float kDepP = clamp(rawDep / 22.0, 0.0, 1.0);
    float ca1P = catonVnoise(vW.xz / 340.0 + vec2(0.35, -0.12) * uTime);
    float ca2P = catonVnoise(vW.xz / 520.0 + vec2(-0.20, 0.18) * uTime);
    float causticP = 0.86 + ca1P * ca2P * 0.55 * (1.0 - kDepP * 0.60);
    float nSwP = texture2D(uNoise, vW.xz / 1400.0).r;
    float hDistP = length(vW.xz - vec2(3950.0, -880.0)) * 0.72 + (22.0 - rawDep) * 95.0 + (nSwP - 0.5) * 420.0;
    float waveFrontP = fract(uTime / 9.5) * 16200.0 - 1200.0;
    float swellP = exp(-abs(hDistP - waveFrontP) / 700.0) * 0.28;
    vec3 shColP = catonSrgb(vec3(0.306, 0.627, 0.831));
    vec3 dpColP = catonSrgb(vec3(0.024, 0.133, 0.290));
    vec3 crColP = catonSrgb(vec3(0.808, 0.918, 1.0));
    vec3 bodyP = mix(mix(shColP, dpColP, pow(kDepP, 0.80)) * causticP * 0.56, crColP * 0.68, clamp(swellP, 0.0, 1.0));
    float fwDP = max(fwidth(rawDep), 0.014);
    float iso2P  = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 2.0) / fwDP);
    float iso5P  = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 5.0) / fwDP);
    float iso10P = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 10.0) / fwDP);
    float iso15P = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 15.0) / fwDP);
    float iso19P = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 19.0) / fwDP);
    float shoreLineP = (1.0 - smoothstep(0.45, 1.75, abs(sd - 1.4) / max(fwidth(sd), 0.25))) * 0.58;
    float isoStrokeP = clamp(max(max(shoreLineP, max(iso2P * 0.52, iso5P * 0.60)), max(iso10P * 0.68, max(iso15P * 0.74, iso19P * 0.80))), 0.0, 1.0);
    bodyP = mix(bodyP, catonSrgb(vec3(0.624, 0.824, 0.961)), isoStrokeP);
    vec2 relPitP = normalize(vW.xz - vec2(-1150.0, -380.0));
    vec2 relBayP = normalize(vW.xz - vec2(-350.0, -450.0));
    float c2P  = pow(max(dot(relBayP, vec2(cos(uTime * 0.37 + 0.4), sin(uTime * 0.37 + 0.4))), 0.0), 34.0);
    float c5P  = pow(max(dot(relBayP, vec2(cos(uTime * -0.31 + 2.1), sin(uTime * -0.31 + 2.1))), 0.0), 30.0);
    float c10P = pow(max(dot(relPitP, vec2(cos(uTime * 0.27 + 4.0), sin(uTime * 0.27 + 4.0))), 0.0), 26.0);
    float c15P = pow(max(dot(relPitP, vec2(cos(uTime * -0.24 + 1.2), sin(uTime * -0.24 + 1.2))), 0.0), 22.0);
    float c19P = pow(max(dot(relPitP, vec2(cos(uTime * 0.21 + 3.3), sin(uTime * 0.21 + 3.3))), 0.0), 18.0);
    float cometP = clamp(iso2P * c2P + iso5P * c5P + iso10P * c10P + iso15P * c15P + iso19P * c19P, 0.0, 1.0);
    bodyP += catonSrgb(vec3(0.90, 0.96, 1.0)) * cometP * 0.85;
    totalEmissiveRadiance += bodyP * lakeCovP * uPortalLake;
  }
}
`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        #ifdef USE_FOG
          float farDistG = length(cameraPosition - vW);
          float farOceanG = smoothstep(-8700.0, -9500.0, vW.x);
          float farDistFade = smoothstep(mix(20000.0, 14000.0, farOceanG), mix(86000.0, 58000.0, farOceanG), farDistG);
          float farBoxFade = smoothstep(76000.0, 122000.0, max(abs(vW.x), abs(vW.z)));
          float horizonFadeG = clamp(max(farDistFade * farDistFade * (3.0 - 2.0 * farDistFade), farBoxFade), 0.0, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, horizonFadeG);
        #else
          float horizonFadeG = 0.0;
        #endif
        if (uMorph < 0.999) {
          float wn1G = texture2D(uNoise, vW.xz / 1400.0).r;
          float wn2G = texture2D(uNoise, vW.xz / 340.0 + 0.37).r;
          float rWaveG = length(vW.xz - vec2(1200.0, -650.0)) + (wn1G - 0.5) * 620.0 + (wn2G - 0.5) * 190.0;
          float horizonSyncG = horizonFadeG * smoothstep(0.32, 0.38, uMorph);
          float revG = clamp(max(max(smoothstep(uMorphRadius + 460.0, uMorphRadius - 460.0, rWaveG), smoothstep(0.88, 1.0, uMorph)), horizonSyncG), 0.0, 1.0);
          float rimG = exp(-abs(rWaveG - uMorphRadius) / 260.0) * (1.0 - smoothstep(0.86, 1.0, uMorph)) * (1.0 - horizonFadeG);
          vec3 voidSrgbG = vec3(6.0 / 255.0, 15.0 / 255.0, 26.0 / 255.0);
          gl_FragColor.rgb = mix(voidSrgbG, gl_FragColor.rgb, revG)
            + vec3(0.96, 0.84, 0.54) * rimG * 0.14 * smoothstep(0.02, 0.70, revG);
        }
      `);
  };
  return { groundU, groundMat };
}

/**
 * Matériau du fond du lac et des rives : normales bathymétriques cubiques B-spline, Beer-Lambert spectral,
 * caustiques chromatiques, isobathes analytiques, orthophotos IGN multi-échelles et onde d'intro.
 */
export function createLakebedMaterial({
  photoFlags, morphShared,
  dataTex, gourgueTex, biomeTex, maskTex, rampTex, landNoise, grassDetailTex,
  xmin, zmin, W, D, uNVec, gourgueMeta, DMAX,
  orthoTex, orthoWideTex, orthoSangTex, orthoPortsTex, orthoSouthTex, orthoNorthTex,
  wideMeta, sangMeta, portsMeta, southMeta, northMeta,
  exag, uCellU, waterDelta,
}) {
  const uniforms = {
    ...photoFlags,
    ...morphShared,
    uData: { value: dataTex }, uDataGourgue: { value: gourgueTex }, uBiome: { value: biomeTex },
    uMask: { value: maskTex }, uRamp: { value: rampTex }, uNoise: { value: landNoise },
    uOrigin: { value: new THREE.Vector2(xmin, zmin) }, uSize: { value: new THREE.Vector2(W, D) }, uN: { value: uNVec },
    uGourgueOrigin: { value: new THREE.Vector2(gourgueMeta.xmin, gourgueMeta.zmin) },
    uGourgueSize: { value: new THREE.Vector2((gourgueMeta.nx - 1) * gourgueMeta.cell, (gourgueMeta.nz - 1) * gourgueMeta.cell) },
    uGourgueN: { value: new THREE.Vector2(gourgueMeta.nx, gourgueMeta.nz) },
    uZoneMask: { value: new THREE.Vector3(1, 0, 0) },
    uDMax: { value: DMAX }, uLines: { value: 1 }, uAbsorb: { value: 0.12 }, uDebug: { value: 0 },
    uOrtho: { value: orthoTex }, uOrthoWide: { value: orthoWideTex },
    uOrthoSanguinet: { value: orthoSangTex }, uOrthoPorts: { value: orthoPortsTex },
    uOrthoSouth: { value: orthoSouthTex }, uOrthoNorth: { value: orthoNorthTex },
    uGrassDetail: { value: grassDetailTex }, uHasGrassDetail: { value: 0 },
    uWideOrigin: { value: new THREE.Vector2(wideMeta.x0, wideMeta.z0) },
    uWideSize: { value: new THREE.Vector2(wideMeta.W, wideMeta.D) },
    uSangOrigin: { value: new THREE.Vector2(sangMeta.x0, sangMeta.z0) },
    uSangSize: { value: new THREE.Vector2(sangMeta.W, sangMeta.D) },
    uPortsOrigin: { value: new THREE.Vector2(portsMeta.x0, portsMeta.z0) },
    uPortsSize: { value: new THREE.Vector2(portsMeta.W, portsMeta.D) },
    uSouthOrigin: { value: new THREE.Vector2(southMeta.x0, southMeta.z0) },
    uSouthSize: { value: new THREE.Vector2(southMeta.W, southMeta.D) },
    uNorthOrigin: { value: new THREE.Vector2(northMeta.x0, northMeta.z0) },
    uNorthSize: { value: new THREE.Vector2(northMeta.W, northMeta.D) },
    uPhotoLand: { value: 0.0 }, uPhotoWater: { value: 0.4 },
    uMode: { value: 2 }, // 0 = Bathymétrie, 1 = Naturel, 2 = Hybride IGN
    uNatMix: { value: 0 }, uHybMix: { value: 1 },
    uExag: { value: exag }, uCell: uCellU, uWaterDelta: { value: waterDelta }, uLakeOnly: { value: 0 }, uWire: { value: 0 }, uDry: { value: 0 },
    uTime: { value: 0 }, uCaustics: { value: 1 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5) },
    uSunCol: { value: new THREE.Color('#fff6e8') },
    // Ouverture (src/introSequence.js) : relief géologique du fond découvert et exagération supplémentaire calculée sur le GPU
    // (le recalcul CPU des 1,19 M sommets coûte ~10 ms par image). Valent 0 hors de l'intro.
    uIntroDry: { value: 0 }, uExagBoost: { value: 0 }, uPortalLake: { value: 0 },
  };

  const bedMat = new THREE.MeshPhongMaterial({ color: '#ffffff', specular: '#18242e', shininess: 20, side: THREE.FrontSide });
  bedMat.forceSinglePass = true;
  bedMat.customProgramCacheKey = () => 'lakebed-bathy-hybrid-v2';
  bedMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;\nvarying vec3 vWN;\nattribute float aYSlope;\nuniform float uExagBoost;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += aYSlope * uExagBoost;\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vW;
varying vec3 vWN;
uniform sampler2D uData, uDataGourgue, uBiome, uMask, uNoise, uOrtho, uOrthoWide, uOrthoSanguinet, uOrthoPorts, uOrthoSouth, uOrthoNorth, uGrassDetail;
uniform float uHasOrtho, uHasSang, uHasPorts, uHasSouth, uHasNorth, uHasGrassDetail;
uniform float uPhotoLand, uPhotoWater, uMode, uNatMix, uHybMix, uExag, uCell, uTime, uCaustics, uWaterDelta, uLakeOnly, uWire, uDry, uMorph, uMorphRadius, uFillGlow, uIntroDry, uPortalLake;
uniform vec2 uOrigin, uSize, uN, uWideOrigin, uWideSize, uSangOrigin, uSangSize, uPortsOrigin, uPortsSize, uSouthOrigin, uSouthSize, uNorthOrigin, uNorthSize, uGourgueOrigin, uGourgueSize, uGourgueN;
uniform float uDMax, uLines, uDebug, uAbsorb;
uniform vec3 uSunDir, uSunCol, uZoneMask;

vec3 catonSrgb(vec3 c) { return pow(c, vec3(2.2)); }
float catonHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
// Digue de Beau-Rivage : axe relevé sur la photo IGN (le même que src/ports.js, DIKES)
float dikeSegDist(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  return length(p - a - ab * t);
}
float catonVnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(catonHash21(i), catonHash21(i + vec2(1.0, 0.0)), f.x),
    mix(catonHash21(i + vec2(0.0, 1.0)), catonHash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

// Exact 4-tap GPU cubic B-spline filter (C2-smooth curved isobaths & slopes, eliminates 10 m bilinear diamonds)
float sampleCubicR(sampler2D tex, vec2 uv, vec2 res) {
  vec2 tc = uv * res - 0.5;
  vec2 p = floor(tc);
  vec2 f = tc - p;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 omf = 1.0 - f;
  vec2 w0 = (omf * omf * omf) / 6.0;
  vec2 w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
  vec2 w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 t0 = (p - 0.5 + w1 / g0) / res;
  vec2 t1 = (p + 1.5 + w3 / g1) / res;
  float r00 = texture2D(tex, vec2(t0.x, t0.y)).r;
  float r10 = texture2D(tex, vec2(t1.x, t0.y)).r;
  float r01 = texture2D(tex, vec2(t0.x, t1.y)).r;
  float r11 = texture2D(tex, vec2(t1.x, t1.y)).r;
  return (r00 * g0.x + r10 * g1.x) * g0.y + (r01 * g0.x + r11 * g1.x) * g1.y;
}

float sampleDepthFast(vec2 wxz) {
  vec2 g0 = (wxz - uOrigin) / uSize;
  vec2 uv0 = (g0 * (uN - 1.0) + 0.5) / uN;
  float res = max(texture2D(uData, uv0).r, 0.0);
  float edge = min(min(wxz.x - uGourgueOrigin.x, uGourgueOrigin.x + uGourgueSize.x - wxz.x),
                   min(wxz.y - uGourgueOrigin.y, uGourgueOrigin.y + uGourgueSize.y - wxz.y));
  if (edge > 0.0) {
    vec2 gg = (wxz - uGourgueOrigin) / uGourgueSize;
    vec2 uvg = (clamp(gg, 0.0, 1.0) * (uGourgueN - 1.0) + 0.5) / uGourgueN;
    res = mix(res, max(texture2D(uDataGourgue, uvg).r, 0.0), smoothstep(0.0, 140.0, edge));
  }
  return res;
}

float sampleDepthHi(vec2 wxz) {
  vec2 g0 = (wxz - uOrigin) / uSize;
  vec2 uv0 = (g0 * (uN - 1.0) + 0.5) / uN;
  float res = max(sampleCubicR(uData, uv0, uN), 0.0);
  float edge = min(min(wxz.x - uGourgueOrigin.x, uGourgueOrigin.x + uGourgueSize.x - wxz.x),
                   min(wxz.y - uGourgueOrigin.y, uGourgueOrigin.y + uGourgueSize.y - wxz.y));
  if (edge > 0.0) {
    vec2 gg = (wxz - uGourgueOrigin) / uGourgueSize;
    vec2 uvg = (clamp(gg, 0.0, 1.0) * (uGourgueN - 1.0) + 0.5) / uGourgueN;
    float dHi = max(sampleCubicR(uDataGourgue, uvg, uGourgueN), 0.0);
    res = mix(res, dHi, smoothstep(0.0, 140.0, edge));
  }
  return res;
}

float evalZoneAlpha(vec2 wxz, float noise) {
  if (uZoneMask.x >= 0.999) return 1.0;
  vec2 bC = (wxz - vec2(4200.0, -560.0)) / vec2(1580.0, 1020.0);
  float mBay = 1.0 - smoothstep(0.76, 1.0, length(bC) + (noise - 0.5) * 0.07);
  vec2 vC = (wxz - vec2(1900.0, -1100.0)) / vec2(1520.0, 760.0);
  float mVal = 1.0 - smoothstep(0.76, 1.0, length(vC) + (noise - 0.5) * 0.07);
  return clamp(max(uZoneMask.x, max(uZoneMask.y * mBay, uZoneMask.z * mVal)), 0.0, 1.0);
}

vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
vec3 evalDepthRamp(float depVal) {
  float d = clamp(depVal * (22.0 / max(uDMax, 0.001)), 0.0, 22.0);
  vec3 c = vec3(0.9294, 0.8784, 0.6980);
  if (d < 0.7)       c = mix(vec3(0.9294, 0.8784, 0.6980), vec3(0.7098, 0.8902, 0.8000), d / 0.7);
  else if (d < 1.6)  c = mix(vec3(0.7098, 0.8902, 0.8000), vec3(0.3451, 0.7804, 0.7961), (d - 0.7) / 0.9);
  else if (d < 3.0)  c = mix(vec3(0.3451, 0.7804, 0.7961), vec3(0.1333, 0.6039, 0.7608), (d - 1.6) / 1.4);
  else if (d < 5.5)  c = mix(vec3(0.1333, 0.6039, 0.7608), vec3(0.0706, 0.4275, 0.6588), (d - 3.0) / 2.5);
  else if (d < 9.0)  c = mix(vec3(0.0706, 0.4275, 0.6588), vec3(0.0392, 0.2824, 0.5255), (d - 5.5) / 3.5);
  else if (d < 14.0) c = mix(vec3(0.0392, 0.2824, 0.5255), vec3(0.0235, 0.1686, 0.3725), (d - 9.0) / 5.0);
  else               c = mix(vec3(0.0235, 0.1686, 0.3725), vec3(0.0118, 0.0706, 0.1725), (d - 14.0) / 8.0);
  return srgb(c);
}
float isoline(float v, float period, float halfWidthPx) {
  float w = max(fwidth(v) / period, 1e-6);
  float distPx = abs(fract(v / period + 0.5) - 0.5) / w;
  return 1.0 - smoothstep(max(halfWidthPx - 0.55, 0.0), halfWidthPx + 0.55, distPx);
}
float wireGrid(vec2 p, float stepM, float halfPx) {
  vec2 coord = p / stepM;
  vec2 fw = max(fwidth(coord), vec2(1e-5));
  vec2 grid = abs(fract(coord - 0.5) - 0.5) / fw;
  float d = min(grid.x, grid.y);
  float lodFade = 1.0 - smoothstep(0.22, 0.55, max(fw.x, fw.y));
  return (1.0 - smoothstep(max(halfPx - 0.45, 0.0), halfPx + 0.55, d)) * lodFade;
}`)
      .replace('#include <map_fragment>', `
vec2 g = (vW.xz - uOrigin) / uSize;
vec2 dUv = (g * (uN - 1.0) + 0.5) / uN;
vec2 dl = texture2D(uData, dUv).rg;
float sd = dl.g;
float m = texture2D(uMask, g).r;
float bvWaterBoost = 0.0;
if (vW.x > 4830.0 && vW.x < 5022.0 && vW.z > -812.0 && vW.z < -718.0) {
  vec2 dRelBv = vW.xz - vec2(4940.0, -786.0);
  float tDkBv = dot(dRelBv, vec2(0.75156, 0.65967));
  float sDkBv = dot(dRelBv, vec2(-0.65967, 0.75156));
  float basinS = mix(-5.0, -22.0, smoothstep(20.0, 45.0, tDkBv)); // bassin du port : en eau jusqu'au ponton
  float dikeWaterFix = smoothstep(-18.0, -11.0, tDkBv) * (1.0 - smoothstep(78.0, 84.0, tDkBv))
                     * smoothstep(basinS - 5.0, basinS, sDkBv) * (1.0 - smoothstep(17.0, 25.0, sDkBv));
  vec2 eSw = (vW.xz - vec2(4878.0, -756.0)) / vec2(44.0, 30.0);
  float swSpitFix = (1.0 - smoothstep(0.68, 1.0, length(eSw))) * (1.0 - smoothstep(-733.0, -722.0, vW.z));
  float fixW = clamp(max(dikeWaterFix, swSpitFix), 0.0, 1.0);
  sd = mix(sd, max(sd, 3.2), fixW);
  m = mix(m, 1.0, fixW);
  float dikeTargetDep = mix(0.36, 1.35, smoothstep(basinS - 2.0, 5.0, sDkBv));
  float dikeDepFade = smoothstep(-22.0, -11.0, tDkBv) * (1.0 - smoothstep(72.0, 84.0, tDkBv))
                    * smoothstep(basinS - 5.0, basinS + 3.0, sDkBv) * (1.0 - smoothstep(13.0, 26.0, sDkBv));
  bvWaterBoost = max(dikeDepFade * dikeTargetDep, swSpitFix * 0.45);
}
float ld = max(-sd, 0.0);

mat2 R = mat2(0.8, -0.6, 0.6, 0.8);
mat2 R2 = mat2(-0.5299, 0.8480, -0.8480, -0.5299);
float n1 = texture2D(uNoise, vW.xz / 1100.0).r;
float n2 = texture2D(uNoise, R * vW.xz / 170.0 + 0.37).r;
float n3 = texture2D(uNoise, R * R * vW.xz / 28.0 + 0.71).r;
// Bruits terrestres domain-warp (5 lectures) : évalués uniquement sur la terre, le rivage ou en mode lac asséché/crue
float ng1 = 0.5, ng2 = 0.5, ng3 = 0.5;
bool needLandNoise = (sd < 2.2) || (uDry > 0.001) || (uIntroDry > 0.001) || (uWaterDelta < -0.02);
if (needLandNoise) {
  float w1B = texture2D(uNoise, vW.xz / 4300.0).r;
  float w2B = texture2D(uNoise, R2 * vW.xz / 3700.0 + 0.41).r;
  vec2 wpB = vW.xz + vec2(w1B - 0.5, w2B - 0.5) * 620.0;
  ng1 = texture2D(uNoise, wpB / 2350.0).r;
  ng2 = texture2D(uNoise, R * wpB / 610.0 + 0.37).r;
  ng3 = texture2D(uNoise, R2 * wpB / 165.0 + 0.71).r;
}
float camDist = length(cameraPosition - vW);
float closeF = 1.0 - smoothstep(350.0, 2600.0, camDist);

float isNat = clamp(uNatMix, 0.0, 1.0);
float isHyb = clamp(uHybMix, 0.0, 1.0);
vec3 sDir = normalize(uSunDir);

// Sur la terre ferme (sd <= -1.6 m), a = smoothstep(-1.4, 1.4, sd) vaut 0 : on évite les lectures HalfFloat
// et tout le calcul optique sous-marin (~55 % des pixels de l'écran).
float rawDep = 0.0, dep = 0.0, reliefShade = 1.0;
vec3 bedN = vec3(0.0, 1.0, 0.0);
vec3 wc = vec3(0.0);
float exposedI = 0.0;      // ouverture : part du fond découvert teintée par sa profondeur géologique
vec3 wcGeoI = vec3(0.0);
if (sd > -1.8) {
  float rawDepFast = sampleDepthFast(vW.xz);
  // B-spline cubique C2 (4 taps) de près (< 2 400 m), bilinéaire matériel (1 tap) à grande distance
  rawDep = max(camDist < 2400.0 ? sampleDepthHi(vW.xz) : rawDepFast, bvWaterBoost);
  dep = max(rawDep + uWaterDelta, 0.0);

  float ggEdge = min(min(vW.x - uGourgueOrigin.x, uGourgueOrigin.x + uGourgueSize.x - vW.x), min(vW.z - uGourgueOrigin.y, uGourgueOrigin.y + uGourgueSize.y - vW.z));
  float inHi = smoothstep(0.0, 120.0, ggEdge);
  float stepF = mix(uCell, 3.5, inHi);
  float stepB = mix(uCell * 4.0, 22.0, inHi);
  float shadeExag = max(uExag * 1.85, 28.0);
  // Gradient 4 taps adaptatif au-delà de 1 600 m (économise 4–8 lectures HalfFloat/px), double échelle 8 taps de près
  float gradStep = camDist < 1600.0 ? stepF : mix(stepF, stepB * 0.65, smoothstep(1600.0, 4200.0, camDist));
  float dR = sampleDepthFast(vW.xz + vec2(gradStep, 0.0));
  float dL = sampleDepthFast(vW.xz - vec2(gradStep, 0.0));
  float dD = sampleDepthFast(vW.xz + vec2(0.0, gradStep));
  float dU = sampleDepthFast(vW.xz - vec2(0.0, gradStep));
  float ddxFine = (dR - dL) * shadeExag / (2.0 * gradStep);
  float ddzFine = (dD - dU) * shadeExag / (2.0 * gradStep);
  float lapCurv = clamp((dR + dL + dD + dU - 4.0 * rawDepFast) * 1.45, -1.0, 1.0);
  if (camDist < 1600.0) {
    float dR4 = sampleDepthFast(vW.xz + vec2(stepB, 0.0));
    float dL4 = sampleDepthFast(vW.xz - vec2(stepB, 0.0));
    float dD4 = sampleDepthFast(vW.xz + vec2(0.0, stepB));
    float dU4 = sampleDepthFast(vW.xz - vec2(0.0, stepB));
    float ddxBroad = (dR4 - dL4) * (shadeExag * 1.65) / (2.0 * stepB);
    float ddzBroad = (dD4 - dU4) * (shadeExag * 1.65) / (2.0 * stepB);
    bedN = normalize(vec3(ddxFine * 0.65 + ddxBroad * 0.65, 1.0, ddzFine * 0.65 + ddzBroad * 0.65));
    float lapBroad = (dR4 + dL4 + dD4 + dU4 - 4.0 * rawDepFast) * 0.55;
    lapCurv = clamp((dR + dL + dD + dU - 4.0 * rawDepFast) * 1.45 + lapBroad, -1.0, 1.0);
  } else {
    bedN = normalize(vec3(ddxFine * 1.15, 1.0, ddzFine * 1.15));
  }

  float rippleBand = smoothstep(0.15, 0.85, dep) * (1.0 - smoothstep(2.0, 4.2, dep));
  float sandRip = sin(sd * 1.15 + ng2 * 8.5 + n3 * 4.5) * 0.5 + 0.5;
  float fineGrain = mix(0.5, n3, closeF);
  float grain = (0.95 + 0.10 * fineGrain) * (1.0 + (sandRip - 0.5) * 0.032 * rippleBand);

  vec3 wcBathy = evalDepthRamp(dep);
  vec3 natSand = srgb(vec3(0.68, 0.58, 0.40));
  vec3 natMid  = srgb(vec3(0.14, 0.25, 0.28));
  vec3 natDeep = srgb(vec3(0.04, 0.09, 0.16));
  vec3 wcNat = mix(natSand, natMid, smoothstep(0.3, 3.2, dep));
  wcNat = mix(wcNat, natDeep, smoothstep(2.6, 11.0, dep));
  wc = mix(wcBathy, wcNat, isNat) * grain;

  if (uDry > 0.001) {
    float dryDep = max(dep, rawDep);
    float dryMacro = ng1 * 0.62 + ng2 * 0.38;
    vec3 dryShallow = mix(srgb(vec3(0.84, 0.77, 0.60)), srgb(vec3(0.76, 0.69, 0.51)), dryMacro);
    vec3 drySlope   = mix(srgb(vec3(0.62, 0.54, 0.39)), srgb(vec3(0.51, 0.47, 0.34)), ng2 * 0.55 + ng1 * 0.45);
    vec3 dryChannel = mix(srgb(vec3(0.35, 0.30, 0.22)), srgb(vec3(0.24, 0.21, 0.16)), smoothstep(10.0, 19.0, dryDep));
    vec3 wcDry = mix(dryShallow, drySlope, smoothstep(0.6, 4.8, dryDep));
    wcDry = mix(wcDry, dryChannel, smoothstep(5.5, 13.5, dryDep)) * (0.96 + 0.08 * fineGrain);
    wc = mix(wc, wcDry, uDry);
  }
  // Ouverture : le fond découvert est teinté selon sa profondeur géologique (rawDep) et non selon la hauteur d'eau (nulle),
  // sinon la cuvette asséchée se lit comme un aplat beige. Sable clair des hauts-fonds, talus ocre, vase sombre de la fosse.
  // (appliqué après le bloc « terres émergées » des ères, qui sinon repeint tout le fond selon la hauteur au-dessus de l'eau)
  if (uIntroDry > 0.001) {
    exposedI = smoothstep(-0.05, 0.14, rawDep) * smoothstep(-0.18, 0.55, -(rawDep + uWaterDelta)) * uIntroDry;
    if (exposedI > 0.001) {
      // Vallée engloutie : sable clair des hauts-fonds, prairie olive des pentes, tourbe sombre du talweg et de la fosse
      float gMacro = ng1 * 0.62 + ng2 * 0.38;
      vec3 gShallow = mix(srgb(vec3(0.88, 0.81, 0.63)), srgb(vec3(0.80, 0.72, 0.53)), gMacro);
      vec3 gSlope   = mix(srgb(vec3(0.47, 0.47, 0.31)), srgb(vec3(0.38, 0.41, 0.27)), ng2 * 0.55 + ng1 * 0.45);
      vec3 gChannel = mix(srgb(vec3(0.30, 0.27, 0.19)), srgb(vec3(0.17, 0.15, 0.12)), smoothstep(12.0, 20.5, rawDep));
      wcGeoI = mix(gShallow, gSlope, smoothstep(0.8, 5.5, rawDep));
      wcGeoI = mix(wcGeoI, gChannel, smoothstep(7.0, 16.0, rawDep)) * (0.95 + 0.10 * fineGrain);
      // Liseré humide très doux juste au-dessus du niveau d'eau (évite l'ombre noire en biseau)
      float wetBandI = (1.0 - smoothstep(0.0, 0.95, -(rawDep + uWaterDelta))) * smoothstep(0.0, 0.25, rawDep);
      wcGeoI *= 1.0 - 0.14 * wetBandI;
    }
  }

  vec3 cartoDir = normalize(vec3(-0.62, 0.56, -0.55));
  float sunHill = clamp(dot(bedN, sDir), 0.15, 1.08);
  float cartoHill = clamp(dot(bedN, cartoDir), 0.12, 1.08);
  float bedHill = mix(sunHill, cartoHill, 0.48);
  float slope = clamp(1.0 - bedN.y, 0.0, 1.0);
  float slopeShade = 1.0 - 0.42 * pow(slope, 0.65);
  float ridgeLift = 1.0 + max(lapCurv, 0.0) * 0.22 - max(-lapCurv, 0.0) * 0.28;
  float basinAO = mix(1.0, mix(0.56, 0.74, max(uDry, exposedI)), smoothstep(1.5, 19.0, mix(dep, rawDep, exposedI)));
  reliefShade = basinAO * mix(0.48, 1.32, bedHill) * slopeShade * ridgeLift;
  wc *= reliefShade;

  float absScale = mix(uAbsorb * 2.2, uAbsorb * 4.5 + 0.32, isNat);
  vec3 kSpec = mix(vec3(0.58, 0.22, 0.10), vec3(0.52, 0.28, 0.22), isNat);
  vec3 trans = exp(-dep * kSpec * absScale);
  vec3 deepBathy = mix(srgb(vec3(0.03, 0.23, 0.36)), srgb(vec3(0.012, 0.08, 0.20)), smoothstep(4.0, 18.0, dep));
  vec3 deepNat   = mix(srgb(vec3(0.04, 0.11, 0.17)), srgb(vec3(0.015, 0.04, 0.09)), smoothstep(3.0, 14.0, dep));
  vec3 deepCol   = mix(deepBathy, deepNat, isNat);
  wc = mix(deepCol, wc, mix(vec3(1.0), trans, 0.85 * (1.0 - uDry)));
}

// Biomes terrestres procéduraux sans moiré (évalués uniquement sur la terre / le rivage : économise uBiome + biomes sur l'eau)
float bldgAO = 0.0;
vec3 lc = vec3(0.0);
if (sd < 2.2) {
  // 1. Palette landaise lumineuse (synchronisée avec createGroundMaterial pour un raccord horizon invisible)
  vec3 pineDarkB = srgb(vec3(0.24, 0.37, 0.20));
  vec3 pineMidB  = srgb(vec3(0.35, 0.48, 0.27));
  vec3 clearingB = srgb(vec3(0.56, 0.57, 0.37));
  vec3 gMatch = mix(pineDarkB, pineMidB, smoothstep(0.20, 0.80, ng1 * 0.55 + ng2 * 0.45));
  gMatch = mix(gMatch, clearingB, smoothstep(0.68, 0.90, ng1 * 0.58 + ng2 * 0.42) * 0.52);
  gMatch *= 0.90 + 0.20 * ng3;

  vec3 bio = texture2D(uBiome, clamp(g, 0.001, 0.999)).rgb;
  bldgAO = bio.r;
  float urbanLawn = bio.g;
  float pineHumus = bio.b;

  // 2. Sous-bois pinède chaleureux (aiguilles de pin, sable doré & fougères rousses)
  vec3 needleHumus = mix(srgb(vec3(0.40, 0.36, 0.24)), srgb(vec3(0.47, 0.39, 0.25)), n2 * 0.58 + n3 * 0.42);
  // 3. Bourg & quartiers résidentiels : pelouses ensoleillées, cours sablées & variation parcellaire douce
  float parcelVar = smoothstep(0.18, 0.82, n2 * 0.58 + n3 * 0.42);
  vec3 gardenGreen = mix(srgb(vec3(0.42, 0.55, 0.29)), srgb(vec3(0.50, 0.61, 0.34)), parcelVar);
  vec3 sandyYard   = srgb(vec3(0.68, 0.63, 0.50));
  vec3 villageLawn = mix(gardenGreen, sandyYard, smoothstep(0.48, 0.86, n2 * 0.45 + n3 * 0.35 + parcelVar * 0.20) * 0.62);

  vec3 forestDetail = mix(gMatch, needleHumus, pineHumus * 0.46);
  forestDetail = mix(forestDetail, villageLawn, smoothstep(0.05, 0.85, urbanLawn) * 0.85);
  forestDetail *= 0.94 + 0.14 * n3;

  // Emprise complète de Sanguinet (bourg, quartiers, ports, Caton, Conservatoire) : sol PBR haute netteté
  // harmonisé avec createWorldPbrGroundMaterial (rue_cafe_eglise.glb) -> zéro couture rectangulaire !
  float sangHdMask = smoothstep(2700.0, 2820.0, vW.x) * (1.0 - smoothstep(5620.0, 5780.0, vW.x))
                   * smoothstep(-1980.0, -1860.0, vW.z) * (1.0 - smoothstep(1450.0, 1600.0, vW.z));
  float effPhotoForDetail = uPhotoLand * (1.0 - sangHdMask);

  // Micro-texture procédurale multi-échelles sur la terre (hors photo satellite)
  float noPhotoClose = (1.0 - smoothstep(420.0, 1650.0, camDist)) * (1.0 - effPhotoForDetail);
  float mFine2 = 0.5;
  if (noPhotoClose > 0.005) {
    float mFine1 = texture2D(uNoise, R * vW.xz / 9.5 + 0.23).r;
    mFine2 = texture2D(uNoise, R2 * vW.xz / 2.8 + 0.61).r;
    float microTex = (0.91 + 0.18 * mFine1) * (0.94 + 0.12 * mFine2);
    // Légère modulation topographique des dunes / coteaux
    float landHill = clamp(dot(normalize(vWN), sDir) * 0.5 + 0.5, 0.0, 1.0);
    forestDetail *= mix(1.0, microTex * mix(0.92, 1.08, landHill), noPhotoClose);
  }

  float terrEdgeD = min(min(vW.x - uOrigin.x, uOrigin.x + uSize.x - vW.x), min(vW.z - uOrigin.y, uOrigin.y + uSize.y - vW.z));
  float edgeFadeGrass = smoothstep(25.0, 280.0, terrEdgeD);
  vec3 forest = mix(gMatch, forestDetail, edgeFadeGrass);

  // Applique le sol PBR lawn_meadow APRÈS le fondu de bordure terrEdgeD pour couvrir 100 % du bourg (x=4950..5232 inclus !)
  if (noPhotoClose > 0.005 && uHasGrassDetail > 0.5 && camDist < 1250.0) {
    float grassClose = (1.0 - smoothstep(420.0, 1250.0, camDist)) * (1.0 - effPhotoForDetail);
    mat2 gRot = mat2(0.8, -0.6, 0.6, 0.8);
    vec3 gA = texture2D(uGrassDetail, vW.xz / 6.0).rgb;
    vec3 gB = texture2D(uGrassDetail, (gRot * vW.xz) / 15.9 + vec2(0.37, 0.19)).rgb;
    float blendW = 0.5 + 0.35 * sin(vW.x * 0.095 + vW.z * 0.068) * cos(vW.z * 0.082 - vW.x * 0.044);
    vec3 colW = mix(gA, gB, clamp(blendW, 0.15, 0.85));
    float macro = 0.5 + 0.5 * (0.62 * sin(vW.x * 0.042 + sin(vW.z * 0.029) * 1.4) + 0.38 * cos(vW.z * 0.051 - vW.x * 0.024));
    colW *= mix(vec3(0.88, 0.94, 0.84), vec3(1.16, 1.13, 0.96), smoothstep(0.18, 0.82, macro));
    vec3 qMeadow = colW * srgb(vec3(0.812, 0.878, 0.635));
    float lawnCell = texture2D(uNoise, R * vW.xz / 46.0 + 0.21).r;
    qMeadow *= mix(vec3(0.94, 0.98, 0.92), vec3(1.07, 1.03, 0.93), lawnCell * smoothstep(0.05, 0.5, sangHdMask));
    qMeadow = mix(qMeadow, qMeadow * vec3(0.88, 0.82, 0.68), pineHumus * 0.36 * (1.0 - urbanLawn) * edgeFadeGrass);
    float fineBlade = 0.94 + 0.12 * mFine2;
    forest = mix(forest, qMeadow * fineBlade, grassClose * mix(edgeFadeGrass * 0.68, 0.95, sangHdMask));
  }

  // 4. Berge naturelle douce : lisière herbeuse / humus landais au contact de l'eau (les plages de sable doré sont appliquées sur les vraies plages ci-dessous)
  vec3 bankMoss = mix(srgb(vec3(0.44, 0.48, 0.30)), srgb(vec3(0.35, 0.43, 0.25)), n3);
  float toForest = smoothstep(2.0, 16.0 + 10.0 * n2, ld);
  lc = mix(bankMoss, forest, toForest);
}

// Échantillonnage conditionnel des dalles orthophotos :
// - sauté entièrement sur l'eau en mode Bathymétrie / Lac sec / Lac seul
// - sur le large (sd > 14 m), les 4 dalles haute définition côtières (Sanguinet/Ports/Sud/Nord) sont sautées
vec2 wg = (vW.xz - uWideOrigin) / uWideSize;
vec3 photo = vec3(0.0);
vec3 photoHi = vec3(0.0);
float inSang = 0.0, inPorts = 0.0, inSouth = 0.0, inNorth = 0.0;
bool needOrtho = (sd < 15.0) || ((uPhotoWater > 0.005 || isNat > 0.01) && uDry < 0.5 && uLakeOnly < 0.5);
if (needOrtho) {
  photo = texture2D(uOrthoWide, clamp(wg, 0.001, 0.999), -0.25).rgb;
  photoHi = photo;
  if (uHasOrtho > 0.5) {
    photoHi = texture2D(uOrtho, g, -0.25).rgb;
    float edgeD = min(min(vW.x - uOrigin.x, uOrigin.x + uSize.x - vW.x), min(vW.z - uOrigin.y, uOrigin.y + uSize.y - vW.z));
    photo = mix(photo, photoHi, smoothstep(0.0, 40.0, edgeD));
  }
  if (sd < 18.0) {
    vec2 sg = (vW.xz - uSangOrigin) / uSangSize;
    inSang = step(0.0, sg.x) * step(sg.x, 1.0) * step(0.0, sg.y) * step(sg.y, 1.0) * uHasSang;
    if (inSang > 0.0) {
      float sangEdge = min(min(vW.x - uSangOrigin.x, uSangOrigin.x + uSangSize.x - vW.x), min(vW.z - uSangOrigin.y, uSangOrigin.y + uSangSize.y - vW.z));
      photo = mix(photo, texture2D(uOrthoSanguinet, clamp(sg, 0.001, 0.999), -0.25).rgb, inSang * smoothstep(0.0, 240.0, sangEdge));
    }

    vec2 pg = (vW.xz - uPortsOrigin) / uPortsSize;
    inPorts = step(0.0, pg.x) * step(pg.x, 1.0) * step(0.0, pg.y) * step(pg.y, 1.0) * uHasPorts;
    if (inPorts > 0.0) {
      float portsEdge = min(min(vW.x - uPortsOrigin.x, uPortsOrigin.x + uPortsSize.x - vW.x), min(vW.z - uPortsOrigin.y, uPortsOrigin.y + uPortsSize.y - vW.z));
      photo = mix(photo, texture2D(uOrthoPorts, clamp(pg, 0.001, 0.999), -0.25).rgb, inPorts * smoothstep(0.0, 180.0, portsEdge));
    }

    vec2 sog = (vW.xz - uSouthOrigin) / uSouthSize;
    inSouth = step(0.0, sog.x) * step(sog.x, 1.0) * step(0.0, sog.y) * step(sog.y, 1.0) * uHasSouth;
    if (inSouth > 0.0) {
      float southEdge = min(min(vW.x - uSouthOrigin.x, uSouthOrigin.x + uSouthSize.x - vW.x), min(vW.z - uSouthOrigin.y, uSouthOrigin.y + uSouthSize.y - vW.z));
      photo = mix(photo, texture2D(uOrthoSouth, clamp(sog, 0.001, 0.999), -0.25).rgb, inSouth * smoothstep(0.0, 160.0, southEdge));
    }

    vec2 nog = (vW.xz - uNorthOrigin) / uNorthSize;
    inNorth = step(0.0, nog.x) * step(nog.x, 1.0) * step(0.0, nog.y) * step(nog.y, 1.0) * uHasNorth;
    if (inNorth > 0.0) {
      float northEdge = min(min(vW.x - uNorthOrigin.x, uNorthOrigin.x + uNorthSize.x - vW.x), min(vW.z - uNorthOrigin.y, uNorthOrigin.y + uNorthSize.y - vW.z));
      photo = mix(photo, texture2D(uOrthoNorth, clamp(nog, 0.001, 0.999), -0.25).rgb, inNorth * smoothstep(0.0, 160.0, northEdge));
    }
  }
}

float inHiLand = max(max(inSang, inPorts), max(inSouth, inNorth));
vec3 photoLand = photo;
if (uHasOrtho > 0.5 && inHiLand < 0.98 && uPhotoLand > 0.01 && sd < 2.0 && closeF > 0.55) {
  vec2 oDx = vec2(1.0 / 7552.0, 0.0), oDy = vec2(0.0, 1.0 / 8187.0);
  vec3 oBlur = 0.25 * (
    texture2D(uOrtho, g + oDx).rgb + texture2D(uOrtho, g - oDx).rgb +
    texture2D(uOrtho, g + oDy).rgb + texture2D(uOrtho, g - oDy).rgb
  );
  photoLand = clamp(photo + (photoHi - oBlur) * (0.35 * (1.0 - inHiLand) * smoothstep(0.55, 0.95, closeF)), vec3(0.0), vec3(1.5));
}
float closeGrain = 1.0;
if (closeF > 0.01 && sd < 15.0) {
  float nCanopy = texture2D(uNoise, R * vW.xz / 14.0 + 0.43).r;
  float nMicro = texture2D(uNoise, R * R * vW.xz / 3.2 + 0.19).r;
  closeGrain = mix(1.0, (0.93 + 0.14 * nCanopy) * (0.95 + 0.10 * nMicro), closeF);
}
vec3 photoGroundCol = photoLand * closeGrain;
if (sd < -1.8 && camDist < 220.0 && uPhotoLand > 0.01) {
  float closeLand = (1.0 - smoothstep(45.0, 220.0, camDist)) * smoothstep(-1.8, -7.5, sd) * uPhotoLand;
  float streetFade = (1.0 - smoothstep(24.0, 165.0, camDist)) * smoothstep(-1.8, -7.5, sd);
  float pLum = dot(photoLand, vec3(0.299, 0.587, 0.114));
  float darkLift = (1.0 - smoothstep(0.03, 0.22, pLum)) * closeLand;
  vec3 humusCol = srgb(vec3(0.36, 0.44, 0.26));
  photoGroundCol = mix(photoGroundCol, max(photoGroundCol, humusCol * 0.92), darkLift * 0.72);
  vec3 streetBase = lc;
  if (uHasGrassDetail > 0.5) {
    vec3 gMacro = texture2D(uGrassDetail, vW.xz / 9.5).rgb;
    vec3 gFine = texture2D(uGrassDetail, R * vW.xz / 2.6 + 0.31).rgb;
    vec3 gTex = mix(gMacro, gFine, 0.45);
    float gLum = max(dot(gTex, vec3(0.299, 0.587, 0.114)), 0.12);
    vec3 gNorm = clamp(gTex / gLum, vec3(0.68), vec3(1.36));
    streetBase = mix(lc, lc * gNorm * vec3(0.96, 1.04, 0.92) + (gTex - humusCol) * 0.24, 0.85);
    photoGroundCol = mix(photoGroundCol, streetBase, streetFade * 0.84);
  } else {
    photoGroundCol = mix(photoGroundCol, streetBase, streetFade * 0.65);
  }
}
float sangHdMaskPhoto = smoothstep(2700.0, 2820.0, vW.x) * (1.0 - smoothstep(5460.0, 5580.0, vW.x))
                      * smoothstep(-1980.0, -1860.0, vW.z) * (1.0 - smoothstep(1320.0, 1440.0, vW.z));
float effPhotoLand = uPhotoLand * (1.0 - sangHdMaskPhoto);
if (sd < 2.2) lc = mix(lc, photoGroundCol, effPhotoLand);

// Caton-quality procedural golden Landes beach sand, ripples, quartz sparkle & white swash foam
// applied cleanly across ALL lake beaches & shorelines (plus mossy forest floor inside Caton block)
float catonMask = smoothstep(4160.0, 4215.0, vW.x) * (1.0 - smoothstep(5065.0, 5120.0, vW.x))
                * smoothstep(-1650.0, -1595.0, vW.z) * (1.0 - smoothstep(-1225.0, -1170.0, vW.z));
float catonFoam = 0.0;
if (catonMask > 0.001 || (sd > -52.0 && sd < 18.0)) {
  float nMacroC = catonVnoise(vW.xz * 0.045);
  float nMidC   = catonVnoise(vW.xz * 0.24);
  float nearShoreDetail = step(camDist, 1050.0);
  float nFineC  = nearShoreDetail > 0.5 ? catonVnoise(vW.xz * 1.45) : 0.5;
  float nGrainC = nearShoreDetail > 0.5 ? catonVnoise(vW.xz * 6.8) : 0.5;
  float nMicroC = camDist < 170.0 ? catonHash21(floor(vW.xz * 18.0)) : 0.5;

  float isCrescentC = smoothstep(4680.0, 4745.0, vW.x) * (1.0 - smoothstep(4975.0, 5030.0, vW.x))
                    * smoothstep(-1590.0, -1535.0, vW.z) * (1.0 - smoothstep(-1265.0, -1215.0, vW.z));
  float isCovesC = smoothstep(4235.0, 4285.0, vW.x) * (1.0 - smoothstep(4525.0, 4565.0, vW.x))
                 * smoothstep(-1598.0, -1555.0, vW.z);
  float isBvEastBeach = smoothstep(5002.0, 5010.0, vW.x) * (1.0 - smoothstep(5055.0, 5080.0, vW.x))
                      * smoothstep(-870.0, -830.0, vW.z) * (1.0 - smoothstep(-738.0, -724.0, vW.z));
  float isBvSwBeach   = smoothstep(4780.0, 4810.0, vW.x) * (1.0 - smoothstep(4904.0, 4916.0, vW.x))
                      * smoothstep(-775.0, -745.0, vW.z) * (1.0 - smoothstep(-692.0, -678.0, vW.z));
  float isPortBeach = max(
    max(
      max(isBvEastBeach, isBvSwBeach),
      smoothstep(3950.0, 4000.0, vW.x) * (1.0 - smoothstep(4300.0, 4350.0, vW.x)) * smoothstep(-770.0, -730.0, vW.z) * (1.0 - smoothstep(-470.0, -430.0, vW.z))
    ),
    smoothstep(2650.0, 2700.0, vW.x) * (1.0 - smoothstep(3100.0, 3150.0, vW.x)) * smoothstep(-275.0, -235.0, vW.z) * (1.0 - smoothstep(-35.0, 5.0, vW.z))
  );
  float beachWC = 12.0 + 30.0 * max(isCrescentC, isCovesC * 0.72) + (nMacroC - 0.5) * 9.0;
  float shoreBeachW = 11.5 + 13.5 * isPortBeach + (nMacroC - 0.5) * 5.5;

  float rippleC = sin(sd * 2.2 + nMacroC * 6.0 + nMidC * 2.2) * 0.5 + 0.5;
  float footprintC = (nFineC - 0.5) * 0.075 + (nGrainC - 0.5) * 0.065 + (nMicroC - 0.5) * 0.045;
  float sandReliefC = 0.96 + 0.045 * rippleC + footprintC;

  vec3 wetSandC  = catonSrgb(vec3(0.62, 0.56, 0.45)) * (0.94 + 0.12 * nFineC);
  vec3 paleSandC = catonSrgb(vec3(0.93, 0.89, 0.80)) * sandReliefC;
  vec3 warmSandC = catonSrgb(vec3(0.84, 0.70, 0.50)) * sandReliefC;
  vec3 sandColC  = mix(wetSandC, paleSandC, smoothstep(0.0, 2.4, ld));
  sandColC = mix(sandColC, warmSandC, smoothstep(9.0, 26.0, ld));
  float sparkleC = step(0.985, nMicroC) * (1.0 - smoothstep(35.0, 160.0, camDist)) * smoothstep(2.5, 6.0, ld);
  sandColC += vec3(0.18, 0.17, 0.14) * sparkleC;

  // Ne peindre en sable clair QUE les vraies plages (Caton, Beaurivage, Pavillon, Estey, Cazaux, Navarrosse/Ispe
  // ou plages claires détectées sur l'ortho) : évite le ruban blanc uniforme en biseau sur les rives boisées !
  float isCazauxBeach = smoothstep(-2400.0, -2300.0, vW.x) * (1.0 - smoothstep(-500.0, -400.0, vW.x))
                      * smoothstep(-5250.0, -5150.0, vW.z) * (1.0 - smoothstep(-4150.0, -4050.0, vW.z));
  float isSouthBeach  = smoothstep(-3650.0, -3550.0, vW.x) * (1.0 - smoothstep(-450.0, -350.0, vW.x))
                      * smoothstep(3350.0, 3450.0, vW.z) * (1.0 - smoothstep(5150.0, 5250.0, vW.z));
  float knownBeach = max(max(isCrescentC, max(isCovesC, isPortBeach)), max(isCazauxBeach, isSouthBeach));
  float pLumS = dot(photoLand, vec3(0.34, 0.46, 0.20));
  float pGreenS = clamp((photoLand.g - max(photoLand.r, photoLand.b) * 0.93) * 9.0, 0.0, 1.0);
  float realBeachMask = smoothstep(0.28, 0.52, pLumS) * (1.0 - pGreenS);
  float orthoBeach = uHasOrtho > 0.5 ? realBeachMask * 0.78 : 0.0;
  float gourgueEastLim = mix(4998.0, 5005.5, smoothstep(-750.0, -740.0, vW.z));
  float noSandGourgue = smoothstep(4908.0, 4918.0, vW.x) * (1.0 - smoothstep(gourgueEastLim, gourgueEastLim + 5.0, vW.x))
                      * smoothstep(-804.0, -792.0, vW.z) * (1.0 - smoothstep(-696.0, -684.0, vW.z));
  float sandAllow = mix(clamp(max(knownBeach, orthoBeach), 0.0, 1.0), realBeachMask * 0.65, uPhotoLand) * (1.0 - noSandGourgue);
  float dryHideSand = (1.0 - uDry * 0.65) * (1.0 - uIntroDry * 0.82);
  float shoreSandBelt = (1.0 - smoothstep(shoreBeachW * 0.40, shoreBeachW, ld)) * dryHideSand * sandAllow;
  lc = mix(lc, sandColC, shoreSandBelt * 0.88);

  if (catonMask > 0.001) {
    vec3 mossColC = mix(catonSrgb(vec3(0.22, 0.30, 0.17)), catonSrgb(vec3(0.35, 0.40, 0.24)), nMacroC * 0.6 + nMidC * 0.4);
    vec3 needleColC = catonSrgb(vec3(0.36, 0.27, 0.18)) * (0.90 + 0.20 * nFineC);
    vec3 forestFloorC = mix(mossColC, needleColC, smoothstep(0.45, 0.85, nMacroC * 0.7 + nMidC * 0.3) * 0.55);
    forestFloorC *= 0.92 + 0.16 * nGrainC;
    vec3 procCatonLand = mix(sandColC, forestFloorC, smoothstep(beachWC * 0.58, beachWC, ld));
    lc = mix(lc, procCatonLand, catonMask * (1.0 - uPhotoLand * 0.88) * (1.0 - uIntroDry * 0.82));
  }
  float modernWaterPresent = 1.0 - smoothstep(0.04, 0.28, -uWaterDelta);
  catonFoam = exp(-abs(sd) * 1.15) * (0.55 + 0.45 * nFineC) * (1.0 - uDry) * modernWaterPresent * 0.24;
}

// Le Port de Beau-Rivage et sa digue sont modélisés en 3D (port_beaurivage_port.glb) : aucun rectangle peint sur le fond.

float wetBand = (1.0 - smoothstep(0.0, 2.6, ld)) * (1.0 - m) * (1.0 - uDry) * (1.0 - uIntroDry) * (1.0 - smoothstep(0.05, 0.32, -uWaterDelta));
// Sable mouillé doux au bord de l'eau (sans arête sombre en biseau sur les berges boisées)
lc *= mix(1.0, 0.88, wetBand * 0.68);
// Occlusion ambiante de contact au pied de chaque bâtiment (ancre les maisons au sol à toute altitude)
lc *= mix(1.0, 0.52, bldgAO * smoothstep(2.0, 8.0, ld));

vec3 wcBlended = wc;
if (sd > -1.8) {
  // Crisp IGN water overlay: manual slider + adaptive depth-aware blend in Hybride IGN / Naturel
  vec3 photoWater = pow(max(photo, vec3(0.0001)), vec3(0.92)) * 1.14 * mix(1.0, reliefShade, 0.72);
  float natShallowPhoto = isNat * (1.0 - smoothstep(0.6, 3.0, dep)) * 0.58;
  float hybPhotoMix = mix(mix(0.92, 0.28, smoothstep(2.2, 6.5, dep)), 1.0, max(uPhotoWater - 0.65, 0.0) / 0.35) * clamp(uPhotoWater / 0.65, 0.0, 1.0);
  float basePhotoMix = clamp(max(uPhotoWater, natShallowPhoto), 0.0, 1.0);
  float photoWaterMix = mix(basePhotoMix, hybPhotoMix, isHyb);
  photoWaterMix *= (1.0 - uLakeOnly) * (1.0 - uDry);

  #define PORT_BOX(lo, hi) smoothstep(0.0, 50.0, min(min(vW.x - (lo).x, (hi).x - vW.x), min(vW.z - (lo).y, (hi).y - vW.z)))
  float inEsteyB = PORT_BOX(vec2(2700.0, -225.0), vec2(3050.0, 55.0));
  // À Beaurivage, ne masquer la photo sous-marine QUE sur la stricte bande des catways/bateaux (préserve les bancs de sable et herbiers de l'anse)
  float inBeaurivageB = 1.0 - smoothstep(6.5, 13.5, dikeSegDist(vW.xz, vec2(4993.0, -742.0), vec2(4933.0, -787.0)));
  float inPavillonB = PORT_BOX(vec2(4040.0, -840.0), vec2(4360.0, -500.0));
  float inNavarrosseB = PORT_BOX(vec2(-3550.0, 4450.0), vec2(-2950.0, 5050.0));
  float inIspeB = PORT_BOX(vec2(-1100.0, 3450.0), vec2(-450.0, 4050.0));
  float inCazauxB = PORT_BOX(vec2(-2200.0, -5150.0), vec2(-400.0, -4350.0));
  float inAnyPortB = max(max(inEsteyB, max(inBeaurivageB, inPavillonB)), max(inNavarrosseB, max(inIspeB, inCazauxB)));
  float floatDockB = 0.0;
  if (inAnyPortB > 0.5) {
    float pLumB = dot(photo, vec3(0.2126, 0.7152, 0.0722));
    float cmaxB = max(photo.r, max(photo.g, photo.b));
    float cminB = min(photo.r, min(photo.g, photo.b));
    float pSatB = (cmaxB - cminB) / max(cmaxB, 0.001);
    float waterEdgeB = smoothstep(0.22, 0.60, m) * smoothstep(-2.0, 0.4, sd);
    floatDockB = smoothstep(0.10, 0.22, pLumB) * (1.0 - smoothstep(0.30, 0.48, pSatB)) * waterEdgeB;
    photoWaterMix *= (1.0 - floatDockB);
  }
  photoWaterMix *= (1.0 - inAnyPortB);
  wc = mix(wc, photoWater, photoWaterMix);

  // Dual-layer chromatic sunlit caustics (evaluated only when active, close enough & in shallow/mid water)
  if (uCaustics > 0.001 && uDry < 0.5 && camDist < 2200.0) {
    float cDepth = smoothstep(0.14, 0.75, dep) * (1.0 - smoothstep(2.2, 7.5, dep));
    if (cDepth > 0.002) {
      float cDistFade = 1.0 / (1.0 + camDist / 3400.0);
      vec2 cp = vW.xz - sDir.xz / max(sDir.y, 0.25) * dep * 0.65;
      float c1 = texture2D(uNoise, cp / 20.0 + vec2(0.022, 0.014) * uTime).r;
      float c2 = texture2D(uNoise, R * cp / 14.5 + vec2(-0.018, 0.025) * uTime).r;
      float c1b = texture2D(uNoise, (cp + 0.45) / 20.0 + vec2(0.022, 0.014) * uTime).r;
      float caustA = pow(clamp(1.0 - abs(c1 - c2) * 3.2, 0.0, 1.0), 3.0);
      float caustB = pow(clamp(1.0 - abs(c1b - c2) * 3.2, 0.0, 1.0), 3.0);
      vec3 caustRGB = vec3(caustA * 1.02, (caustA + caustB) * 0.5, caustB * 1.05);
      float sunFacing = clamp(dot(bedN, sDir), 0.12, 1.0);
      wc += uSunCol * caustRGB * cDepth * cDistFade * sunFacing * uCaustics * mix(0.35, 0.20, max(isNat, photoWaterMix * 0.55));
    }
  }

  // Fine 1-pixel analytical depth contours (subtle tone-on-tone engraved style)
  if (uLines > 0.01 && dep > 0.18) {
    float fwDep = fwidth(dep);
    float farMinor = smoothstep(0.45, 1.50, fwDep);
    float farMajor = smoothstep(1.40, 3.20, fwDep);
    float baseFade = smoothstep(0.25, 0.65, dep) * uLines * mix(1.0, 0.70, isNat * (1.0 - photoWaterMix));
    float fade = baseFade * (1.0 - farMinor);
    float fadeMajor = baseFade * (1.0 - farMajor);
    float subFade = smoothstep(0.20, 0.45, dep) * (1.0 - smoothstep(2.8, 4.2, dep)) * (1.0 - smoothstep(0.25, 0.9, fwDep)) * uLines;

    float sub05 = isoline(dep, 0.5, 0.38);
    float minor = isoline(dep, 1.0, 0.48);
    float major = isoline(dep, 5.0, 0.68);

    vec3 subCol   = wc * 0.80;
    vec3 minorCol = mix(wc * 0.70, vec3(0.03, 0.16, 0.25), 0.18);
    vec3 majorCol = mix(wc * 0.55, vec3(0.02, 0.14, 0.24), 0.30);

    wc = mix(wc, subCol, subFade * sub05 * 0.22);
    wc = mix(wc, minorCol, fade * minor * 0.42);
    wc = mix(wc, majorCol, fadeMajor * major * 0.62);
  }

  // Wet sand, emerged dunes & protohistoric Gourgue valley terraces when lowering lake level (« Remonter les eaux »)
  float holoIntro = clamp(max(uIntroDry * uWire, uPortalLake), 0.0, 1.0);
  float subLevel = rawDep + uWaterDelta;
  float emergedBar = (1.0 - smoothstep(-0.08, 0.18, subLevel)) * smoothstep(0.0, 0.04, -uWaterDelta) * (1.0 - holoIntro);
  if (emergedBar > 0.002) {
    float emH = max(-subLevel, 0.0);
    float emMacro = ng1 * 0.62 + ng2 * 0.38;
    float emMicro = mix(0.5, n3, closeF);
    vec3 wetSwash = srgb(vec3(0.58, 0.51, 0.39)) * (0.96 + 0.08 * emMicro);
    vec3 dryDune  = mix(srgb(vec3(0.85, 0.78, 0.61)), srgb(vec3(0.77, 0.69, 0.51)), emMacro) * (0.96 + 0.08 * emMicro);
    vec3 valleyMeadow = mix(srgb(vec3(0.41, 0.43, 0.29)), srgb(vec3(0.33, 0.37, 0.24)), smoothstep(0.22, 0.82, emMacro)) * (0.95 + 0.10 * emMicro);
    vec3 emCol = mix(wetSwash, dryDune, smoothstep(0.0, 0.55, emH));
    emCol = mix(emCol, valleyMeadow, smoothstep(1.8, 5.2, emH) * 0.78);
    emCol *= mix(1.0, reliefShade, 0.88);
    wc = mix(wc, emCol, emergedBar * 0.96);
  }
  float exposedVis = exposedI * (1.0 - holoIntro);
  if (exposedVis > 0.001) wc = mix(wc, wcGeoI * mix(1.0, reliefShade, 0.88), exposedVis);

  // Clapot discret et courbes de niveau fines accompagnant la montée physique des eaux (zéro bordure biseautée blanche)
  if (uFillGlow > 0.002 && rawDep > 0.06) {
    float swashBreak = smoothstep(0.28, 0.82, n2 * 0.55 + n3 * 0.45);
    float swashLine = exp(-abs(subLevel - 0.05) / 0.26) * smoothstep(-1.5, 4.0, sd) * swashBreak;
    float leadContour = exp(-max(-subLevel, 0.0) / 2.2) * step(subLevel, 0.05) * (
      isoline(rawDep, 1.0, 0.40) * 0.28 + isoline(rawDep, 5.0, 0.58) * 0.55
    );
    wc = mix(wc, srgb(vec3(0.76, 0.90, 0.95)), clamp(swashLine * uFillGlow * 0.24, 0.0, 0.28));
    wc += srgb(vec3(0.95, 0.82, 0.50)) * clamp(leadContour * uFillGlow * 0.24, 0.0, 0.30);
  }

  float shoreNoise = (n2 * 0.65 + n3 * 0.35 - 0.5) * 4.5;
  float shallowPhotoBlend = (1.0 - smoothstep(2.0, 14.0, sd + shoreNoise)) * smoothstep(0.5, 3.0, sd) * (1.0 - smoothstep(0.15, 1.15, dep)) * uPhotoLand * (1.0 - floatDockB) * (1.0 - catonMask) * (1.0 - inAnyPortB) * (1.0 - emergedBar);
  wcBlended = mix(wc, photo * closeGrain, shallowPhotoBlend * 0.55);

  float beachGlow = (1.0 - smoothstep(0.5, 16.0, sd)) * smoothstep(-1.0, 2.0, sd);
  wcBlended = mix(wcBlended, wcBlended * vec3(1.03, 1.01, 0.97), beachGlow * 0.32 * (1.0 - isNat * 0.5));
}

// Transition douce rivage -> fond du lac sans découpe dure
float a = smoothstep(-2.0, 2.4, sd);
vec3 col = mix(lc, wcBlended, a);
col = mix(col, catonSrgb(vec3(0.92, 0.96, 0.98)), catonFoam);

// Adaptive metric wire grid: calculée uniquement si le maillage filaire ou l'onde d'intro sont actifs
float wStep = 100.0, wFade = 0.0, wireAmt = 0.0;
vec3 wireCol = vec3(0.0);
if (uWire > 0.001 || uMorph < 0.999) {
  float mpp = max(length(fwidth(vW.xz)), 1e-3);            // metres per screen pixel
  float wLog = log(mpp * 9.0) / log(10.0);
  float wLvl = floor(wLog);
  wFade = wLog - wLvl;
  wStep = pow(10.0, wLvl);
  if (uWire > 0.001) {
    float wFine = uWire * wireGrid(vW.xz, wStep, 0.12) * (1.0 - smoothstep(0.10, 1.0, wFade));
    float wMajor = uWire * wireGrid(vW.xz, wStep * 10.0, 0.30);
    wireAmt = clamp(max(wFine * 0.28, wMajor * 0.55), 0.0, 1.0);   // discreet overlay
    // Lines carry the depth colour (terrain ramp, lightened) instead of a uniform cyan
    float wireDep = max(dep, rawDep * max(uDry, uLakeOnly));
    vec3 wireRamp = evalDepthRamp(wireDep);
    wireRamp = wireRamp / max(max(wireRamp.r, max(wireRamp.g, wireRamp.b)), 0.2) * 0.80;  // keep hue, bright but not clipped by bloom
    wireCol = mix(wireRamp, vec3(0.95, 0.98, 1.0), mix(0.05, 0.18, wMajor));
  }
}
float zAlpha = evalZoneAlpha(vW.xz, n1);

float basinDep = max(dep, rawDep);
float edgeAlpha = smoothstep(0.04, 0.62, m) * smoothstep(0.03, 1.15, basinDep) * zAlpha;
float holoWire = clamp(uIntroDry * uWire, 0.0, 1.0);
if (uLakeOnly > 0.995) {
  if (edgeAlpha < 0.01) discard;
  float isoWire = (isoline(rawDep, 1.0, 0.42) * 0.26 + isoline(rawDep, 5.0, 0.62) * 0.56) * holoWire;
  float wireStrength = clamp(wireAmt * 0.95 + isoWire, 0.0, 1.0);
  vec3 darkBed = vec3(0.007, 0.018, 0.036) + evalDepthRamp(rawDep) * 0.12;
  vec3 baseBed = mix(wc * mix(1.0, 0.88, uWire), darkBed, holoWire);
  vec3 lakeCol = mix(baseBed, wireCol * mix(1.0, 1.28, holoWire), wireStrength);
  float rimGlow = (1.0 - smoothstep(0.04, 0.48, edgeAlpha)) * mix(0.30, 0.55, holoWire);
  vec3 finalCol = (lakeCol + vec3(0.22, 0.68, 0.92) * rimGlow) * (1.0 - uPortalLake * 0.92);
  if (!gl_FrontFacing) finalCol = finalCol * 1.45 + vec3(0.02, 0.07, 0.12);
  diffuseColor.rgb = finalCol;
  diffuseColor.a = mix(
    clamp(edgeAlpha * 0.92, 0.0, 0.95),
    clamp(edgeAlpha * (0.28 + 0.70 * wireAmt), 0.0, 0.96),
    uWire
  );
} else {
  // Outside selected sub-zone (Baie / Vallée), softly fade back to natural satellite photo
  vec3 mapCol = mix(mix(photo * closeGrain, col, 0.22), col, zAlpha);
  if (uLakeOnly > 0.002) {
    float landProg = 1.0 - uLakeOnly;
    float landOutDist = max(-sd, 0.0);
    float frontRadius = landProg * landProg * 11500.0 + (n1 - 0.5) * 340.0 + (n2 - 0.5) * 120.0;
    if (edgeAlpha < 0.01 && landOutDist > frontRadius) discard;
    float frontGlow = exp(-abs(landOutDist - frontRadius) / 95.0) * smoothstep(0.01, 0.95, landProg) * (1.0 - m);
    mapCol += vec3(0.30, 0.72, 0.96) * frontGlow * 0.48;
  }
  float wireLake = smoothstep(0.25, 0.75, m) * zAlpha;
  mapCol *= mix(1.0, 0.90, uWire * wireLake);   // slight dim under the grid so lines read
  diffuseColor.rgb = mix(mapCol, wireCol, wireAmt * wireLake * 0.88) * (1.0 - uPortalLake * wireLake * 0.88);
  diffuseColor.a = 1.0;
}
if (uDebug > 0.5) diffuseColor.rgb = uDebug < 1.5 ? vec3(m) : (uDebug < 2.5 ? vec3(dep / uDMax) : wc);
`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
// Micro-relief de proximité (< 160 m) : rides de sable éolien sur les plages + micro-grain sous-bois
float nearGroundF = (1.0 - smoothstep(35.0, 155.0, camDist)) * (1.0 - smoothstep(-0.2, 1.5, sd));
if (nearGroundF > 0.005 && uLakeOnly < 0.5) {
  float beachZone = (1.0 - smoothstep(22.0, 52.0, ld)) * (1.0 - dikeLawn);
  // Rides de sable sinueuses (vent d'ouest, pas ~0,75 m, ondulées par bruit basse fréquence)
  float warp = (n2 - 0.5) * 4.2 + (n3 - 0.5) * 1.4;
  float rPhase = (vW.x * 0.86 + vW.z * 0.51) * 7.8 + warp;
  float rSlope = cos(rPhase) * 0.34 + cos(rPhase * 2.15 + 0.8) * 0.10;
  // Micro-grain organique (sable + aiguilles de pin)
  float gDx = (texture2D(uNoise, vW.xz * 0.42 + vec2(0.02, 0.0)).r - texture2D(uNoise, vW.xz * 0.42 - vec2(0.02, 0.0)).r);
  float gDz = (texture2D(uNoise, vW.xz * 0.42 + vec2(0.0, 0.02)).r - texture2D(uNoise, vW.xz * 0.42 - vec2(0.0, 0.02)).r);
  // Les rides s'adoucissent sur le sable détrempé tout au bord de l'eau
  float dryRippleMask = beachZone * smoothstep(0.6, 3.2, ld);
  vec2 wPerturb = vec2(0.86, 0.51) * (rSlope * dryRippleMask * 0.44) + vec2(gDx, gDz) * mix(0.28, 0.55, beachZone);
  vec3 bumpWorld = normalize(vec3(wPerturb.x * nearGroundF, 1.0, wPerturb.y * nearGroundF));
  vec3 bumpView = normalize(mat3(viewMatrix) * bumpWorld) * faceDirection;
  normal = normalize(mix(normal, bumpView, nearGroundF * 0.78));
}
// Inside the lake basin (sd > 0 m), analytical C2 cubic B-spline reliefShade already lights slopes & canyons;
// flattening the coarse 10-20 m mesh PBR normal across the entire basin eliminates triangular Gouraud diamond & bank sawtooth facets while preserving terrestrial relief outside the lake.
float basinFlatN = smoothstep(-0.4, 3.2, sd);
if (basinFlatN > 0.001) {
  vec3 upViewN = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)) * faceDirection;
  normal = normalize(mix(normal, upViewN, basinFlatN));
}
`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uPortalLake > 0.002) {
  float lakeCovP = smoothstep(0.03, 0.58, m) * smoothstep(0.02, 0.95, rawDep);
  if (lakeCovP > 0.005) {
    float kDepP = clamp(rawDep / 22.0, 0.0, 1.0);
    float ca1P = catonVnoise(vW.xz / 340.0 + vec2(0.35, -0.12) * uTime);
    float ca2P = catonVnoise(vW.xz / 520.0 + vec2(-0.20, 0.18) * uTime);
    float causticP = 0.86 + ca1P * ca2P * 0.55 * (1.0 - kDepP * 0.60);
    float nSwP = texture2D(uNoise, vW.xz / 1400.0).r;
    float hDistP = length(vW.xz - vec2(3950.0, -880.0)) * 0.72 + (22.0 - rawDep) * 95.0 + (nSwP - 0.5) * 420.0;
    float waveFrontP = fract(uTime / 9.5) * 16200.0 - 1200.0;
    float swellP = exp(-abs(hDistP - waveFrontP) / 700.0) * 0.28;
    vec3 shColP = catonSrgb(vec3(0.306, 0.627, 0.831));
    vec3 dpColP = catonSrgb(vec3(0.024, 0.133, 0.290));
    vec3 crColP = catonSrgb(vec3(0.808, 0.918, 1.0));
    vec3 bodyP = mix(mix(shColP, dpColP, pow(kDepP, 0.80)) * causticP * 0.56, crColP * 0.68, clamp(swellP, 0.0, 1.0));
    float fwDP = max(fwidth(rawDep), 0.014);
    float iso2P  = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 2.0) / fwDP);
    float iso5P  = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 5.0) / fwDP);
    float iso10P = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 10.0) / fwDP);
    float iso15P = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 15.0) / fwDP);
    float iso19P = 1.0 - smoothstep(0.45, 1.65, abs(rawDep - 19.0) / fwDP);
    float shoreLineP = (1.0 - smoothstep(0.45, 1.75, abs(sd - 1.4) / max(fwidth(sd), 0.25))) * 0.58;
    float isoStrokeP = clamp(max(max(shoreLineP, max(iso2P * 0.52, iso5P * 0.60)), max(iso10P * 0.68, max(iso15P * 0.74, iso19P * 0.80))), 0.0, 1.0);
    bodyP = mix(bodyP, catonSrgb(vec3(0.624, 0.824, 0.961)), isoStrokeP);
    vec2 relPitP = normalize(vW.xz - vec2(-1150.0, -380.0));
    vec2 relBayP = normalize(vW.xz - vec2(-350.0, -450.0));
    float c2P  = pow(max(dot(relBayP, vec2(cos(uTime * 0.37 + 0.4), sin(uTime * 0.37 + 0.4))), 0.0), 34.0);
    float c5P  = pow(max(dot(relBayP, vec2(cos(uTime * -0.31 + 2.1), sin(uTime * -0.31 + 2.1))), 0.0), 30.0);
    float c10P = pow(max(dot(relPitP, vec2(cos(uTime * 0.27 + 4.0), sin(uTime * 0.27 + 4.0))), 0.0), 26.0);
    float c15P = pow(max(dot(relPitP, vec2(cos(uTime * -0.24 + 1.2), sin(uTime * -0.24 + 1.2))), 0.0), 22.0);
    float c19P = pow(max(dot(relPitP, vec2(cos(uTime * 0.21 + 3.3), sin(uTime * 0.21 + 3.3))), 0.0), 18.0);
    float cometP = clamp(iso2P * c2P + iso5P * c5P + iso10P * c10P + iso15P * c15P + iso19P * c19P, 0.0, 1.0);
    bodyP += catonSrgb(vec3(0.90, 0.96, 1.0)) * cometP * 0.85;
    totalEmissiveRadiance += bodyP * lakeCovP * uPortalLake;
  }
}
`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
if (uMorph < 0.999 && uLakeOnly < 0.5) {
  // Onde continue sans couture (exactement la même équation que groundMat !) appliquée APRÈS éclairage/tonemapping/fog :
  // garantit 0 écart de teinte avec #060f1a et avec le maillage non éclairé de loadingWireframe.js !
  float wn1M = texture2D(uNoise, vW.xz / 1400.0).r;
  float wn2M = texture2D(uNoise, vW.xz / 340.0 + 0.37).r;
  float rWave = length(vW.xz - vec2(1200.0, -650.0)) + (wn1M - 0.5) * 620.0 + (wn2M - 0.5) * 190.0;
  float fadeEnd = smoothstep(0.88, 1.0, uMorph);
  float reveal = clamp(max(smoothstep(uMorphRadius + 460.0, uMorphRadius - 460.0, rWave), fadeEnd), 0.0, 1.0);
  float activeWave = 1.0 - smoothstep(0.86, 1.0, uMorph);

  float mFine = wireGrid(vW.xz, wStep, 0.12) * (1.0 - smoothstep(0.10, 1.0, wFade));
  float mMajor = wireGrid(vW.xz, wStep * 10.0, 0.28);
  float mWireAmt = clamp(max(mFine * 0.28, mMajor * 0.52), 0.0, 1.0);
  vec3 mRamp = evalDepthRamp(rawDep);
  mRamp = mRamp / max(max(mRamp.r, max(mRamp.g, mRamp.b)), 0.20) * 0.82;
  vec3 mWireCol = mix(mRamp, vec3(0.95, 0.98, 1.0), mix(0.05, 0.16, mMajor));

  // Raccord 1:1 avec le lac filaire bleu/cyan d'ouverture (zéro coupure vers le sable)
  vec3 cyanTintM = srgb(vec3(0.22, 0.74, 0.97));
  vec3 mBlueBed = mix(mRamp, cyanTintM, 0.28) * (0.28 + 0.52 * reliefShade);

  float fwRaw = max(fwidth(rawDep), 1e-5);
  float mIso1 = isoline(rawDep, 1.0, 0.46) * smoothstep(0.25, 0.65, rawDep) * (1.0 - smoothstep(0.45, 1.50, fwRaw));
  float mIso5 = isoline(rawDep, 5.0, 0.64) * smoothstep(0.25, 0.65, rawDep) * (1.0 - smoothstep(1.40, 3.20, fwRaw));
  mBlueBed = mix(mBlueBed, mix(cyanTintM, vec3(0.84, 0.96, 1.0), 0.35), max(mIso1 * 0.32, mIso5 * 0.52));

  float leadDelta = rWave - uMorphRadius;
  float filamentLead = exp(-max(leadDelta, 0.0) / 520.0) * smoothstep(-240.0, 50.0, leadDelta) * activeWave;
  float crestRim = exp(-abs(leadDelta) / 210.0) * activeWave;

  float lakeEdge = smoothstep(-4.0, 38.0, sd) * smoothstep(0.02, 0.70, rawDep);
  float wireAlpha = clamp(lakeEdge * (0.92 + 0.42 * mWireAmt), 0.0, 0.96);
  vec3 goldSpark = mix(cyanTintM, vec3(1.0, 0.86, 0.52), 0.68) * filamentLead * (0.14 + 0.90 * max(mWireAmt, max(mIso1 * 0.5, mIso5 * 0.85)));
  vec3 wireLinear = mix(mBlueBed * 0.80, mWireCol, mWireAmt * 0.95)
    + cyanTintM * (1.0 - smoothstep(0.04, 0.46, lakeEdge)) * 0.20
    + goldSpark;
  vec3 wireSrgb = pow(max(wireLinear, vec3(0.0)), vec3(1.0 / 2.2));
  vec3 voidSrgb = vec3(6.0 / 255.0, 15.0 / 255.0, 26.0 / 255.0);
  vec3 preMorphSrgb = mix(voidSrgb, wireSrgb, wireAlpha);

  gl_FragColor.rgb = mix(preMorphSrgb, gl_FragColor.rgb, reveal)
    + mix(vec3(0.45, 0.88, 1.0), vec3(1.0, 0.88, 0.56), 0.52) * crestRim * (0.22 + 0.34 * lakeEdge);
}
`);
  };
  return { uniforms, bedMat };
}

/**
 * Shader de la surface d'eau du lac : normal map 512² anisotrope multi-échelles + risées de vent,
 * Fresnel physique sans voile laiteux, scintillement solaire GGX bi-lobe, transparence bathymétrique et écume douce.
 */
export function createLakeWaterMaterial({
  morphShared, landNoise, dataTex, gourgueTex, maskTex,
  xmin, zmin, W, D, uNVec, gourgueMeta, waterDelta, maxAnisotropy = 8,
}) {
  const waterNormalTex = getWaterNormalTexture(maxAnisotropy);
  const waterU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 },
    uSun: { value: new THREE.Vector3(0.4, 0.7, 0.5) },
    uSunCol: { value: new THREE.Color('#fff6e8') },
    uFoam: { value: 1 }, uClear: { value: 0.84 }, uWaterDelta: { value: waterDelta }, uLakeOnly: { value: 0 }, uFade: { value: 1 }, uCinema: { value: 0 },
    uWave: { value: 1 }, // intensité des vagues (menu « Eau du lac » : Calme 0,45 · Normal 1 · Agité 1,8)
    uSkyH: { value: new THREE.Color('#d4e7f4') },
    uSkyZ: { value: new THREE.Color('#3d7ec4') },
    uTint: { value: new THREE.Color('#074458') },
    uOrigin: { value: new THREE.Vector2(xmin, zmin) },
    uSize: { value: new THREE.Vector2(W, D) },
    uN: { value: uNVec },
    uZoneMask: { value: new THREE.Vector3(1, 0, 0) },
  }]);
  Object.assign(waterU, {
    uNoise: { value: landNoise }, uWaterNormal: { value: waterNormalTex },
    uData: { value: dataTex }, uDataGourgue: { value: gourgueTex }, uMask: { value: maskTex },
    uGourgueOrigin: { value: new THREE.Vector2(gourgueMeta.xmin, gourgueMeta.zmin) },
    uGourgueSize: { value: new THREE.Vector2((gourgueMeta.nx - 1) * gourgueMeta.cell, (gourgueMeta.nz - 1) * gourgueMeta.cell) },
    uGourgueN: { value: new THREE.Vector2(gourgueMeta.nx, gourgueMeta.nz) },
    uDikeCutout: { value: 0 }, // la digue est un volume plein (src/beaurivageDike.js) : plus de trou dans l'eau
    ...morphShared,
  });

  const wmat = new THREE.ShaderMaterial({
    uniforms: waterU, transparent: true, depthWrite: false, fog: true,
    vertexShader: `
#include <common>
#include <fog_pars_vertex>
varying vec3 vW;
varying vec3 vOrthoViewDir;
varying float vCamDepth;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  vCamDepth = -mvPosition.z;
  vOrthoViewDir = projectionMatrix[3][3] > 0.5
    ? normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]))
    : vec3(0.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
#include <common>
#include <fog_pars_fragment>
varying vec3 vW;
varying vec3 vOrthoViewDir;
varying float vCamDepth;
uniform float uTime, uFoam, uClear, uWaterDelta, uLakeOnly, uFade, uCinema, uMorph, uMorphRadius, uFillGlow, uDikeCutout;
uniform float uWave;
uniform sampler2D uNoise, uWaterNormal, uData, uDataGourgue, uMask;
uniform vec3 uSun, uSunCol, uSkyH, uSkyZ, uTint, uZoneMask;
uniform vec2 uOrigin, uSize, uN, uGourgueOrigin, uGourgueSize, uGourgueN;

vec3 srgbW(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

void main() {
  vec2 g = (vW.xz - uOrigin) / uSize;
  float mask = texture2D(uMask, g).r;
  vec2 dl = texture2D(uData, (g * (uN - 1.0) + 0.5) / uN).rg;
  float rawDepW = max(dl.r, 0.0);
  vec2 ggUvW = (vW.xz - uGourgueOrigin) / uGourgueSize;
  if (ggUvW.x > 0.002 && ggUvW.x < 0.998 && ggUvW.y > 0.002 && ggUvW.y < 0.998) {
    float ggEdgeW = min(min(vW.x - uGourgueOrigin.x, uGourgueOrigin.x + uGourgueSize.x - vW.x), min(vW.z - uGourgueOrigin.y, uGourgueOrigin.y + uGourgueSize.y - vW.z));
    float dHiW = max(texture2D(uDataGourgue, (ggUvW * (uGourgueN - 1.0) + 0.5) / uGourgueN).r, 0.0);
    rawDepW = mix(rawDepW, dHiW, smoothstep(0.0, 120.0, ggEdgeW));
  }
  float s = dl.g;
  if (vW.x > 4830.0 && vW.x < 5022.0 && vW.z > -812.0 && vW.z < -718.0) {
    vec2 dRelBv = vW.xz - vec2(4940.0, -786.0);
    float tDkBv = dot(dRelBv, vec2(0.75156, 0.65967));
    float sDkBv = dot(dRelBv, vec2(-0.65967, 0.75156));
    float basinS = mix(-5.0, -22.0, smoothstep(20.0, 45.0, tDkBv)); // bassin du port : en eau jusqu'au ponton
    float dikeWaterFix = smoothstep(-18.0, -11.0, tDkBv) * (1.0 - smoothstep(78.0, 84.0, tDkBv))
                       * smoothstep(basinS - 5.0, basinS, sDkBv) * (1.0 - smoothstep(17.0, 25.0, sDkBv));
    vec2 eSw = (vW.xz - vec2(4878.0, -756.0)) / vec2(44.0, 30.0);
    float swSpitFix = (1.0 - smoothstep(0.68, 1.0, length(eSw))) * (1.0 - smoothstep(-733.0, -722.0, vW.z));
    float fixW = clamp(max(dikeWaterFix, swSpitFix), 0.0, 1.0);
    s = mix(s, max(s, 3.2), fixW);
    mask = mix(mask, 1.0, fixW);
    float dikeTargetDep = mix(0.36, 1.35, smoothstep(basinS - 2.0, 5.0, sDkBv));
    float dikeDepFade = smoothstep(-22.0, -11.0, tDkBv) * (1.0 - smoothstep(72.0, 84.0, tDkBv))
                      * smoothstep(basinS - 5.0, basinS + 3.0, sDkBv) * (1.0 - smoothstep(13.0, 26.0, sDkBv));
    rawDepW = max(rawDepW, max(dikeDepFade * dikeTargetDep, swSpitFix * 0.45));
  }
  float subLevelW = rawDepW + uWaterDelta;
  float dep = max(subLevelW, 0.0);

  float shoreAlpha = smoothstep(-0.35, 2.4, s) * smoothstep(0.15, 0.85, mask);
  if (uZoneMask.x < 0.999 && uLakeOnly > 0.5) {
    vec2 bCw = (vW.xz - vec2(4200.0, -560.0)) / vec2(1580.0, 1020.0);
    float mBayW = 1.0 - smoothstep(0.76, 1.0, length(bCw));
    vec2 vCw = (vW.xz - vec2(1900.0, -1100.0)) / vec2(1520.0, 760.0);
    float mValW = 1.0 - smoothstep(0.76, 1.0, length(vCw));
    shoreAlpha *= clamp(max(uZoneMask.x, max(uZoneMask.y * mBayW, uZoneMask.z * mValW)), 0.0, 1.0);
  }
  if (uDikeCutout > 0.01 && vW.x > 4928.0 && vW.x < 4992.0 && vW.z > -795.0 && vW.z < -734.0) {
    vec2 dRelW = vW.xz - vec2(4940.0, -786.0);
    float tDkW = dot(dRelW, vec2(0.75156, 0.65967));
    float sDkW = dot(dRelW, vec2(-0.65967, 0.75156));
    float sWaterLim = mix(3.35, 7.25, smoothstep(-7.5, 5.5, tDkW));
    float inStem = smoothstep(-8.95, -8.65, tDkW) * (1.0 - smoothstep(52.5, 54.5, tDkW))
                 * smoothstep(-0.12, 0.10, sDkW) * (1.0 - smoothstep(sWaterLim - 0.35, sWaterLim + 0.15, sDkW));
    float tBackH = -0.12 + (sDkW + 0.17) * 0.339;
    float tFrontH = -8.76 - (sDkW + 0.17) * 0.169;
    float sOuterH = -5.56 + (-1.95 - tDkW) * 0.168;
    float inHead = smoothstep(tFrontH, tFrontH + 0.25, tDkW) * (1.0 - smoothstep(tBackH - 0.25, tBackH, tDkW))
                 * smoothstep(sOuterH, sOuterH + 0.25, sDkW) * (1.0 - smoothstep(-0.25, 0.05, sDkW));
    shoreAlpha *= 1.0 - clamp(max(inStem, inHead), 0.0, 1.0) * uDikeCutout;
  }
  if (uWaterDelta < -0.005) shoreAlpha *= smoothstep(-0.02, 0.72, subLevelW);
  if (shoreAlpha < 0.004 && mask < 0.25) discard;

  bool isOrthoCam = dot(vOrthoViewDir, vOrthoViewDir) > 0.25;
  vec3 toCam = cameraPosition - vW;
  float dist = isOrthoCam ? max(vCamDepth, 1.0) : max(length(toCam), 1e-3);
  vec3 V = isOrthoCam ? normalize(vOrthoViewDir) : (toCam / dist);
  vec2 p = vW.xz;

  // Clapot multi-échelles vivant sur toute la surface du lac (zéro zone morte huileuse et zéro moiré périodique au large)
  float att = 1.0 / (1.0 + dist / 9500.0);
  float shoreCalm = smoothstep(0.18, 2.8, dep) * smoothstep(0.3, 9.0, s);
  float midFade = mix(0.42, 1.0, 1.0 - smoothstep(1800.0, 7200.0, dist));
  float windGustA = texture2D(uNoise, p / 1150.0 + vec2(0.0020, -0.0013) * uTime).r;
  float windGustB = texture2D(uNoise, p / 480.0 + vec2(-0.0015, 0.0019) * uTime + 0.37).r;
  float windGust = 0.78 + 0.44 * (windGustA * 0.65 + windGustB * 0.35);
  float windShelter = shoreCalm * midFade * windGust;
  vec3 N = vec3(0.0, 1.0, 0.0);
  if (windShelter > 0.004) {
    mat2 wRot1 = mat2(0.82, -0.57, 0.57, 0.82);
    mat2 wRot2 = mat2(0.45, 0.89, -0.89, 0.45);
    mat2 wRot3 = mat2(-0.66, 0.75, -0.75, -0.66);
    // Léger gauchissement organique (domain warp) qui brise tout motif périodique de tuile à 4–10 km
    vec2 pWarp = p + vec2(windGustA - 0.5, windGustB - 0.5) * 42.0;
    float farMix = smoothstep(1400.0, 4800.0, dist);
    vec2 uv1 = pWarp / 62.0 + vec2(0.013, 0.009) * uTime;
    vec2 uv2 = (wRot1 * pWarp) / 23.0 + vec2(-0.019, 0.015) * uTime;
    vec3 n1 = texture2D(uWaterNormal, uv1).rgb * 2.0 - 1.0;
    vec3 n2 = texture2D(uWaterNormal, uv2).rgb * 2.0 - 1.0;
    // Double couche macro à rapports incommensurables (195 m & 337 m) : texture d'eau naturelle jusqu'à l'horizon sans stries
    vec2 uvMacroA = (wRot2 * pWarp) / 195.0 + vec2(0.0048, 0.0036) * uTime;
    vec2 uvMacroB = (wRot3 * pWarp) / 337.0 + vec2(-0.0032, 0.0044) * uTime;
    vec3 nMacroA = texture2D(uWaterNormal, uvMacroA).rgb * 2.0 - 1.0;
    vec3 nMacroB = texture2D(uWaterNormal, uvMacroB).rgb * 2.0 - 1.0;
    vec2 slope = n1.xz * mix(0.48, 0.22, farMix)
               + n2.xz * mix(0.42, 0.14, farMix)
               + (nMacroA.xz * 0.24 + nMacroB.xz * 0.22) * farMix;

    float nearDetail = 1.0 - smoothstep(450.0, 2600.0, dist);
    if (nearDetail > 0.01) {
      vec2 uv3 = (wRot2 * p) / 9.2 + vec2(0.025, -0.021) * uTime;
      vec3 n3 = texture2D(uWaterNormal, uv3).rgb * 2.0 - 1.0;
      slope += n3.xz * (0.28 * nearDetail);
    }

    float waveAmp = 0.34 * windShelter * uWave;
    N = normalize(vec3(slope.x * waveAmp, 1.0, slope.y * waveAmp));
  }

  float cosT = max(dot(N, V), 0.0);
  float F = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);

  // Reflet ciel naturel : azur lumineux au zénith, horizon adouci (évite le voile gris-argenté huileux)
  vec3 Rv = reflect(-V, N);
  Rv.y = max(Rv.y, 0.0);
  vec3 skyHorizon = mix(uSkyH * vec3(0.84, 0.93, 1.02), uSkyZ, 0.22);
  vec3 skyc = mix(skyHorizon, uSkyZ, pow(clamp(Rv.y, 0.0, 1.0), 0.42));
  vec2 cloudUv = Rv.xz / (Rv.y + 0.18) * 0.055 + vec2(0.0018, 0.0011) * uTime;
  float cN = texture2D(uNoise, cloudUv).r * 0.65 + texture2D(uNoise, cloudUv * 2.3 + 0.31).r * 0.35;
  float cloudMask = smoothstep(0.54, 0.80, cN) * smoothstep(0.04, 0.30, Rv.y);
  skyc = mix(skyc, mix(skyHorizon, vec3(0.92, 0.96, 1.0), 0.55), cloudMask * 0.22);
  float sunAlign = max(dot(normalize(Rv), uSun), 0.0);
  float sunHalo = pow(sunAlign, 6.0);
  skyc += uSunCol * sunHalo * 0.16 * (1.0 - smoothstep(0.0, 0.38, Rv.y));

  // Scintillement solaire GGX bi-lobe en linéaire HDR + anti-scintillement dérivatif fwidth(N)
  vec3 Hvec = normalize(V + uSun);
  float NoH = max(dot(N, Hvec), 0.0);
  float cinBoost = mix(1.0, 1.75, uCinema);
  float nVar = clamp(dot(fwidth(N), vec3(1.0)) * 2.4, 0.0, 0.65);
  float sharpExp = mix(340.0, 95.0, nVar);
  float sharpAmp = mix(1.45, 0.72, nVar);
  float sharpGlint = pow(NoH, sharpExp) * sharpAmp * cinBoost;
  float broadSheen = pow(NoH, 72.0) * 0.13 * mix(1.0, 1.35, uCinema);
  float rawGlint = (sharpGlint + broadSheen) * mix(1.0, 0.58, uClear);
  float glintAmp = rawGlint / (1.0 + rawGlint * 0.30);
  vec3 sunGlintCol = mix(uSunCol, srgbW(vec3(1.0, 0.94, 0.78)), mix(0.48, 0.65, uCinema)) * glintAmp;

  // Absorption spectrale Beer-Lambert (hauts-fonds sablonneux -> turquoise émeraude -> bleu-vert profond)
  // + diffusion turquoise dans les crêtes face au soleil
  vec3 beerT = exp(-vec3(0.42, 0.14, 0.11) * dep);
  vec3 sandShallow = srgbW(vec3(0.28, 0.54, 0.52));
  vec3 shallowTint = mix(srgbW(vec3(0.07, 0.42, 0.48)), srgbW(vec3(0.05, 0.58, 0.60)), uCinema);
  vec3 bodyCol = mix(uTint, mix(shallowTint, sandShallow, beerT.r * 0.48), clamp(beerT.g, 0.0, 1.0));
  float sss = pow(max(dot(V, -uSun), 0.0), 3.0) * max(1.0 - N.y, 0.0) * mix(2.2, 4.2, uCinema) * (1.0 - smoothstep(0.0, 6.0, dep) * 0.45);
  bodyCol += mix(srgbW(vec3(0.06, 0.28, 0.30)), srgbW(vec3(0.07, 0.44, 0.42)), uCinema) * sss;

  // Caustiques solaires animées à micro-dispersion chromatique sur les hauts-fonds sablonneux (< 3,4 m)
  if (dep > 0.06 && dep < 3.4 && dist < 950.0) {
    float caustDepth = smoothstep(0.06, 0.42, dep) * (1.0 - smoothstep(1.15, 3.35, dep));
    float caustDist = 1.0 - smoothstep(260.0, 920.0, dist);
    vec2 cUv1 = p / 5.4 + vec2(0.018, 0.013) * uTime;
    vec2 cUv2 = (mat2(0.72, -0.69, 0.69, 0.72) * p) / 4.1 + vec2(-0.015, 0.019) * uTime;
    vec2 refrOff = N.xz * 0.045;
    float c1 = texture2D(uWaterNormal, cUv1).r;
    float c2 = texture2D(uWaterNormal, cUv2).g;
    float c1R = texture2D(uWaterNormal, cUv1 + refrOff).r;
    float c1B = texture2D(uWaterNormal, cUv1 - refrOff).r;
    float webR = pow(clamp(1.0 - abs(c1R - c2) * 3.1, 0.0, 1.0), 4.0);
    float webG = pow(clamp(1.0 - abs(c1 - c2) * 3.1, 0.0, 1.0), 4.0);
    float webB = pow(clamp(1.0 - abs(c1B - c2) * 3.1, 0.0, 1.0), 4.0);
    float sunVis = smoothstep(0.08, 0.42, uSun.y);
    vec3 caustRgb = vec3(webR * 0.62, webG * 0.90, webB * 0.94);
    bodyCol += uSunCol * srgbW(caustRgb) * caustDepth * caustDist * sunVis * mix(0.22, 0.48, uClear);
  }

  // Panache naturel d'eau sombre (tanins) de la rivière La Gourgue dans sa petite baie (est de la digue de Beaurivage)
  // avec dégradé organique vers l'eau turquoise du lac à la sortie de la baie
  float gourgueBay = 0.0;
  if (p.x > 4820.0 && p.x < 5045.0 && p.y > -870.0 && p.y < -640.0) {
    vec2 relG = p - vec2(4988.0, -736.0);
    // uG : distance le long de la digue vers le large (0 = racine, 75 = bout de digue / sortie de baie)
    // vG : distance perpendiculaire vers l'intérieur de la baie de La Gourgue (> 0 dans la baie, < 0 côté port)
    float uG = dot(relG, vec2(-0.80, -0.60));
    float vG = dot(relG, vec2(-0.60, 0.80));
    float pN1 = texture2D(uNoise, p / 46.0 + vec2(0.004, -0.003) * uTime).r;
    float pN2 = texture2D(uNoise, p / 19.0 + vec2(-0.005, 0.004) * uTime).r;
    float plumeWarp = (pN1 - 0.5) * 28.0 + (pN2 - 0.5) * 11.0;
    // Net côté digue (ne déborde pas sur le port de Beaurivage), plus souple à la sortie vers le large
    float dikeMask = smoothstep(-2.0 - smoothstep(64.0, 96.0, uG) * 16.0, 5.5, vG);
    float southMask = 1.0 - smoothstep(68.0, 108.0, vG + plumeWarp * 0.35);
    float exitGrad = 1.0 - smoothstep(46.0, 128.0, uG + plumeWarp);
    float backMask = smoothstep(-32.0, -4.0, uG);
    gourgueBay = clamp(dikeMask * southMask * exitGrad * backMask, 0.0, 1.0);
    vec3 gourgueCol = srgbW(vec3(0.05, 0.15, 0.21));
    bodyCol = mix(bodyCol, gourgueCol, gourgueBay * 0.94);
  }

  // Micro-rugosité de crête & modulation des risées de vent : empêche l'aspect nappe d'huile laiteuse au large
  float windShade = 0.92 + 0.14 * clamp((windGust - 0.78) / 0.44, 0.0, 1.0);
  float reflWeight = clamp(F * mix(0.86, 0.62, smoothstep(2200.0, 8800.0, dist)), 0.0, 0.72);
  vec3 col = mix(bodyCol * windShade, skyc, reflWeight) + sunGlintCol;

  // Opacity: volume d'eau turquoise/saphir lisible sans voile argenté opaque à angle rasant
  float depthOp = smoothstep(0.0, 1.8, dep);
  float baseOp = mix(0.86, 0.14, uClear);
  float a = clamp(baseOp * depthOp + F * mix(0.82, 0.28, uClear) + glintAmp * mix(0.62, 0.34, uClear), 0.0, 0.94);
  if (gourgueBay > 0.001) {
    float bayOp = gourgueBay * 0.82 * smoothstep(0.0, 0.42, dep);
    a = max(a, bayOp);
  }

  // Écume animée de ressac doux le long du rivage (évaluée uniquement près du rivage)
  float foam = 0.0;
  if (uFoam > 0.001 && (s < 4.2 || (uWaterDelta < -0.15 && dep < 0.75))) {
    float swash = sin(uTime * 1.15 + p.x * 0.042 + p.y * 0.036) * 0.5 + 0.5;
    float sAnim = s - swash * 0.85;
    float fn1 = texture2D(uNoise, p / 8.5 + vec2(0.012, -0.008) * uTime).r;
    float fn2 = texture2D(uNoise, p / 26.0).r;
    float foamNoise = smoothstep(0.34, 0.78, fn1 * 0.65 + fn2 * 0.35);
    float modernEdge = (1.0 - smoothstep(0.10, 2.5, sAnim)) * step(-0.18, uWaterDelta);
    float recededEdge = (1.0 - smoothstep(0.04, 0.52, dep)) * smoothstep(-0.02, 0.14, rawDepW + uWaterDelta) * step(0.18, -uWaterDelta);
    float edgeLace = max(modernEdge, recededEdge) * foamNoise;
    foam = clamp(edgeLace * (0.48 + 0.24 * swash), 0.0, 1.0) * uFoam * 0.42 * att;
    col = mix(col, srgbW(vec3(0.95, 0.98, 0.99)), foam * 0.88);
    a = max(a, foam * 0.76);
  }

  a *= shoreAlpha;
  if (uMorph < 0.999 || uFillGlow > 0.002) {
    float wReveal = 1.0;
    if (uMorph < 0.999) {
      float wn1W = texture2D(uNoise, p / 1400.0).r;
      float wn2W = texture2D(uNoise, p / 340.0 + 0.37).r;
      float rWaveW = length(p - vec2(1200.0, -650.0)) + (wn1W - 0.5) * 620.0 + (wn2W - 0.5) * 190.0;
      wReveal = clamp(max(smoothstep(uMorphRadius + 380.0, uMorphRadius - 380.0, rWaveW), smoothstep(0.88, 1.0, uMorph)), 0.0, 1.0);
    }
    // Fine dentelle d'écume naturelle brisée par bruit pendant la crue (zéro biseau blanc continu)
    if (uFillGlow > 0.002 && subLevelW > -0.02 && subLevelW < 0.85) {
      float rN1 = texture2D(uNoise, p / 14.0 + vec2(0.014, -0.009) * uTime).r;
      float rN2 = texture2D(uNoise, p / 38.0).r;
      float laceBreak = smoothstep(0.42, 0.80, rN1 * 0.62 + rN2 * 0.38);
      float riseSwash = exp(-abs(subLevelW - 0.14) / 0.28) * smoothstep(-0.02, 0.14, subLevelW) * laceBreak * uFillGlow * shoreAlpha;
      col = mix(col, srgbW(vec3(0.88, 0.96, 0.99)), riseSwash * 0.34);
      a = max(a, riseSwash * 0.22);
    }
    a *= wReveal;
  }

  // Les pontons, quais et bateaux des 6 ports sont modélisés en 3D : on ne repeint plus ceux de la photo aérienne
  // à plat sur l'eau (ancien bloc « floatDock », retiré).
  a *= uFade;
  if (a < 0.004) discard;

  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
  return { waterU, wmat };
}
