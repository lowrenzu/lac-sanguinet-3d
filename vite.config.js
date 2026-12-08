import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import assetsDashboard from './tools/assets/vitePlugin.mjs'; // inventaire des assets en direct (assets.html, dev seulement)
import loaderShell from './tools/loaderShellPlugin.mjs'; // écran de chargement unique, écrit dans le HTML des vues du lac

const require = createRequire(import.meta.url);
const threeSourceEntry = require.resolve('three/src/Three.js');
const threeWebgpuEntry = require.resolve('three/src/Three.WebGPU.js');
const threeTslEntry = require.resolve('three/src/Three.TSL.js');

// Extrait la liste des 56 modèles .glb utilisés sans charger Three.js côté Node
const decorSrc = readFileSync(resolve(import.meta.dirname, 'src/decorAssets.js'), 'utf8');
const usedMatch = decorSrc.match(/USED_DECOR_MODELS\s*=\s*\[([\s\S]*?)\]/);
const USED_GLB = new Set((usedMatch ? [...usedMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1]) : []).map(n => `${n}.glb`));
// Monuments texturés (src/landmarks.js) & voitures du jeu : chargés à part des décors instanciés
for (const n of [
  'eglise_saint_sauveur', 'eglise_saint_sauveur_lod1', 'eglise_saint_sauveur_lod2',
  'poste_secours_caton', 'poste_secours_caton_lod1', 'poste_secours_caton_lod2',
  'mairie_sanguinet', 'mairie_sanguinet_lod1', 'mairie_sanguinet_lod2',
  'rue_grands_lacs', 'rue_grands_lacs_lod1', 'rue_grands_lacs_lod2', 'le_sherlock', 'le_sherlock_lod1', 'le_sherlock_lod2',
  'rue_cafe_eglise', 'rue_cafe_eglise_lod1', 'rue_cafe_eglise_lod2',
  'rond_point_mairie', 'rond_point_mairie_lod1', 'rond_point_mairie_lod2',
  'rue_mairie_intermarche', 'rue_mairie_intermarche_lod1', 'rue_mairie_intermarche_lod2',
  'rue_eglise_lac', 'rue_eglise_lac_lod1', 'rue_eglise_lac_lod2',
  'intermarche_sanguinet', 'intermarche_sanguinet_lod1', 'intermarche_sanguinet_lod2',
  'port_beaurivage_port', 'port_beaurivage_port_lod1', 'port_beaurivage_port_lod2',
  'port_beaurivage_veg', 'port_beaurivage_veg_lod1', 'port_beaurivage_veg_lod2',
  'quartier_bourg_est', 'quartier_bourg_est_lod1', 'quartier_bourg_est_lod2',
  'quartier_bourg_nord', 'quartier_bourg_nord_lod1', 'quartier_bourg_nord_lod2',
  'quartier_bourg_ouest', 'quartier_bourg_ouest_lod1', 'quartier_bourg_ouest_lod2',
  'quartier_pavillon_lac', 'quartier_pavillon_lac_lod1', 'quartier_pavillon_lac_lod2',
  'quartier_caton_sud', 'quartier_caton_sud_lod1', 'quartier_caton_sud_lod2',
  'quartier_nord_est', 'quartier_nord_est_lod1', 'quartier_nord_est_lod2',
  'quartier_nord_ouest', 'quartier_nord_ouest_lod1', 'quartier_nord_ouest_lod2',
  'quartier_estey_ouest', 'quartier_estey_ouest_lod1', 'quartier_estey_ouest_lod2',
  'pharmacie_sanguinet', 'pharmacie_sanguinet_lod1', 'pharmacie_sanguinet_lod2',
  'credit_agricole_sanguinet', 'credit_agricole_sanguinet_lod1', 'credit_agricole_sanguinet_lod2',
  'musee_du_lac_sanguinet', 'musee_du_lac_sanguinet_lod1', 'musee_du_lac_sanguinet_lod2',
  'pin_maritime_a_lod0', 'pin_maritime_b_lod0', 'pin_maritime_c_lod0', 'chene_lod0',
  'explorer_car', 'explorer_roadster', 'explorer_van', 'explorer_boat',
  'car_ferrari_testarossa', 'car_ferrari_308', 'car_aston_vanquish',
  'car_mercedes_w202', 'car_golf_r32', 'car_golf_cart', 'car_sanguinet_cabrio',
  'abribus_mairie_sanguinet', 'ajonc_bruyere', 'fougere_aigle', 'roseaux',
  'lobelie_dortmann_fleurie', 'souche', 'tronc_couche', 'ganivelle_module',
  'ponton_flottant_module_lod0', 'ponton_peche', 'parasol_ouvert_bleu', 'transat',
  'pirogue_galloromaine_pin_arrondie_lod0', 'table_pique_nique',
]) USED_GLB.add(`${n}.glb`);
// Inclure aussi les modèles de la Bibliothèque 3D (public_v2/data/sanguinet_library_manifest.json)
const libManifestPath = resolve(import.meta.dirname, 'public_v2/data/sanguinet_library_manifest.json');
if (existsSync(libManifestPath)) {
  try {
    const libManifest = JSON.parse(readFileSync(libManifestPath, 'utf8'));
    for (const it of libManifest.items || []) {
      const urls = [it.url, ...Object.values(it.lods || {}).map(l => l?.url)];
      for (const u of urls) {
        if (typeof u === 'string' && /^\/models\/[^/]+\.glb$/i.test(u)) {
          USED_GLB.add(u.slice('/models/'.length));
        }
      }
    }
  } catch {}
}

