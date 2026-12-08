#!/usr/bin/env node
/**
 * Assainissement GLB, correction PBR, réduction de draw calls, cap WebP 1024px et LOD1.
 * Sauvegarde chaque original modifié dans backups_optim_2026-12-07/ avant écriture.
 * Aucun appel à fs.unlink (100 % en mémoire via @gltf-transform/core).
 *
 * Usage : node tools/upgrade_assets_audit.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB_DIR = path.join(ROOT, 'public_v2');
const BACKUP_DIR = path.join(ROOT, 'backups_optim_2026-12-07');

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

function backupOnce(relFromPub) {
  const src = path.join(PUB_DIR, relFromPub);
  const dst = path.join(BACKUP_DIR, relFromPub);
  if (!fs.existsSync(src) || fs.existsSync(dst)) return;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function writeWithBackup(relFromPub, outBin) {
  backupOnce(relFromPub);
  const dst = path.join(PUB_DIR, relFromPub);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, Buffer.from(outBin));
}

function countStats(doc) {
  let meshes = 0, prims = 0, tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    meshes++;
    for (const prim of mesh.listPrimitives()) {
      prims++;
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      if (idx) tris += Math.floor(idx.getCount() / 3);
      else if (pos) tris += Math.floor(pos.getCount() / 3);
    }
  }
  return { meshes, prims, tris };
}

function fixVehiclePbr(doc, relPath) {
  let fixed = 0;
  const isRoadster = relPath.includes('car_mercedes_ss_roadster');
  const isGolfCart = relPath.includes('car_golf_cart');
  for (const mat of doc.getRoot().listMaterials()) {
    if (mat.getMetallicRoughnessTexture()) continue;
    const name = (mat.getName() || '').toLowerCase();
    const metal = mat.getMetallicFactor();
    const rough = mat.getRoughnessFactor();

    if (metal > 0.2 && /(plastic|leather|fabric|wood|rubber|tire|tyre|seat|carpet|cloth|curtain|paint)/.test(name)) {
      mat.setMetallicFactor(0.0);
      fixed++;
    }
    if (isRoadster) {
      if (/chrom/.test(name)) {
        mat.setMetallicFactor(0.95);
        mat.setRoughnessFactor(0.14);
        fixed++;
      } else if (/steel/.test(name)) {
        mat.setMetallicFactor(0.88);
        mat.setRoughnessFactor(0.30);
        fixed++;
      } else if (/copper/.test(name)) {
        mat.setMetallicFactor(0.92);
        mat.setRoughnessFactor(0.24);
        fixed++;
      } else if (/paint/.test(name)) {
        mat.setMetallicFactor(0.12);
        mat.setRoughnessFactor(Math.min(rough, 0.22));
        fixed++;
      }
    }
    if (isGolfCart && /silverplast/.test(name)) {
      mat.setMetallicFactor(0.65);
      mat.setRoughnessFactor(0.32);
      fixed++;
    }
  }
  return fixed;
}

function stripUnusedTexcoords(doc, keepMaxIdx = 1) {
  let maxUsed = 0;
  for (const mat of doc.getRoot().listMaterials()) {
    for (const info of [
      mat.getBaseColorTextureInfo(),
      mat.getMetallicRoughnessTextureInfo(),
      mat.getNormalTextureInfo(),
      mat.getOcclusionTextureInfo(),
      mat.getEmissiveTextureInfo(),
    ]) {
      if (info) maxUsed = Math.max(maxUsed, info.getTexCoord());
    }
  }
  const limit = Math.max(maxUsed, keepMaxIdx);
  let removed = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const sem of prim.listSemantics()) {
        const m = sem.match(/^TEXCOORD_(\d+)$/);
        if (m && Number(m[1]) > limit) {
          prim.setAttribute(sem, null);
          removed++;
        }
      }
    }
  }
  return removed;
}

function maxImageDimension(doc) {
  let peak = 0;
  for (const tex of doc.getRoot().listTextures()) {
    const sz = tex.getSize();
    if (sz) peak = Math.max(peak, sz[0] || 0, sz[1] || 0);
  }
  return peak;
}

async function main() {
  const nmRoot = findModuleRoot();
  const { NodeIO } = await importFrom(nmRoot, '@gltf-transform/core');
  const { ALL_EXTENSIONS } = await importFrom(nmRoot, '@gltf-transform/extensions');
  const { dedup, flatten, join, prune, weld, simplify, draco, textureCompress } = await importFrom(nmRoot, '@gltf-transform/functions');
  const dracoMod = await importFrom(nmRoot, 'draco3dgltf');
  const draco3d = dracoMod.default || dracoMod;
  const sharpMod = await importFrom(nmRoot, 'sharp');
  const sharp = sharpMod.default || sharpMod;

  let MeshoptSimplifier = null;
  try {
    const mo = await importFrom(nmRoot, 'meshoptimizer');
    MeshoptSimplifier = mo.MeshoptSimplifier;
    await MeshoptSimplifier.ready;
  } catch (e) {
    console.warn('[warn] MeshoptSimplifier indisponible, décimation ignorée :', e.message);
  }

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const report = [];
  const logRow = (rel, beforeKB, afterKB, beforeS, afterS, note = '') => {
    report.push({
      file: rel,
      beforeKB: +beforeKB.toFixed(1),
      afterKB: +afterKB.toFixed(1),
      prims: `${beforeS.prims}->${afterS.prims}`,
      tris: `${beforeS.tris}->${afterS.tris}`,
      note,
    });
  };

  // 1. Véhicules : PBR + UV cleanup + join + WebP 1024 + Draco
  const vehicleJobs = [
    { rel: 'models/car_vw_crafter_van.glb', joinMeshes: true, maxTex: 1024, makeLod1: 'models/car_vw_crafter_van_lod1.glb' },
    { rel: 'models/car_vw_golf_r_variant.glb', joinMeshes: true, maxTex: 1024, makeLod1: 'models/car_vw_golf_r_variant_lod1.glb' },
    { rel: 'models/car_mercedes_ss_roadster.glb', joinMeshes: true, maxTex: 1024, makeLod1: 'models/car_mercedes_ss_roadster_lod1.glb' },
    { rel: 'models/car_golf_cart.glb', joinMeshes: false, maxTex: 1024 },
    { rel: 'models/car_golf_cart_lod1.glb', joinMeshes: false, maxTex: 512 },
  ];

  for (const job of vehicleJobs) {
    const abs = path.join(PUB_DIR, job.rel);
    if (!fs.existsSync(abs)) continue;
    const raw = fs.readFileSync(abs);
    const doc = await io.readBinary(new Uint8Array(raw));
    const beforeS = countStats(doc);

    const pbrFixes = fixVehiclePbr(doc, job.rel);
    const uvStripped = job.rel.includes('car_vw_crafter_van') ? stripUnusedTexcoords(doc, 1) : 0;

    const ops = [dedup()];
    if (job.joinMeshes) ops.push(flatten(), join({ keepNamed: false }));
    ops.push(weld(), prune());
    if (maxImageDimension(doc) > job.maxTex) {
      ops.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [job.maxTex, job.maxTex], quality: 84 }));
    }
    ops.push(draco({ method: 'edgebreaker', quantizePosition: 14 }));

    await doc.transform(...ops);
    const afterS = countStats(doc);
    const outBin = await io.writeBinary(doc);
    writeWithBackup(job.rel, outBin);
    logRow(job.rel, raw.length / 1024, outBin.byteLength / 1024, beforeS, afterS, `pbr:${pbrFixes} uv-:${uvStripped}`);

    if (job.makeLod1 && MeshoptSimplifier) {
      const lodDoc = await io.readBinary(new Uint8Array(outBin));
      const lodOps = [
        weld(),
        simplify({ simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.01 }),
        prune(),
      ];
      if (lodDoc.getRoot().listTextures().length > 0) {
        lodOps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 78 }));
      }
      lodOps.push(draco({ method: 'edgebreaker', quantizePosition: 14 }));
      await lodDoc.transform(...lodOps);
      const lodS = countStats(lodDoc);
      const lodBin = await io.writeBinary(lodDoc);
      writeWithBackup(job.makeLod1, lodBin);
      logRow(job.makeLod1, outBin.byteLength / 1024, lodBin.byteLength / 1024, afterS, lodS, 'new LOD1');
    }
  }

  // 2. Nettoyage sûr de rue_grands_lacs{,_lod1,_lod2}.glb (retrait des 9 pièces démolies sans join/flatten)
  const DEMOLISHED_RE = /^(?:b3903|mtb|b3730|b3731|b3732|b3733|b3743|b3744|b6407)_/;
  for (const rel of ['models/rue_grands_lacs.glb', 'models/rue_grands_lacs_lod1.glb', 'models/rue_grands_lacs_lod2.glb']) {
    const abs = path.join(PUB_DIR, rel);
    if (!fs.existsSync(abs)) continue;
    const raw = fs.readFileSync(abs);
    const doc = await io.readBinary(new Uint8Array(raw));
    const beforeS = countStats(doc);
    let dropped = 0;
    for (const node of doc.getRoot().listNodes()) {
      if (DEMOLISHED_RE.test(node.getName() || '')) {
        node.dispose();
        dropped++;
      }
    }
    for (const mesh of doc.getRoot().listMeshes()) {
      if (DEMOLISHED_RE.test(mesh.getName() || '')) {
        mesh.dispose();
      }
    }
    await doc.transform(prune(), weld(), draco({ method: 'edgebreaker', quantizePosition: 14 }));
    const afterS = countStats(doc);
    const outBin = await io.writeBinary(doc);
    writeWithBackup(rel, outBin);
    logRow(rel, raw.length / 1024, outBin.byteLength / 1024, beforeS, afterS, `dropped:${dropped}`);
  }

  // 3. Compression Draco de skatepark_quarter.glb
  {
    const rel = 'models/sanguinet/skatepark_quarter.glb';
    const abs = path.join(PUB_DIR, rel);
    if (fs.existsSync(abs)) {
      const raw = fs.readFileSync(abs);
      const doc = await io.readBinary(new Uint8Array(raw));
      const beforeS = countStats(doc);
      await doc.transform(weld(), prune(), draco({ method: 'edgebreaker', quantizePosition: 14 }));
      const afterS = countStats(doc);
      const outBin = await io.writeBinary(doc);
      writeWithBackup(rel, outBin);
      logRow(rel, raw.length / 1024, outBin.byteLength / 1024, beforeS, afterS, 'draco');
    }
  }

  // 4. Packs HQ : cap WebP 1024px + doubleSided=false ciblé (écorces opaques et rochers uniquement)
  const hqPacks = [
    'props_v2/details_camping_nature_hq.glb',
    'props_v2/rochers_moussus_hq.glb',
    'props_v2/rochers_berges_hq.glb',
    'props_v2/herbes_prairie_4k_hq.glb',
    'props_v2/arbres_foret_ete_hq.glb',
    'props_v2/arbres_foret_automne_hq.glb',
    'props_v2/arbres_foret_landes_hq.glb',
    'props_v2/arbres_coniferes_hq.glb',
    'props_v2/arbres_feuillus_hq.glb',
    'props_v2/mobilier_signalisation_hq.glb',
  ];
  for (const rel of hqPacks) {
    const abs = path.join(PUB_DIR, rel);
    if (!fs.existsSync(abs)) continue;
    const raw = fs.readFileSync(abs);
    const doc = await io.readBinary(new Uint8Array(raw));
    const beforeS = countStats(doc);
    let dsOff = 0;
    const isRockPack = /rochers_/.test(rel);
    for (const mat of doc.getRoot().listMaterials()) {
      if (mat.getAlphaMode() !== 'OPAQUE' || !mat.getDoubleSided()) continue;
      const nm = (mat.getName() || '').toLowerCase();
      if (isRockPack || /bark/.test(nm)) {
        mat.setDoubleSided(false);
        dsOff++;
      }
    }
    const peak = maxImageDimension(doc);
    const ops = [dedup(), prune()];
    if (peak > 1024) {
      ops.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 84 }));
    }
    ops.push(draco({ method: 'edgebreaker', quantizePosition: 14 }));
    await doc.transform(...ops);
    const afterS = countStats(doc);
    const outBin = await io.writeBinary(doc);
    writeWithBackup(rel, outBin);
    logRow(rel, raw.length / 1024, outBin.byteLength / 1024, beforeS, afterS, `maxTex:${peak}->1024 dsOff:${dsOff}`);
  }

  // 5. Allègement des 4 bâtiments LOD1 trop lourds
  const heavyLod1 = [
    'models/le_sherlock_lod1.glb',
    'models/musee_du_lac_sanguinet_lod1.glb',
    'models/pharmacie_sanguinet_lod1.glb',
    'models/credit_agricole_sanguinet_lod1.glb',
  ];
  for (const rel of heavyLod1) {
    const abs = path.join(PUB_DIR, rel);
    if (!fs.existsSync(abs)) continue;
    const raw = fs.readFileSync(abs);
    const doc = await io.readBinary(new Uint8Array(raw));
    const beforeS = countStats(doc);
    const ops = [dedup(), flatten(), join({ keepNamed: false }), weld()];
    if (MeshoptSimplifier) {
      ops.push(simplify({ simplifier: MeshoptSimplifier, ratio: 0.35, error: 0.008 }));
    }
    ops.push(prune());
    if (doc.getRoot().listTextures().length > 0) {
      ops.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 78 }));
    }
    ops.push(draco({ method: 'edgebreaker', quantizePosition: 14 }));
    await doc.transform(...ops);
    const afterS = countStats(doc);
    const outBin = await io.writeBinary(doc);
    writeWithBackup(rel, outBin);
    logRow(rel, raw.length / 1024, outBin.byteLength / 1024, beforeS, afterS, 'LOD1 lightened');
  }

  console.table(report);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
