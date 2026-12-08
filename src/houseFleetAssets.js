// Chargeur unique & moteur d'instanciation 3D des 6 archétypes de maisons landaises (/houses_v2/sanguinet_houses_lod1.glb) :
//   0 = Villa Landaise Traditionnelle (R+0, auvent bois, volets battants, chaînes d'angle)
//   1 = Villa Côte d'Argent Contemporaine (R+0, large baie vitrée, garage sectionnel)
//   2 = Maison Forestière Pin des Landes (R+0, pignon bois, pergola 3 poteaux)
//   3 = Maison de Bourg Landaise (R+1, bandeau pierre, garde-corps fer forgé)
//   4 = Villa Arcachonnaise / Basque (R+1, toit pignon débordant, balcon bois)
//   5 = Annexe / Garage / Cabanon Landais (petite emprise, porte garage + fenêtre)
import * as THREE from 'three';
import { createSharedGltfLoader } from './landmarks.js';
import { applyPoliigonNormalRough, getSharedCanalTileTextures } from './pbrTextures.js';
import {
  enhanceGameWallMaterial,
  enhanceGameRoofMaterial,
  enhanceGameGlassMaterial,
  getSharedShutterTextures,
} from './gameBuildingShaders.js';

import {
  HOUSE_MODEL_SPECS,
  HOUSE_WALL_PALETTE,
  HOUSE_ROOF_PALETTE,
  HOUSE_ACCENT_PALETTE,
  createRoadPointLookup,
  classifyRealHouseFootprint,
} from './houseClassify.js';

export {
  HOUSE_MODEL_SPECS,
  HOUSE_WALL_PALETTE,
  HOUSE_ROOF_PALETTE,
  HOUSE_ACCENT_PALETTE,
  createRoadPointLookup,
  classifyRealHouseFootprint,
};

export const HOUSE_FLEET_URL = '/houses_v2/sanguinet_houses_lod1.glb';

let sharedHouseMaterials = null;
export function getSharedHouseMaterials(maxAniso = 8) {
  if (!sharedHouseMaterials) {
    const ownedTextures = [];

    const houseNightUniform = { value: 0 };

    const wallMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
    });
    wallMat.name = 'SharedHouseWallMat';
    wallMat.userData.shared = true;
    applyPoliigonNormalRough(wallMat, 'stucco', {
      repeat: [1, 1],
      maxAniso,
      normalScale: 0.38,
      roughness: 0.92,
      trackArr: ownedTextures,
    });
    enhanceGameWallMaterial(wallMat, { grain: 0.12, mottle: 0.18, streaks: 0.20, underAo: 0.38, bump: 0.14, key: 'house-wall' });

    const canal = getSharedCanalTileTextures({ variant: 'warm', maxAniso });
    const roofMat = new THREE.MeshStandardMaterial({
      // Teinte ramenée vers les tuiles PBR Poly Haven des quartiers HD (audit éclairage 05/12) :
      // les toits génériques orange vif rendaient la ville plus claire et plus saturée en vue éloignée
      color: '#d6c2b6',
      map: canal.map,
      bumpMap: canal.bumpMap,
      bumpScale: 0.14,
      roughness: 0.80,
      metalness: 0.02,
      envMapIntensity: 0.30,
      side: THREE.DoubleSide,
    });
    roofMat.name = 'SharedHouseRoofMat';
    roofMat.userData.shared = true;
    enhanceGameRoofMaterial(roofMat, { key: 'house-roof' });

    const shutterTex = getSharedShutterTextures(maxAniso);
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      bumpMap: shutterTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.60,
      metalness: 0.06,
      envMapIntensity: 0.42,
      side: THREE.DoubleSide,
    });
    accentMat.name = 'SharedHouseAccentMat';
    accentMat.userData.shared = true;

    const trimMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.14,
      envMapIntensity: 0.45,
    });
    trimMat.name = 'SharedHouseTrimMat';
    trimMat.userData.shared = true;

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#203448',
      roughness: 0.07,
      metalness: 0.18,
      envMapIntensity: 2.15,
    });
    glassMat.name = 'SharedHouseGlassMat';
    glassMat.userData.shared = true;
    enhanceGameGlassMaterial(glassMat, { variant: 'residential', nightUniform: houseNightUniform, key: 'house-glass' });

    sharedHouseMaterials = { wallMat, roofMat, accentMat, trimMat, glassMat, nightUniform: houseNightUniform, ownedTextures };
  }
  return sharedHouseMaterials;
}

