// Shader TSL de la surface d'eau physique du lac de Cazaux-Sanguinet (WebGPU + repli WebGL2).
import * as THREE from 'three/webgpu';
import {
  Fn, If, Discard,
  float, vec2, vec3, vec4, uniform, texture, time,
  positionWorld, positionView, cameraPosition, cameraProjectionMatrix, cameraViewMatrix,
  abs, max, min, mix, clamp, dot, pow, exp, sin, cos, length, normalize, reflect, smoothstep, step, fwidth,
} from 'three/tsl';
import { getWaterNormalTexture } from '../waterNormalMap.js';

const rot2 = (v, c, s) => vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)));
const srgbLin = c => pow(max(c, vec3(0.0)), vec3(2.2));

export function createLakeWaterMaterialTSL({
  morphShared, landNoise, dataTex, gourgueTex, maskTex,
  xmin, zmin, W, D, uNVec, gourgueMeta, waterDelta, maxAnisotropy = 8,
}) {
  const waterNormalTex = getWaterNormalTexture(maxAnisotropy);

  const uTime = uniform(0);
  const uSun = uniform(new THREE.Vector3(0.4, 0.7, 0.5));
  const uSunCol = uniform(new THREE.Color('#fff6e8'));
  const uFoam = uniform(1);
  const uClear = uniform(0.84);
  const uWaterDelta = uniform(waterDelta ?? 0);
  const uLakeOnly = uniform(0);
  const uFade = uniform(1);
  const uCinema = uniform(0);
  const uWave = uniform(0); // vagues désactivées (surface plane)
  const uDikeCutout = uniform(0); // la digue est un volume plein (src/beaurivageDike.js) : plus de trou dans l'eau
  const uSkyH = uniform(new THREE.Color('#d4e7f4'));
  const uSkyZ = uniform(new THREE.Color('#3d7ec4'));
  const uTint = uniform(new THREE.Color('#074458'));
  const uOrigin = uniform(new THREE.Vector2(xmin, zmin));
  const uSize = uniform(new THREE.Vector2(W, D));
  const uN = uniform(uNVec.clone ? uNVec.clone() : new THREE.Vector2(uNVec.x, uNVec.y));
  const uZoneMask = uniform(new THREE.Vector3(1, 0, 0));

  const uGourgueOrigin = uniform(new THREE.Vector2(gourgueMeta.xmin, gourgueMeta.zmin));
  const uGourgueSize = uniform(new THREE.Vector2((gourgueMeta.nx - 1) * gourgueMeta.cell, (gourgueMeta.nz - 1) * gourgueMeta.cell));
  const uGourgueN = uniform(new THREE.Vector2(gourgueMeta.nx, gourgueMeta.nz));

  // Synchronisation automatique des objets { value } partagés (morphShared & uNVec)
  const uMorph = uniform(1).onFrameUpdate(() => { uMorph.value = morphShared?.uMorph?.value ?? 1; });
  const uMorphRadius = uniform(40000).onFrameUpdate(() => { uMorphRadius.value = morphShared?.uMorphRadius?.value ?? 40000; });
  const uFillGlow = uniform(0).onFrameUpdate(() => { uFillGlow.value = morphShared?.uFillGlow?.value ?? 0; });
  const uNLive = uN.onFrameUpdate(() => { uNLive.value.set(uNVec.x, uNVec.y); });

  const tNoise = texture(landNoise);
  const tWaterNormal = texture(waterNormalTex);
  const tData = texture(dataTex);
  const tDataGourgue = texture(gourgueTex);
  const tMask = texture(maskTex);

  const waterU = {
    uTime,
    uSun,
    uSunCol,
    uFoam,
    uClear,
    uWaterDelta,
    uLakeOnly,
    uFade,
    uCinema,
    uWave,
    uDikeCutout,
    uSkyH,
    uSkyZ,
    uTint,
    uOrigin,
    uSize,
    uN: uNLive,
    uZoneMask,
    uNoise: tNoise,
    uWaterNormal: tWaterNormal,
    uData: tData,
    uDataGourgue: tDataGourgue,
    uMask: tMask,
    uGourgueOrigin,
    uGourgueSize,
    uGourgueN,
    uMorph,
    uMorphRadius,
    uFillGlow,
  };

  const evalWaterColorAlpha = Fn(() => {
    const p = positionWorld.xz;
    const g = p.sub(uOrigin).div(uSize);
    const mask = tMask.sample(g).r;
    const dataUv = g.mul(uNLive.sub(1.0)).add(0.5).div(uNLive);
    const dl = tData.sample(dataUv).rg;
    const rawDepW = max(dl.x, 0.0).toVar();

    const ggUvW = p.sub(uGourgueOrigin).div(uGourgueSize);
    const inGg = ggUvW.x.greaterThan(0.002)
      .and(ggUvW.x.lessThan(0.998))
      .and(ggUvW.y.greaterThan(0.002))
      .and(ggUvW.y.lessThan(0.998));
    If(inGg, () => {
      const ggEdgeW = min(
        min(p.x.sub(uGourgueOrigin.x), uGourgueOrigin.x.add(uGourgueSize.x).sub(p.x)),
        min(p.y.sub(uGourgueOrigin.y), uGourgueOrigin.y.add(uGourgueSize.y).sub(p.y)),
      );
      const ggSampleUv = ggUvW.mul(uGourgueN.sub(1.0)).add(0.5).div(uGourgueN);
      const dHiW = max(tDataGourgue.sample(ggSampleUv).r, 0.0);
      rawDepW.assign(mix(rawDepW, dHiW, smoothstep(0.0, 120.0, ggEdgeW)));
    });

    const s = dl.y.toVar();
    const maskVar = mask.toVar();
    If(p.x.greaterThan(4830.0).and(p.x.lessThan(5022.0)).and(p.y.greaterThan(-812.0)).and(p.y.lessThan(-718.0)), () => {
      const dRelBv = p.sub(vec2(4940.0, -786.0));
      const tDkBv = dot(dRelBv, vec2(0.75156, 0.65967));
      const sDkBv = dot(dRelBv, vec2(-0.65967, 0.75156));
      const basinS = mix(float(-5.0), float(-22.0), smoothstep(20.0, 45.0, tDkBv)); // bassin du port : en eau jusqu'au ponton
      const dikeWaterFix = smoothstep(-18.0, -11.0, tDkBv).mul(float(1.0).sub(smoothstep(78.0, 84.0, tDkBv)))
        .mul(smoothstep(basinS.sub(5.0), basinS, sDkBv)).mul(float(1.0).sub(smoothstep(17.0, 25.0, sDkBv)));
      const eSw = p.sub(vec2(4878.0, -756.0)).div(vec2(44.0, 30.0));
      const swSpitFix = float(1.0).sub(smoothstep(0.68, 1.0, length(eSw)))
        .mul(float(1.0).sub(smoothstep(-733.0, -722.0, p.y)));
      const fixW = clamp(max(dikeWaterFix, swSpitFix), 0.0, 1.0);
      s.assign(mix(s, max(s, 3.2), fixW));
      maskVar.assign(mix(maskVar, 1.0, fixW));
      const dikeTargetDep = mix(0.36, 1.35, smoothstep(basinS.sub(2.0), 5.0, sDkBv));
      const dikeDepFade = smoothstep(-22.0, -11.0, tDkBv).mul(float(1.0).sub(smoothstep(72.0, 84.0, tDkBv)))
        .mul(smoothstep(basinS.sub(5.0), basinS.add(3.0), sDkBv)).mul(float(1.0).sub(smoothstep(13.0, 26.0, sDkBv)));
      rawDepW.assign(max(rawDepW, dikeDepFade.mul(dikeTargetDep), swSpitFix.mul(0.45)));
    });
    const subLevelW = rawDepW.add(uWaterDelta);
    const dep = max(subLevelW, 0.0);

    const shoreAlpha = smoothstep(-0.35, 2.4, s).mul(smoothstep(0.15, 0.85, maskVar)).toVar();
    If(uZoneMask.x.lessThan(0.999).and(uLakeOnly.greaterThan(0.5)), () => {
      const bCw = p.sub(vec2(4200.0, -560.0)).div(vec2(1580.0, 1020.0));
      const mBayW = float(1.0).sub(smoothstep(0.76, 1.0, length(bCw)));
      const vCw = p.sub(vec2(1900.0, -1100.0)).div(vec2(1520.0, 760.0));
      const mValW = float(1.0).sub(smoothstep(0.76, 1.0, length(vCw)));
      shoreAlpha.mulAssign(clamp(max(uZoneMask.x, max(uZoneMask.y.mul(mBayW), uZoneMask.z.mul(mValW))), 0.0, 1.0));
    });

    // Détourage strict calé au centimètre sur la partie émergée (y > 0) de la digue 3D et du musoir en L
    const nearDike = uDikeCutout.greaterThan(0.01)
      .and(p.x.greaterThan(4928.0)).and(p.x.lessThan(4992.0))
      .and(p.y.greaterThan(-795.0)).and(p.y.lessThan(-734.0));
    If(nearDike, () => {
      const dRelW = p.sub(vec2(4940.0, -786.0));
      const tDkW = dot(dRelW, vec2(0.75156, 0.65967));
      const sDkW = dot(dRelW, vec2(-0.65967, 0.75156));
      const sWaterLim = mix(3.35, 7.25, smoothstep(-7.5, 5.5, tDkW));
      const inStem = smoothstep(-8.95, -8.65, tDkW)
        .mul(float(1.0).sub(smoothstep(52.5, 54.5, tDkW)))
        .mul(smoothstep(-0.12, 0.10, sDkW))
        .mul(float(1.0).sub(smoothstep(sWaterLim.sub(0.35), sWaterLim.add(0.15), sDkW)));
      const tBackH = float(-0.12).add(sDkW.add(0.17).mul(0.339));
      const tFrontH = float(-8.76).sub(sDkW.add(0.17).mul(0.169));
      const sOuterH = float(-5.56).add(float(-1.95).sub(tDkW).mul(0.168));
      const inHead = smoothstep(tFrontH, tFrontH.add(0.25), tDkW)
        .mul(float(1.0).sub(smoothstep(tBackH.sub(0.25), tBackH, tDkW)))
        .mul(smoothstep(sOuterH, sOuterH.add(0.25), sDkW))
        .mul(float(1.0).sub(smoothstep(-0.25, 0.05, sDkW)));
      const dikeInside = clamp(max(inStem, inHead), 0.0, 1.0);
      shoreAlpha.mulAssign(float(1.0).sub(dikeInside.mul(uDikeCutout)));
    });

    If(uWaterDelta.lessThan(-0.005), () => {
      shoreAlpha.mulAssign(smoothstep(-0.02, 0.72, subLevelW));
    });
    If(shoreAlpha.lessThan(0.004).and(maskVar.lessThan(0.25)), () => {
      Discard();
    });

    // Caméra Perspective ou Orthographique
    const isOrthoCam = cameraProjectionMatrix.element(3).element(3).greaterThan(0.5);
    const orthoViewDir = normalize(vec3(
      cameraViewMatrix.element(0).element(2),
      cameraViewMatrix.element(1).element(2),
      cameraViewMatrix.element(2).element(2),
    ));
    const toCam = cameraPosition.sub(positionWorld);
    const camDepth = max(positionView.z.negate(), 1.0);
    const perspDist = max(length(toCam), 1e-3);
    const dist = isOrthoCam.select(camDepth, perspDist);
    const V = isOrthoCam.select(orthoViewDir, toCam.div(perspDist));

    const att = float(1.0).div(float(1.0).add(dist.div(9500.0)));
    const shoreCalm = smoothstep(0.18, 2.8, dep).mul(smoothstep(0.3, 9.0, s));
    const midFade = mix(0.42, 1.0, float(1.0).sub(smoothstep(1800.0, 7200.0, dist)));
    const windGustA = tNoise.sample(p.div(1150.0).add(vec2(0.0020, -0.0013).mul(uTime))).r;
    const windGustB = tNoise.sample(p.div(480.0).add(vec2(-0.0015, 0.0019).mul(uTime)).add(0.37)).r;
    const windGust = float(0.78).add(float(0.44).mul(windGustA.mul(0.65).add(windGustB.mul(0.35))));
    const windShelter = shoreCalm.mul(midFade).mul(windGust);

    const N = vec3(0.0, 1.0, 0.0).toVar();
    If(windShelter.greaterThan(0.004), () => {
      const pWarp = p.add(vec2(windGustA.sub(0.5), windGustB.sub(0.5)).mul(42.0));
      const farMix = smoothstep(1400.0, 4800.0, dist);
      const uv1 = pWarp.div(62.0).add(vec2(0.013, 0.009).mul(uTime));
      const uv2 = rot2(pWarp, 0.82, 0.57).div(23.0).add(vec2(-0.019, 0.015).mul(uTime));
      const n1 = tWaterNormal.sample(uv1).rgb.mul(2.0).sub(1.0);
      const n2 = tWaterNormal.sample(uv2).rgb.mul(2.0).sub(1.0);

      const uvMacroA = rot2(pWarp, 0.45, -0.89).div(195.0).add(vec2(0.0048, 0.0036).mul(uTime));
      const uvMacroB = rot2(pWarp, -0.66, -0.75).div(337.0).add(vec2(-0.0032, 0.0044).mul(uTime));
      const nMacroA = tWaterNormal.sample(uvMacroA).rgb.mul(2.0).sub(1.0);
      const nMacroB = tWaterNormal.sample(uvMacroB).rgb.mul(2.0).sub(1.0);

      const slope = n1.xz.mul(mix(0.48, 0.22, farMix))
        .add(n2.xz.mul(mix(0.42, 0.14, farMix)))
        .add(nMacroA.xz.mul(0.24).add(nMacroB.xz.mul(0.22)).mul(farMix))
        .toVar();

      const nearDetail = float(1.0).sub(smoothstep(450.0, 2600.0, dist));
      If(nearDetail.greaterThan(0.01), () => {
        const uv3 = rot2(p, 0.45, -0.89).div(9.2).add(vec2(0.025, -0.021).mul(uTime));
        const n3 = tWaterNormal.sample(uv3).rgb.mul(2.0).sub(1.0);
        slope.addAssign(n3.xz.mul(nearDetail.mul(0.28)));
      });

      const waveAmp = float(0.34).mul(windShelter).mul(uWave);
      N.assign(normalize(vec3(slope.x.mul(waveAmp), 1.0, slope.y.mul(waveAmp))));
    });

    const cosT = max(dot(N, V), 0.0);
    const F = float(0.02).add(float(0.98).mul(pow(float(1.0).sub(cosT), 5.0)));

    // Reflet ciel naturel + halo solaire
    const RvRaw = reflect(V.negate(), N);
    const Rv = vec3(RvRaw.x, max(RvRaw.y, 0.0), RvRaw.z);
    const skyHorizon = mix(uSkyH.mul(vec3(0.84, 0.93, 1.02)), uSkyZ, 0.22);
    const skyc = mix(skyHorizon, uSkyZ, pow(clamp(Rv.y, 0.0, 1.0), 0.42)).toVar();
    const cloudUv = Rv.xz.div(Rv.y.add(0.18)).mul(0.055).add(vec2(0.0018, 0.0011).mul(uTime));
    const cN = tNoise.sample(cloudUv).r.mul(0.65).add(tNoise.sample(cloudUv.mul(2.3).add(0.31)).r.mul(0.35));
    const cloudMask = smoothstep(0.54, 0.80, cN).mul(smoothstep(0.04, 0.30, Rv.y));
    skyc.assign(mix(skyc, mix(skyHorizon, vec3(0.92, 0.96, 1.0), 0.55), cloudMask.mul(0.22)));
    const sunAlign = max(dot(normalize(Rv), uSun), 0.0);
    const sunHalo = pow(sunAlign, 6.0);
    skyc.addAssign(uSunCol.mul(sunHalo).mul(0.16).mul(float(1.0).sub(smoothstep(0.0, 0.38, Rv.y))));

    // Scintillement solaire GGX bi-lobe + anti-scintillement dérivatif fwidth(N)
    const Hvec = normalize(V.add(uSun));
    const NoH = max(dot(N, Hvec), 0.0);
    const cinBoost = mix(1.0, 1.75, uCinema);
    const nVar = clamp(dot(fwidth(N), vec3(1.0)).mul(2.4), 0.0, 0.65);
    const sharpExp = mix(340.0, 95.0, nVar);
    const sharpAmp = mix(1.45, 0.72, nVar);
    const sharpGlint = pow(NoH, sharpExp).mul(sharpAmp).mul(cinBoost);
    const broadSheen = pow(NoH, 72.0).mul(0.13).mul(mix(1.0, 1.35, uCinema));
    const rawGlint = sharpGlint.add(broadSheen).mul(mix(1.0, 0.58, uClear));
    const glintAmp = rawGlint.div(float(1.0).add(rawGlint.mul(0.30)));
    const sunGlintCol = mix(uSunCol, srgbLin(vec3(1.0, 0.94, 0.78)), mix(0.48, 0.65, uCinema)).mul(glintAmp);

    // Absorption spectrale Beer-Lambert + diffusion crêtes
    const beerT = exp(vec3(-0.42, -0.14, -0.11).mul(dep));
    const sandShallow = srgbLin(vec3(0.28, 0.54, 0.52));
    const shallowTint = mix(srgbLin(vec3(0.07, 0.42, 0.48)), srgbLin(vec3(0.05, 0.58, 0.60)), uCinema);
    const bodyCol = mix(uTint, mix(shallowTint, sandShallow, beerT.r.mul(0.48)), clamp(beerT.g, 0.0, 1.0)).toVar();
    const sss = pow(max(dot(V, uSun.negate()), 0.0), 3.0)
      .mul(max(float(1.0).sub(N.y), 0.0))
      .mul(mix(2.2, 4.2, uCinema))
      .mul(float(1.0).sub(smoothstep(0.0, 6.0, dep).mul(0.45)));
    bodyCol.addAssign(mix(srgbLin(vec3(0.06, 0.28, 0.30)), srgbLin(vec3(0.07, 0.44, 0.42)), uCinema).mul(sss));

    // Caustiques solaires chromatiques animées sur les hauts-fonds sableux (< 3.8 m)
    If(dep.greaterThan(0.06).and(dep.lessThan(3.8)).and(dist.lessThan(980.0)), () => {
      const caustDepth = smoothstep(0.06, 0.42, dep).mul(float(1.0).sub(smoothstep(1.25, 3.75, dep)));
      const caustDist = float(1.0).sub(smoothstep(280.0, 960.0, dist));
      const cUv1 = p.div(5.4).add(vec2(0.018, 0.013).mul(uTime));
      const cUv2 = rot2(p, 0.72, 0.69).div(4.1).add(vec2(-0.015, 0.019).mul(uTime));
      const refrOff = N.xz.mul(0.048);
      const c1 = tWaterNormal.sample(cUv1).r;
      const c2 = tWaterNormal.sample(cUv2).g;
      const c1R = tWaterNormal.sample(cUv1.add(refrOff)).r;
      const c1B = tWaterNormal.sample(cUv1.sub(refrOff)).r;
      const webR = pow(clamp(float(1.0).sub(abs(c1R.sub(c2)).mul(3.1)), 0.0, 1.0), 4.0);
      const webG = pow(clamp(float(1.0).sub(abs(c1.sub(c2)).mul(3.1)), 0.0, 1.0), 4.0);
      const webB = pow(clamp(float(1.0).sub(abs(c1B.sub(c2)).mul(3.1)), 0.0, 1.0), 4.0);
      const sunVis = smoothstep(0.08, 0.42, uSun.y);
      const caustRgb = vec3(webR.mul(0.64), webG.mul(0.92), webB.mul(0.96));
      bodyCol.addAssign(uSunCol.mul(srgbLin(caustRgb)).mul(caustDepth).mul(caustDist).mul(sunVis).mul(mix(0.24, 0.50, uClear)));
    });

    // Panache sombre des tanins de La Gourgue
    const gourgueBay = float(0.0).toVar();
    const inGourgueBox = p.x.greaterThan(4820.0).and(p.x.lessThan(5045.0))
      .and(p.y.greaterThan(-870.0)).and(p.y.lessThan(-640.0));
    If(inGourgueBox, () => {
      const relG = p.sub(vec2(4988.0, -736.0));
      const uG = dot(relG, vec2(-0.80, -0.60));
      const vG = dot(relG, vec2(-0.60, 0.80));
      const pN1 = tNoise.sample(p.div(46.0).add(vec2(0.004, -0.003).mul(uTime))).r;
      const pN2 = tNoise.sample(p.div(19.0).add(vec2(-0.005, 0.004).mul(uTime))).r;
      const plumeWarp = pN1.sub(0.5).mul(28.0).add(pN2.sub(0.5).mul(11.0));
      const dikeMask = smoothstep(float(-2.0).sub(smoothstep(64.0, 96.0, uG).mul(16.0)), 5.5, vG);
      const southMask = float(1.0).sub(smoothstep(68.0, 108.0, vG.add(plumeWarp.mul(0.35))));
      const exitGrad = float(1.0).sub(smoothstep(46.0, 128.0, uG.add(plumeWarp)));
      const backMask = smoothstep(-32.0, -4.0, uG);
      gourgueBay.assign(clamp(dikeMask.mul(southMask).mul(exitGrad).mul(backMask), 0.0, 1.0));
      bodyCol.assign(mix(bodyCol, srgbLin(vec3(0.05, 0.15, 0.21)), gourgueBay.mul(0.94)));
    });

    const windShade = float(0.92).add(float(0.14).mul(clamp(windGust.sub(0.78).div(0.44), 0.0, 1.0)));
    const reflWeight = clamp(F.mul(mix(0.86, 0.62, smoothstep(2200.0, 8800.0, dist))), 0.0, 0.72);
    const col = mix(bodyCol.mul(windShade), skyc, reflWeight).add(sunGlintCol).toVar();

    const depthOp = smoothstep(0.0, 1.8, dep);
    const baseOp = mix(0.86, 0.14, uClear);
    const a = clamp(
      baseOp.mul(depthOp).add(F.mul(mix(0.82, 0.28, uClear))).add(glintAmp.mul(mix(0.62, 0.34, uClear))),
      0.0,
      0.94,
    ).toVar();
    If(gourgueBay.greaterThan(0.001), () => {
      a.assign(max(a, gourgueBay.mul(0.82).mul(smoothstep(0.0, 0.42, dep))));
    });

    // Écume animée le long du rivage
    If(uFoam.greaterThan(0.001).and(s.lessThan(4.2).or(uWaterDelta.lessThan(-0.15).and(dep.lessThan(0.75)))), () => {
      const swash = sin(uTime.mul(1.15).add(p.x.mul(0.042)).add(p.y.mul(0.036))).mul(0.5).add(0.5);
      const sAnim = s.sub(swash.mul(0.85));
      const fn1 = tNoise.sample(p.div(8.5).add(vec2(0.012, -0.008).mul(uTime))).r;
      const fn2 = tNoise.sample(p.div(26.0)).r;
      const foamNoise = smoothstep(0.34, 0.78, fn1.mul(0.65).add(fn2.mul(0.35)));
      const modernEdge = float(1.0).sub(smoothstep(0.10, 2.5, sAnim)).mul(step(-0.18, uWaterDelta));
      const recededEdge = float(1.0).sub(smoothstep(0.04, 0.52, dep))
        .mul(smoothstep(-0.02, 0.14, subLevelW))
        .mul(step(0.18, uWaterDelta.negate()));
      const edgeLace = max(modernEdge, recededEdge).mul(foamNoise);
      const foam = clamp(edgeLace.mul(float(0.48).add(swash.mul(0.24))), 0.0, 1.0).mul(uFoam).mul(0.42).mul(att);
      col.assign(mix(col, srgbLin(vec3(0.95, 0.98, 0.99)), foam.mul(0.88)));
      a.assign(max(a, foam.mul(0.76)));
    });

    a.mulAssign(shoreAlpha);

    // Onde d'ouverture
    If(uMorph.lessThan(0.999).or(uFillGlow.greaterThan(0.002)), () => {
      const wReveal = float(1.0).toVar();
      If(uMorph.lessThan(0.999), () => {
        const wn1W = tNoise.sample(p.div(1400.0)).r;
        const wn2W = tNoise.sample(p.div(340.0).add(0.37)).r;
        const rWaveW = length(p.sub(vec2(1200.0, -650.0))).add(wn1W.sub(0.5).mul(620.0)).add(wn2W.sub(0.5).mul(190.0));
        wReveal.assign(clamp(max(smoothstep(uMorphRadius.add(380.0), uMorphRadius.sub(380.0), rWaveW), smoothstep(0.88, 1.0, uMorph)), 0.0, 1.0));
      });
      If(uFillGlow.greaterThan(0.002).and(subLevelW.greaterThan(-0.02)).and(subLevelW.lessThan(0.85)), () => {
        const rN1 = tNoise.sample(p.div(14.0).add(vec2(0.014, -0.009).mul(uTime))).r;
        const rN2 = tNoise.sample(p.div(38.0)).r;
        const laceBreak = smoothstep(0.42, 0.80, rN1.mul(0.62).add(rN2.mul(0.38)));
        const riseSwash = exp(abs(subLevelW.sub(0.14)).negate().div(0.28))
          .mul(smoothstep(-0.02, 0.14, subLevelW))
          .mul(laceBreak).mul(uFillGlow).mul(shoreAlpha);
        col.assign(mix(col, srgbLin(vec3(0.88, 0.96, 0.99)), riseSwash.mul(0.34)));
        a.assign(max(a, riseSwash.mul(0.22)));
      });
      a.mulAssign(wReveal);
    });

    a.mulAssign(uFade);
    If(a.lessThan(0.004), () => {
      Discard();
    });

    return vec4(col, a);
  });

  const wmat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  const waterNode = evalWaterColorAlpha();
  wmat.colorNode = waterNode.rgb;
  wmat.opacityNode = waterNode.a;

  return { waterU, wmat };
}
