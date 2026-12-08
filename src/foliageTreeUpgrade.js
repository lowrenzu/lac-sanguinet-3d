// Arbres réalistes et végétation lacustre du pack V2 (/props_v2/sanguinet_foliage_v2.glb) :
// pins sylvestres, chêne, quenouilles (Cattail_A), laîches dorées (DeadGrass_A), fougères (Fern_A),
// herbes denses (Grass_Lush_*), graminées/carex (DuneGrass_A) et rochers de berge.
// Ce module REMPLACE EN PLACE la géométrie et les textures des anciens arbres/roseaux/fougères procéduraux :
// toutes les scènes qui les instancient (maquettes, ports, forêt de Sanguinet, musée, décor du lac)
// passent aux nouveaux modèles sans changer leur code de placement (positions LiDAR / OSM conservées).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadPack, FOLIAGE_PACK_URL } from './retroWorldPropsV2.js';

let dataPromise = null;
let lakeshorePromise = null;

function collectLod(root, lodName) {
  const node = root.getObjectByName(lodName);
  if (!node) return null;
  node.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const out = [];
  node.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.index) { const idx = []; for (let i = 0; i < g.attributes.position.count; i++) idx.push(i); g.setIndex(idx); }
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    out.push({ geo: g, mat, leaf: mat?.alphaTest > 0 || /branch|leaf|needle/i.test(mat?.name || '') });
  });
  return out;
}

const merge = list => {
  const geos = list.map(p => p.geo);
  if (!geos.length) return null;
  return geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
};

// garde une carte de feuillage sur `every` (cartes = 2 triangles) : version allégée pour la mi-distance
function thinCards(geo, every) {
  const idx = geo.index.array;
  const keep = [];
  for (let t = 0; t < idx.length / 3; t++) {
    if (Math.floor(t / 2) % every !== 0) continue;
    keep.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
  }
  const g = geo.clone();
  g.setIndex(keep);
  return g;
}

function normalizeSet(geos) {
  const bb = new THREE.Box3();
  for (const g of geos) { if (!g) continue; g.computeBoundingBox(); bb.union(g.boundingBox); }
  const h = Math.max(0.01, bb.max.y - bb.min.y);
  const r = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z), 0.01);
  return g => {
    if (!g) return g;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) / r, (p.getY(i) - bb.min.y) / h, p.getZ(i) / r);
    p.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  };
}

// normales « houppier » : orientées depuis le centre de la couronne (+ un peu vers le haut),
// technique classique pour que les cartes d'aiguilles s'éclairent comme un volume et non en facettes sombres
function sphericalNormals(g) {
  if (!g) return g;
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const cy = bb.min.y + (bb.max.y - bb.min.y) * 0.45;
  const p = g.attributes.position, n = g.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), (p.getY(i) - cy) * 1.4 + 0.35, p.getZ(i)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
  return g;
}

function buildSpecies(root, lod0, lodMid, midThin = 0) {
  const a = collectLod(root, lod0);
  if (!a) return null;
  const barkNear = merge(a.filter(p => !p.leaf));
  const leafNear = merge(a.filter(p => p.leaf));
  let leafMid = null;
  if (lodMid) { const b = collectLod(root, lodMid); if (b) leafMid = merge(b.filter(p => p.leaf)); }
  if (!leafMid && midThin) leafMid = thinCards(leafNear, midThin);
  const norm = normalizeSet([barkNear, leafNear]);
  return {
    trunkGeo: norm(barkNear), crownGeo: sphericalNormals(norm(leafNear)), midCrownGeo: leafMid ? sphericalNormals(norm(leafMid)) : null,
    barkMat: a.find(p => !p.leaf && /bark_02|oaktree_bark/i.test(p.mat?.name || ''))?.mat || a.find(p => !p.leaf)?.mat,
    leafMat: a.find(p => p.leaf)?.mat,
  };
}

