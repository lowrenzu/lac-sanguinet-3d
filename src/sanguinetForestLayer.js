import * as THREE from 'three';
import { Tree } from 'ez-tree-core';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getBarkTexture, getLeafTexture } from './ezTreeTextures.js';
import { extendMaterialShader } from './shaderUtils.js';

// LOD sans couleurs de sommets : écorce brune (les troncs de Beau-Rivage tirent leur teinte des couleurs de sommets),
// blanc pour les houppiers
const ensureWhiteColor = (geo, rgb = null) => {
  if (geo && geo.attributes.position && !geo.attributes.color) {
    const n = geo.attributes.position.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = rgb ? rgb[0] : 1; c[i * 3 + 1] = rgb ? rgb[1] : 1; c[i * 3 + 2] = rgb ? rgb[2] : 1; }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
};

/**
 * Sanguinet 3D Woodland & Sports/Parks Layer:
 * - ~19k instanced Landes maritime pines & oaks across Sanguinet's real OSM forests & gardens
 * - 500 m x 500 m spatial cells + camera-frustum & 3-tier LOD (`isLOD` on Object3D) + near-only crown shadows
 * - Sports pitches at real dimensions (rugby at Stade de Sanguinet, grass pitches, clay tennis courts).
 */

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

function makeForestTrunkLod1(rBot = 0.11, rTop = 0.04, h = 0.80) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, 3, 1, true);
  g.translate(0, h * 0.5, 0);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g; // 6 tris
}

