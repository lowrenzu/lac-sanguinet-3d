import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three/webgpu';

import {
  createGroundMaterialTSL,
  createLakebedMaterialTSL,
  createLakeWaterMaterialTSL,
  createIgnBuildingsMaterialTSL,
  createGrassNodeMaterialTSL,
  createRoadSignMaterialTSL,
  enhanceRoofMaterialTSL,
  addCityWindTSL,
  createWorldPbrGroundMaterialTSL,
  createBeaurivageGroundMaterialTSL,
  createDecorNodeMaterials,
  withRestoredStdMaterials,
  createWebgpuRenderer,
} from '../src/tsl/lakeWebgpuEngine.js';

const mkTex = () => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
};

const mkMeta = () => ({ x0: 0, z0: 0, W: 1000, D: 1000 });

test('lakeWebgpuEngine exports WebGPU renderer factory and all TSL material builders', () => {
  assert.equal(typeof createWebgpuRenderer, 'function');
  assert.equal(typeof createGroundMaterialTSL, 'function');
  assert.equal(typeof createLakebedMaterialTSL, 'function');
  assert.equal(typeof createLakeWaterMaterialTSL, 'function');
  assert.equal(typeof createIgnBuildingsMaterialTSL, 'function');
});

test('createGroundMaterialTSL and createLakebedMaterialTSL construct NodeMaterials with synced uniform maps', () => {
  const tex = mkTex();
  const meta = mkMeta();
  const photoFlags = { uHasOrtho: { value: 0 }, uHasSang: { value: 0 }, uHasPorts: { value: 0 }, uHasSouth: { value: 0 }, uHasNorth: { value: 0 } };
  const morphShared = { uMorph: { value: 1 }, uMorphRadius: { value: 40000 }, uFillGlow: { value: 0 } };

  const { groundU, groundMat } = createGroundMaterialTSL({
    photoFlags, morphShared, landNoise: tex, grassDetailTex: tex,
    orthoWideTex: tex, wideMeta: meta,
    orthoSangTex: tex, sangMeta: meta,
    orthoSouthTex: tex, southMeta: meta,
    orthoNorthTex: tex, northMeta: meta,
  });
  assert.equal(groundMat.isNodeMaterial, true);
  assert.ok(groundMat.colorNode);
  assert.ok(groundU.uOrthoWide && groundU.uPhotoLand && groundU.uMorph);

  const uCellU = { value: 10 };
  const { uniforms, bedMat } = createLakebedMaterialTSL({
    photoFlags, morphShared,
    dataTex: tex, gourgueTex: tex, biomeTex: tex, maskTex: tex, rampTex: tex, landNoise: tex, grassDetailTex: tex,
    xmin: 0, zmin: 0, W: 1000, D: 1000, uNVec: new THREE.Vector2(64, 64),
    gourgueMeta: { xmin: 0, zmin: 0, nx: 16, nz: 16, cell: 2 }, DMAX: 25,
    orthoTex: tex, orthoWideTex: tex, orthoSangTex: tex, orthoPortsTex: tex, orthoSouthTex: tex, orthoNorthTex: tex,
    wideMeta: meta, sangMeta: meta, portsMeta: meta, southMeta: meta, northMeta: meta,
    exag: 1, uCellU, waterDelta: 0,
  });
  assert.equal(bedMat.isNodeMaterial, true);
  assert.ok(bedMat.positionNode);
  assert.ok(bedMat.colorNode);
  assert.ok(uniforms.uSunDir && uniforms.uSunCol && uniforms.uWaterDelta && uniforms.uExag);

  const { mat: bldgMat, depthMat } = createIgnBuildingsMaterialTSL({ uniforms, groundU, groundY: -2, tints: true });
  assert.equal(bldgMat.isNodeMaterial, true);
  assert.equal(depthMat, null);
  assert.ok(bldgMat.positionNode && bldgMat.colorNode && bldgMat.roughnessNode && bldgMat.emissiveNode);
});

