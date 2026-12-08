// Intégration WebXR unifiée (threejs-webxr) :
// - Mode VR immersif sur le lac entier (setupLakeVR) : rig local-floor, manettes XRControllerModelFactory,
//   arc parabolique de téléportation sur le relief/eau, rotation discrète 30° anti-cinétose, sortie propre.
// - Mode AR « maquette sur table » (setupMaquetteXR) sur les 4 maquettes : hit-test table + réticule,
//   plateau rotatif/échelle aux manettes, dom-overlay Quitter/Replacer, XREstimatedLight, repli VR.
import * as THREE from 'three';

export const XR_SNAP_ANGLE_RAD = Math.PI / 6; // 30°
export const XR_SNAP_THRESHOLD = 0.65;
export const XR_SNAP_RELEASE = 0.30;

/**
 * Rotation discrète anti-cinétose (snap-turn) à hystérésis sur l'axe horizontal du stick droit.
 */
export function stepSnapTurn(axisX, state = { latched: false }, opts = {}) {
  const {
    angle = XR_SNAP_ANGLE_RAD,
    threshold = XR_SNAP_THRESHOLD,
    release = XR_SNAP_RELEASE,
  } = opts;
  const x = Number(axisX) || 0;
  const ax = Math.abs(x);
  const wasLatched = Boolean(state?.latched);
  let deltaYaw = 0;
  let latched = wasLatched;

  if (ax >= threshold) {
    if (!wasLatched) {
      deltaYaw = x > 0 ? -angle : angle;
      latched = true;
    }
  } else if (ax <= release) {
    latched = false;
  }

  if (state && typeof state === 'object') state.latched = latched;
  return { deltaYaw, latched };
}

/**
 * Calcule un arc de téléportation parabolique 3D et détecte son intersection exacte avec le sol ou l'eau.
 */
export function computeParabolicTeleportArc({
  origin,
  direction,
  speed = 28,
  gravity = 9.81,
  maxSteps = 32,
  stepDt = 0.14,
  sampleFloorY,
} = {}) {
  const ox = origin?.x ?? 0;
  const oy = origin?.y ?? 0;
  const oz = origin?.z ?? 0;
  let dx = direction?.x ?? 0;
  let dy = direction?.y ?? 0;
  let dz = direction?.z ?? -1;
  const len = Math.hypot(dx, dy, dz);
  if (len > 1e-6) {
    dx /= len;
    dy /= len;
    dz /= len;
  } else {
    dx = 0;
    dy = 0;
    dz = -1;
  }

  const effSpeed = Math.max(speed, Math.min(180, speed + Math.max(0, oy - 25) * 0.65));
  const vx = dx * effSpeed;
  const vy = dy * effSpeed;
  const vz = dz * effSpeed;

  const getFloor = typeof sampleFloorY === 'function' ? sampleFloorY : () => 0;
  const points = [];
  let prevX = ox;
  let prevY = oy;
  let prevZ = oz;
  let prevFloorY = getFloor(ox, oz);

  for (let i = 0; i <= maxSteps; i++) {
    const t = i * stepDt;
    const x = ox + vx * t;
    const y = oy + vy * t - 0.5 * gravity * t * t;
    const z = oz + vz * t;
    const floorY = getFloor(x, z);

    if (i === 0) {
      points.push(new THREE.Vector3(x, y, z));
      if (y <= floorY) return { hit: null, points };
    } else if (y <= floorY) {
      const prevDelta = prevY - prevFloorY;
      const curDelta = y - floorY;
      const denom = prevDelta - curDelta;
      const alpha = denom > 1e-6 ? THREE.MathUtils.clamp(prevDelta / denom, 0, 1) : 1;
      const hitX = THREE.MathUtils.lerp(prevX, x, alpha);
      const hitZ = THREE.MathUtils.lerp(prevZ, z, alpha);
      const hitY = getFloor(hitX, hitZ);
      points.push(new THREE.Vector3(hitX, hitY, hitZ));
      return { hit: { x: hitX, y: hitY, z: hitZ }, points };
    } else {
      points.push(new THREE.Vector3(x, y, z));
    }

    prevX = x;
    prevY = y;
    prevZ = z;
    prevFloorY = floorY;
  }

  return { hit: null, points };
}

/**
 * Calcule l'altitude de base du rig XR en référentiel local-floor (sans double-compter la taille de l'utilisateur).
 */
