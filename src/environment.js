import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { computeAdaptiveFogDensity } from './sceneControlsRig.js';

export const PRESETS = {
  morning: {
    hour: 8.2, elev: 24, azim: 62, turbidity: 1.75, rayleigh: 2.00, mie: 0.0028, mieG: 0.81,
    cloudCov: 0.36, cloudDens: 0.44, cloudElev: 0.56, skyExp: 0.18,
    sunCol: '#ffe4c4', dlInt: 2.45, hemiSky: '#d4e6f6', hemiGnd: '#3b4a34', hemiInt: 0.93,
    fogCol: '#bdd8ee', lowSky: '#74b2e6', fogDensity: 0.0000122, exposure: 1.04,
    skyH: '#b6d5ee', skyZ: '#2c6cb0', waterTint: '#083f52',
  },
  noon: {
    hour: 13.5, elev: 52, azim: -10, turbidity: 1.6, rayleigh: 1.95, mie: 0.0020, mieG: 0.80,
    cloudCov: 0.36, cloudDens: 0.44, cloudElev: 0.58, skyExp: 0.17,
    sunCol: '#fff6e8', dlInt: 2.75, hemiSky: '#cce4f8', hemiGnd: '#384b31', hemiInt: 0.96,
    fogCol: '#b8d6ef', lowSky: '#68aae4', fogDensity: 0.00001, exposure: 1.05,
    skyH: '#acd0ec', skyZ: '#2260a6', waterTint: '#074458',
  },
  afternoon: {
    hour: 16.2, elev: 39.0, azim: -48, turbidity: 1.72, rayleigh: 2.02, mie: 0.0022, mieG: 0.80,
    cloudCov: 0.38, cloudDens: 0.45, cloudElev: 0.56, skyExp: 0.18,
    sunCol: '#fff2df', dlInt: 2.86, hemiSky: '#b7daf8', hemiGnd: '#4a5a3c', hemiInt: 0.98,
    fogCol: '#c6dff2', lowSky: '#6daee5', fogDensity: 0.000018, exposure: 1.05,
    skyH: '#b6d6f0', skyZ: '#2462a6', waterTint: '#074256',
  },
  sunset: {
    hour: 19.6, elev: 12.5, azim: -78, turbidity: 3.2, rayleigh: 2.55, mie: 0.0052, mieG: 0.85,
    cloudCov: 0.44, cloudDens: 0.52, cloudElev: 0.52, skyExp: 0.22,
    sunCol: '#ffb56e', dlInt: 2.55, hemiSky: '#efd0bc', hemiGnd: '#303828', hemiInt: 0.84,
    fogCol: '#e2bc98', lowSky: '#c7a49c', fogDensity: 0.0000128, exposure: 1.08,
    skyH: '#e0b998', skyZ: '#2a5086', waterTint: '#072f42',
  },
  // Mode Cinéma « GTA 6 / Vice City Golden Hour » : soleil bas ambré, ombres bleutées profondes, brume dorée & eau émeraude
  cinema: {
    hour: 18.75, elev: 14.5, azim: -72, turbidity: 3.4, rayleigh: 2.65, mie: 0.0062, mieG: 0.86,
    cloudCov: 0.48, cloudDens: 0.56, cloudElev: 0.52, skyExp: 0.23,
    sunCol: '#ffb86b', dlInt: 3.32, hemiSky: '#8fb8ec', hemiGnd: '#242c22', hemiInt: 0.68,
    fogCol: '#eab892', lowSky: '#c892a4', fogDensity: 0.0000136, exposure: 1.12,
    skyH: '#eab892', skyZ: '#1c3e78', waterTint: '#043c52',
  },
};

