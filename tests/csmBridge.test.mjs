import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCsmRig, patchMaterialForCsm, disposeCsmRig } from '../src/csmBridge.js';

describe('csmBridge non-destructive shader patching', () => {
  it('preserves an existing onBeforeCompile hook and customProgramCacheKey', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.35, 1450);
    const csm = createCsmRig({ camera, scene, cascades: 3, maxFar: 320, shadowMapSize: 512, fade: true });

    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    let customHookCalled = 0;
    mat.onBeforeCompile = shader => {
      customHookCalled++;
      shader.uniforms.uCustom = { value: 42 };
    };
    mat.customProgramCacheKey = () => 'ground-splat-v1';

    assert.equal(patchMaterialForCsm(csm, mat), true);
    assert.equal(mat.defines.USE_CSM, 1);
    assert.equal(mat.defines.CSM_CASCADES, 3);
    assert.equal(mat.defines.CSM_FADE, '');

    const fakeShader = { uniforms: {} };
    mat.onBeforeCompile(fakeShader, null);
    assert.equal(customHookCalled, 1);
    assert.equal(fakeShader.uniforms.uCustom.value, 42);
    assert.ok(Array.isArray(fakeShader.uniforms.CSM_cascades.value));
    assert.equal(fakeShader.uniforms.CSM_cascades.value.length, 3);
    assert.equal(fakeShader.uniforms.shadowFar.value, 320);

    const cacheKey = mat.customProgramCacheKey();
    assert.ok(cacheKey.startsWith('ground-splat-v1|csm3f'), `unexpected cacheKey: ${cacheKey}`);

    // Idempotent when intact
    assert.equal(patchMaterialForCsm(csm, mat), false);

    mat.dispose();
    disposeCsmRig(csm);
  });

  it('re-wraps material if an async loader replaces onBeforeCompile later', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.35, 1450);
    const csm = createCsmRig({ camera, scene, cascades: 3, maxFar: 320, shadowMapSize: 512, fade: true });

    const mat = new THREE.MeshStandardMaterial({ color: '#555555' });
    assert.equal(patchMaterialForCsm(csm, mat), true);

    // Simulates surfaces.js asphalt.apply() overwriting mat.onBeforeCompile asynchronously
    let asyncCalled = 0;
    mat.onBeforeCompile = shader => {
      asyncCalled++;
      shader.uniforms.asphaltStrength = { value: 0.95 };
    };
    mat.customProgramCacheKey = () => 'asphalt-surface-v2';

    // Re-patching detects missing __csmWrapped marker and wraps the new hook
    assert.equal(patchMaterialForCsm(csm, mat), true);
    const fakeShader = { uniforms: {} };
    mat.onBeforeCompile(fakeShader, null);
    assert.equal(asyncCalled, 1);
    assert.equal(fakeShader.uniforms.asphaltStrength.value, 0.95);
    assert.ok(fakeShader.uniforms.CSM_cascades);
    assert.equal(mat.customProgramCacheKey(), 'asphalt-surface-v2|csm3f');

    mat.dispose();
    disposeCsmRig(csm);
  });

  it('ignores unlit and raw ShaderMaterial materials', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.35, 1450);
    const csm = createCsmRig({ camera, scene, cascades: 3, maxFar: 320, shadowMapSize: 512, fade: true });

    const basic = new THREE.MeshBasicMaterial();
    const raw = new THREE.ShaderMaterial();
    assert.equal(patchMaterialForCsm(csm, basic), false);
    assert.equal(patchMaterialForCsm(csm, raw), false);

    basic.dispose();
    raw.dispose();
    disposeCsmRig(csm);
  });
});
