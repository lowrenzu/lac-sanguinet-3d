// Generates src/introVectorData.js from public/data/lake.json + depth_u16.bin (Z17-refined)
// Extracts crisp SVG shoreline + real bathymetric isobaths (2, 5, 10, 15, 20 m) via marching squares.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const lake = JSON.parse(readFileSync(join(root, 'public/data/lake.json'), 'utf8'));
const depthRaw = new Uint16Array(readFileSync(join(root, 'public/data/depth_u16.bin')).buffer);
const { nx, nz, cell, xmin, zmin, scale } = lake;

// SVG coordinate mapping: viewBox="0 0 1000 1080"
const W_M = (nx - 1) * cell;
const D_M = (nz - 1) * cell;
const PAD = 42;
const VB_W = 1000;
const VB_H = 1080;
const S = Math.min((VB_W - PAD * 2) / W_M, (VB_H - PAD * 2) / D_M);
const OX = (VB_W - W_M * S) * 0.5;
const OZ = (VB_H - D_M * S) * 0.5;

const toSvg = (wx, wz) => [
  +((wx - xmin) * S + OX).toFixed(1),
  +((wz - zmin) * S + OZ).toFixed(1),
];

// 1. Simplified outer shoreline path (~280 vertices)
const shorePts = [];
let lx = 1e9, lz = 1e9;
for (let i = 0; i < lake.outer.length; i++) {
  const [wx, wz] = lake.outer[i];
  if (Math.hypot(wx - lx, wz - lz) >= 95 || i === 0) {
    shorePts.push(toSvg(wx, wz));
    lx = wx; lz = wz;
  }
}
const SHORE_PATH = 'M' + shorePts.map(([x, y]) => `${x},${y}`).join('L') + 'Z';

// 2. Smooth 70 m downsampled depth field for clean, non-jagged isobaths
const STEP = 7; // 70 m
const gnx = Math.floor((nx - 1) / STEP) + 1;
const gnz = Math.floor((nz - 1) / STEP) + 1;
let field = new Float32Array(gnx * gnz);
let maxD = 0, maxX = 0, maxZ = 0;
for (let j = 0; j < gnz; j++) {
  const sj = Math.min(j * STEP, nz - 1);
  for (let i = 0; i < gnx; i++) {
    const si = Math.min(i * STEP, nx - 1);
    const d = depthRaw[sj * nx + si] / scale;
    field[j * gnx + i] = d;
    if (d > maxD) { maxD = d; maxX = xmin + si * cell; maxZ = zmin + sj * cell; }
  }
}
// 2 passes of [1,2,1]/4 smoothing so isobath curves are silky-smooth
for (let pass = 0; pass < 2; pass++) {
  const tmp = new Float32Array(gnx * gnz);
  for (let j = 0; j < gnz; j++) {
    const r = j * gnx;
    for (let i = 0; i < gnx; i++) {
      tmp[r + i] = (field[r + Math.max(0, i - 1)] + 2 * field[r + i] + field[r + Math.min(gnx - 1, i + 1)]) * 0.25;
    }
  }
  const nxt = new Float32Array(gnx * gnz);
  for (let j = 0; j < gnz; j++) {
    const r0 = Math.max(0, j - 1) * gnx, r1 = j * gnx, r2 = Math.min(gnz - 1, j + 1) * gnx;
    for (let i = 0; i < gnx; i++) {
      nxt[r1 + i] = (tmp[r0 + i] + 2 * tmp[r1 + i] + tmp[r2 + i]) * 0.25;
    }
  }
  field = nxt;
}

