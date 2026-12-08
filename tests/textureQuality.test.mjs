import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  configureTexture,
  projectPlanarWorldUVs,
  disposeMaterialTextures,
} from '../src/textureQuality.js';

test('configureTexture applies strict SRGB vs NoColorSpace, mipmaps, filters and anisotropy', () => {
  const regularTex = new THREE.Texture();
  configureTexture(regularTex, { srgb: true, anisotropy: 8 });
  assert.equal(regularTex.colorSpace, THREE.SRGBColorSpace);
  assert.equal(regularTex.generateMipmaps, true);
  assert.equal(regularTex.minFilter, THREE.LinearMipmapLinearFilter);
  assert.equal(regularTex.magFilter, THREE.LinearFilter);
  assert.equal(regularTex.anisotropy, 8);
  assert.equal(regularTex.wrapS, THREE.RepeatWrapping);
  assert.equal(regularTex.wrapT, THREE.RepeatWrapping);

  const dataMap = new THREE.Texture();
  configureTexture(dataMap, { srgb: false, mipmaps: false, anisotropy: 4, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  assert.equal(dataMap.colorSpace, THREE.NoColorSpace);
  assert.equal(dataMap.generateMipmaps, false);
  assert.equal(dataMap.minFilter, THREE.LinearFilter);
  assert.equal(dataMap.magFilter, THREE.LinearFilter);
  assert.equal(dataMap.anisotropy, 4);
  assert.equal(dataMap.wrapS, THREE.ClampToEdgeWrapping);

  const compressedTex = new THREE.CompressedTexture([{}, {}], 256, 256);
  configureTexture(compressedTex, { srgb: false, anisotropy: 8 });
  assert.equal(compressedTex.generateMipmaps, false);
  assert.equal(compressedTex.minFilter, THREE.LinearMipmapLinearFilter);
  assert.equal(compressedTex.colorSpace, THREE.NoColorSpace);

  const compressedNoMips = new THREE.CompressedTexture([{}], 256, 256);
  configureTexture(compressedNoMips, { srgb: true, mipmaps: true });
  assert.equal(compressedNoMips.generateMipmaps, false);
  assert.equal(compressedNoMips.minFilter, THREE.LinearFilter);
});

test('projectPlanarWorldUVs projects world-space coordinates and strips blocky vertex colors', () => {
  const geo = new THREE.PlaneGeometry(6, 6, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(0.5), 3));
  const worldMat = new THREE.Matrix4().makeTranslation(12, 0, -24);

  projectPlanarWorldUVs(geo, worldMat, { offsetX: 100, offsetZ: 200, tileMeters: 6, stripVertexColors: true });
  assert.equal(geo.attributes.color, undefined);

  const uv = geo.attributes.uv;
  assert.ok(uv);
  // First vertex of rotated PlaneGeometry(6, 6) at x=-3, z=-3 => world (109, 173) => uv (109/6, 173/6)
  assert.ok(Math.abs(uv.getX(0) - 109 / 6) < 1e-5);
  assert.ok(Math.abs(uv.getY(0) - 173 / 6) < 1e-5);
  geo.dispose();
});

test('disposeMaterialTextures disposes owned maps while skipping shared maps', () => {
  let disposedCount = 0;
  const fakeOwned = { dispose() { disposedCount++; } };
  const fakeShared = { userData: { shared: true }, dispose() { disposedCount++; } };
  const mat = {
    map: fakeOwned,
    normalMap: fakeOwned,
    roughnessMap: fakeShared,
  };
  disposeMaterialTextures(mat);
  assert.equal(disposedCount, 2);
});
