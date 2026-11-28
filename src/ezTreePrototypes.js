// Prototypes d'arbres landais 3D générés par @dgreenheck/ez-tree (normalisés hauteur = 1, rayon couronne ≈ 1)
// pour instanciation ultra-rapide (InstancedMesh) sur les positions réelles LiDAR HD de la Plage de Caton.
import * as THREE from 'three';
import { Tree } from 'ez-tree-core';
import { getBarkTexture, getLeafTexture } from './ezTreeTextures.js';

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

// 1) Pin maritime parasol des Landes (tronc nu élancé + houppier en parapluie dense au sommet)
const PINE_A_SPEC = {
  seed: 44166,
  type: 'deciduous',
  bark: { type: 'pine', tint: 0xd8c3b2, flatShading: false, textured: true, textureScale: { x: 1, y: 2 } },
  branch: {
    levels: 2,
    angle: { 1: 68, 2: 48, 3: 45 },
    children: { 0: 7, 1: 3, 2: 0 },
    force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.015 },
    gnarliness: { 0: 0.04, 1: 0.07, 2: 0.06, 3: 0 },
    length: { 0: 36, 1: 12, 2: 6.5, 3: 1 },
    radius: { 0: 1.05, 1: 0.55, 2: 0.55, 3: 0.5 },
    sections: { 0: 7, 1: 4, 2: 3, 3: 2 },
    segments: { 0: 6, 1: 5, 2: 4, 3: 3 },
    start: { 1: 0.64, 2: 0.35, 3: 0.3 },
    taper: { 0: 0.52, 1: 0.68, 2: 0.72, 3: 0.7 },
    twist: { 0: 0.04, 1: 0.05, 2: 0, 3: 0 },
  },
  leaves: { type: 'pine', billboard: 'double', angle: 28, count: 9, start: 0.15, size: 7.5, sizeVariance: 0.35, tint: 0x99b88a, alphaTest: 0.36 },
  trellis: { enabled: false },
};

// 2) Pin maritime élancé (deux étages de branches plus bas)
const PINE_B_SPEC = {
  ...PINE_A_SPEC,
  seed: 71903,
  branch: {
    ...PINE_A_SPEC.branch,
    angle: { 1: 78, 2: 52, 3: 45 },
    children: { 0: 9, 1: 2, 2: 0 },
    length: { 0: 38, 1: 10.5, 2: 5.5, 3: 1 },
    start: { 1: 0.48, 2: 0.30, 3: 0.3 },
  },
  leaves: { ...PINE_A_SPEC.leaves, count: 8, size: 6.8 },
};

// 3) Chêne des Landes (tronc ramifié bas, branches noueuses, feuillage vert-olive & roux)
const OAK_SPEC = {
  seed: 35729,
  type: 'deciduous',
  bark: { type: 'oak', tint: 0xcbc2b4, flatShading: false, textured: true, textureScale: { x: 1, y: 3 } },
  branch: {
    levels: 2,
    angle: { 1: 54, 2: 56, 3: 35 },
    children: { 0: 6, 1: 4, 2: 0 },
    force: { direction: { x: 0, y: 1, z: 0 }, strength: -0.008 },
    gnarliness: { 0: 0.06, 1: 0.14, 2: 0.16, 3: 0 },
    length: { 0: 26, 1: 12.5, 2: 8.5, 3: 1 },
    radius: { 0: 1.45, 1: 0.72, 2: 0.62, 3: 0.5 },
    sections: { 0: 6, 1: 4, 2: 3, 3: 2 },
    segments: { 0: 6, 1: 5, 2: 4, 3: 3 },
    start: { 1: 0.36, 2: 0.18, 3: 0.2 },
    taper: { 0: 0.62, 1: 0.58, 2: 0.65, 3: 0.7 },
    twist: { 0: -0.14, 1: 0.25, 2: 0, 3: 0 },
  },
  leaves: { type: 'oak', billboard: 'double', angle: 40, count: 10, start: 0.12, size: 7.4, sizeVariance: 0.45, tint: 0xc2b886, alphaTest: 0.42 },
  trellis: { enabled: false },
};

// 4) Arbuste / jeune chêne côtier (< 7 m)
const SHRUB_SPEC = {
  ...OAK_SPEC,
  seed: 19042,
  branch: {
    ...OAK_SPEC.branch,
    children: { 0: 5, 1: 3, 2: 0 },
    length: { 0: 14, 1: 9.5, 2: 6.0, 3: 1 },
    start: { 1: 0.22, 2: 0.12, 3: 0.2 },
  },
  leaves: { ...OAK_SPEC.leaves, count: 9, size: 6.2 },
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

  cached = {
    pineA: { ...buildOne(PINE_A_SPEC), trunkMat: pineBarkMat, crownMat: pineFolMat },
    pineB: { ...buildOne(PINE_B_SPEC), trunkMat: pineBarkMat, crownMat: pineFolMat },
    oak: { ...buildOne(OAK_SPEC), trunkMat: oakBarkMat, crownMat: oakFolMat },
    shrub: { ...buildOne(SHRUB_SPEC), trunkMat: oakBarkMat, crownMat: oakFolMat },
  };
  return cached;
}
