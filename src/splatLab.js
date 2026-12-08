import '@fontsource-variable/ibm-plex-sans';
import '@fontsource-variable/geist-mono';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createSharedGltfLoader } from './landmarks.js';
import './siteNav.js';
import { GaussianSplatMesh, parsePlyBuffer, parseSplatBuffer } from './splatRenderer.js';

const ASSET_LABELS = {
  'dutch_cyclist_anim.glb': 'Cycliste adulte (animé)',
  'kid_cyclist_anim.glb': 'Cycliste enfant (animé)',
  'pedestrian_walk_anim.glb': 'Piéton marche (animé)',
  'stroller_walk_anim.glb': 'Piéton poussette (animé)',
  'dutch_cycle.glb': 'Vélo hollandais',
  'cargo_bike.glb': 'Vélo cargo',
  'bench.glb': 'Banc public',
  'bin.glb': 'Corbeille urbaine',
  'bollard.glb': 'Potelet de voirie',
  'food_trailer.glb': 'Remorque food-truck',
};

const canvas = document.getElementById('lab-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x060a10, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x060a10, 0.018);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 200);
camera.position.set(3.2, 2.2, 4.2);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.zoomToCursor = true;
controls.target.set(0, 0.9, 0);

// Éclairage studio doux
const hemi = new THREE.HemisphereLight(0xd9ecff, 0x1a2230, 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.position.set(6, 10, 7);
scene.add(sun);
const rim = new THREE.DirectionalLight(0x7dc4f2, 0.85);
rim.position.set(-6, 5, -6);
scene.add(rim);

// Sol de référence + grille métrique
const groundGeo = new THREE.CircleGeometry(14, 64);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x0c121b, roughness: 0.92, metalness: 0.04 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const grid = new THREE.GridHelper(16, 32, 0x26384f, 0x141e2b);
grid.position.y = 0.002;
scene.add(grid);

// Loaders GLTF + Draco + Meshopt + KTX2 partagé
const gltfLoader = createSharedGltfLoader();

const contentGroup = new THREE.Group();
scene.add(contentGroup);

let boundsManifest = null;
let currentSplat = null;
let occluderMesh = null;
let bboxHelper = null;
const mixers = [];
const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
let animPlaying = !prefersReducedMotion;
let showBounds = false;
let currentMode = 'assets';
let currentAssetFile = 'dutch_cyclist_anim.glb';

// Références UI
const elAssetList = document.getElementById('asset-list');
const elMetrics = document.getElementById('lab-metrics');
const elStatus = document.getElementById('lab-status');
const elSplatScale = document.getElementById('splat-scale');
const elSplatScaleVal = document.getElementById('splat-scale-val');
const elToggleOccluder = document.getElementById('toggle-occluder');
const elToggleBounds = document.getElementById('toggle-bounds');
const elToggleAnim = document.getElementById('toggle-anim');
const elBtnCombo = document.getElementById('btn-combo');
const elFileInput = document.getElementById('splat-file-input');
const elDropZone = document.getElementById('splat-dropzone');
const tabBtns = [...document.querySelectorAll('[data-tab]')];
const tabPanels = [...document.querySelectorAll('[data-panel]')];

function setStatus(text) {
  if (elStatus) elStatus.textContent = text;
}

function setMetrics(rows) {
  if (!elMetrics) return;
  elMetrics.innerHTML = rows
    .map(([k, v]) => `<div class="m-row"><span>${k}</span><strong>${v}</strong></div>`)
    .join('');
}

function clearStage() {
  mixers.length = 0;
  if (bboxHelper) {
    scene.remove(bboxHelper);
    bboxHelper.geometry?.dispose();
    bboxHelper.material?.dispose();
    bboxHelper = null;
  }
  if (currentSplat) {
    contentGroup.remove(currentSplat);
    currentSplat.dispose();
    currentSplat = null;
  }
  if (occluderMesh) {
    contentGroup.remove(occluderMesh);
    occluderMesh.geometry.dispose();
    occluderMesh.material.dispose();
    occluderMesh = null;
  }
  while (contentGroup.children.length > 0) {
    const child = contentGroup.children[0];
    contentGroup.remove(child);
    child.traverse(o => {
      if (o.isMesh) {
        o.geometry?.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => m?.dispose());
      }
    });
  }
}

function frameObject(obj, pad = 1.65) {
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(0.5, size.length() * 0.5);
  controls.target.copy(center);
  camera.position.set(center.x + radius * pad, center.y + radius * 0.72, center.z + radius * pad);
  controls.update();
}

function refreshBBoxHelper() {
  if (bboxHelper) {
    scene.remove(bboxHelper);
    bboxHelper.geometry?.dispose();
    bboxHelper.material?.dispose();
    bboxHelper = null;
  }
  if (!showBounds || contentGroup.children.length === 0) return;
  const box = new THREE.Box3().setFromObject(contentGroup);
  if (!box.isEmpty()) {
    bboxHelper = new THREE.Box3Helper(box, 0x7dc4f2);
    scene.add(bboxHelper);
  }
}

async function loadAsset(fileName) {
  currentMode = 'assets';
  currentAssetFile = fileName;
  clearStage();
  setStatus(`Chargement de ${fileName}…`);

  for (const btn of elAssetList.querySelectorAll('.asset-btn')) {
    btn.classList.toggle('active', btn.dataset.file === fileName);
  }
  elBtnCombo?.classList.remove('active');

  try {
    const gltf = await gltfLoader.loadAsync(`/props_v2/3dstreet/${fileName}`);
    const root = gltf.scene;
    contentGroup.add(root);

    if (gltf.animations?.length) {
      const mixer = new THREE.AnimationMixer(root);
      gltf.animations.forEach(clip => mixer.clipAction(clip).play());
      mixers.push(mixer);
    }

    frameObject(root, 1.75);
    refreshBBoxHelper();

    const meta = boundsManifest?.models?.[fileName];
    setMetrics([
      ['Fichier', fileName],
      ['Poids Draco', meta ? `${meta.kb} Ko` : '—'],
      ['Dimensions', meta ? `${meta.size[0]} × ${meta.size[1]} × ${meta.size[2]} m` : '—'],
      ['Triangles', meta ? meta.triangles.toLocaleString('fr-FR') : '—'],
      ['Animations', gltf.animations?.length ? `${gltf.animations.length} piste` : 'statique'],
      ['Sol (groundY)', meta ? `${meta.groundY} m` : '0 m'],
    ]);
    setStatus(ASSET_LABELS[fileName] || fileName);
  } catch (err) {
    console.error(err);
    setStatus(`Erreur : ${err.message}`);
  }
}

async function loadCombinedScene() {
  currentMode = 'assets';
  clearStage();
  setStatus('Assemblage de la scène piste cyclable…');
  for (const btn of elAssetList.querySelectorAll('.asset-btn')) btn.classList.remove('active');
  elBtnCombo?.classList.add('active');

  const layout = [
    { file: 'food_trailer.glb', pos: [-3.2, 0, -2.6], rotY: 0.25 },
    { file: 'bench.glb', pos: [2.2, 0, -2.0], rotY: -0.3 },
    { file: 'bin.glb', pos: [3.4, 0, -1.7], rotY: 0 },
    { file: 'bollard.glb', pos: [-0.8, 0, 1.8], rotY: 0 },
    { file: 'bollard.glb', pos: [1.4, 0, 1.8], rotY: 0 },
    { file: 'dutch_cyclist_anim.glb', pos: [-0.4, 0, 0.2], rotY: Math.PI * 0.5 },
    { file: 'kid_cyclist_anim.glb', pos: [-2.1, 0, 0.5], rotY: Math.PI * 0.5 },
    { file: 'stroller_walk_anim.glb', pos: [1.5, 0, -0.3], rotY: -Math.PI * 0.35 },
    { file: 'cargo_bike.glb', pos: [3.2, 0, 0.4], rotY: -0.8 },
  ];

  let totalTris = 0;
  let totalKb = 0;
  await Promise.all(
    layout.map(async item => {
      const gltf = await gltfLoader.loadAsync(`/props_v2/3dstreet/${item.file}`);
      gltf.scene.position.set(...item.pos);
      gltf.scene.rotation.y = item.rotY;
      contentGroup.add(gltf.scene);
      if (gltf.animations?.length) {
        const mixer = new THREE.AnimationMixer(gltf.scene);
        gltf.animations.forEach(clip => mixer.clipAction(clip).play());
        mixers.push(mixer);
      }
      const meta = boundsManifest?.models?.[item.file];
      if (meta) {
        totalTris += meta.triangles;
        totalKb += meta.kb;
      }
    }),
  );

  controls.target.set(0, 1.1, -0.4);
  camera.position.set(5.8, 3.8, 6.8);
  controls.update();
  refreshBBoxHelper();

  setMetrics([
    ['Instances', `${layout.length} props 3DStreet`],
    ['Poids total', `${totalKb.toFixed(0)} Ko`],
    ['Triangles', totalTris.toLocaleString('fr-FR')],
    ['Mixers actifs', `${mixers.length} animés`],
    ['Licence', 'CC BY-NC-SA 4.0'],
  ]);
  setStatus('Scène combinée — bord de piste cyclable');
}

function attachSplatData(data, label, byteLength) {
  clearStage();
  currentSplat = new GaussianSplatMesh(data);
  currentSplat.material.uniforms.uSplatScale.value = parseFloat(elSplatScale.value || '1');
  contentGroup.add(currentSplat);

  // Occludeur solide optionnel pour démontrer le compositing hybride mesh + splat
  const occGeo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
  const occMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.35, metalness: 0.25 });
  occluderMesh = new THREE.Mesh(occGeo, occMat);
  occluderMesh.position.set(0.35, 0.225, 0.35);
  occluderMesh.visible = elToggleOccluder.checked;
  contentGroup.add(occluderMesh);

  const sx = data.max[0] - data.min[0];
  const sy = data.max[1] - data.min[1];
  const sz = data.max[2] - data.min[2];
  const radius = Math.max(1.2, Math.hypot(sx, sy, sz) * 0.42);
  controls.target.set(0, Math.min(sy * 0.5, 2.2), 0);
  camera.position.set(radius * 0.9, Math.min(sy * 0.6, 2.4), radius * 1.15);
  controls.update();

  setMetrics([
    ['Fichier', label],
    ['Splats', data.count.toLocaleString('fr-FR')],
    ['Poids', `${(byteLength / 1024).toFixed(1)} Ko`],
    ['Emprise', `${sx.toFixed(2)} × ${sy.toFixed(2)} × ${sz.toFixed(2)} m`],
    ['Tri', 'Back-to-front O(N)'],
    ['Compositing', 'depthTest actif'],
  ]);
  setStatus(`Gaussian Splat — ${label}`);
}

