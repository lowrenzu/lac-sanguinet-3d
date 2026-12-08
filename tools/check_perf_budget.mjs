// Garde-fou de budgets de performance (npm run perf:check) :
// vérifie après chaque build que les bundles JS+CSS initiaux, modèles GLB actifs et images hero WebP
// restent sous leurs seuils mesurés (protège contre toute régression de poids ou d'import statique).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = resolve(ROOT, process.argv[2] || 'dist');

const BUDGETS = {
  // Budgets JS+CSS initiaux gzippés (inclut Three.js r187 ~158 KB gz + addons ~31 KB gz)
  pagesGzKB: {
    'index.html': 60,
    'carte.html': 380,
    'jeu.html': 390,
    // sanguinet.html (maquette) retirée du build le 06/12/2026 → remplacée par la visite réaliste
    'visite.html': 380,
    'musee.html': 250,
  },
  maxHeroWebpKB: 200,
  maxActiveGlbKB: 2048,
};

let failed = false;
const ok = msg => console.log(`  ✓ ${msg}`);
const fail = msg => { console.error(`  ✗ ${msg}`); failed = true; };

console.log('=== 1. Budgets JS+CSS initiaux (gzip) ===');
for (const [page, maxKB] of Object.entries(BUDGETS.pagesGzKB)) {
  const htmlPath = join(DIST, page);
  if (!existsSync(htmlPath)) { fail(`${page} absent dans dist/ (lancez npm run build)`); continue; }
  const html = readFileSync(htmlPath, 'utf8');
  const refs = [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1]))];
  let rawBytes = 0, gzBytes = 0;
  for (const r of refs) {
    const fp = join(DIST, r);
    if (!existsSync(fp)) { fail(`${page} : ressource absente ${r}`); continue; }
    const buf = readFileSync(fp);
    rawBytes += buf.length;
    gzBytes += gzipSync(buf, { level: 6 }).length;
  }
  const rawKB = (rawBytes / 1024).toFixed(1);
  const gzKB = gzBytes / 1024;
  const line = `${page.padEnd(16)} ${rawKB.padStart(7)} KB brut | ${gzKB.toFixed(1).padStart(6)} KB gz (budget <= ${maxKB} KB)`;
  if (gzKB <= maxKB) ok(line);
  else fail(line);
}

console.log('\n=== 2. Images hero WebP (<= 200 KB) ===');
const imgDir = join(DIST, 'images');
if (existsSync(imgDir)) {
  for (const fn of readdirSync(imgDir).sort()) {
    if (!fn.endsWith('.webp')) continue;
    const kb = statSync(join(imgDir, fn)).size / 1024;
    const line = `${fn.padEnd(32)} ${kb.toFixed(1).padStart(6)} KB (budget <= ${BUDGETS.maxHeroWebpKB} KB)`;
    if (kb <= BUDGETS.maxHeroWebpKB) ok(line);
    else fail(line);
  }
}

console.log('\n=== 3. Modèles GLB actifs (<= 2 048 KB) ===');
const heavy = [];
for (const rel of ['models', 'props_v2']) {
  const dir = join(DIST, rel);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.glb')) continue;
    heavy.push({ f: `${rel}/${f}`, kb: statSync(join(dir, f)).size / 1024 });
  }
}
if (heavy.length > 0) {
  heavy.sort((a, b) => b.kb - a.kb);
  const over = heavy.filter(x => x.kb > BUDGETS.maxActiveGlbKB);
  if (over.length === 0) {
    const top = heavy[0];
    ok(`${heavy.length} GLB actifs vérifiés — plus gros : ${basename(top.f)} (${top.kb.toFixed(1)} KB <= ${BUDGETS.maxActiveGlbKB} KB)`);
  } else {
    for (const x of over) fail(`${x.f} : ${x.kb.toFixed(1)} KB dépasse ${BUDGETS.maxActiveGlbKB} KB`);
  }
}

console.log('\n=== 4. Qualité GPU des GLB (zéro transmission 2-passes) ===');
const transOffenders = [];
for (const item of heavy) {
  try {
    const buf = readFileSync(join(DIST, item.f));
    if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) continue;
    const jlen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
    const hasTrans = (gltf.extensionsUsed || []).includes('KHR_materials_transmission')
      || (gltf.materials || []).some(m => m?.extensions?.KHR_materials_transmission);
    if (hasTrans) transOffenders.push(item.f);
  } catch {}
}
if (transOffenders.length === 0) {
  ok(`${heavy.length} GLB actifs vérifiés — 0 matériau KHR_materials_transmission (aucune 2e passe opaque)`);
} else {
  for (const f of transOffenders) fail(`${f} embarque KHR_materials_transmission (déclenche une 2e passe complète de la scène !)`);
}

if (failed) {
  console.error('\nBudget de performance dépassé !');
  process.exit(1);
}
console.log('\nTous les budgets de performance sont respectés.');
