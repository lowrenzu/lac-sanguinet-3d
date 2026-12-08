// Domaine Les Oréades (Yelloh! Village · 602 Chemin de Sabas, Sanguinet — 44.4954°N, 1.0774°O)
// Reconstruction 3D intégralement propulsée par les modèles GLB HQ de la Bibliothèque 3D :
//  1. Complexe central : Bâtiment L moderne toit gris-ardoise [48800,-16618], Restaurant-Bar toit tuile orange
//     [49054,-16394] / [48956,-16373], Aile Accueil [49161,-16453], voitures garées HQ & oriflammes GLB.
//  2. Parc aquatique : grand lagon turquoise courbe, îlot & cascade en rochers PBR GLB (rochers_berges_hq.glb),
//     passerelle bois GLB (passerelle_gourgue.glb), pavillon bois GLB (Chalet_Bois_Forestier), transats & parasols GLB.
//  3. Terrain multisports GLB (city_stade.glb) & aire de jeux enfants GLB (aire_jeux_toboggan.glb + aire_jeux_balancoire.glb).
//  4. Quartier Premium Solaire & ~160 parcelles IGN : 100 % vrais modèles GLB de la Bibliothèque
//     (cabanons_camping_landes_hq.glb : Cabanon_Bois_Landais, Cottage_Oceane_Terrasse, Paillote_Chaume_Landaise,
//      Cottage_Premium_Solaire, Cabanon_Rangement_Bois), tables pique-nique HQ, bancs HQ, lampadaires HQ, panneaux bois GLB
//     et arbres/haies 3D HQ (sanguinet_foliage_v2.glb via createTreeLodCluster).
import * as THREE from 'three';
import { createStaticMerger } from './staticMerge.js';
import { mergeStaticMeshesByMaterial } from './geometryBatch.js';
import { applyPoliigonPbr, getSharedCanalTileTextures } from './pbrTextures.js';
import { mountRealParkedCars, REAL_CAR_PALETTE } from './carFleetAssets.js';
import { getEzTreePrototypes, createTreeLodCluster } from './ezTreePrototypes.js';
import { createSharedGltfLoader } from './landmarks.js';
import { fetchT } from './dataLoader.js';
import { loadPack } from './retroWorldPropsV2.js';
import { loadSanguinetDecor } from './sanguinetDecors.js';
import { loadDecorModels } from './decorAssets.js';
import { isOreadesBuilding } from './buildingFilters.js';

export { isOreadesBuilding };

const CABANONS_PACK_URL = '/props_v2/cabanons_camping_landes_hq.glb';
const CHALETS_PACK_URL = '/props_v2/batiments_station_chalets_hq.glb';
const ROCKS_PACK_URL = '/props_v2/rochers_berges_hq.glb';
const MOBILIER_PACK_URL = '/props_v2/mobilier_signalisation_hq.glb';

function makePoolWaterTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 140);
  g.addColorStop(0, '#38d2ef');
  g.addColorStop(0.55, '#1ab5db');
  g.addColorStop(1, '#0c92be');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  let s = 1483;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = 'rgba(218, 250, 255, 0.24)';
    ctx.lineWidth = 1.5 + rnd() * 2;
    ctx.beginPath();
    ctx.arc(rnd() * 256, rnd() * 256, 6 + rnd() * 18, 0, Math.PI * 1.4);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeModernFacadeTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#e4e0d8';
  ctx.fillRect(0, 0, 256, 128);
  const g = ctx.createLinearGradient(0, 18, 0, 114);
  g.addColorStop(0, '#5a83a4');
  g.addColorStop(0.5, '#25425c');
  g.addColorStop(1, '#132638');
  ctx.fillStyle = g;
  ctx.fillRect(8, 18, 240, 96);
  ctx.fillStyle = 'rgba(225, 242, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(8, 40); ctx.lineTo(140, 18); ctx.lineTo(185, 18); ctx.lineTo(8, 72);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2d3748';
  for (let x = 8; x <= 248; x += 48) ctx.fillRect(x - 2, 18, 4, 96);
  ctx.fillRect(8, 18, 240, 4);
  ctx.fillRect(8, 110, 240, 4);
  ctx.fillRect(8, 62, 240, 3);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSignTex(title, sub = '', bg = '#1e3a5f', fg = '#f8fafc', accent = '#facc15') {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fg;
  ctx.font = sub ? '500 34px sans-serif' : '500 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, sub ? 48 : 64);
  if (sub) {
    ctx.fillStyle = accent;
    ctx.font = '400 22px sans-serif';
    ctx.fillText(sub, 256, 90);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function rectInfoFromPoly(pts) {
  let bestLen = 0, bestAng = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len > bestLen) {
      bestLen = len;
      bestAng = Math.atan2(-dz, dx);
    }
  }
  const ca = Math.cos(-bestAng), sa = Math.sin(-bestAng);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, z] of pts) {
    const u = x * ca - z * sa;
    const v = x * sa + z * ca;
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (v < minV) minV = v; if (v > maxV) maxV = v;
  }
  return {
    yaw: bestAng,
    len: Math.max(4.2, Math.min(12.5, maxU - minU)),
    wid: Math.max(3.2, Math.min(6.4, maxV - minV)),
  };
}