async function loadDemoSplat() {
  currentMode = 'splat';
  setStatus('Chargement de gs_stop_sign.splat…');
  try {
    const res = await fetch('/splats/gs_stop_sign.splat');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const data = parseSplatBuffer(buf);
    attachSplatData(data, 'gs_stop_sign.splat (MIT)', buf.byteLength);
  } catch (err) {
    console.error(err);
    setStatus(`Erreur splat (${err.message}) — déposez un fichier .splat ou .ply valide.`);
  }
}

async function handleLocalSplatFile(file) {
  if (!file) return;
  setStatus(`Lecture de ${file.name}…`);
  try {
    const buf = await file.arrayBuffer();
    const lower = file.name.toLowerCase();
    const data = lower.endsWith('.ply') ? parsePlyBuffer(buf) : parseSplatBuffer(buf);
    attachSplatData(data, file.name, buf.byteLength);
  } catch (err) {
    console.error(err);
    setStatus(`Format non reconnu (${err.message}) — utilisez un .splat binaire ou un .ply 3DGS.`);
  }
}

function syncUrlState(params) {
  const url = new URL(window.location.href);
  url.searchParams.delete('tab');
  url.searchParams.delete('asset');
  url.searchParams.delete('combo');
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== '') url.searchParams.set(k, String(v));
  }
  window.history.replaceState(null, '', url);
}