// Copie public/ vers outDir en omettant les sources JPG intermédiaires (ortho*.jpg = 44,9 Mo inutilisés,
// seules les .webp sont lues) et les 65 modèles .glb non référencés (~0,93 Mo), sans jamais appeler unlink (C:\IA).
function copyFilteredPublic() {
  let outDir = 'dist';
  let publicRoot = '';
  return {
    name: 'copy-filtered-public',
    configResolved(cfg) {
      outDir = resolve(cfg.root, cfg.build.outDir);
      publicRoot = resolve(cfg.root, 'public_v2');
    },
    closeBundle() {
      if (!existsSync(publicRoot)) return;
      const walk = (srcDir, dstDir, relDir = '') => {
        mkdirSync(dstDir, { recursive: true });
        for (const ent of readdirSync(srcDir, { withFileTypes: true })) {
          const rel = relDir ? `${relDir}/${ent.name}` : ent.name;
          const s = join(srcDir, ent.name);
          const d = join(dstDir, ent.name);
          if (ent.isDirectory() || (ent.isSymbolicLink() && statSync(s).isDirectory())) {
            walk(s, d, rel);
            continue;
          }
          if (ent.name === 'jeu-voiture.html') continue;
          if (ent.name === '_ui_audit.js') continue;
          if (ent.name.endsWith('.tmp') || ent.name.startsWith('.')) continue;
          if (relDir === 'models/sherlock' || relDir.startsWith('models/sherlock/')) continue;
          if (relDir === 'models/bateaux' || relDir.startsWith('models/bateaux/')) continue;
          if ((relDir === 'models/voirie_sanguinet' || relDir.startsWith('models/voirie_sanguinet/')) && /\.png$/i.test(ent.name)) continue;
          if (rel.startsWith('models/') && /\.(?:blend@?|zip|log|tmp)$/i.test(ent.name)) continue;
          if (relDir === 'textures/rue' && /\.jpg$/i.test(ent.name)) continue;
          if (relDir === 'textures/rue' && /^roof_(?:color|normal|rough)\.(?:webp|ktx2)$/i.test(ent.name)) continue;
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

// Réécrit les URL statiques ../libs/draco/* et ../libs/basis/* dans DRACOLoader.js et KTX2Loader.js
// vers /draco/* et /basis/* pour éviter d'émettre ~1,9 Mo de doublons dans dist/assets/
function stripDracoAssetsPlugin() {
  return {
    name: 'strip-three-draco-and-basis-assets',
    transform: {
      filter: { id: /(?:DRACO|KTX2)Loader\.js$/ },
      handler(code, id) {
        const norm = id.replace(/\\/g, '/');
        if (norm.endsWith('three/examples/jsm/loaders/DRACOLoader.js')) {
          return code.replace(
            /new URL\(\s*['"]\.\.\/libs\/draco\/(?:gltf\/)?([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)\.toString\(\)/g,
            (_, file) => JSON.stringify(`/draco/${file}`),
          );
        }
        if (norm.endsWith('three/examples/jsm/loaders/KTX2Loader.js')) {
          return code.replace(
            /new URL\(\s*['"]\.\.\/libs\/basis\/([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)\.toString\(\)/g,
            (_, file) => JSON.stringify(`/basis/${file}`),
          );
        }
        return null;
      },
    },
  };
}

export default ({ command }) => ({
  // En développement, Vite sert le dossier autonome public_v2/ ; au build, copyFilteredPublic le copie dans dist/.
  publicDir: command === 'build' ? false : 'public_v2',
  plugins: [
    loaderShell(),
    assetsDashboard(),
    { ...copyFilteredPublic(), apply: 'build' },
    { ...stripDracoAssetsPlugin(), apply: 'build' },
  ],
  resolve: {
    alias: [
      {
        find: /^three$/,
        replacement: threeSourceEntry,
      },
      {
        find: /^three\/webgpu$/,
        replacement: threeWebgpuEntry,
      },
      {
        find: /^three\/tsl$/,
        replacement: threeTslEntry,
      },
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
    emptyOutDir: true,
    chunkSizeWarningLimit: 720,
    rolldownOptions: {
      external: [/^\/images\//],
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        carte: resolve(import.meta.dirname, 'carte.html'),
        strates: resolve(import.meta.dirname, 'strates.html'),
        bibliotheque: resolve(import.meta.dirname, 'bibliotheque.html'),
        visite: resolve(import.meta.dirname, 'visite.html'),
        metiers: resolve(import.meta.dirname, 'metiers.html'),
        studio: resolve(import.meta.dirname, 'studio.html'),
        arcade: resolve(import.meta.dirname, 'arcade.html'),
        // Maquettes retirées pour l'instant (06/12/2026, voir src/maquettesConfig.js) — fichiers conservés :
        // gourgue: resolve(import.meta.dirname, 'gourgue.html'),
        // caton: resolve(import.meta.dirname, 'caton.html'),
        // ports: resolve(import.meta.dirname, 'ports.html'),
        // sanguinet: resolve(import.meta.dirname, 'sanguinet.html'),
        intro_lab: resolve(import.meta.dirname, 'intro_lab.html'),
        splat_lab: resolve(import.meta.dirname, 'splat_lab.html'),
        jeu: resolve(import.meta.dirname, 'jeu.html'),
        musee: resolve(import.meta.dirname, 'musee.html'),
        guide: resolve(import.meta.dirname, 'guide.html'),
        balade: resolve(import.meta.dirname, 'balade.html'),
        conduire: resolve(import.meta.dirname, 'conduire.html'),
        apercu_sanguinet: resolve(import.meta.dirname, 'apercu_sanguinet.html'),
        assets: resolve(import.meta.dirname, 'assets.html'),
        donnees: resolve(import.meta.dirname, 'donnees.html'),
      },
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'three-loaders', test: /node_modules[\\/]three[\\/]examples[\\/]jsm[\\/](loaders|utils)[\\/]/i, priority: 35 },
            { name: 'three-post', test: /node_modules[\\/]three[\\/]examples[\\/]jsm[\\/](postprocessing|shaders)[\\/]/i, priority: 35 },
            { name: 'three-exporters', test: /node_modules[\\/]three[\\/]examples[\\/]jsm[\\/]exporters[\\/]/i, priority: 35 },
            { name: 'three-transform', test: /node_modules[\\/]three[\\/]examples[\\/]jsm[\\/]controls[\\/]TransformControls/i, priority: 35 },
            { name: 'three-xr', test: /node_modules[\\/]three[\\/]examples[\\/]jsm[\\/](webxr|libs[\\/]motion-controllers)/i, priority: 35 },
            { name: 'three-meshopt', test: /meshopt_decoder/i, priority: 36 },
            {
              name: 'three-webgpu',
              test: /node_modules[\\/]three[\\/](src[\\/](nodes|renderers[\\/](webgpu|common|webgl-fallback)|materials[\\/]nodes)[\\/]|examples[\\/]jsm[\\/](tsl[\\/]|objects[\\/]SkyMesh\.js|csm[\\/]CSMShadowNode\.js))/i,
              priority: 37,
            },
            { name: 'three-addons', test: /node_modules[\\/]three[\\/]examples[\\/]/i, priority: 30 },
            { name: 'three-leaf', test: /node_modules[\\/]three[\\/]src[\\/](animation|audio|helpers|loaders[\\/](?!TextureLoader|ImageLoader|FileLoader|Loader\.js|LoadingManager|Cache))/i, priority: 25 },
            { name: 'three-math', test: /node_modules[\\/]three[\\/]src[\\/](math[\\/]|constants\.js|utils\.js)/i, priority: 22 },
            { name: 'three', test: /node_modules[\\/]three[\\/]src[\\/](?!Three)/i, priority: 10 },
          ],
        },
      },
    },
  },
});
