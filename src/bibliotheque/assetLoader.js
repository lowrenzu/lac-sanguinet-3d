// Chargeur universel + moteur de vignettes 3D hors-écran (1 seul contexte WebGL)
// pour tous les assets de la Bibliothèque Sanguinet (GLB autonomes, 50 décors patrimoniaux,
// packs végétation/urbain LOD0 et flotte de maisons landaises).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createSharedGltfLoader, landmarkMaterials, prepareLandmarkGeometry } from '../landmarks.js';
import { loadSanguinetDecor } from '../sanguinetDecors.js';
import { loadPack } from '../retroWorldPropsV2.js';
import { HOUSE_FLEET_URL, getSharedHouseMaterials } from '../houseFleetAssets.js';
import { downgradePhysicalMaterials } from '../pbrTextures.js';
import { USED_DECOR_MODELS } from '../decorAssets.js';
import { createDecorMaterials } from '../decorMaterials.js';

const MAX_RAW_CACHE = 48;
const rawCache = new Map();
let protectedItemPrefix = '';
let housePackPromise = null;
let sharedDecorMats = null;

export function setProtectedLibraryItem(itemId) {
  protectedItemPrefix = itemId ? `${itemId}|` : '';
}

function getSharedDecorMats() {
  if (!sharedDecorMats) {
    const base = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    base.userData.shared = true;
    sharedDecorMats = createDecorMaterials(base);
  }
  return sharedDecorMats;
}

function disposeTemplateRoot(root) {
  if (!root) return;
  root.traverse(o => {
    if (!o.isMesh) return;
    if (o.geometry && !o.geometry.userData?.shared) {
      o.geometry.dispose?.();
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || m.userData?.shared) continue;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
        if (m[k] && !m[k].userData?.shared) m[k].dispose?.();
      }
      m.dispose?.();
    }
  });
}

function tuneFoliageMats(root, { naturalFoliage = false, enhancedPack = false, calibratedGrass = false } = {}) {
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    // Purger les attributs Vertex Color parasites (masques de vent bleus 3D_Retro_World)
    // tout en préservant les vraies couleurs saisonnières (naturalFoliage = Gravel Rally)
    if (!naturalFoliage && o.geometry?.attributes?.color) {
      o.geometry.deleteAttribute('color');
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!naturalFoliage) mat.vertexColors = false;
      const mn = (mat.name || '').toLowerCase();
      const isBark = /bark|trunk|wood|stem|break/i.test(mn);
      if (!isBark && (mat.map || mat.alphaTest > 0 || mat.transparent)) {
        mat.transparent = false;
        mat.alphaTest = Math.max(0.38, mat.alphaTest || 0.42);
        mat.side = THREE.DoubleSide;
        mat.depthWrite = true;
        mat.roughness = 0.80;
        mat.metalness = 0;
        if (calibratedGrass) {
          mat.color?.setRGB?.(1.12, 1.12, 1.10);
        } else if (naturalFoliage) {
          mat.color?.setRGB?.(1.38, 1.38, 1.38);
        } else if (enhancedPack) {
          mat.color?.setRGB?.(1.16, 1.22, 1.12);
        } else if (mn === 'foliage_deadgrass') {
          mat.color?.setRGB?.(1.45, 1.38, 1.15);
        } else {
          mat.color?.setRGB?.(1.68, 1.88, 1.48);
        }
      } else if (isBark) {
        mat.roughness = 0.88;
        mat.metalness = 0;
        if (naturalFoliage || enhancedPack) mat.color?.setRGB?.(1.14, 1.12, 1.10);
        else mat.color?.setRGB?.(1.38, 1.28, 1.18);
      }
      mat.needsUpdate = true;
    }
  });
}

function measureAndNormalize(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
    box.getCenter(center);
  }
  const wrapper = new THREE.Group();
  wrapper.name = root.name || 'LibraryAsset';
  root.position.x -= center.x;
  root.position.y -= box.isEmpty() ? 0 : box.min.y;
  root.position.z -= center.z;
  wrapper.add(root);

  let meshes = 0;
  let triangles = 0;
  const matNames = new Set();
  wrapper.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    o.castShadow = true;
    o.receiveShadow = true;
    meshes++;
    const idx = o.geometry.index;
    const pos = o.geometry.attributes?.position;
    const count = o.isInstancedMesh ? Math.max(1, o.count || 1) : 1;
    const baseTris = idx ? Math.floor(idx.count / 3) : pos ? Math.floor(pos.count / 3) : 0;
    triangles += baseTris * count;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) if (m?.name) matNames.add(m.name);
  });

  return {
    root: wrapper,
    metrics: {
      size: [Number(size.x.toFixed(2)), Number(size.y.toFixed(2)), Number(size.z.toFixed(2))],
      meshes,
      triangles,
      materials: [...matNames],
    },
  };
}

