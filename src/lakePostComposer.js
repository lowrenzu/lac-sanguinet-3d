/**
 * lakePostComposer.js — Pipeline HDR modulaire EffectComposer (threejs-postprocessing)
 * pour carte.html & visite.html.
 *
 * Architecture optimale (« zéro coût au boot + court-circuit dynamique ») :
 *   1. Chargement 100 % asynchrone (`import('three/addons/postprocessing/...')`) après l'intro
 *      → 0 Ko ajoutés au bundle initial de `carte.html` (chunk différé `three-post`).
 *   2. Cible HDR `HalfFloatType` avec MSAA 4× matériel sur GPU dédié (`0` sur GPU intégré / mobile).
 *   3. Chaîne linéaire physique :
 *      - `RenderPass(scene, activeCam)` : synchronisée dynamiquement avec `48°`, `36°`, `26°` et `Ortho`.
 *      - `GTAOPass` (GPU dédié uniquement, forcée à `0.5×` résolution même après `composer.setSize`,
 *        ignorant lignes/points/transparents sans écriture Z, coupée en `Ortho` ou sous 39 FPS soutenus).
 *      - `ShaderPass` HDR unifiée : assainissement anti-fireflies (`NaN`/`Inf`/`> 14.0` HalfFloat)
 *        + bokeh optique Tilt-Shift 16-tap disque de Vogel + micro-vibrance linéaire (SANS double tone-mapping).
 *      - `UnrealBloomPass` (demi-résolution interne, modulée par l'heure solaire : reflets dorés au couchant,
 *        retenue à midi, halo doux des lampadaires la nuit).
 *      - `SMAAPass` en espace linéaire uniquement si `msaaSamples === 0` sur desktop (évite un doublon avec MSAA 4×).
 *      - `OutputPass` obligatoire en fin de chaîne : `ACESFilmicToneMapping` + transfert `SRGBColorSpace`.
 *   4. Court-circuit complet (`renderer.render(scene, activeCam)`) en WebXR, avec `?post=0`, ou lorsque
 *      toutes les passes actives tombent à zéro.
 */
import * as THREE from 'three';
import { computeAdaptiveTiltShift } from './tiltShiftPost.js';

const LINEAR_HDR_GRADE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Même noyau optique 16-tap disque de Vogel + aberration chromatique périphérique que tiltShiftPost.js,
// mais 100 % en espace LINÉAIRE HDR (avec coupe-feu NaN/Inf/fireflies <= 14.0 avant UnrealBloomPass),
// sans <tonemapping_fragment> ni <colorspace_fragment> (confiés une seule fois à OutputPass).
const LINEAR_HDR_GRADE_FRAG_VOGEL = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform float uFocusY;
uniform float uBandHalf;
uniform float uFalloff;
uniform float uMaxBlurPx;
uniform float uStrength;
uniform float uVibrance;
uniform float uVignette;

varying vec2 vUv;

const vec2 VOGEL_16[16] = vec2[16](
  vec2( 0.1768,  0.0000),
  vec2(-0.1842,  0.1680),
  vec2( 0.0268, -0.3049),
  vec2( 0.2512,  0.2449),
  vec2(-0.3956, -0.0445),
  vec2( 0.2966, -0.3204),
  vec2( 0.0195,  0.4765),
  vec2(-0.4272,  0.2896),
  vec2( 0.5469,  0.0566),
  vec2(-0.3086, -0.4932),
  vec2(-0.1848,  0.5866),
  vec2( 0.5625, -0.3125),
  vec2(-0.6656, -0.0975),
  vec2( 0.3695,  0.5944),
  vec2( 0.0518, -0.7273),
  vec2(-0.5646,  0.4959)
);

