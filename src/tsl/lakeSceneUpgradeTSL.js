// Améliorations de scène TSL (bâtiments IGN BD TOPO, herbe & vent, panneaux, toitures tuiles canal, sols PBR monde).
// Imports strictement limités à `three/webgpu` et `three/tsl` pour isolation du chunk asynchrone.
import * as THREE from 'three/webgpu';
import {
  Fn, If,
  float, vec2, vec3, vec4, uniform, texture, attribute, uv, varying,
  positionGeometry, positionLocal, positionWorld, normalLocal, normalWorld,
  modelWorldMatrix, cameraPosition,
  abs, max, min, mix, clamp, dot, pow, sin, cos, floor, fract, mod, length, normalize, smoothstep, step, fwidth,
} from 'three/tsl';

const srgbLin = c => pow(max(c, vec3(0.0)), vec3(2.2));
const srgbCol = (r, g, b) => srgbLin(vec3(r, g, b));

const syncScalarUniform = (initVal, getter) => {
  const u = uniform(initVal);
  return u.onFrameUpdate(() => { u.value = getter(); });
};

const syncVec2Uniform = (initVec, getter) => {
  const u = uniform(initVec?.clone ? initVec.clone() : new THREE.Vector2(initVec?.x || 0, initVec?.y || 0));
  return u.onFrameUpdate(() => {
    const v = getter();
    if (v) u.value.set(v.x, v.y);
  });
};

const syncVec3Uniform = (initVec, getter) => {
  const u = uniform(initVec?.clone ? initVec.clone() : new THREE.Vector3(initVec?.x || 0, initVec?.y || 0, initVec?.z || 0));
  return u.onFrameUpdate(() => {
    const v = getter();
    if (v) u.value.set(v.x, v.y, v.z);
  });
};

const syncVec4Uniform = (initVec, getter) => {
  const u = uniform(initVec?.clone ? initVec.clone() : new THREE.Vector4(initVec?.x || 0, initVec?.y || 0, initVec?.z || 0, initVec?.w || 0));
  return u.onFrameUpdate(() => {
    const v = getter();
    if (v) u.value.set(v.x, v.y, v.z, v.w);
  });
};

const syncColorUniform = (initCol, getter) => {
  const u = uniform(initCol?.clone ? initCol.clone() : new THREE.Color(initCol || '#ffffff'));
  return u.onFrameUpdate(() => {
    const c = getter();
    if (c) u.value.copy(c);
  });
};

const hash21 = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), { p: 'vec2', return: 'float' });

const noise21 = Fn(([p]) => {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
  return mix(
    mix(hash21(i), hash21(i.add(vec2(1.0, 0.0))), u.x),
    mix(hash21(i.add(vec2(0.0, 1.0))), hash21(i.add(vec2(1.0, 1.0))), u.x),
    u.y
  );
}, { p: 'vec2', return: 'float' });

const hashMod289 = Fn(([pIn]) => {
  const p = mod(pIn, 289.0);
  const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar();
  p3.addAssign(dot(p3, vec3(p3.y, p3.z, p3.x).add(33.33)));
  return fract(p3.x.add(p3.y).mul(p3.z));
}, { pIn: 'vec2', return: 'float' });

const noiseMod289 = Fn(([p]) => {
  const i = floor(p);
  const f0 = fract(p);
  const f = f0.mul(f0).mul(float(3.0).sub(f0.mul(2.0)));
  return mix(
    mix(hashMod289(i), hashMod289(i.add(vec2(1.0, 0.0))), f.x),
    mix(hashMod289(i.add(vec2(0.0, 1.0))), hashMod289(i.add(vec2(1.0, 1.0))), f.x),
    f.y
  );
}, { p: 'vec2', return: 'float' });

function toLiveTexNode(texOrNode, getter) {
  if (texOrNode && texOrNode.isTextureNode) return texOrNode;
  const node = texture(texOrNode || getter?.() || new THREE.Texture());
  if (getter) {
    node.onFrameUpdate(() => {
      const next = getter();
      if (next && node.value !== next) node.value = next;
    });
  }
  return node;
}