function extractPackNode(packRoot, nodeName, isFoliage, { naturalFoliage = false, enhancedPack = false, calibratedGrass = false } = {}) {
  const child = packRoot.getObjectByName(nodeName);
  if (!child) throw new Error(`Archétype introuvable : ${nodeName}`);
  child.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(child.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const grp = new THREE.Group();
  grp.name = nodeName;

  child.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    for (let a = o; a && a !== child; a = a.parent) {
      if (/LOD[1-9]/i.test(a.name || '')) return;
    }
    relMat.multiplyMatrices(invRoot, o.matrixWorld);
    const geo = o.geometry.clone();
    geo.applyMatrix4(relMat);
    if (!naturalFoliage && geo.attributes?.color) {
      geo.deleteAttribute('color');
    }
    const mat = Array.isArray(o.material)
      ? o.material.map(mm => (mm ? mm.clone() : new THREE.MeshStandardMaterial({ color: '#9aa49a', roughness: 0.85 })))
      : (o.material ? o.material.clone() : new THREE.MeshStandardMaterial({ color: '#9aa49a', roughness: 0.85 }));
    if (!naturalFoliage) {
      for (const mm of (Array.isArray(mat) ? mat : [mat])) mm.vertexColors = false;
    }
    const m = new THREE.Mesh(geo, mat);
    m.name = o.name || nodeName;
    grp.add(m);
  });
  if (isFoliage) tuneFoliageMats(grp, { naturalFoliage, enhancedPack, calibratedGrass });
  return grp;
}

async function extractHouse(houseIdx) {
  if (!housePackPromise) {
    housePackPromise = createSharedGltfLoader().loadAsync(HOUSE_FLEET_URL).then(g => g.scene || g.scenes?.[0]);
  }
  const pack = await housePackPromise;
  const mats = getSharedHouseMaterials(8);
  const prefix = `House_${houseIdx}_`;
  const grp = new THREE.Group();
  grp.name = `House_${houseIdx}`;
  mats.glassMat.userData.shared = true;
  pack.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.name.startsWith(prefix)) return;
    o.geometry.userData.shared = true;
    const part = o.name.slice(prefix.length);
    let mat = mats.trimMat;
    if (part === 'Wall') { mat = mats.wallMat.clone(); mat.userData = { shared: false }; mat.color.set('#efe7d8'); }
    else if (part === 'Roof') { mat = mats.roofMat.clone(); mat.userData = { shared: false }; mat.color.set('#b66a4c'); }
    else if (part === 'Accent') { mat = mats.accentMat.clone(); mat.userData = { shared: false }; mat.color.set('#5a6d7e'); }
    else if (part === 'Glass') { mat = mats.glassMat; }
    for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap']) {
      if (mat[k]) mat[k].userData.shared = true;
    }
    const m = new THREE.Mesh(o.geometry, mat);
    m.name = o.name;
    m.position.copy(o.position);
    m.quaternion.copy(o.quaternion);
    m.scale.copy(o.scale);
    grp.add(m);
  });
  grp.scale.set(10.5, 4.2, 8.2);
  return grp;
}

const LANDMARK_STEMS = new Set(['eglise_saint_sauveur', 'mairie_sanguinet', 'poste_secours_caton', 'rue_grands_lacs']);
const DECOR_STEMS = new Set(USED_DECOR_MODELS);