vec3 safeSampleHdr(vec2 uv) {
  vec3 c = texture2D(tDiffuse, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb;
  // Protège la pyramide mip HalfFloat d'UnrealBloomPass contre tout NaN/Inf ou reflet spéculaire extrême
  if (!(c.r >= 0.0) || !(c.g >= 0.0) || !(c.b >= 0.0)) return vec3(0.0);
  return min(c, vec3(14.0));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  float dist = abs(vUv.y - uFocusY);
  float coc = smoothstep(uBandHalf, uBandHalf + max(uFalloff, 0.04), dist) * uStrength;
  float radiusPx = coc * uMaxBlurPx;

  vec3 col;
  if (radiusPx < 0.35) {
    col = safeSampleHdr(vUv);
  } else {
    float ang = hash12(gl_FragCoord.xy) * 6.2831853;
    float ca = cos(ang);
    float sa = sin(ang);
    mat2 rot = mat2(ca, -sa, sa, ca);
    vec2 stepUv = uTexel * radiusPx;

    vec3 center = safeSampleHdr(vUv);
    vec3 acc = center * 1.35;
    float wSum = 1.35;

    for (int i = 0; i < 16; i++) {
      vec2 off = (rot * VOGEL_16[i]) * stepUv;
      vec3 s = safeSampleHdr(vUv + off);
      float luma = dot(s, vec3(0.2126, 0.7152, 0.0722));
      // Pondération bokeh HDR modérée pour faire scintiller l'eau sans écraser le seuil Bloom
      float highlightW = 1.0 + 0.34 * coc * smoothstep(0.65, 2.4, luma);
      acc += s * highlightW;
      wSum += highlightW;
    }
    col = acc / wSum;

    float caShift = coc * 0.0011;
    if (caShift > 0.00015) {
      vec2 dir = (vUv - vec2(0.5)) * caShift;
      col.r = mix(col.r, safeSampleHdr(vUv + dir).r, 0.42);
      col.b = mix(col.b, safeSampleHdr(vUv - dir).b, 0.42);
    }
  }

  if (uStrength > 0.001) {
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float sat = max(max(col.r, col.g), col.b) - min(min(col.r, col.g), col.b);
    float vib = uVibrance * min(uStrength, 1.0) * (1.0 - clamp(sat * 1.4, 0.0, 1.0));
    col = mix(vec3(luma), col, 1.0 + vib);

    vec2 vc = (vUv - vec2(0.5)) * vec2(1.08, 0.94);
    float vig = 1.0 - uVignette * min(uStrength, 1.0) * smoothstep(0.32, 0.86, length(vc));
    col *= vig;
  }

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;

// 07/12/2026 — Flou Tilt-Shift refait : le disque de Vogel 16 points tourné au hasard par pixel donnait un grain
// « pixelisé » très visible. Remplacé par un flou gaussien SÉPARABLE (passe horizontale puis verticale, 25 prises
// chacune avec le filtrage bilinéaire) : dégradé parfaitement lisse, sans bruit ni trame. Le rayon dépend
// uniquement de la hauteur dans l'image (plan focal horizontal), ce qui rend la séparation exacte.
// Ancien shader conservé ci-dessus (LINEAR_HDR_GRADE_FRAG_VOGEL), plus utilisé.
// Réglages de l'effet maquette, modifiables en direct dans la console : window.__tiltLook.blurFrac = 0.02
const TILT_LOOK = {
  blurFrac: 0.011,  // rayon de flou maximal modéré en fraction de la hauteur d'image
  band: 0.72,       // largeur de la bande nette (× réglage adaptatif)
  falloff: 1.3,     // longueur de la transition net → flou
  bokeh: 0.55,      // hautes lumières plus présentes dans le flou
  vibrance: 0.2,
  vignette: 0.15,
  contrast: 0.07,
};
if (typeof window !== 'undefined') window.__tiltLook = TILT_LOOK;

const TILT_BLUR_COMMON = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform float uFocusY;
uniform float uBandHalf;
uniform float uFalloff;
uniform float uMaxBlurPx;
uniform float uStrength;
uniform float uBokeh;      // poids des hautes lumières dans le flou (reflets d'eau → disques crémeux)
varying vec2 vUv;

vec3 safeSampleHdr(vec2 uv) {
  vec3 c = texture2D(tDiffuse, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb;
  if (!(c.r >= 0.0) || !(c.g >= 0.0) || !(c.b >= 0.0)) return vec3(0.0);
  return min(c, vec3(14.0));
}

float tiltCoc(float y) {
  bool isFg = y < uFocusY;
  float band = isFg ? uBandHalf * 1.55 : uBandHalf;
  float fall = isFg ? max(uFalloff * 1.25, 0.06) : max(uFalloff, 0.04);
  float fgWeight = isFg ? 0.32 : 1.0;
  float c = smoothstep(band, band + fall, abs(y - uFocusY));
  return c * c * (3.0 - 2.0 * c) * uStrength * fgWeight; // sortie douce et premier plan préservé
}

// Gaussienne 25 prises le long de dir (en pixels), sigma proportionnel au rayon de flou
vec3 gaussBlur(vec2 uv, vec2 dir, float radiusPx) {
  if (radiusPx < 0.3) return safeSampleHdr(uv);
  float sigma = max(radiusPx * 0.6, 0.45);
  float stepPx = (2.7 * sigma) / 12.0;
  float inv2s2 = 0.5 / (sigma * sigma);
  vec3 acc = vec3(0.0);
  float wSum = 0.0;
  for (int i = -12; i <= 12; i++) {
    float x = float(i) * stepPx;
    vec3 s = safeSampleHdr(uv + dir * (x * uTexel));
    float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
    float w = exp(-x * x * inv2s2) * (1.0 + uBokeh * min(max(lum - 0.85, 0.0), 3.0));
    acc += s * w;
    wSum += w;
  }
  return acc / wSum;
}
`;

const TILT_BLUR_H_FRAG = TILT_BLUR_COMMON + /* glsl */ `
void main() {
  float radiusPx = tiltCoc(vUv.y) * uMaxBlurPx;
  gl_FragColor = vec4(gaussBlur(vUv, vec2(1.0, 0.0), radiusPx), 1.0);
}
`;

const LINEAR_HDR_GRADE_FRAG = TILT_BLUR_COMMON + /* glsl */ `
uniform float uVibrance;
uniform float uVignette;
uniform float uContrast;   // micro-contraste « maquette » autour du gris moyen (espace linéaire)

void main() {
  float coc = tiltCoc(vUv.y);
  float radiusPx = coc * uMaxBlurPx;
  vec3 col = gaussBlur(vUv, vec2(0.0, 1.0), radiusPx);

  // Aberration chromatique très légère, seulement dans le flou
  float caShift = coc * 0.0007;
  if (caShift > 0.00012) {
    vec2 dir = (vUv - vec2(0.5)) * caShift;
    col.r = mix(col.r, safeSampleHdr(vUv + dir).r, 0.3);
    col.b = mix(col.b, safeSampleHdr(vUv - dir).b, 0.3);
  }

  if (uStrength > 0.001) {
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float sat = max(max(col.r, col.g), col.b) - min(min(col.r, col.g), col.b);
    float vib = uVibrance * min(uStrength, 1.0) * (1.0 - clamp(sat * 1.4, 0.0, 1.0));
    col = mix(vec3(luma), col, 1.0 + vib);

    vec2 vc = (vUv - vec2(0.5)) * vec2(1.08, 0.94);
    float vig = 1.0 - uVignette * min(uStrength, 1.0) * smoothstep(0.32, 0.86, length(vc));
    col *= vig;

    // contraste photographique doux : pente > 1 autour du gris moyen 0.18, en log (aucune saturation dure)
    float ct = uContrast * min(uStrength, 1.0);
    col = 0.18 * pow(max(col, vec3(1e-5)) / 0.18, vec3(1.0 + ct));
  }

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;

/**
 * Calcule les paramètres optimaux d'UnrealBloomPass selon l'heure solaire et le contexte.
 * Fonction pure (testable côté Node sans WebGL).
 */
export function computeAdaptiveLakeBloom({
  hour = 17,
  userBloom = 1.0,
  introActive = false,
  introReveal = false,
  isLakeOnly = false,
} = {}) {
  const ui = Math.max(0, Math.min(1.5, Number(userBloom) || 0));
  if (ui <= 0.005 || (introActive && !introReveal)) {
    return { enabled: false, strength: 0, radius: 0.42, threshold: 1.08 };
  }

  const h = ((Number(hour) || 17) % 24 + 24) % 24;
  // Enveloppes solaires continues : nuit (< 6.8h ou > 20.1h), aube/couchant doré, plein jour sobre
  const dawnGlow = THREE.MathUtils.smoothstep(h, 6.2, 7.3) * (1 - THREE.MathUtils.smoothstep(h, 7.9, 9.4));
  const duskGlow = THREE.MathUtils.smoothstep(h, 17.4, 19.2) * (1 - THREE.MathUtils.smoothstep(h, 20.0, 20.9));
  const goldenFactor = Math.max(dawnGlow, duskGlow);
  const dayFactor = THREE.MathUtils.smoothstep(h, 6.9, 8.8) * (1 - THREE.MathUtils.smoothstep(h, 19.3, 20.5));
  const nightFactor = Math.max(0, 1 - dayFactor - 0.55 * goldenFactor);

  // Midi : 0.09 (aucun voile sur le sable/façades) · Golden Hour (19h36) : ~0.18 · Nuit : ~0.24 (lampadaires/port)
  let baseStrength = 0.09 + 0.095 * goldenFactor + 0.15 * nightFactor;
  const threshold = 1.14 - 0.12 * goldenFactor - 0.24 * nightFactor;
  const radius = 0.36 + 0.09 * goldenFactor + 0.14 * nightFactor;

  if (introActive) baseStrength *= 0.65;
  if (isLakeOnly) baseStrength *= 0.85;

  const strength = +Math.min(0.42, baseStrength * ui).toFixed(4);
  return {
    enabled: strength > 0.004,
    strength,
    radius: +radius.toFixed(3),
    threshold: +threshold.toFixed(3),
  };
}

/**
 * Indique si `EffectComposer` doit être entièrement court-circuité au profit d'un
 * `renderer.render(scene, activeCam)` direct vers le framebuffer matériel.
 */
export function shouldBypassPostComposer({
  xrPresenting = false,
  postEnabled = true,
  tiltStrength = 0,
  bloomStrength = 0,
  gtaoActive = false,
} = {}) {
  if (xrPresenting || !postEnabled) return true;
  return tiltStrength <= 0.005 && bloomStrength <= 0.004 && !gtaoActive;
}

/**
 * Garde-fou de performance GTAO avec hystérésis temporelle.
 * Désactive proprement GTAO sur GPU intégré, mobile, caméra orthographique, intro,
 * ou si le temps trame lissé dépasse ~25,5 ms (~39 FPS) pendant ~0,9 s, et le réactive
 * uniquement après retour durable à 60 FPS (< 16,5 ms).
 */
export function stepGtaoAutoGuard(dtMs, state = {}, {
  integrated = false,
  isMobile = false,
  isOrtho = false,
  introActive = false,
  userGtao = true,
} = {}) {
  if (!Number.isFinite(state.emaDt)) state.emaDt = 16.6;
  if (typeof state.degraded !== 'boolean') state.degraded = false;
  if (!Number.isFinite(state.slowFrames)) state.slowFrames = 0;
  if (!Number.isFinite(state.fastFrames)) state.fastFrames = 0;

  if (dtMs > 0 && dtMs < 110) {
    state.emaDt += (dtMs - state.emaDt) * 0.08;
  }

  if (integrated || isMobile || isOrtho || introActive || !userGtao) {
    return false;
  }

  if (!state.degraded) {
    if (state.emaDt > 25.5) {
      state.slowFrames += 1;
      if (state.slowFrames > 36) {
        state.degraded = true;
        state.fastFrames = 0;
      }
    } else {
      state.slowFrames = Math.max(0, state.slowFrames - 2);
    }
  } else if (state.emaDt < 16.5) {
    state.fastFrames += 1;
    if (state.fastFrames > 90) {
      state.degraded = false;
      state.slowFrames = 0;
    }
  } else {
    state.fastFrames = Math.max(0, state.fastFrames - 2);
  }

  return !state.degraded;
}

/**
 * Crée et assemble de façon asynchrone le pipeline HDR `EffectComposer`.
 */
export function createLakePostComposer(renderer, scene, initialCamera, {
  integrated = false,
  isMobile = false,
  postEnabled = true,
  tiltIntensity = 1.0,
  bloomIntensity = 1.0,
  gtaoEnabled = null,
} = {}) {
  const canUseGtao = !integrated && !isMobile && Boolean(renderer.capabilities?.isWebGL2);
  let enabled = Boolean(postEnabled);
  let userTilt = THREE.MathUtils.clamp(Number.isFinite(tiltIntensity) ? tiltIntensity : 1.0, 0, 1.5);
  let userBloom = THREE.MathUtils.clamp(Number.isFinite(bloomIntensity) ? bloomIntensity : 1.0, 0, 1.5);
  let userGtao = gtaoEnabled == null ? canUseGtao : (Boolean(gtaoEnabled) && canUseGtao);

  let smoothTiltStrength = enabled ? userTilt : 0;
  let smoothFocusY = 0.43;
  let curBloom = { enabled: false, strength: 0, radius: 0.42, threshold: 1.08 };
  let curGtaoActive = false;
  const gtaoGuardState = { emaDt: 16.6, degraded: false, slowFrames: 0, fastFrames: 0 };

  let readyDone = false;
  let disposed = false;
  let composer = null;
  let renderTarget = null;
  let renderPass = null;
  let gtaoPass = null;
  let gradePass = null;
  let blurHPass = null; // flou Tilt-Shift horizontal (07/12/2026)
  let bloomPass = null;
  let smaaPass = null;
  let outputPass = null;

  const bufSize = new THREE.Vector2();

  const updateGradeTexel = () => {
    if (!gradePass) return;
    renderer.getDrawingBufferSize(bufSize);
    const w = Math.max(1, Math.round(bufSize.x));
    const h = Math.max(1, Math.round(bufSize.y));
    gradePass.uniforms.uTexel.value.set(1 / w, 1 / h);
    blurHPass?.uniforms.uTexel.value.set(1 / w, 1 / h);
  };

  const ready = (async () => {
    const [
      { EffectComposer },
      { RenderPass },
      { ShaderPass },
      { UnrealBloomPass },
      { OutputPass },
      gtaoMod,
      smaaMod,
    ] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
      canUseGtao ? import('three/addons/postprocessing/GTAOPass.js') : Promise.resolve(null),
      (integrated && !isMobile) ? import('three/addons/postprocessing/SMAAPass.js') : Promise.resolve(null),
    ]);

    if (disposed) return null;

    const isWebGL2 = Boolean(renderer.capabilities?.isWebGL2);
    const hasHalfFloat = Boolean(
      isWebGL2
      && (renderer.extensions?.has?.('EXT_color_buffer_half_float') || renderer.extensions?.has?.('EXT_color_buffer_float')),
    );
    const msaaSamples = (!integrated && !isMobile && isWebGL2)
      ? Math.min(4, renderer.capabilities?.maxSamples || 4)
      : 0;

    const pr = renderer.getPixelRatio() || 1;
    const cssW = Math.max(1, window.innerWidth || 1);
    const cssH = Math.max(1, window.innerHeight || 1);
    const drawW = Math.max(1, Math.round(cssW * pr));
    const drawH = Math.max(1, Math.round(cssH * pr));

    renderTarget = new THREE.WebGLRenderTarget(drawW, drawH, {
      type: hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      samples: msaaSamples,
    });

    composer = new EffectComposer(renderer, renderTarget);
    composer.setPixelRatio(pr);
    composer.setSize(cssW, cssH);

    // 1. RenderPass scène 3D linéaire
    renderPass = new RenderPass(scene, initialCamera);
    composer.addPass(renderPass);

    // 2. GTAOPass demi-résolution verrouillée (0.5× même après composer.setSize)
    if (gtaoMod?.GTAOPass) {
      const halfW = Math.max(1, Math.round(drawW * 0.5));
      const halfH = Math.max(1, Math.round(drawH * 0.5));
      gtaoPass = new gtaoMod.GTAOPass(scene, initialCamera, halfW, halfH);
      const origGtaoSetSize = gtaoPass.setSize.bind(gtaoPass);
      gtaoPass.setSize = (w, h) => {
        origGtaoSetSize(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5)));
      };
      gtaoPass.output = gtaoMod.GTAOPass.OUTPUT.Default;
      gtaoPass.blendIntensity = 0.62;
      gtaoPass.updateGtaoMaterial({
        radius: 0.42,
        distanceExponent: 1.4,
        thickness: 1.0,
        scale: 1.0,
        samples: 12,
        distanceFallOff: 1.0,
      });
      gtaoPass.updatePdMaterial({
        lumaPhi: 10.0,
        depthPhi: 2.0,
        normalPhi: 3.0,
        radius: 4.0,
        rings: 2,
        samples: 12,
      });
      // Exclut du G-buffer AO les lignes, points, ciel et surfaces transparentes sans écriture Z (eau, vitres, halos)
      gtaoPass._overrideVisibility = function overrideVisibilityFiltered() {
        const cache = this._visibilityCache;
        this.scene.traverse(obj => {
          if (!obj.visible) return;
          const m = obj.material;
          const skipMat = m && !Array.isArray(m) && (
            (m.transparent && m.depthWrite === false)
            || (m.side === THREE.BackSide && m.depthWrite === false)
          );
          if (obj.isPoints || obj.isLine || obj.isLine2 || obj.userData?.noAO || skipMat) {
            obj.visible = false;
            cache.push(obj);
          }
        });
      };
      gtaoPass.enabled = userGtao;
      composer.addPass(gtaoPass);
    }

    // 3a. Flou Tilt-Shift gaussien, passe horizontale (la verticale est faite par gradePass)
    blurHPass = new ShaderPass({
      name: 'LakeTiltShiftBlurH',
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new THREE.Vector2(1 / drawW, 1 / drawH) },
        uFocusY: { value: 0.43 },
        uBandHalf: { value: 0.20 },
        uFalloff: { value: 0.26 },
        uMaxBlurPx: { value: 5.4 * pr },
        uStrength: { value: smoothTiltStrength },
        uBokeh: { value: TILT_LOOK.bokeh },
      },
      vertexShader: LINEAR_HDR_GRADE_VERT,
      fragmentShader: TILT_BLUR_H_FRAG,
    });
    composer.addPass(blurHPass);

    // 3b. ShaderPass HDR unifiée : coupe-feu fireflies + flou Tilt-Shift vertical + vibrance linéaire
    gradePass = new ShaderPass({
      name: 'LakeLinearHdrTiltShiftShader',
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new THREE.Vector2(1 / drawW, 1 / drawH) },
        uFocusY: { value: 0.43 },
        uBandHalf: { value: 0.20 },
        uFalloff: { value: 0.26 },
        uMaxBlurPx: { value: 5.4 * pr },
        uStrength: { value: smoothTiltStrength },
        uVibrance: { value: TILT_LOOK.vibrance },
        uVignette: { value: TILT_LOOK.vignette },
        uBokeh: { value: TILT_LOOK.bokeh },
        uContrast: { value: TILT_LOOK.contrast },
      },
      vertexShader: LINEAR_HDR_GRADE_VERT,
      fragmentShader: LINEAR_HDR_GRADE_FRAG,
    });
    composer.addPass(gradePass);

    // 4. UnrealBloomPass (pyramide mip interne déjà à 0.5× de la taille du composer)
    bloomPass = new UnrealBloomPass(new THREE.Vector2(drawW, drawH), 0.16, 0.44, 1.04);
    composer.addPass(bloomPass);

    // 5. SMAAPass linéaire uniquement sur desktop sans MSAA matériel (ex. GPU intégré)
    if (smaaMod?.SMAAPass && msaaSamples === 0) {
      smaaPass = new smaaMod.SMAAPass();
      composer.addPass(smaaPass);
    }

    // 6. OutputPass finale obligatoire : applique renderer.toneMapping (ACESFilmic) + conversion sRGB
    outputPass = new OutputPass();
    composer.addPass(outputPass);

    readyDone = true;
    return composer;
  })().catch(err => {
    console.warn('[lakePostComposer] fallback rendu direct:', err);
    return null;
  });

  const update = ({
    camY = 60,
    camDist = 200,
    pitchRad = 0.25,
    hour = 17,
    walking = false,
    isOrtho = false,
    isLakeOnly = false,
    introActive = false,
    introReveal = false,
  } = {}, dtMs = 16) => {
    if (!enabled) {
      smoothTiltStrength = 0;
      curBloom = { enabled: false, strength: 0, radius: 0.42, threshold: 1.08 };
      curGtaoActive = false;
      return;
    }

    const tsTarget = computeAdaptiveTiltShift({
      camY,
      camDist,
      pitchRad,
      walking,
      introActive,
      introReveal,
      userIntensity: userTilt,
    });
    const k = 1 - Math.exp(-Math.min(dtMs, 60) / 140);
    smoothTiltStrength += (tsTarget.strength - smoothTiltStrength) * k;
    smoothFocusY += (tsTarget.focusY - smoothFocusY) * k;

    curBloom = computeAdaptiveLakeBloom({
      hour,
      userBloom,
      introActive,
      introReveal,
      isLakeOnly,
    });

    curGtaoActive = Boolean(gtaoPass) && stepGtaoAutoGuard(dtMs, gtaoGuardState, {
      integrated,
      isMobile,
      isOrtho,
      introActive,
      userGtao,
    });

    if (gradePass) {
      // Réglage « maquette » (07/12/2026) : rayon proportionnel à la hauteur de l'image (même rendu sur tout écran),
      // bande nette plus étroite et transition plus longue, comme un vrai objectif à bascule.
      renderer.getDrawingBufferSize(bufSize);
      const L = TILT_LOOK;
      const blurPx = (tsTarget.maxBlurPx / 5.4) * L.blurFrac * Math.max(1, bufSize.y);
      const bandHalf = tsTarget.bandHalf * L.band;
      const falloff = tsTarget.falloff * L.falloff;
      gradePass.uniforms.uStrength.value = smoothTiltStrength;
      gradePass.uniforms.uFocusY.value = smoothFocusY;
      gradePass.uniforms.uBandHalf.value = bandHalf;
      gradePass.uniforms.uFalloff.value = falloff;
      gradePass.uniforms.uMaxBlurPx.value = blurPx;
      gradePass.uniforms.uVibrance.value = L.vibrance;
      gradePass.uniforms.uVignette.value = L.vignette;
      gradePass.uniforms.uBokeh.value = L.bokeh;
      gradePass.uniforms.uContrast.value = L.contrast;
      // Active la passe si Tilt-Shift actif OU si Bloom actif (assainissement NaN/fireflies avant Bloom)
      gradePass.enabled = smoothTiltStrength > 0.005 || curBloom.enabled;
      if (blurHPass) {
        const u = blurHPass.uniforms;
        u.uStrength.value = smoothTiltStrength;
        u.uFocusY.value = smoothFocusY;
        u.uBandHalf.value = bandHalf;
        u.uFalloff.value = falloff;
        u.uMaxBlurPx.value = blurPx;
        u.uBokeh.value = L.bokeh;
        blurHPass.enabled = smoothTiltStrength > 0.005;
      }
    }

    if (bloomPass) {
      bloomPass.enabled = curBloom.enabled;
      bloomPass.strength = curBloom.strength;
      bloomPass.radius = curBloom.radius;
      bloomPass.threshold = curBloom.threshold;
    }

    if (gtaoPass) {
      gtaoPass.enabled = curGtaoActive;
    }
  };

  const render = (activeScene, activeCamera, fallbackRender = null) => {
    if (!readyDone || !composer) {
      if (fallbackRender) fallbackRender(activeScene, activeCamera);
      else renderer.render(activeScene, activeCamera);
      return;
    }

    const xrPresenting = Boolean(renderer.xr?.isPresenting);
    if (shouldBypassPostComposer({
      xrPresenting,
      postEnabled: enabled,
      tiltStrength: smoothTiltStrength,
      bloomStrength: curBloom.strength,
      gtaoActive: curGtaoActive,
    })) {
      renderer.render(activeScene, activeCamera);
      return;
    }

    renderPass.scene = activeScene;
    renderPass.camera = activeCamera;
    if (gtaoPass) {
      gtaoPass.scene = activeScene;
      gtaoPass.camera = activeCamera;
    }
    updateGradeTexel();

    try {
      composer.render();
    } catch {
      renderer.setRenderTarget(null);
      renderer.render(activeScene, activeCamera);
    }
  };

  const setSize = (width, height, pixelRatio = renderer.getPixelRatio() || 1) => {
    if (!composer) return;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    updateGradeTexel();
  };

  const dispose = () => {
    disposed = true;
    readyDone = false;
    gtaoPass?.dispose?.();
    gradePass?.dispose?.();
    blurHPass?.dispose?.();
    bloomPass?.dispose?.();
    smaaPass?.dispose?.();
    outputPass?.dispose?.();
    composer?.dispose?.();
    renderTarget?.dispose?.();
    composer = null;
    renderTarget = null;
  };

  return {
    ready,
    isReady: () => readyDone && Boolean(composer),
    canUseGtao: () => canUseGtao,
    update,
    render,
    setSize,
    setPostEnabled: v => { enabled = Boolean(v); },
    isPostEnabled: () => enabled,
    setTiltIntensity: v => { userTilt = THREE.MathUtils.clamp(Number(v) || 0, 0, 1.5); },
    getTiltIntensity: () => userTilt,
    setBloomIntensity: v => { userBloom = THREE.MathUtils.clamp(Number(v) || 0, 0, 1.5); },
    getBloomIntensity: () => userBloom,
    setGtaoEnabled: v => { userGtao = Boolean(v) && canUseGtao; },
    isGtaoEnabled: () => userGtao,
    getState: () => ({
      ready: readyDone,
      enabled,
      bypassed: shouldBypassPostComposer({
        xrPresenting: Boolean(renderer.xr?.isPresenting),
        postEnabled: enabled,
        tiltStrength: smoothTiltStrength,
        bloomStrength: curBloom.strength,
        gtaoActive: curGtaoActive,
      }),
      tiltStrength: +smoothTiltStrength.toFixed(3),
      bloomStrength: curBloom.strength,
      bloomThreshold: curBloom.threshold,
      gtaoActive: curGtaoActive,
      gtaoDegraded: gtaoGuardState.degraded,
      emaDt: +gtaoGuardState.emaDt.toFixed(1),
      samples: renderTarget?.samples ?? 0,
      passes: composer ? composer.passes.filter(p => p.enabled).map(p => p.constructor.name) : [],
    }),
    dispose,
  };
}
