import * as THREE from 'three';

/**
 * Vol de caméra cinématique partagé par la vue du lac et les 4 maquettes :
 * - Trajectoire en arc parabolique (légère prise d'altitude proportionnelle à la distance parcourue)
 * - Interpolation azimutale par le chemin angulaire le plus court (évite l'effet « corde raide » en rotation)
 * - Courbe d'accélération / atterrissage veloutée C2 (départ immédiat sans à-coup, freinage progressif)
 * - Interruption instantanée et sans rebond dès que l'utilisateur touche la souris, le pavé tactile ou la molette
 */
export function createSmoothFlight({ camera, controls, reducedMotion = false, minY = null }) {
  let state = null;
  const sph0 = new THREE.Spherical();
  const sph1 = new THREE.Spherical();
  const sphCur = new THREE.Spherical();
  const offTmp = new THREE.Vector3();
  const curTarget = new THREE.Vector3();
  const ftVec = new THREE.Vector3();
  const fpVec = new THREE.Vector3();
  const ttVec = new THREE.Vector3();
  const tpVec = new THREE.Vector3();
  const focusTgt = new THREE.Vector3();
  const focusPos = new THREE.Vector3();

  // Courbe quintique asymétrique : départ vif mais doux, atterrissage soyeux
  const easeVelvet = t => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const s = t * t * (3 - 2 * t);
    const q = 1 - Math.pow(1 - t, 4.2);
    return s * 0.30 + q * 0.70;
  };

  const restoreFov = () => {
    const wantFov = state?.baseFov;
    if (wantFov != null && Math.abs(camera.fov - wantFov) > 0.01) {
      camera.fov = wantFov;
      camera.updateProjectionMatrix();
    }
  };
  const cancel = () => {
    if (state) {
      restoreFov();
      state = null;
    }
  };
  controls.addEventListener('start', cancel);
  if (controls.domElement) {
    controls.domElement.addEventListener('wheel', cancel, { passive: true });
    controls.domElement.addEventListener('pointerdown', cancel, { passive: true });
  }

  /**
   * Lance un vol fluide vers (target, pos).
   * @param {THREE.Vector3} target - Point visé (ctl.target)
   * @param {THREE.Vector3} pos - Position finale de la caméra
   * @param {number} [durationMs] - Durée en ms (calculée automatiquement selon la distance si omise)
   * @param {object} [opts]
   * @param {number} [opts.arcScale=0.18] - Hauteur relative de l'arc parabolique
   * @param {number} [opts.maxArc=1500] - Plafond d'altitude ajoutée à mi-parcours (m)
   */
  const flyTo = (target, pos, durationMs = null, opts = {}) => {
    if (reducedMotion || durationMs === 0 || durationMs === 1) {
      controls.target.copy(target);
      camera.position.copy(pos);
      const prevDamp = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = prevDamp;
      state = null;
      return;
    }

    ftVec.copy(controls.target);
    fpVec.copy(camera.position);
    ttVec.copy(target);
    tpVec.copy(pos);

    const targetDist = Math.hypot(ttVec.x - ftVec.x, ttVec.z - ftVec.z);
    const camDist = fpVec.distanceTo(tpVec);
    const autoMs = THREE.MathUtils.clamp(440 + Math.sqrt(targetDist + camDist * 0.5) * 9.2, 480, 1080);
    const ms = durationMs != null ? Math.min(durationMs, 1100) : autoMs;

    sph0.setFromVector3(offTmp.copy(fpVec).sub(ftVec));
    sph1.setFromVector3(offTmp.copy(tpVec).sub(ttVec));
    sph0.makeSafe();
    sph1.makeSafe();

    let dTheta = sph1.theta - sph0.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));

    const arcScale = opts.arcScale ?? 0.19;
    const maxArc = opts.maxArc ?? 1450;
    const arcHeight = Math.min(targetDist * arcScale, maxArc);
    const fovPulse = targetDist > 1200 ? Math.min(2.4, (targetDist - 1200) * 0.0008) : 0;

    state = {
      elapsed: 0,
      ms,
      baseFov: camera.fov,
      r0: sph0.radius,
      r1: sph1.radius,
      p0: sph0.phi,
      p1: sph1.phi,
      th0: sph0.theta,
      dTheta,
      arcHeight,
      fovPulse,
    };
  };

  /**
   * Recentre et approche en douceur un point cliqué sur la scène 3D (clic simple ou double-clic).
   */
  const focusPoint = (point, { zoomFactor = 0.76, minDist = 65, maxDist = 2800, durationMs = null, maxArc = 600 } = {}) => {
    focusTgt.copy(point);
    offTmp.copy(camera.position).sub(controls.target);
    const curDist = offTmp.length();
    const nextDist = THREE.MathUtils.clamp(curDist * zoomFactor, minDist, Math.min(curDist, maxDist));
    offTmp.normalize().multiplyScalar(nextDist);
    // Garde un angle confortable au-dessus de l'horizon pour lire le relief autour du point cliqué
    offTmp.y = Math.max(offTmp.y, nextDist * 0.34);
    focusPos.copy(focusTgt).add(offTmp);
    flyTo(focusTgt, focusPos, durationMs, { arcScale: 0.14, maxArc });
  };

  /**
   * Avance l'animation d'un pas dtMs (en millisecondes). Retourne true si un vol était actif.
   */
  const step = dtMs => {
    if (!state) return false;
    state.elapsed += Math.min(Math.max(dtMs, 0), 64);
    const k = Math.min(state.elapsed / state.ms, 1);
    const e = easeVelvet(k);
    const eArc = 0.5 - 0.5 * Math.cos(Math.PI * k);

    curTarget.lerpVectors(ftVec, ttVec, e);
    const radius = state.r0 + (state.r1 - state.r0) * e + state.arcHeight * 0.35 * Math.sin(Math.PI * k);
    const phi = THREE.MathUtils.clamp(state.p0 + (state.p1 - state.p0) * e, 0.04, Math.PI * 0.96);
    const theta = state.th0 + state.dTheta * (0.35 * eArc + 0.65 * e);

    sphCur.set(Math.max(radius, controls.minDistance || 8), phi, theta);
    controls.target.copy(curTarget);
    camera.position.setFromSpherical(sphCur).add(curTarget);
    camera.position.y += state.arcHeight * Math.pow(Math.sin(Math.PI * k), 1.12);

    if (state.fovPulse > 0.02) {
      camera.fov = state.baseFov + state.fovPulse * Math.sin(Math.PI * k);
      camera.updateProjectionMatrix();
    }

    if (minY != null) {
      const floorY = typeof minY === 'function' ? minY() : minY;
      if (floorY != null && camera.position.y < floorY) camera.position.y = floorY;
    }

    // Coupe momentanément l'amortissement d'OrbitControls pour éviter tout glissement résiduel en fin de vol
    const prevDamp = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = prevDamp;

    if (k >= 1) {
      restoreFov();
      state = null;
    }
    return true;
  };

  return {
    flyTo,
    focusPoint,
    cancel,
    step,
    get active() { return state !== null; },
  };
}

