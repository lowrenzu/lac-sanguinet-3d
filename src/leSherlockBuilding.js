// Le Sherlock — Bar / Tabac / Snack / Laverie (167 Avenue des Grands Lacs, Sanguinet).
// Modèle 3D optimisé (public/models/le_sherlock.glb, Draco + WebP) posé sur l'emprise réelle
// IGN b3903 ([48089, -1154]) en remplacement de la version procédurale générique b3903/mtb.
import * as THREE from 'three';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { createSharedGltfLoader } from './landmarks.js';
import { createStaticMerger } from './staticMerge.js';
import { mergeStaticMeshesByMaterial } from './geometryBatch.js';
import { LE_SHERLOCK_POS } from './buildingFilters.js';
export { LE_SHERLOCK_POS };

export const LE_SHERLOCK_KEY = '48089,-1154';

export function createLeSherlock(parentGroup, {
  sampleGroundYAt,
  fetcher = url => fetchT(url, 'decor'),
  maxAniso = 8,
  nightLight = false,
}) {
  const root = new THREE.Group();
  root.name = 'LeSherlock';
  root.position.set(LE_SHERLOCK_POS.x, 0, LE_SHERLOCK_POS.z);
  root.rotation.y = LE_SHERLOCK_POS.yaw;
  parentGroup.add(root);

  // Socle de fondation discret pour éviter tout jour sur la légère pente du trottoir
  const plinthGeo = new THREE.BoxGeometry(21.4, 0.85, 7.6);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#6e6961',
    roughness: 0.94,
    metalness: 0.02,
  });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.set(-0.35, -0.42, 0.0);
  plinth.receiveShadow = true;
  root.add(plinth);

  let disposed = false;
  let loadedModel = null;
  let nightLevel = 0;
  const glowMats = [];
  const signMats = [];
  const ownedRes = [plinthGeo, plinthMat];
  const merger = createStaticMerger(root);

  const applyNightGlow = lvl => {
    nightLevel = lvl;
    // Seul le fond intérieur derrière les vraies vitres s'éclaire doucement le soir (jamais la vitre en orange!)
    for (const m of glowMats) {
      m.emissive.set('#ffd294');
      m.emissiveIntensity = lvl * 0.42;
    }
    for (const { mat, col } of signMats) {
      mat.emissive.copy(col);
      mat.emissiveIntensity = 0.08 + lvl * 1.15;
    }
  };

  // Points d'appui avant/arrière en repère monde pour coller au trottoir de l'Avenue des Grands Lacs
  const sinY = Math.sin(LE_SHERLOCK_POS.yaw);
  const cosY = Math.cos(LE_SHERLOCK_POS.yaw);
  const samplePts = [
    [-8.5, 4.2], [0.0, 4.2], [8.5, 4.2],
    [-8.5, -2.5], [8.5, -2.5],
  ].map(([lx, lz]) => [
    LE_SHERLOCK_POS.x + lx * cosY + lz * sinY,
    LE_SHERLOCK_POS.z - lx * sinY + lz * cosY,
  ]);

  const updateLayout = () => {
    const ys = samplePts.map(([wx, wz]) => sampleGroundYAt(wx, wz));
    const groundY = ys.reduce((a, b) => a + b, 0) / ys.length;
    root.position.y = groundY + 0.02;
    root.updateMatrixWorld(true);
    merger.run();
  };
  updateLayout();

  const prepareModel = model => {
    let sharedGlassMat = null;
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.geometry?.computeBoundingSphere?.();
      ownedRes.push(o.geometry);

      const list = Array.isArray(o.material) ? o.material : [o.material];
      const mName = (o.name || '').toLowerCase();
      const nextList = list.map(m => {
        if (!m) return m;
        const tag = `${m.name || ''} ${mName}`;
        if (/vitrage|glass/i.test(tag)) {
          if (!sharedGlassMat) {
            sharedGlassMat = new THREE.MeshStandardMaterial({
              name: 'vitrage_reel',
              color: new THREE.Color('#1a2b3a'),
              roughness: 0.06,
              metalness: 0.22,
              envMapIntensity: 2.2,
              transparent: true,
              opacity: 0.44,
              depthWrite: false,
            });
            ownedRes.push(sharedGlassMat);
          }
          o.castShadow = false;
          m.dispose?.();
          return sharedGlassMat;
        }
        ownedRes.push(m);
        if (m.map) { m.map.anisotropy = maxAniso; ownedRes.push(m.map); }
        if (m.normalMap) { m.normalMap.anisotropy = maxAniso; ownedRes.push(m.normalMap); }
        if (m.roughnessMap) ownedRes.push(m.roughnessMap);

        if (/interieur_ombre/i.test(tag)) {
          m.color?.set('#4a3f34');
          m.roughness = 0.88;
          m.userData.dynamicMat = true;
          glowMats.push(m);
        } else if (/toit|tuile|roof/i.test(tag)) {
          if (!m.map) m.color?.set('#a65434');
          m.metalness = 0.0;
        } else if (/mortier_pignon/i.test(tag)) {
          if (!m.map) m.color?.set('#9e5a3e');
          m.roughness = 0.92;
        } else if (/lettres_|enseigne_tabac|carotte_tabac|luminaire_chaud|four_pizza|ouvert|tabac|sherlock|cafe|laverie|snack|pizza/i.test(tag)) {
          const col = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b > 0.05)
            ? m.emissive.clone()
            : (m.color ? m.color.clone() : new THREE.Color('#ffe8c4'));
          m.userData.dynamicMat = true;
          signMats.push({ mat: m, col });
        }
        return m;
      });
      o.material = Array.isArray(o.material) ? nextList : nextList[0];
    });
    const batch = mergeStaticMeshesByMaterial(model, {
      skipPredicate: o => Boolean(o.material?.userData?.dynamicMat || o.material?.transparent),
    });
    for (const g of batch.createdGeometries) ownedRes.push(g);
    return model;
  };

  const ready = (async () => {
    try {
      await waitUnpaused();
      const buf = await fetcher('/models/le_sherlock.glb').then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      });
      if (disposed) return;
      const loader = createSharedGltfLoader();
      const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
      if (disposed) return;

      const lod = new THREE.LOD();
      lod.name = 'LeSherlockLOD';
      const model0 = prepareModel(gltf.scene);
      lod.addLevel(model0, 0, 0.06);

      loadedModel = lod;
      root.add(lod);
      applyNightGlow(nightLevel);
      updateLayout();

      // Chargement asynchrone du LOD1 allégé (bascule à 220 m)
      try {
        await waitUnpaused();
        const r1 = await fetcher('/models/le_sherlock_lod1.glb');
        if (r1.ok && !disposed) {
          const b1 = await r1.arrayBuffer();
          if (!disposed) {
            const g1 = await new Promise((res, rej) => loader.parse(b1, '', res, rej));
            if (!disposed && g1?.scene) {
              const model1 = prepareModel(g1.scene);
              lod.addLevel(model1, 220, 0.06);
              applyNightGlow(nightLevel);
            }
          }
        }
      } catch (e1) {
        console.warn('[LeSherlock] LOD1 indisponible :', e1);
      }

      // Chargement asynchrone du LOD2 longue distance (bascule à 540 m)
      try {
        await waitUnpaused();
        const r2 = await fetcher('/models/le_sherlock_lod2.glb');
        if (r2.ok && !disposed) {
          const b2 = await r2.arrayBuffer();
          if (!disposed) {
            const g2 = await new Promise((res, rej) => loader.parse(b2, '', res, rej));
            if (!disposed && g2?.scene) {
              const model2 = prepareModel(g2.scene);
              lod.addLevel(model2, 540, 0.06);
              applyNightGlow(nightLevel);
            }
          }
        }
      } catch (e2) {
        console.warn('[LeSherlock] LOD2 indisponible :', e2);
      }
    } catch (e) {
      console.warn('[LeSherlock] chargement impossible :', e);
    }
  })();

  return {
    root,
    ready,
    updateLayout,
    setNightGlow: applyNightGlow,
    setVisible: v => { root.visible = Boolean(v); },
    dispose: () => {
      disposed = true;
      merger.dispose();
      const seen = new Set();
      for (const r of ownedRes) {
        if (!r || seen.has(r) || r.userData?.shared) continue;
        seen.add(r);
        if (r.isMaterial) r.userData.disposed = true;
        r.dispose?.();
      }
      if (loadedModel) root.remove(loadedModel);
      root.removeFromParent();
    },
  };
}
