import * as THREE from 'three/webgpu';
import {
  pass, mrt, normalView, screenUV, builtinAOContext,
  uniform, texture, time, positionWorld, cameraPosition,
  vec2, vec3, vec4, float, mix, clamp, max, dot, pow, reflect, normalize, smoothstep,
} from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { attachMeshoptOnDemand } from './landmarks.js';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';

const container = document.getElementById('app');
const statsEl = document.getElementById('stats');
const badgeEl = document.getElementById('backend-badge');
window.addEventListener('error', e => {
  statsEl.innerHTML = `<span class="err">Erreur : ${e.message}</span>`;
});
window.addEventListener('unhandledrejection', e => {
  statsEl.innerHTML = `<span class="err">Erreur : ${e.reason?.message || e.reason}</span>`;
});

// ---------- 1. Renderer WebGPU (bascule WebGL2 auto si navigateur sans WebGPU) ----------
const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.88;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
container.appendChild(renderer.domElement);
await renderer.init();

const isWebGPU = Boolean(renderer.backend?.isWebGPUBackend);
badgeEl.textContent = isWebGPU ? 'WebGPU · TSL' : 'WebGL2 · TSL';
badgeEl.classList.add(isWebGPU ? 'gpu' : 'gl');

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#c6dcf0', 0.000045);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.8, 45000);
camera.position.set(-48, 30, 58);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.maxPolarAngle = Math.PI * 0.492;
controls.minDistance = 6;
controls.maxDistance = 12000;
controls.target.set(0, 7, 0);
controls.update();

// ---------- 2. Ciel physique SkyMesh + PMREM + Soleil & Ombres dynamiques ----------
const sky = new SkyMesh();
sky.scale.setScalar(30000);
sky.turbidity.value = 2.2;
sky.rayleigh.value = 1.65;
sky.mieCoefficient.value = 0.004;
sky.mieDirectionalG.value = 0.82;
scene.add(sky);

const hemi = new THREE.HemisphereLight('#cfe6fb', '#4b5542', 0.55);
scene.add(hemi);

const sun = new THREE.DirectionalLight('#fff2dc', 2.45);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.00045;
sun.shadow.normalBias = 0.035;
sun.shadow.camera.near = 20;
sun.shadow.camera.far = 2200;
scene.add(sun);
scene.add(sun.target);

const uSunDir = uniform(new THREE.Vector3(0.5, 0.6, 0.5));
const uSunCol = uniform(new THREE.Color('#fff4e0'));
const uSkyH = uniform(new THREE.Color('#c8e1f5'));
const uSkyZ = uniform(new THREE.Color('#2460a8'));

const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;
const sunVec = new THREE.Vector3();

function applySunHour(hour) {
  const t = (hour - 6.0) / 14.0;
  const elevDeg = Math.max(6, Math.sin(Math.max(0.05, Math.min(0.95, t)) * Math.PI) * 52);
  const azimDeg = 92 + t * 165;
  const phi = THREE.MathUtils.degToRad(90 - elevDeg);
  const theta = THREE.MathUtils.degToRad(azimDeg);
  sunVec.setFromSphericalCoords(1, phi, theta);
  sky.sunPosition.value.copy(sunVec);
  uSunDir.value.copy(sunVec);

  const warm = 1 - Math.min(1, (elevDeg - 6) / 28);
  sun.color.setHSL(0.095 - warm * 0.03, 0.35 + warm * 0.55, 0.96 - warm * 0.12);
  sun.intensity = 2.05 + (1 - warm) * 0.60;
  hemi.intensity = 0.48 + (1 - warm) * 0.22;
  uSunCol.value.copy(sun.color);

  const fogCol = new THREE.Color().setHSL(0.57 - warm * 0.48, 0.42 - warm * 0.05, 0.84 - warm * 0.1);
  scene.fog.color.copy(fogCol);
  uSkyH.value.copy(fogCol);
  uSkyZ.value.setHSL(0.59, 0.64, 0.40 - warm * 0.08);
  sky.turbidity.value = 1.8 + warm * 2.6;
  sky.rayleigh.value = 1.55 + warm * 1.1;

  const hInt = Math.floor(hour);
  const mInt = Math.round((hour - hInt) * 60);
  document.getElementById('lbl-hour').textContent = `${hInt}h${String(mInt).padStart(2, '0')}`;
}

