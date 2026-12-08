// Prototypes d'arbres landais 3D générés par @dgreenheck/ez-tree (normalisés hauteur = 1, rayon couronne ≈ 1)
// pour instanciation ultra-rapide (InstancedMesh) sur les positions réelles LiDAR HD de la Plage de Caton.
import * as THREE from 'three';
import { Tree } from 'ez-tree-core';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getBarkTexture, getLeafTexture } from './ezTreeTextures.js';
import { readLoadOptions } from './loadOptions.js';

// LOD sans couleurs de sommets : écorce brune (les troncs de Beau-Rivage tirent leur teinte des couleurs de sommets),
// blanc pour les houppiers
const ensureWhiteColor = (geo, rgb = null) => {
  if (geo && geo.attributes.position && !geo.attributes.color) {
    const n = geo.attributes.position.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = rgb ? rgb[0] : 1; c[i * 3 + 1] = rgb ? rgb[1] : 1; c[i * 3 + 2] = rgb ? rgb[2] : 1; }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
};

function normalizeTreePair(branchesGeo, leavesGeo) {
  const bGeo = branchesGeo.clone();
  const lGeo = leavesGeo.clone();
  bGeo.computeBoundingBox();
  lGeo.computeBoundingBox();
  const bb = bGeo.boundingBox.clone().union(lGeo.boundingBox);
  const h = Math.max(0.01, bb.max.y - bb.min.y);
  const rx = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z), 0.01);

  // Normalise en hauteur [0..1] et rayon horizontal ~1.0 afin que les matrices LiDAR (r, h, r) s'appliquent directement
  const sxz = 1 / rx;
  const sy = 1 / h;
  const y0 = bb.min.y;
  for (const g of [bGeo, lGeo]) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i) * sxz, (p.getY(i) - y0) * sy, p.getZ(i) * sxz);
    }
    p.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.userData = { ...g.userData, shared: true };
  }
  return { trunkGeo: bGeo, crownGeo: lGeo };
}

function buildOne(spec) {
  const tree = new Tree();
  tree.loadFromJson(spec);
  const pair = normalizeTreePair(tree.branchesMesh.geometry, tree.leavesMesh.geometry);
  tree.branchesMesh.geometry.dispose();
  tree.leavesMesh.geometry.dispose();
  return pair;
}

// Shared LOD1 / LOD2 low-poly imposter geometries (normalized [0..1] height, ~1 radius, UV-mapped to leaf/bark textures)
function makeTaperedTrunkLod1(rBot = 0.12, rTop = 0.04, h = 0.78) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, 3, 1, true);
  g.translate(0, h * 0.5, 0);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.userData = { shared: true };
  return g; // 6 tris
}

function makeCrownLod1(tiers) {
  const cards = [];
  for (const [y, w, hCard, rx, ry] of tiers) {
    const p = new THREE.PlaneGeometry(w, hCard);
    p.rotateX(rx);
    p.rotateY(ry);
    p.translate(0, y, 0);
    cards.push(p);
  }
  const merged = mergeGeometries(cards, false);
  for (const c of cards) c.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  merged.userData = { shared: true };
  return merged;
}

function makeCrownLod2(yBot = 0.36, yTop = 0.98, w = 1.68) {
  const h = yTop - yBot;
  const yc = (yBot + yTop) * 0.5;
  const cards = [];
  for (let k = 0; k < 2; k++) {
    const p = new THREE.PlaneGeometry(w, h);
    p.rotateY(k * Math.PI * 0.5 + 0.35);
    p.translate(0, yc, 0);
    cards.push(p);
  }
  const cap = new THREE.PlaneGeometry(w * 0.96, w * 0.96);
  cap.rotateX(-Math.PI / 2);
  cap.translate(0, yBot + h * 0.68, 0);
  cards.push(cap);
  const merged = mergeGeometries(cards, false);
  for (const c of cards) c.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  merged.userData = { shared: true };
  return merged; // 6 tris
}

