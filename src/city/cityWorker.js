// Web Worker (O3) : échantillonnage du relief et génération des matrices hors fil principal
import { TILE_SIZE } from './tileGrid.js';
import { hash2d, evaluateTreeCandidate } from './cityRules.js';

let grid = null;

function sampleAt(arr, divisor, wx, wz, fallback) {
  if (!grid) return fallback;
  const fx = (wx - grid.xmin) / grid.cell;
  const fz = (wz - grid.zmin) / grid.cell;
  if (fx < 0 || fz < 0 || fx >= grid.nx - 1 || fz >= grid.nz - 1) return fallback;
  const i0 = fx | 0, j0 = fz | 0;
  const u = fx - i0, v = fz - j0;
  const k00 = j0 * grid.nx + i0, k10 = k00 + 1, k01 = k00 + grid.nx, k11 = k01 + 1;
  const val = (arr[k00] * (1 - u) + arr[k10] * u) * (1 - v) + (arr[k01] * (1 - u) + arr[k11] * u) * v;
  return val / divisor;
}

self.onmessage = ev => {
  const msg = ev.data;
  if (msg.type === 'init') {
    grid = {
      sdf: msg.sdf,
      relief: msg.relief,
      nx: msg.nx,
      nz: msg.nz,
      cell: msg.cell,
      xmin: msg.xmin,
      zmin: msg.zmin,
    };
    return;
  }

  if (msg.type === 'loadTile') {
    const { key, tx, tz, ring } = msg;
    const step = ring === 'full' ? 24 : 38;
    const x0 = tx * TILE_SIZE;
    const z0 = tz * TILE_SIZE;
    const pinesTmp = [];
    const oaksTmp = [];

    if (grid) {
      for (let dz = step * 0.5; dz < TILE_SIZE; dz += step) {
        for (let dx = step * 0.5; dx < TILE_SIZE; dx += step) {
          const jx = (hash2d((tx * 100 + dx) | 0, (tz * 100 + dz) | 0) - 0.5) * step * 0.72;
          const jz = (hash2d((tx * 100 + dx + 37) | 0, (tz * 100 + dz - 19) | 0) - 0.5) * step * 0.72;
          const wx = x0 + dx + jx;
          const wz = z0 + dz + jz;

          const sd = sampleAt(grid.sdf, 10, wx, wz, -150);
          const relM = sampleAt(grid.relief, 100, wx, wz, 0);
          const tree = evaluateTreeCandidate(wx, wz, sd, relM);
          if (!tree) continue;

          const target = tree.species === 'oak' ? oaksTmp : pinesTmp;
          target.push(wx, relM, wz, tree.scale, tree.yaw);
        }
      }
    }

    const pines = new Float32Array(pinesTmp);
    const oaks = new Float32Array(oaksTmp);
    self.postMessage(
      { type: 'tileReady', key, ring, pines, oaks },
      [pines.buffer, oaks.buffer],
    );
  }
};
