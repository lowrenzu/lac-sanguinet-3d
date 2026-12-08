#!/usr/bin/env node
// Audit Asset Pipeline GLB (threejs-asset-pipeline) :
// Inspecte les GLB actifs (codecs Draco/Meshopt/Quantize, textures WebP/KTX2 vs PNG/JPG brutes,
// EXT_mesh_gpu_instancing, KHR_materials_transmission, nombre de meshes et poids > 2 048 KB).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const strict = process.argv.includes('--strict');

const roots = existsSync(join(ROOT, 'dist', 'models'))
  ? ['dist/models', 'dist/props_v2']
  : ['public_v2/models', 'public_v2/props_v2'];

const glbs = [];
function walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (entry.name.endsWith('.glb')) glbs.push(p);
  }
}
for (const r of roots) walk(join(ROOT, r));

const stats = {
  count: glbs.length,
  totalBytes: 0,
  draco: 0,
  meshopt: 0,
  quantize: 0,
  webp: 0,
  ktx2: 0,
  gpuInstancing: 0,
  rawPngJpgFiles: 0,
  rawPngJpgImages: 0,
  transmission: 0,
};

const overBudget = [];
const transmissionOffenders = [];
const uncompressedHeavy = [];
const highMeshCount = [];
const rawImageFiles = [];

for (const filePath of glbs) {
  const bytes = statSync(filePath).size;
  const kb = bytes / 1024;
  stats.totalBytes += bytes;

  const rel = relative(ROOT, filePath).replace(/\\/g, '/');
  if (kb > 2048) overBudget.push({ rel, kb });

  const buf = readFileSync(filePath);
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) continue;
  const jlen = buf.readUInt32LE(12);
  let gltf;
  try {
    gltf = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  } catch {
    continue;
  }

  const exts = new Set([...(gltf.extensionsUsed || []), ...(gltf.extensionsRequired || [])]);
  const hasDraco = exts.has('KHR_draco_mesh_compression');
  const hasMeshopt = exts.has('EXT_meshopt_compression');
  const hasQuant = exts.has('KHR_mesh_quantization');
  const hasWebp = exts.has('EXT_texture_webp');
  const hasKtx2 = exts.has('KHR_texture_basisu');
  const hasInst = exts.has('EXT_mesh_gpu_instancing');
  const hasTrans = exts.has('KHR_materials_transmission')
    || (gltf.materials || []).some(m => Boolean(m?.extensions?.KHR_materials_transmission));

  if (hasDraco) stats.draco++;
  if (hasMeshopt) stats.meshopt++;
  if (hasQuant) stats.quantize++;
  if (hasWebp) stats.webp++;
  if (hasKtx2) stats.ktx2++;
  if (hasInst) stats.gpuInstancing++;
  if (hasTrans) {
    stats.transmission++;
    transmissionOffenders.push(rel);
  }

  const rawImgs = (gltf.images || []).filter(im => im?.mimeType === 'image/png' || im?.mimeType === 'image/jpeg');
  if (rawImgs.length > 0) {
    stats.rawPngJpgFiles++;
    stats.rawPngJpgImages += rawImgs.length;
    rawImageFiles.push({ rel, kb, count: rawImgs.length });
  }

  if (!hasDraco && !hasMeshopt && kb > 100) {
    uncompressedHeavy.push({ rel, kb });
  }
  const meshCount = (gltf.meshes || []).length;
  if (meshCount > 60) {
    highMeshCount.push({ rel, kb, meshCount });
  }
}

console.log(`=== Audit Asset Pipeline GLB (${roots.join(', ')}) ===`);
console.log(`Total : ${stats.count} GLB | ${(stats.totalBytes / 1048576).toFixed(2)} Mo`);
console.log(`Codecs géométrie : Draco ${stats.draco} | Meshopt ${stats.meshopt} | Quantize ${stats.quantize} | GPU Instancing ${stats.gpuInstancing}`);
console.log(`Codecs textures  : WebP ${stats.webp} | KTX2 ${stats.ktx2} | PNG/JPG bruts ${stats.rawPngJpgImages} (${stats.rawPngJpgFiles} fichiers)`);
console.log(`Qualité shaders  : ${stats.transmission} KHR_materials_transmission`);

if (uncompressedHeavy.length) {
  console.log('\nGLB > 100 KB sans Draco/Meshopt :');
  for (const x of uncompressedHeavy.sort((a, b) => b.kb - a.kb).slice(0, 10)) {
    console.log(`  - ${x.rel} (${x.kb.toFixed(1)} KB)`);
  }
}
if (highMeshCount.length) {
  console.log('\nGLB > 60 meshes (candidats batching / GPU instancing) :');
  for (const x of highMeshCount.sort((a, b) => b.meshCount - a.meshCount).slice(0, 10)) {
    console.log(`  - ${x.rel} (${x.meshCount} meshes, ${x.kb.toFixed(1)} KB)`);
  }
}
if (rawImageFiles.length) {
  console.log('\nGLB avec textures PNG/JPEG brutes :');
  for (const x of rawImageFiles.sort((a, b) => b.kb - a.kb).slice(0, 10)) {
    console.log(`  - ${x.rel} (${x.count} img, ${x.kb.toFixed(1)} KB)`);
  }
}
if (overBudget.length) {
  console.error('\nGLB dépassant 2 048 KB :');
  for (const x of overBudget) console.error(`  ! ${x.rel} (${x.kb.toFixed(1)} KB)`);
}
if (transmissionOffenders.length) {
  console.error('\nGLB embarquant KHR_materials_transmission :');
  for (const rel of transmissionOffenders) console.error(`  ! ${rel}`);
}

if (strict && (overBudget.length > 0 || transmissionOffenders.length > 0)) {
  process.exit(1);
}
