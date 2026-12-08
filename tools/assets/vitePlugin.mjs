// Plugin Vite (développement) : à chaque changement dans public/, src/, une page HTML ou la liste « à créer »,
// rescanne le projet et réécrit assets.html (page autonome) + tools/assets/rapport.json.
// Sert aussi le rapport sur /__assets/rapport.json pour que assets.html ouvert via le serveur se rafraîchisse seul.
import { relative, join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { scan, writePage } from './scan.mjs';

export default function assetsDashboard() {
  let root = process.cwd();
  let cache = null;
  let timer = null;
  let running = null;
  return {
    name: 'assets-dashboard',
    apply: 'serve',
    // assets.html est réécrit à chaque scan : le watcher l'ignore, sinon Vite rechargerait la page (et ses filtres) à chaque fois
    config: () => ({ server: { watch: { ignored: ['**/assets.html', '**/tools/assets/rapport.json'] } } }),
    configResolved(cfg) { root = cfg.root; },
    configureServer(server) {
      const run = async () => {
        try {
          cache = await scan(root);
          writeFileSync(join(root, 'tools', 'assets', 'rapport.json'), JSON.stringify(cache, null, 1));
          writePage(root, cache);
        } catch (e) { cache = { erreur: String(e?.stack || e), genere: new Date().toISOString(), assets: [] }; }
        return cache;
      };
      const runOnce = () => (running ??= run().finally(() => { running = null; }));
      server.middlewares.use('/__assets/rapport.json', async (req, res) => {
        const r = req.url?.includes('force=1') || !cache ? await runOnce() : cache;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(r));
      });
      const onChange = file => {
        const rel = relative(root, file).split('\\').join('/');
        if (rel === 'assets.html' || rel === 'tools/assets/rapport.json') return; // nos propres sorties
        if (!/^(public|public_v2|src)\//.test(rel) && !/^[^/]+\.html$/.test(rel) && rel !== 'tools/assets/a_creer.json') return;
        clearTimeout(timer);
        timer = setTimeout(() => runOnce(), 600);
      };
      server.watcher.add(join(root, 'tools/assets/a_creer.json'));
      server.watcher.on('add', onChange).on('change', onChange).on('unlink', onChange);
      runOnce();
    },
  };
}
