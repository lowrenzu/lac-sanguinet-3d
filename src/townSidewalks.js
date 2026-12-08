// Vrais trottoirs surélevés & bordures granit/béton du centre-bourg de Sanguinet (2 draw calls fusionnés, 60 FPS).
// Générés automatiquement le long des voies principales & résidentielles du centre-ville,
// avec découpe géométrique propre aux carrefours et devant les façades IGN (aucun chevauchement de chaussée).
import * as THREE from 'three';
import { applyPoliigonPbr } from './pbrTextures.js';
import { enhanceGameWallMaterial } from './gameBuildingShaders.js';

const TOWN_BOUNDS = { x0: 2650, x1: 5690, z0: -1980, z1: 1560 };
const inTown = (x, z) => (
  x >= TOWN_BOUNDS.x0 && x <= TOWN_BOUNDS.x1 && z >= TOWN_BOUNDS.z0 && z <= TOWN_BOUNDS.z1
  && !(x >= 4778 && x <= 5162 && z >= -932 && z <= -600) // Port de Beaurivage HD GLB
);

function makeSidewalkTextures(maxAniso = 8) {
  const N = 512;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');

  // Béton désactivé / dallage clair landais (ton pierre sable chaud, harmonieux au coucher de soleil comme en plein jour)
  ctx.fillStyle = '#c9c2b5';
  ctx.fillRect(0, 0, N, N);

  let s = 4871;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  // Légère variation de teinte par dalle (2 rangées en largeur × 4 dalles en longueur)
  const cols = 2, rows = 4;
  const cw = N / cols, rh = N / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const d = Math.round((rnd() - 0.5) * 14);
      ctx.fillStyle = `rgb(${202 + d},${195 + d},${182 + d})`;
      ctx.fillRect(c * cw, r * rh, cw, rh);
    }
  }

  // Granulats minéraux fins (béton sablé)
  for (let i = 0; i < 6500; i++) {
    const x = rnd() * N, y = rnd() * N;
    const sz = rnd() < 0.7 ? 1.6 : 2.5;
    const hi = rnd() < 0.52;
    ctx.fillStyle = hi ? 'rgba(255,252,244,0.09)' : 'rgba(62,56,48,0.08)';
    ctx.fillRect(x, y, sz, sz);
  }

  // Joints de dilatation entre dalles
  ctx.fillStyle = 'rgba(72, 66, 58, 0.34)';
  for (let r = 0; r < rows; r++) {
    const y = Math.round(r * rh);
    ctx.fillRect(0, y, N, 3);
  }
  ctx.fillRect(Math.round(cw) - 1, 0, 2, N);

  // Bordure de rive claire côté chaussée (v ∈ [0, 0.14]) + bande podotactile/chanfrein discret
  const curbGrad = ctx.createLinearGradient(0, 0, N * 0.16, 0);
  curbGrad.addColorStop(0.0, '#ddd7cb');
  curbGrad.addColorStop(0.75, '#d5cfc2');
  curbGrad.addColorStop(1.0, 'rgba(120,114,104,0.22)');
  ctx.fillStyle = curbGrad;
  ctx.fillRect(0, 0, N * 0.16, N);
  // Joints de bordure granit tous les ~1 m
  ctx.fillStyle = 'rgba(64, 58, 52, 0.42)';
  for (let y = 0; y < N; y += 64) ctx.fillRect(0, y, N * 0.15, 2.5);

  // AO discret côté façade / bord extérieur (u ∈ [0.88, 1.0])
  const outAo = ctx.createLinearGradient(N * 0.84, 0, N, 0);
  outAo.addColorStop(0.0, 'rgba(38,34,28,0.0)');
  outAo.addColorStop(1.0, 'rgba(38,34,28,0.22)');
  ctx.fillStyle = outAo;
  ctx.fillRect(N * 0.84, 0, N * 0.16, N);

  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = maxAniso;
  return { map };
}

