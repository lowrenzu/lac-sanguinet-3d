// Props HQ Poly Haven (CC0) sur les plages, berges et ports du Lac de Sanguinet :
// - Plage de Caton (bois flotté, enrochements alios SE, aire pique-nique & bancs bois)
// - Halte du Pavillon & Promenade de Losa (estacades bois sur l'eau, table, bancs, lampadaires)
// - Port de l'Estey (front de port : bancs & lampadaires)
import * as THREE from 'three';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { createSharedGltfLoader } from './landmarks.js';
import { mergeStaticMeshesByMaterial } from './geometryBatch.js';

const SHORE_PLACEMENTS = [
  // Plage de Caton — 8 bois flottés patinés (bois_flotte_plage_hq.glb, longueur native 2,20 m)
  { file: 'bois_flotte_plage_hq', x: 4874, z: -1462, yaw: 0.4,  scale: 1.9 / 2.20, yOff: -0.02, lodDist: 240 },
  { file: 'bois_flotte_plage_hq', x: 4871, z: -1456, yaw: -0.7, scale: 1.4 / 2.20, yOff: -0.02, lodDist: 240 },
  { file: 'bois_flotte_plage_hq', x: 4868, z: -1464, yaw: 1.2,  scale: 1.6 / 2.20, yOff: -0.02, lodDist: 240 },
  { file: 'bois_flotte_plage_hq', x: 4864, z: -1472, yaw: 0.2,  scale: 2.1 / 2.20, yOff: -0.02, lodDist: 240 },
  { file: 'bois_flotte_plage_hq', x: 4862, z: -1482, yaw: -0.5, scale: 1.7 / 2.20, yOff: -0.02, lodDist: 240 },
  { file: 'bois_flotte_plage_hq', x: 4876, z: -1447, yaw: 0.9,  scale: 1.3 / 2.20, yOff: -0.02, lodDist: 240 },
  { file: 'bois_flotte_plage_hq', x: 4874, z: -1388, yaw: -0.3, scale: 1.8 / 2.20, yOff: -0.02, lodDist: 240 },
  { file: 'bois_flotte_plage_hq', x: 4882, z: -1366, yaw: 0.8,  scale: 1.5 / 2.20, yOff: -0.02, lodDist: 240 },

  // Plage de Caton — 9 blocs d'enrochement alios sur les 3 affleurements SE
  { file: 'enrochement_berge_lac_hq', x: 4869.0, z: -1366.0, yaw: 0.25, scale: 1.25, yOff: -0.04, lodDist: 240 },
  { file: 'enrochement_berge_lac_hq', x: 4867.4, z: -1364.6, yaw: 1.85, scale: 0.88, yOff: -0.04, lodDist: 240 },
  { file: 'enrochement_berge_lac_hq', x: 4870.8, z: -1367.2, yaw: -1.10, scale: 1.02, yOff: -0.04, lodDist: 240 },

  { file: 'enrochement_berge_lac_hq', x: 4876.0, z: -1352.0, yaw: 0.72, scale: 1.32, yOff: -0.04, lodDist: 240 },
  { file: 'enrochement_berge_lac_hq', x: 4874.3, z: -1350.8, yaw: 2.40, scale: 0.82, yOff: -0.04, lodDist: 240 },
  { file: 'enrochement_berge_lac_hq', x: 4877.6, z: -1353.3, yaw: -0.65, scale: 0.96, yOff: -0.04, lodDist: 240 },

  { file: 'enrochement_berge_lac_hq', x: 4864.0, z: -1376.0, yaw: 1.15, scale: 1.18, yOff: -0.04, lodDist: 240 },
  { file: 'enrochement_berge_lac_hq', x: 4862.6, z: -1374.9, yaw: -2.10, scale: 0.78, yOff: -0.04, lodDist: 240 },
  { file: 'enrochement_berge_lac_hq', x: 4865.5, z: -1377.4, yaw: 0.45, scale: 1.05, yOff: -0.04, lodDist: 240 },

  // Plage de Caton — Aire ombragée arrière-plage
  { file: 'table_pique_nique_hq', x: 4879.0, z: -1484.5, yaw: 0.55,  scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'table_pique_nique_hq', x: 4883.5, z: -1478.0, yaw: -0.35, scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'banc_bois_parc_hq',    x: 4875.2, z: -1472.0, yaw: 0.48,  scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'banc_bois_parc_hq',    x: 4881.8, z: -1422.5, yaw: 0.22,  scale: 1.0, yOff: 0.01, lodDist: 240 },

  // Halte du Pavillon & Promenade de Losa
  { file: 'ponton_bois_lac_hq',   x: 4276.5, z: -701.0, yaw: -3.05, scale: 1.0, yOff: 0.05, waterAnchored: true, lodDist: 280 },
  { file: 'ponton_bois_lac_hq',   x: 4109.0, z: -552.0, yaw: -0.52, scale: 1.0, yOff: 0.05, waterAnchored: true, lodDist: 280 },
  { file: 'table_pique_nique_hq', x: 4154.0, z: -554.0, yaw: -0.48, scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'banc_bois_parc_hq',    x: 4136.0, z: -546.0, yaw: -0.50, scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'banc_bois_parc_hq',    x: 4176.0, z: -568.0, yaw: -0.55, scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'lampadaire_parc_hq',   x: 4132.0, z: -543.5, yaw: -0.50, scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'lampadaire_parc_hq',   x: 4179.0, z: -566.5, yaw: -0.55, scale: 1.0, yOff: 0.01, lodDist: 240 },

  // Port de l'Estey — Front de port
  { file: 'banc_bois_parc_hq',    x: 2782.0, z: -34.0, yaw: 3.05, scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'banc_bois_parc_hq',    x: 2838.0, z: -27.5, yaw: 2.95, scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'lampadaire_parc_hq',   x: 2766.0, z: -39.5, yaw: 0.0,  scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'lampadaire_parc_hq',   x: 2854.0, z: -24.0, yaw: 0.0,  scale: 1.0, yOff: 0.01, lodDist: 240 },

  // Port & Plage de Beau-Rivage — Table pique-nique, banc bois & lampadaires de promenade HQ
  { file: 'table_pique_nique_hq', x: 5037.0, z: -759.0, yaw: 0.55, scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'banc_bois_parc_hq',    x: 5050.0, z: -782.0, yaw: -1.2, scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'lampadaire_parc_hq',   x: 5026.0, z: -752.0, yaw: 0.0,  scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'lampadaire_parc_hq',   x: 5046.0, z: -758.0, yaw: 0.0,  scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'lampadaire_parc_hq',   x: 5056.0, z: -742.0, yaw: 0.0,  scale: 1.0, yOff: 0.01, lodDist: 240 },
  { file: 'lampadaire_parc_hq',   x: 5020.0, z: -728.0, yaw: 0.0,  scale: 1.0, yOff: 0.01, lodDist: 240 },
];