export function computeVrFloorY(x, z, { sampleSurfaceYAt = null, getWaterY = () => 0, floorOffset = 0.15 } = {}) {
  const waterY = typeof getWaterY === 'function' ? (getWaterY() ?? 0) : 0;
  const surfY = typeof sampleSurfaceYAt === 'function' ? sampleSurfaceYAt(x, z) : waterY;
  return Math.max(waterY + floorOffset, Number.isFinite(surfY) ? surfY : waterY);
}

/**
 * Calcule l'échelle inverse et la pose du rig XR pour poser une maquette sur table en AR/VR.
 */
export function computeMaquetteRigTransform({
  cx = 0,
  cz = 0,
  span = 1500,
  tableWidthM = 1.15,
  tableHeightM = 0.82,
  viewDistM = 1.15,
  scaleFactor = 1.0,
  yawRad = 0,
  placePos = null,
} = {}) {
  const clampedScale = THREE.MathUtils.clamp(Number(scaleFactor) || 1, 0.35, 3.0);
  const worldScale = Math.max(200, span || 1500) / (tableWidthM * clampedScale);
  const px = placePos?.x ?? 0;
  const py = placePos?.y ?? tableHeightM;
  const pz = placePos?.z ?? -viewDistM;
  const sin = Math.sin(yawRad);
  const cos = Math.cos(yawRad);
  const rx = px * cos + pz * sin;
  const rz = -px * sin + pz * cos;
  return {
    worldScale,
    position: {
      x: cx - worldScale * rx,
      y: -worldScale * py,
      z: cz - worldScale * rz,
    },
    rotationY: yawRad,
  };
}

/**
 * Indique s'il faut charger le module WebXR (support navigateur OU paramètre ?xr=1).
 */
export function shouldLoadWebXR(nav, search = '') {
  if (nav && 'xr' in nav) return true;
  return new URLSearchParams(search || '').get('xr') === '1';
}

const XR_ICON_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="2" y="6" width="20" height="12" rx="3"/>' +
  '<circle cx="8.5" cy="12" r="2.2"/><circle cx="15.5" cy="12" r="2.2"/>' +
  '<path d="M10.7 12c.4-.8 2.2-.8 2.6 0"/></svg>';

let xrCssInjected = false;
function ensureXrStyles() {
  if (xrCssInjected || typeof document === 'undefined') return;
  xrCssInjected = true;
  const st = document.createElement('style');
  st.id = 'lac-webxr-css';
  st.textContent = `
    html body.xr-active :is(#ui, #top-tools, #pt-dock, #visite-walk-fab, #site-nav-wrap, #walk-hud, #sb-hud, #zone-map-card, #pois, #bottom-bar, #hud-bottom, #sonar-box, #archeo-card, #profile-box, #tour-card, #src) {
      opacity: 0 !important;
      pointer-events: none !important;
    }
    #btn-xr {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      font-weight: 400;
    }
    html body #btn-xr.active {
      background: rgba(56, 189, 248, 0.24);
      color: #e0f2fe;
      box-shadow: inset 0 0 0 1px rgba(125, 211, 252, 0.42);
    }
    .xr-dom-overlay {
      display: none;
      position: fixed;
      left: 50%;
      bottom: max(18px, env(safe-area-inset-bottom));
      transform: translateX(-50%);
      z-index: 90;
      align-items: center;
      gap: 6px;
      padding: 6px;
      border-radius: 10px;
      background: rgba(11, 17, 27, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.14);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      box-shadow: 0 18px 42px rgba(2, 6, 14, 0.55);
    }
    .xr-dom-overlay.active {
      display: flex;
    }
    .xr-dom-overlay button {
      height: 34px;
      padding: 0 12px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.06);
      color: rgba(236, 242, 249, 0.92);
      font: 400 12px/1 'IBM Plex Sans', system-ui, sans-serif;
      cursor: pointer;
    }
    .xr-dom-overlay button.primary {
      background: rgba(255, 255, 255, 0.92);
      color: #0b111b;
      border-color: transparent;
    }
  `;
  document.head.appendChild(st);
}