// 1) Pin maritime parasol des Landes (~220-260 tris LOD0)
const PINE_A_SPEC = {
  seed: 44166,
  type: 'deciduous',
  bark: { type: 'pine', tint: 0xd8c3b2, flatShading: false, textured: true, textureScale: { x: 1, y: 2 } },
  branch: {
    levels: 1,
    angle: { 1: 68, 2: 48, 3: 45 },
    children: { 0: 5, 1: 0, 2: 0 },
    force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.018 },
    gnarliness: { 0: 0.04, 1: 0.07, 2: 0.06, 3: 0 },
    length: { 0: 36, 1: 12.5, 2: 6.5, 3: 1 },
    radius: { 0: 1.05, 1: 0.56, 2: 0.55, 3: 0.5 },
    sections: { 0: 4, 1: 2, 2: 2, 3: 2 },
    segments: { 0: 5, 1: 3, 2: 3, 3: 3 },
    start: { 1: 0.64, 2: 0.35, 3: 0.3 },
    taper: { 0: 0.52, 1: 0.68, 2: 0.72, 3: 0.7 },
    twist: { 0: 0.04, 1: 0.05, 2: 0, 3: 0 },
  },
  leaves: { type: 'pine', billboard: 'double', angle: 28, count: 5, start: 0.14, size: 11.2, sizeVariance: 0.32, tint: 0x99b88a, alphaTest: 0.36 },
  trellis: { enabled: false },
};

// 2) Pin maritime élancé (~220-260 tris LOD0)
const PINE_B_SPEC = {
  ...PINE_A_SPEC,
  seed: 71903,
  branch: {
    ...PINE_A_SPEC.branch,
    angle: { 1: 76, 2: 52, 3: 45 },
    children: { 0: 5, 1: 0, 2: 0 },
    length: { 0: 38, 1: 11.0, 2: 5.5, 3: 1 },
    start: { 1: 0.48, 2: 0.30, 3: 0.3 },
  },
  leaves: { ...PINE_A_SPEC.leaves, count: 5, size: 10.4 },
};

// 3) Chêne des Landes (~220-270 tris LOD0)
const OAK_SPEC = {
  seed: 35729,
  type: 'deciduous',
  bark: { type: 'oak', tint: 0xcbc2b4, flatShading: false, textured: true, textureScale: { x: 1, y: 3 } },
  branch: {
    levels: 1,
    angle: { 1: 54, 2: 56, 3: 35 },
    children: { 0: 5, 1: 0, 2: 0 },
    force: { direction: { x: 0, y: 1, z: 0 }, strength: -0.008 },
    gnarliness: { 0: 0.06, 1: 0.14, 2: 0.16, 3: 0 },
    length: { 0: 26, 1: 13.0, 2: 8.5, 3: 1 },
    radius: { 0: 1.45, 1: 0.72, 2: 0.62, 3: 0.5 },
    sections: { 0: 4, 1: 2, 2: 2, 3: 2 },
    segments: { 0: 5, 1: 3, 2: 3, 3: 3 },
    start: { 1: 0.36, 2: 0.18, 3: 0.2 },
    taper: { 0: 0.62, 1: 0.58, 2: 0.65, 3: 0.7 },
    twist: { 0: -0.14, 1: 0.25, 2: 0, 3: 0 },
  },
  leaves: { type: 'oak', billboard: 'double', angle: 40, count: 5, start: 0.12, size: 11.0, sizeVariance: 0.40, tint: 0xc2b886, alphaTest: 0.42 },
  trellis: { enabled: false },
};

// 4) Arbuste / jeune chêne côtier (< 7 m, ~180-220 tris LOD0)
const SHRUB_SPEC = {
  ...OAK_SPEC,
  seed: 19042,
  branch: {
    ...OAK_SPEC.branch,
    children: { 0: 4, 1: 0, 2: 0 },
    length: { 0: 14, 1: 10.0, 2: 6.0, 3: 1 },
    start: { 1: 0.22, 2: 0.12, 3: 0.2 },
  },
  leaves: { ...OAK_SPEC.leaves, count: 4, size: 9.2 },
};

