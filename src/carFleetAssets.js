// Chargeur unique & moteur d'instanciation partagé des 7 vraies voitures 3D optimisées (/cars_v2/sanguinet_cars_lod1.glb) :
//   0 = VW Golf R Variant 2025   | 1 = VW Golf R32 Mk4     | 2 = Mercedes Classe C W202
//   3 = VW Crafter Utilitaire    | 4 = Aston Martin Vanquish | 5 = Ferrari 308 GTS | 6 = Ferrari Testarossa
// Convention locale identique partout dans l'application : +Z = avant, +Y = haut, y = 0 = contact roues au sol.
import * as THREE from 'three';
import { createSharedGltfLoader } from './landmarks.js';
import { APP_SCOPE } from './appScope.js';

export const CAR_FLEET_URL = '/cars_v2/sanguinet_cars_lod1.glb';
// Version lointaine des 7 voitures (simplification meshoptimizer qui garde vitres, roues et phares ; mêmes noms
// Car_i_Body / Car_i_Detail, même repère). Elle n'est utilisée qu'au-delà de CAR_LOD_FAR_DISTANCE mètres de la caméra,
// là où une voiture fait moins de ~30 px à l'écran : de près, c'est toujours la version complète ci-dessus.
// Optimisation du 07/12/2026 : 520 voitures garées = 9,2 M de triangles en permanence avant ; ~4 fois moins au loin.
export const CAR_FLEET_FAR_URL = '/cars_v2/sanguinet_cars_lod2.glb';
export const CAR_LOD_FAR_DISTANCE = 150;

export const CAR_MODEL_SPECS = [
  { id: 'golf_r',     label: 'VW Golf R Variant',     isVan: false, isSport: false, length: 4.65 },
  { id: 'golf_r32',   label: 'VW Golf R32 Mk4',       isVan: false, isSport: false, length: 4.16 },
  { id: 'w202',       label: 'Mercedes Classe C',     isVan: false, isSport: false, length: 4.48 },
  { id: 'crafter',    label: 'VW Crafter',            isVan: true,  isSport: false, length: 5.76 },
  { id: 'vanquish',   label: 'Aston Martin Vanquish', isVan: false, isSport: true,  length: 4.72 },
  { id: 'f308',       label: 'Ferrari 308 GTS',       isVan: false, isSport: true,  length: 4.24 },
  { id: 'testarossa', label: 'Ferrari Testarossa',    isVan: false, isSport: true,  length: 4.48 },
];

// Palette automobile réaliste du littoral landais (blanc nacré, gris aluminium, ardoise, bleu nuit, bordeaux, sable, vert anglais)
export const REAL_CAR_PALETTE = [
  '#f1f5f9', '#dce2ea', '#9aa4b2', '#4b5563', '#1e293b',
  '#1e3a5f', '#2563eb', '#7f1d1d', '#b91c1c', '#d6cfc2', '#14532d',
];

let sharedMaterials = null;
export function getSharedCarMaterials() {
  if (!sharedMaterials) {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.24,
      metalness: 0.44,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide,
    });
    bodyMat.name = 'SharedCarBodyMat';
    bodyMat.userData.shared = true;

    const detailMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.22,
      envMapIntensity: 1.05,
      side: THREE.DoubleSide,
    });
    detailMat.name = 'SharedCarDetailMat';
    detailMat.userData.shared = true;

    sharedMaterials = { bodyMat, detailMat };
  }
  return sharedMaterials;
}

