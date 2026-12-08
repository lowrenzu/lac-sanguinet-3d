// Quartiers HD du Cœur de Bourg de Sanguinet (GLB PBR WebP + Draco + EXT_mesh_gpu_instancing + LOD) :
//   1. rue_cafe_eglise        : Café du Lac → Place de la Mairie → Rue de l'Église → Église Saint-Sauveur
//   2. rond_point_mairie      : Rond-point de la Mairie, parvis, voirie, commerces et abords (volume Musée générique détouré)
//   3. rue_mairie_intermarche : Avenue des Grands Lacs (Mairie → rond-point Intermarché)
//   4. rue_eglise_lac         : Descente Église Saint-Sauveur → Avenue du Lac → rives de Beaurivage
//   5. intermarche_sanguinet  : Intermarché SUPER authentique (toit lanterneaux, station 24/24, parking, pins)
//   + Monument aux Morts (Place de la Mairie)
// Chaque maillage et chaque instance GPU est drapé sur le relief réel IGN LiDAR HD (sampleGroundYAt).
import * as THREE from 'three';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { createSharedGltfLoader } from './landmarks.js';
import { loadSanguinetDecor } from './sanguinetDecors.js';
import { createPolyhavenRoofMaterial, projectSlopeRoofUVs, ROOF_TILE_SCALE_M } from './roofTilesPbr.js';
import {
  configureTexture,
  projectPlanarWorldUVs,
  disposeMaterialTextures,
  createWorldPbrGroundMaterial,
  createBeaurivageGroundMaterial,
} from './textureQuality.js';
import { mergeStaticMeshesByMaterial } from './geometryBatch.js';
import { applyPoliigonNormalRough } from './pbrTextures.js';
import { APP_SCOPE } from './appScope.js';
import { inDike, dikeSurfaceY } from './beaurivageDike.js';

// Périmètre réduit (src/appScope.js) : bateaux et véhicules intégrés aux GLB de quartier, masqués avant la fusion.
// Le port de Beaurivage importe de vrais modèles (coques, antifouling, teck, hublots, bâches bleues ; camping-car et
// voiture) : on les reconnaît à leurs matériaux, limités à ce quartier pour ne jamais toucher un bâtiment.
const PORT_BOAT_MATS = /^(Boat_sh|Gelcoat|Antifouling|Teak|Steel|Glass|Frame|bache|the_hatch)$/;
const PORT_CAR_MATS = /^(Car ?Paint|CarPaint|blackplasticShape|plasticBlack_matteShape|plasticGrey_matteShape|chromeShape|Chrome|BlackChrome|SQ_Chrome|metaltBlackShape|metaltGreyShape|metalGreyGlossShape|rimShape|tyreShape|tire|blackRubberShape|Atlas(_AO|_D)?|leatherette|Memphis_|BrightPlastic|DarkPlastic|lightplasticShape|PlasticBaseDark|redPlastic|red_plastic|ST_Plastic|glass(Clear|Tint|Mate|Plastic)|D_glass|red_glass|Glass_Light|glow(_white|_red)?|Light1|e_|Rearlams_|parkinglights|blue|BrightLeather|DarkLeather|WhiteButtons|ShifterButtons|i_airbag|Speedometer|MetalPedal|bracketBrake|brakeDisk|disk|coolerShape|doorPanel|doorShape|Ceilingcloth|curtains|windowShape|signShape|mirrorShape|floor\.001|fabric|Exterior_baza|triang|Ref_)/;
function isOutOfAppScope(o, cfg) {
  if (!o.isMesh) return false;
  const name = o.name || '';
  const mats = [].concat(o.material).map(m => m?.name || '');
  if (!APP_SCOPE.boats) {
    if (/^(m_bateau|mat_voilier|Boat_)/.test(name)) return true;
    if (cfg.id === 'port_beaurivage_port' && mats.some(n => PORT_BOAT_MATS.test(n))) return true;
  }
  if (!APP_SCOPE.cars && cfg.id === 'port_beaurivage_port' && mats.some(n => PORT_CAR_MATS.test(n))) return true;
  return false;
}

