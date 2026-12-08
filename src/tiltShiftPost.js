// Effet Tilt-Shift photographique natif (1 passe HDR linéaire → ACES Filmic, zéro EffectComposer).
// Caractéristiques optiques (Canon TS-E 24 mm f/3.5L) :
//   - Disque de Vogel 16 taps tourné par Interleaved Gradient Noise (bokeh circulaire soyeux, zéro strie)
//   - Pondération HDR des hautes lumières (les reflets d'eau et coques blanches fleurissent en bokeh doux)
//   - Micro-aberration chromatique latérale uniquement dans les zones hors-focus (0 dans la bande nette)
//   - Étalonnage cinéma discret (vibrance ciblée + micro-contraste + vignettage optique léger)
//   - Adaptation automatique à l'altitude, à l'inclinaison et à la phase d'intro (désactivable via ?tiltshift=0)
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform float uFocusY;      // centre vertical de la bande nette (0 = bas, 1 = haut)
uniform float uBandHalf;    // demi-largeur de la zone 100 % nette
uniform float uFalloff;     // largeur de transition vers le flou complet
uniform float uMaxBlurPx;   // rayon maximal du bokeh en pixels (en pixels CSS * PR)
uniform float uStrength;    // intensité globale 0..1
uniform float uVibrance;    // boost de vibrance photographique (0..0.25)
uniform float uVignette;    // vignettage optique doux (0..0.3)
varying vec2 vUv;

// Interleaved Gradient Noise (Jimenez 2014) : casse toute trame de 16 taps en bokeh lisse
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec4 centerSample = texture2D(tDiffuse, vUv);
  vec3 col = centerSample.rgb;

  // Distance au plan focal horizontal (légèrement pondérée en haut pour adoucir l'horizon plat)
  float dy = vUv.y - uFocusY;
  float dist = abs(dy);
  // L'horizon lointain (haut de l'image) entre un peu plus vite dans le flou optique que le premier plan
  float zoneHalf = dy > 0.0 ? uBandHalf * 0.92 : uBandHalf * 1.05;
  float coc = smoothstep(zoneHalf, zoneHalf + uFalloff, dist);
  // Courbe douce en puissance pour une sortie de netteté naturelle d'objectif basculé
  coc = pow(coc, 1.18) * uStrength;

  if (coc > 0.008 && uMaxBlurPx > 0.25) {
    float radius = coc * uMaxBlurPx;
    float rot = ign(gl_FragCoord.xy) * 6.2831853;
    float cRot = cos(rot);
    float sRot = sin(rot);
    mat2 spin = mat2(cRot, -sRot, sRot, cRot);

    // Disque de Vogel 16 échantillons (angle d'or = 2.39996323 rad) + pondération HDR des hautes lumières
    vec3 acc = col * 1.15;
    float wSum = 1.15;
    const float GOLDEN_ANGLE = 2.39996323;
    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 16.0);
      float a = fi * GOLDEN_ANGLE;
      vec2 dir = spin * vec2(cos(a), sin(a));
      vec2 off = dir * (r * radius) * uTexel;
      vec2 suv = clamp(vUv + off, vec2(0.001), vec2(0.999));
      vec3 s = texture2D(tDiffuse, suv).rgb;
      // Poids de bokeh HDR : les reflets soleil/eau créent des disques lumineux crémeux
      float lum = luma(s);
      float w = 1.0 + pow(max(lum - 0.52, 0.0), 1.8) * 2.8;
      acc += s * w;
      wSum += w;
    }
    vec3 blurred = acc / wSum;

    // Légère aberration chromatique latérale uniquement dans les zones hors-focus (objectif à bascule)
    float caPx = coc * 1.15;
    vec2 caDir = (vUv - vec2(0.5, uFocusY)) * (caPx * uTexel);
    float rCh = texture2D(tDiffuse, clamp(vUv + caDir, vec2(0.001), vec2(0.999))).r;
    float bCh = texture2D(tDiffuse, clamp(vUv - caDir, vec2(0.001), vec2(0.999))).b;
    blurred.r = mix(blurred.r, rCh, 0.28 * coc);
    blurred.b = mix(blurred.b, bCh, 0.28 * coc);

    col = mix(col, blurred, smoothstep(0.01, 0.16, coc));
  }

  // Étalonnage cinéma léger en linéaire avant ACES : vibrance ciblée + micro-contraste chaud/froid
  if (uStrength > 0.005) {
    float g = uStrength;
    float lum = luma(col);
    float maxC = max(col.r, max(col.g, col.b));
    float minC = min(col.r, min(col.g, col.b));
    float sat = maxC > 1e-4 ? (maxC - minC) / maxC : 0.0;
    // Vibrance : rehausse les teintes naturelles sans jamais saturer ce qui est déjà vif
    float vib = uVibrance * g * (1.0 - sat * 0.72);
    col = mix(vec3(lum), col, 1.0 + vib);
    // Micro-teinte optique : ombres subtilement bleutées, hautes lumières légèrement dorées
    vec3 shadowTint = vec3(0.985, 0.995, 1.018);
    vec3 hiTint = vec3(1.018, 1.004, 0.985);
    col *= mix(shadowTint, hiTint, smoothstep(0.08, 0.78, lum));
    // Vignettage optique très doux en coins d'image
    vec2 vPos = (vUv - 0.5) * vec2(1.12, 1.0);
    float vig = 1.0 - dot(vPos, vPos) * (uVignette * g * 1.45);
    col *= clamp(vig, 0.76, 1.0);
  }

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Calcule les paramètres adaptatifs du Tilt-Shift selon la caméra et le contexte de navigation.
 * Fonction pure (testable côté Node sans WebGL).
 */