function makeCurbFaceTexture(maxAniso = 8) {
  const W = 256, H = 64;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  // Dégradé vertical : nez de bordure granit clair en haut, ombre de caniveau sombre au pied
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, '#e3ddd2');
  g.addColorStop(0.28, '#cbc4b7');
  g.addColorStop(0.74, '#9a9489');
  g.addColorStop(1.0, '#4f4d4a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Joints verticaux des blocs de bordure (tous les ~1,1 m)
  ctx.fillStyle = 'rgba(42, 38, 34, 0.48)';
  for (let x = 0; x < W; x += 64) ctx.fillRect(x, 0, 2.5, H);
  let s = 1307;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,255,250,0.08)' : 'rgba(30,28,24,0.09)';
    ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = maxAniso;
  return t;
}

function distPtToSegSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const rx = px - (ax + dx * t);
  const rz = pz - (az + dz * t);
  return rx * rx + rz * rz;
}

function pointInPoly(px, pz, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], zi = ring[i][1];
    const xj = ring[j][0], zj = ring[j][1];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function resamplePolyline(pts, step = 2.4) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d < 0.25) continue;
    const n = Math.max(1, Math.ceil(d / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export function createTownSidewalks(parentGroup, {
  roadsData,
  buildingsData = [],
  sampleGroundYAt,
  maxAniso = 8,
}) {
  const root = new THREE.Group();
  root.name = 'SanguinetTownSidewalks';
  parentGroup.add(root);

  // 1. Grille spatiale O(1) de tous les segments routiers de Sanguinet (découpe propre aux carrefours sans coût O(N²))
  const CELL = 24;
  const roadGrid = new Map();
  const addSegToGrid = seg => {
    const x0 = Math.floor((Math.min(seg.ax, seg.bx) - 6) / CELL);
    const x1 = Math.floor((Math.max(seg.ax, seg.bx) + 6) / CELL);
    const z0 = Math.floor((Math.min(seg.az, seg.bz) - 6) / CELL);
    const z1 = Math.floor((Math.max(seg.az, seg.bz) + 6) / CELL);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = (gx << 16) ^ (gz & 0xffff);
        let bucket = roadGrid.get(key);
        if (!bucket) { bucket = []; roadGrid.set(key, bucket); }
        bucket.push(seg);
      }
    }
  };
  const collectRoadSegs = (lines, halfClear, prefix) => {
    if (!Array.isArray(lines)) return;
    for (let li = 0; li < lines.length; li++) {
      const pts = lines[li];
      if (!pts || pts.length < 2) continue;
      let near = false;
      for (let k = 0; k < pts.length; k++) {
        if (pts[k][0] >= TOWN_BOUNDS.x0 - 40 && pts[k][0] <= TOWN_BOUNDS.x1 + 40
            && pts[k][1] >= TOWN_BOUNDS.z0 - 40 && pts[k][1] <= TOWN_BOUNDS.z1 + 40) {
          near = true; break;
        }
      }
      if (!near) continue;
      const lineId = `${prefix}_${li}`;
      for (let k = 0; k < pts.length - 1; k++) {
        addSegToGrid({
          ax: pts[k][0], az: pts[k][1],
          bx: pts[k + 1][0], bz: pts[k + 1][1],
          halfClear,
          lineId,
        });
      }
    }
  };
  collectRoadSegs(roadsData?.main, 4.55, 'main');
  collectRoadSegs(roadsData?.local, 3.45, 'local');
  collectRoadSegs(roadsData?.service, 2.65, 'service');
  collectRoadSegs(roadsData?.cycle, 1.95, 'cycle');

  // 2. Grille spatiale O(1) des bâtiments IGN : évite les façades ET détecte les rues réellement bâties/habitées
  const bldgGrid = new Map();
  const inhabitedGrid = new Set(); // cellules de 48 m proches d'au moins 1 bâtiment
  const INHAB_CELL = 48;
  if (Array.isArray(buildingsData)) {
    for (let i = 0; i < buildingsData.length; i++) {
      const b = buildingsData[i];
      const cx = b[0] / 10, cz = b[1] / 10;
      if (cx < TOWN_BOUNDS.x0 - 40 || cx > TOWN_BOUNDS.x1 + 40
          || cz < TOWN_BOUNDS.z0 - 40 || cz > TOWN_BOUNDS.z1 + 40) continue;
      const icx = Math.floor(cx / INHAB_CELL), icz = Math.floor(cz / INHAB_CELL);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          inhabitedGrid.add(((icx + dx) << 16) ^ ((icz + dz) & 0xffff));
        }
      }
      const pts = b[3];
      if (!pts || pts.length < 6) continue;
      const n = pts.length >> 1;
      const ring = [];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let k = 0; k < n; k++) {
        const px = cx + pts[k * 2] / 10;
        const pz = cz + pts[k * 2 + 1] / 10;
        ring.push([px, pz]);
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
      const bObj = { minX: minX - 0.3, maxX: maxX + 0.3, minZ: minZ - 0.3, maxZ: maxZ + 0.3, ring };
      const gx0 = Math.floor(bObj.minX / CELL), gx1 = Math.floor(bObj.maxX / CELL);
      const gz0 = Math.floor(bObj.minZ / CELL), gz1 = Math.floor(bObj.maxZ / CELL);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = (gx << 16) ^ (gz & 0xffff);
          let bucket = bldgGrid.get(key);
          if (!bucket) { bucket = []; bldgGrid.set(key, bucket); }
          bucket.push(bObj);
        }
      }
    }
  }

  const isNearBuildings = (px, pz) => inhabitedGrid.has((Math.floor(px / INHAB_CELL) << 16) ^ (Math.floor(pz / INHAB_CELL) & 0xffff));

  const hitsOtherRoad = (px, pz, myLineId, extraMargin = 0.25) => {
    const key = (Math.floor(px / CELL) << 16) ^ (Math.floor(pz / CELL) & 0xffff);
    const bucket = roadGrid.get(key);
    if (!bucket) return false;
    for (let i = 0; i < bucket.length; i++) {
      const s = bucket[i];
      if (s.lineId === myLineId) continue;
      const r = s.halfClear + extraMargin;
      if (distPtToSegSq(px, pz, s.ax, s.az, s.bx, s.bz) < r * r) return true;
    }
    return false;
  };

  const hitsBuilding = (px, pz) => {
    const key = (Math.floor(px / CELL) << 16) ^ (Math.floor(pz / CELL) & 0xffff);
    const bucket = bldgGrid.get(key);
    if (!bucket) return false;
    for (let i = 0; i < bucket.length; i++) {
      const b = bucket[i];
      if (px < b.minX || px > b.maxX || pz < b.minZ || pz > b.maxZ) continue;
      if (pointInPoly(px, pz, b.ring)) return true;
    }
    return false;
  };

  // 3. Construction des 2 géométries fusionnées : dalle haute (sidewalkTop) + bordures verticales (sidewalkCurb)
  const topPos = [], topUv = [], topMeta = [];
  const curbPos = [], curbUv = [], curbMeta = [];

  const pushQuad = (posArr, uvArr, metaArr, p0, p1, p2, p3, u0, v0, u1, v1) => {
    // Triangles CCW (p0, p1, p2) & (p0, p2, p3)
    posArr.push(
      p0.x, 0, p0.z, p1.x, 0, p1.z, p2.x, 0, p2.z,
      p0.x, 0, p0.z, p2.x, 0, p2.z, p3.x, 0, p3.z,
    );
    uvArr.push(
      u0, v0, u1, v0, u1, v1,
      u0, v0, u1, v1, u0, v1,
    );
    metaArr.push(p0, p1, p2, p0, p2, p3);
  };

  const specs = [
    { key: 'main',  innerOff: 3.38, width: 2.05, yBase: 0.21, curbH: 0.14 },
    { key: 'local', innerOff: 2.52, width: 1.65, yBase: 0.18, curbH: 0.13 },
  ];

  for (const sp of specs) {
    const lines = roadsData?.[sp.key];
    if (!Array.isArray(lines)) continue;
    for (let li = 0; li < lines.length; li++) {
      const raw = lines[li];
      if (!raw || raw.length < 2) continue;
      // Ignore les voies totalement hors de Sanguinet
      let hasInside = false;
      for (let k = 0; k < raw.length; k++) {
        if (inTown(raw[k][0], raw[k][1])) { hasInside = true; break; }
      }
      if (!hasInside) continue;

      const pts = resamplePolyline(raw, 4.2);
      const lineId = `${sp.key}_${li}`;
      // Normales lissées par sommet pour des virages propres sans coupures
      const norms = [];
      for (let k = 0; k < pts.length; k++) {
        const prev = pts[Math.max(0, k - 1)];
        const next = pts[Math.min(pts.length - 1, k + 1)];
        const dx = next[0] - prev[0], dz = next[1] - prev[1];
        const l = Math.hypot(dx, dz) || 1;
        norms.push([-dz / l, dx / l]);
      }

      for (const side of [-1, 1]) {
        let accV = 0;
        let prevCap = null;
        const flushEndCap = () => {
          if (!prevCap) return;
          if (side > 0) pushQuad(curbPos, curbUv, curbMeta, prevCap.tI, prevCap.tO, prevCap.bO, prevCap.bI, 0, 0, 1, 1);
          else pushQuad(curbPos, curbUv, curbMeta, prevCap.tO, prevCap.tI, prevCap.bI, prevCap.bO, 0, 0, 1, 1);
          prevCap = null;
        };

        for (let k = 0; k < pts.length - 1; k++) {
          const a = pts[k], b = pts[k + 1];
          const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (segLen < 0.2) continue;
          const v0 = accV / 3.4;
          const v1 = (accV + segLen) / 3.4;
          accV += segLen;

          const mx = (a[0] + b[0]) * 0.5, mz = (a[1] + b[1]) * 0.5;
          if (!inTown(mx, mz)) { flushEndCap(); continue; }
          // Sur les routes locales, ne poser des trottoirs que dans les zones habitées (évite les pistes forestières pures)
          if (sp.key === 'local' && !isNearBuildings(mx, mz)) { flushEndCap(); continue; }

          const na = norms[k], nb = norms[k + 1];
          const i0x = a[0] + na[0] * side * sp.innerOff;
          const i0z = a[1] + na[1] * side * sp.innerOff;
          const i1x = b[0] + nb[0] * side * sp.innerOff;
          const i1z = b[1] + nb[1] * side * sp.innerOff;

          const imx = (i0x + i1x) * 0.5, imz = (i0z + i1z) * 0.5;
          // Découpe nette dès qu'on approche d'une route transversale ou qu'un bâtiment empiète sur le caniveau
          if (hitsOtherRoad(i0x, i0z, lineId, 0.22) || hitsOtherRoad(i1x, i1z, lineId, 0.22)
              || hitsOtherRoad(imx, imz, lineId, 0.35)) { flushEndCap(); continue; }
          if (hitsBuilding(imx, imz)) { flushEndCap(); continue; }

          // Adapte la largeur si une façade est très proche de la bordure
          let effW = sp.width;
          const testMidX = imx + ((na[0] + nb[0]) * 0.5) * side * (effW * 0.72);
          const testMidZ = imz + ((na[1] + nb[1]) * 0.5) * side * (effW * 0.72);
          if (hitsOtherRoad(testMidX, testMidZ, lineId, 0.10)) { flushEndCap(); continue; }
          if (hitsBuilding(testMidX, testMidZ)) {
            effW = 1.05;
            const tightX = imx + ((na[0] + nb[0]) * 0.5) * side * (effW * 0.7);
            const tightZ = imz + ((na[1] + nb[1]) * 0.5) * side * (effW * 0.7);
            if (hitsBuilding(tightX, tightZ)) { flushEndCap(); continue; }
          }

          const o0x = a[0] + na[0] * side * (sp.innerOff + effW);
          const o0z = a[1] + na[1] * side * (sp.innerOff + effW);
          const o1x = b[0] + nb[0] * side * (sp.innerOff + effW);
          const o1z = b[1] + nb[1] * side * (sp.innerOff + effW);

          const yTopOff = sp.yBase + sp.curbH;
          const yBotOff = -0.18;
          const tI0 = { x: i0x, z: i0z, dy: yTopOff };
          const tI1 = { x: i1x, z: i1z, dy: yTopOff };
          const tO0 = { x: o0x, z: o0z, dy: yTopOff };
          const tO1 = { x: o1x, z: o1z, dy: yTopOff };
          const bI0 = { x: i0x, z: i0z, dy: yBotOff };
          const bI1 = { x: i1x, z: i1z, dy: yBotOff };
          const bO0 = { x: o0x, z: o0z, dy: yBotOff };
          const bO1 = { x: o1x, z: o1z, dy: yBotOff };

          if (!prevCap) {
            if (side > 0) pushQuad(curbPos, curbUv, curbMeta, tO0, tI0, bI0, bO0, 0, 0, 1, 1);
            else pushQuad(curbPos, curbUv, curbMeta, tI0, tO0, bO0, bI0, 0, 0, 1, 1);
          }

          // Dalle supérieure orientée +Y (winding CCW selon le côté)
          const uOuter = effW / sp.width;
          if (side > 0) {
            pushQuad(topPos, topUv, topMeta, tI0, tO0, tO1, tI1, 0, v0, uOuter, v1);
            // Bordure côté chaussée (face vers la route) + jupe extérieure (face vers les jardins/façades)
            pushQuad(curbPos, curbUv, curbMeta, bI0, tI0, tI1, bI1, v0, 1, v1, 0);
            pushQuad(curbPos, curbUv, curbMeta, tO0, bO0, bO1, tO1, v0, 0, v1, 1);
          } else {
            pushQuad(topPos, topUv, topMeta, tI0, tI1, tO1, tO0, 0, v0, uOuter, v1);
            pushQuad(curbPos, curbUv, curbMeta, tI0, bI0, bI1, tI1, v0, 0, v1, 1);
            pushQuad(curbPos, curbUv, curbMeta, bO0, tO0, tO1, bO1, v0, 1, v1, 0);
          }
          prevCap = { tI: tI1, tO: tO1, bI: bI1, bO: bO1 };
        }
        flushEndCap();
      }
    }
  }

  const ownedRes = [];
  const meshes = [];
  const geos = [];

  if (topPos.length) {
    const swTex = makeSidewalkTextures(maxAniso);
    ownedRes.push(swTex.map);
    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
    ownedRes.push(topGeo);

    const topMat = new THREE.MeshStandardMaterial({
      map: swTex.map,
      roughness: 0.88,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    applyPoliigonPbr(topMat, 'gt:limestone_pavers', {
      repeat: [1.0, 1.0],
      maxAniso,
      normalScale: 0.85,
      tint: '#f4eee2',
      roughness: 0.96,
      trackArr: ownedRes,
    });
    enhanceGameWallMaterial(topMat, { grain: 0.06, mottle: 0.10, streaks: 0.02, underAo: 0.08, bump: 0.06, key: 'sidewalk-top' });
    ownedRes.push(topMat);
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.name = 'TownSidewalksTop';
    topMesh.receiveShadow = true;
    topMesh.castShadow = false;
    topMesh.matrixAutoUpdate = false;
    topMesh.updateMatrix();
    root.add(topMesh);
    meshes.push(topMesh);
    geos.push({ geo: topGeo, meta: topMeta });
  }

  if (curbPos.length) {
    const curbTex = makeCurbFaceTexture(maxAniso);
    ownedRes.push(curbTex);
    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
    curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUv, 2));
    ownedRes.push(curbGeo);

    const curbMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.82,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    applyPoliigonPbr(curbMat, 'curb', {
      repeat: [1.0, 0.25],
      maxAniso,
      normalScale: 0.65,
      tint: '#dcd6ca',
      roughness: 0.94,
      trackArr: ownedRes,
    });
    ownedRes.push(curbMat);
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.name = 'TownSidewalksCurb';
    curbMesh.receiveShadow = true;
    curbMesh.castShadow = false;
    curbMesh.matrixAutoUpdate = false;
    curbMesh.updateMatrix();
    root.add(curbMesh);
    meshes.push(curbMesh);
    geos.push({ geo: curbGeo, meta: curbMeta });
  }

  const updateLayout = () => {
    for (const { geo, meta } of geos) {
      const pos = geo.attributes.position;
      for (let i = 0; i < meta.length; i++) {
        const m = meta[i];
        pos.setY(i, sampleGroundYAt(m.x, m.z) + m.dy);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
    }
  };
  updateLayout();

  return {
    root,
    quadCount: topMeta.length / 6,
    updateLayout,
    setVisible: v => { root.visible = Boolean(v); },
    dispose: () => {
      for (const r of ownedRes) {
        if (!r || r.userData?.shared) continue;
        if (r.isMaterial) r.userData.disposed = true;
        r.dispose?.();
      }
      root.removeFromParent();
    },
  };
}