function rebuildEnvMap() {
  try {
    sky.showSunDisc.value = false;
    const nextRT = pmrem.fromScene(sky, 0.03);
    sky.showSunDisc.value = true;
    scene.environment = nextRT.texture;
    scene.environmentIntensity = 0.75;
    if (envRT) envRT.dispose();
    envRT = nextRT;
  } catch (e) {
    console.warn('[PMREM]', e);
  }
}

applySunHour(16.75);
rebuildEnvMap();

function updateDynamicShadows() {
  const dist = camera.position.distanceTo(controls.target);
  const half = THREE.MathUtils.clamp(dist * 0.95, 75, 420);
  const cam = sun.shadow.camera;
  if (Math.abs(cam.right - half) > 8) {
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half;
    cam.updateProjectionMatrix();
  }
  sun.target.position.copy(controls.target);
  sun.position.copy(controls.target).addScaledVector(sunVec, 650);
}

// ---------- 3. Textures procédurales PBR (crépi, tuiles canal, normal map océanique) ----------
function makeProceduralPBR(kind) {
  const N = 256;
  const cvN = document.createElement('canvas'); cvN.width = cvN.height = N;
  const ctxN = cvN.getContext('2d');
  const imgN = ctxN.createImageData(N, N);
  const cvR = document.createElement('canvas'); cvR.width = cvR.height = N;
  const ctxR = cvR.getContext('2d');
  const imgR = ctxR.createImageData(N, N);

  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      let val = 0;
      if (kind === 'roof') {
        const wave = Math.sin(u * Math.PI * 2 * 16) * 0.5 + 0.5;
        const row = (v * 10) % 1;
        const step = Math.pow(row, 0.55) * 0.45;
        val = wave * 0.65 + step * 0.35;
      } else {
        const a = Math.sin(u * Math.PI * 14 + Math.cos(v * Math.PI * 10)) * 0.25;
        const b = Math.sin((u * 31 + v * 27) * Math.PI) * 0.15;
        const c = Math.sin((u * 67 - v * 53) * Math.PI) * 0.12;
        val = 0.5 + a + b + c;
      }
      h[y * N + x] = val;
    }
  }
  const strength = kind === 'roof' ? 3.2 : 1.35;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const hL = h[y * N + ((x - 1 + N) % N)];
      const hR = h[y * N + ((x + 1) % N)];
      const hD = h[((y - 1 + N) % N) * N + x];
      const hU = h[((y + 1) % N) * N + x];
      const nx = (hL - hR) * strength;
      const ny = (hD - hU) * strength;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const p4 = (y * N + x) * 4;
      imgN.data[p4]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
      imgN.data[p4 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      imgN.data[p4 + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      imgN.data[p4 + 3] = 255;

      const rough = kind === 'roof'
        ? 170 + Math.round((1 - h[y * N + x]) * 65)
        : 195 + Math.round(h[y * N + x] * 45);
      imgR.data[p4] = imgR.data[p4 + 1] = imgR.data[p4 + 2] = Math.min(255, rough);
      imgR.data[p4 + 3] = 255;
    }
  }
  ctxN.putImageData(imgN, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  const nTex = new THREE.CanvasTexture(cvN);
  nTex.wrapS = nTex.wrapT = THREE.RepeatWrapping;
  nTex.repeat.set(kind === 'roof' ? 6 : 8, kind === 'roof' ? 6 : 8);
  const rTex = new THREE.CanvasTexture(cvR);
  rTex.wrapS = rTex.wrapT = THREE.RepeatWrapping;
  rTex.repeat.copy(nTex.repeat);
  return { normalMap: nTex, roughnessMap: rTex };
}

