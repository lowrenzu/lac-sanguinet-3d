import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function findModuleRoot() {
  const candidates = [
    path.join(process.cwd(), 'node_modules'),
    path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx'),
  ];
  for (const base of candidates) {
    if (!base || !fs.existsSync(base)) continue;
    if (fs.existsSync(path.join(base, '@gltf-transform', 'core'))) return base;
    for (const sub of fs.readdirSync(base)) {
      const nm = path.join(base, sub, 'node_modules');
      if (fs.existsSync(path.join(nm, '@gltf-transform', 'core'))) return nm;
    }
  }
  throw new Error('Impossible de trouver @gltf-transform/core dans node_modules ou npm-cache/_npx');
}

const MOD_ROOT = findModuleRoot();
const importFrom = (pkg) => {
  const pkgDir = path.join(MOD_ROOT, ...pkg.split('/'));
  const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  const entry = pkgJson.exports?.['.']?.import
    || pkgJson.exports?.['.']?.default
    || pkgJson.module
    || pkgJson.main
    || 'index.js';
  const resolved = typeof entry === 'string' ? entry : (entry.import || entry.default);
  return import(pathToFileURL(path.join(pkgDir, resolved)).href);
};

const { NodeIO } = await importFrom('@gltf-transform/core');
const { ALL_EXTENSIONS } = await importFrom('@gltf-transform/extensions');
const { dedup, prune, textureCompress, draco } = await importFrom('@gltf-transform/functions');
const { default: draco3d } = await importFrom('draco3dgltf');
const { default: sharp } = await importFrom('sharp');

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });

const BACKUP_ROOT = path.resolve('backups_optim_2026-12-07');

function writeWithBackup(relPath, outBytes) {
  const absPath = path.resolve(relPath);
  const backupPath = path.join(BACKUP_ROOT, relPath);
  if (!fs.existsSync(backupPath)) {
    fs.mkdirSync(path.dirname(backupPath), { recursive: true });
    fs.copyFileSync(absPath, backupPath);
  }
  fs.writeFileSync(absPath, outBytes);
}

const KEEP_DOUBLE_SIDED_MAT_RE = /leaf|leaves|foliage|veg|plant|grass|sable|asphalt|pavers|gravel|paint|ground|pool|enrobe|marquages|lit|algue|tree|pine|oak|palm|reed|roseau|bache|voile|cloth|fabric|curtain|glass|vitre|net|filet|fence|gate|grillage|sign|panneau|flag|drapeau/i;

function applyTargetedBackfaceCulling(doc) {
  let changed = 0;
  for (const mat of doc.getRoot().listMaterials()) {
    if (mat.getAlphaMode() === 'OPAQUE' && mat.getDoubleSided() && !KEEP_DOUBLE_SIDED_MAT_RE.test(mat.getName() || '')) {
      mat.setDoubleSided(false);
      changed++;
    }
  }
  return changed;
}

// 1. 20 GLB non compressés à compresser en Draco
const DRACO_TARGETS = [
  'public_v2/models/drapeau_baignade_orange.glb',
  'public_v2/models/drapeau_baignade_rouge.glb',
  'public_v2/models/filet_volley_lod1.glb',
  'public_v2/models/jetee_beton_etroite_module.glb',
  'public_v2/models/lampadaire.glb',
  'public_v2/models/lobelie_dortmann.glb',
  'public_v2/models/pavillon_octogonal_caton.glb',
  'public_v2/models/pirogue_galloromaine_pin_arrondie_lod1.glb',
  'public_v2/models/pirogue_n10_courte_pin_lod1.glb',
  'public_v2/models/pirogue_n1_medievale_chene_lod1.glb',
  'public_v2/models/pirogue_n20_bronze_chene_lod1.glb',
  'public_v2/models/pirogue_n22_bronze_chene_lod1.glb',
  'public_v2/models/pirogue_n23_pin_chevilles_lod1.glb',
  'public_v2/models/pirogue_n24_longue_pin_lod1.glb',
  'public_v2/models/pirogue_n5_fer_pin_lod1.glb',
  'public_v2/models/pirogue_n7_pin_lod1.glb',
  'public_v2/models/pirogue_n9_bronze_chene_lod1.glb',
  'public_v2/models/sanguinet/aire_jeux_balancoire.glb',
  'public_v2/models/sanguinet/ratelier_outils_gemmeur.glb',
  'public_v2/models/sanguinet/skatepark_funbox.glb',
];

console.log('=== 1. Compression Draco des 20 derniers GLB non compressés ===');
for (const rel of DRACO_TARGETS) {
  const inBytes = fs.readFileSync(rel);
  const doc = await io.readBinary(inBytes);
  const nonTri = [];
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      if (p.getMode() !== 4) nonTri.push(p.getMode());
    }
  }
  if (nonTri.length) {
    console.warn(`SKIP DRACO (non-TRIANGLES mode=${nonTri.join(',')}): ${rel}`);
    continue;
  }
  await doc.transform(
    draco({
      method: 'edgebreaker',
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
    }),
  );
  const outBytes = await io.writeBinary(doc);
  writeWithBackup(rel, outBytes);
  console.log(`Draco: ${rel} (${(inBytes.byteLength / 1024).toFixed(1)} -> ${(outBytes.byteLength / 1024).toFixed(1)} KB)`);
}

