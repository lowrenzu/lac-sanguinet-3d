// Moteur partagé des maquettes 3D en coupe (ports.js, sanguinet.html, caton.js, gourgue.js) :
// - Chargeur suivi (wireframe + barre de progression + gunzip/DBS1 + WebP ImageBitmap)
// - Rampe bathymétrique officielle (DEPTH_STOPS, CanvasTexture 512×1, légende DOM)
// - Coque de coupe géologique (jupe stratigraphique, socle, surface d'eau, 4 parois vitrées, cadre)
// - Mise à jour synchronisée de la tranche d'eau (applyWaterSliceDelta)
import * as THREE from 'three';
import { GZ_DATA_RE, gunzipIfNeeded } from './maquettePerf.js';
import { applyStratigraphySkirtShader } from './maquetteUi.js';
import { mountLoadingWireframe } from './loadingWireframe.js';

export const DEFAULT_DEPTH_STOPS = [
  [0.0, '#ede0b2'], [0.7, '#b5e3cc'], [1.6, '#58c7cb'], [3.0, '#229ac2'],
  [5.5, '#126da8'], [9.0, '#0a4886'], [14.0, '#062b5f'], [22.0, '#03122c'],
];

/**
 * Chargeur suivi pour une maquette 3D : gère la silhouette wireframe, la barre #load-bar,
 * le téléchargement .gz + décodage DBS1 et le chargement des orthophotos WebP.
 */
export function createMaquetteLoader({ label = 'Chargement de la maquette…', focusBox } = {}) {
  const loadProg = { got: 0, total: 0, raf: 0 };
  const loadBar = document.querySelector('#load-bar > span');
  const loadMsg = document.getElementById('load-msg');
  const wireLoad = mountLoadingWireframe({ focusBox });

  const showLoadProg = () => {
    loadProg.raf = 0;
    if (!loadProg.total) return;
    const k = Math.min(0.99, loadProg.got / loadProg.total);
    wireLoad.setProgress(k);
    if (loadBar) loadBar.style.transform = `scaleX(${k})`;
    if (loadMsg) {
      const mo = v => (v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
      loadMsg.textContent = `${label} ${Math.round(k * 100)} % · ${mo(loadProg.got)} / ${mo(loadProg.total)} Mo`;
    }
  };

  const readTracked = async r => {
    const len = +r.headers.get('content-length') || 0;
    loadProg.total += len;
    const chunks = [];
    let n = 0;
    if (r.body) {
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        const before = n;
        n += value.length;
        loadProg.got += len ? Math.max(0, Math.min(n, len) - Math.min(before, len)) : value.length;
        if (!len) loadProg.total += value.length;
        if (!loadProg.raf) loadProg.raf = requestAnimationFrame(showLoadProg);
      }
    } else {
      const b = new Uint8Array(await r.arrayBuffer());
      chunks.push(b); n = b.length; loadProg.got += len ? Math.min(n, len) : n; if (!len) loadProg.total += n;
    }
    const out = new Uint8Array(n);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  };

  const fetchT = async url => {
    const gz = GZ_DATA_RE.test(url) && typeof DecompressionStream !== 'undefined';
    let r = gz ? await fetch(`${url}.gz`) : null;
    if (!r || !r.ok) r = await fetch(url);
    if (!r.ok) throw new Error(`${url} : ${r.status}`);
    const bytes = await gunzipIfNeeded(await readTracked(r));
    return new Response(bytes);
  };

  const loadOrtho = name => fetchT(`/data/${name}.webp`)
    .then(r => r.blob())
    .then(b => createImageBitmap(new Blob([b], { type: 'image/webp' })))
    .then(bmp => {
      const t = new THREE.Texture(bmp);
      t.needsUpdate = true;
      return t;
    });

  return { wireLoad, loadBar, fetchT, loadOrtho };
}

/**
 * Construit la rampe de couleurs bathymétriques (CanvasTexture 512×1 + depthToHex + légende DOM).
 */
