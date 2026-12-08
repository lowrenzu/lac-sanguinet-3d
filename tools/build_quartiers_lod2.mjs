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

const TARGETS = [
  'port_beaurivage_port',
  'port_beaurivage_veg',
  'quartier_bourg_est',
  'quartier_bourg_nord',
  'quartier_bourg_ouest',
  'quartier_pavillon_lac',
  'quartier_caton_sud',
  'quartier_nord_est',
  'quartier_nord_ouest',
  'quartier_estey_ouest',
];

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

const MODELS_DIR = path.resolve('public_v2/models');

for (const stem of TARGETS) {
  const inPath = path.join(MODELS_DIR, `${stem}_lod1.glb`);
  const outPath = path.join(MODELS_DIR, `${stem}_lod2.glb`);
  if (!fs.existsSync(inPath)) {
    throw new Error(`Fichier source manquant: ${inPath}`);
  }

  const inBytes = fs.readFileSync(inPath);
  const doc = await io.readBinary(inBytes);
  const trisBefore = countTriangles(doc);

  // IMPORTANT : ne jamais appeler flatten() ni join() ici afin de préserver
  // les noms de nœuds (grass, sable, asphalt, chimney) et EXT_mesh_gpu_instancing.
  const isVeg = stem.endsWith('_veg');
  await doc.transform(
    dedup(),
    weld({ tolerance: 0.002 }),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: isVeg ? 0.45 : 0.35,
      error: isVeg ? 0.08 : 0.06,
      lockBorder: false,
    }),
    prune(),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [256, 256],
      quality: 72,
    }),
    draco({
      method: 'edgebreaker',
      quantizePosition: 13,
      quantizeNormal: 8,
      quantizeTexcoord: 10,
    }),
  );

  const trisAfter = countTriangles(doc);
  const outBytes = await io.writeBinary(doc);
  fs.writeFileSync(outPath, outBytes);

  const kbIn = (inBytes.byteLength / 1024).toFixed(1);
  const kbOut = (outBytes.byteLength / 1024).toFixed(1);
  console.log(`${stem}_lod2.glb : ${trisBefore} -> ${trisAfter} tris | ${kbIn} KB -> ${kbOut} KB`);
}
