import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export const PRESETS = {
  morning: {
    hour: 8.2, elev: 24, azim: 108, turbidity: 1.75, rayleigh: 2.00, mie: 0.0028, mieG: 0.81,
    cloudCov: 0.42, cloudDens: 0.58, cloudElev: 0.48, skyExp: 0.18,
    sunCol: '#ffe4c4', dlInt: 2.45, hemiSky: '#d4e6f6', hemiGnd: '#3b4a34', hemiInt: 0.93,
    fogCol: '#bdd8ee', lowSky: '#74b2e6', fogDensity: 0.0000122, exposure: 1.04,
    skyH: '#b6d5ee', skyZ: '#2c6cb0', waterTint: '#083f52',
  },
  noon: {
    hour: 13.5, elev: 46, azim: 160, turbidity: 1.6, rayleigh: 1.95, mie: 0.0020, mieG: 0.80,
    cloudCov: 0.46, cloudDens: 0.62, cloudElev: 0.50, skyExp: 0.17,
    sunCol: '#fff6e8', dlInt: 2.75, hemiSky: '#cce4f8', hemiGnd: '#384b31', hemiInt: 0.96,
    fogCol: '#b8d6ef', lowSky: '#68aae4', fogDensity: 0.00001, exposure: 1.05,
    skyH: '#acd0ec', skyZ: '#2260a6', waterTint: '#074458',
  },
  afternoon: {
    hour: 17.0, elev: 38.5, azim: 223, turbidity: 1.82, rayleigh: 2.05, mie: 0.0024, mieG: 0.80,
    cloudCov: 0.45, cloudDens: 0.60, cloudElev: 0.49, skyExp: 0.185,
    sunCol: '#ffebd0', dlInt: 2.86, hemiSky: '#a9d0f5', hemiGnd: '#34422c', hemiInt: 0.86,
    fogCol: '#c4dcf0', lowSky: '#6daee5', fogDensity: 0.0000105, exposure: 1.05,
    skyH: '#b4d4ee', skyZ: '#2664a8', waterTint: '#074256',
  },
  sunset: {
    hour: 19.6, elev: 12.5, azim: 242, turbidity: 3.2, rayleigh: 2.55, mie: 0.0052, mieG: 0.85,
    cloudCov: 0.48, cloudDens: 0.58, cloudElev: 0.45, skyExp: 0.22,
    sunCol: '#ffb56e', dlInt: 2.55, hemiSky: '#efd0bc', hemiGnd: '#303828', hemiInt: 0.84,
    fogCol: '#e2bc98', lowSky: '#c7a49c', fogDensity: 0.0000128, exposure: 1.08,
    skyH: '#e0b998', skyZ: '#2a5086', waterTint: '#072f42',
  },
  // Mode Cinéma « GTA 6 / Vice City Golden Hour » : soleil bas ambré, ombres bleutées profondes, brume dorée & eau émeraude
  cinema: {
    hour: 18.75, elev: 14.5, azim: 236, turbidity: 3.4, rayleigh: 2.65, mie: 0.0062, mieG: 0.86,
    cloudCov: 0.56, cloudDens: 0.72, cloudElev: 0.46, skyExp: 0.23,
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
  scene.add(skyObj);

  // Separate sky-only scene for PMREM atmospheric IBL generation (sun disc hidden per Sky.js docs to avoid fireflies)
  const skyEnvScene = new THREE.Scene();
  const skyEnvObj = makeSky(0, false);
  skyEnvScene.add(skyEnvObj);
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let envRT = null;

  const dl = new THREE.DirectionalLight('#fff6e8', 2.75);
  dl.castShadow = true;
  const shadowSize = integrated ? 1024 : 2048;
  dl.shadow.mapSize.set(shadowSize, shadowSize);
  dl.shadow.camera.near = 180;
  dl.shadow.camera.far = 3800;
  dl.shadow.bias = -0.00028;
  dl.shadow.normalBias = 0.085;
  scene.add(dl, dl.target);

  let shadowFocusX = 1e9, shadowFocusZ = 1e9, shadowExtent = 0, shadowSunKey = '', lastShadowT = -1e9;
  const updateShadowFocus = (camPos, targetPos, force = false) => {
    // Ne jamais basculer dl.castShadow : changer USE_SHADOWMAP recompile tous les shaders de la scène.
    // Au-dessus de 4200 m, on saute simplement la mise à jour (shadowMap.autoUpdate === false).
    if (!force && camPos.y >= 4200) return;
    const now = performance.now();
    if (!force && now - lastShadowT < 240) return;
    const dist = Math.hypot(camPos.x - targetPos.x, camPos.y, camPos.z - targetPos.z);
    // Paliers discrets de rayon d'ombre (ultra-net en vue plage/balade/bourg < 260 m, large en panoramique)
    const wantExt = dist < 110 ? 95 : dist < 260 ? 200 : dist < 560 ? 420 : dist < 1100 ? 760 : 1220;
    const snap = Math.max(8, Math.round(wantExt * 0.22));
    const sx = Math.round(targetPos.x / snap) * snap;
    const sz = Math.round(targetPos.z / snap) * snap;
    const sk = `${sunVec.x.toFixed(3)},${sunVec.y.toFixed(3)},${sunVec.z.toFixed(3)}`;
    if (!force && sx === shadowFocusX && sz === shadowFocusZ && wantExt === shadowExtent && sk === shadowSunKey) return;
    shadowFocusX = sx; shadowFocusZ = sz; shadowExtent = wantExt; shadowSunKey = sk; lastShadowT = now;
    dl.target.position.set(sx, 0, sz);
    dl.target.updateMatrixWorld();
    dl.position.set(sx + sunVec.x * 1650, Math.max(240, sunVec.y * 1650), sz + sunVec.z * 1650);
    const sc = dl.shadow.camera;
    sc.left = -wantExt; sc.right = wantExt;
    sc.top = wantExt; sc.bottom = -wantExt;
    sc.updateProjectionMatrix();
    // NormalBias proportionnel à la taille d'un texel d'ombre (+ renfort rasant en golden hour) : supprime l'acné sur toitures sans décoller les ombres
    const texelWorld = (2 * wantExt) / shadowSize;
    const grazeBoost = 1.0 + Math.max(0, 0.35 - sunVec.y) * 1.1;
    dl.shadow.normalBias = THREE.MathUtils.clamp(texelWorld * 0.62 * grazeBoost, 0.055, 0.52);
    renderer.shadowMap.needsUpdate = true;
  };

  const hemi = new THREE.HemisphereLight('#cce4f8', '#384b31', 0.96);
  scene.add(hemi);

  const sunVec = new THREE.Vector3();
  const cTmpA = new THREE.Color();
  const cTmpB = new THREE.Color();
  let pmremTimer = null;

  const rebuildEnvMap = () => {
    // Sur GPU intégré, scene.environmentIntensity valait 0,022 (2 % quasi invisibles) mais imposait 8–12 lectures
    // CubeUV PMREM + calcul GGX sur 100 % des pixels de tous les MeshStandardMaterial (terrain, horizon, bâti, décors).
    if (integrated) {
      scene.environment = null;
      return;
    }
    const nextRT = pmrem.fromScene(skyEnvScene, 0.04, 0.1, 1000);
    if (envRT) envRT.dispose();
    envRT = nextRT;
    scene.environment = envRT.texture;
    // Three.js Sky outputs high HDR radiance (~10-50), so keep IBL intensity subtle to preserve deep forest & bathymetry contrast
    scene.environmentIntensity = 0.022;
    if (waterU.uEnvMap) waterU.uEnvMap.value = envRT.texture;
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
    syncSkyUniforms(skyEnvObj.material.uniforms, p);

    dl.position.set(
      (shadowFocusX < 1e8 ? shadowFocusX : 0) + sunVec.x * 1650,
      Math.max(240, sunVec.y * 1650),
      (shadowFocusZ < 1e8 ? shadowFocusZ : 0) + sunVec.z * 1650
    );
    dl.color.set(p.sunCol);
    dl.intensity = p.dlInt;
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

    if (skipEnv) return;
    if (immediateEnv) {
      if (pmremTimer) { clearTimeout(pmremTimer); pmremTimer = null; }
      rebuildEnvMap();
    } else if (!pmremTimer) {
      pmremTimer = setTimeout(() => { pmremTimer = null; rebuildEnvMap(); }, 120);
    }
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
      elev: 6 + dayArc * 44,
      azim: 85 + ((h - 6.5) / 14.0) * 185,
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
    if (pmremTimer) clearTimeout(pmremTimer);
    if (envRT) envRT.dispose();
    pmrem.dispose();
  };

  const setSkyAlpha = a => {
    skyObj.material.uniforms.uSkyAlpha.value = THREE.MathUtils.clamp(a, 0, 1);
  };

  const getFogDensity = () => curFogDensity;

  return { skyObj, dl, hemi, sunVec, fogColor: curFogCol, getFogDensity, applyPreset, applyHour, setSkyAlpha, updateClouds, updateShadowFocus, dispose };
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
