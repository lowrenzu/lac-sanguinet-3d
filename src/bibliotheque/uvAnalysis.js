// Analyse pure des coordonnées UV (UV0 / UV1) d'une géométrie 3D.
// Aucune dépendance Three.js ou DOM pour permettre les tests unitaires Node directs.

function readVec2(arr, idx) {
  const o = idx * 2;
  return [arr[o], arr[o + 1]];
}

function readVec3(arr, idx) {
  const o = idx * 3;
  return [arr[o], arr[o + 1], arr[o + 2]];
}

function triArea3D(a, b, c) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  const cx = aby * acz - abz * acy;
  const cy = abz * acx - abx * acz;
  const cz = abx * acy - aby * acx;
  return 0.5 * Math.hypot(cx, cy, cz);
}

/**
 * Analyse les UVs d'un maillage (BufferGeometry Three.js ou objet compatible).
 * @param {object} geom
 * @param {'uv'|'uv1'} [channel='uv']
 */
export function analyzeGeometryUVs(geom, channel = 'uv') {
  const attrs = geom?.attributes || {};
  const posAttr = attrs.position;
  const uvAttr = attrs[channel];
  const hasUV = Boolean(attrs.uv && attrs.uv.count > 0);
  const hasUV1 = Boolean(attrs.uv1 && attrs.uv1.count > 0);

  const indexArr = geom?.index?.array || null;
  const posArr = posAttr?.array || null;
  const vertCount = posAttr?.count || 0;
  const triCount = indexArr ? Math.floor(indexArr.length / 3) : Math.floor(vertCount / 3);

  if (!uvAttr || !uvAttr.array || uvAttr.count === 0 || triCount === 0) {
    return {
      channel,
      hasUV,
      hasUV1,
      hasChannel: false,
      vertexCount: vertCount,
      triangleCount: triCount,
      uvTriangleCount: 0,
      minU: 0, maxU: 0, minV: 0, maxV: 0,
      outOfUnitVerts: 0,
      outOfUnitRatio: 0,
      uvAreaSum: 0,
      worldAreaSum: 0,
      flippedTris: 0,
      flippedRatio: 0,
      degenerateTris: 0,
      degenerateRatio: 0,
      stretchIndex: 0,
    };
  }

  const uvArr = uvAttr.array;
  const uvVertCount = uvAttr.count;
  let minU = Infinity, maxU = -Infinity;
  let minV = Infinity, maxV = -Infinity;
  let outOfUnitVerts = 0;

  for (let i = 0; i < uvVertCount; i++) {
    const u = uvArr[i * 2];
    const v = uvArr[i * 2 + 1];
    if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
    if (u < -0.002 || u > 1.002 || v < -0.002 || v > 1.002) outOfUnitVerts++;
  }
  if (!Number.isFinite(minU)) { minU = 0; maxU = 0; minV = 0; maxV = 0; }

  let uvAreaSum = 0;
  let worldAreaSum = 0;
  let flippedTris = 0;
  let degenerateTris = 0;
  // Échantillonnage des ratios log(uvArea / worldArea) pour mesurer l'hétérogénéité texel (étirement)
  let logSum = 0;
  let logSqSum = 0;
  let ratioCount = 0;

  for (let t = 0; t < triCount; t++) {
    const i0 = indexArr ? indexArr[t * 3] : t * 3;
    const i1 = indexArr ? indexArr[t * 3 + 1] : t * 3 + 1;
    const i2 = indexArr ? indexArr[t * 3 + 2] : t * 3 + 2;
    if (i0 >= uvVertCount || i1 >= uvVertCount || i2 >= uvVertCount) continue;

    const uv0 = readVec2(uvArr, i0);
    const uv1 = readVec2(uvArr, i1);
    const uv2 = readVec2(uvArr, i2);
    const signedUvArea = 0.5 * ((uv1[0] - uv0[0]) * (uv2[1] - uv0[1]) - (uv2[0] - uv0[0]) * (uv1[1] - uv0[1]));
    const absUvArea = Math.abs(signedUvArea);

    if (signedUvArea < -1e-9) flippedTris++;
    if (absUvArea < 1e-8) degenerateTris++;
    uvAreaSum += absUvArea;

    if (posArr && i0 < vertCount && i1 < vertCount && i2 < vertCount) {
      const wa = triArea3D(readVec3(posArr, i0), readVec3(posArr, i1), readVec3(posArr, i2));
      worldAreaSum += wa;
      if (wa > 1e-7 && absUvArea > 1e-8) {
        const lr = Math.log(absUvArea / wa);
        logSum += lr;
        logSqSum += lr * lr;
        ratioCount++;
      }
    }
  }

  let stretchIndex = 0;
  if (ratioCount > 1) {
    const mean = logSum / ratioCount;
    const variance = Math.max(0, (logSqSum / ratioCount) - mean * mean);
    // Écart-type logarithmique normalisé : 0 = densité texel parfaitement uniforme
    stretchIndex = Math.sqrt(variance);
  }

  return {
    channel,
    hasUV,
    hasUV1,
    hasChannel: true,
    vertexCount: uvVertCount,
    triangleCount: triCount,
    uvTriangleCount: triCount,
    minU, maxU, minV, maxV,
    outOfUnitVerts,
    outOfUnitRatio: uvVertCount > 0 ? outOfUnitVerts / uvVertCount : 0,
    uvAreaSum,
    worldAreaSum,
    flippedTris,
    flippedRatio: triCount > 0 ? flippedTris / triCount : 0,
    degenerateTris,
    degenerateRatio: triCount > 0 ? degenerateTris / triCount : 0,
    stretchIndex,
  };
}

