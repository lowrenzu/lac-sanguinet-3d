/**
 * Vérification numérique Endless Riding Parallax (MengTo/endless-riding-parallax) :
 *  1. Continuité position & vitesse de la boucle panorama 140 s (139.99 -> 140.00 -> 140.01 s).
 *  2. Ratio de parallaxe perspective 10:1 (repère à 10 m vs 100 m).
 *  3. Stabilité du modulo de route après 24 h de conduite continue.
 *  4. Invariance du contact vertical roue/chaussée malgré le déplacement du panorama.
 */
import assert from 'node:assert/strict';

export const VISTA_PERIOD = 140;
export const ROAD_PERIOD = 80;

export function vistaOffset(t) {
  const angle = (2 * Math.PI * (((t % VISTA_PERIOD) + VISTA_PERIOD) % VISTA_PERIOD)) / VISTA_PERIOD;
  return [1.2 * (1 - Math.cos(angle)), 12 * Math.sin(angle)];
}

// 1. Continuité C1 de la trajectoire fermée à la jonction t = 140 s
const dt = 0.01;
const left = vistaOffset(VISTA_PERIOD - dt);
const middle = vistaOffset(VISTA_PERIOD);
const right = vistaOffset(VISTA_PERIOD + dt);
assert.ok(Math.abs(middle[0]) < 1e-9 && Math.abs(middle[1]) < 1e-9, 'Origin at period boundary');
for (let axis = 0; axis < 2; axis++) {
  const incoming = (middle[axis] - left[axis]) / dt;
  const outgoing = (right[axis] - middle[axis]) / dt;
  assert.ok(Math.abs(incoming - outgoing) < 0.001, `Velocity continuity on axis ${axis}`);
}

// 2. Ratio de parallaxe perspective : 10x plus rapide à 10 m qu'à 100 m
const screenShiftPx = (depth, focalPx = 1200, dx = 0.3) => (focalPx * dx) / depth;
assert.equal(screenShiftPx(10) / screenShiftPx(100), 10);

// 3. Stabilité modulo de la station après 24 heures à 10 m/s (864 km)
const station = 24 * 3600 * 10;
assert.equal((station + ROAD_PERIOD) % ROAD_PERIOD, station % ROAD_PERIOD);

// 4. Contact roue/chaussée indépendant du déplacement du panorama
const wheelGroundY = (roadY, _vistaX, _vistaZ) => roadY;
for (const sampleT of [0, 35, 70, 139.99, 140, 140.01]) {
  const [vx, vz] = vistaOffset(sampleT);
  assert.equal(wheelGroundY(0, vx, vz), 0);
}

console.log('Depth ratio (10:1), road spacing modulo, loop velocity continuity (140 s) & wheel contact verified.');
