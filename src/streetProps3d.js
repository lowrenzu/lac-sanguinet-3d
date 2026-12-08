/**
 * Habillage vivant 3DStreet (Draco GLB, CC BY-NC-SA 4.0) sur les spots emblématiques du lac :
 * Plage de Caton, Port de Beaurivage, Musée du Lac et Place de la Mairie.
 *
 * Inspiré de 3DStreet 2026.9.0 :
 *  - Affiche immédiatement des « ghost boxes » dimensionnées via bounds.json pendant le téléchargement
 *  - Remplace chaque ghost box individuellement dès que son .glb Draco est décodé
 *  - Clonage squelettique pour les personnages animés + culling d'animation à 260 m
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createSharedGltfLoader } from './landmarks.js';

const BASE_URL = '/props_v2/3dstreet/';

const SPOT_PROPS = [
  // 1. Plage de Caton (esplanade & promenade côté lac)
  { file: 'food_trailer.glb', x: 4862.0, z: -1412.0, yaw: -1.85, yOff: 0.08, scale: 0.92 },
  { file: 'bench.glb', x: 4852.5, z: -1418.2, yaw: -2.15, yOff: 0.08 },
  { file: 'bin.glb', x: 4854.4, z: -1419.4, yaw: 0.3, yOff: 0.08 },
  { file: 'dutch_cycle.glb', x: 4859.2, z: -1416.8, yaw: 0.75, yOff: 0.08 },
  { file: 'stroller_walk_anim.glb', x: 4866.5, z: -1421.5, yaw: -2.0, yOff: 0.08, anim: true },

  // 2. Port de Beaurivage (désactivé : remplacé par l'asset complet port_beaurivage_port/veg.glb)
  // { file: 'bench.glb', x: 4974.5, z: -761.5, yaw: -2.4, yOff: 0.14 },
  // { file: 'bin.glb', x: 4976.2, z: -760.4, yaw: 0.1, yOff: 0.14 },
  // { file: 'cargo_bike.glb', x: 4980.2, z: -759.2, yaw: -1.1, yOff: 0.14 },
  // { file: 'dutch_cyclist_anim.glb', x: 4966.5, z: -766.2, yaw: 0.55, yOff: 0.14, anim: true },

  // 3. Musée du Lac & Place de la Mairie
  { file: 'bench.glb', x: 4972.8, z: -225.0, yaw: 0.35, yOff: 0.14 },
  { file: 'dutch_cycle.glb', x: 4964.2, z: -224.8, yaw: 1.25, yOff: 0.14 },
  { file: 'kid_cyclist_anim.glb', x: 4928.0, z: -273.0, yaw: -0.9, yOff: 0.14, anim: true },
  { file: 'bin.glb', x: 4921.2, z: -278.4, yaw: 0.0, yOff: 0.14 },
];

export function mountStreetProps3D(parentGroup, sampleGroundYAt) {
  const group = new THREE.Group();
  group.name = 'street-props-3dstreet';
  parentGroup.add(group);

  let disposed = false;
  const animatedEntries = [];
  const ghostByFile = new Map();

  // Matériau partagé pour les ghost boxes de chargement (évite le Z-fighting au sol)
  const ghostGeo = new THREE.BoxGeometry(1, 1, 1);
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x7dc4f2,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const removeGhostsForFile = file => {
    const list = ghostByFile.get(file);
    if (!list) return;
    for (const m of list) group.remove(m);
    ghostByFile.delete(file);
  };

  // 1. Afficher instantanément les ghost boxes à la taille exacte (bounds.json ~2 Ko)
  fetch(`${BASE_URL}bounds.json`)
    .then(r => (r.ok ? r.json() : null))
    .then(manifest => {
      if (disposed || !manifest?.models) return;
      for (const spec of SPOT_PROPS) {
        if (ghostByFile.get(spec.file) === null) continue; // déjà chargé
        const meta = manifest.models[spec.file];
        if (!meta?.size) continue;
        const sc = spec.scale || 1;
        const [sx, sy, sz] = meta.size;
        const cx = (meta.min[0] + meta.max[0]) * 0.5 * sc;
        const cy = (meta.min[1] + meta.max[1]) * 0.5 * sc;
        const cz = (meta.min[2] + meta.max[2]) * 0.5 * sc;
        const gy = sampleGroundYAt(spec.x, spec.z);

        const ghost = new THREE.Mesh(ghostGeo, ghostMat);
        ghost.scale.set(Math.max(0.15, sx * sc), Math.max(0.15, sy * sc), Math.max(0.15, sz * sc));
        ghost.position.set(spec.x + cx, gy + (spec.yOff || 0) + cy, spec.z + cz);
        ghost.rotation.y = spec.yaw || 0;
        ghost.renderOrder = 1;
        group.add(ghost);

        if (!ghostByFile.has(spec.file)) ghostByFile.set(spec.file, []);
        ghostByFile.get(spec.file).push(ghost);
      }
    })
    .catch(() => {});

  // 2. Charger chaque GLB Draco / Meshopt / KTX2 en parallèle et remplacer ses ghost boxes dès qu'il arrive
  const loader = createSharedGltfLoader();

  const uniqueFiles = [...new Set(SPOT_PROPS.map(p => p.file))];

  for (const file of uniqueFiles) {
    loader
      .loadAsync(`${BASE_URL}${file}`)
      .then(gltf => {
        if (disposed || !gltf?.scene) return;
        removeGhostsForFile(file);
        ghostByFile.set(file, null);

        for (const spec of SPOT_PROPS) {
          if (spec.file !== file) continue;
          const obj = spec.anim ? cloneSkinned(gltf.scene) : gltf.scene.clone(true);
          const gy = sampleGroundYAt(spec.x, spec.z);
          obj.position.set(spec.x, gy + (spec.yOff || 0), spec.z);
          obj.rotation.y = spec.yaw || 0;
          obj.scale.setScalar(spec.scale || 1);
          obj.traverse(o => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          group.add(obj);

          if (spec.anim && gltf.animations?.length) {
            const mixer = new THREE.AnimationMixer(obj);
            gltf.animations.forEach(clip => mixer.clipAction(clip).play());
            animatedEntries.push({ mixer, x: spec.x, z: spec.z });
          }
        }
      })
      .catch(() => {
        removeGhostsForFile(file);
      });
  }

  function update(dt, playerPos) {
    if (disposed || animatedEntries.length === 0) return;
    const hasP = Boolean(playerPos);
    const px = hasP ? playerPos.x : 0;
    const pz = hasP ? playerPos.z : 0;
    for (let i = 0; i < animatedEntries.length; i++) {
      const ent = animatedEntries[i];
      if (hasP) {
        const dx = px - ent.x;
        const dz = pz - ent.z;
        if (dx * dx + dz * dz > 260 * 260) continue;
      }
      ent.mixer.update(dt);
    }
  }

  function dispose() {
    disposed = true;
    animatedEntries.length = 0;
    ghostByFile.clear();
    parentGroup.remove(group);
    group.traverse(o => {
      if (o.isMesh && o.geometry !== ghostGeo) {
        o.geometry?.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => { if (m && m !== ghostMat) m.dispose(); });
      }
    });
    ghostGeo.dispose();
    ghostMat.dispose();
  }

  return { group, update, dispose };
}
