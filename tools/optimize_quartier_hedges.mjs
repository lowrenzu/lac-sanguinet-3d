// Allège les haies (« hedge ») des quartiers HD de Sanguinet sans toucher aux autres maillages.
//   node tools/optimize_quartier_hedges.mjs <dossier_entrée> <dossier_sortie>
// LOD0 (vue proche)   : simplification douce, écart maximal 4 cm.
// LOD1 (au-delà ~400 m) : simplification forte, écart maximal 30 cm (invisible à cette distance).
// Les positions sont soudées (1 mm) pour que meshoptimizer puisse réduire malgré les coutures d'UV/normales ;
// chaque sommet soudé reprend la normale et l'UV d'un sommet d'origine.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(), 'draco3d.encoder': await draco3d.createEncoderModule() });
const [inDir, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const SETTINGS = { lod0: { ratio: 0.5, err: 0.04 }, lod1: { ratio: 0.2, err: 0.30 } };

function simplifyPrim(doc, prim, { ratio, err }) {
  const posA = prim.getAttribute('POSITION'); const pos = posA.getArray(); const idx = prim.getIndices().getArray();
  const n = pos.length / 3; const map = new Map(); const w = new Uint32Array(n); const rep = [];
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[3*i]*1000)},${Math.round(pos[3*i+1]*1000)},${Math.round(pos[3*i+2]*1000)}`;
    let id = map.get(k); if (id === undefined) { id = map.size; map.set(k, id); rep.push(i); } w[i] = id;
  }
  const wpos = new Float32Array(rep.length * 3); rep.forEach((o, j) => wpos.set(pos.subarray(3*o, 3*o+3), 3*j));
  const widx = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) widx[i] = w[idx[i]];
  const [out, e] = MeshoptSimplifier.simplify(widx, wpos, 3, Math.floor(idx.length * ratio / 3) * 3, err, ['ErrorAbsolute']);
  // compactage : uniquement les sommets utilisés, attributs repris du sommet représentatif
  const used = new Map(); const newIdx = new Uint32Array(out.length);
  for (let i = 0; i < out.length; i++) { let v = used.get(out[i]); if (v === undefined) { v = used.size; used.set(out[i], v); } newIdx[i] = v; }
  const order = [...used.keys()].map(wid => rep[wid]);
  for (const sem of prim.listSemantics()) {
    const a = prim.getAttribute(sem); const sz = a.getElementSize(); const src = a.getArray();
    const dst = new src.constructor(order.length * sz);
    order.forEach((o, j) => { for (let k = 0; k < sz; k++) dst[j*sz+k] = src[o*sz+k]; });
    a.setArray(dst);
  }
  prim.getIndices().setArray(order.length > 65535 ? newIdx : new Uint16Array(newIdx));
  return { before: idx.length / 3, after: out.length / 3, err: e };
}

for (const f of fs.readdirSync(inDir).filter(f => /^quartier_.*\.glb$/.test(f))) {
  const doc = await io.read(path.join(inDir, f));
  const set = /_lod1\.glb$/.test(f) ? SETTINGS.lod1 : SETTINGS.lod0;
  for (const node of doc.getRoot().listNodes()) {
    if (node.getName() !== 'hedge' || !node.getMesh()) continue;
    for (const prim of node.getMesh().listPrimitives()) {
      const r = simplifyPrim(doc, prim, set);
      console.log(f.padEnd(34), 'hedge', r.before, '→', r.after, `(écart ${(r.err*100).toFixed(1)} cm)`);
    }
  }
  doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({
    method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,
    quantizationBits: { POSITION: 14, NORMAL: 10, TEX_COORD: 12, COLOR: 8, GENERIC: 12 } });
  await io.write(path.join(outDir, f), doc);
  console.log('   ', fs.statSync(path.join(inDir, f)).size, '→', fs.statSync(path.join(outDir, f)).size, 'octets');
}