export function createDepthRamp({
  dMax = 22,
  stops = DEFAULT_DEPTH_STOPS,
  ticks = [0, 3, 6, 10, 14, 22],
} = {}) {
  const rc = document.createElement('canvas');
  rc.width = 512;
  rc.height = 1;
  const rx = rc.getContext('2d', { willReadFrequently: true });
  const grd = rx.createLinearGradient(0, 0, 512, 0);
  stops.forEach(([d, c]) => grd.addColorStop(d / dMax, c));
  rx.fillStyle = grd;
  rx.fillRect(0, 0, 512, 1);
  const rampPx = rx.getImageData(0, 0, 512, 1).data;
  const rampTex = new THREE.CanvasTexture(rc);
  rampTex.colorSpace = THREE.SRGBColorSpace;
  rampTex.generateMipmaps = false;
  rampTex.minFilter = THREE.LinearFilter;
  rampTex.magFilter = THREE.LinearFilter;
  rampTex.wrapS = rampTex.wrapT = THREE.ClampToEdgeWrapping;
  rampTex.userData.shared = true;

  const depthToHex = d => {
    const idx = Math.min(511, Math.max(0, Math.round((d / dMax) * 511))) * 4;
    return `rgb(${rampPx[idx]}, ${rampPx[idx + 1]}, ${rampPx[idx + 2]})`;
  };

  const legendBar = document.getElementById('legend-bar');
  if (legendBar) {
    legendBar.style.background = `linear-gradient(90deg, ${stops.map(([d, c]) => `${c} ${(d / dMax * 100).toFixed(1)}%`).join(', ')})`;
  }
  const legendTicks = document.getElementById('legend-ticks');
  if (legendTicks) {
    legendTicks.replaceChildren(...ticks.map(d => {
      const sp = document.createElement('span');
      sp.style.left = `${(d / dMax * 100).toFixed(1)}%`;
      sp.textContent = `${d}`;
      return sp;
    }));
  }

  return { DMAX: dMax, DEPTH_STOPS: stops, rampTex, depthToHex };
}

/**
 * Configure une liste de textures d'orthophoto (flipY=false, sRGB, trilinéaire, anisotropie, shared).
 */
export function configureOrthoTextures(textures, maxAniso) {
  for (const t of textures) {
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = maxAniso;
    t.userData.shared = true;
  }
}

/**
 * Construit et ajoute à la scène les 5 maillages communs d'une maquette en coupe :
 * jupe stratigraphique, socle inférieur, surface d'eau, 4 parois vitrées graduées et cadre de vitrine.
 */