function switchTab(name, { syncUrl = true } = {}) {
  tabBtns.forEach(b => {
    const active = b.dataset.tab === name;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  tabPanels.forEach(p => { p.hidden = p.dataset.panel !== name; });
  if (name === 'splat') {
    if (syncUrl) syncUrlState({ tab: 'splat' });
    loadDemoSplat();
  } else {
    if (syncUrl) syncUrlState({ tab: 'assets', asset: currentAssetFile });
    loadAsset(currentAssetFile);
  }
}

tabBtns.forEach((btn, idx) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  btn.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = tabBtns[(idx + (e.key === 'ArrowRight' ? 1 : tabBtns.length - 1)) % tabBtns.length];
      next.focus();
      switchTab(next.dataset.tab);
    }
  });
});

elSplatScale?.addEventListener('input', () => {
  const v = parseFloat(elSplatScale.value);
  elSplatScaleVal.textContent = `${v.toFixed(2)}×`;
  if (currentSplat) currentSplat.material.uniforms.uSplatScale.value = v;
});

elToggleOccluder?.addEventListener('change', () => {
  if (occluderMesh) occluderMesh.visible = elToggleOccluder.checked;
});

elToggleBounds?.addEventListener('change', () => {
  showBounds = elToggleBounds.checked;
  refreshBBoxHelper();
});