export function createLakeShorePropsHQ(parentGroup, {
  sampleGroundYAt,
  getWaterY,
  fetcher = url => fetchT(url, 'decor'),
  maxAniso = 8,
}) {
  const root = new THREE.Group();
  root.name = 'LakeShorePropsHQ';
  parentGroup.add(root);

  let disposed = false;
  let lastDry = false;
  const ownedRes = [];
  const placed = [];

  const updateLayout = (isDry = lastDry) => {
    lastDry = Boolean(isDry);
    const wy = typeof getWaterY === 'function' ? getWaterY() : 0;
    for (const item of placed) {
      const baseY = (item.waterAnchored && !lastDry)
        ? wy
        : sampleGroundYAt(item.x, item.z);
      item.lod.position.set(item.x, baseY + item.yOff, item.z);
    }
  };

  const preparePrototype = (scene, isLamp = false) => {
    scene.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.geometry?.computeBoundingSphere?.();
      ownedRes.push(o.geometry);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        ownedRes.push(m);
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
          if (m[k]) {
            if (k === 'map' || k === 'normalMap') m[k].anisotropy = maxAniso;
            ownedRes.push(m[k]);
          }
        }
        if (isLamp && /verre|led|opale|lentille|lens|glass|diffus/i.test(m.name || '')) {
          m.userData.dynamicMat = true;
        }
      }
    });
    const batch = mergeStaticMeshesByMaterial(scene, {
      skipPredicate: o => Boolean(o.material?.userData?.dynamicMat || o.material?.transparent),
    });
    for (const g of batch.createdGeometries) ownedRes.push(g);
    return scene;
  };

  const ready = (async () => {
    const loader = createSharedGltfLoader();
    const uniqueFiles = [...new Set(SHORE_PLACEMENTS.map(p => p.file))];
    const protos = new Map();

    await Promise.all(uniqueFiles.map(async file => {
      try {
        await waitUnpaused();
        if (disposed) return;
        const res = await fetcher(`/props_v2/${file}.glb`);
        if (!res.ok || disposed) return;
        const buf = await res.arrayBuffer();
        if (disposed) return;
        const gltf = await new Promise((resolve, reject) => loader.parse(buf, '', resolve, reject));
        if (!gltf?.scene || disposed) return;
        protos.set(file, preparePrototype(gltf.scene, file.startsWith('lampadaire')));
      } catch (e) {
        console.warn(`[LakeShorePropsHQ] ${file} :`, e);
      }
    }));

    if (disposed) return;
    for (const p of SHORE_PLACEMENTS) {
      const proto = protos.get(p.file);
      if (!proto) continue;
      const inst = proto.clone(true);
      if (p.scale && p.scale !== 1.0) inst.scale.setScalar(p.scale);
      const lod = new THREE.LOD();
      lod.name = `ShoreHQ_${p.file}`;
      lod.addLevel(inst, 0);
      lod.addLevel(new THREE.Object3D(), p.lodDist || 240);
      lod.rotation.y = p.yaw || 0;
      root.add(lod);
      placed.push({ lod, x: p.x, z: p.z, yOff: p.yOff || 0, waterAnchored: Boolean(p.waterAnchored) });
    }
    updateLayout(lastDry);
  })();

  return {
    root,
    ready,
    updateLayout,
    setVisible: v => { root.visible = Boolean(v); },
    dispose: () => {
      disposed = true;
      const seen = new Set();
      for (const r of ownedRes) {
        if (!r || seen.has(r) || r.userData?.shared) continue;
        seen.add(r);
        if (r.isMaterial) r.userData.disposed = true;
        r.dispose?.();
      }
      root.removeFromParent();
    },
  };
}
