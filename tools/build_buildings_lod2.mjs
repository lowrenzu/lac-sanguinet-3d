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
const { dedup, prune, weld, simplify, textureCompress, draco } = await importFrom('@gltf-transform/functions');
const { MeshoptSimplifier } = await importFrom('meshoptimizer');
const { default: draco3d } = await importFrom('draco3dgltf');
const { default: sharp } = await importFrom('sharp');

await MeshoptSimplifier.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });

const KEEP_DOUBLE_SIDED_MAT_RE = /leaf|leaves|foliage|veg|plant|grass|sable|asphalt|pavers|gravel|paint|ground|pool|enrobe|marquages|lit|algue|tree|pine|oak|palm|reed|roseau|bache|voile|cloth|fabric|curtain|glass|vitre|net|filet|fence|gate|grillage|sign|panneau|flag|drapeau/i;

function countTriangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      if (idx) tris += idx.getCount() / 3;
      else if (pos) tris += pos.getCount() / 3;
    }
  }
  return Math.round(tris);
}

const JOBS = [
  { src: 'intermarche_sanguinet_lod1.glb', dst: 'intermarche_sanguinet_lod2.glb', ratio: 0.42, error: 0.06, lockBorder: false, cull: true },
  { src: 'le_sherlock_lod1.glb', dst: 'le_sherlock_lod2.glb', ratio: 0.38, error: 0.06, lockBorder: false, cull: true },
  { src: 'musee_du_lac_sanguinet_lod1.glb', dst: 'musee_du_lac_sanguinet_lod2.glb', ratio: 0.40, error: 0.06, lockBorder: false, cull: true },
  { src: 'pharmacie_sanguinet_lod1.glb', dst: 'pharmacie_sanguinet_lod2.glb', ratio: 0.45, error: 0.06, lockBorder: false, cull: true },
  { src: 'credit_agricole_sanguinet_lod1.glb', dst: 'credit_agricole_sanguinet_lod2.glb', ratio: 0.42, error: 0.06, lockBorder: false, cull: true },
  { src: 'poste_secours_caton.glb', dst: 'poste_secours_caton_lod1.glb', ratio: 0.42, error: 0.03, lockBorder: true, cull: false },
  { src: 'poste_secours_caton.glb', dst: 'poste_secours_caton_lod2.glb', ratio: 0.18, error: 0.08, lockBorder: true, cull: false },
];

const MODELS_DIR = path.resolve('public_v2/models');

for (const job of JOBS) {
  const inPath = path.join(MODELS_DIR, job.src);
  const outPath = path.join(MODELS_DIR, job.dst);
  if (!fs.existsSync(inPath)) throw new Error(`Source manquante: ${inPath}`);

  const inBytes = fs.readFileSync(inPath);
  const doc = await io.readBinary(inBytes);
  const trisBefore = countTriangles(doc);

  if (job.cull) {
    for (const mat of doc.getRoot().listMaterials()) {
      if (mat.getAlphaMode() === 'OPAQUE' && mat.getDoubleSided() && !KEEP_DOUBLE_SIDED_MAT_RE.test(mat.getName() || '')) {
        mat.setDoubleSided(false);
      }
    }
  }

  const transforms = [
    dedup(),
    weld({ tolerance: 0.002 }),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: job.ratio,
      error: job.error,
      lockBorder: job.lockBorder,
    }),
    prune(),
  ];

  if (doc.getRoot().listTextures().length > 0) {
    transforms.push(
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: [256, 256],
        quality: 70,
      }),
    );
  }

  transforms.push(
    draco({
      method: 'edgebreaker',
      quantizePosition: 13,
      quantizeNormal: 8,
      quantizeTexcoord: 10,
    }),
  );

  await doc.transform(...transforms);
  const trisAfter = countTriangles(doc);
  const outBytes = await io.writeBinary(doc);
  fs.writeFileSync(outPath, outBytes);

  console.log(`${job.dst} : ${trisBefore} -> ${trisAfter} tris | ${(inBytes.byteLength / 1024).toFixed(1)} -> ${(outBytes.byteLength / 1024).toFixed(1)} KB`);
}
