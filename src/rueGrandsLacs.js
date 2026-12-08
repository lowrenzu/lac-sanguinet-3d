// Avenue des Grands Lacs (mairie → rond-point) : bâtiments, vitrines, murets et mobilier modélisés.
// Modèles : public/models/rue_grands_lacs{,_lod1,_lod2}.glb (tools/build_rue_grands_lacs.py).
// Chaque « pièce » (bâtiment ou élément de rue) est posée au sol séparément, puis fusionnée par tronçon et par
// classe de matériau : 3 THREE.LOD, une vingtaine d'appels de dessin au niveau le plus détaillé.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { landmarkMaterials, createSharedGltfLoader, prepareLandmarkGeometry } from './landmarks.js';
import { RUE_META } from './rueGrandsLacs.data.js';
import { createStreetSurfaces } from './surfaces.js';
import { projectSlopeRoofUVs, ROOF_TILE_SCALE_M } from './roofTilesPbr.js';

const FILES = ['rue_grands_lacs', 'rue_grands_lacs_lod1', 'rue_grands_lacs_lod2'];
const DISTANCES = [0, 190, 520];                  // distance caméra → centre du tronçon (m)
const HYSTERESIS = 0.06;
const KEYS = new Set(RUE_META.keys.map(([x, z]) => `${x},${z}`));

// bâtiments IGN remplacés par ce module (à retirer de la couche générique)
export const isRueGrandsLacsBuilding = b => KEYS.has(`${b[0]},${b[1]}`);

// Enduit adouci : la texture « plaster » des monuments, ramenée à 40 % de son contraste (les façades de la rue,
// plus claires et plus petites, paraissaient tachées avec la texture d'origine).
const PLASTER_SOFTNESS = 0.6;

// Matériaux de repli (sans les images de public/textures/rue/) : ceux des monuments, enduit adouci.
const fallbackMaterials = () => {
  const mats = { ...landmarkMaterials() };
  const owned = [];
  const base = mats.plaster;
  if (base?.map?.image) {
    const { width, height } = base.map.image;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(base.map.image, 0, 0);
    ctx.fillStyle = `rgba(229,229,229,${PLASTER_SOFTNESS})`;   // gris moyen de la texture : luminosité inchangée
    ctx.fillRect(0, 0, width, height);
    const map = base.map.clone();
    map.image = canvas;
    map.needsUpdate = true;
    mats.plaster = base.clone();
    mats.plaster.userData.shared = false;
    mats.plaster.map = map;
    if (base.bumpMap && base.bumpScale) mats.plaster.bumpScale = base.bumpScale * (1 - PLASTER_SOFTNESS);
    owned.push(map, mats.plaster);
  }
  mats.boards = mats.plaster;
  mats.brick = mats.plaster.clone();              // les sommets de la brique sont neutres : teinte portée ici
  mats.brick.userData.shared = false;
  mats.brick.color.set('#a8604a');
  owned.push(mats.brick);
  return { mats, owned };
};

