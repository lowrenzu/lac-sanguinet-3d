import * as THREE from 'three';

/**
 * Résolution stable, sans réallocation GPU en cours de navigation.
 *
 * Mesure (25/11, Intel Iris Xe / ANGLE D3D11) : chaque `setPixelRatio` + `setSize` réalloue la swapchain MSAA 4×
 * et gèle l'image 168–182 ms. L'ancien mode adaptatif changeait le ratio en pleine orbite → saccades visibles.
 *
 * Désormais :
 * - un ratio unique choisi au démarrage (GPU intégré / mobile : 1,0 ; GPU dédié : jusqu'à 1,5×) ;
 * - aucun redimensionnement pendant le mouvement ;
 * - filet de sécurité : si le GPU reste réellement saturé (< 25 i/s soutenus en mouvement), on abaisse d'un cran
 *   une seule fois, au prochain arrêt de caméra (le gel tombe alors sur une image immobile, donc invisible) ;
 * - `resize()` ne sert qu'au redimensionnement de la fenêtre.
 */
function detectIntegratedGPU(renderer) {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    return /intel|iris|uhd|hd graphics|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic/.test(name)
      && !/nvidia|geforce|quadro|rtx|radeon rx|arc a\d/.test(name);
  } catch {
    return false;
  }
}

export function createAdaptiveQuality({ renderer, composer = null, fxaaPass = null, camera }) {
  const dpr = window.devicePixelRatio || 1;
  const isMobile = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 768px), (pointer: coarse)').matches;
  const integrated = detectIntegratedGPU(renderer);
  // Sans MSAA 4× sur GPU intégré (lac entier), 1,55 Mpx reste ultra-rapide et net (~0.85 sur 1080p, 1.0 sur 1280×800)
  const cssPixels = Math.max(1, innerWidth * innerHeight);
  const hasAA = Boolean(renderer.getContextAttributes?.()?.antialias);
  const pixelBudget = hasAA ? 1150000 : 1550000;
  const integratedCap = Math.min(1.0, Math.sqrt(pixelBudget / cssPixels));
  const maxPR = integrated || isMobile
    ? Math.max(0.65, Math.min(dpr, Math.round(integratedCap * 20) / 20))
    : Math.min(dpr, 1.5);
  const floorPR = Math.max(0.60, Math.min(0.80, maxPR * 0.8));

  let curPR = maxPR;
  let appliedPR = 0;
  let ema = 16.6, slowStreak = 0, downgradePending = false, downgraded = false;
  let lastMoveT = 0, interacting = false;
  const lastPos = new THREE.Vector3(), lastQuat = new THREE.Quaternion();

  const apply = pr => {
    if (Math.abs(pr - appliedPR) < 1e-3) return;
    appliedPR = pr;
    renderer.setPixelRatio(pr);
    renderer.setSize(innerWidth, innerHeight, false);
    if (composer) {
      composer.setPixelRatio(pr);
      composer.setSize(innerWidth, innerHeight);
    }
    if (fxaaPass) {
      fxaaPass.material.uniforms.resolution.value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr));
    }
  };
  apply(curPR);

  const resize = () => { const c = appliedPR || curPR; appliedPR = 0; apply(c); };

  const frame = (dt, now, busy = false) => {
    const moved = camera.position.distanceToSquared(lastPos) > 1e-4 ||
      1 - Math.abs(camera.quaternion.dot(lastQuat)) > 1e-10;
    lastPos.copy(camera.position);
    lastQuat.copy(camera.quaternion);
    const active = moved || busy || interacting;
    if (active) lastMoveT = now;

    if (active) {
      // Ignore les pas de temps aberrants (onglet masqué, throttle de repos ~230 ms)
      if (dt > 0 && dt < 110) ema += (dt - ema) * 0.08;
      if (!downgraded && ema > 28) {
        if (++slowStreak > 45) downgradePending = true;    // ~1,5 s sous ~35 i/s en mouvement
      } else {
        slowStreak = Math.max(0, slowStreak - 2);
      }
      return;
    }

    // Caméra immobile depuis 0,45 s : seul moment où un changement de ratio est toléré
    if (downgradePending && now - lastMoveT > 450) {
      downgradePending = false;
      downgraded = true;
      curPR = Math.max(floorPR, Math.round((curPR - 0.20) / 0.1) * 0.1);
      apply(curPR);
    }
  };

  return {
    frame,
    resize,
    setInteracting: v => {
      interacting = v;
      if (v) lastMoveT = performance.now();
    },
    get state() {
      return {
        still: performance.now() - lastMoveT > 420, pixelRatio: appliedPR, prMove: curPR, prStill: curPR,
        integrated, ema: +ema.toFixed(1), downgraded,
      };
    },
  };
}
