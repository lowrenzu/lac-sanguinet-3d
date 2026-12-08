// Moteur de l'eau du portail (sans DOM) : utilisable dans un Worker (OffscreenCanvas) comme sur le thread principal.
// Le lac du portail reste ainsi fluide même quand le thread principal est occupé (chargement de la 3D).
import { SHORE_PATH, ISOBATH_PATHS, INTRO_VIEWBOX, INTRO_GEO } from './introVectorData.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function portalWaterSize(lowPower) {
  const [, , VW, VH] = INTRO_VIEWBOX.split(/\s+/).map(Number);
  const W = lowPower ? 200 : 340;
  return { W, H: Math.round(W * VH / VW) };
}

// env = { makeCanvas(w, h), raf(cb), caf(id) }
export function startPortalWater(canvas, { lowPower = false, fillMs = 5200 } = {}, env) {
  const [, , VW, VH] = INTRO_VIEWBOX.split(/\s+/).map(Number);
  const { W, H } = portalWaterSize(lowPower);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. carte des profondeurs : rivage = 1 m, puis chaque isobathe remplie avec sa profondeur (canal rouge)
  const raster = (blur) => {
    const c = env.makeCanvas(W, H);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.filter = blur ? `blur(${blur}px)` : 'none';
    g.scale(W / VW, H / VH);
    g.fillStyle = 'rgb(1,0,0)'; g.fill(new Path2D(SHORE_PATH));
    for (const p of [...ISOBATH_PATHS].sort((a, b) => a.depth - b.depth)) { g.fillStyle = `rgb(${p.depth},0,0)`; g.fill(new Path2D(p.d)); }
    return g.getImageData(0, 0, W, H).data;
  };
  const sharp = raster(0), soft = raster(W / 110);
  const N = W * H, cover = new Float32Array(N), depth = new Float32Array(N), hDist = new Float32Array(N);

  // 2. distance de crue (même logique que le shader 3D) : part de la Gourgue, les fonds se remplissent d'abord
  const sx = (3950 - INTRO_GEO.xmin) * INTRO_GEO.scale + INTRO_GEO.ox, sz = (-880 - INTRO_GEO.zmin) * INTRO_GEO.scale + INTRO_GEO.oz;
  const NG = 32, grid = new Float32Array(NG * NG).map(() => Math.random());
  const vnoise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const a = grid[((yi & 31) * NG) + (xi & 31)], b = grid[((yi & 31) * NG) + ((xi + 1) & 31)];
    const c = grid[(((yi + 1) & 31) * NG) + (xi & 31)], d = grid[(((yi + 1) & 31) * NG) + ((xi + 1) & 31)];
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  let maxH = 0;
  for (let i = 0; i < N; i++) {
    cover[i] = sharp[i * 4 + 3] / 255;
    if (!cover[i]) continue;
    const sa = soft[i * 4 + 3] / 255;
    depth[i] = sa > 0.02 ? Math.min(22, soft[i * 4] / sa) : 1;
    const x = (i % W) * VW / W, y = Math.floor(i / W) * VH / H;
    const dWorld = Math.hypot(x - sx, y - sz) / INTRO_GEO.scale;
    hDist[i] = dWorld * 0.72 + (22 - depth[i]) * 95 + (vnoise(x / 120, y / 120) - 0.5) * 420;
    if (hDist[i] > maxH) maxH = hDist[i];
  }

  // 3. rendu d'une image
  const img = ctx.createImageData(W, H), px = img.data;
  const SH = [78, 160, 212], DP = [6, 34, 74], DRY = [22, 40, 60], CR = [206, 234, 255];
  const t0 = performance.now();
  let raf = 0, last = 0, stopped = false;
  const frame = (now) => {
    raf = env.raf(frame);
    if (now - last < 33) return;                     // ~30 i/s suffisent pour de l'eau lente
    last = now;
    const t = (now - t0) / 1000, prog = Math.min(1, (now - t0) / fillMs);
    const ease = prog < 0.5 ? 4 * prog ** 3 : 1 - (-2 * prog + 2) ** 3 / 2;   // lent, rapide, lent
    const front = 600 + (maxH + 1200 - 600) * ease;
    // après le remplissage : une onde lumineuse douce repart de la source toutes les 11 s
    const tw = t - fillMs / 1000, wave = tw > 0 ? ((tw % 11) / 11) * (maxH + 2400) - 1200 : -1e9;
    for (let i = 0, j = 0; i < N; i++, j += 4) {
      const cv = cover[i];
      if (!cv) { px[j + 3] = 0; continue; }
      const h = hDist[i], k = depth[i] / 22;
      const filled = prog >= 1 ? 1 : 1 - smooth(front - 1100, front + 950, h);
      const crest = prog >= 1 ? 0 : Math.exp(-Math.abs(h - front) / 650) * (1 - smooth(0.85, 1, prog));
      const swell = Math.exp(-Math.abs(h - wave) / 700) * 0.32;
      const x = i % W, y = (i / W) | 0;
      const ca = vnoise(x * 0.11 + t * 0.35, y * 0.11 - t * 0.12) * vnoise(x * 0.07 - t * 0.2, y * 0.09 + t * 0.18);
      const caustic = 0.86 + ca * 0.55 * (1 - k * 0.6);
      const glow = crest + swell;
      for (let c = 0; c < 3; c++) {
        const water = (SH[c] + (DP[c] - SH[c]) * Math.pow(k, 0.8)) * caustic;
        const base = DRY[c] + (water - DRY[c]) * filled;
        px[j + c] = Math.min(255, base + (CR[c] - base) * Math.min(1, glow));
      }
      px[j + 3] = 255 * cv * Math.min(1, 0.05 + 0.85 * filled + glow * 0.7);   // lac « sec » presque invisible avant l'eau
    }
    ctx.putImageData(img, 0, 0);
  };
  raf = env.raf(frame);
  return {
    setHidden(hidden) {
      if (hidden) { env.caf(raf); raf = 0; }
      else if (!raf && !stopped) raf = env.raf(frame);
    },
    dispose() { stopped = true; env.caf(raf); raf = 0; },
  };
}
