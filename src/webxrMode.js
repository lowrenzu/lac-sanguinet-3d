// Intégration WebXR unifiée (threejs-webxr) :
// - Mode VR immersif sur le lac entier (setupLakeVR) : rig local-floor, manettes XRControllerModelFactory,
//   vol libre au joystick + boost gâchette, sortie propre restaurant MapControls et HUD.
// - Mode AR « maquette sur table » (setupMaquetteXR) sur les 4 maquettes : échelle table (~1,15 m) par
//   échelle du rig XR (zéro modification des shaders monde vW), fond transparent passthrough en AR, repli VR.
// Le bouton .tool-pill n'apparaît dans #top-tools que si le navigateur/casque supporte la session WebXR.
import * as THREE from 'three';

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
    html body.xr-active :is(#ui, #top-tools, #zone-map-card, #pois, #bottom-bar, #hud-bottom, #sonar-box, #archeo-card, #profile-box, #tour-card, #src) {
      opacity: 0 !important;
      pointer-events: none !important;
    }
    html body #btn-xr.active {
      background: rgba(56, 189, 248, 0.24);
      color: #e0f2fe;
      box-shadow: inset 0 0 0 1px rgba(125, 211, 252, 0.42);
    }
  `;
  document.head.appendChild(st);
}

function createXrPill(topToolsEl, label, title) {
  if (!topToolsEl) return null;
  let btn = document.getElementById('btn-xr');
  if (btn) return btn;
  btn = document.createElement('button');
  btn.id = 'btn-xr';
  btn.type = 'button';
  btn.className = 'tool-pill';
  btn.title = title;
  btn.innerHTML = `${XR_ICON_SVG}<span>${label}</span>`;
  topToolsEl.appendChild(btn);
  return btn;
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

  let session = null;
  let btn = null;
  let controllersReady = false;
  let c0 = null, c1 = null;
  let savedCinemaClass = false;
  let savedNear = 5, savedFar = 140000;

  const initControllers = async () => {
    if (controllersReady) return;
    controllersReady = true;
    try {
      const { XRControllerModelFactory } = await import('three/addons/webxr/XRControllerModelFactory.js');
      const factory = new XRControllerModelFactory();
      const rayGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -18),
      ]);
      const rayMat = new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.6 });
      const attach = idx => {
        const ctrl = renderer.xr.getController(idx);
        ctrl.add(new THREE.Line(rayGeo, rayMat));
        ctrl.addEventListener('squeezestart', () => placeRigAt(homePos, homeTarget));
        xrRig.add(ctrl);
        const grip = renderer.xr.getControllerGrip(idx);
        grip.add(factory.createControllerModel(grip));
        xrRig.add(grip);
        return ctrl;
      };
      c0 = attach(0);
      c1 = attach(1);
    } catch {
      // Manettes facultatives si le modèle distant est indisponible
    }
  };

  const placeRigAt = (pos, target) => {
    xrRig.position.copy(pos);
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    xrRig.rotation.set(0, Math.atan2(-dx, -dz), 0);
  };

  const onSessionEnd = () => {
    if (!session) return;
    session = null;
    renderer.xr.setFoveation?.(0);
    savedPos.copy(xrRig.position);
    scene.remove(xrRig);
    if (camera.parent === xrRig) xrRig.remove(camera);
    scene.add(camera);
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
  };

  const toggleVR = async () => {
    if (session) {
      await session.end().catch(() => {});
      return;
    }
    if (!navigator.xr) return;
    try {
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local-floor');
      const s = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      session = s;
      s.addEventListener('end', onSessionEnd, { once: true });

      savedPos.copy(camera.position);
      savedTgt.copy(controls.target);
      savedNear = camera.near;
      savedFar = camera.far;
      savedCinemaClass = document.body.classList.contains('cinema-mode');
      if (savedCinemaClass) document.body.classList.remove('cinema-mode'); // évite le compositing CSS sur le miroir desktop en VR
      controls.enabled = false;
      placeRigAt(savedPos, savedTgt);
      camera.position.set(0, 0, 0);
      camera.rotation.set(0, 0, 0);
      xrRig.add(camera);
      scene.add(xrRig);
      await initControllers();
      await renderer.xr.setSession(s);
      // Fovéation matérielle WebXR : +25–35 % de marge GPU en casque 72/90 Hz (Quest / Vision Pro)
      renderer.xr.setFoveation?.(0.75);

      document.body.classList.add('xr-active');
      if (btn) {
        btn.classList.add('active');
        btn.querySelector('span').textContent = 'Quitter VR';
      }
      onEnter?.();
    } catch (err) {
      console.warn('[WebXR VR] Impossible de démarrer la session :', err);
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

  // Vol libre aux joysticks pendant une session VR active (dt en secondes)
  const step = dtSec => {
    if (!renderer.xr.isPresenting || !session) return;
    const xrCam = renderer.xr.getCamera();
    let moveX = 0, moveZ = 0, moveY = 0, turn = 0, boost = false, reset = false;
    for (const src of session.inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      const ax = gp.axes;
      const sx = Math.abs(ax[2] ?? ax[0] ?? 0) > 0.14 ? (ax[2] ?? ax[0] ?? 0) : 0;
      const sy = Math.abs(ax[3] ?? ax[1] ?? 0) > 0.14 ? (ax[3] ?? ax[1] ?? 0) : 0;
      if (src.handedness === 'right') {
        turn += sx;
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
    if (Math.abs(turn) > 0.01) xrRig.rotation.y -= turn * 1.45 * dtSec;
    const altScale = THREE.MathUtils.clamp(xrRig.position.y * 0.45, 35, 900);
    const speed = altScale * (boost ? 3.0 : 1.0) * dtSec;
    if (Math.abs(moveZ) > 0.01 || Math.abs(moveX) > 0.01) {
      xrCam.getWorldDirection(fwd);
      fwd.y = 0;
      if (fwd.lengthSq() > 1e-4) fwd.normalize();
      right.crossVectors(fwd, up).normalize();
      xrRig.position.addScaledVector(fwd, -moveZ * speed);
      xrRig.position.addScaledVector(right, moveX * speed);
    }
    if (Math.abs(moveY) > 0.01) {
      xrRig.position.y = THREE.MathUtils.clamp(xrRig.position.y + moveY * speed * 0.75, 14, 16000);
    }
    // Garde-fou : évite d'avertir c0/c1 inutilisés
    void c0; void c1;
  };

  return {
    step,
    get presenting() { return renderer.xr.isPresenting; },
    dispose() {
      if (session) session.end().catch(() => {});
      btn?.remove();
    },
  };
}

/**
 * Mode AR « maquette sur table » (avec repli VR) pour les 4 maquettes (gourgue, caton, ports, sanguinet).
 * Utilise l'échelle inverse du rig XR : la maquette apparaît à ~1,15 m de large sur la table réelle
 * sans modifier aucune coordonnée monde ni aucun shader.
 */
export function setupMaquetteXR({
  renderer,
  scene,
  camera,
  controls,
  getBounds,
  topToolsEl = document.getElementById('top-tools'),
}) {
  ensureXrStyles();

  const xrRig = new THREE.Group();
  xrRig.name = 'xr-maquette-rig';
  const savedPos = new THREE.Vector3();
  const savedTgt = new THREE.Vector3();
  let savedBg = null, savedFog = null, savedNear = 5, savedFar = 45000;
  let session = null;
  let mode = null; // 'immersive-ar' | 'immersive-vr'
  let btn = null;

  const onSessionEnd = () => {
    if (!session) return;
    session = null;
    scene.remove(xrRig);
    if (camera.parent === xrRig) xrRig.remove(camera);
    scene.add(camera);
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
  };

  const toggleXR = async () => {
    if (session) {
      await session.end().catch(() => {});
      return;
    }
    if (!navigator.xr || !mode) return;
    try {
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local-floor');
      const s = await navigator.xr.requestSession(mode, {
        optionalFeatures: ['local-floor', 'bounded-floor'],
      });
      session = s;
      s.addEventListener('end', onSessionEnd, { once: true });

      savedPos.copy(camera.position);
      savedTgt.copy(controls.target);
      savedBg = scene.background;
      savedFog = scene.fog;
      savedNear = camera.near;
      savedFar = camera.far;
      controls.enabled = false;

      const b = typeof getBounds === 'function' ? getBounds() : { cx: 0, cz: 0, span: 1500 };
      const worldScale = Math.max(200, b.span || 1500) / 1.15; // 1,15 m réels = largeur totale de la maquette
      xrRig.scale.setScalar(worldScale);
      xrRig.position.set(b.cx, -0.82 * worldScale, b.cz + 1.15 * worldScale);
      xrRig.rotation.set(0, 0, 0);

      camera.position.set(0, 0, 0);
      camera.rotation.set(0, 0, 0);
      camera.near = Math.max(0.04 * worldScale, 0.2);
      camera.far = Math.max(30 * worldScale, savedFar);
      camera.updateProjectionMatrix();
      xrRig.add(camera);
      scene.add(xrRig);

      if (mode === 'immersive-ar') {
        scene.background = null;
        scene.fog = null;
        renderer.setClearAlpha(0);
      }

      await renderer.xr.setSession(s);
      renderer.xr.setFoveation?.(0.75);
      document.body.classList.add('xr-active');
      if (btn) {
        btn.classList.add('active');
        btn.querySelector('span').textContent = mode === 'immersive-ar' ? 'Quitter AR' : 'Quitter VR';
      }
    } catch (err) {
      console.warn(`[WebXR ${mode}] Impossible de démarrer la session :`, err);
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
    get presenting() { return renderer.xr.isPresenting; },
    dispose() {
      if (session) session.end().catch(() => {});
      btn?.remove();
    },
  };
}
