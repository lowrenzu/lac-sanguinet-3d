// Fusion géométrique statique par matériau et état d'ombres (threejs-geometry) :
// Réduit drastiquement les draw calls des quartiers GLB riches (ex. Port de Beaurivage : 272 meshes)
// en fusionnant les maillages statiques compatibles dans le repère racine du modèle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function isNodeVisibleInSubtree(node, root) {
  for (let cur = node; cur && cur !== root.parent; cur = cur.parent) {
    if (!cur.visible) return false;
  }
  return true;
}

/**
 * Fusionne les maillages statiques partageant exactement le même matériau et les mêmes flags d'ombre.
 */
export function mergeStaticMeshesByMaterial(root, {
  maxVerticesPerBatch = 65000,
  skipPredicate = null,
} = {}) {
  if (!root) {
    return { beforeMeshes: 0, afterMeshes: 0, mergedBatches: 0, removedMeshes: 0, createdGeometries: [] };
  }

  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const localMat = new THREE.Matrix4();
  const groups = new Map();
  let beforeMeshes = 0;

  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (!isNodeVisibleInSubtree(o, root)) return;
    if (o.morphTargetInfluences?.length || Object.keys(o.geometry?.morphAttributes || {}).length) return;
    if (Array.isArray(o.material) || !o.material) return;
    const pos = o.geometry?.attributes?.position;
    if (!pos || pos.count === 0) return;
    if (o.geometry.drawRange?.start > 0) return;
    if (skipPredicate && skipPredicate(o)) return;

    beforeMeshes++;
    const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}`;
    let list = groups.get(key);
    if (!list) {
      list = [];
      groups.set(key, list);
    }
    list.push(o);
  });

  let mergedBatches = 0;
  let removedMeshes = 0;
  const createdGeometries = [];

  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;

    // Intersection exacte des attributs présents sur l'ensemble du groupe
    let common = Object.keys(meshes[0].geometry.attributes);
    for (let i = 1; i < meshes.length; i++) {
      const attrs = meshes[i].geometry.attributes;
      common = common.filter(k => Boolean(attrs[k]));
    }
    if (!common.includes('position')) continue;
    const sampleMat = meshes[0].material;
    if (sampleMat.vertexColors && !common.includes('color')) continue;
    const commonSet = new Set(common);

    const allIndexed = meshes.every(m => Boolean(m.geometry.index));
    const needNonIndexed = !allIndexed && meshes.some(m => Boolean(m.geometry.index));

    const prepared = [];
    for (const mesh of meshes) {
      const g = (needNonIndexed && mesh.geometry.index)
        ? mesh.geometry.toNonIndexed()
        : mesh.geometry.clone();
      for (const attrName of Object.keys(g.attributes)) {
        if (!commonSet.has(attrName)) g.deleteAttribute(attrName);
      }
      localMat.multiplyMatrices(invRoot, mesh.matrixWorld);
      g.applyMatrix4(localMat);
      prepared.push({ mesh, geo: g, verts: g.attributes.position.count });
    }

    // Découpe par paquets <= maxVerticesPerBatch (préserve des buffers indexés compacts)
    const chunks = [];
    let curChunk = [];
    let curVerts = 0;
    for (const item of prepared) {
      if (curChunk.length > 0 && curVerts + item.verts > maxVerticesPerBatch) {
        chunks.push(curChunk);
        curChunk = [];
        curVerts = 0;
      }
      curChunk.push(item);
      curVerts += item.verts;
    }
    if (curChunk.length > 0) chunks.push(curChunk);

    let batchIdx = 0;
    for (const chunk of chunks) {
      if (chunk.length < 2) {
        for (const item of chunk) item.geo.dispose?.();
        continue;
      }
      const merged = mergeGeometries(chunk.map(x => x.geo), false);
      if (!merged) {
        for (const item of chunk) item.geo.dispose?.();
        continue;
      }
      merged.computeBoundingBox();
      merged.computeBoundingSphere();

      const safeMatName = (sampleMat.name || 'mat').replace(/[^a-zA-Z0-9_-]/g, '_');
      const batch = new THREE.Mesh(merged, sampleMat);
      batch.name = `batch_${safeMatName}_${batchIdx++}`;
      batch.castShadow = meshes[0].castShadow;
      batch.receiveShadow = meshes[0].receiveShadow;
      batch.matrixAutoUpdate = false;
      batch.updateMatrix();
      root.add(batch);

      createdGeometries.push(merged);
      mergedBatches++;

      for (const item of chunk) {
        item.mesh.removeFromParent();
        item.mesh.geometry?.dispose?.();
        item.geo.dispose?.();
        removedMeshes++;
      }
    }
  }

  return {
    beforeMeshes,
    afterMeshes: beforeMeshes - removedMeshes + mergedBatches,
    mergedBatches,
    removedMeshes,
    createdGeometries,
  };
}