function makeOceanNormalTexture() {
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  const waves = [
    [ 2,  1, 0.24, 0.4], [-1,  3, 0.21, 1.7], [ 3, -2, 0.19, 2.9], [-3, -1, 0.17, 4.1],
    [ 5,  2, 0.13, 0.8], [-4,  5, 0.12, 2.2], [ 6, -4, 0.11, 3.6], [-6, -3, 0.10, 5.0],
    [ 2,  7, 0.09, 1.3], [-7,  2, 0.085, 4.5], [ 8,  5, 0.075, 2.6], [-5, -8, 0.07, 0.2],
    [11,  4, 0.055, 1.9], [-9, 10, 0.05, 3.3], [13, -7, 0.045, 4.8], [-12, -9, 0.04, 0.7],
  ];
  const invN = (Math.PI * 2) / N;
  for (let y = 0; y < N; y++) {
    const v = y * invN;
    for (let x = 0; x < N; x++) {
      const u = x * invN;
      let dhdu = 0, dhdv = 0;
      for (let i = 0; i < waves.length; i++) {
        const [kx, kz, amp, ph] = waves[i];
        const th = kx * u + kz * v + ph;
        const d = amp * Math.cos(th + 0.28 * Math.sin(th));
        dhdu += d * kx;
        dhdv += d * kz;
      }
      const nx = -dhdu * 0.28, nz = -dhdv * 0.28, ny = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * N + x) * 4;
      data[idx]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const pbrPlaster = makeProceduralPBR('plaster');
const pbrRoof = makeProceduralPBR('roof');
const oceanNormalTex = makeOceanNormalTexture();

// ---------- 4. Pipeline Post-Processing WebGPU + GTAO ----------
let renderPipeline = null;
let aoPass = null;
let aoTex = null;
let scenePass = null;
let gtaoEnabled = true;
let aoOnlyMode = false;

try {
  renderPipeline = new THREE.RenderPipeline(renderer);
  const prePass = pass(scene, camera);
  prePass.setMRT(mrt({ output: normalView }));
  const prePassNormal = prePass.getTextureNode();
  const prePassDepth = prePass.getTextureNode('depth');

  scenePass = pass(scene, camera);

  aoPass = ao(prePassDepth, prePassNormal, camera);
  aoPass.resolutionScale = 0.75;
  aoPass.radius.value = 1.8;
  aoPass.scale.value = 1.35;
  aoPass.distanceExponent.value = 1.4;
  aoPass.thickness.value = 1.5;
  aoTex = aoPass.getTextureNode();

  scenePass.contextNode = builtinAOContext(aoTex.sample(screenUV).r);
  renderPipeline.outputNode = scenePass;
} catch (e) {
  console.warn('[GTAO pipeline fallback]', e);
  renderPipeline = null;
  gtaoEnabled = false;
}

function updatePipelineMode() {
  if (!renderPipeline || !scenePass || !aoTex) return;
  if (aoOnlyMode) {
    renderPipeline.outputNode = vec4(vec3(aoTex.sample(screenUV).r), float(1.0));
  } else if (gtaoEnabled) {
    scenePass.contextNode = builtinAOContext(aoTex.sample(screenUV).r);
    renderPipeline.outputNode = scenePass;
  } else {
    scenePass.contextNode = null;
    renderPipeline.outputNode = scenePass;
  }
  renderPipeline.needsUpdate = true;
}

// ---------- 5. Lac 3D + Relief bathymétrique + Eau océanique TSL ----------
const OX = 4905.4, OZ = -328.2;
const lakeGroup = new THREE.Group();
scene.add(lakeGroup);
let lakeWaterMesh = null;
let sampleLakeY = () => 6.0;

async function fetchBin(basePath) {
  let r = await fetch(`${basePath}.gz`);
  const ct = r.headers.get('content-type') || '';
  if (!r.ok || ct.includes('text/html')) {
    r = await fetch(basePath);
  }
  if (!r.ok) throw new Error(`${r.status} ${basePath}`);
  const ab = await r.arrayBuffer();
  const u8 = new Uint8Array(ab);
  // Décompresse uniquement si les octets magiques gzip (0x1f 0x8b) sont présents
  if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    return await new Response(new Blob([ab]).stream().pipeThrough(ds)).arrayBuffer();
  }
  return ab;
}

async function buildLakeAndWater() {
  const [lkBuf, dBuf, rBuf, sBuf] = await Promise.all([
    fetchBin('/data/lake.json'),
    fetchBin('/data/depth_u16.bin'),
    fetchBin('/data/relief_u16.bin'),
    fetchBin('/data/sdf_i16.bin'),
  ]);
  const meta = JSON.parse(new TextDecoder().decode(lkBuf));
  const depRaw = new Uint16Array(dBuf);
  const relRaw = new Uint16Array(rBuf);
  const sdfRaw = new Int16Array(sBuf);
  const { nx, nz, cell, xmin, zmin, scale } = meta;
  const evalY = (i, j) => {
    const idx = j * nx + i;
    const sd = sdfRaw[idx] * 0.1;
    if (sd > 0) return -(depRaw[idx] / scale);
    const rv = relRaw[idx];
    return rv >= 60000 ? 4.6 : Math.min(48, rv / 100);
  };
  sampleLakeY = (wx, wz) => {
    const fi = (wx - xmin) / cell, fj = (wz - zmin) / cell;
    const i = Math.max(0, Math.min(nx - 2, Math.floor(fi)));
    const j = Math.max(0, Math.min(nz - 2, Math.floor(fj)));
    const tx = Math.max(0, Math.min(1, fi - i));
    const tz = Math.max(0, Math.min(1, fj - j));
    const y00 = evalY(i, j), y10 = evalY(i + 1, j), y01 = evalY(i, j + 1), y11 = evalY(i + 1, j + 1);
    return (y00 * (1 - tx) + y10 * tx) * (1 - tz) + (y01 * (1 - tx) + y11 * tx) * tz;
  };

  const S = 3;
  const gx = Math.floor((nx - 1) / S) + 1;
  const gz = Math.floor((nz - 1) / S) + 1;
  const pos = new Float32Array(gx * gz * 3);
  const col = new Float32Array(gx * gz * 3);
  const uvs = new Float32Array(gx * gz * 2);
  const tmpC = new THREE.Color();
  const x0W = -10742.551563109955, z0W = -11182.223320765146, Ww = 21470, Dw = 22350;
  let ptr = 0, uptr = 0;
  for (let jj = 0; jj < gz; jj++) {
    const j = Math.min(nz - 1, jj * S);
    const wz = zmin + j * cell;
    for (let ii = 0; ii < gx; ii++) {
      const i = Math.min(nx - 1, ii * S);
      const wx = xmin + i * cell;
      const y = evalY(i, j);
      pos[ptr] = wx - OX;
      pos[ptr + 1] = y;
      pos[ptr + 2] = wz - OZ;
      if (y < 0) {
        const d = Math.min(1, -y / 20);
        tmpC.setRGB(0.86 * (1 - d) + 0.06 * d, 0.78 * (1 - d) + 0.22 * d, 0.56 * (1 - d) + 0.42 * d);
      } else {
        tmpC.setRGB(1, 1, 1);
      }
      col[ptr] = tmpC.r; col[ptr + 1] = tmpC.g; col[ptr + 2] = tmpC.b;
      uvs[uptr] = (wx - x0W) / Ww;
      uvs[uptr + 1] = (wz - z0W) / Dw;
      ptr += 3; uptr += 2;
    }
  }
  const indices = new Uint32Array((gx - 1) * (gz - 1) * 6);
  let k = 0;
  for (let jj = 0; jj < gz - 1; jj++) {
    for (let ii = 0; ii < gx - 1; ii++) {
      const a = jj * gx + ii, b = a + 1, c = a + gx, d = c + 1;
      indices[k++] = a; indices[k++] = c; indices[k++] = b;
      indices[k++] = b; indices[k++] = c; indices[k++] = d;
    }
  }
  const lakeGeo = new THREE.BufferGeometry();
  lakeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  lakeGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  lakeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  lakeGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  lakeGeo.computeVertexNormals();

  const wideTex = new THREE.TextureLoader().load('/data/ortho_wide.webp');
  wideTex.flipY = false;
  wideTex.colorSpace = THREE.SRGBColorSpace;
  wideTex.anisotropy = 8;

  const lakeMat = new THREE.MeshStandardNodeMaterial({
    map: wideTex,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.receiveShadow = true;
  lakeGroup.add(lakeMesh);

  // Eau océanique en TSL (3 couches croisées de normal map + Fresnel + scintillement GGX)
  const waterGeo = new THREE.PlaneGeometry((nx - 1) * cell, (nz - 1) * cell);
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const wpXZ = positionWorld.xz;
  const uv1 = wpXZ.div(85.0).add(vec2(0.012, 0.009).mul(time));
  const uv2 = vec2(
    wpXZ.x.mul(0.82).sub(wpXZ.y.mul(0.57)),
    wpXZ.x.mul(0.57).add(wpXZ.y.mul(0.82))
  ).div(29.0).add(vec2(-0.017, 0.014).mul(time));
  const uv3 = vec2(
    wpXZ.x.mul(0.45).add(wpXZ.y.mul(0.89)),
    wpXZ.x.mul(-0.89).add(wpXZ.y.mul(0.45))
  ).div(11.0).add(vec2(0.022, -0.019).mul(time));

  const n1 = texture(oceanNormalTex, uv1).rgb.mul(2.0).sub(1.0);
  const n2 = texture(oceanNormalTex, uv2).rgb.mul(2.0).sub(1.0);
  const n3 = texture(oceanNormalTex, uv3).rgb.mul(2.0).sub(1.0);
  const slope = n1.xz.mul(0.48).add(n2.xz.mul(0.36)).add(n3.xz.mul(0.22)).mul(0.26);
  const N = normalize(vec3(slope.x, float(1.0), slope.y));

  const V = normalize(cameraPosition.sub(positionWorld));
  const cosT = max(dot(N, V), 0.0);
  const fresnel = float(0.02).add(float(0.98).mul(pow(float(1.0).sub(cosT), 5.0)));

  const R = reflect(V.negate(), N);
  const skyRefl = mix(uSkyH, uSkyZ, pow(clamp(R.y, 0.0, 1.0), 0.52));

  const H = normalize(V.add(uSunDir));
  const NoH = max(dot(N, H), 0.0);
  const glint = pow(NoH, 380.0).mul(1.6).add(pow(NoH, 42.0).mul(0.22));
  const sunSparkle = uSunCol.mul(glint.div(glint.mul(0.32).add(1.0)));

  const waterBody = vec3(0.03, 0.28, 0.36);
  const finalWaterCol = mix(waterBody, skyRefl, clamp(fresnel.mul(1.35), 0.0, 0.94)).add(sunSparkle);
  const finalWaterAlpha = clamp(float(0.46).add(fresnel.mul(0.55)).add(glint.mul(0.28)), 0.0, 0.94);

  waterMat.colorNode = finalWaterCol;
  waterMat.opacityNode = finalWaterAlpha;

  lakeWaterMesh = new THREE.Mesh(waterGeo, waterMat);
  lakeWaterMesh.position.set(xmin + (nx - 1) * cell * 0.5 - OX, 0, zmin + (nz - 1) * cell * 0.5 - OZ);
  lakeWaterMesh.renderOrder = 2;
  lakeGroup.add(lakeWaterMesh);
}

// ---------- 6. Chargement des modèles réels de Sanguinet + PBR architectural TSL ----------
const dracoLoader = new DRACOLoader().setDecoderPath('/draco/');
const gltfLoader = attachMeshoptOnDemand(new GLTFLoader().setDRACOLoader(dracoLoader));

const palette = {
  stone: '#e6dfd0', roof: '#b54e2c', woodh: '#6c4b32', paint: '#eee9df',
  glass: '#1f4568', metal: '#3e4c5e', ground: '#bdb7a8', floor: '#cbc5b8', misc: '#cfc8ba',
};

function upgradeArchitecturalMaterials(root, baseY) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (!o.geometry?.attributes?.normal) o.geometry.computeVertexNormals();
    const hasVC = Boolean(o.geometry?.attributes?.color);
    const name = (o.name || '').toLowerCase();
    const isGlass = name.includes('glass') || name.includes('vitr');
    const isRoof = name.includes('roof') || name.includes('toit');
    const isMetal = name.includes('metal') || name.includes('zinc');

    const mat = new THREE.MeshStandardNodeMaterial({
      color: hasVC ? '#ffffff' : (palette[name] || palette.misc),
      vertexColors: hasVC,
      roughness: isGlass ? 0.08 : isMetal ? 0.32 : isRoof ? 0.82 : 0.88,
      metalness: isGlass ? 0.25 : isMetal ? 0.65 : 0.03,
      envMapIntensity: isGlass ? 1.85 : isMetal ? 1.25 : 0.85,
      side: THREE.DoubleSide,
    });

    if (isRoof) {
      mat.normalMap = pbrRoof.normalMap;
      mat.normalScale = new THREE.Vector2(0.42, 0.42);
      mat.roughnessMap = pbrRoof.roughnessMap;
    } else if (!isGlass && !isMetal) {
      mat.normalMap = pbrPlaster.normalMap;
      mat.normalScale = new THREE.Vector2(0.18, 0.18);
      mat.roughnessMap = pbrPlaster.roughnessMap;
      const hAboveGround = positionWorld.y.sub(float(baseY));
      const footAO = mix(float(0.76), float(1.0), smoothstep(float(0.0), float(2.2), hAboveGround));
      mat.aoNode = footAO;
    }
    o.material = mat;
  });
}

