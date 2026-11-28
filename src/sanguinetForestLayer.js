import * as THREE from 'three';
import { Tree } from 'ez-tree-core';
import { getBarkTexture, getLeafTexture } from './ezTreeTextures.js';

/**
 * Sanguinet 3D Woodland & Sports/Parks Layer:
 * - ~12 500 instanced Landes maritime pines & oaks across Sanguinet's real OSM forests & gardens
 *   (automatically avoiding water, beaches, roads, buildings, and existing LiDAR coastal groves)
 *   rendered in just 4 draw calls!
 * - Terrains de sport à leurs vraies dimensions : rugby au stade de Sanguinet (lignes et poteaux), autres terrains
 *   en herbe, courts de tennis en terre battue, alignés sur leurs bords.
 */

function makePineFolTex(maxAniso = 8) {
  const N = 512;
  const cv = document.createElement('canvas');
  cv.width = N; cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, N, N);
  let s = 5113;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  // Rameaux ligneux rayonnants au cœur du houppier
  ctx.lineCap = 'round';
  for (let b = 0; b < 14; b++) {
    const ba = (b / 14) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
    const bl = 72 + rnd() * 98;
    ctx.strokeStyle = 'rgba(72, 50, 34, 0.72)';
    ctx.lineWidth = 3.2 + rnd() * 2.4;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.quadraticCurveTo(
      256 + Math.cos(ba + 0.18) * bl * 0.55,
      256 + Math.sin(ba + 0.18) * bl * 0.55,
      256 + Math.cos(ba) * bl,
      256 + Math.sin(ba) * bl
    );
    ctx.stroke();
  }

  // Rosettes d'aiguilles de pin maritime des Landes (couches profondes -> pointes ensoleillées)
  for (let c = 0; c < 68; c++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 184;
    const cx = 256 + Math.cos(a) * d;
    const cy = 256 + Math.sin(a) * d;
    const edgeFactor = d / 184;
    const needles = 28 + Math.floor(rnd() * 14);
    for (let n = 0; n < needles; n++) {
      const na = rnd() * Math.PI * 2;
      const nl = 20 + rnd() * 38;
      const sh = rnd() + edgeFactor * 0.35;
      ctx.strokeStyle = sh < 0.32
        ? '#142f1c'
        : sh < 0.62
          ? '#224727'
          : sh < 0.92
            ? '#386330'
            : '#5a813a';
      ctx.lineWidth = 1.8 + rnd() * 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(na) * nl, cy + Math.sin(na) * nl);
      ctx.stroke();
    }
    // Fine pointe lumineuse sur les bourgeons externes
    if (edgeFactor > 0.55 && rnd() < 0.55) {
      ctx.fillStyle = 'rgba(122, 152, 68, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, 5 + rnd() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeOakFolTex(maxAniso = 8) {
  const N = 512;
  const cv = document.createElement('canvas');
  cv.width = N; cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, N, N);
  let s = 3371;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  // Rameaux intérieurs sombres
  ctx.strokeStyle = 'rgba(64, 52, 38, 0.68)';
  for (let b = 0; b < 12; b++) {
    const ba = (b / 12) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
    const bl = 75 + rnd() * 90;
    ctx.lineWidth = 2.8 + rnd() * 2.0;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 + Math.cos(ba) * bl, 256 + Math.sin(ba) * bl);
    ctx.stroke();
  }

  // Feuillage de chêne pédonculé (grappes lobées multi-tons de l'ombre vers les pointes dorées)
  for (let i = 0; i < 290; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 190;
    const cx = 256 + Math.cos(a) * d;
    const cy = 256 + Math.sin(a) * d;
    const edgeFactor = d / 190;
    const ang = rnd() * Math.PI * 2;
    const rx = 12 + rnd() * 14;
    const ry = 7 + rnd() * 9;
    const sh = rnd() + edgeFactor * 0.32;
    ctx.fillStyle = sh < 0.30
      ? '#1d3a1a'
      : sh < 0.62
        ? '#315925'
        : sh < 0.94
          ? '#4d7830'
          : '#71913a';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.ellipse(rx * 0.45, -ry * 0.45, rx * 0.48, ry * 0.55, 0.3, 0, Math.PI * 2);
    ctx.ellipse(rx * 0.45, ry * 0.45, rx * 0.48, ry * 0.55, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeUnderstoryTex(maxAniso = 8) {
  // Sous-bois typique de la forêt des Landes : herbes sèches dorées (molinie), fougères aigles & bruyère
  const N = 512;
  const cv = document.createElement('canvas');
  cv.width = N; cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, N, N);
  let s = 9281;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  // 1. Brins d'herbe sèche dorée / molinie landaise
  for (let i = 0; i < 48; i++) {
    const t = i / 47;
    const bx = N * (0.22 + t * 0.56 + (rnd() - 0.5) * 0.08);
    const lean = (t - 0.5) * 1.55 + (rnd() - 0.5) * 0.5;
    const h = N * (0.40 + rnd() * 0.48);
    const tx = bx + lean * h * 0.55;
    const ty = N - h;
    const cpx = bx + lean * h * 0.22;
    const cpy = N - h * 0.58;
    const w = 5.5 + rnd() * 4.5;
    const dry = rnd() > 0.38;
    const g = ctx.createLinearGradient(bx, N, tx, ty);
    g.addColorStop(0.0, '#2a3319');
    g.addColorStop(0.35, dry ? '#6e6534' : '#4a6029');
    g.addColorStop(0.75, dry ? '#a88c49' : '#738339');
    g.addColorStop(1.0, dry ? '#d4ba73' : '#9ca550');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.5, N);
    ctx.quadraticCurveTo(cpx - w * 0.22, cpy, tx, ty);
    ctx.quadraticCurveTo(cpx + w * 0.22, cpy, bx + w * 0.5, N);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Fronde de fougère aigle (bracken) arquée de chaque côté
  for (const dir of [-1, 1]) {
    const bx = N * (0.5 + dir * 0.06);
    for (let f = 0; f < 3; f++) {
      const ang = dir * (0.35 + f * 0.26);
      const len = N * (0.52 + f * 0.10);
      const steps = 11;
      for (let k = 2; k <= steps; k++) {
        const u = k / steps;
        const px = bx + Math.sin(ang) * len * u;
        const py = N - Math.cos(ang * 0.72) * len * u + u * u * 52;
        const pinnaLen = (1.0 - Math.abs(u - 0.48) * 1.35) * 46;
        if (pinnaLen <= 6) continue;
        ctx.fillStyle = u > 0.72 ? '#7b8735' : '#496328';
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang + side * 1.15);
          ctx.beginPath();
          ctx.ellipse(pinnaLen * 0.5, 0, pinnaLen * 0.52, 5.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  // 3. Touches basses de bruyère landaise (callune rosée/rousse)
  for (let i = 0; i < 42; i++) {
    const x = N * (0.24 + rnd() * 0.52);
    const y = N * (0.64 + rnd() * 0.30);
    ctx.fillStyle = rnd() < 0.55 ? 'rgba(148, 92, 102, 0.85)' : 'rgba(126, 76, 56, 0.85)';
    ctx.beginPath();
    ctx.ellipse(x, y, 5 + rnd() * 6, 4 + rnd() * 5, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  return tex;
}

function buildUnderstoryGeo() {
  // 3 cartes croisées à 60° (étoile 3D) : volume naturel au pied des pins, 6 triangles par touffe
  const w = 1.42, h = 0.76;
  const positions = [], normals = [], uvs = [], indices = [];
  for (let p = 0; p < 3; p++) {
    const a = (p * Math.PI) / 3;
    const dx = Math.cos(a) * w * 0.5;
    const dz = Math.sin(a) * w * 0.5;
    const base = p * 4;
    positions.push(-dx, 0, -dz, dx, 0, dz, dx, h, dz, -dx, h, -dz);
    normals.push(0, 0.92, 0.39, 0, 0.92, 0.39, 0, 0.98, 0.20, 0, 0.98, 0.20);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildLowPolyFoliageCluster(parts, domeCenterY = 0.72) {
  const clean = [];
  let totalV = 0;
  for (const { geo, colorTop, colorBot } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    let yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
    const span = Math.max(0.01, yMax - yMin);
    const cTmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const t = THREE.MathUtils.clamp((p.getY(i) - yMin) / span, 0, 1);
      cTmp.copy(colorBot).lerp(colorTop, t);
      col[i * 3] = cTmp.r;
      col[i * 3 + 1] = cTmp.g;
      col[i * 3 + 2] = cTmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    clean.push(g);
    totalV += p.count;
  }

  const pos = new Float32Array(totalV * 3);
  const nrm = new Float32Array(totalV * 3);
  const col = new Float32Array(totalV * 3);
  let off = 0;
  for (const g of clean) {
    pos.set(g.attributes.position.array, off * 3);
    col.set(g.attributes.color.array, off * 3);
    off += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  // Mélange léger avec des normales sphériques pour un volume low-poly doux et ensoleillé
  const nAttr = out.attributes.normal;
  for (let i = 0; i < totalV; i++) {
    const sx = pos[i * 3] * 0.85;
    const sy = (pos[i * 3 + 1] - domeCenterY) * 1.2 + 0.35;
    const sz = pos[i * 3 + 2] * 0.85;
    const sl = Math.hypot(sx, sy, sz) || 1;
    nrm[i * 3] = THREE.MathUtils.lerp(nAttr.getX(i), sx / sl, 0.35);
    nrm[i * 3 + 1] = THREE.MathUtils.lerp(nAttr.getY(i), sy / sl, 0.35);
    nrm[i * 3 + 2] = THREE.MathUtils.lerp(nAttr.getZ(i), sz / sl, 0.35);
  }
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.computeBoundingSphere();
  return out;
}

function jitterGeometry(geo, seed, amp = 0.08) {
  let s = seed | 0;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453;
    const f = (h - Math.floor(h)) * 2 - 1;
    pos.setXYZ(i, x + f * amp, y + (rnd() - 0.5) * amp * 0.6, z - f * amp);
  }
  return geo;
}

function buildFastPineCrown() {
  // Pin maritime des Landes low-poly : 3 couronnes étagées sculptées en facettes nettes
  const cBot = new THREE.Color('#284d2a');
  const cMid = new THREE.Color('#4d7c38');
  const cTop = new THREE.Color('#80a848');
  const tiers = [
    { y: 0.72, rx: 0.92, ry: 0.22, rz: 0.88, ox: 0.04, oz: -0.03, bot: cBot, top: cMid, seed: 101 },
    { y: 0.84, rx: 0.76, ry: 0.20, rz: 0.74, ox: -0.05, oz: 0.04, bot: cBot, top: cTop, seed: 202 },
    { y: 0.95, rx: 0.52, ry: 0.17, rz: 0.50, ox: 0.02, oz: 0.02, bot: cMid, top: cTop, seed: 303 },
  ];
  const parts = tiers.map(t => {
    const g = new THREE.IcosahedronGeometry(1, 0);
    g.scale(t.rx, t.ry, t.rz);
    jitterGeometry(g, t.seed, 0.065);
    g.translate(t.ox, t.y, t.oz);
    return { geo: g, colorBot: t.bot, colorTop: t.top };
  });
  return buildLowPolyFoliageCluster(parts, 0.82);
}

function buildFastOakCrown() {
  // Chêne pédonculé low-poly : grappes organiques facettées (volume 3D généreux)
  const cBot = new THREE.Color('#2a4d22');
  const cMid = new THREE.Color('#4f7c31');
  const cTop = new THREE.Color('#89aa44');
  const blobs = [
    { x: 0.0, y: 0.68, z: 0.0, r: 0.66, sy: 0.56, bot: cBot, top: cMid, seed: 401 },
    { x: 0.36, y: 0.60, z: 0.22, r: 0.46, sy: 0.52, bot: cBot, top: cTop, seed: 402 },
    { x: -0.34, y: 0.63, z: -0.18, r: 0.48, sy: 0.50, bot: cBot, top: cTop, seed: 403 },
    { x: 0.08, y: 0.85, z: -0.14, r: 0.44, sy: 0.48, bot: cMid, top: cTop, seed: 404 },
  ];
  const parts = blobs.map(b => {
    const g = new THREE.IcosahedronGeometry(b.r, 1);
    g.scale(1, b.sy, 1);
    jitterGeometry(g, b.seed, 0.06);
    g.translate(b.x, b.y, b.z);
    return { geo: g, colorBot: b.bot, colorTop: b.top };
  });
  return buildLowPolyFoliageCluster(parts, 0.68);
}

function buildFastUmbrellaCrown() {
  // Pin parasol méditerranéen / landais low-poly : large dôme aplati en 3 lobes
  const cBot = new THREE.Color('#2b522c');
  const cMid = new THREE.Color('#53823a');
  const cTop = new THREE.Color('#92b54c');
  const lobes = [
    { x: 0.0, y: 0.86, z: 0.0, rx: 1.05, ry: 0.20, rz: 1.02, bot: cBot, top: cTop, seed: 501 },
    { x: 0.42, y: 0.82, z: 0.26, rx: 0.68, ry: 0.16, rz: 0.64, bot: cBot, top: cMid, seed: 502 },
    { x: -0.38, y: 0.83, z: -0.24, rx: 0.66, ry: 0.16, rz: 0.68, bot: cBot, top: cMid, seed: 503 },
  ];
  const parts = lobes.map(l => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(l.rx, l.ry, l.rz);
    jitterGeometry(g, l.seed, 0.05);
    g.translate(l.x, l.y, l.z);
    return { geo: g, colorBot: l.bot, colorTop: l.top };
  });
  return buildLowPolyFoliageCluster(parts, 0.84);
}

// Stade de Sanguinet (vue satellite, 24/11/2026) : terrains de RUGBY en herbe naturelle, tachée et usée, sans
// bandes de tonte ni rond central. Les terrains sont dessinés à leurs vraies dimensions (L × W en mètres).
const STADE = { x0: 4150, x1: 4370, z0: -440, z1: -225 };
const PX = 6;                                     // pixels par mètre
function makeGrassBase(ctx, Wp, Lp, seed) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  ctx.fillStyle = '#56663f';
  ctx.fillRect(0, 0, Wp, Lp);
  for (let k = 0; k < 900; k++) {                 // taches d'herbe plus claire ou plus sombre
    const r = 6 + rnd() * 40;
    ctx.fillStyle = rnd() < 0.5 ? `rgba(110,128,78,${0.05 + rnd() * 0.08})` : `rgba(52,64,36,${0.05 + rnd() * 0.10})`;
    ctx.beginPath(); ctx.ellipse(rnd() * Wp, rnd() * Lp, r, r * (0.5 + rnd()), rnd() * 3, 0, Math.PI * 2); ctx.fill();
  }
  return rnd;
}
function makeRugbyTex(L, W, seed) {
  const Wp = Math.round(W * PX), Lp = Math.min(2048, Math.round(L * PX));
  const k = Lp / L;                               // pixels par mètre sur la longueur
  const cv = document.createElement('canvas');
  cv.width = Wp; cv.height = Lp;
  const ctx = cv.getContext('2d');
  const rnd = makeGrassBase(ctx, Wp, Lp, seed);
  const m = 3;                                    // marge autour de l'aire de jeu
  const inGoal = Math.min(10, (L - 2 * m) * 0.08);
  const field = L - 2 * m - 2 * inGoal;           // entre les lignes d'essai
  const y = d => (m + inGoal + d) * k;            // d : distance depuis la première ligne d'essai
  const xL = m * PX, xR = (W - m) * PX;
  // usure : milieu du terrain et devant les poteaux
  for (const [cy, rr] of [[y(field / 2), 16], [y(4), 10], [y(field - 4), 10], [y(22), 8], [y(field - 22), 8]]) {
    for (let n = 0; n < 40; n++) {
      ctx.fillStyle = `rgba(98,84,58,${0.04 + rnd() * 0.06})`;
      ctx.beginPath();
      ctx.ellipse(Wp / 2 + (rnd() - 0.5) * W * PX * 0.5, cy + (rnd() - 0.5) * rr * k, rr * k * 0.4, rr * k * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(238,240,232,0.75)';
  ctx.lineWidth = Math.max(2, 0.12 * PX * 1.6);
  const hline = (d, dash = null) => { ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(xL, y(d)); ctx.lineTo(xR, y(d)); ctx.stroke(); };
  ctx.strokeRect(xL, m * k, xR - xL, (L - 2 * m) * k);                 // lignes de touche et de ballon mort
  hline(0); hline(field);                                              // lignes d'essai
  hline(22); hline(field - 22);                                        // lignes des 22 m
  hline(field / 2);                                                    // ligne médiane
  hline(field / 2 - 10, [3 * k, 2 * k]); hline(field / 2 + 10, [3 * k, 2 * k]);  // lignes des 10 m
  hline(5, [1 * k, 4 * k]); hline(field - 5, [1 * k, 4 * k]);          // 5 m des lignes d'essai
  ctx.setLineDash([1 * k, 4 * k]);                                     // tirets à 5 m et 15 m des touches
  for (const off of [5, 15]) {
    for (const xm of [m + off, W - m - off]) {
      ctx.beginPath(); ctx.moveTo(xm * PX, y(0)); ctx.lineTo(xm * PX, y(field)); ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, tryOffset: m + inGoal };
}
function makeGrassTex(L, W, seed) {                // autre terrain en herbe : contour seul (sport inconnu)
  const Wp = Math.round(W * PX), Lp = Math.min(2048, Math.round(L * PX));
  const cv = document.createElement('canvas');
  cv.width = Wp; cv.height = Lp;
  const ctx = cv.getContext('2d');
  makeGrassBase(ctx, Wp, Lp, seed);
  ctx.strokeStyle = 'rgba(238,240,232,0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2 * PX, 2 * PX * Lp / (L * PX), Wp - 4 * PX, Lp - 4 * PX * Lp / (L * PX));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
// Rectangle d'aire minimale contenant le polygone : les terrains sont en biais, les lignes doivent suivre leurs bords
function orientedBox(pts) {
  let best = null;
  for (let a = 0; a < 180; a += 0.5) {
    const t = a * Math.PI / 180, c = Math.cos(t), sn = Math.sin(t);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of pts) {
      const u = x * c + z * sn, v = -x * sn + z * c;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, c, s: sn, u0, u1, v0, v1 };
  }
  // axe long = v
  if (best.u1 - best.u0 > best.v1 - best.v0) {
    const { c, s: sn, u0, u1, v0, v1 } = best;
    best = { area: best.area, c: sn, s: -c, u0: -v1, u1: -v0, v0: u0, v1: u1 };
    // nouveau repère : u' = -v, v' = u
  }
  return best;
}

// Court de tennis à ses vraies dimensions (23,77 × 10,97 m, simple 8,23 m, carrés de service à 6,40 m du filet),
// centré dans sa surface (L × W en mètres) : le reste est le dégagement en terre battue, bordé d'un grillage vert.
function makeTennisTex(L, W, seed) {
  const k = 12;                                   // pixels par mètre
  const Wp = Math.round(W * k), Lp = Math.min(2048, Math.round(L * k));
  const ky = Lp / L;
  const cv = document.createElement('canvas');
  cv.width = Wp; cv.height = Lp;
  const ctx = cv.getContext('2d');
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  ctx.fillStyle = '#86452f';                       // terre battue
  ctx.fillRect(0, 0, Wp, Lp);
  for (let n = 0; n < 500; n++) {                  // traces et nuances de la brique pilée
    ctx.fillStyle = rnd() < 0.5 ? `rgba(160,92,64,${0.05 + rnd() * 0.07})` : `rgba(96,48,32,${0.05 + rnd() * 0.07})`;
    const r = 4 + rnd() * 26;
    ctx.beginPath(); ctx.ellipse(rnd() * Wp, rnd() * Lp, r, r * 0.6, rnd() * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(46,70,52,0.95)';         // grillage en bordure
  ctx.lineWidth = Math.max(3, 0.35 * k);
  ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, Wp - ctx.lineWidth, Lp - ctx.lineWidth);
  const cl = Math.min(23.77, L * 0.86), cw = Math.min(10.97, W * 0.86);
  const sc = Math.min(cl / 23.77, cw / 10.97);     // si la surface est petite, le court est réduit à l'échelle
  const CL = 23.77 * sc, CW = 10.97 * sc, SW = 8.23 * sc, SV = 6.40 * sc;
  const x0 = (W - CW) / 2 * k, y0 = (L - CL) / 2 * ky, xs = (W - SW) / 2 * k;
  const ym = y0 + CL / 2 * ky;
  ctx.strokeStyle = 'rgba(244,240,232,0.9)';
  ctx.lineWidth = Math.max(1.5, 0.06 * k);
  ctx.strokeRect(x0, y0, CW * k, CL * ky);                       // couloirs du double
  ctx.strokeRect(xs, y0, SW * k, CL * ky);                       // simple
  const line = (ax, ay, bx, by) => { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); };
  line(xs, ym - SV * ky, xs + SW * k, ym - SV * ky);             // lignes de service
  line(xs, ym + SV * ky, xs + SW * k, ym + SV * ky);
  line(Wp / 2, ym - SV * ky, Wp / 2, ym + SV * ky);              // ligne médiane de service
  line(Wp / 2, y0, Wp / 2, y0 + 0.3 * ky); line(Wp / 2, y0 + CL * ky, Wp / 2, y0 + CL * ky - 0.3 * ky);   // marques centrales
  ctx.strokeStyle = 'rgba(30,30,30,0.85)';                       // filet
  ctx.lineWidth = Math.max(2, 0.1 * k);
  line(x0 - 0.9 * k, ym, x0 + CW * k + 0.9 * k, ym);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createSanguinetForestAndParks(parentGroup, { treesData, parksData, sampleGroundYAt, maxAniso = 8 }) {
  const root = new THREE.Group();
  root.name = 'SanguinetForestAndParks3D';
  parentGroup.add(root);

  const pines = [];
  const oaks = [];
  const umbrellas = [];
  for (let i = 0; i < treesData.length; i++) {
    const [x, z, h, r, kind] = treesData[i];
    const item = {
      x, z, h, r,
      yaw: ((i * 1.6180339) % 1) * Math.PI * 2,
      tone: ((i * 0.754877) % 1),
      tone2: ((i * 0.569840) % 1),
    };
    if (kind === 1) oaks.push(item);
    else if (kind === 2) umbrellas.push(item);
    else pines.push(item);
  }

  const windTime = { value: 0 };
  const addCanopyWind = (mat, key, amp = 0.045, sssStrength = 0.56, wrapStrength = 0.24) => {
    mat.onBeforeCompile = shader => {
      shader.uniforms.uWindTime = windTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uWindTime;\nvarying float vCrownH;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vCrownH = clamp(position.y, 0.0, 1.0);
#ifdef USE_INSTANCING
float wPhase = instanceMatrix[3].x * 0.037 + instanceMatrix[3].z * 0.029;
float wH = clamp(position.y, 0.0, 1.0);
float gust = sin(uWindTime * 1.45 + wPhase) * 0.65 + sin(uWindTime * 2.7 + wPhase * 1.9) * 0.35;
transformed.x += gust * ${amp.toFixed(4)} * wH;
transformed.z += cos(uWindTime * 1.15 + wPhase * 1.3) * ${(amp * 0.6).toFixed(4)} * wH;
#endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vCrownH;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if ( NUM_DIR_LIGHTS > 0 )
{
  vec3 folSunDir = directionalLights[ 0 ].direction;
  vec3 folSunCol = directionalLights[ 0 ].color;
  float folNdotL = dot( geometryNormal, folSunDir );
  // Wrap lighting subtil : adoucit les faces à l'ombre pour éviter des pins maritimes noirs
  float folWrap = clamp( ( folNdotL + 0.45 ) / 1.45, 0.0, 1.0 ) * ( 1.0 - clamp( folNdotL, 0.0, 1.0 ) );
  // Translucidité rétroéclairée chaude (Golden Hour sur les aiguilles en contre-jour)
  vec3 folBackDir = normalize( -folSunDir + geometryNormal * 0.35 );
  float folTrans = pow( clamp( dot( geometryViewDir, folBackDir ), 0.0, 1.0 ), 2.5 );
  float folMask = smoothstep( 0.28, 0.95, vCrownH );
  vec3 folSssTint = vec3( 1.22, 1.06, 0.58 );
  reflectedLight.directDiffuse += ( diffuseColor.rgb / PI ) * folSunCol * folSssTint * ( folWrap * ${wrapStrength.toFixed(3)} + folTrans * folMask * ${sssStrength.toFixed(3)} );
}
#endif`);
    };
    mat.customProgramCacheKey = () => key;
    return mat;
  };

  const ownedTextures = [];
  const ownedGeos = [];
  const ownedMats = [];

  // Prototypes botaniques réalistes EZ-Tree (troncs écorce WebP + branches 3D noueuses + feuillages pin maritime & chêne)
  const buildEzProto = spec => {
    const t = new Tree();
    t.loadFromJson(spec);
    const bGeo = t.branchesMesh.geometry.clone();
    const lGeo = t.leavesMesh.geometry.clone();
    t.branchesMesh.geometry.dispose();
    t.leavesMesh.geometry.dispose();
    bGeo.computeBoundingBox();
    lGeo.computeBoundingBox();
    const bb = bGeo.boundingBox.clone().union(lGeo.boundingBox);
    const h = Math.max(0.01, bb.max.y - bb.min.y);
    const rx = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z), 0.01);
    const sxz = 1 / rx, sy = 1 / h, y0 = bb.min.y;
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
  };

  const pineProto = buildEzProto({
    seed: 44166,
    type: 'deciduous',
    bark: { type: 'pine', tint: 0xd8c3b2, flatShading: false, textured: true, textureScale: { x: 1, y: 2 } },
    branch: {
      levels: 2,
      angle: { 1: 68, 2: 48, 3: 45 },
      children: { 0: 5, 1: 2, 2: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.015 },
      gnarliness: { 0: 0.04, 1: 0.07, 2: 0.06, 3: 0 },
      length: { 0: 36, 1: 12, 2: 6.5, 3: 1 },
      radius: { 0: 1.15, 1: 0.56, 2: 0.50, 3: 0.5 },
      sections: { 0: 5, 1: 3, 2: 2, 3: 2 },
      segments: { 0: 5, 1: 4, 2: 3, 3: 3 },
      start: { 1: 0.62, 2: 0.32, 3: 0.3 },
      taper: { 0: 0.52, 1: 0.68, 2: 0.72, 3: 0.7 },
      twist: { 0: 0.04, 1: 0.05, 2: 0, 3: 0 },
    },
    leaves: { type: 'pine', billboard: 'double', angle: 28, count: 6, start: 0.12, size: 8.8, sizeVariance: 0.35, tint: 0x99b88a, alphaTest: 0.36 },
    trellis: { enabled: false },
  });

  const oakProto = buildEzProto({
    seed: 35729,
    type: 'deciduous',
    bark: { type: 'oak', tint: 0xcbc2b4, flatShading: false, textured: true, textureScale: { x: 1, y: 3 } },
    branch: {
      levels: 2,
      angle: { 1: 54, 2: 56, 3: 35 },
      children: { 0: 5, 1: 3, 2: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: -0.008 },
      gnarliness: { 0: 0.06, 1: 0.14, 2: 0.14, 3: 0 },
      length: { 0: 26, 1: 12.5, 2: 8.0, 3: 1 },
      radius: { 0: 1.50, 1: 0.72, 2: 0.58, 3: 0.5 },
      sections: { 0: 5, 1: 3, 2: 2, 3: 2 },
      segments: { 0: 5, 1: 4, 2: 3, 3: 3 },
      start: { 1: 0.35, 2: 0.18, 3: 0.2 },
      taper: { 0: 0.62, 1: 0.58, 2: 0.65, 3: 0.7 },
      twist: { 0: -0.14, 1: 0.22, 2: 0, 3: 0 },
    },
    leaves: { type: 'oak', billboard: 'double', angle: 40, count: 7, start: 0.12, size: 8.4, sizeVariance: 0.42, tint: 0xc2b886, alphaTest: 0.40 },
    trellis: { enabled: false },
  });

  const umbProto = buildEzProto({
    seed: 88211,
    type: 'deciduous',
    bark: { type: 'pine', tint: 0xdcc4b0, flatShading: false, textured: true, textureScale: { x: 1, y: 2 } },
    branch: {
      levels: 2,
      angle: { 1: 74, 2: 54, 3: 45 },
      children: { 0: 6, 1: 2, 2: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.020 },
      gnarliness: { 0: 0.03, 1: 0.06, 2: 0.05, 3: 0 },
      length: { 0: 32, 1: 14.5, 2: 7.5, 3: 1 },
      radius: { 0: 1.25, 1: 0.60, 2: 0.52, 3: 0.5 },
      sections: { 0: 5, 1: 3, 2: 2, 3: 2 },
      segments: { 0: 5, 1: 4, 2: 3, 3: 3 },
      start: { 1: 0.68, 2: 0.35, 3: 0.3 },
      taper: { 0: 0.54, 1: 0.68, 2: 0.72, 3: 0.7 },
      twist: { 0: 0.03, 1: 0.04, 2: 0, 3: 0 },
    },
    leaves: { type: 'pine', billboard: 'double', angle: 24, count: 7, start: 0.10, size: 9.2, sizeVariance: 0.32, tint: 0xa2bf8c, alphaTest: 0.36 },
    trellis: { enabled: false },
  });

  const pineBarkMat = new THREE.MeshStandardMaterial({ map: getBarkTexture('pine', 'color', { x: 1, y: 2 }), color: '#d4b8a4', roughness: 0.94 });
  const oakBarkMat = new THREE.MeshStandardMaterial({ map: getBarkTexture('oak', 'color', { x: 1, y: 3 }), color: '#bfb7aa', roughness: 0.95 });
  const umbBarkMat = pineBarkMat;
  const pineFolMat = addCanopyWind(new THREE.MeshStandardMaterial({ map: getLeafTexture('pine'), alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.86 }), 'pine-ez-wind-sss', 0.042, 0.58, 0.24);
  const oakFolMat = addCanopyWind(new THREE.MeshStandardMaterial({ map: getLeafTexture('oak'), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.88 }), 'oak-ez-wind-sss', 0.034, 0.50, 0.22);
  ownedMats.push(pineBarkMat, oakBarkMat, pineFolMat, oakFolMat);

  const trunkGeo = pineProto.trunkGeo;
  const pineCrownGeo = pineProto.crownGeo;
  const oakTrunkGeo = oakProto.trunkGeo;
  const oakCrownGeo = oakProto.crownGeo;
  const umbTrunkGeo = umbProto.trunkGeo;
  const umbCrownGeo = umbProto.crownGeo;
  ownedGeos.push(trunkGeo, oakTrunkGeo, umbTrunkGeo, pineCrownGeo, oakCrownGeo, umbCrownGeo);

  // Palettes naturelles multi-tons (évite le vert plat uniforme : pin maritime profond, olive ensoleillé, pointes dorées)
  const PINE_PALETTE = [
    new THREE.Color('#7a9984'), // pin maritime bleu-vert côtier
    new THREE.Color('#8da67d'), // vert pin landais classique
    new THREE.Color('#aab87a'), // olive ensoleillé
    new THREE.Color('#c2c17b'), // houppier chaud pointes dorées
  ];
  const OAK_PALETTE = [
    new THREE.Color('#7f9f72'), // chêne vert profond
    new THREE.Color('#97b373'), // feuillage estival frais
    new THREE.Color('#b4bc74'), // chêne olive lumineux
    new THREE.Color('#bfa66f'), // touches ocre-bronze ensoleillées
  ];

  const makePair = (list, tGeo, cGeo, tMat, cMat, palette, warmShift = 0) => {
    const tInst = new THREE.InstancedMesh(tGeo, tMat, Math.max(1, list.length));
    const cInst = new THREE.InstancedMesh(cGeo, cMat, Math.max(1, list.length));
    const col = new THREE.Color();
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const idxF = it.tone * (palette.length - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(palette.length - 1, i0 + 1);
      col.copy(palette[i0]).lerp(palette[i1], idxF - i0);
      // Légère modulation de luminance par hauteur & grain secondaire
      const lum = 0.88 + it.tone2 * 0.22 + (it.h > 14 ? 0.05 : 0);
      col.multiplyScalar(lum);
      if (warmShift > 0) col.r = Math.min(1.25, col.r + warmShift);
      cInst.setColorAt(i, col);
    }
    if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
    tInst.count = list.length;
    cInst.count = list.length;
    tInst.matrixAutoUpdate = false;
    tInst.updateMatrix();
    cInst.matrixAutoUpdate = false;
    cInst.updateMatrix();
    tInst.castShadow = false; // seules les couronnes portent l'ombre au sol : économise ~37 500 sommets d'ombre sans perte visuelle
    cInst.castShadow = true;
    cInst.receiveShadow = true;
    root.add(tInst, cInst);
    return { list, tInst, cInst };
  };

  const pinePair = makePair(pines, trunkGeo, pineCrownGeo, pineBarkMat, pineFolMat, PINE_PALETTE, 0);
  const oakPair = makePair(oaks, oakTrunkGeo, oakCrownGeo, oakBarkMat, oakFolMat, OAK_PALETTE, 0.03);
  const umbPair = makePair(umbrellas, umbTrunkGeo, umbCrownGeo, umbBarkMat, pineFolMat, PINE_PALETTE, 0.06);

  // Sous-bois landais instancié en 1 seul draw call (herbes sèches dorées, fougères aigles & bruyère autour des troncs)
  const understoryList = [];
  const forestTrees = pines.length + oaks.length;
  const maxUnderstory = 4200;
  const stepUnder = Math.max(1, Math.floor(forestTrees / maxUnderstory));
  let uSeed = 6143;
  const uRnd = () => ((uSeed = (uSeed * 16807) % 2147483647) - 1) / 2147483646;
  const addUnderFrom = arr => {
    for (let i = 0; i < arr.length && understoryList.length < maxUnderstory; i += stepUnder) {
      const tr = arr[i];
      const ang = uRnd() * Math.PI * 2;
      const dist = 0.75 + uRnd() * Math.min(2.6, Math.max(1.2, tr.r * 0.75));
      const sc = 0.78 + uRnd() * 0.85;
      understoryList.push({
        x: tr.x + Math.cos(ang) * dist,
        z: tr.z + Math.sin(ang) * dist,
        yaw: uRnd() * Math.PI * 2,
        sx: sc,
        sy: sc * (0.75 + uRnd() * 0.55),
        tone: uRnd(),
      });
    }
  };
  addUnderFrom(pines);
  addUnderFrom(oaks);

  let underInst = null;
  if (understoryList.length) {
    const underTex = makeUnderstoryTex(maxAniso);
    const underGeo = buildUnderstoryGeo();
    const underMat = addCanopyWind(
      new THREE.MeshStandardMaterial({
        map: underTex,
        alphaTest: 0.34,
        side: THREE.DoubleSide,
        roughness: 0.90,
      }),
      'understory-wind-sss',
      0.068,
      0.46,
      0.20
    );
    ownedTextures.push(underTex);
    ownedGeos.push(underGeo);
    ownedMats.push(underMat);

    underInst = new THREE.InstancedMesh(underGeo, underMat, understoryList.length);
    const UNDER_PALETTE = [
      new THREE.Color('#c2b174'), // molinie sèche dorée
      new THREE.Color('#97a35c'), // fougère aigle olive
      new THREE.Color('#b08d63'), // fougère roussie / lande
      new THREE.Color('#a3837b'), // bruyère callune
    ];
    const uCol = new THREE.Color();
    for (let i = 0; i < understoryList.length; i++) {
      const t = understoryList[i].tone;
      const f = t * (UNDER_PALETTE.length - 1);
      const i0 = Math.floor(f), i1 = Math.min(UNDER_PALETTE.length - 1, i0 + 1);
      uCol.copy(UNDER_PALETTE[i0]).lerp(UNDER_PALETTE[i1], f - i0).multiplyScalar(0.86 + ((i * 0.381966) % 1) * 0.24);
      underInst.setColorAt(i, uCol);
    }
    if (underInst.instanceColor) underInst.instanceColor.needsUpdate = true;
    underInst.castShadow = false;
    underInst.receiveShadow = true;
    underInst.matrixAutoUpdate = false;
    underInst.updateMatrix();
    root.add(underInst);
  }

  // Crisp textured 3D sports pitches (rugby au stade, autres terrains en herbe, courts de tennis en terre battue)
  const parkMeshes = [];
  const postMat = new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.5 });
  const padMat = new THREE.MeshStandardMaterial({ color: '#1f3f73', roughness: 0.7 });
  const posts = [];                                     // poteaux de rugby (H), placés dans updateLayout

  for (const pk of (parksData || [])) {
    if (!pk.pts || pk.pts.length < 3 || pk.kind === 'park') continue;
    const shape = new THREE.Shape();
    const ob = orientedBox(pk.pts);
    const W = ob.u1 - ob.u0, L = ob.v1 - ob.v0;
    const cxz = pk.pts.reduce((a, q) => [a[0] + q[0] / pk.pts.length, a[1] + q[1] / pk.pts.length], [0, 0]);
    const inStade = cxz[0] > STADE.x0 && cxz[0] < STADE.x1 && cxz[1] > STADE.z0 && cxz[1] < STADE.z1;
    let mat;
    if (pk.kind === 'tennis') {
      mat = new THREE.MeshStandardMaterial({ map: makeTennisTex(L, W, 3000 + Math.round(cxz[0])), roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    } else if (inStade && L > 60) {
      const seed = 1000 + Math.round(cxz[0] + cxz[1]);
      const rg = makeRugbyTex(L, W, seed);
      mat = new THREE.MeshStandardMaterial({ map: rg.tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const um = (ob.u0 + ob.u1) / 2;
      for (const vv of [ob.v0 + rg.tryOffset, ob.v1 - rg.tryOffset]) {
        const px = um * ob.c - vv * ob.s, pz = um * ob.s + vv * ob.c;
        const g = new THREE.Group();
        const upr = new THREE.CylinderGeometry(0.09, 0.11, 11, 8); upr.translate(0, 5.5, 0);
        for (const side of [-2.8, 2.8]) {
          const m1 = new THREE.Mesh(upr, postMat); m1.position.x = side; g.add(m1);
          const pad = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.5), padMat); pad.position.set(side, 0.9, 0); g.add(pad);
        }
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.6, 8), postMat);
        bar.rotation.z = Math.PI / 2; bar.position.y = 3; g.add(bar);
        g.rotation.y = -Math.atan2(ob.s, ob.c);
        root.add(g);
        posts.push({ g, x: px, z: pz });
      }
    } else if (pk.kind === 'pitch' && L >= 18 && W >= 10) {
      mat = new THREE.MeshStandardMaterial({ map: makeGrassTex(L, W, 2000 + Math.round(cxz[0])), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    } else {
      continue;
    }
    // Densifier les arêtes pour que le terrain suive fidèlement le relief sans passer dessous
    const densePts = [];
    for (let i = 0; i < pk.pts.length; i++) {
      const a = pk.pts[i], b = pk.pts[(i + 1) % pk.pts.length];
      const segs = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12.0));
      for (let s = 0; s < segs; s++) {
        const t = s / segs;
        densePts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    shape.moveTo(densePts[0][0], -densePts[0][1]);
    for (let i = 1; i < densePts.length; i++) shape.lineTo(densePts[i][0], -densePts[i][1]);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const xz = [];
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vz = pos.getZ(i);
      xz.push([vx, vz]);
      const u = vx * ob.c + vz * ob.s, v = -vx * ob.s + vz * ob.c;
      uv.setXY(i, (u - ob.u0) / Math.max(W, 1), 1 - (v - ob.v0) / Math.max(L, 1));
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, mat);
    root.add(mesh);
    parkMeshes.push({ geo, xz, yOff: pk.kind === 'tennis' ? 0.18 : 0.16 });
  }

  const dummy = new THREE.Object3D();
  const syncPair = (pair, radScale) => {
    for (let i = 0; i < pair.list.length; i++) {
      const p = pair.list[i];
      const y = sampleGroundYAt(p.x, p.z) - 0.35;
      dummy.position.set(p.x, y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.r * radScale, p.h, p.r * radScale);
      dummy.updateMatrix();
      pair.tInst.setMatrixAt(i, dummy.matrix);
      pair.cInst.setMatrixAt(i, dummy.matrix);
    }
    pair.tInst.instanceMatrix.needsUpdate = true;
    pair.cInst.instanceMatrix.needsUpdate = true;
    pair.tInst.computeBoundingSphere();
    pair.cInst.computeBoundingSphere();
  };

  const updateLayout = () => {
    syncPair(pinePair, 1.10);
    syncPair(oakPair, 1.15);
    syncPair(umbPair, 1.24);
    if (underInst) {
      for (let i = 0; i < understoryList.length; i++) {
        const u = understoryList[i];
        const y = sampleGroundYAt(u.x, u.z) - 0.05;
        dummy.position.set(u.x, y, u.z);
        dummy.rotation.set(0, u.yaw, 0);
        dummy.scale.set(u.sx, u.sy, u.sx);
        dummy.updateMatrix();
        underInst.setMatrixAt(i, dummy.matrix);
      }
      underInst.instanceMatrix.needsUpdate = true;
      underInst.computeBoundingSphere();
    }
    for (const pm of parkMeshes) {
      const pos = pm.geo.attributes.position;
      for (let i = 0; i < pm.xz.length; i++) {
        pos.setY(i, sampleGroundYAt(pm.xz[i][0], pm.xz[i][1]) + pm.yOff);
      }
      pos.needsUpdate = true;
      pm.geo.computeVertexNormals();
      pm.geo.computeBoundingSphere();
    }
    for (const po of posts) po.g.position.set(po.x, sampleGroundYAt(po.x, po.z) + 0.14, po.z);
  };

  const setVisible = v => { root.visible = Boolean(v); };
  const updateWind = sec => { windTime.value = sec; };
  const dispose = () => {
    for (const g of ownedGeos) g.dispose();
    for (const t of ownedTextures) t.dispose();
    for (const m of ownedMats) m.dispose();
    for (const pm of parkMeshes) pm.geo.dispose();
    postMat.dispose();
    padMat.dispose();
  };

  return { root, updateLayout, setVisible, updateWind, dispose };
}
