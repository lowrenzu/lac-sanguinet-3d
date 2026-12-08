// Génère public_v2/cars_v2/sanguinet_cars_lod2.glb (version lointaine des 7 voitures garées, utilisée par src/carFleetAssets.js
// au-delà de 150 m). Simplification meshoptimizer qui garde vitres, roues et phares (tolérance 0,03 ; option Prune pour
// retirer les très petites pièces). Mêmes noms Car_i_Body / Car_i_Detail, même repère, compression Draco.
// Usage (paquets : @gltf-transform/core extensions functions, meshoptimizer, draco3dgltf) :
//   E=0.03 RD=0.03 node tools/make_cars_lod2.mjs public_v2/cars_v2/sanguinet_cars_lod1.glb public_v2/cars_v2/sanguinet_cars_lod2.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, prune, dedup, draco, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';

const [, , input, output] = process.argv;
const RATIO = { Body: +(process.env.RB || 0.12), Detail: +(process.env.RD || 0.05) };
const ERR = +(process.env.E || 0.02);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
});
const doc = await io.read(input);
await doc.transform(weld());
await MeshoptSimplifier.ready;
let tb = 0, ta = 0;
for (const mesh of doc.getRoot().listMeshes()) {
  const kind = mesh.getName().endsWith('Body') ? 'Body' : 'Detail';
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION').getArray();
    const idx = prim.getIndices();
    const src = Uint32Array.from(idx.getArray());
    const target = Math.max(36, Math.floor(src.length * RATIO[kind] / 3) * 3);
    const [dst] = MeshoptSimplifier.simplify(src, Float32Array.from(pos), 3, target, ERR, ['Prune']);
    tb += src.length / 3; ta += dst.length / 3;
    console.log(mesh.getName().padEnd(14), String(src.length / 3).padStart(6), '->', String(dst.length / 3).padStart(5));
    idx.setArray(dst);
    compactPrimitive(prim);
  }
}
console.log('total', tb, '->', ta);
await doc.transform(dedup(), prune({ keepAttributes: true }), draco({ method: 'edgebreaker', quantizePosition: 14 }));
await io.write(output, doc);
