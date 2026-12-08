// Classification pure & palettes des 6 archétypes de maisons landaises (sans dépendance Three.js ni loader GLB)

export const HOUSE_MODEL_SPECS = [
  { id: 'villa_landaise',  w: 11.0, d: 8.2, wallH: 3.2 },
  { id: 'villa_argent',    w: 12.0, d: 8.6, wallH: 3.3 },
  { id: 'maison_forest',   w: 10.5, d: 8.0, wallH: 3.2 },
  { id: 'maison_bourg',    w: 10.8, d: 8.4, wallH: 5.8 },
  { id: 'villa_arcachon',  w: 11.4, d: 8.8, wallH: 5.9 },
  { id: 'annexe_landaise', w: 5.2,  d: 4.2, wallH: 2.7 },
];

export const HOUSE_WALL_PALETTE = [
  '#f4ede0', // crépi blanc chaud
  '#efe5d2', // sable landais
  '#f6f4ef', // blanc côte d'argent
  '#eae0cf', // ocre pâle
  '#e7e3db', // pierre claire
];

export const HOUSE_ROOF_PALETTE = [
  '#f5dfd2', // terre cuite lumineuse
  '#e6cab9', // tuile canal patinée
  '#f2e0c8', // ocre sable chaud
  '#d9bfb0', // tuile ancienne
];

export const HOUSE_ACCENT_PALETTE = [
  '#7a2620', // rouge basque
  '#35658a', // bleu côte d'argent
  '#2b5236', // vert pin des Landes
  '#7b5234', // pin / chêne huilé
  '#3a5368', // bleu ardoise
  '#2c3540', // gris anthracite
];

/**
 * Index spatial léger sur les polylignes routières pour orienter les porches/garages
 * des maisons 3D face à la rue la plus proche (O(1) par maison).
 */
