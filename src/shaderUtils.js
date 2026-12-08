/**
 * shaderUtils.js — Utilitaires Three.js Shaders (threejs-shaders r186/r187)
 *
 * 1. `extendMaterialShader(material, cacheTag, patchFn)` :
 *    Chaîne proprement `material.onBeforeCompile` sans écraser un hook existant (ex. CSM, vent, PBR)
 *    et compose de manière déterministe `material.customProgramCacheKey()` pour éviter toute collision
 *    dans le cache de programmes WebGL2.
 * 2. `formatNumberedShaderSource(source, aroundLine, radius)` + `installDebugShaderErrorLogger(renderer, enabled)` :
 *    Active uniquement à la demande (`?debugShaders=1`) `renderer.debug.checkShaderErrors = true` et
 *    `renderer.debug.onShaderError` pour afficher le journal GLSL complet et les lignes assemblées numérotées,
 *    tout en conservant un coût de 0 ms au démarrage en production.
 */

const APPLIED_TAGS = Symbol('agyShaderTags');

/**
 * Enrichit un matériau Three.js intégré via `onBeforeCompile` en préservant les hooks précédents
 * et en garantissant l'unicité de `customProgramCacheKey()`.
 *
 * @param {import('three').Material} material
 * @param {string} cacheTag Identifiant stable décrivant la variante du patch GLSL
 * @param {(shader: { uniforms: Record<string, any>, vertexShader: string, fragmentShader: string }, renderer?: any) => void} patchFn
 * @returns {import('three').Material}
 */
export function extendMaterialShader(material, cacheTag, patchFn) {
  if (!material || typeof patchFn !== 'function') return material;
  const tag = String(cacheTag || 'custom-shader').trim();

  if (!material[APPLIED_TAGS]) {
    material[APPLIED_TAGS] = new Set();
  }
  if (material[APPLIED_TAGS].has(tag)) {
    return material;
  }
  material[APPLIED_TAGS].add(tag);

  const prevBeforeCompile = Object.prototype.hasOwnProperty.call(material, 'onBeforeCompile') && typeof material.onBeforeCompile === 'function'
    ? material.onBeforeCompile
    : null;
  const prevCacheKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey') && typeof material.customProgramCacheKey === 'function'
    ? material.customProgramCacheKey
    : null;

  material.onBeforeCompile = function chainedOnBeforeCompile(shader, renderer) {
    if (prevBeforeCompile) {
      prevBeforeCompile.call(this, shader, renderer);
    }
    patchFn(shader, renderer);
    this.userData = this.userData || {};
    this.userData.shader = shader;
  };

  material.customProgramCacheKey = function chainedProgramCacheKey() {
    const base = prevCacheKey ? String(prevCacheKey.call(this) || '') : '';
    return base ? `${base}|${tag}` : tag;
  };

  material.needsUpdate = true;
  return material;
}

/**
 * Formate un extrait numéroté d'une source GLSL assemblée autour d'une erreur `ERROR: 0:<line>:`.
 */
export function formatNumberedShaderSource(source, infoLog = '', radius = 8) {
  const lines = String(source || '').split('\n');
  const match = String(infoLog || '').match(/ERROR:\s*\d+:(\d+)/i);
  const errLine = match ? Math.max(1, parseInt(match[1], 10)) : 1;
  const start = match ? Math.max(1, errLine - radius) : 1;
  const end = match ? Math.min(lines.length, errLine + radius) : Math.min(lines.length, 40);
  const out = [];
  for (let i = start; i <= end; i++) {
    const mark = match && i === errLine ? '>' : ' ';
    out.push(`${mark} ${String(i).padStart(4, ' ')} | ${lines[i - 1]}`);
  }
  return out.join('\n');
}

/**
 * Branche le rapporteur d'erreurs GLSL (`renderer.debug.onShaderError`) lorsque `enabled === true`.
 */
export function installDebugShaderErrorLogger(renderer, enabled = false) {
  if (!renderer?.debug) return false;
  if (!enabled) {
    renderer.debug.checkShaderErrors = false;
    return false;
  }
  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = (gl, program, glVertexShader, glFragmentShader) => {
    const progLog = gl.getProgramInfoLog(program);
    if (progLog) console.error('[GLSL Program Link Error]', progLog);
    for (const [label, sh] of [['Vertex', glVertexShader], ['Fragment', glFragmentShader]]) {
      const log = gl.getShaderInfoLog(sh);
      if (log) {
        const src = gl.getShaderSource(sh);
        console.error(`[GLSL ${label} Shader Error]\n${log}\n${formatNumberedShaderSource(src, log)}`);
      }
    }
  };
  return true;
}