const QUARTERS = [
  {
    id: 'rue_cafe_eglise',
    files: ['rue_cafe_eglise', 'rue_cafe_eglise_lod1', 'rue_cafe_eglise_lod2'],
    distances: [0, 320, 750],
    x: 4960.0,
    z: -301.0,
    yOff: 0.04,
  },
  {
    id: 'rond_point_mairie',
    files: ['rond_point_mairie', 'rond_point_mairie_lod1', 'rond_point_mairie_lod2'],
    distances: [0, 320, 750],
    x: 4925.0,
    z: -278.0,
    yOff: 0.03,
    // Retire le volume générique Musée [49733,-2128] et l'ancien bloc en U démoli (remplacé par L'Amassa + Halle + École 2026)
    clipBoxes: [
      { x0: 4961.0, x1: 4986.0, z0: -225.0, z1: -200.0, yMin: 0.15 },
      { x0: 4862.0, x1: 4948.0, z0: -234.0, z1: -150.0, yMin: 0.15 },
    ],
  },
  {
    id: 'rue_mairie_intermarche',
    files: ['rue_mairie_intermarche', 'rue_mairie_intermarche_lod1', 'rue_mairie_intermarche_lod2'],
    distances: [0, 320, 750],
    x: 4740.0,
    z: -100.0,
    yOff: 0.02,
  },
  {
    id: 'rue_eglise_lac',
    files: ['rue_eglise_lac', 'rue_eglise_lac_lod1', 'rue_eglise_lac_lod2'],
    distances: [0, 320, 750],
    x: 5136.7,
    z: -469.4,
    yOff: 0.05,
    // Détoure proprement tout ce qui déborde dans l'emprise de port_beaurivage (x 4780..5160, z -930..-600) : zéro doublon ponton/routes/maisons
    clipBoxes: [
      { x0: 4778.0, x1: 5162.0, z0: -932.0, z1: -600.0, yMin: -10.0 },
    ],
  },
  {
    id: 'port_beaurivage_port',
    files: ['port_beaurivage_port', 'port_beaurivage_port_lod1', 'port_beaurivage_port_lod2'],
    distances: [0, 340, 860],
    x: 4850.0,
    z: -280.0,
    yOff: 0.0,
    drapeMode: 'beaurivage',
    keepGlbRoof: true,
  },
  {
    id: 'port_beaurivage_veg',
    files: ['port_beaurivage_veg', 'port_beaurivage_veg_lod1', 'port_beaurivage_veg_lod2'],
    distances: [0, 340, 860],
    x: 4850.0,
    z: -280.0,
    yOff: 0.0,
    drapeMode: 'beaurivage',
    keepGlbRoof: true,
  },
  {
    id: 'intermarche_sanguinet',
    files: ['intermarche_sanguinet', 'intermarche_sanguinet_lod1', 'intermarche_sanguinet_lod2'],
    distances: [0, 380, 900],
    x: 4559.8,
    z: -103.6,
    yOff: 0.04,
  },
  {
    id: 'quartier_bourg_est',
    files: ['quartier_bourg_est', 'quartier_bourg_est_lod1', 'quartier_bourg_est_lod2'],
    distances: [0, 380, 900],
    x: 5300.0,
    z: -50.0,
    yOff: 0.04,
  },
  {
    id: 'quartier_bourg_nord',
    files: ['quartier_bourg_nord', 'quartier_bourg_nord_lod1', 'quartier_bourg_nord_lod2'],
    distances: [0, 380, 900],
    x: 4760.0,
    z: 140.0,
    yOff: 0.04,
  },
  {
    id: 'quartier_bourg_ouest',
    files: ['quartier_bourg_ouest', 'quartier_bourg_ouest_lod1', 'quartier_bourg_ouest_lod2'],
    distances: [0, 380, 900],
    x: 4200.0,
    z: -50.0,
    yOff: 0.04,
  },
  {
    id: 'quartier_pavillon_lac',
    files: ['quartier_pavillon_lac', 'quartier_pavillon_lac_lod1', 'quartier_pavillon_lac_lod2'],
    distances: [0, 380, 900],
    x: 4150.0,
    z: -780.0,
    yOff: 0.04,
  },
  {
    id: 'quartier_caton_sud',
    files: ['quartier_caton_sud', 'quartier_caton_sud_lod1', 'quartier_caton_sud_lod2'],
    distances: [0, 400, 940],
    x: 5250.0,
    z: -1450.0,
    yOff: 0.04,
  },
  {
    id: 'quartier_nord_est',
    files: ['quartier_nord_est', 'quartier_nord_est_lod1', 'quartier_nord_est_lod2'],
    distances: [0, 400, 940],
    x: 5250.0,
    z: 980.0,
    yOff: 0.04,
  },
  {
    id: 'quartier_nord_ouest',
    files: ['quartier_nord_ouest', 'quartier_nord_ouest_lod1', 'quartier_nord_ouest_lod2'],
    distances: [0, 400, 940],
    x: 4150.0,
    z: 980.0,
    yOff: 0.04,
  },
  {
    id: 'quartier_estey_ouest',
    files: ['quartier_estey_ouest', 'quartier_estey_ouest_lod1', 'quartier_estey_ouest_lod2'],
    distances: [0, 400, 940],
    x: 3050.0,
    z: 500.0,
    yOff: 0.04,
  },
];

const FLAT_SURFACE_RE = /(asphalt|pavers|grass|gravel|paint|enrobe|marquages|pool|ground|sable|lit|algue)/i;
const FOLIAGE_RE = /(leaf|leaves|needle|aiguille|feuill|pine|bush|scrub|thicket|tree|hornbeam|hazel|plane|oak|locust|poplar|hedge|roseau|lierre)/i;
const GLASS_RE = /(glass|vitr)/i;
const ROOF_RE = /(^roof$|^glb_roof|_roof\b)/i;

function clipTrianglesByPredicate(mesh, wx, wz, shouldDrop) {
  if (!shouldDrop || !mesh.geometry) return;
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  if (!pos) return;
  const idx = geo.index;
  const m = mesh.matrixWorld;
  const v = new THREE.Vector3();

  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
  const kept = [];
  let removed = 0;

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
    v.set(cx, cy, cz).applyMatrix4(m);
    if (shouldDrop(wx + v.x, v.y, wz + v.z)) {
      removed++;
    } else {
      kept.push(i0, i1, i2);
    }
  }

  if (removed > 0) {
    if (kept.length === 0) {
      mesh.visible = false;
      return;
    }
    const IndexArray = pos.count > 65535 ? Uint32Array : Uint16Array;
    geo.setIndex(new THREE.BufferAttribute(new IndexArray(kept), 1));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  }
}

