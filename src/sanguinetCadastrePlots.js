// Parcelles cadastrales délimitées de tout Sanguinet (hors les 6 quartiers HD GLB déjà sculptés) :
// - Haies persistantes ondulées (profil chanfreiné 5 points + AO vertical + texture feuillage PBR)
// - Murets crépis landais avec chaperon pierre & piliers d'entrée (ouvertures portail 4,1 m)
// - Clôtures bois pin des Landes sur soubassement maçonné
// - Allées carrossables gravillonnées / enrobées reliées à la voirie
// - Piscines réelles détectées sur ortho_sanguinet.webp (margelles calcaires + eau turquoise)
// - Massifs & arbustes de jardin fusionnés sans surcoût de draw call
// - Ruban d'occlusion ambiante au sol sous chaque haie / muret
//
// Tuilage spatial 250 m x 250 m + 1 maillage fusionné par matériau et par tuile + cullByDistance.
import * as THREE from 'three';
import { fetchT } from './dataLoader.js';
import { applyPoliigonPbr } from './pbrTextures.js';
import { isInActiveQuartierGlbZone } from './buildingFilters.js';

// Teintes linéaires calibrées sur les haies olive lumineuses de rue_cafe_eglise.glb (zéro double-assombrissement)
const HEDGE_TONES = [
  new THREE.Color('#dce8c2'),
  new THREE.Color('#d2e2b4'),
  new THREE.Color('#e2ebc6'),
  new THREE.Color('#c8dba8'),
  new THREE.Color('#e6ecc4'),
];

function createBuf() {
  return { pos: [], uv: [], col: [], idx: [], localY: [] };
}

function pushVert(b, x, y, z, localY, u, v, r, g, bl) {
  const id = b.pos.length / 3;
  b.pos.push(x, y, z);
  b.uv.push(u, v);
  b.col.push(r, g, bl);
  b.localY.push(localY);
  return id;
}

function pushQuad(b, i0, i1, i2, i3) {
  b.idx.push(i0, i1, i2, i0, i2, i3);
}

