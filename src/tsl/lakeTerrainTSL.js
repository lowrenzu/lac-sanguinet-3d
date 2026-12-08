// Shaders TSL du terrain principal, de l'horizon terrestre et du fond du lac (WebGPU + repli WebGL2).
import * as THREE from 'three/webgpu';
import {
  Fn, If, Discard,
  float, vec2, vec3, vec4, uniform, texture, attribute,
  positionLocal, positionWorld, cameraPosition, normalWorld, normalView, transformNormalToView,
  abs, max, min, mix, clamp, dot, pow, exp, sin, cos, log, floor, fract, length, normalize, smoothstep, step, fwidth, frontFacing,
} from 'three/tsl';

const rot2 = (v, c, s) => vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)));
const srgbLin = c => pow(max(c, vec3(0.0)), vec3(2.2));

const hash21TSL = pIn => {
  const p = fract(pIn.mul(vec2(123.34, 456.21))).toVar();
  p.addAssign(dot(p, p.add(45.32)));
  return fract(p.x.mul(p.y));
};

const vnoiseTSL = Fn(([p]) => {
  const i = floor(p);
  const f0 = fract(p);
  const f = f0.mul(f0).mul(float(3.0).sub(f0.mul(2.0)));
  const a = hash21TSL(i);
  const b = hash21TSL(i.add(vec2(1.0, 0.0)));
  const c = hash21TSL(i.add(vec2(0.0, 1.0)));
  const d = hash21TSL(i.add(vec2(1.0, 1.0)));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
});

const dikeSegDistTSL = (p, a, b) => {
  const ab = b.sub(a);
  const t = clamp(dot(p.sub(a), ab).div(dot(ab, ab)), 0.0, 1.0);
  return length(p.sub(a).sub(ab.mul(t)));
};

const isolineTSL = (v, period, halfWidthPx) => {
  const w = max(fwidth(v).div(period), 1e-6);
  const distPx = abs(fract(v.div(period).add(0.5)).sub(0.5)).div(w);
  return float(1.0).sub(smoothstep(max(halfWidthPx - 0.55, 0.0), halfWidthPx + 0.55, distPx));
};

const wireGridTSL = (p, stepM, halfPx) => {
  const coord = p.div(stepM);
  const fw = max(fwidth(coord), vec2(1e-5));
  const grid = abs(fract(coord.sub(0.5)).sub(0.5)).div(fw);
  const d = min(grid.x, grid.y);
  const lodFade = float(1.0).sub(smoothstep(0.22, 0.55, max(fw.x, fw.y)));
  return float(1.0).sub(smoothstep(max(halfPx - 0.45, 0.0), halfPx + 0.55, d)).mul(lodFade);
};

export function createGroundMaterialTSL({
  photoFlags, morphShared, landNoise, grassDetailTex,
  orthoWideTex, wideMeta,
  orthoSangTex, sangMeta,
  orthoSouthTex, southMeta,
  orthoNorthTex, northMeta,
}) {
  const tNoise = texture(landNoise);
  const tGrassDetail = texture(grassDetailTex);
  const tOrthoWide = texture(orthoWideTex);
  const tOrthoSang = texture(orthoSangTex);
  const tOrthoSouth = texture(orthoSouthTex);
  const tOrthoNorth = texture(orthoNorthTex);

  const uHasGrassDetail = uniform(0);
  const uPhotoLand = uniform(0.0);
  const uWideOrigin = uniform(new THREE.Vector2(wideMeta.x0, wideMeta.z0));
  const uWideSize = uniform(new THREE.Vector2(wideMeta.W, wideMeta.D));
  const uSangOrigin = uniform(new THREE.Vector2(sangMeta.x0, sangMeta.z0));
  const uSangSize = uniform(new THREE.Vector2(sangMeta.W, sangMeta.D));
  const uSouthOrigin = uniform(new THREE.Vector2(southMeta.x0, southMeta.z0));
  const uSouthSize = uniform(new THREE.Vector2(southMeta.W, southMeta.D));
  const uNorthOrigin = uniform(new THREE.Vector2(northMeta.x0, northMeta.z0));
  const uNorthSize = uniform(new THREE.Vector2(northMeta.W, northMeta.D));

  const uHasSang = uniform(0).onFrameUpdate(() => { uHasSang.value = photoFlags?.uHasSang?.value ?? 0; });
  const uHasSouth = uniform(0).onFrameUpdate(() => { uHasSouth.value = photoFlags?.uHasSouth?.value ?? 0; });
  const uHasNorth = uniform(0).onFrameUpdate(() => { uHasNorth.value = photoFlags?.uHasNorth?.value ?? 0; });
  const uMorph = uniform(1).onFrameUpdate(() => { uMorph.value = morphShared?.uMorph?.value ?? 1; });
  const uMorphRadius = uniform(40000).onFrameUpdate(() => { uMorphRadius.value = morphShared?.uMorphRadius?.value ?? 40000; });

  const groundU = {
    uHasSang, uHasSouth, uHasNorth,
    uMorph, uMorphRadius,
    uNoise: tNoise,
    uGrassDetail: tGrassDetail,
    uHasGrassDetail,
    uOrthoWide: tOrthoWide,
    uWideOrigin, uWideSize,
    uOrthoSanguinet: tOrthoSang,
    uSangOrigin, uSangSize,
    uOrthoSouth: tOrthoSouth,
    uSouthOrigin, uSouthSize,
    uOrthoNorth: tOrthoNorth,
    uNorthOrigin, uNorthSize,
    uPhotoLand,
  };

  const groundMat = new THREE.MeshStandardNodeMaterial({
    color: '#ffffff',
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.18,
    side: THREE.FrontSide,
  });

  groundMat.colorNode = Fn(() => {
    const p = positionWorld.xz;
    const w1 = tNoise.sample(p.div(4300.0)).r;
    const w2 = tNoise.sample(rot2(p, -0.5299, -0.8480).div(3700.0).add(0.41)).r;
    const wpG = p.add(vec2(w1.sub(0.5), w2.sub(0.5)).mul(620.0));
    const n1 = tNoise.sample(wpG.div(2350.0)).r;
    const n2 = tNoise.sample(rot2(wpG, 0.8, 0.6).div(610.0).add(0.37)).r;
    const n3 = tNoise.sample(rot2(wpG, -0.5299, -0.8480).div(165.0).add(0.71)).r;

    const pineDark = srgbLin(vec3(0.24, 0.37, 0.20));
    const pineMid = srgbLin(vec3(0.35, 0.48, 0.27));
    const clearing = srgbLin(vec3(0.56, 0.57, 0.37));
    const gcol = mix(pineDark, pineMid, smoothstep(0.20, 0.80, n1.mul(0.55).add(n2.mul(0.45)))).toVar();
    gcol.assign(mix(gcol, clearing, smoothstep(0.68, 0.90, n1.mul(0.58).add(n2.mul(0.42))).mul(0.52)));
    gcol.mulAssign(float(0.90).add(n3.mul(0.20)));

    const camDistSang = length(cameraPosition.sub(positionWorld));
    const sangOuterMask = smoothstep(2700.0, 2820.0, p.x).mul(float(1.0).sub(smoothstep(5620.0, 5780.0, p.x)))
      .mul(smoothstep(-1980.0, -1860.0, p.y)).mul(float(1.0).sub(smoothstep(1450.0, 1600.0, p.y)));
    If(uHasGrassDetail.greaterThan(0.5).and(sangOuterMask.greaterThan(0.005)).and(camDistSang.lessThan(1250.0)), () => {
      const effPhotoG = uPhotoLand.mul(float(1.0).sub(sangOuterMask));
      const grassCloseG = float(1.0).sub(smoothstep(420.0, 1250.0, camDistSang)).mul(sangOuterMask).mul(float(1.0).sub(effPhotoG));
      const gA = tGrassDetail.sample(p.div(6.0)).rgb;
      const gB = tGrassDetail.sample(rot2(p, 0.8, 0.6).div(15.9).add(vec2(0.37, 0.19))).rgb;
      const blendW = float(0.5).add(float(0.35).mul(sin(p.x.mul(0.095).add(p.y.mul(0.068))).mul(cos(p.y.mul(0.082).sub(p.x.mul(0.044))))));
      const colW = mix(gA, gB, clamp(blendW, 0.15, 0.85));
      const macro = float(0.5).add(float(0.5).mul(
        float(0.62).mul(sin(p.x.mul(0.042).add(sin(p.y.mul(0.029)).mul(1.4))))
          .add(float(0.38).mul(cos(p.y.mul(0.051).sub(p.x.mul(0.024))))),
      ));
      const mFineG = tNoise.sample(rot2(p, -0.5299, -0.8480).div(2.8).add(0.61)).r;
      const lawnCellG = tNoise.sample(rot2(p, 0.8, 0.6).div(46.0).add(0.21)).r;
      const fineBladeG = float(0.94).add(mFineG.mul(0.12));
      const qMeadowG = colW.mul(mix(vec3(0.88, 0.94, 0.84), vec3(1.16, 1.13, 0.96), smoothstep(0.18, 0.82, macro)))
        .mul(srgbLin(vec3(0.812, 0.878, 0.635)))
        .mul(mix(vec3(0.94, 0.98, 0.92), vec3(1.07, 1.03, 0.93), lawnCellG.mul(smoothstep(0.05, 0.5, sangOuterMask))))
        .mul(fineBladeG);
      gcol.assign(mix(gcol, qMeadowG, grassCloseG.mul(0.95)));
    });

    const wg = p.sub(uWideOrigin).div(uWideSize);
    const wideIn = step(0.0, wg.x).mul(step(wg.x, 1.0)).mul(step(0.0, wg.y)).mul(step(wg.y, 1.0));
    const edge = min(min(wg.x, float(1.0).sub(wg.x)), min(wg.y, float(1.0).sub(wg.y)));
    const ph = tOrthoWide.sample(clamp(wg, 0.001, 0.999)).rgb.toVar();

    const sg = p.sub(uSangOrigin).div(uSangSize);
    const inS = step(0.0, sg.x).mul(step(sg.x, 1.0)).mul(step(0.0, sg.y)).mul(step(sg.y, 1.0)).mul(uHasSang);
    If(inS.greaterThan(0.5), () => {
      const sEdge = min(min(p.x.sub(uSangOrigin.x), uSangOrigin.x.add(uSangSize.x).sub(p.x)), min(p.y.sub(uSangOrigin.y), uSangOrigin.y.add(uSangSize.y).sub(p.y)));
      ph.assign(mix(ph, tOrthoSang.sample(clamp(sg, 0.001, 0.999)).rgb, smoothstep(0.0, 220.0, sEdge)));
    });

    const sog = p.sub(uSouthOrigin).div(uSouthSize);
    const inSo = step(0.0, sog.x).mul(step(sog.x, 1.0)).mul(step(0.0, sog.y)).mul(step(sog.y, 1.0)).mul(uHasSouth);
    If(inSo.greaterThan(0.5), () => {
      const soEdge = min(min(p.x.sub(uSouthOrigin.x), uSouthOrigin.x.add(uSouthSize.x).sub(p.x)), min(p.y.sub(uSouthOrigin.y), uSouthOrigin.y.add(uSouthSize.y).sub(p.y)));
      ph.assign(mix(ph, tOrthoSouth.sample(clamp(sog, 0.001, 0.999)).rgb, smoothstep(0.0, 160.0, soEdge)));
    });

    const nog = p.sub(uNorthOrigin).div(uNorthSize);
    const inN = step(0.0, nog.x).mul(step(nog.x, 1.0)).mul(step(0.0, nog.y)).mul(step(nog.y, 1.0)).mul(uHasNorth);
    If(inN.greaterThan(0.5), () => {
      const nEdge = min(min(p.x.sub(uNorthOrigin.x), uNorthOrigin.x.add(uNorthSize.x).sub(p.x)), min(p.y.sub(uNorthOrigin.y), uNorthOrigin.y.add(uNorthSize.y).sub(p.y)));
      ph.assign(mix(ph, tOrthoNorth.sample(clamp(nog, 0.001, 0.999)).rgb, smoothstep(0.0, 160.0, nEdge)));
    });

    const nDetail = tNoise.sample(rot2(p, 0.8, 0.6).div(9.5).add(0.23)).r;
    const closeG = float(1.0).sub(smoothstep(350.0, 2600.0, camDistSang));
    const phClose = ph.mul(mix(1.0, float(0.93).add(nDetail.mul(0.14)), closeG));
    const outCol = mix(gcol, phClose, wideIn.mul(smoothstep(0.0, 0.03, edge)).mul(uPhotoLand).mul(float(1.0).sub(sangOuterMask))).toVar();

    const ocean = smoothstep(-8700.0, -9500.0, p.x);
    If(ocean.greaterThan(0.01), () => {
      const sOff = p.y.mul(0.0012).add(n1.mul(0.25));
      const ocDeep = srgbLin(vec3(0.03, 0.14, 0.29));
      const ocShal = srgbLin(vec3(0.07, 0.25, 0.40));
      const ocFoam = srgbLin(vec3(0.68, 0.78, 0.84));
      const shoreDist = p.x.add(8900.0).add(sOff.mul(240.0)).negate();
      const ocCol = mix(ocShal, ocDeep, smoothstep(0.0, 2200.0, shoreDist)).toVar();
      ocCol.assign(mix(ocCol, ocFoam, float(1.0).sub(smoothstep(0.0, 180.0, abs(shoreDist))).mul(0.32)));
      outCol.assign(mix(outCol, ocCol, ocean));
    });

    If(uMorph.lessThan(0.999), () => {
      const wn1G = tNoise.sample(p.div(1400.0)).r;
      const wn2G = tNoise.sample(p.div(340.0).add(0.37)).r;
      const rWaveG = length(p.sub(vec2(1200.0, -650.0))).add(wn1G.sub(0.5).mul(620.0)).add(wn2G.sub(0.5).mul(190.0));
      const revG = clamp(max(smoothstep(uMorphRadius.add(460.0), uMorphRadius.sub(460.0), rWaveG), smoothstep(0.88, 1.0, uMorph)), 0.0, 1.0);
      outCol.assign(mix(vec3(0.004, 0.008, 0.018), outCol, revG));
    });

    return outCol;
  })();

  return { groundU, groundMat };
}

