import * as THREE from 'three';

/**
 * Mode « Balade à pied » (hauteur d'homme 1,72 m) + mini-carte radar ronde style Tidewater.
 * Navigation ZQSD / WASD / flèches + regard à la souris (clic-glissé), sans capture bloquante du curseur.
 */
export function createWalkMode({
  camera, controls, domElement,
  sampleSurfaceYAt, sampleSdfAt, getWaterY,
  portals = [],
  buildingColliders = [],
  buildingCollision = null,
  worldBounds = null,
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

  // ---------- UI : bouton + mini-carte radar ronde + bandeau d'aide + invite portail ----------
  const style = document.createElement('style');
  style.textContent = `
    body:is(.intro, .tour-on) :is(#walk-btn, #walk-hint, #walk-minimap, #walk-portal-prompt) {
      display: none !important;
    }
    #walk-btn {
      position: fixed; bottom: 84px; left: 20px; z-index: 25;
      display: none; align-items: center; gap: 7px;
      height: 34px; padding: 0 12px; border-radius: 8px; cursor: pointer;
      font: 300 12px/1 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      color: rgba(236, 242, 249, 0.88); background: rgba(11, 16, 24, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.15);
      backdrop-filter: saturate(160%) blur(18px); -webkit-backdrop-filter: saturate(160%) blur(18px);
      box-shadow: 0 18px 40px -20px rgba(0, 0, 0, 0.75);
      transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s, background 0.25s, color 0.25s;
    }
    #walk-btn:hover:not(.active) { border-color: rgba(125, 196, 242, 0.5); background: rgba(125, 196, 242, 0.14); color: #fff; transform: translateY(-1px); }
    #walk-btn.active {
      background: linear-gradient(180deg, rgba(125, 196, 242, 0.26), rgba(125, 196, 242, 0.12)), rgba(14, 22, 34, 0.86) !important;
      border-color: rgba(125, 196, 242, 0.56) !important;
      color: #f5f9ff !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 8px 20px -10px rgba(125, 196, 242, 0.62) !important;
    }
    #walk-hint {
      position: fixed; bottom: 86px; left: 164px; z-index: 25;
      padding: 7px 12px; border-radius: 8px; font: 300 11px/1.2 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      color: rgba(226, 233, 242, 0.72); background: rgba(11, 16, 24, 0.76);
      border: 1px solid rgba(255, 255, 255, 0.08); backdrop-filter: saturate(160%) blur(16px); -webkit-backdrop-filter: saturate(160%) blur(16px);
      display: none; pointer-events: none; white-space: nowrap;
    }
    #walk-portal-prompt {
      position: fixed; bottom: 96px; left: 50%; transform: translateX(-50%); z-index: 27;
      height: 38px; padding: 0 16px; border-radius: 8px; cursor: pointer;
      font: 400 12.5px/1 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      color: #f5f9ff;
      background: linear-gradient(135deg, rgba(125, 196, 242, 0.34), rgba(14, 24, 38, 0.90));
      border: 1px solid rgba(125, 196, 242, 0.58);
      backdrop-filter: saturate(160%) blur(18px); -webkit-backdrop-filter: saturate(160%) blur(18px);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 16px 36px -14px rgba(0, 0, 0, 0.8);
      display: none; align-items: center; gap: 8px; white-space: nowrap;
      transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), background 0.25s, border-color 0.25s;
    }
    #walk-portal-prompt:hover {
      background: linear-gradient(135deg, rgba(125, 196, 242, 0.48), rgba(18, 32, 50, 0.94));
      border-color: rgba(159, 210, 245, 0.85);
      transform: translateX(-50%) translateY(-1px);
    }
    #walk-minimap {
      position: fixed; bottom: 54px; right: 18px; z-index: 26;
      width: 136px; height: 136px; border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 24px 60px -24px rgba(0, 0, 0, 0.8);
      display: none; pointer-events: none; overflow: hidden;
      background: #05080d;
    }
    @media (max-width: 1140px) {
      body.walk-mode #walk-hint { display: none !important; }
    }
    @media (max-width: 640px) {
      #walk-btn { bottom: 102px; left: 10px; }
    }
    body.walk-mode #walk-btn { bottom: 14px; }
    body.walk-mode #walk-hint { bottom: 14px; left: 162px; }
    body.walk-mode #walk-portal-prompt { bottom: 54px; }
    body.walk-mode #src { margin-left: auto; }
    body.walk-mode #hud-left,
    body.walk-mode #sonar, body.walk-mode #sonar-box, body.walk-mode .sonar-box {
      visibility: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
  `;
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'walk-btn';
  btn.type = 'button';
  btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2"/><path d="M9 20l2-6 3 2v4"/><path d="M13 10l-3 1-2 4"/><path d="M13 10l3 2 2-1"/></svg><span>Balade à pied</span>`;
  document.body.appendChild(btn);

  const hint = document.createElement('div');
  hint.id = 'walk-hint';
  hint.textContent = 'ZQSD / Flèches : marcher · Shift : courir · Clic-glissé : regarder · E : ouvrir portail · Échap : quitter';
  document.body.appendChild(hint);

  let nearPortal = null;
  const portalPrompt = document.createElement('button');
  portalPrompt.id = 'walk-portal-prompt';
  portalPrompt.type = 'button';
  portalPrompt.addEventListener('click', () => {
    if (nearPortal?.href) window.open(nearPortal.href, '_blank', 'noopener');
  });
  document.body.appendChild(portalPrompt);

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
    mapCtx.font = '300 9.5px "Geist Mono Variable", monospace';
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
    if (e.code === 'KeyE' && nearPortal?.href) {
      e.preventDefault();
      window.open(nearPortal.href, '_blank', 'noopener');
      return;
    }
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

  const WALL_MARGIN_SQ = 0.42 * 0.42;
  function hitsBuilding(px, pz) {
    if (buildingCollision) return buildingCollision(px, pz, 0.45);
    for (let i = 0; i < buildingColliders.length; i++) {
      const b = buildingColliders[i];
      const dx = px - b.cx;
      const dz = pz - b.cz;
      if (dx * dx + dz * dz > b.rMaxSq) continue;
      const pts = b.pts;
      const n = pts.length >> 1;
      if (n < 3) continue;
      let inside = false;
      for (let k = 0, j = n - 1; k < n; j = k++) {
        const ax = pts[2 * k], az = pts[2 * k + 1];
        const bx = pts[2 * j], bz = pts[2 * j + 1];
        if (((az > pz) !== (bz > pz)) && (px < (bx - ax) * (pz - az) / (bz - az + 1e-12) + ax)) {
          inside = !inside;
        }
        const ex = bx - ax, ez = bz - az;
        const len2 = ex * ex + ez * ez;
        if (len2 > 1e-6) {
          const t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / len2));
          const cx = ax + ex * t - px;
          const cz = az + ez * t - pz;
          if (cx * cx + cz * cz < WALL_MARGIN_SQ) return true;
        }
      }
      if (inside) return true;
    }
    return false;
  }

  let uiVisible = false;
  let preferredSpawn = null;

  function findClearGroundPoint(x0, z0) {
    if (!hitsBuilding(x0, z0) && sampleSdfAt(x0, z0) < -1.5) return [x0, z0];
    for (let r = 2; r <= 20; r += 2) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const tx = x0 + Math.cos(a) * r;
        const tz = z0 + Math.sin(a) * r;
        if (!hitsBuilding(tx, tz) && sampleSdfAt(tx, tz) < -1.5) return [tx, tz];
      }
    }
    return [x0, z0];
  }

  function enter(customPos = null) {
    if (active) {
      if (customPos) {
        const groundY = Math.max(sampleSurfaceYAt(customPos.x, customPos.z), getWaterY() + 0.15);
        camera.position.set(customPos.x, groundY + 1.72, customPos.z);
        yaw = customPos.yaw ?? yaw;
        pitch = -0.05;
        euler.set(pitch, yaw, 0, 'YXZ');
        camera.quaternion.setFromEuler(euler);
        mapCenterX = 1e9;
        renderMinimap(customPos.x, customPos.z);
      }
      return;
    }
    if (onEnter) onEnter();
    savedCamPos.copy(camera.position);
    savedTarget.copy(controls.target);

    // Si l'utilisateur est en vue haute ou près d'une escale sélectionnée, on le dépose au point prévu
    let sx, sz, initYaw;
    if (customPos) {
      sx = customPos.x; sz = customPos.z; initYaw = customPos.yaw ?? 1.15;
    } else if (preferredSpawn && (camera.position.y > 180 || Math.hypot(controls.target.x - preferredSpawn.x, controls.target.z - preferredSpawn.z) < 165)) {
      sx = preferredSpawn.x; sz = preferredSpawn.z; initYaw = preferredSpawn.yaw ?? 1.08;
    } else if (camera.position.y > 180 || sampleSdfAt(controls.target.x, controls.target.z) > -2) {
      sx = 4944; sz = -296; initYaw = 1.08;
    } else {
      sx = controls.target.x; sz = controls.target.z;
      const dx = controls.target.x - camera.position.x;
      const dz = controls.target.z - camera.position.z;
      initYaw = Math.atan2(-dx, -dz);
      [sx, sz] = findClearGroundPoint(sx, sz);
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
    nearPortal = null;
    portalPrompt.style.display = 'none';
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
      const canStep = (tx, tz) =>
        (!worldBounds || (tx >= worldBounds.x0 && tx <= worldBounds.x1 && tz >= worldBounds.z0 && tz <= worldBounds.z1)) &&
        sampleSdfAt(tx, tz) < 1.8 &&
        !hitsBuilding(tx, tz);
      // Empêche de marcher dans l'eau profonde ou à travers les façades (avec glissement fluide le long des murs)
      if (canStep(nx, nz)) {
        camera.position.x = nx;
        camera.position.z = nz;
      } else if (Math.abs(move.x) > 1e-4 && canStep(nx, camera.position.z)) {
        camera.position.x = nx;
      } else if (Math.abs(move.z) > 1e-4 && canStep(camera.position.x, nz)) {
        camera.position.z = nz;
      }
      walkPhase += dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 11.5 : 7.5);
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

    let best = null;
    let bestD = 34;
    for (let i = 0; i < portals.length; i++) {
      const p = portals[i];
      const px = p.x ?? p.pos?.x ?? 0;
      const pz = p.z ?? p.pos?.z ?? 0;
      const d = Math.hypot(camera.position.x - px, camera.position.z - pz);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best !== nearPortal) {
      nearPortal = best;
      if (best) {
        portalPrompt.textContent = `À proximité : ${best.label} — ${best.actionLabel || 'Ouvrir'} (touche E ou clic)`;
        portalPrompt.style.display = 'inline-flex';
      } else {
        portalPrompt.style.display = 'none';
      }
    }
    return true;
  }

  return {
    get active() { return active; },
    enter,
    exit,
    step,
    setPreferredSpawn(sp) { preferredSpawn = sp || null; },
    setUiVisible(v) {
      uiVisible = Boolean(v);
      btn.style.display = uiVisible ? 'inline-flex' : 'none';
      if (!uiVisible && active) exit();
    },
  };
}