// ---------- 1. Bâtiments IGN BD TOPO (façades landaises + toits tuiles canal + lueur crépusculaire) ----------
export function createIgnBuildingsMaterialTSL({ uniforms, groundU, groundY = 0, tints = true } = {}) {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.84, metalness: 0.02 });

  const aGround = attribute('aGround', 'vec3');
  const aWall = attribute('aWall', 'vec3');
  const aFac = tints ? attribute('aFac', 'vec4') : null;
  const aRof = tints ? attribute('aRof', 'vec4') : null;

  const uExag = syncScalarUniform(uniforms?.uExag?.value ?? 1, () => uniforms?.uExag?.value ?? 1);
  const uGroundY = uniform(groundY ?? 0);
  const uSunDir = syncVec3Uniform(uniforms?.uSunDir?.value || new THREE.Vector3(0.4, 0.7, 0.5), () => uniforms?.uSunDir?.value);
  const uBldgGain = syncScalarUniform(uniforms?.uBldgGain?.value ?? 1, () => uniforms?.uBldgGain?.value ?? 1);

  const uHasOrtho = syncScalarUniform(uniforms?.uHasOrtho?.value ?? 1, () => uniforms?.uHasOrtho?.value ?? 1);
  const uHasSang = syncScalarUniform(uniforms?.uHasSang?.value ?? 0, () => uniforms?.uHasSang?.value ?? 0);
  const uHasSouth = syncScalarUniform(uniforms?.uHasSouth?.value ?? 0, () => uniforms?.uHasSouth?.value ?? 0);
  const uHasNorth = syncScalarUniform(uniforms?.uHasNorth?.value ?? 0, () => uniforms?.uHasNorth?.value ?? 0);

  const uOrigin = syncVec2Uniform(uniforms?.uOrigin?.value, () => uniforms?.uOrigin?.value);
  const uSize = syncVec2Uniform(uniforms?.uSize?.value, () => uniforms?.uSize?.value);
  const uWideOrigin = syncVec2Uniform(groundU?.uWideOrigin?.value, () => groundU?.uWideOrigin?.value);
  const uWideSize = syncVec2Uniform(groundU?.uWideSize?.value, () => groundU?.uWideSize?.value);
  const uSangOrigin = syncVec2Uniform(uniforms?.uSangOrigin?.value, () => uniforms?.uSangOrigin?.value);
  const uSangSize = syncVec2Uniform(uniforms?.uSangSize?.value, () => uniforms?.uSangSize?.value);
  const uSouthOrigin = syncVec2Uniform(uniforms?.uSouthOrigin?.value, () => uniforms?.uSouthOrigin?.value);
  const uSouthSize = syncVec2Uniform(uniforms?.uSouthSize?.value, () => uniforms?.uSouthSize?.value);
  const uNorthOrigin = syncVec2Uniform(uniforms?.uNorthOrigin?.value, () => uniforms?.uNorthOrigin?.value);
  const uNorthSize = syncVec2Uniform(uniforms?.uNorthSize?.value, () => uniforms?.uNorthSize?.value);

  const tOrtho = toLiveTexNode(uniforms?.uOrtho?.value, () => uniforms?.uOrtho?.value);
  const tOrthoWide = toLiveTexNode(groundU?.uOrthoWide, () => groundU?.uOrthoWide?.value);
  const tOrthoSang = toLiveTexNode(uniforms?.uOrthoSanguinet?.value, () => uniforms?.uOrthoSanguinet?.value);
  const tOrthoSouth = toLiveTexNode(uniforms?.uOrthoSouth?.value, () => uniforms?.uOrthoSouth?.value);
  const tOrthoNorth = toLiveTexNode(uniforms?.uOrthoNorth?.value, () => uniforms?.uOrthoNorth?.value);

  const vLocalY = varying(positionLocal.y, 'vIgnLocalY');
  const vTopDist = varying(max(aGround.z.sub(positionLocal.y), 0.0), 'vIgnTopDist');
  const vRoofRelY = varying(max(positionLocal.y.sub(aGround.z), 0.0), 'vIgnRoofRelY');
  const vObjN = varying(normalLocal, 'vIgnObjN');
  const vWall = varying(aWall, 'vIgnWall');
  const vFac = aFac ? varying(aFac, 'vIgnFac') : null;
  const vRof = aRof ? varying(aRof, 'vIgnRof') : null;

  mat.positionNode = Fn(() => {
    const landScale = float(1.0).add(uExag.sub(1.0).mul(0.04));
    const bldgScale = float(1.0).add(uExag.sub(1.0).mul(0.012));
    const yGround = mix(uGroundY, aGround.x.mul(landScale), aGround.y);
    return vec3(positionLocal.x, yGround.add(positionLocal.y.mul(bldgScale)), positionLocal.z);
  })();

  // Échantillonnage orthophoto en flux uniforme (level explicite compatible WGSL strict sans dérivées dans branches)
  const photoAtP = (p, lodLevel) => {
    const wg = p.sub(uWideOrigin).div(max(uWideSize, vec2(1.0)));
    const c = tOrthoWide.sample(clamp(wg, 0.001, 0.999)).level(lodLevel).rgb.toVar();

    const g = p.sub(uOrigin).div(max(uSize, vec2(1.0)));
    const inI = step(0.0, g.x).mul(step(g.x, 1.0)).mul(step(0.0, g.y)).mul(step(g.y, 1.0)).mul(uHasOrtho);
    const cI = tOrtho.sample(clamp(g, 0.001, 0.999)).level(lodLevel).rgb;
    c.assign(mix(c, cI, inI));

    const sg = p.sub(uSangOrigin).div(max(uSangSize, vec2(1.0)));
    const inS = step(0.0, sg.x).mul(step(sg.x, 1.0)).mul(step(0.0, sg.y)).mul(step(sg.y, 1.0)).mul(uHasSang);
    const cS = tOrthoSang.sample(clamp(sg, 0.001, 0.999)).level(lodLevel).rgb;
    c.assign(mix(c, cS, inS));

    const sog = p.sub(uSouthOrigin).div(max(uSouthSize, vec2(1.0)));
    const inSo = step(0.0, sog.x).mul(step(sog.x, 1.0)).mul(step(0.0, sog.y)).mul(step(sog.y, 1.0)).mul(uHasSouth);
    const cSo = tOrthoSouth.sample(clamp(sog, 0.001, 0.999)).level(lodLevel).rgb;
    c.assign(mix(c, cSo, inSo));

    const nog = p.sub(uNorthOrigin).div(max(uNorthSize, vec2(1.0)));
    const inN = step(0.0, nog.x).mul(step(nog.x, 1.0)).mul(step(0.0, nog.y)).mul(step(nog.y, 1.0)).mul(uHasNorth);
    const cN = tOrthoNorth.sample(clamp(nog, 0.001, 0.999)).level(lodLevel).rgb;
    c.assign(mix(c, cN, inN));

    return c;
  };

  // Évalue unitaire [diffuseR, diffuseG, diffuseB, glassMask] ou sépare diffuse / roughness / emit via helpers dédiés
  const evalBuildingSurface = Fn(() => {
    // Dérivées fwidth calculées en contrôle uniforme en tête de fragment (conformité WGSL)
    const fwTileU = fwidth(positionWorld.x.mul(3.55)).add(fwidth(positionWorld.z.mul(3.55)));
    const fwTileV = fwidth(positionWorld.x.mul(2.25)).add(fwidth(positionWorld.z.mul(2.25)));
    const fwSeam = fwidth(positionWorld.x.mul(0.18));
    const fwWallX = fwidth(vWall.x);
    const fwLocalY = fwidth(vLocalY);
    const fwGrain = max(fwidth(vWall.x.mul(6.5)), fwidth(vLocalY.mul(6.5)));
    const fwSlat = fwidth(vLocalY.mul(12.0));

    const isRoof = vWall.z.lessThan(-0.5);
    const nrm = normalize(vObjN);
    const sDir = normalize(uSunDir);
    const goldenGlow = float(1.0).sub(smoothstep(0.16, 0.38, sDir.y));

    const roofCol = srgbCol(0.60, 0.37, 0.26).toVar();
    const ignMossMask = float(0.0).toVar();
    const ignGlassMask = float(0.0).toVar();
    const emitAcc = vec3(0.0).toVar();

    // ---- TOITURES ----
    If(isRoof, () => {
      If(vWall.z.lessThan(-2.5), () => {
        const slate = srgbCol(0.30, 0.34, 0.39);
        const courseS = smoothstep(0.0, 0.3, fract(vLocalY.mul(7.0)));
        roofCol.assign(slate.mul(float(0.90).add(courseS.mul(0.14))));
      }).ElseIf(vWall.z.lessThan(-1.5), () => {
        const avg = photoAtP(vWall.xy, 4.0);
        const al = dot(avg, vec3(0.3, 0.5, 0.2));
        const bH1 = hash21(vWall.xy.mul(0.37).add(vec2(3.1, 7.7)));
        const bH2 = hash21(vWall.xy.mul(0.61).add(vec2(19.4, 5.2)));
        const bH3 = hash21(vWall.xy.mul(0.89).add(vec2(11.3, 23.9)));

        const freshTerra = srgbCol(0.62, 0.36, 0.24);
        const warmOchre = srgbCol(0.72, 0.50, 0.34);
        const deepSienna = srgbCol(0.49, 0.30, 0.21);
        const weathered = srgbCol(0.50, 0.42, 0.33);

        const bPalette = mix(freshTerra, warmOchre, smoothstep(0.18, 0.82, bH1)).toVar();
        bPalette.assign(mix(bPalette, deepSienna, smoothstep(0.55, 1.0, bH2).mul(0.58)));
        bPalette.assign(mix(bPalette, weathered, smoothstep(0.62, 1.0, bH3).mul(0.52)));

        const terraPhoto = mix(srgbCol(0.56, 0.34, 0.22), srgbCol(0.70, 0.47, 0.32), clamp(al.sub(0.08).mul(5.2), 0.0, 1.0));
        const warm = clamp(avg.r.sub(avg.b).mul(5.5), 0.0, 1.0);
        roofCol.assign(mix(bPalette, mix(weathered, terraPhoto, float(0.45).add(warm.mul(0.55))), 0.34));
        const macroTileVar = noise21(positionWorld.xz.mul(0.32).add(vWall.xy.mul(0.07)));
        roofCol.mulAssign(float(0.90).add(macroTileVar.mul(0.20)));

        const sXZ = vObjN.xz;
        const sLen = length(sXZ);
        const slopeDir = sLen.greaterThan(0.04).select(sXZ.div(max(sLen, 1e-4)), vec2(1.0, 0.0));
        const ridgeDir = vec2(slopeDir.y.negate(), slopeDir.x);
        const uTile = dot(positionWorld.xz, ridgeDir).mul(3.55);
        const vTile = dot(positionWorld.xz, slopeDir).mul(2.25);
        const aaCol = float(1.0).sub(smoothstep(0.24, 0.78, fwTileU));
        const aaRow = float(1.0).sub(smoothstep(0.24, 0.78, fwTileV));
        const tileId = floor(vec2(uTile, vTile));
        const tRnd1 = hash21(tileId.add(vWall.xy.mul(0.13)));
        const tRnd2 = hash21(tileId.mul(1.73).add(vec2(19.3, 7.1)));

        const tShade = mix(srgbCol(0.53, 0.27, 0.17), srgbCol(0.81, 0.50, 0.31), tRnd1).toVar();
        tShade.assign(mix(tShade, srgbCol(0.72, 0.54, 0.36), smoothstep(0.62, 1.0, tRnd2).mul(0.48)));
        tShade.assign(mix(tShade, srgbCol(0.42, 0.36, 0.27), smoothstep(0.84, 1.0, fract(tRnd1.add(tRnd2))).mul(float(0.25).add(bH3.mul(0.35)))));
        roofCol.assign(mix(roofCol, mix(roofCol, tShade, 0.62), max(aaCol, aaRow).mul(0.92)));

        const fu = fract(uTile);
        const fv = fract(vTile);
        const flute = float(0.84).add(sin(fu.mul(Math.PI)).mul(0.25));
        const lip = mix(0.74, 1.04, smoothstep(0.0, 0.18, fv)).mul(mix(1.0, 0.90, smoothstep(0.85, 1.0, fv)));
        roofCol.mulAssign(mix(1.0, flute, aaCol.mul(0.88)).mul(mix(1.0, lip, aaRow.mul(0.84))));

        const northBias = clamp(vObjN.z.negate().mul(0.55).add(0.45), 0.0, 1.0);
        const mossNoise = noise21(positionWorld.xz.mul(0.46).add(vWall.xy.mul(0.11))).mul(0.65).add(noise21(positionWorld.xz.mul(1.45)).mul(0.35));
        const eaveBand = float(1.0).sub(smoothstep(0.0, 1.35, vRoofRelY));
        const mossAmt = smoothstep(0.56, 0.84, mossNoise.add(eaveBand.mul(0.16))).mul(float(0.28).add(northBias.mul(0.72))).mul(smoothstep(0.32, 0.95, bH3));
        roofCol.assign(mix(roofCol, srgbCol(0.37, 0.39, 0.25), mossAmt.mul(0.48)));
        ignMossMask.assign(mossAmt);
        roofCol.assign(mix(roofCol, srgbCol(0.38, 0.30, 0.23), eaveBand.mul(0.20)));
      }).Else(() => {
        const avgT = photoAtP(vWall.xy, 5.0);
        const lumT = clamp(dot(avgT, vec3(0.33, 0.50, 0.17)), 0.18, 0.72);
        const terrace = mix(srgbCol(0.54, 0.53, 0.50), srgbCol(0.70, 0.68, 0.64), lumT.sub(0.18).div(0.54));
        const grain = float(0.95).add(hash21(floor(positionWorld.xz.mul(1.6))).mul(0.10));
        const seamGrid = float(1.0).sub(step(0.94, max(fract(positionWorld.x.mul(0.18)), fract(positionWorld.z.mul(0.18)))).mul(0.05).mul(float(1.0).sub(smoothstep(0.15, 0.5, fwSeam))));
        roofCol.assign(terrace.mul(grain).mul(seamGrid));
      });

      if (vRof) {
        If(vRof.w.greaterThan(0.5).and(vWall.z.greaterThan(-2.5)), () => {
          const rl = clamp(dot(roofCol, vec3(0.3, 0.5, 0.2)).div(0.19), 0.78, 1.22);
          roofCol.assign(mix(roofCol, srgbLin(vRof.rgb).mul(rl), 0.38));
        });
      }
    });

    // ---- FAÇADES LANDAISES ----
    const wallSun = clamp(dot(nrm, sDir), 0.0, 1.0);
    const baseAO = mix(0.58, 1.0, smoothstep(-0.05, 0.42, vLocalY)).mul(mix(0.86, 1.0, smoothstep(0.0, 1.55, vLocalY)));
    const eavesAO = mix(0.56, 1.0, smoothstep(0.0, 0.22, vTopDist)).mul(mix(0.84, 1.0, smoothstep(0.12, 0.68, vTopDist)));
    const edgeDist = min(vWall.x, max(vWall.y.sub(vWall.x), 0.0));
    const cornerAO = vWall.y.greaterThan(1.8).select(mix(0.91, 1.0, smoothstep(0.0, 0.40, edgeDist)), float(1.0));

    const bStyle = vWall.z.greaterThanEqual(0.0).select(floor(vWall.z.add(0.0001)), float(0.0));
    const bSeed = vWall.z.greaterThanEqual(0.0).select(fract(vWall.z), float(0.5));
    const pk = fract(bSeed.mul(7.31));
    const isCivicPlaster = bStyle.greaterThan(0.5).and(bStyle.lessThan(1.5));
    const plasterCivic = pk.lessThan(0.72).select(srgbCol(0.96, 0.95, 0.92), srgbCol(0.92, 0.87, 0.76));
    const plasterHome = pk.lessThan(0.48).select(
      srgbCol(0.96, 0.95, 0.91),
      pk.lessThan(0.82).select(srgbCol(0.94, 0.90, 0.83), srgbCol(0.91, 0.85, 0.74))
    );
    const plaster = isCivicPlaster.select(plasterCivic, plasterHome).toVar();
    if (vFac) {
      If(vFac.w.greaterThan(0.5), () => {
        plaster.assign(mix(plaster, srgbLin(vFac.rgb), 0.88));
      });
    }

    const pUv = vec2(vWall.x, vLocalY).add(vec2(bSeed.mul(37.1), bSeed.mul(19.7)));
    const pMacro = noise21(pUv.mul(0.72)).sub(0.5);
    const pFineAA = float(1.0).sub(smoothstep(0.16, 0.68, fwGrain));
    const pGrain = noise21(pUv.mul(6.5)).sub(0.5).mul(0.65).add(noise21(pUv.mul(15.0)).sub(0.5).mul(0.35));
    plaster.mulAssign(float(1.0).add(pMacro.mul(0.075)).add(pGrain.mul(0.11).mul(pFineAA)));
    const dampPlinth = float(1.0).sub(smoothstep(0.0, 0.65, vLocalY)).mul(0.14);
    plaster.assign(mix(plaster, plaster.mul(vec3(0.84, 0.82, 0.78)), dampPlinth));

    const shadeTint = mix(vec3(0.84, 0.88, 0.95), vec3(1.04, 1.02, 0.98), wallSun);
    const litScale = shadeTint.mul(baseAO).mul(eavesAO).mul(cornerAO);
    const wallCol = plaster.mul(litScale).toVar();

    const aa = float(1.0).sub(smoothstep(0.95, 2.25, max(fwWallX, fwLocalY)));
    const hTotal = vLocalY.add(vTopDist);
    const uCoord = vWall.x;
    const L = vWall.y;

    If(isRoof.not().and(vWall.z.greaterThanEqual(0.0)).and(aa.greaterThan(0.01)).and(L.greaterThanEqual(2.0)).and(hTotal.greaterThanEqual(2.1)).and(vLocalY.greaterThanEqual(0.0)), () => {
      const glassDeep = srgbCol(0.08, 0.13, 0.18);
      const glassSky = srgbCol(0.24, 0.34, 0.44);
      const darkRecess = srgbCol(0.16, 0.15, 0.14).mul(litScale);
      const slatAA = float(1.0).sub(smoothstep(0.18, 0.65, fwSlat));
      const facCol = wallCol.toVar();
      const fGlass = float(0.0).toVar();
      const fEmit = vec3(0.0).toVar();

      If(bStyle.greaterThan(3.5), () => {
        // Style 4 : Église Saint-Sauveur
        const stone = srgbCol(0.89, 0.82, 0.68).mul(litScale).toVar();
        const jointY = step(0.92, fract(vLocalY.mul(2.2)));
        const jointX = step(0.94, fract(uCoord.mul(1.1).add(floor(vLocalY.mul(2.2)).mul(0.5))));
        stone.mulAssign(float(1.0).sub(max(jointX, jointY).mul(0.06)));
        If(hTotal.greaterThan(12.0).and(vLocalY.greaterThan(10.6)).and(vLocalY.lessThan(14.3)).and(L.lessThan(8.5)), () => {
          const cuT = uCoord.sub(L.mul(0.5));
          const pair = abs(abs(cuT).sub(0.85));
          const archY = float(13.4).sub(clamp(float(1.0).sub(pair.div(0.52).mul(pair.div(0.52))), 0.0, 1.0).mul(0.55));
          const inLouv = step(pair, 0.52).mul(step(11.1, vLocalY)).mul(step(vLocalY, archY));
          const slats = float(0.72).add(step(0.5, fract(vLocalY.mul(7.0))).mul(0.28));
          stone.assign(mix(stone, srgbCol(0.26, 0.24, 0.22).mul(litScale).mul(slats), inLouv));
        }).ElseIf(L.greaterThanEqual(4.5).and(vLocalY.greaterThan(1.6)).and(vLocalY.lessThan(hTotal.sub(1.1))), () => {
          const nBay = max(1.0, floor(L.div(4.8).add(0.3)));
          const pitch = L.div(nBay);
          const cu = uCoord.sub(floor(uCoord.div(pitch)).add(0.5).mul(pitch));
          const hw = float(0.48);
          const rTop = min(hTotal.sub(1.5), 5.4);
          const inRect = step(abs(cu), hw).mul(step(2.0, vLocalY)).mul(step(vLocalY, rTop.sub(hw)));
          const inArch = step(length(vec2(cu, max(0.0, vLocalY.sub(rTop.sub(hw))))), hw).mul(step(rTop.sub(hw), vLocalY));
          const win = clamp(inRect.add(inArch), 0.0, 1.0);
          const surround = clamp(step(abs(cu), hw.add(0.16)).mul(step(1.88, vLocalY)).mul(step(vLocalY, rTop.add(0.14))).sub(win), 0.0, 1.0);
          stone.assign(mix(stone, srgbCol(0.94, 0.89, 0.78).mul(litScale), surround.mul(0.7)));
          stone.assign(mix(stone, srgbCol(0.18, 0.21, 0.26).mul(litScale), win));
          fGlass.assign(win.mul(0.75));
          fEmit.assign(vec3(1.0, 0.64, 0.26).mul(win).mul(goldenGlow).mul(0.24));
        });
        facCol.assign(stone);
      }).ElseIf(bStyle.greaterThan(2.5), () => {
        // Style 3 : Halle commerciale
        const clad = srgbCol(0.86, 0.85, 0.82).mul(litScale).toVar();
        clad.mulAssign(float(1.0).sub(step(0.93, fract(vLocalY.mul(1.1))).mul(0.05)));
        clad.assign(mix(clad, srgbCol(0.36, 0.40, 0.44).mul(litScale), step(hTotal.sub(0.85), vLocalY).mul(0.75)));
        If(L.greaterThanEqual(14.0).and(vLocalY.lessThan(3.4)), () => {
          const band = step(0.25, uCoord.div(L)).mul(step(uCoord.div(L), 0.75)).mul(step(0.1, vLocalY)).mul(step(vLocalY, 3.1));
          const mullion = step(0.92, fract(uCoord.mul(0.45)));
          const paneB = band.mul(float(1.0).sub(mullion));
          const gBand = mix(glassDeep, glassSky, clamp(vLocalY.div(3.1), 0.0, 1.0)).mul(mix(vec3(1.0), litScale, 0.42));
          clad.assign(mix(clad, mix(gBand, clad, mullion.mul(0.65)), band.mul(0.88)));
          fGlass.assign(paneB.mul(0.85));
          fEmit.assign(vec3(1.0, 0.78, 0.48).mul(paneB).mul(goldenGlow).mul(0.22));
        });
        facCol.assign(clad);
      }).ElseIf(bStyle.greaterThan(1.5), () => {
        // Style 2 : Résidence néo-landaise (arcades RDC + colombages étages)
        const whiteBase = srgbCol(0.95, 0.94, 0.90).mul(litScale);
        const groundH = float(3.05);
        If(vLocalY.lessThan(groundH), () => {
          const c0 = whiteBase.toVar();
          const cornice = step(groundH.sub(0.18), vLocalY);
          const corniceShadow = step(groundH.sub(0.34), vLocalY).mul(float(1.0).sub(cornice));
          c0.mulAssign(float(1.0).sub(corniceShadow.mul(0.14)));
          c0.assign(mix(c0, whiteBase.mul(1.05), cornice));
          If(L.greaterThanEqual(6.8), () => {
            const usable0 = L.sub(1.2);
            const nArch = max(1.0, floor(usable0.div(3.85).add(0.35)));
            const pitch0 = usable0.div(nArch);
            const lu0 = uCoord.sub(0.6);
            If(lu0.greaterThan(0.0).and(lu0.lessThan(usable0)), () => {
              const bi0 = floor(lu0.div(pitch0));
              const cu0 = lu0.sub(bi0.add(0.5).mul(pitch0));
              const archW = min(1.32, pitch0.mul(0.36));
              const springY = float(1.65);
              const inBody = step(abs(cu0), archW).mul(step(vLocalY, springY));
              const dyA = max(0.0, vLocalY.sub(springY));
              const inCrown = step(length(vec2(cu0.div(archW), dyA.div(0.92))), 1.0).mul(step(springY, vLocalY));
              const openA = clamp(inBody.add(inCrown), 0.0, 1.0);
              const archivolt = clamp(step(length(vec2(cu0.div(archW.add(0.16)), dyA.div(1.08))), 1.0).mul(step(springY.sub(0.05), vLocalY)).sub(openA), 0.0, 1.0);
              const vitrine = step(abs(cu0), archW.mul(0.76)).mul(step(0.15, vLocalY)).mul(step(vLocalY, 2.22));
              const vLit = step(0.45, hash21(vec2(bi0.mul(2.13), bSeed.mul(89.7)))).mul(goldenGlow);
              const vitCol = mix(glassDeep, glassSky, clamp(vLocalY.sub(0.15).div(2.07), 0.0, 1.0)).mul(mix(vec3(1.0), litScale, 0.42)).toVar();
              const shopWarm = vec3(1.0, 0.68, 0.30);
              vitCol.assign(mix(vitCol, shopWarm.mul(0.42), vLit.mul(0.55)));
              const galleryCol = mix(darkRecess.mul(1.08), vitCol, vitrine.mul(0.80));
              c0.assign(mix(c0, whiteBase.mul(1.04), archivolt.mul(0.6)));
              c0.assign(mix(c0, galleryCol, openA.mul(0.90)));
              fGlass.assign(openA.mul(vitrine).mul(0.72));
              fEmit.assign(shopWarm.mul(openA).mul(vitrine).mul(vLit).mul(0.38));
            });
          });
          facCol.assign(c0);
        }).Else(() => {
          const storey = float(2.75);
          const uy = vLocalY.sub(groundH);
          const fi = floor(uy.div(storey));
          const maxFl = max(1.0, floor(hTotal.sub(groundH).add(0.45).div(storey)));
          If(fi.lessThan(maxFl), () => {
            const vy = uy.sub(fi.mul(storey));
            const blueTimber = fract(bSeed.mul(19.31)).lessThan(0.68);
            const timber = blueTimber.select(srgbCol(0.36, 0.46, 0.57), srgbCol(0.45, 0.31, 0.21)).mul(litScale);
            const creamFill = srgbCol(0.94, 0.91, 0.85).mul(litScale);
            const brickFill = srgbCol(0.80, 0.53, 0.38).mul(litScale);
            const usable = max(1.0, L.sub(0.8));
            const nBay = max(1.0, floor(usable.div(3.65).add(0.35)));
            const pitch = usable.div(nBay);
            const lu = clamp(uCoord.sub(0.4), 0.0, usable);
            const bi = floor(min(lu.div(pitch), nBay.sub(0.001)));
            const cu = lu.sub(bi.add(0.5).mul(pitch));

            const brickBay = step(0.64, fract(bSeed.mul(11.7).add(bi.mul(0.37)).add(fi.mul(0.23))));
            const panel = mix(creamFill, brickFill, brickBay.mul(0.46));

            const isLoggia = L.greaterThanEqual(12.5).and(nBay.greaterThanEqual(4.0)).and(mod(bi.add(floor(bSeed.mul(5.0))), 4.0).lessThan(0.5));
            If(isLoggia, () => {
              const inOpen = step(abs(cu), pitch.mul(0.42)).mul(step(0.12, vy)).mul(step(vy, storey.sub(0.18)));
              const rail = step(vy, 0.98).mul(step(0.14, vy));
              const bars = step(0.55, fract(cu.mul(5.5)));
              const logCol = mix(darkRecess.mul(1.05), timber.mul(0.88), rail.mul(float(0.45).add(bars.mul(0.45))));
              const post = step(pitch.mul(0.42), abs(cu)).add(step(vy, 0.12)).add(step(storey.sub(0.18), vy));
              facCol.assign(mix(logCol, timber, clamp(post, 0.0, 1.0).mul(float(1.0).sub(inOpen))));
            }).Else(() => {
              const hBeam = step(vy, 0.09).add(step(storey.sub(0.09), vy)).add(step(abs(vy.sub(0.86)), 0.045));
              const vPost = step(pitch.mul(0.5).sub(0.065), abs(cu)).add(step(abs(abs(cu).sub(0.62)), 0.045));
              const sideX = abs(cu).sub(0.66);
              const sideW = max(0.35, pitch.mul(0.5).sub(0.72));
              const nxP = sideX.div(sideW);
              const nyP = vy.sub(0.90).div(max(0.4, storey.sub(1.02)));
              const stAndrew = step(0.0, nxP).mul(step(nxP, 1.0)).mul(step(0.0, nyP)).mul(step(nyP, 1.0))
                .mul(step(abs(nxP.sub(nyP)), 0.085).add(step(abs(nxP.sub(float(1.0).sub(nyP))), 0.085)));
              const frameMask = clamp(hBeam.add(vPost).add(stAndrew.mul(0.85)), 0.0, 1.0);
              const c = mix(panel, timber, frameMask.mul(0.92)).toVar();

              const hw = float(0.50);
              const sillY = float(0.88);
              const topY = float(2.16);
              const inY = step(sillY, vy).mul(step(vy, topY));
              const inWin = step(abs(cu), hw).mul(inY);
              const shut = float(1.0).sub(step(abs(cu), hw)).mul(step(abs(cu), hw.add(0.40))).mul(inY);
              const shutShadow = float(1.0).sub(step(abs(cu), hw.add(0.40))).mul(step(abs(cu), hw.add(0.47))).mul(inY);
              const louver = mix(1.0, float(0.86).add(sin(vy.mul(42.0)).mul(0.16)), slatAA);
              const winV = clamp(vy.sub(sillY).div(topY.sub(sillY)), 0.0, 1.0);
              const wFrame = inWin.mul(float(1.0).sub(step(abs(cu), hw.sub(0.065)).mul(step(sillY.add(0.065), vy)).mul(step(vy, topY.sub(0.065)))));
              const muntin = inWin.mul(clamp(step(abs(cu), 0.028).add(step(abs(winV.sub(0.56)), 0.032)), 0.0, 1.0));
              const sillBar = step(abs(cu), hw.add(0.08)).mul(step(sillY.sub(0.08), vy)).mul(step(vy, sillY));
              const sillDrop = step(abs(cu), hw.add(0.07)).mul(step(sillY.sub(0.16), vy)).mul(step(vy, sillY.sub(0.08)));

              const wRnd2 = hash21(vec2(bi.mul(1.91).add(fi.mul(13.7)), bSeed.mul(97.3)));
              const isLit2 = step(0.54, wRnd2).mul(goldenGlow);
              const warmCol2 = mix(vec3(1.0, 0.56, 0.20), vec3(1.0, 0.72, 0.34), fract(wRnd2.mul(7.13)));
              const lampGrad2 = smoothstep(0.0, 0.32, winV).mul(float(1.0).sub(smoothstep(0.65, 1.0, winV).mul(0.42)));
              const paneCol2 = mix(glassDeep, glassSky, winV).mul(mix(vec3(1.0), litScale, 0.42))
                .mul(mix(0.76, 1.0, smoothstep(0.0, 0.18, float(1.0).sub(winV))));
              const paneLit2 = mix(paneCol2, warmCol2.mul(0.42), isLit2.mul(0.62));

              c.mulAssign(float(1.0).sub(shutShadow.mul(0.18)).sub(sillDrop.mul(0.16)));
              c.assign(mix(c, creamFill.mul(1.06), sillBar.mul(0.90)));
              c.assign(mix(c, timber.mul(0.96).mul(louver), shut.mul(0.90)));
              c.assign(mix(c, paneLit2, inWin));
              c.assign(mix(c, creamFill.mul(1.04), clamp(wFrame.add(muntin.mul(0.88)), 0.0, 1.0)));

              const glassMask2 = inWin.mul(float(1.0).sub(clamp(wFrame.add(muntin), 0.0, 1.0)));
              fGlass.assign(glassMask2);
              fEmit.assign(warmCol2.mul(isLit2).mul(float(0.26).add(lampGrad2.mul(0.38))).mul(glassMask2));
              facCol.assign(c);
            });
          });
        });
      }).Else(() => {
        // Styles 0 & 1 : Maison landaise / édifice civique
        const isCivic = bStyle.greaterThan(0.5);
        const storey = isCivic.select(float(3.05), float(2.85));
        const floors = max(1.0, floor(hTotal.add(0.35).div(storey)));
        const fi = floor(vLocalY.div(storey));
        const usable = L.sub(1.4);
        const lu = uCoord.sub(0.7);
        If(fi.lessThan(floors).and(usable.greaterThanEqual(0.8)).and(lu.greaterThanEqual(0.0)).and(lu.lessThanEqual(usable)), () => {
          const vy = vLocalY.sub(fi.mul(storey));
          const spacing = isCivic.select(float(3.55), float(4.6));
          const nWin = max(1.0, floor(usable.div(spacing).add(0.25)));
          const pitch = usable.div(nWin);
          const wi = floor(lu.div(pitch));
          const cu = lu.sub(wi.add(0.5).mul(pitch));

          const doorWall = L.greaterThanEqual(5.0).and(fract(bSeed.mul(31.0).add(floor(L).mul(0.618))).lessThan(0.55));
          const isDoor = doorWall.and(fi.lessThan(0.5)).and(abs(wi.sub(floor(mod(bSeed.mul(7.0), nWin)))).lessThan(0.5)).select(float(1.0), float(0.0));
          const hw = mix(isCivic.select(float(0.54), float(0.50)), float(0.50), isDoor);
          const sillY = mix(fi.lessThan(0.5).select(float(0.92), float(0.84)), float(0.0), isDoor);
          const topY = mix(sillY.add(isCivic.select(float(1.42), float(1.25))), float(2.18), isDoor);
          const inY = step(sillY, vy).mul(step(vy, topY));
          const inWin = step(abs(cu), hw).mul(inY);
          const shutter = float(1.0).sub(step(abs(cu), hw)).mul(step(abs(cu), hw.add(0.46))).mul(inY).mul(float(1.0).sub(isDoor));
          const shutShadow = float(1.0).sub(step(abs(cu), hw.add(0.46))).mul(step(abs(cu), hw.add(0.54))).mul(inY).mul(float(1.0).sub(isDoor));
          const shutBorder = shutter.mul(float(1.0).sub(step(hw.add(0.05), abs(cu)).mul(step(abs(cu), hw.add(0.41))).mul(step(sillY.add(0.06), vy)).mul(step(vy, topY.sub(0.06)))));
          const louver = mix(1.0, float(0.84).add(sin(vy.mul(42.0)).mul(0.18)), slatAA.mul(float(1.0).sub(shutBorder)));
          const winV = clamp(vy.sub(sillY).div(max(topY.sub(sillY), 0.1)), 0.0, 1.0);
          const frame = inWin.mul(float(1.0).sub(step(abs(cu), hw.sub(0.07)).mul(step(sillY.add(0.07), vy)).mul(step(vy, topY.sub(0.07)))));
          const civicBar = isCivic.select(step(abs(winV.sub(0.27)), 0.028), float(0.0));
          const muntin = inWin.mul(float(1.0).sub(isDoor)).mul(clamp(step(abs(cu), 0.028).add(step(abs(winV.sub(0.55)), 0.032)).add(civicBar), 0.0, 1.0));
          const sillBar = float(1.0).sub(isDoor).mul(step(abs(cu), hw.add(0.08))).mul(step(sillY.sub(0.08), vy)).mul(step(vy, sillY));
          const sillDrop = float(1.0).sub(isDoor).mul(step(abs(cu), hw.add(0.07))).mul(step(sillY.sub(0.16), vy)).mul(step(vy, sillY.sub(0.08)));

          const door = srgbCol(0.40, 0.27, 0.18).mul(litScale)
            .mul(float(0.94).add(step(0.16, abs(cu)).mul(step(abs(cu), 0.36)).mul(step(0.20, winV)).mul(step(winV, 0.86)).mul(0.08)));
          const sk = fract(bSeed.mul(13.37));
          const shutCivic = sk.lessThan(0.72).select(srgbCol(0.58, 0.23, 0.19), srgbCol(0.36, 0.46, 0.55));
          const shutHome = sk.lessThan(0.34).select(srgbCol(0.55, 0.24, 0.20),
            sk.lessThan(0.60).select(srgbCol(0.30, 0.43, 0.32),
              sk.lessThan(0.80).select(srgbCol(0.42, 0.50, 0.58),
                sk.lessThan(0.92).select(srgbCol(0.47, 0.35, 0.24), srgbCol(0.91, 0.89, 0.85)))));
          const shutCol = isCivic.select(shutCivic, shutHome);

          const wRnd = hash21(vec2(wi.mul(1.43).add(fi.mul(17.1)), bSeed.mul(113.7)));
          const isLit = step(0.56, wRnd).mul(goldenGlow).mul(float(1.0).sub(isDoor));
          const warmCol = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.72, 0.34), fract(wRnd.mul(9.31)));
          const lampGrad = smoothstep(0.0, 0.34, winV).mul(float(1.0).sub(smoothstep(0.66, 1.0, winV).mul(0.44))).mul(float(1.0).sub(abs(cu).div(max(hw, 0.1)).mul(0.30)));
          const paneCol = mix(glassDeep, glassSky, winV).mul(mix(vec3(1.0), litScale, 0.42)).mul(mix(0.75, 1.0, smoothstep(0.0, 0.18, float(1.0).sub(winV))));
          const paneLit = mix(paneCol, warmCol.mul(0.44), isLit.mul(0.64));

          const c = wallCol.toVar();
          c.mulAssign(float(1.0).sub(shutShadow.mul(0.18)).sub(sillDrop.mul(0.16)));
          c.assign(mix(c, wallCol.mul(1.07), sillBar.mul(0.92)));
          c.assign(mix(c, shutCol.mul(litScale).mul(louver).mul(mix(1.0, 0.92, shutBorder)), shutter));
          c.assign(mix(c, mix(paneLit, door, isDoor), inWin));
          c.assign(mix(c, wallCol.mul(1.06), clamp(frame.add(muntin.mul(0.88)), 0.0, 1.0)));

          const glassMask = inWin.mul(float(1.0).sub(isDoor)).mul(float(1.0).sub(clamp(frame.add(muntin), 0.0, 1.0)));
          fGlass.assign(glassMask);
          fEmit.assign(warmCol.mul(isLit).mul(float(0.28).add(lampGrad.mul(0.40))).mul(glassMask));
          facCol.assign(c);
        });
      });

      wallCol.assign(mix(wallCol, facCol, aa));
      ignGlassMask.assign(fGlass.mul(aa));
      emitAcc.assign(fEmit.mul(aa).mul(uBldgGain));
    });

    const rgbOut = isRoof.select(roofCol, wallCol).mul(uBldgGain);
    const roughOut = clamp(mix(0.84, 0.14, ignGlassMask).add(ignMossMask.mul(0.12)), 0.08, 0.98);
    // Retourne vec4(rgb, rough) + écrit emitAcc via un second node ? Mieux : pack ou node dédié.
    return vec4(rgbOut, roughOut);
  });

  // Lueur fenêtres : évaluation légère dédiée (0 coûteuse en plein jour quand uSunDir.y > 0.38)
  const bldgColorRough = evalBuildingSurface();
  mat.colorNode = bldgColorRough.rgb;
  mat.roughnessNode = bldgColorRough.a;
  mat.emissiveNode = Fn(() => {
    const sDir = normalize(uSunDir);
    const goldenGlow = float(1.0).sub(smoothstep(0.16, 0.38, sDir.y));
    const emit = vec3(0.0).toVar();
    const fwWallX = fwidth(vWall.x);
    const fwLocalY = fwidth(vLocalY);
    const aa = float(1.0).sub(smoothstep(0.95, 2.25, max(fwWallX, fwLocalY)));

    If(goldenGlow.greaterThan(0.005).and(vWall.z.greaterThanEqual(0.0)).and(aa.greaterThan(0.01)).and(vWall.y.greaterThanEqual(2.0)).and(vLocalY.greaterThanEqual(0.0)), () => {
      const uCoord = vWall.x;
      const L = vWall.y;
      const hTotal = vLocalY.add(vTopDist);
      const bStyle = floor(vWall.z.add(0.0001));
      const bSeed = fract(vWall.z);

      If(bStyle.lessThan(1.5), () => {
        const isCivic = bStyle.greaterThan(0.5);
        const storey = isCivic.select(float(3.05), float(2.85));
        const floors = max(1.0, floor(hTotal.add(0.35).div(storey)));
        const fi = floor(vLocalY.div(storey));
        const usable = L.sub(1.4);
        const lu = uCoord.sub(0.7);
        If(fi.lessThan(floors).and(usable.greaterThanEqual(0.8)).and(lu.greaterThanEqual(0.0)).and(lu.lessThanEqual(usable)), () => {
          const vy = vLocalY.sub(fi.mul(storey));
          const spacing = isCivic.select(float(3.55), float(4.6));
          const nWin = max(1.0, floor(usable.div(spacing).add(0.25)));
          const pitch = usable.div(nWin);
          const wi = floor(lu.div(pitch));
          const cu = lu.sub(wi.add(0.5).mul(pitch));
          const doorWall = L.greaterThanEqual(5.0).and(fract(bSeed.mul(31.0).add(floor(L).mul(0.618))).lessThan(0.55));
          const isDoor = doorWall.and(fi.lessThan(0.5)).and(abs(wi.sub(floor(mod(bSeed.mul(7.0), nWin)))).lessThan(0.5)).select(float(1.0), float(0.0));
          const hw = mix(isCivic.select(float(0.54), float(0.50)), float(0.50), isDoor);
          const sillY = mix(fi.lessThan(0.5).select(float(0.92), float(0.84)), float(0.0), isDoor);
          const topY = mix(sillY.add(isCivic.select(float(1.42), float(1.25))), float(2.18), isDoor);
          const inWin = step(abs(cu), hw).mul(step(sillY, vy)).mul(step(vy, topY)).mul(float(1.0).sub(isDoor));
          const winV = clamp(vy.sub(sillY).div(max(topY.sub(sillY), 0.1)), 0.0, 1.0);
          const wRnd = hash21(vec2(wi.mul(1.43).add(fi.mul(17.1)), bSeed.mul(113.7)));
          const isLit = step(0.56, wRnd).mul(goldenGlow);
          const warmCol = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.72, 0.34), fract(wRnd.mul(9.31)));
          const lampGrad = smoothstep(0.0, 0.34, winV).mul(float(1.0).sub(smoothstep(0.66, 1.0, winV).mul(0.44)));
          emit.assign(warmCol.mul(isLit).mul(float(0.28).add(lampGrad.mul(0.40))).mul(inWin).mul(0.75).mul(aa).mul(uBldgGain));
        });
      }).ElseIf(bStyle.lessThan(2.5), () => {
        const groundH = float(3.05);
        If(vLocalY.greaterThanEqual(groundH), () => {
          const storey = float(2.75);
          const uy = vLocalY.sub(groundH);
          const fi = floor(uy.div(storey));
          const vy = uy.sub(fi.mul(storey));
          const usable = max(1.0, L.sub(0.8));
          const nBay = max(1.0, floor(usable.div(3.65).add(0.35)));
          const pitch = usable.div(nBay);
          const lu = clamp(uCoord.sub(0.4), 0.0, usable);
          const bi = floor(min(lu.div(pitch), nBay.sub(0.001)));
          const cu = lu.sub(bi.add(0.5).mul(pitch));
          const hw = float(0.50);
          const sillY = float(0.88);
          const topY = float(2.16);
          const inWin = step(abs(cu), hw).mul(step(sillY, vy)).mul(step(vy, topY));
          const winV = clamp(vy.sub(sillY).div(topY.sub(sillY)), 0.0, 1.0);
          const wRnd2 = hash21(vec2(bi.mul(1.91).add(fi.mul(13.7)), bSeed.mul(97.3)));
          const isLit2 = step(0.54, wRnd2).mul(goldenGlow);
          const warmCol2 = mix(vec3(1.0, 0.56, 0.20), vec3(1.0, 0.72, 0.34), fract(wRnd2.mul(7.13)));
          const lampGrad2 = smoothstep(0.0, 0.32, winV);
          emit.assign(warmCol2.mul(isLit2).mul(float(0.26).add(lampGrad2.mul(0.38))).mul(inWin).mul(0.75).mul(aa).mul(uBldgGain));
        });
      });
    });

    return emit;
  })();

  return { mat, depthMat: null };
}