function ensureColorAttr(geo, r = 0.08, g = 0.09, b = 0.11) {
  if (geo.attributes.color) return geo;
  const count = geo.attributes.position?.count || 0;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = r;
    arr[i * 3 + 1] = g;
    arr[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

let cachedFleetPromise = null;

/**
 * Télécharge et décode une seule fois /cars_v2/sanguinet_cars_lod1.glb (7 archétypes = 14 géométries Draco).
 */
export function loadRealCarFleet() {
  if (cachedFleetPromise) return cachedFleetPromise;
  cachedFleetPromise = (async () => {
    const loader = createSharedGltfLoader();
    const gltf = await loader.loadAsync(CAR_FLEET_URL);
    const byName = new Map();
    gltf.scene.traverse(obj => {
      if (!obj.isMesh || !obj.geometry) return;
      obj.updateMatrixWorld(true);
      const key = obj.name.replace(/\.\d+$/, '');
      byName.set(key, obj.geometry);
    });

    const archetypes = [];
    for (let i = 0; i < CAR_MODEL_SPECS.length; i++) {
      const bodyGeo = byName.get(`Car_${i}_Body`);
      const detailGeo = byName.get(`Car_${i}_Detail`);
      if (!bodyGeo || !detailGeo) continue;
      // Car_i_Body ne doit jamais avoir d'attribut color qui altérerait instanceColor
      if (bodyGeo.attributes.color) bodyGeo.deleteAttribute('color');
      bodyGeo.computeBoundingBox();
      bodyGeo.computeBoundingSphere();
      bodyGeo.userData.shared = true;

      ensureColorAttr(detailGeo);
      detailGeo.computeBoundingBox();
      detailGeo.computeBoundingSphere();
      detailGeo.userData.shared = true;

      // Disposer les matériaux temporaires créés par GLTFLoader (on utilise getSharedCarMaterials)
      archetypes.push({
        index: i,
        ...CAR_MODEL_SPECS[i],
        bodyGeo,
        detailGeo,
      });
    }

    gltf.scene.traverse(obj => {
      if (!obj.isMesh) return;
      if (Array.isArray(obj.material)) obj.material.forEach(m => m?.dispose?.());
      else obj.material?.dispose?.();
    });

    const mats = getSharedCarMaterials();
    return { archetypes, ...mats };
  })().catch(err => {
    cachedFleetPromise = null;
    console.warn('[carFleetAssets] Échec chargement pack voitures:', err);
    return null;
  });
  return cachedFleetPromise;
}

let cachedFarPromise = null;

/**
 * Télécharge une seule fois la version lointaine (/cars_v2/sanguinet_cars_lod2.glb).
 * Renvoie un tableau indexé comme CAR_MODEL_SPECS ({ bodyGeo, detailGeo } ou null), ou null si le fichier manque :
 * dans ce cas toutes les voitures restent en pleine définition, comme avant.
 */
export function loadRealCarFleetFar() {
  if (cachedFarPromise) return cachedFarPromise;
  cachedFarPromise = (async () => {
    const gltf = await createSharedGltfLoader().loadAsync(CAR_FLEET_FAR_URL);
    const byName = new Map();
    gltf.scene.traverse(obj => {
      if (obj.isMesh && obj.geometry) byName.set(obj.name.replace(/\.\d+$/, ''), obj.geometry);
    });
    const out = [];
    for (let i = 0; i < CAR_MODEL_SPECS.length; i++) {
      const bodyGeo = byName.get(`Car_${i}_Body`);
      const detailGeo = byName.get(`Car_${i}_Detail`);
      if (!bodyGeo || !detailGeo) { out.push(null); continue; }
      if (bodyGeo.attributes.color) bodyGeo.deleteAttribute('color');
      ensureColorAttr(detailGeo);
      for (const g of [bodyGeo, detailGeo]) {
        g.computeBoundingBox();
        g.computeBoundingSphere();
        g.userData.shared = true;
      }
      out.push({ bodyGeo, detailGeo });
    }
    gltf.scene.traverse(obj => {
      if (!obj.isMesh) return;
      if (Array.isArray(obj.material)) obj.material.forEach(m => m?.dispose?.());
      else obj.material?.dispose?.();
    });
    return out;
  })().catch(err => {
    console.warn('[carFleetAssets] Version lointaine indisponible, voitures en pleine définition :', err);
    return null;
  });
  return cachedFarPromise;
}

/**
 * Répartition réaliste du parc automobile (berlines/compactes majoritaires, utilitaires & sportives rares).
 */
export function pickCarArchetypeIndex(seed = 0, { allowVan = false, allowSport = true } = {}) {
  const s = Math.abs(Math.sin(seed * 12.9898 + 78.233) * 43758.5453) % 1;
  if (s < 0.34) return 0; // VW Golf R Variant
  if (s < 0.64) return 1; // VW Golf R32
  if (s < 0.88) return 2; // Mercedes C W202
  if (allowVan && s < 0.94) return 3; // VW Crafter
  if (allowSport) {
    if (s < 0.965) return 4; // Aston Vanquish
    if (s < 0.985) return 5; // Ferrari 308
    return 6; // Ferrari Testarossa
  }
  return s < 0.94 ? 0 : 2;
}

const _dummy = new THREE.Object3D();
const _tmpCol = new THREE.Color();
const _m4 = new THREE.Matrix4();
const _camPos = new THREE.Vector3();

/**
 * Monte de vraies voitures instanciées (body + detail par archétype utilisé) dans `parentGroup`.
 * Retourne immédiatement un contrôleur `{ group, refresh(nextListOrFn), dispose() }` :
 * si le pack GLB est encore en cours de décodage, les InstancedMesh apparaissent dès la fin du chargement.
 *
 * @param {THREE.Object3D} parentGroup
 * @param {Array|Function} placementsOrFn Liste (ou getter retournant une liste) d'objets `{ x, y, z, yaw, color, scale?, sx?, sy?, sz?, modelIdx?, allowVan?, allowSport? }`
 *
 * Niveau de détail automatique (opts.lod, actif par défaut) : chaque voiture à plus de opts.farDistance mètres
 * (défaut CAR_LOD_FAR_DISTANCE) de la caméra passe sur la version lointaine, mêmes matériaux, couleurs et ombres.
 * La position de la caméra est lue au rendu (aucun appel à ajouter chez les appelants) et la répartition
 * n'est recalculée que lorsque la caméra s'est déplacée de plus de 6 m.
 */
export function mountRealParkedCars(parentGroup, placementsOrFn, opts = {}) {
  const {
    name = 'RealParkedCars',
    castShadow = true,
    receiveShadow = true,
    allowVan = false,
    allowSport = true,
    onMounted = null,
    lod = true,
    farDistance = CAR_LOD_FAR_DISTANCE,
  } = opts;
  const far2 = farDistance * farDistance;

  const group = new THREE.Group();
  group.name = name;
  group.matrixAutoUpdate = false;
  group.updateMatrix();
  parentGroup.add(group);

  // Voitures désactivées pour l'instant (src/appScope.js) : contrôleur vide, rien n'est chargé ni affiché
  if (!APP_SCOPE.cars) {
    return {
      group,
      refresh() {},
      setVisible(v) { group.visible = Boolean(v); },
      dispose() { group.removeFromParent(); },
    };
  }

  let disposed = false;
  let currentEntries = [];
  let loadedFleet = null;
  let farGeos = null;          // version lointaine par archétype (chargée après la version complète)
  let lastCam = null;          // position caméra de la dernière répartition près / loin
  let sentinel = null;         // objet invisible qui lit la caméra à chaque rendu
  const instancedList = [];

  const getPlacements = () => {
    const raw = typeof placementsOrFn === 'function' ? placementsOrFn() : placementsOrFn;
    return Array.isArray(raw) ? raw : [];
  };

  function applyMatrices(list) {
    if (disposed || !instancedList.length) return;
    for (const bucket of instancedList) {
      const { items } = bucket;
      const n = items.length;
      if (!bucket.mats || bucket.mats.length !== n * 16) bucket.mats = new Float32Array(n * 16);
      if (!bucket.cols || bucket.cols.length !== n * 3) bucket.cols = new Float32Array(n * 3);
      if (!bucket.pos || bucket.pos.length !== n * 3) bucket.pos = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        const idx = items[k].listIdx;
        const p = list[idx] || items[k].p;
        _dummy.position.set(p.x, p.y ?? 0, p.z);
        _dummy.rotation.set(p.pitch || 0, p.yaw || 0, p.roll || 0);
        const s = p.scale ?? 1;
        _dummy.scale.set(p.sx ?? s, p.sy ?? s, p.sz ?? s);
        _dummy.updateMatrix();
        _dummy.matrix.toArray(bucket.mats, k * 16);
        bucket.pos[k * 3] = p.x;
        bucket.pos[k * 3 + 1] = p.y ?? 0;
        bucket.pos[k * 3 + 2] = p.z;
        _tmpCol.set(p.color ?? items[k].p.color ?? REAL_CAR_PALETTE[items[k].listIdx % REAL_CAR_PALETTE.length]);
        _tmpCol.toArray(bucket.cols, k * 3);
      }
    }
    assignLod();
  }

  function finalizeInst(bodyInst, detailInst, n) {
    bodyInst.count = n;
    detailInst.count = n;
    bodyInst.visible = n > 0;
    detailInst.visible = n > 0;
    bodyInst.instanceMatrix.needsUpdate = true;
    detailInst.instanceMatrix.needsUpdate = true;
    if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
    if (n > 0) {
      bodyInst.computeBoundingSphere();
      detailInst.computeBoundingSphere();
    }
  }

  // Répartit chaque voiture entre la version complète (près) et la version lointaine (loin).
  // Sans caméra connue ou sans version lointaine : tout en pleine définition (comportement d'origine).
  function assignLod() {
    if (disposed) return;
    const useFar = Boolean(lod && farGeos && lastCam);
    for (const bucket of instancedList) {
      const { items, mats, cols, pos, bodyInst, detailInst, farBody, farDetail } = bucket;
      if (!mats) continue;
      let nNear = 0, nFar = 0;
      for (let k = 0; k < items.length; k++) {
        let isFar = false;
        if (useFar && farBody) {
          const dx = pos[k * 3] - lastCam.x, dy = pos[k * 3 + 1] - lastCam.y, dz = pos[k * 3 + 2] - lastCam.z;
          isFar = dx * dx + dy * dy + dz * dz > far2;
        }
        _m4.fromArray(mats, k * 16);
        _tmpCol.fromArray(cols, k * 3);
        if (isFar) {
          farBody.setMatrixAt(nFar, _m4);
          farDetail.setMatrixAt(nFar, _m4);
          farBody.setColorAt(nFar, _tmpCol);
          nFar++;
        } else {
          bodyInst.setMatrixAt(nNear, _m4);
          detailInst.setMatrixAt(nNear, _m4);
          bodyInst.setColorAt(nNear, _tmpCol);
          nNear++;
        }
      }
      finalizeInst(bodyInst, detailInst, nNear);
      if (farBody) finalizeInst(farBody, farDetail, nFar);
    }
  }

  function ensureSentinel(fleet) {
    if (sentinel || !lod) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setDrawRange(0, 0);
    sentinel = new THREE.Mesh(g, fleet.bodyMat);
    sentinel.name = `${name}_LodCamera`;
    sentinel.frustumCulled = false;
    sentinel.castShadow = false;
    sentinel.receiveShadow = false;
    sentinel.onBeforeRender = (_renderer, _scene, camera) => {
      if (!farGeos || camera.parent?.isCubeCamera) return;
      camera.getWorldPosition(_camPos);
      if (lastCam && lastCam.distanceToSquared(_camPos) < 36) return;
      lastCam = (lastCam || new THREE.Vector3()).copy(_camPos);
      assignLod();
    };
    group.add(sentinel);
  }

  function buildFromFleet(fleet) {
    if (disposed || !fleet || !fleet.archetypes.length) return;
    loadedFleet = fleet;
    const list = getPlacements();
    if (!list.length) return;

    // Nettoyer d'éventuelles instances précédentes
    while (instancedList.length) {
      const b = instancedList.pop();
      group.remove(b.bodyInst, b.detailInst);
      b.bodyInst.dispose();
      b.detailInst.dispose();
      if (b.farBody) {
        group.remove(b.farBody, b.farDetail);
        b.farBody.dispose();
        b.farDetail.dispose();
      }
    }

    const byArch = new Map();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const rawIdx = Number.isInteger(p.modelIdx)
        ? p.modelIdx
        : pickCarArchetypeIndex(i * 1.73 + (p.x || 0) * 0.13 + (p.z || 0) * 0.29, {
            allowVan: p.allowVan ?? allowVan,
            allowSport: p.allowSport ?? allowSport,
          });
      const archIdx = Math.min(Math.max(0, rawIdx), fleet.archetypes.length - 1);
      if (!byArch.has(archIdx)) byArch.set(archIdx, []);
      byArch.get(archIdx).push({ listIdx: i, p });
    }

    for (const [archIdx, items] of byArch.entries()) {
      const arch = fleet.archetypes[archIdx];
      const bodyInst = new THREE.InstancedMesh(arch.bodyGeo, fleet.bodyMat, items.length);
      const detailInst = new THREE.InstancedMesh(arch.detailGeo, fleet.detailMat, items.length);
      bodyInst.name = `${name}_Body_${arch.id}`;
      detailInst.name = `${name}_Detail_${arch.id}`;
      bodyInst.castShadow = Boolean(castShadow);
      bodyInst.receiveShadow = Boolean(receiveShadow);
      detailInst.castShadow = false;
      detailInst.receiveShadow = Boolean(receiveShadow);
      bodyInst.matrixAutoUpdate = false;
      detailInst.matrixAutoUpdate = false;
      bodyInst.updateMatrix();
      detailInst.updateMatrix();

      // Garantit que instanceColor est alloué sur bodyInst même si certains éléments omettent color
      for (let k = 0; k < items.length; k++) {
        const colVal = items[k].p.color ?? REAL_CAR_PALETTE[(items[k].listIdx) % REAL_CAR_PALETTE.length];
        _tmpCol.set(colVal);
        bodyInst.setColorAt(k, _tmpCol);
      }
      if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;

      group.add(bodyInst, detailInst);

      // Version lointaine du même archétype (mêmes matériaux partagés, mêmes réglages d'ombre)
      let farBody = null, farDetail = null;
      const fg = lod ? farGeos?.[arch.index] : null;
      if (fg) {
        farBody = new THREE.InstancedMesh(fg.bodyGeo, fleet.bodyMat, items.length);
        farDetail = new THREE.InstancedMesh(fg.detailGeo, fleet.detailMat, items.length);
        farBody.name = `${name}_BodyFar_${arch.id}`;
        farDetail.name = `${name}_DetailFar_${arch.id}`;
        farBody.castShadow = Boolean(castShadow);
        farBody.receiveShadow = Boolean(receiveShadow);
        farDetail.castShadow = false;
        farDetail.receiveShadow = Boolean(receiveShadow);
        farBody.matrixAutoUpdate = false;
        farDetail.matrixAutoUpdate = false;
        farBody.updateMatrix();
        farDetail.updateMatrix();
        _tmpCol.set(REAL_CAR_PALETTE[0]);
        for (let k = 0; k < items.length; k++) farBody.setColorAt(k, _tmpCol);   // alloue instanceColor
        farBody.count = 0;
        farDetail.count = 0;
        farBody.visible = false;
        farDetail.visible = false;
        group.add(farBody, farDetail);
      }
      instancedList.push({ arch, bodyInst, detailInst, farBody, farDetail, items });
    }
    ensureSentinel(fleet);

    currentEntries = list;
    applyMatrices(currentEntries);
    onMounted?.(group, instancedList);
  }

  loadRealCarFleet().then(fleet => {
    if (!disposed && fleet) buildFromFleet(fleet);
    if (!lod || disposed || !fleet) return;
    loadRealCarFleetFar().then(geos => {
      if (disposed || !geos) return;
      farGeos = geos;
      if (loadedFleet) buildFromFleet(loadedFleet);
    });
  });

  return {
    group,
    refresh(nextListOrFn = null) {
      if (disposed || !loadedFleet) return;
      const list = typeof nextListOrFn === 'function'
        ? nextListOrFn()
        : (Array.isArray(nextListOrFn) ? nextListOrFn : getPlacements());
      if (!instancedList.length || list.length !== currentEntries.length) {
        buildFromFleet(loadedFleet);
      } else {
        currentEntries = list;
        applyMatrices(list);
      }
    },
    setVisible(v) {
      group.visible = Boolean(v);
    },
    dispose() {
      disposed = true;
      while (instancedList.length) {
        const b = instancedList.pop();
        group.remove(b.bodyInst, b.detailInst);
        b.bodyInst.dispose();
        b.detailInst.dispose();
        if (b.farBody) {
          group.remove(b.farBody, b.farDetail);
          b.farBody.dispose();
          b.farDetail.dispose();
        }
      }
      if (sentinel) {
        group.remove(sentinel);
        sentinel.geometry.dispose();
        sentinel = null;
      }
      group.removeFromParent();
    },
  };
}