let totalTris = 0;
async function loadSanguinetBuildings() {
  const items = [
    { file: 'mairie_sanguinet.glb',     x: 0,      z: 0,       wx: 4905.4, wz: -328.2,  rotY: 0 },
    { file: 'rue_grands_lacs.glb',      x: -105.4, z: 193.2,   wx: 4800.0, wz: -135.0,  rotY: 0 },
    { file: 'eglise_saint_sauveur.glb', x: 224.1,  z: -158.5,  wx: 5129.5, wz: -486.7,  rotY: 0.467 },
    { file: 'poste_secours_caton.glb',  x: -21.6,  z: -1128.5, wx: 4883.8, wz: -1456.7, rotY: 0 },
  ];
  await Promise.all(items.map(async it => {
    try {
      const gltf = await gltfLoader.loadAsync(`/models/${it.file}`);
      const y = sampleLakeY(it.wx, it.wz);
      const grp = gltf.scene;
      grp.position.set(it.x, y, it.z);
      grp.rotation.y = it.rotY;
      upgradeArchitecturalMaterials(grp, y);
      grp.traverse(o => {
        if (o.isMesh && o.geometry) {
          const idx = o.geometry.index;
          totalTris += idx ? idx.count / 3 : o.geometry.attributes.position.count / 3;
        }
      });
      scene.add(grp);
    } catch (e) {
      console.warn('[GLB]', it.file, e);
    }
  }));
}