function createXrPill(topToolsEl, label, title) {
  let btn = document.getElementById('btn-xr');
  if (btn) return btn;
  const mountEl = document.querySelector('#pt-dock .ptd-tools') || topToolsEl;
  if (!mountEl) return null;
  btn = document.createElement('button');
  btn.id = 'btn-xr';
  btn.type = 'button';
  btn.className = mountEl.classList.contains('ptd-tools') ? 'ua-tool-btn' : 'ua-tool-btn tool-pill';
  btn.title = title;
  btn.innerHTML = `${XR_ICON_SVG}<span>${label}</span>`;
  mountEl.appendChild(btn);
  return btn;
}

function flashBtnHint(btn, message, restoreLabel) {
  if (!btn) return;
  const span = btn.querySelector('span');
  if (!span) return;
  clearTimeout(btn._xrHintTimer);
  span.textContent = message;
  btn._xrHintTimer = setTimeout(() => {
    if (!btn.classList.contains('active')) span.textContent = restoreLabel;
  }, 2800);
}

/**
 * Mode VR immersif pour le lac entier (index.html / src/main.js).
 */
export function setupLakeVR({
  renderer,
  scene,
  camera,
  controls,
  topToolsEl = document.getElementById('top-tools'),
  homePos = new THREE.Vector3(6480, 1180, -960),
  homeTarget = new THREE.Vector3(3820, 0, -1060),
  sampleSurfaceYAt = null,
  getWaterY = () => 0,
  beforeEnter = null,
  onEnter = null,
  onExit = null,
}) {
  ensureXrStyles();

  const xrRig = new THREE.Group();
  xrRig.name = 'xr-lake-rig';
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const savedPos = new THREE.Vector3();
  const savedTgt = new THREE.Vector3();
  const xrRayOrigin = new THREE.Vector3();
  const xrRayDir = new THREE.Vector3();
  const xrTmpMat = new THREE.Matrix4();

  const ARC_SEGMENTS = 32;
  const arcPositions = new Float32Array((ARC_SEGMENTS + 1) * 3);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
  arcGeo.setDrawRange(0, 0);
  const arcMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  const teleportArc = new THREE.Line(arcGeo, arcMat);
  teleportArc.name = 'XRTeleportArc';
  teleportArc.visible = false;
  teleportArc.frustumCulled = false;

  const teleportMarkerGeo = new THREE.RingGeometry(0.45, 0.72, 28);
  teleportMarkerGeo.rotateX(-Math.PI / 2);
  const teleportMarkerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const teleportMarker = new THREE.Mesh(teleportMarkerGeo, teleportMarkerMat);
  teleportMarker.name = 'XRTeleportMarker';
  teleportMarker.visible = false;
  teleportMarker.raycast = () => {};

  const snapState = { latched: false };
  const sampleFloorY = (x, z) => computeVrFloorY(x, z, { sampleSurfaceYAt, getWaterY });

  let session = null;
  let btn = null;
  let controllersReady = false;
  let handsReady = false;
  let rayGeo = null;
  let rayMat = null;
  let c0 = null;
  let c1 = null;
  let selectingCtrl = null;
  let pendingTeleport = null;
  let savedCamParent = null;
  let savedCinemaClass = false;
  let savedNear = 5;
  let savedFar = 140000;

  const placeRigAt = (pos, target) => {
    const floorY = sampleFloorY(pos.x, pos.z);
    xrRig.position.set(pos.x, Math.max(pos.y, floorY), pos.z);
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    xrRig.rotation.set(0, Math.atan2(-dx, -dz), 0);
  };

  const hideTeleportVisuals = () => {
    teleportMarker.visible = false;
    teleportArc.visible = false;
    arcGeo.setDrawRange(0, 0);
    pendingTeleport = null;
  };

  const initControllers = async () => {
    if (!controllersReady) {
      controllersReady = true;
      try {
        const { XRControllerModelFactory } = await import('three/addons/webxr/XRControllerModelFactory.js');
        const factory = new XRControllerModelFactory();
        rayGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0, -24),
        ]);
        rayMat = new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.65 });
        const attach = idx => {
          const ctrl = renderer.xr.getController(idx);
          ctrl.name = `XRController_${idx}`;
          ctrl.add(new THREE.Line(rayGeo, rayMat));
          ctrl.addEventListener('selectstart', () => {
            selectingCtrl = ctrl;
          });
          ctrl.addEventListener('selectend', () => {
            if (selectingCtrl === ctrl && pendingTeleport) {
              // Référentiel local-floor : WebXR applique déjà la taille physique réelle de l'utilisateur
              xrRig.position.set(pendingTeleport.x, pendingTeleport.y, pendingTeleport.z);
            }
            if (selectingCtrl === ctrl) selectingCtrl = null;
            hideTeleportVisuals();
          });
          ctrl.addEventListener('squeezestart', () => placeRigAt(homePos, homeTarget));
          xrRig.add(ctrl);
          const grip = renderer.xr.getControllerGrip(idx);
          grip.name = `XRControllerGrip_${idx}`;
          grip.add(factory.createControllerModel(grip));
          xrRig.add(grip);
          return ctrl;
        };
        c0 = attach(0);
        c1 = attach(1);
      } catch {
        // Manettes facultatives si le modèle distant est indisponible
      }
    }
    if (!handsReady) {
      handsReady = true;
      try {
        const { XRHandModelFactory } = await import('three/addons/webxr/XRHandModelFactory.js');
        const handFactory = new XRHandModelFactory();
        for (const idx of [0, 1]) {
          const hand = renderer.xr.getHand(idx);
          hand.name = `XRHand_${idx}`;
          hand.add(handFactory.createHandModel(hand, 'spheres'));
          xrRig.add(hand);
        }
      } catch {
        // Suivi des mains facultatif selon le navigateur/casque
      }
    }
  };

  const onSessionEnd = () => {
    if (!session) return;
    session = null;
    selectingCtrl = null;
    snapState.latched = false;
    hideTeleportVisuals();
    scene.remove(teleportMarker);
    scene.remove(teleportArc);
    renderer.xr.setFoveation?.(0);
    savedPos.copy(xrRig.position);
    scene.remove(xrRig);
    if (camera.parent === xrRig) xrRig.remove(camera);
    if (savedCamParent && camera.parent !== savedCamParent) savedCamParent.add(camera);
    savedCamParent = null;
    camera.position.copy(savedPos);
    camera.near = savedNear;
    camera.far = savedFar;
    camera.updateProjectionMatrix();
    controls.target.copy(savedTgt);
    controls.enabled = true;
    controls.update();
    document.body.classList.remove('xr-active');
    if (savedCinemaClass) document.body.classList.add('cinema-mode');
    if (btn) {
      btn.classList.remove('active');
      btn.querySelector('span').textContent = 'VR';
    }
    onExit?.();
    window.dispatchEvent(new Event('resize'));
  };

  const toggleVR = async () => {
    if (session) {
      await session.end().catch(() => {});
      return;
    }
    const supported = Boolean(navigator.xr)
      && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
    if (!supported) {
      console.info('[WebXR VR] Aucun casque ou runtime WebXR détecté.');
      flashBtnHint(btn, 'Casque VR requis', 'VR');
      return;
    }
    try {
      beforeEnter?.();
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local-floor');
      const s = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      session = s;
      s.addEventListener('end', onSessionEnd, { once: true });

      savedCamParent = camera.parent;
      savedPos.copy(camera.position);
      savedTgt.copy(controls.target);
      savedNear = camera.near;
      savedFar = camera.far;
      savedCinemaClass = document.body.classList.contains('cinema-mode');
      if (savedCinemaClass) document.body.classList.remove('cinema-mode');
      controls.enabled = false;
      placeRigAt(savedPos, savedTgt);
      camera.position.set(0, 0, 0);
      camera.rotation.set(0, 0, 0);
      xrRig.add(camera);
      scene.add(xrRig);
      scene.add(teleportMarker);
      scene.add(teleportArc);
      await initControllers();
      await renderer.xr.setSession(s);
      // Fovéation matérielle WebXR : +25–35 % de marge GPU en casque 72/90 Hz
      renderer.xr.setFoveation?.(0.75);

      document.body.classList.add('xr-active');
      if (btn) {
        btn.classList.add('active');
        btn.querySelector('span').textContent = 'Quitter VR';
      }
      onEnter?.();
    } catch (err) {
      if (err?.name === 'NotSupportedError' || err?.name === 'SecurityError' || err?.name === 'AbortError') {
        console.info('[WebXR VR] Session indisponible ou annulée :', err.message || err.name);
        flashBtnHint(btn, 'Casque VR requis', 'VR');
      } else {
        console.warn('[WebXR VR] Impossible de démarrer la session :', err);
      }
    }
  };

  const probe = async () => {
    const forceUi = new URLSearchParams(location.search).get('xr') === '1';
    const ok = forceUi || (Boolean(navigator.xr) && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false));
    if (!ok) return;
    renderer.xr.enabled = true;
    btn = createXrPill(topToolsEl, 'VR', 'Explorer le lac en réalité virtuelle (WebXR)');
    if (btn) btn.addEventListener('click', toggleVR);
  };
  probe();

  // Vol libre aux joysticks + rotation discrète 30° + arc parabolique de téléportation (dt en secondes)
  const step = dtSec => {
    if (!renderer.xr.isPresenting || !session) return;
    if (selectingCtrl) {
      xrTmpMat.identity().extractRotation(selectingCtrl.matrixWorld);
      xrRayOrigin.setFromMatrixPosition(selectingCtrl.matrixWorld);
      xrRayDir.set(0, 0, -1).applyMatrix4(xrTmpMat);
      const { hit, points } = computeParabolicTeleportArc({
        origin: xrRayOrigin,
        direction: xrRayDir,
        maxSteps: ARC_SEGMENTS,
        sampleFloorY,
      });
      const count = Math.min(points.length, ARC_SEGMENTS + 1);
      for (let i = 0; i < count; i++) {
        arcPositions[i * 3] = points[i].x;
        arcPositions[i * 3 + 1] = points[i].y;
        arcPositions[i * 3 + 2] = points[i].z;
      }
      arcGeo.attributes.position.needsUpdate = true;
      arcGeo.setDrawRange(0, count);
      arcMat.color.setHex(hit ? 0x38bdf8 : 0x94a3b8);
      teleportArc.visible = count > 1;
      if (hit) {
        const scale = THREE.MathUtils.clamp(xrRig.position.distanceTo(hit) * 0.03, 0.8, 12);
        teleportMarker.position.set(hit.x, hit.y + 0.12, hit.z);
        teleportMarker.scale.setScalar(scale);
        teleportMarker.visible = true;
        pendingTeleport = hit;
      } else {
        teleportMarker.visible = false;
        pendingTeleport = null;
      }
    }

    const xrCam = renderer.xr.getCamera();
    let moveX = 0;
    let moveZ = 0;
    let moveY = 0;
    let turnAxis = 0;
    let boost = false;
    let reset = false;
    for (const src of session.inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      const ax = gp.axes;
      const sx = Math.abs(ax[2] ?? ax[0] ?? 0) > 0.14 ? (ax[2] ?? ax[0] ?? 0) : 0;
      const sy = Math.abs(ax[3] ?? ax[1] ?? 0) > 0.14 ? (ax[3] ?? ax[1] ?? 0) : 0;
      if (src.handedness === 'right') {
        turnAxis = ax[2] ?? ax[0] ?? 0;
        moveY -= sy;
      } else {
        moveX += sx;
        moveZ += sy;
      }
      if (gp.buttons[0]?.pressed) boost = true;
      if (gp.buttons[1]?.pressed && src.handedness === 'left') reset = true;
    }
    if (reset) {
      placeRigAt(homePos, homeTarget);
      return;
    }
    const { deltaYaw } = stepSnapTurn(turnAxis, snapState);
    if (deltaYaw !== 0) xrRig.rotation.y += deltaYaw;

    const altScale = THREE.MathUtils.clamp(Math.max(0, xrRig.position.y) * 0.45, 22, 900);
    const speed = altScale * (boost ? 3.0 : 1.0) * dtSec;
    if (Math.abs(moveZ) > 0.01 || Math.abs(moveX) > 0.01) {
      xrCam.getWorldDirection(fwd);
      fwd.y = 0;
      if (fwd.lengthSq() > 1e-4) fwd.normalize();
      right.crossVectors(fwd, up).normalize();
      xrRig.position.addScaledVector(fwd, -moveZ * speed);
      xrRig.position.addScaledVector(right, moveX * speed);
    }
    const minY = sampleFloorY(xrRig.position.x, xrRig.position.z);
    if (Math.abs(moveY) > 0.01) {
      xrRig.position.y = THREE.MathUtils.clamp(xrRig.position.y + moveY * speed * 0.75, minY, 16000);
    } else if (xrRig.position.y < minY) {
      xrRig.position.y = minY;
    }
    void c0;
    void c1;
  };

  return {
    step,
    get presenting() { return renderer.xr.isPresenting; },
    dispose() {
      if (session) session.end().catch(() => {});
      scene.remove(teleportMarker);
      scene.remove(teleportArc);
      teleportMarkerGeo.dispose();
      teleportMarkerMat.dispose();
      arcGeo.dispose();
      arcMat.dispose();
      rayGeo?.dispose();
      rayMat?.dispose();
      btn?.remove();
    },
  };
}

