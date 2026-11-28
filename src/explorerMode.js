import * as THREE from 'three';
import { createExplorerCar } from './explorerVehicles.js';

/**
 * Mode « Conduire (VW Golf R) » optimisé et fluide sur les routes de Sanguinet :
 * - Physique arcade précise (boîte 6 rapports, mode Sport Shift, frein à main drift Espace)
 * - Alignement 4 roues sur le terrain/bitume (zéro pare-chocs enfoui dans les pentes)
 * - 3 caméras fluides (V : Poursuite / Capot / Basse) + Orbite cinématique (C) + FOV dynamique
 * - 6 destinations routières (M) + mini-carte radar ronde + suivi des lieux découverts
 */

const STORAGE_KEY = 'sanguinet_golf_discovered_v1';

const DESTINATIONS = [
  { id: 'grandsLacs', name: 'Av. des Grands Lacs',  x: 4802, z: -136,  yaw: -0.70, tag: 'Centre' },
  { id: 'mairie',     name: 'Rond-point Mairie',    x: 4882, z: -242,  yaw: -0.68, tag: 'Bourg' },
  { id: 'eglise',     name: 'Église Saint-Sauveur', x: 5094, z: -456,  yaw: -0.88, tag: 'Bourg' },
  { id: 'oreades',    name: 'Camping Les Oréades',  x: 4886, z: -1635, yaw: 0.35,  tag: 'Camping' },
  { id: 'caton',      name: 'Plage de Caton',       x: 4892, z: -1415, yaw: 1.15,  tag: 'Plage' },
  { id: 'beaurivage', name: 'Port de Beau-Rivage',  x: 5002, z: -745,  yaw: 1.55,  tag: 'Port' },
];

const CAM_MODES = ['Poursuite', 'Capot', 'Basse'];

