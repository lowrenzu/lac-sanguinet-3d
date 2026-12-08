import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CAMERA_LENSES,
  computeAdaptiveNearFar,
  computeDollyZoomDistance,
  syncOrthoFromPerspective,
  createCameraRig,
} from '../src/cameraRig.js';

test('computeAdaptiveNearFar keeps tight near close to ground and lifts near at high altitude', () => {
  const walk = computeAdaptiveNearFar({ agl: 120, walking: true });
  assert.equal(walk.near, 0.25);

  const low = computeAdaptiveNearFar({ agl: 41 });
  assert.equal(low.near, 0.75);
  assert.ok(low.far <= 100000);

  const high = computeAdaptiveNearFar({ agl: 1200 });
  assert.ok(high.near >= 9.0, `expected near >= 9 at 1200m AGL, got ${high.near}`);
  assert.ok(high.far / high.near < 15000, 'far/near ratio should stay well below 65000:1');
});

test('computeDollyZoomDistance preserves apparent subject height when narrowing FOV', () => {
  const dWide = 200;
  const dTele = computeDollyZoomDistance(dWide, 48, 26);
  const hWide = dWide * Math.tan(THREE.MathUtils.degToRad(48 * 0.5));
  const hTele = dTele * Math.tan(THREE.MathUtils.degToRad(26 * 0.5));
  assert.ok(Math.abs(hWide - hTele) < 1e-3, `apparent height mismatch: ${hWide} vs ${hTele}`);
  assert.ok(dTele > dWide);
});

test('createCameraRig switches cleanly between Perspective lenses and OrthographicCamera', () => {
  const persp = new THREE.PerspectiveCamera(48, 16 / 9, 4, 260000);
  persp.position.set(5041, 41, -668);
  const target = new THREE.Vector3(4960, 0, -860);
  const controls = {
    object: persp,
    target,
    minDistance: 12,
    maxDistance: 32000,
    update() {},
  };

  const rig = createCameraRig({ perspCam: persp, controls });
  assert.equal(rig.getLens(), 'wide');
  assert.equal(rig.isOrtho(), false);

  // Switch to cinema 36° with dolly-zoom
  const distBefore = persp.position.distanceTo(target);
  rig.setLens('cinema');
  assert.equal(persp.fov, CAMERA_LENSES.cinema.fov);
  assert.ok(persp.position.distanceTo(target) > distBefore);

  // Switch to OrthographicCamera
  rig.setLens('ortho');
  assert.equal(rig.isOrtho(), true);
  assert.equal(controls.object, rig.orthoCam);
  assert.ok(rig.orthoCam.top > 0 && rig.orthoCam.right > rig.orthoCam.top);

  // Resize preserves ortho height and updates aspect on both cameras
  const prevTop = rig.orthoCam.top;
  rig.handleResize(1000, 1000, 0);
  assert.equal(persp.aspect, 1);
  assert.ok(Math.abs(rig.orthoCam.right - prevTop) < 1e-3);

  // Switch back to Perspective seamlessly
  rig.orthoCam.zoom = 2.0;
  rig.setLens('wide');
  assert.equal(rig.isOrtho(), false);
  assert.equal(controls.object, persp);
  assert.equal(persp.fov, 48);

  // Sync helper sanity check
  const res = syncOrthoFromPerspective(rig.orthoCam, persp, target, 1.5);
  assert.ok(Math.abs(res.halfW - res.halfH * 1.5) < 1e-3);
});
