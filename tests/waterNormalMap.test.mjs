import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WATER_NORMAL_WAVES,
  buildWaterNormalData,
  getWaterNormalTexture,
  disposeWaterNormalTexture,
} from '../src/waterNormalMap.js';

test('WATER_NORMAL_WAVES uses strictly integer wave vectors for seamless tiling', () => {
  assert.ok(WATER_NORMAL_WAVES.length >= 20);
  for (const [kx, kz, amp] of WATER_NORMAL_WAVES) {
    assert.ok(Number.isInteger(kx) && Number.isInteger(kz), 'wave vectors must be integers');
    assert.ok(amp > 0, 'amplitude must be positive');
  }
});

test('buildWaterNormalData generates normalized upward-pointing unit normals with opaque alpha', () => {
  const N = 32;
  const buf = buildWaterNormalData(N);
  assert.equal(buf.length, N * N * 4);
  let minNy = 1;
  let maxSlope = 0;
  for (let i = 0; i < buf.length; i += 4) {
    const nx = (buf[i] / 255) * 2 - 1;
    const ny = (buf[i + 1] / 255) * 2 - 1;
    const nz = (buf[i + 2] / 255) * 2 - 1;
    assert.equal(buf[i + 3], 255);
    assert.ok(ny > 0.15, `expected upward normal ny > 0.15, got ${ny}`);
    const len = Math.hypot(nx, ny, nz);
    assert.ok(Math.abs(len - 1) < 0.03, `expected unit normal, got length ${len}`);
    if (ny < minNy) minNy = ny;
    const s = Math.hypot(nx, nz);
    if (s > maxSlope) maxSlope = s;
  }
  assert.ok(maxSlope > 0.2, `expected lively wave slopes (> 0.2), got ${maxSlope}`);
  assert.ok(minNy < 0.98, `expected non-flat normal variation, got minNy=${minNy}`);
});

test('buildWaterNormalData rejects invalid sizes', () => {
  assert.throws(() => buildWaterNormalData(0), RangeError);
  assert.throws(() => buildWaterNormalData(2), RangeError);
  assert.throws(() => buildWaterNormalData(16.5), RangeError);
});

test('getWaterNormalTexture configures 512x512 linear anisotropic mipmapped texture and cleans up on dispose', () => {
  disposeWaterNormalTexture();
  const tex1 = getWaterNormalTexture(4);
  assert.equal(tex1.image.width, 512);
  assert.equal(tex1.image.height, 512);
  assert.equal(tex1.anisotropy, 4);
  assert.equal(tex1.generateMipmaps, true);

  // Calling again with higher anisotropy upgrades the cached singleton
  const tex2 = getWaterNormalTexture(8);
  assert.equal(tex2, tex1);
  assert.equal(tex2.anisotropy, 8);

  disposeWaterNormalTexture();
  const tex3 = getWaterNormalTexture(8);
  assert.notEqual(tex3, tex1);
  disposeWaterNormalTexture();
});