export function createMaquetteCutawayShell({
  scene,
  perim,
  edgeNormals,
  skirtBaseY = -42,
  capLen = 1,
  capWid = 1,
  capTheta = 0,
  capColor = '#0e1622',
  capPos = null,
  wnu,
  wnv,
  fillWaterTop = null,
  sunDir,
  waterAlpha,
  waterDelta,
  exag,
  rampTex,
  dMax = 22,
  waterTopOpts = {},
  waterWallOpts = {},
}) {
  // 1. Jupe géologique périphérique
  const skirtVertCount = perim.reduce((s, e) => s + e.length * 2, 0);
  const skirtPos = new Float32Array(skirtVertCount * 3);
  const skirtNrm = new Float32Array(skirtVertCount * 3);
  const skirtTop = new Float32Array(skirtVertCount);
  const skirtSd = new Float32Array(skirtVertCount);
  const skirtIdx = [];
  {
    let vOff = 0;
    for (let e = 0; e < 4; e++) {
      const ids = perim[e];
      const n = edgeNormals[e];
      for (let m = 0; m < ids.length; m++) {
        const topI = vOff + m * 2, botI = topI + 1;
        skirtNrm[topI * 3] = n.x; skirtNrm[topI * 3 + 1] = 0; skirtNrm[topI * 3 + 2] = n.z;
        skirtNrm[botI * 3] = n.x; skirtNrm[botI * 3 + 1] = 0; skirtNrm[botI * 3 + 2] = n.z;
        if (m < ids.length - 1) skirtIdx.push(topI, topI + 2, botI, botI, topI + 2, botI + 2);
      }
      vOff += ids.length * 2;
    }
  }
  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.BufferAttribute(skirtPos, 3));
  skirtGeo.setAttribute('normal', new THREE.BufferAttribute(skirtNrm, 3));
  skirtGeo.setAttribute('aTop', new THREE.BufferAttribute(skirtTop, 1));
  skirtGeo.setAttribute('aSd', new THREE.BufferAttribute(skirtSd, 1));
  skirtGeo.setIndex(skirtIdx);
  const skirtU = { uBaseY: { value: skirtBaseY } };
  const skirtMat = new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide,
  });
  applyStratigraphySkirtShader(skirtMat, skirtU);
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  scene.add(skirtMesh);

  // 2. Socle inférieur
  const capGeo = new THREE.PlaneGeometry(capLen, capWid);
  capGeo.rotateX(Math.PI / 2);
  if (capTheta) capGeo.rotateY(-capTheta);
  const capMesh = new THREE.Mesh(
    capGeo,
    new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.96, metalness: 0.02 }),
  );
  if (capPos) capMesh.position.set(capPos[0], capPos[1], capPos[2]);
  scene.add(capMesh);

  // 3. Surface d'eau transparente animée
  const wtVertCount = (wnu + 1) * (wnv + 1);
  const wtPos = new Float32Array(wtVertCount * 3);
  const wtDep = new Float32Array(wtVertCount);
  const wtSdf = new Float32Array(wtVertCount);
  if (fillWaterTop) fillWaterTop(wtPos, wtDep, wtSdf);
  const wtIdx = [];
  for (let j = 0; j < wnv; j++) {
    for (let i = 0; i < wnu; i++) {
      const a = j * (wnu + 1) + i, b = a + 1, c = a + (wnu + 1), d = c + 1;
      wtIdx.push(a, c, b, b, c, d);
    }
  }
  const waterTopGeo = new THREE.BufferGeometry();
  waterTopGeo.setAttribute('position', new THREE.BufferAttribute(wtPos, 3));
  waterTopGeo.setAttribute('aDepth', new THREE.BufferAttribute(wtDep, 1));
  waterTopGeo.setAttribute('aSdf', new THREE.BufferAttribute(wtSdf, 1));
  waterTopGeo.setIndex(wtIdx);

  const {
    hasNat = false,
    sdfCut = -1.2,
    depCut = 0.03,
    freqX = 0.16,
    freqZ = 0.14,
    freqD = 0.24,
    speedZ = 0.9,
    speedD = 1.4,
    normAmp = 0.016,
    fresnelPow = 3.0,
    shallowCol = 'vec3(0.32, 0.82, 0.86)',
    deepCol = 'vec3(0.06, 0.34, 0.54)',
    colDepLo = 0.25,
    colDepHi = 5.5,
    skyCol = 'vec3(0.78, 0.94, 1.0)',
    shoreSdfHi = 2.5,
    shoreDepHi = 0.22,
    alphaBase = 0.20,
    alphaDepHi = 5.5,
    alphaFresnel = 0.34,
    alphaMax = 0.86,
  } = waterTopOpts;

  const waterTopU = {
    uAlpha: { value: waterAlpha },
    uWaterDelta: { value: waterDelta },
    uSunDir: { value: sunDir.clone() },
    uTime: { value: 0 },
    ...(hasNat ? { uNat: { value: 0 } } : {}),
  };
  const waterTopMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: waterTopU,
    vertexShader: `
      attribute float aDepth;
      attribute float aSdf;
      varying vec3 vW;
      varying float vDepth;
      varying float vSdf;
      void main() {
        vDepth = aDepth; vSdf = aSdf;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uAlpha, uWaterDelta, uTime${hasNat ? ', uNat' : ''};
      uniform vec3 uSunDir;
      varying vec3 vW;
      varying float vDepth;
      varying float vSdf;
      vec3 srgbToLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
      void main() {
        float dep = vDepth + uWaterDelta;
        if (vSdf < ${sdfCut.toFixed(2)} || dep <= ${depCut.toFixed(2)} || uAlpha <= 0.01) discard;
        vec3 V = normalize(cameraPosition - vW);
        float r1 = sin(vW.x * ${freqX} + uTime * 1.1) * cos(vW.z * ${freqZ} - uTime * ${speedZ});
        float r2 = sin((vW.x + vW.z) * ${freqD} - uTime * ${speedD});
        vec3 N = normalize(vec3((r1 + r2) * ${normAmp}, 1.0, (r1 - r2) * ${normAmp}));
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), ${fresnelPow.toFixed(1)});
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0) * 0.65;
        vec3 shallowCol = srgbToLin(${shallowCol});
        vec3 deepCol = srgbToLin(${deepCol});
        ${hasNat ? 'shallowCol = mix(shallowCol, srgbToLin(vec3(0.22, 0.46, 0.48)), uNat); deepCol = mix(deepCol, srgbToLin(vec3(0.05, 0.18, 0.30)), uNat);' : ''}
        vec3 col = mix(shallowCol, deepCol, smoothstep(${colDepLo.toFixed(2)}, ${colDepHi.toFixed(1)}, dep));
        col = mix(col, srgbToLin(${skyCol}), fresnel * 0.55) + srgbToLin(vec3(1.0, 0.97, 0.90)) * spec;
        float shoreFade = smoothstep(${sdfCut.toFixed(2)}, ${shoreSdfHi.toFixed(1)}, vSdf) * smoothstep(${depCut.toFixed(2)}, ${shoreDepHi.toFixed(2)}, dep);
        float a = clamp((${alphaBase.toFixed(2)} + 0.42 * smoothstep(0.0, ${alphaDepHi.toFixed(1)}, dep) + fresnel * ${alphaFresnel.toFixed(2)}) * uAlpha, 0.0, ${alphaMax.toFixed(2)}) * shoreFade;
        ${hasNat ? 'a *= mix(1.0, 0.35, uNat);' : ''}
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const waterTopMesh = new THREE.Mesh(waterTopGeo, waterTopMat);
  waterTopMesh.renderOrder = 2;
  scene.add(waterTopMesh);

  // 4. Quatre parois d'eau vitrées (aquarium gradué 1 m / 5 m)
  const wWallPos = new Float32Array(skirtVertCount * 3);
  const wWallNrm = new Float32Array(skirtVertCount * 3);
  const wWallUv = new Float32Array(skirtVertCount * 2);
  const wWallIdx = [];
  {
    let vOff = 0;
    for (let e = 0; e < 4; e++) {
      const ids = perim[e];
      const n = edgeNormals[e];
      for (let m = 0; m < ids.length; m++) {
        const topI = vOff + m * 2, botI = topI + 1;
        wWallNrm[topI * 3] = n.x; wWallNrm[topI * 3 + 1] = 0; wWallNrm[topI * 3 + 2] = n.z;
        wWallNrm[botI * 3] = n.x; wWallNrm[botI * 3 + 1] = 0; wWallNrm[botI * 3 + 2] = n.z;
        wWallUv[topI * 2] = m / (ids.length - 1); wWallUv[topI * 2 + 1] = 1.0;
        wWallUv[botI * 2] = m / (ids.length - 1); wWallUv[botI * 2 + 1] = 0.0;
        if (m < ids.length - 1) wWallIdx.push(topI, topI + 2, botI, botI, topI + 2, botI + 2);
      }
      vOff += ids.length * 2;
    }
  }
  const waterWallGeo = new THREE.BufferGeometry();
  waterWallGeo.setAttribute('position', new THREE.BufferAttribute(wWallPos, 3));
  waterWallGeo.setAttribute('normal', new THREE.BufferAttribute(wWallNrm, 3));
  waterWallGeo.setAttribute('uv', new THREE.BufferAttribute(wWallUv, 2));
  waterWallGeo.setIndex(wWallIdx);

  const {
    meniscusCol = 'vec3(0.86, 0.97, 1.0)',
    alphaBase: wallAlphaBase = 0.30,
    alphaMax: wallAlphaMax = 0.88,
  } = waterWallOpts;

  const waterWallU = {
    uAlpha: { value: waterAlpha },
    uSunDir: { value: sunDir.clone() },
    uWaterY: { value: 0 },
    uExag: { value: exag },
    uRamp: { value: rampTex },
    uDMax: { value: dMax },
  };
  const waterWallMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: waterWallU,
    vertexShader: `
      varying vec3 vW; varying vec3 vN; varying vec2 vUv;
      void main() {
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uAlpha, uWaterY, uExag, uDMax;
      uniform sampler2D uRamp;
      varying vec3 vW; varying vec3 vN; varying vec2 vUv;
      vec3 srgbToLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
      void main() {
        if (uAlpha <= 0.01) discard;
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = gl_FrontFacing ? vN : -vN;
        float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);
        float d = max((uWaterY - vW.y) / max(uExag, 0.1), 0.0);
        vec3 col = texture2D(uRamp, vec2(clamp(d / uDMax, 0.0, 1.0), 0.5)).rgb;
        col = mix(col, srgbToLin(vec3(0.34, 0.82, 0.90)), 0.18);
        float fd = max(fwidth(d), 1e-4);
        float m1 = 1.0 - smoothstep(0.6, 1.6, abs(fract(d + 0.5) - 0.5) / fd);
        float m5 = 1.0 - smoothstep(0.8, 2.0, abs(fract(d / 5.0 + 0.5) - 0.5) * 5.0 / fd);
        float ticks = max(m1 * 0.45, m5 * 0.8) * step(0.4, d) * (1.0 - smoothstep(0.3, 0.7, fd));
        col = mix(col, srgbToLin(vec3(0.92, 0.98, 1.0)), ticks);
        float meniscus = smoothstep(0.955, 1.0, vUv.y);
        col = mix(col, srgbToLin(${meniscusCol}), meniscus * 0.85 + fresnel * 0.35);
        float sideGlow = smoothstep(0.992, 1.0, abs(vUv.x * 2.0 - 1.0)) * 0.35;
        col += srgbToLin(vec3(0.45, 0.82, 0.98)) * sideGlow;
        float a = clamp((${wallAlphaBase.toFixed(2)} + 0.34 * fresnel + meniscus * 0.32 + sideGlow + ticks * 0.35) * uAlpha, 0.0, ${wallAlphaMax.toFixed(2)});
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const waterWallMesh = new THREE.Mesh(waterWallGeo, waterWallMat);
  waterWallMesh.renderOrder = 3;
  scene.add(waterWallMesh);

  // 5. Cadre de vitrine translucide
  const framePts = new Float32Array(12 * 2 * 3);
  const frameGeo = new THREE.BufferGeometry();
  frameGeo.setAttribute('position', new THREE.BufferAttribute(framePts, 3));
  const frameLines = new THREE.LineSegments(
    frameGeo,
    new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.28 }),
  );
  frameLines.renderOrder = 4;
  scene.add(frameLines);

  return {
    skirtGeo, skirtPos, skirtTop, skirtSd, skirtU, skirtMat, skirtMesh,
    capGeo, capMesh,
    waterTopGeo, wtPos, wtDep, wtSdf, waterTopU, waterTopMat, waterTopMesh,
    waterWallGeo, wWallPos, waterWallU, waterWallMat, waterWallMesh,
    frameGeo, framePts, frameLines,
  };
}