// Extrait un noeud LOD0 d'un GLB ou pack GLB, recentré en X/Z et posé au sol (min.y = 0)
function extractGroundedTemplate(sceneRoot, nodeName = null) {
  if (!sceneRoot) return null;
  const target = nodeName ? sceneRoot.getObjectByName(nodeName) : sceneRoot;
  if (!target) return null;
  target.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(target.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const group = new THREE.Group();
  group.name = nodeName || 'tpl';

  target.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    for (let a = o; a && a !== target; a = a.parent) {
      if (/LOD[1-9]/i.test(a.name || '')) return;
    }
    relMat.multiplyMatrices(invRoot, o.matrixWorld);
    const geo = o.geometry.clone();
    geo.applyMatrix4(relMat);
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  if (!group.children.length) return null;

  const box = new THREE.Box3().setFromObject(group);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  const shift = new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z);
  for (const ch of group.children) {
    ch.geometry.applyMatrix4(shift);
    ch.geometry.computeBoundingBox();
    ch.geometry.computeBoundingSphere();
  }
  return { group, size };
}

const standaloneCache = new Map();
function loadStandaloneGlb(url) {
  if (!standaloneCache.has(url)) {
    standaloneCache.set(
      url,
      fetchT(url, 'decor').then(r => r.arrayBuffer()).then(buf => new Promise((res, rej) => createSharedGltfLoader().parse(buf, '', res, rej))).then(g => g.scene || g.scenes?.[0]).catch(() => null),
    );
  }
  return standaloneCache.get(url);
}

