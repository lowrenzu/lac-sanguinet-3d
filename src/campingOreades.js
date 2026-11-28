// Domaine Les Oréades (Yelloh! Village · 602 Chemin de Sabas, Sanguinet — 44.4954°N, 1.0774°O)
// Reconstruction fidèle d'après vues aériennes drone & photos terrain :
//  1. Complexe central : Bâtiment L moderne toit gris-ardoise [48800,-16618], Restaurant-Bar toit tuile orange
//     [49054,-16394] / [48956,-16373] & grande terrasse parasols, Aile Accueil [49161,-16453] & drapeaux d'entrée.
//  2. Parc aquatique : grand lagon turquoise courbe avec îlot, pataugeoire circulaire blanche, bassin rectangulaire,
//     plage minérale travertin, transats blancs, parasols & paillote circulaire en chaume.
//  3. Terrain multisports (city-stade vert), aire de jeux enfants & château gonflable coloré.
//  4. Quartier Premium (cottages contemporains bois sombre à toits panneaux solaires + toiture végétalisée verte).
//  5. ~160 cottages & mobil-homes authentiques sur empreintes exactes IGN (Cabane Océane turquoise à couvre-joints blancs,
//     Chalet bois landais miel, Paillote toit de chaume + voile d'ombrage sable, Cottages pastel corail/lagon/sauge),
//     avec terrasses bois surélevées, tables, parasols, haies séparatives & arbres texturés EZ-Tree.
import * as THREE from 'three';
import { createStaticMerger } from './staticMerge.js';
import { applyPoliigonPbr } from './pbrTextures.js';
import { getBarkTexture, getLeafTexture } from './ezTreeTextures.js';

// Emprise du Domaine Les Oréades (au nord du Chemin de Sabas, derrière la Plage de Caton)
import { isOreadesBuilding } from './buildingFilters.js';
export { isOreadesBuilding };