let cached = null;
export function getEzTreePrototypes() {
  if (cached) return cached;
  const pineBarkMat = new THREE.MeshStandardMaterial({
    map: getBarkTexture('pine', 'color', { x: 1, y: 2 }),
    color: '#d4b8a4',
    roughness: 0.94,
  });
  const oakBarkMat = new THREE.MeshStandardMaterial({
    map: getBarkTexture('oak', 'color', { x: 1, y: 3 }),
    color: '#bfb7aa',
    roughness: 0.95,
  });
  const pineFolMat = new THREE.MeshStandardMaterial({
    map: getLeafTexture('pine'),
    color: '#9db88a',
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const oakFolMat = new THREE.MeshStandardMaterial({
    map: getLeafTexture('oak'),
    color: '#b8b27c',
    alphaTest: 0.40,
    side: THREE.DoubleSide,
    roughness: 0.90,
  });
  for (const m of [pineBarkMat, oakBarkMat, pineFolMat, oakFolMat]) m.userData = { shared: true };

  const pineMidTrunk = makeTaperedTrunkLod1(0.11, 0.04, 0.82);
  const oakMidTrunk = makeTaperedTrunkLod1(0.16, 0.05, 0.62);
  const pineACrown1 = makeCrownLod1([
    [0.74, 1.75, 1.75, -Math.PI / 2 + 0.16, 0.2],
    [0.88, 1.48, 1.48, -Math.PI / 2 - 0.14, 1.2],
    [0.80, 1.65, 0.42, 0.0, 0.3],
    [0.80, 1.65, 0.42, 0.0, 1.87],
  ]);
  const pineBCrown1 = makeCrownLod1([
    [0.62, 1.55, 1.55, -Math.PI / 2 + 0.18, 0.4],
    [0.82, 1.42, 1.42, -Math.PI / 2 - 0.14, 1.6],
    [0.74, 1.50, 0.52, 0.0, 0.1],
    [0.74, 1.50, 0.52, 0.0, 1.67],
  ]);
  const oakCrown1 = makeCrownLod1([
    [0.54, 1.68, 1.68, -Math.PI / 2 + 0.22, 0.3],
    [0.76, 1.52, 1.52, -Math.PI / 2 - 0.18, 1.4],
    [0.64, 1.68, 0.62, 0.0, 0.2],
    [0.64, 1.68, 0.62, 0.0, 1.77],
  ]);
  const shrubCrown1 = makeCrownLod1([
    [0.48, 1.68, 1.68, -Math.PI / 2 + 0.24, 0.5],
    [0.68, 1.42, 1.42, -Math.PI / 2 - 0.20, 1.7],
    [0.54, 1.70, 0.66, 0.0, 0.4],
    [0.54, 1.70, 0.66, 0.0, 1.97],
  ]);

  const pineFarCrown = makeCrownLod2(0.45, 0.99, 1.68);
  const oakFarCrown = makeCrownLod2(0.28, 0.96, 1.72);
  const shrubFarCrown = makeCrownLod2(0.20, 0.94, 1.65);

  cached = {
    pineA: { ...buildOne(PINE_A_SPEC), trunkMat: pineBarkMat, crownMat: pineFolMat, midTrunkGeo: pineMidTrunk, midCrownGeo: pineACrown1, farCrownGeo: pineFarCrown },
    pineB: { ...buildOne(PINE_B_SPEC), trunkMat: pineBarkMat, crownMat: pineFolMat, midTrunkGeo: pineMidTrunk, midCrownGeo: pineBCrown1, farCrownGeo: pineFarCrown },
    oak: { ...buildOne(OAK_SPEC), trunkMat: oakBarkMat, crownMat: oakFolMat, midTrunkGeo: oakMidTrunk, midCrownGeo: oakCrown1, farCrownGeo: oakFarCrown },
    shrub: { ...buildOne(SHRUB_SPEC), trunkMat: oakBarkMat, crownMat: oakFolMat, midTrunkGeo: oakMidTrunk, midCrownGeo: shrubCrown1, farCrownGeo: shrubFarCrown },
  };
  // nouveaux arbres du pack de végétation V2 : remplacent en place les arbres procéduraux dès leur chargement
  const c = cached;
  if (readLoadOptions().arbres) import('./foliageTreeUpgrade.js').then(m => m.upgradeTreeSets({ pineA: c.pineA, pineB: c.pineB, oak: c.oak, shrub: c.shrub })).catch(() => {});
  return cached;
}

const _frustum = new THREE.Frustum();
const _projMat = new THREE.Matrix4();
const _sphere = new THREE.Sphere();
const _dummy = new THREE.Object3D();
const _initCol = new THREE.Color('#ffffff');

/**
 * Spatial cell 3-tier LOD controller (`isLOD` on Object3D, executed inside WebGLRenderer.projectObject
 * before both main render and shadowMap.render). Keeps trunks shadow-free, shadows near-only,
 * and avoids shader recompiles by keeping instanceColor consistent across all crown tiers.
 */
export function createTreeLodCluster(parentGroup, {
  name = 'TreeLodCluster',
  cellSize = 220,
  shadowDist = 135,
  lod1Dist = 260,
  lod2Dist = 900,
  cullDist = 1600,
  hysteresis = 25,
  species = [], // [{ proto, list, radScale, warmBias }]
}) {
  const lodObj = new THREE.Object3D();
  lodObj.name = name;
  lodObj.isLOD = true;
  lodObj.autoUpdate = true;
  parentGroup.add(lodObj);

  const buckets = [];
  for (const sp of species) {
    const list = sp.list || [];
    if (!list.length) continue;
    const { proto, radScale = 1, warmBias = 0 } = sp;

    const colors = new Float32Array(list.length * 3);
    const c = new THREE.Color();
    for (let i = 0; i < list.length; i++) {
      const t = list[i].tone ?? 0.5;
      c.setRGB(
        0.82 + t * 0.24 + warmBias * 0.06,
        0.85 + t * 0.19,
        0.76 + t * 0.16 - warmBias * 0.05
      );
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const cellMap = new Map();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const gx = Math.floor(p.x / cellSize);
      const gz = Math.floor(p.z / cellSize);
      const key = `${gx},${gz}`;
      let cell = cellMap.get(key);
      if (!cell) { cell = { indices: [], tier: 'init' }; cellMap.set(key, cell); }
      cell.indices.push(i);
    }

    const cells = [];
    for (const cell of cellMap.values()) {
      const n = cell.indices.length;
      const cellCols = new Float32Array(n * 3);
      for (let j = 0; j < n; j++) {
        const idx = cell.indices[j];
        cellCols[j * 3] = colors[idx * 3];
        cellCols[j * 3 + 1] = colors[idx * 3 + 1];
        cellCols[j * 3 + 2] = colors[idx * 3 + 2];
      }
      cells.push({
        indices: cell.indices,
        matrices: new Float32Array(n * 16),
        colors: cellCols,
        cx: 0, cy: 0, cz: 0, r: 50,
        tier: 'init',
        inFrustum: false,
      });
    }

    const nTotal = list.length;
    const makeIM = (geo, mat, castShadow, withColor) => {
      ensureWhiteColor(geo, geo.attributes.position.count <= 16 && geo.boundingBox === null || (geo.computeBoundingBox(), geo.boundingBox.max.x < 0.4) ? [0.5, 0.36, 0.27] : null); // matériaux d'arbres Beau-Rivage = couleurs de sommets : tous les LOD doivent en avoir
      const im = new THREE.InstancedMesh(geo, mat, nTotal);
      im.castShadow = castShadow;
      im.receiveShadow = castShadow || geo !== proto.farCrownGeo;
      im.frustumCulled = false;
      im.raycast = () => {};
      if (withColor) im.setColorAt(0, _initCol);
      im.count = 0;
      im.visible = false;
      lodObj.add(im);
      return im;
    };

    buckets.push({
      proto, list, radScale, cells,
      matricesAll: new Float32Array(nTotal * 16),
      colorsAll: colors,
      t0: makeIM(proto.trunkGeo, proto.trunkMat, false, false),
      c0Sh: makeIM(proto.crownGeo, proto.crownMat, true, true),
      c0: makeIM(proto.crownGeo, proto.crownMat, false, true),
      t1: makeIM(proto.midTrunkGeo, proto.trunkMat, false, false),
      c1: makeIM(proto.midCrownGeo, proto.crownMat, false, true),
      c2: makeIM(proto.farCrownGeo, proto.crownMat, false, true),
    });
  }

  let layoutReady = false;
  let forceRebuild = true;
  let lastCamX = 1e9, lastCamY = 1e9, lastCamZ = 1e9;
  let lastFwdX = 0, lastFwdY = 0, lastFwdZ = 0;

  const sync = evalY => {
    for (const b of buckets) {
      for (let i = 0; i < b.list.length; i++) {
        const p = b.list[i];
        const baseY = evalY(p) - 0.35;
        _dummy.position.set(p.x, baseY, p.z);
        _dummy.rotation.set(p.tiltX || 0, p.yaw || 0, p.tiltZ || 0);
        const sxz = Math.max(1.2, (p.r || 2.5) * b.radScale);
        _dummy.scale.set(sxz, p.h || 10, sxz);
        _dummy.updateMatrix();
        b.matricesAll.set(_dummy.matrix.elements, i * 16);
      }

      for (const cell of b.cells) {
        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        for (let j = 0; j < cell.indices.length; j++) {
          const idx = cell.indices[j];
          const p = b.list[idx];
          cell.matrices.set(b.matricesAll.subarray(idx * 16, idx * 16 + 16), j * 16);
          const y = b.matricesAll[idx * 16 + 13];
          const r = Math.max(1.2, (p.r || 2.5) * b.radScale);
          const h = p.h || 10;
          if (p.x - r < minX) minX = p.x - r;
          if (p.x + r > maxX) maxX = p.x + r;
          if (y < minY) minY = y;
          if (y + h > maxY) maxY = y + h;
          if (p.z - r < minZ) minZ = p.z - r;
          if (p.z + r > maxZ) maxZ = p.z + r;
        }
        cell.cx = (minX + maxX) * 0.5;
        cell.cy = (minY + maxY) * 0.5;
        cell.cz = (minZ + maxZ) * 0.5;
        cell.r = Math.max(12, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5);
        cell.tier = 'init';
      }

      // Populate c1 initially so Box3.setFromObject (ports.js:1322) resolves exact port center immediately
      b.c1.instanceMatrix.array.set(b.matricesAll);
      b.c1.instanceMatrix.needsUpdate = true;
      if (b.c1.instanceColor) {
        b.c1.instanceColor.array.set(b.colorsAll);
        b.c1.instanceColor.needsUpdate = true;
      }
      b.c1.count = b.list.length;
      b.c1.visible = b.list.length > 0;
      b.c1.computeBoundingBox();
      b.c1.computeBoundingSphere();

      for (const m of [b.t0, b.c0Sh, b.c0, b.t1, b.c2]) {
        m.count = 0;
        m.visible = false;
      }
    }
    layoutReady = true;
    forceRebuild = true;
  };

  const _camPos = new THREE.Vector3();
  const _fwd = new THREE.Vector3();

  lodObj.update = camera => {
    if (!layoutReady || !buckets.length || !camera || camera.isOrthographicCamera) return;
    _camPos.setFromMatrixPosition(camera.matrixWorld);
    _fwd.set(0, 0, -1).transformDirection(camera.matrixWorld);

    const moved = Math.hypot(_camPos.x - lastCamX, _camPos.y - lastCamY, _camPos.z - lastCamZ);
    const turned = Math.hypot(_fwd.x - lastFwdX, _fwd.y - lastFwdY, _fwd.z - lastFwdZ);
    if (!forceRebuild && moved < 6 && turned < 0.025) return;

    lastCamX = _camPos.x; lastCamY = _camPos.y; lastCamZ = _camPos.z;
    lastFwdX = _fwd.x; lastFwdY = _fwd.y; lastFwdZ = _fwd.z;
    _projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projMat);

    for (const b of buckets) {
      let dirty = forceRebuild;
      for (const cell of b.cells) {
        const dx = cell.cx - _camPos.x;
        const dy = cell.cy - _camPos.y;
        const dz = cell.cz - _camPos.z;
        const dist = Math.max(0, Math.hypot(dx, dy, dz) - cell.r * 0.65);

        let nextTier;
        const cur = cell.tier;
        if (cur === '0s') nextTier = dist <= shadowDist + hysteresis ? '0s' : (dist <= lod1Dist ? '0' : dist <= lod2Dist ? '1' : dist <= cullDist ? '2' : 'off');
        else if (cur === '0') nextTier = dist <= shadowDist ? '0s' : (dist <= lod1Dist + hysteresis ? '0' : dist <= lod2Dist ? '1' : dist <= cullDist ? '2' : 'off');
        else if (cur === '1') nextTier = dist <= lod1Dist ? (dist <= shadowDist ? '0s' : '0') : (dist <= lod2Dist + hysteresis ? '1' : dist <= cullDist ? '2' : 'off');
        else if (cur === '2') nextTier = dist <= lod2Dist ? (dist <= lod1Dist ? (dist <= shadowDist ? '0s' : '0') : '1') : (dist <= cullDist + hysteresis ? '2' : 'off');
        else nextTier = dist <= shadowDist ? '0s' : dist <= lod1Dist ? '0' : dist <= lod2Dist ? '1' : dist <= cullDist ? '2' : 'off';

        let vis = false;
        if (nextTier !== 'off') {
          _sphere.center.set(cell.cx, cell.cy, cell.cz);
          _sphere.radius = cell.r;
          vis = _frustum.intersectsSphere(_sphere);
        }
        if (nextTier !== cur || vis !== cell.inFrustum) {
          cell.tier = nextTier;
          cell.inFrustum = vis;
          dirty = true;
        }
      }

      if (!dirty) continue;

      let nT0 = 0, nC0Sh = 0, nC0 = 0, nT1 = 0, nC2 = 0;
      const t0Arr = b.t0.instanceMatrix.array;
      const c0ShArr = b.c0Sh.instanceMatrix.array, c0ShCol = b.c0Sh.instanceColor.array;
      const c0Arr = b.c0.instanceMatrix.array, c0Col = b.c0.instanceColor.array;
      const t1Arr = b.t1.instanceMatrix.array;
      const c1Arr = b.c1.instanceMatrix.array, c1Col = b.c1.instanceColor.array;
      const c2Arr = b.c2.instanceMatrix.array, c2Col = b.c2.instanceColor.array;

      for (const cell of b.cells) {
        if (!cell.inFrustum || cell.tier === 'off') continue;
        const cnt = cell.indices.length;
        if (cell.tier === '0s') {
          t0Arr.set(cell.matrices, nT0 * 16);
          nT0 += cnt;
          c0ShArr.set(cell.matrices, nC0Sh * 16);
          c0ShCol.set(cell.colors, nC0Sh * 3);
          nC0Sh += cnt;
        } else if (cell.tier === '0') {
          t0Arr.set(cell.matrices, nT0 * 16);
          nT0 += cnt;
          c0Arr.set(cell.matrices, nC0 * 16);
          c0Col.set(cell.colors, nC0 * 3);
          nC0 += cnt;
        } else if (cell.tier === '1') {
          t1Arr.set(cell.matrices, nT1 * 16);
          c1Arr.set(cell.matrices, nT1 * 16);
          c1Col.set(cell.colors, nT1 * 3);
          nT1 += cnt;
        } else if (cell.tier === '2') {
          c2Arr.set(cell.matrices, nC2 * 16);
          c2Col.set(cell.colors, nC2 * 3);
          nC2 += cnt;
        }
      }

      b.t0.count = nT0; b.t0.visible = nT0 > 0; if (nT0) b.t0.instanceMatrix.needsUpdate = true;
      b.c0Sh.count = nC0Sh; b.c0Sh.visible = nC0Sh > 0; if (nC0Sh) { b.c0Sh.instanceMatrix.needsUpdate = true; b.c0Sh.instanceColor.needsUpdate = true; }
      b.c0.count = nC0; b.c0.visible = nC0 > 0; if (nC0) { b.c0.instanceMatrix.needsUpdate = true; b.c0.instanceColor.needsUpdate = true; }
      b.t1.count = nT1; b.t1.visible = nT1 > 0; if (nT1) b.t1.instanceMatrix.needsUpdate = true;
      b.c1.count = nT1; b.c1.visible = nT1 > 0; if (nT1) { b.c1.instanceMatrix.needsUpdate = true; b.c1.instanceColor.needsUpdate = true; }
      b.c2.count = nC2; b.c2.visible = nC2 > 0; if (nC2) { b.c2.instanceMatrix.needsUpdate = true; b.c2.instanceColor.needsUpdate = true; }
    }
    forceRebuild = false;
  };

  const dispose = () => {
    for (const b of buckets) {
      for (const m of [b.t0, b.c0Sh, b.c0, b.t1, b.c1, b.c2]) m.dispose();
    }
    lodObj.removeFromParent();
  };

  return { lodObj, sync, dispose };
}