/**
 * Onde lumineuse 3D concentrique déclenchée au clic sur un point du lac, de la berge ou d'un repère :
 * trois anneaux hydrographiques décalés + éclat central, 0 allocation en vol et 0 coût GPU au repos.
 */
export function createClickPing(scene) {
  const group = new THREE.Group();
  group.name = 'ClickPing3D';
  group.visible = false;
  group.renderOrder = 6;
  scene.add(group);

  const ringGeo = new THREE.RingGeometry(0.82, 1.0, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const coreGeo = new THREE.CircleGeometry(0.55, 28);
  coreGeo.rotateX(-Math.PI / 2);
  const stemGeo = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0], 3)
  );

  const rings = [0, 1, 2].map(() => {
    const mat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    group.add(mesh);
    return { mesh, mat };
  });

  const coreMat = new THREE.MeshBasicMaterial({
    color: '#f0f9ff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreMesh);

  const stemMat = new THREE.LineBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
  });
  const stemLine = new THREE.Line(stemGeo, stemMat);
  group.add(stemLine);

  let t0 = -1e9;
  const DURATION = 0.85; // secondes

  const trigger = (x, y, z, color = '#38bdf8') => {
    group.position.set(x, y + 0.35, z);
    for (const r of rings) r.mat.color.set(color);
    stemMat.color.set(color);
    t0 = performance.now() / 1000;
    group.visible = true;
  };

  const update = camera => {
    if (!group.visible) return;
    const age = performance.now() / 1000 - t0;
    if (age >= DURATION || age < 0) {
      group.visible = false;
      return;
    }
    const dist = camera.position.distanceTo(group.position);
    const baseScale = THREE.MathUtils.clamp(dist * 0.013, 1.8, 95);

    for (let i = 0; i < rings.length; i++) {
      const delay = i * 0.10;
      const u = THREE.MathUtils.clamp((age - delay) / (DURATION - delay), 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      rings[i].mesh.scale.setScalar(baseScale * (0.28 + ease * 2.35));
      rings[i].mat.opacity = u <= 0 ? 0 : Math.pow(1 - u, 1.85) * (0.82 - i * 0.16);
    }

    const coreFade = Math.pow(1 - Math.min(age / (DURATION * 0.65), 1), 2);
    coreMesh.scale.setScalar(baseScale * (0.36 + (1 - coreFade) * 0.25));
    coreMat.opacity = coreFade * 0.92;

    const stemFade = Math.sin(Math.min(age / (DURATION * 0.72), 1) * Math.PI);
    stemLine.scale.set(1, baseScale * (1.2 + (age / DURATION) * 1.6), 1);
    stemMat.opacity = Math.max(0, stemFade) * 0.68;
  };

  const dispose = () => {
    ringGeo.dispose();
    coreGeo.dispose();
    stemGeo.dispose();
    for (const r of rings) r.mat.dispose();
    coreMat.dispose();
    stemMat.dispose();
  };

  return { trigger, update, dispose, group };
}