const GOLDEN_STOP = {
  hour: 18.55, turbidity: 2.35, rayleigh: 2.25, mie: 0.0036, mieG: 0.83,
  cloudCov: 0.46, cloudDens: 0.59, cloudElev: 0.47, skyExp: 0.205,
  sunCol: '#ffd8a8', dlInt: 2.62, hemiSky: '#e2dfea', hemiGnd: '#34402c', hemiInt: 0.89,
  fogCol: '#dfd4c6', lowSky: '#9bb8d8', fogDensity: 0.0000116, exposure: 1.065,
  skyH: '#d8cebe', skyZ: '#285a98', waterTint: '#07394c',
};

const toOutputVec3 = (hexOrColor, target = new THREE.Vector3(), colorSpace = THREE.SRGBColorSpace) => {
  const c = hexOrColor instanceof THREE.Color ? hexOrColor : new THREE.Color(hexOrColor);
  const tmp = { r: 0, g: 0, b: 0 };
  c.getRGB(tmp, colorSpace);
  return target.set(tmp.r, tmp.g, tmp.b);
};

const deriveLowSkyColor = hexOrColor => {
  const c = hexOrColor instanceof THREE.Color ? hexOrColor.clone() : new THREE.Color(hexOrColor);
  c.offsetHSL(0.014, 0.22, -0.14);
  return c;
};

/**
 * Calibre le dôme Sky de Three.js pour éviter la saturation blanche ACES près de l'horizon
 * tout en révélant le bleu atmosphérique des Landes, les nuages dérivants et un raccord
 * d'horizon 100 % continu avec la brume `fogColor` de l'océan et de la forêt.
 */
export function calibrateSkyVisuals(sky, {
  exposure = 0.18,
  horizonTint = '#b8d6ef',
  lowSkyTint = null,
  colorSpace = THREE.SRGBColorSpace,
  cloudScale = 0.00028,
  cloudSpeed = 0.000018,
  cloudCoverage = 0.46,
  cloudDensity = 0.60,
  cloudElevation = 0.49,
  lowCostClouds = false,
} = {}) {
  const u = sky.material.uniforms;
  const resolvedLowSky = lowSkyTint ?? deriveLowSkyColor(horizonTint);
  u.uSkyAlpha = { value: 1 };
  u.uSkyExposure = { value: exposure };
  u.uHorizonTint = { value: new THREE.Color(horizonTint) };
  u.uHorizonSrgb = { value: toOutputVec3(horizonTint, new THREE.Vector3(), colorSpace) };
  u.uLowSkySrgb = { value: toOutputVec3(resolvedLowSky, new THREE.Vector3(), colorSpace) };
  if (u.cloudScale) u.cloudScale.value = cloudScale;
  if (u.cloudSpeed) u.cloudSpeed.value = cloudSpeed;
  if (u.cloudCoverage) u.cloudCoverage.value = cloudCoverage;
  if (u.cloudDensity) u.cloudDensity.value = cloudDensity;
  if (u.cloudElevation) u.cloudElevation.value = cloudElevation;

  let frag = sky.material.fragmentShader;
  if (lowCostClouds) {
    // 2 octaves FBM au lieu de 4 sur GPU intégré : divise par 2 le coût du shader de ciel en conservant les nuages
    frag = frag.replace('for ( int i = 0; i < 4; i ++ )', 'for ( int i = 0; i < 2; i ++ )');
  }
  sky.material.fragmentShader = frag
    .replace(
      'uniform float mieDirectionalG;',
      'uniform float mieDirectionalG;\nuniform float uSkyAlpha;\nuniform float uSkyExposure;\nuniform vec3 uHorizonTint;\nuniform vec3 uHorizonSrgb;\nuniform vec3 uLowSkySrgb;'
    )
    .replace(
      '#include <tonemapping_fragment>',
      `vec3 skyLin = gl_FragColor.rgb * uSkyExposure;
      if (sundisc < 0.1) {
        float skyLum = dot(skyLin, vec3(0.2126, 0.7152, 0.0722));
        float rolledLum = skyLum / (1.0 + skyLum * 0.52);
        skyLin *= rolledLum / max(skyLum, 1e-5);
      }
      gl_FragColor.rgb = skyLin;
      #include <tonemapping_fragment>`
    )
    .replace(
      '#include <colorspace_fragment>',
      `#include <colorspace_fragment>
      float gradT = smoothstep(0.004, 0.095, max(direction.y, 0.0));
      vec3 coastalBand = mix(uHorizonSrgb, uLowSkySrgb, gradT);
      float sunAz = pow(max(dot(normalize(vec2(direction.x, direction.z) + vec2(1e-6)), normalize(vec2(vSunDirection.x, vSunDirection.z) + vec2(1e-6))), 0.0), 3.0);
      coastalBand += vec3(0.030, 0.016, -0.008) * sunAz * smoothstep(0.006, 0.045, max(direction.y, 0.0)) * (1.0 - smoothstep(0.06, 0.22, max(direction.y, 0.0)));
      float bandWeight = clamp((1.0 - smoothstep(0.075, 0.26, max(direction.y, 0.0))) * 0.74 * (1.0 - sundisc * 0.9), 0.0, 1.0);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, coastalBand, bandWeight);
      float horizonSeam = (1.0 - smoothstep(-0.002, 0.022, direction.y)) * (1.0 - sundisc * 0.88);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizonSrgb, horizonSeam);
      float nadirDepth = smoothstep(-0.26, -0.86, direction.y);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizonSrgb * vec3(0.76, 0.82, 0.90), nadirDepth);
      gl_FragColor.rgb = mix(vec3(6.0/255.0, 15.0/255.0, 26.0/255.0), gl_FragColor.rgb, uSkyAlpha);`
    );
  sky.material.needsUpdate = true;
  return sky;
}

