// Fusion des objets fixes d'un décor (audit perf du 24/11) : les ports comptaient ≈ 1 500 maillages séparés, donc
// autant d'appels de dessin. Les maillages fixes qui partagent un matériau sont fusionnés en un seul ; les originaux
// sont masqués. À relancer après chaque recalage (exagération, niveau d'eau), qui déplace ces objets.
// Restent à part : maillages instanciés (bateaux, arbres, roseaux), matériaux transparents ou à shader, objets
// avec un ordre de rendu, et tout ce qui est sous un objet de `exclude` (embarcations qui tanguent…).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function createStaticMerger(root, { exclude = [] } = {}) {
  const excluded = new Set(exclude);
  let merged = [];
  let detached = [];

  const underExcluded = o => {
    for (let p = o; p && p !== root; p = p.parent) if (excluded.has(p)) return true;
    return false;
  };
  const shown = o => {
    for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false;
    return true;
  };

  const restore = () => {
    for (const m of merged) { root.remove(m); m.geometry.dispose(); }
    for (const [o, parent] of detached) {
      o.visible = true;
      if (parent && o.parent !== parent) parent.add(o);
    }
    merged = [];
    detached = [];
  };

  const run = () => {
    restore();
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();

    const groups = new Map();
    root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
      const m = o.material;
      if (!m || Array.isArray(m) || m.isShaderMaterial || m.transparent || o.renderOrder !== 0) return;
      if (underExcluded(o) || !shown(o)) return;
      const g = o.geometry;
      if (!g || !g.attributes.position || g.morphAttributes.position) return;
      const sig = Object.keys(g.attributes).sort().join(',');
      const key = `${m.uuid}|${sig}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
      (groups.get(key) || groups.set(key, []).get(key)).push(o);
    });

    const tmp = new THREE.Matrix4();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const geos = list.map(o => {
        let g = o.geometry.clone();
        if (g.index) { const ni = g.toNonIndexed(); g.dispose(); g = ni; }
        g.applyMatrix4(tmp.multiplyMatrices(inv, o.matrixWorld));
        return g;
      });
      const geo = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, list[0].material);
      mesh.name = 'fusion-statique';
      mesh.castShadow = list[0].castShadow;
      mesh.receiveShadow = list[0].receiveShadow;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      root.add(mesh);
      merged.push(mesh);
      for (const o of list) {
        const parent = o.parent;
        o.visible = false;
        if (parent) parent.remove(o);
        detached.push([o, parent]);
      }
    }
    return { groups: merged.length, objects: detached.length };
  };

  const dispose = () => {
    restore();
  };

  return { run, dispose };
}
