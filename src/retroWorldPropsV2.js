// Chargeur partagé & moteur d'instanciation haute performance des packs V2 :
// - /props_v2/sanguinet_foliage_v2.glb    (herbes, trèfles, buissons, pins, chêne, rochers, quenouilles, fougères, carex/blé, arbres riverains)
// - /props_v2/sanguinet_urban_props_v2.glb (station-service 24/24, poubelles, glissières, tentes & glacières)
import * as THREE from 'three';
import { createSharedGltfLoader } from './landmarks.js';
import { downgradePhysicalMaterials } from './pbrTextures.js';
import { isClearSwimmingBeach } from './shoreFoliage.js';

export const FOLIAGE_PACK_URL = '/props_v2/sanguinet_foliage_v2.glb';
export const URBAN_PACK_URL = '/props_v2/sanguinet_urban_props_v2.glb';

const packPromises = new Map();
const archetypeCache = new WeakMap();

function getPackLoader() {
  return createSharedGltfLoader();
}

export function loadPack(url) {
  let p = packPromises.get(url);
  if (!p) {
    p = getPackLoader().loadAsync(url).then(gltf => {
      const root = gltf.scene || gltf.scenes?.[0];
      if (!root) throw new Error(`Scène absente dans ${url}`);
      downgradePhysicalMaterials(root);
      root.updateMatrixWorld(true);
      return root;
    });
    packPromises.set(url, p);
  }
  return p;
}

function tuneMaterialTextures(mat, maxAniso, isFoliage) {
  if (!mat) return mat;
  mat.vertexColors = false;
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
    const t = mat[k];
    if (t && t.isTexture) t.anisotropy = Math.min(8, maxAniso);
  }
  if (isFoliage) {
    const mn = (mat.name || '').toLowerCase();
    const isBark = /bark|trunk|wood|stem/i.test(mn);
    if (!isBark && (mat.map || mat.alphaTest > 0 || mat.transparent)) {
      mat.transparent = false;
      mat.alphaTest = 0.42;
      mat.side = THREE.DoubleSide;
      mat.depthWrite = true;
      mat.roughness = Math.max(0.76, mat.roughness ?? 0.85);
      if (mn === 'material_3_mat') mat.color?.setRGB?.(1.45, 1.55, 1.35);
      else if (mn === 'foliage_deadgrass') mat.color?.setRGB?.(1.38, 1.32, 1.12);
      else mat.color?.setRGB?.(1.85, 2.15, 1.55);
    } else {
      mat.roughness = Math.max(0.84, mat.roughness ?? 0.88);
      if (isBark) mat.color?.setRGB?.(1.48, 1.35, 1.22);
    }
  }
  mat.needsUpdate = true;
  return mat;
}

function extractArchetypes(packRoot, maxAniso, foliageSet) {
  let map = archetypeCache.get(packRoot);
  if (map) return map;
  map = new Map();
  const invRoot = new THREE.Matrix4();
  const relMat = new THREE.Matrix4();

  for (const child of packRoot.children) {
    const name = child.name;
    if (!name) continue;
    child.updateMatrixWorld(true);
    invRoot.copy(child.matrixWorld).invert();
    const isFoliage = foliageSet ? foliageSet.has(name) : false;
    const primitives = [];

    child.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      // le pack range ses LOD1..3 (et billboards) à côté du LOD0 : on ne garde que le LOD0,
      // sinon chaque arbre apparaissait en 3-4 exemplaires alignés
      for (let a = o; a && a !== child; a = a.parent) if (/LOD[1-9]/i.test(a.name || '')) return;
      relMat.multiplyMatrices(invRoot, o.matrixWorld);
      const geo = o.geometry.clone();
      geo.applyMatrix4(relMat);
      // Purger COLOR_0 (masques de vent noirs/bleus 3D_Retro_World qui noircissaient Oak_B & Scoth_Pine)
      if (geo.attributes?.color) geo.deleteAttribute('color');
      geo.computeBoundingSphere();
      const matSrc = Array.isArray(o.material) ? o.material[0] : o.material;
      const mat = tuneMaterialTextures(matSrc, maxAniso, isFoliage);
      primitives.push({ geometry: geo, material: mat });
    });

    if (primitives.length) map.set(name, primitives);
  }
  archetypeCache.set(packRoot, map);
  return map;
}