export function createEnvironment(scene, renderer, waterU, bedUniforms, { integrated = false } = {}) {
  const getOutCS = () => renderer?.outputColorSpace || THREE.SRGBColorSpace;
  const makeSky = (showDisc = 1, calibrate = false) => {
    const s = new Sky();
    s.scale.setScalar(400000);
    s.matrixAutoUpdate = false;
    s.updateMatrix();
    s.material.uniforms.showSunDisc.value = showDisc;
    if (calibrate) {
      calibrateSkyVisuals(s, {
        exposure: PRESETS.afternoon.skyExp,
        horizonTint: PRESETS.afternoon.fogCol,
        lowSkyTint: PRESETS.afternoon.lowSky,
        colorSpace: getOutCS(),
        cloudCoverage: PRESETS.afternoon.cloudCov,
        cloudDensity: PRESETS.afternoon.cloudDens,
        cloudElevation: PRESETS.afternoon.cloudElev,
        lowCostClouds: integrated,
      });
    } else {
      s.material.uniforms.cloudScale.value = 0.00028;
      s.material.uniforms.cloudSpeed.value = 0.000018;
    }
    return s;
  };
  const skyObj = makeSky(1, true);
  skyObj.name = 'LandesAtmosphericSky';
  scene.add(skyObj);

  // Environnement IBL dynamique synchronisé sur le ciel (CubeCamera throtlée + PMREM, repli sur landesEnvTex)
  let landesEnvTex = null;
  let cubeRT = null;
  let cubeCamera = null;
  let pmremGen = null;
  let probeScene = null;
  let probeSky = null;
  let curEnvRT = null;
  let lastCubeEnvT = -1e9;
  const ENV_REFRESH_MS = 400;

  const ensureCubeProbe = () => {
    if (probeScene || !renderer) return;
    try {
      const isWebGL2 = Boolean(renderer.capabilities?.isWebGL2);
      const hasHalf = Boolean(
        isWebGL2 && (renderer.extensions?.has?.('EXT_color_buffer_half_float') || renderer.extensions?.has?.('EXT_color_buffer_float')),
      );
      cubeRT = new THREE.WebGLCubeRenderTarget(128, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        type: hasHalf ? THREE.HalfFloatType : THREE.UnsignedByteType,
      });
      cubeCamera = new THREE.CubeCamera(1, 500000, cubeRT);
      pmremGen = new THREE.PMREMGenerator(renderer);
      pmremGen.compileCubemapShader();

      probeScene = new THREE.Scene();
      probeSky = new Sky();
      probeSky.scale.setScalar(200000);
      probeSky.matrixAutoUpdate = false;
      probeSky.updateMatrix();
      probeSky.material.uniforms.showSunDisc.value = 1;
      calibrateSkyVisuals(probeSky, {
        exposure: PRESETS.afternoon.skyExp,
        horizonTint: PRESETS.afternoon.fogCol,
        lowSkyTint: PRESETS.afternoon.lowSky,
        colorSpace: getOutCS(),
        cloudCoverage: PRESETS.afternoon.cloudCov,
        cloudDensity: PRESETS.afternoon.cloudDens,
        cloudElevation: PRESETS.afternoon.cloudElev,
        lowCostClouds: true,
      });
      probeScene.add(probeSky);

      // Disque de rebond doux sous l'horizon (sable blond + eau profonde) pour des reflets chauds sous les coques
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
  const maxTex = renderer?.capabilities?.maxTextureSize || 2048;
  const shadowSize = integrated ? 1024 : (maxTex >= 4096 ? 4096 : 2048);
  dl.shadow.mapSize.set(shadowSize, shadowSize);
  dl.shadow.camera.near = 180;
  dl.shadow.camera.far = 3800;
  dl.shadow.bias = -0.00028;
  dl.shadow.normalBias = 0.055;
  dl.shadow.radius = 2.0;
  scene.add(dl, dl.target);

  // Ombres solaires continues (audit éclairage 05/12) :
  //  - zone d'ombre dont le rayon suit la distance caméra en continu (plus de paliers 48/90/155/270/340 m)
  //  - fondu progressif de l'intensité d'ombre au loin (plus de coupure nette à 1 050 m / 1 250 m)
  //  - centre calé sur la grille de texels dans le repère du soleil (ombres stables, qui ne « nagent » pas)
  //  - normalBias proportionnel à la taille du texel (pas de saut d'épaisseur des ombres)
  const SHADOW_R_MIN = 40;
  const SHADOW_R_MAX = integrated ? 650 : 900;
  const SHADOW_FADE_START = 950;   // m (distance caméra → cible, ou altitude)
  const SHADOW_FADE_END = 1650;
  const SUN_DIST = 1650;
  let shadowFocusX = 1e9, shadowFocusZ = 1e9, shadowExtent = 0, shadowSunKey = '', lastShadowT = -1e9;
  let shadowStrength = 1;          // 0..1, appliqué à dl.shadow.intensity
  let baseDlIntensity = dl.intensity;
  const _lsRight = new THREE.Vector3(), _lsUp = new THREE.Vector3(), _lsDir = new THREE.Vector3(), _lsFwd = new THREE.Vector3();
  const _worldUp = new THREE.Vector3(0, 1, 0);

  const shadowStrengthFor = (camPos, dist) => {
    const far = Math.max(dist, camPos.y * 1.05);
    const t = THREE.MathUtils.clamp((far - SHADOW_FADE_START) / (SHADOW_FADE_END - SHADOW_FADE_START), 0, 1);
    return 1 - t * t * (3 - 2 * t);
  };
  // Sans ombres, la scène paraît un peu plus claire : légère compensation du soleil pour garder la même luminosité moyenne
  const applySunCompensation = () => {
    dl.intensity = baseDlIntensity * (0.93 + 0.07 * shadowStrength);
  };

  const updateShadowFocus = (camPos, targetPos, force = false) => {
    const dist = camPos.distanceTo(targetPos);
    const strength = shadowStrengthFor(camPos, dist);
    if (Math.abs(strength - shadowStrength) > 1e-3 || force) {
      shadowStrength = strength;
      dl.shadow.intensity = strength;
      applySunCompensation();
    }
    if (strength <= 0.001) {
      // Ombres totalement fondues : on garde la dernière carte (samplers valides) mais on ne la recalcule plus
      dl.shadow.autoUpdate = false;
      dl.shadow.needsUpdate = false;
      if (!dl.shadow.map) {
        dl.shadow.needsUpdate = true;
        renderer.shadowMap.needsUpdate = true;
      }
      return;
    }
    dl.shadow.autoUpdate = true;

    // Rayon continu serré en survol urbain (ombres nettes sur haies, murets & débords de toit)
    const rawR = THREE.MathUtils.clamp(dist * (camPos.y < 120 ? 0.58 : 0.82), SHADOW_R_MIN, SHADOW_R_MAX);
    const q = Math.log(1.04);
    const wantExt = Math.min(SHADOW_R_MAX, Math.exp(Math.round(Math.log(rawR) / q) * q));
    const now = performance.now();
    if (!force && now - lastShadowT < 90) return;

    // Centre : décalé vers l'horizon en vue rasante pour couvrir ce qui est réellement à l'écran
    _lsFwd.set(targetPos.x - camPos.x, 0, targetPos.z - camPos.z);
    const fwdLen = _lsFwd.length();
    if (fwdLen > 1e-3) _lsFwd.multiplyScalar(1 / fwdLen);
    const tilt = THREE.MathUtils.clamp(fwdLen / Math.max(dist, 1), 0, 1); // 0 = vue verticale, 1 = vue rasante
    const ahead = wantExt * 0.35 * tilt;
    const cx = targetPos.x + _lsFwd.x * ahead;
    const cz = targetPos.z + _lsFwd.z * ahead;
    const focusY = camPos.y < 60 ? THREE.MathUtils.clamp(targetPos.y || 0, -25, 80) : 0;

    // Calage sur la grille de texels dans le repère du soleil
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
    // Profondeur couvrant ±rayon (+ marge relief / bâtiments) autour du centre, le long de l'axe solaire
    sc.near = Math.max(1, SUN_DIST - wantExt - 260);
    sc.far = SUN_DIST + wantExt + 260;
    sc.updateProjectionMatrix();
    const grazeBoost = 1.0 + Math.max(0, 0.35 - sunVec.y) * 1.1;
    dl.shadow.bias = -0.00024;
    dl.shadow.normalBias = THREE.MathUtils.clamp(texelWorld * 0.65 * grazeBoost, 0.015, 0.38);
    dl.shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
  };

  const hemi = new THREE.HemisphereLight('#cce4f8', '#384b31', 0.96);
  hemi.name = 'SkyHemisphereLight';
  scene.add(hemi);

  const sunVec = new THREE.Vector3();
  const cTmpA = new THREE.Color();
  const cTmpB = new THREE.Color();

  const rebuildEnvMap = (forceImmediate = false) => {
    const now = performance.now();
    if (!landesEnvTex) landesEnvTex = createLandesMaquetteEnv(renderer);
    if (!scene.environment) {
      scene.environment = landesEnvTex;
      scene.environmentIntensity = 0.58;
    }
    if (!forceImmediate && now - lastCubeEnvT < ENV_REFRESH_MS) return;

    ensureCubeProbe();
    if (!probeScene || !cubeCamera || !pmremGen || !probeSky) return;

    const su = skyObj.material.uniforms;
    const pu = probeSky.material.uniforms;
    pu.sunPosition.value.copy(su.sunPosition.value);
    pu.turbidity.value = su.turbidity.value;
    pu.rayleigh.value = su.rayleigh.value;
    pu.mieCoefficient.value = su.mieCoefficient.value;
    pu.mieDirectionalG.value = su.mieDirectionalG.value;
    if (pu.uSkyExposure && su.uSkyExposure) pu.uSkyExposure.value = su.uSkyExposure.value;
    if (pu.uHorizonTint && su.uHorizonTint) pu.uHorizonTint.value.copy(su.uHorizonTint.value);
    if (pu.uHorizonSrgb && su.uHorizonSrgb) pu.uHorizonSrgb.value.copy(su.uHorizonSrgb.value);
    if (pu.uLowSkySrgb && su.uLowSkySrgb) pu.uLowSkySrgb.value.copy(su.uLowSkySrgb.value);
    if (pu.cloudCoverage && su.cloudCoverage) pu.cloudCoverage.value = su.cloudCoverage.value;
    if (pu.cloudDensity && su.cloudDensity) pu.cloudDensity.value = su.cloudDensity.value;
    if (pu.cloudElevation && su.cloudElevation) pu.cloudElevation.value = su.cloudElevation.value;

    const prevTarget = renderer.getRenderTarget();
    const prevShadows = renderer.shadowMap.enabled;
    try {
      renderer.shadowMap.enabled = false;
      cubeCamera.update(renderer, probeScene);
      const nextRT = pmremGen.fromCubemap(cubeRT.texture);
      if (curEnvRT) curEnvRT.dispose();
      curEnvRT = nextRT;
      scene.environment = nextRT.texture;
      scene.environmentIntensity = 0.58;
      lastCubeEnvT = now;
    } catch {
      scene.environment = landesEnvTex;
      scene.environmentIntensity = 0.58;
    } finally {
      renderer.shadowMap.enabled = prevShadows;
      renderer.setRenderTarget(prevTarget);
    }
  };

  const syncSkyUniforms = (u, p) => {
    u.sunPosition.value.copy(sunVec);
    u.turbidity.value = p.turbidity;
    u.rayleigh.value = p.rayleigh;
    u.mieCoefficient.value = p.mie;
    u.mieDirectionalG.value = p.mieG;
    if (u.cloudCoverage) u.cloudCoverage.value = p.cloudCov ?? 0.28;
    if (u.cloudDensity) u.cloudDensity.value = p.cloudDens ?? 0.36;
    if (u.cloudElevation) u.cloudElevation.value = p.cloudElev ?? 0.50;
  };

  const curFogCol = new THREE.Color(PRESETS.afternoon.fogCol);
  let curFogDensity = PRESETS.afternoon.fogDensity;

  // skipEnv: leave the IBL map alone (used while the sun sweeps during the opening flight; rebuilt once at the end)
  const applyParams = (p, immediateEnv = true, skipEnv = false, skipShadow = false) => {
    const phi = THREE.MathUtils.degToRad(90 - p.elev);
    const theta = THREE.MathUtils.degToRad(p.azim);
    sunVec.setFromSphericalCoords(1, phi, theta).normalize();

    const su = skyObj.material.uniforms;
    syncSkyUniforms(su, p);
    if (su.uSkyExposure) su.uSkyExposure.value = p.skyExp ?? 0.185;
    if (su.uHorizonTint) su.uHorizonTint.value.set(p.fogCol);
    if (su.uHorizonSrgb) toOutputVec3(p.fogCol, su.uHorizonSrgb.value, getOutCS());
    if (su.uLowSkySrgb) toOutputVec3(p.lowSky ?? deriveLowSkyColor(p.fogCol), su.uLowSkySrgb.value, getOutCS());

    if (shadowFocusX < 1e8) {
      _lsDir.copy(sunVec).normalize();
      dl.position.copy(dl.target.position).addScaledVector(_lsDir, SUN_DIST);
    } else {
      dl.position.set(sunVec.x * SUN_DIST, Math.max(240, sunVec.y * SUN_DIST), sunVec.z * SUN_DIST);
    }
    // Le soleil a bougé : forcer le recalage de la zone d'ombre au prochain updateShadowFocus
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
    scene.fog.color.copy(curFogCol);
    scene.fog.density = curFogDensity;
    renderer.toneMappingExposure = p.exposure;

    waterU.uSun.value.copy(sunVec);
    waterU.uSunCol.value.set(p.sunCol);
    waterU.uSkyH.value.set(p.skyH);
    waterU.uSkyZ.value.set(p.skyZ);
    waterU.uTint.value.set(p.waterTint);

    bedUniforms.uSunDir.value.copy(sunVec);
    bedUniforms.uSunCol.value.set(p.sunCol);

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

  const updateClouds = sec => {
    if (skyObj.visible && skyObj.material.uniforms.time) {
      skyObj.material.uniforms.time.value = sec;
    }
  };

  const dispose = () => {
    if (curEnvRT) curEnvRT.dispose();
    if (cubeRT) cubeRT.dispose();
    if (pmremGen) pmremGen.dispose();
    if (probeScene) {
      probeScene.traverse(o => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        }
      });
    }
    if (landesEnvTex) landesEnvTex.dispose();
  };

  const setSkyAlpha = a => {
    skyObj.material.uniforms.uSkyAlpha.value = THREE.MathUtils.clamp(a, 0, 1);
  };

  const getFogDensity = () => curFogDensity;

  const updateFogForCamera = ({ camY, isOrtho = false, isLakeOnly = false } = {}) => {
    if (!scene.fog) return;
    const targetDensity = computeAdaptiveFogDensity(curFogDensity, { camY, isOrtho, isLakeOnly });
    if (Math.abs(scene.fog.density - targetDensity) > 1e-8) {
      scene.fog.density = targetDensity;
    }
  };

  return { skyObj, dl, hemi, sunVec, fogColor: curFogCol, getFogDensity, updateFogForCamera, applyPreset, applyHour, setSkyAlpha, updateClouds, updateShadowFocus, dispose };
}

