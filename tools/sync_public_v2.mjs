/**
 * Copie tous les assets runtime de public/ (en suivant les jonctions NTFS en lecture seule)
 * vers public_v2/ pour obtenir un dossier 100 % autonome sans aucune jonction ni lien symbolique.
 * N'utilise jamais unlink/rm (compatible ACL C:\IA).
 *
 * Exécution :
 *   node tools/sync_public_v2.mjs
 */
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = join(ROOT, 'public');
const DST = join(ROOT, 'public_v2');

function shouldSkip(rel, relDir, name) {
  if (name === 'jeu-voiture.html') return true;
  if (relDir === 'models/sherlock' || relDir.startsWith('models/sherlock/')) return true;
  if (relDir === 'models/bateaux' || relDir.startsWith('models/bateaux/')) return true;
  if ((relDir === 'models/voirie_sanguinet' || relDir.startsWith('models/voirie_sanguinet/')) && /\.png$/i.test(name)) return true;
  if (rel.startsWith('models/') && /\.(?:blend@?|zip|log|tmp)$/i.test(name)) return true;
  if (relDir === 'data' && /^ortho.*\.jpg$/i.test(name)) return true;
  return false;
}

const folderStats = new Map();
let copied = 0;
let skippedUpToDate = 0;

function walk(srcDir, dstDir, relDir = '') {
  mkdirSync(dstDir, { recursive: true });
  for (const ent of readdirSync(srcDir, { withFileTypes: true })) {
    const rel = relDir ? `${relDir}/${ent.name}` : ent.name;
    const s = join(srcDir, ent.name);
    const d = join(dstDir, ent.name);
    if (shouldSkip(rel, relDir, ent.name)) continue;

    const st = statSync(s);
    if (st.isDirectory()) {
      walk(s, d, rel);
      continue;
    }

    const top = rel.includes('/') ? rel.split('/')[0] : '(racine)';
    const cur = folderStats.get(top) || { files: 0, bytes: 0 };
    cur.files++;
    cur.bytes += st.size;
    folderStats.set(top, cur);

    if (existsSync(d)) {
      const dstSt = statSync(d);
      if (dstSt.size === st.size && dstSt.mtimeMs >= st.mtimeMs - 2) {
        skippedUpToDate++;
        continue;
      }
    }
    copyFileSync(s, d);
    copied++;
  }
}

function countLinks(dir) {
  let links = 0;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    const ls = lstatSync(p);
    if (ls.isSymbolicLink()) links++;
    else if (ls.isDirectory()) links += countLinks(p);
  }
  return links;
}

walk(SRC, DST);
const symCount = countLinks(DST);

console.log(`=== public_v2/ autonome (${DST}) ===`);
let totalFiles = 0;
let totalBytes = 0;
for (const [name, st] of [...folderStats.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  totalFiles += st.files;
  totalBytes += st.bytes;
  console.log(`  ${name.padEnd(16)} ${String(st.files).padStart(4)} fichiers | ${(st.bytes / (1024 * 1024)).toFixed(2).padStart(7)} Mo`);
}
console.log(`TOTAL: ${totalFiles} fichiers | ${(totalBytes / (1024 * 1024)).toFixed(2)} Mo | copiés: ${copied} | déjà à jour: ${skippedUpToDate} | liens/jonctions: ${symCount}`);
if (symCount !== 0) {
  console.error('ERREUR: public_v2 contient encore des liens symboliques !');
  process.exit(1);
}