export async function loadLibraryAsset(item, lodKey = 'lod0') {
  const url = item.lods?.[lodKey]?.url || item.url;
  const cacheKey = `${item.id}|${lodKey}|${url}`;
  if (rawCache.has(cacheKey)) {
    const existing = rawCache.get(cacheKey);
    rawCache.delete(cacheKey);
    rawCache.set(cacheKey, existing);
  } else {
    const p = (async () => {
      if (item.source === 'pack') {
        const packRoot = await loadPack(item.packUrl);
        const enhancedPack = /arbres_(coniferes|feuillus|foret_landes)_hq\.glb/i.test(item.packUrl || '');
        const calibratedGrass = /herbes_(prairie_4k|landes)_hq\.glb/i.test(item.packUrl || '');
        return {
          ...measureAndNormalize(extractPackNode(packRoot, item.nodeName, item.foliage, {
            naturalFoliage: Boolean(item.naturalFoliage),
            enhancedPack,
            calibratedGrass,
          })),
          animations: [],
        };
      }
      if (item.source === 'house') {
        return { ...measureAndNormalize(await extractHouse(item.houseIdx)), animations: [] };
      }
      if (item.source === 'sanguinetDecor') {
        const obj = await loadSanguinetDecor(item.decorId);
        obj.traverse(o => {
          if (!o.isMesh) return;
          if (o.geometry) o.geometry.userData.shared = true;
          for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
            if (m) m.userData.shared = true;
          }
        });
        return { ...measureAndNormalize(obj), animations: [] };
      }
      const gltf = await createSharedGltfLoader().loadAsync(url);
      const sceneRoot = gltf.scene || gltf.scenes?.[0];
      if (!sceneRoot) throw new Error(`Modèle vide : ${url}`);
      downgradePhysicalMaterials(sceneRoot);
      if (LANDMARK_STEMS.has(item.stem)) {
        const lmMats = landmarkMaterials();
        sceneRoot.traverse(o => {
          if (!o.isMesh) return;
          const rawMatName = (o.material?.name || '').toLowerCase();
          const rawObjName = (o.name || '').toLowerCase();
          const suffix = rawObjName.includes('_') ? rawObjName.slice(rawObjName.lastIndexOf('_') + 1) : rawObjName;
          const cls = lmMats[rawMatName] ? rawMatName : (lmMats[suffix] ? suffix : (lmMats[rawObjName] ? rawObjName : null));
          if (cls) {
            prepareLandmarkGeometry(o.geometry, cls);
            lmMats[cls].userData.shared = true;
            o.material = lmMats[cls];
          }
        });
      } else if (DECOR_STEMS.has(item.stem)) {
        const dm = getSharedDecorMats().forModel(item.stem);
        dm.userData.shared = true;
        sceneRoot.traverse(o => {
          if (!o.isMesh) return;
          const hasEmbeddedTex = Array.isArray(o.material)
            ? o.material.some(m => Boolean(m?.map))
            : Boolean(o.material?.map);
          if (hasEmbeddedTex) return;
          if (o.geometry && !o.geometry.getAttribute('normal')) {
            o.geometry.computeVertexNormals();
          }
          o.material = dm;
        });
      }
      if (item.layer === 'plantes' || item.layer === 'arbres' || item.layer === 'herbe') {
        sceneRoot.traverse(o => {
          if (o.isMesh && o.material && (o.material.alphaTest > 0 || o.material.transparent)) {
            o.material.side = THREE.DoubleSide;
          }
        });
      }
      return { ...measureAndNormalize(sceneRoot), animations: gltf.animations || [] };
    })();
    rawCache.set(cacheKey, p);
    if (rawCache.size > MAX_RAW_CACHE) {
      for (const oldKey of rawCache.keys()) {
        if (oldKey === cacheKey) continue;
        if (protectedItemPrefix && oldKey.startsWith(protectedItemPrefix)) continue;
        const evictedPromise = rawCache.get(oldKey);
        rawCache.delete(oldKey);
        evictedPromise?.then(tpl => disposeTemplateRoot(tpl?.root)).catch(() => {});
        break;
      }
    }
  }
  const tpl = await rawCache.get(cacheKey);
  return {
    root: tpl.root.clone(true),
    metrics: tpl.metrics,
    animations: tpl.animations,
  };
}

/**
 * Moteur de vignettes 3D à contexte unique (220×146) : rend les aperçus à la volée sans saturer WebGL.
 */
export class AssetThumbnailer {
  constructor(width = 220, height = 146) {
    this.width = width;
    this.height = height;
    this.cache = new Map();
    this.queue = [];
    this.busy = false;
    this._inited = false;
  }

  _init() {
    if (this._inited) return;
    this._inited = true;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment()).texture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight('#d6eaff', '#5d5345', 0.85));
    const sun = new THREE.DirectionalLight('#fff2db', 2.4);
    sun.position.set(12, 18, 14);
    this.scene.add(sun);

    this.camera = new THREE.PerspectiveCamera(34, this.width / this.height, 0.02, 5000);
    this.holder = new THREE.Group();
    this.scene.add(this.holder);
  }

  // isStale() : renvoie true si la vignette n'est plus affichée (filtre changé, défilement) :
  // on saute alors le chargement du GLB au lieu de saturer le réseau pour rien.
  request(item, onDone, isStale) {
    if (this.cache.has(item.id)) {
      onDone(this.cache.get(item.id));
      return;
    }
    this.queue.push({ item, onDone, isStale });
    if (!this.busy) void this._drain();
  }

  async _drain() {
    this.busy = true;
    this._init();
    while (this.queue.length) {
      const { item, onDone, isStale } = this.queue.shift();
      if (this.cache.has(item.id)) {
        onDone(this.cache.get(item.id));
        continue;
      }
      if (isStale?.()) continue;
      try {
        // Ne pas rendre automatiquement les blocs quartiers géants (> 900 Ko) en vignette auto s'ils sont très lourds :
        // on les rend quand même proprement !
        const { root } = await loadLibraryAsset(item, item.lods?.lod1 ? 'lod1' : 'lod0');
        this.holder.clear();
        this.holder.add(root);
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const rad = Math.max(0.25, size.length() * 0.5);
        const dist = rad / Math.sin(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * 1.12;
        this.camera.near = Math.max(0.02, dist * 0.01);
        this.camera.far = Math.max(200, dist * 20);
        this.camera.position.set(center.x + dist * 0.72, center.y + dist * 0.42, center.z + dist * 0.72);
        this.camera.lookAt(center);
        this.camera.updateProjectionMatrix();

        this.renderer.render(this.scene, this.camera);
        const dataUrl = this.renderer.domElement.toDataURL('image/webp', 0.82);
        this.holder.clear();
        this.cache.set(item.id, dataUrl);
        onDone(dataUrl);
      } catch {
        onDone(null);
      }
      await new Promise(r => setTimeout(r, 12));
    }
    this.busy = false;
  }
}