export function createCampingOreades(scene, { buildingsData = [], sampleGroundYAt }) {
  const root = new THREE.Group();
  root.name = 'camping-les-oreades';
  scene.add(root);

  const baseGroup = new THREE.Group();
  baseGroup.name = 'OreadesBaseArchitecture';
  root.add(baseGroup);

  const hqGroup = new THREE.Group();
  hqGroup.name = 'OreadesLibraryHQ';
  root.add(hqGroup);

  let disposed = false;
  const geometries = [];
  const materials = [];
  const textures = [];
  const ownedHqGeos = [];
  const ownedHqMats = [];
  const regG = g => { geometries.push(g); return g; };
  const regM = m => { materials.push(m); return m; };
  const regT = t => { textures.push(t); return t; };

  const gyAt = (x, z) => sampleGroundYAt(x, z);
  let oreadesRealCars = null;

  const matDarkTimber = regM(new THREE.MeshStandardMaterial({ color: '#4a3c32', roughness: 0.86 }));
  const matWoodWarm = regM(new THREE.MeshStandardMaterial({ color: '#9d6836', roughness: 0.86 }));
  const matRoofLight = regM(new THREE.MeshStandardMaterial({ color: '#cfd6dc', roughness: 0.72, metalness: 0.12 }));
  const matRoofOrange = regM(new THREE.MeshStandardMaterial({ map: getSharedCanalTileTextures({ variant: 'terracotta', repeat: [3, 3], maxAniso: 8 }).map, roughness: 0.84 }));
  const matPlasterModern = regM(new THREE.MeshStandardMaterial({ color: '#e6e4de', roughness: 0.84 }));
  applyPoliigonPbr(matPlasterModern, 'stucco', { repeat: [3, 2], normalScale: 0.48, tint: '#f0eee8', roughness: 0.92, trackArr: textures });
  const matModernGlassWall = regM(new THREE.MeshStandardMaterial({ map: regT(makeModernFacadeTex()), roughness: 0.28, metalness: 0.25 }));
  const matGreyRoof = regM(new THREE.MeshStandardMaterial({ color: '#58626b', roughness: 0.80 }));
  const matSignRecept = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex('RÉCEPTION · BUREAUX', 'DOMAINE LES ORÉADES', '#1b365d', '#ffffff', '#facc15')), roughness: 0.45 }));
  const matSignResto = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex('LA TABLE DU DOMAINE', 'RESTAURANT · BAR · LAGON', '#5c2c18', '#fffbeb', '#fbbf24')), roughness: 0.45 }));
  const matSignSpa = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex('ESPACE BIEN-ÊTRE · SPA', 'LES ORÉADES', '#263849', '#f8fafc', '#38bdf8')), roughness: 0.45 }));
  const matTravertine = regM(new THREE.MeshStandardMaterial({ color: '#dfd9cc', roughness: 0.90 }));
  applyPoliigonPbr(matTravertine, 'sidewalk', { repeat: [6, 6], normalScale: 0.48, tint: '#f2eadb', roughness: 0.88, trackArr: textures });
  const matPoolWater = regM(new THREE.MeshStandardMaterial({
    map: regT(makePoolWaterTex()),
    color: '#38e2ff',
    emissive: '#0891b2',
    emissiveIntensity: 0.30,
    roughness: 0.12,
    metalness: 0.06,
  }));
  applyPoliigonPbr(matPoolWater, 'pool_tile', { repeat: [7, 5], normalScale: 0.55, tint: '#72ebff', roughness: 0.22, trackArr: textures });
  const matPoolRim = regM(new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.78 }));
  applyPoliigonPbr(matPoolRim, 'concrete_floor', { repeat: [5, 5], normalScale: 0.45, tint: '#f7f4ed', roughness: 0.84, trackArr: textures });
  const matWhite = regM(new THREE.MeshStandardMaterial({ color: '#f5f7fa', roughness: 0.58 }));
  const matFurnitureDark = regM(new THREE.MeshStandardMaterial({ color: '#333b44', roughness: 0.72 }));
  const matGreenRoof = regM(new THREE.MeshStandardMaterial({ color: '#4d8a35', roughness: 0.94 }));
  const matPlayRed = regM(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.62 }));

  const addBox = (parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) => {
    const m = new THREE.Mesh(regG(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // =========================================================================
  // 1. COMPLEXE CENTRAL SUR EMPREINTES CADASTRALES IGN (Accueil, Restaurant, Spa, Piscines)
  // =========================================================================
  const oreadesBuildings = buildingsData.filter(isOreadesBuilding);
  const coreKeys = new Set([
    '48800,-16618',
    '49054,-16394',
    '48956,-16373',
    '49161,-16453',
    '49022,-16580',
    '48750,-16458',
  ]);
  const byKey = new Map();
  for (const b of oreadesBuildings) byKey.set(`${b[0]},${b[1]}`, b);

  const extrudeIgnBuilding = (key, wallMat, roofMat, opts = {}) => {
    const b = byKey.get(key);
    if (!b) return;
    const bx = b[0] * 0.1, bz = b[1] * 0.1;
    const h = opts.height || Math.max(3.2, b[2] * 0.1);
    const pts = [];
    for (let i = 0; i < b[3].length; i += 2) pts.push([b[3][i] * 0.1, b[3][i + 1] * 0.1]);
    const baseY = Math.min(...pts.map(([dx, dz]) => gyAt(bx + dx, bz + dz))) - 0.35;

    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
    shape.closePath();

    const bodyGeo = regG(new THREE.ExtrudeGeometry(shape, { depth: h + 0.35, bevelEnabled: false }));
    bodyGeo.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, wallMat);
    body.position.set(bx, baseY, bz);
    body.castShadow = true;
    body.receiveShadow = true;
    baseGroup.add(body);

    if (opts.pitchedOrange) {
      const ri = rectInfoFromPoly(pts);
      const hx = ri.len * 0.5 + 0.65, hz = ri.wid * 0.5 + 0.65;
      const ridge = Math.max(1.4, hx - hz * 0.65);
      const yE = baseY + h + 0.30, yR = yE + 2.55;
      const v = [
        -hx, yE, -hz, hx, yE, -hz, hx, yE, hz, -hx, yE, hz,
        -ridge, yR, 0, ridge, yR, 0,
      ];
      const uvs = [0, 0, 2, 0, 2, 2, 0, 2, 0.4, 1, 1.6, 1];
      const idx = [0, 5, 1, 0, 4, 5, 2, 4, 3, 2, 5, 4, 3, 4, 0, 1, 5, 2];
      const rGeo = regG(new THREE.BufferGeometry());
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      rGeo.setIndex(idx);
      rGeo.computeVertexNormals();
      const roof = new THREE.Mesh(rGeo, roofMat);
      roof.position.set(bx, 0, bz);
      roof.rotation.y = ri.yaw;
      roof.castShadow = true;
      baseGroup.add(roof);
      addBox(baseGroup, ridge * 2 + 0.3, 0.22, 0.28, roofMat, bx, yR + 0.05, bz, 0, ri.yaw, 0);
    } else {
      const capGeo = regG(new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.45, bevelSegments: 1 }));
      capGeo.rotateX(-Math.PI / 2);
      const cap = new THREE.Mesh(capGeo, roofMat);
      cap.position.set(bx, baseY + h + 0.30, bz);
      cap.castShadow = true;
      cap.receiveShadow = true;
      baseGroup.add(cap);
    }

    if (opts.glazed) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], c = pts[(i + 1) % pts.length];
        const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz);
        if (L < 5.5) continue;
        const nx = dz / L, nz = -dx / L;
        const ry = Math.atan2(nx, nz);
        const mx = bx + (a[0] + c[0]) * 0.5 + nx * 0.14;
        const mz = bz + (a[1] + c[1]) * 0.5 + nz * 0.14;
        addBox(baseGroup, L * 0.84, Math.min(3.4, h * 0.68), 0.14, matModernGlassWall, mx, baseY + 0.35 + Math.min(1.85, h * 0.40), mz, 0, ry, 0, false);
      }
    }
  };

  extrudeIgnBuilding('48800,-16618', matPlasterModern, matGreyRoof, { height: 5.8, glazed: true });
  extrudeIgnBuilding('49054,-16394', matPlasterModern, matRoofOrange, { height: 4.8, pitchedOrange: true, glazed: true });
  extrudeIgnBuilding('48956,-16373', matDarkTimber, matGreyRoof, { height: 3.4, glazed: true });
  extrudeIgnBuilding('49161,-16453', matPlasterModern, matRoofLight, { height: 3.9, glazed: true });
  extrudeIgnBuilding('49022,-16580', matWoodWarm, matGreyRoof, { height: 3.2, glazed: true });
  extrudeIgnBuilding('48750,-16458', matPlasterModern, matRoofLight, { height: 3.1 });

  {
    const sy1 = gyAt(4916.1, -1645.3);
    addBox(baseGroup, 4.8, 1.05, 0.14, matSignRecept, 4916.5, sy1 + 3.7, -1635.8, 0, 0.28, 0);
    addBox(baseGroup, 6.2, 0.18, 2.8, matGreyRoof, 4916.5, sy1 + 3.05, -1634.6, 0, 0.28, 0);
    const barY = gyAt(4907.5, -1618.0);
    addBox(baseGroup, 0.36, 1.15, 0.36, matPlayRed, 4905.2, barY + 0.58, -1618.5, 0, 0.28, 0);
    addBox(baseGroup, 4.6, 0.10, 0.10, matWhite, 4907.5, barY + 0.96, -1617.8, 0, 0.28, 0.12);

    const sy2 = gyAt(4905.4, -1639.4);
    addBox(baseGroup, 4.6, 0.96, 0.14, matSignResto, 4900.2, sy2 + 4.2, -1645.5, 0, -0.45, 0);

    const sy3 = gyAt(4880.0, -1661.8);
    addBox(baseGroup, 5.2, 1.05, 0.14, matSignSpa, 4880.5, sy3 + 5.1, -1668.5, 0, Math.PI - 0.22, 0);

    // Dalle travertin & pergola de la terrasse du restaurant (mobilier posé via Bibliothèque GLB plus bas)
    const ty = gyAt(4896.0, -1646.5);
    addBox(baseGroup, 14.5, 0.22, 11.5, matTravertine, 4896.0, ty + 0.08, -1646.5, 0, 0.24, 0, false);
    for (const pxO of [-5.8, 0, 5.8]) {
      for (const pzO of [-4.2, 4.2]) {
        const px = 4896.0 + Math.cos(0.24) * pxO - Math.sin(0.24) * pzO;
        const pz = -1646.5 + Math.sin(0.24) * pxO + Math.cos(0.24) * pzO;
        addBox(baseGroup, 0.18, 3.1, 0.18, matFurnitureDark, px, ty + 1.6, pz, 0, 0.24, 0);
      }
    }
    for (let s = -4.0; s <= 4.0; s += 1.0) {
      addBox(baseGroup, 12.0, 0.08, 0.22, matFurnitureDark, 4896.0 - Math.sin(0.24) * s, ty + 3.15, -1646.5 + Math.cos(0.24) * s, 0, 0.24, 0);
    }

    const oreadesCars = [];
    for (let c = 0; c < 7; c++) {
      const cx = 4923.5 + c * 2.65, cz = -1631.5 + c * 0.65, cy = gyAt(cx, cz);
      oreadesCars.push({ x: cx, y: cy + 0.04, z: cz, yaw: -0.24, color: REAL_CAR_PALETTE[(c * 2) % REAL_CAR_PALETTE.length] });
    }
    oreadesRealCars = mountRealParkedCars(root, oreadesCars, {
      name: 'OreadesParkedRealCars',
      allowVan: true,
      allowSport: true,
      castShadow: true,
    });
  }

  // Bassins courbes du parc aquatique (les rochers, la passerelle, le pavillon, les transats et parasols viennent de la Bibliothèque)
  const poolX = 4882.0, poolZ = -1620.0, poolY = gyAt(poolX, poolZ);
  {
    const deckShape = new THREE.Shape();
    deckShape.moveTo(-26, -15);
    deckShape.quadraticCurveTo(0, -20, 24, -13);
    deckShape.quadraticCurveTo(28, 2, 20, 15);
    deckShape.quadraticCurveTo(-2, 19, -24, 13);
    deckShape.quadraticCurveTo(-29, 0, -26, -15);
    const deckGeo = regG(new THREE.ExtrudeGeometry(deckShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.35, bevelSegments: 1 }));
    deckGeo.rotateX(-Math.PI / 2);
    const deckMesh = new THREE.Mesh(deckGeo, matTravertine);
    deckMesh.position.set(poolX, poolY + 0.04, poolZ);
    deckMesh.receiveShadow = true;
    baseGroup.add(deckMesh);

    const lagoonShape = new THREE.Shape();
    lagoonShape.moveTo(-8, -9);
    lagoonShape.bezierCurveTo(-14, -12, -16, -2, -11, 5);
    lagoonShape.bezierCurveTo(-6, 12, 6, 13, 12, 7);
    lagoonShape.bezierCurveTo(17, 2, 15, -7, 8, -9);
    lagoonShape.bezierCurveTo(2, -10, -2, -5, -8, -9);
    const rimGeo = regG(new THREE.ExtrudeGeometry(lagoonShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.65, bevelSegments: 2 }));
    rimGeo.rotateX(-Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, matPoolRim);
    rimMesh.position.set(poolX + 2.5, poolY + 0.14, poolZ - 1.5);
    baseGroup.add(rimMesh);

    const waterGeo = regG(new THREE.ShapeGeometry(lagoonShape, 20));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMesh = new THREE.Mesh(waterGeo, matPoolWater);
    waterMesh.position.set(poolX + 2.5, poolY + 0.44, poolZ - 1.5);
    baseGroup.add(waterMesh);

    const patX = poolX + 17.5, patZ = poolZ - 3.5;
    const patRim = new THREE.Mesh(regG(new THREE.CylinderGeometry(4.4, 4.6, 0.26, 20)), matPoolRim);
    patRim.position.set(patX, poolY + 0.26, patZ);
    const patWater = new THREE.Mesh(regG(new THREE.CylinderGeometry(3.85, 3.85, 0.28, 20)), matPoolWater);
    patWater.position.set(patX, poolY + 0.30, patZ);
    baseGroup.add(patRim, patWater);

    const lapX = poolX - 16.5, lapZ = poolZ - 3.5;
    addBox(baseGroup, 7.6, 0.26, 12.6, matPoolRim, lapX, poolY + 0.25, lapZ, 0, -0.32, 0, false);
    addBox(baseGroup, 6.4, 0.30, 11.4, matPoolWater, lapX, poolY + 0.29, lapZ, 0, -0.32, 0, false);

    const vx = 4834.0, vz = -1693.5, vy = gyAt(vx, vz);
    addBox(baseGroup, 28.0, 1.15, 5.2, matDarkTimber, vx, vy + 0.55, vz, 0, -0.16, 0);
    addBox(baseGroup, 29.0, 0.28, 6.0, matGreenRoof, vx, vy + 1.25, vz, 0, -0.16, 0);

    const rx = 4942.5, rz = -1691.5, ry = gyAt(rx, rz);
    const rLawn = new THREE.Mesh(regG(new THREE.CylinderGeometry(3.4, 3.6, 0.24, 16)), matGreenRoof);
    rLawn.position.set(rx, ry + 0.12, rz);
    baseGroup.add(rLawn);
  }

  const baseMerger = createStaticMerger(baseGroup);
  baseMerger.run();

  // =========================================================================
  // 2. PRÉPARATION DES PARCELLES & ARBRES/HAIES 3D HQ (sanguinet_foliage_v2.glb)
  // =========================================================================
  const cottagePlacements = [];
  const shedPlacements = [];
  const tablePlacements = [];
  const hedgeShrubs = [];

  const solarRows = [
    [4846.0, -1652.0], [4836.5, -1653.5], [4827.0, -1655.0], [4817.5, -1656.5],
    [4848.5, -1669.5], [4839.0, -1671.0], [4829.5, -1672.5], [4820.0, -1674.0],
    [4833.0, -1685.0], [4823.5, -1686.5],
  ];
  for (const [sx, sz] of solarRows) {
    cottagePlacements.push({ x: sx, z: sz, yaw: 1.42, L: 9.2, W: 4.3, kind: 'Cottage_Premium_Solaire' });
  }

  for (let i = 0; i < oreadesBuildings.length; i++) {
    const b = oreadesBuildings[i];
    const key = `${b[0]},${b[1]}`;
    if (coreKeys.has(key)) continue;

    const bx = b[0] * 0.1, bz = b[1] * 0.1;
    if (bx > 4812 && bx < 4855 && bz > -1696 && bz < -1646) continue;
    if (bx > 4844 && bx < 4902 && bz > -1646 && bz < -1608) continue;

    const pts = [];
    for (let k = 0; k < b[3].length; k += 2) pts.push([b[3][k] * 0.1, b[3][k + 1] * 0.1]);
    const ri = rectInfoFromPoly(pts);
    const L = ri.len;
    const W = ri.wid;
    const yaw = ri.yaw;
    const hHash = Math.abs((b[0] * 31 + b[1] * 17) | 0);

    let kind;
    if (bx > 4915 && bz > -1815) {
      kind = (hHash % 5 === 0) ? 'Paillote_Chaume_Landaise'
        : (hHash % 2 === 0) ? 'Cottage_Oceane_Terrasse' : 'Cabanon_Bois_Landais';
    } else {
      const m = hHash % 4;
      kind = m === 0 ? 'Cottage_Oceane_Terrasse'
        : m === 1 ? 'Cabanon_Bois_Landais'
        : m === 2 ? 'Paillote_Chaume_Landaise'
        : 'Cottage_Premium_Solaire';
    }

    cottagePlacements.push({ x: bx, z: bz, yaw, L, W, kind });

    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const toWorldXZ = (lx, lz) => [bx + lx * cy + lz * sy, bz - lx * sy + lz * cy];

    // Haies végétales séparatives 3D (Bush_C du pack sanguinet_foliage_v2.glb)
    if (hHash % 2 === 0) {
      for (const lz of [-0.9, 1.2]) {
        const [hx, hz] = toWorldXZ(L * 0.5 + 1.0, lz);
        hedgeShrubs.push({
          x: hx, z: hz,
          h: 1.55 + (hHash % 5) * 0.10,
          r: 0.95,
          tiltX: 0, tiltZ: 0,
          yaw: yaw + (lz > 0 ? 0.4 : -0.3),
          tone: (hHash % 10) / 10,
        });
      }
    }

    // Cabanon de rangement bois GLB (1 parcelle sur 5)
    if (hHash % 5 === 0) {
      const [sx, sz] = toWorldXZ(-L * 0.5 - 1.45, -0.35);
      shedPlacements.push({ x: sx, z: sz, yaw: yaw + Math.PI * 0.5 });
    }

    // Table de pique-nique bois HQ devant 1 cottage sur 4
    if (hHash % 4 === 1) {
      const [tx, tz] = toWorldXZ(0.0, W * 0.5 + 2.95);
      tablePlacements.push({ x: tx, z: tz, yaw });
    }
  }

  // Arbres 3D HQ (Scoth_Pine_F, Scoth_Pine_B, Oak_B + haies Bush_C de sanguinet_foliage_v2.glb)
  const campTrees = [
    [4841.0, -1615.0, true, 1.18, 9101], [4860.0, -1606.0, false, 1.12, 9102],
    [4878.0, -1605.0, false, 1.05, 9111], [4924.0, -1609.0, true, 1.25, 9103],
    [4945.0, -1635.0, false, 1.15, 9104], [4928.0, -1648.0, false, 1.10, 9112],
    [4848.0, -1632.0, false, 1.08, 9113], [4810.0, -1632.0, true, 1.15, 9114],
    [4859.0, -1684.0, false, 1.25, 9105], [4868.0, -1696.0, false, 1.20, 9115],
    [4802.0, -1668.0, true, 1.15, 9106], [4805.0, -1688.0, false, 1.18, 9116],
    [4888.0, -1688.0, false, 1.30, 9117], [4895.0, -1706.0, false, 1.22, 9107],
    [4935.0, -1675.0, false, 1.12, 9118], [4955.0, -1682.0, false, 1.15, 9119],
    [4925.0, -1705.0, false, 1.18, 9108], [4960.0, -1712.0, false, 1.08, 9120],
    [4948.0, -1738.0, false, 1.15, 9121], [4918.0, -1748.0, false, 1.12, 9122],
    [4972.0, -1745.0, true, 1.15, 9123], [4985.0, -1705.0, false, 1.10, 9124],
    [4958.0, -1775.0, false, 1.20, 9125], [4922.0, -1788.0, false, 1.15, 9126],
    [4866.0, -1732.0, false, 1.22, 9127], [4838.0, -1725.0, false, 1.18, 9128],
    [4810.0, -1738.0, true, 1.18, 9109], [4866.0, -1762.0, false, 1.24, 9110],
    [4845.0, -1778.0, false, 1.22, 9129], [4886.0, -1765.0, false, 1.18, 9130],
    [4780.0, -1662.0, true, 1.20, 9131], [4765.0, -1698.0, false, 1.15, 9132],
    [4792.0, -1718.0, false, 1.15, 9133], [4755.0, -1742.0, true, 1.18, 9134],
    [4785.0, -1768.0, false, 1.15, 9135], [4822.0, -1798.0, false, 1.20, 9136],
    [4865.0, -1815.0, false, 1.22, 9137], [4905.0, -1822.0, true, 1.18, 9138],
    [4742.0, -1788.0, false, 1.15, 9139], [4715.0, -1818.0, true, 1.18, 9140],
    [4768.0, -1832.0, false, 1.15, 9141], [4805.0, -1845.0, false, 1.18, 9142],
  ];
  const pinesA = [], pinesB = [], oaks = [];
  campTrees.forEach(([tx, tz, isPine, sc, sd], idx) => {
    const item = {
      x: tx, z: tz,
      h: (isPine ? 13.5 : 10.2) * sc,
      r: (isPine ? 3.8 : 4.2) * sc,
      tiltX: ((sd % 11) - 5) * 0.006,
      tiltZ: ((sd % 7) - 3) * 0.006,
      yaw: (sd % 360) * (Math.PI / 180),
      tone: (sd % 100) / 100,
    };
    if (!isPine) oaks.push(item);
    else if (idx % 2 === 0) pinesA.push(item);
    else pinesB.push(item);
  });

  // Fleurissement rond-point Est ([4942.5, -1691.5]) avec buissons 3D HQ
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    hedgeShrubs.push({
      x: 4942.5 + Math.cos(a) * 2.0,
      z: -1691.5 + Math.sin(a) * 2.0,
      h: 1.1, r: 0.85, tiltX: 0, tiltZ: 0, yaw: a, tone: 0.5,
    });
  }

  const ez = getEzTreePrototypes();
  const oreadesTreeLod = createTreeLodCluster(root, {
    name: 'OreadesTreesHQ',
    cellSize: 220,
    shadowDist: 140,
    lod1Dist: 280,
    lod2Dist: 900,
    cullDist: 1650,
    species: [
      { proto: ez.pineA, list: pinesA, radScale: 1.08, warmBias: 0 },
      { proto: ez.pineB, list: pinesB, radScale: 1.02, warmBias: 0 },
      { proto: ez.oak, list: oaks, radScale: 1.16, warmBias: 1 },
      { proto: ez.shrub, list: hedgeShrubs, radScale: 0.90, warmBias: 1 },
    ],
  });
  oreadesTreeLod.sync(p => gyAt(p.x, p.z));

  // =========================================================================
  // 3. CHARGEMENT & FUSION STATIQUE DE TOUS LES MODÈLES GLB DE LA BIBLIOTHÈQUE
  // =========================================================================
  const placeTemplate = (tpl, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1) => {
    if (!tpl?.group) return;
    const inst = tpl.group.clone(false);
    for (const ch of tpl.group.children) {
      const m = new THREE.Mesh(ch.geometry, ch.material);
      m.castShadow = ch.castShadow;
      m.receiveShadow = ch.receiveShadow;
      inst.add(m);
    }
    inst.position.set(x, y, z);
    inst.rotation.y = yaw;
    if (sx !== 1 || sy !== 1 || sz !== 1) inst.scale.set(sx, sy, sz);
    hqGroup.add(inst);
  };

  (async () => {
    try {
      const [
        cabanonsPack,
        chaletsPack,
        rocksPack,
        mobilierPack,
        tableScene,
        benchScene,
        lampScene,
        decorGeos,
        cityStade,
        toboggan,
        balancoire,
        passerelle,
        panneauDir,
      ] = await Promise.all([
        loadPack(CABANONS_PACK_URL).catch(() => null),
        loadPack(CHALETS_PACK_URL).catch(() => null),
        loadPack(ROCKS_PACK_URL).catch(() => null),
        loadPack(MOBILIER_PACK_URL).catch(() => null),
        loadStandaloneGlb('/props_v2/table_pique_nique_hq.glb'),
        loadStandaloneGlb('/props_v2/banc_bois_parc_hq.glb'),
        loadStandaloneGlb('/props_v2/lampadaire_parc_hq.glb'),
        loadDecorModels().catch(() => ({})),
        loadSanguinetDecor('city_stade').catch(() => null),
        loadSanguinetDecor('aire_jeux_toboggan').catch(() => null),
        loadSanguinetDecor('aire_jeux_balancoire').catch(() => null),
        loadSanguinetDecor('passerelle_gourgue').catch(() => null),
        loadSanguinetDecor('panneau_sentier_gourgue').catch(() => null),
      ]);
      if (disposed) return;

      const cottageTpls = {
        Cabanon_Bois_Landais: extractGroundedTemplate(cabanonsPack, 'Cabanon_Bois_Landais'),
        Cottage_Oceane_Terrasse: extractGroundedTemplate(cabanonsPack, 'Cottage_Oceane_Terrasse'),
        Paillote_Chaume_Landaise: extractGroundedTemplate(cabanonsPack, 'Paillote_Chaume_Landaise'),
        Cottage_Premium_Solaire: extractGroundedTemplate(cabanonsPack, 'Cottage_Premium_Solaire'),
      };
      const shedTpl = extractGroundedTemplate(cabanonsPack, 'Cabanon_Rangement_Bois');
      const pavilionTpl = extractGroundedTemplate(chaletsPack, 'Chalet_Bois_Forestier');
      const rockBigTpl = extractGroundedTemplate(rocksPack, 'RockB_01');
      const rockMidTpl = extractGroundedTemplate(rocksPack, 'ShoreRock_G');
      const flagRedTpl = extractGroundedTemplate(mobilierPack, 'Flag_Red');
      const flagYelTpl = extractGroundedTemplate(mobilierPack, 'Flag_Yellow');
      const tableTpl = extractGroundedTemplate(tableScene);
      const benchTpl = extractGroundedTemplate(benchScene);
      const lampTpl = extractGroundedTemplate(lampScene);

      for (const tpl of [
        ...Object.values(cottageTpls), shedTpl, pavilionTpl, rockBigTpl, rockMidTpl,
        flagRedTpl, flagYelTpl, tableTpl, benchTpl, lampTpl,
      ]) {
        if (!tpl) continue;
        for (const ch of tpl.group.children) {
          ownedHqGeos.push(ch.geometry);
        }
      }

      // A) ~170 cottages & chalets de camping GLB calés sur les empreintes exactes IGN
      for (const c of cottagePlacements) {
        const tpl = cottageTpls[c.kind] || cottageTpls.Cabanon_Bois_Landais;
        if (!tpl) continue;
        const sx = THREE.MathUtils.clamp(c.L / Math.max(4.0, tpl.size.x * 0.92), 0.78, 1.24);
        const sz = THREE.MathUtils.clamp((c.W + 2.35) / Math.max(4.0, tpl.size.z), 0.78, 1.20);
        const sy = THREE.MathUtils.clamp(0.5 * (sx + sz), 0.90, 1.12);
        // Décale légèrement l'origine pour centrer le corps habitable sur l'empreinte IGN et ouvrir la terrasse devant
        const offZ = -0.85 * sz;
        const wx = c.x + Math.sin(c.yaw) * offZ;
        const wz = c.z + Math.cos(c.yaw) * offZ;
        placeTemplate(tpl, wx, gyAt(c.x, c.z) - 0.03, wz, c.yaw, sx, sy, sz);
      }

      // B) Cabanons de jardin en pin GLB
      if (shedTpl) {
        for (const s of shedPlacements) {
          placeTemplate(shedTpl, s.x, gyAt(s.x, s.z) - 0.02, s.z, s.yaw, 1, 1, 1);
        }
      }

      // C) Tables de pique-nique HQ (parcelles + terrasse du restaurant)
      if (tableTpl) {
        for (const t of tablePlacements) {
          placeTemplate(tableTpl, t.x, gyAt(t.x, t.z), t.z, t.yaw, 0.92, 0.92, 0.92);
        }
        for (const [ix, iz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
          const px = 4896.0 + ix * 3.4, pz = -1646.5 + iz * 2.9;
          placeTemplate(tableTpl, px, gyAt(px, pz) + 0.16, pz, 0.24, 0.90, 0.90, 0.90);
        }
      }

      // D) Bancs de parc bois patiné HQ (abords aire de jeux, city-stade & allée centrale)
      if (benchTpl) {
        for (const [bx, bz, byaw] of [
          [4933.0, -1626.0, 0.25], [4941.5, -1625.0, 0.25],
          [4816.0, -1616.8, -0.18], [4902.2, -1642.0, 1.55], [4938.5, -1691.5, 1.4],
        ]) {
          placeTemplate(benchTpl, bx, gyAt(bx, bz), bz, byaw, 1, 1, 1);
        }
      }

      // E) Lampadaires de promenade HQ le long des allées du domaine
      if (lampTpl) {
        const lampPts = [
          [4901.0, -1622.0], [4903.5, -1650.0], [4904.8, -1678.0], [4907.0, -1706.0], [4908.0, -1732.0],
          [4835.0, -1744.0], [4862.0, -1739.0], [4888.0, -1735.0], [4928.0, -1732.0], [4956.0, -1730.0],
          [4942.0, -1662.0], [4942.0, -1680.0], [4932.0, -1696.0], [4952.0, -1696.0],
          [4856.0, -1656.0], [4854.0, -1678.0], [4812.0, -1664.0], [4812.0, -1688.0],
          [4836.0, -1775.0], [4868.0, -1784.0], [4900.0, -1792.0], [4780.0, -1725.0], [4782.0, -1755.0],
        ];
        for (const [lx, lz] of lampPts) {
          placeTemplate(lampTpl, lx, gyAt(lx, lz), lz, 0, 0.76, 0.76, 0.76);
        }
      }

      // F) Oriflammes d'entrée GLB le long du Chemin de Sabas
      for (const [idx, [fx, fz]] of [[4895.0, -1601.5], [4900.5, -1599.8], [4906.0, -1598.0]].entries()) {
        const ftpl = idx === 1 ? flagRedTpl : flagYelTpl;
        if (ftpl) placeTemplate(ftpl, fx, gyAt(fx, fz), fz, 0.35, 1, 1, 1);
      }

      // G) Pavillon bois du parc aquatique + rochers PBR de l'îlot & de la cascade
      if (pavilionTpl) {
        placeTemplate(pavilionTpl, 4844.5, gyAt(4844.5, -1637.5), -1637.5, 0.45, 0.88, 0.88, 0.88);
      }
      if (rockBigTpl || rockMidTpl) {
        const rA = rockBigTpl || rockMidTpl;
        const rB = rockMidTpl || rockBigTpl;
        placeTemplate(rA, poolX + 2.5, poolY + 0.16, poolZ - 2.0, 0.4, 1.35, 0.75, 1.35);
        placeTemplate(rA, poolX + 10.5, poolY + 0.14, poolZ + 4.2, 1.1, 1.25, 1.15, 1.25);
        placeTemplate(rB, poolX + 12.0, poolY + 0.14, poolZ + 3.0, 2.3, 1.05, 0.95, 1.05);
        placeTemplate(rB, poolX + 9.2, poolY + 0.14, poolZ + 5.0, -0.7, 0.95, 0.85, 0.95);
      }

      // H) Décors patrimoniaux GLB : City-stade, Aire de jeux enfants, Passerelle bois du lagon & Panneaux bois
      if (cityStade) {
        cityStade.position.set(4816.0, gyAt(4816.0, -1610.0) + 0.02, -1610.0);
        cityStade.rotation.y = -0.18;
        hqGroup.add(cityStade);
      }
      if (toboggan) {
        toboggan.position.set(4934.6, gyAt(4934.6, -1620.8) + 0.02, -1620.8);
        toboggan.rotation.y = 0.25;
        hqGroup.add(toboggan);
      }
      if (balancoire) {
        balancoire.position.set(4940.2, gyAt(4940.2, -1618.8) + 0.02, -1618.8);
        balancoire.rotation.y = -0.42;
        hqGroup.add(balancoire);
      }
      if (passerelle) {
        const pBox = new THREE.Box3().setFromObject(passerelle);
        const pLen = Math.max(2.0, pBox.max.x - pBox.min.x, pBox.max.z - pBox.min.z);
        const pScale = 6.4 / pLen;
        passerelle.scale.setScalar(pScale);
        passerelle.position.set(poolX - 1.8, poolY + 0.36, poolZ - 4.2);
        passerelle.rotation.y = 0.55;
        hqGroup.add(passerelle);
      }
      if (panneauDir) {
        for (const [sx, sz, ry] of [[4906.0, -1668.0, -0.45], [4907.5, -1732.5, 0.12], [4942.0, -1684.5, -0.85]]) {
          const pClone = sx === 4906.0 ? panneauDir : panneauDir.clone();
          pClone.position.set(sx, gyAt(sx, sz), sz);
          pClone.rotation.y = ry;
          hqGroup.add(pClone);
        }
      }

      // I) Transats & parasols GLB du pack Décors (plage du lagon & bassin chauffé)
      const decorMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
      ownedHqMats.push(decorMat);
      const addDecorGeo = (geo, x, y, z, yaw = 0, sc = 1) => {
        if (!geo) return;
        const m = new THREE.Mesh(geo, decorMat);
        m.position.set(x, y, z);
        m.rotation.y = yaw;
        if (sc !== 1) m.scale.setScalar(sc);
        m.castShadow = true;
        m.receiveShadow = true;
        hqGroup.add(m);
      };
      const lapX = poolX - 16.5, lapZ = poolZ - 3.5;
      for (let i = 0; i < 9; i++) {
        addDecorGeo(decorGeos.transat, poolX - 10 + i * 2.5, poolY + 0.25, poolZ + 12.2, 0.05);
        if (i % 3 === 1) {
          addDecorGeo(decorGeos.parasol_ouvert_ocre, poolX - 10 + i * 2.5, poolY + 0.25, poolZ + 13.4, i * 0.7);
        }
      }
      for (let i = 0; i < 6; i++) {
        addDecorGeo(decorGeos.transat, lapX - 5.2, poolY + 0.25, lapZ - 4.5 + i * 1.9, Math.PI * 0.5 - 0.32);
        if (i % 2 === 0) {
          addDecorGeo(decorGeos.parasol_ouvert_bleu, lapX - 6.2, poolY + 0.25, lapZ - 4.5 + i * 1.9, i * 0.9);
        }
      }

      // Fusion statique globale par matériau : ~300 objets GLB -> ~14 draw calls GPU !
      const batch = mergeStaticMeshesByMaterial(hqGroup);
      for (const g of batch.createdGeometries) ownedHqGeos.push(g);
    } catch (e) {
      console.warn('[CampingOreades] chargement GLB Bibliothèque :', e);
    }
  })();

  const setVisible = v => { root.visible = Boolean(v); };
  const dispose = () => {
    disposed = true;
    oreadesRealCars?.dispose();
    oreadesTreeLod?.dispose();
    baseMerger.dispose();
    for (const g of ownedHqGeos) if (g && !g.userData?.shared) g.dispose();
    for (const m of ownedHqMats) if (m && !m.userData?.shared) m.dispose();
    for (const m of materials) if (m) m.userData.disposed = true;
    for (const g of geometries) if (g && !g.userData?.shared) g.dispose();
    for (const m of materials) if (m && !m.userData?.shared) m.dispose();
    for (const t of textures) if (t && !t.userData?.shared) t.dispose();
  };

  return { root, setVisible, dispose };
}
