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
  for (const [cx, cz, h, pts] of buildings) {
    const ring = [];
    for (let i = 0; i < pts.length; i += 2) ring.push([(cx + pts[i]) / 10, (cz + pts[i + 1]) / 10]);
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    const b = { ring, height: h / 10, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    for (let x = Math.floor(b.x0 / size); x <= Math.floor(b.x1 / size); x++) for (let z = Math.floor(b.z0 / size); z <= Math.floor(b.z1 / size); z++) {
      const key = `${x},${z}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(b);
    }
  }
  return (x, z, radius = 0.6) => {
    for (const [dx, dz] of [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]]) {
      const px = x + dx, pz = z + dz;
      for (const b of cells.get(`${Math.floor(px / size)},${Math.floor(pz / size)}`) || []) {
        if (px >= b.x0 && px <= b.x1 && pz >= b.z0 && pz <= b.z1 && pointInPolygon(px, pz, b.ring)) return true;
      }
    }
    return false;
  };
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
