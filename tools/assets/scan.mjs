// Scanner d'assets côté Node : lit le projet, écrit tools/assets/rapport.json et régénère assets.html (page autonome).
// CLI : node tools/assets/scan.mjs   (ou npm run assets)
import { readdirSync, statSync, readFileSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan as scanCore } from './scanCore.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));

export const nodeFs = root => ({
  list: async dir => readdirSync(join(root, dir), { withFileTypes: true }).map(e => {
    let d = e.isDirectory();
    if (e.isSymbolicLink()) { try { d = statSync(join(root, dir, e.name)).isDirectory(); } catch { return null; } } // jonctions Windows (public/models → V1)
    return { name: e.name, dir: d };
  }).filter(Boolean),
  stat: async p => { const s = statSync(join(root, p)); return { size: s.size, mtime: s.mtimeMs }; },
  text: async p => readFileSync(join(root, p), 'utf8'),
  bytes: async (p, a, b) => {
    const fd = openSync(join(root, p), 'r');
    try { const buf = Buffer.alloc(Math.max(0, b - a)); const n = readSync(fd, buf, 0, buf.length, a); return new Uint8Array(buf.buffer, buf.byteOffset, n); }
    finally { closeSync(fd); }
  },
});

export const scan = (root = process.cwd()) => scanCore(nodeFs(resolve(root)));

// assets.html = gabarit + cœur du scanner + interface + dernier rapport, le tout dans un seul fichier
export function writePage(root, report) {
  const tpl = readFileSync(join(HERE, 'page.html'), 'utf8');
  const core = readFileSync(join(HERE, 'scanCore.js'), 'utf8').replace(/^export /gm, '');
  const ui = readFileSync(join(HERE, 'ui.js'), 'utf8');
  const data = JSON.stringify(report).replace(/</g, '\\u003c');
  const html = tpl
    .replace('/*__CORE__*/', () => core)
    .replace('/*__UI__*/', () => ui)
    .replace('/*__DATA__*/null', () => data);
  writeFileSync(join(root, 'assets.html'), html);
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const root = resolve(process.argv[2] || process.cwd());
  const r = await scan(root);
  writeFileSync(join(root, 'tools', 'assets', 'rapport.json'), JSON.stringify(r, null, 1));
  writePage(root, r);
  const c = s => r.assets.filter(a => a.statut === s).length;
  console.log(`${r.assets.length} fichiers · utilisés ${c('utilise')} · probables ${c('probable')} · inutilisés ${c('inutilise')} · à supprimer ${c('parasite')} · à importer ${r.manquants.length} · ${r.duree} ms`);
  console.log('→ assets.html et tools/assets/rapport.json mis à jour');
}