function finalizeBuf(b) {
  if (!b.idx.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  geo.setIndex(b.idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return { geo, localY: new Float32Array(b.localY) };
}

// Texture feuillage de haie lumineuse calibrée sur rue_cafe_eglise (verts olive naturels des Landes)
function createSunlitHedgeTexture(maxAniso) {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#6e8f44';
  ctx.fillRect(0, 0, N, N);
  let s = 8419;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const cols = ['#537031', '#65853d', '#799c4a', '#8eb058', '#a4c368', '#b5cf78'];
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = cols[(rnd() * cols.length) | 0];
    ctx.beginPath();
    ctx.ellipse(rnd() * N, rnd() * N, 3 + rnd() * 5.5, 2 + rnd() * 4.2, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

// Texture douce d'ombre de contact (AO au sol sous haies & murets) — fonctionne en WebGL2 & WebGPU
function createContactAoTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 8;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0.0, 'rgba(24, 34, 16, 0.0)');
  g.addColorStop(0.26, 'rgba(24, 34, 16, 0.13)');
  g.addColorStop(0.5, 'rgba(20, 30, 14, 0.24)');
  g.addColorStop(0.74, 'rgba(24, 34, 16, 0.13)');
  g.addColorStop(1.0, 'rgba(24, 34, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 8);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Texture lames de clôture bois pin des Landes (horizontales + veinage léger)
function createPineFenceTexture(maxAniso) {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#a87d52';
  ctx.fillRect(0, 0, N, N);
  let s = 40287;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const slats = 8;
  const sh = N / slats;
  for (let i = 0; i < slats; i++) {
    const y = i * sh;
    const d = (rnd() - 0.5) * 24;
    ctx.fillStyle = `rgb(${Math.round(168 + d)},${Math.round(126 + d * 0.78)},${Math.round(84 + d * 0.55)})`;
    ctx.fillRect(0, y + 2, N, sh - 3);
    // Veinage bois horizontal
    for (let k = 0; k < 14; k++) {
      ctx.fillStyle = `rgba(68, 44, 24, ${0.05 + rnd() * 0.09})`;
      ctx.fillRect(0, y + 3 + rnd() * (sh - 6), N, 1 + rnd() * 1.4);
    }
    // Rainure sombre entre lames
    ctx.fillStyle = 'rgba(46, 30, 16, 0.55)';
    ctx.fillRect(0, y, N, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

// Texture eau de piscine turquoise avec caustiques légères
function createPoolWaterTexture(maxAniso) {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, N, N);
  g.addColorStop(0.0, '#2bb8d8');
  g.addColorStop(0.5, '#3fd0ea');
  g.addColorStop(1.0, '#23a6c8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, N, N);
  let s = 1919;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  ctx.strokeStyle = 'rgba(218, 252, 255, 0.28)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 42; i++) {
    ctx.beginPath();
    ctx.ellipse(rnd() * N, rnd() * N, 8 + rnd() * 24, 5 + rnd() * 14, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

// Ajoute un ruban d'AO de contact au sol le long d'un segment [x0,z0]->[x1,z1]
function appendContactAoRibbon(buf, x0, z0, x1, z1, halfW, sampleGroundYAt) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.5) return;
  const ux = dx / len;
  const uz = dz / len;
  const rx = -uz;
  const rz = ux;
  const nSegs = Math.max(1, Math.ceil(len / 3.0));
  let prevL = -1;
  let prevR = -1;
  for (let s = 0; s <= nSegs; s++) {
    const t = s / nSegs;
    const cx = x0 + dx * t;
    const cz = z0 + dz * t;
    const lx = cx - rx * halfW;
    const lz = cz - rz * halfW;
    const rpx = cx + rx * halfW;
    const rpz = cz + rz * halfW;
    const ly = sampleGroundYAt(lx, lz);
    const ry = sampleGroundYAt(rpx, rpz);
    const iL = pushVert(buf, lx, ly + 0.038, lz, 0.038, 0, t * len * 0.5, 1, 1, 1);
    const iR = pushVert(buf, rpx, ry + 0.038, rpz, 0.038, 1, t * len * 0.5, 1, 1, 1);
    if (s > 0) {
      // (prevR - prevL) x (iL - prevL) = (+r) x u = +Y UP
      pushQuad(buf, prevL, prevR, iR, iL);
    }
    prevL = iL;
    prevR = iR;
  }
}

// Extrusion d'un profil 2D fermé (gauche bas -> haut -> droite bas) le long d'une polyligne drapée
// Ordre du profil `prof` : [{ r: offsetRight, y: localY, ao: brightMult, v: uvV }]
function appendExtrudedStrip(buf, pts, prof, baseColor, uvScaleU, closedCaps) {
  const nPts = pts.length;
  const nProf = prof.length;
  if (nPts < 2 || nProf < 2) return;
  const ringIds = [];
  let dist = 0;

  for (let s = 0; s < nPts; s++) {
    const p = pts[s];
    if (s > 0) dist += Math.hypot(p.x - pts[s - 1].x, p.z - pts[s - 1].z);
    const pPrev = pts[Math.max(0, s - 1)];
    const pNext = pts[Math.min(nPts - 1, s + 1)];
    let tx = pNext.x - pPrev.x;
    let tz = pNext.z - pPrev.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const rx = -tz;
    const rz = tx;
    const u = dist * uvScaleU;

    const ring = new Array(nProf);
    for (let k = 0; k < nProf; k++) {
      const pr = prof[k];
      const vx = p.x + rx * (pr.r * (p.wMul ?? 1));
      const vz = p.z + rz * (pr.r * (p.wMul ?? 1));
      const locY = pr.y > 0 ? pr.y * (p.hMul ?? 1) : pr.y;
      const vy = p.gy + locY;
      const ao = pr.ao;
      ring[k] = pushVert(
        buf,
        vx,
        vy,
        vz,
        locY,
        u,
        pr.v,
        Math.min(1.4, baseColor.r * ao),
        Math.min(1.4, baseColor.g * ao),
        Math.min(1.4, baseColor.b * ao),
      );
    }
    ringIds.push(ring);

    if (s > 0) {
      const r0 = ringIds[s - 1];
      const r1 = ringIds[s];
      for (let k = 0; k < nProf - 1; k++) {
        // Normale extérieure garantie : (r0[k+1] - r0[k]) x (r1[k] - r0[k])
        pushQuad(buf, r0[k], r0[k + 1], r1[k + 1], r1[k]);
      }
    }
  }

  if (closedCaps && nProf >= 4) {
    // Cap début (normale -u) & Cap fin (normale +u)
    const rStart = ringIds[0];
    const rEnd = ringIds[nPts - 1];
    for (let k = 1; k < nProf - 2; k++) {
      buf.idx.push(rStart[0], rStart[k + 1], rStart[k]);
      buf.idx.push(rEnd[0], rEnd[k], rEnd[k + 1]);
    }
    if (nProf >= 4) {
      buf.idx.push(rStart[0], rStart[nProf - 1], rStart[nProf - 2]);
      buf.idx.push(rEnd[0], rEnd[nProf - 2], rEnd[nProf - 1]);
    }
  }
}

// Ajoute une haie ondulée organique chanfreinée 6 points (aspect rue_cafe_eglise)
function appendWavyHedge(buf, aoBuf, seg, sampleGroundYAt) {
  const [x0, z0, x1, z1, h, toneIdx] = seg;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1.2) return;
  const ux = dx / len;
  const uz = dz / len;
  const rx = -uz;
  const rz = ux;
  const nSegs = Math.max(2, Math.ceil(len / 1.9));

  const pts = [];
  for (let s = 0; s <= nSegs; s++) {
    const t = s / nSegs;
    const env = Math.sin(t * Math.PI); // atténue l'ondulation aux extrémités pour des jonctions propres
    const bx = x0 + dx * t;
    const bz = z0 + dz * t;
    const wave = (Math.sin(bx * 0.55 + bz * 0.42) * 0.65 + Math.cos(bx * 1.15 - bz * 0.88) * 0.35);
    const latOff = wave * 0.11 * env;
    const wx = bx + rx * latOff;
    const wz = bz + rz * latOff;
    const gy = sampleGroundYAt(wx, wz);
    const hMul = 1.0 + Math.sin(bx * 0.72 - bz * 0.63) * 0.085;
    const wMul = 1.0 + Math.cos(bx * 0.91 + bz * 0.57) * 0.11;
    pts.push({ x: wx, z: wz, gy, hMul, wMul });
  }

  // Profil chanfreiné 6 points (largeur 0,84 m, couronne douce, ancré -0,16 m)
  const hwBase = 0.40;
  const hwMid = 0.45;
  const hwTop = 0.22;
  const prof = [
    { r: -hwBase, y: -0.16, ao: 0.72, v: 0.0 },
    { r: -hwMid,  y: h * 0.66, ao: 0.96, v: 0.65 },
    { r: -hwTop,  y: h * 0.98, ao: 1.12, v: 1.05 },
    { r:  hwTop,  y: h * 0.98, ao: 1.15, v: 1.45 },
    { r:  hwMid,  y: h * 0.66, ao: 0.94, v: 1.85 },
    { r:  hwBase, y: -0.16, ao: 0.70, v: 2.50 },
  ];

  const col = HEDGE_TONES[(toneIdx ?? 0) % HEDGE_TONES.length];
  appendExtrudedStrip(buf, pts, prof, col, 0.55, true);
  appendContactAoRibbon(aoBuf, x0, z0, x1, z1, 0.76, sampleGroundYAt);
}

// Ajoute un petit pilier maçonné avec chaperon pierre (extrémités de muret / portail)
function appendPillar(buf, cx, cz, halfW, h, sampleGroundYAt, wallCol, capCol) {
  const gy = sampleGroundYAt(cx, cz);
  const pts = [
    { x: cx - halfW, z: cz, gy },
    { x: cx + halfW, z: cz, gy },
  ];
  const profBody = [
    { r: -halfW, y: -0.18, ao: 0.84, v: 0.0 },
    { r: -halfW, y: h, ao: 1.0, v: 1.0 },
    { r:  halfW, y: h, ao: 1.02, v: 1.4 },
    { r:  halfW, y: -0.18, ao: 0.84, v: 2.4 },
  ];
  appendExtrudedStrip(buf, pts, profBody, wallCol, 0.8, true);

  const cw = halfW + 0.05;
  const ptsCap = [
    { x: cx - cw, z: cz, gy },
    { x: cx + cw, z: cz, gy },
  ];
  const profCap = [
    { r: -cw, y: h, ao: 0.95, v: 0.0 },
    { r: -cw * 0.85, y: h + 0.09, ao: 1.08, v: 0.2 },
    { r:  cw * 0.85, y: h + 0.09, ao: 1.08, v: 0.6 },
    { r:  cw, y: h, ao: 0.95, v: 0.8 },
  ];
  appendExtrudedStrip(buf, ptsCap, profCap, capCol, 0.8, true);
}

// Ajoute un muret crépi landais avec chaperon pierre & piliers d'extrémité
const WALL_CREAM = new THREE.Color('#efe7d6');
const CAP_STONE = new THREE.Color('#dcd0b8');
function appendLowWall(buf, aoBuf, seg, sampleGroundYAt) {
  const [x0, z0, x1, z1, h] = seg;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1.2) return;
  const nSegs = Math.max(1, Math.ceil(len / 3.0));
  const pts = [];
  for (let s = 0; s <= nSegs; s++) {
    const t = s / nSegs;
    const x = x0 + dx * t;
    const z = z0 + dz * t;
    pts.push({ x, z, gy: sampleGroundYAt(x, z) });
  }
  const bodyH = Math.max(0.65, h - 0.08);
  const profBody = [
    { r: -0.15, y: -0.16, ao: 0.82, v: 0.0 },
    { r: -0.15, y: bodyH, ao: 1.0, v: 0.8 },
    { r:  0.15, y: bodyH, ao: 1.02, v: 1.05 },
    { r:  0.15, y: -0.16, ao: 0.82, v: 1.85 },
  ];
  appendExtrudedStrip(buf, pts, profBody, WALL_CREAM, 0.45, true);

  // Chaperon pierre saillant
  const profCap = [
    { r: -0.20, y: bodyH, ao: 0.94, v: 0.0 },
    { r: -0.18, y: bodyH + 0.085, ao: 1.08, v: 0.15 },
    { r:  0.18, y: bodyH + 0.085, ao: 1.08, v: 0.45 },
    { r:  0.20, y: bodyH, ao: 0.94, v: 0.6 },
  ];
  appendExtrudedStrip(buf, pts, profCap, CAP_STONE, 0.45, true);

  // Piliers d'extrémité pour soigner chaque ouverture de portail / angle
  appendPillar(buf, x0, z0, 0.21, h + 0.08, sampleGroundYAt, WALL_CREAM, CAP_STONE);
  appendPillar(buf, x1, z1, 0.21, h + 0.08, sampleGroundYAt, WALL_CREAM, CAP_STONE);
  appendContactAoRibbon(aoBuf, x0, z0, x1, z1, 0.52, sampleGroundYAt);
}

// Ajoute une clôture pin des Landes sur soubassement maçonné
const PINE_COL = new THREE.Color('#c9a47c');
function appendTimberFence(wallBuf, fenceBuf, aoBuf, seg, sampleGroundYAt) {
  const [x0, z0, x1, z1, h] = seg;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1.2) return;
  const nSegs = Math.max(1, Math.ceil(len / 3.0));
  const pts = [];
  for (let s = 0; s <= nSegs; s++) {
    const t = s / nSegs;
    const x = x0 + dx * t;
    const z = z0 + dz * t;
    pts.push({ x, z, gy: sampleGroundYAt(x, z) });
  }
  const plinthH = 0.42;
  const profPlinth = [
    { r: -0.14, y: -0.16, ao: 0.82, v: 0.0 },
    { r: -0.14, y: plinthH, ao: 1.0, v: 0.4 },
    { r:  0.14, y: plinthH, ao: 1.02, v: 0.65 },
    { r:  0.14, y: -0.16, ao: 0.82, v: 1.05 },
  ];
  appendExtrudedStrip(wallBuf, pts, profPlinth, WALL_CREAM, 0.45, true);

  const profWood = [
    { r: -0.045, y: plinthH - 0.02, ao: 0.86, v: 0.0 },
    { r: -0.045, y: h, ao: 1.06, v: 1.0 },
    { r:  0.045, y: h, ao: 1.08, v: 1.08 },
    { r:  0.045, y: plinthH - 0.02, ao: 0.86, v: 2.08 },
  ];
  appendExtrudedStrip(fenceBuf, pts, profWood, PINE_COL, 0.55, true);
  appendContactAoRibbon(aoBuf, x0, z0, x1, z1, 0.48, sampleGroundYAt);
}

// Ajoute une allée carrossable drapée avec jupes ancrées (zéro flottement, zéro Z-fighting)
const GRAVEL_COL = new THREE.Color('#e6dfd0');
const ASPHALT_DW_COL = new THREE.Color('#80868e');
function appendDriveway(buf, dw, sampleGroundYAt) {
  const [x0, z0, x1, z1, width, style] = dw;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1.5) return;
  const hw = width * 0.5;
  const nSegs = Math.max(2, Math.ceil(len / 2.2));
  const pts = [];
  for (let s = 0; s <= nSegs; s++) {
    const t = s / nSegs;
    const x = x0 + dx * t;
    const z = z0 + dz * t;
    pts.push({ x, z, gy: sampleGroundYAt(x, z) });
  }
  const col = style === 1 ? ASPHALT_DW_COL : GRAVEL_COL;
  const lift = 0.078;
  const prof = [
    { r: -hw - 0.08, y: -0.10, ao: 0.82, v: 0.0 },
    { r: -hw,        y: lift,  ao: 0.96, v: 0.1 },
    { r:  hw,        y: lift,  ao: 0.98, v: 1.1 },
    { r:  hw + 0.08, y: -0.10, ao: 0.82, v: 1.2 },
  ];
  appendExtrudedStrip(buf, pts, prof, col, 0.35, true);
}

// Ajoute un arbuste organique bombé directement dans le buffer haie (0 draw call supplémentaire)
const BUSH_ICO = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position;
  const idx = g.index;
  const verts = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Déformation organique légère + base aplatie
    const bump = 1.0 + 0.16 * Math.sin(x * 5.2 + z * 4.1) * Math.cos(y * 3.8);
    const py = y < -0.35 ? -0.35 : y;
    verts.push([x * bump, (py + 0.35) / 1.35, z * bump]);
  }
  const tris = [];
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) tris.push([idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]);
  } else {
    for (let i = 0; i < pos.count; i += 3) tris.push([i, i + 1, i + 2]);
  }
  g.dispose();
  return { verts, tris };
})();