/**
 * Mode AR « maquette sur table » (avec repli VR) pour les 4 maquettes (gourgue, caton, ports, sanguinet).
 * Utilise l'échelle inverse du rig XR : la maquette apparaît à ~1,15 m de large sur la table réelle
 * avec hit-test AR, plateau rotatif/échelle et dom-overlay Quitter/Replacer.
 */
export function setupMaquetteXR({
  renderer,
  scene,
  camera,
  controls,
  getBounds,
  topToolsEl = document.getElementById('top-tools'),
  beforeEnter = null,
  onEnter = null,
  onExit = null,
}) {
  ensureXrStyles();

  const xrRig = new THREE.Group();
  xrRig.name = 'xr-maquette-rig';
  const savedPos = new THREE.Vector3();
  const savedTgt = new THREE.Vector3();
  const tmpHitVec = new THREE.Vector3();
  const tmpMat4 = new THREE.Matrix4();
  const arUp = new THREE.Vector3(0, 1, 0);

  const reticleGeo = new THREE.RingGeometry(0.14, 0.2, 32);
  reticleGeo.rotateX(-Math.PI / 2);
  const reticleMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const reticle = new THREE.Mesh(reticleGeo, reticleMat);
  reticle.name = 'ARTableReticle';
  reticle.visible = false;
  reticle.raycast = () => {};

  let overlayEl = null;
  let savedBg = null;
  let savedFog = null;
  let savedEnv = null;
  let savedCamParent = null;
  let savedNear = 5;
  let savedFar = 45000;
  let session = null;
  let mode = null; // 'immersive-ar' | 'immersive-vr'
  let btn = null;
  let xrLight = null;
  let hitTestSource = null;
  let localFloorRef = null;
  let placementActive = false;
  let placedPos = null;
  let scaleFactor = 1.0;
  let yawRad = 0;

  const applyMaquettePose = () => {
    const b = typeof getBounds === 'function' ? getBounds() : { cx: 0, cz: 0, span: 1500 };
    const tr = computeMaquetteRigTransform({
      cx: b.cx,
      cz: b.cz,
      span: b.span,
      scaleFactor,
      yawRad,
      placePos: placedPos,
    });
    xrRig.scale.setScalar(tr.worldScale);
    xrRig.position.set(tr.position.x, tr.position.y, tr.position.z);
    xrRig.rotation.set(0, tr.rotationY, 0);
    camera.near = Math.max(0.04 * tr.worldScale, 0.2);
    camera.far = Math.max(30 * tr.worldScale, savedFar);
    camera.updateProjectionMatrix();
    reticle.scale.setScalar(tr.worldScale);
  };

  const ensureOverlay = () => {
    if (overlayEl || typeof document === 'undefined') return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.className = 'xr-dom-overlay';
    overlayEl.innerHTML =
      '<button type="button" data-xr-act="place">Replacer</button>' +
      '<button type="button" class="primary" data-xr-act="exit">Quitter AR</button>';
    overlayEl.querySelector('[data-xr-act="place"]')?.addEventListener('click', () => {
      placementActive = !placementActive;
      reticle.visible = placementActive;
    });
    overlayEl.querySelector('[data-xr-act="exit"]')?.addEventListener('click', () => {
      session?.end().catch(() => {});
    });
    document.body.appendChild(overlayEl);
    return overlayEl;
  };

  const cleanupEstimatedLight = () => {
    if (!xrLight) return;
    scene.remove(xrLight);
    scene.environment = savedEnv;
    xrLight.dispose?.();
    xrLight = null;
  };

  const cleanupHitTest = () => {
    if (hitTestSource) {
      try { hitTestSource.cancel?.(); } catch { /* ignore */ }
      hitTestSource = null;
    }
    localFloorRef = null;
    placementActive = false;
    reticle.visible = false;
    scene.remove(reticle);
  };

  const onSessionEnd = () => {
    if (!session) return;
    session = null;
    cleanupHitTest();
    cleanupEstimatedLight();
    overlayEl?.classList.remove('active');
    renderer.xr.setFoveation?.(0);
    scene.remove(xrRig);
    if (camera.parent === xrRig) xrRig.remove(camera);
    if (savedCamParent && camera.parent !== savedCamParent) savedCamParent.add(camera);
    savedCamParent = null;
    camera.position.copy(savedPos);
    camera.near = savedNear;
    camera.far = savedFar;
    camera.updateProjectionMatrix();
    scene.background = savedBg;
    scene.fog = savedFog;
    renderer.setClearAlpha(1);
    controls.target.copy(savedTgt);
    controls.enabled = true;
    controls.update();
    document.body.classList.remove('xr-active');
    if (btn) {
      btn.classList.remove('active');
      btn.querySelector('span').textContent = mode === 'immersive-ar' ? 'AR' : 'VR';
    }
    onExit?.();
    window.dispatchEvent(new Event('resize'));
  };

  const toggleXR = async () => {
    if (session) {
      await session.end().catch(() => {});
      return;
    }
    const curLabel = mode === 'immersive-ar' ? 'AR' : 'VR';
    const supported = Boolean(navigator.xr) && Boolean(mode)
      && await navigator.xr.isSessionSupported(mode).catch(() => false);
    if (!supported) {
      console.info(`[WebXR ${mode || 'AR/VR'}] Aucun appareil WebXR compatible détecté.`);
      flashBtnHint(btn, 'AR/VR requis', curLabel);
      return;
    }
    try {
      beforeEnter?.();
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local-floor');
      const initOpts = {
        optionalFeatures: ['local-floor', 'bounded-floor', 'light-estimation', 'hit-test', 'dom-overlay'],
      };
      if (mode === 'immersive-ar') {
        initOpts.domOverlay = { root: ensureOverlay() };
      }
      const s = await navigator.xr.requestSession(mode, initOpts);
      session = s;
      s.addEventListener('end', onSessionEnd, { once: true });

      savedCamParent = camera.parent;
      savedPos.copy(camera.position);
      savedTgt.copy(controls.target);
      savedBg = scene.background;
      savedFog = scene.fog;
      savedEnv = scene.environment;
      savedNear = camera.near;
      savedFar = camera.far;
      placedPos = null;
      scaleFactor = 1.0;
      yawRad = 0;
      controls.enabled = false;

      applyMaquettePose();
      camera.position.set(0, 0, 0);
      camera.rotation.set(0, 0, 0);
      xrRig.add(camera);
      scene.add(xrRig);
      scene.add(reticle);

      s.addEventListener('select', () => {
        if (placementActive && reticle.visible) {
          tmpHitVec.copy(reticle.position);
          const worldScale = xrRig.scale.x || 1;
          // Convertit le point d'impact monde en position physique local-floor
          const dx = (tmpHitVec.x - xrRig.position.x) / worldScale;
          const dy = (tmpHitVec.y - xrRig.position.y) / worldScale;
          const dz = (tmpHitVec.z - xrRig.position.z) / worldScale;
          const sin = Math.sin(-yawRad);
          const cos = Math.cos(-yawRad);
          placedPos = {
            x: dx * cos + dz * sin,
            y: dy,
            z: -dx * sin + dz * cos,
          };
          applyMaquettePose();
          placementActive = false;
          reticle.visible = false;
        }
      });

      if (mode === 'immersive-ar') {
        scene.background = null;
        scene.fog = null;
        renderer.setClearAlpha(0);
        overlayEl?.classList.add('active');
        try {
          const viewerSpace = await s.requestReferenceSpace('viewer');
          localFloorRef = await s.requestReferenceSpace('local-floor');
          if (typeof s.requestHitTestSource === 'function') {
            hitTestSource = await s.requestHitTestSource({ space: viewerSpace });
            placementActive = true;
          }
        } catch {
          hitTestSource = null;
          placementActive = false;
        }
        try {
          const { XREstimatedLight } = await import('three/addons/webxr/XREstimatedLight.js');
          xrLight = new XREstimatedLight(renderer);
          xrLight.name = 'AREstimatedLight';
          xrLight.addEventListener('estimationstart', () => {
            scene.add(xrLight);
            if (xrLight.environment) scene.environment = xrLight.environment;
          });
          xrLight.addEventListener('estimationend', () => {
            scene.remove(xrLight);
            scene.environment = savedEnv;
          });
        } catch {
          xrLight = null;
        }
      }

      await renderer.xr.setSession(s);
      renderer.xr.setFoveation?.(0.75);
      document.body.classList.add('xr-active');
      if (btn) {
        btn.classList.add('active');
        btn.querySelector('span').textContent = mode === 'immersive-ar' ? 'Quitter AR' : 'Quitter VR';
      }
      onEnter?.();
    } catch (err) {
      cleanupHitTest();
      cleanupEstimatedLight();
      overlayEl?.classList.remove('active');
      if (err?.name === 'NotSupportedError' || err?.name === 'SecurityError' || err?.name === 'AbortError') {
        console.info(`[WebXR ${mode}] Session indisponible ou annulée :`, err.message || err.name);
        flashBtnHint(btn, 'AR/VR requis', curLabel);
      } else {
        console.warn(`[WebXR ${mode}] Impossible de démarrer la session :`, err);
      }
    }
  };

  const step = (dtSec = 0, xrFrame = null) => {
    if (!renderer.xr.isPresenting || !session) return;
    if (hitTestSource && localFloorRef && xrFrame && placementActive) {
      const results = xrFrame.getHitTestResults(hitTestSource);
      if (results.length > 0) {
        const pose = results[0].getPose(localFloorRef);
        if (pose) {
          tmpMat4.fromArray(pose.transform.matrix);
          const worldScale = xrRig.scale.x || 1;
          tmpHitVec.setFromMatrixPosition(tmpMat4).multiplyScalar(worldScale);
          tmpHitVec.applyAxisAngle(arUp, yawRad).add(xrRig.position);
          reticle.position.copy(tmpHitVec);
          reticle.visible = true;
        }
      } else {
        reticle.visible = false;
      }
    }

    let dYaw = 0;
    let dScale = 0;
    let reset = false;
    for (const src of session.inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      const ax = gp.axes;
      const sx = Math.abs(ax[2] ?? ax[0] ?? 0) > 0.16 ? (ax[2] ?? ax[0] ?? 0) : 0;
      const sy = Math.abs(ax[3] ?? ax[1] ?? 0) > 0.16 ? (ax[3] ?? ax[1] ?? 0) : 0;
      if (src.handedness === 'right') dYaw -= sx;
      else dScale -= sy;
      if (gp.buttons[1]?.pressed) reset = true;
    }
    if (reset) {
      placedPos = null;
      scaleFactor = 1.0;
      yawRad = 0;
      applyMaquettePose();
      return;
    }
    if (Math.abs(dYaw) > 0.01 || Math.abs(dScale) > 0.01) {
      yawRad += dYaw * 1.35 * dtSec;
      scaleFactor = THREE.MathUtils.clamp(scaleFactor * (1 + dScale * 0.85 * dtSec), 0.35, 3.0);
      applyMaquettePose();
    }
  };

  const probe = async () => {
    const forceUi = new URLSearchParams(location.search).get('xr') === '1';
    if (navigator.xr) {
      if (await navigator.xr.isSessionSupported('immersive-ar').catch(() => false)) mode = 'immersive-ar';
      else if (await navigator.xr.isSessionSupported('immersive-vr').catch(() => false)) mode = 'immersive-vr';
    }
    if (!mode && forceUi) mode = 'immersive-ar';
    if (!mode) return;
    renderer.xr.enabled = true;
    const isAR = mode === 'immersive-ar';
    btn = createXrPill(
      topToolsEl,
      isAR ? 'AR' : 'VR',
      isAR ? 'Poser la maquette sur une table en réalité augmentée (WebXR)' : 'Explorer la maquette en réalité virtuelle (WebXR)'
    );
    if (btn) btn.addEventListener('click', toggleXR);
  };
  probe();

  return {
    step,
    get presenting() { return renderer.xr.isPresenting; },
    dispose() {
      if (session) session.end().catch(() => {});
      cleanupHitTest();
      cleanupEstimatedLight();
      reticleGeo.dispose();
      reticleMat.dispose();
      overlayEl?.remove();
      btn?.remove();
    },
  };
}
