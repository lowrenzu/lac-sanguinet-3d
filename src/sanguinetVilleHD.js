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
import { applyPoliigonPbr } from './pbrTextures.js';
import { getLeafTexture, getBarkTexture } from './ezTreeTextures.js';
import { createStaticMerger } from './staticMerge.js';
import { SANGUINET_VILLE_CENTER, isSanguinetVilleBuilding } from './buildingFilters.js';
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

function makeCanalRoofTex(maxAniso = 8) {
  const N = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#bc8a6c';
  ctx.fillRect(0, 0, N, N);
  const cols = 14, rows = 9, cw = N / cols, rh = N / rows;
  let s = 4919;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = (rnd() - 0.5) * 32;
      const cr = Math.max(125, Math.min(220, Math.round(186 + t)));
      const cg = Math.max(92, Math.min(180, Math.round(134 + t * 0.72)));
      const cb = Math.max(72, Math.min(148, Math.round(104 + t * 0.55)));
      const x = c * cw, y = r * rh;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0, `rgb(${cr - 20},${cg - 16},${cb - 12})`);
      g.addColorStop(0.5, `rgb(${Math.min(238, cr + 12)},${Math.min(205, cg + 10)},${Math.min(175, cb + 8)})`);
      g.addColorStop(1, `rgb(${cr - 20},${cg - 16},${cb - 12})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh);
      ctx.fillStyle = 'rgba(42,26,18,0.24)';
      ctx.fillRect(x, y + rh - 2.6, cw, 2.6);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = Math.min(8, maxAniso);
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

  const matRoof = reg(new THREE.MeshStandardMaterial({ map: reg(makeCanalRoofTex(maxAniso)), roughness: 0.86 }));
  const matRidge = reg(new THREE.MeshStandardMaterial({ color: '#c48d6f', roughness: 0.86 }));

  const M = {
    white:      reg(new THREE.MeshStandardMaterial({ color: '#f7f5f0', roughness: 0.88 })),
    cream:      reg(new THREE.MeshStandardMaterial({ color: '#efe3cd', roughness: 0.88 })),
    sand:       reg(new THREE.MeshStandardMaterial({ color: '#e4d2b0', roughness: 0.88 })),
    sage:       reg(new THREE.MeshStandardMaterial({ color: '#dce4d6', roughness: 0.88 })),
    redSuper:   reg(new THREE.MeshStandardMaterial({ color: '#cc1622', roughness: 0.42, metalness: 0.12 })),
    anthracite: reg(new THREE.MeshStandardMaterial({ color: '#2b313a', roughness: 0.48, metalness: 0.42 })),
    steel:      reg(new THREE.MeshStandardMaterial({ color: '#b8c0c8', roughness: 0.42, metalness: 0.65 })),
    glass:      reg(new THREE.MeshPhysicalMaterial({ color: '#24455c', roughness: 0.08, metalness: 0.14, clearcoat: 0.90 })),
    warmGlass:  reg(new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 0.42, roughness: 0.22 })),
    parking:    reg(new THREE.MeshStandardMaterial({ color: '#6b7078', roughness: 0.86 })),
    paving:     reg(new THREE.MeshStandardMaterial({ color: '#e0dad0', roughness: 0.90 })),
    wood:       reg(new THREE.MeshStandardMaterial({ color: '#b88e62', roughness: 0.84 })),
    rattan:     reg(new THREE.MeshStandardMaterial({ color: '#c8a882', roughness: 0.84 })),
    hedge:      reg(new THREE.MeshStandardMaterial({ color: '#3b6a32', roughness: 0.92 })),
    flowerRed:  reg(new THREE.MeshStandardMaterial({ color: '#d94862', roughness: 0.86 })),
    flowerPurp: reg(new THREE.MeshStandardMaterial({ color: '#8b6cc0', roughness: 0.86 })),
    shBlue:     reg(new THREE.MeshStandardMaterial({ color: '#5c9ad0', roughness: 0.58 })),
    shGreen:    reg(new THREE.MeshStandardMaterial({ color: '#225e40', roughness: 0.58 })),
    shBurgundy: reg(new THREE.MeshStandardMaterial({ color: '#8a2232', roughness: 0.58 })),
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

  // Application des vrais packs PBR Poliigon optimisés (cache GPU partagé)
  for (const [m, tint] of [[M.white, '#faf8f4'], [M.cream, '#f2e6d0'], [M.sand, '#e8d5b3'], [M.sage, '#e2eade']]) {
    applyPoliigonPbr(m, 'stucco', { repeat: [3, 2], maxAniso, normalScale: 0.38, tint, roughness: 0.90, trackArr: owned });
  }
  applyPoliigonPbr(M.parking, 'concrete_floor', { repeat: [6, 6], maxAniso, normalScale: 0.52, tint: '#8e939c', roughness: 0.88, trackArr: owned });
  applyPoliigonPbr(M.paving, 'sidewalk', { repeat: [4, 4], maxAniso, normalScale: 0.52, tint: '#eee8dc', roughness: 0.90, trackArr: owned });
  applyPoliigonPbr(M.steel, 'steel_galva', { repeat: [2, 2], maxAniso, normalScale: 0.35, tint: '#d4dae0', roughness: 0.46, trackArr: owned });
  applyPoliigonPbr(M.rattan, 'rattan', { repeat: [2, 2], maxAniso, normalScale: 0.62, tint: '#ead8c0', roughness: 0.84, trackArr: owned });
  applyPoliigonPbr(M.wood, 'wood_shingle', { repeat: [3, 2], maxAniso, normalScale: 0.62, tint: '#cea478', roughness: 0.86, trackArr: owned });

  const unitBox = reg(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = reg(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
  const placed = [];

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

  const addSign = (g, w, h, x, y, z, text, bg, fg, sub = '', rotY = 0) => {
    const tex = reg(makeGlowSign(text, bg, fg, sub));
    const mat = reg(new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.36, roughness: 0.36,
    }));
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, 0.14);
    m.position.set(x, y, z);
    if (rotY) m.rotation.y = rotY;
    m.matrixAutoUpdate = false; m.updateMatrix();
    g.add(m);
    return m;
  };

  const addCar = (g, x, z, ry, bodyMat) => {
    const cg = new THREE.Group();
    cg.position.set(x, 0.08, z);
    cg.rotation.y = ry;
    addBox(cg, 1.78, 0.56, 4.10, bodyMat, 0, 0.50, 0);
    addBox(cg, 1.50, 0.44, 2.02, bodyMat, 0, 0.96, -0.15);
    addBox(cg, 1.44, 0.34, 1.76, M.glass, 0, 0.94, -0.14, false);
    for (const wx of [-0.82, 0.82]) {
      for (const wz of [-1.22, 1.22]) {
        const wm = new THREE.Mesh(unitCyl, M.carTire);
        wm.rotation.z = Math.PI * 0.5;
        wm.scale.set(0.60, 0.24, 0.60);
        wm.position.set(wx, 0.30, wz);
        wm.matrixAutoUpdate = false; wm.updateMatrix();
        cg.add(wm);
      }
    }
    cg.matrixAutoUpdate = false; cg.updateMatrix();
    g.add(cg);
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
      addBox(g, w + 0.3, 0.8, d + 0.3, M.paving, 0, -0.38, 0, false);
      addBox(g, w, h, d, wallMat, 0, h * 0.5, 0);
      addBox(g, w + 0.72, 0.14, d + 0.72, M.white, 0, h + 0.05, 0, false);
      const rGeo = reg(buildHippedRoofGeo(w + 0.76, d + 0.76, 1.75));
      const rMesh = new THREE.Mesh(rGeo, matRoof);
      rMesh.position.set(0, h + 0.11, 0);
      rMesh.castShadow = true; rMesh.receiveShadow = true;
      rMesh.matrixAutoUpdate = false; rMesh.updateMatrix();
      g.add(rMesh);
      const rLen = Math.max(0.5, Math.abs(w - d));
      addBox(g, w >= d ? rLen + 0.3 : 0.22, 0.16, w >= d ? 0.22 : rLen + 0.3, matRidge, 0, h + 1.86, 0, false);
      // Fenêtres R+1 avec volets sur rue (+Z) et jardin (-Z)
      if (h > 5.0) {
        const cols = Math.max(2, Math.min(6, Math.round(w / 3.4)));
        const span = Math.max(2.0, w - 2.6);
        for (let c = 0; c < cols; c++) {
          const wx = cols === 1 ? 0 : -span * 0.5 + (c / (cols - 1)) * span;
          for (const sz of [d * 0.5 + 0.03, -d * 0.5 - 0.03]) {
            addBox(g, 1.18, 1.42, 0.06, M.white, wx, h - 1.55, sz, false);
            addBox(g, 1.00, 1.24, 0.08, M.glass, wx, h - 1.55, sz + (sz > 0 ? 0.02 : -0.02), false);
            if (shutterMat) {
              addBox(g, 0.42, 1.24, 0.06, shutterMat, wx - 0.74, h - 1.55, sz + (sz > 0 ? 0.03 : -0.03), false);
              addBox(g, 0.42, 1.24, 0.06, shutterMat, wx + 0.74, h - 1.55, sz + (sz > 0 ? 0.03 : -0.03), false);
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
    // Bâtiment supermarché blanc/anthracite + grand bandeau rouge Intermarché + entrée vitrée
    addBox(g, W, H, D, M.white, 0, H * 0.5, 0);
    addBox(g, W + 0.4, 1.35, D + 0.4, M.anthracite, 0, H - 0.55, 0, false);
    addBox(g, W + 0.6, 0.55, D + 0.6, M.redSuper, 0, H + 0.20, 0, false);
    // Sas d'entrée principal vitré + auvent rouge + grande enseigne lumineuse Intermarché SUPER
    addBox(g, 14.5, 4.2, 2.6, M.anthracite, -4.0, 2.1, D * 0.5 + 1.2);
    addBox(g, 12.2, 3.4, 0.14, M.warmGlass, -4.0, 1.75, D * 0.5 + 2.52, false);
    addBox(g, 18.0, 0.32, 3.6, M.redSuper, -4.0, 4.35, D * 0.5 + 1.8);
    addSign(g, 16.5, 2.2, -4.0, 5.85, D * 0.5 + 0.42, 'Intermarché', '#cc1622', '#ffffff', 'SUPER · SANGUINET');
    // Auvent DRIVE côté gauche (-X)
    addBox(g, 11.0, 0.26, 6.2, M.redSuper, -W * 0.5 + 6.5, 3.9, D * 0.5 + 3.2);
    for (const px of [-W * 0.5 + 1.8, -W * 0.5 + 11.2]) addBox(g, 0.28, 3.85, 0.28, M.steel, px, 1.92, D * 0.5 + 5.8);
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
    }
    // 2 abris chariots métalliques vitrés sur le parking
    for (const cx of [-12.0, 4.0]) {
      addBox(g, 2.6, 2.15, 4.4, M.glass, cx, 1.15, D * 0.5 + 15.0, false);
      addBox(g, 2.8, 0.14, 4.6, M.redSuper, cx, 2.25, D * 0.5 + 15.0);
    }

    // STATION-SERVICE 24/24 (auvent blanc/rouge + 4 pompes + totem lumineux des prix carburant !)
    const stX = 22.5, stZ = D * 0.5 + 15.0;
    addBox(g, 13.5, 0.65, 11.5, M.white, stX, 4.85, stZ);
    addBox(g, 13.8, 0.32, 11.8, M.redSuper, stX, 5.25, stZ, false);
    addSign(g, 10.5, 0.95, stX, 4.95, stZ + 5.88, 'STATION 24/24', '#cc1622', '#ffffff');
    for (const px of [stX - 4.2, stX + 4.2]) {
      for (const pz of [stZ - 3.2, stZ + 3.2]) {
        addBox(g, 0.42, 4.6, 0.42, M.steel, px, 2.3, pz);
      }
      // Îlots pompes carburant
      addBox(g, 1.2, 0.22, 4.6, M.paving, px, 0.18, stZ, false);
      for (const fz of [stZ - 1.2, stZ + 1.2]) {
        addBox(g, 0.72, 1.85, 0.52, M.white, px, 1.15, fz);
        addBox(g, 0.76, 0.38, 0.56, M.redSuper, px, 2.02, fz, false);
      }
    }
    // Totem lumineux des prix carburant au bord de l'Avenue des Grands Lacs
    const fuelTex = reg(makeFuelTotemTex());
    const fuelMat = reg(new THREE.MeshStandardMaterial({
      map: fuelTex, emissiveMap: fuelTex, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.32,
    }));
    const totem = new THREE.Mesh(unitBox, fuelMat);
    totem.scale.set(2.1, 5.6, 0.42);
    totem.position.set(stX + 7.2, 2.85, D * 0.5 + 26.8);
    totem.castShadow = true; totem.matrixAutoUpdate = false; totem.updateMatrix();
    g.add(totem);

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

  // École Publique de Sanguinet ([49682,-1534] · Maternelle, Élémentaire, Préau & City-Stade)
  makePlace(4968.2, -153.4, -0.32, g => {
    // Cour d'école pavée claire (calée dans l'emprise sans toucher les maisons voisines)
    addBox(g, 36.0, 0.10, 26.0, M.paving, 0, 0.05, 0, false);
    // Aile principale nord
    addBox(g, 30.0, 4.6, 9.2, M.cream, 0, 2.3, -7.2);
    const rMain = reg(buildHippedRoofGeo(30.8, 10.0, 1.75));
    const rMesh = new THREE.Mesh(rMain, matRoof);
    rMesh.position.set(0, 4.65, -7.2); rMesh.castShadow = true; rMesh.matrixAutoUpdate = false; rMesh.updateMatrix();
    g.add(rMesh);
    for (let i = -12; i <= 12; i += 4.0) addBox(g, 2.2, 1.8, 0.12, M.glass, i, 2.4, -2.55, false);
    addSign(g, 11.5, 1.0, 0, 4.15, -2.48, 'ÉCOLE DE SANGUINET', '#0284c7', '#ffffff', 'MATERNELLE & ÉLÉMENTAIRE');
    // Préau couvert coloré (poteaux jaune/rouge/bleu)
    addBox(g, 13.0, 0.22, 5.2, M.steel, -8.0, 3.2, 0.4);
    for (const [px, col] of [[-13.5, M.redSuper], [-9.5, M.shBlue], [-5.5, M.evGreen], [-2.0, M.flowerRed]]) {
      addBox(g, 0.22, 3.15, 0.22, col, px, 1.58, 2.7);
    }
    // Terrain multisports / City-Stade bleu & orange dans la cour sud !
    const matCourt = reg(new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.78 }));
    const matCourtKey = reg(new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.78 }));
    addBox(g, 17.0, 0.04, 10.5, matCourt, 6.5, 0.12, 6.2, false);
    addBox(g, 17.2, 0.05, 0.18, M.paintWhite, 6.5, 0.145, 1.0, false);
    addBox(g, 17.2, 0.05, 0.18, M.paintWhite, 6.5, 0.145, 11.4, false);
    addBox(g, 0.18, 0.05, 10.5, M.paintWhite, 6.5, 0.145, 6.2, false);
    for (const gx of [-1.2, 14.2]) {
      addBox(g, 1.6, 0.05, 3.8, matCourtKey, gx, 0.135, 6.2, false);
      addBox(g, 0.12, 2.8, 0.12, M.steel, gx + (gx < 6.5 ? -0.8 : 0.8), 1.45, 6.2);
      addBox(g, 0.10, 0.9, 1.4, M.white, gx + (gx < 6.5 ? -0.6 : 0.6), 2.75, 6.2, false);
    }
    // Clôture périmétrique & haies
    addBox(g, 36.0, 1.1, 0.10, M.steel, 0, 0.60, 12.8, false);
    addBox(g, 36.0, 0.9, 0.65, M.hedge, 0, 0.45, -12.6);
  });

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
    });
  };
  for (const [bx, bz, byaw] of [
    [4932, -280, 0.65],  // Place de la Mairie
    [4832, -225, 0.85],  // Av. des Grands Lacs / Le Bargaim
    [4620, -115, 0.60],  // Intermarché SUPER
    [5040, -395, 0.68],  // Av. Côte d'Argent / La Poste
    [4845, -335, 2.28],  // Route de Cazaux / Chez Guillaume
  ]) addBusShelter(bx, bz, byaw);

  // Panneaux routiers directionnels bleus/blancs aux grands carrefours
  const addRoadSign = (wx, wz, yaw, title, sub, bg = '#1d4ed8') => {
    makePlace(wx, wz, yaw, g => {
      const p = new THREE.Mesh(unitCyl, M.steel);
      p.scale.set(0.11, 3.4, 0.11); p.position.y = 1.7;
      p.matrixAutoUpdate = false; p.updateMatrix(); g.add(p);
      addSign(g, 2.6, 0.72, 0, 3.05, 0.08, title, bg, '#ffffff', sub);
    });
  };
  addRoadSign(4920, -308, 0.72, '← LAC · PORT DE L\'ESTEY', 'PLAGES & CAMPINGS', '#0284c7');
  addRoadSign(4745, -135, 0.65, 'INTERMARCHÉ · DRIVE →', 'STATION 24/24 · PIZZAS', '#1e3a5f');
  addRoadSign(4990, -360, 0.68, 'ÉGLISE · BISCARROSSE ↑', 'MAIRIE & MUSÉE ↓', '#1e3a5f');
  addRoadSign(4858, -328, 2.28, 'PLAGE DE CATON · CAZAUX →', 'CENTRE-VILLE ←', '#0284c7');

  // =========================================================================
  // 6. JARDINS & HAIES AUTOMATIQUES SUR TOUTES LES MAISONS DU BOURG (InstancedMesh)
  // =========================================================================
  const roadSegsCheck = [];
  for (const key of ['main', 'local', 'service', 'cycle']) {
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

  const autoHedges = [];
  const autoShrubs = [];
  if (Array.isArray(buildingsData)) {
    for (let i = 0; i < buildingsData.length; i++) {
      const b = buildingsData[i];
      const bx = b[0] * 0.1, bz = b[1] * 0.1;
      if (bx < 4500 || bx > 5200 || bz < -520 || bz > 60) continue;
      if (isSanguinetVilleBuilding(b)) continue;
      // Ignore zone Clos du Musée / Rue de l'Église déjà paysagée
      if (bx > 4955 && bx < 5145 && bz > -505 && bz < -215) continue;
      const pts = b[3];
      if (!pts || pts.length < 6) continue;
      const dx = (pts[2] - pts[0]) * 0.1, dz = (pts[3] - pts[1]) * 0.1;
      const yaw = Math.atan2(dx, dz);
      const nx = Math.cos(yaw), nz = -Math.sin(yaw);
      const hx = bx + nx * 7.8, hz = bz + nz * 7.8;
      if (autoHedges.length < 220 && clearOfRoad(hx, hz, 6.2)) {
        autoHedges.push({ x: hx, z: hz, yaw, len: 5.5 + (i % 4) * 1.4 });
      }
      const sx = bx - nx * 7.2, sz = bz - nz * 7.2;
      if (autoShrubs.length < 180 && clearOfRoad(sx, sz, 6.8)) {
        autoShrubs.push({ x: sx, z: sz, sc: 0.9 + (i % 3) * 0.35 });
      }
    }
  }
  let autoHedgeInst = null, autoShrubInst = null;
  if (autoHedges.length) {
    const hg = reg(new THREE.BoxGeometry(1, 0.95, 0.72));
    hg.translate(0, 0.47, 0);
    autoHedgeInst = new THREE.InstancedMesh(hg, M.hedge, autoHedges.length);
    autoHedgeInst.castShadow = true; autoHedgeInst.receiveShadow = true;
    autoHedgeInst.matrixAutoUpdate = false; autoHedgeInst.updateMatrix();
    root.add(autoHedgeInst);
  }
  if (autoShrubs.length) {
    const sg = reg(new THREE.DodecahedronGeometry(1.15, 0));
    sg.scale(1.0, 0.78, 1.0);
    sg.translate(0, 0.75, 0);
    const matLush = reg(new THREE.MeshStandardMaterial({ color: '#45763a', roughness: 0.90 }));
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
  for (const pts of mainLines) {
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
        if (px >= 4490 && px <= 5210 && pz >= -530 && pz <= 50) {
          lampPts.push({ x: px, z: pz, yaw: Math.atan2(dx, dz) + (side > 0 ? 0 : Math.PI) });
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
    const hCv = document.createElement('canvas');
    hCv.width = hCv.height = 64;
    const hCtx = hCv.getContext('2d');
    const hg = hCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
    hg.addColorStop(0.0, 'rgba(255, 214, 130, 0.72)');
    hg.addColorStop(0.45, 'rgba(255, 184, 88, 0.28)');
    hg.addColorStop(1.0, 'rgba(255, 160, 64, 0.0)');
    hCtx.fillStyle = hg;
    hCtx.fillRect(0, 0, 64, 64);
    const hTex = reg(new THREE.CanvasTexture(hCv));
    hTex.colorSpace = THREE.SRGBColorSpace;
    const haloGeo = reg(new THREE.PlaneGeometry(7.2, 7.2).rotateX(-Math.PI / 2));
    haloGeo.translate(0.45, 0.14, 0);
    matLampHalo = reg(new THREE.MeshBasicMaterial({
      map: hTex,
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
    roughness: 0.86, color: '#42703a', emissive: '#162d14', emissiveIntensity: 0.38,
  }));
  const cardGeo = reg(new THREE.PlaneGeometry(1, 1));
  const addTree = (wx, wz, trunkH = 7.4, crownR = 3.0) => {
    const tg = new THREE.Group();
    tg.position.set(wx, 0, wz);
    const tr = new THREE.Mesh(unitCyl, matBark);
    tr.scale.set(0.45, trunkH, 0.45); tr.position.y = trunkH * 0.5;
    tr.castShadow = true; tr.matrixAutoUpdate = false; tr.updateMatrix();
    tg.add(tr);
    for (let k = 0; k < 14; k++) {
      const a = k * 2.39996, frac = k / 14;
      const rad = 0.7 + frac * crownR;
      const card = new THREE.Mesh(cardGeo, matCrown);
      card.scale.set(3.4, 3.4, 1);
      card.position.set(Math.cos(a) * rad, trunkH + (1 - Math.abs(frac - 0.5)) * 1.2, Math.sin(a) * rad);
      card.rotation.set(((k % 3) - 1) * 0.4, a, ((k % 2) - 0.5) * 0.3);
      card.castShadow = true; card.matrixAutoUpdate = false; card.updateMatrix();
      tg.add(card);
    }
    root.add(tg);
    placed.push({ obj: tg, x: wx, z: wz, yOff: -0.05 });
  };
  for (const [tx, tz] of [
    [4536, -88], [4596, -86], [4612, -124], [4548, -150],
    [4830, -234], [4796, -190], [4762, -148],
  ]) addTree(tx, tz);

  const merger = createStaticMerger(root);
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
    merger.run();
  };
  updateLayout();

  const setNightGlow = (lvl = 0.4) => {
    const k = Math.max(0, Math.min(1, lvl));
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
    dispose: () => {
      merger.dispose();
      const seen = new Set();
      for (const r of owned) {
        if (!r || seen.has(r)) continue;
        seen.add(r);
        r.dispose?.();
      }
      root.removeFromParent();
    },
  };
}