function appendBush(buf, bush, sampleGroundYAt) {
  const [cx, cz, rad, h, toneIdx] = bush;
  const gy = sampleGroundYAt(cx, cz);
  const col = HEDGE_TONES[(toneIdx ?? 0) % HEDGE_TONES.length];
  const baseIdx = buf.pos.length / 3;
  const rot = ((cx * 13.7 + cz * 7.3) % 6.283);
  const cr = Math.cos(rot), sr = Math.sin(rot);

  for (let i = 0; i < BUSH_ICO.verts.length; i++) {
    const [vx, vy, vz] = BUSH_ICO.verts[i];
    const rx = (vx * cr - vz * sr) * rad;
    const rz = (vx * sr + vz * cr) * rad;
    const locY = vy * h - 0.10;
    const ao = 0.74 + vy * 0.42;
    pushVert(
      buf,
      cx + rx,
      gy + locY,
      cz + rz,
      locY,
      (vx + 1) * 0.7,
      vy * 1.1,
      Math.min(1.4, col.r * ao),
      Math.min(1.4, col.g * ao),
      Math.min(1.4, col.b * ao),
    );
  }
  for (let i = 0; i < BUSH_ICO.tris.length; i++) {
    const [a, b, c] = BUSH_ICO.tris[i];
    buf.idx.push(baseIdx + a, baseIdx + b, baseIdx + c);
  }
}

