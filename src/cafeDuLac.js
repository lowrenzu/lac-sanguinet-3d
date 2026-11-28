// Modélisation fidèle du Café du Lac (182 Place de la Mairie, Sanguinet — Street View 44.48363, -1.07560) :
// - Aile nord-ouest en bardage bois bleu atlantique avec grandes baies, porte vitrée, ardoises & store « BAR RESTAURANT »
// - Angle ouest en brique ocre-rouge encadré de chaînages d'angle en pierre blonde, porte cintrée, enseigne « LE CAFÉ DU LAC » & tonneau
// - Aile sud-ouest en brique et pierre, pergola claire sur la terrasse latérale droite
// - Grande toiture en tuiles canal débordante au-dessus des stores, terrasse dallée, garde-corps sombre, tables et chaises bistrot
import * as THREE from 'three';
import { applyPoliigonPbr } from './pbrTextures.js';
import { createStaticMerger } from './staticMerge.js';
export { isCafeDuLacBuilding } from './buildingFilters.js';

function makeClapboardTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#237db8';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 16;
  const rh = 256 / rows;
  for (let i = 0; i < rows; i++) {
    const y = i * rh;
    const g = ctx.createLinearGradient(0, y, 0, y + rh);
    const shade = (i % 3 === 0 ? 4 : i % 3 === 1 ? -4 : 0);
    g.addColorStop(0.0, `rgb(${44 + shade}, ${136 + shade}, ${196 + shade})`);
    g.addColorStop(0.78, `rgb(${31 + shade}, ${118 + shade}, ${176 + shade})`);
    g.addColorStop(0.92, `rgb(${18 + shade}, ${82 + shade}, ${130 + shade})`);
    g.addColorStop(1.0, `rgb(${13 + shade}, ${64 + shade}, ${106 + shade})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 256, rh);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, y + 1, 256, 1);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.4);
  tex.anisotropy = 8;
  return tex;
}

function makeClapboardBumpTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  const rows = 16;
  const rh = 256 / rows;
  let seed = 109;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < rows; i++) {
    const y = i * rh;
    const g = ctx.createLinearGradient(0, y, 0, y + rh);
    g.addColorStop(0.0, 'rgb(115,115,115)');
    g.addColorStop(0.14, 'rgb(168,168,168)');
    g.addColorStop(0.80, 'rgb(232,232,232)');
    g.addColorStop(0.90, 'rgb(42,42,42)');
    g.addColorStop(1.0, 'rgb(28,28,28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 256, rh);
    // Fine horizontal wood grain relief
    for (let s = 0; s < 5; s++) {
      const gy = y + 2 + rnd() * (rh - 5);
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, gy, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.4);
  tex.anisotropy = 8;
  return tex;
}

function makeBrickTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#cbbba2';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 16;
  const cols = 6;
  const bh = 256 / rows;
  const bw = 256 / cols;
  let seed = 17;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const t = rnd();
      const red = Math.round(166 + (t - 0.5) * 34);
      const grn = Math.round(98 + (t - 0.5) * 26);
      const blu = Math.round(64 + (t - 0.5) * 18);
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(c * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      ctx.fillStyle = 'rgba(255,240,220,0.09)';
      ctx.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, 2);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1.5);
  tex.anisotropy = 8;
  return tex;
}

function makeBrickBumpTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgb(48,48,48)';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 16;
  const cols = 6;
  const bh = 256 / rows;
  const bw = 256 / cols;
  let seed = 17;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const v = Math.round(196 + (rnd() - 0.5) * 36);
      const x = c * bw + off + 1.5, y = r * bh + 1.5, w = bw - 3, h = bh - 3;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = `rgba(0,0,0,0.12)`;
      ctx.fillRect(x, y + h - 1.5, w, 1.5);
      for (let p = 0; p < 6; p++) {
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 1 + rnd() * (w - 3), y + 1 + rnd() * (h - 3), 2, 1.5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1.5);
  tex.anisotropy = 8;
  return tex;
}

function makeRoofTileTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#bc8a6c';
  ctx.fillRect(0, 0, 256, 256);
  const cols = 10;
  const rows = 8;
  const cw = 256 / cols;
  const rh = 256 / rows;
  let seed = 42;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = rnd();
      const cr = Math.round(186 + (t - 0.5) * 34);
      const cg = Math.round(134 + (t - 0.5) * 26);
      const cb = Math.round(104 + (t - 0.5) * 18);
      const x = c * cw;
      const y = r * rh;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0.0, `rgb(${Math.max(40, cr - 38)},${Math.max(25, cg - 24)},${Math.max(20, cb - 16)})`);
      g.addColorStop(0.32, `rgb(${cr},${cg},${cb})`);
      g.addColorStop(0.55, `rgb(${Math.min(245, cr + 22)},${Math.min(230, cg + 18)},${Math.min(210, cb + 14)})`);
      g.addColorStop(0.88, `rgb(${Math.max(45, cr - 28)},${Math.max(28, cg - 18)},${Math.max(22, cb - 14)})`);
      g.addColorStop(1.0, `rgb(${Math.max(35, cr - 45)},${Math.max(22, cg - 30)},${Math.max(18, cb - 20)})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh);
      ctx.fillStyle = 'rgba(28,16,12,0.28)';
      ctx.fillRect(x, y + rh - 2.5, cw, 2.5);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeRoofTileBumpTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  const cols = 10;
  const rows = 8;
  const cw = 256 / cols;
  const rh = 256 / rows;
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const jitter = Math.round((rnd() - 0.5) * 18);
      const x = c * cw, y = r * rh;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0.0, 'rgb(40,40,40)');
      g.addColorStop(0.25, `rgb(${168 + jitter},${168 + jitter},${168 + jitter})`);
      g.addColorStop(0.50, `rgb(${238 + Math.min(14, jitter)},${238 + Math.min(14, jitter)},${238 + Math.min(14, jitter)})`);
      g.addColorStop(0.75, `rgb(${168 + jitter},${168 + jitter},${168 + jitter})`);
      g.addColorStop(1.0, 'rgb(36,36,36)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh);
      // Overlap lip step between rows
      ctx.fillStyle = 'rgb(28,28,28)';
      ctx.fillRect(x, y + rh - 3, cw, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x, y, cw, 2);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makePlasterBumpTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, 128, 128);
  let seed = 823;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 2400; i++) {
    const v = Math.round(92 + rnd() * 72);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rnd() * 128, rnd() * 128, 1.5 + rnd() * 2.5, 1.5 + rnd() * 2.5);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = 8;
  return tex;
}

