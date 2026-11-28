/**
 * Pipeline d'optimisation glTF/GLB reproductible (threejs-asset-pipeline / @gltf-transform).
 *
 * Exécution :
 *   node tools/optimize_glb.mjs            # applique les optimisations
 *   node tools/optimize_glb.mjs --dry-run  # simule et affiche les gains sans écrire
 *
 * N'utilise jamais fs.unlink (compatible C:\IA sans droit de suppression) :
 * toutes les transformations se font en mémoire via NodeIO.readBinary / writeBinary.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const DRY_RUN = process.argv.includes('--dry-run');
const ROOT = path.resolve(import.meta.dirname, '..');

function findModuleRoot() {
  const local = path.join(ROOT, 'node_modules');
  if (fs.existsSync(path.join(local, '@gltf-transform', 'core'))) return local;

  const npxBases = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'npm-cache', '_npx'),
    process.env.HOME && path.join(process.env.HOME, '.npm', '_npx'),
  ].filter(Boolean);

  for (const base of npxBases) {
    if (!fs.existsSync(base)) continue;
    for (const dir of fs.readdirSync(base)) {
      const nm = path.join(base, dir, 'node_modules');
      if (
        fs.existsSync(path.join(nm, '@gltf-transform', 'core')) &&
        fs.existsSync(path.join(nm, '@gltf-transform', 'functions')) &&
        fs.existsSync(path.join(nm, 'draco3dgltf'))
      ) {
        return nm;
      }
    }
  }
  throw new Error(
    'Introuvable : @gltf-transform/core. Exécutez une fois "npx -y @gltf-transform/cli --version" ou installez @gltf-transform/core, @gltf-transform/extensions, @gltf-transform/functions, draco3dgltf et sharp.',
  );
}

async function importFrom(nmRoot, pkg) {
  const pkgJsonPath = path.join(nmRoot, ...pkg.split('/'), 'package.json');
  const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
  const entry =
    (typeof pkgJson.exports === 'string' && pkgJson.exports) ||
    pkgJson.exports?.['.']?.import ||
    pkgJson.exports?.['.']?.default ||
    pkgJson.module ||
    pkgJson.main ||
    'index.js';
  const resolved = path.join(path.dirname(pkgJsonPath), typeof entry === 'string' ? entry : entry.default);
  return import(pathToFileURL(resolved).href);
}

/**
 * Répare les anomalies structurelles dans le bloc JSON d'un GLB avant lecture NodeIO :
 *  1. Clamp metallicFactor / roughnessFactor dans [0, 1] (ex. explorer_van.glb mat 14 = 8).
 *  2. Supprime les entrées `textures[]` sans `source` ni `EXT_texture_webp.source`
 *     et retire leurs références cassées dans les matériaux (ex. explorer_car.glb).
 */
function repairGlbBuffer(rawBuf) {
  const magic = rawBuf.readUInt32LE(0);
  if (magic !== 0x46546c67) return { buf: rawBuf, notes: [] }; // pas un GLB

  const jsonLen = rawBuf.readUInt32LE(12);
  const jsonType = rawBuf.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a) return { buf: rawBuf, notes: [] };

  const gltf = JSON.parse(rawBuf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binChunkOffset = 20 + jsonLen;
  const binChunk = rawBuf.subarray(binChunkOffset);
  const notes = [];

  // 1. Clamp roughnessFactor / metallicFactor
  for (const [idx, mat] of (gltf.materials || []).entries()) {
    const pbr = mat.pbrMetallicRoughness;
    if (!pbr) continue;
    for (const key of ['roughnessFactor', 'metallicFactor']) {
      if (typeof pbr[key] === 'number' && (pbr[key] < 0 || pbr[key] > 1)) {
        const prev = pbr[key];
        pbr[key] = Math.min(1, Math.max(0, prev));
        notes.push(`mat[${idx}].${key}: ${prev} -> ${pbr[key]}`);
      }
    }
  }

  // 2. Nettoyer les textures sans source d'image
  if (Array.isArray(gltf.textures) && gltf.textures.length > 0) {
    const badSet = new Set();
    gltf.textures.forEach((t, i) => {
      if (t.source == null && t.extensions?.EXT_texture_webp?.source == null) badSet.add(i);
    });
    if (badSet.size > 0) {
      const indexMap = new Map();
      const keptTextures = [];
      gltf.textures.forEach((t, i) => {
        if (!badSet.has(i)) {
          indexMap.set(i, keptTextures.length);
          keptTextures.push(t);
        }
      });
      const remapTexRefs = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        for (const key of Object.keys(obj)) {
          const val = obj[key];
          if (val && typeof val === 'object' && !Array.isArray(val) && /Texture$/.test(key) && typeof val.index === 'number') {
            if (badSet.has(val.index)) {
              delete obj[key];
            } else {
              val.index = indexMap.get(val.index);
            }
          } else if (val && typeof val === 'object') {
            remapTexRefs(val);
          }
        }
      };
      for (const mat of gltf.materials || []) remapTexRefs(mat);
      gltf.textures = keptTextures;
      notes.push(`supprimé ${badSet.size} textures sans source`);
    }
  }

  if (notes.length === 0) return { buf: rawBuf, notes };

  // Reconstruire le GLB avec padding 4 octets
  let jsonBytes = Buffer.from(JSON.stringify(gltf), 'utf8');
  const pad = (4 - (jsonBytes.length % 4)) % 4;
  if (pad) jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(pad, 0x20)]);

  const totalLen = 12 + 8 + jsonBytes.length + binChunk.length;
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);
  header.writeUInt32LE(jsonBytes.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);

  return { buf: Buffer.concat([header, jsonBytes, binChunk]), notes };
}

