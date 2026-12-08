// Règles pures de répartition forestière et d'exclusion des zones HD existantes (testables sans WebGL)

export const HD_EXCLUSION_BOXES = [
  // Bourg & Centre HD de Sanguinet (Place de la Mairie, Av. Grands Lacs, Rue Église, Oréades)
  { name: 'bourg-hd', x0: 4320, x1: 5360, z0: -700, z1: 260 },
  // Plage de Caton HD (extract_caton_trees.py + poste de secours)
  { name: 'caton-hd', x0: 4580, x1: 5180, z0: -1700, z1: -1120 },
  // Port de Beaurivage HD
  { name: 'beaurivage-hd', x0: 4420, x1: 4960, z0: -960, z1: -500 },
  // Halte du Pavillon & Port de l'Estey HD
  { name: 'ports-hd', x0: 2820, x1: 4280, z0: -1420, z1: -580 },
];

export function isInProtectedHdZone(x, z) {
  for (let i = 0; i < HD_EXCLUSION_BOXES.length; i++) {
    const b = HD_EXCLUSION_BOXES[i];
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return true;
  }
  return false;
}

export function hash2d(ix, iz) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Décide si un point candidat génère un arbre (pin maritime ou chêne),
 * sa taille et son orientation, en respectant l'eau, les plages et les zones HD.
 */
export function evaluateTreeCandidate(x, z, sd, relM) {
  if (sd > -18) return null; // eau ou plage de sable côtière
  if (relM < 0.35) return null;
  if (isInProtectedHdZone(x, z)) return null;

  const gx = Math.round(x * 1.3);
  const gz = Math.round(z * 1.3);
  const densityProb = sd >= -320 ? 0.78 : 0.34;
  if (hash2d(gx, gz) > densityProb) return null;

  const hSpecies = hash2d(gx + 911, gz - 353);
  const hScale = hash2d(gx - 541, gz + 1229);
  const hYaw = hash2d(gx + 1999, gz + 701);

  const species = ((relM < 3.4 && sd > -75) || hSpecies < 0.18) ? 'oak' : 'pine';
  return {
    species,
    scale: 0.78 + hScale * 0.57,
    yaw: hYaw * Math.PI * 2,
  };
}
