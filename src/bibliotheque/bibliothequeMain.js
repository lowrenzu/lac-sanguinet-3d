// Bibliothèque visuelle 3D de tous les assets de Sanguinet & du Lac de Cazaux-Sanguinet :
// recherche temps réel, filtres par calque et famille, favoris persistés, vignettes 3D WebGL
// générées à la volée, inspecteur studio 360° (HDRI Landes, grille métrique, filaire, LODs)
// et pont direct « Poser dans Strates 3D ».
import '../siteNav.js';
// uiFont.css et bibliotheque.css sont charges par <link> dans bibliotheque.html (styles disponibles des l'affichage)


import * as THREE from 'three/webgpu';
import { pass, mrt, normalView, screenUV, builtinAOContext } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { initKTX2Loader } from '../ktx2Loader.js';
import { APP_SCOPE } from '../appScope.js';
import { STRATE_BY_ID } from '../strates/layerDefinitions.js';
import { filterLibraryItems } from './libraryFilter.js';
import { loadLibraryAsset, AssetThumbnailer, setProtectedLibraryItem } from './assetLoader.js';
import { inspectAssetUVs, applyUvCheckerOverlay, renderUvLayoutCanvas } from './uvInspector.js';
import { upgradeDecorMeshesToTSL, withRestoredStdMaterials } from '../tsl/decorTriplanarTSL.js';

const FAV_STORAGE_KEY = 'sanguinet_asset_library_favs_v1';
const LAYER_TABS = [
  { id: 'all', label: 'Tous', accent: '#ffffff' },
  { id: 'batiments', label: '09 Bâtiments', accent: STRATE_BY_ID.batiments.accent },
  { id: 'mobilier', label: '08 Mobilier', accent: STRATE_BY_ID.mobilier.accent },
  { id: 'arbres', label: '06 Arbres', accent: STRATE_BY_ID.arbres.accent },
  { id: 'plantes', label: '05 Plantes', accent: STRATE_BY_ID.plantes.accent },
  { id: 'herbe', label: '04 Herbe', accent: STRATE_BY_ID.herbe.accent },
  { id: 'details', label: '07 Détails', accent: STRATE_BY_ID.details.accent },
  { id: 'voirie', label: '03 Voirie', accent: STRATE_BY_ID.voirie.accent },
  { id: 'vie', label: '10 Vie', accent: STRATE_BY_ID.vie.accent },
];

const fmtNum = n => Number(n || 0).toLocaleString('fr-FR');

