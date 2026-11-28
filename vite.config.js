import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Extrait la liste des 56 modèles .glb utilisés sans charger Three.js côté Node
const decorSrc = readFileSync(resolve(import.meta.dirname, 'src/decorAssets.js'), 'utf8');
const usedMatch = decorSrc.match(/USED_DECOR_MODELS\s*=\s*\[([\s\S]*?)\]/);
const USED_GLB = new Set((usedMatch ? [...usedMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1]) : []).map(n => `${n}.glb`));
// Monuments texturés (src/landmarks.js) & voitures du jeu : chargés à part des décors instanciés
for (const n of [
  'eglise_saint_sauveur', 'eglise_saint_sauveur_lod1', 'eglise_saint_sauveur_lod2',
  'poste_secours_caton', 'mairie_sanguinet', 'mairie_sanguinet_lod1', 'mairie_sanguinet_lod2',
  'rue_grands_lacs', 'rue_grands_lacs_lod1', 'rue_grands_lacs_lod2', 'le_sherlock',
  'pharmacie_sanguinet', 'credit_agricole_sanguinet',
  'explorer_car', 'explorer_roadster', 'explorer_van',
  'car_ferrari_testarossa', 'car_ferrari_308', 'car_aston_vanquish',
  'car_mercedes_w202', 'car_golf_r32', 'car_golf_cart', 'car_sanguinet_cabrio',
]) USED_GLB.add(`${n}.glb`);

// Copie public/ vers outDir en omettant les sources JPG intermédiaires (ortho*.jpg = 44,9 Mo inutilisés,
// seules les .webp sont lues) et les 65 modèles .glb non référencés (~0,93 Mo), sans jamais appeler unlink (C:\IA).
function copyFilteredPublic() {
  let outDir = 'dist';
  let publicRoot = '';
  return {
    name: 'copy-filtered-public',
    configResolved(cfg) {
      outDir = resolve(cfg.root, cfg.build.outDir);
      publicRoot = resolve(cfg.root, 'public');
    },
    closeBundle() {
      if (!existsSync(publicRoot)) return;
      const walk = (srcDir, dstDir, relDir = '') => {
        mkdirSync(dstDir, { recursive: true });
        for (const ent of readdirSync(srcDir, { withFileTypes: true })) {
          const rel = relDir ? `${relDir}/${ent.name}` : ent.name;
          const s = join(srcDir, ent.name);
          const d = join(dstDir, ent.name);
          if (ent.isDirectory()) {
            walk(s, d, rel);
            continue;
          }
          if (ent.name === 'jeu-voiture.html') continue;
          if (relDir === 'models/sherlock' || relDir.startsWith('models/sherlock/')) continue;
          if (relDir === 'models/bateaux' || relDir.startsWith('models/bateaux/')) continue;
          if ((relDir === 'models/voirie_sanguinet' || relDir.startsWith('models/voirie_sanguinet/')) && /\.png$/i.test(ent.name)) continue;
          if (rel.startsWith('models/') && /\.(?:blend@?|zip|log|tmp)$/i.test(ent.name)) continue;
          if (relDir === 'data' && /^ortho.*\.jpg$/i.test(ent.name)) continue;
          if (relDir === 'data' && ent.name.endsWith('.bin') && existsSync(`${s}.gz`)) continue;
          if (relDir === 'models' && ent.name.endsWith('.glb') && USED_GLB.size && !USED_GLB.has(ent.name)) continue;
          copyFileSync(s, d);
        }
      };
      walk(publicRoot, outDir);
    },
  };
}

export default ({ command }) => ({
  // En développement, Vite doit servir public/ (données, modèles) ; au build, c'est copyFilteredPublic qui copie.
  publicDir: command === 'build' ? false : 'public',
  plugins: [{ ...copyFilteredPublic(), apply: 'build' }],
  resolve: {
    alias: [
      {
        find: 'ez-tree-core',
        replacement: resolve(import.meta.dirname, 'node_modules/@dgreenheck/ez-tree/src/lib/tree.js'),
      },
      {
        find: /^\.\/textures$/,
        replacement: resolve(import.meta.dirname, 'src/ezTreeTextures.js'),
      },
    ],
  },
  optimizeDeps: {
    noDiscovery: true,
    include: [],
  },
  build: {
    // Les droits du dossier C:\IA autorisent l'écriture mais pas la suppression :
    // on écrase les fichiers de dist/ au lieu de le vider (évite l'erreur EPERM).
    emptyOutDir: false,
    chunkSizeWarningLimit: 720,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        gourgue: resolve(import.meta.dirname, 'gourgue.html'),
        caton: resolve(import.meta.dirname, 'caton.html'),
        ports: resolve(import.meta.dirname, 'ports.html'),
        sanguinet: resolve(import.meta.dirname, 'sanguinet.html'),
        intro_lab: resolve(import.meta.dirname, 'intro_lab.html'),
        jeu: resolve(import.meta.dirname, 'jeu.html'),
        musee: resolve(import.meta.dirname, 'musee.html'),
        guide: resolve(import.meta.dirname, 'guide.html'),
        balade: resolve(import.meta.dirname, 'balade.html'),
        conduire: resolve(import.meta.dirname, 'conduire.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples') || id.includes('node_modules\\three\\examples')) return 'three-addons';
          if (id.includes('node_modules/three') || id.includes('node_modules\\three')) return 'three';
        },
      },
    },
  },
});