function ensureTrimColorAttr(geo) {
  if (geo.attributes.color) return geo;
  const count = geo.attributes.position?.count || 0;
  const arr = new Float32Array(count * 3);
  arr.fill(0.75);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

let cachedHouseFleetPromise = null;
export function loadRealHouseFleet(maxAniso = 8) {
  if (cachedHouseFleetPromise) return cachedHouseFleetPromise;
  cachedHouseFleetPromise = (async () => {
    const loader = createSharedGltfLoader();
    const gltf = await loader.loadAsync(HOUSE_FLEET_URL);
    const byName = new Map();
    gltf.scene.traverse(obj => {
      if (!obj.isMesh || !obj.geometry) return;
      const key = obj.name.replace(/\.\d+$/, '');
      byName.set(key, obj.geometry);
    });

    const archetypes = [];
    for (let i = 0; i < HOUSE_MODEL_SPECS.length; i++) {
      const wallGeo = byName.get(`House_${i}_Wall`);
      const roofGeo = byName.get(`House_${i}_Roof`);
      const accentGeo = byName.get(`House_${i}_Accent`);
      const trimGeo = byName.get(`House_${i}_Trim`);
      const glassGeo = byName.get(`House_${i}_Glass`);
      if (!wallGeo || !roofGeo || !accentGeo || !trimGeo || !glassGeo) continue;

      for (const g of [wallGeo, roofGeo, accentGeo, glassGeo]) {
        if (g.attributes.color) g.deleteAttribute('color');
        g.computeBoundingBox();
        g.computeBoundingSphere();
        g.userData.shared = true;
      }
      ensureTrimColorAttr(trimGeo);
      trimGeo.computeBoundingBox();
      trimGeo.computeBoundingSphere();
      trimGeo.userData.shared = true;

      archetypes.push({
        index: i,
        ...HOUSE_MODEL_SPECS[i],
        wallGeo,
        roofGeo,
        accentGeo,
        trimGeo,
        glassGeo,
      });
    }

    gltf.scene.traverse(obj => {
      if (!obj.isMesh) return;
      if (Array.isArray(obj.material)) obj.material.forEach(m => m?.dispose?.());
      else obj.material?.dispose?.();
    });

    const mats = getSharedHouseMaterials(maxAniso);
    return { archetypes, ...mats };
  })().catch(err => {
    cachedHouseFleetPromise = null;
    console.warn('[houseFleetAssets] Échec chargement pack maisons:', err);
    return null;
  });
  return cachedHouseFleetPromise;
}

const _dummy = new THREE.Object3D();
const _tmpCol = new THREE.Color();

/**
 * Monte des maisons 3D instanciées (Wall + Roof + Accent + Trim + Glass par archétype) dans `parentGroup`.
 */
export function mountRealHouses(parentGroup, placementsOrFn, opts = {}) {
  const {
    name = 'RealHouses3D',
    castShadow = true,
    receiveShadow = true,
    maxAniso = 8,
    onMounted = null,
  } = opts;

  const group = new THREE.Group();
  group.name = name;
  group.matrixAutoUpdate = false;
  group.updateMatrix();
  parentGroup.add(group);

  let disposed = false;
  let currentEntries = [];
  let loadedFleet = null;
  const instancedList = [];

  const getPlacements = () => {
    const raw = typeof placementsOrFn === 'function' ? placementsOrFn() : placementsOrFn;
    return Array.isArray(raw) ? raw : [];
  };

  function applyMatrices(list) {
    if (disposed || !instancedList.length) return;
    for (const bucket of instancedList) {
      const { wallInst, roofInst, accentInst, trimInst, glassInst, items } = bucket;
      for (let k = 0; k < items.length; k++) {
        const idx = items[k].listIdx;
        const p = list[idx] || items[k].p;
        _dummy.position.set(p.x, p.y ?? 0, p.z);
        _dummy.rotation.set(0, p.yaw || 0, 0);
        _dummy.scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
        _dummy.updateMatrix();
        wallInst.setMatrixAt(k, _dummy.matrix);
        roofInst.setMatrixAt(k, _dummy.matrix);
        accentInst.setMatrixAt(k, _dummy.matrix);
        trimInst.setMatrixAt(k, _dummy.matrix);
        glassInst.setMatrixAt(k, _dummy.matrix);

        _tmpCol.set(p.wallColor || HOUSE_WALL_PALETTE[0]);
        wallInst.setColorAt(k, _tmpCol);
        _tmpCol.set(p.roofColor || HOUSE_ROOF_PALETTE[0]);
        roofInst.setColorAt(k, _tmpCol);
        _tmpCol.set(p.accentColor || HOUSE_ACCENT_PALETTE[0]);
        accentInst.setColorAt(k, _tmpCol);
      }
      for (const inst of [wallInst, roofInst, accentInst, trimInst, glassInst]) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
      if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
      if (roofInst.instanceColor) roofInst.instanceColor.needsUpdate = true;
      if (accentInst.instanceColor) accentInst.instanceColor.needsUpdate = true;
    }
  }

  function clearBuckets() {
    while (instancedList.length) {
      const b = instancedList.pop();
      group.remove(b.wallInst, b.roofInst, b.accentInst, b.trimInst, b.glassInst);
      b.wallInst.dispose();
      b.roofInst.dispose();
      b.accentInst.dispose();
      b.trimInst.dispose();
      b.glassInst.dispose();
    }
  }

  function buildFromFleet(fleet) {
    if (disposed || !fleet || !fleet.archetypes.length) return;
    loadedFleet = fleet;
    const list = getPlacements();
    clearBuckets();
    if (!list.length) return;

    const byArch = new Map();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const archIdx = Math.min(Math.max(0, p.modelIdx | 0), fleet.archetypes.length - 1);
      if (!byArch.has(archIdx)) byArch.set(archIdx, []);
      byArch.get(archIdx).push({ listIdx: i, p });
    }

    for (const [archIdx, items] of byArch.entries()) {
      const arch = fleet.archetypes[archIdx];
      const mk = (geo, mat, suffix, shadowCast) => {
        const m = new THREE.InstancedMesh(geo, mat, items.length);
        m.name = `${name}_${arch.id}_${suffix}`;
        m.castShadow = Boolean(shadowCast);
        m.receiveShadow = Boolean(receiveShadow);
        m.matrixAutoUpdate = false;
        m.updateMatrix();
        return m;
      };

      const wallInst = mk(arch.wallGeo, fleet.wallMat, 'Wall', castShadow);
      const roofInst = mk(arch.roofGeo, fleet.roofMat, 'Roof', castShadow);
      const accentInst = mk(arch.accentGeo, fleet.accentMat, 'Accent', false);
      const trimInst = mk(arch.trimGeo, fleet.trimMat, 'Trim', castShadow);
      const glassInst = mk(arch.glassGeo, fleet.glassMat, 'Glass', false);

      // Pré-alloue instanceColor sur wallInst, roofInst et accentInst
      for (const im of [wallInst, roofInst, accentInst]) {
        for (let k = 0; k < items.length; k++) im.setColorAt(k, _tmpCol.set('#ffffff'));
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }

      group.add(wallInst, roofInst, accentInst, trimInst, glassInst);
      instancedList.push({ wallInst, roofInst, accentInst, trimInst, glassInst, items });
    }

    currentEntries = list;
    applyMatrices(list);
    if (onMounted) onMounted(group);
  }

  loadRealHouseFleet(maxAniso).then(fleet => {
    if (!disposed && fleet) buildFromFleet(fleet);
  });

  return {
    root: group,
    group,
    refresh: (nextOrFn = null) => {
      if (disposed) return;
      // refresh(list => …) : fonction de transformation (1 argument) appliquée aux emplacements courants
      // (main.js recalcule ainsi les hauteurs quand l'exagération change) ; sinon nouvelle liste / fournisseur
      if (typeof nextOrFn === 'function' && nextOrFn.length === 1) placementsOrFn = nextOrFn(getPlacements());
      else if (nextOrFn) placementsOrFn = nextOrFn;
      const list = getPlacements();
      if (!loadedFleet) { currentEntries = list; return; }
      if (list.length !== currentEntries.length) {
        buildFromFleet(loadedFleet);
      } else {
        currentEntries = list;
        applyMatrices(list);
      }
    },
    setNightGlow: (lvl = 0) => {
      const mats = sharedHouseMaterials;
      const k = Math.max(0, Math.min(1, lvl));
      if (mats?.nightUniform) mats.nightUniform.value = k;
    },
    setVisible: v => { group.visible = Boolean(v); },
    dispose: () => {
      disposed = true;
      clearBuckets();
      group.parent?.remove(group);
    },
  };
}