export function createRueGrandsLacs(parentGroup, {
  sampleGroundYAt, fetcher = url => fetchT(url, 'decor'), surfaces = true, maxAniso = 8,
}) {
  const root = new THREE.Group();
  root.name = 'RueGrandsLacs';
  parentGroup.add(root);

  const merged = [];                              // { geometry, baseY, ranges: [{ piece, start, count }] }
  let disposed = false;
  let materials = null;                           // promesse : monuments + matières de la rue
  let ownResources = [];                          // ce que ce module doit libérer

  const prepareMaterials = async () => {
    const { mats, owned } = fallbackMaterials();
    ownResources = owned;
    if (!surfaces) return mats;
    const photo = await createStreetSurfaces(mats, { maxAniso });
    if (photo.materials.plaster) {
      mats.plaster?.map?.dispose?.();
      mats.plaster?.dispose?.();
    }
    if (photo.materials.brick) {
      mats.brick?.dispose?.();
    }
    ownResources.push(photo);
    return { ...mats, ...photo.materials };
  };

  const groundOf = pts => Math.max(...pts.map(([x, z]) => sampleGroundYAt(x, z))) + 0.02;

  const updateLayout = () => {
    const y = {};
    for (const [id, p] of Object.entries(RUE_META.pieces)) y[id] = groundOf(p.a);
    for (const { geometry, baseY, ranges } of merged) {
      const pos = geometry.attributes.position;
      for (const { piece, start, count } of ranges) {
        for (let i = start; i < start + count; i++) pos.setY(i, baseY[i] + y[piece]);
      }
      pos.needsUpdate = true;
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
  };

  const buildLevel = (gltf, mats) => {
    const buckets = new Map();                    // « tronçon|classe » → liste de pièces
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      const cut = o.name.lastIndexOf('_');
      const piece = o.name.slice(0, cut), cls = o.name.slice(cut + 1);
      // b3903 + mtb remplacés par Le Sherlock (src/leSherlockBuilding.js) ;
      // b3730..b3744 + b6407 (ancien bloc en U démoli) remplacés par le complexe 2026 L'Amassa + Halle + École maternelle
      if (piece === 'b3903' || piece === 'mtb' || piece === 'b3730' || piece === 'b3731' || piece === 'b3732'
        || piece === 'b3733' || piece === 'b3743' || piece === 'b3744' || piece === 'b6407') return;
      const meta = RUE_META.pieces[piece];
      if (!meta) return;
      const key = `${meta.c}|${cls in mats ? cls : 'misc'}`;
      if (!buckets.has(key)) buckets.set(key, []);
      let geo = prepareLandmarkGeometry(o.geometry);
      if (cls === 'roof') {
        const slopeGeo = projectSlopeRoofUVs(geo, null, ROOF_TILE_SCALE_M);
        geo.dispose();
        geo = slopeGeo;
      }
      buckets.get(key).push({ piece, geometry: geo });
    });
    const groups = RUE_META.chunks.map(() => new THREE.Group());
    for (const [key, list] of buckets) {
      const [c, cls] = key.split('|');
      const [cx, cz] = RUE_META.chunks[+c];
      const geometry = mergeGeometries(list.map(l => l.geometry), false);
      if (!geometry) { console.warn(`[rue] fusion impossible : ${key}`); continue; }
      geometry.translate(RUE_META.origin[0] - cx, 0, RUE_META.origin[1] - cz);
      let start = 0;
      const ranges = list.map(({ piece, geometry: g }) => {
        const count = g.attributes.position.count;
        const range = { piece, start, count };
        start += count;
        g.dispose();
        return range;
      });
      const pos = geometry.attributes.position;
      const baseY = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) baseY[i] = pos.getY(i);
      merged.push({ geometry, baseY, ranges });
      const mesh = new THREE.Mesh(geometry, mats[cls]);
      mesh.name = `rue-${c}-${cls}`;
      mesh.castShadow = cls !== 'glass';
      mesh.receiveShadow = true;
      groups[+c].add(mesh);
    }
    return groups;
  };

  const ready = (async () => {
    const loader = createSharedGltfLoader();
    const lods = RUE_META.chunks.map(([x, z], i) => {
      const lod = new THREE.LOD();
      lod.name = `rue-troncon-${i}`;
      lod.position.set(x, 0, z);
      return lod;
    });
    for (let level = 0; level < FILES.length; level++) {
      try {
        await waitUnpaused();
        const buf = await fetcher(`/models/${FILES[level]}.glb`).then(r => r.arrayBuffer());
        const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
        if (disposed) return;
        materials ??= prepareMaterials();
        const mats = await materials;
        if (disposed) { ownResources.forEach(r => r.dispose()); return; }
        buildLevel(gltf, mats).forEach((g, i) => lods[i].addLevel(g, DISTANCES[level], HYSTERESIS));
      } catch (e) {
        console.warn(`[rue] ${FILES[level]} : illisible`, e);
      }
    }
    lods.filter(l => l.levels.length).forEach(l => root.add(l));
    updateLayout();
  })();

  return {
    root,
    ready,
    updateLayout,
    setVisible: v => { root.visible = Boolean(v); },
    dispose: () => {
      disposed = true;
      merged.forEach(m => m.geometry.dispose());
      merged.length = 0;
      ownResources.forEach(r => { if (r && !r.userData?.shared) r.dispose?.(); });
      ownResources = [];
      root.removeFromParent();
    },
  };
}