// --- Textures procédurales légères (CanvasTexture) ---
function makeCladdingTex(baseHex, lineHex, vertical = true, withWindow = false) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 128);
  let s = 2719;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  if (vertical) {
    // Bardage bois vertical + couvre-joints (style Cabane Océane & Chalet bois)
    for (let x = 0; x < 256; x += 12) {
      ctx.fillStyle = `rgba(0,0,0,${(0.03 + rnd() * 0.06).toFixed(3)})`;
      ctx.fillRect(x, 0, 10, 128);
      ctx.fillStyle = lineHex;
      ctx.fillRect(x + 9, 0, 3, 128);
    }
  } else {
    // Bardage clin horizontal (style Paillote & Mobil-home pastel)
    for (let y = 0; y < 128; y += 10) {
      ctx.fillStyle = `rgba(0,0,0,${(0.03 + rnd() * 0.05).toFixed(3)})`;
      ctx.fillRect(0, y, 256, 8);
      ctx.fillStyle = lineHex;
      ctx.fillRect(0, y + 8, 256, 2);
    }
  }
  if (withWindow) {
    // Baie vitrée double + fenêtre latérale à encadrement blanc
    const drawWin = (wx, wy, ww, wh) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
      g.addColorStop(0, '#5a88ab');
      g.addColorStop(0.55, '#26445c');
      g.addColorStop(1, '#142636');
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
    };
    drawWin(24, 34, 42, 46);
    drawWin(94, 24, 68, 92);
    drawWin(188, 34, 42, 46);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeThatchTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#b49a67';
  ctx.fillRect(0, 0, 256, 256);
  let s = 6113;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * 256, y = rnd() * 256;
    const t = rnd();
    ctx.fillStyle = t < 0.35 ? 'rgba(116,94,54,0.45)' : t < 0.72 ? 'rgba(208,186,134,0.45)' : 'rgba(232,216,174,0.38)';
    ctx.fillRect(x, y, 1.8, 10 + rnd() * 14);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeSolarRoofTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  // Membrane grise claire de toiture moderne
  ctx.fillStyle = '#c8ced4';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#9aa3ac';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);
  // Panneaux photovoltaïques bleu nuit encadrés alu (comme sur les photos drone)
  for (let i = 0; i < 5; i++) {
    const px = 22 + i * 44;
    ctx.fillStyle = '#1b2b42';
    ctx.fillRect(px, 20, 36, 88);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, 20, 36, 88);
    ctx.strokeStyle = 'rgba(148,184,224,0.28)';
    ctx.lineWidth = 1;
    for (let r = 1; r < 4; r++) {
      ctx.beginPath();
      ctx.moveTo(px, 20 + r * 22);
      ctx.lineTo(px + 36, 20 + r * 22);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWoodDeckTex() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#a8875e';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    ctx.fillStyle = (y % 16 === 0) ? 'rgba(92,66,38,0.16)' : 'rgba(220,196,158,0.14)';
    ctx.fillRect(0, y, 128, 6);
    ctx.fillStyle = 'rgba(54,38,22,0.45)';
    ctx.fillRect(0, y + 6, 128, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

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

function makeRoofTileTex() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#c25b32';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 12) {
    ctx.fillStyle = 'rgba(65,24,10,0.22)';
    ctx.fillRect(0, y + 9, 128, 3);
    for (let x = 0; x < 128; x += 10) {
      ctx.fillStyle = ((x + y) % 20 === 0) ? 'rgba(240,140,86,0.22)' : 'rgba(90,34,14,0.16)';
      ctx.fillRect(x, y, 7, 9);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeCourtTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#4c8241';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 10, 232, 108);
  ctx.beginPath();
  ctx.moveTo(128, 10);
  ctx.lineTo(128, 118);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 64, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(12, 34, 28, 60);
  ctx.strokeRect(216, 34, 28, 60);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeModernFacadeTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  // Bandeau enduit crème/gris haut & bas + grandes baies panoramiques bleu-ardoise
  ctx.fillStyle = '#e4e0d8';
  ctx.fillRect(0, 0, 256, 128);
  const g = ctx.createLinearGradient(0, 18, 0, 114);
  g.addColorStop(0, '#5a83a4');
  g.addColorStop(0.5, '#25425c');
  g.addColorStop(1, '#132638');
  ctx.fillStyle = g;
  ctx.fillRect(8, 18, 240, 96);
  // Reflet lumineux diagonal
  ctx.fillStyle = 'rgba(225, 242, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(8, 40); ctx.lineTo(140, 18); ctx.lineTo(185, 18); ctx.lineTo(8, 72);
  ctx.closePath(); ctx.fill();
  // Meneaux aluminium anthracite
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
  ctx.font = sub ? 'bold 34px sans-serif' : 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, sub ? 48 : 64);
  if (sub) {
    ctx.fillStyle = accent;
    ctx.font = '600 22px sans-serif';
    ctx.fillText(sub, 256, 90);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Calcule l'orientation (yaw) et les dimensions (L >= W) d'un polygone rectangulaire IGN
function rectInfoFromPoly(pts) {
  let bestLen = 0, bestAng = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len > bestLen) {
      bestLen = len;
      bestAng = Math.atan2(-dz, dx); // angle de l'axe long (+X local) dans XZ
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
    offU: (minU + maxU) * 0.5,
    offV: (minV + maxV) * 0.5,
  };
}

export function createCampingOreades(scene, { buildingsData = [], sampleGroundYAt }) {
  const root = new THREE.Group();
  root.name = 'camping-les-oreades';
  scene.add(root);

  const geometries = [];
  const materials = [];
  const textures = [];
  const regG = g => { geometries.push(g); return g; };
  const regM = m => { materials.push(m); return m; };
  const regT = t => { textures.push(t); return t; };

  const gyAt = (x, z) => sampleGroundYAt(x, z);

  // Matériaux partagés (fusionnés par createStaticMerger → très peu de draw calls)
  const matDeck = regM(new THREE.MeshStandardMaterial({ map: regT(makeWoodDeckTex()), roughness: 0.90 }));
  const matTurquoiseWall = regM(new THREE.MeshStandardMaterial({ map: regT(makeCladdingTex('#4ba3c3', '#f4f7f8', true, true)), roughness: 0.80 }));
  const matWoodWall = regM(new THREE.MeshStandardMaterial({ map: regT(makeCladdingTex('#9d6836', '#67401d', true, true)), roughness: 0.86 }));
  const matSandWall = regM(new THREE.MeshStandardMaterial({ map: regT(makeCladdingTex('#e2d7be', '#c6ba9f', false, true)), roughness: 0.82 }));
  const matCoralWall = regM(new THREE.MeshStandardMaterial({ map: regT(makeCladdingTex('#c85a64', '#a4424c', false, true)), roughness: 0.80 }));
  const matSageWall = regM(new THREE.MeshStandardMaterial({ map: regT(makeCladdingTex('#7c9a7c', '#617c61', false, true)), roughness: 0.82 }));
  const matYellowWall = regM(new THREE.MeshStandardMaterial({ map: regT(makeCladdingTex('#dcc67c', '#bda75e', false, true)), roughness: 0.82 }));
  const matDarkTimber = regM(new THREE.MeshStandardMaterial({ map: regT(makeCladdingTex('#4a3c32', '#2f251e', true, true)), roughness: 0.86 }));

  const matRoofLight = regM(new THREE.MeshStandardMaterial({ color: '#cfd6dc', roughness: 0.72, metalness: 0.12 }));
  const matRoofDark = regM(new THREE.MeshStandardMaterial({ color: '#454c54', roughness: 0.76, metalness: 0.14 }));
  const matRoofOrange = regM(new THREE.MeshStandardMaterial({ map: regT(makeRoofTileTex()), roughness: 0.84 }));
  const matThatch = regM(new THREE.MeshStandardMaterial({ map: regT(makeThatchTex()), roughness: 0.96 }));
  const matSolarRoof = regM(new THREE.MeshStandardMaterial({ map: regT(makeSolarRoofTex()), roughness: 0.36, metalness: 0.35 }));
  const matShadeSail = regM(new THREE.MeshStandardMaterial({ color: '#e6d3a7', roughness: 0.88, side: THREE.DoubleSide }));

  const matPlasterModern = regM(new THREE.MeshStandardMaterial({ color: '#e6e4de', roughness: 0.84 }));
  applyPoliigonPbr(matPlasterModern, 'stucco', { repeat: [3, 2], normalScale: 0.48, tint: '#f0eee8', roughness: 0.92, trackArr: textures });
  const matModernGlassWall = regM(new THREE.MeshStandardMaterial({ map: regT(makeModernFacadeTex()), roughness: 0.28, metalness: 0.25 }));
  const matGreyRoof = regM(new THREE.MeshStandardMaterial({ color: '#58626b', roughness: 0.80 }));
  const matRock = regM(new THREE.MeshStandardMaterial({ color: '#cfc9bc', roughness: 0.94 }));
  const matLampGlow = regM(new THREE.MeshStandardMaterial({ color: '#fff8dc', emissive: '#ffcf70', emissiveIntensity: 0.85, roughness: 0.25 }));
  const matSignRecept = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex('RÉCEPTION · BUREAUX', 'DOMAINE LES ORÉADES ★★★★★', '#1b365d', '#ffffff', '#facc15')), roughness: 0.45 }));
  const matSignResto = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex('LA TABLE DU DOMAINE', 'RESTAURANT · BAR · LAGON', '#5c2c18', '#fffbeb', '#fbbf24')), roughness: 0.45 }));
  const matSignSpa = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex('ESPACE BIEN-ÊTRE · SPA', 'LES ORÉADES', '#263849', '#f8fafc', '#38bdf8')), roughness: 0.45 }));
  const matSignDir = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex('PISCINE ↗ · PLAGE ↗', 'RÉCEPTION · QUARTIER TAOS', '#6e4b2a', '#fffbeb', '#e6d3a7')), roughness: 0.65 }));
  const matCar1 = regM(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.35 }));
  const matCar2 = regM(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.35 }));
  const matCar3 = regM(new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35, metalness: 0.35 }));
  const matCar4 = regM(new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.35, metalness: 0.35 }));
  const matGlass = regM(new THREE.MeshStandardMaterial({ color: '#2b506e', roughness: 0.18, metalness: 0.35 }));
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
  const matParasolTaupe = regM(new THREE.MeshStandardMaterial({ color: '#786c60', roughness: 0.86, side: THREE.DoubleSide }));
  const matParasolCream = regM(new THREE.MeshStandardMaterial({ color: '#efeae0', roughness: 0.84, side: THREE.DoubleSide }));
  const matFurnitureDark = regM(new THREE.MeshStandardMaterial({ color: '#333b44', roughness: 0.72 }));
  const matWoodPicnic = regM(new THREE.MeshStandardMaterial({ color: '#8f673e', roughness: 0.88 }));
  const matGreenRoof = regM(new THREE.MeshStandardMaterial({ color: '#4d8a35', roughness: 0.94 }));
  const matCourt = regM(new THREE.MeshStandardMaterial({ map: regT(makeCourtTex()), roughness: 0.92 }));
  const matFence = regM(new THREE.MeshStandardMaterial({ color: '#2b343c', roughness: 0.70, metalness: 0.35 }));
  const matHedge = regM(new THREE.MeshStandardMaterial({ color: '#3b642c', roughness: 0.94 }));
  const matPlayRed = regM(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.62 }));
  const matPlayBlue = regM(new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.62 }));
  const matPlayYellow = regM(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.62 }));

  const matPineTrunk = regM(new THREE.MeshStandardMaterial({ map: getBarkTexture('pine', 'color', { x: 2, y: 0.45 }), color: '#d8c4b0', roughness: 0.94 }));
  const matOakTrunk = regM(new THREE.MeshStandardMaterial({ map: getBarkTexture('oak', 'color', { x: 2, y: 0.5 }), color: '#cfc4b4', roughness: 0.95 }));
  const matPineLeaf = regM(new THREE.MeshStandardMaterial({ map: getLeafTexture('pine'), color: '#9db58d', alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.92 }));
  const matOakLeaf = regM(new THREE.MeshStandardMaterial({ map: getLeafTexture('oak'), color: '#9bb384', alphaTest: 0.40, side: THREE.DoubleSide, roughness: 0.90 }));

  const addBox = (parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) => {
    const m = new THREE.Mesh(regG(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addParasol = (parent, x, y, z, matTop = matParasolCream, rad = 1.35) => {
    const pole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.03, 0.035, 2.25, 6)), matFurnitureDark);
    pole.position.set(x, y + 1.12, z);
    const top = new THREE.Mesh(regG(new THREE.ConeGeometry(rad, 0.42, 8)), matTop);
    top.position.set(x, y + 2.22, z);
    top.castShadow = true;
    parent.add(pole, top);
  };

  const addLounger = (parent, x, y, z, ry) => {
    addBox(parent, 0.68, 0.20, 1.85, matWhite, x, y + 0.16, z, 0, ry, 0, false);
    addBox(parent, 0.66, 0.08, 0.62, matWhite, x - Math.sin(ry) * 0.62, y + 0.38, z - Math.cos(ry) * 0.62, 0.48, ry, 0, false);
  };

  // =========================================================================
  // 1. COMPLEXE CENTRAL (Bâtiment L moderne gris, Restaurant toit tuile orange, Accueil & Terrasses)
  // =========================================================================
  const oreadesBuildings = buildingsData.filter(isOreadesBuilding);
  const coreKeys = new Set([
    '48800,-16618', // Grand bâtiment en L moderne gris-ardoise (Spa / Accueil / Salle)
    '49054,-16394', // Restaurant-Bar toit tuile orange
    '48956,-16373', // Extension terrasse couverte / bar piscine
    '49161,-16453', // Aile Accueil / Épicerie
    '49022,-16580', // Bloc services / sanitaires centraux
    '48750,-16458', // Local technique / vestiaires piscine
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
    root.add(body);

    // Toiture : soit terrasse moderne à rebord, soit toit en croupe tuile orange propre (normales strictement +Y)
    if (opts.pitchedOrange) {
      const ri = rectInfoFromPoly(pts);
      const hx = ri.len * 0.5 + 0.65, hz = ri.wid * 0.5 + 0.65;
      const ridge = Math.max(1.4, hx - hz * 0.65);
      const yE = baseY + h + 0.30, yR = yE + 2.55;
      const v = [
        -hx, yE, -hz,   hx, yE, -hz,   hx, yE, hz,   -hx, yE, hz,
        -ridge, yR, 0,  ridge, yR, 0,
      ];
      const uvs = [0, 0,  2, 0,  2, 2,  0, 2,  0.4, 1,  1.6, 1];
      // Enroulement CCW vu du dessus (+Y) pour que toutes les pentes pointent vers le ciel
      const idx = [0, 5, 1, 0, 4, 5,  2, 4, 3, 2, 5, 4,  3, 4, 0,  1, 5, 2];
      const rGeo = regG(new THREE.BufferGeometry());
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      rGeo.setIndex(idx);
      rGeo.computeVertexNormals();
      const roof = new THREE.Mesh(rGeo, roofMat);
      roof.position.set(bx, 0, bz);
      roof.rotation.y = ri.yaw;
      roof.castShadow = true;
      root.add(roof);
      // Faîtage terre cuite
      addBox(root, ridge * 2 + 0.3, 0.22, 0.28, roofMat, bx, yR + 0.05, bz, 0, ri.yaw, 0);
    } else {
      const capGeo = regG(new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.45, bevelSegments: 1 }));
      capGeo.rotateX(-Math.PI / 2);
      const cap = new THREE.Mesh(capGeo, roofMat);
      cap.position.set(bx, baseY + h + 0.30, bz);
      cap.castShadow = true;
      cap.receiveShadow = true;
      root.add(cap);
    }

    // Habillage architectural : baies vitrées panoramiques sur les grands pans du bâtiment
    if (opts.glazed) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], c = pts[(i + 1) % pts.length];
        const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz);
        if (L < 5.5) continue;
        const nx = dz / L, nz = -dx / L;
        const ry = Math.atan2(nx, nz);
        const mx = bx + (a[0] + c[0]) * 0.5 + nx * 0.14;
        const mz = bz + (a[1] + c[1]) * 0.5 + nz * 0.14;
        addBox(root, L * 0.84, Math.min(3.4, h * 0.68), 0.14, matModernGlassWall, mx, baseY + 0.35 + Math.min(1.85, h * 0.40), mz, 0, ry, 0, false);
      }
    }
  };

  extrudeIgnBuilding('48800,-16618', matPlasterModern, matGreyRoof, { height: 5.8, glazed: true });
  extrudeIgnBuilding('49054,-16394', matPlasterModern, matRoofOrange, { height: 4.8, pitchedOrange: true, glazed: true });
  extrudeIgnBuilding('48956,-16373', matDarkTimber, matGreyRoof, { height: 3.4, glazed: true });
  extrudeIgnBuilding('49161,-16453', matPlasterModern, matRoofLight, { height: 3.9, glazed: true });
  extrudeIgnBuilding('49022,-16580', matWoodWall, matGreyRoof, { height: 3.2, glazed: true });
  extrudeIgnBuilding('48750,-16458', matPlasterModern, matRoofLight, { height: 3.1 });

  // Enseignes & auvents d'entrée des bureaux, réception, restaurant et spa
  {
    const sy1 = gyAt(4916.1, -1645.3);
    addBox(root, 4.8, 1.05, 0.14, matSignRecept, 4916.5, sy1 + 3.7, -1635.8, 0, 0.28, 0);
    addBox(root, 6.2, 0.18, 2.8, matGreyRoof, 4916.5, sy1 + 3.05, -1634.6, 0, 0.28, 0);
    // Barrière levante d'entrée camping (rouge & blanche) sur l'allée d'accès Accueil
    const barY = gyAt(4907.5, -1618.0);
    addBox(root, 0.36, 1.15, 0.36, matPlayRed, 4905.2, barY + 0.58, -1618.5, 0, 0.28, 0);
    addBox(root, 4.6, 0.10, 0.10, matWhite, 4907.5, barY + 0.96, -1617.8, 0, 0.28, 0.12);

    const sy2 = gyAt(4905.4, -1639.4);
    addBox(root, 4.6, 0.96, 0.14, matSignResto, 4900.2, sy2 + 4.2, -1645.5, 0, -0.45, 0);

    const sy3 = gyAt(4880.0, -1661.8);
    addBox(root, 5.2, 1.05, 0.14, matSignSpa, 4880.5, sy3 + 5.1, -1668.5, 0, Math.PI - 0.22, 0);
    // Pergola bioclimatique sombre au-dessus de la terrasse du restaurant-bar
    const ty = gyAt(4896.0, -1646.5);
    addBox(root, 14.5, 0.22, 11.5, matTravertine, 4896.0, ty + 0.08, -1646.5, 0, 0.24, 0, false);
    for (const pxO of [-5.8, 0, 5.8]) {
      for (const pzO of [-4.2, 4.2]) {
        const px = 4896.0 + Math.cos(0.24) * pxO - Math.sin(0.24) * pzO;
        const pz = -1646.5 + Math.sin(0.24) * pxO + Math.cos(0.24) * pzO;
        addBox(root, 0.18, 3.1, 0.18, matFurnitureDark, px, ty + 1.6, pz, 0, 0.24, 0);
      }
    }
    for (let s = -4.0; s <= 4.0; s += 1.0) {
      addBox(root, 12.0, 0.08, 0.22, matFurnitureDark, 4896.0 - Math.sin(0.24) * s, ty + 3.15, -1646.5 + Math.cos(0.24) * s, 0, 0.24, 0);
    }
    for (let ix = -2; ix <= 2; ix++) {
      for (let iz = -1; iz <= 1; iz++) {
        const px = 4896.0 + ix * 2.6, pz = -1646.5 + iz * 3.1;
        addBox(root, 1.15, 0.72, 1.15, matWhite, px, gyAt(px, pz) + 0.42, pz, 0, 0.24, 0, false);
        if ((ix + iz) % 2 === 0) addParasol(root, px, gyAt(px, pz) + 0.14, pz, matParasolCream, 1.25);
      }
    }

    // Parking visiteurs devant les bureaux / aire de jeux (7 voitures garées en épis, comme sur la photo drone)
    const carMats = [matCar1, matCar2, matCar3, matCar4, matCar1, matCar2, matCar3];
    for (let c = 0; c < 7; c++) {
      const cx = 4923.5 + c * 2.65, cz = -1631.5 + c * 0.65, cy = gyAt(cx, cz);
      addBox(root, 1.85, 0.72, 4.15, carMats[c], cx, cy + 0.46, cz, 0, -0.24, 0);
      addBox(root, 1.58, 0.56, 2.05, matGlass, cx, cy + 1.02, cz - 0.15, 0, -0.24, 0, false);
    }
  }

  // Drapeaux d'entrée colorés Yelloh! Village le long du Chemin de Sabas ([4902, -1600])
  for (const [idx, [fx, fz]] of [[4895.0, -1601.5], [4900.5, -1599.8], [4906.0, -1598.0]].entries()) {
    const fy = gyAt(fx, fz);
    const pole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.04, 0.06, 6.2, 6)), matWhite);
    pole.position.set(fx, fy + 3.1, fz);
    root.add(pole);
    addBox(root, 0.05, 1.65, 0.65, idx === 1 ? matPlayRed : matPlayYellow, fx + 0.35, fy + 5.2, fz, 0, 0.35, 0, false);
  }

  // =========================================================================
  // 2. PARC AQUATIQUE 5 ÉTOILES (calé exactement au sud de La Table du Domaine · vue satellite)
  // =========================================================================
  {
    const px = 4882.0, pz = -1620.0, py = gyAt(px, pz);

    const deckShape = new THREE.Shape();
    deckShape.moveTo(-26, -15);
    deckShape.quadraticCurveTo(0, -20, 24, -13);
    deckShape.quadraticCurveTo(28, 2, 20, 15);
    deckShape.quadraticCurveTo(-2, 19, -24, 13);
    deckShape.quadraticCurveTo(-29, 0, -26, -15);
    const deckGeo = regG(new THREE.ExtrudeGeometry(deckShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.35, bevelSegments: 1 }));
    deckGeo.rotateX(-Math.PI / 2);
    const deckMesh = new THREE.Mesh(deckGeo, matTravertine);
    deckMesh.position.set(px, py + 0.04, pz);
    deckMesh.receiveShadow = true;
    root.add(deckMesh);

    // Grand lagon turquoise courbe
    const lagoonShape = new THREE.Shape();
    lagoonShape.moveTo(-8, -9);
    lagoonShape.bezierCurveTo(-14, -12, -16, -2, -11, 5);
    lagoonShape.bezierCurveTo(-6, 12, 6, 13, 12, 7);
    lagoonShape.bezierCurveTo(17, 2, 15, -7, 8, -9);
    lagoonShape.bezierCurveTo(2, -10, -2, -5, -8, -9);
    const rimGeo = regG(new THREE.ExtrudeGeometry(lagoonShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.65, bevelSegments: 2 }));
    rimGeo.rotateX(-Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, matPoolRim);
    rimMesh.position.set(px + 2.5, py + 0.14, pz - 1.5);
    root.add(rimMesh);

    const waterGeo = regG(new THREE.ShapeGeometry(lagoonShape, 20));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMesh = new THREE.Mesh(waterGeo, matPoolWater);
    waterMesh.position.set(px + 2.5, py + 0.44, pz - 1.5);
    root.add(waterMesh);

    // Îlot rocheux central + palmier dans le lagon + passerelle bois arquée + cascade rocheuse
    const islX = px + 2.5, islZ = pz - 2.0;
    const islBase = new THREE.Mesh(regG(new THREE.CylinderGeometry(2.1, 2.5, 0.62, 10)), matRock);
    islBase.position.set(islX, py + 0.48, islZ);
    const palmTr = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.14, 0.22, 3.6, 7)), matPineTrunk);
    palmTr.position.set(islX, py + 2.45, islZ);
    palmTr.rotation.z = 0.12;
    root.add(islBase, palmTr);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      addBox(root, 0.28, 0.06, 2.1, matGreenRoof, islX + 0.22 + Math.cos(a) * 0.95, py + 4.15, islZ + Math.sin(a) * 0.95, 0.32, -a + Math.PI * 0.5, 0);
    }
    // Passerelle bois arquée enjambant le col du lagon
    addBox(root, 6.2, 0.18, 1.55, matWoodPicnic, px - 1.8, py + 0.95, pz - 4.2, 0, 0.55, 0);
    for (const s of [-0.72, 0.72]) {
      addBox(root, 6.2, 0.08, 0.08, matWoodPicnic, px - 1.8 - Math.sin(0.55) * s, py + 1.65, pz - 4.2 + Math.cos(0.55) * s, 0, 0.55, 0);
    }
    // Cascade rocheuse (massif de rochers calcaires + chute d'eau écumeuse)
    for (const [rx, rz, rr, rh] of [[px + 10.5, pz + 4.2, 1.6, 1.5], [px + 12.0, pz + 3.0, 1.3, 1.1], [px + 9.2, pz + 5.0, 1.1, 0.95]]) {
      const rock = new THREE.Mesh(regG(new THREE.DodecahedronGeometry(rr, 0)), matRock);
      rock.scale.set(1.15, rh / rr, 1.0);
      rock.position.set(rx, py + rh * 0.65, rz);
      rock.castShadow = true;
      root.add(rock);
    }
    addBox(root, 1.2, 1.25, 0.22, matWhite, px + 9.8, py + 0.95, pz + 3.4, -0.35, -0.65, 0, false);

    // Pataugeoire circulaire + champignon arroseur rouge/blanc
    const patX = px + 17.5, patZ = pz - 3.5;
    const patRim = new THREE.Mesh(regG(new THREE.CylinderGeometry(4.4, 4.6, 0.26, 20)), matPoolRim);
    patRim.position.set(patX, py + 0.26, patZ);
    const patWater = new THREE.Mesh(regG(new THREE.CylinderGeometry(3.85, 3.85, 0.28, 20)), matPoolWater);
    patWater.position.set(patX, py + 0.30, patZ);
    const mushStem = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.18, 0.22, 1.85, 8)), matWhite);
    mushStem.position.set(patX, py + 1.25, patZ);
    const mushCap = new THREE.Mesh(regG(new THREE.ConeGeometry(1.15, 0.55, 12)), matPlayRed);
    mushCap.position.set(patX, py + 2.25, patZ);
    root.add(patRim, patWater, mushStem, mushCap);

    // Bassin rectangulaire chauffé + lignes de nage blanches
    const lapX = px - 16.5, lapZ = pz - 3.5;
    addBox(root, 7.6, 0.26, 12.6, matPoolRim, lapX, py + 0.25, lapZ, 0, -0.32, 0, false);
    addBox(root, 6.4, 0.30, 11.4, matPoolWater, lapX, py + 0.29, lapZ, 0, -0.32, 0, false);
    for (const u of [-1.4, 1.4]) {
      addBox(root, 0.10, 0.04, 10.6, matWhite, lapX + Math.cos(-0.32) * u, py + 0.46, lapZ + Math.sin(-0.32) * u, 0, -0.32, 0, false);
    }

    // Lits balinais à baldaquin blanc côté Sud du lagon + rangées de transats & parasols
    for (const [bxB, bzB] of [[px - 8.5, pz - 12.5], [px - 3.0, pz - 13.5], [px + 3.0, pz - 13.2]]) {
      addBox(root, 2.2, 0.45, 2.2, matWhite, bxB, py + 0.48, bzB, 0, 0.08, 0);
      addBox(root, 2.3, 0.08, 2.3, matParasolCream, bxB, py + 2.45, bzB, 0, 0.08, 0);
      for (const [ox, oz] of [[-1.02, -1.02], [1.02, -1.02], [-1.02, 1.02], [1.02, 1.02]]) {
        addBox(root, 0.08, 2.15, 0.08, matWoodPicnic, bxB + ox, py + 1.38, bzB + oz, 0, 0.08, 0, false);
      }
    }
    for (let i = 0; i < 9; i++) {
      addLounger(root, px - 10 + i * 2.5, py + 0.24, pz + 12.2, 0.05);
      if (i % 3 === 1) addParasol(root, px - 10 + i * 2.5, py + 0.26, pz + 13.4, matParasolCream, 1.35);
    }
    for (let i = 0; i < 6; i++) {
      addLounger(root, lapX - 5.2, py + 0.24, lapZ - 4.5 + i * 1.9, Math.PI * 0.5 - 0.32);
      if (i % 2 === 0) addParasol(root, lapX - 6.2, py + 0.26, lapZ - 4.5 + i * 1.9, matParasolTaupe, 1.25);
    }

    // Paillote circulaire à toit de chaume au bord Ouest de la piscine ([4844.5, -1637.5])
    const pHutX = 4844.5, pHutZ = -1637.5, pHutY = gyAt(pHutX, pHutZ);
    const hutBase = new THREE.Mesh(regG(new THREE.CylinderGeometry(2.4, 2.5, 2.2, 10)), matWoodPicnic);
    hutBase.position.set(pHutX, pHutY + 1.1, pHutZ);
    hutBase.castShadow = true;
    const hutRoof = new THREE.Mesh(regG(new THREE.ConeGeometry(3.2, 1.9, 10)), matThatch);
    hutRoof.position.set(pHutX, pHutY + 3.05, pHutZ);
    hutRoof.castShadow = true;
    root.add(hutBase, hutRoof);
  }

  // =========================================================================
  // 3. TERRAIN MULTISPORTS (CITY-STADE) & AIRE DE JEUX ENFANTS (CHÂTEAU GONFLABLE)
  // =========================================================================
  {
    // Multisport vert à l'Ouest de la piscine, juste au nord du Chemin de Sabas ([4816, -1610], vue satellite)
    const cx = 4816.0, cz = -1610.0, cy = gyAt(cx, cz);
    addBox(root, 18.0, 0.16, 10.5, matCourt, cx, cy + 0.10, cz, 0, -0.18, 0, false);
    // Clôture / pare-ballons périphérique + 2 buts blancs & paniers de basket
    for (const sz of [-5.25, 5.25]) {
      addBox(root, 18.0, 0.08, 0.08, matFence, cx - Math.sin(-0.18) * sz, cy + 2.4, cz + Math.cos(-0.18) * sz, 0, -0.18, 0, false);
      for (let u = -9; u <= 9; u += 4.5) {
        addBox(root, 0.08, 2.4, 0.08, matFence, cx + Math.cos(-0.18) * u - Math.sin(-0.18) * sz, cy + 1.2, cz + Math.sin(-0.18) * u + Math.cos(-0.18) * sz, 0, -0.18, 0, false);
      }
    }
    for (const endX of [-8.4, 8.4]) {
      const gx = cx + Math.cos(-0.18) * endX, gz = cz + Math.sin(-0.18) * endX;
      addBox(root, 0.10, 2.1, 3.0, matWhite, gx, cy + 1.15, gz, 0, -0.18, 0, false);
      addBox(root, 0.08, 0.9, 1.35, matWhite, gx, cy + 3.15, gz, 0, -0.18, 0, false);
    }

    // Aire de jeux enfants + château gonflable coloré à l'Est du restaurant ([4937, -1620])
    const jx = 4937.0, jz = -1620.0, jy = gyAt(jx, jz);
    addBox(root, 14.0, 0.14, 10.5, matGreenRoof, jx, jy + 0.08, jz, 0, 0.25, 0, false);
    // Structure gonflable emblématique rouge/bleue/jaune (visible en haut à gauche des photos drone)
    addBox(root, 4.6, 2.4, 3.8, matPlayRed, jx - 2.6, jy + 1.28, jz - 1.2, 0, 0.25, 0);
    addBox(root, 3.4, 1.4, 2.6, matPlayBlue, jx - 2.6, jy + 2.8, jz - 1.2, 0, 0.25, 0);
    for (const [ox, oz] of [[-2.0, -1.6], [2.0, -1.6], [-2.0, 1.6], [2.0, 1.6]]) {
      const tur = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.32, 0.36, 3.6, 8)), matPlayYellow);
      tur.position.set(jx - 2.6 + ox, jy + 1.85, jz - 1.2 + oz);
      root.add(tur);
    }
    // Portique / cabane bois enfants à droite
    addBox(root, 2.4, 2.2, 2.4, matWoodPicnic, jx + 3.2, jy + 1.15, jz + 1.4, 0, 0.25, 0);
    addBox(root, 2.8, 0.4, 2.8, matPlayBlue, jx + 3.2, jy + 2.4, jz + 1.4, 0, 0.25, 0);
  }

  // =========================================================================
  // 4. QUARTIER PREMIUM SOLAIRE (2 rangées de cottages modernes + toiture végétalisée)
  // =========================================================================
  const addSolarCottage = (cx, cz, yaw, len = 9.2, wid = 4.4) => {
    const cy = gyAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    g.rotation.y = yaw;
    root.add(g);
    addBox(g, len * 0.96, 2.85, wid * 0.94, matDarkTimber, 0, 1.45, 0);
    // Toit plat gris clair à panneaux photovoltaïques
    addBox(g, len + 0.55, 0.24, wid + 0.55, matSolarRoof, 0, 2.98, 0);
    // Terrasse bois avant + table
    addBox(g, len * 0.85, 0.22, 2.4, matDeck, 0, 0.14, wid * 0.5 + 1.15, 0, 0, 0, false);
    addBox(g, 1.35, 0.72, 0.85, matFurnitureDark, 0, 0.60, wid * 0.5 + 1.25, 0, 0, 0, false);
  };

  // 2 rangées parallèles de cottages solaires immédiatement à l'Ouest du bâtiment L (photos drone)
  const solarRows = [
    [4846.0, -1652.0], [4836.5, -1653.5], [4827.0, -1655.0], [4817.5, -1656.5],
    [4848.5, -1669.5], [4839.0, -1671.0], [4829.5, -1672.5], [4820.0, -1674.0],
    [4833.0, -1685.0], [4823.5, -1686.5],
  ];
  for (const [sx, sz] of solarRows) {
    addSolarCottage(sx, sz, 1.42, 9.2, 4.3);
  }
  // Grande toiture / talus végétalisé vert vif en bordure Nord du quartier Premium (très visible sur les 2 photos drone !)
  {
    const vx = 4834.0, vz = -1693.5, vy = gyAt(vx, vz);
    addBox(root, 28.0, 1.15, 5.2, matDarkTimber, vx, vy + 0.55, vz, 0, -0.16, 0);
    addBox(root, 29.0, 0.28, 6.0, matGreenRoof, vx, vy + 1.25, vz, 0, -0.16, 0);
  }

  // =========================================================================
  // 5. ~160 COTTAGES & MOBIL-HOMES AUTHENTIQUES SUR EMPREINTES EXACTES IGN
  //    (Cabane Océane turquoise, Chalet bois landais, Paillote toit chaume + voile d'ombrage, Pastel)
  // =========================================================================
  const pastelWalls = [matCoralWall, matTurquoiseWall, matSageWall, matYellowWall, matSandWall];

  for (let i = 0; i < oreadesBuildings.length; i++) {
    const b = oreadesBuildings[i];
    const key = `${b[0]},${b[1]}`;
    if (coreKeys.has(key)) continue;

    const bx = b[0] * 0.1, bz = b[1] * 0.1;
    // Évite tout doublon sur l'emprise exacte des cottages solaires & piscines déjà posés
    if (bx > 4812 && bx < 4855 && bz > -1696 && bz < -1646) continue;
    if (bx > 4844 && bx < 4902 && bz > -1646 && bz < -1608) continue;

    const pts = [];
    for (let k = 0; k < b[3].length; k += 2) pts.push([b[3][k] * 0.1, b[3][k + 1] * 0.1]);
    const ri = rectInfoFromPoly(pts);
    const by = gyAt(bx, bz);

    const g = new THREE.Group();
    g.position.set(bx, by, bz);
    g.rotation.y = ri.yaw;
    root.add(g);

    const L = ri.len;
    const W = ri.wid;
    const H = Math.max(2.65, Math.min(3.35, b[2] * 0.1));

    // Répartition fidèle des 4 styles Les Oréades selon la zone + hash déterministe
    const hHash = Math.abs((b[0] * 31 + b[1] * 17) | 0);
    let style;
    if (bx > 4915 && bz > -1815) {
      // Quartier Est (gauche de la photo drone 5) : cottages pastel colorés (corail, turquoise, sauge, jaune)
      style = (hHash % 5 === 0) ? 'paillote' : 'pastel';
    } else {
      const m = hHash % 4;
      style = m === 0 ? 'oceane' : m === 1 ? 'chalet' : m === 2 ? 'paillote' : 'pastel';
    }

    // Terrasse bois surélevée côté avant (+Z local) avec garde-corps latéraux & marches d'entrée
    const deckD = 2.45;
    addBox(g, L * 0.92, 0.24, deckD, matDeck, 0, 0.14, W * 0.5 + deckD * 0.5 - 0.15, 0, 0, 0, false);
    // Marches bois & rambardes latérales de terrasse
    addBox(g, 1.45, 0.12, 0.42, matWoodPicnic, 0, 0.08, W * 0.5 + deckD + 0.05, 0, 0, 0, false);
    for (const sx of [-L * 0.44, L * 0.44]) {
      addBox(g, 0.07, 0.85, deckD * 0.92, matWoodPicnic, sx, 0.62, W * 0.5 + deckD * 0.46, 0, 0, 0, false);
    }
    // Helper pignons triangulaires + faîtage pour fermer proprement sous les 2 pans de toit
    const addGablesAndRidge = (wallM, roofM, ridgeH) => {
      const gShape = new THREE.Shape();
      gShape.moveTo(-W * 0.5, 0);
      gShape.lineTo(W * 0.5, 0);
      gShape.lineTo(0, ridgeH);
      gShape.closePath();
      const gGeo = regG(new THREE.ShapeGeometry(gShape));
      gGeo.rotateY(Math.PI * 0.5);
      for (const sx of [-L * 0.5 - 0.02, L * 0.5 + 0.02]) {
        const gm = new THREE.Mesh(gGeo, wallM);
        gm.position.set(sx, H + 0.08, 0);
        if (sx < 0) gm.rotation.y = Math.PI;
        g.add(gm);
      }
      addBox(g, L + 0.50, 0.14, 0.18, roofM, 0, H + ridgeH + 0.10, 0, 0, 0, 0, false);
    };

    if (style === 'oceane') {
      // Photo 2 : Cabane Océane turquoise à couvre-joints blancs, pignons fermés, toit 2 pans clair + parasol & plancha
      addBox(g, L, H, W, matTurquoiseWall, 0, H * 0.5 + 0.08, 0);
      addGablesAndRidge(matTurquoiseWall, matRoofLight, W * 0.16);
      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(regG(new THREE.BoxGeometry(L + 0.45, 0.16, W * 0.56 + 0.30)), matRoofLight);
        slope.position.set(0, H + 0.36, side * W * 0.26);
        slope.rotation.x = side * 0.24;
        slope.castShadow = true;
        g.add(slope);
      }
      addBox(g, 1.35, 0.72, 0.85, matFurnitureDark, -0.4, 0.62, W * 0.5 + 1.15, 0, 0, 0, false);
      addBox(g, 0.58, 0.88, 0.48, matFurnitureDark, L * 0.32, 0.68, W * 0.5 + 0.55, 0, 0, 0, false); // plancha
      addParasol(g, 1.3, 0.26, W * 0.5 + 1.25, matParasolTaupe, 1.25);
    } else if (style === 'chalet') {
      // Photo 3 : Chalet bois landais miel chaleureux, pignons fermés, toit sombre + parasol brun
      addBox(g, L, H, W, matWoodWall, 0, H * 0.5 + 0.08, 0);
      addGablesAndRidge(matWoodWall, matRoofDark, W * 0.17);
      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(regG(new THREE.BoxGeometry(L + 0.55, 0.18, W * 0.58 + 0.32)), matRoofDark);
        slope.position.set(0, H + 0.40, side * W * 0.27);
        slope.rotation.x = side * 0.26;
        slope.castShadow = true;
        g.add(slope);
      }
      addBox(g, 1.40, 0.72, 0.90, matFurnitureDark, 0.4, 0.62, W * 0.5 + 1.15, 0, 0, 0, false);
      addParasol(g, -1.2, 0.26, W * 0.5 + 1.25, matParasolTaupe, 1.30);
    } else if (style === 'paillote') {
      // Photo 4 : Cottage Paillote bardage sable, pignons fermés, toit de chaume épais + voile d'ombrage sable + table pique-nique bois
      addBox(g, L, H, W, matSandWall, 0, H * 0.5 + 0.08, 0);
      addGablesAndRidge(matSandWall, matThatch, W * 0.18);
      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(regG(new THREE.BoxGeometry(L + 0.65, 0.26, W * 0.60 + 0.38)), matThatch);
        slope.position.set(0, H + 0.46, side * W * 0.28);
        slope.rotation.x = side * 0.28;
        slope.castShadow = true;
        g.add(slope);
      }
      const sailShape = new THREE.Shape();
      sailShape.moveTo(-L * 0.38, 0);
      sailShape.lineTo(L * 0.38, 0);
      sailShape.lineTo(0, deckD + 0.35);
      sailShape.closePath();
      const sailGeo = regG(new THREE.ShapeGeometry(sailShape));
      sailGeo.rotateX(Math.PI * 0.5 + 0.14);
      const sail = new THREE.Mesh(sailGeo, matShadeSail);
      sail.position.set(0, H - 0.12, W * 0.5 - 0.05);
      sail.castShadow = true;
      g.add(sail);
      addBox(g, 1.55, 0.72, 0.85, matWoodPicnic, 0, 0.62, W * 0.5 + 1.18, 0, 0, 0, false);
    } else {
      // Cottages pastel Oréades (corail, turquoise, sauge, jaune beurre) + pignons + toiture tôle claire
      const wMat = pastelWalls[hHash % pastelWalls.length];
      addBox(g, L, H, W, wMat, 0, H * 0.5 + 0.08, 0);
      addGablesAndRidge(wMat, matRoofLight, W * 0.14);
      for (const side of [-1, 1]) {
        const slope = new THREE.Mesh(regG(new THREE.BoxGeometry(L + 0.40, 0.14, W * 0.55 + 0.25)), matRoofLight);
        slope.position.set(0, H + 0.32, side * W * 0.25);
        slope.rotation.x = side * 0.22;
        slope.castShadow = true;
        g.add(slope);
      }
      if (hHash % 2 === 0) addParasol(g, 0.8, 0.26, W * 0.5 + 1.15, matParasolCream, 1.20);
    }

    // Haie verte séparative + cabanon de rangement bois (1 parcelle sur 5)
    if (hHash % 2 === 0) {
      addBox(g, 0.62, 1.25, W + deckD, matHedge, L * 0.5 + 0.95, 0.62, deckD * 0.25, 0, 0, 0, false);
    }
    if (hHash % 5 === 0) {
      addBox(g, 1.9, 2.05, 1.6, matWoodWall, -L * 0.5 - 1.35, 1.02, -0.4, 0, 0, 0);
      addBox(g, 2.2, 0.14, 1.9, matRoofDark, -L * 0.5 - 1.35, 2.12, -0.4, 0.14, 0, 0);
    }
  }

  // =========================================================================
  // 5B. MOBILIER DE RUES (Bornes lumineuses d'allées, panneaux directionnels bois & cabanons techniques)
  // =========================================================================
  {
    const lampPts = [
      // Allée centrale Nord-Sud depuis l'accueil
      [4901.0, -1622.0], [4903.5, -1650.0], [4904.8, -1678.0], [4907.0, -1706.0], [4908.0, -1732.0],
      // Grande allée transversale Est-Ouest
      [4835.0, -1744.0], [4862.0, -1739.0], [4888.0, -1735.0], [4928.0, -1732.0], [4956.0, -1730.0],
      // Allée du rond-point Est & quartier Premium
      [4942.0, -1662.0], [4942.0, -1680.0], [4932.0, -1696.0], [4952.0, -1696.0],
      [4856.0, -1656.0], [4854.0, -1678.0], [4812.0, -1664.0], [4812.0, -1688.0],
      // Allée sud-ouest boisée
      [4836.0, -1775.0], [4868.0, -1784.0], [4900.0, -1792.0], [4780.0, -1725.0], [4782.0, -1755.0],
    ];
    for (const [lx, lz] of lampPts) {
      const ly = gyAt(lx, lz);
      addBox(root, 0.14, 1.05, 0.14, matWoodPicnic, lx, ly + 0.52, lz, 0, 0, 0, false);
      addBox(root, 0.16, 0.18, 0.16, matLampGlow, lx, ly + 1.10, lz, 0, 0, 0, false);
      addBox(root, 0.22, 0.06, 0.22, matFurnitureDark, lx, ly + 1.22, lz, 0, 0, 0, false);
    }
    // Panneaux directionnels bois aux carrefours clés
    for (const [sx, sz, ry] of [[4906.0, -1668.0, -0.45], [4907.5, -1732.5, 0.12], [4942.0, -1684.5, -0.85]]) {
      const sy = gyAt(sx, sz);
      addBox(root, 0.12, 2.2, 0.12, matWoodPicnic, sx, sy + 1.1, sz, 0, ry, 0, false);
      addBox(root, 1.65, 0.52, 0.08, matSignDir, sx, sy + 1.95, sz, 0, ry, 0, false);
    }
  }

  // =========================================================================
  // 6. ARBRES D'OMBRAGE TEXTURÉS EZ-TREE AUTOUR DES PISCINES & ALLÉES PRINCIPALES
  // =========================================================================
  const addTree = (tx, tz, isPine, scale, seed) => {
    const ty = gyAt(tx, tz);
    const trunk = new THREE.Mesh(
      regG(new THREE.CylinderGeometry(0.24 * scale, 0.38 * scale, (isPine ? 5.6 : 4.2) * scale, 7)),
      isPine ? matPineTrunk : matOakTrunk
    );
    trunk.position.set(tx, ty + (isPine ? 2.75 : 2.05) * scale, tz);
    trunk.castShadow = true;
    root.add(trunk);

    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const nCards = isPine ? 24 : 26;
    const rx = (isPine ? 4.4 : 4.0) * scale;
    const ry = (isPine ? 1.8 : 2.6) * scale;
    const cy = ty + (isPine ? 6.4 : 5.6) * scale;
    const matL = isPine ? matPineLeaf : matOakLeaf;
    for (let k = 0; k < nCards; k++) {
      const u = rnd() * Math.PI * 2;
      const v = (rnd() - 0.5) * Math.PI * 0.8;
      const r = 0.25 + Math.pow(rnd(), 0.65) * 0.78;
      const sz = (isPine ? 3.2 : 3.0) * scale * (0.8 + rnd() * 0.45);
      const card = new THREE.Mesh(regG(new THREE.PlaneGeometry(sz, sz)), matL);
      card.position.set(tx + Math.cos(u) * Math.cos(v) * rx * r, cy + Math.sin(v) * ry * r, tz + Math.sin(u) * Math.cos(v) * rx * r);
      card.rotation.set((rnd() - 0.5) * 1.1, rnd() * Math.PI * 2, (rnd() - 0.5) * 1.1);
      card.castShadow = true;
      root.add(card);
    }
  };

  // Bosquets repères + végétation luxuriante du camping (comme sur les photos drone : chênes, pins & cyprès)
  const campTrees = [
    // Abords piscines, restaurant & aire de jeux
    [4841.0, -1615.0, true, 1.18, 9101], [4860.0, -1606.0, false, 1.12, 9102],
    [4878.0, -1605.0, false, 1.05, 9111], [4924.0, -1609.0, true, 1.25, 9103],
    [4945.0, -1635.0, false, 1.15, 9104], [4928.0, -1648.0, false, 1.10, 9112],
    [4848.0, -1632.0, false, 1.08, 9113], [4810.0, -1632.0, true, 1.15, 9114],
    // Autour du quartier Premium solaire & bâtiment L
    [4859.0, -1684.0, false, 1.25, 9105], [4868.0, -1696.0, false, 1.20, 9115],
    [4802.0, -1668.0, true, 1.15, 9106], [4805.0, -1688.0, false, 1.18, 9116],
    [4888.0, -1688.0, false, 1.30, 9117], [4895.0, -1706.0, false, 1.22, 9107],
    // Quartier Est (allées pastel & rond-point fleuri [4942, -1691])
    [4935.0, -1675.0, false, 1.12, 9118], [4955.0, -1682.0, false, 1.15, 9119],
    [4925.0, -1705.0, false, 1.18, 9108], [4960.0, -1712.0, false, 1.08, 9120],
    [4948.0, -1738.0, false, 1.15, 9121], [4918.0, -1748.0, false, 1.12, 9122],
    [4972.0, -1745.0, true, 1.15, 9123], [4985.0, -1705.0, false, 1.10, 9124],
    [4958.0, -1775.0, false, 1.20, 9125], [4922.0, -1788.0, false, 1.15, 9126],
    // Quartier Centre & Ouest (allées boisées de cottages)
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
  for (const [tx, tz, isPine, sc, sd] of campTrees) addTree(tx, tz, isPine, sc, sd);

  // Petit rond-point fleuri emblématique du quartier Est ([4942.5, -1691.5], visible en bas à gauche de la photo drone)
  {
    const rx = 4942.5, rz = -1691.5, ry = gyAt(rx, rz);
    const rLawn = new THREE.Mesh(regG(new THREE.CylinderGeometry(3.4, 3.6, 0.24, 16)), matGreenRoof);
    rLawn.position.set(rx, ry + 0.12, rz);
    root.add(rLawn);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const flw = new THREE.Mesh(regG(new THREE.SphereGeometry(0.45, 7, 5)), k % 2 === 0 ? matPlayYellow : matPlayRed);
      flw.scale.y = 0.55;
      flw.position.set(rx + Math.cos(a) * 2.1, ry + 0.34, rz + Math.sin(a) * 2.1);
      root.add(flw);
    }
  }

  // Fusion statique par matériau → réduit ~2 500 sous-objets à ~30 draw calls
  const merger = createStaticMerger(root);
  merger.run();

  const setVisible = v => { root.visible = Boolean(v); };
  const dispose = () => {
    merger.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return { root, setVisible, dispose };
}
