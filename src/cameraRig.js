// Rig caméra Three.js (threejs-camera) :
//   - PerspectiveCamera + OrthographicCamera synchronisées sans saut sur MapControls
//   - Préréglages d'objectifs (Grand-angle 48°, Cinéma 36°, Télé maquette 26°, Plan Orthographique)
//     avec compensation dolly-zoom (conserve la taille apparente du sujet à l'écran)
//   - near/far adaptatifs jusqu'en haute altitude (~5× plus de précision Z-buffer, zéro z-fighting)
//   - Gestionnaire unifié resize + viewOffset + updateProjectionMatrix()
import * as THREE from 'three';

export const CAMERA_LENSES = {
  wide:   { id: 'wide',   label: '48°',   fov: 48, ortho: false },
  cinema: { id: 'cinema', label: '36°',   fov: 36, ortho: false },
  tele:   { id: 'tele',   label: '26°',   fov: 26, ortho: false },
  ortho:  { id: 'ortho',  label: 'Ortho', fov: 36, ortho: true  },
};

/**
 * Calcule des plans near/far optimisés selon la hauteur sol (AGL) et le mode.
 * Réduit le ratio far/near en altitude (~5× de précision Z-buffer en plus ; le dôme Sky est collé à z=w).
 */
export function computeAdaptiveNearFar({ agl = 50, walking = false, sandboxDriving = false } = {}) {
  if (walking || sandboxDriving || agl < 22) {
    return { near: 0.25, far: 95000 };
  }
  if (agl < 85) {
    return { near: 0.75, far: 95000 };
  }
  if (agl < 260) {
    return { near: 2.0, far: 95000 };
  }
  if (agl < 700) {
    return { near: 4.5, far: 100000 };
  }
  if (agl < 1800) {
    return { near: 9.0, far: 110000 };
  }
  const near = Math.min(24, Math.max(10, agl * 0.008));
  return { near, far: 125000 };
}

/**
 * Calcule la nouvelle distance caméra->cible pour préserver la taille apparente du sujet
 * lors d'un changement de focale (effet dolly-zoom optique).
 */
export function computeDollyZoomDistance(curDist, fromFovDeg, toFovDeg, { minDist = 12, maxDist = 32000 } = {}) {
  if (!Number.isFinite(curDist) || curDist <= 0) return minDist;
  const t0 = Math.tan(THREE.MathUtils.degToRad(Math.max(5, Math.min(120, fromFovDeg)) * 0.5));
  const t1 = Math.tan(THREE.MathUtils.degToRad(Math.max(5, Math.min(120, toFovDeg)) * 0.5));
  const next = curDist * (t0 / Math.max(t1, 1e-4));
  return THREE.MathUtils.clamp(next, minDist, maxDist);
}

/**
 * Synchronise le frustum (left/right/top/bottom) d'une OrthographicCamera sur la PerspectiveCamera active.
 */
export function syncOrthoFromPerspective(orthoCam, perspCam, target, aspect) {
  const safeAspect = Math.max(0.2, Number(aspect) || 1);
  const dist = Math.max(12, perspCam.position.distanceTo(target));
  const halfH = dist * Math.tan(THREE.MathUtils.degToRad(perspCam.fov * 0.5));
  const halfW = halfH * safeAspect;
  orthoCam.left = -halfW;
  orthoCam.right = halfW;
  orthoCam.top = halfH;
  orthoCam.bottom = -halfH;
  orthoCam.near = -25000;
  orthoCam.far = 125000;
  orthoCam.zoom = 1;
  orthoCam.position.copy(perspCam.position);
  orthoCam.quaternion.copy(perspCam.quaternion);
  orthoCam.up.copy(perspCam.up);
  orthoCam.updateProjectionMatrix();
  orthoCam.updateMatrixWorld();
  return { halfW, halfH, dist };
}

/**
 * Crée le rig caméra unifié Perspective + Orthographic connecté à MapControls.
 */
