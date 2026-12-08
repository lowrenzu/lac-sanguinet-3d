#!/usr/bin/env node
/**
 * Empaquette les 92 petits décors de USED_DECOR_MODELS (src/decorAssets.js)
 * en un seul pack GLB compressé Draco : public_v2/props_v2/sanguinet_decor_pack.glb
 * (92 requêtes HTTP -> 1 requête HTTP, normales garanties, multi-meshes fusionnés).
 *
 * Usage : node tools/build_decor_pack.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB_DIR = path.join(ROOT, 'public_v2');
const OUT_PATH = path.join(PUB_DIR, 'props_v2', 'sanguinet_decor_pack.glb');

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
  throw new Error('Introuvable : @gltf-transform/* dans node_modules ou _npx');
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

function readDecorList() {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'decorAssets.js'), 'utf8');
  const m = src.match(/USED_DECOR_MODELS\s*=\s*\[([\s\S]*?)\]/);
  if (!m) return [];
  return [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map(x => x[1]);
}

function cloneTypedArray(arr) {
  return new arr.constructor(arr);
}

async function main() {
  const nmRoot = findModuleRoot();
  const { Document, NodeIO } = await importFrom(nmRoot, '@gltf-transform/core');
  const { ALL_EXTENSIONS } = await importFrom(nmRoot, '@gltf-transform/extensions');
  const { flatten, join, normals, weld, prune, draco } = await importFrom(nmRoot, '@gltf-transform/functions');
  const dracoMod = await importFrom(nmRoot, 'draco3dgltf');
  const draco3d = dracoMod.default || dracoMod;

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const names = readDecorList();
  const outDoc = new Document();
  const outBuf = outDoc.createBuffer();
  const outScene = outDoc.createScene('Scene');
  outDoc.getRoot().setDefaultScene(outScene);

  let packedCount = 0;
  let sourceBytes = 0;

  for (const name of names) {
    const srcPath = path.join(PUB_DIR, 'models', `${name}.glb`);
    if (!fs.existsSync(srcPath)) {
      console.warn(`[pack-decor] absent : ${name}.glb`);
      continue;
    }
    const raw = fs.readFileSync(srcPath);
    sourceBytes += raw.length;
    const srcDoc = await io.readBinary(new Uint8Array(raw));

    await srcDoc.transform(flatten(), normals({ overwrite: false }));

    // Détache matériaux/attributs non géométriques et normalise COLOR_0 pour permettre join() propre
    let anyColor = false;
    for (const mesh of srcDoc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        if (prim.getAttribute('COLOR_0')) anyColor = true;
      }
    }
    for (const mesh of srcDoc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        prim.setMaterial(null);
        for (const sem of prim.listSemantics()) {
          if (sem !== 'POSITION' && sem !== 'NORMAL' && sem !== 'COLOR_0') {
            prim.setAttribute(sem, null);
          }
        }
        if (anyColor && !prim.getAttribute('COLOR_0')) {
          const pos = prim.getAttribute('POSITION');
          if (pos) {
            const count = pos.getCount();
            const arr = new Float32Array(count * 3).fill(1);
            const acc = srcDoc.createAccessor().setType('VEC3').setArray(arr).setBuffer(srcDoc.getRoot().listBuffers()[0]);
            prim.setAttribute('COLOR_0', acc);
          }
        }
      }
    }

    await srcDoc.transform(join({ keepNamed: false }), prune());

    const node = outDoc.createNode(name);
    const outMesh = outDoc.createMesh(name);
    for (const srcMesh of srcDoc.getRoot().listMeshes()) {
      for (const srcPrim of srcMesh.listPrimitives()) {
        const dstPrim = outDoc.createPrimitive();
        dstPrim.setMode(srcPrim.getMode());
        for (const sem of ['POSITION', 'NORMAL', 'COLOR_0']) {
          const srcAcc = srcPrim.getAttribute(sem);
          if (!srcAcc) continue;
          const arr = srcAcc.getArray();
          if (!arr) continue;
          const dstAcc = outDoc.createAccessor()
            .setType(srcAcc.getType())
            .setNormalized(srcAcc.getNormalized())
            .setArray(cloneTypedArray(arr))
            .setBuffer(outBuf);
          dstPrim.setAttribute(sem, dstAcc);
        }
        const srcIdx = srcPrim.getIndices();
        if (srcIdx?.getArray()) {
          const dstIdx = outDoc.createAccessor()
            .setType('SCALAR')
            .setArray(cloneTypedArray(srcIdx.getArray()))
            .setBuffer(outBuf);
          dstPrim.setIndices(dstIdx);
        }
        outMesh.addPrimitive(dstPrim);
      }
    }
    if (outMesh.listPrimitives().length > 0) {
      node.setMesh(outMesh);
      outScene.addChild(node);
      packedCount++;
    }
  }

  await outDoc.transform(
    weld(),
    prune(),
    draco({ method: 'edgebreaker', quantizePosition: 14 }),
  );

  const outBin = await io.writeBinary(outDoc);
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, Buffer.from(outBin));

  console.log(
    `[pack-decor] ${packedCount}/${names.length} décors empaquetés -> ${path.relative(ROOT, OUT_PATH)} : ` +
    `${(sourceBytes / 1024).toFixed(1)} KB (92 GLB) -> ${(outBin.byteLength / 1024).toFixed(1)} KB (1 GLB)`
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