export function createExplorerMode({
  scene, camera, controls, domElement,
  sampleSurfaceYAt, sampleSdfAt, getWaterY,
  buildings = null,
  onEnter, onExit,
}) {
  const car = createExplorerCar(scene);

  // Grille spatiale 25 m pour collisions O(1) avec les 7 739 emprises de bâtiments IGN
  const bldgGrid = new Map();
  const CELL_M = 25;
  if (Array.isArray(buildings) && buildings.length) {
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const cx = b[0] * 0.1, cz = b[1] * 0.1;
      const hw = Math.max(1.2, b[2] * 0.05) + 1.35; // marge demi-largeur voiture
      const hd = Math.max(1.2, b[3] * 0.05) + 1.35;
      const ang = (b[5] || 0) * 0.01;
      const cos = Math.cos(-ang), sin = Math.sin(-ang);
      const rad = Math.hypot(hw, hd);
      const rec = { cx, cz, hw, hd, cos, sin };
      const ix0 = Math.floor((cx - rad) / CELL_M), ix1 = Math.floor((cx + rad) / CELL_M);
      const iz0 = Math.floor((cz - rad) / CELL_M), iz1 = Math.floor((cz + rad) / CELL_M);
      for (let ix = ix0; ix <= ix1; ix++) {
        for (let iz = iz0; iz <= iz1; iz++) {
          const key = `${ix},${iz}`;
          let arr = bldgGrid.get(key);
          if (!arr) { arr = []; bldgGrid.set(key, arr); }
          arr.push(rec);
        }
      }
    }
  }
  const hitsBuilding = (x, z) => {
    if (!bldgGrid.size) return false;
    const arr = bldgGrid.get(`${Math.floor(x / CELL_M)},${Math.floor(z / CELL_M)}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      const dx = x - b.cx, dz = z - b.cz;
      const lx = dx * b.cos - dz * b.sin;
      const lz = dx * b.sin + dz * b.cos;
      if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd) return true;
    }
    return false;
  };

  let active = false;
  let camModeIdx = 0; // 0: Poursuite, 1: Capot, 2: Basse
  let cineOrbit = false;
  let destOpen = false;

  // État physique de la Golf R (départ sur le bitume de l'Avenue des Grands Lacs)
  const pos = new THREE.Vector3(4848, 6, -245);
  let heading = 0.56; // 0 = -Z
  let speed = 0;      // m/s
  let steer = 0;      // -1..1
  let driftSlip = 0;
  let prevSpeed = 0;

  // Caméra poursuite amortie
  let camYawOff = 0;
  let camPitch = 0.21;
  let camDist = 8.4;
  let looking = false;
  let lastPtrX = 0, lastPtrY = 0;
  const baseFov = camera.fov;
  const keys = new Set();

  let discovered = new Set();
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(raw)) discovered = new Set(raw);
  } catch { /* ignore */ }
  const saveDiscovered = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...discovered])); } catch { /* ignore */ }
  };

  // ---------- Styles & HUD ----------
  const style = document.createElement('style');
  style.textContent = `
    #exp-enter-btn {
      position: fixed; bottom: 56px; left: 14px; z-index: 25;
      display: inline-flex; align-items: center; gap: 7px;
      padding: 8px 14px; border-radius: 999px; cursor: pointer;
      font: 600 12px/1 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      color: #e6f4fb; background: rgba(9, 20, 32, 0.82);
      border: 1px solid rgba(125, 211, 252, 0.32);
      backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease;
    }
    #exp-enter-btn:hover { border-color: rgba(56, 189, 248, 0.78); background: rgba(14, 34, 54, 0.92); transform: translateY(-1px); }
    #exp-dock {
      position: fixed; bottom: 54px; left: 50%; transform: translateX(-50%); z-index: 26;
      display: none; align-items: center; gap: 6px;
      padding: 6px 9px; border-radius: 999px;
      background: rgba(9, 20, 32, 0.84); border: 1px solid rgba(125, 211, 252, 0.28);
      backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.42);
      font: 600 11.5px/1 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      max-width: calc(100vw - 24px); overflow-x: auto;
    }
    #exp-dock button {
      background: rgba(255, 255, 255, 0.06); color: #dbeafe;
      border: 1px solid rgba(148, 210, 240, 0.18); border-radius: 999px;
      padding: 6px 11px; font: 600 11px/1 inherit; cursor: pointer;
      display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
      transition: background 0.14s, border-color 0.14s, color 0.14s;
    }
    #exp-dock button:hover { background: rgba(56, 189, 248, 0.18); border-color: rgba(56, 189, 248, 0.5); }
    #exp-dock button.active { background: rgba(56, 189, 248, 0.30); border-color: #38bdf8; color: #fff; }
    #exp-dock button.exit { background: rgba(239, 68, 68, 0.18); border-color: rgba(248, 113, 113, 0.45); color: #fecaca; }
    #exp-dock button.exit:hover { background: rgba(239, 68, 68, 0.32); }
    #exp-dock .k { opacity: 0.62; font-size: 10px; font-weight: 700; }
    #exp-speed {
      position: fixed; bottom: 102px; left: 50%; transform: translateX(-50%); z-index: 25;
      display: none; align-items: baseline; gap: 9px;
      padding: 6px 16px; border-radius: 999px;
      background: rgba(9, 20, 32, 0.78); border: 1px solid rgba(125, 211, 252, 0.24);
      backdrop-filter: blur(12px); color: #f0f9ff;
      font: 600 12px/1.2 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      font-variant-numeric: tabular-nums; pointer-events: none; white-space: nowrap;
    }
    #exp-speed b { font-size: 18px; color: #7dd3fc; letter-spacing: -0.02em; }
    #exp-speed .gear {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 20px; height: 20px; padding: 0 5px; border-radius: 6px;
      background: rgba(56, 189, 248, 0.20); border: 1px solid rgba(56, 189, 248, 0.45);
      color: #e0f2fe; font-size: 11px; font-weight: 700;
    }
    #exp-speed .sport { color: #fbbf24; font-size: 10.5px; font-weight: 700; letter-spacing: 0.04em; }
    #exp-speed .hint { font-size: 10.5px; color: rgba(203, 227, 242, 0.72); font-weight: 500; }
    #exp-dest {
      position: fixed; bottom: 146px; left: 50%; transform: translateX(-50%); z-index: 27;
      width: 370px; max-width: calc(100vw - 24px);
      display: none; flex-direction: column; gap: 8px;
      padding: 12px 14px; border-radius: 16px;
      background: rgba(9, 20, 32, 0.90); border: 1px solid rgba(125, 211, 252, 0.28);
      backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
      color: #e6f4fb; font-family: "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
    }
    #exp-dest .dh { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 700; }
    #exp-dest .dg { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    #exp-dest .di {
      text-align: left; background: rgba(255, 255, 255, 0.05); color: #e2f1fa;
      border: 1px solid rgba(148, 210, 240, 0.16); border-radius: 10px;
      padding: 7px 9px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 6px;
      font-size: 11px; font-weight: 600; transition: background 0.14s, border-color 0.14s;
    }
    #exp-dest .di:hover { background: rgba(56, 189, 248, 0.18); border-color: rgba(56, 189, 248, 0.52); }
    #exp-dest .di.found { border-color: rgba(52, 211, 153, 0.36); }
    #exp-dest .di .tag { font-size: 9.5px; opacity: 0.72; font-weight: 500; }
    #exp-dest .di.found .tag { color: #6ee7b7; opacity: 1; }
    #exp-toast {
      position: fixed; top: 64px; left: 50%; transform: translateX(-50%) translateY(-8px); z-index: 28;
      padding: 7px 14px; border-radius: 999px; opacity: 0; pointer-events: none;
      background: rgba(16, 185, 129, 0.24); border: 1px solid rgba(52, 211, 153, 0.58);
      backdrop-filter: blur(12px); color: #ecfdf5;
      font: 600 12px/1.2 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      transition: opacity 0.22s ease, transform 0.22s ease;
    }
    #exp-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
    #walk-minimap {
      position: fixed; bottom: 52px; right: 16px; z-index: 26;
      width: 132px; height: 132px; border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.36);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.48), inset 0 0 14px rgba(0, 0, 0, 0.35);
      display: none; pointer-events: none; overflow: hidden;
      background: #0d3a4f;
    }
    body.walk-mode #sonar, body.walk-mode #sonar-box, body.walk-mode .sonar-box {
      opacity: 0 !important; pointer-events: none !important;
    }
    html[data-mod="conduire"] #ui,
    html[data-mod="conduire"] #top-right,
    html[data-mod="conduire"] #zone-nav-wrap,
    html[data-mod="conduire"] #legend,
    html[data-mod="conduire"] #read,
    html[data-mod="conduire"] #compass,
    html[data-mod="conduire"] #btn-tour,
    html[data-mod="conduire"] #btn-profile,
    html[data-mod="conduire"] #archeo-card {
      display: none !important;
    }
  `;
  document.head.appendChild(style);

  const enterBtn = document.createElement('button');
  enterBtn.id = 'exp-enter-btn';
  enterBtn.type = 'button';
  enterBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14v-5l-2-5H7l-2 5v5z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/></svg><span>Conduire (Golf R)</span>`;
  document.body.appendChild(enterBtn);

  const speedEl = document.createElement('div');
  speedEl.id = 'exp-speed';
  document.body.appendChild(speedEl);

  const dock = document.createElement('div');
  dock.id = 'exp-dock';
  dock.innerHTML = `
    <button id="exp-cam-btn"><span class="k">V</span>Poursuite</button>
    <button id="exp-cine-btn"><span class="k">C</span>Ciné</button>
    <button id="exp-map-btn"><span class="k">M</span>Lieux</button>
    <button id="exp-reset-btn"><span class="k">R</span>Centre</button>
    <button id="exp-exit-btn" class="exit">Quitter</button>
  `;
  document.body.appendChild(dock);

  const destEl = document.createElement('div');
  destEl.id = 'exp-dest';
  document.body.appendChild(destEl);

  const toastEl = document.createElement('div');
  toastEl.id = 'exp-toast';
  document.body.appendChild(toastEl);
  let toastTimer = null;
  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function renderDestinations() {
    destEl.innerHTML = `
      <div class="dh">
        <span>Destinations Sanguinet</span>
        <span style="color:#7dd3fc;font-weight:600;">${discovered.size} / ${DESTINATIONS.length}</span>
      </div>
      <div class="dg">
        ${DESTINATIONS.map(d => `
          <button class="di${discovered.has(d.id) ? ' found' : ''}" data-dest="${d.id}">
            <span>${d.name}</span>
            <span class="tag">${discovered.has(d.id) ? '✓ ' : ''}${d.tag}</span>
          </button>
        `).join('')}
      </div>
    `;
  }
  renderDestinations();

  // ---------- Mini-carte radar ronde ----------
  const mapCv = document.createElement('canvas');
  mapCv.id = 'walk-minimap';
  mapCv.width = mapCv.height = 132;
  document.body.appendChild(mapCv);
  const mapCtx = mapCv.getContext('2d');
  const bgCv = document.createElement('canvas');
  bgCv.width = bgCv.height = 132;
  const bgCtx = bgCv.getContext('2d');
  let mapCenterX = 1e9, mapCenterZ = 1e9;
  const MAP_RADIUS_M = 210;

  function redrawMinimapBg(cx, cz) {
    const N = 132, half = N * 0.5;
    const img = bgCtx.createImageData(N, N);
    const d = img.data;
    for (let py = 0; py < N; py++) {
      const dz = ((py - half) / half) * MAP_RADIUS_M;
      for (let px = 0; px < N; px++) {
        const dx = ((px - half) / half) * MAP_RADIUS_M;
        const p4 = (py * N + px) * 4;
        if (dx * dx + dz * dz > MAP_RADIUS_M * MAP_RADIUS_M) { d[p4 + 3] = 0; continue; }
        const sd = sampleSdfAt(cx + dx, cz + dz);
        let r, g, b;
        if (sd > 2.2) {
          const t = Math.min(1, sd / 45);
          r = Math.round(48 * (1 - t) + 16 * t);
          g = Math.round(168 * (1 - t) + 92 * t);
          b = Math.round(186 * (1 - t) + 134 * t);
        } else if (sd > -1.5) {
          r = 216; g = 210; b = 182;
        } else if (sd > -22) {
          r = 228; g = 212; b = 166;
        } else {
          r = 74; g = 114; b = 62;
        }
        d[p4] = r; d[p4 + 1] = g; d[p4 + 2] = b; d[p4 + 3] = 255;
      }
    }
    bgCtx.putImageData(img, 0, 0);
    mapCenterX = cx; mapCenterZ = cz;
  }

  function renderMinimap(px, pz) {
    if (Math.hypot(px - mapCenterX, pz - mapCenterZ) > 12) redrawMinimapBg(px, pz);
    const N = 132, half = N * 0.5;
    const ox = ((px - mapCenterX) / MAP_RADIUS_M) * half;
    const oz = ((pz - mapCenterZ) / MAP_RADIUS_M) * half;
    mapCtx.clearRect(0, 0, N, N);
    mapCtx.drawImage(bgCv, -ox, -oz);

    const lookAngle = -heading - Math.PI * 0.5;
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

    mapCtx.fillStyle = '#38bdf8';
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

  function syncDockUi() {
    const camBtn = document.getElementById('exp-cam-btn');
    if (camBtn) camBtn.innerHTML = `<span class="k">V</span>${CAM_MODES[camModeIdx]}`;
    const cineBtn = document.getElementById('exp-cine-btn');
    if (cineBtn) cineBtn.classList.toggle('active', cineOrbit);
    const mapBtn = document.getElementById('exp-map-btn');
    if (mapBtn) mapBtn.classList.toggle('active', destOpen);
    destEl.style.display = destOpen ? 'flex' : 'none';
  }

  function placeCarAt(x, z, yaw) {
    const gy = Math.max(sampleSurfaceYAt(x, z), getWaterY() + 0.2);
    pos.set(x, gy, z);
    heading = yaw;
    speed = 0;
    steer = 0;
    driftSlip = 0;
    camYawOff = 0;
    car.root.position.copy(pos);
    car.root.rotation.set(0, heading, 0, 'YXZ');
    // Place immédiatement la caméra derrière la voiture (pas de saut de caméra)
    const horiz = Math.cos(camPitch) * camDist;
    camera.position.set(
      pos.x + Math.sin(heading) * horiz,
      pos.y + Math.sin(camPitch) * camDist + 1.6,
      pos.z + Math.cos(heading) * horiz
    );
    camera.lookAt(pos.x, pos.y + 1.1, pos.z);
    mapCenterX = 1e9;
  }

  function teleportTo(dest) {
    destOpen = false;
    placeCarAt(dest.x, dest.z, dest.yaw);
    syncDockUi();
  }

  // ---------- Interactions ----------
  dock.addEventListener('click', e => {
    if (e.target.closest('#exp-cam-btn')) { camModeIdx = (camModeIdx + 1) % CAM_MODES.length; syncDockUi(); return; }
    if (e.target.closest('#exp-cine-btn')) { cineOrbit = !cineOrbit; syncDockUi(); return; }
    if (e.target.closest('#exp-map-btn')) { destOpen = !destOpen; syncDockUi(); return; }
    if (e.target.closest('#exp-reset-btn')) { teleportTo(DESTINATIONS[0]); return; }
    if (e.target.closest('#exp-exit-btn')) { exit(); }
  });

  destEl.addEventListener('click', e => {
    const b = e.target.closest('button[data-dest]');
    if (!b) return;
    const d = DESTINATIONS.find(x => x.id === b.dataset.dest);
    if (d) teleportTo(d);
  });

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
    camYawOff -= dx * 0.0046;
    camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0038, 0.06, 1.05);
  };
  const onPtrUp = () => { looking = false; };
  const onWheel = e => {
    if (!active || camModeIdx === 1) return;
    e.preventDefault();
    camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.01, 5.2, 22);
  };

  const onKeyDown = e => {
    if (!active) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'Escape') {
      if (destOpen) { destOpen = false; syncDockUi(); } else { exit(); }
      return;
    }
    if (e.code === 'KeyV') { camModeIdx = (camModeIdx + 1) % CAM_MODES.length; syncDockUi(); return; }
    if (e.code === 'KeyC') { cineOrbit = !cineOrbit; syncDockUi(); return; }
    if (e.code === 'KeyM') { destOpen = !destOpen; syncDockUi(); return; }
    if (e.code === 'KeyR') { teleportTo(DESTINATIONS[0]); return; }
    keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  };
  const onKeyUp = e => keys.delete(e.code);

  domElement.addEventListener('pointerdown', onPtrDown);
  window.addEventListener('pointermove', onPtrMove);
  window.addEventListener('pointerup', onPtrUp);
  domElement.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp);

  function enter() {
    if (active) return;
    if (onEnter) onEnter();

    // Si la caméra est proche du bourg sur terre ferme, démarre là ; sinon sur l'Avenue des Grands Lacs devant la Mairie
    if (camera.position.y <= 180 && sampleSdfAt(controls.target.x, controls.target.z) < -5) {
      const tx = controls.target.x, tz = controls.target.z;
      const yaw = Math.atan2(-(tx - camera.position.x), -(tz - camera.position.z));
      placeCarAt(tx, tz, yaw);
    } else {
      placeCarAt(DESTINATIONS[0].x, DESTINATIONS[0].z, DESTINATIONS[0].yaw);
    }

    active = true;
    controls.enabled = false;
    car.setVisible(true);
    document.body.classList.add('walk-mode');
    enterBtn.style.display = 'none';
    dock.style.display = 'flex';
    speedEl.style.display = 'inline-flex';
    mapCv.style.display = 'block';
    syncDockUi();
  }

  function exit() {
    if (!active) return;
    active = false;
    looking = false;
    destOpen = false;
    cineOrbit = false;
    keys.clear();
    car.setVisible(false);
    controls.enabled = true;
    document.body.classList.remove('walk-mode');

    camera.fov = baseFov;
    camera.updateProjectionMatrix();

    const gy = Math.max(sampleSurfaceYAt(pos.x, pos.z), getWaterY());
    controls.target.set(pos.x, gy, pos.z);
    camera.position.set(pos.x + Math.sin(heading) * 46, gy + 26, pos.z + Math.cos(heading) * 46);
    controls.update();

    enterBtn.style.display = 'inline-flex';
    dock.style.display = 'none';
    speedEl.style.display = 'none';
    destEl.style.display = 'none';
    mapCv.style.display = 'none';
    if (onExit) onExit();
  }

  enterBtn.addEventListener('click', () => enter());

  // ---------- Boucle physique 4 roues & caméra ----------
  const desiredCamPos = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  let lastDiscoverCheck = 0;

  function step(dtMs, sec = performance.now() * 0.001) {
    if (!active) return false;
    const dt = Math.min(dtMs / 1000, 0.05);

    const kFwd   = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
    const kBack  = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
    const kLeft  = keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0;
    const kRight = keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0;
    const sport  = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const handbrake = keys.has('Space');

    const topFwd = sport ? 74.0 : 50.0; // ~266 km/h Sport R / ~180 km/h Confort
    const topRev = -14.0;
    const accelFwd = sport ? 26.5 : 18.0;
    const brakeDecel = 26.0;

    let braking = false;
    if (handbrake) {
      braking = true;
      speed *= Math.max(0, 1 - dt * 3.8);
    } else if (kFwd) {
      if (speed < -0.5) {
        braking = true;
        speed = Math.min(0, speed + brakeDecel * dt);
      } else {
        // Courbe d'accélération nerveuse à bas régime puis progressive
        const curve = 1.0 - 0.55 * (speed / topFwd);
        speed = Math.min(topFwd, speed + accelFwd * Math.max(0.25, curve) * dt);
      }
    } else if (kBack) {
      if (speed > 0.5) {
        braking = true;
        speed = Math.max(0, speed - brakeDecel * dt);
      } else {
        speed = Math.max(topRev, speed - 9.0 * dt);
      }
    } else {
      // Frein moteur + résistance aérodynamique douce
      speed *= Math.max(0, 1 - dt * 1.35);
      if (Math.abs(speed) < 0.08) speed = 0;
    }

    // Braquage progressif sensible à la vitesse (vif en ville, stable à 120 km/h)
    const turnInput = kLeft - kRight;
    const steerSpeed = turnInput !== 0 ? 7.5 : 10.5;
    steer += (turnInput - steer) * Math.min(1, dt * steerSpeed);

    const highSpdDamp = 1.0 / (1.0 + Math.abs(speed) * 0.042);
    const driftBonus = handbrake && Math.abs(speed) > 6 ? 1.45 : 1.0;
    const spdFactor = Math.min(1, Math.abs(speed) / 2.2) * (speed >= 0 ? 1 : -1);
    heading += steer * 2.15 * highSpdDamp * driftBonus * spdFactor * dt;

    // Léger dérapage latéral au frein à main
    const targetSlip = handbrake && Math.abs(speed) > 6 ? steer * 0.24 : 0;
    driftSlip += (targetSlip - driftSlip) * Math.min(1, dt * 6);

    const moveHeading = heading - driftSlip;
    const nx = pos.x - Math.sin(moveHeading) * speed * dt;
    const nz = pos.z - Math.cos(moveHeading) * speed * dt;

    // Collisions eau + 7 739 bâtiments avec glissement doux le long des façades
    const canMove = (tx, tz) => sampleSdfAt(tx, tz) < 0.4 && !hitsBuilding(tx, tz);
    if (canMove(nx, nz)) {
      pos.x = nx;
      pos.z = nz;
    } else if (canMove(nx, pos.z)) {
      pos.x = nx;
      speed *= 0.85;
    } else if (canMove(pos.x, nz)) {
      pos.z = nz;
      speed *= 0.85;
    } else {
      speed *= -0.18;
      braking = true;
    }

    // Alignement 4 roues sur le relief/bitume (FL, FR, RL, RR)
    const sinH = Math.sin(heading), cosH = Math.cos(heading);
    const fx = -sinH * 1.45, fz = -cosH * 1.45;
    const rx = cosH * 0.85,  rz = -sinH * 0.85;
    const waterY = getWaterY();
    const sY = (x, z) => Math.max(sampleSurfaceYAt(x, z), waterY + 0.08);
    const yFL = sY(pos.x + fx - rx, pos.z + fz - rz);
    const yFR = sY(pos.x + fx + rx, pos.z + fz + rz);
    const yRL = sY(pos.x - fx - rx, pos.z - fz - rz);
    const yRR = sY(pos.x - fx + rx, pos.z - fz + rz);

    const avgY = (yFL + yFR + yRL + yRR) * 0.25 + 0.02;
    pos.y += (avgY - pos.y) * Math.min(1, dt * 18);

    const slopePitch = THREE.MathUtils.clamp(Math.atan2(((yFL + yFR) - (yRL + yRR)) * 0.5, 2.9), -0.32, 0.32);
    const slopeRoll  = THREE.MathUtils.clamp(Math.atan2(((yFL + yRL) - (yFR + yRR)) * 0.5, 1.7), -0.25, 0.25);

    car.root.position.copy(pos);
    car.root.rotation.order = 'YXZ';
    car.root.rotation.y = heading;
    car.root.rotation.x += (slopePitch - car.root.rotation.x) * Math.min(1, dt * 12);
    car.root.rotation.z += (slopeRoll - car.root.rotation.z) * Math.min(1, dt * 12);

    const accelNorm = THREE.MathUtils.clamp((speed - prevSpeed) / Math.max(dt * 18, 0.01), -1, 1);
    prevSpeed = speed;
    car.updateSuspension(dt, speed, steer, accelNorm, braking);

    // ---------- Caméra dynamique ----------
    if (cineOrbit) {
      camYawOff += dt * 0.35;
    } else if (!looking && Math.abs(speed) > 1.2 && camModeIdx !== 1) {
      camYawOff *= Math.max(0, 1 - dt * 2.6);
    }

    // Effet de vitesse subtil sur le FOV (48° -> 55°)
    const wantFov = baseFov + THREE.MathUtils.clamp(Math.abs(speed) / 36, 0, 1) * 7.5;
    if (Math.abs(camera.fov - wantFov) > 0.05) {
      camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }

    if (camModeIdx === 1) {
      // Vue Capot / Pare-brise (au-dessus du capot bleu Lapiz de la Golf R)
      camera.position.set(
        pos.x - sinH * 0.25,
        pos.y + 1.38,
        pos.z - cosH * 0.25
      );
      lookTarget.set(
        pos.x - sinH * 28,
        pos.y + 1.15 + Math.sin(slopePitch) * 28,
        pos.z - cosH * 28
      );
      camera.lookAt(lookTarget);
      controls.target.copy(lookTarget);
    } else {
      const dist = camModeIdx === 2 ? Math.max(5.2, camDist * 0.68) : camDist;
      const pitch = camModeIdx === 2 ? 0.09 : camPitch;
      const totalYaw = heading + camYawOff;
      const horiz = Math.cos(pitch) * dist;
      desiredCamPos.set(
        pos.x + Math.sin(totalYaw) * horiz,
        pos.y + Math.sin(pitch) * dist + 1.55,
        pos.z + Math.cos(totalYaw) * horiz
      );
      const minCamY = Math.max(sampleSurfaceYAt(desiredCamPos.x, desiredCamPos.z), waterY) + 0.85;
      if (desiredCamPos.y < minCamY) desiredCamPos.y = minCamY;
      camera.position.lerp(desiredCamPos, Math.min(1, dt * 11));
      lookTarget.set(pos.x - sinH * 2.2, pos.y + 1.18, pos.z - cosH * 2.2);
      camera.lookAt(lookTarget);
      controls.target.copy(lookTarget);
    }

    // ---------- Compteur km/h + rapport de boîte + mini-carte ----------
    const kmh = Math.round(Math.abs(speed) * 3.6);
    const gear = speed < -0.4 ? 'R' : kmh < 2 ? 'N' : kmh < 28 ? '1' : kmh < 52 ? '2' : kmh < 78 ? '3' : kmh < 102 ? '4' : kmh < 122 ? '5' : '6';
    const modeTag = sport ? `<span class="sport">MODE R</span>` : `<span class="hint">ZQSD · Shift Sport · Espace Drift</span>`;
    speedEl.innerHTML = `<span class="gear">${gear}</span><b>${kmh}</b> <span>km/h</span> ${modeTag}`;

    renderMinimap(pos.x, pos.z);

    if (sec - lastDiscoverCheck > 0.6) {
      lastDiscoverCheck = sec;
      for (const d of DESTINATIONS) {
        if (!discovered.has(d.id) && Math.hypot(pos.x - d.x, pos.z - d.z) < 75) {
          discovered.add(d.id);
          saveDiscovered();
          renderDestinations();
          showToast(`Lieu découvert : ${d.name} (${discovered.size}/${DESTINATIONS.length})`);
          break;
        }
      }
    }
    return true;
  }

  return {
    get active() { return active; },
    enter,
    exit,
    step,
    setUiVisible(v) {
      enterBtn.style.display = v && !active ? 'inline-flex' : 'none';
      if (!v && active) exit();
    },
  };
}