function clipTrianglesInBoxes(mesh, wx, wz, boxes) {
  if (!boxes?.length) return;
  clipTrianglesByPredicate(mesh, wx, wz, (gx, gy, gz) => {
    for (let b = 0; b < boxes.length; b++) {
      const box = boxes[b];
      if (gx >= box.x0 && gx <= box.x1 && gz >= box.z0 && gz <= box.z1 && gy >= box.yMin) return true;
    }
    return false;
  });
}

const NO_SHADOW_CAST_RE = /(asphalt|pavers|grass|gravel|paint|enrobe|marquages|pool|ground|sable|lit|algue|roseau|lierre|leaves|needles|glass|vitr)/i;

function dedupTexture(tex, cache) {
  if (!tex || !cache) return tex;
  const img = tex.image;
  const w = img?.width || 0;
  const h = img?.height || 0;
  const nm = tex.name || '';
  if (!nm || !w || !h) return tex;
  const key = `${nm}|${w}x${h}|${tex.colorSpace || ''}|${tex.wrapS},${tex.wrapT}`;
  const existing = cache.get(key);
  if (existing && existing !== tex) {
    tex.dispose?.();
    return existing;
  }
  cache.set(key, tex);
  return tex;
}

function tuneMaterial(mat, meshName, maxAniso, sharedTexCache = null) {
  if (!mat || mat.userData._sqTuned) return;
  mat.userData._sqTuned = true;
  const tag = `${meshName || ''} ${mat.name || ''}`;
  // Garde-fou GPU : jamais de transmission > 0 (évite le 2e rendu complet de la scène opaque)
  if ('transmission' in mat && mat.transmission > 0) {
    mat.transmission = 0;
    mat.transparent = true;
    mat.opacity = Math.min(mat.opacity ?? 0.48, 0.48);
  }
  if (mat.transparent && mat.side === THREE.DoubleSide) {
    mat.forceSinglePass = true;
  }
  for (const mapKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
    let tex = mat[mapKey];
    if (!tex) continue;
    if (sharedTexCache) {
      const deduped = dedupTexture(tex, sharedTexCache);
      if (deduped !== tex) {
        mat[mapKey] = deduped;
        deduped.userData = { ...(deduped.userData || {}), shared: true };
        tex = deduped;
      }
    }
    if (maxAniso || !tex.isCompressedTexture) {
      const isColor = mapKey === 'map' || mapKey === 'emissiveMap';
      configureTexture(tex, {
        srgb: isColor,
        anisotropy: maxAniso ? Math.min(maxAniso, tex.anisotropy || maxAniso) : tex.anisotropy,
        wrapS: tex.wrapS,
        wrapT: tex.wrapT,
        mipmaps: tex.generateMipmaps !== false,
      });
    }
  }
  if (FOLIAGE_RE.test(tag) && !/fence_pine/i.test(tag)) {
    mat.side = THREE.DoubleSide;
    if (mat.transparent || mat.alphaMap || (mat.map && !/hedge/i.test(tag))) {
      mat.alphaTest = Math.max(mat.alphaTest || 0, 0.35);
      mat.transparent = false;
    }
    mat.roughness = Math.max(mat.roughness ?? 0.85, 0.78);
  } else if (GLASS_RE.test(tag)) {
    mat.roughness = Math.min(mat.roughness ?? 0.14, 0.12);
    mat.metalness = Math.max(mat.metalness ?? 0.2, 0.25);
    mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1.0, 1.55);
  } else if (FLAT_SURFACE_RE.test(tag)) {
    const isRoadOverlay = /(asphalt|paint|marquages|enrobe|pavers)/i.test(tag);
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = isRoadOverlay ? -2 : -1;
    mat.polygonOffsetUnits = isRoadOverlay ? -2 : -1;
    mat.envMapIntensity = 0.9;
    // Éclaircit légèrement les enrobés très sombres (ex. parking de Beaurivage au coucher du soleil)
    if (/(asphalt|enrobe)/i.test(tag) && mat.color) {
      const lum = mat.color.r * 0.2126 + mat.color.g * 0.7152 + mat.color.b * 0.0722;
      if (lum < 0.12) mat.color.lerp(new THREE.Color('#6b7280'), 0.35);
    }
  } else {
    // Façades, toits, pierres : harmonisés avec l'éclairage lumineux de l'Église & de la Mairie
    mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1.0, 1.08);
  }
}