// Marching squares contour extractor -> chained SVG paths
function extractIsobath(level) {
  const segs = [];
  const interp = (v1, v2) => (level - v1) / (v2 - v1 + 1e-9);
  for (let j = 0; j < gnz - 1; j++) {
    for (let i = 0; i < gnx - 1; i++) {
      const v0 = field[j * gnx + i];
      const v1 = field[j * gnx + i + 1];
      const v2 = field[(j + 1) * gnx + i + 1];
      const v3 = field[(j + 1) * gnx + i];
      const code = (v0 >= level ? 1 : 0) | (v1 >= level ? 2 : 0) | (v2 >= level ? 4 : 0) | (v3 >= level ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const top = [i + interp(v0, v1), j];
      const right = [i + 1, j + interp(v1, v2)];
      const bottom = [i + interp(v3, v2), j + 1];
      const left = [i, j + interp(v0, v3)];
      const push = (a, b) => segs.push([a, b]);
      switch (code) {
        case 1: case 14: push(left, top); break;
        case 2: case 13: push(top, right); break;
        case 3: case 12: push(left, right); break;
        case 4: case 11: push(right, bottom); break;
        case 5: push(left, top); push(right, bottom); break;
        case 6: case 9: push(top, bottom); break;
        case 7: case 8: push(left, bottom); break;
        case 10: push(top, right); push(left, bottom); break;
      }
    }
  }

  // Chain segments into continuous polylines
  const key = p => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
  const adj = new Map();
  segs.forEach((s, idx) => {
    const ka = key(s[0]), kb = key(s[1]);
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka).push({ idx, other: s[1], ok: kb });
    adj.get(kb).push({ idx, other: s[0], ok: ka });
  });

  const used = new Uint8Array(segs.length);
  const paths = [];
  for (let s = 0; s < segs.length; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const chain = [segs[s][0], segs[s][1]];
    // Extend forward
    for (;;) {
      const k = key(chain[chain.length - 1]);
      const nxt = (adj.get(k) || []).find(e => !used[e.idx]);
      if (!nxt) break;
      used[nxt.idx] = 1;
      chain.push(nxt.other);
    }
    // Extend backward
    for (;;) {
      const k = key(chain[0]);
      const nxt = (adj.get(k) || []).find(e => !used[e.idx]);
      if (!nxt) break;
      used[nxt.idx] = 1;
      chain.unshift(nxt.other);
    }
    if (chain.length < 10) continue; // skip tiny speckles
    // Subsample every 2nd point for clean lightweight SVG
    const pts = [];
    for (let p = 0; p < chain.length; p += 2) {
      const wx = xmin + chain[p][0] * STEP * cell;
      const wz = zmin + chain[p][1] * STEP * cell;
      pts.push(toSvg(wx, wz));
    }
    const closed = Math.hypot(chain[0][0] - chain[chain.length - 1][0], chain[0][1] - chain[chain.length - 1][1]) < 0.2;
    paths.push('M' + pts.map(([x, y]) => `${x},${y}`).join('L') + (closed ? 'Z' : ''));
  }
  return paths.join(' ');
}

// Une seule couleur de trait (accent clair), seule l'opacité varie : la palette de profondeur reste DEPTH_STOPS
// (CLAUDE.md), et ses teintes profondes seraient invisibles sur le fond sombre de l'écran d'ouverture.
const ISO_COLOR = '#7dd3fc';
const LEVELS = [
  { depth: 2, opacity: 0.34 },
  { depth: 5, opacity: 0.42 },
  { depth: 10, opacity: 0.52 },
  { depth: 15, opacity: 0.66 },
  { depth: 19, opacity: 0.84 },
];

const ISOBATH_PATHS = LEVELS.map(l => ({
  depth: l.depth,
  color: ISO_COLOR,
  opacity: l.opacity,
  d: extractIsobath(l.depth),
}));

// anchor + dx/dy (unités du viewBox) : placement de chaque libellé, choisi pour qu'aucun ne se chevauche
const fr = v => v.toFixed(1).replace('.', ',');
const MARKERS = [
  { id: 'fosse', label: 'Fosse centrale', stat: `${fr(maxD)}\u00a0m`, pos: toSvg(maxX, maxZ), anchor: 'start', dx: 18, dy: -4 },
  { id: 'gourgue', label: 'Vallée de la Gourgue', stat: '14\u00a0m', pos: toSvg(2150, -1080), anchor: 'middle', dx: 0, dy: 48 },
  { id: 'sanguinet', label: 'Baie de Sanguinet', stat: 'Est', pos: toSvg(4350, -1050), anchor: 'end', dx: 14, dy: -56 },
];
// Repère monde -> viewBox, pour que la caméra 3D reprenne exactement le dessin au moment de l'entrée
const GEO = { xmin, zmin, scale: S, ox: OX, oz: OZ, width: VB_W, height: VB_H };

const outSrc = `// Données vectorielles bathymétriques générées par tools/gen_intro_svg.mjs (0 requête réseau)
export const INTRO_VIEWBOX = '0 0 ${VB_W} ${VB_H}';
export const INTRO_GEO = ${JSON.stringify(GEO)};
export const SHORE_PATH = ${JSON.stringify(SHORE_PATH)};
export const ISOBATH_PATHS = ${JSON.stringify(ISOBATH_PATHS, null, 2)};
export const INTRO_MARKERS = ${JSON.stringify(MARKERS, null, 2)};
`;

writeFileSync(join(root, 'src/introVectorData.js'), outSrc, 'utf8');
console.log(`OK -> src/introVectorData.js (${(Buffer.byteLength(outSrc) / 1024).toFixed(1)} Ko)`);
for (const iso of ISOBATH_PATHS) console.log(`  -${iso.depth} m : ${iso.d.length} chars`);
