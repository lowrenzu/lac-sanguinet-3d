import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement (design.md § Texte)
import './uiTest.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { calibrateSkyVisuals } from './environment.js';
import { createExplorerMode } from './explorerMode.js';
import { getSharedDracoLoader } from './landmarks.js';
import { createShoreFoliage } from './shoreFoliage.js';

/**
 * Mod séparé « Conduire » (/conduire.html) :
 * Charge directement la scène 3D réelle de Sanguinet (relief, ortho HD, Mairie, 33 bâtiments
 * de l'Avenue des Grands Lacs, Église, Caton, oyats, lac) et démarre au volant de la VW Golf R.
 * N'alourdit d'aucun octet l'application principale du lac (index.html).
 */

const loadEl = document.getElementById('mod-load');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#c2dbf0', 0.00014);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.25, 35000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;

// ---------- Ciel physique + Soleil + Ombres dynamiques centrées sur la voiture ----------
const sky = new Sky();
sky.scale.setScalar(25000);
const su = sky.material.uniforms;
su.turbidity.value = 2.0;
su.rayleigh.value = 1.8;
su.mieCoefficient.value = 0.003;
su.mieDirectionalG.value = 0.82;
const sunVec = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(52), THREE.MathUtils.degToRad(218));
su.sunPosition.value.copy(sunVec);
calibrateSkyVisuals(sky, { exposure: 0.185, horizonTint: '#c2dbf0' });
scene.add(sky);

const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
const envSky = new Sky();
envSky.scale.setScalar(1000);
envSky.material.uniforms.turbidity.value = 2.0;
envSky.material.uniforms.rayleigh.value = 1.8;
envSky.material.uniforms.sunPosition.value.copy(sunVec);
envScene.add(envSky);
scene.environment = pmrem.fromScene(envScene, 0.04).texture;
scene.environmentIntensity = 0.55;

const hemi = new THREE.HemisphereLight('#cfe6fb', '#42523a', 0.88);
scene.add(hemi);

const sun = new THREE.DirectionalLight('#fff2da', 2.65);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.035;
sun.shadow.camera.near = 20;
sun.shadow.camera.far = 1800;
sun.shadow.camera.left = -120;
sun.shadow.camera.right = 120;
sun.shadow.camera.top = 120;
sun.shadow.camera.bottom = -120;
scene.add(sun);
scene.add(sun.target);

// ---------- Données réelles du terrain & bathymétrie ----------
async function fetchBin(basePath) {
  let r = await fetch(`${basePath}.gz`);
  const ct = r.headers.get('content-type') || '';
  if (!r.ok || ct.includes('text/html')) r = await fetch(basePath);
  if (!r.ok) throw new Error(`${r.status} ${basePath}`);
  const ab = await r.arrayBuffer();
  const u8 = new Uint8Array(ab);
  if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    return await new Response(new Blob([ab]).stream().pipeThrough(ds)).arrayBuffer();
  }
  return ab;
}

const [lkBuf, dBuf, rBuf, sBuf, sangMeta] = await Promise.all([
  fetchBin('/data/lake.json'),
  fetchBin('/data/depth_u16.bin'),
  fetchBin('/data/relief_u16.bin'),
  fetchBin('/data/sdf_i16.bin'),
  fetch('/data/ortho_sanguinet.json').then(r => r.json()).catch(() => null),
]);
const meta = JSON.parse(new TextDecoder().decode(lkBuf));
const depRaw = new Uint16Array(dBuf);
const relRaw = new Uint16Array(rBuf);
const sdfRaw = new Int16Array(sBuf);
const { nx, nz, cell, xmin, zmin, scale } = meta;

const evalCellY = (i, j) => {
  const idx = j * nx + i;
  const sd = sdfRaw[idx] * 0.1;
  if (sd > 0) return -(depRaw[idx] / scale);
  const rv = relRaw[idx];
  return rv >= 60000 ? 4.6 : Math.min(48, rv / 100);
};

const sampleSurfaceYAt = (wx, wz) => {
  const fi = (wx - xmin) / cell, fj = (wz - zmin) / cell;
  const i = Math.max(0, Math.min(nx - 2, Math.floor(fi)));
  const j = Math.max(0, Math.min(nz - 2, Math.floor(fj)));
  const tx = Math.max(0, Math.min(1, fi - i));
  const tz = Math.max(0, Math.min(1, fj - j));
  const y00 = evalCellY(i, j), y10 = evalCellY(i + 1, j), y01 = evalCellY(i, j + 1), y11 = evalCellY(i + 1, j + 1);
  return (y00 * (1 - tx) + y10 * tx) * (1 - tz) + (y01 * (1 - tx) + y11 * tx) * tz;
};

const sampleSdfAt = (wx, wz) => {
  const fi = (wx - xmin) / cell, fj = (wz - zmin) / cell;
  const i = Math.max(0, Math.min(nx - 2, Math.floor(fi)));
  const j = Math.max(0, Math.min(nz - 2, Math.floor(fj)));
  return sdfRaw[j * nx + i] * 0.1;
};

const getWaterY = () => 0;

