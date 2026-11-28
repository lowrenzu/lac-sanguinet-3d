// Generates a Z=17.0 wet capture plan for any tile in tools/zones_manifest.json
// Usage: node tools/plan_tile_z17.mjs tile_c2
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const tileId = process.argv[2];
if (!tileId) {
  console.error('Usage: node tools/plan_tile_z17.mjs <tile_id>');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(join(root, 'tools/zones_manifest.json'), 'utf8'));
const zone = manifest.zones.find(z => z.id === tileId || z.short.toLowerCase() === tileId.toLowerCase());
if (!zone) {
  console.error(`Tile not found: ${tileId}`);
  process.exit(1);
}

const lake = JSON.parse(readFileSync(join(root, 'public/data/lake.json'), 'utf8'));
const sdf = new Int16Array(readFileSync(join(root, 'public/data/sdf_i16.bin')).buffer);
const { nx, nz, cell, xmin, zmin, lat0, lon0 } = lake;
const R = 6378137.0;
const cosLat = Math.cos(lat0 * Math.PI / 180);
const toLatLon = (x, z) => [
  lat0 - (z / R) * 180 / Math.PI,
  lon0 + (x / (R * cosLat)) * 180 / Math.PI,
];

const b = zone.bounds;
const dx = 620;
const dz = 480;
const plan = [];
let idx = 1;

for (let z = b.zmin + dz * 0.5; z <= b.zmax - dz * 0.25; z += dz) {
  for (let x = b.xmin + dx * 0.5; x <= b.xmax - dx * 0.25; x += dx) {
    let wet = 0, tot = 0;
    for (let zz = z - dz / 2; zz <= z + dz / 2; zz += 40) {
      for (let xx = x - dx / 2; xx <= x + dx / 2; xx += 40) {
        const i = Math.round((xx - xmin) / cell);
        const j = Math.round((zz - zmin) / cell);
        if (i >= 0 && j >= 0 && i < nx && j < nz) {
          tot++;
          if (sdf[j * nx + i] > 0) wet++;
        }
      }
    }
    const wf = tot ? wet / tot : 0;
    if (wf >= 0.15) {
      const [lat, lon] = toLatLon(x, z);
      plan.push({
        id: `${zone.short.toLowerCase()}_${String(idx++).padStart(2, '0')}`,
        lat: +lat.toFixed(5),
        lon: +lon.toFixed(5),
        x: Math.round(x),
        z: Math.round(z),
        wf: +wf.toFixed(2),
        zoom: 17.0,
      });
    }
  }
}

mkdirSync(join(root, 'tools/zones'), { recursive: true });
const outPath = join(root, `tools/zones/${zone.id}_plan.json`);
writeFileSync(outPath, JSON.stringify(plan, null, 2));
console.log(`${zone.id} (${zone.short}): ${plan.length} wet Z=17 tiles -> ${outPath}`);
for (const p of plan) console.log(`  ${p.id}: ${p.lat}, ${p.lon} (wf=${p.wf})`);
