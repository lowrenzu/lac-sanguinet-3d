// Point d'entrée principal de l'application « Strates 3D · Lac & Sanguinet »
import '../siteNav.js';
import '../uiFont.css';
import './strates.css';

import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { initKTX2Loader } from '../ktx2Loader.js';
import { createEnvironment } from '../environment.js';
import { computeTerrainCameraFloorY } from '../sceneControlsRig.js';
import { STRATE_CAMERAS } from './layerDefinitions.js';
import { LayerManager } from './layerManager.js';
import { createWorldStrates } from './worldStratesLoader.js';
import { LayerEditor } from './layerEditor.js';
import { mountStratesUi } from './stratesUi.js';
import { registerDynamicAsset, hydrateCatalogFromManifest } from './hqAssetCatalog.js';

const loaderEl = document.getElementById('strates-loader');
const loaderMsgEl = document.getElementById('sl-msg');
const loaderBarEl = document.getElementById('sl-bar-fill');
const canvasHost = document.getElementById('strates-canvas-host');

const setLoader = (msg, frac) => {
  if (loaderMsgEl) loaderMsgEl.textContent = msg;
  if (loaderBarEl) loaderBarEl.style.width = `${Math.round(Math.max(0.06, Math.min(1, frac)) * 100)}%`;
};

const hideLoader = () => {
  if (loaderEl) loaderEl.classList.add('is-done');
};

async function boot() {
  const params = new URLSearchParams(location.search);
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  canvasHost.appendChild(renderer.domElement);
  initKTX2Loader(renderer);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#c6dff2', 0.000018);
  const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.5, 45000);
  const startCam = STRATE_CAMERAS.find(c => c.id === params.get('cam')) || STRATE_CAMERAS[0];
  camera.position.set(...startCam.pos);

  const controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.482;
  controls.minDistance = 8;
  controls.maxDistance = 12000;
  controls.target.set(...startCam.target);
  controls.update();

  // Transition douce entre les caméras rapides
  let flight = null;
  const flyTo = camSpec => {
    if (!camSpec) return;
    flight = {
      t: 0,
      dur: 0.95,
      p0: camera.position.clone(),
      p1: new THREE.Vector3(...camSpec.pos),
      t0: controls.target.clone(),
      t1: new THREE.Vector3(...camSpec.target),
    };
  };
  controls.addEventListener('start', () => { flight = null; });

  const layerManager = new LayerManager();
  if (params.has('step')) {
    layerManager.setStep(Number(params.get('step')), { animate: false });
  }
  if (params.has('explode')) {
    layerManager.setExplode(Number(params.get('explode')));
  }
  if (params.has('solo')) {
    layerManager.toggleSolo(params.get('solo'));
  }

  const world = await createWorldStrates({
    scene,
    renderer,
    layerManager,
    onProgress: setLoader,
  });

  const env = createEnvironment(scene, renderer, world.waterU, world.uniforms, {
    integrated: world.gpu.integrated,
  });
  env.applyPreset('afternoon');

  let ui = null;
  const editor = new LayerEditor({
    scene,
    camera,
    renderer,
    controls,
    layerManager,
    world,
    onStatus: msg => ui?.showToast(msg),
  });

  ui = mountStratesUi({
    layerManager,
    editor,
    world,
    env,
    onSelectCamera: flyTo,
  });

  // Synchroniser immédiatement les sous-meshes routés à chaque changement d'état de calque
  layerManager.subscribe(() => {
    world.syncRoutedMeshes();
  });

  // Charger les strates visibles initialement (non bloquant pour les erreurs individuelles)
  await world.loadAllInitialLayers(setLoader);
  await editor.restoreLocal();

  // Hydrater l'Atelier HQ avec les 514 assets de la Bibliothèque 3D + pont ?place=<assetId>
  const placeParam = params.get('place');
  try {
    const lib = await fetch('/data/sanguinet_library_manifest.json').then(r => (r.ok ? r.json() : null));
    if (lib?.items?.length) {
      hydrateCatalogFromManifest(lib.items);
      ui.refreshCatalog();
      if (placeParam) {
        const found = lib.items.find(x => x.id === placeParam || x.stem === placeParam);
        if (found) {
          const reg = registerDynamicAsset(found);
          if (reg) {
            ui.switchTab('atelier');
            layerManager.setActiveLayer(reg.layer);
            editor.setActiveAsset(reg.id);
            editor.setTool('place');
            ui.showToast(`Prêt à poser : ${reg.label} (cliquez sur le terrain)`);
          }
        }
      }
    }
  } catch {}

  setLoader('Prêt', 1);
  hideLoader();

  // Exposition de contrôle pour débogage et tests E2E
  window.__strates = { layerManager, editor, world, env, camera, controls, flyTo };

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  let prevMs = performance.now();
  let elapsed = 0;

  const animate = nowMs => {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) * 0.001));
    prevMs = nowMs;
    elapsed += dt;

    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.dur);
      const ease = 1 - Math.pow(1 - flight.t, 3);
      camera.position.lerpVectors(flight.p0, flight.p1, ease);
      controls.target.lerpVectors(flight.t0, flight.t1, ease);
      if (flight.t >= 1) flight = null;
    }

    controls.update();

    // Garde-fou plancher terrain pour ne jamais passer sous le sol IGN
    const gY = world.sampleSurfaceYAt(camera.position.x, camera.position.z);
    const minY = computeTerrainCameraFloorY(Math.max(gY, world.getWaterNgf() - world.refNgf), 1.8);
    if (camera.position.y < minY) camera.position.y = minY;

    const layersMoving = layerManager.tick(dt);
    if (layersMoving) world.syncRoutedMeshes();

    world.update(dt, elapsed, camera, controls.target, env.sunVec, env.dl?.color);
    editor.update(dt);
    env.updateClouds?.(elapsed);
    env.updateFogForCamera?.({ camY: camera.position.y });
    env.updateShadowFocus?.(camera.position, controls.target);

    renderer.render(scene, camera);
  };
  requestAnimationFrame(animate);
}

boot().catch(err => {
  console.error('[Strates 3D] Échec initialisation :', err);
  setLoader(`Erreur de chargement : ${err?.message || err}`, 1);
});