// Maillage terrain 3D (stride 2 = 20 m, ultra-fluide) + ortho large + ortho HD Sanguinet
const S = 2;
const gx = Math.floor((nx - 1) / S) + 1;
const gz = Math.floor((nz - 1) / S) + 1;
const posArr = new Float32Array(gx * gz * 3);
const uvArr = new Float32Array(gx * gz * 2);
const x0W = -10742.551563109955, z0W = -11182.223320765146, Ww = 21470, Dw = 22350;
let p = 0, u = 0;
for (let jj = 0; jj < gz; jj++) {
  const j = Math.min(nz - 1, jj * S);
  const wz = zmin + j * cell;
  for (let ii = 0; ii < gx; ii++) {
    const i = Math.min(nx - 1, ii * S);
    const wx = xmin + i * cell;
    posArr[p++] = wx;
    posArr[p++] = evalCellY(i, j);
    posArr[p++] = wz;
    uvArr[u++] = (wx - x0W) / Ww;
    uvArr[u++] = (wz - z0W) / Dw;
  }
}
const idxArr = new Uint32Array((gx - 1) * (gz - 1) * 6);
let k = 0;
for (let jj = 0; jj < gz - 1; jj++) {
  for (let ii = 0; ii < gx - 1; ii++) {
    const a = jj * gx + ii, b = a + 1, c = a + gx, d = c + 1;
    idxArr[k++] = a; idxArr[k++] = c; idxArr[k++] = b;
    idxArr[k++] = b; idxArr[k++] = c; idxArr[k++] = d;
  }
}
const terrainGeo = new THREE.BufferGeometry();
terrainGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
terrainGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
terrainGeo.setIndex(new THREE.BufferAttribute(idxArr, 1));
terrainGeo.computeVertexNormals();

const texLoader = new THREE.TextureLoader();
const wideTex = texLoader.load('/data/ortho_wide.webp');
wideTex.flipY = false;
wideTex.colorSpace = THREE.SRGBColorSpace;
wideTex.anisotropy = 8;

const terrainMesh = new THREE.Mesh(
  terrainGeo,
  new THREE.MeshStandardMaterial({ map: wideTex, roughness: 0.92, metalness: 0.02 })
);
terrainMesh.receiveShadow = true;
scene.add(terrainMesh);

// Plaque haute définition BD ORTHO sur le bourg de Sanguinet (pour des routes et trottoirs nets !)
if (sangMeta && Number.isFinite(sangMeta.x0) && Number.isFinite(sangMeta.z0)) {
  const sangTex = texLoader.load('/data/ortho_sanguinet.webp');
  sangTex.flipY = false;
  sangTex.colorSpace = THREE.SRGBColorSpace;
  sangTex.anisotropy = 8;
  const sw = sangMeta.W, sd = sangMeta.D;
  const sx0 = sangMeta.x0, sz0 = sangMeta.z0;
  const sg = new THREE.PlaneGeometry(sw, sd, 128, 128).rotateX(-Math.PI * 0.5);
  const sp = sg.attributes.position;
  const su2 = sg.attributes.uv;
  for (let i = 0; i < sp.count; i++) {
    const wx = sx0 + sw * 0.5 + sp.getX(i);
    const wz = sz0 + sd * 0.5 + sp.getZ(i);
    sp.setXYZ(i, wx, sampleSurfaceYAt(wx, wz) + 0.08, wz);
    su2.setXY(i, (wx - sx0) / sw, (wz - sz0) / sd);
  }
  sg.computeVertexNormals();
  const sangMesh = new THREE.Mesh(
    sg,
    new THREE.MeshStandardMaterial({ map: sangTex, roughness: 0.88, metalness: 0.03, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  sangMesh.receiveShadow = true;
  scene.add(sangMesh);
}

// Surface d'eau du lac
const waterMesh = new THREE.Mesh(
  new THREE.PlaneGeometry((nx - 1) * cell, (nz - 1) * cell).rotateX(-Math.PI * 2 / 4),
  new THREE.MeshPhysicalMaterial({
    color: '#116e8a', roughness: 0.14, metalness: 0.08,
    transparent: true, opacity: 0.72, depthWrite: false,
  })
);
waterMesh.position.set(xmin + (nx - 1) * cell * 0.5, 0, zmin + (nz - 1) * cell * 0.5);
scene.add(waterMesh);

// Oyats & bois flotté sur les plages
const shoreFoliage = createShoreFoliage(scene, { sampleSdfAt, sampleGroundYAt: sampleSurfaceYAt });

// ---------- Monuments HD de Sanguinet (Mairie, 33 bâtiments Av. Grands Lacs, Église, Caton) ----------
const gltfLoader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());
const landmarks = [
  { file: 'mairie_sanguinet.glb',     wx: 4905.4, wz: -328.2,  rotY: 0 },
  { file: 'rue_grands_lacs.glb',      wx: 4800.0, wz: -135.0,  rotY: 0 },
  { file: 'eglise_saint_sauveur.glb', wx: 5129.5, wz: -486.7,  rotY: 0.467 },
  { file: 'poste_secours_caton.glb',  wx: 4883.8, wz: -1456.7, rotY: 0 },
];
Promise.all(landmarks.map(async lm => {
  try {
    const gltf = await gltfLoader.loadAsync(`/models/${lm.file}`);
    const y = sampleSurfaceYAt(lm.wx, lm.wz);
    gltf.scene.position.set(lm.wx, y, lm.wz);
    gltf.scene.rotation.y = lm.rotY;
    gltf.scene.traverse(o => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    scene.add(gltf.scene);
  } catch (e) {
    console.warn('[ConduireMod] GLB:', lm.file, e);
  }
}));

// ---------- Mode Conduite VW Golf R démarré automatiquement ----------
const drive = createExplorerMode({
  scene, camera, controls, domElement: renderer.domElement,
  sampleSurfaceYAt, sampleSdfAt, getWaterY,
});
drive.enter();
loadEl.classList.add('done');

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let lastT = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(Math.max(now - lastT, 0), 50);
  lastT = now;
  const sec = now * 0.001;

  if (!drive.step(dt, sec)) controls.update();
  shoreFoliage.update(sec, camera.position);

  // Ombres solaires centrées en permanence autour de la voiture
  sun.target.position.copy(controls.target);
  sun.target.updateMatrixWorld();
  sun.position.copy(controls.target).addScaledVector(sunVec, 420);

  renderer.render(scene, camera);
});