elToggleAnim?.addEventListener('change', () => {
  animPlaying = elToggleAnim.checked;
});

elBtnCombo?.addEventListener('click', loadCombinedScene);

elFileInput?.addEventListener('change', e => {
  const f = e.target.files?.[0];
  if (f) handleLocalSplatFile(f);
});

['dragenter', 'dragover'].forEach(ev => {
  elDropZone?.addEventListener(ev, e => {
    e.preventDefault();
    elDropZone.classList.add('dragover');
  });
});
['dragleave', 'drop'].forEach(ev => {
  elDropZone?.addEventListener(ev, e => {
    e.preventDefault();
    elDropZone.classList.remove('dragover');
  });
});
elDropZone?.addEventListener('drop', e => {
  const f = e.dataTransfer?.files?.[0];
  if (f) handleLocalSplatFile(f);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const timer = new THREE.Timer();
timer.connect(document);
function animate() {
  requestAnimationFrame(animate);
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);
  controls.update();
  if (animPlaying) {
    for (const m of mixers) m.update(dt);
  }
  if (currentSplat) {
    currentSplat.update(camera, renderer);
  }
  renderer.render(scene, camera);
}
animate();

// Initialisation : lire bounds.json, restaurer l'état URL et peupler la liste d'assets
async function init() {
  if (elToggleAnim) elToggleAnim.checked = animPlaying;
  try {
    const res = await fetch('/props_v2/3dstreet/bounds.json');
    if (res.ok) boundsManifest = await res.json();
  } catch { /* fallback sans manifest */ }

  const files = boundsManifest ? Object.keys(boundsManifest.models) : Object.keys(ASSET_LABELS);
  elAssetList.innerHTML = '';
  for (const file of files) {
    const meta = boundsManifest?.models?.[file];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'asset-btn';
    btn.dataset.file = file;
    btn.innerHTML = `<span class="a-name">${ASSET_LABELS[file] || file}</span><span class="a-meta">${meta ? `${meta.kb} Ko` : ''}</span>`;
    btn.addEventListener('click', () => {
      syncUrlState({ tab: 'assets', asset: file });
      loadAsset(file);
    });
    elAssetList.appendChild(btn);
  }

  elBtnCombo?.addEventListener('click', () => syncUrlState({ tab: 'assets', combo: 1 }));

  const q = new URLSearchParams(window.location.search);
  const qAsset = q.get('asset');
  if (qAsset && files.includes(qAsset)) currentAssetFile = qAsset;

  if (q.get('tab') === 'splat') {
    switchTab('splat', { syncUrl: false });
  } else if (q.get('combo') === '1') {
    await loadCombinedScene();
  } else {
    await loadAsset(currentAssetFile);
  }
}

init();