// Ajoute une piscine réelle (margelle calcaire plane + bassin eau turquoise)
const POOL_COPING_COL = new THREE.Color('#ebe2cf');
const POOL_WATER_COL = new THREE.Color('#ffffff');
function appendPool(copingBuf, waterBuf, pool, sampleGroundYAt) {
  const [cx, cz, l, w, yaw] = pool;
  const ux = Math.sin(yaw), uz = Math.cos(yaw);
  const rx = -uz, rz = ux;
  const hl = l * 0.5, hw = w * 0.5;
  const pad = 0.62; // largeur margelle calcaire
  const ohl = hl + pad, ohw = hw + pad;

  // Hauteur plane calée sur le point le plus haut des 4 coins (zéro enfouissement en pente)
  let maxG = -1e9;
  let minG = 1e9;
  for (const sl of [-1, 1]) {
    for (const sw of [-1, 1]) {
      const gx = cx + ux * sl * ohl + rx * sw * ohw;
      const gz = cz + uz * sl * ohl + rz * sw * ohw;
      const gy = sampleGroundYAt(gx, gz);
      if (gy > maxG) maxG = gy;
      if (gy < minG) minG = gy;
    }
  }
  const deckY = maxG + 0.14;
  const skirtY = minG - 0.24;
  const waterY = deckY - 0.035;
  const baseGy = sampleGroundYAt(cx, cz);

  const corner = (sl, sw, ml, mw) => [
    cx + ux * sl * ml + rx * sw * mw,
    cz + uz * sl * ml + rz * sw * mw,
  ];

  // 4 coins extérieurs et intérieurs (ordre : (-1,-1), (-1,+1), (+1,+1), (+1,-1) -> CCW vu du dessus!)
  // Vérif : v1 = (-1,+1)-(-1,-1) = +2*hw*r, v2 = (+1,-1)-(-1,-1) = +2*hl*u => r x u = +Y UP!
  const signs = [[-1, -1], [-1, 1], [1, 1], [1, -1]];
  const outTop = [];
  const outBot = [];
  const inTop = [];

  for (let i = 0; i < 4; i++) {
    const [sl, sw] = signs[i];
    const [ox, oz] = corner(sl, sw, ohl, ohw);
    const [ix, iz] = corner(sl, sw, hl, hw);
    const oLocTop = deckY - sampleGroundYAt(ox, oz);
    const oLocBot = skirtY - sampleGroundYAt(ox, oz);
    const iLocTop = deckY - sampleGroundYAt(ix, iz);
    outTop.push(pushVert(copingBuf, ox, deckY, oz, oLocTop, (sl + 1) * ohl * 0.25, (sw + 1) * ohw * 0.25, POOL_COPING_COL.r, POOL_COPING_COL.g, POOL_COPING_COL.b));
    outBot.push(pushVert(copingBuf, ox, skirtY, oz, oLocBot, (sl + 1) * ohl * 0.25, 0, POOL_COPING_COL.r * 0.78, POOL_COPING_COL.g * 0.78, POOL_COPING_COL.b * 0.78));
    inTop.push(pushVert(copingBuf, ix, deckY, iz, iLocTop, (sl + 1) * hl * 0.25, (sw + 1) * hw * 0.25, POOL_COPING_COL.r * 0.96, POOL_COPING_COL.g * 0.96, POOL_COPING_COL.b * 0.96));
  }

  // Margelle supérieure (4 trapèzes) + jupe extérieure (4 faces verticales)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    // Margelle : (outTop[i], outTop[j], inTop[j], inTop[i]) -> UP (+Y)
    pushQuad(copingBuf, outTop[i], outTop[j], inTop[j], inTop[i]);
    // Jupe extérieure : (outBot[i], outBot[j], outTop[j], outTop[i]) -> OUTWARD
    pushQuad(copingBuf, outBot[i], outBot[j], outTop[j], outTop[i]);
  }

  // Surface d'eau turquoise (plan intérieur légèrement encaissé)
  const wIds = [];
  for (let i = 0; i < 4; i++) {
    const [sl, sw] = signs[i];
    const [ix, iz] = corner(sl, sw, hl + 0.04, hw + 0.04);
    const wLoc = waterY - sampleGroundYAt(ix, iz);
    wIds.push(pushVert(waterBuf, ix, waterY, iz, wLoc, (sl + 1) * 0.5, (sw + 1) * 0.5, POOL_WATER_COL.r, POOL_WATER_COL.g, POOL_WATER_COL.b));
  }
  pushQuad(waterBuf, wIds[0], wIds[1], wIds[2], wIds[3]);
  void baseGy;
}