// ---------- 2. Prairies & herbe animée au vent (InstancedMesh TSL sans dépasser 8 vertex buffers) ----------
export function createGrassNodeMaterialTSL({ uniformsShared, windAmp = 0.22, isFlower = false } = {}) {
  const mat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: isFlower ? 0.72 : 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const aBladeT = attribute('aBladeT', 'float');
  const uWindTime = syncScalarUniform(uniformsShared?.windTime?.value ?? 0, () => uniformsShared?.windTime?.value ?? 0);
  const uWindAmp = uniform(windAmp);
  const uSunDir = syncVec3Uniform(uniformsShared?.uSunDir?.value || new THREE.Vector3(0.4, 0.7, 0.5), () => uniformsShared?.uSunDir?.value);
  const uSunCol = syncColorUniform(uniformsShared?.uSunCol?.value || '#fff6e8', () => uniformsShared?.uSunCol?.value);
  const uInteractor = syncVec4Uniform(uniformsShared?.uInteractor?.value || new THREE.Vector4(1e8, 0, 1e8, 0), () => uniformsShared?.uInteractor?.value);
  const uFadeRange = syncVec2Uniform(uniformsShared?.uFadeRange?.value || new THREE.Vector2(95, 165), () => uniformsShared?.uFadeRange?.value);

  const vBladeT = varying(aBladeT, 'vGrassBladeT');
  const vGrassWp = varying(vec2(0.0), 'vGrassWpTSL');
  const vWindGust = varying(float(0.0), 'vGrassGustTSL');

  mat.positionNode = Fn(() => {
    // NodeMaterial applique instanceMatrix sur positionLocal AVANT positionNode
    const p = positionLocal.toVar();
    const wp = modelWorldMatrix.mul(vec4(p, 1.0)).xyz;
    const glWp = mod(wp.xz, 256.0);
    vGrassWp.assign(glWp);

    const camDist = length(cameraPosition.sub(wp));
    const distScale = float(1.0).sub(smoothstep(uFadeRange.x, uFadeRange.y, camDist));
    // Repli doux sous le sol au-delà de uFadeRange sans déplacer chaque brin vers l'origine globale
    p.y.subAssign(float(0.85).mul(float(1.0).sub(distScale)));

    const wDir = vec2(0.82, 0.57);
    const wave1 = sin(dot(glWp, wDir).mul(0.19).sub(uWindTime.mul(2.15)).add(sin(glWp.y.mul(0.09)).mul(1.4)));
    const wave2 = sin(dot(glWp, vec2(-0.55, 0.84)).mul(0.34).sub(uWindTime.mul(3.1)).add(1.7));
    const glGust = wave1.mul(0.65).add(wave2.mul(0.35));
    vWindGust.assign(glGust);

    const flutter = sin(uWindTime.mul(6.4).add(dot(glWp, vec2(1.7, 2.3)))).mul(0.14);
    const bend = aBladeT.mul(aBladeT).mul(distScale);
    const windDispXZ = wDir.mul(glGust.add(0.22).add(flutter).mul(uWindAmp).mul(bend));

    const dInt = wp.xz.sub(uInteractor.xz);
    const distI = length(dInt);
    const push = float(1.0).sub(smoothstep(0.4, uInteractor.w, distI)).mul(step(abs(wp.y.sub(uInteractor.y)), 3.0)).mul(distScale);
    const pushDir = dInt.div(max(distI, 1e-4));
    const worldDispXZ = windDispXZ.add(pushDir.mul(push.mul(0.42).mul(aBladeT)));

    p.x.addAssign(worldDispXZ.x);
    p.z.addAssign(worldDispXZ.y);
    p.y.subAssign(abs(glGust).mul(uWindAmp).mul(0.26).mul(bend));
    p.y.subAssign(max(positionGeometry.y, 0.0).mul(push).mul(0.50).mul(aBladeT));

    return p;
  })();

  if (!isFlower) {
    mat.colorNode = Fn(() => {
      const glMacroA = noiseMod289(vGrassWp.mul(0.055));
      const glMacroB = noiseMod289(vGrassWp.mul(0.16).add(7.4));
      const glTint = mix(vec3(0.84, 0.96, 0.80), vec3(1.14, 1.06, 0.82), glMacroA.mul(0.72).add(glMacroB.mul(0.28)));
      const gustGlow = smoothstep(0.15, 0.95, vWindGust).mul(vBladeT).mul(0.18);
      return glTint.mul(float(1.0).add(gustGlow));
    })();

    mat.emissiveNode = Fn(() => {
      const gViewDir = normalize(cameraPosition.sub(positionWorld));
      const sDir = normalize(uSunDir);
      const backLit = pow(max(dot(gViewDir, sDir.negate()), 0.0), 3.2);
      const rimUp = smoothstep(0.25, 1.0, vBladeT);
      return uSunCol.mul(backLit.mul(0.48).add(0.07)).mul(rimUp).mul(max(0.15, uSunDir.y.mul(1.4))).mul(0.32);
    })();
  }

  return mat;
}

