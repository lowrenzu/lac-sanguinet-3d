// Sanguinet Ville HD — Commerces réels, Supermarché Intermarché SUPER, Bars, Boutiques,
// Jardins & Lampadaires urbains lumineux (calés 1:1 sur les emprises IGN et Google Maps / Street View).
// - 400 Av. des Grands Lacs [45683,-1017] : Intermarché SUPER + Station-Service 24/24 + Drive + Parking & Abris chariots
// - 421 Av. des Grands Lacs [45312,-1372] : Le Kiosque à Pizzas
// - 128 Av. des Grands Lacs [48619,-2679] : La Boutique de Sanguinet (Pêche & Plage)
// - 132 Av. des Grands Lacs [48453,-2525] : Flo'Rilège de Saveurs (Restaurant & Terrasse)
// - 167 Av. des Grands Lacs [48140,-2108] : Le Bargaim (Bar · Tabac · Presse · Cave + carotte Tabac)
// - 196 Av. des Grands Lacs [48083,-1682] : Le Fournil de Losa (Boulangerie · Pâtisserie)
// - 269 Av. des Grands Lacs [47851,-1383] : Fleuriste Lemoine & Madison Coiffure
// - Galerie des Grands Lacs [47714,-1662] : Glacier du Lac · Surf & Vélos · Agence des Lacs · Cave Landaise
// - Lampadaires urbains lumineux instanciés le long de toute l'Avenue des Grands Lacs (2 draw calls).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyPoliigonPbr, getSharedCanalTileTextures, getSharedLampGlowTexture, getSharedHedgeTexture } from './pbrTextures.js';
import {
  enhanceGameWallMaterial,
  enhanceGameRoofMaterial,
  enhanceGameGlassMaterial,
  enhanceGameHedgeMaterial,
  getSharedShutterTextures,
  getSharedCladdingTextures,
  getSharedGroundAoMaterial,
} from './gameBuildingShaders.js';
import { getLeafTexture, getBarkTexture } from './ezTreeTextures.js';
import { fillBeaurivageTree } from './foliageTreeUpgrade.js';
import { createStaticMerger } from './staticMerge.js';
import { mountRealParkedCars } from './carFleetAssets.js';
import { mountIntermarcheStationPropsV2 } from './retroWorldPropsV2.js';
import {
  SANGUINET_VILLE_CENTER,
  isSanguinetVilleBuilding,
  isMuseeDuLacBuilding,
  isCafeDuLacBuilding,
  isSanguinetCenterBuilding,
  isPlaceMairieBuilding,
  isSanguinetPatrimoineBuilding,
  isRueGrandsLacsBuilding,
  isRueEgliseBuilding,
  isExtraCenterBuilding,
} from './buildingFilters.js';
export { SANGUINET_VILLE_CENTER, isSanguinetVilleBuilding };