// touffe / plante du pack normalisée ou à l'échelle réelle, avec normales douces vers le haut si foliage
function buildTuft(root, lodName, { normalize = true, radiusScale = 0.62, uprightNormals = true } = {}) {
  const a = collectLod(root, lodName);
  if (!a?.length) return null;
  const geo = merge(a);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (normalize) {
    const h = Math.max(0.01, bb.max.y - bb.min.y);
    const r = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z), 0.01);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) / r * radiusScale, (p.getY(i) - bb.min.y) / h, p.getZ(i) / r * radiusScale);
    p.needsUpdate = true;
  } else {
    const cx = 0.5 * (bb.min.x + bb.max.x);
    const cz = 0.5 * (bb.min.z + bb.max.z);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) - cx, p.getY(i) - bb.min.y, p.getZ(i) - cz);
    p.needsUpdate = true;
  }
  if (uprightNormals) {
    // normales vers le haut : éclairage doux et homogène des brins (sinon touffes noires à contre-jour)
    const nrm = geo.attributes.normal;
    for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
    nrm.needsUpdate = true;
  }
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  return { geo, mat: a[0].mat };
}

function makeTunedMaterial(srcMat, { leaf = true, doubleSided = true, tint = [1.4, 1.45, 1.35] } = {}) {
  if (!srcMat) return null;
  const m = srcMat.clone();
  if (Array.isArray(tint)) m.color?.setRGB?.(tint[0], tint[1], tint[2]);
  else if (tint) m.color?.set?.(tint);
  if (leaf) {
    m.alphaTest = Math.max(0.42, srcMat.alphaTest || 0.45);
    m.transparent = false;
    m.depthWrite = true;
    m.side = THREE.DoubleSide;
    m.roughness = Math.max(0.78, m.roughness ?? 0.85);
  } else {
    m.transparent = false;
    m.alphaTest = 0;
    m.side = doubleSided ? THREE.DoubleSide : THREE.FrontSide;
    m.roughness = Math.max(0.82, m.roughness ?? 0.88);
  }
  m.metalness = 0;
  m.needsUpdate = true;
  return m;
}

// ── Arbres de Beau-Rivage = référence de toute l'app ───────────────────────────────────────────────────────
// Le port de Beau-Rivage (public_v2/models/port_beaurivage_veg.glb) a les arbres validés : pins, chêne, charme,
// peuplier… avec écorce et feuillage texturés et teintes d'automne en couleurs de sommets. Toutes les scènes qui
// passent par getPackTrees()/upgradeTreeSets() reçoivent désormais ces mêmes modèles (positions inchangées).
const BEAURIVAGE_TREES_URL = '/models/port_beaurivage_veg.glb';
// espèce de l'app -> arbre de Beau-Rivage
const BEAURIVAGE_SPECIES = {
  pine: 'Pine_(autumn)',
  pineTall: 'Tall_black_pine_(autumn)',
  oak: 'Oak_(autumn)001',
};

// normalisation hauteur = 1, rayon horizontal ≈ 1 (comme le pack) ; les normales du modèle sont conservées
function normalizeKeepNormals(geos) {
  const bb = new THREE.Box3();
  for (const g of geos) { if (!g) continue; g.computeBoundingBox(); bb.union(g.boundingBox); }
  const h = Math.max(0.01, bb.max.y - bb.min.y);
  const r = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z), 0.01);
  for (const g of geos) {
    if (!g) continue;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) / r, (p.getY(i) - bb.min.y) / h, p.getZ(i) / r);
    p.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
}

// houppier mi-distance plus dense : le modèle + une copie tournée et élargie (les cartes d'aiguilles sont clairsemées, de loin on ne voyait que des troncs)
function denseCrown(geo) {
  const b = geo.clone();
  b.rotateY(0.65);
  b.scale(1.22, 1.0, 1.22);
  const m = mergeGeometries([geo.clone(), b], false);
  m.computeBoundingBox(); m.computeBoundingSphere();
  return m;
}

