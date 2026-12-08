import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mergeStaticMeshesByMaterial } from '../src/geometryBatch.js';
import { createShorelineContour } from '../src/loadingWireframe.js';

test('mergeStaticMeshesByMaterial merges transformed meshes sharing one material into 1 batch mesh', () => {
  const root = new THREE.Group();
  const sharedMat = new THREE.MeshStandardMaterial({ name: 'stone_facade', color: '#cccccc' });

  for (let i = 0; i < 4; i++) {
    const childGroup = new THREE.Group();
    childGroup.position.set(i * 10, 0, i % 2 === 0 ? 0 : 5);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 2), sharedMat);
    mesh.position.set(0, 2, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    childGroup.add(mesh);
    root.add(childGroup);
  }

  const res = mergeStaticMeshesByMaterial(root);
  assert.equal(res.beforeMeshes, 4);
  assert.equal(res.afterMeshes, 1);
  assert.equal(res.mergedBatches, 1);
  assert.equal(res.removedMeshes, 4);

  const batches = [];
  root.traverse(o => { if (o.isMesh) batches.push(o); });
  assert.equal(batches.length, 1);
  const box = batches[0].geometry.boundingBox;
  assert.ok(Math.abs(box.min.x - (-1)) < 1e-4);
  assert.ok(Math.abs(box.max.x - 31) < 1e-4);
  assert.ok(Math.abs(box.max.y - 4) < 1e-4);

  batches[0].geometry.dispose();
  sharedMat.dispose();
});

test('mergeStaticMeshesByMaterial handles mixed indexed/non-indexed and mismatched attributes safely', () => {
  const root = new THREE.Group();
  const sharedMat = new THREE.MeshStandardMaterial({ name: 'asphalt', color: '#333333' });

  const indexedBox = new THREE.BoxGeometry(2, 1, 2); // indexed, has position/normal/uv
  const nonIndexedBox = new THREE.BoxGeometry(2, 1, 2).toNonIndexed();
  nonIndexedBox.deleteAttribute('uv'); // lacks uv

  const m1 = new THREE.Mesh(indexedBox, sharedMat);
  const m2 = new THREE.Mesh(nonIndexedBox, sharedMat);
  m2.position.x = 5;
  root.add(m1, m2);

  const res = mergeStaticMeshesByMaterial(root);
  assert.equal(res.beforeMeshes, 2);
  assert.equal(res.afterMeshes, 1);
  assert.equal(res.mergedBatches, 1);

  const batches = [];
  root.traverse(o => { if (o.isMesh) batches.push(o); });
  assert.equal(batches.length, 1);
  assert.ok(batches[0].geometry.attributes.position);
  assert.equal(batches[0].geometry.attributes.uv, undefined);

  batches[0].geometry.dispose();
  sharedMat.dispose();
});

test('mergeStaticMeshesByMaterial keeps different materials/shadows separate and leaves InstancedMesh untouched', () => {
  const root = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: '#ff0000' });
  const matB = new THREE.MeshStandardMaterial({ color: '#00ff00' });

  const a1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA);
  a1.castShadow = true;
  const a2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA);
  a2.castShadow = false; // different shadow flag -> cannot merge with a1
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matB);
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matA, 3);

  root.add(a1, a2, b1, inst);
  const res = mergeStaticMeshesByMaterial(root);
  assert.equal(res.mergedBatches, 0);
  assert.equal(res.removedMeshes, 0);
  assert.equal(inst.parent, root);

  for (const o of [a1, a2, b1, inst]) o.geometry.dispose();
  matA.dispose();
  matB.dispose();
});

test('createShorelineContour emits a closed THREE.Line instead of LineLoop for WebGPURenderer', () => {
  const { line, geo, mat } = createShorelineContour(3);
  assert.equal(line.isLine, true);
  assert.equal(line.isLineLoop, undefined);
  const pos = geo.attributes.position;
  assert.ok(pos.count > 10);
  const last = pos.count - 1;
  assert.equal(pos.getX(0), pos.getX(last));
  assert.equal(pos.getY(0), pos.getY(last));
  assert.equal(pos.getZ(0), pos.getZ(last));
  geo.dispose();
  mat.dispose();
});
