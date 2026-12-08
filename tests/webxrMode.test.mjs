import test from 'node:test';
import assert from 'node:assert/strict';
import {
  XR_SNAP_ANGLE_RAD,
  stepSnapTurn,
  computeParabolicTeleportArc,
  computeVrFloorY,
  computeMaquetteRigTransform,
  shouldLoadWebXR,
} from '../src/webxrMode.js';

test('stepSnapTurn applies edge-triggered 30deg snap-turn with release hysteresis', () => {
  const state = { latched: false };

  // Deadzone / below threshold: no turn
  assert.deepEqual(stepSnapTurn(0.4, state), { deltaYaw: 0, latched: false });

  // Push right stick right -> clockwise (-30deg) and latches
  const r1 = stepSnapTurn(0.85, state);
  assert.ok(Math.abs(r1.deltaYaw + XR_SNAP_ANGLE_RAD) < 1e-9);
  assert.equal(r1.latched, true);

  // Still held above release (0.45 > 0.30): does not re-trigger
  assert.deepEqual(stepSnapTurn(0.45, state), { deltaYaw: 0, latched: true });

  // Released below 0.30: unlatches cleanly
  assert.deepEqual(stepSnapTurn(0.1, state), { deltaYaw: 0, latched: false });

  // Push left -> counter-clockwise (+30deg)
  const r2 = stepSnapTurn(-0.9, state);
  assert.ok(Math.abs(r2.deltaYaw - XR_SNAP_ANGLE_RAD) < 1e-9);
  assert.equal(r2.latched, true);
});

test('computeParabolicTeleportArc finds terrain intersection and handles no-hit gracefully', () => {
  const arc = computeParabolicTeleportArc({
    origin: { x: 100, y: 20, z: 200 },
    direction: { x: 0, y: 0.2, z: -1 },
    speed: 28,
    maxSteps: 32,
    sampleFloorY: (x, z) => (z < 140 ? 4.5 : 0.15),
  });

  assert.ok(arc.hit, 'expected teleport arc hit');
  assert.ok(arc.hit.z < 140, `expected hit past island step, got z=${arc.hit.z}`);
  assert.ok(Math.abs(arc.hit.y - 4.5) < 1e-6);
  assert.ok(arc.points.length >= 2);
  const lastPt = arc.points[arc.points.length - 1];
  assert.ok(Math.abs(lastPt.y - arc.hit.y) < 1e-6);

  // Starting under the floor immediately aborts cleanly with hit=null
  const blocked = computeParabolicTeleportArc({
    origin: { x: 0, y: -2, z: 0 },
    direction: { x: 0, y: 0, z: -1 },
    sampleFloorY: () => 1,
  });
  assert.equal(blocked.hit, null);
});

test('computeVrFloorY aligns local-floor rig without double-adding eye height', () => {
  // Over land above water
  assert.equal(computeVrFloorY(10, 20, { sampleSurfaceYAt: () => 5.2, getWaterY: () => 0 }), 5.2);
  // Over deep lake water: floats cleanly 0.15m above water level
  assert.ok(Math.abs(computeVrFloorY(10, 20, { sampleSurfaceYAt: () => -12, getWaterY: () => 1.0 }) - 1.15) < 1e-9);
});

test('computeMaquetteRigTransform clamps scale and preserves turntable center', () => {
  const base = computeMaquetteRigTransform({ cx: 500, cz: -300, span: 1150, scaleFactor: 1, yawRad: 0 });
  assert.ok(Math.abs(base.worldScale - 1000) < 1e-6);
  assert.deepEqual(base.position, { x: 500, y: -820, z: -300 + 1150 });
  assert.equal(base.rotationY, 0);

  // Extreme scale factors clamp to [0.35, 3.0]
  const zoomedOut = computeMaquetteRigTransform({ cx: 0, cz: 0, span: 1150, scaleFactor: 0.05 });
  assert.ok(Math.abs(zoomedOut.worldScale - 1000 / 0.35) < 1e-6);
  const zoomedIn = computeMaquetteRigTransform({ cx: 0, cz: 0, span: 1150, scaleFactor: 10 });
  assert.ok(Math.abs(zoomedIn.worldScale - 1000 / 3.0) < 1e-6);

  // Turntable 90deg yaw keeps center (cx, 0, cz) at local (0, 0.82, -1.15)
  const rot90 = computeMaquetteRigTransform({ cx: 500, cz: -300, span: 1150, yawRad: Math.PI / 2 });
  assert.ok(Math.abs(rot90.position.x - (500 + 1150)) < 1e-6);
  assert.ok(Math.abs(rot90.position.z - (-300)) < 1e-6);
});

test('shouldLoadWebXR gates cleanly on navigator.xr or ?xr=1', () => {
  assert.equal(shouldLoadWebXR({}, ''), false);
  assert.equal(shouldLoadWebXR({ xr: {} }, ''), true);
  assert.equal(shouldLoadWebXR({}, '?v=visite&xr=1'), true);
  assert.equal(shouldLoadWebXR({}, '?xr=0'), false);
});