function buildRoadSegGrid(roadPaths, cell = 32) {
  const grid = new Map();
  if (!Array.isArray(roadPaths)) return { grid, cell };
  for (let li = 0; li < roadPaths.length; li++) {
    const pts = roadPaths[li];
    if (!Array.isArray(pts) || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz;
      const seg = { ax, az, dx, dz, l2 };
      const x0 = Math.floor(Math.min(ax, bx) / cell) - 1;
      const x1 = Math.floor(Math.max(ax, bx) / cell) + 1;
      const z0 = Math.floor(Math.min(az, bz) / cell) - 1;
      const z1 = Math.floor(Math.max(az, bz) / cell) + 1;
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = `${gx},${gz}`;
          let arr = grid.get(k);
          if (!arr) { arr = []; grid.set(k, arr); }
          arr.push(seg);
        }
      }
    }
  }
  return { grid, cell };
}

function isNearRoad(roadGrid, x, z, minDist) {
  const { grid, cell } = roadGrid;
  const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
  const minD2 = minDist * minDist;
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const arr = grid.get(`${gx + ox},${gz + oz}`);
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        const t = s.l2 > 1e-4 ? Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2)) : 0;
        const dx = x - (s.ax + s.dx * t);
        const dz = z - (s.az + s.dz * t);
        if (dx * dx + dz * dz < minD2) return true;
      }
    }
  }
  return false;
}

function buildBuildingClearCheck(buildingsData) {
  const cell = 32;
  const grid = new Map();
  if (Array.isArray(buildingsData)) {
    for (let i = 0; i < buildingsData.length; i++) {
      const b = buildingsData[i];
      const cx = b[0] * 0.1, cz = b[1] * 0.1;
      const pts = b[3];
      let r2 = 36;
      if (Array.isArray(pts)) {
        for (let j = 0; j < pts.length; j += 2) {
          const px = pts[j] * 0.1, pz = pts[j + 1] * 0.1;
          const d2 = px * px + pz * pz;
          if (d2 > r2) r2 = d2;
        }
      }
      const r = Math.sqrt(r2) + 2.6;
      const gx = Math.floor(cx / cell), gz = Math.floor(cz / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const k = `${gx + ox},${gz + oz}`;
          let arr = grid.get(k);
          if (!arr) { arr = []; grid.set(k, arr); }
          arr.push({ cx, cz, r2: r * r });
        }
      }
    }
  }
  return (x, z, pad = 0) => {
    const arr = grid.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      const dx = x - b.cx, dz = z - b.cz;
      const lim = Math.sqrt(b.r2) + pad;
      if (dx * dx + dz * dz < lim * lim) return true;
    }
    return false;
  };
}

function inPavedTownPlaza(wx, wz) {
  if (wx >= 4850 && wx <= 4990 && wz >= -395 && wz <= -220) return true; // Mairie / Café du Lac
  if (wx >= 5085 && wx <= 5175 && wz >= -530 && wz <= -445) return true; // Parvis Église
  if (wx >= 4510 && wx <= 4620 && wz >= -165 && wz <= -70) return true;  // Intermarché / Kiosque parking
  return false;
}