function loadFavorites() {
  try {
    const arr = JSON.parse(localStorage.getItem(FAV_STORAGE_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveFavorites(set) {
  try {
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify([...set]));
  } catch {}
}

async function boot() {
  const viewportEl = document.getElementById('bib-viewport');
  const stageLoadingEl = document.getElementById('bib-stage-loading');
  const stageLoadingText = document.getElementById('bib-stage-loading-text');
  const sidebarCollapseBtn = document.getElementById('bib-sidebar-collapse');
  const sidebarExpandBtn = document.getElementById('bib-sidebar-expand');
  const searchInput = document.getElementById('bib-search');
  const searchClearBtn = document.getElementById('bib-search-clear');
  const countEl = document.getElementById('bib-count');
  const sortSelect = document.getElementById('bib-sort');
  const favOnlyBtn = document.getElementById('bib-fav-only');
  const placeOnlyBtn = document.getElementById('bib-placeable-only');
  const layersHost = document.getElementById('bib-layers');
  const familiesHost = document.getElementById('bib-families');
  const gridWrapEl = document.getElementById('bib-grid-wrap');
  const gridEl = document.getElementById('bib-grid');
  const emptyEl = document.getElementById('bib-empty');
  const resetFiltersBtn = document.getElementById('bib-reset-filters');

  const btnSky = document.getElementById('bib-btn-sky');
  const btnGrid = document.getElementById('bib-btn-grid');
  const btnRot = document.getElementById('bib-btn-rot');
  const btnWire = document.getElementById('bib-btn-wire');
  const btnUv = document.getElementById('bib-btn-uv');
  const btnReset = document.getElementById('bib-btn-reset');
  const lodsHost = document.getElementById('bib-lods');
  const camBarEl = document.getElementById('bib-cam-bar');
  const zoomInBtn = document.getElementById('bib-zoom-in');
  const zoomOutBtn = document.getElementById('bib-zoom-out');
  const inspectorEl = document.getElementById('bib-inspector');
  const biPrevBtn = document.getElementById('bi-prev');
  const biNextBtn = document.getElementById('bi-next');

  const uvPanelEl = document.getElementById('bib-uv-panel');
  const uvStatusEl = document.getElementById('buv-status');
  const uvCloseBtn = document.getElementById('buv-close');
  const uvCanvasEl = document.getElementById('buv-canvas');
  const uvCheckerToggleBtn = document.getElementById('buv-checker-toggle');
  const uvScaleGroup = document.getElementById('buv-scale-group');
  const uvBgGroup = document.getElementById('buv-bg-group');
  const uvFitToggleBtn = document.getElementById('buv-fit-toggle');
  const uvChanGroup = document.getElementById('buv-chan-group');
  const uvExportBtn = document.getElementById('buv-export');
  const uvCovEl = document.getElementById('buv-cov');
  const uvOobEl = document.getElementById('buv-oob');
  const uvFlipEl = document.getElementById('buv-flip');
  const uvStretchEl = document.getElementById('buv-stretch');

  const biDot = document.getElementById('bi-dot');
  const biLayer = document.getElementById('bi-layer');
  const biFamily = document.getElementById('bi-family');
  const biTitle = document.getElementById('bi-title');
  const biFavBtn = document.getElementById('bi-fav');
  const biNote = document.getElementById('bi-note');
  const biDim = document.getElementById('bi-dim');
  const biTris = document.getElementById('bi-tris');
  const biMats = document.getElementById('bi-mats');
  const biKb = document.getElementById('bi-kb');
  const biPath = document.getElementById('bi-path');
  const biPlaceLink = document.getElementById('bi-place-strates');
  const biDownloadLink = document.getElementById('bi-download');
  const biCopyBtn = document.getElementById('bi-copy');
  const toastEl = document.getElementById('bib-toast');

  if (!APP_SCOPE.annexPages) {
    if (placeOnlyBtn) placeOnlyBtn.hidden = true;
    if (biPlaceLink) biPlaceLink.hidden = true;
    biDownloadLink?.classList.add('is-primary');
  }

  let dirtyFrames = 4;
  const requestRender = (frames = 4) => { dirtyFrames = Math.max(dirtyFrames, frames); };

  let toastTimer = 0;
  const showToast = msg => {
    toastEl.textContent = msg;
    toastEl.classList.add('is-open');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-open'), 2200);
  };

  // ── Scène studio 360° WebGPURenderer + RenderPipeline TSL ───────────────────
  const renderer = new THREE.WebGPURenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x08101b, 1);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const initW = viewportEl.clientWidth || innerWidth;
  const initH = viewportEl.clientHeight || innerHeight;
  renderer.setSize(initW, initH);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  viewportEl.appendChild(renderer.domElement);
  await renderer.init();
  window.__renderer = renderer;
  initKTX2Loader(renderer);

  const srcEl = document.getElementById('src');
  if (srcEl && !/TSL/.test(srcEl.textContent || '')) {
    const backendTag = renderer.backend?.isWebGPUBackend ? 'WebGPU · TSL' : 'WebGL2 · TSL';
    srcEl.textContent = `${srcEl.textContent.trim()} · ${backendTag}`;
  }

  const studioBgColor = new THREE.Color('#08101b');
  const scene = new THREE.Scene();
  scene.background = studioBgColor;

  const pmrem = new THREE.PMREMGenerator(renderer);
  await pmrem.compileEquirectangularShader();
  const studioEnvTex = pmrem.fromScene(new RoomEnvironment()).texture;
  let skyBgTex = null;
  let skyEnvTex = null;
  scene.environment = studioEnvTex;
  scene.environmentIntensity = 0.92;

  let useSky = false;
  const applySkyMode = () => {
    if (useSky && skyBgTex && skyEnvTex) {
      scene.background = skyBgTex;
      scene.backgroundBlurriness = 0.04;
      scene.backgroundIntensity = 0.96;
      scene.environment = skyEnvTex;
      scene.environmentIntensity = 0.92;
    } else {
      scene.background = studioBgColor;
      scene.environment = studioEnvTex;
      scene.environmentIntensity = 0.92;
    }
    btnSky.classList.toggle('is-active', useSky);
    btnSky.setAttribute('aria-pressed', String(useSky));
    requestRender(4);
  };
  applySkyMode();

  const texLoader = new THREE.TextureLoader();
  const onSkyLoaded = tex => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    skyBgTex = tex;
    skyEnvTex = pmrem.fromEquirectangular(tex).texture;
    applySkyMode();
  };
  texLoader.load('/textures/lakeside_hdri_2k.webp', onSkyLoaded, undefined, () => {
    texLoader.load('/textures/sky_landes_hdri.webp', onSkyLoaded);
  });

  const prefersReducedMotion = matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
  const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.04, 8000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.autoRotate = !prefersReducedMotion;
  controls.autoRotateSpeed = 0.9;
  controls.addEventListener('change', () => requestRender(3));
  btnRot.classList.toggle('is-active', controls.autoRotate);
  btnRot.setAttribute('aria-pressed', String(controls.autoRotate));

  scene.add(new THREE.HemisphereLight('#d4e8ff', '#6d6250', 0.72));
  const sun = new THREE.DirectionalLight('#fff2db', 2.85);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);

  const shadowDisk = new THREE.Mesh(
    new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: 0.24 })
  );
  shadowDisk.receiveShadow = true;
  scene.add(shadowDisk);

  const gridHelper = new THREE.GridHelper(20, 20, 0x4f7a9e, 0x263547);
  gridHelper.position.y = 0.002;
  scene.add(gridHelper);

  const stageHolder = new THREE.Group();
  scene.add(stageHolder);

  // Décalage léger du centre visuel selon les panneaux ouverts (catalogue gauche / inspecteur UV droit).
  let uvPanelOpenRef = false;
  let sidebarCollapsedRef = false;
  const applyCameraOffset = () => {
    const w = viewportEl.clientWidth || innerWidth;
    const h = viewportEl.clientHeight || innerHeight;
    camera.aspect = w / h;
    if (w > 960) {
      let shiftX = -210;
      if (sidebarCollapsedRef && uvPanelOpenRef) shiftX = 180;
      else if (sidebarCollapsedRef) shiftX = 0;
      else if (uvPanelOpenRef) shiftX = -10;
      camera.setViewOffset(w, h, shiftX, 0, w, h);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
  };
  applyCameraOffset();

  // ── Charger le manifeste complet des assets ──────────────────────────────
  const manifest = await fetch('/data/sanguinet_library_manifest.json').then(r => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
  const allItems = manifest.items || [];
  const favorites = loadFavorites();
  const thumbnailer = new AssetThumbnailer(220, 146);

  const state = {
    query: '',
    layer: 'all',
    family: 'all',
    onlyFavorites: false,
    onlyPlaceable: false,
    sort: 'layer',
    selectedId: null,
    selectedLod: 'lod0',
    wireframe: false,
    uvOpen: false,
    uvChecker: true,
    uvRepeat: 1,
    uvBackdrop: 'texture', // 'texture' | 'checker' | 'dark'
    uvFitMode: 'unit',     // 'unit' | 'auto'
    uvChannel: 'uv',       // 'uv' | 'uv1'
  };

  let currentRoot = null;
  let currentUvInfo = null;
  let currentFilteredList = [];

  let currentMixer = null;
  let currentFrameRadius = 4;
  let currentFrameCenter = new THREE.Vector3(0, 1, 0);
  let loadTicket = 0;

  const frameCamera = (center, radius) => {
    currentFrameCenter.copy(center);
    currentFrameRadius = Math.max(0.35, radius);
    const dist = currentFrameRadius / Math.sin(THREE.MathUtils.degToRad(camera.fov * 0.5)) * 1.18;
    camera.near = Math.max(0.02, dist * 0.004);
    camera.far = Math.max(400, dist * 25);
    camera.position.set(center.x + dist * 0.72, center.y + dist * 0.42, center.z + dist * 0.72);
    controls.target.copy(center);
    controls.minDistance = Math.max(0.25, currentFrameRadius * 0.35);
    controls.maxDistance = Math.max(25, currentFrameRadius * 14);
    controls.update();
    applyCameraOffset();

    // Adapter disque d'ombre, soleil et grille métrique à la taille de l'asset
    shadowDisk.scale.setScalar(Math.max(1.5, currentFrameRadius * 2.2));
    const gridSpan = Math.max(4, Math.min(400, Math.ceil(currentFrameRadius * 2.8 / 2) * 2));
    gridHelper.scale.setScalar(gridSpan / 20);
    const sDist = Math.max(12, currentFrameRadius * 3.5);
    sun.position.set(center.x + sDist * 0.7, center.y + sDist * 1.15, center.z + sDist * 0.6);
    sun.target.position.copy(center);
    const sc = Math.max(4, currentFrameRadius * 1.6);
    sun.shadow.camera.left = -sc;
    sun.shadow.camera.right = sc;
    sun.shadow.camera.top = sc;
    sun.shadow.camera.bottom = -sc;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = sDist * 4;
    sun.shadow.camera.updateProjectionMatrix();
    requestRender(6);
  };

  const setCameraView = preset => {
    const c = currentFrameCenter;
    const dist = currentFrameRadius / Math.sin(THREE.MathUtils.degToRad(camera.fov * 0.5)) * 1.18;
    if (preset === 'front') {
      camera.position.set(c.x, c.y + dist * 0.14, c.z + dist * 1.02);
    } else if (preset === 'back') {
      camera.position.set(c.x, c.y + dist * 0.18, c.z - dist * 1.02);
    } else if (preset === 'top') {
      camera.position.set(c.x, c.y + dist * 1.15, c.z + dist * 0.08);
    } else {
      camera.position.set(c.x + dist * 0.72, c.y + dist * 0.42, c.z + dist * 0.72);
    }
    controls.target.copy(c);
    controls.update();
    requestRender(4);
  };

  const stepCameraZoom = factor => {
    const offset = camera.position.clone().sub(controls.target);
    const nextLen = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    offset.setLength(nextLen);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    requestRender(4);
  };

  const applyWireframe = () => {
    stageHolder.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if ('wireframe' in m) m.wireframe = state.wireframe;
    });
    btnWire.classList.toggle('is-active', state.wireframe);
    btnWire.setAttribute('aria-pressed', String(state.wireframe));
    requestRender(4);
  };

  const refreshUvInspector = () => {
    uvPanelOpenRef = state.uvOpen;
    uvPanelEl.hidden = !state.uvOpen;
    btnUv.classList.toggle('is-active', state.uvOpen);
    btnUv.setAttribute('aria-pressed', String(state.uvOpen));
    uvCheckerToggleBtn.classList.toggle('is-active', state.uvChecker);
    uvCheckerToggleBtn.setAttribute('aria-pressed', String(state.uvChecker));
    uvFitToggleBtn.classList.toggle('is-active', state.uvFitMode === 'auto');
    uvFitToggleBtn.textContent = state.uvFitMode === 'auto' ? 'Auto' : '0–1';

    for (const b of uvScaleGroup.querySelectorAll('button')) {
      b.classList.toggle('is-active', Number(b.dataset.scale) === state.uvRepeat);
    }
    for (const b of uvBgGroup.querySelectorAll('button')) {
      b.classList.toggle('is-active', b.dataset.bg === state.uvBackdrop);
    }

    applyCameraOffset();

    const checkerActive = state.uvOpen && state.uvChecker;
    applyUvCheckerOverlay(currentRoot, checkerActive, {
      repeat: state.uvRepeat,
      wireframe: state.wireframe,
      channel: state.uvChannel,
    });
    if (!checkerActive) applyWireframe();
    requestRender(4);

    if (!state.uvOpen || !currentRoot) return;

    currentUvInfo = inspectAssetUVs(currentRoot, state.uvChannel);
    const { stats, firstAlbedoImage, firstAlbedoFlipY } = currentUvInfo;

    // Activer/désactiver le bouton UV1 selon présence réelle dans le GLB
    const uv1Btn = uvChanGroup.querySelector('[data-chan="uv1"]');
    if (uv1Btn) {
      uv1Btn.disabled = !stats.hasUV1;
      if (!stats.hasUV1 && state.uvChannel === 'uv1') {
        state.uvChannel = 'uv';
        return refreshUvInspector();
      }
    }
    for (const b of uvChanGroup.querySelectorAll('button')) {
      b.classList.toggle('is-active', b.dataset.chan === state.uvChannel);
    }

    uvStatusEl.textContent = stats.statusLabel;
    uvStatusEl.className = `buv-badge is-${stats.status}`;

    if (!stats.hasChannel) {
      uvCovEl.textContent = '0 %';
      uvOobEl.textContent = '—';
      uvFlipEl.textContent = '—';
      uvStretchEl.textContent = '—';
    } else {
      const cov = stats.uvAreaSum;
      uvCovEl.textContent = cov > 2 ? `×${cov.toFixed(1).replace('.', ',')}` : `${Math.round(cov * 100)} %`;
      uvOobEl.textContent = `${Math.round(stats.outOfUnitRatio * 100)} %`;
      uvFlipEl.textContent = `${Math.round(stats.flippedRatio * 100)} %`;
      uvStretchEl.textContent = stats.stretchIndex < 0.05 ? 'Faible' : stats.stretchIndex.toFixed(2).replace('.', ',');
    }

    const effectiveBg = state.uvBackdrop === 'texture' && !firstAlbedoImage ? 'checker' : state.uvBackdrop;
    renderUvLayoutCanvas(uvCanvasEl, currentRoot, {
      channel: state.uvChannel,
      backdrop: effectiveBg,
      fitMode: state.uvFitMode,
      albedoImage: firstAlbedoImage,
      albedoFlipY: firstAlbedoFlipY,
      stats,
    });
  };

  const selectAsset = async (item, lodKey = 'lod0') => {
    if (!item) return;
    state.selectedId = item.id;
    setProtectedLibraryItem(item.id);
    state.selectedLod = item.lods?.[lodKey] ? lodKey : Object.keys(item.lods || { lod0: 1 })[0];
    const ticket = ++loadTicket;

    for (const c of gridEl.querySelectorAll('.bib-card')) {
      c.classList.toggle('is-selected', c.dataset.id === item.id);
    }

    const layerSpec = STRATE_BY_ID[item.layer];
    const layerAccent = layerSpec?.accent || '#7dc4f2';
    biDot.style.background = layerAccent;
    inspectorEl?.style.setProperty('--layer-accent', layerAccent);
    biLayer.textContent = layerSpec ? `${layerSpec.code} ${layerSpec.shortLabel}` : item.layer;
    biFamily.textContent = item.family;
    biTitle.textContent = item.label;
    const isFav = favorites.has(item.id);
    biFavBtn.classList.toggle('is-active', isFav);
    biFavBtn.setAttribute('aria-pressed', String(isFav));
    biNote.textContent = item.note || '';
    biNote.hidden = !item.note;
    const activeLodInfo = item.lods?.[state.selectedLod];
    biKb.textContent = `${(activeLodInfo?.kb ?? item.kb).toFixed(1).replace('.', ',')} Ko`;
    const isPackExtracted = item.source === 'pack' || item.source === 'house';
    if (item.source === 'pack') {
      biPath.textContent = `${item.packUrl} · #${item.nodeName}`;
    } else if (item.source === 'house') {
      biPath.textContent = `${item.packUrl || item.url} · #House_${item.houseIdx}`;
    } else {
      biPath.textContent = activeLodInfo?.url || item.url;
    }
    if (isPackExtracted) {
      biDownloadLink.href = '#export-glb';
      biDownloadLink.dataset.exportSingle = '1';
      biDownloadLink.download = `${item.stem}.glb`;
    } else {
      delete biDownloadLink.dataset.exportSingle;
      biDownloadLink.href = activeLodInfo?.url || item.url;
      biDownloadLink.download = `${item.stem}.glb`;
    }

    if (APP_SCOPE.annexPages && biPlaceLink) {
      biPlaceLink.hidden = false;
      if (item.placeable) {
        biPlaceLink.href = `./strates.html?place=${encodeURIComponent(item.id)}`;
        biPlaceLink.classList.remove('is-disabled');
        biPlaceLink.textContent = 'Poser dans Strates 3D';
      } else {
        biPlaceLink.href = './strates.html';
        biPlaceLink.classList.remove('is-disabled');
        biPlaceLink.textContent = 'Voir dans Strates 3D';
      }
    } else if (biPlaceLink) {
      biPlaceLink.hidden = true;
    }

    // Sélecteur LOD si plusieurs niveaux disponibles
    lodsHost.innerHTML = '';
    const lodKeys = Object.keys(item.lods || {});
    if (lodKeys.length > 1) {
      for (const k of lodKeys) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `bib-pill${k === state.selectedLod ? ' is-active' : ''}`;
        b.textContent = k.toUpperCase();
        b.title = `${item.lods[k].kb} Ko`;
        b.addEventListener('click', () => void selectAsset(item, k));
        lodsHost.appendChild(b);
      }
    }

    biDim.textContent = 'Chargement…';
    biTris.textContent = '…';
    biMats.textContent = '…';
    viewportEl.setAttribute('aria-busy', 'true');
    if (stageLoadingText) stageLoadingText.textContent = `Chargement : ${item.label}…`;
    if (stageLoadingEl) stageLoadingEl.hidden = false;

    try {
      const { root, metrics, animations } = await loadLibraryAsset(item, state.selectedLod);
      if (ticket !== loadTicket) return;
      if (item.source === 'glb') upgradeDecorMeshesToTSL(root, item.stem);
      stageHolder.clear();
      currentMixer = null;
      currentRoot = root;
      stageHolder.add(root);
      if (animations?.length) {
        currentMixer = new THREE.AnimationMixer(root);
        currentMixer.clipAction(animations[0]).play();
      }
      if (state.uvOpen) {
        state.uvChannel = 'uv';
        refreshUvInspector();
      } else {
        applyWireframe();
      }

      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      frameCamera(center, Math.max(0.25, size.length() * 0.5));

      const [dx, dy, dz] = metrics.size;
      biDim.textContent = `${dx.toFixed(1)} × ${dy.toFixed(1)} × ${dz.toFixed(1)}`;
      biTris.textContent = fmtNum(metrics.triangles);
      biMats.textContent = `${metrics.meshes} / ${Math.max(1, metrics.materials.length)}`;
    } catch (err) {
      if (ticket !== loadTicket) return;
      biDim.textContent = 'Erreur';
      showToast(`Impossible de charger ${item.label} : ${err?.message || err}`);
    } finally {
      if (ticket === loadTicket) {
        viewportEl.removeAttribute('aria-busy');
        if (stageLoadingEl) stageLoadingEl.hidden = true;
      }
    }
  };

  // ── Observer paresseux pour générer les vignettes 3D uniquement quand visibles ─
  const thumbObserver = new IntersectionObserver(entries => {
    for (const ent of entries) {
      if (!ent.isIntersecting) continue;
      const card = ent.target;
      thumbObserver.unobserve(card);
      const item = allItems.find(x => x.id === card.dataset.id);
      if (!item) continue;
      thumbnailer.request(item, dataUrl => {
        if (!card.isConnected) return;
        const box = card.querySelector('.bib-thumb');
        if (!box) return;
        box.classList.remove('is-loading');
        if (!dataUrl) return;
        const ph = box.querySelector('.bib-thumb-ph');
        if (ph) ph.remove();
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = item.label;
        box.prepend(img);
      }, () => !card.isConnected);
    }
  }, { root: gridWrapEl, rootMargin: '140px' });

  const renderLayerTabs = () => {
    layersHost.innerHTML = '';
    for (const tab of LAYER_TABS) {
      const n = tab.id === 'all' ? allItems.length : (manifest.byLayer?.[tab.id] || 0);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `bib-layer-btn${state.layer === tab.id ? ' is-active' : ''}`;
      b.innerHTML = `<i style="background:${tab.accent}"></i><span>${tab.label}</span><em>${n}</em>`;
      b.addEventListener('click', () => {
        state.layer = tab.id;
        state.family = 'all';
        renderLayerTabs();
        renderFamilyPills();
        renderGrid();
      });
      layersHost.appendChild(b);
    }
  };

  const renderFamilyPills = () => {
    const scope = state.layer === 'all' ? allItems : allItems.filter(i => i.layer === state.layer);
    const fams = [...new Set(scope.map(i => i.family))].sort((a, b) => a.localeCompare(b, 'fr'));
    familiesHost.innerHTML = '';
    if (fams.length <= 1) return;

    const mk = (id, label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `bib-layer-btn${state.family === id ? ' is-active' : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => {
        state.family = id;
        renderFamilyPills();
        renderGrid();
      });
      familiesHost.appendChild(b);
    };
    mk('all', 'Toutes familles');
    for (const f of fams) mk(f, f);
  };

  const renderGrid = () => {
    thumbObserver.disconnect();
    const list = filterLibraryItems(allItems, { ...state, favoritesSet: favorites });
    currentFilteredList = list;
    countEl.textContent = `${list.length} / ${allItems.length}`;
    if (searchClearBtn) searchClearBtn.hidden = !state.query;
    emptyEl.hidden = list.length > 0;
    gridEl.innerHTML = '';

    for (const item of list) {
      const lSpec = STRATE_BY_ID[item.layer];
      const card = document.createElement('button');
      card.type = 'button';
      card.setAttribute('role', 'listitem');
      card.className = `bib-card${item.id === state.selectedId ? ' is-selected' : ''}`;
      card.dataset.id = item.id;
      const cachedThumb = thumbnailer.cache.get(item.id);
      const favHtml = favorites.has(item.id) ? '<span class="bib-fav-dot" title="Favori"></span>' : '';

      card.innerHTML = `
        <div class="bib-thumb${cachedThumb ? '' : ' is-loading'}">
          ${cachedThumb ? `<img src="${cachedThumb}" alt="${item.label}" />` : '<span class="bib-thumb-ph">3D</span>'}
          ${favHtml}
          <span class="bib-kb-tag">${item.kb.toFixed(0)} Ko</span>
        </div>
        <div class="bib-card-body">
          <span class="bib-card-meta"><i style="background:${lSpec?.accent || '#7dc4f2'}"></i>${item.family}</span>
          <span class="bib-card-name">${item.label}</span>
        </div>
      `;
      card.addEventListener('click', () => void selectAsset(item, 'lod0'));
      gridEl.appendChild(card);
      if (!cachedThumb) thumbObserver.observe(card);
    }

    if (!state.selectedId && list.length) {
      // Sélectionner un monument emblématique au démarrage (Église ou Mairie ou 1er élément)
      const hero = list.find(x => x.stem === 'eglise_saint_sauveur') || list.find(x => x.stem === 'mairie_sanguinet') || list[0];
      void selectAsset(hero, 'lod0');
    }
  };

  const stepSelectedAsset = delta => {
    const list = currentFilteredList.length ? currentFilteredList : allItems;
    if (!list.length) return;
    const idx = list.findIndex(x => x.id === state.selectedId);
    const nextIdx = idx < 0 ? 0 : (idx + delta + list.length) % list.length;
    const nextItem = list[nextIdx];
    void selectAsset(nextItem, 'lod0');
    const card = gridEl.querySelector(`.bib-card[data-id="${CSS.escape(nextItem.id)}"]`);
    card?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const resetAllFilters = () => {
    state.query = '';
    state.layer = 'all';
    state.family = 'all';
    state.onlyFavorites = false;
    state.onlyPlaceable = false;
    searchInput.value = '';
    favOnlyBtn.classList.remove('is-active');
    favOnlyBtn.setAttribute('aria-pressed', 'false');
    placeOnlyBtn.classList.remove('is-active');
    placeOnlyBtn.setAttribute('aria-pressed', 'false');
    renderLayerTabs();
    renderFamilyPills();
    renderGrid();
  };

  const setSidebarCollapsed = collapsed => {
    sidebarCollapsedRef = collapsed;
    document.body.classList.toggle('is-sidebar-collapsed', collapsed);
    if (sidebarExpandBtn) sidebarExpandBtn.hidden = !collapsed;
    applyCameraOffset();
  };

  // ── Événements filtres & outils ──────────────────────────────────────────────
  searchInput.addEventListener('input', () => { state.query = searchInput.value; renderGrid(); });
  searchClearBtn?.addEventListener('click', () => {
    state.query = '';
    searchInput.value = '';
    renderGrid();
    searchInput.focus();
  });
  resetFiltersBtn?.addEventListener('click', resetAllFilters);
  emptyEl?.addEventListener('click', ev => {
    const btn = ev.target.closest('button[data-suggest]');
    if (!btn) return;
    resetAllFilters();
    state.query = btn.dataset.suggest || '';
    searchInput.value = state.query;
    renderGrid();
  });
  sidebarCollapseBtn?.addEventListener('click', () => setSidebarCollapsed(true));
  sidebarExpandBtn?.addEventListener('click', () => setSidebarCollapsed(false));

  sortSelect.addEventListener('change', () => { state.sort = sortSelect.value; renderGrid(); });
  favOnlyBtn.addEventListener('click', () => {
    state.onlyFavorites = !state.onlyFavorites;
    favOnlyBtn.classList.toggle('is-active', state.onlyFavorites);
    favOnlyBtn.setAttribute('aria-pressed', String(state.onlyFavorites));
    renderGrid();
  });
  placeOnlyBtn.addEventListener('click', () => {
    state.onlyPlaceable = !state.onlyPlaceable;
    placeOnlyBtn.classList.toggle('is-active', state.onlyPlaceable);
    placeOnlyBtn.setAttribute('aria-pressed', String(state.onlyPlaceable));
    renderGrid();
  });

  btnSky.addEventListener('click', () => { useSky = !useSky; applySkyMode(); });
  btnGrid.addEventListener('click', () => {
    gridHelper.visible = !gridHelper.visible;
    btnGrid.classList.toggle('is-active', gridHelper.visible);
    btnGrid.setAttribute('aria-pressed', String(gridHelper.visible));
    requestRender(3);
  });
  btnRot.addEventListener('click', () => {
    controls.autoRotate = !controls.autoRotate;
    btnRot.classList.toggle('is-active', controls.autoRotate);
    btnRot.setAttribute('aria-pressed', String(controls.autoRotate));
    requestRender(3);
  });
  camBarEl?.addEventListener('click', ev => {
    const btn = ev.target.closest('button[data-cam]');
    if (!btn) return;
    setCameraView(btn.dataset.cam);
  });
  zoomInBtn?.addEventListener('click', () => stepCameraZoom(0.78));
  zoomOutBtn?.addEventListener('click', () => stepCameraZoom(1.28));
  biPrevBtn?.addEventListener('click', () => stepSelectedAsset(-1));
  biNextBtn?.addEventListener('click', () => stepSelectedAsset(1));

  // Raccourcis clavier (navigation non-glisser et productivité studio)
  addEventListener('keydown', ev => {
    const tag = (ev.target?.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (ev.key === '/' && !typing && !ev.ctrlKey && !ev.metaKey) {
      ev.preventDefault();
      if (sidebarCollapsedRef) setSidebarCollapsed(false);
      searchInput.focus();
      searchInput.select();
      return;
    }
    if (ev.key === 'Escape') {
      if (state.uvOpen) { state.uvOpen = false; refreshUvInspector(); return; }
      if (state.query) { state.query = ''; searchInput.value = ''; renderGrid(); return; }
      return;
    }
    if (typing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'ArrowRight' || ev.key === ']') { ev.preventDefault(); stepSelectedAsset(1); }
    else if (ev.key === 'ArrowLeft' || ev.key === '[') { ev.preventDefault(); stepSelectedAsset(-1); }
    else if (ev.key === ' ') {
      ev.preventDefault();
      controls.autoRotate = !controls.autoRotate;
      btnRot.classList.toggle('is-active', controls.autoRotate);
      btnRot.setAttribute('aria-pressed', String(controls.autoRotate));
    } else if (ev.key === 'u' || ev.key === 'U') { state.uvOpen = !state.uvOpen; refreshUvInspector(); }
    else if (ev.key === 'w' || ev.key === 'W') {
      state.wireframe = !state.wireframe;
      if (state.uvOpen && state.uvChecker) refreshUvInspector();
      else applyWireframe();
    } else if (ev.key === 'r' || ev.key === 'R') { frameCamera(currentFrameCenter, currentFrameRadius); }
  });
  btnWire.addEventListener('click', () => {
    state.wireframe = !state.wireframe;
    if (state.uvOpen && state.uvChecker) refreshUvInspector();
    else applyWireframe();
  });
  btnUv.addEventListener('click', () => {
    state.uvOpen = !state.uvOpen;
    refreshUvInspector();
  });
  uvCloseBtn.addEventListener('click', () => {
    state.uvOpen = false;
    refreshUvInspector();
  });
  uvCheckerToggleBtn.addEventListener('click', () => {
    state.uvChecker = !state.uvChecker;
    refreshUvInspector();
  });
  uvScaleGroup.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-scale]');
    if (!b) return;
    state.uvRepeat = Number(b.dataset.scale) || 1;
    refreshUvInspector();
  });
  uvBgGroup.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-bg]');
    if (!b) return;
    state.uvBackdrop = b.dataset.bg;
    refreshUvInspector();
  });
  uvFitToggleBtn.addEventListener('click', () => {
    state.uvFitMode = state.uvFitMode === 'unit' ? 'auto' : 'unit';
    refreshUvInspector();
  });
  uvChanGroup.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-chan]');
    if (!b || b.disabled) return;
    state.uvChannel = b.dataset.chan;
    refreshUvInspector();
  });
  uvExportBtn.addEventListener('click', () => {
    const item = allItems.find(x => x.id === state.selectedId);
    const a = document.createElement('a');
    a.href = uvCanvasEl.toDataURL('image/png');
    a.download = `${item?.stem || 'asset'}_${state.uvChannel}_map.png`;
    a.click();
    showToast(`Carte UV exportée : ${a.download}`);
  });
  btnReset.addEventListener('click', () => frameCamera(currentFrameCenter, currentFrameRadius));

  biFavBtn.addEventListener('click', () => {
    if (!state.selectedId) return;
    if (favorites.has(state.selectedId)) favorites.delete(state.selectedId);
    else favorites.add(state.selectedId);
    saveFavorites(favorites);
    biFavBtn.classList.toggle('is-active', favorites.has(state.selectedId));
    renderGrid();
  });

  biCopyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(biPath.textContent);
      showToast(`Chemin copié : ${biPath.textContent}`);
    } catch {
      showToast(biPath.textContent);
    }
  });

  biDownloadLink?.addEventListener('click', async ev => {
    if (biDownloadLink.dataset.exportSingle !== '1') return;
    ev.preventDefault();
    if (!currentRoot) {
      showToast('Modèle en cours de chargement…');
      return;
    }
    const item = allItems.find(x => x.id === state.selectedId);
    const stem = item?.stem || 'asset';
    const restoreChecker = state.uvOpen && state.uvChecker;
    try {
      if (restoreChecker) {
        applyUvCheckerOverlay(currentRoot, false, {
          repeat: state.uvRepeat,
          wireframe: state.wireframe,
          channel: state.uvChannel,
        });
      }
      const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
      const glb = await withRestoredStdMaterials(currentRoot, () => new GLTFExporter().parseAsync(currentRoot, { binary: true }));
      const blob = new Blob([glb], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${stem}.glb`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast(`GLB exporté : ${stem}.glb`);
    } catch (err) {
      showToast(`Erreur d’export GLB : ${err?.message || err}`);
    } finally {
      if (restoreChecker && currentRoot) {
        applyUvCheckerOverlay(currentRoot, true, {
          repeat: state.uvRepeat,
          wireframe: state.wireframe,
          channel: state.uvChannel,
        });
      }
    }
  });

  // Support lien direct ?asset=<id> ou ?layer=<id>
  const params = new URLSearchParams(location.search);
  if (params.get('layer') && LAYER_TABS.some(t => t.id === params.get('layer'))) {
    state.layer = params.get('layer');
  }
  if (params.get('uv') === '1' || params.get('uv') === 'true') {
    state.uvOpen = true;
    uvPanelOpenRef = true;
  }
  renderLayerTabs();
  renderFamilyPills();
  renderGrid();
  if (params.get('asset')) {
    const target = allItems.find(x => x.id === params.get('asset') || x.stem === params.get('asset'));
    if (target) void selectAsset(target, 'lod0');
  }

  window.__bibliotheque = { allItems, state, selectAsset, refreshUvInspector };

  addEventListener('resize', () => {
    const w = viewportEl.clientWidth || innerWidth;
    const h = viewportEl.clientHeight || innerHeight;
    renderer.setSize(w, h);
    applyCameraOffset();
    requestRender(4);
  });

  let renderPipeline = null;
  const postDisabled = typeof location !== 'undefined' && /[?&]post=0\b/.test(location.search);
  if (!postDisabled) {
    try {
      renderPipeline = new THREE.RenderPipeline(renderer);
      const prePass = pass(scene, camera);
      prePass.setMRT(mrt({ output: normalView }));
      const aoPass = ao(prePass.getTextureNode('depth'), prePass.getTextureNode(), camera);
      aoPass.resolutionScale = 0.75;
      aoPass.radius.value = 1.2;
      aoPass.scale.value = 1.1;
      const scenePass = pass(scene, camera);
      scenePass.contextNode = builtinAOContext(aoPass.getTextureNode().sample(screenUV).r);
      const sceneCol = scenePass.getTextureNode('output');
      const bloomPass = bloom(sceneCol, 0.14, 0.32, 0.92);
      renderPipeline.outputNode = sceneCol.add(bloomPass);
    } catch (e) {
      console.warn('[Bibliothèque RenderPipeline fallback]', e);
      renderPipeline = null;
    }
  }

  const prevPos = new THREE.Vector3();
  const prevQuat = new THREE.Quaternion();
  let prevMs = performance.now();
  const loop = nowMs => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) * 0.001));
    prevMs = nowMs;
    prevPos.copy(camera.position);
    prevQuat.copy(camera.quaternion);
    controls.update();
    const moved = prevPos.distanceToSquared(camera.position) > 1e-10
      || Math.abs(prevQuat.dot(camera.quaternion)) < 0.9999999;
    if (currentMixer) currentMixer.update(dt);
    if (controls.autoRotate || Boolean(currentMixer) || moved || dirtyFrames > 0) {
      if (dirtyFrames > 0) dirtyFrames--;
      const bypassPost = !renderPipeline || postDisabled || state.wireframe || (state.uvOpen && state.uvChecker);
      if (bypassPost) renderer.render(scene, camera);
      else renderPipeline.render();
    }
  };
  requestAnimationFrame(loop);
}

boot().catch(err => {
  console.error('[Bibliothèque 3D]', err);
  const t = document.getElementById('bi-title');
  if (t) t.textContent = `Erreur : ${err?.message || err}`;
});