// ---------- 3. Panneaux routiers atlas (aSignIdx) ----------
export function createRoadSignMaterialTSL(atlasTex) {
  const mat = new THREE.MeshStandardNodeMaterial({
    alphaTest: 0.45,
    roughness: 0.42,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
  const aSignIdx = attribute('aSignIdx', 'float');
  const tAtlas = texture(atlasTex);
  const shiftedUv = Fn(() => {
    const baseUv = uv();
    const xOff = step(0.24, baseUv.y).mul(aSignIdx).mul(0.3333333);
    return vec2(baseUv.x.add(xOff), baseUv.y);
  })();
  const sample = tAtlas.sample(shiftedUv);
  mat.colorNode = sample.rgb;
  mat.opacityNode = sample.a;
  return mat;
}

// ---------- 4. Toitures tuiles canal Poly Haven CC0 ----------
export function enhanceRoofMaterialTSL(stdMat) {
  const m = new THREE.MeshStandardNodeMaterial({
    color: stdMat.color ? stdMat.color.clone() : new THREE.Color('#f4eae0'),
    map: stdMat.map || null,
    normalMap: stdMat.normalMap || null,
    normalScale: stdMat.normalScale ? stdMat.normalScale.clone() : new THREE.Vector2(1.28, 1.28),
    roughnessMap: stdMat.roughnessMap || null,
    roughness: stdMat.roughness ?? 0.95,
    metalness: stdMat.metalness ?? 0.0,
    vertexColors: Boolean(stdMat.vertexColors),
    envMapIntensity: stdMat.envMapIntensity ?? 1.08,
    side: stdMat.side ?? THREE.FrontSide,
  });
  m.userData = { ...(stdMat.userData || {}) };

  const baseTint = uniform(m.color.clone());
  const tMap = m.map ? texture(m.map) : null;

  m.colorNode = Fn(() => {
    const houseVar = hash21(floor(positionWorld.xz.mul(0.062)));
    const weather = noise21(positionWorld.xz.mul(0.35)).mul(0.65).add(noise21(positionWorld.xz.mul(1.15)).mul(0.35));
    const shade = mix(0.86, 1.12, houseVar).mul(mix(0.88, 1.08, weather));
    const warmShift = mix(vec3(0.97, 0.94, 0.91), vec3(1.05, 1.00, 0.95), houseVar);
    const sloped = float(1.0).sub(smoothstep(0.95, 0.99, abs(normalWorld.y)));
    const patina = mix(vec3(1.0), warmShift.mul(shade), sloped.mul(0.78).add(0.22));
    const base = tMap ? baseTint.mul(tMap.rgb) : vec3(baseTint);
    return base.mul(patina);
  })();

  return m;
}

// ---------- 5. Vent & translucidité sur les houppiers de ville (cityLayers.js) ----------
export function addCityWindTSL(stdMat, uWindTimeRef, amp = 0.045) {
  const m = new THREE.MeshStandardNodeMaterial({
    color: stdMat.color ? stdMat.color.clone() : new THREE.Color('#ffffff'),
    map: stdMat.map || null,
    normalMap: stdMat.normalMap || null,
    roughnessMap: stdMat.roughnessMap || null,
    alphaMap: stdMat.alphaMap || null,
    alphaTest: stdMat.alphaTest ?? 0,
    transparent: Boolean(stdMat.transparent),
    depthWrite: stdMat.depthWrite ?? true,
    roughness: stdMat.roughness ?? 0.85,
    metalness: stdMat.metalness ?? 0.0,
    vertexColors: Boolean(stdMat.vertexColors),
    side: stdMat.side ?? THREE.FrontSide,
    envMapIntensity: stdMat.envMapIntensity ?? 1.0,
  });
  m.userData = { ...(stdMat.userData || {}) };

  const uTime = syncScalarUniform(uWindTimeRef?.value ?? 0, () => uWindTimeRef?.value ?? 0);
  const ampF = float(amp);

  m.positionNode = Fn(() => {
    const p = positionLocal.toVar();
    const hK = smoothstep(0.28, 1.0, clamp(positionGeometry.y, 0.0, 1.0));
    const phase = positionWorld.x.mul(0.037).add(positionWorld.z.mul(0.029)).add(positionGeometry.x.mul(0.8)).add(positionGeometry.z.mul(0.8));
    p.x.addAssign(sin(uTime.mul(1.45).add(phase)).mul(ampF).mul(hK));
    p.z.addAssign(cos(uTime.mul(1.12).add(phase.mul(1.3))).mul(ampF.mul(0.65)).mul(hK));
    return p;
  })();

  return m;
}

// ---------- 6. Sols PBR continus à tuilage anti-grille (textureQuality.js) ----------
export function createWorldPbrGroundMaterialTSL(stdMat, {
  tileMeters = 14,
  macroTintA = [0.92, 0.96, 0.86],
  macroTintB = [1.08, 1.04, 0.94],
} = {}) {
  const m = new THREE.MeshStandardNodeMaterial({
    name: stdMat.name,
    color: stdMat.color ? stdMat.color.clone() : new THREE.Color('#ffffff'),
    map: stdMat.map || null,
    normalMap: stdMat.normalMap || null,
    normalScale: stdMat.normalScale ? stdMat.normalScale.clone() : new THREE.Vector2(0.5, 0.5),
    roughnessMap: stdMat.roughnessMap || null,
    roughness: stdMat.roughness ?? 0.95,
    metalness: stdMat.metalness ?? 0,
    vertexColors: false,
    envMapIntensity: stdMat.envMapIntensity ?? 0.85,
    polygonOffset: Boolean(stdMat.polygonOffset),
    polygonOffsetFactor: stdMat.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: stdMat.polygonOffsetUnits ?? 0,
  });
  m.userData = { ...(stdMat.userData || {}) };

  const baseTint = uniform(m.color.clone());
  const tileM = float(Math.max(1.0, tileMeters));
  const mTintA = uniform(new THREE.Vector3(macroTintA[0], macroTintA[1], macroTintA[2]));
  const mTintB = uniform(new THREE.Vector3(macroTintB[0], macroTintB[1], macroTintB[2]));
  const tAlb = m.map ? texture(m.map) : null;

  if (tAlb) {
    m.colorNode = Fn(() => {
      const pW = positionWorld.xz;
      const uvA = pW.div(tileM);
      const uvB = vec2(pW.x.mul(0.8).sub(pW.y.mul(0.6)), pW.x.mul(0.6).add(pW.y.mul(0.8))).div(tileM.mul(2.65)).add(vec2(0.37, 0.19));
      const blendW = float(0.5).add(float(0.35).mul(sin(pW.x.mul(0.095).add(pW.y.mul(0.068))).mul(cos(pW.y.mul(0.082).sub(pW.x.mul(0.044))))));
      const colW = mix(tAlb.sample(uvA).rgb, tAlb.sample(uvB).rgb, clamp(blendW, 0.15, 0.85));
      const macro = float(0.5).add(float(0.5).mul(float(0.62).mul(sin(pW.x.mul(0.042).add(sin(pW.y.mul(0.029)).mul(1.4)))).add(float(0.38).mul(cos(pW.y.mul(0.051).sub(pW.x.mul(0.024)))))));
      return vec3(baseTint).mul(colW).mul(mix(mTintA, mTintB, smoothstep(0.18, 0.82, macro)));
    })();
  }

  return m;
}

export function createBeaurivageGroundMaterialTSL(stdMat, { sandAlb } = {}) {
  const m = new THREE.MeshStandardNodeMaterial({
    name: stdMat.name,
    color: stdMat.color ? stdMat.color.clone() : new THREE.Color('#ffffff'),
    map: stdMat.map || null,
    normalMap: stdMat.normalMap || null,
    normalScale: stdMat.normalScale ? stdMat.normalScale.clone() : new THREE.Vector2(0.55, 0.55),
    roughnessMap: stdMat.roughnessMap || null,
    roughness: stdMat.roughness ?? 0.94,
    metalness: 0,
    alphaTest: 0.5,
    vertexColors: false,
    envMapIntensity: stdMat.envMapIntensity ?? 0.85,
    polygonOffset: Boolean(stdMat.polygonOffset),
    polygonOffsetFactor: stdMat.polygonOffsetFactor ?? -1,
    polygonOffsetUnits: stdMat.polygonOffsetUnits ?? -1,
  });
  m.userData = { ...(stdMat.userData || {}) };

  const tGrass = texture(stdMat.map);

  // Détourage exact sur les 3 faces obliques du musoir en L et le mur courbe en palplanches du quai sud
  m.opacityNode = Fn(() => {
    const pW = positionWorld.xz;
    const dRel = pW.sub(vec2(4940.0, -786.0));
    const tDk = dot(dRel, vec2(0.75156, 0.65967));
    const sDk = dot(dRel, vec2(-0.65967, 0.75156));
    const tBackHead = float(-0.12).add(sDk.add(0.17).mul(0.339));
    const tFrontHead = float(-8.76).sub(sDk.add(0.17).mul(0.169));
    const sOuterHead = float(-5.56).add(float(-1.95).sub(tDk).mul(0.168));
    const inHarborSide = sDk.lessThan(-0.17).and(sDk.greaterThan(-14.0)).and(tDk.greaterThan(-13.5)).and(tDk.lessThan(47.0));
    const outsideMusoirL = tDk.greaterThan(tBackHead).or(tDk.lessThan(tFrontHead)).or(sDk.lessThan(sOuterHead));
    const clipFrontStem = sDk.greaterThanEqual(-0.17).and(sDk.lessThan(4.2)).and(tDk.lessThan(-9.22)).and(tDk.greaterThan(-13.5));
    const eastQuayLim = float(5007.4).sub(max(float(0.0), pW.y.add(738.0)).mul(0.28));
    const clipEastQuay = pW.x.greaterThan(eastQuayLim);
    return inHarborSide.and(outsideMusoirL).or(clipFrontStem).or(clipEastQuay).select(float(0.0), float(1.0));
  })();

  m.colorNode = Fn(() => {
    const pW = positionWorld.xz;
    const rotP = vec2(pW.x.mul(0.8).sub(pW.y.mul(0.6)), pW.x.mul(0.6).add(pW.y.mul(0.8)));
    const blendW = float(0.5).add(float(0.35).mul(sin(pW.x.mul(0.095).add(pW.y.mul(0.068))).mul(cos(pW.y.mul(0.082).sub(pW.x.mul(0.044))))));
    const grassCol = mix(tGrass.sample(pW.div(6.0)).rgb, tGrass.sample(rotP.div(15.9).add(vec2(0.37, 0.19))).rgb, clamp(blendW, 0.15, 0.85));
    const macro = float(0.5).add(float(0.5).mul(float(0.62).mul(sin(pW.x.mul(0.042).add(sin(pW.y.mul(0.029)).mul(1.4)))).add(float(0.38).mul(cos(pW.y.mul(0.051).sub(pW.x.mul(0.024)))))));
    // Même teinte prairie exacte que qMeadowG (lakeTerrainTSL.js) : fusion invisible entre la digue/quai sud et le pré de bedMat
    const grassTint = grassCol
      .mul(mix(vec3(0.88, 0.94, 0.84), vec3(1.16, 1.13, 0.96), smoothstep(0.18, 0.82, macro)))
      .mul(srgbCol(0.812, 0.878, 0.635));

    const dRel = pW.sub(vec2(4940.0, -786.0));
    const tDk = dot(dRel, vec2(0.75156, 0.65967));
    const sDk = dot(dRel, vec2(-0.65967, 0.75156));
    const inLakeDike = float(1.0).sub(smoothstep(41.0, 47.5, tDk));
    const wetSlope = float(1.0).sub(smoothstep(-0.10, 0.42, positionWorld.y)).mul(inLakeDike)
      .mul(smoothstep(2.2, 6.2, sDk));
    return grassTint.mul(mix(vec3(1.0, 1.0, 1.0), vec3(0.52, 0.58, 0.42), wetSlope));
  })();

  return m;
}