// ---------- 7. Contrôles HUD, Points de vue & Navigation WASD/ZQSD ----------
const SPOTS = {
  mairie: { pos: [-48, 28, 56],    tgt: [0, 8, 0] },
  rue:    { pos: [-175, 42, 278],  tgt: [-98, 7, 178] },
  eglise: { pos: [172, 36, -104],  tgt: [224.1, 13, -158.5] },
  bourg:  { pos: [-135, 165, 310], tgt: [15, 8, 45] },
  lac:    { pos: [1200, 920, -680],tgt: [-2600, -5, 900] },
  caton:  { pos: [-55, 22, -1085], tgt: [-21.6, 5, -1128.5] },
};

document.getElementById('spots').addEventListener('click', e => {
  const b = e.target.closest('button[data-spot]');
  if (!b) return;
  document.querySelectorAll('#spots button').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  const s = SPOTS[b.dataset.spot];
  if (!s) return;
  camera.position.set(...s.pos);
  controls.target.set(...s.tgt);
  controls.update();
});

const btnGtao = document.getElementById('btn-gtao');
const btnAoOnly = document.getElementById('btn-ao-only');
const btnWater = document.getElementById('btn-water');

btnGtao.onclick = () => {
  gtaoEnabled = !gtaoEnabled;
  aoOnlyMode = false;
  btnGtao.textContent = gtaoEnabled ? 'GTAO : ON' : 'GTAO : OFF';
  btnGtao.classList.toggle('active', gtaoEnabled);
  btnAoOnly.classList.remove('active');
  updatePipelineMode();
};
btnAoOnly.onclick = () => {
  aoOnlyMode = !aoOnlyMode;
  btnAoOnly.classList.toggle('active', aoOnlyMode);
  updatePipelineMode();
};
btnWater.onclick = () => {
  if (!lakeWaterMesh) return;
  lakeWaterMesh.visible = !lakeWaterMesh.visible;
  btnWater.textContent = lakeWaterMesh.visible ? 'Eau TSL : ON' : 'Eau TSL : OFF';
  btnWater.classList.toggle('active', lakeWaterMesh.visible);
};

