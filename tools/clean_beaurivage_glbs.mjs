#!/usr/bin/env node
/**
 * Nettoie les 4 GLB de Port de Beaurivage :
 * - port_beaurivage_port.glb : retire les 227 nœuds véhicules (PORT_CAR_MATS) + nœuds lit/water/socle
 * - port_beaurivage_port_lod1.glb : décimation Meshopt à ~30% (lockBorder:true) + WebP 512px
 * - port_beaurivage_veg{,_lod1}.glb : retire le nœud `roseau` (47k tris cachés au runtime)
 * Sauvegarde dans backups_optim_2026-12-07/ avant écriture, sans jamais appeler fs.unlink.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB_DIR = path.join(ROOT, 'public_v2');
const BACKUP_DIR = path.join(ROOT, 'backups_optim_2026-12-07');

const PORT_CAR_MATS = /^(Car ?Paint|CarPaint|blackplasticShape|plasticBlack_matteShape|plasticGrey_matteShape|chromeShape|Chrome|BlackChrome|SQ_Chrome|metaltBlackShape|metaltGreyShape|metalGreyGlossShape|rimShape|tyreShape|tire|blackRubberShape|Atlas(_AO|_D)?|leatherette|Memphis_|BrightPlastic|DarkPlastic|lightplasticShape|PlasticBaseDark|redPlastic|red_plastic|ST_Plastic|glass(Clear|Tint|Mate|Plastic)|D_glass|red_glass|Glass_Light|glow(_white|_red)?|Light1|e_|Rearlams_|parkinglights|blue|BrightLeather|DarkLeather|WhiteButtons|ShifterButtons|i_airbag|Speedometer|MetalPedal|bracketBrake|brakeDisk|disk|coolerShape|doorPanel|doorShape|Ceilingcloth|curtains|windowShape|signShape|mirrorShape|floor\.001|fabric|Exterior_baza|triang|Ref_)/;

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
  throw new Error('Introuvable : @gltf-transform/*');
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
  return { meshes, prims, tris, imgs: doc.getRoot().listTextures().length };
}

async function main() {
  const nmRoot = findModuleRoot();
  const { NodeIO } = await importFrom(nmRoot, '@gltf-transform/core');
  const { ALL_EXTENSIONS } = await importFrom(nmRoot, '@gltf-transform/extensions');
  const { dedup, prune, weld, simplify, draco, textureCompress } = await importFrom(nmRoot, '@gltf-transform/functions');
  const draco3d = (await importFrom(nmRoot, 'draco3dgltf')).default;
  const sharp = (await importFrom(nmRoot, 'sharp')).default;
  const { MeshoptSimplifier } = await importFrom(nmRoot, 'meshoptimizer');
  await MeshoptSimplifier.ready;

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const rows = [];

  // 1. port_beaurivage_port.glb
  {
    const rel = 'models/port_beaurivage_port.glb';
    const raw = fs.readFileSync(path.join(PUB_DIR, rel));
    const doc = await io.readBinary(new Uint8Array(raw));
    const before = countStats(doc);

    let droppedCars = 0;
    let droppedHidden = 0;
    for (const node of doc.getRoot().listNodes()) {
      const low = (node.getName() || '').toLowerCase();
      if (low === 'lit' || low === 'water' || low.includes('socle')) {
        node.dispose();
        droppedHidden++;
        continue;
      }
      const mesh = node.getMesh();
      if (!mesh) continue;
      const isCar = mesh.listPrimitives().some(p => {
        const mn = p.getMaterial()?.getName() || '';
        return PORT_CAR_MATS.test(mn);
      });
      if (isCar) {
        node.dispose();
        droppedCars++;
      }
    }

    await doc.transform(
      prune(),
      dedup(),
      weld(),
      draco({ method: 'edgebreaker', quantizePosition: 14 }),
    );
    const after = countStats(doc);
    const outBin = await io.writeBinary(doc);
    writeWithBackup(rel, outBin);
    rows.push({
      file: rel,
      beforeKB: +(raw.length / 1024).toFixed(1),
      afterKB: +(outBin.byteLength / 1024).toFixed(1),
      meshes: `${before.meshes}->${after.meshes}`,
      prims: `${before.prims}->${after.prims}`,
      tris: `${before.tris}->${after.tris}`,
      imgs: `${before.imgs}->${after.imgs}`,
      note: `cars-:${droppedCars} hidden-:${droppedHidden}`,
    });
  }

  // 2. port_beaurivage_port_lod1.glb
  {
    const rel = 'models/port_beaurivage_port_lod1.glb';
    const raw = fs.readFileSync(path.join(PUB_DIR, rel));
    const doc = await io.readBinary(new Uint8Array(raw));
    const before = countStats(doc);

    for (const node of doc.getRoot().listNodes()) {
      const low = (node.getName() || '').toLowerCase();
      if (low === 'lit' || low === 'water' || low.includes('socle')) {
        node.dispose();
      }
    }

    await doc.transform(
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio: 0.30, error: 0.005, lockBorder: true }),
      prune(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 78 }),
      draco({ method: 'edgebreaker', quantizePosition: 14 }),
    );
    const after = countStats(doc);
    const outBin = await io.writeBinary(doc);
    writeWithBackup(rel, outBin);
    rows.push({
      file: rel,
      beforeKB: +(raw.length / 1024).toFixed(1),
      afterKB: +(outBin.byteLength / 1024).toFixed(1),
      meshes: `${before.meshes}->${after.meshes}`,
      prims: `${before.prims}->${after.prims}`,
      tris: `${before.tris}->${after.tris}`,
      imgs: `${before.imgs}->${after.imgs}`,
      note: 'LOD1 30% + WebP 512',
    });
  }

  // 3. port_beaurivage_veg.glb & port_beaurivage_veg_lod1.glb
  for (const rel of ['models/port_beaurivage_veg.glb', 'models/port_beaurivage_veg_lod1.glb']) {
    const abs = path.join(PUB_DIR, rel);
    if (!fs.existsSync(abs)) continue;
    const raw = fs.readFileSync(abs);
    const doc = await io.readBinary(new Uint8Array(raw));
    const before = countStats(doc);

    let dropped = 0;
    for (const node of doc.getRoot().listNodes()) {
      if ((node.getName() || '').toLowerCase() === 'roseau') {
        node.dispose();
        dropped++;
      }
    }
    await doc.transform(
      prune(),
      dedup(),
      draco({ method: 'edgebreaker', quantizePosition: 14 }),
    );
    const after = countStats(doc);
    const outBin = await io.writeBinary(doc);
    writeWithBackup(rel, outBin);
    rows.push({
      file: rel,
      beforeKB: +(raw.length / 1024).toFixed(1),
      afterKB: +(outBin.byteLength / 1024).toFixed(1),
      meshes: `${before.meshes}->${after.meshes}`,
      prims: `${before.prims}->${after.prims}`,
      tris: `${before.tris}->${after.tris}`,
      imgs: `${before.imgs}->${after.imgs}`,
      note: `roseau-:${dropped}`,
    });
  }

  console.table(rows);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
