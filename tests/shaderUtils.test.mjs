import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  extendMaterialShader,
  formatNumberedShaderSource,
  installDebugShaderErrorLogger,
} from '../src/shaderUtils.js';

test('extendMaterialShader chaine plusieurs hooks onBeforeCompile et compose customProgramCacheKey sans doublon', () => {
  const mat = new THREE.MeshStandardMaterial({ color: 0x336699 });

  extendMaterialShader(mat, 'wind-v1', sh => {
    sh.uniforms.uWind = { value: 0.4 };
    sh.vertexShader += '\n// wind-v1';
  });
  extendMaterialShader(mat, 'sss-v1', sh => {
    sh.uniforms.uSss = { value: 0.6 };
    sh.fragmentShader += '\n// sss-v1';
  });
  // Idempotent sur un même tag : ne duplique pas le patch ni la clé de cache
  extendMaterialShader(mat, 'wind-v1', sh => {
    sh.vertexShader += '\n// duplicate';
  });

  assert.equal(mat.customProgramCacheKey(), 'wind-v1|sss-v1');

  const fakeShader = {
    uniforms: {},
    vertexShader: 'void main() {}',
    fragmentShader: 'void main() {}',
  };
  mat.onBeforeCompile(fakeShader, null);
  assert.equal(fakeShader.uniforms.uWind.value, 0.4);
  assert.equal(fakeShader.uniforms.uSss.value, 0.6);
  assert.ok(fakeShader.vertexShader.includes('// wind-v1'));
  assert.ok(!fakeShader.vertexShader.includes('// duplicate'));
  assert.ok(fakeShader.fragmentShader.includes('// sss-v1'));
  assert.equal(mat.userData.shader, fakeShader);
});

test('formatNumberedShaderSource et installDebugShaderErrorLogger configurent le diagnostic GLSL à la demande', () => {
  const glsl = Array.from({ length: 12 }, (_, i) => `line_${i + 1};`).join('\n');
  const snippet = formatNumberedShaderSource(glsl, 'ERROR: 0:7: undeclared identifier', 2);
  assert.ok(snippet.includes('>    7 | line_7;'));
  assert.ok(snippet.includes('     5 | line_5;'));
  assert.ok(snippet.includes('     9 | line_9;'));

  const mockRenderer = { debug: { checkShaderErrors: true, onShaderError: null } };
  assert.equal(installDebugShaderErrorLogger(mockRenderer, false), false);
  assert.equal(mockRenderer.debug.checkShaderErrors, false);

  assert.equal(installDebugShaderErrorLogger(mockRenderer, true), true);
  assert.equal(mockRenderer.debug.checkShaderErrors, true);
  assert.equal(typeof mockRenderer.debug.onShaderError, 'function');
});