let envDebounce = null;
document.getElementById('sl-hour').addEventListener('input', e => {
  applySunHour(parseFloat(e.target.value));
  clearTimeout(envDebounce);
  envDebounce = setTimeout(rebuildEnvMap, 180);
});
document.getElementById('sl-ao').addEventListener('input', e => {
  const v = parseFloat(e.target.value);
  document.getElementById('lbl-ao').textContent = v.toFixed(2);
  if (aoPass) aoPass.scale.value = v;
});
document.getElementById('sl-rad').addEventListener('input', e => {
  const v = parseFloat(e.target.value);
  document.getElementById('lbl-rad').textContent = `${v.toFixed(1)} m`;
  if (aoPass) aoPass.radius.value = v;
});

const keys = new Set();
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys.add(e.code);
});
window.addEventListener('keyup', e => keys.delete(e.code));

const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();
function updateKeyboard(dt) {
  if (!keys.size) return;
  const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 95 : 32) * dt;
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() > 1e-6) fwd.normalize();
  right.crossVectors(fwd, camera.up).normalize();
  move.set(0, 0, 0);
  if (keys.has('KeyW') || keys.has('ArrowUp'))    move.add(fwd);
  if (keys.has('KeyS') || keys.has('ArrowDown'))  move.sub(fwd);
  if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
  if (keys.has('KeyA') || keys.has('ArrowLeft'))  move.sub(right);
  if (keys.has('KeyE') || keys.has('Space'))      move.y += 0.7;
  if (keys.has('KeyC'))                           move.y -= 0.7;
  if (move.lengthSq() > 0) {
    move.normalize().multiplyScalar(speed);
    camera.position.add(move);
    controls.target.add(move);
  }
}

// ---------- 8. Chargement + Boucle d'animation ----------
statsEl.textContent = 'Chargement du lac 3D et des bâtiments de Sanguinet…';
await buildLakeAndWater();
await loadSanguinetBuildings();

const yM0 = sampleLakeY(4905.4, -328.2);
camera.position.set(-48, yM0 + 22, 56);
controls.target.set(0, yM0 + 7, 0);
controls.update();

let frames = 0, fps = 60, lastFpsT = performance.now(), lastT = performance.now();
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;

  updateKeyboard(dt);
  controls.update();
  updateDynamicShadows();

  if (renderPipeline) {
    renderPipeline.render();
  } else {
    renderer.render(scene, camera);
  }

  frames++;
  if (now - lastFpsT > 500) {
    fps = Math.round((frames * 1000) / (now - lastFpsT));
    frames = 0;
    lastFpsT = now;
    statsEl.innerHTML =
      `<span class="ok">● ${isWebGPU ? 'WebGPU natif' : 'WebGL2 (fallback TSL)'} · GTAO ${gtaoEnabled ? 'ON' : 'OFF'}</span><br>` +
      `FPS : <b>${fps}</b> · Bâtiments : <b>${Math.round(totalTris / 1000)}k</b> tris`;
  }
});