export function computeAdaptiveTiltShift({
  camY = 60,
  camDist = 200,
  pitchRad = 0.25,
  walking = false,
  introActive = false,
  introReveal = false,
  userIntensity = 1.0,
} = {}) {
  const ui = Math.max(0, Math.min(1.5, Number(userIntensity) || 0));
  if (ui <= 0.001 || walking) {
    return { strength: 0, focusY: 0.44, bandHalf: 0.24, falloff: 0.24, maxBlurPx: 0 };
  }

  // Désactivé pendant la phase filaire de l'intro, puis apparaît doucement pendant la glissade finale
  if (introActive && !introReveal) {
    return { strength: 0, focusY: 0.44, bandHalf: 0.24, falloff: 0.24, maxBlurPx: 0 };
  }

  // Montée douce entre 12 m et 34 m (évite le flou au niveau rue), plein effet maquette de 34 m à 900 m,
  // puis allègement progressif en vue orbitale très haute (> 1 400 m) pour garder la carte lisible.
  const lowRamp = THREE.MathUtils.smoothstep(camY, 12, 34);
  const highEase = 1.0 - 0.48 * THREE.MathUtils.smoothstep(camY, 1200, 3200);
  const baseStrength = lowRamp * highEase * (introActive ? 0.65 : 1.0);
  const strength = Math.min(1.25, baseStrength * ui);

  // Vue rasante (pitch faible, comme Port de Beaurivage) → bande nette légèrement sous le centre (y=0.41)
  // pour garder le ponton/bateaux/plage ultra-nets et adoucir l'horizon lointain + le bord bas.
  // Vue plongeante (pitch élevé, comme survol bourg) → bande nette centrée (y=0.47).
  const pitchNorm = THREE.MathUtils.clamp((pitchRad - 0.12) / 0.85, 0, 1);
  const focusY = THREE.MathUtils.lerp(0.41, 0.48, pitchNorm);
  const bandHalf = THREE.MathUtils.lerp(0.18, 0.22, pitchNorm);
  const falloff = THREE.MathUtils.lerp(0.24, 0.28, pitchNorm);

  // Rayon bokeh proportionnel à l'effet (modéré pour rester photo-réaliste et jamais « flou baveux »)
  const distFactor = 0.88 + 0.16 * THREE.MathUtils.smoothstep(camDist, 120, 700);
  const maxBlurPx = 5.4 * distFactor;

  return { strength, focusY, bandHalf, falloff, maxBlurPx };
}

/**
 * Crée le pipeline post-traitement Tilt-Shift natif (1 RenderTarget HDR + 1 triangle plein écran).
 */
