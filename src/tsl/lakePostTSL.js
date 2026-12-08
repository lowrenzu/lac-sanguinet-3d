// Pipeline post-traitement TSL HDR (RenderPipeline, GTAONode 0.5x + Tilt-Shift maquette + BloomNode).
import * as THREE from 'three/webgpu';
import {
  Fn, pass, mrt, normalView, screenUV, uv, builtinAOContext,
  float, vec2, vec3, vec4, uniform, clamp, min, max, abs, dot, mix, smoothstep,
} from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import { computeAdaptiveTiltShift } from '../tiltShiftPost.js';
import { computeAdaptiveLakeBloom, shouldBypassPostComposer, stepGtaoAutoGuard } from '../lakePostComposer.js';

const DEFAULT_TILT_LOOK = {
  blurFrac: 0.011,
  band: 0.72,
  falloff: 1.3,
  bokeh: 0.55,
  vibrance: 0.2,
  vignette: 0.15,
  contrast: 0.07,
};

export function createLakePostTSL(renderer, scene, initialCamera, {
  integrated = false,
  isMobile = false,
  postEnabled = true,
  tiltIntensity = 1.0,
  bloomIntensity = 1.0,
  gtaoEnabled = null,
} = {}) {
  const canUseGtao = !integrated && !isMobile;
  let enabled = Boolean(postEnabled);
  let userTilt = THREE.MathUtils.clamp(Number.isFinite(tiltIntensity) ? tiltIntensity : 1.0, 0, 1.5);
  let userBloom = THREE.MathUtils.clamp(Number.isFinite(bloomIntensity) ? bloomIntensity : 1.0, 0, 1.5);
  let userGtao = gtaoEnabled == null ? canUseGtao : (Boolean(gtaoEnabled) && canUseGtao);

  let smoothTiltStrength = enabled ? userTilt : 0;
  let smoothFocusY = 0.43;
  let curBloom = { enabled: false, strength: 0, radius: 0.42, threshold: 1.08 };
  let curGtaoActive = false;
  const gtaoGuardState = { emaDt: 16.6, degraded: false, slowFrames: 0, fastFrames: 0 };

  const uGtaoStrength = uniform(userGtao ? 0.62 : 0.0);
  const uTiltStrength = uniform(smoothTiltStrength);
  const uFocusY = uniform(0.43);
  const uBandHalf = uniform(0.14);
  const uFalloff = uniform(0.32);
  const uBlurScale = uniform(1.0);
  const uVibrance = uniform(DEFAULT_TILT_LOOK.vibrance);
  const uVignette = uniform(DEFAULT_TILT_LOOK.vignette);
  const uContrast = uniform(DEFAULT_TILT_LOOK.contrast);

  let renderPipeline = null;
  let prePass = null;
  let aoPass = null;
  let aoContextNode = null;
  let pipelineHasAo = false;
  let scenePass = null;
  let bloomNode = null;
  let disposed = false;

  try {
    renderPipeline = new THREE.RenderPipeline(renderer);
    scenePass = pass(scene, initialCamera);

    if (canUseGtao) {
      try {
        prePass = pass(scene, initialCamera);
        prePass.setMRT(mrt({ output: normalView }));
        aoPass = ao(prePass.getTextureNode('depth'), prePass.getTextureNode(), initialCamera);
        aoPass.resolutionScale = 0.5;
        aoPass.radius.value = 0.42;
        aoPass.thickness.value = 1.0;
        aoPass.scale.value = 1.0;
        const aoFactor = mix(float(1.0), aoPass.getTextureNode().sample(screenUV).r, uGtaoStrength);
        aoContextNode = builtinAOContext(aoFactor);
        scenePass.contextNode = aoContextNode;
        pipelineHasAo = true;
      } catch {
        prePass = null;
        aoPass = null;
        aoContextNode = null;
      }
    }

    const sceneTex = scenePass.getTextureNode('output');

    // En WebGPU / TSL, screenUV.y = 0 en haut et 1 en bas : on inverse pour aligner 0=bas..1=haut sur uFocusY,
    // avec une zone nette élargie et un flou très modéré au premier plan (< uFocusY).
    const evalTiltCoc = Fn(([yFromBottom]) => {
      const isFg = yFromBottom.lessThan(uFocusY);
      const band = isFg.select(uBandHalf.mul(1.55), uBandHalf);
      const fall = isFg.select(max(uFalloff.mul(1.25), 0.06), max(uFalloff, 0.04));
      const fgWeight = isFg.select(float(0.32), float(1.0));
      const c = smoothstep(band, band.add(fall), abs(yFromBottom.sub(uFocusY)));
      return c.mul(c).mul(float(3.0).sub(c.mul(2.0))).mul(min(uTiltStrength, 1.25)).mul(fgWeight);
    });

    // Flou gaussien séparable à rayon variable par pixel en pleine résolution (0 px dans la bande nette)
    const cocDirNode = Fn(() => vec2(evalTiltCoc(float(1.0).sub(uv().y)).mul(uBlurScale)))();
    const blurPassNode = gaussianBlur(sceneTex, cocDirNode, 3, { resolutionScale: 1.0 });

    // Passe unifiée HDR : assainissement fireflies [0..14], composition Tilt-Shift, vibrance, contraste & vignette
    const safeClamp = rgb => min(max(rgb, vec3(0.0)), vec3(14.0));

    const gradedNode = Fn(() => {
      const baseUV = screenUV;
      const centerCol = safeClamp(sceneTex.sample(baseUV).rgb);
      const blurCol = safeClamp(blurPassNode.rgb);
      const coc = evalTiltCoc(float(1.0).sub(baseUV.y));
      const blurMask = smoothstep(0.0, 0.025, coc).mul(smoothstep(0.01, 0.06, uBlurScale));
      const col = mix(centerCol, blurCol, blurMask).toVar();

      const g = min(uTiltStrength, 1.0);
      const luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      const sat = max(max(col.r, col.g), col.b).sub(min(min(col.r, col.g), col.b));
      const vib = uVibrance.mul(g).mul(float(1.0).sub(clamp(sat.mul(1.4), 0.0, 1.0)));
      col.assign(mix(vec3(luma), col, float(1.0).add(vib)));

      // Contraste maquette autour du gris moyen + vignette douce
      col.assign(max(vec3(0.0), mix(col, col.mul(col.div(max(col.add(0.18), vec3(1e-4)))).mul(1.18), uContrast.mul(g))));
      const vc = baseUV.sub(vec2(0.5)).mul(vec2(1.08, 0.94));
      const vig = float(1.0).sub(uVignette.mul(g).mul(smoothstep(0.32, 0.86, vc.length())));
      col.mulAssign(vig);

      return vec4(col, 1.0);
    })();

    bloomNode = bloom(gradedNode, 0.12, 0.40, 1.06);
    renderPipeline.outputNode = gradedNode.add(bloomNode);
  } catch (err) {
    console.warn('[lakePostTSL] repli rendu direct:', err);
    renderPipeline = null;
  }

  const syncAoGraph = wantAo => {
    if (!renderPipeline || !scenePass || !aoContextNode) return;
    const next = Boolean(wantAo);
    if (pipelineHasAo === next) return;
    scenePass.contextNode = next ? aoContextNode : null;
    pipelineHasAo = next;
    renderPipeline.needsUpdate = true;
  };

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
    // Pendant toute l'animation d'ouverture (introActive), on reste en rendu direct ultra-fluide (zéro bascule MRT/post en plein vol)
    if (!enabled || introActive) {
      smoothTiltStrength = 0;
      curBloom = { enabled: false, strength: 0, radius: 0.42, threshold: 1.08 };
      curGtaoActive = false;
      uGtaoStrength.value = 0;
      uTiltStrength.value = 0;
      if (bloomNode) bloomNode.strength.value = 0;
      return;
    }

    const tsTarget = computeAdaptiveTiltShift({
      camY, camDist, pitchRad, walking, introActive, introReveal, userIntensity: userTilt,
    });
    const k = 1 - Math.exp(-Math.min(dtMs, 60) / 140);
    smoothTiltStrength += (tsTarget.strength - smoothTiltStrength) * k;
    smoothFocusY += (tsTarget.focusY - smoothFocusY) * k;

    curBloom = computeAdaptiveLakeBloom({
      hour, userBloom, introActive, introReveal, isLakeOnly,
    });

    curGtaoActive = Boolean(aoPass) && stepGtaoAutoGuard(dtMs, gtaoGuardState, {
      integrated, isMobile, isOrtho, introActive, userGtao,
    });

    const L = (typeof window !== 'undefined' && window.__tiltLook) || DEFAULT_TILT_LOOK;
    const hPx = Math.max(1, renderer.domElement?.height || innerHeight || 720);
    const blurPx = (tsTarget.maxBlurPx / 5.4) * (L.blurFrac ?? DEFAULT_TILT_LOOK.blurFrac) * hPx;
    const blurScale = smoothTiltStrength > 0.005 ? THREE.MathUtils.clamp(blurPx / 8.0, 0.0, 2.2) : 0.0;

    uTiltStrength.value = smoothTiltStrength;
    uFocusY.value = smoothFocusY;
    uBandHalf.value = tsTarget.bandHalf * (L.band ?? DEFAULT_TILT_LOOK.band);
    uFalloff.value = tsTarget.falloff * (L.falloff ?? DEFAULT_TILT_LOOK.falloff);
    uBlurScale.value = blurScale;
    uVibrance.value = L.vibrance ?? DEFAULT_TILT_LOOK.vibrance;
    uVignette.value = L.vignette ?? DEFAULT_TILT_LOOK.vignette;
    uContrast.value = L.contrast ?? DEFAULT_TILT_LOOK.contrast;
    uGtaoStrength.value = curGtaoActive ? 0.62 : 0.0;
    syncAoGraph(curGtaoActive);

    if (bloomNode) {
      bloomNode.strength.value = curBloom.enabled ? curBloom.strength : 0;
      bloomNode.radius.value = curBloom.radius;
      bloomNode.threshold.value = curBloom.threshold;
    }
  };

  const render = (activeScene, activeCamera) => {
    const xrPresenting = Boolean(renderer.xr?.isPresenting);
    if (!renderPipeline || disposed || shouldBypassPostComposer({
      xrPresenting,
      postEnabled: enabled,
      tiltStrength: smoothTiltStrength,
      bloomStrength: curBloom.strength,
      gtaoActive: curGtaoActive,
    })) {
      renderer.render(activeScene, activeCamera);
      return;
    }

    if (scenePass) {
      scenePass.scene = activeScene;
      scenePass.camera = activeCamera;
    }
    if (prePass) {
      prePass.scene = activeScene;
      prePass.camera = activeCamera;
    }
    if (aoPass) {
      aoPass.camera = activeCamera;
    }

    try {
      renderPipeline.render();
    } catch (err) {
      console.warn('[lakePostTSL render fallback]', err);
      renderer.render(activeScene, activeCamera);
    }
  };

  const setSize = () => {};

  const dispose = () => {
    disposed = true;
    renderPipeline?.dispose?.();
    renderPipeline = null;
  };

  // Préchauffe les pipelines GPU du post-traitement (avec et sans GTAO MRT) pendant l'écran de chargement :
  // supprime tout gel lors de la fin de l'intro ou de l'activation/désactivation du GTAO.
  const prewarm = (activeScene, activeCamera) => {
    if (!renderPipeline || disposed) return;
    try {
      if (scenePass) { scenePass.scene = activeScene; scenePass.camera = activeCamera; }
      if (prePass) { prePass.scene = activeScene; prePass.camera = activeCamera; }
      if (aoPass) { aoPass.camera = activeCamera; }
      uTiltStrength.value = Math.max(0.35, userTilt || 0.35);
      uBlurScale.value = 0.45;
      if (bloomNode) bloomNode.strength.value = 0.08;
      if (aoContextNode) {
        syncAoGraph(true);
        uGtaoStrength.value = 0.62;
        renderPipeline.render();
      }
      syncAoGraph(false);
      uGtaoStrength.value = 0.0;
      renderPipeline.render();
      if (aoContextNode && userGtao) {
        syncAoGraph(true);
      }
      uTiltStrength.value = 0;
      if (bloomNode) bloomNode.strength.value = 0;
    } catch (err) {
      console.warn('[lakePostTSL prewarm]', err);
    }
  };

  return {
    ready: Promise.resolve(renderPipeline),
    isReady: () => !disposed && Boolean(renderPipeline),
    canUseGtao: () => canUseGtao && Boolean(aoPass),
    prewarm,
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
      ready: !disposed && Boolean(renderPipeline),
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
      samples: 0,
      passes: renderPipeline ? ['PassNode', ...(curGtaoActive ? ['GTAONode'] : []), 'TiltShiftTSL', 'BloomNode'] : [],
    }),
    dispose,
  };
}
