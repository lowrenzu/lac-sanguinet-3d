// Fuses all validated Z=17.0 soundings from tools/zones_manifest.json into
// public/data/depth_u16.bin (10 m), depth_5m_u16.bin (5 m), and zone_depth_u16.bin (3 m).
// Idempotent: backs up original pre-Z17 files in tools/.backup_pre_z17/ on first run
// and always computes from those clean originals.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const dataDir = join(root, 'public/data');
const backupDir = join(root, 'tools/.backup_pre_z17');
mkdirSync(backupDir, { recursive: true });

// 1. Load all validated Z=17 soundings (deduped by file)
const manifest = JSON.parse(readFileSync(join(root, 'tools/zones_manifest.json'), 'utf8'));
const pts = [];
const seen = new Set();
for (const z of manifest.zones) {
  if (z.z17?.status === 'done' && z.z17.soundingsFile && !seen.has(z.z17.soundingsFile)) {
    seen.add(z.z17.soundingsFile);
    const fp = join(root, z.z17.soundingsFile);
    if (existsSync(fp)) {
      const d = JSON.parse(readFileSync(fp, 'utf8'));
      for (const p of d.points) pts.push(p);
    }
  }
}
console.log(`Loaded ${pts.length} validated Z=17 soundings from ${seen.size} file(s).`);
if (pts.length === 0) process.exit(0);

// Bounding box of all Z=17 soundings
let minPx = Infinity, maxPx = -Infinity, minPz = Infinity, maxPz = -Infinity;
for (const p of pts) {
  if (p.x < minPx) minPx = p.x;
  if (p.x > maxPx) maxPx = p.x;
  if (p.z < minPz) minPz = p.z;
  if (p.z > maxPz) maxPz = p.z;
}

const SIGMA = 50.0;
const INV_2S2 = 1 / (2 * SIGMA * SIGMA);
const R2_MAX = (SIGMA * 3.5) ** 2;
const PAD = 180.0;

// Helper: ensure backup exists, then refine a Uint16 depth grid in-place from backup
function refineGrid(binName, metaObj) {
  const srcPath = join(dataDir, binName);
  const bakPath = join(backupDir, binName);
  if (!existsSync(srcPath)) return;
  if (!existsSync(bakPath)) {
    copyFileSync(srcPath, bakPath);
    console.log(`Backed up ${binName} -> tools/.backup_pre_z17/${binName}`);
  }
  const buf = Buffer.from(readFileSync(bakPath));
  const arr = new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength >>> 1);
  const { nx, nz, cell, xmin, zmin, scale } = metaObj;

  const iMin = Math.max(0, Math.floor((minPx - PAD - xmin) / cell));
  const iMax = Math.min(nx - 1, Math.ceil((maxPx + PAD - xmin) / cell));
  const jMin = Math.max(0, Math.floor((minPz - PAD - zmin) / cell));
  const jMax = Math.min(nz - 1, Math.ceil((maxPz + PAD - zmin) / cell));

  let changed = 0, sumAbs = 0, maxAbs = 0;
  for (let j = jMin; j <= jMax; j++) {
    const wz = zmin + j * cell;
    for (let i = iMin; i <= iMax; i++) {
      const k = j * nx + i;
      const curRaw = arr[k];
      if (curRaw === 0) continue; // dry land / outside lake
      const wx = xmin + i * cell;
      let wSum = 0, rSum = 0;
      for (let m = 0; m < pts.length; m++) {
        const p = pts[m];
        const dx = wx - p.x, dz = wz - p.z;
        const r2 = dx * dx + dz * dz;
        if (r2 > R2_MAX) continue;
        const w = Math.exp(-r2 * INV_2S2);
        wSum += w;
        rSum += w * p.diff;
      }
      if (wSum > 1e-4) {
        const deltaM = rSum / (wSum + 0.12);
        const baseM = curRaw / scale;
        const newM = Math.max(0.05, baseM + deltaM);
        const newRaw = Math.min(65535, Math.max(1, Math.round(newM * scale)));
        if (newRaw !== curRaw) {
          arr[k] = newRaw;
          changed++;
          const ad = Math.abs(newM - baseM);
          sumAbs += ad;
          if (ad > maxAbs) maxAbs = ad;
        }
      }
    }
  }
  writeFileSync(srcPath, buf);
  console.log(`Refined ${binName} (${cell} m): ${changed} cells updated (mean |d|=${(sumAbs / Math.max(1, changed)).toFixed(2)} m, max |d|=${maxAbs.toFixed(2)} m)`);
}

const lake10 = JSON.parse(readFileSync(join(dataDir, 'lake.json'), 'utf8'));
const lake5 = JSON.parse(readFileSync(join(dataDir, 'lake_5m.json'), 'utf8'));
const zone3 = JSON.parse(readFileSync(join(dataDir, 'zone.json'), 'utf8'));

refineGrid('depth_u16.bin', lake10);
refineGrid('depth_5m_u16.bin', lake5);
refineGrid('zone_depth_u16.bin', zone3);

// Recompress .bin -> .bin.gz (DBS1 + gzip)
const res = spawnSync('node', ['tools/compress_data.mjs'], { cwd: root, stdio: 'inherit' });
if (res.status !== 0) process.exit(res.status);
