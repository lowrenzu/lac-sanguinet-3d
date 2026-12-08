// Pont d'assemblage des 10 strates réelles du Lac de Cazaux-Sanguinet & Sanguinet HQ :
// réutilise les données IGN LiDAR HD, bathymétrie, orthophotos WebP et modules Blender HQ de V2,
// tout en ventilant finement chaque sous-mesh des quartiers/rues dans son calque sémantique exact.
import * as THREE from 'three';
import { fetchT } from '../dataLoader.js';
import { loadTextureAdaptive } from '../ktx2Loader.js';
import { createIGNBuildings } from '../sceneObjects.js';
import { classifyRealHouseFootprint } from '../houseClassify.js';
import {
  buildSurroundGroundGeo,
  createGroundMaterial,
  createLakebedMaterial,
  createLakeWaterMaterial,
} from '../lakeTerrainShaders.js';
import { classifyMeshToLayer } from './layerDefinitions.js';

const ORTHO_4K = new Set(['ortho', 'ortho_wide', 'ortho_south', 'ortho_ports', 'ortho_north']);

function probeGpuLimits() {
  const lowMem = (navigator.deviceMemory ?? 8) <= 4;
  try {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const gl = cv.getContext('webgl2') || cv.getContext('webgl');
    if (!gl) return { orthoLite: true, integrated: false };
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const integrated = /intel|iris|uhd|hd graphics|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic/.test(name)
      && !/nvidia|geforce|quadro|rtx|radeon rx|arc a\d/.test(name);
    return { orthoLite: max <= 4096 || lowMem, integrated };
  } catch {
    return { orthoLite: true, integrated: false };
  }
}

