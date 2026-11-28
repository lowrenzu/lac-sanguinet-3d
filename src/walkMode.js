import * as THREE from 'three';

/**
 * Mode « Balade à pied » (hauteur d'homme 1,72 m) + mini-carte radar ronde style Tidewater.
 * Navigation ZQSD / WASD / flèches + regard à la souris (clic-glissé), sans capture bloquante du curseur.
 */
export function createWalkMode({
  camera, controls, domElement,
  sampleSurfaceYAt, sampleSdfAt, getWaterY,
  onEnter, onExit,
}) {
  let active = false;
  let yaw = 0;
  let pitch = -0.04;
  let walkPhase = 0;
  let looking = false;
  let lastPtrX = 0, lastPtrY = 0;
  let savedCamPos = new THREE.Vector3();
  let savedTarget = new THREE.Vector3();
  const keys = new Set();

  // ---------- UI : bouton pilule + mini-carte radar ronde + bandeau d'aide ----------
  const style = document.createElement('style');
  style.textContent = `
    #walk-btn {
      position: fixed; bottom: 56px; left: 14px; z-index: 25;
      display: inline-flex; align-items: center; gap: 7px;
      padding: 8px 14px; border-radius: 999px; cursor: pointer;
      font: 600 12px/1 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      color: #e6f4fb; background: rgba(9, 20, 32, 0.80);
      border: 1px solid rgba(125, 211, 252, 0.28);
      backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.34);
      transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease;
    }
    #walk-btn:hover { border-color: rgba(56, 189, 248, 0.65); background: rgba(14, 34, 54, 0.90); transform: translateY(-1px); }
    #walk-btn.active {
      background: rgba(16, 185, 129, 0.28); border-color: rgba(52, 211, 153, 0.72); color: #ecfdf5;
    }
    #walk-hint {
      position: fixed; bottom: 58px; left: 166px; z-index: 25;
      padding: 6px 13px; border-radius: 999px; font: 500 11px/1.2 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      color: rgba(236, 248, 255, 0.92); background: rgba(9, 20, 32, 0.78);
      border: 1px solid rgba(125, 211, 252, 0.24); backdrop-filter: blur(12px);
      display: none; pointer-events: none; white-space: nowrap;
    }
    #walk-minimap {
      position: fixed; bottom: 20px; right: 18px; z-index: 26;
      width: 132px; height: 132px; border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.36);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.48), inset 0 0 14px rgba(0, 0, 0, 0.35);
      display: none; pointer-events: none; overflow: hidden;
      background: #0d3a4f;
    }
    body.walk-mode #sonar, body.walk-mode #sonar-box, body.walk-mode .sonar-box {
      opacity: 0 !important; pointer-events: none !important;
    }
  `;
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'walk-btn';
  btn.type = 'button';
  btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2"/><path d="M9 20l2-6 3 2v4"/><path d="M13 10l-3 1-2 4"/><path d="M13 10l3 2 2-1"/></svg><span>Balade à pied</span>`;
  document.body.appendChild(btn);

  const hint = document.createElement('div');
  hint.id = 'walk-hint';
  hint.innerHTML = '<b>ZQSD / WASD / Flèches</b> : marcher · <b>Shift</b> : courir · <b>Clic-glissé</b> : regarder · <b>Échap</b> : quitter';
  document.body.appendChild(hint);

  const mapCv = document.createElement('canvas');
  mapCv.id = 'walk-minimap';
  mapCv.width = mapCv.height = 132;
  document.body.appendChild(mapCv);
  const mapCtx = mapCv.getContext('2d');

  // Cache de la carte terrain autour du marcheur (redessiné tous les 8 m)
  const bgCv = document.createElement('canvas');
  bgCv.width = bgCv.height = 132;
  const bgCtx = bgCv.getContext('2d');
  let mapCenterX = 1e9, mapCenterZ = 1e9;
  const MAP_RADIUS_M = 140;

  function redrawMinimapBg(cx, cz) {
    const N = 132;
    const img = bgCtx.createImageData(N, N);
    const d = img.data;
    const half = N * 0.5;
    for (let py = 0; py < N; py++) {
      const dz = ((py - half) / half) * MAP_RADIUS_M;
      for (let px = 0; px < N; px++) {
        const dx = ((px - half) / half) * MAP_RADIUS_M;
        const p4 = (py * N + px) * 4;
        if (dx * dx + dz * dz > MAP_RADIUS_M * MAP_RADIUS_M) {
          d[p4 + 3] = 0;
          continue;
        }
        const sd = sampleSdfAt(cx + dx, cz + dz);
        let r, g, b;
        if (sd > 2.2) {
          // Eau du lac (turquoise près du bord -> bleu plus profond)
          const t = Math.min(1, sd / 45);
          r = Math.round(48 * (1 - t) + 16 * t);
          g = Math.round(168 * (1 - t) + 92 * t);
          b = Math.round(186 * (1 - t) + 134 * t);
        } else if (sd > -1.5) {
          // Ligne de rivage / écume / sable mouillé
          r = 216; g = 210; b = 182;
        } else if (sd > -22) {
          // Plage de sable clair
          r = 228; g = 212; b = 166;
        } else {
          // Pinède / terre ferme
          r = 74; g = 114; b = 62;
        }
        d[p4] = r; d[p4 + 1] = g; d[p4 + 2] = b; d[p4 + 3] = 255;
      }
    }
    bgCtx.putImageData(img, 0, 0);
    mapCenterX = cx;
    mapCenterZ = cz;
  }

  function renderMinimap(px, pz) {
    if (Math.hypot(px - mapCenterX, pz - mapCenterZ) > 8) {
      redrawMinimapBg(px, pz);
    }
    const N = 132, half = N * 0.5;
    const ox = ((px - mapCenterX) / MAP_RADIUS_M) * half;
    const oz = ((pz - mapCenterZ) / MAP_RADIUS_M) * half;

    mapCtx.clearRect(0, 0, N, N);
    mapCtx.drawImage(bgCv, -ox, -oz);

    // Cône de vision + curseur joueur centré
    const lookAngle = -yaw - Math.PI * 0.5;
    mapCtx.save();
    mapCtx.translate(half, half);
    mapCtx.rotate(lookAngle);
    const cone = mapCtx.createRadialGradient(0, 0, 4, 0, 0, 38);
    cone.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
    cone.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    mapCtx.fillStyle = cone;
    mapCtx.beginPath();
    mapCtx.moveTo(0, 0);
    mapCtx.arc(0, 0, 38, -0.45, 0.45);
    mapCtx.closePath();
    mapCtx.fill();

    // Flèche joueur
    mapCtx.fillStyle = '#fb923c';
    mapCtx.strokeStyle = '#ffffff';
    mapCtx.lineWidth = 1.6;
    mapCtx.beginPath();
    mapCtx.moveTo(9, 0);
    mapCtx.lineTo(-6, -5.5);
    mapCtx.lineTo(-3.5, 0);
    mapCtx.lineTo(-6, 5.5);
    mapCtx.closePath();
    mapCtx.fill();
    mapCtx.stroke();
    mapCtx.restore();

    // Repère Nord
    mapCtx.fillStyle = 'rgba(9, 20, 32, 0.78)';
    mapCtx.beginPath();
    mapCtx.arc(half, 12, 8.5, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.fillStyle = '#f8fafc';
    mapCtx.font = '700 9.5px system-ui, sans-serif';
    mapCtx.textAlign = 'center';
    mapCtx.textBaseline = 'middle';
    mapCtx.fillText('N', half, 12.5);
  }

  // ---------- Contrôles souris & clavier ----------
  const onPtrDown = e => {
    if (!active || e.button !== 0) return;
    looking = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
  };
  const onPtrMove = e => {
    if (!active || !looking) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    yaw -= dx * 0.0042;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0036, -1.05, 1.05);
  };
  const onPtrUp = () => { looking = false; };

  const onKeyDown = e => {
    if (!active) return;
    if (e.code === 'Escape') { exit(); return; }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  };
  const onKeyUp = e => keys.delete(e.code);

  domElement.addEventListener('pointerdown', onPtrDown);
  window.addEventListener('pointermove', onPtrMove);
  window.addEventListener('pointerup', onPtrUp);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp);

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const move = new THREE.Vector3();

  function enter(customPos = null) {
    if (active) return;
    if (onEnter) onEnter();
    savedCamPos.copy(camera.position);
    savedTarget.copy(controls.target);

    // Si l'utilisateur est en vue haute, on le dépose sur le sable doré de la Plage de Caton face au lac, aux oyats et au poste de secours
    let sx, sz, initYaw;
    if (customPos) {
      sx = customPos.x; sz = customPos.z; initYaw = customPos.yaw ?? 1.15;
    } else if (camera.position.y > 180 || sampleSdfAt(controls.target.x, controls.target.z) > -2) {
      sx = 4862; sz = -1418; initYaw = 1.25;
    } else {
      sx = controls.target.x; sz = controls.target.z;
      const dx = controls.target.x - camera.position.x;
      const dz = controls.target.z - camera.position.z;
      initYaw = Math.atan2(-dx, -dz);
    }

    const groundY = Math.max(sampleSurfaceYAt(sx, sz), getWaterY() + 0.15);
    camera.position.set(sx, groundY + 1.72, sz);
    yaw = initYaw;
    pitch = -0.05;
    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);

    active = true;
    controls.enabled = false;
    document.body.classList.add('walk-mode');
    btn.classList.add('active');
    btn.querySelector('span').textContent = 'Quitter balade';
    hint.style.display = 'block';
    mapCv.style.display = 'block';
    mapCenterX = 1e9;
    renderMinimap(sx, sz);
  }

  function exit() {
    if (!active) return;
    active = false;
    looking = false;
    keys.clear();
    controls.enabled = true;
    document.body.classList.remove('walk-mode');
    // Repose la caméra en vue orbite douce juste au-dessus du point atteint
    const px = camera.position.x, pz = camera.position.z;
    const gy = Math.max(sampleSurfaceYAt(px, pz), getWaterY());
    controls.target.set(px, gy, pz);
    camera.position.set(px + Math.sin(yaw) * 48, gy + 28, pz + Math.cos(yaw) * 48);
    controls.update();

    btn.classList.remove('active');
    btn.querySelector('span').textContent = 'Balade à pied';
    hint.style.display = 'none';
    mapCv.style.display = 'none';
    if (onExit) onExit();
  }

  btn.addEventListener('click', () => (active ? exit() : enter()));

  function step(dtMs) {
    if (!active) return false;
    const dt = Math.min(dtMs / 1000, 0.05);
    const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 13.5 : 5.4) * dt;

    fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    move.set(0, 0, 0);
    if (keys.has('KeyW') || keys.has('ArrowUp'))    move.add(fwd);
    if (keys.has('KeyS') || keys.has('ArrowDown'))  move.sub(fwd);
    if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft'))  move.sub(right);

    let moving = false;
    if (move.lengthSq() > 0) {
      moving = true;
      move.normalize().multiplyScalar(speed);
      const nx = camera.position.x + move.x;
      const nz = camera.position.z + move.z;
      // Empêche de marcher dans l'eau profonde (autorise jusqu'au bord de l'eau à 20 cm)
      if (sampleSdfAt(nx, nz) < 1.8) {
        camera.position.x = nx;
        camera.position.z = nz;
      }
      walkPhase += dt * (keys.has('ShiftLeft') ? 11.5 : 7.5);
    }

    const groundY = Math.max(sampleSurfaceYAt(camera.position.x, camera.position.z), getWaterY() + 0.12);
    const bob = moving ? Math.sin(walkPhase) * 0.042 : 0;
    const targetY = groundY + 1.72 + bob;
    camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 14);

    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);
    // Synchronise controls.target devant le marcheur pour que les ombres dynamiques restent centrées devant lui !
    controls.target.set(
      camera.position.x + fwd.x * 26,
      groundY,
      camera.position.z + fwd.z * 26
    );
    renderMinimap(camera.position.x, camera.position.z);
    return true;
  }

  return {
    get active() { return active; },
    enter,
    exit,
    step,
    setUiVisible(v) {
      btn.style.display = v ? 'inline-flex' : 'none';
      if (!v && active) exit();
    },
  };
}
