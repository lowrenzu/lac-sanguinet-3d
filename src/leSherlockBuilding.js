// Le Sherlock — Bar / Tabac / Snack / Laverie (167 Avenue des Grands Lacs, Sanguinet).
// Modèle 3D optimisé (public/models/le_sherlock.glb, Draco + WebP) posé sur l'emprise réelle
// IGN b3903 ([48089, -1154]) en remplacement de la version procédurale générique b3903/mtb.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { getSharedDracoLoader } from './landmarks.js';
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

  let terraceLight = null;
  if (nightLight) {
    terraceLight = new THREE.PointLight('#ffbe73', 0, 14, 1.5);
    terraceLight.position.set(4.8, 3.1, 4.9);
    terraceLight.castShadow = false;
    root.add(terraceLight);
  }

  let disposed = false;
  let loadedModel = null;
  let nightLevel = 0;
  const glowMats = [];
  const signMats = [];
  const ownedRes = [plinthGeo, plinthMat];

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
    if (terraceLight) terraceLight.intensity = lvl * 8.5;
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
  };
  updateLayout();

  const ready = (async () => {
    try {
      await waitUnpaused();
      const buf = await fetcher('/models/le_sherlock.glb').then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      });
      if (disposed) return;
      const loader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());
      const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
      if (disposed) return;

      const model = gltf.scene;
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
            // Vraie vitre architecturale semi-transparente avec reflets clearcoat du ciel et de la rue
            const glassMat = new THREE.MeshPhysicalMaterial({
              name: m.name || 'vitrage_reel',
              color: new THREE.Color('#1a2b3a'),
              roughness: 0.05,
              metalness: 0.12,
              clearcoat: 1.0,
              clearcoatRoughness: 0.03,
              reflectivity: 0.96,
              envMapIntensity: 2.6,
              transparent: true,
              opacity: 0.44,
              depthWrite: false,
            });
            o.castShadow = false;
            m.dispose?.();
            ownedRes.push(glassMat);
            return glassMat;
          }
          ownedRes.push(m);
          if (m.map) { m.map.anisotropy = maxAniso; ownedRes.push(m.map); }
          if (m.normalMap) { m.normalMap.anisotropy = maxAniso; ownedRes.push(m.normalMap); }
          if (m.roughnessMap) ownedRes.push(m.roughnessMap);

          if (/interieur_ombre/i.test(tag)) {
            m.color?.set('#2a231c');
            m.roughness = 0.88;
            glowMats.push(m);
          } else if (/toit|tuile|roof/i.test(tag)) {
            // Éclaircit la toiture trop charbon du GLB pour l'harmoniser aux tuiles canal landaises ensoleillées
            m.color?.set('#e2b89b');
            m.roughness = 0.84;
            m.metalness = 0.02;
          } else if (/lettres_|enseigne_tabac|ouvert|tabac|sherlock|cafe|laverie|snack|pizza/i.test(tag)) {
            const col = m.color ? m.color.clone() : new THREE.Color('#ffe8c4');
            signMats.push({ mat: m, col });
          }
          return m;
        });
        o.material = Array.isArray(o.material) ? nextList : nextList[0];
      });

      loadedModel = model;
      root.add(model);
      applyNightGlow(nightLevel);
      updateLayout();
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
      if (terraceLight) terraceLight.dispose();
      const seen = new Set();
      for (const r of ownedRes) {
        if (!r || seen.has(r)) continue;
        seen.add(r);
        r.dispose?.();
      }
      if (loadedModel) root.remove(loadedModel);
      root.removeFromParent();
    },
  };
}
