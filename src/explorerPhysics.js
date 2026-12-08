import { Box3, Matrix3, Ray, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';

const _ray = new Ray();
const _rayDir = new Vector3();
const _hitPt = new Vector3();
const _obbCenter = new Vector3();
const _obbHalf = new Vector3();
const _obbRot = new Matrix3();

export function pointInPolygon(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
export function makeCollisionIndex(buildings, size = 40) {
  const cells = new Map();
  let bStamp = 0;

  const insertBuilding = (ring, height) => {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const z0 = Math.min(...zs), z1 = Math.max(...zs);
    const pad = 1.2;
    const b = {
      ring,
      height,
      x0, x1, z0, z1,
      box3: new Box3(new Vector3(x0 - pad, -60, z0 - pad), new Vector3(x1 + pad, 260, z1 + pad)),
      stamp: 0,
    };
    for (let x = Math.floor(x0 / size); x <= Math.floor(x1 / size); x++) {
      for (let z = Math.floor(z0 / size); z <= Math.floor(z1 / size); z++) {
        const key = `${x},${z}`;
        let list = cells.get(key);
        if (!list) { list = []; cells.set(key, list); }
        list.push(b);
      }
    }
    return b;
  };

  for (const [cx, cz, h, pts] of (buildings || [])) {
    if (!pts || pts.length < 6) continue;
    const ring = [];
    for (let i = 0; i < pts.length; i += 2) ring.push([(cx + pts[i]) / 10, (cz + pts[i + 1]) / 10]);
    insertBuilding(ring, (h || 40) / 10);
  }

  const hitBuildingAt = (px, pz) => {
    const list = cells.get(`${Math.floor(px / size)},${Math.floor(pz / size)}`);
    if (!list) return null;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (px >= b.x0 && px <= b.x1 && pz >= b.z0 && pz <= b.z1 && pointInPolygon(px, pz, b.ring)) return b;
    }
    return null;
  };

  const check = (x, z, radius = 0.6) => {
    if (hitBuildingAt(x, z)) return true;
    if (!(radius > 0)) return false;
    const d = radius * Math.SQRT1_2;
    return Boolean(
      hitBuildingAt(x + radius, z) || hitBuildingAt(x - radius, z) ||
      hitBuildingAt(x, z + radius) || hitBuildingAt(x, z - radius) ||
      hitBuildingAt(x + d, z + d) || hitBuildingAt(x - d, z + d) ||
      hitBuildingAt(x + d, z - d) || hitBuildingAt(x - d, z - d)
    );
  };

  check.addBoxCollider = (cx, cz, w, d, yaw = 0, height = 3.5) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    _obbCenter.set(cx, height * 0.5, cz);
    _obbHalf.set(w * 0.5, height * 0.5, d * 0.5);
    _obbRot.set(c, 0, s, 0, 1, 0, -s, 0, c);
    const obb = new OBB(_obbCenter.clone(), _obbHalf.clone(), _obbRot.clone());
    const hw = obb.halfSize.x, hd = obb.halfSize.z;
    const e = obb.rotation.elements;
    const rx = e[0], rz = e[2], fx = e[6], fz = e[8];
    const ring = [
      [cx - rx * hw - fx * hd, cz - rz * hw - fz * hd],
      [cx + rx * hw - fx * hd, cz + rz * hw - fz * hd],
      [cx + rx * hw + fx * hd, cz + rz * hw + fz * hd],
      [cx - rx * hw + fx * hd, cz - rz * hw + fz * hd],
    ];
    const b = insertBuilding(ring, height);
    b.obb = obb;
  };

  // Exact 4-axis 2D SAT between expanded car OBB and every building wall segment (convex & concave safe)
  const testSegmentOBB = (x, z, rx, rz, fx, fz, hw, hl, ax, az, bx, bz, outAxis) => {
    const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
    const ex = (bx - ax) * 0.5, ez = (bz - az) * 0.5;
    const segHalf = Math.hypot(ex, ez);
    if (segHalf < 1e-5) return 0;
    const ux = ex / segHalf, uz = ez / segHalf;
    const nx = -uz, nz = ux;
    const dx = x - mx, dz = z - mz;

    let minPen = Infinity, bestAx = 0, bestAz = 0;
    // Test 4 SAT axes: R, F, N (wall normal), U (wall tangent)
    for (let k = 0; k < 4; k++) {
      const tax = k === 0 ? rx : k === 1 ? fx : k === 2 ? nx : ux;
      const taz = k === 0 ? rz : k === 1 ? fz : k === 2 ? nz : uz;
      const proj = dx * tax + dz * taz;
      const rCar = hw * Math.abs(rx * tax + rz * taz) + hl * Math.abs(fx * tax + fz * taz);
      const rSeg = k === 2 ? 0.02 : (k === 3 ? segHalf : segHalf * Math.abs(ux * tax + uz * taz));
      const ov = (rCar + rSeg) - Math.abs(proj);
      if (ov <= 0) return 0;
      if (ov < minPen) {
        minPen = ov;
        const sgn = proj >= 0 ? 1 : -1;
        bestAx = tax * sgn;
        bestAz = taz * sgn;
      }
    }
    outAxis.x = bestAx;
    outAxis.z = bestAz;
    return minPen;
  };
  const _segAxis = { x: 0, z: 0 };

  check.resolveBuildingOBB = (
    cx, cz, heading, halfW, halfL, margin = 0.36,
    out = { hit: false, pushX: 0, pushZ: 0, nx: 0, nz: 0 }
  ) => {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    const hw = halfW + margin, hl = halfL + margin;
    const qR = Math.hypot(hw, hl) + 0.5;

    let x = cx, z = cz;
    let hit = false, bestPen = 0, bestNx = 0, bestNz = 0;

    for (let pass = 0; pass < 3; pass++) {
      bStamp++;
      const gx0 = Math.floor((x - qR) / size), gx1 = Math.floor((x + qR) / size);
      const gz0 = Math.floor((z - qR) / size), gz1 = Math.floor((z + qR) / size);
      let passHits = 0;

      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const list = cells.get(`${gx},${gz}`);
          if (!list) continue;
          for (let bi = 0; bi < list.length; bi++) {
            const b = list[bi];
            if (b.stamp === bStamp) continue;
            b.stamp = bStamp;
            if (x + qR < b.x0 || x - qR > b.x1 || z + qR < b.z0 || z - qR > b.z1) continue;

            // If center itself is inside polygon, push straight out across closest edge
            if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && pointInPolygon(x, z, b.ring)) {
              let minD = Infinity, enx = 0, enz = 1;
              const ring = b.ring;
              for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const ax = ring[j][0], az = ring[j][1], bx = ring[i][0], bz = ring[i][1];
                const edx = bx - ax, edz = bz - az, l2 = edx * edx + edz * edz;
                if (l2 < 1e-6) continue;
                const t = Math.max(0, Math.min(1, ((x - ax) * edx + (z - az) * edz) / l2));
                const px = ax + edx * t, pz = az + edz * t;
                const d = Math.hypot(x - px, z - pz);
                if (d < minD) {
                  minD = d;
                  if (d > 1e-5) { enx = (px - x) / d; enz = (pz - z) / d; }
                }
              }
              const rOut = hw * Math.abs(rx * enx + rz * enz) + hl * Math.abs(fx * enx + fz * enz);
              const pen = minD + rOut + 0.02;
              x += enx * pen;
              z += enz * pen;
              hit = true;
              passHits++;
              if (pen > bestPen) { bestPen = pen; bestNx = enx; bestNz = enz; }
              continue;
            }

            // Test every wall segment of the building polygon via 4-axis SAT
            const ring = b.ring;
            let bMaxPen = 0, bNx = 0, bNz = 0;
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
              const ax = ring[j][0], az = ring[j][1], bx = ring[i][0], bz = ring[i][1];
              const pen = testSegmentOBB(x, z, rx, rz, fx, fz, hw, hl, ax, az, bx, bz, _segAxis);
              if (pen > bMaxPen) {
                bMaxPen = pen;
                bNx = _segAxis.x;
                bNz = _segAxis.z;
              }
            }
            if (bMaxPen > 0) {
              const push = bMaxPen + 0.008;
              x += bNx * push;
              z += bNz * push;
              hit = true;
              passHits++;
              if (bMaxPen > bestPen) {
                bestPen = bMaxPen;
                bestNx = bNx;
                bestNz = bNz;
              }
            }
          }
        }
      }
      if (!passHits) break;
    }

    out.hit = hit;
    out.pushX = x - cx;
    out.pushZ = z - cz;
    out.nx = bestNx;
    out.nz = bestNz;
    return out;
  };

  check.hitsOBB = (cx, cz, heading, halfW, halfL, margin = 0.25) => {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    const hw = halfW + margin, hl = halfL + margin;
    const qR = Math.hypot(hw, hl) + 0.2;
    bStamp++;
    const gx0 = Math.floor((cx - qR) / size), gx1 = Math.floor((cx + qR) / size);
    const gz0 = Math.floor((cz - qR) / size), gz1 = Math.floor((cz + qR) / size);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = cells.get(`${gx},${gz}`);
        if (!list) continue;
        for (let bi = 0; bi < list.length; bi++) {
          const b = list[bi];
          if (b.stamp === bStamp) continue;
          b.stamp = bStamp;
          if (cx + qR < b.x0 || cx - qR > b.x1 || cz + qR < b.z0 || cz - qR > b.z1) continue;
          if (cx >= b.x0 && cx <= b.x1 && cz >= b.z0 && cz <= b.z1 && pointInPolygon(cx, cz, b.ring)) return true;
          const ring = b.ring;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            if (testSegmentOBB(cx, cz, rx, rz, fx, fz, hw, hl, ring[j][0], ring[j][1], ring[i][0], ring[i][1], _segAxis) > 0) {
              return true;
            }
          }
        }
      }
    }
    return false;
  };

  // Three.js Ray broadphase (Ray.intersectBox) + exact 2D wall-segment intersection for chase camera anti-clipping
  check.castCameraRay = (ox, oy, oz, tx, ty, tz, groundY = 0, pad = 0.65) => {
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const fullLen = Math.hypot(dx, dy, dz);
    if (fullLen < 1e-4) return 1;
    _ray.origin.set(ox, oy, oz);
    _rayDir.set(dx / fullLen, dy / fullLen, dz / fullLen);
    _ray.direction.copy(_rayDir);

    bStamp++;
    const gx0 = Math.floor((Math.min(ox, tx) - pad) / size);
    const gx1 = Math.floor((Math.max(ox, tx) + pad) / size);
    const gz0 = Math.floor((Math.min(oz, tz) - pad) / size);
    const gz1 = Math.floor((Math.max(oz, tz) + pad) / size);
    let minT = 1;

    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = cells.get(`${gx},${gz}`);
        if (!list) continue;
        for (let bi = 0; bi < list.length; bi++) {
          const b = list[bi];
          if (b.stamp === bStamp) continue;
          b.stamp = bStamp;
          if (!_ray.intersectBox(b.box3, _hitPt)) continue;
          const topY = groundY + b.height + 0.85;
          if (oy > topY && ty > topY) continue;

          const ring = b.ring;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const ax = ring[j][0], az = ring[j][1], bx = ring[i][0], bz = ring[i][1];
            const sx = bx - ax, sz = bz - az;
            const denom = dx * sz - dz * sx;
            if (Math.abs(denom) < 1e-8) continue;
            const qx = ax - ox, qz = az - oz;
            const t = (qx * sz - qz * sx) / denom;
            const u = (qx * dz - qz * dx) / denom;
            if (t >= 0 && t < minT && u >= -0.05 && u <= 1.05) {
              const hitY = oy + dy * t;
              if (hitY <= topY) {
                const padT = pad / Math.max(0.5, Math.hypot(dx, dz));
                minT = Math.max(0, Math.min(minT, t - padT));
              }
            }
          }
        }
      }
    }
    return minT;
  };

  check.buildingHeightAt = (x, z, radius = 1.0) => {
    let maxH = 0;
    const probe = (px, pz) => {
      const b = hitBuildingAt(px, pz);
      if (b && b.height > maxH) maxH = b.height;
    };
    probe(x, z);
    if (radius > 0) {
      const d = radius * Math.SQRT1_2;
      probe(x + radius, z); probe(x - radius, z);
      probe(x, z + radius); probe(x, z - radius);
      probe(x + d, z + d); probe(x - d, z + d);
      probe(x + d, z - d); probe(x - d, z - d);
    }
    return maxH;
  };

  check.findClearPoint = (x0, z0, radius = 2.4, isTerrainOk = null) => {
    if (!check(x0, z0, radius) && (!isTerrainOk || isTerrainOk(x0, z0))) return [x0, z0];
    for (let r = 2; r <= 36; r += 2) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const tx = x0 + Math.cos(a) * r;
        const tz = z0 + Math.sin(a) * r;
        if (!check(tx, tz, radius) && (!isTerrainOk || isTerrainOk(tx, tz))) return [tx, tz];
      }
    }
    return [x0, z0];
  };

  return check;
}
/**
 * Spatial index of circular street obstacles (poles, lampposts, bollards, trees)
 * supporting exact 2D oriented bounding box (car OBB) push-out resolution with zero per-frame allocations.
 */