export function createCameraRig({
  perspCam,
  controls,
  initialLens = 'wide',
  onChange = null,
}) {
  const orthoCam = new THREE.OrthographicCamera(-100, 100, 100, -100, -25000, 125000);
  orthoCam.name = 'OrthoPlanCamera';

  let activeLensId = CAMERA_LENSES[initialLens] ? initialLens : 'wide';
  let activeCam = perspCam;
  let lastOffsetX = 0;
  const _dir = new THREE.Vector3();

  const applyViewOffset = (w, h, offsetX) => {
    lastOffsetX = offsetX;
    const useOff = Math.abs(offsetX) > 0.25;
    if (useOff) {
      perspCam.setViewOffset(w, h, -offsetX, 0, w, h);
      orthoCam.setViewOffset(w, h, -offsetX, 0, w, h);
    } else {
      perspCam.clearViewOffset();
      orthoCam.clearViewOffset();
    }
    perspCam.updateProjectionMatrix();
    orthoCam.updateProjectionMatrix();
  };

  const syncPerspectiveFromOrtho = () => {
    const zoom = Math.max(0.05, orthoCam.zoom || 1);
    const curHalfH = Math.abs(orthoCam.top) / zoom;
    const wantDist = THREE.MathUtils.clamp(
      curHalfH / Math.tan(THREE.MathUtils.degToRad(perspCam.fov * 0.5)),
      controls.minDistance || 12,
      controls.maxDistance || 32000,
    );
    _dir.subVectors(orthoCam.position, controls.target);
    if (_dir.lengthSq() < 1e-4) _dir.set(0, 1, 0);
    _dir.normalize();
    perspCam.position.copy(controls.target).addScaledVector(_dir, wantDist);
    perspCam.quaternion.copy(orthoCam.quaternion);
    perspCam.up.copy(orthoCam.up);
    perspCam.updateMatrixWorld();
  };

  const setLens = (lensId, { preserveFraming = true } = {}) => {
    const spec = CAMERA_LENSES[lensId];
    if (!spec) return activeLensId;
    const prevSpec = CAMERA_LENSES[activeLensId];
    if (lensId === activeLensId) return activeLensId;

    const aspect = (typeof innerWidth !== 'undefined' && typeof innerHeight !== 'undefined' && innerHeight > 0)
      ? innerWidth / innerHeight
      : perspCam.aspect;

    if (spec.ortho) {
      syncOrthoFromPerspective(orthoCam, perspCam, controls.target, aspect);
      if (Math.abs(lastOffsetX) > 0.25 && typeof innerWidth !== 'undefined' && typeof innerHeight !== 'undefined') {
        orthoCam.setViewOffset(innerWidth, innerHeight, -lastOffsetX, 0, innerWidth, innerHeight);
        orthoCam.updateProjectionMatrix();
      }
      activeCam = orthoCam;
      controls.object = orthoCam;
      controls.update();
    } else {
      if (prevSpec.ortho) {
        perspCam.fov = spec.fov;
        perspCam.updateProjectionMatrix();
        syncPerspectiveFromOrtho();
        activeCam = perspCam;
        controls.object = perspCam;
      } else {
        const oldFov = perspCam.fov;
        if (preserveFraming && Math.abs(oldFov - spec.fov) > 0.1) {
          _dir.subVectors(perspCam.position, controls.target);
          const curDist = _dir.length();
          const nextDist = computeDollyZoomDistance(curDist, oldFov, spec.fov, {
            minDist: controls.minDistance || 12,
            maxDist: controls.maxDistance || 32000,
          });
          if (curDist > 1e-3) {
            perspCam.position.copy(controls.target).addScaledVector(_dir.multiplyScalar(1 / curDist), nextDist);
          }
        }
        perspCam.fov = spec.fov;
        perspCam.updateProjectionMatrix();
      }
      controls.update();
    }

    activeLensId = lensId;
    onChange?.(lensId, activeCam);
    return activeLensId;
  };

  const updateNearFar = ({ agl, walking = false, sandboxDriving = false } = {}) => {
    if (activeCam.isOrthographicCamera) return false;
    const { near, far } = computeAdaptiveNearFar({ agl, walking, sandboxDriving });
    const nearChanged = Math.abs(perspCam.near - near) / Math.max(perspCam.near, 0.05) > 0.08;
    const farChanged = Math.abs(perspCam.far - far) > 4000;
    if (!nearChanged && !farChanged) return false;
    perspCam.near = near;
    perspCam.far = far;
    perspCam.updateProjectionMatrix();
    return true;
  };

  const handleResize = (w, h, offsetX = 0) => {
    const safeW = Math.max(1, w);
    const safeH = Math.max(1, h);
    const aspect = safeW / safeH;
    perspCam.aspect = aspect;

    // Préserve la hauteur visible en mode orthographique tout en adaptant la largeur à l'aspect
    const halfH = Math.abs(orthoCam.top) || 100;
    orthoCam.left = -halfH * aspect;
    orthoCam.right = halfH * aspect;

    applyViewOffset(safeW, safeH, offsetX);
  };

  const ensurePerspective = () => {
    if (activeCam.isOrthographicCamera) setLens('wide', { preserveFraming: false });
    return perspCam;
  };

  return {
    perspCam,
    orthoCam,
    getActiveCamera: () => activeCam,
    getLens: () => activeLensId,
    isOrtho: () => activeCam.isOrthographicCamera === true,
    setLens,
    ensurePerspective,
    updateNearFar,
    applyViewOffset,
    handleResize,
  };
}
