// Découpage en tuiles de 500 m avec couronnes et hystérésis (Plan IGN v3)
export const TILE_SIZE = 500;
export const FULL_RADIUS = 1500;
export const LOD1_RADIUS = 3000;
export const HYSTERESIS = 1.15;

export const tileKey = (tx, tz) => `${tx},${tz}`;

export function parseTileKey(key) {
  const [sx, sz] = String(key).split(',');
  return { tx: Number(sx), tz: Number(sz) };
}

export function worldToTile(x, z) {
  return {
    tx: Math.floor(x / TILE_SIZE),
    tz: Math.floor(z / TILE_SIZE),
  };
}

export function tileCenter(tx, tz) {
  return {
    cx: (tx + 0.5) * TILE_SIZE,
    cz: (tz + 0.5) * TILE_SIZE,
  };
}

/**
 * Sélectionne les tuiles actives autour de la caméra avec hystérésis (O4) :
 * entrée à `seuil`, sortie à `seuil * HYSTERESIS`.
 */
export function selectActiveTiles(camX, camZ, prevMap = new Map()) {
  const next = new Map();
  const fullExit = FULL_RADIUS * HYSTERESIS;
  const lod1Exit = LOD1_RADIUS * HYSTERESIS;
  const center = worldToTile(camX, camZ);
  const span = Math.ceil(lod1Exit / TILE_SIZE) + 1;

  for (let dz = -span; dz <= span; dz++) {
    for (let dx = -span; dx <= span; dx++) {
      const tx = center.tx + dx;
      const tz = center.tz + dz;
      const { cx, cz } = tileCenter(tx, tz);
      const dist = Math.hypot(cx - camX, cz - camZ);
      const k = tileKey(tx, tz);
      const prev = prevMap.get(k);

      if (prev === 'full') {
        if (dist <= fullExit) next.set(k, 'full');
        else if (dist <= lod1Exit) next.set(k, 'lod1');
      } else if (prev === 'lod1') {
        if (dist <= FULL_RADIUS) next.set(k, 'full');
        else if (dist <= lod1Exit) next.set(k, 'lod1');
      } else {
        if (dist <= FULL_RADIUS) next.set(k, 'full');
        else if (dist <= LOD1_RADIUS) next.set(k, 'lod1');
      }
    }
  }
  return next;
}
