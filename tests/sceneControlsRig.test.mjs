import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  clampControlTargetBounds,
  computeTerrainCameraFloorY,
  computeAdaptiveKeyPanSpeed,
  computeAdaptiveFogDensity,
} from '../src/sceneControlsRig.js';

test('clampControlTargetBounds translates camera with clamped target and leaves interior untouched', () => {
  const bounds = { minX: -100, maxX: 100, minZ: -50, maxZ: 50 };
  const controls = { target: new THREE.Vector3(20, 0, -10) };
  const camera = { position: new THREE.Vector3(30, 40, 10) };

  assert.equal(clampControlTargetBounds(controls, camera, bounds), false);
  assert.deepEqual([controls.target.x, controls.target.z], [20, -10]);
  assert.deepEqual([camera.position.x, camera.position.z], [30, 10]);

  controls.target.set(160, 0, -90);
  camera.position.set(170, 40, -70);
  assert.equal(clampControlTargetBounds(controls, camera, bounds), true);
  assert.deepEqual([controls.target.x, controls.target.z], [100, -50]);
  // Offset vector camera - target (10, 40, 20) is strictly preserved
  assert.deepEqual([camera.position.x, camera.position.y, camera.position.z], [110, 40, -30]);
});

test('computeTerrainCameraFloorY protects high dunes and allows low harbor grazing views', () => {
  const floorDune = computeTerrainCameraFloorY(10, 20, {
    sampleSurfaceYAt: () => 32,
    getWaterY: () => 0,
  });
  assert.equal(floorDune, 34.5);

  const floorWater = computeTerrainCameraFloorY(10, 20, {
    sampleSurfaceYAt: () => -5,
    getWaterY: () => 0,
  });
  assert.equal(floorWater, 3.0);
});

test('computeAdaptiveKeyPanSpeed scales with camera distance and clamps to [4, 65]', () => {
  assert.equal(computeAdaptiveKeyPanSpeed(30), 4);
  assert.ok(Math.abs(computeAdaptiveKeyPanSpeed(500) - 22.5) < 1e-6);
  assert.equal(computeAdaptiveKeyPanSpeed(5000), 65);
});

test('computeAdaptiveFogDensity adapts across grazing, high orbit, Ortho and lakeOnly', () => {
  const base = 0.00001;
  assert.equal(computeAdaptiveFogDensity(base, { isLakeOnly: true }), 0);

  const grazing = computeAdaptiveFogDensity(base, { camY: 40, isOrtho: false });
  assert.ok(grazing > base && Math.abs(grazing - base * 1.12) < 1e-10);

  const mid = computeAdaptiveFogDensity(base, { camY: 500, isOrtho: false });
  assert.ok(Math.abs(mid - base) < 1e-10);

  const high = computeAdaptiveFogDensity(base, { camY: 12000, isOrtho: false });
  assert.ok(Math.abs(high - base * 0.38) < 1e-10);

  const ortho = computeAdaptiveFogDensity(base, { camY: 500, isOrtho: true });
  assert.ok(Math.abs(ortho - base * 0.32) < 1e-10);
});