function makeGlowSign(text, bgHex, fgHex, sub = '', borderHex = 'rgba(255,255,255,0.28)') {
  const W = 512, H = 128;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, W - 8, H - 8);
  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = sub ? '900 40px Inter, system-ui, sans-serif' : '900 48px Inter, system-ui, sans-serif';
  ctx.fillText(text, W / 2, sub ? H * 0.39 : H * 0.52);
  if (sub) {
    ctx.font = '700 21px Inter, system-ui, sans-serif';
    ctx.globalAlpha = 0.94;
    ctx.fillText(sub, W / 2, H * 0.78);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function makeFuelTotemTex() {
  const W = 256, H = 512;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#cc1622';
  ctx.fillRect(0, 0, W, 118);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 30px Inter, system-ui, sans-serif';
  ctx.fillText('Intermarché', W / 2, 46);
  ctx.font = '800 22px Inter, system-ui, sans-serif';
  ctx.fillText('STATION 24/24', W / 2, 88);
  const rows = [
    ['SP95-E10', '1.749', '#22c55e', 175],
    ['SP98',     '1.839', '#38bdf8', 250],
    ['GAZOLE',   '1.669', '#facc15', 325],
    ['E85',      '0.849', '#fb923c', 400],
  ];
  for (const [label, price, col, y] of rows) {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(18, y - 26, W - 36, 52);
    ctx.textAlign = 'left';
    ctx.fillStyle = col;
    ctx.font = '800 20px Inter, system-ui, sans-serif';
    ctx.fillText(label, 28, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 26px monospace';
    ctx.fillText(price, W - 28, y);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildHippedRoofGeo(w, d, peakH) {
  const hw = w * 0.5, hd = d * 0.5;
  const ridgeX = w >= d;
  const rH = Math.max(0.25, Math.abs(w - d) * 0.5);
  const p0 = [-hw, 0, -hd], p1 = [hw, 0, -hd], p2 = [hw, 0, hd], p3 = [-hw, 0, hd];
  const rA = ridgeX ? [-rH, peakH, 0] : [0, peakH, -rH];
  const rB = ridgeX ? [rH, peakH, 0] : [0, peakH, rH];
  const pos = [], uv = [];
  const pushTri = (a, b, c) => {
    pos.push(...a, ...b, ...c);
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    const useX = Math.abs(e1x * e2y - e1y * e2x) >= Math.abs(e1y * e2z - e1z * e2y);
    for (const p of [a, b, c]) uv.push((useX ? p[0] : p[2]) * 0.24, Math.hypot(useX ? p[2] : p[0], p[1]) * 0.24);
  };
  if (ridgeX) {
    pushTri(p0, rA, rB); pushTri(p0, rB, p1);
    pushTri(p2, rB, rA); pushTri(p2, rA, p3);
    pushTri(p3, rA, p0); pushTri(p1, rB, p2);
  } else {
    pushTri(p3, p0, rA); pushTri(p3, rA, rB);
    pushTri(p1, p2, rB); pushTri(p1, rB, rA);
    pushTri(p0, p1, rA); pushTri(p2, p3, rB);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

export function createSanguinetVilleHD(parentGroup, { sampleGroundYAt, roadsData = null, buildingsData = null, maxAniso = 8 }) {
  const root = new THREE.Group();
  root.name = 'SanguinetVilleHD';
  parentGroup.add(root);

  const owned = [];
  const reg = r => { owned.push(r); return r; };
  const nightUniform = { value: 0 };

  const matRoof = enhanceGameRoofMaterial(reg(new THREE.MeshStandardMaterial({
    map: getSharedCanalTileTextures({ variant: 'warm', repeat: [1, 1], maxAniso }).map,
    bumpMap: getSharedCanalTileTextures({ variant: 'warm', repeat: [1, 1], maxAniso }).bumpMap,
    bumpScale: 0.13,
    roughness: 0.84,
  })), { key: 'ville-roof' });
  const matRidge = reg(new THREE.MeshStandardMaterial({ color: '#c48d6f', roughness: 0.86 }));
  const shutterTex = getSharedShutterTextures(maxAniso);
  const claddingTex = getSharedCladdingTextures(maxAniso);

  const M = {
    white:      reg(new THREE.MeshStandardMaterial({ color: '#f4f0e8', roughness: 0.88 })),
    cream:      reg(new THREE.MeshStandardMaterial({ color: '#ebe0cb', roughness: 0.88 })),
    sand:       reg(new THREE.MeshStandardMaterial({ color: '#dfcca8', roughness: 0.88 })),
    sage:       reg(new THREE.MeshStandardMaterial({ color: '#d6dfd0', roughness: 0.88 })),
    cladding:   enhanceGameWallMaterial(reg(new THREE.MeshStandardMaterial({ color: '#e6eaef', map: claddingTex.map, bumpMap: claddingTex.bumpMap, bumpScale: 0.08, roughness: 0.50, metalness: 0.28 })), { grain: 0.10, mottle: 0.14, streaks: 0.16, underAo: 0.34, bump: 0.14, key: 'ville-clad' }),
    redSuper:   reg(new THREE.MeshStandardMaterial({ color: '#cc1622', roughness: 0.42, metalness: 0.12 })),
    anthracite: reg(new THREE.MeshStandardMaterial({ color: '#2b313a', roughness: 0.48, metalness: 0.42 })),
    steel:      reg(new THREE.MeshStandardMaterial({ color: '#b8c0c8', roughness: 0.42, metalness: 0.65 })),
    glass:      enhanceGameGlassMaterial(reg(new THREE.MeshStandardMaterial({ color: '#203b4f', roughness: 0.07, metalness: 0.18, envMapIntensity: 2.2 })), { variant: 'shopfront', nightUniform, key: 'ville-glass' }).mat,
    warmGlass:  reg(new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 0.42, roughness: 0.22 })),
    parking:    reg(new THREE.MeshStandardMaterial({ color: '#6b7078', roughness: 0.86 })),
    paving:     reg(new THREE.MeshStandardMaterial({ color: '#ded8ce', roughness: 0.90 })),
    wood:       reg(new THREE.MeshStandardMaterial({ color: '#b88e62', roughness: 0.84 })),
    rattan:     reg(new THREE.MeshStandardMaterial({ color: '#c8a882', roughness: 0.84 })),
    hedge:      enhanceGameHedgeMaterial(reg(new THREE.MeshStandardMaterial({ map: getSharedHedgeTexture({ repeat: [3, 1.5], maxAniso }), color: '#92b47c', roughness: 0.92 })), { key: 'ville-hedge' }),
    flowerRed:  reg(new THREE.MeshStandardMaterial({ color: '#b84256', roughness: 0.86 })),
    flowerPurp: reg(new THREE.MeshStandardMaterial({ color: '#7d62a8', roughness: 0.86 })),
    shBlue:     reg(new THREE.MeshStandardMaterial({ color: '#5c94c8', map: shutterTex.map, bumpMap: shutterTex.bumpMap, bumpScale: 0.055, roughness: 0.58 })),
    shGreen:    reg(new THREE.MeshStandardMaterial({ color: '#255c3e', map: shutterTex.map, bumpMap: shutterTex.bumpMap, bumpScale: 0.055, roughness: 0.58 })),
    shBurgundy: reg(new THREE.MeshStandardMaterial({ color: '#862432', map: shutterTex.map, bumpMap: shutterTex.bumpMap, bumpScale: 0.055, roughness: 0.58 })),
    paintWhite: reg(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.70 })),
    evGreen:    reg(new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.55 })),
    pmrBlue:    reg(new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.65 })),
    tabacRed:   reg(new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 0.65, roughness: 0.35 })),
    carTire:    reg(new THREE.MeshStandardMaterial({ color: '#1b1e22', roughness: 0.88 })),
    car1:       reg(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.30, metalness: 0.45 })),
    car2:       reg(new THREE.MeshStandardMaterial({ color: '#254b78', roughness: 0.28, metalness: 0.52 })),
    car3:       reg(new THREE.MeshStandardMaterial({ color: '#9e262e', roughness: 0.30, metalness: 0.48 })),
    car4:       reg(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.30, metalness: 0.54 })),
    car5:       reg(new THREE.MeshStandardMaterial({ color: '#1f7a5a', roughness: 0.30, metalness: 0.46 })),
  };

  // Application des vrais packs PBR Poliigon optimisés + shaders GTA 6
  for (const [m, tint] of [[M.white, '#f4f0e8'], [M.cream, '#ebe0cb'], [M.sand, '#dfcca8'], [M.sage, '#d6dfd0']]) {
    applyPoliigonPbr(m, 'stucco', { repeat: [4.5, 2.5], maxAniso, normalScale: 0.34, tint, roughness: 0.90, trackArr: owned });
    enhanceGameWallMaterial(m, { grain: 0.12, mottle: 0.18, streaks: 0.20, underAo: 0.38, bump: 0.14, key: 'ville-stucco' });
  }
  applyPoliigonPbr(M.parking, 'gt:weathered_tarmac', { repeat: [5, 5], maxAniso, normalScale: 0.70, tint: '#c8cdd6', roughness: 0.94, trackArr: owned });
  applyPoliigonPbr(M.paving, 'gt:plaza_cobble', { repeat: [3.5, 3.5], maxAniso, normalScale: 0.85, tint: '#f2ece0', roughness: 0.96, trackArr: owned });
  enhanceGameWallMaterial(M.paving, { grain: 0.07, mottle: 0.10, streaks: 0.03, underAo: 0.12, bump: 0.08, key: 'ville-paving' });
  applyPoliigonPbr(M.steel, 'steel_galva', { repeat: [2, 2], maxAniso, normalScale: 0.35, tint: '#d4dae0', roughness: 0.46, trackArr: owned });
  applyPoliigonPbr(M.rattan, 'rattan', { repeat: [2, 2], maxAniso, normalScale: 0.62, tint: '#ead8c0', roughness: 0.84, trackArr: owned });
  applyPoliigonPbr(M.wood, 'wood_shingle', { repeat: [3, 2], maxAniso, normalScale: 0.62, tint: '#cea478', roughness: 0.86, trackArr: owned });

  const unitBox = reg(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = reg(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
  const aoPlaneGeo = reg(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const groundAoMat = getSharedGroundAoMaterial();
  const addAoPad = (g, w, d, x = 0, z = 0, y = 0.045) => {
    const ao = new THREE.Mesh(aoPlaneGeo, groundAoMat);
    ao.scale.set(w, 1, d);
    ao.position.set(x, y, z);
    ao.matrixAutoUpdate = false;
    ao.updateMatrix();
    g.add(ao);
    return ao;
  };
  const placed = [];
  const externalProps = [];
  const asyncGroups = [];

  const addBox = (g, w, h, d, mat, x, y, z, cast = true) => {
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    g.add(m);
    return m;
  };

  const addSign = (g, w, h, x, y, z, text, bg, fg, sub = '', rotY = 0, glow = 0.36) => {
    const tex = reg(makeGlowSign(text, bg, fg, sub));
    const mat = reg(new THREE.MeshStandardMaterial({
      map: tex,
      emissive: '#fff8ec',
      emissiveMap: tex,
      emissiveIntensity: glow * 0.38,
      roughness: 0.36,
    }));
    const frame = new THREE.Mesh(unitBox, M.anthracite);
    frame.scale.set(w + 0.14, h + 0.14, 0.14);
    frame.position.set(x, y, z - 0.02);
    if (rotY) frame.rotation.y = rotY;
    frame.matrixAutoUpdate = false; frame.updateMatrix();
    g.add(frame);
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, 0.10);
    m.position.set(x, y, z + 0.01);
    if (rotY) m.rotation.y = rotY;
    m.matrixAutoUpdate = false; m.updateMatrix();
    g.add(m);
    return m;
  };

  const villeCarSpecs = [];
  const _villeCarPos = new THREE.Vector3();
  const addCar = (g, x, z, ry, bodyMat) => {
    villeCarSpecs.push({
      g,
      lx: x,
      ly: 0.135,
      lz: z,
      lry: ry,
      color: bodyMat?.color ? bodyMat.color.getHex() : 0xe2e8f0,
    });
  };

  const addParasolTable = (g, x, z, canopyMat) => {
    const leg = new THREE.Mesh(unitCyl, M.anthracite);
    leg.scale.set(0.07, 2.25, 0.07); leg.position.set(x, 1.12, z);
    leg.matrixAutoUpdate = false; leg.updateMatrix(); g.add(leg);
    const tbl = new THREE.Mesh(unitCyl, M.rattan);
    tbl.scale.set(0.92, 0.07, 0.92); tbl.position.set(x, 0.78, z);
    tbl.matrixAutoUpdate = false; tbl.updateMatrix(); g.add(tbl);
    const top = new THREE.Mesh(unitCyl, canopyMat);
    top.scale.set(2.35, 0.14, 2.35); top.position.set(x, 2.28, z);
    top.castShadow = true; top.matrixAutoUpdate = false; top.updateMatrix(); g.add(top);
  };

  const colliders = [];
  const addLocalCollider = (g, lx, lz, r, kind = 'pole') => {
    const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
    colliders.push({ x: g.position.x + lx * c + lz * s, z: g.position.z - lx * s + lz * c, r, kind });
  };

  const makePlace = (x, z, yaw, fn) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    fn(g);
    root.add(g);
    placed.push({ obj: g, x, z, yOff: 0.02 });
    return g;
  };

  const addShopBuilding = (x, z, yaw, w, d, h, wallMat, shutterMat, fn) => {
    makePlace(x, z, yaw, g => {
      addAoPad(g, w + 2.4, d + 2.4, 0, 0, 0.045);
      addBox(g, w + 0.3, 0.8, d + 0.3, M.paving, 0, -0.38, 0, false);
      addBox(g, w + 0.16, 0.48, d + 0.16, M.paving, 0, 0.24, 0, false);
      addBox(g, w, h, d, wallMat, 0, h * 0.5, 0);
      addBox(g, w + 0.34, 0.16, d + 0.34, M.paving, 0, h - 0.08, 0, false);
      addBox(g, w + 0.72, 0.14, d + 0.72, M.white, 0, h + 0.05, 0, false);
      const rGeo = reg(buildHippedRoofGeo(w + 0.76, d + 0.76, 1.75));
      const rMesh = new THREE.Mesh(rGeo, matRoof);
      rMesh.position.set(0, h + 0.11, 0);
      rMesh.castShadow = true; rMesh.receiveShadow = true;
      rMesh.matrixAutoUpdate = false; rMesh.updateMatrix();
      g.add(rMesh);
      const rLen = Math.max(0.5, Math.abs(w - d));
      addBox(g, w >= d ? rLen + 0.3 : 0.22, 0.16, w >= d ? 0.22 : rLen + 0.3, matRidge, 0, h + 1.86, 0, false);
      // Fenêtres R+1 détaillées avec tableau sombre, linteau/appui & volets à persiennes
      if (h > 5.0) {
        const cols = Math.max(2, Math.min(6, Math.round(w / 3.4)));
        const span = Math.max(2.0, w - 2.6);
        for (let c = 0; c < cols; c++) {
          const wx = cols === 1 ? 0 : -span * 0.5 + (c / (cols - 1)) * span;
          for (const sz of [d * 0.5 + 0.03, -d * 0.5 - 0.03]) {
            const sgn = sz > 0 ? 1 : -1;
            addBox(g, 1.08, 1.30, 0.05, M.anthracite, wx, h - 1.55, sz - sgn * 0.01, false);
            addBox(g, 1.24, 1.44, 0.05, M.white, wx, h - 1.55, sz, false);
            addBox(g, 1.32, 0.13, 0.14, M.paving, wx, h - 0.84, sz + sgn * 0.04, false);
            addBox(g, 1.32, 0.10, 0.16, M.paving, wx, h - 2.24, sz + sgn * 0.05, false);
            addBox(g, 1.00, 1.24, 0.08, M.glass, wx, h - 1.55, sz + sgn * 0.025, false);
            if (shutterMat) {
              addBox(g, 0.44, 1.24, 0.065, shutterMat, wx - 0.76, h - 1.55, sz + sgn * 0.04, false);
              addBox(g, 0.44, 1.24, 0.065, shutterMat, wx + 0.76, h - 1.55, sz + sgn * 0.04, false);
            }
          }
        }
      }
      fn(g, w, d, h);
    });
  };

  // =========================================================================
  // 1. SUPERMARCHÉ INTERMARCHÉ SUPER SANGUINET (400 Av. des Grands Lacs)
  //    [45683,-1017] · 50 m × 40 m + Parking, Station-Service 24/24, Drive & Chariots
  // =========================================================================
  makePlace(4568.3, -101.7, 0.59, g => {
    const W = 48.0, D = 38.0, H = 6.8;
    addAoPad(g, W + 3.2, D + 3.2, 0, 0, 0.045);
    // Bâtiment supermarché bardage nervuré + soubassement anthracite + bandeaux + blocs HVAC + entrée vitrée
    addBox(g, W, H, D, M.cladding, 0, H * 0.5, 0);
    addBox(g, W + 0.25, 0.85, D + 0.25, M.anthracite, 0, 0.425, 0, false);
    addBox(g, W + 0.4, 1.35, D + 0.4, M.anthracite, 0, H - 0.55, 0, false);
    addBox(g, W + 0.6, 0.55, D + 0.6, M.redSuper, 0, H + 0.20, 0, false);
    // Groupes HVAC techniques sur toiture terrasse & façade technique droite
    for (const hx of [-12, 0, 12]) {
      addBox(g, 3.2, 1.15, 2.2, M.steel, hx, H + 0.58, -6.0);
      addBox(g, 2.4, 0.85, 0.14, M.anthracite, hx, H + 0.58, -4.88, false);
    }
    // Sas d'entrée principal vitré + meneaux + auvent rouge + grande enseigne lumineuse Intermarché SUPER
    addBox(g, 14.5, 4.2, 2.6, M.anthracite, -4.0, 2.1, D * 0.5 + 1.2);
    addBox(g, 12.2, 3.4, 0.14, M.glass, -4.0, 1.75, D * 0.5 + 2.52, false);
    for (const mx of [-8.0, -5.4, -2.6, 0.0]) {
      addBox(g, 0.10, 3.5, 0.20, M.anthracite, mx, 1.75, D * 0.5 + 2.54, false);
    }
    addBox(g, 18.0, 0.32, 3.6, M.redSuper, -4.0, 4.35, D * 0.5 + 1.8);
    addSign(g, 16.5, 2.2, -4.0, 5.85, D * 0.5 + 0.42, 'Intermarché', '#cc1622', '#ffffff', 'SUPER · SANGUINET');
    // Auvent DRIVE côté gauche (-X)
    addBox(g, 11.0, 0.26, 6.2, M.redSuper, -W * 0.5 + 6.5, 3.9, D * 0.5 + 3.2);
    for (const px of [-W * 0.5 + 1.8, -W * 0.5 + 11.2]) {
      addBox(g, 0.28, 3.85, 0.28, M.steel, px, 1.92, D * 0.5 + 5.8);
      addLocalCollider(g, px, D * 0.5 + 5.8, 0.24, 'pole');
    }
    addSign(g, 8.2, 1.1, -W * 0.5 + 6.5, 4.55, D * 0.5 + 6.32, 'DRIVE 24/24', '#16a34a', '#ffffff', 'RETRAIT COURSES');

    // Grand parking bitumé devant le supermarché (56 m × 26 m) + places + PMR + bornes VE + abris chariots
    const pZ = D * 0.5 + 15.5;
    addBox(g, 58.0, 0.12, 27.0, M.parking, 2.0, 0.06, pZ, false);
    // Parvis piéton pavé devant la façade
    addBox(g, W + 4.0, 0.15, 4.2, M.paving, 0, 0.08, D * 0.5 + 2.2, false);
    // 2 rangées de places blanches + 10 voitures stationnées
    const carMats = [M.car1, M.car2, M.car3, M.car4, M.car5];
    for (let r = 0; r < 2; r++) {
      const rz = D * 0.5 + 9.2 + r * 11.5;
      for (let s = 0; s <= 12; s++) {
        addBox(g, 0.11, 0.02, 4.8, M.paintWhite, -21.0 + s * 2.9, 0.135, rz, false);
      }
      for (const ci of [0, 2, 4, 6, 9]) {
        addCar(g, -19.55 + ci * 2.9, rz, (ci + r) % 2 === 0 ? 0.04 : Math.PI - 0.04, carMats[(ci + r) % carMats.length]);
      }
    }
    // 2 places PMR bleues + 2 bornes de recharge électrique vertes
    for (const bx of [-10.0, -7.0]) addBox(g, 2.6, 0.025, 4.6, M.pmrBlue, bx, 0.14, D * 0.5 + 9.2, false);
    for (const ex of [8.5, 11.5]) {
      addBox(g, 2.6, 0.025, 4.6, M.evGreen, ex, 0.14, D * 0.5 + 9.2, false);
      addBox(g, 0.36, 1.45, 0.28, M.evGreen, ex, 0.80, D * 0.5 + 6.7);
      addLocalCollider(g, ex, D * 0.5 + 6.7, 0.28, 'pole');
    }
    // 2 abris chariots métalliques vitrés sur le parking
    for (const cx of [-12.0, 4.0]) {
      addBox(g, 2.6, 2.15, 4.4, M.glass, cx, 1.15, D * 0.5 + 15.0, false);
      addBox(g, 2.8, 0.14, 4.6, M.redSuper, cx, 2.25, D * 0.5 + 15.0);
      addLocalCollider(g, cx, D * 0.5 + 15.0, 1.35, 'structure');
    }

    // STATION-SERVICE 24/24 (auvent blanc/rouge + 4 pompes + totem lumineux des prix carburant !)
    const stX = 22.5, stZ = D * 0.5 + 15.0;
    addBox(g, 13.5, 0.65, 11.5, M.white, stX, 4.85, stZ);
    addBox(g, 13.8, 0.32, 11.8, M.redSuper, stX, 5.25, stZ, false);
    addSign(g, 10.5, 0.95, stX, 4.95, stZ + 5.88, 'STATION 24/24', '#cc1622', '#ffffff');
    for (const px of [stX - 4.2, stX + 4.2]) {
      for (const pz of [stZ - 3.2, stZ + 3.2]) {
        addBox(g, 0.42, 4.6, 0.42, M.steel, px, 2.3, pz);
        addLocalCollider(g, px, pz, 0.28, 'pole');
      }
      // Îlots pompes carburant + vraie station-service 3D (pompes, arceaux, extincteurs, poubelles)
      addBox(g, 1.2, 0.22, 4.6, M.paving, px, 0.18, stZ, false);
      for (const fz of [stZ - 1.2, stZ + 1.2]) {
        addLocalCollider(g, px, fz, 0.55, 'structure');
      }
    }
    const stationProps = mountIntermarcheStationPropsV2(g, {
      stX,
      stZ,
      maxAniso,
      isMobile: maxAniso <= 2,
    });
    externalProps.push(stationProps);
    if (stationProps.group) asyncGroups.push(stationProps.group);
    // Totem lumineux des prix carburant au bord de l'Avenue des Grands Lacs
    const fuelTex = reg(makeFuelTotemTex());
    const fuelMat = reg(new THREE.MeshStandardMaterial({
      map: fuelTex, roughness: 0.32,
    }));
    const totem = new THREE.Mesh(unitBox, fuelMat);
    totem.scale.set(2.1, 5.6, 0.42);
    totem.position.set(stX + 7.2, 2.85, D * 0.5 + 26.8);
    totem.castShadow = true; totem.matrixAutoUpdate = false; totem.updateMatrix();
    g.add(totem);
    addLocalCollider(g, stX + 7.2, D * 0.5 + 26.8, 0.65, 'pole');

    // Haies paysagères en bordure de l'avenue
    addBox(g, 38.0, 0.95, 0.85, M.hedge, -6.0, 0.48, D * 0.5 + 28.6);
  });

  // =========================================================================
  // 2. LE KIOSQUE À PIZZAS (421 Av. des Grands Lacs, face à Intermarché [45312,-1372])
  // =========================================================================
  makePlace(4531.2, -137.2, -0.98, g => {
    addBox(g, 14.0, 0.10, 12.0, M.parking, 0, 0.05, 1.5, false);
    addBox(g, 6.4, 3.1, 4.6, M.white, 0, 1.55, -1.0);
    addBox(g, 6.8, 0.55, 5.0, M.redSuper, 0, 3.25, -1.0);
    addBox(g, 6.9, 0.22, 5.1, M.evGreen, 0, 3.60, -1.0, false);
    addBox(g, 3.4, 1.35, 0.14, M.warmGlass, 0, 1.65, 1.32, false);
    addSign(g, 6.2, 0.95, 0, 3.25, 1.56, 'LE KIOSQUE À PIZZAS', '#cc1622', '#ffffff', 'PIZZAS ARTISANALES · À EMPORTER');
    addParasolTable(g, -4.2, 2.2, M.redSuper);
    addParasolTable(g,  4.2, 2.2, M.evGreen);
    addCar(g, -2.0, 5.2, 0.05, M.car3);
    addCar(g,  2.2, 5.2, -0.04, M.car1);
  });

  // =========================================================================
  // 3. AVENUE DES GRANDS LACS — BARS, RESTAURANTS & BOUTIQUES RÉELS DE SANGUINET
  // =========================================================================

  // 128 Av. des Grands Lacs [48619,-2679] : La Boutique de Sanguinet (Pêche & Plage)
  addShopBuilding(4861.9, -267.9, 0.85, 14.5, 10.6, 6.4, M.white, M.shBlue, (g, w, d) => {
    addBox(g, w + 2.0, 0.08, 3.2, M.paving, 0, 0.04, d * 0.5 + 1.6, false);
    addBox(g, 8.8, 2.4, 0.14, M.glass, 0, 1.25, d * 0.5 + 0.05, false);
    addSign(g, 9.2, 0.82, 0, 2.85, d * 0.5 + 0.14, 'LA BOUTIQUE DE SANGUINET', '#0e4a7b', '#ffffff', 'PÊCHE · NAUTISME · PLAGE');
    // Planches & présentoirs surf/pêche colorés devant la vitrine
    for (const [sx, col] of [[-5.2, M.shBlue], [-4.6, M.redSuper], [5.0, M.evGreen]]) {
      addBox(g, 0.42, 1.95, 0.08, col, sx, 1.02, d * 0.5 + 0.55);
    }
  });

  // 132 Av. des Grands Lacs [48453,-2525] : Flo'Rilège de Saveurs (Restaurant & Terrasse)
  addShopBuilding(4845.3, -252.5, -0.86, 13.8, 12.2, 6.6, M.cream, M.shBurgundy, (g, w, d) => {
    addBox(g, w + 1.8, 0.14, 4.4, M.wood, 0, 0.07, d * 0.5 + 2.2, false);
    addBox(g, 8.2, 2.35, 0.14, M.warmGlass, 0, 1.22, d * 0.5 + 0.05, false);
    addBox(g, w - 1.0, 0.16, 2.4, M.shBurgundy, 0, 2.85, d * 0.5 + 1.15);
    addSign(g, 8.6, 0.78, 0, 3.15, d * 0.5 + 0.18, "FLO'RILÈGE DE SAVEURS", '#6e1b29', '#fef3c7', 'RESTAURANT · CUISINE LANDAISE');
    for (const tx of [-4.0, 0, 4.0]) addParasolTable(g, tx, d * 0.5 + 2.6, M.cream);
    addBox(g, w + 1.8, 0.85, 0.55, M.hedge, 0, 0.42, d * 0.5 + 4.4);
  });

  // 167 Av. des Grands Lacs [48140,-2108] : Le Bargaim (Bar · Tabac · Presse · Cave + carotte rouge)
  addShopBuilding(4814.0, -210.8, 0.86, 15.2, 12.0, 6.6, M.sand, M.shGreen, (g, w, d) => {
    addBox(g, w + 2.4, 0.12, 4.8, M.paving, 0, 0.06, d * 0.5 + 2.4, false);
    addBox(g, 10.4, 2.45, 0.14, M.warmGlass, 0, 1.25, d * 0.5 + 0.05, false);
    addBox(g, 11.4, 0.18, 2.6, M.anthracite, 0, 2.88, d * 0.5 + 1.25);
    addSign(g, 10.6, 0.84, 0, 3.18, d * 0.5 + 0.18, 'LE BARGAIM · TABAC', '#1e242b', '#facc15', 'BAR · PRESSE · FDJ · CAVE');
    // Carotte rouge lumineuse TABAC emblématique en drapeau !
    const carotte = new THREE.Mesh(unitBox, M.tabacRed);
    carotte.scale.set(0.16, 0.75, 0.75);
    carotte.position.set(w * 0.5 + 0.45, 3.55, d * 0.5 + 0.35);
    carotte.rotation.x = Math.PI * 0.25;
    carotte.matrixAutoUpdate = false; carotte.updateMatrix();
    g.add(carotte);
    for (const tx of [-4.6, -1.2, 2.2, 5.2]) addParasolTable(g, tx, d * 0.5 + 2.9, M.redSuper);
  });

  // =========================================================================
  // 4. GRANDS ÉQUIPEMENTS PUBLICS & ARTISANAUX RÉELS (ZÉRO CHEVAUCHEMENT AVEC rueGrandsLacs.js)
  //    Note : les emprises 48666,-1125 (Place du Marché L-shape), 48083,-1682, 47851,-1383,
  //    47714,-1662 et 47158,-1012 sont déjà modélisées en GLB HD par rueGrandsLacs.js !
  // =========================================================================

  // École Publique de Sanguinet ([49682,-1534]) : désormais modélisée sur l'emprise exacte IGN/Google Maps 2026
  // dans src/placeDuMarcheHD.js (alignée sur PLACE_YAW, zéro chevauchement).

  // Garage des Grands Lacs & Station Lavage Auto 24/24 ([46808,-641] · Lot libre Av. des Grands Lacs ouest)
  makePlace(4680.8, -64.1, 0.72, g => {
    addBox(g, 32.0, 0.11, 22.0, M.parking, 0, 0.055, 1.5, false);
    // Atelier mécanique gris/bleu + 3 portes sectionnelles
    addBox(g, 18.5, 5.6, 11.5, M.white, -5.0, 2.8, -4.0);
    addBox(g, 18.9, 1.0, 11.9, M.shBlue, -5.0, 5.25, -4.0, false);
    addSign(g, 13.5, 1.25, -5.0, 5.25, 2.02, 'GARAGE DES GRANDS LACS', '#0369a1', '#ffffff', 'MÉCANIQUE · PNEUS · RÉVISION');
    for (const bx of [-10.5, -5.0, 0.5]) {
      addBox(g, 3.8, 3.4, 0.14, M.anthracite, bx, 1.75, 1.82, false);
      addBox(g, 3.6, 0.50, 0.16, M.glass, bx, 2.80, 1.84, false);
    }
    // Station Lavage Auto Haute Pression 2 pistes à droite
    addBox(g, 9.2, 0.38, 6.6, M.shBlue, 10.2, 3.65, -2.0);
    addSign(g, 7.8, 0.80, 10.2, 3.65, 1.38, 'LAVAGE AUTO 24/24', '#0284c7', '#fef08a', 'HAUTE PRESSION · ASPIRATEUR');
    for (const wx of [5.8, 10.2, 14.6]) addBox(g, 0.22, 3.55, 6.0, M.steel, wx, 1.78, -2.0);
    addCar(g, 8.0, -2.0, 0.02, M.car4);
    addCar(g, -9.0, 6.5, Math.PI * 0.5, M.car3);
    addCar(g, -2.0, 6.5, Math.PI * 0.5, M.car1);
  });

  // =========================================================================
  // 5. ABRIBUS TRANS-LANDES & PANNEAUX DIRECTIONNELS ROUTIERS (style jeu vidéo)
  // =========================================================================
  const addBusShelter = (wx, wz, yaw) => {
    makePlace(wx, wz, yaw, g => {
      addBox(g, 3.6, 0.10, 1.8, M.paving, 0, 0.05, 0, false);
      addBox(g, 3.4, 2.25, 0.08, M.glass, 0, 1.20, -0.78, false);
      addBox(g, 3.7, 0.14, 1.9, M.anthracite, 0, 2.38, -0.05);
      for (const px of [-1.6, 1.6]) addBox(g, 0.12, 2.35, 0.12, M.anthracite, px, 1.18, -0.78);
      addBox(g, 2.4, 0.12, 0.46, M.wood, 0, 0.52, -0.45);
      // Panneau lumineux latéral pub / plan Sanguinet
      addSign(g, 1.15, 1.65, 1.72, 1.22, -0.05, 'BUS', '#0284c7', '#ffffff', 'SANGUINET', Math.PI * 0.5);
      addLocalCollider(g, -1.6, -0.78, 0.45, 'structure');
      addLocalCollider(g, 0, -0.55, 0.45, 'structure');
      addLocalCollider(g, 1.6, -0.78, 0.45, 'structure');
    });
  };
  for (const [bx, bz, byaw] of [
    [4932, -280, 0.65],  // Place de la Mairie
    [4832, -225, 0.85],  // Av. des Grands Lacs / Le Bargaim
    [4620, -115, 0.60],  // Intermarché SUPER
    [5040, -395, 0.68],  // Av. Côte d'Argent / La Poste
    [4845, -335, 2.28],  // Route de Cazaux / Chez Guillaume
  ]) addBusShelter(bx, bz, byaw);

  // Panneaux directionnels communaux sobrement dimensionnés aux carrefours (hors pelouse de la Mairie)
  const addRoadSign = (wx, wz, yaw, title, sub, bg = '#1e3a5f') => {
    makePlace(wx, wz, yaw, g => {
      const p = new THREE.Mesh(unitCyl, M.steel);
      p.scale.set(0.07, 2.75, 0.07); p.position.y = 1.38;
      p.matrixAutoUpdate = false; p.updateMatrix(); g.add(p);
      addSign(g, 1.65, 0.44, 0, 2.45, 0.06, title, bg, '#ffffff', sub, 0, 0.04);
    });
    colliders.push({ x: wx, z: wz, r: 0.24, kind: 'pole' });
  };
  addRoadSign(4745, -135, 0.65, 'INTERMARCHÉ · DRIVE →', 'STATION 24/24 · PIZZAS', '#1e3a5f');
  addRoadSign(4990, -360, 0.68, 'ÉGLISE · BISCARROSSE ↑', 'MAIRIE & MUSÉE ↓', '#1e3a5f');
  addRoadSign(4858, -328, 2.28, 'PLAGE DE CATON · CAZAUX →', 'CENTRE-VILLE ←', '#0369a1');

  // =========================================================================
  // 6. JARDINS & HAIES AUTOMATIQUES SUR TOUTES LES MAISONS DU BOURG (InstancedMesh)
  // =========================================================================
  const roadSegsCheck = [];
  for (const key of ['main', 'local', 'service', 'foot', 'cycle']) {
    for (const pts of (roadsData?.[key] || [])) {
      for (let i = 0; i < (pts?.length || 0) - 1; i++) {
        const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
        if ((ax < 4460 || ax > 5240 || az < -560 || az > 100) && (bx < 4460 || bx > 5240 || bz < -560 || bz > 100)) continue;
        roadSegsCheck.push([ax, az, bx, bz]);
      }
    }
  }
  const clearOfRoad = (x, z, minD = 6.2) => {
    const m2 = minD * minD;
    for (let i = 0; i < roadSegsCheck.length; i++) {
      const [ax, az, bx, bz] = roadSegsCheck[i];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz + 1e-6;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const ex = x - (ax + dx * t), ez = z - (az + dz * t);
      if (ex * ex + ez * ez < m2) return false;
    }
    return true;
  };

  const applyHedgeBoxUVs = (geo, sx = 7.0, sy = 0.95, sz = 0.72, tileM = 1.6) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    const uv = g.attributes.uv;
    if (!pos || !nrm || !uv) return g;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * sx, y = pos.getY(i) * sy, z = pos.getZ(i) * sz;
      const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
      if (ny >= nx && ny >= nz) uv.setXY(i, x / tileM, z / tileM);
      else if (nx >= ny && nx >= nz) uv.setXY(i, z / tileM, y / tileM);
      else uv.setXY(i, x / tileM, y / tileM);
    }
    uv.needsUpdate = true;
    return g;
  };

  const autoHedges = [];
  const autoShrubs = [];
  if (Array.isArray(buildingsData)) {
    for (let i = 0; i < buildingsData.length; i++) {
      const b = buildingsData[i];
      const bx = b[0] * 0.1, bz = b[1] * 0.1;
      if (bx < 4500 || bx > 5200 || bz < -520 || bz > 60) continue;
      if (
        isSanguinetVilleBuilding(b)
        || isMuseeDuLacBuilding(b)
        || isCafeDuLacBuilding(b)
        || isSanguinetCenterBuilding(b)
        || isPlaceMairieBuilding(b)
        || isSanguinetPatrimoineBuilding(b)
        || isRueGrandsLacsBuilding(b)
        || isRueEgliseBuilding(b)
        || isExtraCenterBuilding(b)
      ) continue;
      // Ignore cœur de bourg (Parc & Place de la Mairie, Clos du Musée, parvis du Musée du Lac & Rue de l'Église)
      if (bx > 4840 && bx < 5155 && bz > -510 && bz < -185) continue;
      const pts = b[3];
      if (!pts || pts.length < 6) continue;
      let area2 = 0, rMax = 0;
      const nPts = pts.length >> 1;
      for (let k = 0; k < nPts; k++) {
        const ax = pts[k * 2] * 0.1, az = pts[k * 2 + 1] * 0.1;
        const k2 = (k + 1) % nPts;
        const cx = pts[k2 * 2] * 0.1, cz = pts[k2 * 2 + 1] * 0.1;
        area2 += ax * cz - cx * az;
        const r = Math.hypot(ax, az);
        if (r > rMax) rMax = r;
      }
      const polyArea = Math.abs(area2) * 0.5;
      if (polyArea > 240 || rMax > 13.0) continue;
      const dx = (pts[2] - pts[0]) * 0.1, dz = (pts[3] - pts[1]) * 0.1;
      const yaw = Math.atan2(dx, dz);
      const nx = Math.cos(yaw), nz = -Math.sin(yaw);
      const off = Math.max(6.8, rMax + 2.0);
      const hx = bx + nx * off, hz = bz + nz * off;
      if (autoHedges.length < 220 && clearOfRoad(hx, hz, 7.6)) {
        autoHedges.push({ x: hx, z: hz, yaw, len: 5.5 + (i % 4) * 1.4 });
      }
      const sx = bx - nx * (off - 0.4), sz = bz - nz * (off - 0.4);
      if (autoShrubs.length < 180 && clearOfRoad(sx, sz, 7.4)) {
        autoShrubs.push({ x: sx, z: sz, sc: 0.9 + (i % 3) * 0.35 });
      }
    }
  }
  let autoHedgeInst = null, autoShrubInst = null;
  if (autoHedges.length) {
    const rawHg = new THREE.BoxGeometry(1, 0.95, 0.72);
    rawHg.translate(0, 0.47, 0);
    const hg = reg(applyHedgeBoxUVs(rawHg, 7.0, 0.95, 0.72, 1.55));
    rawHg.dispose();
    autoHedgeInst = new THREE.InstancedMesh(hg, M.hedge, autoHedges.length);
    const hc = new THREE.Color();
    for (let i = 0; i < autoHedges.length; i++) {
      const shade = 0.84 + ((i * 0.6180339) % 1) * 0.28;
      hc.setRGB(shade * 0.96, shade * 1.02, shade * 0.90);
      autoHedgeInst.setColorAt(i, hc);
    }
    if (autoHedgeInst.instanceColor) autoHedgeInst.instanceColor.needsUpdate = true;
    autoHedgeInst.castShadow = true; autoHedgeInst.receiveShadow = true;
    autoHedgeInst.matrixAutoUpdate = false; autoHedgeInst.updateMatrix();
    root.add(autoHedgeInst);
  }
  if (autoShrubs.length) {
    const planes = [];
    for (let k = 0; k < 3; k++) {
      const p = new THREE.PlaneGeometry(1.65, 1.35);
      p.translate(0, 0.62, 0);
      p.rotateY((k * Math.PI) / 3);
      planes.push(p);
    }
    const sg = reg(mergeGeometries(planes, false));
    for (const p of planes) p.dispose();
    const matLush = reg(new THREE.MeshStandardMaterial({
      map: getLeafTexture('oak'),
      color: '#7fa368',
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.90,
      forceSinglePass: true,
    }));
    autoShrubInst = new THREE.InstancedMesh(sg, matLush, autoShrubs.length);
    autoShrubInst.castShadow = true; autoShrubInst.receiveShadow = true;
    autoShrubInst.matrixAutoUpdate = false; autoShrubInst.updateMatrix();
    root.add(autoShrubInst);
  }

  // =========================================================================
  // 4. LAMPADAIRES URBAINS LUMINEUX SUR TOUTE LA VILLE (InstancedMesh, 2 draw calls)
  // =========================================================================
  const lampPts = [];
  const mainLines = Array.isArray(roadsData?.main) ? roadsData.main : [];
  const localLines = Array.isArray(roadsData?.local) ? roadsData.local : [];
  const lampHitsCrossRoad = (px, pz, myMainIdx) => {
    const checkList = (list, hw, skipIdx) => {
      for (let i = 0; i < list.length; i++) {
        if (i === skipIdx) continue;
        const pts = list[i];
        if (!pts || pts.length < 2) continue;
        const limSq = (hw + 0.35) * (hw + 0.35);
        for (let k = 0; k < pts.length - 1; k++) {
          const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
          const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
          let t = l2 > 1e-6 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const rx = px - (ax + dx * t), rz = pz - (az + dz * t);
          if (rx * rx + rz * rz < limSq) return true;
        }
      }
      return false;
    };
    return checkList(mainLines, 3.55, myMainIdx) || checkList(localLines, 2.65, -1);
  };
  for (let mIdx = 0; mIdx < mainLines.length; mIdx++) {
    const pts = mainLines[mIdx];
    if (!pts || pts.length < 2) continue;
    let acc = 12;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      if ((ax < 4480 || ax > 5220 || az < -540 || az > 60) && (bx < 4480 || bx > 5220 || bz < -540 || bz > 60)) continue;
      const dx = bx - ax, dz = bz - az;
      const segL = Math.hypot(dx, dz);
      if (segL < 0.5) continue;
      const nx = -dz / segL, nz = dx / segL;
      while (acc < segL && lampPts.length < 95) {
        const t = acc / segL;
        const side = (lampPts.length % 2 === 0) ? 1 : -1;
        const px = ax + dx * t + nx * side * 4.75;
        const pz = az + dz * t + nz * side * 4.75;
        if (px >= 4490 && px <= 5210 && pz >= -530 && pz <= 50 && !lampHitsCrossRoad(px, pz, mIdx)) {
          lampPts.push({ x: px, z: pz, yaw: Math.atan2(dx, dz) + (side > 0 ? 0 : Math.PI) });
          colliders.push({ x: px, z: pz, r: 0.22, kind: 'pole' });
        }
        acc += 30;
      }
      acc -= segL;
    }
  }

  let poleInst = null, bulbInst = null, haloInst = null;
  let matBulb = null, matLampHalo = null;
  if (lampPts.length) {
    const poleGeo = reg(new THREE.CylinderGeometry(0.08, 0.13, 6.2, 8));
    poleGeo.translate(0, 3.1, 0);
    const bulbGeo = reg(new THREE.BoxGeometry(0.68, 0.16, 0.34));
    bulbGeo.translate(0.32, 6.22, 0);
    matBulb = reg(new THREE.MeshStandardMaterial({
      color: '#fffbeb', emissive: '#ffcf78', emissiveIntensity: 1.4, roughness: 0.25,
    }));

    // Halo chaud doux au sol sous chaque lampadaire (1 seul InstancedMesh additif, activé au crépuscule/nuit)
    const hTex = getSharedLampGlowTexture();
    const haloGeo = reg(new THREE.PlaneGeometry(7.2, 7.2).rotateX(-Math.PI / 2));
    haloGeo.translate(0.45, 0.14, 0);
    matLampHalo = reg(new THREE.MeshBasicMaterial({
      map: hTex,
      color: '#ffd280',
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }));

    poleInst = new THREE.InstancedMesh(poleGeo, M.steel, lampPts.length);
    bulbInst = new THREE.InstancedMesh(bulbGeo, matBulb, lampPts.length);
    haloInst = new THREE.InstancedMesh(haloGeo, matLampHalo, lampPts.length);
    poleInst.castShadow = true;
    poleInst.receiveShadow = true;
    poleInst.matrixAutoUpdate = false; poleInst.updateMatrix();
    bulbInst.matrixAutoUpdate = false; bulbInst.updateMatrix();
    haloInst.matrixAutoUpdate = false; haloInst.updateMatrix();
    root.add(poleInst, bulbInst, haloInst);
  }

  // Arbres d'accompagnement (pins maritimes & chênes autour d'Intermarché et Av. des Grands Lacs)
  const pineLeaf = getLeafTexture('pine');
  const pineBark = getBarkTexture('pine', 'color');
  const matBark = reg(new THREE.MeshStandardMaterial({ map: pineBark, color: '#bfa892', roughness: 0.92 }));
  const matCrown = reg(new THREE.MeshStandardMaterial({
    map: pineLeaf, alphaTest: 0.35, side: THREE.DoubleSide, forceSinglePass: true,
    roughness: 0.86, color: '#42703a',
  }));
  const cardGeo = reg(new THREE.PlaneGeometry(1, 1));
  const addTree = (wx, wz, trunkH = 7.4, crownR = 3.0) => {
    const tg = new THREE.Group();
    tg.position.set(wx, 0, wz);
    fillBeaurivageTree(tg, 'pine', trunkH + 3.2, crownR);
    root.add(tg);
    placed.push({ obj: tg, x: wx, z: wz, yOff: -0.05 });
    colliders.push({ x: wx, z: wz, r: 0.36, kind: 'tree' });
  };
  for (const [tx, tz] of [
    [4536, -88], [4596, -86], [4612, -124], [4548, -150],
    [4830, -234], [4796, -190], [4762, -148],
  ]) addTree(tx, tz);

  const villeRealCars = villeCarSpecs.length
    ? mountRealParkedCars(
        root,
        () => villeCarSpecs.map(c => {
          c.g.updateMatrixWorld(true);
          _villeCarPos.set(c.lx, c.ly, c.lz).applyMatrix4(c.g.matrixWorld);
          return { x: _villeCarPos.x, y: _villeCarPos.y, z: _villeCarPos.z, yaw: c.g.rotation.y + c.lry, color: c.color };
        }),
        { name: 'VilleHDParkedRealCars', allowVan: false, allowSport: true, castShadow: true }
      )
    : null;
  const merger = createStaticMerger(root, {
    exclude: [...(villeRealCars ? [villeRealCars.group] : []), ...asyncGroups],
  });
  const dummy = new THREE.Object3D();
  const updateLayout = () => {
    for (const p of placed) {
      p.obj.position.y = sampleGroundYAt(p.x, p.z) + p.yOff;
    }
    if (poleInst && bulbInst) {
      for (let i = 0; i < lampPts.length; i++) {
        const l = lampPts[i];
        dummy.position.set(l.x, sampleGroundYAt(l.x, l.z) + 0.08, l.z);
        dummy.rotation.set(0, l.yaw, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);
        bulbInst.setMatrixAt(i, dummy.matrix);
        if (haloInst) haloInst.setMatrixAt(i, dummy.matrix);
      }
      poleInst.instanceMatrix.needsUpdate = true;
      bulbInst.instanceMatrix.needsUpdate = true;
      poleInst.computeBoundingSphere();
      bulbInst.computeBoundingSphere();
      if (haloInst) {
        haloInst.instanceMatrix.needsUpdate = true;
        haloInst.computeBoundingSphere();
      }
    }
    if (autoHedgeInst) {
      for (let i = 0; i < autoHedges.length; i++) {
        const h = autoHedges[i];
        dummy.position.set(h.x, sampleGroundYAt(h.x, h.z) + 0.02, h.z);
        dummy.rotation.set(0, h.yaw, 0);
        dummy.scale.set(h.len, 1, 1);
        dummy.updateMatrix();
        autoHedgeInst.setMatrixAt(i, dummy.matrix);
      }
      autoHedgeInst.instanceMatrix.needsUpdate = true;
      autoHedgeInst.computeBoundingSphere();
    }
    if (autoShrubInst) {
      for (let i = 0; i < autoShrubs.length; i++) {
        const s = autoShrubs[i];
        dummy.position.set(s.x, sampleGroundYAt(s.x, s.z) + 0.02, s.z);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.scale.setScalar(s.sc);
        dummy.updateMatrix();
        autoShrubInst.setMatrixAt(i, dummy.matrix);
      }
      autoShrubInst.instanceMatrix.needsUpdate = true;
      autoShrubInst.computeBoundingSphere();
    }
    root.updateMatrixWorld(true);
    villeRealCars?.refresh();
    merger.run();
  };
  updateLayout();

  const setNightGlow = (lvl = 0.4) => {
    const k = Math.max(0, Math.min(1, lvl));
    nightUniform.value = k;
    if (matBulb) matBulb.emissiveIntensity = 0.15 + k * 4.4;
    if (matLampHalo) {
      matLampHalo.opacity = k * 0.62;
      if (haloInst) haloInst.visible = k > 0.05;
    }
    M.warmGlass.emissiveIntensity = 0.12 + k * 1.35;
    M.tabacRed.emissiveIntensity = 0.30 + k * 2.2;
  };
  setNightGlow(0.4);

  return {
    root,
    updateLayout,
    setNightGlow,
    setVisible: v => { root.visible = Boolean(v); },
    colliders,
    dispose: () => {
      for (const ep of externalProps) ep?.dispose?.();
      villeRealCars?.dispose();
      merger.dispose();
      const seen = new Set();
      for (const r of owned) {
        if (!r || seen.has(r) || r.userData?.shared) continue;
        seen.add(r);
        if (r.isMaterial) r.userData.disposed = true;
        r.dispose?.();
      }
      root.removeFromParent();
    },
  };
}
