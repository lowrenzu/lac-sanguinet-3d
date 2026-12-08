import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeObstacleIndex, makeCollisionIndex } from '../src/explorerPhysics.js';

describe('makeObstacleIndex car-OBB vs poles', () => {
  it('stops and pushes back a rotated car OBB hitting a pole head-on', () => {
    const idx = makeObstacleIndex([{ x: 100, z: 200, r: 0.22, kind: 'pole' }]);
    const heading = 0.65;
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const halfW = 0.85, halfL = 2.1;
    // Place car so front bumper slightly overlaps pole at (100, 200)
    const cx = 100 - fx * (halfL + 0.05);
    const cz = 200 - fz * (halfL + 0.05);

    const hit = idx.resolveCarOBB(cx, cz, heading, halfW, halfL);
    assert.equal(hit.hit, true);
    assert.equal(hit.kind, 'pole');
    assert.ok(hit.pushX * fx + hit.pushZ * fz < 0, 'pushes car backward along -forward');

    // After applying push-out, a re-query has zero penetration
    const after = idx.resolveCarOBB(cx + hit.pushX, cz + hit.pushZ, heading, halfW, halfL);
    assert.equal(after.hit, false);
  });

  it('pushes car laterally on a side scrape without trapping it', () => {
    const idx = makeObstacleIndex([{ x: 0, z: 0, r: 0.25, kind: 'pole' }]);
    const heading = 0; // forward = +Z, right = +X
    const halfW = 0.9, halfL = 2.1;
    // Car center at x = 1.0 so left flank (x = 0.1) overlaps pole (r = 0.25)
    const hit = idx.resolveCarOBB(1.0, 0, heading, halfW, halfL);
    assert.equal(hit.hit, true);
    assert.ok(hit.pushX > 0.14 && hit.pushX < 0.20, `expected lateral push ~0.155, got ${hit.pushX}`);
    assert.ok(Math.abs(hit.pushZ) < 1e-6);

    const after = idx.resolveCarOBB(1.0 + hit.pushX, hit.pushZ, heading, halfW, halfL);
    assert.equal(after.hit, false);
  });

  it('resolves multi-pole cluster (row of 3 bollards spaced 2.2m) without residual overlap', () => {
    const idx = makeObstacleIndex([
      { x: 10.0, z: 20.0, r: 0.16, kind: 'pole' },
      { x: 12.2, z: 20.0, r: 0.16, kind: 'pole' },
      { x: 14.4, z: 20.0, r: 0.16, kind: 'pole' },
    ]);
    const heading = Math.PI * 0.5; // aligned along +X across the row
    const halfW = 0.85, halfL = 2.15;
    const hit = idx.resolveCarOBB(12.2, 20.88, heading, halfW, halfL);
    assert.equal(hit.hit, true);
    assert.ok(hit.count >= 2);
    assert.ok(hit.pushZ > 0);

    const after = idx.resolveCarOBB(12.2 + hit.pushX, 20.88 + hit.pushZ, heading, halfW, halfL);
    assert.equal(after.hit, false);
  });

  it('prevents high-speed tunneling (55 m/s over dt=0.05s) across a thin 0.16m bollard via substepping', () => {
    const idx = makeObstacleIndex([{ x: 50, z: 100, r: 0.16, kind: 'pole' }]);
    const heading = 0;
    const halfW = 0.85, halfL = 2.0;
    let x = 50, z = 96.8; // front bumper starts at z = 98.8, 1.2m behind pole
    const speed = 55; // ~198 km/h
    const dt = 0.05; // 2.75m in a single frame
    const subSteps = Math.max(1, Math.min(8, Math.ceil(Math.abs(speed * dt) / 0.40)));
    const subDt = dt / subSteps;

    let blocked = false;
    for (let s = 0; s < subSteps; s++) {
      const nz = z + speed * subDt;
      const hit = idx.resolveCarOBB(x, nz, heading, halfW, halfL);
      if (hit.hit) {
        x += hit.pushX;
        z = nz + hit.pushZ;
        blocked = true;
        break;
      }
      z = nz;
    }

    assert.equal(blocked, true);
    assert.ok(z + halfL <= 100 - 0.15, `car front (${z + halfL}) must stay behind pole center (100)`);
  });

  it('returns hit=false with zero push for distant poles', () => {
    const idx = makeObstacleIndex([
      { x: 500, z: 500, r: 0.25, kind: 'pole' },
      { x: 0, z: 5.0, r: 0.25, kind: 'pole' },
    ]);
    const res = idx.resolveCarOBB(0, 0, 0, 0.85, 2.0);
    assert.equal(res.hit, false);
    assert.equal(res.pushX, 0);
    assert.equal(res.pushZ, 0);
    assert.equal(res.count, 0);
  });
});