function buildNoiseTexture(N, octaves, seed, maxAniso) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const acc = new Float32Array(N * N);
  const sm = t => t * t * (3 - 2 * t);
  for (let o = 0; o < octaves; o++) {
    const g = 4 << o;
    const grid = new Float32Array(g * g);
    const amp = 1 / (1 << o);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * g, j = fy | 0, sv = sm(fy - j);
      const j0 = (j % g) * g, j1 = ((j + 1) % g) * g, row = y * N;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * g, i = fx | 0, su = sm(fx - i);
        const i0 = i % g, i1 = (i + 1) % g;
        const a = grid[j0 + i0], b = grid[j0 + i1], c = grid[j1 + i0], d = grid[j1 + i1];
        acc[row + x] += amp * ((a + (b - a) * su) * (1 - sv) + (c + (d - c) * su) * sv);
      }
    }
  }
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < acc.length; i++) { if (acc[i] < lo) lo = acc[i]; if (acc[i] > hi) hi = acc[i]; }
  const inv = 1 / Math.max(hi - lo, 1e-6);
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const id = ctx.createImageData(N, N);
  for (let i = 0; i < acc.length; i++) {
    const b = Math.round((acc[i] - lo) * inv * 255);
    const p4 = i * 4;
    id.data[p4] = b; id.data[p4 + 1] = b; id.data[p4 + 2] = b; id.data[p4 + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export async function createWorldStrates({
  scene,
  renderer,
  layerManager,
  onProgress = () => {},
}) {
  const gpu = probeGpuLimits();
  const PHONE = matchMedia('(max-width: 640px), (pointer: coarse)').matches;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const orthoFile = name => (gpu.orthoLite && ORTHO_4K.has(name) ? `${name}_4k` : name);
  const loadOrthoBitmap = (name, part = 'ortho') => fetchT(`/data/${orthoFile(name)}.webp`, part)
    .then(r => r.blob())
    .then(b => createImageBitmap(new Blob([b], { type: 'image/webp' })));

  onProgress('Téléchargement du socle IGN LiDAR & bathymétrie…', 0.14);
  const [
    meta, rawBuf, sdfBuf, reliefBuf, buildingsData,
    wideMeta, sangMeta, portsMeta, southMeta, northMeta,
    gourgueMeta, gourgueBuf, waterLevelData,
    catonTreesData, sanguinetPortsTreesData,
    roadsCyclewaysData, sanguinetForestTreesData, sanguinetParksData,
    buildingTints,
  ] = await Promise.all([
    fetchT('/data/lake.json').then(r => r.json()),
    fetchT('/data/depth_u16.bin').then(r => r.arrayBuffer()),
    fetchT('/data/sdf_i16.bin').then(r => r.arrayBuffer()),
    fetchT('/data/relief_u16.bin').then(r => r.arrayBuffer()),
    fetchT('/data/buildings.json').then(r => r.json()),
    fetchT('/data/ortho_wide.json').then(r => r.json()),
    fetchT('/data/ortho_sanguinet.json').then(r => r.json()),
    fetchT('/data/ortho_ports.json').then(r => r.json()),
    fetchT('/data/ortho_south.json').then(r => r.json()),
    fetchT('/data/ortho_north.json').then(r => r.json()),
    fetchT('/data/zone.json').then(r => r.json()),
    fetchT('/data/zone_depth_u16.bin').then(r => r.arrayBuffer()),
    fetchT('/data/water_level.json').then(r => r.json()).catch(() => ({ ngf: 20.70, refNgf: 20.70 })),
    fetchT('/data/caton_trees.json').then(r => r.json()).catch(() => []),
    fetchT('/data/sanguinet_ports_trees.json').then(r => r.json()).catch(() => []),
    fetchT('/data/roads_cycleways.json').then(r => r.json()).catch(() => ({ main: [], local: [], cycle: [], foot: [] })),
    fetchT('/data/sanguinet_forest_trees.json').then(r => r.json()).catch(() => []),
    fetchT('/data/sanguinet_parks.json').then(r => r.json()).catch(() => []),
    fetchT('/data/building_tints.json').then(r => r.json()).catch(() => null),
  ]);

  onProgress('Construction du relief LiDAR HD & du lac…', 0.34);
  const raw = new Uint16Array(rawBuf);
  const sdf = new Int16Array(sdfBuf);
  const reliefRaw = new Uint16Array(reliefBuf);
  const gourgueRaw = new Uint16Array(gourgueBuf);
  const { nx, nz, cell, xmin, zmin } = meta;
  const W = (nx - 1) * cell;
  const D = (nz - 1) * cell;
  const GROUND_Y = 4.6;
  const EXAG = 1.0;
  const REF_NGF = Number.isFinite(waterLevelData.refNgf) ? waterLevelData.refNgf : 20.70;
  let curNgf = Number.isFinite(waterLevelData.ngf) ? waterLevelData.ngf : REF_NGF;
  let waterDelta = curNgf - REF_NGF;

  const smooth = (a, b, x) => {
    const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
    return t * t * (3 - 2 * t);
  };

  // Terrain principal IGN LiDAR HD + bathymétrie
  const geo = new THREE.PlaneGeometry(W, D, nx - 1, nz - 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(xmin + W / 2, 0, zmin + D / 2);
  const pos = geo.attributes.position;
  const sdv = new Float32Array(pos.count);
  const dv = new Float32Array(pos.count);
  const rv = new Float32Array(pos.count);
  const ySlope = new Float32Array(pos.count);
  const posArr = pos.array;

  for (let k = 0; k < pos.count; k++) {
    const sd = sdf[k] / 10;
    const dVal = raw[k] / meta.scale;
    const rVal = reliefRaw[k] / 100;
    sdv[k] = sd;
    dv[k] = dVal;
    rv[k] = rVal;

    const i = k % nx;
    const j = (k / nx) | 0;
    const edgeCells = Math.min(i, nx - 1 - i, j, nz - 1 - j);
    const edgeKeep = edgeCells < 26 ? smooth(0, 26, edgeCells) : 1;
    const edgeConst = GROUND_Y * (1 - edgeKeep);

    if (sd > 0) {
      const slope = -Math.max(dVal, 0.22) * smooth(0, 32, sd) * edgeKeep;
      ySlope[k] = slope;
      posArr[k * 3 + 1] = edgeConst + slope * EXAG;
    } else {
      const rt = rVal * smooth(0, 18, -sd) * edgeKeep;
      ySlope[k] = rt * 0.04;
      posArr[k * 3 + 1] = rt * 0.96 + edgeConst + rt * 0.04 * EXAG;
    }
  }
  geo.setAttribute('aYSlope', new THREE.BufferAttribute(ySlope, 1));
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const getLandInfoAt = (wx, wz) => {
    const fx = (wx - xmin) / cell;
    const fz = (wz - zmin) / cell;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return { relM: GROUND_Y, edgeBlend: 0 };
    const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
    const k00 = j0 * nx + i0, k10 = k00 + 1, k01 = k00 + nx, k11 = k01 + 1;
    const relB = (rv[k00] * (1 - u) + rv[k10] * u) * (1 - v) + (rv[k01] * (1 - u) + rv[k11] * u) * v;
    const sdB = (sdv[k00] * (1 - u) + sdv[k10] * u) * (1 - v) + (sdv[k01] * (1 - u) + sdv[k11] * u) * v;
    const shoreTaper = smooth(0, 18, -sdB);
    const edgeCells = Math.min(fx, nx - 1 - fx, fz, nz - 1 - fz);
    const edgeBlend = sdB < -12 ? smooth(0, 12, edgeCells) : 1.0;
    return { relM: relB * shoreTaper, edgeBlend };
  };

  const sampleSdfAt = (wx, wz) => {
    const fx = (wx - xmin) / cell, fz = (wz - zmin) / cell;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return -250;
    const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
    const k00 = j0 * nx + i0, k10 = k00 + 1, k01 = k00 + nx, k11 = k01 + 1;
    return (sdv[k00] * (1 - u) + sdv[k10] * u) * (1 - v) + (sdv[k01] * (1 - u) + sdv[k11] * u) * v;
  };

  const sampleRawDepthAt = (wx, wz) => {
    const fx = (wx - xmin) / cell, fz = (wz - zmin) / cell;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return 0;
    const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
    const k00 = j0 * nx + i0, k10 = k00 + 1, k01 = k00 + nx, k11 = k01 + 1;
    return (dv[k00] * (1 - u) + dv[k10] * u) * (1 - v) + (dv[k01] * (1 - u) + dv[k11] * u) * v;
  };

  const sampleDepthAt = (wx, wz) => {
    const sd = sampleSdfAt(wx, wz);
    if (sd <= 0) return 0;
    return Math.max(sampleRawDepthAt(wx, wz), 0.22) * smooth(0, 32, sd);
  };

  const sampleReliefAt = (wx, wz) => {
    const info = getLandInfoAt(wx, wz);
    return info.relM * info.edgeBlend + GROUND_Y * (1 - info.edgeBlend);
  };

  const sampleSurfaceYAt = (wx, wz) => {
    const fx = (wx - xmin) / cell, fz = (wz - zmin) / cell;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return GROUND_Y;
    const i0 = fx | 0, j0 = fz | 0, u = fx - i0, v = fz - j0;
    const k00 = j0 * nx + i0, k10 = k00 + 1, k01 = k00 + nx, k11 = k01 + 1;
    const y00 = posArr[k00 * 3 + 1], y10 = posArr[k10 * 3 + 1];
    const y01 = posArr[k01 * 3 + 1], y11 = posArr[k11 * 3 + 1];
    return (y00 * (1 - u) + y10 * u) * (1 - v) + (y01 * (1 - u) + y11 * u) * v;
  };

  const getWaterY = () => waterDelta;

  // Grille spatiale rapide des routes pour le pinceau d'édition (éviter les routes)
  const allRoadPaths = [
    ...(roadsCyclewaysData?.main || []),
    ...(roadsCyclewaysData?.local || []),
    ...(roadsCyclewaysData?.cycle || []),
    ...(roadsCyclewaysData?.foot || []),
  ];
  const roadGrid = new Map();
  const RCELL = 40;
  for (const pts of allRoadPaths) {
    if (!Array.isArray(pts) || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      const seg = { ax, az, dx, dz, l2 };
      const x0 = Math.floor(Math.min(ax, bx) / RCELL) - 1;
      const x1 = Math.floor(Math.max(ax, bx) / RCELL) + 1;
      const z0 = Math.floor(Math.min(az, bz) / RCELL) - 1;
      const z1 = Math.floor(Math.max(az, bz) / RCELL) + 1;
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = `${gx},${gz}`;
          let arr = roadGrid.get(key);
          if (!arr) { arr = []; roadGrid.set(key, arr); }
          arr.push(seg);
        }
      }
    }
  }
  const isRoadAt = (wx, wz, minDist = 4.2) => {
    const arr = roadGrid.get(`${Math.floor(wx / RCELL)},${Math.floor(wz / RCELL)}`);
    if (!arr) return false;
    const minD2 = minDist * minDist;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      const t = s.l2 > 1e-6 ? Math.max(0, Math.min(1, ((wx - s.ax) * s.dx + (wz - s.az) * s.dz) / s.l2)) : 0;
      const px = s.ax + t * s.dx - wx;
      const pz = s.az + t * s.dz - wz;
      if (px * px + pz * pz <= minD2) return true;
    }
    return false;
  };

  // 16 tuiles LOD terrain
  const TILE_STEP = 300;
  const buildTileIndex = (i0, i1, j0, j1, stride) => {
    const cols = [], rows = [];
    for (let i = i0; i < i1; i += stride) cols.push(i);
    cols.push(i1);
    for (let j = j0; j < j1; j += stride) rows.push(j);
    rows.push(j1);
    const idx = new Uint32Array((rows.length - 1) * (cols.length - 1) * 6);
    let p = 0;
    for (let r = 0; r < rows.length - 1; r++) {
      const r0 = rows[r] * nx, r1 = rows[r + 1] * nx;
      for (let c = 0; c < cols.length - 1; c++) {
        const a = r0 + cols[c], d = r0 + cols[c + 1];
        const b = r1 + cols[c], cc = r1 + cols[c + 1];
        idx[p++] = a; idx[p++] = b; idx[p++] = d;
        idx[p++] = b; idx[p++] = cc; idx[p++] = d;
      }
    }
    return new THREE.BufferAttribute(idx, 1);
  };

  const terrainTiles = [];
  for (let j0 = 0; j0 < nz - 1; j0 += TILE_STEP) {
    const j1 = Math.min(nz - 1, j0 + TILE_STEP);
    for (let i0 = 0; i0 < nx - 1; i0 += TILE_STEP) {
      const i1 = Math.min(nx - 1, i0 + TILE_STEP);
      const tGeo = new THREE.BufferGeometry();
      tGeo.attributes = geo.attributes;
      const idx4 = buildTileIndex(i0, i1, j0, j1, 4);
      const idx2 = buildTileIndex(i0, i1, j0, j1, 2);
      const idx1 = buildTileIndex(i0, i1, j0, j1, 1);
      tGeo.setIndex(idx2);
      const x0 = xmin + i0 * cell, x1 = xmin + i1 * cell;
      const z0 = zmin + j0 * cell, z1 = zmin + j1 * cell;
      terrainTiles.push({
        i0, j0, tGeo, idx1, idx2, idx4,
        cx: (x0 + x1) * 0.5, cz: (z0 + z1) * 0.5,
        mesh: null,
      });
    }
  }

  // Textures GPU du terrain et du lac (même pipeline que carte.html)
  const halfData = new Uint16Array(nx * nz * 2);
  for (let k = 0; k < nx * nz; k++) {
    halfData[2 * k] = THREE.DataUtils.toHalfFloat(raw[k] / meta.scale);
    halfData[2 * k + 1] = THREE.DataUtils.toHalfFloat(sdf[k] / 10);
  }
  const dataTex = new THREE.DataTexture(halfData, nx, nz, THREE.RGFormat, THREE.HalfFloatType);
  dataTex.minFilter = dataTex.magFilter = THREE.LinearFilter;
  dataTex.needsUpdate = true;

  const gHalf = new Uint16Array(gourgueMeta.nx * gourgueMeta.nz);
  for (let k = 0; k < gHalf.length; k++) gHalf[k] = THREE.DataUtils.toHalfFloat(gourgueRaw[k] / gourgueMeta.scale);
  const gourgueTex = new THREE.DataTexture(gHalf, gourgueMeta.nx, gourgueMeta.nz, THREE.RedFormat, THREE.HalfFloatType);
  gourgueTex.minFilter = gourgueTex.magFilter = THREE.LinearFilter;
  gourgueTex.needsUpdate = true;

  const T = 2;
  const mc = document.createElement('canvas');
  mc.width = (nx - 1) * T; mc.height = (nz - 1) * T;
  const mx = mc.getContext('2d');
  mx.fillStyle = '#000'; mx.fillRect(0, 0, mc.width, mc.height);
  const shore = new Path2D();
  for (const P of [meta.outer, meta.inner]) {
    P.forEach(([x, z], n) => {
      const X = (x - xmin) / cell * T, Y = (z - zmin) / cell * T;
      n ? shore.lineTo(X, Y) : shore.moveTo(X, Y);
    });
    shore.closePath();
  }
  mx.fillStyle = '#fff'; mx.fill(shore, 'evenodd');
  const maskTex = new THREE.CanvasTexture(mc);
  maskTex.flipY = false;
  maskTex.minFilter = THREE.LinearMipmapLinearFilter;
  maskTex.generateMipmaps = true;
  maskTex.anisotropy = maxAniso;

  const rc = document.createElement('canvas'); rc.width = 512; rc.height = 1;
  const rx = rc.getContext('2d');
  const DMAX = 22;
  const grd = rx.createLinearGradient(0, 0, 512, 0);
  [
    [0.0, '#ede0b2'], [0.7, '#b5e3cc'], [1.6, '#58c7cb'], [3.0, '#229ac2'],
    [5.5, '#126da8'], [9.0, '#0a4886'], [14.0, '#062b5f'], [22.0, '#03122c'],
  ].forEach(([d, c]) => grd.addColorStop(d / DMAX, c));
  rx.fillStyle = grd; rx.fillRect(0, 0, 512, 1);
  const rampTex = new THREE.CanvasTexture(rc);
  rampTex.colorSpace = THREE.SRGBColorSpace;
  rampTex.generateMipmaps = false;
  rampTex.minFilter = rampTex.magFilter = THREE.LinearFilter;
  rampTex.wrapS = rampTex.wrapT = THREE.ClampToEdgeWrapping;

  const landNoise = buildNoiseTexture(256, 5, 12345, maxAniso);

  // Carte biome & AO de contact
  const biomeTex = (() => {
    const N = 512;
    const rgba = new Uint8Array(N * N * 4);
    const invW = (N - 1) / W, invD = (N - 1) / D;
    for (let i = 0; i < buildingsData.length; i++) {
      const bx = buildingsData[i][0] * 0.1, bz = buildingsData[i][1] * 0.1;
      const cx = Math.round((bx - xmin) * invW), cz = Math.round((bz - zmin) * invD);
      if (cx < 1 || cx >= N - 1 || cz < 1 || cz >= N - 1) continue;
      const p4 = (cz * N + cx) * 4;
      rgba[p4] = Math.min(255, rgba[p4] + 190);
      rgba[p4 + 1] = Math.min(255, rgba[p4 + 1] + 210);
    }
    const fTrees = Array.isArray(sanguinetForestTreesData) ? sanguinetForestTreesData : [];
    for (let i = 0; i < fTrees.length; i++) {
      const cx = Math.round((fTrees[i][0] - xmin) * invW), cz = Math.round((fTrees[i][1] - zmin) * invD);
      if (cx < 1 || cx >= N - 1 || cz < 1 || cz >= N - 1) continue;
      const p4 = (cz * N + cx) * 4;
      rgba[p4 + 2] = Math.min(255, rgba[p4 + 2] + 115);
    }
    for (let k = 0; k < N * N; k++) rgba[k * 4 + 3] = 255;
    const tex = new THREE.DataTexture(rgba, N, N, THREE.RGBAFormat);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  })();

  const blankPx = document.createElement('canvas'); blankPx.width = blankPx.height = 1;
  const mkOrthoTex = () => {
    const t = new THREE.Texture(blankPx);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
    return t;
  };
  const [orthoWideTex, orthoTex, orthoSangTex, orthoPortsTex, orthoSouthTex, orthoNorthTex] = Array.from({ length: 6 }, mkOrthoTex);
  const photoFlags = { uHasOrtho: { value: 0 }, uHasSang: { value: 0 }, uHasPorts: { value: 0 }, uHasSouth: { value: 0 }, uHasNorth: { value: 0 } };
  const morphShared = { uMorph: { value: 1 }, uMorphRadius: { value: 40000 }, uFillGlow: { value: 0 } };
  const grassDetailTex = new THREE.Texture(blankPx);
  grassDetailTex.wrapS = grassDetailTex.wrapT = THREE.RepeatWrapping;
  grassDetailTex.colorSpace = THREE.SRGBColorSpace;
  grassDetailTex.needsUpdate = true;

  // ── Créer et lier les 10 groupes racines dans LayerManager ────────────────────
  const layerGroups = {};
  for (const spec of layerManager.specs) {
    const g = new THREE.Group();
    g.name = `Strate_${spec.code}_${spec.id}`;
    scene.add(g);
    layerGroups[spec.id] = g;
    layerManager.bindGroup(spec.id, g);
  }

  // ── 01 · SOL, RELIEF & BATHYMÉTRIE ────────────────────────────────────────────
  const uNVec = new THREE.Vector2(nx, nz);
  const uCellU = { value: cell };
  const { groundU, groundMat } = createGroundMaterial({
    photoFlags, morphShared, landNoise, grassDetailTex,
    orthoWideTex, wideMeta, orthoSangTex, sangMeta,
    orthoSouthTex, southMeta, orthoNorthTex, northMeta,
  });
  const surroundMesh = new THREE.Mesh(buildSurroundGroundGeo({ xmin, zmin, W, D }), groundMat);
  surroundMesh.name = 'LandesSurroundHorizon';
  surroundMesh.position.y = GROUND_Y;
  surroundMesh.receiveShadow = true;
  layerGroups.sol.add(surroundMesh);

  const { uniforms, bedMat } = createLakebedMaterial({
    photoFlags, morphShared,
    dataTex, gourgueTex, biomeTex, maskTex, rampTex, landNoise, grassDetailTex,
    xmin, zmin, W, D, uNVec, gourgueMeta, DMAX,
    orthoTex, orthoWideTex, orthoSangTex, orthoPortsTex, orthoSouthTex, orthoNorthTex,
    wideMeta, sangMeta, portsMeta, southMeta, northMeta,
    exag: EXAG, uCellU, waterDelta,
  });

  const bedGroup = new THREE.Group();
  bedGroup.name = 'LakebedTerrainLOD';
  const pickableGroundMeshes = [surroundMesh];
  for (const tile of terrainTiles) {
    const m = new THREE.Mesh(tile.tGeo, bedMat);
    m.name = `LakebedTile_${tile.i0}_${tile.j0}`;
    m.receiveShadow = true;
    tile.mesh = m;
    bedGroup.add(m);
    pickableGroundMeshes.push(m);
  }
  layerGroups.sol.add(bedGroup);

  // Texture PBR prairie sur le sol + orthophotos progressives en arrière-plan
  loadTextureAdaptive('/textures_v2/ground_tiles/lawn_meadow_albedo.webp', {
    srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: maxAniso,
    fallbackUrl: '/textures/pbr/grass_albedo.webp',
  }).then(tex => {
    uniforms.uGrassDetail.value = tex;
    uniforms.uHasGrassDetail.value = 1;
    groundU.uGrassDetail.value = tex;
    groundU.uHasGrassDetail.value = 1;
  }).catch(() => {});

  // Synchronise le rendu du fond du lac avec la strate 02 Eau :
  // quand 02 Eau est masquée, on passe le fond en mode vallée asséchée (uDry = 1)
  // au lieu d'afficher une fausse teinte bleue d'eau.
  let useOrthoLand = false; // Sol PBR net par défaut (sans flou photo aérienne)
  const syncSoilAndWaterVisuals = () => {
    const eauOn = layerManager.isEffectivelyVisible('eau');
    if (uniforms?.uDry) uniforms.uDry.value = eauOn ? 0 : 1;
    const pVal = useOrthoLand ? 1.0 : 0.0;
    if (uniforms?.uPhotoLand) uniforms.uPhotoLand.value = pVal;
    if (groundU?.uPhotoLand) groundU.uPhotoLand.value = pVal;
  };
  syncSoilAndWaterVisuals();
  layerManager.subscribe(() => syncSoilAndWaterVisuals());

  const attachOrtho = (name, tex, flagKey) => loadOrthoBitmap(name)
    .then(bmp => {
      tex.image = bmp;
      tex.needsUpdate = true;
      if (flagKey && photoFlags[flagKey]) photoFlags[flagKey].value = 1;
      syncSoilAndWaterVisuals();
    })
    .catch(() => {});
  void attachOrtho('ortho_wide', orthoWideTex, null);
  void attachOrtho('ortho_sanguinet', orthoSangTex, 'uHasSang');
  void attachOrtho('ortho_ports', orthoPortsTex, 'uHasPorts');
  void attachOrtho('ortho', orthoTex, 'uHasOrtho');

  // ── 02 · EAU & NIVEAU DU LAC ──────────────────────────────────────────────────
  const { waterU, wmat } = createLakeWaterMaterial({
    morphShared, landNoise, dataTex, gourgueTex, maskTex,
    xmin, zmin, W, D, uNVec, gourgueMeta, waterDelta, maxAnisotropy: maxAniso,
  });
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(xmin + W / 2, 0, zmin + D / 2),
    wmat
  );
  waterMesh.name = 'LakeWaterSurface';
  waterMesh.renderOrder = 1;
  layerGroups.eau.add(waterMesh);

  layerManager.registerLoader('sol', async () => {});
  layerManager.registerLoader('eau', async () => {});
  await layerManager.ensureLoaded('sol');
  await layerManager.ensureLoaded('eau');

  // ── Registre de routage fin des sous-meshes (quartiers / rues / packs mixtes) ─
  // Conteneur neutre toujours visible à la racine de la scène pour les GLB multi-strates
  // (quartiers & rues HQ) afin que masquer 09_batiments ne ré-affiche jamais d'autres bâtiments !
  const routedWorldHost = new THREE.Group();
  routedWorldHost.name = 'StratesRoutedMultiLayerHost';
  scene.add(routedWorldHost);

  const routedContainers = [];
  const routedMeshes = new Map(); // mesh -> { layerId, isHostRoot, homeLayerId, baseY }

  const registerRoutedContainer = (container, homeLayerId, fallbackLayerId = homeLayerId, isHostRoot = false) => {
    if (!container) return;
    routedContainers.push({ container, homeLayerId, fallbackLayerId, isHostRoot });
  };

  const scanAndSyncRoutedMeshes = () => {
    for (const entry of routedContainers) {
      entry.container.traverse(obj => {
        if (!obj.isMesh || obj.userData?._stratesKeepHidden) return;
        if (!routedMeshes.has(obj)) {
          const low = (obj.name || '').toLowerCase();
          // Respecter strictement les meshes volontairement masqués par les modules HD (socle, water, lit, roseau, clip vide)
          if (
            !obj.visible
            || low.includes('socle')
            || low === 'water'
            || low === 'lit'
            || low === 'roseau'
          ) {
            obj.userData._stratesKeepHidden = true;
            return;
          }
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          const chainNames = `${obj.parent?.name || ''} ${obj.name || ''}`;
          const targetLayer = classifyMeshToLayer(chainNames, mat?.name || '', entry.fallbackLayerId);
          routedMeshes.set(obj, {
            layerId: targetLayer,
            homeLayerId: entry.homeLayerId,
            isHostRoot: entry.isHostRoot,
            baseY: obj.position.y,
          });
        }
      });
    }

    const soloId = layerManager.soloId;
    for (const [mesh, info] of routedMeshes) {
      const targetEff = layerManager.isEffectivelyVisible(info.layerId);
      mesh.visible = soloId ? (info.layerId === soloId) : targetEff;

      // Décalage vertical en vue éclatée aligné sur la strate réelle du sous-mesh
      const targetState = layerManager.getState(info.layerId);
      const homeY = info.isHostRoot ? 0 : (layerManager.getState(info.homeLayerId)?.currentY || 0);
      if (targetState) {
        mesh.position.y = info.baseY + (targetState.currentY - homeY);
      }
    }
  };

  // Helper zones couvertes par les GLB HD (évite les doublons avec les couches procédurales)
  const inPortBeaurivageHd = (x, z) => x >= 4780 && x <= 5160 && z >= -930 && z <= -600;
  const inBourgHdParkingZone = (x, z) => x >= 4855 && x <= 5035 && z >= -365 && z <= -225;
  const activeUpdaters = [];
  let cachedBuildingFilters = null;
  const getBuildingFilters = async () => (cachedBuildingFilters ||= await import('../buildingFilters.js'));
  const noopCull = () => {};

  // ── 03 · VOIRIE, ROUTES & PARCELLES ───────────────────────────────────────────
  layerManager.registerLoader('voirie', async group => {
    const [{ createAsphaltSurface }, { createRoadsAndCycleways }, { createTownSidewalks }, { createSanguinetCadastrePlots }] = await Promise.all([
      import('../surfaces.js'),
      import('../roadsLayer.js'),
      import('../townSidewalks.js'),
      import('../sanguinetCadastrePlots.js'),
    ]);
    const asphalt = createAsphaltSurface(maxAniso);
    const roads = createRoadsAndCycleways(group, {
      data: roadsCyclewaysData,
      sampleGroundYAt: sampleSurfaceYAt,
      clipFilter: (x, z) => !inPortBeaurivageHd(x, z),
      parkingClipFilter: (x, z) => !inBourgHdParkingZone(x, z),
      maxAniso,
      asphalt,
    });
    roads.updateLayout();
    const sidewalks = createTownSidewalks(group, {
      roadsData: roadsCyclewaysData,
      buildingsData,
      sampleGroundYAt: sampleSurfaceYAt,
      maxAniso,
    });
    const cadastre = createSanguinetCadastrePlots(group, {
      sampleGroundYAt: sampleSurfaceYAt,
      cullByDistance: noopCull,
      isMobile: PHONE,
      maxAniso,
    });
    void sidewalks; void cadastre;
  });

  // ── 04 · HERBE & PRAIRIES (3 niveaux : tapis dynamique + pack Blender HQ + fleurs Landes) ──
  let grassHqCtrl = null;
  let desiredGrassDensity = 'riche';
  layerManager.registerLoader('herbe', async group => {
    const { createStratesGrassHQ } = await import('./stratesGrassHQ.js');
    grassHqCtrl = createStratesGrassHQ(group, {
      sampleGroundYAt: sampleSurfaceYAt,
      sampleSdfAt,
      isRoadAt,
      roadPaths: allRoadPaths,
      buildingsData,
      parksData: sanguinetParksData,
      isMobile: PHONE,
      onReady: () => {
        grassHqCtrl?.setDensityMode(desiredGrassDensity);
        layerManager.refreshStats('herbe');
        layerManager._emit('stats');
      },
    });
    activeUpdaters.push((dt, elapsed, cam, focusPos, sunDir, sunCol) => {
      if (layerGroups.herbe.visible) {
        grassHqCtrl?.update?.(elapsed, focusPos || cam.position, sunDir, sunCol);
      }
    });
  });

  // ── 05 · PLANTES, FLEURS & ROSELIÈRES ─────────────────────────────────────────
  layerManager.registerLoader('plantes', async group => {
    const [{ createShoreFoliage }, { mountRetroFoliageV2 }] = await Promise.all([
      import('../shoreFoliage.js'),
      import('../retroWorldPropsV2.js'),
    ]);
    const shoreFol = createShoreFoliage(group, { sampleSdfAt, sampleGroundYAt: sampleSurfaceYAt });
    const retroFol = mountRetroFoliageV2(group, {
      bounds: { x0: 4100, x1: 5440, z0: -1600, z1: 300 },
      sampleGroundYAt: sampleSurfaceYAt,
      sampleSdfAt,
      roadPaths: allRoadPaths,
      buildingsData,
      skipZones: [{ x0: 4780, x1: 5160, z0: -930, z1: -600 }],
      maxAniso,
      isMobile: PHONE,
    });
    if (retroFol?.root) registerRoutedContainer(retroFol.root, 'plantes', 'plantes');
    activeUpdaters.push((dt, elapsed, cam) => {
      if (layerGroups.plantes.visible) shoreFol.update?.(elapsed, cam.position);
    });
  });

  // ── 06 · ARBRES & FORÊT DES LANDES ────────────────────────────────────────────
  layerManager.registerLoader('arbres', async group => {
    const { createSanguinetForestAndParks } = await import('../sanguinetForestLayer.js');
    const isInsideHdCoveredForest = t =>
      (t[0] >= 4840 && t[0] <= 4955 && t[1] >= -235 && t[1] <= -105)
      || inPortBeaurivageHd(t[0], t[1])
      || (t[0] >= 4920 && t[0] <= 5185 && t[1] >= -525 && t[1] <= -265);
    const cleanTrees = Array.isArray(sanguinetForestTreesData)
      ? sanguinetForestTreesData.filter(t => !isInsideHdCoveredForest(t))
      : [];
    const forest = createSanguinetForestAndParks(group, {
      treesData: PHONE ? cleanTrees.filter((_, i) => i % 2 === 0) : cleanTrees,
      parksData: (Array.isArray(sanguinetParksData) ? sanguinetParksData : [])
        .filter(p => !(p.kind === 'pitch' && p.pts.some(([x, z]) => sampleSdfAt(x, z) > -15))),
      buildingsData,
      roadsData: roadsCyclewaysData,
      sampleSdfAt,
      sampleGroundYAt: sampleSurfaceYAt,
    });
    forest.updateLayout();
    activeUpdaters.push((dt, elapsed) => {
      if (layerGroups.arbres.visible) forest.updateWind?.(elapsed);
    });
  });

  // ── 07 · DÉTAILS NATURELS, PLAGES & NAUTISME ──────────────────────────────────
  layerManager.registerLoader('details', async group => {
    const [
      { createLakeRocksHD },
      { createCatonScenery },
      { createSanguinetPortsScenery },
      { createSanguinetPatrimoineDecors },
      { createArchaeologyLayer },
    ] = await Promise.all([
      import('../lakeRocksHD.js'),
      import('../catonProps.js'),
      import('../sanguinetPortsProps.js'),
      import('../sanguinetPatrimoineDecors.js'),
      import('../archaeology.js'),
    ]);
    createLakeRocksHD(group, { sampleSdfAt, sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    const caton = createCatonScenery(group, {
      bounds: { cx: 4640, cz: -1410, len: 960, wid: 480 },
      treesData: Array.isArray(catonTreesData) ? catonTreesData : [],
      sampleDepthAt,
      sampleRawDepthAt,
      sampleReliefAt,
      sampleSdfAt,
      getWaterY,
    });
    const ports = createSanguinetPortsScenery(group, {
      treesData: (Array.isArray(sanguinetPortsTreesData) ? sanguinetPortsTreesData : [])
        .filter(t => !inPortBeaurivageHd(t[0], t[1])),
      sampleDepthAt,
      sampleRawDepthAt,
      sampleReliefAt,
      sampleSdfAt,
      getWaterY,
    });
    createSanguinetPatrimoineDecors(group, {
      sampleGroundYAt: sampleSurfaceYAt,
      getWaterY,
      cullByDistance: noopCull,
    });
    const archeo = createArchaeologyLayer(group, sampleRawDepthAt);
    archeo.updateExag?.(EXAG, getWaterY(), false);
    if (caton?.root) registerRoutedContainer(caton.root, 'details', 'details');
    if (ports?.root) registerRoutedContainer(ports.root, 'details', 'details');
  });

  // ── 08 · MOBILIER URBAIN & SIGNALISATION HQ ───────────────────────────────────
  layerManager.registerLoader('mobilier', async group => {
    const [
      { createSanguinetAssetsHD },
      { createSanguinetStreetScenery },
      { mountStreetProps3D },
    ] = await Promise.all([
      import('../sanguinetAssetsHD.js'),
      import('../sanguinetStreetScenery.js'),
      import('../streetProps3d.js'),
    ]);
    const assetsHd = createSanguinetAssetsHD(group, {
      sampleGroundYAt: sampleSurfaceYAt,
      maxAniso,
      nightLights: true,
      skipOverlappedPavillon: true,
    });
    const streetScenery = createSanguinetStreetScenery(group, {
      roadsData: roadsCyclewaysData,
      buildingsData,
      sampleGroundYAt: sampleSurfaceYAt,
      isMobile: PHONE,
      maxAniso,
      skipResidentialFences: true,
    });
    const street3d = mountStreetProps3D(group, sampleSurfaceYAt);
    if (assetsHd?.root) registerRoutedContainer(assetsHd.root, 'mobilier', 'mobilier');
    if (streetScenery?.root) registerRoutedContainer(streetScenery.root, 'mobilier', 'mobilier');
    activeUpdaters.push((dt, elapsed, cam) => {
      if (layerGroups.mobilier.visible) street3d?.update?.(dt, cam.position);
    });
  });

  // ── 09 · MAISONS, QUARTIERS & BÂTIMENTS HQ ────────────────────────────────────
  layerManager.registerLoader('batiments', async group => {
    const [
      bf,
      { createSanguinetQuartiersHD },
      { createMuseeDuLac },
      { createRueGrandsLacs },
      { createLeSherlock },
      { createPlaceMairieHD },
      { createPlaceDuMarcheHD },
      { createStadiumStand },
      { createNauticalClubs },
      { createCampingOreades },
      { createSanguinetLakesideHD },
      houseFleetMod,
      landmarksMod,
    ] = await Promise.all([
      getBuildingFilters(),
      import('../sanguinetQuartiersHD.js'),
      import('../museeDuLacBuilding.js'),
      import('../rueGrandsLacs.js'),
      import('../leSherlockBuilding.js'),
      import('../placeMairieHD.js'),
      import('../placeDuMarcheHD.js'),
      import('../stadiumStand.js'),
      import('../nauticalClubs.js'),
      import('../campingOreades.js'),
      import('../sanguinetLakesideHD.js'),
      import('../houseFleetAssets.js'),
      import('../landmarks.js'),
    ]);

    const isNonHdBuilding = b => (
      !bf.isReplacedBuilding(b) && !bf.isCatonKioskBuilding(b) && !bf.isCafeDuLacBuilding(b) && !bf.isMuseeDuLacBuilding(b)
      && !bf.isNauticalClubBuilding(b) && !bf.isSanguinetCenterBuilding(b) && !bf.isOreadesBuilding(b) && !bf.isRueGrandsLacsBuilding(b)
      && !bf.isExtraCenterBuilding(b) && !bf.isRueEgliseBuilding(b) && !bf.isSanguinetVilleBuilding(b)
      && !bf.isSanguinetLakesideBuilding(b) && !bf.isPlaceMairieBuilding(b) && !bf.isSanguinetQuartiersHDBuilding(b)
      && !bf.isSanguinetPatrimoineBuilding(b)
    );
    const isRealHouse = b => {
      const cx = b[0] * 0.1, cz = b[1] * 0.1;
      return cx >= 4150 && cx <= 5450 && cz >= -1350 && cz <= 220 && isNonHdBuilding(b) && classifyRealHouseFootprint(b) !== null;
    };

    // 1. Bâti IGN lointain autour du lac (hors zones HQ)
    createIGNBuildings(group, {
      tints: buildingTints,
      buildingsData: buildingsData.filter(b => isNonHdBuilding(b) && !isRealHouse(b)),
      getLandInfoAt,
      uniforms,
      groundU,
      groundY: GROUND_Y,
    });

    // 2. Flotte 3D des 6 archétypes de maisons landaises Blender HQ
    const roadPtLookup = houseFleetMod.createRoadPointLookup(roadsCyclewaysData);
    const houseSpecs = buildingsData
      .filter(isRealHouse)
      .map(b => houseFleetMod.classifyRealHouseFootprint(b, {
        sampleGroundYAt: sampleSurfaceYAt,
        nearestRoadPointFn: roadPtLookup,
        buildingTints,
      }))
      .filter(Boolean);
    if (houseSpecs.length) {
      houseFleetMod.mountRealHouses(group, houseSpecs, {
        name: 'SanguinetRealHouses3D',
        castShadow: !PHONE,
        receiveShadow: true,
        maxAniso,
      });
    }

    // 3. Quartiers Blender HQ + Rues HQ (montés sur routedWorldHost : zéro fuite de bâtiments quand 09 est masqué)
    const quartiers = createSanguinetQuartiersHD(routedWorldHost, { sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    if (quartiers?.root) registerRoutedContainer(quartiers.root, 'batiments', 'batiments', true);

    // 4. Monuments, Commerces & Places HQ
    const rueGL = createRueGrandsLacs(routedWorldHost, { sampleGroundYAt: sampleSurfaceYAt, surfaces: true, maxAniso });
    if (rueGL?.root) registerRoutedContainer(rueGL.root, 'batiments', 'batiments', true);
    createMuseeDuLac(group, { sampleGroundYAt: sampleSurfaceYAt, maxAniso });
    createLeSherlock(group, { sampleGroundYAt: sampleSurfaceYAt, maxAniso, nightLight: true });
    createPlaceMairieHD(group, { sampleGroundYAt: sampleSurfaceYAt, maxAniso, nightLights: true, skipOverlappedQuartiers: true });
    createPlaceDuMarcheHD(group, { sampleGroundYAt: sampleSurfaceYAt, maxAniso, nightLights: true });
    createStadiumStand(group, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    createNauticalClubs(group, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    createCampingOreades(group, { buildingsData, sampleGroundYAt: sampleSurfaceYAt });
    createSanguinetLakesideHD(group, { sampleGroundYAt: sampleSurfaceYAt, maxAniso, skipBeaurivage: true });

    // 5. Église Saint-Sauveur & Mairie de Sanguinet HQ
    landmarksMod.loadLandmarks().then(lms => {
      if (lms.mairie_sanguinet) {
        const mObj = lms.mairie_sanguinet.clone(true);
        const pts = [[4880.2, -299.3], [4873.0, -305.5], [4913.9, -334.6], [4905.3, -304.7], [4904.1, -350.8]];
        const yMax = Math.max(...pts.map(([gx, gz]) => sampleSurfaceYAt(gx, gz))) + 0.02;
        mObj.position.set(4905.4, yMax, -328.2);
        group.add(mObj);
      }
      if (lms.eglise_saint_sauveur) {
        const eObj = lms.eglise_saint_sauveur.clone(true);
        eObj.position.set(5129.5, sampleSurfaceYAt(5129.5, -486.7), -486.7);
        eObj.rotation.y = 0.467;
        group.add(eObj);
      }
      layerManager.refreshStats('batiments');
    }).catch(() => {});
  });

  // ── 10 · VIE, VÉHICULES & BATEAUX HQ ──────────────────────────────────────────
  layerManager.registerLoader('vie', async group => {
    const [{ createSanguinetLivingWorld }, { createBayWildlife }] = await Promise.all([
      import('../sanguinetLivingWorld.js'),
      import('../bayWildlife.js'),
    ]);
    const living = createSanguinetLivingWorld(group, {
      roadsData: roadsCyclewaysData,
      buildingsData,
      sampleGroundYAt: sampleSurfaceYAt,
      pedCount: PHONE ? 28 : 64,
      cyclistCount: PHONE ? 10 : 20,
      enableCastShadow: !PHONE,
    });
    const wildlife = createBayWildlife(group);
    activeUpdaters.push((dt, elapsed, cam) => {
      if (layerGroups.vie.visible) {
        living?.update?.(dt, cam.position, false, { vehicleAvoid: false });
        wildlife?.update?.(dt, elapsed, cam.position, false);
      }
    });
  });

  // Mise à jour LOD des tuiles terrain selon la caméra
  const updateTerrainLod = cam => {
    const cx = cam.position.x, cz = cam.position.z;
    for (const t of terrainTiles) {
      const dist = Math.hypot(t.cx - cx, t.cz - cz);
      const wanted = dist < 2400 && !PHONE ? t.idx1 : dist < 6200 ? t.idx2 : t.idx4;
      if (t.tGeo.index !== wanted) t.tGeo.setIndex(wanted);
    }
  };

  // Réglage niveau d'eau NGF (mètres)
  const setWaterNgf = ngf => {
    curNgf = Math.max(15.0, Math.min(22.5, Number(ngf) || REF_NGF));
    waterDelta = curNgf - REF_NGF;
    waterMesh.position.y = waterDelta;
    if (waterU?.uWaterDelta) waterU.uWaterDelta.value = waterDelta;
    if (uniforms?.uWaterDelta) uniforms.uWaterDelta.value = waterDelta;
    return curNgf;
  };

  // Synchronisation périodique légère des sous-meshes asynchrones
  let routeScanAccum = 0;

  return {
    meta,
    gpu,
    uniforms,
    waterU,
    groundU,
    layerGroups,
    pickableGroundMeshes,
    refNgf: REF_NGF,
    getWaterNgf: () => curNgf,
    setWaterNgf,
    getOrthoLand: () => useOrthoLand,
    setOrthoLand: v => { useOrthoLand = Boolean(v); syncSoilAndWaterVisuals(); },
    getGrassDensity: () => desiredGrassDensity,
    setGrassDensity: mode => {
      desiredGrassDensity = mode;
      grassHqCtrl?.setDensityMode(mode);
      layerManager.refreshStats('herbe');
      layerManager._emit('stats');
    },
    sampleSurfaceYAt,
    sampleSdfAt,
    sampleDepthAt,
    isWaterAt: (wx, wz) => sampleSdfAt(wx, wz) > 0.5,
    isRoadAt,
    syncRoutedMeshes: scanAndSyncRoutedMeshes,
    async loadAllInitialLayers(progressCb = onProgress) {
      const order = ['voirie', 'batiments', 'mobilier', 'arbres', 'herbe', 'plantes', 'details', 'vie'];
      for (let i = 0; i < order.length; i++) {
        const id = order[i];
        if (!layerManager.isEffectivelyVisible(id)) continue;
        const spec = layerManager.getSpec(id);
        progressCb(`Assemblage strate ${spec.code} · ${spec.shortLabel}…`, 0.42 + (i / order.length) * 0.52);
        await layerManager.ensureLoaded(id);
      }
      scanAndSyncRoutedMeshes();
      layerManager.refreshAllStats();
    },
    update(dt, elapsed, cam, focusPos = null, sunDir = null, sunCol = null) {
      if (waterU?.uTime) waterU.uTime.value = elapsed;
      updateTerrainLod(cam);
      for (let i = 0; i < activeUpdaters.length; i++) {
        activeUpdaters[i](dt, elapsed, cam, focusPos, sunDir, sunCol);
      }
      routeScanAccum += dt;
      if (routeScanAccum >= 0.45) {
        routeScanAccum = 0;
        scanAndSyncRoutedMeshes();
      }
    },
  };
}
