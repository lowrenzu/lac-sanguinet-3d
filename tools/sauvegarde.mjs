// Sauvegarde versionnée du projet (équivalent d'un « commit »).
//
//   npm run sauvegarde -- "ce que j'ai changé"
//
// Pourquoi un dépôt hors du dossier : le dossier .git d'origine est resté incomplet et Windows interdit de le
// supprimer sans droits administrateur. L'historique est donc dans C:\Users\<toi>\lac-sanguinet.git.
// Pour revenir à un état précédent : lister avec  npm run historique , puis demander de restaurer le numéro voulu.
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const env = { ...process.env, GIT_DIR: join(homedir(), 'lac-sanguinet.git'), GIT_WORK_TREE: root };
const git = (...args) => spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });

const mode = process.argv[2] === '--historique' ? 'log' : 'save';
if (mode === 'log') {
  const r = git('log', '--oneline', '--date=format:%d/%m %H:%M', '--format=%h  %ad  %s', '-20');
  console.log(r.stdout || r.stderr);
  process.exit(0);
}

const msg = process.argv.slice(2).join(' ').trim() || `Sauvegarde du ${new Date().toLocaleString('fr-FR')}`;
git('add', '-A');
const status = git('status', '--porcelain');
if (!status.stdout.trim()) { console.log('Rien à sauvegarder : aucun fichier modifié.'); process.exit(0); }
const c = git('commit', '-q', '-m', msg);
if (c.status !== 0) { console.error(c.stderr || c.stdout); process.exit(1); }
const h = git('rev-parse', '--short', 'HEAD');
console.log(`Sauvegarde ${h.stdout.trim()} : ${msg} (${status.stdout.trim().split('\n').length} fichiers)`);