function makeSignTexture({ bg = '#2b323a', fg = '#f1f5f9', text = 'BAR   RESTAURANT', font = '500 42px Inter, Arial, sans-serif', border = null }) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 96;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 88);
  }
  ctx.fillStyle = fg;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function pushRoofTriangle(pos, norm, uv, a, b, c, edgeDir) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ac = new THREE.Vector3().subVectors(c, a);
  const n = new THREE.Vector3().crossVectors(ab, ac);
  let p0 = a, p1 = b, p2 = c;
  if (n.y < 0) {
    p1 = c;
    p2 = b;
    n.negate();
  }
  n.normalize();
  const perp = new THREE.Vector3(-edgeDir.z, 0, edgeDir.x);
  for (const p of [p0, p1, p2]) {
    pos.push(p.x, p.y, p.z);
    norm.push(n.x, n.y, n.z);
    uv.push(
      (p.x * edgeDir.x + p.z * edgeDir.z) * 0.42,
      (p.x * perp.x + p.z * perp.z) * 0.42
    );
  }
}

function buildHippedRoofGeometry(rimXZ, ridgeA, ridgeB, mapToRidgeIdx, eaveY, ridgeY) {
  const pos = [];
  const norm = [];
  const uv = [];
  const rA = new THREE.Vector3(ridgeA[0], ridgeY, ridgeA[1]);
  const rB = new THREE.Vector3(ridgeB[0], ridgeY, ridgeB[1]);
  const ridgePts = [rA, rB];
  const n = rimXZ.length;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const pA = new THREE.Vector3(rimXZ[i][0], eaveY, rimXZ[i][1]);
    const pB = new THREE.Vector3(rimXZ[j][0], eaveY, rimXZ[j][1]);
    const edgeDir = new THREE.Vector3().subVectors(pB, pA).setY(0).normalize();
    const ri = mapToRidgeIdx(i);
    const rj = mapToRidgeIdx(j);
    if (ri === rj) {
      pushRoofTriangle(pos, norm, uv, pA, pB, ridgePts[ri], edgeDir);
    } else {
      pushRoofTriangle(pos, norm, uv, pA, pB, ridgePts[rj], edgeDir);
      pushRoofTriangle(pos, norm, uv, pA, ridgePts[rj], ridgePts[ri], edgeDir);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

export function createCafeDuLac(parentGroup, { buildingsData, sampleGroundYAt }) {
  const root = new THREE.Group();
  root.name = 'cafe-du-lac';
  parentGroup.add(root);

  const mainB = (buildingsData || []).find(b => b[0] === 49672 && b[1] === -3060);
  if (!mainB) {
    return { root, updateLayout: () => {}, setVisible: v => { root.visible = v; }, dispose: () => {} };
  }

  const EAVE_H = 3.40;
  const SKIRT_Y = -1.20;
  const RIDGE_H = 5.48;

  // Emprise IGN réelle du corps principal (4235) :
  // P[10]->P[11] : aile bleue NO (12,2 m), P[11]->P[12] : angle brique O (4,6 m),
  // P[12]->P[0] : aile SO (5,7 m), P[0]->P[1] : côté pergola SE (7,2 m), P[1..10] : arrière
  const P = [];
  const bx0 = mainB[0] * 0.1, bz0 = mainB[1] * 0.1;
  for (let i = 0; i < mainB[3].length; i += 2) {
    P.push([bx0 + mainB[3][i] * 0.1, bz0 + mainB[3][i + 1] * 0.1]);
  }
  const cx = 4963.5, cz = -306.5;
  const rel = ([x, z]) => [x - cx, z - cz];

  const cafe = new THREE.Group();
  root.add(cafe);

  const textures = [];
  const materials = [];
  const geometries = [];
  const regTex = t => { textures.push(t); return t; };
  const regMat = m => { materials.push(m); return m; };
  const regGeo = g => { geometries.push(g); return g; };

  const texClap = regTex(makeClapboardTexture());
  const texClapBump = regTex(makeClapboardBumpTexture());
  const texBrick = regTex(makeBrickTexture());
  const texBrickBump = regTex(makeBrickBumpTexture());
  const texRoof = regTex(makeRoofTileTexture());
  const texRoofBump = regTex(makeRoofTileBumpTexture());
  const texPlasterBump = regTex(makePlasterBumpTexture());
  const texAwningSign = regTex(makeSignTexture({ bg: '#272e35', fg: '#f8fafc', text: 'BAR   RESTAURANT', font: '500 38px Inter, Arial, sans-serif' }));
  const texCafeSign = regTex(makeSignTexture({ bg: '#ece7dc', fg: '#1e3a5f', text: 'LE CAFÉ DU LAC', font: '600 44px Inter, Georgia, serif', border: '#c5bcab' }));

  const matClapboard = regMat(new THREE.MeshStandardMaterial({ map: texClap, bumpMap: texClapBump, bumpScale: 0.045, roughness: 0.72, metalness: 0.04 }));
  const matBrick = regMat(new THREE.MeshStandardMaterial({ map: texBrick, bumpMap: texBrickBump, bumpScale: 0.055, roughness: 0.86, metalness: 0.02 }));
  applyPoliigonPbr(matBrick, 'brick', { repeat: [2, 2], normalScale: 0.78, tint: '#ffffff', roughness: 0.90 });
  const matPlaster = regMat(new THREE.MeshStandardMaterial({ color: '#ddd5c6', bumpMap: texPlasterBump, bumpScale: 0.025, roughness: 0.88 }));
  applyPoliigonPbr(matPlaster, 'stucco', { repeat: [2.5, 2], normalScale: 0.42, tint: '#f2ece0', roughness: 0.92 });
  const matStoneQuoin = regMat(new THREE.MeshStandardMaterial({ color: '#e3d9c5', bumpMap: texPlasterBump, bumpScale: 0.028, roughness: 0.84 }));
  applyPoliigonPbr(matStoneQuoin, 'brick_light', { repeat: [1.5, 2.5], normalScale: 0.55, tint: '#f4eee2', roughness: 0.88 });
  const matRoof = regMat(new THREE.MeshStandardMaterial({ map: texRoof, bumpMap: texRoofBump, bumpScale: 0.075, roughness: 0.78, metalness: 0.02 }));
  const matAwning = regMat(new THREE.MeshStandardMaterial({ color: '#2b3239', roughness: 0.85 }));
  const matAwningSign = regMat(new THREE.MeshStandardMaterial({ map: texAwningSign, roughness: 0.72 }));
  const matCafeSign = regMat(new THREE.MeshStandardMaterial({ map: texCafeSign, roughness: 0.65 }));
  const matBlueTrim = regMat(new THREE.MeshStandardMaterial({ color: '#1b5f92', roughness: 0.55, metalness: 0.12 }));
  const matAnthracite = regMat(new THREE.MeshStandardMaterial({ color: '#2b3138', roughness: 0.48, metalness: 0.35 }));
  applyPoliigonPbr(matAnthracite, 'metal_painted', { repeat: [1.5, 1.5], normalScale: 0.36, tint: '#464f5a', roughness: 0.58 });
  const matGlass = regMat(new THREE.MeshStandardMaterial({ color: '#1c2f3f', roughness: 0.12, metalness: 0.45 }));
  const matTerrace = regMat(new THREE.MeshStandardMaterial({ color: '#9e9990', roughness: 0.90 }));
  applyPoliigonPbr(matTerrace, 'slate', { repeat: [5, 3], normalScale: 0.72, tint: '#c8c3ba', roughness: 0.88 });
  const matPergola = regMat(new THREE.MeshStandardMaterial({ color: '#e4e0d6', roughness: 0.65, metalness: 0.15 }));
  const matWood = regMat(new THREE.MeshStandardMaterial({ color: '#6d4e34', roughness: 0.80 }));
  applyPoliigonPbr(matWood, 'rattan', { repeat: [2, 2], normalScale: 0.65, tint: '#e8d8c2', roughness: 0.84 });
  const matFoliage = regMat(new THREE.MeshStandardMaterial({ color: '#3b6832', roughness: 0.88 }));
  const matChalk = regMat(new THREE.MeshStandardMaterial({ color: '#1e2226', roughness: 0.82 }));
  const matTableTop = regMat(new THREE.MeshStandardMaterial({ color: '#2f353b', roughness: 0.55, metalness: 0.25 }));

  const addBox = (w, h, d, mat, x, y, z, ry = 0, rx = 0, castShadow = true) => {
    const m = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.rotation.order = 'YXZ';
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    if (rx) m.rotation.x = rx;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    cafe.add(m);
    return m;
  };

  // Helper pour construire un pan de mur orienté sur un segment [A, B] (en coordonnées locales centrées sur cx, cz)
  // Pour ce polygone (aire négative en XZ), la normale sortante vaut (-dz/L, dx/L)
  const buildWallSegment = (aWorld, bWorld, mat, height = EAVE_H, thickness = 0.28) => {
    const [ax, az] = rel(aWorld);
    const [bx, bz] = rel(bWorld);
    const dx = bx - ax, dz = bz - az;
    const L = Math.hypot(dx, dz);
    const nx = -dz / L, nz = dx / L;
    const tx = dx / L, tz = dz / L;
    const ry = Math.atan2(nx, nz);
    const mx = (ax + bx) * 0.5 - nx * (thickness * 0.5);
    const mz = (az + bz) * 0.5 - nz * (thickness * 0.5);
    const totalH = height - SKIRT_Y;
    addBox(L + 0.06, totalH, thickness, mat, mx, SKIRT_Y + totalH * 0.5, mz, ry);
    return { ax, az, bx, bz, L, nx, nz, tx, tz, ry };
  };

  // Helper pour poser un élément dans le repère local d'un mur (u le long du mur depuis A, y altitude, out décalage vers l'extérieur)
  const placeOnWall = (w, h, d, mat, wall, u, y, out, rx = 0) => {
    const px = wall.ax + wall.tx * u + wall.nx * out;
    const pz = wall.az + wall.tz * u + wall.nz * out;
    return addBox(w, h, d, mat, px, y, pz, wall.ry, rx);
  };

  // --- 1. Murs extérieurs (aile NO bleue, angle O brique, aile SO brique + murs arrière crépi) ---
  const wNW = buildWallSegment(P[10], P[11], matClapboard);
  const wCorner = buildWallSegment(P[11], P[12], matBrick);
  const wSW = buildWallSegment(P[12], P[0], matBrick);
  for (let i = 0; i < 10; i++) {
    buildWallSegment(P[i], P[i + 1], matPlaster);
  }

  // Bande d'angle en bardage bleu à l'extrémité droite de l'aile SO (visible sur la photo à droite des briques)
  placeOnWall(0.92, EAVE_H, 0.06, matClapboard, wSW, wSW.L - 0.46, EAVE_H * 0.5, 0.02);

  // --- 2. Façades détaillées fidèles aux photos Street View ---
  // Aile NO bleue (12,2 m) : porte gauche + 2 grandes baies vitrées + porte droite + ardoises menus
  const addWindowBay = (wall, u, w, h, yCenter, frameMat = matAnthracite) => {
    placeOnWall(w + 0.14, h + 0.14, 0.08, frameMat, wall, u, yCenter, 0.03);
    placeOnWall(w, h, 0.04, matGlass, wall, u, yCenter, 0.06);
    placeOnWall(0.05, h, 0.07, frameMat, wall, u, yCenter, 0.06);
  };
  const addDoor = (wall, u, w, h, frameMat = matBlueTrim) => {
    placeOnWall(w + 0.14, h + 0.08, 0.08, frameMat, wall, u, h * 0.5, 0.03);
    placeOnWall(w - 0.08, h - 0.12, 0.04, matGlass, wall, u, h * 0.5 + 0.02, 0.06);
  };

  // Baies et portes de l'aile NO (de gauche P0 vers droite P1)
  addDoor(wNW, 2.35, 1.10, 2.30, matAnthracite);
  addWindowBay(wNW, 4.45, 2.15, 1.50, 1.62, matAnthracite);
  addDoor(wNW, 6.60, 1.05, 2.30, matAnthracite);
  addWindowBay(wNW, 8.95, 2.35, 1.50, 1.62, matAnthracite);
  // Petites ardoises noires sur le bardage bleu entre les baies
  placeOnWall(0.55, 0.80, 0.04, matChalk, wNW, 1.25, 1.55, 0.03);
  placeOnWall(0.48, 0.72, 0.04, matChalk, wNW, 10.85, 1.55, 0.03);

  // Angle ouest en brique (4,6 m) : chaînages de pierre blonde aux angles et autour de la porte centrale + enseigne cintrée
  const addQuoinColumn = (wall, u, hMax = 2.95) => {
    const step = 0.34;
    for (let k = 0; k * step < hMax; k++) {
      const wQ = (k % 2 === 0) ? 0.38 : 0.28;
      placeOnWall(wQ, step - 0.03, 0.09, matStoneQuoin, wall, u, k * step + step * 0.5, 0.035);
    }
  };
  addQuoinColumn(wCorner, 0.22);
  addQuoinColumn(wCorner, 1.55, 2.24);
  addQuoinColumn(wCorner, 3.07, 2.24);
  addQuoinColumn(wCorner, wCorner.L - 0.22);
  addDoor(wCorner, wCorner.L * 0.5, 1.18, 2.04, matBlueTrim);
  // Enseigne « LE CAFÉ DU LAC » au-dessus de la porte d'angle (sous le store pour rester bien lisible)
  placeOnWall(2.30, 0.36, 0.08, matCafeSign, wCorner, wCorner.L * 0.5, 2.26, 0.09);

  // Aile SO en brique (5,7 m) : 2 hautes fenêtres verticales encadrées de pierre + chaînages
  addQuoinColumn(wSW, 1.05, 2.55);
  addWindowBay(wSW, 1.85, 0.92, 1.68, 1.58, matBlueTrim);
  addQuoinColumn(wSW, 2.65, 2.55);
  addWindowBay(wSW, 3.55, 0.92, 1.68, 1.58, matBlueTrim);
  addQuoinColumn(wSW, 4.35, 2.55);

  // --- 3. Stores sombres et potelets sous le grand débord de toiture ---
  const addAwning = (wall, u0, u1, signMat = null) => {
    const len = u1 - u0;
    const um = (u0 + u1) * 0.5;
    // Toile inclinée descendant de 2,96 m contre le mur jusqu'à 2,62 m à 1,55 m en avant (ordre YXZ)
    placeOnWall(len, 0.05, 1.60, matAwning, wall, um, 2.79, 0.80, 0.21);
    // Lambrequin vertical avant (avec texte BAR RESTAURANT sur l'aile NO)
    placeOnWall(len, 0.24, 0.04, signMat || matAwning, wall, um, 2.54, 1.56);
    // Fins poteaux bleu-gris soutenant le débord
    const nPosts = Math.max(2, Math.round(len / 3.4) + 1);
    for (let i = 0; i < nPosts; i++) {
      const pu = u0 + 0.25 + ((len - 0.50) * i) / Math.max(1, nPosts - 1);
      placeOnWall(0.08, 2.85, 0.08, matBlueTrim, wall, pu, 1.425, 1.50);
    }
  };
  addAwning(wNW, 0.3, wNW.L - 0.2, matAwningSign);
  addAwning(wCorner, 0.1, wCorner.L - 0.1, null);
  addAwning(wSW, 0.1, wSW.L - 0.2, null);

  // --- 4. Grande toiture en tuiles canal débordante (couvrant 4235 + 4236) ---
  const mainRim = [
    rel([4963.9, -318.4]),
    rel([4955.0, -308.8]),
    rel([4954.6, -302.8]),
    rel([4958.0, -297.4]),
    rel([4966.0, -302.1]),
    rel([4966.7, -306.0]),
    rel([4973.1, -309.2]),
    rel([4965.5, -317.3]),
  ];
  const rN = rel([4965.0, -310.7]);
  const rS = rel([4962.6, -305.4]);
  const mainRoofGeo = regGeo(buildHippedRoofGeometry(
    mainRim, rN, rS,
    idx => (idx === 0 || idx >= 6 ? 0 : 1),
    EAVE_H, RIDGE_H
  ));
  const mainRoofMesh = new THREE.Mesh(mainRoofGeo, matRoof);
  mainRoofMesh.castShadow = true;
  mainRoofMesh.receiveShadow = true;
  cafe.add(mainRoofMesh);

  // Toiture secondaire sur l'annexe arrière (P6..P12)
  const rearRim = [
    rel([4966.4, -306.8]),
    rel([4968.8, -305.0]),
    rel([4969.9, -306.0]),
    rel([4973.4, -302.4]),
    rel([4976.6, -305.6]),
    rel([4975.3, -307.0]),
    rel([4972.8, -309.4]),
  ];
  const rrA = rel([4969.6, -307.2]);
  const rrB = rel([4973.4, -305.8]);
  const rearRoofGeo = regGeo(buildHippedRoofGeometry(
    rearRim, rrA, rrB,
    idx => (idx <= 1 || idx === 6 ? 0 : 1),
    EAVE_H, 4.95
  ));
  const rearRoofMesh = new THREE.Mesh(rearRoofGeo, matRoof);
  rearRoofMesh.castShadow = true;
  rearRoofMesh.receiveShadow = true;
  cafe.add(rearRoofMesh);

  // Bandeau de rive clair sous l'avant-toit (contour avant)
  for (let i = 0; i < 4; i++) {
    const a = mainRim[i], b = mainRim[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const L = Math.hypot(dx, dz);
    const ry = Math.atan2(-dz / L, dx / L);
    addBox(L + 0.08, 0.16, 0.10, matPergola, (a[0] + b[0]) * 0.5, EAVE_H - 0.05, (a[1] + b[1]) * 0.5, ry);
  }

  // --- 5. Pergola claire sur la terrasse latérale droite (visible sur la droite de la photo) ---
  const wRight = {
    ax: P[0][0] - cx,
    az: P[0][1] - cz,
    tx: (P[1][0] - P[0][0]) / Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]),
    tz: (P[1][1] - P[0][1]) / Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]),
  };
  {
    const nx = -wRight.tz, nz = wRight.tx;
    wRight.nx = nx;
    wRight.nz = nz;
    wRight.ry = Math.atan2(nx, nz);
    const pergL = 5.4, pergW = 3.2, pergH = 2.65;
    for (const u of [0.3, 2.7, 5.1]) {
      for (const out of [0.25, pergW]) {
        placeOnWall(0.10, pergH, 0.10, matPergola, wRight, u, pergH * 0.5, out);
      }
    }
    placeOnWall(pergL, 0.12, 0.10, matPergola, wRight, 2.7, pergH, 0.25);
    placeOnWall(pergL, 0.12, 0.10, matPergola, wRight, 2.7, pergH, pergW);
    for (let k = 0; k <= 7; k++) {
      placeOnWall(0.07, 0.10, pergW, matPergola, wRight, 0.3 + (k * 4.8) / 7, pergH, pergW * 0.5 + 0.12);
    }
  }

  // --- 6. Terrasse dallée en pierre grise & garde-corps métallique sombre ---
  const terraceRim = [
    rel([4963.7, -318.8]),
    rel([4954.8, -309.0]),
    rel([4954.1, -302.7]),
    rel([4957.7, -296.8]),
    rel([4965.4, -300.2]),
    rel([4966.2, -302.8]),
    rel([4965.2, -317.0]),
  ];
  {
    const shape = new THREE.Shape();
    shape.moveTo(terraceRim[0][0], -terraceRim[0][1]);
    for (let i = 1; i < terraceRim.length; i++) shape.lineTo(terraceRim[i][0], -terraceRim[i][1]);
    shape.closePath();
    const slabGeo = regGeo(new THREE.ExtrudeGeometry(shape, { depth: 1.15, bevelEnabled: false }));
    slabGeo.rotateX(-Math.PI / 2);
    const slab = new THREE.Mesh(slabGeo, matTerrace);
    slab.position.y = -1.07; // dessus à +0,08 m
    slab.receiveShadow = true;
    cafe.add(slab);
  }

  // Garde-corps sombre sur le pourtour rue (du haut de l'angle jusqu'à la fin de la pergola)
  const railPts = [
    rel([4954.9, -308.6]),
    rel([4954.2, -302.8]),
    rel([4957.8, -297.0]),
    rel([4965.2, -300.4]),
  ];
  for (let s = 0; s < railPts.length - 1; s++) {
    const a = railPts[s], b = railPts[s + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const L = Math.hypot(dx, dz);
    const ry = Math.atan2(-dz / L, dx / L);
    const mx = (a[0] + b[0]) * 0.5, mz = (a[1] + b[1]) * 0.5;
    addBox(L, 0.05, 0.04, matAnthracite, mx, 0.96, mz, ry);
    addBox(L, 0.035, 0.035, matAnthracite, mx, 0.52, mz, ry);
    const nPosts = Math.max(2, Math.round(L / 1.15) + 1);
    for (let k = 0; k < nPosts; k++) {
      const t = k / (nPosts - 1);
      addBox(0.045, 0.92, 0.045, matAnthracite, a[0] + dx * t, 0.52, a[1] + dz * t, ry);
    }
  }

  // --- 7. Mobilier bistrot, jardinières, chevalet & tonneau emblématique à l'angle ---
  // Tonneau en chêne devant l'angle gauche
  {
    const barrelG = regGeo(new THREE.CylinderGeometry(0.30, 0.27, 0.88, 12));
    const hoopG = regGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 12));
    const bx = P[11][0] - cx + wCorner.nx * 1.18 + wCorner.tx * 0.45;
    const bz = P[11][1] - cz + wCorner.nz * 1.18 + wCorner.tz * 0.45;
    const bar = new THREE.Mesh(barrelG, matWood);
    bar.position.set(bx, 0.52, bz);
    bar.castShadow = true;
    bar.receiveShadow = true;
    cafe.add(bar);
    for (const hy of [0.22, 0.82]) {
      const hp = new THREE.Mesh(hoopG, matAnthracite);
      hp.position.set(bx, hy, bz);
      cafe.add(hp);
    }
  }

  // Jardinières sombres et arbustes le long de la terrasse gauche (aile NO)
  for (const u of [1.2, 2.5, 4.1, 5.6]) {
    placeOnWall(0.95, 0.42, 0.38, matAnthracite, wNW, u, 0.29, 1.82);
    placeOnWall(0.82, 0.48, 0.30, matFoliage, wNW, u, 0.68, 1.82);
  }
  // Panneau chevalet blanc / menu à gauche de l'entrée NO
  placeOnWall(0.58, 0.92, 0.06, matPergola, wNW, 0.65, 0.56, 2.02);

  // Tables et chaises bistrot en InstancedMesh (18 tables + 36 chaises = 2 appels de dessin)
  const tableSpecs = [];
  for (const u of [3.5, 5.1, 7.6, 9.2, 10.7]) tableSpecs.push({ wall: wNW, u, out: 1.05 });
  for (const u of [1.1, 3.4]) tableSpecs.push({ wall: wCorner, u, out: 1.35 });
  for (const u of [1.1, 2.4, 3.8, 5.0]) tableSpecs.push({ wall: wSW, u, out: 1.35 });
  for (const u of [1.1, 2.4, 3.7, 4.8]) {
    tableSpecs.push({ wall: wRight, u, out: 1.15 });
    tableSpecs.push({ wall: wRight, u, out: 2.35 });
  }

  const topGeo = regGeo(new THREE.BoxGeometry(0.68, 0.04, 0.68));
  const legGeo = regGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6));
  const chairGeo = regGeo(new THREE.BoxGeometry(0.40, 0.44, 0.40));
  const topInst = new THREE.InstancedMesh(topGeo, matTableTop, tableSpecs.length);
  const legInst = new THREE.InstancedMesh(legGeo, matAnthracite, tableSpecs.length);
  const chairInst = new THREE.InstancedMesh(chairGeo, matChalk, tableSpecs.length * 2);
  topInst.castShadow = true;
  topInst.receiveShadow = true;
  chairInst.castShadow = true;
  const dummy = new THREE.Object3D();
  tableSpecs.forEach((sp, i) => {
    const px = sp.wall.ax + sp.wall.tx * sp.u + sp.wall.nx * sp.out;
    const pz = sp.wall.az + sp.wall.tz * sp.u + sp.wall.nz * sp.out;
    dummy.rotation.set(0, sp.wall.ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(px, 0.80, pz);
    dummy.updateMatrix();
    topInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(px, 0.44, pz);
    dummy.updateMatrix();
    legInst.setMatrixAt(i, dummy.matrix);

    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -0.48 : 0.48;
      dummy.position.set(px + sp.wall.tx * side, 0.30, pz + sp.wall.tz * side);
      dummy.updateMatrix();
      chairInst.setMatrixAt(i * 2 + s, dummy.matrix);
    }
  });
  topInst.instanceMatrix.needsUpdate = true;
  legInst.instanceMatrix.needsUpdate = true;
  chairInst.instanceMatrix.needsUpdate = true;
  topInst.computeBoundingSphere();
  legInst.computeBoundingSphere();
  chairInst.computeBoundingSphere();
  cafe.add(topInst, legInst, chairInst);

  const merger = createStaticMerger(cafe);

  const updateLayout = () => {
    const gy = sampleGroundYAt(cx, cz);
    cafe.position.set(cx, gy, cz);
    merger.run();
  };
  updateLayout();

  const setVisible = v => { root.visible = Boolean(v); };

  const dispose = () => {
    merger.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return { root, updateLayout, setVisible, dispose };
}