/**
 * Construit le callback `applyWaterSliceDelta(d)` qui met à jour la hauteur du plan d'eau
 * et le sommet des 4 parois vitrées en une passe légère (utilisé pendant les transitions de niveau/mode).
 */
export function createWaterSliceUpdater({
  perim,
  terrainGeo,
  tPos,
  tSdf,
  waterTopMesh,
  waterWallGeo,
  waterWallU,
  waterTopU,
  bedU,
  getExag,
  landScale,
  eps = 0.03,
}) {
  return d => {
    const ex = getExag();
    const wy = d >= 0 ? d * landScale(ex) : d * ex;
    waterTopMesh.position.y = wy;
    waterWallU.uWaterY.value = wy;
    bedU.uWaterDelta.value = d;
    waterTopU.uWaterDelta.value = d;
    const posAttr = terrainGeo.attributes.position;
    const wAttr = waterWallGeo.attributes.position;
    let vOff = 0;
    for (let e = 0; e < 4; e++) {
      const ids = perim[e];
      for (let m = 0; m < ids.length; m++) {
        const k = ids[m];
        const wx = tPos[k * 3], ty = posAttr.getY(k), wz = tPos[k * 3 + 2];
        const topI = vOff + m * 2, botI = topI + 1;
        const isWet = tSdf[k] > -1.0 && ty < wy - eps;
        wAttr.setXYZ(topI, wx, isWet ? wy : ty, wz);
        wAttr.setXYZ(botI, wx, ty, wz);
      }
      vOff += ids.length * 2;
    }
    wAttr.needsUpdate = true;
  };
}