function makeForestCrownLod1(tiers) {
  const cards = [];
  for (const [y, w, hCard, rx, ry] of tiers) {
    const p = new THREE.PlaneGeometry(w, hCard);
    p.rotateX(rx);
    p.rotateY(ry);
    p.translate(0, y, 0);
    cards.push(p);
  }
  const merged = mergeGeometries(cards, false);
  for (const c of cards) c.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function makeForestCrownLod2(yBot = 0.36, yTop = 0.98, w = 1.66) {
  const h = yTop - yBot;
  const yc = (yBot + yTop) * 0.5;
  const cards = [];
  for (let k = 0; k < 2; k++) {
    const p = new THREE.PlaneGeometry(w, h);
    p.rotateY(k * Math.PI * 0.5 + 0.35);
    p.translate(0, yc, 0);
    cards.push(p);
  }
  const cap = new THREE.PlaneGeometry(w * 0.96, w * 0.96);
  cap.rotateX(-Math.PI / 2);
  cap.translate(0, yBot + h * 0.68, 0);
  cards.push(cap);
  const merged = mergeGeometries(cards, false);
  for (const c of cards) c.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged; // 6 tris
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

export function createSanguinetForestAndParks(parentGroup, {
  treesData,
  parksData,
  buildingsData = null,
  roadsData = null,
  sampleSdfAt = null,
  sampleGroundYAt,
  maxAniso = 8,
}) {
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

  // Enrichissement déterministe des jardins résidentiels de Sanguinet (0 draw call supplémentaire)
  if (Array.isArray(buildingsData) && buildingsData.length && typeof sampleSdfAt === 'function') {
    const CELL = 16;
    const cellKey = (gx, gz) => `${gx},${gz}`;
    const insertPoint = (grid, x, z, val) => {
      const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
      const k = cellKey(gx, gz);
      let arr = grid.get(k);
      if (!arr) { arr = []; grid.set(k, arr); }
      arr.push(val);
    };

    const treeGrid = new Map();
    for (let i = 0; i < treesData.length; i++) {
      const [tx, tz] = treesData[i];
      if (tx >= 3250 && tx <= 6400 && tz >= -2000 && tz <= 900) {
        insertPoint(treeGrid, tx, tz, [tx, tz]);
      }
    }

    const bldgGrid = new Map();
    const resHouses = [];
    for (let i = 0; i < buildingsData.length; i++) {
      const [cxDm, czDm, hDm, relPts] = buildingsData[i];
      const cx = cxDm * 0.1, cz = czDm * 0.1, h = hDm * 0.1;
      if (cx < 3260 || cx > 6390 || cz < -1990 || cz > 890) continue;
      let maxR2 = 16;
      const nPts = relPts.length >> 1;
      for (let k = 0; k < nPts; k++) {
        const dx = relPts[2 * k] * 0.1, dz = relPts[2 * k + 1] * 0.1;
        const d2 = dx * dx + dz * dz;
        if (d2 > maxR2) maxR2 = d2;
      }
      const rSafe = Math.sqrt(maxR2) + 4.5;
      const gx0 = Math.floor((cx - rSafe) / CELL), gx1 = Math.floor((cx + rSafe) / CELL);
      const gz0 = Math.floor((cz - rSafe) / CELL), gz1 = Math.floor((cz + rSafe) / CELL);
      const bRec = [cx, cz, rSafe * rSafe];
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = cellKey(gx, gz);
          let arr = bldgGrid.get(k);
          if (!arr) { arr = []; bldgGrid.set(k, arr); }
          arr.push(bRec);
        }
      }
      if (maxR2 <= 170 && h <= 9.2 && cx >= 3300 && cx <= 6350 && cz >= -1950 && cz <= 850) {
        resHouses.push([cx, cz, Math.sqrt(maxR2)]);
      }
    }

    const roadGrid = new Map();
    const addSegs = (list, halfClear) => {
      if (!Array.isArray(list)) return;
      for (let i = 0; i < list.length; i++) {
        const pts = list[i];
        if (!pts || pts.length < 2) continue;
        for (let k = 0; k < pts.length - 1; k++) {
          const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
          if (Math.max(ax, bx) < 3260 || Math.min(ax, bx) > 6390 || Math.max(az, bz) < -1990 || Math.min(az, bz) > 890) continue;
          const seg = [ax, az, bx, bz, halfClear * halfClear];
          const gx0 = Math.floor((Math.min(ax, bx) - halfClear) / CELL);
          const gx1 = Math.floor((Math.max(ax, bx) + halfClear) / CELL);
          const gz0 = Math.floor((Math.min(az, bz) - halfClear) / CELL);
          const gz1 = Math.floor((Math.max(az, bz) + halfClear) / CELL);
          for (let gx = gx0; gx <= gx1; gx++) {
            for (let gz = gz0; gz <= gz1; gz++) {
              const key = cellKey(gx, gz);
              let arr = roadGrid.get(key);
              if (!arr) { arr = []; roadGrid.set(key, arr); }
              arr.push(seg);
            }
          }
        }
      }
    };
    addSegs(roadsData?.main, 6.2);
    addSegs(roadsData?.local, 5.8);
    addSegs(roadsData?.cycle, 5.2);
    addSegs(roadsData?.foot, 4.0);

    const parkBoxes = [];
    for (const pk of (parksData || [])) {
      if (!pk.pts || pk.pts.length < 3) continue;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < pk.pts.length; i++) {
        const [px, pz] = pk.pts[i];
        if (px < x0) x0 = px; if (px > x1) x1 = px;
        if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
      }
      parkBoxes.push([x0 - 4, x1 + 4, z0 - 4, z1 + 4]);
    }

    const hasConflict = (tx, tz) => {
      if (tx >= 4855 && tx <= 4975 && tz >= -380 && tz <= -230) return true; // Place de la Mairie
      if (tx >= 5020 && tx <= 5210 && tz >= -440 && tz <= -280) return true; // Cimetière
      if (sampleSdfAt(tx, tz) >= -14) return true;
      for (let i = 0; i < parkBoxes.length; i++) {
        const pb = parkBoxes[i];
        if (tx >= pb[0] && tx <= pb[1] && tz >= pb[2] && tz <= pb[3]) return true;
      }
      const cgx = Math.floor(tx / CELL), cgz = Math.floor(tz / CELL);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const k = cellKey(cgx + dx, cgz + dz);
          const bs = bldgGrid.get(k);
          if (bs) {
            for (let j = 0; j < bs.length; j++) {
              const b = bs[j];
              const ddx = tx - b[0], ddz = tz - b[1];
              if (ddx * ddx + ddz * ddz < b[2]) return true;
            }
          }
          const rs = roadGrid.get(k);
          if (rs) {
            for (let j = 0; j < rs.length; j++) {
              const s = rs[j];
              const ex = s[2] - s[0], ez = s[3] - s[1];
              const len2 = ex * ex + ez * ez;
              const t = len2 > 1e-4 ? Math.max(0, Math.min(1, ((tx - s[0]) * ex + (tz - s[1]) * ez) / len2)) : 0;
              const qx = s[0] + ex * t - tx, qz = s[1] + ez * t - tz;
              if (qx * qx + qz * qz < s[4]) return true;
            }
          }
          const ts = treeGrid.get(k);
          if (ts) {
            for (let j = 0; j < ts.length; j++) {
              const tr = ts[j];
              const ddx = tx - tr[0], ddz = tz - tr[1];
              if (ddx * ddx + ddz * ddz < 49.0) return true; // >= 7.0 m entre houppiers voisins
            }
          }
        }
      }
      return false;
    };

    let gSeed = 9137;
    const gRnd = () => ((gSeed = (gSeed * 16807) % 2147483647) - 1) / 2147483646;
    const MAX_GARDEN_TREES = 1850;
    let added = 0;
    for (let i = 0; i < resHouses.length && added < MAX_GARDEN_TREES; i++) {
      const [hx, hz, hr] = resHouses[i];
      const baseAng = gRnd() * Math.PI * 2;
      const attempts = 2 + (gRnd() < 0.45 ? 1 : 0);
      for (let a = 0; a < attempts && added < MAX_GARDEN_TREES; a++) {
        const ang = baseAng + a * 2.15 + (gRnd() - 0.5) * 0.7;
        const dist = Math.max(7.5, hr + 4.8) + gRnd() * 5.2;
        if (dist > 14.8) continue;
        const tx = hx + Math.cos(ang) * dist;
        const tz = hz + Math.sin(ang) * dist;
        if (hasConflict(tx, tz)) continue;

        insertPoint(treeGrid, tx, tz, [tx, tz]);
        const sp = gRnd();
        const item = {
          x: tx,
          z: tz,
          h: 7.5 + gRnd() * 8.0,
          r: 2.7 + gRnd() * 1.7,
          yaw: gRnd() * Math.PI * 2,
          tone: gRnd(),
          tone2: gRnd(),
        };
        if (sp < 0.58) pines.push(item);
        else if (sp < 0.86) oaks.push(item);
        else umbrellas.push(item);
        added++;
      }
    }
  }

  const windTime = { value: 0 };
  const addCanopyWind = (mat, key, amp = 0.045, sssStrength = 0.56, wrapStrength = 0.24) => {
    const uAmp = { value: amp };
    const uSss = { value: sssStrength };
    const uWrap = { value: wrapStrength };
    return extendMaterialShader(mat, `ez-wind-sss-${key || 'default'}`, shader => {
      shader.uniforms.uWindTime = windTime;
      shader.uniforms.uWindAmp = uAmp;
      shader.uniforms.uSssStrength = uSss;
      shader.uniforms.uWrapStrength = uWrap;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uWindTime;\nuniform float uWindAmp;\nvarying float vCrownH;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vCrownH = clamp(position.y, 0.0, 1.0);
#ifdef USE_INSTANCING
float wPhase = instanceMatrix[3].x * 0.037 + instanceMatrix[3].z * 0.029;
float wH = clamp(position.y, 0.0, 1.0);
float gust = sin(uWindTime * 1.45 + wPhase) * 0.65 + sin(uWindTime * 2.7 + wPhase * 1.9) * 0.35;
transformed.x += gust * uWindAmp * wH;
transformed.z += cos(uWindTime * 1.15 + wPhase * 1.3) * (uWindAmp * 0.6) * wH;
#endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uSssStrength;\nuniform float uWrapStrength;\nvarying float vCrownH;`)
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
  reflectedLight.directDiffuse += ( diffuseColor.rgb / PI ) * folSunCol * folSssTint * ( folWrap * uWrapStrength + folTrans * folMask * uSssStrength );
}
#endif`);
    });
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
      levels: 1,
      angle: { 1: 68, 2: 48, 3: 45 },
      children: { 0: 4, 1: 0, 2: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.018 },
      gnarliness: { 0: 0.04, 1: 0.07, 2: 0.06, 3: 0 },
      length: { 0: 36, 1: 12.5, 2: 6.5, 3: 1 },
      radius: { 0: 1.15, 1: 0.56, 2: 0.50, 3: 0.5 },
      sections: { 0: 4, 1: 2, 2: 2, 3: 2 },
      segments: { 0: 5, 1: 3, 2: 3, 3: 3 },
      start: { 1: 0.62, 2: 0.32, 3: 0.3 },
      taper: { 0: 0.52, 1: 0.68, 2: 0.72, 3: 0.7 },
      twist: { 0: 0.04, 1: 0.05, 2: 0, 3: 0 },
    },
    leaves: { type: 'pine', billboard: 'double', angle: 28, count: 4, start: 0.14, size: 11.4, sizeVariance: 0.35, tint: 0x99b88a, alphaTest: 0.36 },
    trellis: { enabled: false },
  });

  const oakProto = buildEzProto({
    seed: 35729,
    type: 'deciduous',
    bark: { type: 'oak', tint: 0xcbc2b4, flatShading: false, textured: true, textureScale: { x: 1, y: 3 } },
    branch: {
      levels: 1,
      angle: { 1: 54, 2: 56, 3: 35 },
      children: { 0: 4, 1: 0, 2: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: -0.008 },
      gnarliness: { 0: 0.06, 1: 0.14, 2: 0.14, 3: 0 },
      length: { 0: 26, 1: 13.0, 2: 8.0, 3: 1 },
      radius: { 0: 1.50, 1: 0.72, 2: 0.58, 3: 0.5 },
      sections: { 0: 4, 1: 2, 2: 2, 3: 2 },
      segments: { 0: 5, 1: 3, 2: 3, 3: 3 },
      start: { 1: 0.35, 2: 0.18, 3: 0.2 },
      taper: { 0: 0.62, 1: 0.58, 2: 0.65, 3: 0.7 },
      twist: { 0: -0.14, 1: 0.22, 2: 0, 3: 0 },
    },
    leaves: { type: 'oak', billboard: 'double', angle: 40, count: 4, start: 0.12, size: 11.6, sizeVariance: 0.42, tint: 0xc2b886, alphaTest: 0.40 },
    trellis: { enabled: false },
  });

  const umbProto = buildEzProto({
    seed: 88211,
    type: 'deciduous',
    bark: { type: 'pine', tint: 0xdcc4b0, flatShading: false, textured: true, textureScale: { x: 1, y: 2 } },
    branch: {
      levels: 1,
      angle: { 1: 74, 2: 54, 3: 45 },
      children: { 0: 4, 1: 0, 2: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.020 },
      gnarliness: { 0: 0.03, 1: 0.06, 2: 0.05, 3: 0 },
      length: { 0: 32, 1: 14.5, 2: 7.5, 3: 1 },
      radius: { 0: 1.25, 1: 0.60, 2: 0.52, 3: 0.5 },
      sections: { 0: 4, 1: 2, 2: 2, 3: 2 },
      segments: { 0: 5, 1: 3, 2: 3, 3: 3 },
      start: { 1: 0.68, 2: 0.35, 3: 0.3 },
      taper: { 0: 0.54, 1: 0.68, 2: 0.72, 3: 0.7 },
      twist: { 0: 0.03, 1: 0.04, 2: 0, 3: 0 },
    },
    leaves: { type: 'pine', billboard: 'double', angle: 24, count: 4, start: 0.10, size: 12.0, sizeVariance: 0.32, tint: 0xa2bf8c, alphaTest: 0.36 },
    trellis: { enabled: false },
  });

  const pineBarkMat = new THREE.MeshStandardMaterial({ map: getBarkTexture('pine', 'color', { x: 1, y: 2 }), color: '#d4b8a4', roughness: 0.94 });
  const oakBarkMat = new THREE.MeshStandardMaterial({ map: getBarkTexture('oak', 'color', { x: 1, y: 3 }), color: '#bfb7aa', roughness: 0.95 });
  const umbBarkMat = pineBarkMat;
  const pineFolMat = addCanopyWind(new THREE.MeshStandardMaterial({ map: getLeafTexture('pine'), alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.86 }), 'pine-ez-wind-sss', 0.042, 0.58, 0.24);
  const oakFolMat = addCanopyWind(new THREE.MeshStandardMaterial({ map: getLeafTexture('oak'), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.88 }), 'oak-ez-wind-sss', 0.034, 0.50, 0.22);
  // Matériaux dédiés au LOD2 lointain (> 550 m) : conservent la texture houppier pleine (non remplacée par l'atlas branches fines du pack V2, qui produisait des points noirs au loin)
  const pineFarMat = new THREE.MeshStandardMaterial({ map: getLeafTexture('pine'), color: '#b4cc8e', alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.88 });
  const oakFarMat = new THREE.MeshStandardMaterial({ map: getLeafTexture('oak'), color: '#c2d294', alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.88 });
  ownedMats.push(pineBarkMat, oakBarkMat, pineFolMat, oakFolMat, pineFarMat, oakFarMat);

  const trunkGeo = pineProto.trunkGeo;
  const pineCrownGeo = pineProto.crownGeo;
  const oakTrunkGeo = oakProto.trunkGeo;
  const oakCrownGeo = oakProto.crownGeo;
  const umbTrunkGeo = umbProto.trunkGeo;
  const umbCrownGeo = umbProto.crownGeo;

  const pineMidTrunk = makeForestTrunkLod1(0.11, 0.04, 0.82);
  const oakMidTrunk = makeForestTrunkLod1(0.16, 0.05, 0.62);
  const pineCrown1 = makeForestCrownLod1([
    [0.72, 1.72, 1.72, -Math.PI / 2 + 0.16, 0.2],
    [0.88, 1.48, 1.48, -Math.PI / 2 - 0.14, 1.2],
    [0.78, 1.60, 0.44, 0.0, 0.3],
    [0.78, 1.60, 0.44, 0.0, 1.87],
  ]);
  const oakCrown1 = makeForestCrownLod1([
    [0.54, 1.68, 1.68, -Math.PI / 2 + 0.22, 0.3],
    [0.76, 1.52, 1.52, -Math.PI / 2 - 0.18, 1.4],
    [0.64, 1.68, 0.62, 0.0, 0.2],
    [0.64, 1.68, 0.62, 0.0, 1.77],
  ]);
  const umbCrown1 = makeForestCrownLod1([
    [0.78, 1.88, 1.88, -Math.PI / 2 + 0.14, 0.4],
    [0.90, 1.60, 1.60, -Math.PI / 2 - 0.12, 1.5],
    [0.84, 1.76, 0.38, 0.0, 0.5],
    [0.84, 1.76, 0.38, 0.0, 2.07],
  ]);
  const pineCrown2 = makeForestCrownLod2(0.45, 0.99, 1.68);
  const oakCrown2 = makeForestCrownLod2(0.28, 0.96, 1.72);
  const umbCrown2 = makeForestCrownLod2(0.55, 0.99, 1.82);

  // nouveaux arbres du pack de végétation V2 (remplacement en place, positions OSM conservées)
  import('./foliageTreeUpgrade.js').then(m => m.upgradeTreeSets({
    pine: { trunkGeo, crownGeo: pineCrownGeo, midCrownGeo: pineCrown1, trunkMat: pineBarkMat, crownMat: pineFolMat },
    umb: { trunkGeo: umbTrunkGeo, crownGeo: umbCrownGeo, midCrownGeo: umbCrown1, trunkMat: umbBarkMat, crownMat: pineFolMat },
    oak: { trunkGeo: oakTrunkGeo, crownGeo: oakCrownGeo, midCrownGeo: oakCrown1, trunkMat: oakBarkMat, crownMat: oakFolMat },
  })).catch(() => {});

  ownedGeos.push(
    trunkGeo, oakTrunkGeo, umbTrunkGeo, pineCrownGeo, oakCrownGeo, umbCrownGeo,
    pineMidTrunk, oakMidTrunk, pineCrown1, oakCrown1, umbCrown1, pineCrown2, oakCrown2, umbCrown2
  );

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

  // Spatial LOD controller (`Object3D` with `isLOD = true` so WebGLRenderer.projectObject invokes update(camera) before main & shadow passes)
  const CELL_SZ = 260;
  const lodRoot = new THREE.Object3D();
  lodRoot.name = 'SanguinetForestLOD';
  lodRoot.isLOD = true;
  lodRoot.autoUpdate = true;
  root.add(lodRoot);

  const _initCol = new THREE.Color('#ffffff');
  const makeSpeciesGroup = (list, radScale, t0Geo, c0Geo, t1Geo, c1Geo, c2Geo, tMat, cMat, farMat, palette, warmShift = 0) => {
    const nTotal = Math.max(1, list.length);
    const colorsAll = new Float32Array(list.length * 3);
    const col = new THREE.Color();
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const idxF = it.tone * (palette.length - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(palette.length - 1, i0 + 1);
      col.copy(palette[i0]).lerp(palette[i1], idxF - i0);
      const lum = 0.88 + it.tone2 * 0.22 + (it.h > 14 ? 0.05 : 0);
      col.multiplyScalar(lum);
      if (warmShift > 0) col.r = Math.min(1.25, col.r + warmShift);
      colorsAll[i * 3] = col.r;
      colorsAll[i * 3 + 1] = col.g;
      colorsAll[i * 3 + 2] = col.b;
    }

    const cellMap = new Map();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const key = `${Math.floor(p.x / CELL_SZ)},${Math.floor(p.z / CELL_SZ)}`;
      let cell = cellMap.get(key);
      if (!cell) { cell = { indices: [] }; cellMap.set(key, cell); }
      cell.indices.push(i);
    }
    const cells = [];
    for (const cObj of cellMap.values()) {
      const n = cObj.indices.length;
      const cellCols = new Float32Array(n * 3);
      for (let j = 0; j < n; j++) {
        const idx = cObj.indices[j];
        cellCols[j * 3] = colorsAll[idx * 3];
        cellCols[j * 3 + 1] = colorsAll[idx * 3 + 1];
        cellCols[j * 3 + 2] = colorsAll[idx * 3 + 2];
      }
      cells.push({
        indices: cObj.indices,
        matrices: new Float32Array(n * 16),
        colors: cellCols,
        cx: 0, cy: 0, cz: 0, r: 100,
        tier: 'init',
        inFrustum: false,
      });
    }

    const makeIM = (geo, mat, castShadow, withColor) => {
      ensureWhiteColor(geo, geo === pineMidTrunk ? [0.55, 0.38, 0.27] : geo === oakMidTrunk ? [0.34, 0.27, 0.21] : null);
      const im = new THREE.InstancedMesh(geo, mat, nTotal);
      im.castShadow = castShadow;
      im.receiveShadow = geo !== c2Geo;
      im.frustumCulled = false;
      im.raycast = () => {};
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      if (withColor) im.setColorAt(0, _initCol);
      im.count = 0;
      im.visible = false;
      lodRoot.add(im);
      return im;
    };

    const t0 = makeIM(t0Geo, tMat, false, false);
    const c0Sh = makeIM(c0Geo, cMat, true, true);
    const c0 = makeIM(c0Geo, cMat, false, true);
    const t1 = makeIM(t1Geo, tMat, false, false);
    const c1 = makeIM(c1Geo, cMat, false, true);
    const c2 = makeIM(c2Geo, farMat || cMat, false, true);

    return {
      list, radScale, cells,
      matricesAll: new Float32Array(list.length * 16),
      colorsAll,
      t0, c0Sh, c0, t1, c1, c2,
      allMeshes: [t0, c0Sh, c0, t1, c1, c2],
    };
  };

  const pinePair = makeSpeciesGroup(pines, 1.10, trunkGeo, pineCrownGeo, pineMidTrunk, pineCrown1, pineCrown2, pineBarkMat, pineFolMat, pineFarMat, PINE_PALETTE, 0);
  const oakPair = makeSpeciesGroup(oaks, 1.15, oakTrunkGeo, oakCrownGeo, oakMidTrunk, oakCrown1, oakCrown2, oakBarkMat, oakFolMat, oakFarMat, OAK_PALETTE, 0.03);
  const umbPair = makeSpeciesGroup(umbrellas, 1.24, umbTrunkGeo, umbCrownGeo, pineMidTrunk, umbCrown1, umbCrown2, umbBarkMat, pineFolMat, pineFarMat, PINE_PALETTE, 0.06);
  const treePairs = [pinePair, oakPair, umbPair];

  // Sous-bois landais partitionné en cellules de 500 m (culled > 360 m ou hors frustum)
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
  let underCells = [];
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
    const uColsAll = new Float32Array(understoryList.length * 3);
    const uCol = new THREE.Color();
    for (let i = 0; i < understoryList.length; i++) {
      const t = understoryList[i].tone;
      const f = t * (UNDER_PALETTE.length - 1);
      const i0 = Math.floor(f), i1 = Math.min(UNDER_PALETTE.length - 1, i0 + 1);
      uCol.copy(UNDER_PALETTE[i0]).lerp(UNDER_PALETTE[i1], f - i0).multiplyScalar(0.86 + ((i * 0.381966) % 1) * 0.24);
      uColsAll[i * 3] = uCol.r;
      uColsAll[i * 3 + 1] = uCol.g;
      uColsAll[i * 3 + 2] = uCol.b;
    }
    underInst.setColorAt(0, _initCol);
    underInst.castShadow = false;
    underInst.receiveShadow = true;
    underInst.frustumCulled = false;
    underInst.raycast = () => {};
    underInst.matrixAutoUpdate = false;
    underInst.updateMatrix();
    underInst.count = 0;
    underInst.visible = false;
    lodRoot.add(underInst);

    const uMap = new Map();
    for (let i = 0; i < understoryList.length; i++) {
      const u = understoryList[i];
      const key = `${Math.floor(u.x / CELL_SZ)},${Math.floor(u.z / CELL_SZ)}`;
      let c = uMap.get(key);
      if (!c) { c = { indices: [] }; uMap.set(key, c); }
      c.indices.push(i);
    }
    underCells = [...uMap.values()].map(c => {
      const n = c.indices.length;
      const cols = new Float32Array(n * 3);
      for (let j = 0; j < n; j++) {
        const idx = c.indices[j];
        cols[j * 3] = uColsAll[idx * 3];
        cols[j * 3 + 1] = uColsAll[idx * 3 + 1];
        cols[j * 3 + 2] = uColsAll[idx * 3 + 2];
      }
      return {
        indices: c.indices,
        matrices: new Float32Array(n * 16),
        colors: cols,
        cx: 0, cy: 0, cz: 0, r: 80,
        active: false,
      };
    });
  }

  // Crisp textured 3D sports pitches (rugby au stade, autres terrains en herbe, courts de tennis en terre battue)
  const parkMeshes = [];
  const postMat = new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.5 });
  const padMat = new THREE.MeshStandardMaterial({ color: '#1f3f73', roughness: 0.7 });
  const uprGeo = new THREE.CylinderGeometry(0.09, 0.11, 11, 8); uprGeo.translate(0, 5.5, 0);
  const padGeo = new THREE.BoxGeometry(0.5, 1.8, 0.5);
  const barGeo = new THREE.CylinderGeometry(0.08, 0.08, 5.6, 8);
  ownedGeos.push(uprGeo, padGeo, barGeo);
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
      const tex = makeTennisTex(L, W, 3000 + Math.round(cxz[0]));
      ownedTextures.push(tex);
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    } else if (inStade && L > 60) {
      const seed = 1000 + Math.round(cxz[0] + cxz[1]);
      const rg = makeRugbyTex(L, W, seed);
      ownedTextures.push(rg.tex);
      mat = new THREE.MeshStandardMaterial({ map: rg.tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const um = (ob.u0 + ob.u1) / 2;
      for (const vv of [ob.v0 + rg.tryOffset, ob.v1 - rg.tryOffset]) {
        const px = um * ob.c - vv * ob.s, pz = um * ob.s + vv * ob.c;
        const g = new THREE.Group();
        for (const side of [-2.8, 2.8]) {
          const m1 = new THREE.Mesh(uprGeo, postMat); m1.position.x = side; g.add(m1);
          const pad = new THREE.Mesh(padGeo, padMat); pad.position.set(side, 0.9, 0); g.add(pad);
        }
        const bar = new THREE.Mesh(barGeo, postMat);
        bar.rotation.z = Math.PI / 2; bar.position.y = 3; g.add(bar);
        g.rotation.y = -Math.atan2(ob.s, ob.c);
        root.add(g);
        posts.push({ g, x: px, z: pz });
      }
    } else if (pk.kind === 'pitch' && L >= 18 && W >= 10) {
      const tex = makeGrassTex(L, W, 2000 + Math.round(cxz[0]));
      ownedTextures.push(tex);
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    } else {
      continue;
    }
    ownedMats.push(mat);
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

  let layoutReady = false;
  let forceRebuild = true;
  let lastCamX = 1e9, lastCamY = 1e9, lastCamZ = 1e9;
  let lastFwdX = 0, lastFwdY = 0, lastFwdZ = 0;

  const dummy = new THREE.Object3D();
  const syncPair = pair => {
    for (let i = 0; i < pair.list.length; i++) {
      const p = pair.list[i];
      const y = sampleGroundYAt(p.x, p.z) - 0.35;
      dummy.position.set(p.x, y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.r * pair.radScale, p.h, p.r * pair.radScale);
      dummy.updateMatrix();
      pair.matricesAll.set(dummy.matrix.elements, i * 16);
    }
    for (const cell of pair.cells) {
      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      for (let j = 0; j < cell.indices.length; j++) {
        const idx = cell.indices[j];
        const p = pair.list[idx];
        cell.matrices.set(pair.matricesAll.subarray(idx * 16, idx * 16 + 16), j * 16);
        const y = pair.matricesAll[idx * 16 + 13];
        const r = p.r * pair.radScale;
        if (p.x - r < minX) minX = p.x - r;
        if (p.x + r > maxX) maxX = p.x + r;
        if (y < minY) minY = y;
        if (y + p.h > maxY) maxY = y + p.h;
        if (p.z - r < minZ) minZ = p.z - r;
        if (p.z + r > maxZ) maxZ = p.z + r;
      }
      cell.cx = (minX + maxX) * 0.5;
      cell.cy = (minY + maxY) * 0.5;
      cell.cz = (minZ + maxZ) * 0.5;
      cell.r = Math.max(25, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5);
      cell.tier = 'init';
    }
  };

  const updateLayout = () => {
    syncPair(pinePair);
    syncPair(oakPair);
    syncPair(umbPair);
    if (underInst) {
      const uMatsAll = new Float32Array(understoryList.length * 16);
      for (let i = 0; i < understoryList.length; i++) {
        const u = understoryList[i];
        const y = sampleGroundYAt(u.x, u.z) - 0.05;
        dummy.position.set(u.x, y, u.z);
        dummy.rotation.set(0, u.yaw, 0);
        dummy.scale.set(u.sx, u.sy, u.sx);
        dummy.updateMatrix();
        uMatsAll.set(dummy.matrix.elements, i * 16);
      }
      for (const cell of underCells) {
        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        for (let j = 0; j < cell.indices.length; j++) {
          const idx = cell.indices[j];
          const u = understoryList[idx];
          cell.matrices.set(uMatsAll.subarray(idx * 16, idx * 16 + 16), j * 16);
          const y = uMatsAll[idx * 16 + 13];
          if (u.x - 1 < minX) minX = u.x - 1;
          if (u.x + 1 > maxX) maxX = u.x + 1;
          if (y < minY) minY = y;
          if (y + 1 > maxY) maxY = y + 1;
          if (u.z - 1 < minZ) minZ = u.z - 1;
          if (u.z + 1 > maxZ) maxZ = u.z + 1;
        }
        cell.cx = (minX + maxX) * 0.5;
        cell.cy = (minY + maxY) * 0.5;
        cell.cz = (minZ + maxZ) * 0.5;
        cell.r = Math.max(20, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5);
        cell.active = false;
      }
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
    layoutReady = true;
    forceRebuild = true;
  };

  const _frustum = new THREE.Frustum();
  const _projMat = new THREE.Matrix4();
  const _sphere = new THREE.Sphere();
  const _camPos = new THREE.Vector3();
  const _fwd = new THREE.Vector3();

  lodRoot.update = camera => {
    if (!layoutReady || !camera || camera.isOrthographicCamera) return;
    _camPos.setFromMatrixPosition(camera.matrixWorld);
    _fwd.set(0, 0, -1).transformDirection(camera.matrixWorld);

    const moved = Math.hypot(_camPos.x - lastCamX, _camPos.y - lastCamY, _camPos.z - lastCamZ);
    const turned = Math.hypot(_fwd.x - lastFwdX, _fwd.y - lastFwdY, _fwd.z - lastFwdZ);
    if (!forceRebuild && moved < 6 && turned < 0.025) return;

    lastCamX = _camPos.x; lastCamY = _camPos.y; lastCamZ = _camPos.z;
    lastFwdX = _fwd.x; lastFwdY = _fwd.y; lastFwdZ = _fwd.z;
    _projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projMat);
    const scaleY = root.scale?.y ?? 1;

    for (const b of treePairs) {
      if (!b.list.length) continue;
      let dirty = forceRebuild;
      for (const cell of b.cells) {
        const cy = cell.cy * scaleY;
        const dist = Math.max(0, Math.hypot(cell.cx - _camPos.x, cy - _camPos.y, cell.cz - _camPos.z) - cell.r * 0.55);
        let nextTier;
        const cur = cell.tier;
        if (cur === '0s') nextTier = dist <= 155 ? '0s' : (dist <= 240 ? '0' : dist <= 780 ? '1' : dist <= 1750 ? '2' : 'off');
        else if (cur === '0') nextTier = dist <= 135 ? '0s' : (dist <= 265 ? '0' : dist <= 780 ? '1' : dist <= 1750 ? '2' : 'off');
        else if (cur === '1') nextTier = dist <= 240 ? (dist <= 135 ? '0s' : '0') : (dist <= 820 ? '1' : dist <= 1750 ? '2' : 'off');
        else if (cur === '2') nextTier = dist <= 780 ? (dist <= 240 ? (dist <= 135 ? '0s' : '0') : '1') : (dist <= 1820 ? '2' : 'off');
        else nextTier = dist <= 135 ? '0s' : dist <= 240 ? '0' : dist <= 780 ? '1' : dist <= 1750 ? '2' : 'off';

        let vis = false;
        if (nextTier !== 'off') {
          _sphere.center.set(cell.cx, cy, cell.cz);
          _sphere.radius = cell.r;
          vis = _frustum.intersectsSphere(_sphere);
        }
        if (nextTier !== cur || vis !== cell.inFrustum) {
          cell.tier = nextTier;
          cell.inFrustum = vis;
          dirty = true;
        }
      }
      if (!dirty) continue;

      let nT0 = 0, nC0Sh = 0, nC0 = 0, nT1 = 0, nC2 = 0;
      const t0Arr = b.t0.instanceMatrix.array;
      const c0ShArr = b.c0Sh.instanceMatrix.array, c0ShCol = b.c0Sh.instanceColor.array;
      const c0Arr = b.c0.instanceMatrix.array, c0Col = b.c0.instanceColor.array;
      const t1Arr = b.t1.instanceMatrix.array;
      const c1Arr = b.c1.instanceMatrix.array, c1Col = b.c1.instanceColor.array;
      const c2Arr = b.c2.instanceMatrix.array, c2Col = b.c2.instanceColor.array;

      for (const cell of b.cells) {
        if (!cell.inFrustum || cell.tier === 'off') continue;
        const cnt = cell.indices.length;
        if (cell.tier === '0s') {
          t0Arr.set(cell.matrices, nT0 * 16); nT0 += cnt;
          c0ShArr.set(cell.matrices, nC0Sh * 16); c0ShCol.set(cell.colors, nC0Sh * 3); nC0Sh += cnt;
        } else if (cell.tier === '0') {
          t0Arr.set(cell.matrices, nT0 * 16); nT0 += cnt;
          c0Arr.set(cell.matrices, nC0 * 16); c0Col.set(cell.colors, nC0 * 3); nC0 += cnt;
        } else if (cell.tier === '1') {
          t1Arr.set(cell.matrices, nT1 * 16);
          c1Arr.set(cell.matrices, nT1 * 16); c1Col.set(cell.colors, nT1 * 3); nT1 += cnt;
        } else if (cell.tier === '2') {
          c2Arr.set(cell.matrices, nC2 * 16); c2Col.set(cell.colors, nC2 * 3); nC2 += cnt;
        }
      }
      b.t0.count = nT0; b.t0.visible = nT0 > 0; if (nT0) b.t0.instanceMatrix.needsUpdate = true;
      b.c0Sh.count = nC0Sh; b.c0Sh.visible = nC0Sh > 0; if (nC0Sh) { b.c0Sh.instanceMatrix.needsUpdate = true; b.c0Sh.instanceColor.needsUpdate = true; }
      b.c0.count = nC0; b.c0.visible = nC0 > 0; if (nC0) { b.c0.instanceMatrix.needsUpdate = true; b.c0.instanceColor.needsUpdate = true; }
      b.t1.count = nT1; b.t1.visible = nT1 > 0; if (nT1) b.t1.instanceMatrix.needsUpdate = true;
      b.c1.count = nT1; b.c1.visible = nT1 > 0; if (nT1) { b.c1.instanceMatrix.needsUpdate = true; b.c1.instanceColor.needsUpdate = true; }
      b.c2.count = nC2; b.c2.visible = nC2 > 0; if (nC2) { b.c2.instanceMatrix.needsUpdate = true; b.c2.instanceColor.needsUpdate = true; }
    }

    if (underInst) {
      let uDirty = forceRebuild;
      for (const cell of underCells) {
        const cy = cell.cy * scaleY;
        const dist = Math.max(0, Math.hypot(cell.cx - _camPos.x, cy - _camPos.y, cell.cz - _camPos.z) - cell.r * 0.55);
        const wantDist = cell.active ? dist <= 185 : dist <= 165;
        let vis = false;
        if (wantDist) {
          _sphere.center.set(cell.cx, cy, cell.cz);
          _sphere.radius = cell.r;
          vis = _frustum.intersectsSphere(_sphere);
        }
        if (vis !== cell.active) { cell.active = vis; uDirty = true; }
      }
      if (uDirty) {
        let nU = 0;
        const uArr = underInst.instanceMatrix.array;
        const uCol = underInst.instanceColor.array;
        for (const cell of underCells) {
          if (!cell.active) continue;
          uArr.set(cell.matrices, nU * 16);
          uCol.set(cell.colors, nU * 3);
          nU += cell.indices.length;
        }
        underInst.count = nU;
        underInst.visible = nU > 0;
        if (nU) {
          underInst.instanceMatrix.needsUpdate = true;
          underInst.instanceColor.needsUpdate = true;
        }
      }
    }
    forceRebuild = false;
  };

  const setVisible = v => { root.visible = Boolean(v); };
  const updateWind = sec => { windTime.value = sec; };
  const dispose = () => {
    for (const b of treePairs) for (const m of b.allMeshes) m.dispose();
    if (underInst) underInst.dispose();
    for (const g of ownedGeos) g.dispose();
    for (const t of ownedTextures) t.dispose();
    for (const m of ownedMats) m.dispose();
    for (const pm of parkMeshes) pm.geo.dispose();
    postMat.dispose();
    padMat.dispose();
  };

  return { root, updateLayout, setVisible, updateWind, dispose };
}