// 2. Réduction des textures WebP surdimensionnées des 8 _lod1.glb du bourg à 256x256
const BOURG_LOD1_TARGETS = [
  'public_v2/models/rond_point_mairie_lod1.glb',
  'public_v2/models/rue_mairie_intermarche_lod1.glb',
  'public_v2/models/rue_cafe_eglise_lod1.glb',
  'public_v2/models/rue_eglise_lac_lod1.glb',
  'public_v2/models/le_sherlock_lod1.glb',
  'public_v2/models/musee_du_lac_sanguinet_lod1.glb',
  'public_v2/models/pharmacie_sanguinet_lod1.glb',
  'public_v2/models/credit_agricole_sanguinet_lod1.glb',
];
const BOURG_LOD1_SET = new Set(BOURG_LOD1_TARGETS);

const CULL_EXTRA_IN_LOD1 = new Set([
  'public_v2/models/le_sherlock_lod1.glb',
  'public_v2/models/musee_du_lac_sanguinet_lod1.glb',
  'public_v2/models/pharmacie_sanguinet_lod1.glb',
  'public_v2/models/credit_agricole_sanguinet_lod1.glb',
]);

console.log('\n=== 2. Allègement WebP 256x256 des 8 _lod1.glb du bourg ===');
for (const rel of BOURG_LOD1_TARGETS) {
  const inBytes = fs.readFileSync(rel);
  const doc = await io.readBinary(inBytes);
  let dsChanged = 0;
  if (CULL_EXTRA_IN_LOD1.has(rel)) {
    dsChanged = applyTargetedBackfaceCulling(doc);
  }
  await doc.transform(
    dedup(),
    prune(),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [256, 256],
      quality: 75,
    }),
    draco({ method: 'edgebreaker' }),
  );
  const outBytes = await io.writeBinary(doc);
  writeWithBackup(rel, outBytes);
  console.log(`LOD1 WebP256: ${rel} (${(inBytes.byteLength / 1024).toFixed(1)} -> ${(outBytes.byteLength / 1024).toFixed(1)} KB | dsChanged=${dsChanged})`);
}

// 3. Optimisation de public_v2/props_v2/ponton_bois_lac_hq.glb
console.log('\n=== 3. Optimisation ponton_bois_lac_hq.glb ===');
{
  const rel = 'public_v2/props_v2/ponton_bois_lac_hq.glb';
  const inBytes = fs.readFileSync(rel);
  const doc = await io.readBinary(inBytes);
  for (const ext of doc.getRoot().listExtensionsUsed()) {
    if (ext.extensionName === 'KHR_materials_transmission' || ext.extensionName === 'KHR_materials_ior') {
      ext.dispose();
    }
  }
  for (const mat of doc.getRoot().listMaterials()) {
    mat.setDoubleSided(false);
    mat.setAlphaMode('OPAQUE');
  }
  await doc.transform(
    dedup(),
    prune(),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [1024, 1024],
      quality: 78,
    }),
    draco({ method: 'edgebreaker' }),
  );
  const outBytes = await io.writeBinary(doc);
  writeWithBackup(rel, outBytes);
  console.log(`Ponton HQ: ${rel} (${(inBytes.byteLength / 1024).toFixed(1)} -> ${(outBytes.byteLength / 1024).toFixed(1)} KB)`);
}

// 4. Activation ciblée du backface culling matériel (doubleSided: false)
const QUARTIERS = [
  'quartier_bourg_est',
  'quartier_bourg_nord',
  'quartier_bourg_ouest',
  'quartier_pavillon_lac',
  'quartier_caton_sud',
  'quartier_nord_est',
  'quartier_nord_ouest',
  'quartier_estey_ouest',
];

const CULL_TARGETS = [
  ...QUARTIERS.flatMap(q => [
    `public_v2/models/${q}.glb`,
    `public_v2/models/${q}_lod1.glb`,
    `public_v2/models/${q}_lod2.glb`,
  ]),
  'public_v2/models/intermarche_sanguinet.glb',
  'public_v2/models/intermarche_sanguinet_lod1.glb',
  'public_v2/models/le_sherlock.glb',
  'public_v2/models/musee_du_lac_sanguinet.glb',
  'public_v2/models/pharmacie_sanguinet.glb',
  'public_v2/models/credit_agricole_sanguinet.glb',
  'public_v2/props_v2/table_pique_nique_hq.glb',
  'public_v2/props_v2/lampadaire_parc_hq.glb',
  'public_v2/props_v2/enrochement_berge_lac_hq.glb',
  'public_v2/props_v2/banc_bois_parc_hq.glb',
];

console.log('\n=== 4. Backface culling ciblé (doubleSided: false sur opaques fermés) ===');
let totalCullFiles = 0;
let totalCullMats = 0;
for (const rel of CULL_TARGETS) {
  if (BOURG_LOD1_SET.has(rel)) continue;
  const inBytes = fs.readFileSync(rel);
  const doc = await io.readBinary(inBytes);
  const hadDraco = doc.getRoot().listExtensionsUsed().some(e => e.extensionName === 'KHR_draco_mesh_compression');
  const changed = applyTargetedBackfaceCulling(doc);
  if (changed === 0) {
    console.log(`Unchanged (0 mat): ${rel}`);
    continue;
  }
  if (hadDraco) {
    await doc.transform(draco({ method: 'edgebreaker' }));
  }
  const outBytes = await io.writeBinary(doc);
  writeWithBackup(rel, outBytes);
  totalCullFiles++;
  totalCullMats += changed;
  console.log(`Culled ${changed} mat(s): ${rel} (${(inBytes.byteLength / 1024).toFixed(1)} -> ${(outBytes.byteLength / 1024).toFixed(1)} KB)`);
}
console.log(`\nRésumé culling: ${totalCullFiles} fichiers mis à jour, ${totalCullMats} matériaux passés en doubleSided=false.`);
