// Gzip des grilles binaires (avec pré-encodage sans perte DBS1 : delta 16 bits + séparation octets forts/faibles)
// et des jeux JSON volumineux (public/data/* -> *.gz).
// Lancé automatiquement avant `npm run dev` et `npm run build` ; ne refait que les fichiers modifiés.
// L'app télécharge les .gz et les décompresse dans le navigateur (DecompressionStream + decodeDbs1IfNeeded).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIR = 'public_v2/data';
const GZ_JSON = new Set([
  'buildings.json', 'sanguinet_forest_trees.json', 'roads_cycleways.json',
  'marine.json', 'sanguinet_ports_trees.json', 'beaurivage_trees.json',
  'caton_trees.json', 'sanguinet_parks.json', 'sanguinet_plots.json',
  'admin_borders.json', 'lake.json', 'zone.json',
]);

// Pré-encodage sans perte pour grilles 16 bits (*_u16.bin / *_i16.bin) : réduit les .bin.gz de 19,3 Mo à 4,9 Mo.
const encodeDbs1 = raw => {
  const n = raw.length >>> 1;
  const out = Buffer.allocUnsafe(4 + raw.length);
  out.write('DBS1', 0, 'ascii');
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const v = raw[i * 2] | (raw[i * 2 + 1] << 8);
    const d = (v - prev) & 0xffff;
    prev = v;
    out[4 + i] = d >>> 8;
    out[4 + n + i] = d & 0xff;
  }
  return out;
};

const selfMtime = fs.statSync(new URL(import.meta.url)).mtimeMs;
let done = 0;
for (const f of fs.readdirSync(DIR)) {
  const isBin16 = /_(?:u16|i16)\.bin$/i.test(f);
  if (!f.endsWith('.bin') && !GZ_JSON.has(f)) continue;
  const src = path.join(DIR, f), dst = `${src}.gz`;
  const s = fs.statSync(src);
  const needMtime = isBin16 ? Math.max(s.mtimeMs, selfMtime) : s.mtimeMs;
  if (fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= needMtime) continue;
  const raw = fs.readFileSync(src);
  const payload = isBin16 ? encodeDbs1(raw) : raw;
  fs.writeFileSync(dst, zlib.gzipSync(payload, { level: 9 }));
  done++;
  console.log(`gzip ${f}${isBin16 ? ' [DBS1]' : ''}: ${(s.size / 1e6).toFixed(2)} Mo -> ${(fs.statSync(dst).size / 1e6).toFixed(2)} Mo`);
}
console.log(done ? `compress_data: ${done} fichier(s) mis à jour` : 'compress_data: déjà à jour');