export function makeObstacleIndex(obstacles = [], cellSize = 18) {
  const cells = new Map();
  const items = [];
  let queryStamp = 0;

  const insertItem = item => {
    const x0 = Math.floor((item.x - item.r) / cellSize);
    const x1 = Math.floor((item.x + item.r) / cellSize);
    const z0 = Math.floor((item.z - item.r) / cellSize);
    const z1 = Math.floor((item.z + item.r) / cellSize);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = (gx << 16) ^ (gz & 0xffff);
        let bucket = cells.get(key);
        if (!bucket) { bucket = []; cells.set(key, bucket); }
        bucket.push(item);
      }
    }
  };

  const add = (x, z, r, kind = 'pole') => {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !(r > 0)) return;
    const item = { x, z, r, kind, stamp: 0 };
    items.push(item);
    insertItem(item);
  };

  const addMany = list => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o) add(o.x, o.z, o.r, o.kind);
    }
  };

  addMany(obstacles);

  const resolveCarOBB = (
    cx, cz, heading, halfW, halfL,
    out = { hit: false, pushX: 0, pushZ: 0, nx: 0, nz: 0, kind: '', count: 0 }
  ) => {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    const qR = Math.hypot(halfW, halfL) + 1.5;

    let x = cx, z = cz;
    let hit = false, hitCount = 0, bestPen = 0, bestNx = 0, bestNz = 0, bestKind = '';

    for (let pass = 0; pass < 2; pass++) {
      queryStamp++;
      const gx0 = Math.floor((x - qR) / cellSize);
      const gx1 = Math.floor((x + qR) / cellSize);
      const gz0 = Math.floor((z - qR) / cellSize);
      const gz1 = Math.floor((z + qR) / cellSize);
      let passHits = 0;

      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const bucket = cells.get((gx << 16) ^ (gz & 0xffff));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const o = bucket[i];
            if (o.stamp === queryStamp) continue;
            o.stamp = queryStamp;

            const dx = o.x - x, dz = o.z - z;
            const localR = dx * rx + dz * rz;
            const localF = dx * fx + dz * fz;
            const clR = localR < -halfW ? -halfW : (localR > halfW ? halfW : localR);
            const clF = localF < -halfL ? -halfL : (localF > halfL ? halfL : localF);
            const diffR = localR - clR;
            const diffF = localF - clF;
            const distSq = diffR * diffR + diffF * diffF;

            if (distSq < o.r * o.r) {
              let wnx = 0, wnz = 0, pen = 0;
              if (distSq > 1e-8) {
                const dist = Math.sqrt(distSq);
                pen = o.r - dist + 0.005;
                const lnR = -diffR / dist;
                const lnF = -diffF / dist;
                wnx = lnR * rx + lnF * fx;
                wnz = lnR * rz + lnF * fz;
              } else {
                const penR = halfW - Math.abs(localR);
                const penF = halfL - Math.abs(localF);
                if (penR <= penF) {
                  const sign = localR >= 0 ? -1 : 1;
                  wnx = sign * rx;
                  wnz = sign * rz;
                  pen = penR + o.r + 0.005;
                } else {
                  const sign = localF >= 0 ? -1 : 1;
                  wnx = sign * fx;
                  wnz = sign * fz;
                  pen = penF + o.r + 0.005;
                }
              }
              x += wnx * pen;
              z += wnz * pen;
              hit = true;
              passHits++;
              hitCount++;
              if (pen > bestPen) {
                bestPen = pen;
                bestNx = wnx;
                bestNz = wnz;
                bestKind = o.kind;
              }
            }
          }
        }
      }
      if (!passHits) break;
    }

    out.hit = hit;
    out.pushX = x - cx;
    out.pushZ = z - cz;
    out.nx = bestNx;
    out.nz = bestNz;
    out.kind = bestKind;
    out.count = hitCount;
    return out;
  };

  return { add, addMany, count: () => items.length, resolveCarOBB };
}
export function nearestRoad(x, z, paths) {
  let best = { x, z, distance: Infinity, heading: 0 };
  for (const path of paths) for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], dx = b[0] - a[0], dz = b[1] - a[1], len = dx * dx + dz * dz;
    if (!len) continue;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / len));
    const px = a[0] + t * dx, pz = a[1] + t * dz, d = Math.hypot(px - x, pz - z);
    if (d < best.distance) best = { x: px, z: pz, distance: d, heading: Math.atan2(dx, dz) };
  }
  return best;
}
export const MODES = {
  walk: { label: 'À pied', max: 4.5, accel: 12, radius: 0.45 },
  drive: { label: 'Voiture', max: 56, accel: 18.5, radius: 1.2 },
  cycle: { label: 'Vélo', max: 12, accel: 6, radius: 0.55 },
  fly: { label: 'Hélicoptère', max: 110, accel: 28, radius: 3 },
  boat: { label: 'Bateau', max: 22, accel: 6, radius: 1.4 },
};
export function integrateSpeed(speed, throttle, dt, mode, brake = false, boost = false, maxMul = 1) {
  const m = MODES[mode];
  const max = m.max * maxMul * (boost ? 1.55 : 1);
  const accel = m.accel * (boost ? 1.48 : 1);
  if (brake) return speed * Math.exp(-7 * dt);
  if (!throttle) return speed * Math.exp(-(mode === 'drive' ? 0.55 : 2.5) * dt);
  return Math.max(-max * 0.28, Math.min(max, speed + throttle * accel * dt));
}
