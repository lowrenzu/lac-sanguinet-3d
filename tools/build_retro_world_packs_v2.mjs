/**
 * Générateur reproductible des 2 packs GLB optimisés (Draco + WebP 512px) à partir de
 * C:\IA\3D\ASSETS\decors\3D_Retro_World 0.01 et C:\IA\3D\ASSETS\decors\Vegetation :
 *   1. public_v2/props_v2/sanguinet_foliage_v2.glb    (19 archétypes : herbes, trèfles, buissons, pins, chêne, rochers, quenouilles, fougères, carex/blé, arbres riverains)
 *   2. public_v2/props_v2/sanguinet_urban_props_v2.glb (8 archétypes : pompes, arceaux, extincteur, poubelles, glissière, camping)
 *
 * Exécution :
 *   node tools/build_retro_world_packs_v2.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const RETRO_DIR = 'C:\\IA\\3D\\ASSETS\\decors\\3D_Retro_World 0.01\\3D_Retro_World 0.01\\GLTF';
const VEG_DIR = 'C:\\IA\\3D\\ASSETS\\decors\\Vegetation';
const OUT_DIR = path.join(ROOT, 'public_v2', 'props_v2');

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
  throw new Error('Introuvable : @gltf-transform/core dans _npx.');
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

const FOLIAGE_SPECS = [
  { name: 'Bush_A', rel: 'Vegetation/Vegetation/Bush_A/Bush_A.glb', axis: 'y', target: 1.15, foliage: true },
  { name: 'Bush_C', rel: 'Vegetation/Vegetation/Bush_A/Bush_C.glb', axis: 'y', target: 1.65, foliage: true },
  { name: 'Grass_A', rel: 'Vegetation/Vegetation/Grass_A/Grass_A.glb', axis: 'y', target: 0.52, foliage: true },
  { name: 'Grass_C', rel: 'Vegetation/Vegetation/Grass_A/Grass_C.glb', axis: 'y', target: 0.46, foliage: true },
  { name: 'WhiteClover_A', rel: 'Vegetation/Vegetation/WhiteClover_A.glb', axis: 'y', target: 0.30, foliage: true },
  { name: 'Scoth_Pine_E', rel: 'Vegetation/Trees/Scoth Pine/Scoth_Pine_E.glb', axis: 'y', target: 6.8, foliage: true },
  { name: 'Scoth_Pine_B', rel: 'Vegetation/Trees/Scoth Pine/Scoth_Pine_B.glb', axis: 'y', target: 14.5, foliage: true },
  { name: 'Oak_B', rel: 'Vegetation/Trees/Oak_B.glb', axis: 'y', target: 11.5, foliage: true },
  { name: 'Rock_01', rel: 'Rocks/Rock_01.glb', axis: 'y', target: 1.10, foliage: false },
  // Nouveaux décors lacustres & landais (C:\IA\3D\ASSETS\decors\Vegetation)
  { name: 'Cattail_A', baseDir: VEG_DIR, rel: 'ground_cover_foliage_showcase.glb', nodeName: 'Foliage_Cattails.001_196', axis: 'y', target: 1.65, foliage: true },
  { name: 'DeadGrass_A', baseDir: VEG_DIR, rel: 'ground_cover_foliage_showcase.glb', nodeName: 'Foliage_DeadGrass.001_197', axis: 'y', target: 0.90, foliage: true },
  { name: 'ShoreRock_A', baseDir: VEG_DIR, rel: 'ground_cover_foliage_showcase.glb', nodeName: 'Rock.002_2', axis: 'y', target: 0.72, foliage: false },
  { name: 'ShoreRock_B', baseDir: VEG_DIR, rel: 'ground_cover_foliage_showcase.glb', nodeName: 'Rock.003_3', axis: 'y', target: 0.55, foliage: false },
  { name: 'Fern_A', baseDir: VEG_DIR, rel: 'fern_grass_01.glb', prep: 'fernClump', axis: 'y', target: 0.85, foliage: true },
  { name: 'Grass_Lush_Small', baseDir: VEG_DIR, rel: 'low_poly_tree_scene_free.glb', nodeName: 'Grass_B_Low_Small_1', axis: 'y', target: 0.48, foliage: true },
  { name: 'Grass_Lush_Dense', baseDir: VEG_DIR, rel: 'low_poly_tree_scene_free.glb', nodeName: 'Grass_B_Low_Dense_2', axis: 'y', target: 0.58, foliage: true },
  { name: 'ShoreTree_A', baseDir: VEG_DIR, rel: 'low_poly_tree_scene_free.glb', nodeName: 'Bark_2671', axis: 'y', target: 9.2, foliage: true },
  { name: 'DeadSnag_A', baseDir: VEG_DIR, rel: 'low_poly_tree_scene_free.glb', nodeName: 'Bark.013_0', axis: 'y', target: 4.5, foliage: false },
  { name: 'DuneGrass_A', baseDir: VEG_DIR, rel: 'realistic_wheat.glb', prep: 'wheatClump', axis: 'y', target: 1.05, foliage: false, doubleSided: true },
];

const URBAN_SPECS = [
  { name: 'Gas_Pump', rel: 'Props/Gas_Station/Gas_Pump.glb', axis: 'y', target: 2.20, foliage: false },
  { name: 'Gas_Guard_rail', rel: 'Props/Gas_Station/Gas_Guard_rail.glb', axis: 'y', target: 0.85, foliage: false },
  { name: 'FireExtinguisher', rel: 'Props/Gas_Station/FireExtinguisher.glb', axis: 'y', target: 0.78, foliage: false },
  { name: 'Trash_Can', rel: 'Props/Gas_Station/Trash_Can.glb', axis: 'y', target: 0.88, foliage: false },
  { name: 'Trash_Bag', rel: 'Props/Gas_Station/Trash_Bag.glb', axis: 'y', target: 0.52, foliage: false },
  { name: 'Guardrail', rel: 'Roads/Guardrail.glb', axis: 'maxXZ', target: 2.00, foliage: false },
  { name: 'Tent', rel: 'Props/Camp/Tent.glb', axis: 'y', target: 1.55, foliage: false },
  { name: 'IceBox', rel: 'Props/Camp/IceBox.glb', axis: 'y', target: 0.42, foliage: false },
];

function isolateNodeByName(doc, nodeName) {
  const sc = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  let target = null;
  const findNode = n => {
    if (n.getName() === nodeName) { target = n; return; }
    for (const c of n.listChildren()) { if (!target) findNode(c); }
  };
  for (const c of sc.listChildren()) if (!target) findNode(c);
  if (!target) throw new Error(`Nœud introuvable : ${nodeName}`);
  const keepSet = new Set();
  for (let p = target; p; p = p.getParentNode?.() || null) keepSet.add(p);
  const markDesc = n => { keepSet.add(n); for (const c of n.listChildren()) markDesc(c); };
  markDesc(target);
  const pruneTree = n => {
    for (const c of [...n.listChildren()]) {
      if (!keepSet.has(c)) n.removeChild(c);
      else pruneTree(c);
    }
  };
  for (const c of [...sc.listChildren()]) {
    if (!keepSet.has(c)) sc.removeChild(c);
    else pruneTree(c);
  }
  target.setTranslation([0, 0, 0]);
}

async function prepFernClump(doc, fn, meshopt) {
  const mesh = doc.getRoot().listMeshes()[0];
  const prim = mesh?.listPrimitives()[0];
  if (!prim) return;
  const pos = prim.getAttribute('POSITION').getArray();
  const idxAttr = prim.getIndices();
  const idx = idxAttr.getArray();
  const vCount = pos.length / 3;
  const parent = new Int32Array(vCount).fill(-1);
  const find = x => (parent[x] < 0 ? x : (parent[x] = find(parent[x])));
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) { parent[a] += parent[b]; parent[b] = a; } };
  for (let i = 0; i < idx.length; i += 3) { union(idx[i], idx[i + 1]); union(idx[i + 1], idx[i + 2]); }

  const keepRoots = new Set();
  for (let i = 0; i < vCount; i++) {
    const r = find(i);
    if (keepRoots.size < 9) keepRoots.add(r);
  }
  const keepIdx = [];
  for (let i = 0; i < idx.length; i += 3) {
    if (keepRoots.has(find(idx[i]))) keepIdx.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const outIdx = new (vCount > 65535 ? Uint32Array : Uint16Array)(keepIdx);
  idxAttr.setArray(outIdx);

  await doc.transform(
    fn.prune(),
    fn.weld({ tolerance: 1e-4 }),
    fn.simplify({ simplifier: meshopt, ratio: 0.55, error: 0.01 }),
  );
}

function prepWheatClump(doc, getBounds) {
  const sc = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  const rootNode = doc.getRoot().listNodes().find(n => n.getName() === 'RootNode');
  if (!rootNode) return;
  const offsets = [
    [0, 0, 0],
    [16, 0, 12],
    [-16, 0, -10],
    [12, 0, -16],
    [-14, 0, 16],
  ];
  const children = [...rootNode.listChildren()];
  for (let i = 0; i < children.length; i++) {
    const ch = children[i];
    const b = getBounds(ch);
    const curT = ch.getTranslation();
    const ox = offsets[i % offsets.length][0];
    const oz = offsets[i % offsets.length][2];
    const scFbx = 100; // parent fbx node has scale 0.01
    const cx = 0.5 * (b.min[0] + b.max[0]);
    const cz = 0.5 * (b.min[2] + b.max[2]);
    ch.setTranslation([
      curT[0] - cx * scFbx + ox,
      curT[1],
      curT[2] - b.min[1] * scFbx + oz,
    ]);
  }
  void sc;
}

async function buildPack(specs, outName, texQuality, { io, Document, getBounds, core, fn, sharp, meshopt }) {
  const { mergeDocuments, dedup, prune, weld, unpartition, draco, textureCompress } = fn;
  const master = new Document();
  const masterScene = master.createScene('Scene');
  master.getRoot().setDefaultScene(masterScene);

  for (const spec of specs) {
    const abs = path.join(spec.baseDir || RETRO_DIR, spec.rel);
    if (!fs.existsSync(abs)) throw new Error(`Asset manquant : ${abs}`);

    const srcDoc = await io.read(abs);
    if (spec.nodeName) {
      isolateNodeByName(srcDoc, spec.nodeName);
      await srcDoc.transform(prune());
    }
    if (spec.prep === 'fernClump') {
      await prepFernClump(srcDoc, fn, meshopt);
    } else if (spec.prep === 'wheatClump') {
      prepWheatClump(srcDoc, getBounds);
    }

    // Retirer KHR_materials_specular pour forcer MeshStandardMaterial rapide
    for (const ext of srcDoc.getRoot().listExtensionsUsed()) {
      if (ext.extensionName === 'KHR_materials_specular') ext.dispose();
    }

    for (const mat of srcDoc.getRoot().listMaterials()) {
      mat.setRoughnessFactor(Math.min(1, Math.max(0, mat.getRoughnessFactor())));
      mat.setMetallicFactor(Math.min(1, Math.max(0, mat.getMetallicFactor())));
      const mn = (mat.getName() || '').toLowerCase();
      const hasAlpha = Boolean(mat.getBaseColorTexture()) && (spec.foliage || /leaf|leaves|needle|foliage|branch|twig|bush|grass|clover|cattail|fern/i.test(mn));
      const isBark = /bark|trunk|wood|stem/i.test(mn);
      if (hasAlpha && !isBark) {
        mat.setAlphaMode('MASK');
        mat.setAlphaCutoff(0.42);
        mat.setDoubleSided(true);
        mat.setMetallicFactor(0);
        mat.setRoughnessFactor(Math.max(0.76, mat.getRoughnessFactor()));
      } else if (spec.foliage && isBark) {
        mat.setAlphaMode('OPAQUE');
        mat.setDoubleSided(false);
        mat.setMetallicFactor(0);
        mat.setRoughnessFactor(Math.max(0.84, mat.getRoughnessFactor()));
      } else if (spec.baseDir === VEG_DIR) {
        mat.setMetallicFactor(0);
        mat.setRoughnessFactor(Math.max(0.80, mat.getRoughnessFactor()));
        if (spec.doubleSided) mat.setDoubleSided(true);
      }
    }

    const srcScene = srcDoc.getRoot().getDefaultScene() || srcDoc.getRoot().listScenes()[0];
    const bounds = getBounds(srcScene);
    const sx = bounds.max[0] - bounds.min[0];
    const sy = bounds.max[1] - bounds.min[1];
    const sz = bounds.max[2] - bounds.min[2];
    const span = spec.axis === 'maxXZ' ? Math.max(sx, sz, 1e-4) : Math.max(sy, 1e-4);
    const sc = spec.target / span;
    const cx = 0.5 * (bounds.min[0] + bounds.max[0]);
    const cz = 0.5 * (bounds.min[2] + bounds.max[2]);
    const minY = bounds.min[1];

    const rootSlot = srcDoc.createNode(spec.name);
    const wrapper = srcDoc.createNode(`${spec.name}_norm`);
    for (const ch of srcScene.listChildren()) {
      srcScene.removeChild(ch);
      wrapper.addChild(ch);
    }
    wrapper.setScale([sc, sc, sc]);
    wrapper.setTranslation([-cx * sc, -minY * sc, -cz * sc]);
    rootSlot.addChild(wrapper);
    srcScene.addChild(rootSlot);

    await mergeDocuments(master, srcDoc);
  }

  // Rassembler tous les nœuds racines dans la scène principale unique
  const rootScene = master.getRoot().getDefaultScene() || master.getRoot().listScenes()[0];
  for (const sc of [...master.getRoot().listScenes()]) {
    if (sc === rootScene) continue;
    for (const ch of [...sc.listChildren()]) {
      sc.removeChild(ch);
      rootScene.addChild(ch);
    }
    sc.dispose();
  }

  await master.transform(
    dedup(),
    weld({ tolerance: 1e-4 }),
    prune(),
    unpartition(),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [512, 512],
      quality: texQuality,
    }),
    draco({ method: 'edgebreaker', quantizePosition: 14 }),
  );

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, outName);
  const outBin = await io.writeBinary(master);
  fs.writeFileSync(outPath, outBin);

  const root = master.getRoot();
  const topNames = rootScene.listChildren().map(n => n.getName());
  console.log(
    `[retro_world_v2] ${outName}: ${(outBin.byteLength / 1024).toFixed(1)} KB | ` +
    `meshes=${root.listMeshes().length} mats=${root.listMaterials().length} tex=${root.listTextures().length} | ` +
    `nodes=[${topNames.join(', ')}]`
  );
}

async function main() {
  const nmRoot = findModuleRoot();
  const core = await importFrom(nmRoot, '@gltf-transform/core');
  const { ALL_EXTENSIONS } = await importFrom(nmRoot, '@gltf-transform/extensions');
  const fn = await importFrom(nmRoot, '@gltf-transform/functions');
  const dracoMod = await importFrom(nmRoot, 'draco3dgltf');
  const draco3d = dracoMod.default || dracoMod;
  const sharpMod = await importFrom(nmRoot, 'sharp');
  const sharp = sharpMod.default || sharpMod;
  const meshoptMod = await importFrom(nmRoot, 'meshoptimizer');
  const meshopt = meshoptMod.MeshoptSimplifier || meshoptMod.default?.MeshoptSimplifier || meshoptMod;
  if (meshopt.ready) await meshopt.ready;

  const { NodeIO, Document, getBounds } = core;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  await buildPack(FOLIAGE_SPECS, 'sanguinet_foliage_v2.glb', 78, { io, Document, getBounds, core, fn, sharp, meshopt });
  await buildPack(URBAN_SPECS, 'sanguinet_urban_props_v2.glb', 80, { io, Document, getBounds, core, fn, sharp, meshopt });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