export function createSanguinetCadastrePlots(scene, {
  sampleGroundYAt,
  cullByDistance,
  isMobile = false,
  maxAniso = 8,
  fetcher = fetchT,
} = {}) {
  const root = new THREE.Group();
  root.name = 'sanguinet-cadastre-plots';
  scene.add(root);

  let disposed = false;
  const ownedGeos = [];
  const ownedMats = [];
  const ownedTexs = [];
  const drapedGeos = [];
  const tileGroups = [];

  // Matériaux partagés entre toutes les tuiles (7 matériaux seulement pour tout Sanguinet!)
  const hedgeTex = createSunlitHedgeTexture(maxAniso);
  ownedTexs.push(hedgeTex);
  const hedgeMat = new THREE.MeshStandardMaterial({
    map: hedgeTex,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.0,
  });
  ownedMats.push(hedgeMat);

  const aoTex = createContactAoTexture();
  ownedTexs.push(aoTex);
  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  ownedMats.push(aoMat);

  const wallMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.0,
  });
  ownedMats.push(wallMat);
  applyPoliigonPbr(wallMat, 'concrete_wall', {
    repeat: [1, 1],
    maxAniso,
    normalScale: 0.52,
    tint: '#ffffff',
    roughness: 0.90,
  });

  const fenceTex = createPineFenceTexture(maxAniso);
  ownedTexs.push(fenceTex);
  const fenceMat = new THREE.MeshStandardMaterial({
    map: fenceTex,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
  });
  ownedMats.push(fenceMat);

  const drivewayMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  ownedMats.push(drivewayMat);
  applyPoliigonPbr(drivewayMat, 'gt:gravel_verge', {
    repeat: [1, 1],
    maxAniso,
    normalScale: 0.62,
    tint: '#ffffff',
    roughness: 0.92,
  });

  const copingMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
  });
  ownedMats.push(copingMat);
  applyPoliigonPbr(copingMat, 'gt:limestone_pavers', {
    repeat: [1, 1],
    maxAniso,
    normalScale: 0.45,
    tint: '#ffffff',
    roughness: 0.86,
  });

  const poolWaterTex = createPoolWaterTexture(maxAniso);
  ownedTexs.push(poolWaterTex);
  const poolWaterMat = new THREE.MeshStandardMaterial({
    map: poolWaterTex,
    color: '#ffffff',
    roughness: 0.14,
    metalness: 0.08,
    envMapIntensity: 1.25,
  });
  ownedMats.push(poolWaterMat);

  const castShad = !isMobile;
  const maxCullDist = isMobile ? 680 : 1150;

  const addTileMesh = (tileGrp, built, mat, { castShadow = false, receiveShadow = true, renderOrder = 0 } = {}) => {
    if (!built) return;
    ownedGeos.push(built.geo);
    drapedGeos.push(built);
    const m = new THREE.Mesh(built.geo, mat);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    m.renderOrder = renderOrder;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    tileGrp.add(m);
  };

  const buildTile = tile => {
    const tileGrp = new THREE.Group();
    tileGrp.name = `cadastre-tile-${tile.tx}_${tile.tz}`;

    const hedgeBuf = createBuf();
    const aoBuf = createBuf();
    const wallBuf = createBuf();
    const fenceBuf = createBuf();
    const dwBuf = createBuf();
    const copingBuf = createBuf();
    const waterBuf = createBuf();

    for (let i = 0; i < tile.h.length; i++) {
      const h = tile.h[i];
      if (!isInActiveQuartierGlbZone(0.5 * (h[0] + h[2]), 0.5 * (h[1] + h[3]))) {
        appendWavyHedge(hedgeBuf, aoBuf, h, sampleGroundYAt);
      }
    }
    for (let i = 0; i < tile.b.length; i++) {
      const b = tile.b[i];
      if (!isInActiveQuartierGlbZone(b[0], b[1])) {
        appendBush(hedgeBuf, b, sampleGroundYAt);
      }
    }
    for (let i = 0; i < tile.w.length; i++) {
      const w = tile.w[i];
      if (!isInActiveQuartierGlbZone(0.5 * (w[0] + w[2]), 0.5 * (w[1] + w[3]))) {
        appendLowWall(wallBuf, aoBuf, w, sampleGroundYAt);
      }
    }
    for (let i = 0; i < tile.f.length; i++) {
      const f = tile.f[i];
      if (!isInActiveQuartierGlbZone(0.5 * (f[0] + f[2]), 0.5 * (f[1] + f[3]))) {
        appendTimberFence(wallBuf, fenceBuf, aoBuf, f, sampleGroundYAt);
      }
    }
    for (let i = 0; i < tile.d.length; i++) {
      const d = tile.d[i];
      if (!isInActiveQuartierGlbZone(0.5 * (d[0] + d[2]), 0.5 * (d[1] + d[3]))) {
        appendDriveway(dwBuf, d, sampleGroundYAt);
      }
    }
    for (let i = 0; i < tile.p.length; i++) {
      const p = tile.p[i];
      if (!isInActiveQuartierGlbZone(p[0], p[1])) {
        appendPool(copingBuf, waterBuf, p, sampleGroundYAt);
      }
    }

    addTileMesh(tileGrp, finalizeBuf(hedgeBuf), hedgeMat, { castShadow: castShad, receiveShadow: true });
    addTileMesh(tileGrp, finalizeBuf(aoBuf), aoMat, { castShadow: false, receiveShadow: false, renderOrder: 1 });
    addTileMesh(tileGrp, finalizeBuf(wallBuf), wallMat, { castShadow: castShad, receiveShadow: true });
    addTileMesh(tileGrp, finalizeBuf(fenceBuf), fenceMat, { castShadow: castShad, receiveShadow: true });
    addTileMesh(tileGrp, finalizeBuf(dwBuf), drivewayMat, { castShadow: false, receiveShadow: true });
    addTileMesh(tileGrp, finalizeBuf(copingBuf), copingMat, { castShadow: castShad, receiveShadow: true });
    addTileMesh(tileGrp, finalizeBuf(waterBuf), poolWaterMat, { castShadow: false, receiveShadow: true });

    if (tileGrp.children.length > 0) {
      root.add(tileGrp);
      tileGroups.push(tileGrp);
      if (cullByDistance) {
        cullByDistance(tileGrp, tile.cx, tile.cz, maxCullDist);
      }
    }
  };

  const ready = (async () => {
    try {
      const res = await fetcher('/data/sanguinet_plots.json', 'decor');
      if (disposed) return;
      const data = await res.json();
      if (disposed || !data?.tiles?.length) return;
      // Construction progressive par paquets de 14 tuiles pour ne jamais bloquer le thread UI
      const tiles = data.tiles;
      const BATCH = 14;
      for (let i = 0; i < tiles.length; i += BATCH) {
        if (disposed) return;
        const end = Math.min(tiles.length, i + BATCH);
        for (let k = i; k < end; k++) buildTile(tiles[k]);
        if (end < tiles.length) await new Promise(r => setTimeout(r, 0));
      }
    } catch (e) {
      console.warn('[SanguinetCadastrePlots] chargement ignoré :', e);
    }
  })();

  const updateLayout = () => {
    if (disposed) return;
    for (let i = 0; i < drapedGeos.length; i++) {
      const { geo, localY } = drapedGeos[i];
      const pos = geo.attributes.position;
      if (!pos) continue;
      for (let v = 0; v < pos.count; v++) {
        pos.setY(v, sampleGroundYAt(pos.getX(v), pos.getZ(v)) + localY[v]);
      }
      pos.needsUpdate = true;
    }
  };

  const setVisible = v => {
    root.visible = Boolean(v);
  };

  const dispose = () => {
    disposed = true;
    drapedGeos.length = 0;
    tileGroups.length = 0;
    for (const g of ownedGeos) g.dispose();
    for (const t of ownedTexs) t.dispose();
    for (const m of ownedMats) {
      m.userData.disposed = true;
      m.dispose();
    }
    ownedGeos.length = 0;
    ownedTexs.length = 0;
    ownedMats.length = 0;
    root.removeFromParent();
  };

  return { root, ready, updateLayout, setVisible, dispose };
}
