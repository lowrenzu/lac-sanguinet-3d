// Pont CSM (Cascaded Shadow Maps) compatible avec nos hooks GLSL onBeforeCompile existants
// (groundTilesPbr, surfaces, gameBuildingShaders, sanguinetForestLayer, sanguinetGrass, staticMerge).
import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';

function customSplitsCallback(amount, near, far, target) {
  if (amount === 3) {
    target.push(0.10, 0.34, 1.0);
    return;
  }
  if (amount === 2) {
    target.push(0.22, 1.0);
    return;
  }
  for (let i = 1; i <= amount; i++) target.push(i / amount);
}

/**
 * Initialise un rig d'ombres en cascade Three.js adapté à Sanguinet Drive 3D.
 */
export function createCsmRig({
  camera,
  scene,
  cascades = 3,
  maxFar = 320,
  shadowMapSize = 2048,
  fade = true,
}) {
  const csm = new CSM({
    camera,
    parent: scene,
    cascades,
    maxFar,
    mode: 'custom',
    customSplitsCallback,
    shadowMapSize,
    shadowBias: -0.00025,
    lightNear: 1,
    lightFar: 900,
    lightMargin: 160,
    lightDirection: new THREE.Vector3(-0.5, -0.7, -0.5).normalize(),
    lightIntensity: 3.0,
  });

  csm.fade = fade;
  csm.updateFrustums();

  const biases = [-0.00018, -0.00035, -0.00065];
  const normalBiases = [0.024, 0.052, 0.105];
  const radii = [2.0, 2.2, 2.6];

  for (let i = 0; i < csm.lights.length; i++) {
    const light = csm.lights[i];
    light.shadow.bias = biases[i] ?? -0.0004;
    light.shadow.normalBias = normalBiases[i] ?? 0.05;
    light.shadow.radius = radii[i] ?? 2.2;
  }

  return csm;
}

/**
 * Enveloppe un matériau éclairé pour le support CSM sans écraser son onBeforeCompile existant.
 * Détecte aussi les matériaux dont le hook onBeforeCompile a été remplacé après coup (ex. asphalt.apply).
 */
export function patchMaterialForCsm(csm, mat) {
  if (!csm || !mat) return false;
  if (
    mat.isMeshBasicMaterial ||
    mat.isShaderMaterial ||
    mat.isLineBasicMaterial ||
    mat.isLineDashedMaterial ||
    mat.isPointsMaterial ||
    mat.isSpriteMaterial ||
    mat.isMeshNormalMaterial ||
    mat.isMeshDepthMaterial ||
    mat.isMeshMatcapMaterial
  ) {
    return false;
  }

  if (mat.onBeforeCompile?.__csmWrapped === true && mat.defines?.USE_CSM === 1) {
    return false;
  }

  const prevOBC = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;

  mat.defines = {
    ...(mat.defines || {}),
    USE_CSM: 1,
    CSM_CASCADES: csm.cascades,
  };
  if (csm.fade) {
    mat.defines.CSM_FADE = '';
  }

  const breaksVec2 = [];
  const wrappedOBC = function (shader, renderer) {
    if (typeof prevOBC === 'function') {
      prevOBC.call(this, shader, renderer);
    }
    const far = Math.min(csm.camera.far, csm.maxFar);
    csm._getExtendedBreaks(breaksVec2);
    shader.uniforms.CSM_cascades = { value: breaksVec2 };
    shader.uniforms.cameraNear = { value: csm.camera.near };
    shader.uniforms.shadowFar = { value: far };
    csm.shaders.set(mat, shader);
  };
  wrappedOBC.__csmWrapped = true;
  mat.onBeforeCompile = wrappedOBC;

  const suffix = `|csm${csm.cascades}${csm.fade ? 'f' : ''}`;
  mat.customProgramCacheKey = function () {
    const base = typeof prevKey === 'function' ? String(prevKey.call(this) || '') : '';
    return base.includes(suffix) ? base : `${base}${suffix}`;
  };

  csm.shaders.set(mat, null);
  mat.needsUpdate = true;
  return true;
}

/**
 * Parcourt un graphe Three.js et active le CSM sur tous les matériaux éclairés non encore patchés.
 */
export function patchSceneForCsm(csm, root) {
  if (!csm || !root) return 0;
  let patched = 0;
  const seen = new Set();
  root.traverse(obj => {
    const mats = obj.material;
    if (!mats) return;
    if (Array.isArray(mats)) {
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m || seen.has(m)) continue;
        seen.add(m);
        if (patchMaterialForCsm(csm, m)) patched++;
      }
    } else if (!seen.has(mats)) {
      seen.add(mats);
      if (patchMaterialForCsm(csm, mats)) patched++;
    }
  });
  return patched;
}

/**
 * Synchronise la direction, la couleur et l'intensité solaires du rig CSM avec l'ambiance active.
 */
export function syncCsmAmbience(csm, { sunVec, color, intensity }) {
  if (!csm) return;
  if (sunVec) {
    csm.lightDirection.set(-sunVec.x, -Math.max(0.24, sunVec.y), -sunVec.z).normalize();
  }
  for (let i = 0; i < csm.lights.length; i++) {
    const light = csm.lights[i];
    if (color !== undefined) light.color.set(color);
    if (intensity !== undefined) light.intensity = intensity;
  }
}

/**
 * Retire les lumières CSM de la scène et libère leurs ressources shaders.
 */
export function disposeCsmRig(csm) {
  csm?.remove();
  csm?.dispose();
}
