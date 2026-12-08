// Environnement atmosphérique TSL (SkyMesh, PMREMGenerator, CSMShadowNode adaptatif + pool PointLights crépusculaires).
import * as THREE from 'three/webgpu';
import {
  Fn, float, vec4, uniform,
  positionWorld, cameraPosition, normalize, clamp, smoothstep, mix, max,
} from 'three/tsl';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { PRESETS } from '../environment.js';
import { computeAdaptiveFogDensity } from '../sceneControlsRig.js';

const GOLDEN_STOP = {
  hour: 18.55, turbidity: 2.35, rayleigh: 2.25, mie: 0.0036, mieG: 0.83,
  cloudCov: 0.46, cloudDens: 0.59, cloudElev: 0.47, skyExp: 0.205,
  sunCol: '#ffd8a8', dlInt: 2.62, hemiSky: '#e2dfea', hemiGnd: '#34402c', hemiInt: 0.89,
  fogCol: '#dfd4c6', lowSky: '#9bb8d8', fogDensity: 0.0000116, exposure: 1.065,
  skyH: '#d8cebe', skyZ: '#285a98', waterTint: '#07394c',
};

const DUSK_LAMP_ANCHORS = [
  [4952, 4.2, -776], // Port de Beaurivage quai nord
  [4976, 4.2, -752], // Port de Beaurivage esplanade
  [4924, 4.2, -290], // Bourg Sanguinet / Place du Marché
  [4944, 4.2, -312], // Promenade Parc de la Mairie
];

function createFallbackEnvTex(renderer) {
  const w = 256, h = 128;
  const data = new Uint8Array(w * h * 4);
  const sunAz = 0.72, sunEl = 0.56;
  const sx = Math.cos(sunEl) * Math.cos(sunAz);
  const sy = Math.sin(sunEl);
  const sz = Math.cos(sunEl) * Math.sin(sunAz);

  for (let y = 0; y < h; y++) {
    const v = 1 - (y + 0.5) / h;
    const theta = (1 - v) * Math.PI;
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    for (let x = 0; x < w; x++) {
      const phi = ((x + 0.5) / w) * Math.PI * 2;
      const dx = sinT * Math.cos(phi), dy = cosT, dz = sinT * Math.sin(phi);
      let r, g, b;
      if (dy >= 0) {
        const t = Math.pow(dy, 0.52);
        r = 0.78 * (1 - t) + 0.18 * t;
        g = 0.86 * (1 - t) + 0.42 * t;
        b = 0.94 * (1 - t) + 0.66 * t;
        const sunDot = Math.max(0, dx * sx + dy * sy + dz * sz);
        const halo = Math.pow(sunDot, 7) * 0.32 + Math.pow(sunDot, 48) * 0.55;
        r += halo; g += halo * 0.88; b += halo * 0.68;
      } else {
        const gd = Math.min(1, -dy * 2.4);
        r = 0.52 * (1 - gd) + 0.14 * gd;
        g = 0.50 * (1 - gd) + 0.21 * gd;
        b = 0.46 * (1 - gd) + 0.28 * gd;
      }
      const idx = (y * w + x) * 4;
      data[idx] = Math.min(255, Math.round(r * 255));
      data[idx + 1] = Math.min(255, Math.round(g * 255));
      data[idx + 2] = Math.min(255, Math.round(b * 255));
      data[idx + 3] = 255;
    }
  }
  const eqTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  eqTex.colorSpace = THREE.SRGBColorSpace;
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.minFilter = THREE.LinearFilter;
  eqTex.magFilter = THREE.LinearFilter;
  eqTex.needsUpdate = true;

  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromEquirectangular(eqTex);
    eqTex.dispose();
    pmrem.dispose();
    return rt.texture;
  } catch {
    return eqTex;
  }
}

