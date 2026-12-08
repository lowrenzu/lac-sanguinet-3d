import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  resolveKtx2Url,
  hasHardwareCompressedTextureSupport,
  loadTextureAdaptive,
} from '../src/ktx2Loader.js';
import { KTX2_AVAILABLE_URLS } from '../src/ktx2Manifest.js';

test('resolveKtx2Url resolves WebP and JPG URLs present in manifest without 404 risk', () => {
  const manifest = new Set([
    '/textures/pbr/asphalt_normal.webp',
    '/textures/rue/roof_color.webp',
  ]);
  assert.equal(resolveKtx2Url('/textures/pbr/asphalt_normal.webp', manifest), '/textures/pbr/asphalt_normal.ktx2');
  assert.equal(resolveKtx2Url('/textures/rue/roof_color.jpg', manifest), '/textures/rue/roof_color.ktx2');
  assert.equal(resolveKtx2Url('/textures/pbr/asphalt_normal.webp?v=2', manifest), '/textures/pbr/asphalt_normal.ktx2?v=2');
  assert.equal(resolveKtx2Url('/textures/pbr/nonexistent.webp', manifest), null);
  assert.equal(resolveKtx2Url('/textures/custom.ktx2', manifest), '/textures/custom.ktx2');
  assert.equal(resolveKtx2Url('', manifest), null);
});

test('hasHardwareCompressedTextureSupport requires at least one GPU compressed format', () => {
  assert.equal(hasHardwareCompressedTextureSupport(null), false);
  assert.equal(hasHardwareCompressedTextureSupport({}), false);
  assert.equal(hasHardwareCompressedTextureSupport({ dxtSupported: false, bptcSupported: false }), false);
  assert.equal(hasHardwareCompressedTextureSupport({ bptcSupported: true }), true);
  assert.equal(hasHardwareCompressedTextureSupport({ astcSupported: true }), true);
  assert.equal(hasHardwareCompressedTextureSupport({ etc2Supported: true }), true);
});

test('loadTextureAdaptive prefers KTX2 when supported and falls back transparently to WebP/JPG', async () => {
  const manifest = new Set(['/textures/pbr/asphalt_normal.webp']);
  const requested = [];

  const mockKtx2 = {
    async loadAsync(url) {
      requested.push(`ktx2:${url}`);
      const tex = new THREE.CompressedTexture([{ data: new Uint8Array(16), width: 4, height: 4 }], 4, 4);
      tex.mipmaps = [{ data: new Uint8Array(16), width: 4, height: 4 }, { data: new Uint8Array(4), width: 2, height: 2 }];
      return tex;
    },
  };
  const mockFallbackLoader = {
    async loadAsync(url) {
      requested.push(`tex:${url}`);
      return new THREE.Texture();
    },
  };

  // 1. Happy path: KTX2 loaded with generateMipmaps = false & NoColorSpace
  const t1 = await loadTextureAdaptive('/textures/pbr/asphalt_normal.webp', {
    srgb: false,
    repeat: [2, 3],
    anisotropy: 8,
    availableSet: manifest,
    ktx2Loader: mockKtx2,
    ktx2Enabled: true,
    loader: mockFallbackLoader,
  });
  assert.equal(t1.isCompressedTexture, true);
  assert.equal(t1.generateMipmaps, false);
  assert.equal(t1.colorSpace, THREE.NoColorSpace);
  assert.equal(t1.repeat.x, 2);
  assert.equal(t1.repeat.y, 3);
  assert.deepEqual(requested, ['ktx2:/textures/pbr/asphalt_normal.ktx2']);

  // 2. KTX2 error falls back seamlessly to WebP TextureLoader
  requested.length = 0;
  const failingKtx2 = {
    async loadAsync(url) {
      requested.push(`ktx2-fail:${url}`);
      throw new Error('transcoder failed');
    },
  };
  const t2 = await loadTextureAdaptive('/textures/pbr/asphalt_normal.webp', {
    srgb: true,
    availableSet: manifest,
    ktx2Loader: failingKtx2,
    ktx2Enabled: true,
    loader: mockFallbackLoader,
  });
  assert.equal(t2.isCompressedTexture, undefined);
  assert.equal(t2.generateMipmaps, true);
  assert.equal(t2.colorSpace, THREE.SRGBColorSpace);
  assert.deepEqual(requested, [
    'ktx2-fail:/textures/pbr/asphalt_normal.ktx2',
    'tex:/textures/pbr/asphalt_normal.webp',
  ]);

  // 3. URL not in manifest skips KTX2 completely (zero 404 requests)
  requested.length = 0;
  await loadTextureAdaptive('/textures/other/custom.webp', {
    availableSet: manifest,
    ktx2Loader: mockKtx2,
    ktx2Enabled: true,
    loader: mockFallbackLoader,
  });
  assert.deepEqual(requested, ['tex:/textures/other/custom.webp']);
});

test('generated KTX2_AVAILABLE_URLS manifest includes key PBR, roof, and ground textures', () => {
  assert.ok(KTX2_AVAILABLE_URLS.size >= 50, `expected >= 50 KTX2 entries, got ${KTX2_AVAILABLE_URLS.size}`);
  assert.ok(KTX2_AVAILABLE_URLS.has('/textures/pbr/asphalt_normal.webp'));
  assert.ok(KTX2_AVAILABLE_URLS.has('/textures/pbr/clay_roof_tiles_diff.webp'));
  assert.ok(KTX2_AVAILABLE_URLS.has('/textures/rue/roof_color.webp'));
  assert.ok(KTX2_AVAILABLE_URLS.has('/textures_v2/ground_tiles/lawn_meadow_nrh.webp'));
});