// Houppier de mi-distance allégé : ne garde que ~40 % des cartes de feuillage (paires de triangles), élargies pour
// conserver la densité visuelle. Le rang « mi-distance » dessinait jusqu'ici le houppier COMPLET (3 000 à 4 800 triangles)
// pour plus de 1 000 arbres : ~9 M de triangles par image sur Caton.
function lightenCrown(geo, keepNum = 2, keepDen = 5, widen = 1.2) {
  const g = geo.clone();
  const idx = g.index;
  if (!idx || idx.count < 60) return g;
  const src = idx.array, out = [];
  for (let q = 0, i = 0; i + 5 < idx.count; i += 6, q++) {
    if ((q * 7 + 3) % keepDen < keepNum) for (let k = 0; k < 6; k++) out.push(src[i + k]);
  }
  if (out.length < 12) return g;
  g.setIndex(new THREE.BufferAttribute(idx.count > 65535 || src.BYTES_PER_ELEMENT === 4 ? new Uint32Array(out) : new Uint16Array(out), 1));
  g.scale(widen, 1.0, widen);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

function beaurivageSpecies(root, meshName) {
  const bark = root.getObjectByName(meshName);
  const leaf = root.getObjectByName(`${meshName}_1`);
  if (!bark?.isMesh || !leaf?.isMesh) return null;
  const trunkGeo = bark.geometry.clone();
  let crownGeo = leaf.geometry.clone();
  crownGeo = denseCrown(crownGeo); // pins : houppier plus fourni (cartes d'aiguilles doublées), chênes inchangés
  normalizeKeepNormals([trunkGeo, crownGeo]);
  const barkMat = bark.material.clone(); barkMat.userData.beaurivageTree = true;
  const leafMat = leaf.material.clone(); leafMat.userData.beaurivageTree = true;
  return { trunkGeo, crownGeo, midCrownGeo: lightenCrown(crownGeo), barkMat, leafMat }; // mi-distance : houppier complet (les cartes de pin sont déjà clairsemées, les alléger ne laisse que des troncs nus)
}

/** Données des arbres (chargées une seule fois) : arbres de Beau-Rivage ; pack V2 en secours et pour les herbes. */
export function getPackTrees() {
  if (!dataPromise) {
    const bv = loadPack(BEAURIVAGE_TREES_URL).catch(err => { console.warn('[arbres] Beau-Rivage indisponible, pack V2 conservé', err); return null; });
    dataPromise = Promise.all([loadPack(FOLIAGE_PACK_URL), bv]).then(([root, bvRoot]) => {
      root.updateMatrixWorld(true);
      const data = {
        pine: buildSpecies(root, 'F_LOD0', 'F_LOD2'),   // pin sylvestre « 6 » (léger : ~1 100 tris)
        pineTall: buildSpecies(root, 'B_LOD1', 'B_LOD2'), // pin sylvestre « 2 » (houppier haut, plus fourni)
        oak: buildSpecies(root, 'OakTreeB_LOD0', null, 3),
        grassA: buildTuft(root, 'A_LOD0'),
        grassC: buildTuft(root, 'C_LOD0'),
      };
      if (bvRoot) {
        for (const [key, name] of Object.entries(BEAURIVAGE_SPECIES)) {
          const sp = beaurivageSpecies(bvRoot, name);
          if (sp) data[key] = sp;
        }
      }
      return data;
    });
  }
  return dataPromise;
}

/** Nouveaux décors lacustres & landais (quenouilles, laîches, fougères, herbes denses, carex/blé, rochers). */
/** Remplit un groupe avec un arbre de Beau-Rivage (tronc + houppier), échelle (r, h, r). */
export function fillBeaurivageTree(group, species, h, r) {
  return getPackTrees().then(pack => {
    const sp = pack?.[species] || pack?.pine;
    if (!sp?.trunkGeo || !sp?.crownGeo) return false;
    const trunk = new THREE.Mesh(sp.trunkGeo, sp.barkMat);
    const crown = new THREE.Mesh(sp.crownGeo, sp.leafMat);
    for (const m of [trunk, crown]) {
      m.scale.set(r, h, r);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
    return true;
  }).catch(() => false);
}

export function getPackLakeshoreAssets() {
  if (!lakeshorePromise) {
    lakeshorePromise = loadPack(FOLIAGE_PACK_URL).then(root => {
      root.updateMatrixWorld(true);
      const wrap = (nodeName, opts, matOpts) => {
        const res = buildTuft(root, nodeName, opts);
        if (!res) return null;
        return { geo: res.geo, mat: makeTunedMaterial(res.mat, matOpts), rawMat: res.mat };
      };
      return {
        cattailTuft: wrap('Cattail_A', { normalize: true, radiusScale: 0.62, uprightNormals: true }, { leaf: true, tint: [1.55, 1.65, 1.45] }),
        deadGrassTuft: wrap('DeadGrass_A', { normalize: true, radiusScale: 0.62, uprightNormals: true }, { leaf: true, tint: [1.45, 1.38, 1.15] }),
        grassLushTuft: wrap('Grass_Lush_Dense', { normalize: true, radiusScale: 0.62, uprightNormals: true }, { leaf: true, tint: [1.35, 1.45, 1.25] }),
        cattail: wrap('Cattail_A', { normalize: false, uprightNormals: true }, { leaf: true, tint: [1.55, 1.65, 1.45] }),
        deadGrass: wrap('DeadGrass_A', { normalize: false, uprightNormals: true }, { leaf: true, tint: [1.45, 1.38, 1.15] }),
        fern: wrap('Fern_A', { normalize: false, uprightNormals: true }, { leaf: true, tint: [1.50, 1.62, 1.38] }),
        grassLushSmall: wrap('Grass_Lush_Small', { normalize: false, uprightNormals: true }, { leaf: true, tint: [1.35, 1.45, 1.25] }),
        grassLushDense: wrap('Grass_Lush_Dense', { normalize: false, uprightNormals: true }, { leaf: true, tint: [1.35, 1.45, 1.25] }),
        duneGrass: wrap('DuneGrass_A', { normalize: false, uprightNormals: false }, { leaf: false, doubleSided: true, tint: [1.05, 1.02, 0.94] }),
        shoreRockA: wrap('ShoreRock_A', { normalize: false, uprightNormals: false }, { leaf: false, doubleSided: false, tint: [1.05, 1.04, 1.02] }),
        shoreRockB: wrap('ShoreRock_B', { normalize: false, uprightNormals: false }, { leaf: false, doubleSided: false, tint: [1.05, 1.04, 1.02] }),
      };
    });
  }
  return lakeshorePromise;
}

function copyGeometryInto(dst, src, scaleXZ = 1, scaleY = 1) {
  if (!dst || !src || dst === src) return;
  if (scaleXZ !== 1 || scaleY !== 1) { src = src.clone(); src.scale(scaleXZ, scaleY, scaleXZ); }
  for (const k of Object.keys(dst.attributes)) dst.deleteAttribute(k);
  for (const k of ['position', 'normal', 'uv', 'color']) {
    const a = src.attributes[k];
    if (a) dst.setAttribute(k, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
  }
  dst.setIndex(src.index ? new THREE.BufferAttribute(src.index.array, src.index.itemSize, src.index.normalized) : null);
  dst.clearGroups();
  dst.setDrawRange(0, Infinity);
  dst.morphAttributes = {};
  dst.computeBoundingBox();
  dst.computeBoundingSphere();
}

const tuned = new WeakSet();
function copyMaterialInto(dst, src, { leaf, tint }) {
  if (!dst || !src) return;
  const maps = Array.isArray(dst) ? dst : [dst];
  for (const m of maps) {
    if (!m || tuned.has(m)) continue;
    tuned.add(m);
    if (src.userData?.beaurivageTree) {
      // arbre de Beau-Rivage : texture + couleurs de sommets d'automne, sans la teinte « pack sombre »
      m.vertexColors = true;
      m.map = src.map || m.map;
      m.normalMap = src.normalMap || null;
      m.color?.setRGB?.(1, 1, 1);
      if (leaf) { m.alphaTest = src.alphaTest || 0.45; m.transparent = false; m.side = THREE.DoubleSide; m.roughness = 0.85; }
      else m.roughness = 0.92;
      m.needsUpdate = true;
      continue;
    }
    m.vertexColors = false;
    m.map = src.map || m.map;
    if (src.normalMap) { m.normalMap = src.normalMap; m.normalScale?.set?.(0.8, 0.8); }
    // les textures du pack sont très sombres (prévues pour un éclairage fort) : teinte linéaire > 1 pour les ramener à un vert naturel
    if (Array.isArray(tint)) m.color?.setRGB?.(tint[0], tint[1], tint[2]); else m.color?.set?.(tint);
    if (leaf) { m.alphaTest = Math.max(0.42, src.alphaTest || 0.5); m.transparent = false; m.side = THREE.DoubleSide; m.roughness = 0.82; }
    else m.roughness = 0.92;
    m.needsUpdate = true;
  }
}

const SPECIES_FOR = { pine: 'pine', pineA: 'pine', pineB: 'pineTall', umb: 'pineTall', oak: 'oak', shrub: 'oak' };

/**
 * Remplace en place les arbres procéduraux par ceux du pack.
 * @param {Record<string, {trunkGeo?, crownGeo?, midCrownGeo?, trunkMat?, crownMat?}>} sets
 *   clés : pine / pineA / pineB / umb / oak / shrub (voir SPECIES_FOR)
 */
export function upgradeTreeSets(sets) {
  return getPackTrees().then(data => {
    for (const [key, set] of Object.entries(sets)) {
      const sp = data[SPECIES_FOR[key] || key];
      if (!sp || !set) continue;
      const sxz = set.scaleXZ || 1, sy = set.scaleY || 1;
      copyGeometryInto(set.trunkGeo, sp.trunkGeo, sxz, sy);
      copyGeometryInto(set.crownGeo, key === 'shrub' ? thinCards(sp.crownGeo, 2) : sp.crownGeo, sxz, sy);
      if (set.midCrownGeo && sp.midCrownGeo) copyGeometryInto(set.midCrownGeo, sp.midCrownGeo, sxz, sy);
      const isOak = SPECIES_FOR[key] === 'oak';
      copyMaterialInto(set.trunkMat, sp.barkMat, { leaf: false, tint: isOak ? [2.6, 2.4, 2.1] : [1.75, 1.50, 1.25] });
      copyMaterialInto(set.crownMat, sp.leafMat, { leaf: true, tint: isOak ? [5.2, 6.2, 4.2] : [3.6, 4.6, 3.0] });
    }
    return true;
  }).catch(err => { console.warn('[arbres] pack de végétation indisponible, arbres procéduraux conservés', err); return false; });
}

/**
 * Roselières et touffes d'herbe : remplace les anciennes cartes peintes (vues comme des carrés d'en haut)
 * par les vraies quenouilles (Cattail_A) et herbes denses du pack V2.
 * @param {{ geo: THREE.BufferGeometry, grassGeo?: THREE.BufferGeometry, reedMats?: THREE.Material[], grassMats?: THREE.Material[], tall?: boolean }} opts
 */
export function upgradeReedSets({ geo, grassGeo = null, reedMats = [], grassMats = [], tall = true }) {
  return Promise.all([getPackTrees(), getPackLakeshoreAssets()]).then(([data, lake]) => {
    const reed = (tall ? lake?.cattailTuft : lake?.deadGrassTuft) || lake?.cattailTuft || data.grassC || data.grassA;
    const grass = lake?.grassLushTuft || data.grassA || data.grassC;
    if (!reed) return false;
    copyGeometryInto(geo, reed.geo);
    geo.userData = { ...(geo.userData || {}), reedUpgradedV2: true };
    if (grassGeo && grass) {
      copyGeometryInto(grassGeo, grass.geo);
      grassGeo.userData = { ...(grassGeo.userData || {}), reedUpgradedV2: true };
    }
    const isCattail = reed === lake?.cattailTuft;
    const isDead = reed === lake?.deadGrassTuft;
    const reedTint = isCattail ? [1.55, 1.65, 1.45] : isDead ? [1.45, 1.38, 1.15] : [6.0, 5.2, 3.6];
    const grassTint = grass === lake?.grassLushTuft ? [1.35, 1.45, 1.25] : [3.6, 4.2, 3.0];
    for (const m of reedMats) copyMaterialInto(m, reed.rawMat || reed.mat, { leaf: true, tint: reedTint });
    for (const m of grassMats) copyMaterialInto(m, (grass || reed).rawMat || (grass || reed).mat, { leaf: true, tint: grassTint });
    return true;
  }).catch(() => false);
}