export function createLakebedMaterialTSL({
  photoFlags, morphShared,
  dataTex, gourgueTex, biomeTex, maskTex, rampTex, landNoise, grassDetailTex,
  xmin, zmin, W, D, uNVec, gourgueMeta, DMAX,
  orthoTex, orthoWideTex, orthoSangTex, orthoPortsTex, orthoSouthTex, orthoNorthTex,
  wideMeta, sangMeta, portsMeta, southMeta, northMeta,
  exag, uCellU, waterDelta,
}) {
  const tData = texture(dataTex);
  const tDataGourgue = texture(gourgueTex);
  const tBiome = texture(biomeTex);
  const tMask = texture(maskTex);
  const tRamp = texture(rampTex);
  const tNoise = texture(landNoise);
  const tGrassDetail = texture(grassDetailTex);
  const tOrtho = texture(orthoTex);
  const tOrthoWide = texture(orthoWideTex);
  const tOrthoSang = texture(orthoSangTex);
  const tOrthoPorts = texture(orthoPortsTex);
  const tOrthoSouth = texture(orthoSouthTex);
  const tOrthoNorth = texture(orthoNorthTex);

  const uOrigin = uniform(new THREE.Vector2(xmin, zmin));
  const uSize = uniform(new THREE.Vector2(W, D));
  const uN = uniform(uNVec.clone ? uNVec.clone() : new THREE.Vector2(uNVec.x, uNVec.y));
  const uNLive = uN.onFrameUpdate(() => { uNLive.value.set(uNVec.x, uNVec.y); });

  const uGourgueOrigin = uniform(new THREE.Vector2(gourgueMeta.xmin, gourgueMeta.zmin));
  const uGourgueSize = uniform(new THREE.Vector2((gourgueMeta.nx - 1) * gourgueMeta.cell, (gourgueMeta.nz - 1) * gourgueMeta.cell));
  const uGourgueN = uniform(new THREE.Vector2(gourgueMeta.nx, gourgueMeta.nz));
  const uZoneMask = uniform(new THREE.Vector3(1, 0, 0));
  const uDMax = uniform(DMAX);
  const uLines = uniform(1);
  const uAbsorb = uniform(0.12);
  const uDebug = uniform(0);

  const uWideOrigin = uniform(new THREE.Vector2(wideMeta.x0, wideMeta.z0));
  const uWideSize = uniform(new THREE.Vector2(wideMeta.W, wideMeta.D));
  const uSangOrigin = uniform(new THREE.Vector2(sangMeta.x0, sangMeta.z0));
  const uSangSize = uniform(new THREE.Vector2(sangMeta.W, sangMeta.D));
  const uPortsOrigin = uniform(new THREE.Vector2(portsMeta.x0, portsMeta.z0));
  const uPortsSize = uniform(new THREE.Vector2(portsMeta.W, portsMeta.D));
  const uSouthOrigin = uniform(new THREE.Vector2(southMeta.x0, southMeta.z0));
  const uSouthSize = uniform(new THREE.Vector2(southMeta.W, southMeta.D));
  const uNorthOrigin = uniform(new THREE.Vector2(northMeta.x0, northMeta.z0));
  const uNorthSize = uniform(new THREE.Vector2(northMeta.W, northMeta.D));

  const uHasGrassDetail = uniform(0);
  const uPhotoLand = uniform(0.0);
  const uPhotoWater = uniform(0.4);
  const uMode = uniform(2);
  const uNatMix = uniform(0);
  const uHybMix = uniform(1);
  const uExag = uniform(exag ?? 1);
  const uCell = uniform(uCellU?.value ?? 10).onFrameUpdate(() => { uCell.value = uCellU?.value ?? 10; });
  const uWaterDelta = uniform(waterDelta ?? 0);
  const uLakeOnly = uniform(0);
  const uWire = uniform(0);
  const uDry = uniform(0);
  const uTime = uniform(0);
  const uCaustics = uniform(1);
  const uSunDir = uniform(new THREE.Vector3(0.4, 0.7, 0.5));
  const uSunCol = uniform(new THREE.Color('#fff6e8'));
  const uIntroDry = uniform(0);
  const uExagBoost = uniform(0);
  const uPortalLake = uniform(0);

  const uHasOrtho = uniform(0).onFrameUpdate(() => { uHasOrtho.value = photoFlags?.uHasOrtho?.value ?? 0; });
  const uHasSang = uniform(0).onFrameUpdate(() => { uHasSang.value = photoFlags?.uHasSang?.value ?? 0; });
  const uHasPorts = uniform(0).onFrameUpdate(() => { uHasPorts.value = photoFlags?.uHasPorts?.value ?? 0; });
  const uHasSouth = uniform(0).onFrameUpdate(() => { uHasSouth.value = photoFlags?.uHasSouth?.value ?? 0; });
  const uHasNorth = uniform(0).onFrameUpdate(() => { uHasNorth.value = photoFlags?.uHasNorth?.value ?? 0; });
  const uMorph = uniform(1).onFrameUpdate(() => { uMorph.value = morphShared?.uMorph?.value ?? 1; });
  const uMorphRadius = uniform(40000).onFrameUpdate(() => { uMorphRadius.value = morphShared?.uMorphRadius?.value ?? 40000; });
  const uFillGlow = uniform(0).onFrameUpdate(() => { uFillGlow.value = morphShared?.uFillGlow?.value ?? 0; });

  const uniforms = {
    uHasOrtho, uHasSang, uHasPorts, uHasSouth, uHasNorth,
    uMorph, uMorphRadius, uFillGlow,
    uData: tData, uDataGourgue: tDataGourgue, uBiome: tBiome,
    uMask: tMask, uRamp: tRamp, uNoise: tNoise,
    uOrigin, uSize, uN: uNLive,
    uGourgueOrigin, uGourgueSize, uGourgueN,
    uZoneMask, uDMax, uLines, uAbsorb, uDebug,
    uOrtho: tOrtho, uOrthoWide: tOrthoWide,
    uOrthoSanguinet: tOrthoSang, uOrthoPorts: tOrthoPorts,
    uOrthoSouth: tOrthoSouth, uOrthoNorth: tOrthoNorth,
    uGrassDetail: tGrassDetail, uHasGrassDetail,
    uWideOrigin, uWideSize, uSangOrigin, uSangSize,
    uPortsOrigin, uPortsSize, uSouthOrigin, uSouthSize,
    uNorthOrigin, uNorthSize,
    uPhotoLand, uPhotoWater, uMode, uNatMix, uHybMix,
    uExag, uCell, uWaterDelta, uLakeOnly, uWire, uDry,
    uTime, uCaustics, uSunDir, uSunCol, uIntroDry, uExagBoost, uPortalLake,
  };

  const sampleDepthFast = Fn(([wxz]) => {
    const g0 = wxz.sub(uOrigin).div(uSize);
    const uv0 = g0.mul(uNLive.sub(1.0)).add(0.5).div(uNLive);
    const res = max(tData.sample(uv0).r, 0.0).toVar();
    const edge = min(
      min(wxz.x.sub(uGourgueOrigin.x), uGourgueOrigin.x.add(uGourgueSize.x).sub(wxz.x)),
      min(wxz.y.sub(uGourgueOrigin.y), uGourgueOrigin.y.add(uGourgueSize.y).sub(wxz.y)),
    );
    If(edge.greaterThan(0.0), () => {
      const gg = wxz.sub(uGourgueOrigin).div(uGourgueSize);
      const uvg = clamp(gg, 0.0, 1.0).mul(uGourgueN.sub(1.0)).add(0.5).div(uGourgueN);
      res.assign(mix(res, max(tDataGourgue.sample(uvg).r, 0.0), smoothstep(0.0, 140.0, edge)));
    });
    return res;
  });

  const evalDepthRamp = Fn(([depVal]) => {
    const d = clamp(depVal.mul(float(22.0).div(max(uDMax, 0.001))), 0.0, 22.0);
    const c = vec3(0.9294, 0.8784, 0.6980).toVar();
    If(d.lessThan(0.7), () => {
      c.assign(mix(vec3(0.9294, 0.8784, 0.6980), vec3(0.7098, 0.8902, 0.8000), d.div(0.7)));
    }).ElseIf(d.lessThan(1.6), () => {
      c.assign(mix(vec3(0.7098, 0.8902, 0.8000), vec3(0.3451, 0.7804, 0.7961), d.sub(0.7).div(0.9)));
    }).ElseIf(d.lessThan(3.0), () => {
      c.assign(mix(vec3(0.3451, 0.7804, 0.7961), vec3(0.1333, 0.6039, 0.7608), d.sub(1.6).div(1.4)));
    }).ElseIf(d.lessThan(5.5), () => {
      c.assign(mix(vec3(0.1333, 0.6039, 0.7608), vec3(0.0706, 0.4275, 0.6588), d.sub(3.0).div(2.5)));
    }).ElseIf(d.lessThan(9.0), () => {
      c.assign(mix(vec3(0.0706, 0.4275, 0.6588), vec3(0.0392, 0.2824, 0.5255), d.sub(5.5).div(3.5)));
    }).ElseIf(d.lessThan(14.0), () => {
      c.assign(mix(vec3(0.0392, 0.2824, 0.5255), vec3(0.0235, 0.1686, 0.3725), d.sub(9.0).div(5.0)));
    }).Else(() => {
      c.assign(mix(vec3(0.0235, 0.1686, 0.3725), vec3(0.0118, 0.0706, 0.1725), d.sub(14.0).div(8.0)));
    });
    return srgbLin(c);
  });

  const portBoxMask = (p, loX, loZ, hiX, hiZ) => smoothstep(
    0.0,
    50.0,
    min(min(p.x.sub(loX), float(hiX).sub(p.x)), min(p.y.sub(loZ), float(hiZ).sub(p.y))),
  );

  const bedMat = new THREE.MeshStandardNodeMaterial({
    color: '#ffffff',
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.18,
    side: THREE.FrontSide,
  });
  bedMat.forceSinglePass = true;

  bedMat.positionNode = Fn(() => {
    const aYSlope = attribute('aYSlope', 'float');
    return positionLocal.add(vec3(0.0, aYSlope.mul(uExagBoost), 0.0));
  })();

  bedMat.normalNode = Fn(() => {
    const p = positionWorld.xz;
    const g = p.sub(uOrigin).div(uSize);
    const dUv = g.mul(uNLive.sub(1.0)).add(0.5).div(uNLive);
    const sd = tData.sample(dUv).y;
    const basinFlatN = smoothstep(-0.4, 3.2, sd);
    const terrEdgeN = min(min(p.x.sub(uOrigin.x), uOrigin.x.add(uSize.x).sub(p.x)), min(p.y.sub(uOrigin.y), uOrigin.y.add(uSize.y).sub(p.y)));
    const edgeFlatN = float(1.0).sub(smoothstep(25.0, 260.0, terrEdgeN));
    const upViewN = transformNormalToView(vec3(0.0, 1.0, 0.0));
    return normalize(mix(normalView, upViewN, max(basinFlatN, edgeFlatN)));
  })();

  const evalBedColorAlpha = Fn(() => {
    const p = positionWorld.xz;
    const g = p.sub(uOrigin).div(uSize);
    const dUv = g.mul(uNLive.sub(1.0)).add(0.5).div(uNLive);
    const dl = tData.sample(dUv).rg;
    const sd = dl.y.toVar();
    const m = tMask.sample(g).r.toVar();
    const bvWaterBoost = float(0.0).toVar();
    // Corrige les 2 artefacts SDF 5 m de Beaurivage : (1) le halo vert grossier qui débordait à gauche de la digue 3D,
    // et (2) la langue de roseaux immergés de la plage SO que le SDF 5 m transformait en fourche/îlot de sable blanc.
    If(p.x.greaterThan(4830.0).and(p.x.lessThan(5022.0)).and(p.y.greaterThan(-812.0)).and(p.y.lessThan(-718.0)), () => {
      const dRelBv = p.sub(vec2(4940.0, -786.0));
      const tDkBv = dot(dRelBv, vec2(0.75156, 0.65967));
      const sDkBv = dot(dRelBv, vec2(-0.65967, 0.75156));
      const basinS = mix(float(-5.0), float(-22.0), smoothstep(20.0, 45.0, tDkBv)); // bassin du port : en eau jusqu'au ponton
      const dikeWaterFix = smoothstep(-18.0, -11.0, tDkBv).mul(float(1.0).sub(smoothstep(78.0, 84.0, tDkBv)))
        .mul(smoothstep(basinS.sub(5.0), basinS, sDkBv)).mul(float(1.0).sub(smoothstep(17.0, 25.0, sDkBv)));
      // Forme elliptique douce sur la langue SO (zéro coin rectangulaire sous l'eau et suppression de l'îlot résiduel à X=4852)
      const eSw = p.sub(vec2(4878.0, -756.0)).div(vec2(44.0, 30.0));
      const swSpitFix = float(1.0).sub(smoothstep(0.68, 1.0, length(eSw)))
        .mul(float(1.0).sub(smoothstep(-733.0, -722.0, p.y)));
      const fixW = clamp(max(dikeWaterFix, swSpitFix), 0.0, 1.0);
      sd.assign(mix(sd, max(sd, 3.2), fixW));
      m.assign(mix(m, 1.0, fixW));
      // Profondeur progressive : haut-fond sableux côté bassin (0,36 m pour sDk < 0), chenal sombre de la Gourgue à gauche (1,35 m pour sDk > 6)
      const dikeTargetDep = mix(0.36, 1.35, smoothstep(basinS.sub(2.0), 5.0, sDkBv));
      const dikeDepFade = smoothstep(-22.0, -11.0, tDkBv).mul(float(1.0).sub(smoothstep(72.0, 84.0, tDkBv)))
        .mul(smoothstep(basinS.sub(5.0), basinS.add(3.0), sDkBv)).mul(float(1.0).sub(smoothstep(13.0, 26.0, sDkBv)));
      bvWaterBoost.assign(max(dikeDepFade.mul(dikeTargetDep), swSpitFix.mul(0.45)));
    });
    const ld = max(sd.negate(), 0.0);

    const n1 = tNoise.sample(p.div(1100.0)).r;
    const n2 = tNoise.sample(rot2(p, 0.8, 0.6).div(170.0).add(0.37)).r;
    const n3 = tNoise.sample(rot2(rot2(p, 0.8, 0.6), 0.8, 0.6).div(28.0).add(0.71)).r;

    const ng1 = float(0.5).toVar();
    const ng2 = float(0.5).toVar();
    const ng3 = float(0.5).toVar();
    const needLandNoise = sd.lessThan(2.2).or(uDry.greaterThan(0.001)).or(uIntroDry.greaterThan(0.001)).or(uWaterDelta.lessThan(-0.02));
    If(needLandNoise, () => {
      const w1B = tNoise.sample(p.div(4300.0)).r;
      const w2B = tNoise.sample(rot2(p, -0.5299, -0.8480).div(3700.0).add(0.41)).r;
      const wpB = p.add(vec2(w1B.sub(0.5), w2B.sub(0.5)).mul(620.0));
      ng1.assign(tNoise.sample(wpB.div(2350.0)).r);
      ng2.assign(tNoise.sample(rot2(wpB, 0.8, 0.6).div(610.0).add(0.37)).r);
      ng3.assign(tNoise.sample(rot2(wpB, -0.5299, -0.8480).div(165.0).add(0.71)).r);
    });

    const camDist = length(cameraPosition.sub(positionWorld));
    const closeF = float(1.0).sub(smoothstep(350.0, 2600.0, camDist));
    const isNat = clamp(uNatMix, 0.0, 1.0);
    const isHyb = clamp(uHybMix, 0.0, 1.0);
    const sDir = normalize(uSunDir);

    const rawDep = float(0.0).toVar();
    const dep = float(0.0).toVar();
    const reliefShade = float(1.0).toVar();
    const bedN = vec3(0.0, 1.0, 0.0).toVar();
    const wc = vec3(0.0).toVar();
    const exposedI = float(0.0).toVar();
    const wcGeoI = vec3(0.0).toVar();

    If(sd.greaterThan(-1.8), () => {
      const rawDepFast = sampleDepthFast(p);
      rawDep.assign(max(rawDepFast, bvWaterBoost));
      dep.assign(max(rawDep.add(uWaterDelta), 0.0));

      const ggEdge = min(min(p.x.sub(uGourgueOrigin.x), uGourgueOrigin.x.add(uGourgueSize.x).sub(p.x)), min(p.y.sub(uGourgueOrigin.y), uGourgueOrigin.y.add(uGourgueSize.y).sub(p.y)));
      const inHi = smoothstep(0.0, 120.0, ggEdge);
      const stepF = mix(uCell, 3.5, inHi);
      const stepB = mix(uCell.mul(4.0), 22.0, inHi);
      const shadeExag = max(uExag.mul(1.85), 28.0);
      const gradStep = mix(stepF, stepB.mul(0.65), smoothstep(1600.0, 4200.0, camDist));

      const dR = sampleDepthFast(p.add(vec2(gradStep, 0.0)));
      const dL = sampleDepthFast(p.sub(vec2(gradStep, 0.0)));
      const dD = sampleDepthFast(p.add(vec2(0.0, gradStep)));
      const dU = sampleDepthFast(p.sub(vec2(0.0, gradStep)));
      const ddxFine = dR.sub(dL).mul(shadeExag).div(gradStep.mul(2.0));
      const ddzFine = dD.sub(dU).mul(shadeExag).div(gradStep.mul(2.0));
      const lapCurv = clamp(dR.add(dL).add(dD).add(dU).sub(rawDepFast.mul(4.0)).mul(1.45), -1.0, 1.0).toVar();

      If(camDist.lessThan(1600.0), () => {
        const dR4 = sampleDepthFast(p.add(vec2(stepB, 0.0)));
        const dL4 = sampleDepthFast(p.sub(vec2(stepB, 0.0)));
        const dD4 = sampleDepthFast(p.add(vec2(0.0, stepB)));
        const dU4 = sampleDepthFast(p.sub(vec2(0.0, stepB)));
        const ddxBroad = dR4.sub(dL4).mul(shadeExag.mul(1.65)).div(stepB.mul(2.0));
        const ddzBroad = dD4.sub(dU4).mul(shadeExag.mul(1.65)).div(stepB.mul(2.0));
        bedN.assign(normalize(vec3(ddxFine.mul(0.65).add(ddxBroad.mul(0.65)), 1.0, ddzFine.mul(0.65).add(ddzBroad.mul(0.65)))));
        const lapBroad = dR4.add(dL4).add(dD4).add(dU4).sub(rawDepFast.mul(4.0)).mul(0.55);
        lapCurv.assign(clamp(dR.add(dL).add(dD).add(dU).sub(rawDepFast.mul(4.0)).mul(1.45).add(lapBroad), -1.0, 1.0));
      }).Else(() => {
        bedN.assign(normalize(vec3(ddxFine.mul(1.15), 1.0, ddzFine.mul(1.15))));
      });

      const rippleBand = smoothstep(0.15, 0.85, dep).mul(float(1.0).sub(smoothstep(2.0, 4.2, dep)));
      const sandRip = sin(sd.mul(1.15).add(ng2.mul(8.5)).add(n3.mul(4.5))).mul(0.5).add(0.5);
      const fineGrain = mix(0.5, n3, closeF);
      const grain = float(0.95).add(fineGrain.mul(0.10)).mul(float(1.0).add(sandRip.sub(0.5).mul(0.032).mul(rippleBand)));

      const wcBathy = evalDepthRamp(dep);
      const natSand = srgbLin(vec3(0.68, 0.58, 0.40));
      const natMid = srgbLin(vec3(0.14, 0.25, 0.28));
      const natDeep = srgbLin(vec3(0.04, 0.09, 0.16));
      const wcNat = mix(mix(natSand, natMid, smoothstep(0.3, 3.2, dep)), natDeep, smoothstep(2.6, 11.0, dep));
      wc.assign(mix(wcBathy, wcNat, isNat).mul(grain));

      If(uDry.greaterThan(0.001), () => {
        const dryDep = max(dep, rawDep);
        const dryMacro = ng1.mul(0.62).add(ng2.mul(0.38));
        const dryShallow = mix(srgbLin(vec3(0.84, 0.77, 0.60)), srgbLin(vec3(0.76, 0.69, 0.51)), dryMacro);
        const drySlope = mix(srgbLin(vec3(0.62, 0.54, 0.39)), srgbLin(vec3(0.51, 0.47, 0.34)), ng2.mul(0.55).add(ng1.mul(0.45)));
        const dryChannel = mix(srgbLin(vec3(0.35, 0.30, 0.22)), srgbLin(vec3(0.24, 0.21, 0.16)), smoothstep(10.0, 19.0, dryDep));
        const wcDry = mix(mix(dryShallow, drySlope, smoothstep(0.6, 4.8, dryDep)), dryChannel, smoothstep(5.5, 13.5, dryDep))
          .mul(float(0.96).add(fineGrain.mul(0.08)));
        wc.assign(mix(wc, wcDry, uDry));
      });

      If(uIntroDry.greaterThan(0.001), () => {
        exposedI.assign(smoothstep(-0.05, 0.14, rawDep).mul(smoothstep(-0.18, 0.55, rawDep.add(uWaterDelta).negate())).mul(uIntroDry));
        If(exposedI.greaterThan(0.001), () => {
          const gMacro = ng1.mul(0.62).add(ng2.mul(0.38));
          const gShallow = mix(srgbLin(vec3(0.88, 0.81, 0.63)), srgbLin(vec3(0.80, 0.72, 0.53)), gMacro);
          const gSlope = mix(srgbLin(vec3(0.47, 0.47, 0.31)), srgbLin(vec3(0.38, 0.41, 0.27)), ng2.mul(0.55).add(ng1.mul(0.45)));
          const gChannel = mix(srgbLin(vec3(0.30, 0.27, 0.19)), srgbLin(vec3(0.17, 0.15, 0.12)), smoothstep(12.0, 20.5, rawDep));
          const gMix = mix(mix(gShallow, gSlope, smoothstep(0.8, 5.5, rawDep)), gChannel, smoothstep(7.0, 16.0, rawDep))
            .mul(float(0.95).add(fineGrain.mul(0.10)));
          const wetBandI = float(1.0).sub(smoothstep(0.0, 0.95, rawDep.add(uWaterDelta).negate())).mul(smoothstep(0.0, 0.25, rawDep));
          wcGeoI.assign(gMix.mul(float(1.0).sub(wetBandI.mul(0.14))));
        });
      });

      const cartoDir = normalize(vec3(-0.62, 0.56, -0.55));
      const bedHill = mix(clamp(dot(bedN, sDir), 0.15, 1.08), clamp(dot(bedN, cartoDir), 0.12, 1.08), 0.48);
      const slope = clamp(float(1.0).sub(bedN.y), 0.0, 1.0);
      const slopeShade = float(1.0).sub(pow(slope, 0.65).mul(0.42));
      const ridgeLift = float(1.0).add(max(lapCurv, 0.0).mul(0.22)).sub(max(lapCurv.negate(), 0.0).mul(0.28));
      const basinAO = mix(1.0, mix(0.56, 0.74, max(uDry, exposedI)), smoothstep(1.5, 19.0, mix(dep, rawDep, exposedI)));
      reliefShade.assign(basinAO.mul(mix(0.48, 1.32, bedHill)).mul(slopeShade).mul(ridgeLift));
      wc.mulAssign(reliefShade);

      const absScale = mix(uAbsorb.mul(2.2), uAbsorb.mul(4.5).add(0.32), isNat);
      const kSpec = mix(vec3(0.58, 0.22, 0.10), vec3(0.52, 0.28, 0.22), isNat);
      const trans = exp(kSpec.mul(absScale).mul(dep).negate());
      const deepBathy = mix(srgbLin(vec3(0.03, 0.23, 0.36)), srgbLin(vec3(0.012, 0.08, 0.20)), smoothstep(4.0, 18.0, dep));
      const deepNat = mix(srgbLin(vec3(0.04, 0.11, 0.17)), srgbLin(vec3(0.015, 0.04, 0.09)), smoothstep(3.0, 14.0, dep));
      wc.assign(mix(mix(deepBathy, deepNat, isNat), wc, mix(vec3(1.0), trans, float(0.85).mul(float(1.0).sub(uDry)))));
    });

    // Orthophotos IGN
    const wg = p.sub(uWideOrigin).div(uWideSize);
    const photo = vec3(0.0).toVar();
    const photoHi = vec3(0.0).toVar();
    const inSang = float(0.0).toVar();
    const inPorts = float(0.0).toVar();
    const inSouth = float(0.0).toVar();
    const inNorth = float(0.0).toVar();
    const needOrtho = sd.lessThan(15.0).or(uPhotoWater.greaterThan(0.005).or(isNat.greaterThan(0.01)).and(uDry.lessThan(0.5)).and(uLakeOnly.lessThan(0.5)));
    If(needOrtho, () => {
      photo.assign(tOrthoWide.sample(clamp(wg, 0.001, 0.999)).rgb);
      photoHi.assign(photo);
      If(uHasOrtho.greaterThan(0.5), () => {
        photoHi.assign(tOrtho.sample(g).rgb);
        const edgeD = min(min(p.x.sub(uOrigin.x), uOrigin.x.add(uSize.x).sub(p.x)), min(p.y.sub(uOrigin.y), uOrigin.y.add(uSize.y).sub(p.y)));
        photo.assign(mix(photo, photoHi, smoothstep(0.0, 40.0, edgeD)));
      });
      If(sd.lessThan(18.0), () => {
        const sg = p.sub(uSangOrigin).div(uSangSize);
        inSang.assign(step(0.0, sg.x).mul(step(sg.x, 1.0)).mul(step(0.0, sg.y)).mul(step(sg.y, 1.0)).mul(uHasSang));
        If(inSang.greaterThan(0.0), () => {
          const sangEdge = min(min(p.x.sub(uSangOrigin.x), uSangOrigin.x.add(uSangSize.x).sub(p.x)), min(p.y.sub(uSangOrigin.y), uSangOrigin.y.add(uSangSize.y).sub(p.y)));
          photo.assign(mix(photo, tOrthoSang.sample(clamp(sg, 0.001, 0.999)).rgb, inSang.mul(smoothstep(0.0, 240.0, sangEdge))));
        });
        const pg = p.sub(uPortsOrigin).div(uPortsSize);
        inPorts.assign(step(0.0, pg.x).mul(step(pg.x, 1.0)).mul(step(0.0, pg.y)).mul(step(pg.y, 1.0)).mul(uHasPorts));
        If(inPorts.greaterThan(0.0), () => {
          const portsEdge = min(min(p.x.sub(uPortsOrigin.x), uPortsOrigin.x.add(uPortsSize.x).sub(p.x)), min(p.y.sub(uPortsOrigin.y), uPortsOrigin.y.add(uPortsSize.y).sub(p.y)));
          photo.assign(mix(photo, tOrthoPorts.sample(clamp(pg, 0.001, 0.999)).rgb, inPorts.mul(smoothstep(0.0, 180.0, portsEdge))));
        });
        const sog = p.sub(uSouthOrigin).div(uSouthSize);
        inSouth.assign(step(0.0, sog.x).mul(step(sog.x, 1.0)).mul(step(0.0, sog.y)).mul(step(sog.y, 1.0)).mul(uHasSouth));
        If(inSouth.greaterThan(0.0), () => {
          const southEdge = min(min(p.x.sub(uSouthOrigin.x), uSouthOrigin.x.add(uSouthSize.x).sub(p.x)), min(p.y.sub(uSouthOrigin.y), uSouthOrigin.y.add(uSouthSize.y).sub(p.y)));
          photo.assign(mix(photo, tOrthoSouth.sample(clamp(sog, 0.001, 0.999)).rgb, inSouth.mul(smoothstep(0.0, 160.0, southEdge))));
        });
        const nog = p.sub(uNorthOrigin).div(uNorthSize);
        inNorth.assign(step(0.0, nog.x).mul(step(nog.x, 1.0)).mul(step(0.0, nog.y)).mul(step(nog.y, 1.0)).mul(uHasNorth));
        If(inNorth.greaterThan(0.0), () => {
          const northEdge = min(min(p.x.sub(uNorthOrigin.x), uNorthOrigin.x.add(uNorthSize.x).sub(p.x)), min(p.y.sub(uNorthOrigin.y), uNorthOrigin.y.add(uNorthSize.y).sub(p.y)));
          photo.assign(mix(photo, tOrthoNorth.sample(clamp(nog, 0.001, 0.999)).rgb, inNorth.mul(smoothstep(0.0, 160.0, northEdge))));
        });
      });
    });

    const closeGrain = float(1.0).toVar();
    If(closeF.greaterThan(0.01).and(sd.lessThan(15.0)), () => {
      const nCanopy = tNoise.sample(rot2(p, 0.8, 0.6).div(14.0).add(0.43)).r;
      const nMicro = tNoise.sample(rot2(rot2(p, 0.8, 0.6), 0.8, 0.6).div(3.2).add(0.19)).r;
      closeGrain.assign(mix(1.0, float(0.93).add(nCanopy.mul(0.14)).mul(float(0.95).add(nMicro.mul(0.10))), closeF));
    });
    const photoLand = photo;
    const photoGroundCol = photoLand.mul(closeGrain).toVar();

    // Terres & plages
    const bldgAO = float(0.0).toVar();
    const lc = vec3(0.0).toVar();
    const sangHdMask = smoothstep(2700.0, 2820.0, p.x).mul(float(1.0).sub(smoothstep(5620.0, 5780.0, p.x)))
      .mul(smoothstep(-1980.0, -1860.0, p.y)).mul(float(1.0).sub(smoothstep(1450.0, 1600.0, p.y)));
    If(sd.lessThan(2.2), () => {
      const pineDarkB = srgbLin(vec3(0.24, 0.37, 0.20));
      const pineMidB = srgbLin(vec3(0.35, 0.48, 0.27));
      const clearingB = srgbLin(vec3(0.56, 0.57, 0.37));
      const gMatch = mix(pineDarkB, pineMidB, smoothstep(0.20, 0.80, ng1.mul(0.55).add(ng2.mul(0.45)))).toVar();
      gMatch.assign(mix(gMatch, clearingB, smoothstep(0.68, 0.90, ng1.mul(0.58).add(ng2.mul(0.42))).mul(0.52)));
      gMatch.mulAssign(float(0.90).add(ng3.mul(0.20)));

      const bio = tBiome.sample(clamp(g, 0.001, 0.999)).rgb;
      bldgAO.assign(bio.r);
      const urbanLawn = bio.g;
      const pineHumus = bio.b;

      const needleHumus = mix(srgbLin(vec3(0.40, 0.36, 0.24)), srgbLin(vec3(0.47, 0.39, 0.25)), n2.mul(0.58).add(n3.mul(0.42)));
      const parcelVar = smoothstep(0.18, 0.82, n2.mul(0.58).add(n3.mul(0.42)));
      const gardenGreen = mix(srgbLin(vec3(0.42, 0.55, 0.29)), srgbLin(vec3(0.50, 0.61, 0.34)), parcelVar);
      const sandyYard = srgbLin(vec3(0.68, 0.63, 0.50));
      const villageLawn = mix(gardenGreen, sandyYard, smoothstep(0.48, 0.86, n2.mul(0.45).add(n3.mul(0.35)).add(parcelVar.mul(0.20))).mul(0.62));

      const forestDetail = mix(gMatch, needleHumus, pineHumus.mul(0.46)).toVar();
      forestDetail.assign(mix(forestDetail, villageLawn, smoothstep(0.05, 0.85, urbanLawn).mul(0.85)));
      forestDetail.mulAssign(float(0.94).add(n3.mul(0.14)));

      const effPhotoForDetail = uPhotoLand.mul(float(1.0).sub(sangHdMask));
      const noPhotoClose = float(1.0).sub(smoothstep(420.0, 1650.0, camDist)).mul(float(1.0).sub(effPhotoForDetail));
      const mFine2 = float(0.5).toVar();
      If(noPhotoClose.greaterThan(0.005), () => {
        const mFine1 = tNoise.sample(rot2(p, 0.8, 0.6).div(9.5).add(0.23)).r;
        mFine2.assign(tNoise.sample(rot2(p, -0.5299, -0.8480).div(2.8).add(0.61)).r);
        const microTex = float(0.91).add(mFine1.mul(0.18)).mul(float(0.94).add(mFine2.mul(0.12)));
        const landHill = clamp(dot(normalWorld, sDir).mul(0.5).add(0.5), 0.0, 1.0);
        forestDetail.mulAssign(mix(1.0, microTex.mul(mix(0.92, 1.08, landHill)), noPhotoClose));
      });

      const terrEdgeD = min(min(p.x.sub(uOrigin.x), uOrigin.x.add(uSize.x).sub(p.x)), min(p.y.sub(uOrigin.y), uOrigin.y.add(uSize.y).sub(p.y)));
      const edgeFadeGrass = smoothstep(25.0, 280.0, terrEdgeD);
      const forest = mix(gMatch, forestDetail, edgeFadeGrass).toVar();

      If(noPhotoClose.greaterThan(0.005).and(uHasGrassDetail.greaterThan(0.5)).and(camDist.lessThan(1250.0)), () => {
        const grassClose = float(1.0).sub(smoothstep(420.0, 1250.0, camDist)).mul(float(1.0).sub(effPhotoForDetail));
        const gA = tGrassDetail.sample(p.div(6.0)).rgb;
        const gB = tGrassDetail.sample(rot2(p, 0.8, 0.6).div(15.9).add(vec2(0.37, 0.19))).rgb;
        const blendW = float(0.5).add(float(0.35).mul(sin(p.x.mul(0.095).add(p.y.mul(0.068))).mul(cos(p.y.mul(0.082).sub(p.x.mul(0.044))))));
        const colW = mix(gA, gB, clamp(blendW, 0.15, 0.85));
        const macro = float(0.5).add(float(0.5).mul(
          float(0.62).mul(sin(p.x.mul(0.042).add(sin(p.y.mul(0.029)).mul(1.4))))
            .add(float(0.38).mul(cos(p.y.mul(0.051).sub(p.x.mul(0.024))))),
        ));
        const qMeadow = colW.mul(mix(vec3(0.88, 0.94, 0.84), vec3(1.16, 1.13, 0.96), smoothstep(0.18, 0.82, macro)))
          .mul(srgbLin(vec3(0.812, 0.878, 0.635))).toVar();
        const lawnCell = tNoise.sample(rot2(p, 0.8, 0.6).div(46.0).add(0.21)).r;
        qMeadow.mulAssign(mix(vec3(0.94, 0.98, 0.92), vec3(1.07, 1.03, 0.93), lawnCell.mul(smoothstep(0.05, 0.5, sangHdMask))));
        qMeadow.assign(mix(qMeadow, qMeadow.mul(vec3(0.88, 0.82, 0.68)), pineHumus.mul(0.36).mul(float(1.0).sub(urbanLawn)).mul(edgeFadeGrass)));
        const fineBlade = float(0.94).add(mFine2.mul(0.12));
        forest.assign(mix(forest, qMeadow.mul(fineBlade), grassClose.mul(mix(edgeFadeGrass.mul(0.68), float(0.95), sangHdMask))));
      });

      const bankMoss = mix(srgbLin(vec3(0.44, 0.48, 0.30)), srgbLin(vec3(0.35, 0.43, 0.25)), n3);
      const toForest = smoothstep(2.0, float(16.0).add(n2.mul(10.0)), ld);
      lc.assign(mix(bankMoss, forest, toForest));

      const sangHdMaskPhoto = smoothstep(2700.0, 2820.0, p.x).mul(float(1.0).sub(smoothstep(5460.0, 5580.0, p.x)))
        .mul(smoothstep(-1980.0, -1860.0, p.y)).mul(float(1.0).sub(smoothstep(1320.0, 1440.0, p.y)));
      lc.assign(mix(lc, photoGroundCol, uPhotoLand.mul(float(1.0).sub(sangHdMaskPhoto))));
    });

    // Plages de sable landaises (Caton + ports)
    const catonMask = smoothstep(4160.0, 4215.0, p.x).mul(float(1.0).sub(smoothstep(5065.0, 5120.0, p.x)))
      .mul(smoothstep(-1650.0, -1595.0, p.y)).mul(float(1.0).sub(smoothstep(-1225.0, -1170.0, p.y)));
    const catonFoam = float(0.0).toVar();

    If(catonMask.greaterThan(0.001).or(sd.greaterThan(-52.0).and(sd.lessThan(18.0))), () => {
      const nMacroC = vnoiseTSL(p.mul(0.045));
      const nMidC = vnoiseTSL(p.mul(0.24));
      const nFineC = vnoiseTSL(p.mul(1.45));
      const nGrainC = vnoiseTSL(p.mul(6.8));

      const isCrescentC = smoothstep(4680.0, 4745.0, p.x).mul(float(1.0).sub(smoothstep(4975.0, 5030.0, p.x)))
        .mul(smoothstep(-1590.0, -1535.0, p.y)).mul(float(1.0).sub(smoothstep(-1265.0, -1215.0, p.y)));
      const isCovesC = smoothstep(4235.0, 4285.0, p.x).mul(float(1.0).sub(smoothstep(4525.0, 4565.0, p.x)))
        .mul(smoothstep(-1598.0, -1555.0, p.y));
      const isBvEastBeach = smoothstep(5002.0, 5010.0, p.x).mul(float(1.0).sub(smoothstep(5055.0, 5080.0, p.x)))
        .mul(smoothstep(-870.0, -830.0, p.y)).mul(float(1.0).sub(smoothstep(-738.0, -724.0, p.y)));
      const isBvSwBeach = smoothstep(4780.0, 4810.0, p.x).mul(float(1.0).sub(smoothstep(4904.0, 4916.0, p.x)))
        .mul(smoothstep(-775.0, -745.0, p.y)).mul(float(1.0).sub(smoothstep(-692.0, -678.0, p.y)));
      const isPortBeach = max(
        max(
          max(isBvEastBeach, isBvSwBeach),
          smoothstep(3950.0, 4000.0, p.x).mul(float(1.0).sub(smoothstep(4300.0, 4350.0, p.x))).mul(smoothstep(-770.0, -730.0, p.y)).mul(float(1.0).sub(smoothstep(-470.0, -430.0, p.y))),
        ),
        smoothstep(2650.0, 2700.0, p.x).mul(float(1.0).sub(smoothstep(3100.0, 3150.0, p.x))).mul(smoothstep(-275.0, -235.0, p.y)).mul(float(1.0).sub(smoothstep(-35.0, 5.0, p.y))),
      );
      const beachWC = float(12.0).add(float(30.0).mul(max(isCrescentC, isCovesC.mul(0.72)))).add(nMacroC.sub(0.5).mul(9.0));
      const shoreBeachW = float(11.5).add(float(13.5).mul(isPortBeach)).add(nMacroC.sub(0.5).mul(5.5));

      const rippleC = sin(sd.mul(2.2).add(nMacroC.mul(6.0)).add(nMidC.mul(2.2))).mul(0.5).add(0.5);
      const footprintC = nFineC.sub(0.5).mul(0.075).add(nGrainC.sub(0.5).mul(0.065));
      const sandReliefC = float(0.96).add(rippleC.mul(0.045)).add(footprintC);

      const wetSandC = srgbLin(vec3(0.62, 0.56, 0.45)).mul(float(0.94).add(nFineC.mul(0.12)));
      const paleSandC = srgbLin(vec3(0.93, 0.89, 0.80)).mul(sandReliefC);
      const warmSandC = srgbLin(vec3(0.84, 0.70, 0.50)).mul(sandReliefC);
      const sandColC = mix(mix(wetSandC, paleSandC, smoothstep(0.0, 2.4, ld)), warmSandC, smoothstep(9.0, 26.0, ld));

      const isCazauxBeach = smoothstep(-2400.0, -2300.0, p.x).mul(float(1.0).sub(smoothstep(-500.0, -400.0, p.x)))
        .mul(smoothstep(-5250.0, -5150.0, p.y)).mul(float(1.0).sub(smoothstep(-4150.0, -4050.0, p.y)));
      const isSouthBeach = smoothstep(-3650.0, -3550.0, p.x).mul(float(1.0).sub(smoothstep(-450.0, -350.0, p.x)))
        .mul(smoothstep(3350.0, 3450.0, p.y)).mul(float(1.0).sub(smoothstep(5150.0, 5250.0, p.y)));
      const knownBeach = max(max(isCrescentC, max(isCovesC, isPortBeach)), max(isCazauxBeach, isSouthBeach));
      const pLumS = dot(photoLand, vec3(0.34, 0.46, 0.20));
      const pGreenS = clamp(photoLand.g.sub(max(photoLand.r, photoLand.b).mul(0.93)).mul(9.0), 0.0, 1.0);
      const realBeachMask = smoothstep(0.28, 0.52, pLumS).mul(float(1.0).sub(pGreenS));
      const orthoBeach = uHasOrtho.greaterThan(0.5).select(realBeachMask.mul(0.78), float(0.0));
      const gourgueEastLim = mix(4998.0, 5005.5, smoothstep(-750.0, -740.0, p.y));
      const noSandGourgue = smoothstep(4908.0, 4918.0, p.x).mul(float(1.0).sub(smoothstep(gourgueEastLim, gourgueEastLim.add(5.0), p.x)))
        .mul(smoothstep(-804.0, -792.0, p.y)).mul(float(1.0).sub(smoothstep(-696.0, -684.0, p.y)));
      const sandAllow = mix(clamp(max(knownBeach, orthoBeach), 0.0, 1.0), realBeachMask.mul(0.65), uPhotoLand)
        .mul(float(1.0).sub(noSandGourgue));
      const dryHideSand = float(1.0).sub(uDry.mul(0.65)).mul(float(1.0).sub(uIntroDry.mul(0.82)));
      const shoreSandBelt = float(1.0).sub(smoothstep(shoreBeachW.mul(0.40), shoreBeachW, ld)).mul(dryHideSand).mul(sandAllow);
      lc.assign(mix(lc, sandColC, shoreSandBelt.mul(0.88)));

      If(catonMask.greaterThan(0.001), () => {
        const mossColC = mix(srgbLin(vec3(0.22, 0.30, 0.17)), srgbLin(vec3(0.35, 0.40, 0.24)), nMacroC.mul(0.6).add(nMidC.mul(0.4)));
        const needleColC = srgbLin(vec3(0.36, 0.27, 0.18)).mul(float(0.90).add(nFineC.mul(0.20)));
        const forestFloorC = mix(mossColC, needleColC, smoothstep(0.45, 0.85, nMacroC.mul(0.7).add(nMidC.mul(0.3))).mul(0.55))
          .mul(float(0.92).add(nGrainC.mul(0.16)));
        const procCatonLand = mix(sandColC, forestFloorC, smoothstep(beachWC.mul(0.58), beachWC, ld));
        lc.assign(mix(lc, procCatonLand, catonMask.mul(float(1.0).sub(uPhotoLand.mul(0.88))).mul(float(1.0).sub(uIntroDry.mul(0.82)))));
      });

      const modernWaterPresent = float(1.0).sub(smoothstep(0.04, 0.28, uWaterDelta.negate()));
      catonFoam.assign(exp(abs(sd).negate().mul(1.15)).mul(float(0.55).add(nFineC.mul(0.45))).mul(float(1.0).sub(uDry)).mul(modernWaterPresent).mul(0.24));
    });

    // Le Port de Beau-Rivage et sa digue sont désormais modélisés en vrai volume 3D (port_beaurivage_port.glb) :
    // aucun rectangle vert ni bande blanche peints sur le maillage du fond avant/sous l'ouvrage 3D.

    const wetBand = float(1.0).sub(smoothstep(0.0, 2.6, ld)).mul(float(1.0).sub(m)).mul(float(1.0).sub(uDry))
      .mul(float(1.0).sub(uIntroDry)).mul(float(1.0).sub(smoothstep(0.05, 0.32, uWaterDelta.negate())));
    lc.mulAssign(mix(1.0, 0.88, wetBand.mul(0.68)));
    lc.mulAssign(mix(1.0, 0.52, bldgAO.mul(smoothstep(2.0, 8.0, ld))));

    const wcBlended = wc.toVar();
    If(sd.greaterThan(-1.8), () => {
      const photoWater = pow(max(photo, vec3(0.0001)), vec3(0.92)).mul(1.14).mul(mix(1.0, reliefShade, 0.72));
      const natShallowPhoto = isNat.mul(float(1.0).sub(smoothstep(0.6, 3.0, dep))).mul(0.58);
      const hybPhotoMix = mix(
        mix(0.92, 0.28, smoothstep(2.2, 6.5, dep)),
        1.0,
        max(uPhotoWater.sub(0.65), 0.0).div(0.35),
      ).mul(clamp(uPhotoWater.div(0.65), 0.0, 1.0));
      const photoWaterMix = mix(clamp(max(uPhotoWater, natShallowPhoto), 0.0, 1.0), hybPhotoMix, isHyb)
        .mul(float(1.0).sub(uLakeOnly)).mul(float(1.0).sub(uDry)).toVar();

      const inBeaurivageB = portBoxMask(p, 4915, -860, 5075, -695);
      const inAnyPortB = max(
        max(portBoxMask(p, 2700, -225, 3050, 55), max(inBeaurivageB, portBoxMask(p, 4040, -840, 4360, -500))),
        max(portBoxMask(p, -3550, 4450, -2950, 5050), max(portBoxMask(p, -1100, 3450, -450, 4050), portBoxMask(p, -2200, -5150, -400, -4350))),
      );
      photoWaterMix.mulAssign(float(1.0).sub(inAnyPortB));
      wc.assign(mix(wc, photoWater, photoWaterMix));

      // Caustiques chromatiques sous-marines sur le fond sableux
      If(uCaustics.greaterThan(0.001).and(uDry.lessThan(0.5)).and(camDist.lessThan(2200.0)), () => {
        const cDepth = smoothstep(0.14, 0.75, dep).mul(float(1.0).sub(smoothstep(2.2, 7.5, dep)));
        If(cDepth.greaterThan(0.002), () => {
          const cDistFade = float(1.0).div(float(1.0).add(camDist.div(3400.0)));
          const cp = p.sub(sDir.xz.div(max(sDir.y, 0.25)).mul(dep).mul(0.65));
          const c1 = tNoise.sample(cp.div(20.0).add(vec2(0.022, 0.014).mul(uTime))).r;
          const c2 = tNoise.sample(rot2(cp, 0.8, 0.6).div(14.5).add(vec2(-0.018, 0.025).mul(uTime))).r;
          const c1b = tNoise.sample(cp.add(0.45).div(20.0).add(vec2(0.022, 0.014).mul(uTime))).r;
          const caustA = pow(clamp(float(1.0).sub(abs(c1.sub(c2)).mul(3.2)), 0.0, 1.0), 3.0);
          const caustB = pow(clamp(float(1.0).sub(abs(c1b.sub(c2)).mul(3.2)), 0.0, 1.0), 3.0);
          const caustRGB = vec3(caustA.mul(1.02), caustA.add(caustB).mul(0.5), caustB.mul(1.05));
          const sunFacing = clamp(dot(bedN, sDir), 0.12, 1.0);
          wc.addAssign(uSunCol.mul(caustRGB).mul(cDepth).mul(cDistFade).mul(sunFacing).mul(uCaustics).mul(mix(0.35, 0.20, max(isNat, photoWaterMix.mul(0.55)))));
        });
      });

      // Isobathes analytiques 0,5 m / 1 m / 5 m
      If(uLines.greaterThan(0.01).and(dep.greaterThan(0.18)), () => {
        const fwDep = fwidth(dep);
        const baseFade = smoothstep(0.25, 0.65, dep).mul(uLines).mul(mix(1.0, 0.70, isNat.mul(float(1.0).sub(photoWaterMix))));
        const fade = baseFade.mul(float(1.0).sub(smoothstep(0.45, 1.50, fwDep)));
        const fadeMajor = baseFade.mul(float(1.0).sub(smoothstep(1.40, 3.20, fwDep)));
        const subFade = smoothstep(0.20, 0.45, dep).mul(float(1.0).sub(smoothstep(2.8, 4.2, dep))).mul(float(1.0).sub(smoothstep(0.25, 0.9, fwDep))).mul(uLines);
        wc.assign(mix(wc, wc.mul(0.80), subFade.mul(isolineTSL(dep, 0.5, 0.38)).mul(0.22)));
        wc.assign(mix(wc, mix(wc.mul(0.70), vec3(0.03, 0.16, 0.25), 0.18), fade.mul(isolineTSL(dep, 1.0, 0.48)).mul(0.42)));
        wc.assign(mix(wc, mix(wc.mul(0.55), vec3(0.02, 0.14, 0.24), 0.30), fadeMajor.mul(isolineTSL(dep, 5.0, 0.68)).mul(0.62)));
      });

      const holoIntro = clamp(max(uIntroDry.mul(uWire), uPortalLake), 0.0, 1.0);
      const subLevel = rawDep.add(uWaterDelta);
      const emergedBar = float(1.0).sub(smoothstep(-0.08, 0.18, subLevel))
        .mul(smoothstep(0.0, 0.04, uWaterDelta.negate()))
        .mul(float(1.0).sub(holoIntro));
      If(emergedBar.greaterThan(0.002), () => {
        const emH = max(subLevel.negate(), 0.0);
        const emMacro = ng1.mul(0.62).add(ng2.mul(0.38));
        const emMicro = mix(0.5, n3, closeF);
        const wetSwash = srgbLin(vec3(0.58, 0.51, 0.39)).mul(float(0.96).add(emMicro.mul(0.08)));
        const dryDune = mix(srgbLin(vec3(0.85, 0.78, 0.61)), srgbLin(vec3(0.77, 0.69, 0.51)), emMacro).mul(float(0.96).add(emMicro.mul(0.08)));
        const valleyMeadow = mix(srgbLin(vec3(0.41, 0.43, 0.29)), srgbLin(vec3(0.33, 0.37, 0.24)), smoothstep(0.22, 0.82, emMacro)).mul(float(0.95).add(emMicro.mul(0.10)));
        const emCol = mix(mix(wetSwash, dryDune, smoothstep(0.0, 0.55, emH)), valleyMeadow, smoothstep(1.8, 5.2, emH).mul(0.78))
          .mul(mix(1.0, reliefShade, 0.88));
        wc.assign(mix(wc, emCol, emergedBar.mul(0.96)));
      });

      const exposedVis = exposedI.mul(float(1.0).sub(holoIntro));
      If(exposedVis.greaterThan(0.001), () => {
        wc.assign(mix(wc, wcGeoI.mul(mix(1.0, reliefShade, 0.88)), exposedVis));
      });

      If(uFillGlow.greaterThan(0.002).and(rawDep.greaterThan(0.06)), () => {
        const swashBreak = smoothstep(0.28, 0.82, n2.mul(0.55).add(n3.mul(0.45)));
        const swashLine = exp(abs(subLevel.sub(0.05)).negate().div(0.26)).mul(smoothstep(-1.5, 4.0, sd)).mul(swashBreak);
        const leadContour = exp(max(subLevel.negate(), 0.0).negate().div(2.2))
          .mul(float(1.0).sub(smoothstep(0.02, 0.08, subLevel)))
          .mul(isolineTSL(rawDep, 1.0, 0.40).mul(0.28).add(isolineTSL(rawDep, 5.0, 0.58).mul(0.55)));
        wc.assign(mix(wc, srgbLin(vec3(0.76, 0.90, 0.95)), clamp(swashLine.mul(uFillGlow).mul(0.26), 0.0, 0.30)));
        wc.addAssign(srgbLin(vec3(0.52, 0.86, 1.0)).mul(clamp(leadContour.mul(uFillGlow).mul(0.28), 0.0, 0.34)));
      });

      const shallowPhotoBlend = float(1.0).sub(smoothstep(2.0, 14.0, sd.add(n2.mul(0.65).add(n3.mul(0.35)).sub(0.5).mul(4.5))))
        .mul(smoothstep(0.5, 3.0, sd))
        .mul(float(1.0).sub(smoothstep(0.15, 1.15, dep)))
        .mul(uPhotoLand).mul(float(1.0).sub(catonMask)).mul(float(1.0).sub(inAnyPortB)).mul(float(1.0).sub(emergedBar));
      wcBlended.assign(mix(wc, photo.mul(closeGrain), shallowPhotoBlend.mul(0.55)));
      const beachGlow = float(1.0).sub(smoothstep(0.5, 16.0, sd)).mul(smoothstep(-1.0, 2.0, sd));
      wcBlended.assign(mix(wcBlended, wcBlended.mul(vec3(1.03, 1.01, 0.97)), beachGlow.mul(0.32).mul(float(1.0).sub(isNat.mul(0.5)))));
    });

    const aShore = smoothstep(-2.0, 2.4, sd);
    const col = mix(lc, wcBlended, aShore).toVar();
    col.assign(mix(col, srgbLin(vec3(0.92, 0.96, 0.98)), catonFoam));

    // Grille filaire métrique / métamorphose
    const wireAmt = float(0.0).toVar();
    const wireCol = vec3(0.0).toVar();
    If(uWire.greaterThan(0.001), () => {
      const mpp = max(length(fwidth(p)), 1e-3);
      const wLog = log(mpp.mul(9.0)).div(Math.LN10);
      const wLvl = floor(wLog);
      const wFade = wLog.sub(wLvl);
      const wStep = pow(10.0, wLvl);
      const wFine = uWire.mul(wireGridTSL(p, wStep, 0.12)).mul(float(1.0).sub(smoothstep(0.10, 1.0, wFade)));
      const wMajor = uWire.mul(wireGridTSL(p, wStep.mul(10.0), 0.30));
      wireAmt.assign(clamp(max(wFine.mul(0.28), wMajor.mul(0.55)), 0.0, 1.0));
      const wireRamp = evalDepthRamp(max(dep, rawDep.mul(max(uDry, uLakeOnly))));
      const wireNorm = wireRamp.div(max(max(wireRamp.r, max(wireRamp.g, wireRamp.b)), 0.2)).mul(0.80);
      wireCol.assign(mix(wireNorm, vec3(0.95, 0.98, 1.0), mix(0.05, 0.18, wMajor)));
    });

    const zAlpha = float(1.0).toVar();
    If(uZoneMask.x.lessThan(0.999), () => {
      const bC = p.sub(vec2(4200.0, -560.0)).div(vec2(1580.0, 1020.0));
      const mBay = float(1.0).sub(smoothstep(0.76, 1.0, length(bC).add(n1.sub(0.5).mul(0.07))));
      const vC = p.sub(vec2(1900.0, -1100.0)).div(vec2(1520.0, 760.0));
      const mVal = float(1.0).sub(smoothstep(0.76, 1.0, length(vC).add(n1.sub(0.5).mul(0.07))));
      zAlpha.assign(clamp(max(uZoneMask.x, max(uZoneMask.y.mul(mBay), uZoneMask.z.mul(mVal))), 0.0, 1.0));
    });

    const outCol = vec3(0.0).toVar();
    const outAlpha = float(1.0).toVar();
    const lakeEdge = smoothstep(0.04, 0.62, m).mul(smoothstep(0.03, 1.15, max(dep, rawDep))).mul(zAlpha);
    const holoWire = clamp(uIntroDry.mul(uWire), 0.0, 1.0);
    If(uLakeOnly.greaterThan(0.995), () => {
      If(lakeEdge.lessThan(0.01), () => { Discard(); });
      const isoWire = isolineTSL(rawDep, 1.0, 0.42).mul(0.26).add(isolineTSL(rawDep, 5.0, 0.62).mul(0.56)).mul(holoWire);
      const wireStrength = clamp(wireAmt.mul(0.95).add(isoWire), 0.0, 1.0);
      const darkBed = vec3(0.007, 0.018, 0.036).add(evalDepthRamp(rawDep).mul(0.12));
      const baseBed = mix(wc.mul(mix(1.0, 0.88, uWire)), darkBed, holoWire);
      const lakeCol = mix(baseBed, wireCol.mul(mix(1.0, 1.28, holoWire)), wireStrength);
      const rimGlow = float(1.0).sub(smoothstep(0.04, 0.48, lakeEdge)).mul(mix(0.30, 0.55, holoWire));
      const ffCol = lakeCol.add(vec3(0.22, 0.68, 0.92).mul(rimGlow)).mul(float(1.0).sub(uPortalLake.mul(0.92)));
      outCol.assign(frontFacing.select(ffCol, ffCol.mul(1.45).add(vec3(0.02, 0.07, 0.12))));
      outAlpha.assign(mix(
        clamp(lakeEdge.mul(0.92), 0.0, 0.95),
        clamp(lakeEdge.mul(float(0.28).add(wireAmt.mul(0.70))), 0.0, 0.96),
        uWire,
      ));
    }).Else(() => {
      const mapCol = mix(mix(photo.mul(closeGrain), col, 0.22), col, zAlpha).toVar();
      If(uLakeOnly.greaterThan(0.002), () => {
        const landProg = float(1.0).sub(uLakeOnly);
        const landOutDist = max(sd.negate(), 0.0);
        const frontRadius = landProg.mul(landProg).mul(11500.0).add(n1.sub(0.5).mul(340.0)).add(n2.sub(0.5).mul(120.0));
        If(lakeEdge.lessThan(0.01).and(landOutDist.greaterThan(frontRadius)), () => { Discard(); });
        const frontGlow = exp(abs(landOutDist.sub(frontRadius)).negate().div(95.0))
          .mul(smoothstep(0.01, 0.95, landProg)).mul(float(1.0).sub(m));
        mapCol.addAssign(vec3(0.30, 0.72, 0.96).mul(frontGlow).mul(0.48));
      });
      const wireLake = smoothstep(0.25, 0.75, m).mul(zAlpha);
      const litCol = mix(mapCol.mul(mix(1.0, 0.90, uWire.mul(wireLake))), wireCol, wireAmt.mul(wireLake).mul(0.88));
      outCol.assign(litCol.mul(float(1.0).sub(uPortalLake.mul(wireLake).mul(0.88))));
    });

    If(uDebug.greaterThan(0.5), () => {
      outCol.assign(uDebug.lessThan(1.5).select(vec3(m), uDebug.lessThan(2.5).select(vec3(dep.div(uDMax)), wc)));
    });

    If(uMorph.lessThan(0.999).and(uLakeOnly.lessThan(0.002)), () => {
      const wn1M = tNoise.sample(p.div(1400.0)).r;
      const wn2M = tNoise.sample(p.div(340.0).add(0.37)).r;
      const rWave = length(p.sub(vec2(1200.0, -650.0))).add(wn1M.sub(0.5).mul(620.0)).add(wn2M.sub(0.5).mul(190.0));
      const reveal = clamp(max(smoothstep(uMorphRadius.add(460.0), uMorphRadius.sub(460.0), rWave), smoothstep(0.88, 1.0, uMorph)), 0.0, 1.0);
      const preWire = mix(vec3(0.004, 0.008, 0.018), evalDepthRamp(rawDep).mul(0.72), smoothstep(-4.0, 38.0, sd).mul(smoothstep(0.02, 0.70, rawDep)));
      outCol.assign(mix(preWire, outCol, reveal));
    });

    return vec4(outCol, outAlpha);
  });

  const evalBedEmissive = Fn(() => {
    const em = vec3(0.0).toVar();

    // Rendu 3D fidèle du lac de la homepage (index.html + portalWater.js : eau bleue caustique, rivage & 5 isobathes
    // 2/5/10/15/19 m en #9fd2f5 + comètes lumineuses glissant le long des courbes, sans grille carrée filaire)
    If(uPortalLake.greaterThan(0.002), () => {
      const p = positionWorld.xz;
      const gUv = clamp(p.sub(uOrigin).div(uSize), 0.0, 1.0);
      const dUv = gUv.mul(uNLive.sub(1.0)).add(0.5).div(uNLive);
      const sd = tData.sample(dUv).y;
      const m = clamp(tMask.sample(gUv).r, 0.0, 1.0);
      const rawDep = sampleDepthFast(p);
      const lakeCov = smoothstep(0.03, 0.58, m).mul(smoothstep(0.02, 0.95, rawDep));
      If(lakeCov.greaterThan(0.005), () => {
        const kDep = clamp(rawDep.div(22.0), 0.0, 1.0);
        const ca1 = vnoiseTSL(p.div(340.0).add(vec2(0.35, -0.12).mul(uTime)));
        const ca2 = vnoiseTSL(p.div(520.0).add(vec2(-0.20, 0.18).mul(uTime)));
        const caustic = float(0.86).add(ca1.mul(ca2).mul(0.55).mul(float(1.0).sub(kDep.mul(0.60))));

        const nSwell = tNoise.sample(p.div(1400.0)).r;
        const hDist = length(p.sub(vec2(3950.0, -880.0))).mul(0.72).add(float(22.0).sub(rawDep).mul(95.0)).add(nSwell.sub(0.5).mul(420.0));
        const waveFront = fract(uTime.div(9.5)).mul(16200.0).sub(1200.0);
        const swell = exp(abs(hDist.sub(waveFront)).negate().div(700.0)).mul(0.28);

        // Palette exacte de portalWater.js (SH=[78,160,212], DP=[6,34,74], CR=[206,234,255], opacité #pt-water 0.58)
        const shCol = srgbLin(vec3(0.306, 0.627, 0.831));
        const dpCol = srgbLin(vec3(0.024, 0.133, 0.290));
        const crCol = srgbLin(vec3(0.808, 0.918, 1.0));
        const waterBase = mix(shCol, dpCol, pow(kDep, 0.80)).mul(caustic);

        // Modelé 3D progressif quand le relief s'extrude (plat à t=0 pour un raccord 2D→3D parfait avec la homepage)
        const exagNow = uExag.add(uExagBoost);
        const reliefAmt = smoothstep(1.5, 14.0, exagNow);
        const dStep = float(18.0);
        const dRx = sampleDepthFast(p.add(vec2(dStep, 0.0))).sub(sampleDepthFast(p.sub(vec2(dStep, 0.0))));
        const dRz = sampleDepthFast(p.add(vec2(0.0, dStep))).sub(sampleDepthFast(p.sub(vec2(0.0, dStep))));
        const slopeN = normalize(vec3(dRx.mul(0.45), dStep.mul(0.18), dRz.mul(0.45)));
        const hill = mix(1.0, clamp(float(0.74).add(dot(slopeN, normalize(vec3(-0.55, 0.65, -0.50))).mul(0.52)), 0.48, 1.32), reliefAmt);

        const body = mix(waterBase.mul(0.56).mul(hill), crCol.mul(0.68), clamp(swell, 0.0, 1.0)).toVar();

        // Les 5 isobathes exactes de la homepage (2 m, 5 m, 10 m, 15 m, 19 m) + trait de rivage en #9fd2f5 (1,5 px constants)
        const fwD = max(fwidth(rawDep), 0.014);
        const iso2 = float(1.0).sub(smoothstep(0.22, 0.95, abs(rawDep.sub(2.0)).div(fwD)));
        const iso5 = float(1.0).sub(smoothstep(0.22, 0.95, abs(rawDep.sub(5.0)).div(fwD)));
        const iso10 = float(1.0).sub(smoothstep(0.22, 0.95, abs(rawDep.sub(10.0)).div(fwD)));
        const iso15 = float(1.0).sub(smoothstep(0.22, 0.95, abs(rawDep.sub(15.0)).div(fwD)));
        const iso19 = float(1.0).sub(smoothstep(0.22, 0.95, abs(rawDep.sub(19.0)).div(fwD)));
        const fwSd = max(fwidth(sd), 0.25);
        const shoreLine = float(1.0).sub(smoothstep(0.22, 0.95, abs(sd.sub(1.4)).div(fwSd))).mul(0.36);

        const isoStroke = clamp(
          max(
            max(shoreLine, max(iso2.mul(0.30), iso5.mul(0.36))),
            max(iso10.mul(0.42), max(iso15.mul(0.46), iso19.mul(0.50))),
          ),
          0.0,
          1.0,
        );
        const strokeCol = srgbLin(vec3(0.624, 0.824, 0.961)); // #9fd2f5
        body.assign(mix(body, strokeCol, isoStroke));

        // Comètes lumineuses parcourant chaque isobathe en sens alterné (signature de index.html)
        const relPit = normalize(p.sub(vec2(-1150.0, -380.0)));
        const relBay = normalize(p.sub(vec2(-350.0, -450.0)));
        const c2 = pow(max(dot(relBay, vec2(cos(uTime.mul(0.37).add(0.4)), sin(uTime.mul(0.37).add(0.4)))), 0.0), 34.0);
        const c5 = pow(max(dot(relBay, vec2(cos(uTime.mul(-0.31).add(2.1)), sin(uTime.mul(-0.31).add(2.1)))), 0.0), 30.0);
        const c10 = pow(max(dot(relPit, vec2(cos(uTime.mul(0.27).add(4.0)), sin(uTime.mul(0.27).add(4.0)))), 0.0), 26.0);
        const c15 = pow(max(dot(relPit, vec2(cos(uTime.mul(-0.24).add(1.2)), sin(uTime.mul(-0.24).add(1.2)))), 0.0), 22.0);
        const c19 = pow(max(dot(relPit, vec2(cos(uTime.mul(0.21).add(3.3)), sin(uTime.mul(0.21).add(3.3)))), 0.0), 18.0);
        const cometAmp = clamp(iso2.mul(c2).add(iso5.mul(c5)).add(iso10.mul(c10)).add(iso15.mul(c15)).add(iso19.mul(c19)), 0.0, 1.0);
        body.addAssign(srgbLin(vec3(0.90, 0.96, 1.0)).mul(cometAmp).mul(0.40));

        // Onde de cristallisation de l'intro : le lac s'allume depuis le centre avec un front lumineux (uMorph < 1 = onde en cours)
        const rWaveP = length(p.sub(vec2(1200.0, -650.0))).add(nSwell.sub(0.5).mul(620.0)).add(tNoise.sample(p.div(340.0).add(0.37)).r.sub(0.5).mul(190.0));
        const morphOn = uMorph.lessThan(0.999);
        const revP = morphOn.select(clamp(max(smoothstep(uMorphRadius.add(420.0), uMorphRadius.sub(420.0), rWaveP), smoothstep(0.88, 1.0, uMorph)), 0.0, 1.0), float(1.0));
        const frontP = morphOn.select(exp(abs(rWaveP.sub(uMorphRadius)).negate().div(340.0)).mul(float(1.0).sub(smoothstep(0.86, 1.0, uMorph))), float(0.0));
        const bodyShown = body.mul(mix(0.16, 1.0, revP));
        const frontCol = srgbLin(vec3(0.62, 0.93, 1.0)).mul(frontP).mul(2.8).add(srgbLin(vec3(0.98, 0.86, 0.55)).mul(pow(frontP, 3.0)).mul(1.6));
        em.addAssign(bodyShown.add(frontCol).mul(lakeCov).mul(uPortalLake));
      });
    });

    const glowGate = clamp(uWire.mul(max(uLakeOnly, uIntroDry)), 0.0, 1.0);
    If(glowGate.greaterThan(0.002), () => {
      const p = positionWorld.xz;
      const gUv = clamp(p.sub(uOrigin).div(uSize), 0.0, 1.0);
      const dUv = gUv.mul(uNLive.sub(1.0)).add(0.5).div(uNLive);
      const dl = tData.sample(dUv).rg;
      const rawDep = sampleDepthFast(p);
      const sd = dl.y;
      const m = clamp(tMask.sample(gUv).r, 0.0, 1.0);
      If(m.greaterThan(0.02), () => {
        const mpp = max(length(fwidth(p)), 1e-3);
        const wLog = log(mpp.mul(9.0)).div(Math.LN10);
        const wLvl = floor(wLog);
        const wFade = wLog.sub(wLvl);
        const wStep = pow(10.0, wLvl);
        const wFine = wireGridTSL(p, wStep, 0.13).mul(float(1.0).sub(smoothstep(0.10, 1.0, wFade)));
        const wMajor = wireGridTSL(p, wStep.mul(10.0), 0.32);
        const iso = isolineTSL(rawDep, 1.0, 0.42).mul(0.28).add(isolineTSL(rawDep, 5.0, 0.65).mul(0.62));
        const gridA = clamp(max(max(wFine.mul(0.36), wMajor.mul(0.72)), iso), 0.0, 1.0);
        const shoreRim = float(1.0).sub(smoothstep(0.0, 26.0, max(sd, 0.0))).mul(smoothstep(-3.0, 2.0, sd)).mul(0.55);
        const ramp = evalDepthRamp(rawDep);
        const hue = mix(ramp.div(max(max(ramp.r, max(ramp.g, ramp.b)), 0.18)), vec3(0.62, 0.88, 1.0), 0.38);
        em.assign(hue.mul(gridA.add(shoreRim).mul(glowGate).mul(0.78)));
      });
    });
    If(uLakeOnly.greaterThan(0.002).and(uLakeOnly.lessThan(0.995)), () => {
      const p = positionWorld.xz;
      const gUv = clamp(p.sub(uOrigin).div(uSize), 0.0, 1.0);
      const dUv = gUv.mul(uNLive.sub(1.0)).add(0.5).div(uNLive);
      const sd = tData.sample(dUv).y;
      const n1 = tNoise.sample(p.div(1100.0)).r;
      const n2 = tNoise.sample(rot2(p, 0.8, 0.6).div(170.0).add(0.37)).r;
      const landProg = float(1.0).sub(uLakeOnly);
      const landOutDist = max(sd.negate(), 0.0);
      const frontRadius = landProg.mul(landProg).mul(11500.0).add(n1.sub(0.5).mul(340.0)).add(n2.sub(0.5).mul(120.0));
      const frontGlow = exp(abs(landOutDist.sub(frontRadius)).negate().div(90.0))
        .mul(smoothstep(0.01, 0.95, landProg)).mul(smoothstep(2.0, -2.0, sd));
      em.addAssign(vec3(0.28, 0.72, 0.96).mul(frontGlow).mul(0.55));
    });
    return em;
  });

  const bedNode = evalBedColorAlpha();
  bedMat.colorNode = bedNode.rgb;
  bedMat.opacityNode = bedNode.a;
  bedMat.emissiveNode = evalBedEmissive();

  return { uniforms, bedMat };
}
