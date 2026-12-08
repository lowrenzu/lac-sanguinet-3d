import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { auditScenePerformance } from '../src/perfMonitor.js';

test('auditScenePerformance detects transmission, double-pass transparent and hidden ancestors', () => {
  const scene = new THREE.Scene();

  const portGroup = new THREE.Group();
  portGroup.name = 'PortGroup';
  const transMat = new THREE.MeshPhysicalMaterial({ transmission: 0.9 });
  const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), transMat);
  m1.castShadow = true;
  m1.matrixAutoUpdate = false;

  const dblMat = new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide });
  const m2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), dblMat);

  const singlePassMat = new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide, forceSinglePass: true });
  const m3 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), singlePassMat);

  portGroup.add(m1, m2, m3);
  scene.add(portGroup);

  const hiddenGroup = new THREE.Group();
  hiddenGroup.name = 'HiddenGroup';
  hiddenGroup.visible = false;
  hiddenGroup.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshPhysicalMaterial({ transmission: 1 })));
  scene.add(hiddenGroup);

  const rep = auditScenePerformance(scene);
  assert.equal(rep.visibleMeshes, 3);
  assert.equal(rep.shadowCasters, 1);
  assert.equal(rep.transmissionMats, 1);
  assert.equal(rep.doublePassTransparent, 1);
  assert.equal(rep.matrixAutoUpdateMeshes, 2);
  assert.equal(rep.topGroups[0].name, 'PortGroup');
  assert.equal(rep.topGroups[0].meshes, 3);
});