export function createEnvironmentTSL(scene, renderer, waterU, bedUniforms, { integrated = false, camera = null } = {}) {
  const uSkyGain = uniform(0.24);
  const uSkyAlpha = uniform(1); // ouverture : le ciel sort du fond #05080d en fondu (même rôle qu'en WebGL)
  const uSkyNight = uniform(new THREE.Color('#05080d'));
  const uSkyHorizon = uniform(new THREE.Color(PRESETS.afternoon.fogCol));
  const uSkyLowTint = uniform(new THREE.Color(PRESETS.afternoon.lowSky || '#6daee5'));

  const attachSkyCalibration = (targetSky, fades = false) => {
    const rawColorNode = targetSky.material.colorNode;
    targetSky.material.colorNode = Fn(() => {
      const raw = rawColorNode;
      const dirY = clamp(normalize(positionWorld.sub(cameraPosition)).y, -1.0, 1.0);
      const expScaled = raw.rgb.mul(uSkyGain);
      const horizonMix = float(1.0).sub(smoothstep(-0.01, 0.11, dirY));
      const lowMix = smoothstep(0.04, 0.28, dirY).mul(float(1.0).sub(smoothstep(0.28, 0.72, dirY)));
      const col = mix(expScaled, max(expScaled, uSkyLowTint.mul(0.45)), lowMix.mul(0.28)).toVar();
      col.assign(mix(col, uSkyHorizon, horizonMix));
      // carré : fondu régulier à l'œil, le mélange se faisant en lumière linéaire
      return vec4(fades ? mix(uSkyNight, col, uSkyAlpha.mul(uSkyAlpha)) : col, raw.a);
    })();
  };

  const skyObj = new SkyMesh();
  skyObj.name = 'LandesAtmosphericSky';
  skyObj.scale.setScalar(400000);
  skyObj.matrixAutoUpdate = false;
  skyObj.updateMatrix();
  skyObj.showSunDisc.value = 1;
  skyObj.cloudScale.value = 0.00028;
  skyObj.cloudSpeed.value = 0.000018;
  skyObj.cloudCoverage.value = PRESETS.afternoon.cloudCov;
  skyObj.cloudDensity.value = PRESETS.afternoon.cloudDens;
  skyObj.cloudElevation.value = PRESETS.afternoon.cloudElev;
  attachSkyCalibration(skyObj, true);
  scene.add(skyObj);

  // Sonde IBL dynamique dédiée (soleil masqué sur la sonde pour éviter les fireflies PMREM)
  let fallbackEnvTex = null;
  let pmremGen = null;
  let probeScene = null;
  let probeSky = null;
  let curEnvRT = null;
  let lastEnvT = -1e9;
  const ENV_REFRESH_MS = 400;

  const ensureProbe = () => {
    if (probeScene || !renderer) return;
    try {
      pmremGen = new THREE.PMREMGenerator(renderer);
      probeScene = new THREE.Scene();
      probeSky = new SkyMesh();
      probeSky.scale.setScalar(200000);
      probeSky.matrixAutoUpdate = false;
      probeSky.updateMatrix();
      probeSky.showSunDisc.value = 0;
      probeSky.cloudScale.value = 0.00028;
      probeSky.cloudSpeed.value = 0;
      attachSkyCalibration(probeSky);
      probeScene.add(probeSky);

      const bounceGeo = new THREE.CircleGeometry(180000, 24);
      bounceGeo.rotateX(-Math.PI / 2);
      const bounceMat = new THREE.MeshBasicMaterial({ color: '#3b4a42', side: THREE.DoubleSide });
      const bounceDisk = new THREE.Mesh(bounceGeo, bounceMat);
      bounceDisk.position.y = -18000;
      probeScene.add(bounceDisk);
    } catch {
      probeScene = null;
    }
  };

  const dl = new THREE.DirectionalLight('#fff6e8', 2.75);
  dl.name = 'SunDirectionalLight';
  dl.target.name = 'SunLightTarget';
  dl.castShadow = true;
  const shadowSize = integrated ? 1024 : 2048;
  dl.shadow.mapSize.set(shadowSize, shadowSize);
  dl.shadow.camera.near = 180;
  dl.shadow.camera.far = 3800;
  dl.shadow.bias = -0.00028;
  dl.shadow.normalBias = 0.055;
  dl.shadow.radius = 2.0;
  scene.add(dl, dl.target);

  // CSM en vue urbaine/sol (< 420 m en perspective), ombres mono-frustum optimisées en vue orbitale/ortho
  let activeCam = camera;
  let csmNode = null;
  let csmAttached = false;
  if (!integrated) {
    try {
      csmNode = new CSMShadowNode(dl, {
        cascades: 3,
        maxFar: 360,
        mode: 'practical',
        lightMargin: 120,
      });
      csmNode.camera = activeCam;
    } catch {
      csmNode = null;
    }
  }

  // Pool fixe de 4 PointLights chaudes pour promenades & ports au crépuscule (0 shadow map, coût minimal)
  const lampGroup = new THREE.Group();
  lampGroup.name = 'DuskPromenadeLightPool';
  const duskLamps = DUSK_LAMP_ANCHORS.map(([lx, ly, lz], i) => {
    const pt = new THREE.PointLight('#ffb469', 0, 28, 1.8);
    pt.name = `DuskLamp_${i}`;
    pt.castShadow = false;
    pt.position.set(lx, ly, lz);
    pt.visible = false;
    lampGroup.add(pt);
    return pt;
  });
  scene.add(lampGroup);

  const hemi = new THREE.HemisphereLight('#cce4f8', '#384b31', 0.96);
  hemi.name = 'SkyHemisphereLight';
  scene.add(hemi);

  const SHADOW_R_MIN = 40;
  const SHADOW_R_MAX = integrated ? 650 : 900;
  const SHADOW_FADE_START = 950;
  const SHADOW_FADE_END = 1650;
  const SUN_DIST = 1650;
  let shadowFocusX = 1e9, shadowFocusZ = 1e9, shadowExtent = 0, shadowSunKey = '', lastShadowT = -1e9;
  let shadowStrength = 1;
  let baseDlIntensity = dl.intensity;
  const _lsRight = new THREE.Vector3(), _lsUp = new THREE.Vector3(), _lsDir = new THREE.Vector3(), _lsFwd = new THREE.Vector3();
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const sunVec = new THREE.Vector3();
  const cTmpA = new THREE.Color();
  const cTmpB = new THREE.Color();
  const curFogCol = new THREE.Color(PRESETS.afternoon.fogCol);
  let curFogDensity = PRESETS.afternoon.fogDensity;

  const setActiveCamera = cam => {
    activeCam = cam;
    if (csmNode && cam) csmNode.camera = cam;
  };

  const applySunCompensation = () => {
    dl.intensity = baseDlIntensity * (0.93 + 0.07 * shadowStrength);
  };

  const shadowStrengthFor = (camPos, dist) => {
    const far = Math.max(dist, camPos.y * 1.05);
    const t = THREE.MathUtils.clamp((far - SHADOW_FADE_START) / (SHADOW_FADE_END - SHADOW_FADE_START), 0, 1);
    return 1 - t * t * (3 - 2 * t);
  };

  const updateShadowFocus = (camPos, targetPos, force = false) => {
    const dist = camPos.distanceTo(targetPos);
    const strength = shadowStrengthFor(camPos, dist);
    if (Math.abs(strength - shadowStrength) > 1e-3 || force) {
      shadowStrength = strength;
      dl.shadow.intensity = strength;
      applySunCompensation();
    }

    const wantCsm = Boolean(
      csmNode && activeCam?.isPerspectiveCamera && camPos.y < 420 && strength > 0.05
    );
    if (wantCsm !== csmAttached) {
      dl.shadow.shadowNode = wantCsm ? csmNode : null;
      csmAttached = wantCsm;
    }

    if (strength <= 0.001) {
      dl.shadow.autoUpdate = false;
      dl.shadow.needsUpdate = false;
      return;
    }
    dl.shadow.autoUpdate = true;

    if (wantCsm) {
      csmNode.camera = activeCam;
      _lsDir.copy(sunVec).normalize();
      dl.target.position.copy(targetPos);
      dl.target.updateMatrixWorld();
      dl.position.copy(targetPos).addScaledVector(_lsDir, SUN_DIST);
      dl.updateMatrixWorld();
      return;
    }

    const rawR = THREE.MathUtils.clamp(dist * (camPos.y < 120 ? 0.58 : 0.82), SHADOW_R_MIN, SHADOW_R_MAX);
    const q = Math.log(1.04);
    const wantExt = Math.min(SHADOW_R_MAX, Math.exp(Math.round(Math.log(rawR) / q) * q));
    const now = performance.now();
    if (!force && now - lastShadowT < 90) return;

    _lsFwd.set(targetPos.x - camPos.x, 0, targetPos.z - camPos.z);
    const fwdLen = _lsFwd.length();
    if (fwdLen > 1e-3) _lsFwd.multiplyScalar(1 / fwdLen);
    const tilt = THREE.MathUtils.clamp(fwdLen / Math.max(dist, 1), 0, 1);
    const ahead = wantExt * 0.35 * tilt;
    const cx = targetPos.x + _lsFwd.x * ahead;
    const cz = targetPos.z + _lsFwd.z * ahead;
    const focusY = camPos.y < 60 ? THREE.MathUtils.clamp(targetPos.y || 0, -25, 80) : 0;

    _lsDir.copy(sunVec).normalize();
    _lsRight.crossVectors(_worldUp, _lsDir);
    if (_lsRight.lengthSq() < 1e-6) _lsRight.set(1, 0, 0);
    _lsRight.normalize();
    _lsUp.crossVectors(_lsDir, _lsRight).normalize();
    const texelWorld = (2 * wantExt) / shadowSize;
    const pr = Math.round((cx * _lsRight.x + focusY * _lsRight.y + cz * _lsRight.z) / texelWorld) * texelWorld;
    const pu = Math.round((cx * _lsUp.x + focusY * _lsUp.y + cz * _lsUp.z) / texelWorld) * texelWorld;
    const pd = cx * _lsDir.x + focusY * _lsDir.y + cz * _lsDir.z;
    const sx = _lsRight.x * pr + _lsUp.x * pu + _lsDir.x * pd;
    const sy = _lsRight.y * pr + _lsUp.y * pu + _lsDir.y * pd;
    const sz = _lsRight.z * pr + _lsUp.z * pu + _lsDir.z * pd;

    const sk = `${sunVec.x.toFixed(3)},${sunVec.y.toFixed(3)},${sunVec.z.toFixed(3)}`;
    if (!force && Math.abs(sx - shadowFocusX) < 1e-3 && Math.abs(sz - shadowFocusZ) < 1e-3
      && Math.abs(wantExt - shadowExtent) < 1e-3 && sk === shadowSunKey) return;
    shadowFocusX = sx; shadowFocusZ = sz; shadowExtent = wantExt; shadowSunKey = sk; lastShadowT = now;

    dl.target.position.set(sx, sy, sz);
    dl.target.updateMatrixWorld();
    dl.position.set(sx + _lsDir.x * SUN_DIST, sy + _lsDir.y * SUN_DIST, sz + _lsDir.z * SUN_DIST);
    const sc = dl.shadow.camera;
    sc.left = -wantExt; sc.right = wantExt;
    sc.top = wantExt; sc.bottom = -wantExt;
    sc.near = Math.max(1, SUN_DIST - wantExt - 260);
    sc.far = SUN_DIST + wantExt + 260;
    sc.updateProjectionMatrix();
    const grazeBoost = 1.0 + Math.max(0, 0.35 - sunVec.y) * 1.1;
    dl.shadow.bias = -0.00024;
    dl.shadow.normalBias = THREE.MathUtils.clamp(texelWorld * 0.65 * grazeBoost, 0.015, 0.38);
    dl.shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
  };

  const rebuildEnvMap = (forceImmediate = false) => {
    const now = performance.now();
    if (!fallbackEnvTex) fallbackEnvTex = createFallbackEnvTex(renderer);
    if (!scene.environment) {
      scene.environment = fallbackEnvTex;
      scene.environmentIntensity = 0.64;
    }
    if (!forceImmediate && now - lastEnvT < ENV_REFRESH_MS) return;

    ensureProbe();
    if (!probeScene || !pmremGen || !probeSky) return;
    probeSky.sunPosition.value.copy(skyObj.sunPosition.value);
    probeSky.turbidity.value = skyObj.turbidity.value;
    probeSky.rayleigh.value = skyObj.rayleigh.value;
    probeSky.mieCoefficient.value = skyObj.mieCoefficient.value;
    probeSky.mieDirectionalG.value = skyObj.mieDirectionalG.value;
    probeSky.cloudCoverage.value = skyObj.cloudCoverage.value;
    probeSky.cloudDensity.value = skyObj.cloudDensity.value;
    probeSky.cloudElevation.value = skyObj.cloudElevation.value;

    try {
      const nextRT = pmremGen.fromScene(probeScene, 0.03);
      if (curEnvRT) curEnvRT.dispose();
      curEnvRT = nextRT;
      scene.environment = nextRT.texture;
      scene.environmentIntensity = 0.64;
      lastEnvT = now;
    } catch {
      scene.environment = fallbackEnvTex;
      scene.environmentIntensity = 0.64;
    }
  };

  const syncSky = (s, p) => {
    s.sunPosition.value.copy(sunVec);
    s.turbidity.value = p.turbidity;
    s.rayleigh.value = p.rayleigh;
    s.mieCoefficient.value = p.mie;
    s.mieDirectionalG.value = p.mieG;
    s.cloudCoverage.value = p.cloudCov ?? 0.38;
    s.cloudDensity.value = p.cloudDens ?? 0.45;
    s.cloudElevation.value = p.cloudElev ?? 0.56;
  };

  const updateDuskLamps = () => {
    const sunLow = 1 - THREE.MathUtils.smoothstep(sunVec.y, 0.04, 0.30);
    const intensity = sunLow * 5.2;
    const vis = intensity > 0.04;
    for (let i = 0; i < duskLamps.length; i++) {
      duskLamps[i].intensity = intensity;
      duskLamps[i].visible = vis;
    }
  };

  const applyParams = (p, immediateEnv = true, skipEnv = false, skipShadow = false) => {
    const phi = THREE.MathUtils.degToRad(90 - p.elev);
    const theta = THREE.MathUtils.degToRad(p.azim);
    sunVec.setFromSphericalCoords(1, phi, theta).normalize();

    syncSky(skyObj, p);
    uSkyGain.value = THREE.MathUtils.clamp((p.skyExp ?? 0.19) * 1.25, 0.18, 0.34);
    uSkyHorizon.value.set(p.fogCol);
    uSkyLowTint.value.set(p.lowSky || p.fogCol);

    if (shadowFocusX < 1e8) {
      _lsDir.copy(sunVec).normalize();
      dl.position.copy(dl.target.position).addScaledVector(_lsDir, SUN_DIST);
    } else {
      dl.position.set(sunVec.x * SUN_DIST, Math.max(240, sunVec.y * SUN_DIST), sunVec.z * SUN_DIST);
    }
    shadowSunKey = '';
    dl.color.set(p.sunCol);
    baseDlIntensity = p.dlInt;
    applySunCompensation();
    if (dl.castShadow && !skipShadow) renderer.shadowMap.needsUpdate = true;

    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGnd);
    hemi.intensity = p.hemiInt * (integrated ? 1.04 : 1.0);

    curFogCol.set(p.fogCol);
    curFogDensity = p.fogDensity;
    if (scene.fog) {
      scene.fog.color.copy(curFogCol);
      scene.fog.density = curFogDensity;
    }
    renderer.toneMappingExposure = p.exposure;

    waterU.uSun.value.copy(sunVec);
    waterU.uSunCol.value.set(p.sunCol);
    waterU.uSkyH.value.set(p.skyH);
    waterU.uSkyZ.value.set(p.skyZ);
    waterU.uTint.value.set(p.waterTint);

    bedUniforms.uSunDir.value.copy(sunVec);
    bedUniforms.uSunCol.value.set(p.sunCol);

    updateDuskLamps();
    if (!skipEnv) rebuildEnvMap(immediateEnv);
  };

  const lerpColor = (a, b, t) => '#' + cTmpA.set(a).lerp(cTmpB.set(b), t).getHexString();
  const lerpNum = (a, b, t) => a + (b - a) * t;
  const HOUR_STOPS = [PRESETS.morning, PRESETS.noon, PRESETS.afternoon, GOLDEN_STOP, PRESETS.sunset];

  const applyHour = (hour, skipEnv = false, skipShadow = false) => {
    const h = THREE.MathUtils.clamp(hour, 6.5, 20.5);
    let a = HOUR_STOPS[0], b = HOUR_STOPS[1], t = 0;
    if (h <= HOUR_STOPS[0].hour) {
      a = HOUR_STOPS[0]; b = HOUR_STOPS[0]; t = 0;
    } else if (h >= HOUR_STOPS[HOUR_STOPS.length - 1].hour) {
      a = HOUR_STOPS[HOUR_STOPS.length - 1]; b = a; t = 1;
    } else {
      for (let i = 0; i < HOUR_STOPS.length - 1; i++) {
        if (h <= HOUR_STOPS[i + 1].hour) {
          a = HOUR_STOPS[i];
          b = HOUR_STOPS[i + 1];
          t = THREE.MathUtils.clamp((h - a.hour) / Math.max(b.hour - a.hour, 0.01), 0, 1);
          t = t * t * (3 - 2 * t);
          break;
        }
      }
    }
    const dayArc = Math.sin(THREE.MathUtils.clamp((h - 6.0) / 15.0, 0, 1) * Math.PI);
    applyParams({
      elev: 6 + dayArc * 46,
      azim: 82 - ((h - 6.5) / 14.0) * 168,
      turbidity: lerpNum(a.turbidity, b.turbidity, t),
      rayleigh: lerpNum(a.rayleigh, b.rayleigh, t),
      mie: lerpNum(a.mie, b.mie, t),
      mieG: lerpNum(a.mieG, b.mieG, t),
      cloudCov: lerpNum(a.cloudCov, b.cloudCov, t),
      cloudDens: lerpNum(a.cloudDens, b.cloudDens, t),
      cloudElev: lerpNum(a.cloudElev, b.cloudElev, t),
      skyExp: lerpNum(a.skyExp ?? 0.185, b.skyExp ?? 0.185, t),
      sunCol: lerpColor(a.sunCol, b.sunCol, t),
      dlInt: lerpNum(a.dlInt, b.dlInt, t),
      hemiSky: lerpColor(a.hemiSky, b.hemiSky, t),
      hemiGnd: lerpColor(a.hemiGnd, b.hemiGnd, t),
      hemiInt: lerpNum(a.hemiInt, b.hemiInt, t),
      fogCol: lerpColor(a.fogCol, b.fogCol, t),
      lowSky: lerpColor(a.lowSky ?? a.fogCol, b.lowSky ?? b.fogCol, t),
      fogDensity: lerpNum(a.fogDensity, b.fogDensity, t),
      exposure: lerpNum(a.exposure, b.exposure, t),
      skyH: lerpColor(a.skyH, b.skyH, t),
      skyZ: lerpColor(a.skyZ, b.skyZ, t),
      waterTint: lerpColor(a.waterTint, b.waterTint, t),
    }, false, skipEnv, skipShadow);
  };

  const applyPreset = name => {
    const p = PRESETS[name] || PRESETS.noon;
    applyParams(p, true);
    return p.hour;
  };

  const updateClouds = () => {};

  const setSkyAlpha = a => {
    uSkyAlpha.value = THREE.MathUtils.clamp(a, 0, 1);
  };

  const getFogDensity = () => curFogDensity;

  const updateFogForCamera = ({ camY, isOrtho = false, isLakeOnly = false } = {}) => {
    if (!scene.fog) return;
    const targetDensity = computeAdaptiveFogDensity(curFogDensity, { camY, isOrtho, isLakeOnly });
    if (Math.abs(scene.fog.density - targetDensity) > 1e-8) {
      scene.fog.density = targetDensity;
    }
  };

  const dispose = () => {
    csmNode?.dispose?.();
    if (curEnvRT) curEnvRT.dispose();
    if (pmremGen) pmremGen.dispose?.();
    if (probeScene) {
      probeScene.traverse(o => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        }
      });
    }
    if (fallbackEnvTex) fallbackEnvTex.dispose?.();
    skyObj.geometry?.dispose?.();
    skyObj.material?.dispose?.();
  };

  return {
    skyObj, dl, hemi, sunVec, duskLamps,
    fogColor: curFogCol, getFogDensity, updateFogForCamera,
    applyPreset, applyHour, setSkyAlpha, updateClouds, updateShadowFocus, setActiveCamera, dispose,
  };
}