test('createLakeWaterMaterialTSL constructs transparent NodeMaterial with sky & sun uniforms', () => {
  const tex = mkTex();
  const morphShared = { uMorph: { value: 1 }, uMorphRadius: { value: 40000 }, uFillGlow: { value: 0 } };
  const { waterU, wmat } = createLakeWaterMaterialTSL({
    morphShared, landNoise: tex, dataTex: tex, gourgueTex: tex, maskTex: tex,
    xmin: 0, zmin: 0, W: 1000, D: 1000, uNVec: new THREE.Vector2(64, 64),
    gourgueMeta: { xmin: 0, zmin: 0, nx: 16, nz: 16, cell: 2 }, waterDelta: 0, maxAnisotropy: 4,
  });
  assert.equal(wmat.isNodeMaterial, true);
  assert.equal(wmat.transparent, true);
  assert.ok(wmat.colorNode && wmat.opacityNode);
  assert.ok(waterU.uTime && waterU.uSun && waterU.uSunCol && waterU.uSkyH && waterU.uSkyZ && waterU.uTint);
});

test('scene upgrade TSL helpers preserve properties and support decor material swap/restore', async () => {
  const uniformsShared = {
    windTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5) },
    uSunCol: { value: new THREE.Color('#fff6e8') },
    uInteractor: { value: new THREE.Vector4(0, 0, 0, 0) },
    uFadeRange: { value: new THREE.Vector2(95, 165) },
  };
  const grass = createGrassNodeMaterialTSL({ uniformsShared, windAmp: 0.22, isFlower: false });
  const flower = createGrassNodeMaterialTSL({ uniformsShared, windAmp: 0.14, isFlower: true });
  assert.equal(grass.isNodeMaterial, true);
  assert.ok(grass.positionNode && grass.colorNode && grass.emissiveNode);
  assert.equal(flower.isNodeMaterial, true);
  assert.ok(flower.positionNode);

  const tex = mkTex();
  const signMat = createRoadSignMaterialTSL(tex);
  assert.equal(signMat.isNodeMaterial, true);
  assert.equal(signMat.alphaTest, 0.45);

  const stdRoof = new THREE.MeshStandardMaterial({ color: '#c8603a', map: tex, roughness: 0.95 });
  const tslRoof = enhanceRoofMaterialTSL(stdRoof);
  assert.equal(tslRoof.isNodeMaterial, true);
  assert.ok(tslRoof.colorNode);

  const stdLeaf = new THREE.MeshStandardMaterial({ alphaTest: 0.36 });
  const tslLeaf = addCityWindTSL(stdLeaf, { value: 1.5 }, 0.045);
  assert.equal(tslLeaf.isNodeMaterial, true);
  assert.ok(tslLeaf.positionNode);

  const stdGround = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  assert.equal(createWorldPbrGroundMaterialTSL(stdGround).isNodeMaterial, true);
  assert.equal(createBeaurivageGroundMaterialTSL(stdGround, { sandAlb: tex }).isNodeMaterial, true);

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), grass);
  const stdFallback = new THREE.MeshStandardMaterial({ color: '#8899aa', vertexColors: false, roughness: 0.6 });
  mesh.userData.stdExportMat = stdFallback;
  let innerMat = null;
  await withRestoredStdMaterials(mesh, () => {
    innerMat = mesh.material;
  });
  assert.equal(innerMat, stdFallback);
  assert.equal(mesh.material, grass);
  assert.equal(typeof createDecorNodeMaterials, 'function');
});

test('non-WebGPU static entrypoints keep three/webgpu and three/tsl out of initial bundle', () => {
  const root = path.resolve(process.cwd());
  for (const rel of ['src/main.js', 'src/jeuSanguinet.js', 'src/museeHistoire.js']) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(/from\s+['"]three\/(webgpu|tsl)['"]/.test(src), false, `${rel} ne doit pas importer statiquement three/webgpu ou three/tsl`);
  }
});