export function createTiltShiftPost(renderer, {
  integrated = false,
  enabled = true,
  intensity = 1.0,
} = {}) {
  const isWebGL2 = Boolean(renderer.capabilities?.isWebGL2);
  const hasHalfFloat = Boolean(
    isWebGL2
    && (renderer.extensions?.has?.('EXT_color_buffer_half_float') || renderer.extensions?.has?.('EXT_color_buffer_float')),
  );

  const bufSize = new THREE.Vector2();
  renderer.getDrawingBufferSize(bufSize);
  const initW = Math.max(1, bufSize.x);
  const initH = Math.max(1, bufSize.y);

  const rt = new THREE.WebGLRenderTarget(initW, initH, {
    type: hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
    samples: (!integrated && isWebGL2) ? 4 : 0,
  });

  // Triangle plein écran unique (3 sommets couvrant [-1,3] × [-1,3], sans couture diagonale)
  const triGeo = new THREE.BufferGeometry();
  triGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  triGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

  const uniforms = {
    tDiffuse: { value: rt.texture },
    uTexel: { value: new THREE.Vector2(1 / initW, 1 / initH) },
    uFocusY: { value: 0.43 },
    uBandHalf: { value: 0.20 },
    uFalloff: { value: 0.26 },
    uMaxBlurPx: { value: 5.4 },
    uStrength: { value: enabled ? intensity : 0 },
    uVibrance: { value: 0.14 },
    uVignette: { value: 0.13 },
  };

  const postMat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: true,
  });

  const postScene = new THREE.Scene();
  const postMesh = new THREE.Mesh(triGeo, postMat);
  postMesh.frustumCulled = false;
  postScene.add(postMesh);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let isEnabled = Boolean(enabled);
  let userIntensity = Number.isFinite(intensity) ? intensity : 1.0;
  let smoothStrength = isEnabled ? userIntensity : 0;
  let smoothFocusY = 0.43;

  const ensureSize = () => {
    renderer.getDrawingBufferSize(bufSize);
    const w = Math.max(1, Math.round(bufSize.x));
    const h = Math.max(1, Math.round(bufSize.y));
    if (rt.width !== w || rt.height !== h) {
      rt.setSize(w, h);
      uniforms.uTexel.value.set(1 / w, 1 / h);
    }
  };

  const update = (ctx, dtMs = 16) => {
    if (!isEnabled) {
      smoothStrength = 0;
      uniforms.uStrength.value = 0;
      return;
    }
    const target = computeAdaptiveTiltShift({ ...ctx, userIntensity });
    const k = 1 - Math.exp(-Math.min(dtMs, 60) / 140);
    smoothStrength += (target.strength - smoothStrength) * k;
    smoothFocusY += (target.focusY - smoothFocusY) * k;

    const pr = renderer.getPixelRatio() || 1;
    uniforms.uStrength.value = smoothStrength;
    uniforms.uFocusY.value = smoothFocusY;
    uniforms.uBandHalf.value = target.bandHalf;
    uniforms.uFalloff.value = target.falloff;
    uniforms.uMaxBlurPx.value = target.maxBlurPx * pr;
    // 07/12/2026 : flou 16 points bruité (« pixelisé ») coupé dans ce rendu de secours ; le flou lisse gaussien
    // est fait par lakePostComposer.js dès qu'il est prêt. L'étalonnage (vibrance, vignettage) reste actif.
    uniforms.uMaxBlurPx.value = 0;
  };

  const render = (scene, camera) => {
    if (!isEnabled || uniforms.uStrength.value <= 0.005 || renderer.xr?.isPresenting) {
      renderer.render(scene, camera);
      return;
    }
    ensureSize();
    const prevTarget = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(prevTarget);
      renderer.render(postScene, postCam);
    } catch {
      renderer.setRenderTarget(prevTarget);
      renderer.render(scene, camera);
    }
  };

  const setEnabled = v => {
    isEnabled = Boolean(v);
    if (!isEnabled) {
      smoothStrength = 0;
      uniforms.uStrength.value = 0;
    }
  };

  const setIntensity = v => {
    userIntensity = THREE.MathUtils.clamp(Number(v) || 0, 0, 1.5);
  };

  const dispose = () => {
    rt.dispose();
    triGeo.dispose();
    postMat.dispose();
  };

  return {
    render,
    update,
    setEnabled,
    setIntensity,
    isEnabled: () => isEnabled,
    getIntensity: () => userIntensity,
    getState: () => ({
      enabled: isEnabled,
      intensity: userIntensity,
      strength: +uniforms.uStrength.value.toFixed(3),
      focusY: +uniforms.uFocusY.value.toFixed(3),
      maxBlurPx: +uniforms.uMaxBlurPx.value.toFixed(2),
      hdr: hasHalfFloat,
      samples: rt.samples,
    }),
    dispose,
  };
}