describe('makeCollisionIndex OBB, height & clear point', () => {
  // Square house 10x10m centered at (500, 100), height 6.5m (decimeter encoding)
  const house = [5000, 1000, 65, [-50, -50, 50, -50, 50, 50, -50, 50]];
  const idx = makeCollisionIndex([house]);

  it('hitsOBB catches rotated front bumper penetrating a wall when center + 1.15m misses it', () => {
    // Car oriented along +Z (heading = 0), halfL = 2.15, halfW = 0.9:
    // Center at (500, 93.3) -> 1.7m south of the z=95 wall, so circle r=1.15 misses,
    // but front bumper reaches z = 95.45 inside the building.
    assert.equal(idx(500, 93.3, 1.15), false);
    assert.equal(idx.hitsOBB(500, 93.3, 0, 0.9, 2.15), true);
    assert.equal(idx.hitsOBB(500, 92.5, 0, 0.9, 2.15), false);
  });

  it('buildingHeightAt returns building height on footprint and 0 outside', () => {
    assert.equal(idx.buildingHeightAt(500, 100, 1.0), 6.5);
    assert.equal(idx.buildingHeightAt(506.0, 100, 1.2), 6.5);
    assert.equal(idx.buildingHeightAt(520, 100, 1.0), 0);
  });

  it('findClearPoint moves a point inside a building out to an adjacent clear spot', () => {
    const [cx, cz] = idx.findClearPoint(500, 100, 2.0);
    assert.equal(idx(cx, cz, 2.0), false);
    assert.ok(Math.hypot(cx - 500, cz - 100) >= 6.5);
  });

  it('resolveBuildingOBB pushes a rotated car cleanly outside an L-shaped wall with zero residual overlap', () => {
    // Concave L-shaped building around (200, 200): courtyard in [+0..+6, +0..+6] must stay open
    const lHouse = [2000, 2000, 75, [
      -60, -60,  60, -60,  60,  0,   0,  0,   0, 60, -60, 60,
    ]];
    const lIdx = makeCollisionIndex([lHouse]);

    // Courtyard at (203.5, 203.5) is outside the L-shape (concave safe)
    const openCheck = lIdx.resolveBuildingOBB(203.8, 203.8, 0.4, 0.85, 1.9, 0.36);
    assert.equal(openCheck.hit, false);

    // Angled car scraping south wall (z = 194) from z = 192.1 with heading = 0.35
    const scrape = lIdx.resolveBuildingOBB(200, 192.1, 0.35, 0.9, 2.15, 0.36);
    assert.equal(scrape.hit, true);
    assert.ok(scrape.pushZ < 0, 'pushes car southward away from z=194 wall');

    const after = lIdx.resolveBuildingOBB(200 + scrape.pushX, 192.1 + scrape.pushZ, 0.35, 0.9, 2.15, 0.36);
    assert.equal(after.hit, false);
  });

  it('addBoxCollider registers an oriented 3D OBB footprint that blocks vehicles accurately', () => {
    const boxIdx = makeCollisionIndex([]);
    boxIdx.addBoxCollider(4923.5, -286.5, 4.4, 4.4, 0.25, 3.8);
    assert.equal(boxIdx.buildingHeightAt(4923.5, -286.5, 0.5), 3.8);

    const hit = boxIdx.resolveBuildingOBB(4923.5, -290.2, 0, 0.9, 2.15, 0.36);
    assert.equal(hit.hit, true);
    const resolved = boxIdx.resolveBuildingOBB(4923.5 + hit.pushX, -290.2 + hit.pushZ, 0, 0.9, 2.15, 0.36);
    assert.equal(resolved.hit, false);
  });

  it('castCameraRay clamps chase camera in front of an occluding wall and returns 1 when clear', () => {
    // House occupies x in [495..505], z in [95..105], height 6.5m
    // Car at (500, 91, 1.5), camera trying to sit behind wall at (500, 3.0, 108)
    const blockedT = idx.castCameraRay(500, 1.5, 91, 500, 3.0, 108, 0, 0.7);
    assert.ok(blockedT > 0 && blockedT < 0.3, `expected ray clamped before z=95 wall, got t=${blockedT}`);

    // Clear line of sight south of the house: (500, 1.5, 91) -> (500, 3.0, 82)
    const clearT = idx.castCameraRay(500, 1.5, 91, 500, 3.0, 82, 0, 0.7);
    assert.equal(clearT, 1);
  });
});
