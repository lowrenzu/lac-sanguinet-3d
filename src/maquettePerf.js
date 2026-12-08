import * as THREE from 'three';

// Fichiers de données servis en .gz (grilles binaires + JSON volumineux)
export const GZ_DATA_RE = /\.bin$|(?:buildings|sanguinet_forest_trees|roads_cycleways|marine|sanguinet_ports_trees|beaurivage_trees|caton_trees|sanguinet_parks|sanguinet_plots|admin_borders|lake|zone)\.json$/;

// Décode le pré-traitement sans perte DBS1 (delta 16 bits + séparation octets forts/faibles) appliqué aux grilles .bin.gz
export const decodeDbs1IfNeeded = bytes => {
  if (bytes.length < 4 || bytes[0] !== 0x44 || bytes[1] !== 0x42 || bytes[2] !== 0x53 || bytes[3] !== 0x31) return bytes;
  const payloadLen = bytes.length - 4;
  const n = payloadLen >>> 1;
  const out = new Uint8Array(payloadLen);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc = (acc + ((bytes[4 + i] << 8) | bytes[4 + n + i])) & 0xffff;
    out[i * 2] = acc & 0xff;
    out[i * 2 + 1] = acc >>> 8;
  }
  return out;
};

export const gunzipIfNeeded = async bytes => {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b || typeof DecompressionStream === 'undefined') return decodeDbs1IfNeeded(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return decodeDbs1IfNeeded(new Uint8Array(await new Response(stream).arrayBuffer()));
};

/**
 * Libère proprement tous les tampons GPU (géométries, matériaux, textures, InstancedMesh) d'un sous-arbre Three.js,
 * sans toucher aux ressources partagées marquées `userData.shared = true` (flotte de bateaux, lames de pontons, modèles GLB).
 */
export function disposeSubtree(root) {
  if (!root) return;
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();
  root.traverse(o => {
    if (o.geometry && !o.geometry.userData?.shared) geos.add(o.geometry);
    if (o.material) {
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (!m || m.userData?.shared) continue;
        mats.add(m);
        for (const v of Object.values(m)) {
          if (v && v.isTexture && !v.userData?.shared) texs.add(v);
        }
      }
    }
    if (o.isInstancedMesh) o.dispose();
  });
  for (const g of geos) g.dispose();
  for (const t of texs) t.dispose();
  for (const m of mats) m.dispose();
}

/**
 * Intersection rayon / champ de hauteur analytique (marche + dichotomie) :
 * ~0,008 ms au lieu de ~10 ms pour `Raycaster.intersectObject` sur 537 000 triangles (maquettes Baie / Gourgue / Caton).
 */
export function createHeightfieldPicker({ camera, domElement, getBounds, isInside, evalY }) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const box = new THREE.Box3();
  const entry = new THREE.Vector3();
  const exit = new THREE.Vector3();

  return (clientX, clientY) => {
    const rect = domElement.getBoundingClientRect();
    const w = rect.width || window.innerWidth;
    const h = rect.height || window.innerHeight;
    ndc.set(((clientX - rect.left) / w) * 2 - 1, -((clientY - rect.top) / h) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const ray = raycaster.ray;

    const b = getBounds();
    box.min.set(b.minX, b.minY, b.minZ);
    box.max.set(b.maxX, b.maxY, b.maxZ);

    // Distance d'entrée et de sortie du rayon dans la boîte englobante du bloc
    const invX = 1 / (Math.abs(ray.direction.x) > 1e-8 ? ray.direction.x : 1e-8);
    const invY = 1 / (Math.abs(ray.direction.y) > 1e-8 ? ray.direction.y : 1e-8);
    const invZ = 1 / (Math.abs(ray.direction.z) > 1e-8 ? ray.direction.z : 1e-8);
    const tx1 = (box.min.x - ray.origin.x) * invX, tx2 = (box.max.x - ray.origin.x) * invX;
    const ty1 = (box.min.y - ray.origin.y) * invY, ty2 = (box.max.y - ray.origin.y) * invY;
    const tz1 = (box.min.z - ray.origin.z) * invZ, tz2 = (box.max.z - ray.origin.z) * invZ;
    const tMin = Math.max(0, Math.min(tx1, tx2), Math.min(ty1, ty2), Math.min(tz1, tz2));
    const tMax = Math.min(Math.max(tx1, tx2), Math.max(ty1, ty2), Math.max(tz1, tz2));
    if (tMax < tMin) return null;

    const STEPS = 56;
    let prevT = tMin;
    let prevDiff = null;
    for (let i = 0; i <= STEPS; i++) {
      const t = tMin + ((tMax - tMin) * i) / STEPS;
      ray.at(t, entry);
      if (!isInside(entry.x, entry.z)) {
        prevDiff = null;
        prevT = t;
        continue;
      }
      const diff = entry.y - evalY(entry.x, entry.z);
      if (diff <= 0) {
        if (prevDiff !== null && prevDiff > 0) {
          let lo = prevT, hi = t;
          for (let k = 0; k < 7; k++) {
            const mid = (lo + hi) * 0.5;
            ray.at(mid, exit);
            if (exit.y - evalY(exit.x, exit.z) > 0) lo = mid;
            else hi = mid;
          }
          ray.at((lo + hi) * 0.5, hit);
          return isInside(hit.x, hit.z) ? hit.clone() : null;
        }
        // Le rayon entre par une paroi latérale déjà sous la surface du terrain : on ne prend que le dessus
        prevDiff = diff;
        prevT = t;
        continue;
      }
      prevDiff = diff;
      prevT = t;
    }
    return null;
  };
}