function readDecorList() {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'decorAssets.js'), 'utf8');
  const m = src.match(/USED_DECOR_MODELS\s*=\s*\[([\s\S]*?)\]/);
  if (!m) return [];
  return [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map(x => `public/models/${x[1]}.glb`);
}

function countPrims(doc) {
  let meshes = 0;
  let prims = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    meshes++;
    prims += mesh.listPrimitives().length;
  }
  return { meshes, prims };
}

async function main() {
  const nmRoot = findModuleRoot();
  const { NodeIO } = await importFrom(nmRoot, '@gltf-transform/core');
  const { ALL_EXTENSIONS } = await importFrom(nmRoot, '@gltf-transform/extensions');
  const { dedup, flatten, join, prune, weld, draco, textureCompress } = await importFrom(nmRoot, '@gltf-transform/functions');
  const dracoMod = await importFrom(nmRoot, 'draco3dgltf');
  const draco3d = dracoMod.default || dracoMod;
  const sharpMod = await importFrom(nmRoot, 'sharp');
  const sharp = sharpMod.default || sharpMod;

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const jobs = [
    // Groupe A : architecture & voirie HD (fusion de primitives + cap WebP 512px + Draco)
    { file: 'public/models/pharmacie_sanguinet.glb', mode: 'join-webp512-draco' },
    { file: 'public/models/credit_agricole_sanguinet.glb', mode: 'join-webp512-draco' },
    { file: 'public/models/voirie_sanguinet/jardiniere_conique_grise.glb', mode: 'join-draco' },
    { file: 'public/models/voirie_sanguinet/jardiniere_conique_creme.glb', mode: 'join-draco' },
    { file: 'public/models/voirie_sanguinet/panneau_direction_d652.glb', mode: 'join-draco' },
    // Groupe B : rochers HD (cap WebP 512px -> ÷4 VRAM + Draco)
    { file: 'public/models/rocks/rock_boulder_049.glb', mode: 'webp512-draco' },
    { file: 'public/models/rocks/rock_boulder_054.glb', mode: 'webp512-draco' },
    { file: 'public/models/rocks/rock_beach_010.glb', mode: 'webp512-draco' },
    // Groupe C : véhicules avec erreurs glTF / textures orphelines
    { file: 'public/models/explorer_van.glb', mode: 'repair-draco' },
    { file: 'public/models/explorer_car.glb', mode: 'repair-draco' },
    // Groupe D : 103 décors USED_DECOR_MODELS (Draco uniquement si gain net)
    ...readDecorList().map(file => ({ file, mode: 'decor-draco' })),
  ];

  let totalBefore = 0;
  let totalAfter = 0;
  let updatedCount = 0;
  let skippedDecor = 0;
  const report = [];

  for (const job of jobs) {
    const absPath = path.join(ROOT, job.file);
    if (!fs.existsSync(absPath)) {
      console.warn(`[skip] introuvable : ${job.file}`);
      continue;
    }
    const rawBuf = fs.readFileSync(absPath);
    const beforeBytes = rawBuf.length;
    totalBefore += beforeBytes;

    const { buf: repairedBuf, notes } = repairGlbBuffer(rawBuf);
    const doc = await io.readBinary(new Uint8Array(repairedBuf));
    const beforeStats = countPrims(doc);

    const transforms = [dedup()];
    if (job.mode === 'join-webp512-draco' || job.mode === 'join-draco') {
      transforms.push(flatten(), join({ keepNamed: false }));
    }
    transforms.push(weld(), prune());
    if (job.mode === 'join-webp512-draco' || job.mode === 'webp512-draco') {
      transforms.push(
        textureCompress({
          encoder: sharp,
          targetFormat: 'webp',
          resize: [512, 512],
          quality: 82,
        }),
      );
    }
    transforms.push(draco({ method: 'edgebreaker', quantizePosition: 14 }));

    await doc.transform(...transforms);
    const afterStats = countPrims(doc);
    const outBin = await io.writeBinary(doc);
    const afterBytes = outBin.byteLength;

    // Pour les petits décors, n'écraser que si Draco réduit réellement la taille et conserve les meshes
    const mustWrite =
      notes.length > 0 ||
      job.mode !== 'decor-draco' ||
      (afterStats.meshes > 0 && afterBytes < beforeBytes);

    if (!mustWrite) {
      totalAfter += beforeBytes;
      skippedDecor++;
      continue;
    }

    totalAfter += afterBytes;
    updatedCount++;
    if (!DRY_RUN) {
      fs.writeFileSync(absPath, outBin);
    }

    if (job.mode !== 'decor-draco') {
      report.push({
        file: job.file.replace('public/models/', ''),
        beforeKB: +(beforeBytes / 1024).toFixed(1),
        afterKB: +(afterBytes / 1024).toFixed(1),
        delta: `${(((afterBytes - beforeBytes) / beforeBytes) * 100).toFixed(0)}%`,
        meshes: `${beforeStats.meshes}->${afterStats.meshes}`,
        prims: `${beforeStats.prims}->${afterStats.prims}`,
        notes: notes.join('; '),
      });
    }
  }

  console.log(`\n=== RÉSUMÉ (${DRY_RUN ? 'DRY-RUN' : 'APPLIQUÉ'}) ===`);
  console.table(report);
  console.log(
    `Fichiers traités: ${jobs.length} | Mis à jour: ${updatedCount} | Décors déjà optimaux ignorés: ${skippedDecor}`,
  );
  console.log(
    `Taille totale avant: ${(totalBefore / 1024 / 1024).toFixed(2)} Mo -> après: ${(totalAfter / 1024 / 1024).toFixed(2)} Mo (économie: ${((totalBefore - totalAfter) / 1024 / 1024).toFixed(2)} Mo, -${(((totalBefore - totalAfter) / totalBefore) * 100).toFixed(1)}%)`,
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