export function createSanguinetQuartiersHD(parentGroup, {
  sampleGroundYAt,
  fetcher = url => fetchT(url, 'decor'),
  maxAniso = 8,
} = {}) {
  const root = new THREE.Group();
  root.name = 'SanguinetQuartiersHD';
  parentGroup.add(root);

  const drapedMeshes = [];   // { mesh, baseY, worldX, worldZ, invScaleY, yOff }
  const drapedInst = [];     // { mesh, baseMat, wx, wz, yOff, parentMat }
  const staticProps = [];    // { obj, x, z, yOff }
  const ownedGeos = new Set();
  const ownedMats = new Set();
  const sharedTexCache = new Map();
  let disposed = false;

  const tmpM = new THREE.Matrix4();
  const tmpP = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpS = new THREE.Vector3();

  const sampleDrapeY = (gx, gz, drapeMode, yOff) => {
    const rawY = sampleGroundYAt(gx, gz);
    if (drapeMode === 'beaurivage') {
      // Cœur détaillé du port (digue/ponton/plage à y=0 exact) ; hors cadre (sol 3 m retiré), pose les maisons/routes/arbres au ras du sol IGN
      const inCore = gx >= 4918 && gx <= 5108 && gz >= -866 && gz <= -691;
      if (inCore) return Math.max(0, rawY - 0.72) + yOff;
      return (rawY - 0.70) + yOff;
    }
    return rawY + yOff;
  };

  const drapeMeshEntry = entry => {
    const { mesh, baseY, worldX, worldZ, invScaleY, yOff, drapeMode } = entry;
    const pos = mesh.geometry?.attributes?.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      const gy = sampleDrapeY(worldX[i], worldZ[i], drapeMode, yOff);
      pos.setY(i, baseY[i] + gy * invScaleY);
    }
    pos.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  };

  const drapeInstEntry = entry => {
    const { mesh, baseMats, wx, wz, yOff, parentMat, invParentMat, hideInMarche, clipBoxes, drapeMode, cfgId } = entry;
    for (let i = 0; i < mesh.count; i++) {
      tmpM.multiplyMatrices(parentMat, baseMats[i]);
      tmpM.decompose(tmpP, tmpQ, tmpS);
      const gx = wx + tmpP.x;
      const gz = wz + tmpP.z;
      let dikeY = null;
      let hide = hideInMarche && gx >= 4845 && gx <= 4945 && gz >= -225 && gz <= -110;
      if (!hide && cfgId === 'port_beaurivage_veg') {
        const dxD = gx - 4940.0, dzD = gz + 786.0;
        const tDk = dxD * 0.75156 + dzD * 0.65967;
        const sDk = dxD * -0.65967 + dzD * 0.75156;
        if (inDike(gx, gz)) dikeY = dikeSurfaceY(gx, gz); // vrais arbres de la berge, posés sur la digue
        else if (tDk > -13.5 && tDk < 84.0 && sDk > -24.0 && sDk < 18.0 && gx < 5012.0) hide = true;
        else if (sampleGroundYAt(gx, gz) < 0.06) hide = true;
      }
      if (!hide && clipBoxes?.length) {
        for (let b = 0; b < clipBoxes.length; b++) {
          const box = clipBoxes[b];
          if (gx >= box.x0 && gx <= box.x1 && gz >= box.z0 && gz <= box.z1) {
            hide = true;
            break;
          }
        }
      }
      if (hide) {
        tmpS.set(0, 0, 0);
      } else {
        if (dikeY !== null) tmpP.y = dikeY - 0.06;
        else tmpP.y += sampleDrapeY(gx, gz, drapeMode, yOff);
      }
      tmpM.compose(tmpP, tmpQ, tmpS);
      tmpM.premultiply(invParentMat);
      mesh.setMatrixAt(i, tmpM);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  };

  const updateLayout = () => {
    for (let i = 0; i < drapedMeshes.length; i++) drapeMeshEntry(drapedMeshes[i]);
    for (let i = 0; i < drapedInst.length; i++) drapeInstEntry(drapedInst[i]);
    for (let i = 0; i < staticProps.length; i++) {
      const p = staticProps[i];
      p.obj.position.y = sampleGroundYAt(p.x, p.z) + p.yOff;
    }
  };

  const registerScene = (sceneObj, cfg, roofMats, groundMats = null) => {
    sceneObj.updateMatrixWorld(true);
    const v = new THREE.Vector3();

    // Phase A : préparation matériaux, rognage géométrique, UV planaires et instances GPU
    sceneObj.traverse(o => {
      if (isOutOfAppScope(o, cfg)) {
        o.visible = false;
        return;
      }
      const low = (o.name || '').toLowerCase();
      if (
        low.includes('socle')
        || low === 'water'
        || (cfg.id === 'port_beaurivage_port' && (low === 'lit' || (!APP_SCOPE.boats && low === 'pieu')))
        || (cfg.id === 'port_beaurivage_veg' && (low === 'roseau' || low === 'algue'))
      ) {
        o.visible = false;
        return;
      }
      if (!o.isMesh) return;

      const matName = Array.isArray(o.material) ? '' : (o.material?.name || '');
      const isRoof = !o.isInstancedMesh && !cfg.keepGlbRoof && cfg.id !== 'intermarche_sanguinet'
        && (ROOF_RE.test(o.name || '') || ROOF_RE.test(matName));
      const isBvGround = !o.isInstancedMesh && cfg.id === 'port_beaurivage_port' && (low === 'grass' || low === 'sable');
      const isGrass = !o.isInstancedMesh && !isBvGround
        && (/^grass$/i.test(o.name || '') || /^glb_grass$/i.test(matName) || /^grass$/i.test(matName));

      if (isBvGround && o.geometry) {
        const BV_SEAWALL = [
          [4975.5, -754.6], [4979.5, -751.2], [4982.5, -748.6],
          [4985.5, -745.5], [4988.5, -741.6], [4991.5, -739.3],
          [4995.0, -738.2], [5003.0, -737.9], [5009.0, -739.2],
          [5014.0, -742.4], [5017.5, -745.8],
        ];
        const southQuayWallZ = x => {
          if (x <= BV_SEAWALL[0][0]) return BV_SEAWALL[0][1];
          if (x >= BV_SEAWALL[BV_SEAWALL.length - 1][0]) return BV_SEAWALL[BV_SEAWALL.length - 1][1];
          for (let s = 0; s < BV_SEAWALL.length - 1; s++) {
            const [x0, z0] = BV_SEAWALL[s], [x1, z1] = BV_SEAWALL[s + 1];
            if (x >= x0 && x <= x1) return z0 + ((x - x0) / Math.max(1e-6, x1 - x0)) * (z1 - z0);
          }
          return -738.0;
        };
        clipTrianglesByPredicate(o, cfg.x, cfg.z, (gx, gy, gz) => {
          const dx = gx - 4940.0, dz = gz + 786.0;
          const tDk = dx * 0.75156 + dz * 0.65967;
          const sDk = dx * -0.65967 + dz * 0.75156;
          // 1) Digue herbeuse orientée à 41,3° + musoir en L (zéro sable sur le flanc gauche côté Gourgue)
          const inDike = low === 'grass' && tDk >= -10.3 && tDk <= 54.5 && sDk >= -6.0 && sDk <= 8.8;
          // 2) Quai sud herbeux exactement au ras du mur courbe en palplanches bois jusqu'au pied de l'estacade (4975..5017.5).
          //    La Plage Est et le parc (gx > 5017.5) sont rendus d'un seul tenant continu par bedMesh (zéro double rivage ni dents).
          const inSouthQuay = gx >= 4974.5 && gx <= 5009.5
            && gz >= southQuayWallZ(gx) - 0.25 && gz <= -720.0
            && sDk <= 9.2
            && (low === 'grass' || gy > 0.28);
          return !inDike && !inSouthQuay;
        });
        if (!o.visible) return;

        const posAttr = o.geometry.attributes.position;
        if (posAttr) {
          const mWorld = o.matrixWorld;
          const scaleY = Math.hypot(mWorld.elements[4], mWorld.elements[5], mWorld.elements[6]) || 1;
          const localH = new Float32Array(posAttr.count);
          for (let i = 0; i < posAttr.count; i++) {
            let h = posAttr.getY(i);
            v.set(posAttr.getX(i), h, posAttr.getZ(i)).applyMatrix4(mWorld);
            const gx = cfg.x + v.x;
            const gz = cfg.z + v.z;
            const dx = gx - 4940.0, dz = gz + 786.0;
            const tDk = dx * 0.75156 + dz * 0.65967;
            const sDk = dx * -0.65967 + dz * 0.75156;
            const onPureDike = tDk >= -10.5 && tDk <= 45.0 && sDk >= -6.2 && sDk <= 8.6;
            if (!onPureDike) {
              // Raccord C0 exact avec bedMesh sur le pourtour arrière/latéral du quai sud (zéro marche ni découpe visible)
              const kSouth = THREE.MathUtils.smoothstep(gz, -727.0, -720.2);
              const kEast = THREE.MathUtils.smoothstep(gx, 5002.5, 5008.2);
              const kWest = tDk > 45.0 ? THREE.MathUtils.smoothstep(sDk, 6.4, 9.1) : 0;
              const kBlend = Math.max(kSouth, kEast, kWest);
              if (kBlend > 0) {
                const bedY = sampleGroundYAt(gx, gz);
                const drapeY = sampleDrapeY(gx, gz, cfg.drapeMode, cfg.yOff);
                const targetLocalH = (bedY - drapeY - 0.04) / scaleY;
                h = h * (1 - kBlend) + targetLocalH * kBlend;
              }
              posAttr.setY(i, h);
            }
            localH[i] = h;
          }
          posAttr.needsUpdate = true;
          o.geometry.setAttribute('aLocalH', new THREE.Float32BufferAttribute(localH, 1));
          o.geometry.computeVertexNormals();
        }
        projectPlanarWorldUVs(o.geometry, o.matrixWorld, {
          offsetX: cfg.x,
          offsetZ: cfg.z,
          tileMeters: 6.0,
          stripVertexColors: true,
        });
        if (groundMats?.beaurivage) {
          const oldMat = o.material;
          o.material = groundMats.beaurivage;
          if (oldMat && oldMat !== o.material && !oldMat.userData?.shared) {
            disposeMaterialTextures(oldMat);
            oldMat.dispose?.();
          }
        }
      } else if (isRoof && o.geometry) {
        const slopeGeo = projectSlopeRoofUVs(o.geometry, o.matrixWorld, ROOF_TILE_SCALE_M);
        o.geometry.dispose?.();
        o.geometry = slopeGeo;
        if (roofMats) {
          const oldMat = o.material;
          o.material = (cfg.id === 'rue_cafe_eglise' || cfg.id.startsWith('quartier_')) ? roofMats.b : roofMats.a;
          if (oldMat && oldMat !== o.material && !oldMat.userData?.shared) {
            disposeMaterialTextures(oldMat);
            oldMat.dispose?.();
          }
        }
      } else if (isGrass && groundMats?.grass && o.geometry) {
        projectPlanarWorldUVs(o.geometry, o.matrixWorld, {
          offsetX: cfg.x,
          offsetZ: cfg.z,
          tileMeters: 6.0,
          stripVertexColors: true,
        });
        const oldMat = o.material;
        o.material = groundMats.grass;
        if (oldMat && oldMat !== o.material && !oldMat.userData?.shared) {
          disposeMaterialTextures(oldMat);
          oldMat.dispose?.();
        }
      }

      if (cfg.id === 'intermarche_sanguinet' && /^toits$/i.test(o.name || '') && /sol_ortho/i.test(matName)) {
        const oldMat = o.material;
        o.material = new THREE.MeshStandardMaterial({
          name: 'intermarche_roof_membrane',
          color: '#cfd6de',
          roughness: 0.78,
          metalness: 0.12,
          envMapIntensity: 0.95,
        });
        if (oldMat && !oldMat.userData?.shared) {
          disposeMaterialTextures(oldMat);
          oldMat.dispose?.();
        }
      }

      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (!isRoof && !isGrass && !isBvGround) tuneMaterial(m, o.name, maxAniso, sharedTexCache);
      }

      const matTag = `${o.name || ''} ${matName}`;
      o.castShadow = !NO_SHADOW_CAST_RE.test(matTag);
      o.receiveShadow = true;

      if (o.isInstancedMesh) {
        o.updateMatrix();
        o.matrixAutoUpdate = false;
        const parentMat = o.matrixWorld.clone();
        const invParentMat = parentMat.clone().invert();
        const baseMats = new Array(o.count);
        for (let i = 0; i < o.count; i++) {
          const im = new THREE.Matrix4();
          o.getMatrixAt(i, im);
          baseMats[i] = im;
        }
        const hideInMarche = FOLIAGE_RE.test(o.name || '');
        const entry = {
          mesh: o, baseMats, wx: cfg.x, wz: cfg.z, yOff: cfg.yOff,
          parentMat, invParentMat, hideInMarche, clipBoxes: cfg.clipBoxes, drapeMode: cfg.drapeMode, cfgId: cfg.id,
        };
        drapedInst.push(entry);
        drapeInstEntry(entry);
        return;
      }

      if (cfg.clipBoxes?.length) {
        clipTrianglesInBoxes(o, cfg.x, cfg.z, cfg.clipBoxes);
        if (!o.visible) return;
      }
      if (cfg.id === 'port_beaurivage_port' && low === 'asphalt') {
        clipTrianglesByPredicate(o, cfg.x, cfg.z, (gx, gy, gz) =>
          (gx < 4883.0 || gx > 5109.0 || gz < -867.0 || gz > -691.0) && Math.abs(gy - 0.70) < 0.025
        );
        if (!o.visible) return;
      }
      if (cfg.id === 'port_beaurivage_port' && low === 'gravel') {
        // Retire les aplats bruns sombres (parking SO et ruban de sentier ouest/sud) pour laisser la prairie continue de GroundTile
        clipTrianglesByPredicate(o, cfg.x, cfg.z, (gx) => gx < 4995.0);
        if (!o.visible) return;
      }
      if (cfg.id === 'port_beaurivage_port' && low === 'bois') {
        // Retire la lice en bois isolée du parking SO retiré (sans toucher aux quais ni aux pontons)
        clipTrianglesByPredicate(o, cfg.x, cfg.z, (gx, gy, gz) => gx < 4950.0 && gz > -695.0);
        if (!o.visible) return;
      }
      if (!APP_SCOPE.boats && cfg.id === 'port_beaurivage_port' && low === 'metal') {
        // Retire l'accastillage / tiges métalliques des bateaux masqués dans le bassin, en conservant lampadaires et équipements à terre
        clipTrianglesByPredicate(o, cfg.x, cfg.z, (gx, gy, gz) =>
          gx < 5016.0 && gz < -740.0 && gy < 2.4
        );
        if (!o.visible) return;
      }
    });

    // Phase B : fusion statique par matériau/ombres puis drapé exact sur le relief IGN
    mergeStaticMeshesByMaterial(sceneObj);
    sceneObj.updateMatrixWorld(true);

    // Phase B2 : enrichissement PBR (normalMap + roughnessMap KTX2 partagées) sur les 7 quartiers HD
    if (cfg.id.startsWith('quartier_')) {
      const seenMats = new Set();
      sceneObj.traverse(o => {
        if (!o.isMesh || !o.visible) return;
        for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
          if (!m || seenMats.has(m)) continue;
          seenMats.add(m);
          if (!m.map || m.normalMap || m.userData?.pbrMode) continue;
          const nm = (m.name || '').toLowerCase();
          if (/^plaster/.test(nm)) applyPoliigonNormalRough(m, 'stucco', { repeat: [1, 1], maxAniso, normalScale: 0.45 });
          else if (/^asphalt/.test(nm)) applyPoliigonNormalRough(m, 'asphalt', { repeat: [1, 1], maxAniso, normalScale: 0.55 });
          else if (/^gravel/.test(nm)) applyPoliigonNormalRough(m, 'gt:gravel_verge', { repeat: [1, 1], maxAniso, normalScale: 0.65 });
          else if (/pavers/.test(nm)) applyPoliigonNormalRough(m, 'gt:limestone_pavers', { repeat: [1, 1], maxAniso, normalScale: 0.55 });
          else if (/^fence_pine/.test(nm)) applyPoliigonNormalRough(m, 'weathered_planks', { repeat: [1, 1], maxAniso, normalScale: 0.65 });
        }
      });
    }

    sceneObj.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
      if (o.geometry) ownedGeos.add(o.geometry);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m) ownedMats.add(m);
      }
      o.updateMatrix();
      o.matrixAutoUpdate = false;

      const pos = o.geometry?.attributes?.position;
      if (!pos) return;
      const baseY = new Float32Array(pos.count);
      const worldX = new Float32Array(pos.count);
      const worldZ = new Float32Array(pos.count);
      const m = o.matrixWorld;
      const scaleY = Math.hypot(m.elements[4], m.elements[5], m.elements[6]) || 1;
      for (let i = 0; i < pos.count; i++) {
        baseY[i] = pos.getY(i);
        v.set(pos.getX(i), baseY[i], pos.getZ(i)).applyMatrix4(m);
        worldX[i] = cfg.x + v.x;
        worldZ[i] = cfg.z + v.z;
      }
      const entry = { mesh: o, baseY, worldX, worldZ, invScaleY: 1 / scaleY, yOff: cfg.yOff, drapeMode: cfg.drapeMode };
      drapedMeshes.push(entry);
      drapeMeshEntry(entry);
    });

    // Phase C (optimisation 07/12/2026) : petits détails de façade
    splitFacadeDetails(sceneObj);
  };

  // Le maillage « chimney » (PaletteMaterial001) regroupe ~15 000 petites pièces de façade (cheminées, volets,
  // encadrements, ~1 m chacune) : jusqu'à 190 000 triangles par quartier, invisibles au-delà de ~200 m.
  // On le découpe en tuiles de FACADE_TILE_M mètres qui PARTAGENT ses attributs (aucune copie de sommets, le drapé
  // sur le relief continue de s'appliquer), puis chaque tuile est masquée au-delà de FACADE_FAR_M (voir lod.update).
  // Le maillage d'origine reste dans la scène, masqué, pour le drapé.
  const FACADE_TILE_M = 200;
  const FACADE_FAR_M = 240;
  const splitFacadeDetails = sceneObj => {
    const tiles = [];
    const targets = [];
    sceneObj.traverse(o => {
      if (o.isMesh && !o.isInstancedMesh && o.visible && o.name === 'chimney' && o.geometry?.index) targets.push(o);
    });
    for (const o of targets) {
      const geo = o.geometry;
      const pos = geo.attributes.position;
      const idx = geo.index.array;
      const groups = new Map();
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t], b = idx[t + 1], c = idx[t + 2];
        const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
        const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
        const key = `${Math.floor(cx / FACADE_TILE_M)},${Math.floor(cz / FACADE_TILE_M)}`;
        let arr = groups.get(key);
        if (!arr) { arr = []; groups.set(key, arr); }
        arr.push(a, b, c);
      }
      if (groups.size < 2) continue;
      for (const arr of groups.values()) {
        const g = new THREE.BufferGeometry();
        for (const name of Object.keys(geo.attributes)) g.setAttribute(name, geo.attributes[name]);
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(arr), 1));
        const box = new THREE.Box3();
        const p = new THREE.Vector3();
        for (let i = 0; i < arr.length; i++) box.expandByPoint(p.fromBufferAttribute(pos, arr[i]));
        box.expandByScalar(4); // marge pour le drapé sur le relief
        g.boundingBox = box;
        g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        const m = new THREE.Mesh(g, o.material);
        m.name = 'chimney_tile';
        m.castShadow = o.castShadow;
        m.receiveShadow = o.receiveShadow;
        m.matrix.copy(o.matrix);
        m.matrixAutoUpdate = false;
        m.renderOrder = o.renderOrder;
        o.parent.add(m);
        ownedGeos.add(g);
        tiles.push({ mesh: m, center: null, radius: g.boundingSphere.radius });
      }
      o.visible = false;
    }
    if (tiles.length) sceneObj.userData.facadeTiles = tiles;
  };
  const facadeCamPos = new THREE.Vector3();
  const cullFacadeTiles = (lod, camera) => {
    const lvl0 = lod.levels[0]?.object;
    const tiles = lvl0?.userData?.facadeTiles;
    if (!tiles || !lvl0.visible) return;
    camera.getWorldPosition(facadeCamPos);
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (!t.center) {
        t.mesh.updateWorldMatrix(true, false);
        t.center = t.mesh.geometry.boundingSphere.center.clone().applyMatrix4(t.mesh.matrixWorld);
      }
      t.mesh.visible = facadeCamPos.distanceTo(t.center) - t.radius < FACADE_FAR_M;
    }
  };

  const ready = (async () => {
    const loader = createSharedGltfLoader();
    let groundMatsRef = null;
    const roofMatsPromise = Promise.all([
      createPolyhavenRoofMaterial({ variant: 'a', maxAniso, vertexColors: false, color: '#ffffff' }),
      createPolyhavenRoofMaterial({ variant: 'b', maxAniso, vertexColors: false, color: '#ffffff' }),
    ]).then(([a, b]) => ({ a, b })).catch(e => {
      console.warn('[SanguinetQuartiersHD] tuiles Poly Haven :', e);
      return null;
    });
    const groundMatsPromise = Promise.all([
      createWorldPbrGroundMaterial({
        set: 'lawn_meadow', maxAniso, tileMeters: 6.0, color: '#cfe0a2', roughness: 0.94,
        normalScale: 0.62, macroTintA: [0.88, 0.94, 0.84], macroTintB: [1.16, 1.13, 0.96], polygonOffsetFactor: -1,
      }),
      createBeaurivageGroundMaterial({ maxAniso }),
    ]).then(([grass, beaurivage]) => {
      groundMatsRef = { grass, beaurivage };
      return groundMatsRef;
    }).catch(e => {
      console.warn('[SanguinetQuartiersHD] sols PBR KTX2 :', e);
      return null;
    });

    // 1. Monument aux Morts (Place de la Mairie — 4943.5, -269.5)
    loadSanguinetDecor('monument_aux_morts').then(src => {
      if (!src || disposed) return;
      const obj = src.clone(true);
      const x = 4943.5, z = -269.5, yOff = 0.04;
      obj.position.set(x, sampleGroundYAt(x, z) + yOff, z);
      obj.rotation.y = -1.22;
      obj.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      root.add(obj);
      staticProps.push({ obj, x, z, yOff });
    }).catch(() => {});

    // 2. Charge d'abord uniquement les LOD0 (12 GLB au lieu de 36) avant l'ouverture pour un démarrage rapide et complet ;
    // les niveaux lointains LOD1/LOD2 sont chargés ensuite au repos en arrière-plan (après fin d'intro, via waitUnpaused).
    const deferredLevels = [];
    await Promise.all(QUARTERS.map(async cfg => {
      const lod = new THREE.LOD();
      lod.name = `quartier-${cfg.id}`;
      lod.position.set(cfg.x, 0, cfg.z);
      lod.updateMatrix();
      lod.matrixAutoUpdate = false;
      const lodUpdate = lod.update.bind(lod);
      lod.update = camera => { lodUpdate(camera); cullFacadeTiles(lod, camera); };

      if (disposed) return;
      try {
        await waitUnpaused();
        const res = await fetcher(`/models/${cfg.files[0]}.glb`);
        if (res.ok) {
          const buf = await res.arrayBuffer();
          if (disposed) return;
          const gltf = await new Promise((resolve, reject) => loader.parse(buf, '', resolve, reject));
          if (disposed) return;
          const [roofMats, groundMats] = await Promise.all([roofMatsPromise, groundMatsPromise]);
          if (disposed) return;
          registerScene(gltf.scene, cfg, roofMats, groundMats);
          gltf.scene.visible = true;
          lod.addLevel(gltf.scene, cfg.distances[0] ?? 0, 0.05);
          root.add(lod);
        }
      } catch (e) {
        console.warn(`[SanguinetQuartiersHD] ${cfg.files[0]} :`, e);
      }

      for (let lvl = 1; lvl < cfg.files.length; lvl++) {
        deferredLevels.push({ lod, cfg, lvl });
      }
    }));

    // Chargement progressif des LOD1/LOD2 strictement hors intro (bloqué par waitUnpaused tant que setLoaderPaused(true))
    (async () => {
      for (const { lod, cfg, lvl } of deferredLevels) {
        if (disposed) return;
        try {
          await waitUnpaused();
          await new Promise(r => setTimeout(r, 45));
          await waitUnpaused();
          const res = await fetcher(`/models/${cfg.files[lvl]}.glb`);
          if (!res.ok || disposed) continue;
          const buf = await res.arrayBuffer();
          if (disposed) return;
          const gltf = await new Promise((resolve, reject) => loader.parse(buf, '', resolve, reject));
          if (disposed) return;
          const [roofMats, groundMats] = await Promise.all([roofMatsPromise, groundMatsPromise]);
          if (disposed) return;
          registerScene(gltf.scene, cfg, roofMats, groundMats);
          gltf.scene.visible = false;
          lod.addLevel(gltf.scene, cfg.distances[lvl] ?? (lvl * 320), 0.05);
        } catch (e) {
          console.warn(`[SanguinetQuartiersHD] ${cfg.files[lvl]} :`, e);
        }
      }
    })();
  })();

  const dispose = () => {
    disposed = true;
    drapedMeshes.length = 0;
    drapedInst.length = 0;
    staticProps.length = 0;
    for (const g of ownedGeos) g.dispose?.();
    ownedGeos.clear();
    for (const m of ownedMats) {
      if (m.userData?.shared) continue;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
        if (m[k] && !m[k].userData?.shared) m[k].dispose?.();
      }
      m.dispose?.();
    }
    for (const t of sharedTexCache.values()) t.dispose?.();
    sharedTexCache.clear();
    ownedMats.clear();
    if (groundMatsRef) {
      for (const gm of [groundMatsRef.grass, groundMatsRef.beaurivage, groundMatsRef.sand]) {
        gm?.userData?.disposeGroundTextures?.();
        gm?.dispose?.();
      }
      groundMatsRef = null;
    }
    root.removeFromParent();
  };

  return {
    root,
    ready,
    updateLayout,
    setVisible: v => { root.visible = Boolean(v); },
    dispose,
  };
}