/**
 * Génère une carte d'environnement IBL extérieure dédiée aux 4 maquettes 3D (ciel landais, halo solaire doux,
 * rebond chaud du sable blond et eau profonde) pour remplacer le studio gris artificiel RoomEnvironment.
 */
export function createLandesMaquetteEnv(renderer) {
  const w = 256, h = 128;
  const data = new Uint8Array(w * h * 4);
  const sunAz = 0.72, sunEl = 0.56;
  const sx = Math.cos(sunEl) * Math.cos(sunAz);
  const sy = Math.sin(sunEl);
  const sz = Math.cos(sunEl) * Math.sin(sunAz);

  for (let y = 0; y < h; y++) {
    const v = 1 - (y + 0.5) / h; // 1 = zénith, 0 = nadir
    const theta = (1 - v) * Math.PI;
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    for (let x = 0; x < w; x++) {
      const phi = ((x + 0.5) / w) * Math.PI * 2;
      const dx = sinT * Math.cos(phi);
      const dy = cosT;
      const dz = sinT * Math.sin(phi);

      let r, g, b;
      if (dy >= 0) {
        const t = Math.pow(dy, 0.52);
        // Horizon brumeux clair (#c8ddf0) -> zénith bleu des Landes (#2d6aa6)
        r = 0.78 * (1 - t) + 0.18 * t;
        g = 0.86 * (1 - t) + 0.42 * t;
        b = 0.94 * (1 - t) + 0.66 * t;
        const sunDot = Math.max(0, dx * sx + dy * sy + dz * sz);
        const halo = Math.pow(sunDot, 7) * 0.32 + Math.pow(sunDot, 48) * 0.55;
        r += halo * 1.0;
        g += halo * 0.88;
        b += halo * 0.68;
      } else {
        const gd = Math.min(1, -dy * 2.4);
        // Rebond doux sable blond + eau lacustre sous l'horizon (évite les coques noires dessous)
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

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return rt.texture;
}