function normalizeGeometryForBatch(srcGeo) {
  const geo = srcGeo.clone();
  const posAttr = geo.getAttribute('position');
  const vCount = posAttr ? posAttr.count : 0;

  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  if (!geo.getAttribute('uv')) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
  }

  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }

  if (!geo.index) {
    const idxArr = vCount > 65535 ? new Uint32Array(vCount) : new Uint16Array(vCount);
    for (let i = 0; i < vCount; i++) idxArr[i] = i;
    geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function createBatchedFromArchetypes(rootGroup, prefix, archs, specs) {
  const meshes = [];
  const geometries = [];
  const groups = new Map();

  for (let si = 0; si < specs.length; si++) {
    const sp = specs[si];
    const prims = archs.get(sp.name);
    if (!prims?.length || !sp.items?.length) continue;
    const castShadow = Boolean(sp.castShadow);
    const receiveShadow = sp.receiveShadow !== false;

    for (let pi = 0; pi < prims.length; pi++) {
      const { geometry, material } = prims[pi];
      if (!geometry || !material) continue;
      const gKey = `${material.uuid}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
      let grp = groups.get(gKey);
      if (!grp) {
        grp = { material, castShadow, receiveShadow, entries: [], anyTints: false };
        groups.set(gKey, grp);
      }
      if (sp.tints?.length) grp.anyTints = true;
      grp.entries.push({
        geometry,
        items: sp.items,
        tints: sp.tints || null,
        seedOffset: sp.seedOffset ?? (si + 1),
      });
    }
  }

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const cWhite = new THREE.Color('#ffffff');
  let groupIdx = 0;

  for (const grp of groups.values()) {
    const normMap = new Map();
    let maxInstances = 0;
    let maxVertices = 0;
    let maxIndices = 0;

    for (let ei = 0; ei < grp.entries.length; ei++) {
      const entry = grp.entries[ei];
      maxInstances += entry.items.length;
      if (!normMap.has(entry.geometry)) {
        const normGeo = normalizeGeometryForBatch(entry.geometry);
        normMap.set(entry.geometry, normGeo);
        geometries.push(normGeo);
        maxVertices += normGeo.getAttribute('position')?.count || 0;
        maxIndices += normGeo.index ? normGeo.index.count : (normGeo.getAttribute('position')?.count || 0);
      }
    }

    if (maxInstances === 0 || maxVertices === 0 || maxIndices === 0) continue;

    const bm = new THREE.BatchedMesh(maxInstances, maxVertices, maxIndices, grp.material);
    bm.name = `${prefix}_${groupIdx++}`;
    bm.castShadow = grp.castShadow;
    bm.receiveShadow = grp.receiveShadow;
    bm.perObjectFrustumCulled = true;
    bm.sortObjects = false;
    bm.matrixAutoUpdate = false;

    const geoIds = new Map();
    for (const [srcGeo, normGeo] of normMap.entries()) {
      geoIds.set(srcGeo, bm.addGeometry(normGeo));
    }

    for (let ei = 0; ei < grp.entries.length; ei++) {
      const entry = grp.entries[ei];
      const geoId = geoIds.get(entry.geometry);
      const { items, tints, seedOffset } = entry;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.rx || 0, it.yaw || 0, it.rz || 0);
        dummy.scale.set(it.sx ?? it.sc ?? 1, it.sy ?? it.sc ?? 1, it.sz ?? it.sc ?? 1);
        dummy.updateMatrix();
        const instId = bm.addInstance(geoId);
        bm.setMatrixAt(instId, dummy.matrix);
        if (grp.anyTints) {
          cTmp.copy(tints?.length ? tints[(i * 7 + seedOffset) % tints.length] : cWhite);
          bm.setColorAt(instId, cTmp);
        }
      }
    }

    bm.computeBoundingBox();
    bm.computeBoundingSphere();
    bm.updateMatrix();
    rootGroup.add(bm);
    meshes.push(bm);
  }

  return { meshes, geometries };
}

/**
 * Instancie la végétation photoréaliste 3D_Retro_World V2 (buissons, herbes, trèfles, pins, chênes, rochers)
 * sur les espaces verts et berges de Sanguinet, strictement hors voirie/bâtiments.
 */
export function mountRetroFoliageV2(scene, {
  bounds,
  sampleGroundYAt,
  sampleSdfAt,
  roadPaths = [],
  buildingsData = [],
  skipZones = [],
  maxAniso = 8,
  isMobile = false,
}) {
  const root = new THREE.Group();
  root.name = 'RetroFoliageV2';
  root.matrixAutoUpdate = false;
  root.updateMatrix();
  scene.add(root);

  let disposed = false;
  const ownedGeos = [];
  const ownedInst = [];

  const roadGrid = buildRoadSegGrid(roadPaths, 32);
  const inBuilding = buildBuildingClearCheck(buildingsData);

  let seed = 48271;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;

  // Ancres près des bordures végétales (entre trottoirs et jardins)
  const anchors = [];
  for (let li = 0; li < roadPaths.length; li++) {
    const pts = roadPaths[li];
    if (!Array.isArray(pts) || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 3) continue;
      const ux = dx / len, uz = dz / len;
      const steps = Math.max(1, Math.floor(len / 9));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const rx = ax + dx * t, rz = az + dz * t;
        if (rx > bounds.x0 && rx < bounds.x1 && rz > bounds.z0 && rz < bounds.z1) {
          anchors.push([rx, rz, -uz, ux]);
        }
      }
    }
  }

  const HOTSPOTS = [
    [4955, -265, 220],  // Autour Mairie / Centre
    [4645, -135, 250],  // Av. Grands Lacs / Intermarché
    [5040, -520, 220],  // Secteur Église
    [4290, -330, 240],  // Parcs / Stade
    [4935, -760, 260],  // Beau-Rivage
    [4885, -1040, 240], // Oréades
    [4680, -1390, 260], // Caton / Lac
  ];

  const buckets = {
    Grass_A: [],
    Grass_C: [],
    Grass_Lush_Small: [],
    Grass_Lush_Dense: [],
    WhiteClover_A: [],
    Bush_A: [],
    Bush_C: [],
    Fern_A: [],
    Cattail_A: [],
    DeadGrass_A: [],
    DuneGrass_A: [],
    Scoth_Pine_E: [],
    Scoth_Pine_B: [],
    Oak_B: [],
    ShoreTree_A: [],
    DeadSnag_A: [],
    Rock_01: [],
    ShoreRock_A: [],
    ShoreRock_B: [],
  };

  const inSkipZone = (wx, wz) => {
    for (let i = 0; i < skipZones.length; i++) {
      const z = skipZones[i];
      if (wx >= z.x0 && wx <= z.x1 && wz >= z.z0 && wz <= z.z1) return true;
    }
    return false;
  };

  const SHORE_HOTSPOTS = [
    [4935, -760, 260],  // Beau-Rivage
    [5200, -740, 240],  // Rive Avenue du Lac / Est
    [4885, -1040, 240], // Oréades
    [4680, -1390, 280], // Caton / Lac
    [4810, -1240, 220], // Rive Oréades–Caton
    [5010, -610, 220],  // Anse Nord Beau-Rivage
    [4320, -680, 240],  // Rive Pavillon
  ];

  const sampleSpot = (minRoad, maxRoadOffset, allowShore) => {
    for (let attempt = 0; attempt < 24; attempt++) {
      let wx, wz;
      if (anchors.length && rnd() < 0.72) {
        const a = anchors[(rnd() * anchors.length) | 0];
        const side = rnd() > 0.5 ? 1 : -1;
        const off = minRoad + Math.pow(rnd(), 1.2) * maxRoadOffset;
        const j = (rnd() - 0.5) * 6;
        wx = a[0] + a[2] * side * off - a[3] * j;
        wz = a[1] + a[3] * side * off + a[2] * j;
      } else {
        const hs = HOTSPOTS[(rnd() * HOTSPOTS.length) | 0];
        const ang = rnd() * Math.PI * 2;
        const rad = Math.sqrt(rnd()) * hs[2];
        wx = hs[0] + Math.cos(ang) * rad;
        wz = hs[1] + Math.sin(ang) * rad;
      }
      if (wx < bounds.x0 || wx > bounds.x1 || wz < bounds.z0 || wz > bounds.z1) continue;
      if (inPavedTownPlaza(wx, wz) || inSkipZone(wx, wz)) continue;
      if (isNearRoad(roadGrid, wx, wz, minRoad)) continue;
      if (inBuilding(wx, wz, minRoad > 7 ? 2.5 : 0.4)) continue;
      const sd = sampleSdfAt ? sampleSdfAt(wx, wz) : -40;
      if (!allowShore && sd > -14) continue;
      if (allowShore && (sd > -4.5 || sd < -28)) continue;
      const gy = sampleGroundYAt(wx, wz);
      if (gy < 0.25) continue;
      return { x: wx, y: gy - 0.03, z: wz };
    }
    return null;
  };

  const sampleLakeEdge = (sdMin, sdMax, yMin, yMax) => {
    for (let attempt = 0; attempt < 36; attempt++) {
      const hs = SHORE_HOTSPOTS[(rnd() * SHORE_HOTSPOTS.length) | 0];
      const ang = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * hs[2];
      const wx = hs[0] + Math.cos(ang) * rad;
      const wz = hs[1] + Math.sin(ang) * rad;
      if (wx < bounds.x0 || wx > bounds.x1 || wz < bounds.z0 || wz > bounds.z1) continue;
      if (inPavedTownPlaza(wx, wz) || isClearSwimmingBeach(wx, wz)) continue;
      if (isNearRoad(roadGrid, wx, wz, 5.2)) continue;
      if (inBuilding(wx, wz, 1.5)) continue;
      const sd = sampleSdfAt ? sampleSdfAt(wx, wz) : -40;
      if (sd < sdMin || sd > sdMax) continue;
      const gy = sampleGroundYAt(wx, wz);
      if (gy < yMin || gy > yMax) continue;
      return { x: wx, y: gy - 0.04, z: wz };
    }
    return null;
  };

  const targets = {
    Grass_A: isMobile ? 220 : 560,
    Grass_C: isMobile ? 200 : 520,
    Grass_Lush_Small: isMobile ? 160 : 420,
    Grass_Lush_Dense: isMobile ? 130 : 340,
    WhiteClover_A: isMobile ? 140 : 360,
    Bush_A: isMobile ? 100 : 220,
    Bush_C: isMobile ? 75 : 165,
    Fern_A: isMobile ? 70 : 180,
    Cattail_A: isMobile ? 90 : 220,
    DeadGrass_A: isMobile ? 100 : 240,
    DuneGrass_A: isMobile ? 65 : 160,
    Scoth_Pine_E: isMobile ? 10 : 22,
    Scoth_Pine_B: isMobile ? 8 : 16,
    Oak_B: isMobile ? 8 : 16,
    ShoreTree_A: isMobile ? 6 : 14,
    DeadSnag_A: isMobile ? 4 : 10,
    Rock_01: isMobile ? 12 : 28,
    ShoreRock_A: isMobile ? 12 : 28,
    ShoreRock_B: isMobile ? 10 : 24,
  };

  for (let i = 0; i < targets.Grass_A; i++) {
    const p = sampleSpot(4.6, 16, false);
    if (p) buckets.Grass_A.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.72 + rnd() * 0.52 });
  }
  for (let i = 0; i < targets.Grass_C; i++) {
    const p = sampleSpot(4.8, 16, false);
    if (p) buckets.Grass_C.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.75 + rnd() * 0.55 });
  }
  for (let i = 0; i < targets.Grass_Lush_Small; i++) {
    const p = sampleSpot(4.5, 16, true);
    if (p) buckets.Grass_Lush_Small.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.75 + rnd() * 0.50 });
  }
  for (let i = 0; i < targets.Grass_Lush_Dense; i++) {
    const p = sampleSpot(4.8, 18, true);
    if (p) buckets.Grass_Lush_Dense.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.72 + rnd() * 0.48 });
  }
  for (let i = 0; i < targets.WhiteClover_A; i++) {
    const p = sampleSpot(4.4, 14, false);
    if (p) buckets.WhiteClover_A.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.75 + rnd() * 0.48 });
  }
  for (let i = 0; i < targets.Bush_A; i++) {
    const p = sampleSpot(6.0, 20, false);
    if (p) buckets.Bush_A.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.76 + rnd() * 0.48 });
  }
  for (let i = 0; i < targets.Bush_C; i++) {
    const p = sampleSpot(6.2, 22, false);
    if (p) buckets.Bush_C.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.75 + rnd() * 0.50 });
  }
  for (let i = 0; i < targets.Fern_A; i++) {
    const p = sampleSpot(7.0, 26, false);
    if (p) buckets.Fern_A.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.72 + rnd() * 0.52 });
  }
  for (let i = 0; i < targets.Cattail_A; i++) {
    const p = sampleLakeEdge(-2.5, 1.4, -0.22, 0.55);
    if (p) buckets.Cattail_A.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.78 + rnd() * 0.52 });
  }
  for (let i = 0; i < targets.DeadGrass_A; i++) {
    const p = sampleLakeEdge(-6.5, 0.6, -0.10, 0.90);
    if (p) buckets.DeadGrass_A.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.78 + rnd() * 0.56 });
  }
  for (let i = 0; i < targets.DuneGrass_A; i++) {
    const p = sampleLakeEdge(-16.0, -2.5, 0.15, 2.2);
    if (p) buckets.DuneGrass_A.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.75 + rnd() * 0.55 });
  }
  for (let i = 0; i < targets.Scoth_Pine_E; i++) {
    const p = sampleSpot(9.5, 32, false);
    if (p) buckets.Scoth_Pine_E.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.85 + rnd() * 0.35 });
  }
  for (let i = 0; i < targets.Scoth_Pine_B; i++) {
    const p = sampleSpot(10.5, 36, false);
    if (p) buckets.Scoth_Pine_B.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.82 + rnd() * 0.34 });
  }
  for (let i = 0; i < targets.Oak_B; i++) {
    const p = sampleSpot(10.0, 32, false);
    if (p) buckets.Oak_B.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.82 + rnd() * 0.30 });
  }
  for (let i = 0; i < targets.ShoreTree_A; i++) {
    const p = sampleLakeEdge(-24.0, -7.0, 0.35, 3.0);
    if (p) buckets.ShoreTree_A.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.80 + rnd() * 0.36 });
  }
  for (let i = 0; i < targets.DeadSnag_A; i++) {
    const p = sampleLakeEdge(-12.0, -1.8, 0.05, 1.5);
    if (p) buckets.DeadSnag_A.push({ ...p, yaw: rnd() * Math.PI * 2, sc: 0.65 + rnd() * 0.45 });
  }
  for (let i = 0; i < targets.Rock_01; i++) {
    const p = sampleSpot(6.5, 24, true);
    if (p) buckets.Rock_01.push({ ...p, y: p.y - 0.08, yaw: rnd() * Math.PI * 2, sc: 0.55 + rnd() * 0.70 });
  }
  for (let i = 0; i < targets.ShoreRock_A; i++) {
    const p = sampleLakeEdge(-6.5, 0.4, -0.10, 1.0);
    if (p) buckets.ShoreRock_A.push({ ...p, y: p.y - 0.06, yaw: rnd() * Math.PI * 2, sc: 0.65 + rnd() * 0.85 });
  }
  for (let i = 0; i < targets.ShoreRock_B; i++) {
    const p = sampleLakeEdge(-7.0, 0.5, -0.10, 1.0);
    if (p) buckets.ShoreRock_B.push({ ...p, y: p.y - 0.06, yaw: rnd() * Math.PI * 2, sc: 0.65 + rnd() * 0.90 });
  }

  const foliageSet = new Set([
    'Bush_A', 'Bush_C', 'Grass_A', 'Grass_C', 'WhiteClover_A',
    'Scoth_Pine_E', 'Scoth_Pine_B', 'Oak_B',
    'Cattail_A', 'DeadGrass_A', 'Fern_A', 'Grass_Lush_Small', 'Grass_Lush_Dense', 'ShoreTree_A',
  ]);
  const FOLIAGE_TINTS = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#eef2de'),
    new THREE.Color('#dce8d2'),
    new THREE.Color('#f4ecd8'),
    new THREE.Color('#e4e8dc'),
  ];

  const ready = loadPack(FOLIAGE_PACK_URL).then(packRoot => {
    if (disposed) return;
    const archs = extractArchetypes(packRoot, maxAniso, foliageSet);
    const specs = Object.entries(buckets).map(([name, items], idx) => {
      const isTree = name === 'Scoth_Pine_E' || name === 'Scoth_Pine_B' || name === 'Oak_B' || name === 'ShoreTree_A';
      return {
        name,
        items,
        castShadow: !isMobile && isTree,
        receiveShadow: true,
        tints: (foliageSet.has(name) || name === 'DuneGrass_A') ? FOLIAGE_TINTS : null,
        seedOffset: idx + 1,
      };
    });
    const { meshes, geometries } = createBatchedFromArchetypes(root, 'RetroBatch_Foliage', archs, specs);
    ownedInst.push(...meshes);
    ownedGeos.push(...geometries);
  }).catch(() => {});

  return {
    root,
    ready,
    dispose: () => {
      disposed = true;
      for (const inst of ownedInst) { inst.dispose?.(); inst.removeFromParent(); }
      for (const g of ownedGeos) g.dispose?.();
      root.removeFromParent();
    },
  };
}

/**
 * Remplace les boîtes primitives de la station-service Intermarché 24/24
 * par les vraies pompes 3D, glissières de protection, extincteurs et poubelles du pack.
 */
export function mountIntermarcheStationPropsV2(parentGroup, { stX, stZ, maxAniso = 8, isMobile = false }) {
  const stationGrp = new THREE.Group();
  stationGrp.name = 'IntermarcheStationPropsV2';
  stationGrp.matrixAutoUpdate = false;
  stationGrp.updateMatrix();
  parentGroup.add(stationGrp);

  let disposed = false;
  const ownedGeos = [];
  const ownedMeshes = [];

  const mountOne = (prims, x, y, z, yaw = 0, sc = 1) => {
    if (!prims?.length) return;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.scale.setScalar(sc);
    g.matrixAutoUpdate = false;
    g.updateMatrix();
    for (const pr of prims) {
      ownedGeos.push(pr.geometry);
      const m = new THREE.Mesh(pr.geometry, pr.material);
      m.castShadow = !isMobile;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      g.add(m);
      ownedMeshes.push(m);
    }
    stationGrp.add(g);
  };

  loadPack(URBAN_PACK_URL).then(packRoot => {
    if (disposed) return;
    const archs = extractArchetypes(packRoot, maxAniso, null);
    const pump = archs.get('Gas_Pump');
    const guard = archs.get('Gas_Guard_rail');
    const ext = archs.get('FireExtinguisher');
    const bin = archs.get('Trash_Can');

    for (const px of [stX - 4.2, stX + 4.2]) {
      for (const fz of [stZ - 1.2, stZ + 1.2]) {
        mountOne(pump, px, 0.29, fz, Math.PI * 0.5, 1.0);
      }
      mountOne(guard, px, 0.29, stZ - 2.45, Math.PI * 0.5, 1.0);
      mountOne(guard, px, 0.29, stZ + 2.45, -Math.PI * 0.5, 1.0);
      mountOne(bin, px, 0.29, stZ, 0, 0.92);
    }
    mountOne(ext, stX - 4.2, 0.29, stZ - 3.05, 0, 1.0);
    mountOne(ext, stX + 4.2, 0.29, stZ + 3.05, Math.PI, 1.0);
  }).catch(() => {});

  return {
    group: stationGrp,
    dispose: () => {
      disposed = true;
      for (const m of ownedMeshes) m.removeFromParent();
      for (const g of ownedGeos) g.dispose?.();
      stationGrp.removeFromParent();
    },
  };
}

/**
 * Mobilier urbain et camping HD (poubelles de trottoirs, glissières de sécurité, tentes & glacières Camping Les Oréades).
 */
export function mountRetroUrbanPropsV2(scene, {
  sampleGroundYAt,
  roadPaths = [],
  buildingsData = [],
  maxAniso = 8,
  isMobile = false,
}) {
  const root = new THREE.Group();
  root.name = 'RetroUrbanPropsV2';
  root.matrixAutoUpdate = false;
  root.updateMatrix();
  scene.add(root);

  let disposed = false;
  const ownedGeos = [];
  const ownedInst = [];
  const colliders = [];

  const roadGrid = buildRoadSegGrid(roadPaths, 32);
  const inBuilding = buildBuildingClearCheck(buildingsData);

  // Poubelles de ville positionnées sur les extérieurs de trottoirs (>= 4,4 m de toute chaussée, hors bâtiments)
  const rawBinSpots = [
    [4914.5, -327.0, 2.1],
    [5048.0, -402.0, 0.6],
    [5118.0, -478.0, 2.0],
    [4836.0, -242.0, 0.7],
    [4745.0, -165.0, 0.7],
    [4545.0, -132.0, -0.9],
    [4610.0, -112.0, 0.6],
    [4942.0, -685.0, 0.3],
    [4895.0, -980.0, 0.1],
  ];
  const binSpots = rawBinSpots.filter(([x, z]) => !isNearRoad(roadGrid, x, z, 4.4) && !inBuilding(x, z, 0.5));

  // Tentes & glacières au Camping Les Oréades / aire naturelle
  const rawCampSpots = [
    [4906, -1012, 0.4, 1.05],
    [4915, -1024, 1.2, 0.96],
    [4896, -1028, -0.6, 1.08],
    [4924, -1036, 2.4, 0.95],
    [4886, -1042, 0.9, 1.02],
    [4902, -1052, -1.8, 1.04],
    [4922, -1058, 0.2, 0.98],
    [4874, -1022, 1.7, 1.00],
  ];
  const campSpots = rawCampSpots.filter(([x, z]) => !isNearRoad(roadGrid, x, z, 6.0) && !inBuilding(x, z, 1.5));

  // Glissières de sécurité en rives de parkings / virages dégagés
  const rawRailSpots = [
    [4554, -92, 0.59],
    [4557, -94, 0.59],
    [4596, -120, 0.59],
    [4599, -122, 0.59],
    [4918, -365, 0.52],
    [4920, -366, 0.52],
  ];
  const railSpots = rawRailSpots.filter(([x, z]) => !isNearRoad(roadGrid, x, z, 4.6) && !inBuilding(x, z, 0.5));

  const bins = binSpots.map(([x, z, yaw]) => {
    colliders.push({ x, z, radius: 0.34, kind: 'bin' });
    return { x, y: sampleGroundYAt(x, z) + 0.04, z, yaw, sc: 0.95 };
  });
  const bags = binSpots.filter((_, i) => i % 2 === 0).map(([x, z, yaw]) => ({
    x: x + Math.cos(yaw) * 0.46,
    y: sampleGroundYAt(x, z) + 0.03,
    z: z - Math.sin(yaw) * 0.46,
    yaw: yaw + 0.5,
    sc: 0.90,
  }));
  const tents = campSpots.map(([x, z, yaw, sc]) => {
    colliders.push({ x, z, radius: 1.15, kind: 'tent' });
    return { x, y: sampleGroundYAt(x, z) + 0.02, z, yaw, sc };
  });
  const coolers = campSpots.map(([x, z, yaw], i) => ({
    x: x + Math.cos(yaw + 0.7) * 1.35,
    y: sampleGroundYAt(x, z) + 0.02,
    z: z + Math.sin(yaw + 0.7) * 1.35,
    yaw: yaw + (i % 3) * 0.6,
    sc: 1.0,
  }));
  const rails = railSpots.map(([x, z, yaw]) => {
    colliders.push({ x, z, radius: 0.45, kind: 'rail' });
    return { x, y: sampleGroundYAt(x, z) + 0.03, z, yaw, sc: 1.0 };
  });

  const ready = loadPack(URBAN_PACK_URL).then(packRoot => {
    if (disposed) return;
    const archs = extractArchetypes(packRoot, maxAniso, null);
    const specs = [
      { name: 'Trash_Can', items: bins, castShadow: !isMobile, receiveShadow: true },
      { name: 'Trash_Bag', items: bags, castShadow: false, receiveShadow: true },
      { name: 'Tent', items: tents, castShadow: !isMobile, receiveShadow: true },
      { name: 'IceBox', items: coolers, castShadow: false, receiveShadow: true },
      { name: 'Guardrail', items: rails, castShadow: !isMobile, receiveShadow: true },
    ];
    const { meshes, geometries } = createBatchedFromArchetypes(root, 'RetroBatch_Urban', archs, specs);
    ownedInst.push(...meshes);
    ownedGeos.push(...geometries);
  }).catch(() => {});

  return {
    root,
    colliders,
    ready,
    dispose: () => {
      disposed = true;
      for (const inst of ownedInst) { inst.dispose?.(); inst.removeFromParent(); }
      for (const g of ownedGeos) g.dispose?.();
      root.removeFromParent();
    },
  };
}