/**
 * Agrège les statistiques UV de tous les meshes d'un asset 3D et produit un diagnostic.
 * @param {Array<ReturnType<typeof analyzeGeometryUVs>>} list
 */
export function aggregateAssetUVStats(list) {
  let hasUV = false;
  let hasUV1 = false;
  let hasChannel = false;
  let vertexCount = 0;
  let triangleCount = 0;
  let uvTriangleCount = 0;
  let outOfUnitVerts = 0;
  let uvAreaSum = 0;
  let worldAreaSum = 0;
  let flippedTris = 0;
  let degenerateTris = 0;
  let stretchWeighted = 0;
  let stretchWeight = 0;
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;

  for (const s of list || []) {
    if (!s) continue;
    if (s.hasUV) hasUV = true;
    if (s.hasUV1) hasUV1 = true;
    vertexCount += s.vertexCount || 0;
    triangleCount += s.triangleCount || 0;
    if (!s.hasChannel) continue;
    hasChannel = true;
    uvTriangleCount += s.uvTriangleCount || 0;
    outOfUnitVerts += s.outOfUnitVerts || 0;
    uvAreaSum += s.uvAreaSum || 0;
    worldAreaSum += s.worldAreaSum || 0;
    flippedTris += s.flippedTris || 0;
    degenerateTris += s.degenerateTris || 0;
    if (s.uvTriangleCount > 0) {
      stretchWeighted += (s.stretchIndex || 0) * s.uvTriangleCount;
      stretchWeight += s.uvTriangleCount;
    }
    if (s.minU < minU) minU = s.minU;
    if (s.maxU > maxU) maxU = s.maxU;
    if (s.minV < minV) minV = s.minV;
    if (s.maxV > maxV) maxV = s.maxV;
  }

  if (!Number.isFinite(minU)) { minU = 0; maxU = 1; minV = 0; maxV = 1; }

  const outOfUnitRatio = vertexCount > 0 ? outOfUnitVerts / vertexCount : 0;
  const flippedRatio = uvTriangleCount > 0 ? flippedTris / uvTriangleCount : 0;
  const degenerateRatio = uvTriangleCount > 0 ? degenerateTris / uvTriangleCount : 0;
  const stretchIndex = stretchWeight > 0 ? stretchWeighted / stretchWeight : 0;

  let status = 'ok';
  let statusLabel = 'UV propres';
  if (!hasChannel || uvTriangleCount === 0) {
    status = 'missing';
    statusLabel = 'Sans UV';
  } else if (degenerateRatio > 0.15) {
    status = 'warn';
    statusLabel = 'Faces écrasées';
  } else if (outOfUnitRatio > 0.08) {
    status = 'tiled';
    statusLabel = 'UV tuilées';
  } else if (flippedRatio > 0.25) {
    status = 'warn';
    statusLabel = 'Îlots miroirs';
  } else if (stretchIndex > 1.6) {
    status = 'warn';
    statusLabel = 'Étirées';
  }

  return {
    hasUV,
    hasUV1,
    hasChannel,
    vertexCount,
    triangleCount,
    uvTriangleCount,
    minU, maxU, minV, maxV,
    outOfUnitRatio,
    uvAreaSum,
    worldAreaSum,
    flippedRatio,
    degenerateRatio,
    stretchIndex,
    status,
    statusLabel,
  };
}
