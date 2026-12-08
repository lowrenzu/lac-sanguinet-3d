// Digue de Beau-Rivage : SEULE définition de son tracé et de sa hauteur (mètres, repère de la scène, +z = sud).
// Relevée le 08/12/2026 sur la photo IGN (public/data/ortho_ports.jpg, 2,3 px/m) et les photos du 24/11/2026.
// Utilisée par tools/build_digue_beaurivage.mjs (géométrie dans les GLB du port) et src/sanguinetQuartiersHD.js (arbres).

// Mur de quai, côté port : du bout de la digue jusqu'à la racine du ponton
export const DIKE_QUAY = [
  [4931.3, -788.8], [4940.0, -781.0], [4950.0, -772.2], [4959.0, -764.0], [4970.0, -755.4], [4978.0, -749.0],
  [4984.5, -743.6], [4989.0, -739.8], [4994.0, -737.7], [5000.0, -737.0], [5007.0, -739.2], [5015.2, -744.4],
];
// Mur du bout, face au lac
export const DIKE_END = [[4922.6, -775.6], [4931.3, -788.8]];
// Pied de berge côté marais et Gourgue (sous l'eau), du bout vers la terre
export const DIKE_BANK = [
  [4922.6, -775.6], [4924.6, -771.0], [4929.0, -770.0], [4934.5, -768.0], [4940.0, -763.2], [4946.0, -757.8],
  [4952.0, -752.4], [4959.0, -746.6], [4965.0, -742.0], [4970.5, -737.2], [4975.0, -732.4], [4979.5, -728.2],
  [4984.0, -722.8], [4989.5, -718.6], [4997.0, -715.8], [5004.0, -712.5],
];
// Raccord à la terre : parking et plage (bord glissé sous le sol existant)
export const DIKE_LAND = [[5004.0, -712.5], [5011.5, -712.5], [5012.6, -722.0], [5012.8, -733.0], [5015.8, -737.0], [5017.2, -741.5], [5015.2, -744.4]];

const OUTLINE = [...DIKE_QUAY, ...[...DIKE_LAND].reverse().slice(1), ...[...DIKE_BANK].reverse().slice(1)].slice(0, -1);
OUTLINE.push(DIKE_BANK[0]);
export const DIKE_OUTLINE = OUTLINE;

export const distToLine = (x, z, pts) => {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};

export const inDike = (x, z) => {
  if (x < 4922 || x > 5018 || z < -789.5 || z > -712) return false;
  let inside = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [xi, zi] = OUTLINE[i], [xj, zj] = OUTLINE[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Hauteur du sol de la digue : pelouse à ~0,8 m, berge de terre irrégulière qui plonge à −0,7 m côté marais. */
export const dikeSurfaceY = (x, z) => {
  const wobble = 0.35 * Math.sin(x * 0.71 + z * 0.33) + 0.22 * Math.sin(x * 1.63 - z * 1.21);
  const raw = distToLine(x, z, DIKE_BANK);
  const d = raw + wobble * smooth(0, 1.2, raw);
  const top = 0.80 + 0.12 * smooth(4988, 5008, x) + 0.035 * Math.sin(x * 0.23 + z * 0.17) * smooth(1.5, 4, distToLine(x, z, DIKE_QUAY));
  return -0.7 + 1.02 * smooth(-0.6, 2.0, d) + (top - 0.32) * smooth(1.1, 4.2, d) - 0.0;
};
