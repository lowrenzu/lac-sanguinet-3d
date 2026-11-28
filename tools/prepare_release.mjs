import { existsSync, lstatSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'site_release');
if (existsSync(output)) {
  const info = lstatSync(output);
  if (!info.isDirectory() || info.isSymbolicLink()) {
    throw new Error('Le dossier site_release doit être un répertoire local.');
  }
  const archive = resolve(root, 'dist_release_' + Date.now());
  renameSync(output, archive);
}
