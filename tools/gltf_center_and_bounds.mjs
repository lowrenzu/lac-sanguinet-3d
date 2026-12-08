/**
 * Outil de centrage sol (X=0, Z=0, Y_min=0) et précalcul des bounding boxes (bounds.json),
 * inspiré des pipelines 3DStreet (gltf-build-and-center.mjs + compute-model-bounds.mjs).
 *
 * Usage :
 *   node tools/gltf_center_and_bounds.mjs                              # calcule bounds.json sur public_v2/props_v2/3dstreet
 *   node tools/gltf_center_and_bounds.mjs --dir public_v2/props_v2/3dstreet --center
 *   node tools/gltf_center_and_bounds.mjs --file public_v2/models/mon_prop.glb --center --dry-run
 *
 * Compatible C:\IA : n'appelle jamais fs.unlink (lecture/écriture mémoire via NodeIO).
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);

function getArg(flag, fallback = null) {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const DO_CENTER = args.includes('--center');
const DO_OPTIMIZE = args.includes('--optimize');
const DRY_RUN = args.includes('--dry-run');
const SIMPLIFY_RATIO = getArg('--simplify') ? Math.min(1, Math.max(0.05, parseFloat(getArg('--simplify')))) : null;
const SIMPLIFY_ERROR = getArg('--error') ? parseFloat(getArg('--error')) : 0.004;
const TARGET_FILE = getArg('--file');
const TARGET_DIR = getArg('--dir', 'public_v2/props_v2/3dstreet');
const OUT_JSON = getArg('--out');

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
    'Introuvable : @gltf-transform/core. Exécutez une fois "npx -y @gltf-transform/cli --version".',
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

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

function countStats(doc) {
  let meshes = 0;
  let primitives = 0;
  let triangles = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    meshes++;
    for (const prim of mesh.listPrimitives()) {
      primitives++;
      const indices = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      if (indices) triangles += Math.floor(indices.getCount() / 3);
      else if (pos) triangles += Math.floor(pos.getCount() / 3);
    }
  }
  const animations = doc.getRoot().listAnimations().map(a => a.getName() || 'anim');
  const extensions = doc.getRoot().listExtensionsUsed().map(e => e.extensionName);
  return { meshes, primitives, triangles, animations, draco: extensions.includes('KHR_draco_mesh_compression') };
}

async function main() {
  const nmRoot = findModuleRoot();
  const { NodeIO, getBounds } = await importFrom(nmRoot, '@gltf-transform/core');
  const { ALL_EXTENSIONS } = await importFrom(nmRoot, '@gltf-transform/extensions');
  const { center, dedup, prune, draco, weld, simplify } = await importFrom(nmRoot, '@gltf-transform/functions');
  const dracoMod = await importFrom(nmRoot, 'draco3dgltf');
  const draco3d = dracoMod.default || dracoMod;

  let meshoptSimplifier = null;
  if (SIMPLIFY_RATIO !== null) {
    try {
      const mopt = await importFrom(nmRoot, 'meshoptimizer');
      meshoptSimplifier = mopt.MeshoptSimplifier;
      await meshoptSimplifier.ready;
    } catch {
      console.warn('[warn] meshoptimizer introuvable dans', nmRoot, '— passe --simplify ignorée.');
    }
  }

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  let files = [];
  let baseDir = path.resolve(ROOT, TARGET_DIR);

  if (TARGET_FILE) {
    const abs = path.resolve(ROOT, TARGET_FILE);
    files = [abs];
    baseDir = path.dirname(abs);
  } else {
    if (!fs.existsSync(baseDir)) {
      throw new Error(`Dossier introuvable : ${baseDir}`);
    }
    files = fs
      .readdirSync(baseDir)
      .filter(f => f.toLowerCase().endsWith('.glb'))
      .sort()
      .map(f => path.join(baseDir, f));
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    sourceDir: path.relative(ROOT, baseDir).replace(/\\/g, '/'),
    models: {},
  };

  const rows = [];

  for (const absPath of files) {
    const name = path.basename(absPath);
    const rawBuf = fs.readFileSync(absPath);
    const doc = await io.readBinary(new Uint8Array(rawBuf));
    const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
    if (!scene) continue;

    const beforeBounds = getBounds(scene);
    let wrote = false;
    let outBytes = rawBuf.length;

    const needsCenter =
      DO_CENTER &&
      (Math.abs(beforeBounds.min[1]) > 0.005 ||
        Math.abs((beforeBounds.min[0] + beforeBounds.max[0]) * 0.5) > 0.05 ||
        Math.abs((beforeBounds.min[2] + beforeBounds.max[2]) * 0.5) > 0.05);

    const wantSimplify = Boolean(SIMPLIFY_RATIO !== null && meshoptSimplifier);
    if (needsCenter || DO_OPTIMIZE || wantSimplify) {
      const transforms = [];
      if (needsCenter) transforms.push(center({ pivot: 'below' }));
      if (wantSimplify) {
        transforms.push(
          weld(),
          simplify({ simplifier: meshoptSimplifier, ratio: SIMPLIFY_RATIO, error: SIMPLIFY_ERROR }),
        );
      }
      if (DO_OPTIMIZE || wantSimplify) {
        transforms.push(dedup(), prune(), draco({ method: 'edgebreaker', quantizePosition: 14 }));
      } else if (needsCenter && countStats(doc).draco) {
        // Préserver la compression Draco lors de la réécriture
        transforms.push(draco({ method: 'edgebreaker', quantizePosition: 14 }));
      }
      await doc.transform(...transforms);
      const outBin = await io.writeBinary(doc);
      outBytes = outBin.byteLength;
      if (!DRY_RUN) {
        fs.writeFileSync(absPath, outBin);
        wrote = true;
      }
    }

    const finalBounds = getBounds(scene);
    const size = [
      round3(finalBounds.max[0] - finalBounds.min[0]),
      round3(finalBounds.max[1] - finalBounds.min[1]),
      round3(finalBounds.max[2] - finalBounds.min[2]),
    ];
    const stats = countStats(doc);

    manifest.models[name] = {
      bytes: outBytes,
      kb: +(outBytes / 1024).toFixed(1),
      min: finalBounds.min.map(round3),
      max: finalBounds.max.map(round3),
      size,
      groundY: round3(finalBounds.min[1]),
      triangles: stats.triangles,
      meshes: stats.meshes,
      animations: stats.animations,
      draco: stats.draco,
    };

    rows.push({
      file: name,
      kb: +(outBytes / 1024).toFixed(1),
      size: `${size[0]}×${size[1]}×${size[2]}m`,
      groundY: round3(finalBounds.min[1]),
      tris: stats.triangles,
      anims: stats.animations.length,
      centered: needsCenter ? (wrote ? 'oui' : 'dry-run') : 'ok',
    });
  }

  const outJsonPath = OUT_JSON ? path.resolve(ROOT, OUT_JSON) : path.join(baseDir, 'bounds.json');
  if (!DRY_RUN) {
    fs.writeFileSync(outJsonPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  }

  console.table(rows);
  console.log(`Manifeste bounds : ${path.relative(ROOT, outJsonPath).replace(/\\/g, '/')} (${files.length} modèles)`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