export function createRoadPointLookup(roadsData, cellSize = 32) {
  const grid = new Map();
  const addLines = list => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const pts = list[i];
      if (!Array.isArray(pts)) continue;
      for (let k = 0; k < pts.length; k++) {
        const x = pts[k][0];
        const z = pts[k][1];
        const key = `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`;
        let arr = grid.get(key);
        if (!arr) { arr = []; grid.set(key, arr); }
        arr.push({ x, z });
      }
    }
  };
  addLines(roadsData?.main);
  addLines(roadsData?.local);
  addLines(roadsData?.service);
  return (x, z) => {
    const gx = Math.floor(x / cellSize);
    const gz = Math.floor(z / cellSize);
    let best = null;
    let bestD2 = Infinity;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const arr = grid.get(`${gx + dx},${gz + dz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const p = arr[i];
          const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
          if (d2 < bestD2) { bestD2 = d2; best = p; }
        }
      }
    }
    return best;
  };
}

/**
 * Évalue si une emprise IGN `[cxDm, czDm, hDm, pts]` correspond à une maison/annexe compatible
 * avec les 6 archétypes 3D du pack (et calcule sa transformation OBB + orientation rue).
 * Retourne `null` pour les bâtiments complexes / en L / hangars très vastes (laissés au fallback).
 */
export function classifyRealHouseFootprint(b, {
  sampleGroundYAt = null,
  nearestRoadPointFn = null,
  buildingTints = null,
  seedOffset = 0,
} = {}) {
  const [cxDm, czDm, hDm, pts] = b;
  const n = (pts?.length || 0) >> 1;
  if (n < 4) return null;

  const cx = cxDm / 10;
  const cz = czDm / 10;
  const ring = [];
  for (let i = 0; i < n; i++) ring.push([cx + pts[i * 2] / 10, cz + pts[i * 2 + 1] / 10]);

  let signedArea = 0;
  let bestLen = 0;
  let ux = 1;
  let uz = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const bPt = ring[(i + 1) % n];
    signedArea += a[0] * bPt[1] - bPt[0] * a[1];
    const dx = bPt[0] - a[0];
    const dz = bPt[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len > bestLen && len > 0.05) {
      bestLen = len;
      ux = dx / len;
      uz = dz / len;
    }
  }
  const polyArea = Math.abs(signedArea) * 0.5;
  if (polyArea < 10) return null;

  const vx = -uz;
  const vz = ux;
  let uMin = Infinity;
  let uMax = -Infinity;
  let vMin = Infinity;
  let vMax = -Infinity;
  for (let i = 0; i < n; i++) {
    const rx = ring[i][0] - cx;
    const rz = ring[i][1] - cz;
    const pu = rx * ux + rz * uz;
    const pv = rx * vx + rz * vz;
    if (pu < uMin) uMin = pu;
    if (pu > uMax) uMax = pu;
    if (pv < vMin) vMin = pv;
    if (pv > vMax) vMax = pv;
  }

  const uSpan = uMax - uMin;
  const vSpan = vMax - vMin;
  if (uSpan < 3.2 || uSpan > 20.0 || vSpan < 3.0 || vSpan > 15.0) return null;
  const rectArea = uSpan * vSpan;
  if (polyArea / rectArea < 0.76 || uSpan / vSpan > 2.35) return null;

  const h = Math.max(2.85, Math.min(8.4, (hDm / 10) * 0.72));
  const uMid = 0.5 * (uMin + uMax);
  const vMid = 0.5 * (vMin + vMax);
  const obbCx = cx + uMid * ux + vMid * vx;
  const obbCz = cz + uMid * uz + vMid * vz;

  // Sélection déterministe de l'archétype parmi les 6 modèles 3D
  const seed = Math.abs(cxDm * 7 + czDm * 13 + seedOffset);
  let modelIdx;
  if (uSpan < 6.6 && h < 4.3) {
    modelIdx = 5; // Annexe / Garage / Cabanon
  } else if (h > 4.6) {
    modelIdx = (seed % 2 === 0) ? 3 : 4; // R+1 : Bourg Landaise ou Arcachonnaise
  } else {
    const r = seed % 3;
    modelIdx = r; // R+0 : Villa Landaise / Côte d'Argent / Forestière
  }

  const spec = HOUSE_MODEL_SPECS[modelIdx];
  let yaw = Math.atan2(vx, vz);
  if (nearestRoadPointFn) {
    const rp = nearestRoadPointFn(obbCx, obbCz);
    if (rp) {
      const dot = (rp.x - obbCx) * Math.sin(yaw) + (rp.z - obbCz) * Math.cos(yaw);
      if (dot < 0) yaw += Math.PI;
    }
  } else if ((seed % 2) === 1) {
    yaw += Math.PI;
  }

  const sx = uSpan / spec.w;
  const sy = h / spec.wallH;
  const sz = vSpan / spec.d;

  const tintEntry = buildingTints ? buildingTints[`${cxDm}_${czDm}`] : null;
  const wallColor = tintEntry?.w || HOUSE_WALL_PALETTE[seed % HOUSE_WALL_PALETTE.length];
  const roofColor = tintEntry?.r || HOUSE_ROOF_PALETTE[(seed * 3) % HOUSE_ROOF_PALETTE.length];
  const accentColor = HOUSE_ACCENT_PALETTE[(seed * 5) % HOUSE_ACCENT_PALETTE.length];

  const computeY = () => {
    if (!sampleGroundYAt) return 0;
    const hw = uSpan * 0.5;
    const hd = vSpan * 0.5;
    const y0 = sampleGroundYAt(obbCx, obbCz);
    const y1 = sampleGroundYAt(obbCx - hw * ux - hd * vx, obbCz - hw * uz - hd * vz);
    const y2 = sampleGroundYAt(obbCx + hw * ux - hd * vx, obbCz + hw * uz - hd * vz);
    const y3 = sampleGroundYAt(obbCx + hw * ux + hd * vx, obbCz + hw * uz + hd * vz);
    const y4 = sampleGroundYAt(obbCx - hw * ux + hd * vx, obbCz - hw * uz + hd * vz);
    return Math.min(y0, y1, y2, y3, y4) + 0.02;
  };

  return {
    b,
    modelIdx,
    x: obbCx,
    y: computeY(),
    z: obbCz,
    yaw,
    sx,
    sy,
    sz,
    wallColor,
    roofColor,
    accentColor,
    computeY,
  };
}
