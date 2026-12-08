// Sandbox Multi-Véhicules 3D (Voiture, Bateau avec sillage, Hélicoptère, Vélo) + Régate Chrono 5 Bouées
import * as THREE from 'three';
import { vehicle, GARAGE_CARS } from '../explorerVehicles.js';
import { integrateSpeed } from '../explorerPhysics.js';
import { createSpatialVehicleAudio } from '../spatialVehicleAudio.js';
import {
  VEHICLE_SPECS,
  isVehicleTerrainAllowed,
  stepHeliAltitude,
  formatArcadeValue,
} from './sandboxRules.js';

export { VEHICLE_SPECS, isVehicleTerrainAllowed, stepHeliAltitude, formatArcadeValue };

const LAND_SPAWN = { x: 4952.1, z: -294.3, yaw: -2.625 };
const BOAT_SPAWN = { x: 4915, z: -810, yaw: 1.48 };
const FLY_SPAWN = { x: 4820, y: 48, z: -520, yaw: 0.42 };

const REGATTA_GATES = [
  { name: 'Départ · Port de Beaurivage', x: 4880, z: -820 },
  { name: 'Balise Est · Seuil de Losa', x: 4540, z: -930 },
  { name: 'Bouée Large · Baie Centrale', x: 4230, z: -1060 },
  { name: 'Virage Nord · Pointe de Caton', x: 4610, z: -1310 },
  { name: 'Arrivée · Chenal de Beaurivage', x: 4935, z: -920 },
];

const CAM_LABELS = ['Poursuite', 'Vue large', 'Cockpit'];

function injectSandboxStyles() {
  if (document.getElementById('mvs-sandbox-css')) return;
  const st = document.createElement('style');
  st.id = 'mvs-sandbox-css';
  st.textContent = `
    body.mvs-active :is(#ui, #top-tools, #hub-panel, #visite-panel, #studio-panel, #fun-panel, #sonar-box, #archeo-card, #version-switcher, #walk-dock, #walk-prompt, #studio-custom-banner, #hud-left, #legend, #read, #btn-profile, #profile-menu) {
      display: none !important;
    }
    #mvs-hud {
      position: fixed;
      bottom: 46px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 55;
      width: min(620px, calc(100vw - 24px));
      padding: 12px 16px;
      border-radius: 12px;
      background-color: rgba(11, 16, 24, 0.86);
      background-image:
        radial-gradient(260px circle at var(--mx, 50%) var(--my, 0%), rgba(125, 196, 242, 0.09), transparent 65%),
        linear-gradient(170deg, rgba(16, 22, 32, 0.86), rgba(10, 14, 21, 0.88));
      backdrop-filter: saturate(160%) blur(20px);
      -webkit-backdrop-filter: saturate(160%) blur(20px);
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: 0 24px 60px -24px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.04);
      color: #f5f7fa;
      display: none;
      flex-direction: column;
      gap: 9px;
      font-weight: 300;
    }
    body.mvs-active #mvs-hud { display: flex; }
    .mvs-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .mvs-telem {
      display: flex;
      align-items: baseline;
      gap: 10px;
      flex-wrap: wrap;
    }
    .mvs-speed {
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-variant-numeric: tabular-nums;
      font-size: 22px;
      letter-spacing: -0.02em;
      color: #ffffff;
    }
    .mvs-unit {
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-size: 11px;
      color: rgba(226, 233, 242, 0.58);
    }
    .mvs-meta {
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      color: rgba(226, 233, 242, 0.72);
      padding: 3px 8px;
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .mvs-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding-top: 8px;
      border-top: 1px solid rgba(255, 255, 255, 0.07);
    }
    .mvs-grp {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .mvs-btn {
      height: 30px;
      padding: 0 11px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.09);
      background: rgba(255, 255, 255, 0.045);
      color: rgba(236, 242, 249, 0.86);
      font: inherit;
      font-weight: 300;
      font-size: 11.5px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      transition: color 0.25s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s cubic-bezier(0.22, 1, 0.36, 1), background 0.25s cubic-bezier(0.22, 1, 0.36, 1), transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .mvs-btn:hover:not(.active) {
      border-color: rgba(125, 196, 242, 0.50);
      background: rgba(125, 196, 242, 0.14);
      color: #ffffff;
      transform: translateY(-1px);
    }
    .mvs-btn.active {
      border-color: rgba(125, 196, 242, 0.56) !important;
      background: linear-gradient(180deg, rgba(125, 196, 242, 0.26), rgba(125, 196, 242, 0.12)), rgba(14, 22, 34, 0.84) !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 8px 20px -10px rgba(125, 196, 242, 0.62) !important;
      color: #f5f9ff !important;
    }
    .mvs-btn.exit {
      border-color: rgba(248, 113, 113, 0.36);
      background: rgba(248, 113, 113, 0.12);
      color: #fecaca;
    }
    .mvs-btn.exit:hover {
      border-color: rgba(248, 113, 113, 0.62);
      background: rgba(248, 113, 113, 0.22);
      color: #ffffff;
    }
    .mvs-hint {
      font-size: 11px;
      color: rgba(226, 233, 242, 0.56);
    }
    #mvs-touch {
      position: fixed;
      left: max(12px, env(safe-area-inset-left));
      right: max(12px, env(safe-area-inset-right));
      bottom: calc(max(10px, env(safe-area-inset-bottom)) + 28px);
      z-index: 56;
      display: none;
      align-items: flex-end;
      justify-content: space-between;
      gap: 10px;
      pointer-events: none;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
    }
    .mvs-t-grp {
      display: flex;
      align-items: flex-end;
      gap: 8px;
      pointer-events: auto;
      touch-action: none;
    }
    .mvs-t-grid {
      display: grid;
      grid-template-columns: repeat(2, auto);
      gap: 8px;
      align-items: end;
      pointer-events: auto;
      touch-action: none;
    }
    .mvs-t-btn {
      min-width: 58px;
      min-height: 54px;
      padding: 0 12px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: linear-gradient(170deg, rgba(16, 22, 32, 0.78), rgba(10, 14, 21, 0.82));
      backdrop-filter: saturate(160%) blur(16px);
      -webkit-backdrop-filter: saturate(160%) blur(16px);
      box-shadow: 0 16px 34px -18px rgba(0, 0, 0, 0.82), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      color: #f5f7fa;
      font: 300 11.5px/1 "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      cursor: pointer;
      touch-action: none;
      transition: transform 0.08s ease, background 0.12s ease, border-color 0.12s ease;
    }
    .mvs-t-btn svg { width: 16px; height: 16px; pointer-events: none; }
    .mvs-t-btn.gas {
      min-width: 68px;
      min-height: 70px;
      background: linear-gradient(180deg, rgba(125, 196, 242, 0.34), rgba(14, 24, 38, 0.90));
      border-color: rgba(125, 196, 242, 0.62);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 14px 28px -14px rgba(125, 196, 242, 0.52);
      color: #f5f9ff;
    }
    .mvs-t-btn.boost {
      border-color: rgba(234, 182, 106, 0.52);
      background: linear-gradient(180deg, rgba(234, 182, 106, 0.18), rgba(12, 17, 25, 0.84));
      color: #fde68a;
    }
    .mvs-t-btn.fly-only[hidden] { display: none; }
    .mvs-t-btn.pressed {
      transform: scale(0.94);
      border-color: rgba(159, 210, 245, 0.84);
      background: linear-gradient(180deg, rgba(125, 196, 242, 0.42), rgba(18, 30, 48, 0.94));
      color: #ffffff;
    }
    @media (max-width: 860px), (max-height: 520px), (pointer: coarse) {
      body.mvs-active #mvs-touch { display: flex; }
      #mvs-hud {
        top: calc(max(10px, env(safe-area-inset-top)) + 64px);
        bottom: auto;
        left: 10px;
        right: 10px;
        width: auto;
        transform: none;
        padding: 8px 10px;
        gap: 6px;
      }
      .mvs-top, .mvs-row {
        flex-wrap: nowrap;
        overflow-x: auto;
        scrollbar-width: none;
        -webkit-overflow-scrolling: touch;
        gap: 6px;
      }
      .mvs-top::-webkit-scrollbar, .mvs-row::-webkit-scrollbar { display: none; }
      .mvs-row { padding-top: 6px; }
      .mvs-telem, .mvs-grp { flex-wrap: nowrap; flex-shrink: 0; gap: 5px; }
      .mvs-speed { font-size: 18px; }
      .mvs-meta { font-size: 10.5px; padding: 2px 6px; white-space: nowrap; }
      .mvs-btn { height: 28px; padding: 0 9px; font-size: 11px; white-space: nowrap; flex-shrink: 0; }
      .mvs-hint { display: none; }
    }
    @media (min-width: 641px) and (max-height: 520px) {
      #mvs-hud {
        top: max(10px, env(safe-area-inset-top));
        left: max(10px, env(safe-area-inset-left));
        right: calc(min(300px, 36vw) + 18px);
        padding: 7px 10px;
        gap: 5px;
      }
      #mvs-touch {
        bottom: calc(max(6px, env(safe-area-inset-bottom)) + 44px);
      }
      .mvs-t-btn { min-width: 52px; min-height: 46px; padding: 0 10px; }
      .mvs-t-btn.gas { min-width: 62px; min-height: 58px; }
    }
    @media (max-height: 480px) and (pointer: coarse) {
      #mvs-touch { bottom: calc(max(6px, env(safe-area-inset-bottom)) + 44px); }
      .mvs-t-btn { min-width: 50px; min-height: 46px; }
      .mvs-t-btn.gas { min-width: 60px; min-height: 58px; }
    }
  `;
  document.head.appendChild(st);
}

export function createMultiVehicleSandbox({
  scene,
  camera,
  controls,
  domElement,
  sampleSurfaceYAt,
  sampleSdfAt,
  sampleDepthAt,
  getWaterY,
  buildingCollision = null,
  obstacleIndex = null,
  worldBounds = null,
  onEnter,
  onExit,
  showToast,
}) {
  injectSandboxStyles();

  const root = new THREE.Group();
  root.name = 'MultiVehicleSandboxRoot';
  const regattaGroup = new THREE.Group();
  regattaGroup.name = 'MultiVehicleRegattaGates';
  scene.add(root, regattaGroup);

  // Phare physique SpotLight sans ombre (0 recompilation shader runtime : visible=true permanent, intensité modulée)
  const headSpot = new THREE.SpotLight('#fff3d6', 0, 52, 0.54, 0.48, 1.5);
  headSpot.castShadow = false;
  root.add(headSpot, headSpot.target);

  const spatialAudio = createSpatialVehicleAudio({ camera, scene, enableEngine: true });

  const models = {};
  let active = false;
  let curKind = 'drive';
  let curCarIdx = 0;
  let camModeIdx = 0;
  let lightsOn = false;
  let lastImpactSec = -99;
  let heading = LAND_SPAWN.yaw;
  let speed = 0;
  let steer = 0;
  let camYawOff = 0;
  let camPitch = 0.22;
  let camDist = 11.5;
  let looking = false;
  let ptrX = 0;
  let ptrY = 0;
  const pos = new THREE.Vector3(LAND_SPAWN.x, 4, LAND_SPAWN.z);
  const keys = new Set();
  const poleHitOut = { hit: false, pushX: 0, pushZ: 0, nx: 0, nz: 0, kind: '', count: 0 };
  const bldgHitOut = { hit: false, pushX: 0, pushZ: 0, nx: 0, nz: 0 };
  const _upAxis = new THREE.Vector3(0, 1, 0);
  const _carNormal = new THREE.Vector3();
  const _qYaw = new THREE.Quaternion();
  const _qTilt = new THREE.Quaternion();
  const _qTarget = new THREE.Quaternion();

  let regattaState = null;

  const inBounds = (x, z) => !worldBounds || (
    x >= worldBounds.x0 && x <= worldBounds.x1 && z >= worldBounds.z0 && z <= worldBounds.z1
  );

  const getFootprintHalfExtents = (kind, mesh) => {
    if (kind === 'drive') {
      const sz = mesh?.userData?.getCarSize?.();
      return [Math.max(0.65, (sz?.w || 1.85) * 0.46), Math.max(1.2, (sz?.l || 4.4) * 0.47)];
    }
    return kind === 'cycle' ? [0.42, 0.95] : [1.4, 1.4];
  };

  const hitsSolid = (x, z, kind, hdg, mesh) => {
    if (!buildingCollision) return false;
    if (kind === 'drive' || kind === 'cycle') {
      const [hw, hl] = getFootprintHalfExtents(kind, mesh);
      return buildingCollision.hitsOBB
        ? buildingCollision.hitsOBB(x, z, hdg, hw, hl)
        : buildingCollision(x, z, kind === 'drive' ? 1.35 : 0.65);
    }
    if (kind === 'boat') return buildingCollision(x, z, 1.5);
    if (kind === 'fly') {
      const rh = buildingCollision.buildingHeightAt?.(x, z, 2.8) ?? 0;
      if (!(rh > 0)) return false;
      const gy = sampleSurfaceYAt?.(x, z) ?? 0;
      return pos.y < gy + rh + 1.4;
    }
    return false;
  };

  function ensureModel(kind) {
    if (models[kind]) return models[kind];
    const spec = VEHICLE_SPECS.find(s => s.id === kind) || VEHICLE_SPECS[0];
    const vCol = kind === 'cycle' ? '#334155' : spec.color;
    const mesh = vehicle(kind, vCol, true);
    mesh.visible = false;
    root.add(mesh);
    models[kind] = mesh;
    return mesh;
  }

  function showOnlyModel(kind) {
    const activeMesh = ensureModel(kind);
    for (const [k, m] of Object.entries(models)) {
      m.visible = k === kind;
    }
    return activeMesh;
  }

  function clearRegattaGates() {
    const disposedGeos = new Set();
    while (regattaGroup.children.length) {
      const ch = regattaGroup.children.pop();
      if (ch.geometry && !disposedGeos.has(ch.geometry)) {
        disposedGeos.add(ch.geometry);
        ch.geometry.dispose?.();
      }
      ch.material?.dispose?.();
    }
  }

  function buildRegattaGates() {
    clearRegattaGates();
    const sharedRingGeo = new THREE.TorusGeometry(11, 0.85, 10, 28);
    REGATTA_GATES.forEach((g, idx) => {
      const y = (getWaterY?.() ?? 0) + 2.2;
      const isFirst = idx === 0;
      const ringMat = new THREE.MeshBasicMaterial({
        color: isFirst ? '#34d399' : '#38bdf8',
        transparent: true,
        opacity: isFirst ? 0.92 : 0.36,
      });
      const ring = new THREE.Mesh(sharedRingGeo, ringMat);
      ring.position.set(g.x, y + 6, g.z);
      ring.userData.gateIdx = idx;
      regattaGroup.add(ring);
    });
  }

  function updateRegattaGateVisuals(activeIdx, sec) {
    for (const ch of regattaGroup.children) {
      const idx = ch.userData.gateIdx;
      const isNext = idx === activeIdx;
      const isDone = idx < activeIdx;
      ch.material.color.set(isDone ? '#64748b' : (isNext ? '#fbbf24' : '#38bdf8'));
      ch.material.opacity = isDone ? 0.16 : (isNext ? 0.95 : 0.34);
      const s = isNext ? 1 + Math.sin(sec * 4.5) * 0.08 : 1;
      ch.scale.setScalar(s);
    }
  }

  const hud = document.createElement('section');
  hud.id = 'mvs-hud';
  hud.setAttribute('aria-label', 'Contrôles Multi-Véhicules 3D');
  hud.innerHTML = `
    <div class="mvs-top">
      <div class="mvs-telem">
        <div><span class="mvs-speed" id="mvs-spd">0</span> <span class="mvs-unit" id="mvs-unit">km/h</span></div>
        <span class="mvs-meta" id="mvs-veh-name">Voiture · Sanguinet Cabrio 40</span>
        <span class="mvs-meta" id="mvs-env-meta">Sol +0,0 m</span>
        <span class="mvs-meta" id="mvs-race-meta" hidden>Bouée 1/5 · 0,00 s</span>
      </div>
      <div class="mvs-grp">
        <button type="button" class="mvs-btn" id="mvs-cam-btn">Poursuite</button>
        <button type="button" class="mvs-btn" id="mvs-car-btn">Modèle (G)</button>
        <button type="button" class="mvs-btn" id="mvs-light-btn" title="Phares (L)">Phares</button>
        <button type="button" class="mvs-btn active" id="mvs-mute-btn" title="Audio 3D (N)">Son</button>
        <button type="button" class="mvs-btn" id="mvs-race-btn">Régate Chrono</button>
        <button type="button" class="mvs-btn exit" id="mvs-exit-btn">Quitter</button>
      </div>
    </div>
    <div class="mvs-row">
      <div class="mvs-grp" id="mvs-veh-btns">
        ${VEHICLE_SPECS.map(s => `<button type="button" class="mvs-btn" data-mvs="${s.id}">${s.key} · ${s.label}</button>`).join('')}
      </div>
      <span class="mvs-hint" id="mvs-hint">ZQSD / Flèches · Shift Turbo · C / Espace Vol hélico</span>
    </div>
  `;
  document.body.appendChild(hud);

  const touch = document.createElement('div');
  touch.id = 'mvs-touch';
  touch.setAttribute('aria-label', 'Commandes tactiles du véhicule');
  touch.innerHTML = `
    <div class="mvs-t-grp">
      <button type="button" class="mvs-t-btn" data-key="ArrowLeft" aria-label="Tourner à gauche">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
        <span>Gauche</span>
      </button>
      <button type="button" class="mvs-t-btn" data-key="ArrowRight" aria-label="Tourner à droite">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
        <span>Droite</span>
      </button>
    </div>
    <div class="mvs-t-grid">
      <button type="button" class="mvs-t-btn fly-only" data-key="Space" hidden aria-label="Monter"><span>Monter</span></button>
      <button type="button" class="mvs-t-btn fly-only" data-key="KeyC" hidden aria-label="Descendre"><span>Desc.</span></button>
      <button type="button" class="mvs-t-btn boost" data-key="ShiftLeft" aria-label="Turbo"><span>Turbo</span></button>
      <button type="button" class="mvs-t-btn gas" data-key="ArrowUp" aria-label="Accélérer"><span>Gaz</span></button>
      <button type="button" class="mvs-t-btn" data-key="ArrowDown" aria-label="Reculer" style="grid-column:2"><span>Recul</span></button>
    </div>
  `;
  document.body.appendChild(touch);
  const touchBtns = [...touch.querySelectorAll('.mvs-t-btn')];
  const flyTouchBtns = [...touch.querySelectorAll('.fly-only')];
  const clearTouchKeys = () => {
    for (const b of touchBtns) {
      b.classList.remove('pressed');
      if (b.dataset.key) keys.delete(b.dataset.key);
    }
  };
  for (const b of touchBtns) {
    const code = b.dataset.key;
    if (!code) continue;
    const press = e => {
      e.preventDefault();
      e.stopPropagation();
      try { b.setPointerCapture(e.pointerId); } catch {}
      keys.add(code);
      b.classList.add('pressed');
    };
    const release = e => {
      e.preventDefault();
      keys.delete(code);
      b.classList.remove('pressed');
    };
    b.addEventListener('pointerdown', press);
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
  }
  window.addEventListener('blur', clearTouchKeys);

  const elSpd = hud.querySelector('#mvs-spd');
  const elUnit = hud.querySelector('#mvs-unit');
  const elVehName = hud.querySelector('#mvs-veh-name');
  const elEnvMeta = hud.querySelector('#mvs-env-meta');
  const elRaceMeta = hud.querySelector('#mvs-race-meta');
  const elCamBtn = hud.querySelector('#mvs-cam-btn');
  const elCarBtn = hud.querySelector('#mvs-car-btn');
  const elLightBtn = hud.querySelector('#mvs-light-btn');
  const elMuteBtn = hud.querySelector('#mvs-mute-btn');
  const elRaceBtn = hud.querySelector('#mvs-race-btn');
  const elHint = hud.querySelector('#mvs-hint');
  const vehBtns = [...hud.querySelectorAll('[data-mvs]')];

  function syncHudStatic() {
    const spec = VEHICLE_SPECS.find(s => s.id === curKind) || VEHICLE_SPECS[0];
    vehBtns.forEach(b => b.classList.toggle('active', b.dataset.mvs === curKind));
    elUnit.textContent = spec.unit;
    elCarBtn.style.display = curKind === 'drive' ? '' : 'none';
    elLightBtn.style.display = (curKind === 'drive' || curKind === 'cycle') ? '' : 'none';
    elLightBtn.classList.toggle('active', lightsOn);
    elLightBtn.setAttribute('aria-pressed', String(lightsOn));
    const soundOn = !spatialAudio.getMuted();
    elMuteBtn.classList.toggle('active', soundOn);
    elMuteBtn.setAttribute('aria-pressed', String(soundOn));
    elCamBtn.textContent = CAM_LABELS[camModeIdx];
    const carLabel = GARAGE_CARS[curCarIdx]?.label || 'Golf R';
    elVehName.textContent = curKind === 'drive' ? `Voiture · ${carLabel}` : spec.label;
    elHint.textContent = curKind === 'fly'
      ? 'ZQSD diriger · Espace / E monter · C / Ctrl descendre · Shift Turbo · N Son'
      : curKind === 'boat'
        ? 'ZQSD naviguer sur le lac · Shift Turbo · M Véhicule · N Son'
        : 'ZQSD / Flèches · Shift Turbo · L Phares · G Modèle · N Son';
    elRaceBtn.classList.toggle('active', Boolean(regattaState));
    elRaceMeta.hidden = !regattaState;
    flyTouchBtns.forEach(b => { b.hidden = curKind !== 'fly'; });
  }

  function placeForKind(kind, fromActive = false) {
    const wy = getWaterY?.() ?? 0;
    const sdf = sampleSdfAt?.(pos.x, pos.z) ?? 0;
    if (kind === 'boat') {
      if (!fromActive || sdf <= 0.6) {
        pos.set(BOAT_SPAWN.x, wy + 0.08, BOAT_SPAWN.z);
        heading = BOAT_SPAWN.yaw;
      } else {
        pos.y = wy + 0.08;
      }
      camDist = 14.5;
    } else if (kind === 'fly') {
      if (!fromActive) {
        pos.set(FLY_SPAWN.x, FLY_SPAWN.y, FLY_SPAWN.z);
        heading = FLY_SPAWN.yaw;
      } else {
        pos.y = Math.max(pos.y + 24, wy + 28);
      }
      camDist = 13.5;
    } else {
      const m = ensureModel(kind);
      if (!fromActive || sdf >= 0.25 || !inBounds(pos.x, pos.z)) {
        const sy = Math.max(sampleSurfaceYAt?.(LAND_SPAWN.x, LAND_SPAWN.z) ?? 4, wy + 0.2);
        pos.set(LAND_SPAWN.x, sy, LAND_SPAWN.z);
        heading = LAND_SPAWN.yaw;
      } else if (hitsSolid(pos.x, pos.z, kind, heading, m)) {
        const isOk = (tx, tz) => inBounds(tx, tz) && isVehicleTerrainAllowed(kind, sampleSdfAt?.(tx, tz) ?? 0);
        const [cx, cz] = buildingCollision?.findClearPoint?.(pos.x, pos.z, 2.6, isOk) || [LAND_SPAWN.x, LAND_SPAWN.z];
        const useFallback = hitsSolid(cx, cz, kind, heading, m) || !isOk(cx, cz);
        const tx = useFallback ? LAND_SPAWN.x : cx;
        const tz = useFallback ? LAND_SPAWN.z : cz;
        if (useFallback) heading = LAND_SPAWN.yaw;
        pos.set(tx, Math.max(sampleSurfaceYAt?.(tx, tz) ?? 4, wy + 0.2), tz);
      } else {
        pos.y = Math.max(sampleSurfaceYAt?.(pos.x, pos.z) ?? 4, wy + 0.1);
      }
      camDist = kind === 'cycle' ? 6.4 : 9.5;
    }
    speed = 0;
    steer = 0;
    camYawOff = kind === 'fly' ? 0.42 : kind === 'cycle' ? 0.34 : 0.22;
    camPitch = kind === 'fly' ? 0.19 : 0.22;
  }

  function toggleHeadlights() {
    lightsOn = !lightsOn;
    models.drive?.userData?.setHeadlights?.(lightsOn);
    syncHudStatic();
    showToast?.(lightsOn ? 'Phares allumés' : 'Phares éteints');
  }

  function toggleMute() {
    const muted = spatialAudio.setMuted(!spatialAudio.getMuted());
    syncHudStatic();
    showToast?.(muted ? 'Audio coupé' : 'Audio 3D activé');
  }

  function switchVehicle(kind) {
    if (!VEHICLE_SPECS.some(s => s.id === kind)) return;
    curKind = kind;
    const m = showOnlyModel(kind);
    if (kind === 'drive') m.userData?.setHeadlights?.(lightsOn);
    placeForKind(kind, active);
    m.position.copy(pos);
    m.rotation.set(0, heading, 0, 'YXZ');
    syncHudStatic();
  }

  function cycleCarModel() {
    const m = models.drive;
    if (!m?.userData?.setCarModel) return;
    curCarIdx = (curCarIdx + 1) % GARAGE_CARS.length;
    const spec = m.userData.setCarModel(curCarIdx);
    m.userData?.setHeadlights?.(lightsOn);
    syncHudStatic();
    showToast?.(`Modèle : ${spec?.label || GARAGE_CARS[curCarIdx].label}`);
  }

  function startRegatta() {
    if (!active) {
      enter('boat', { startRegatta: true });
      return;
    }
    if (curKind !== 'boat' && curKind !== 'fly') switchVehicle('boat');
    pos.set(BOAT_SPAWN.x, (getWaterY?.() ?? 0) + 0.08, BOAT_SPAWN.z);
    heading = BOAT_SPAWN.yaw;
    speed = 0;
    buildRegattaGates();
    regattaState = {
      gateIdx: 0,
      startMs: performance.now(),
    };
    syncHudStatic();
    showToast?.(`Régate lancée : passez les ${REGATTA_GATES.length} bouées de la baie`);
  }

  function stopRegatta() {
    regattaState = null;
    clearRegattaGates();
    syncHudStatic();
  }

  function snapCameraImmediate() {
    const horiz = Math.cos(camPitch) * camDist;
    camera.position.set(
      pos.x - Math.sin(heading + camYawOff) * horiz,
      pos.y + Math.sin(camPitch) * camDist + (curKind === 'fly' ? 3.2 : 1.8),
      pos.z - Math.cos(heading + camYawOff) * horiz,
    );
    const tyOff = curKind === 'fly' ? 2.45 : 1.3;
    camera.lookAt(pos.x, pos.y + tyOff, pos.z);
    controls.target.set(pos.x, pos.y + tyOff, pos.z);
  }

  function enter(kind = 'drive', { startRegatta: autoRace = false } = {}) {
    if (!active) {
      active = true;
      onEnter?.();
      controls.enabled = false;
      document.body.classList.add('mvs-active');
    }
    spatialAudio.setActive(true);
    switchVehicle(VEHICLE_SPECS.some(s => s.id === kind) ? kind : 'drive');
    snapCameraImmediate();
    if (autoRace) startRegatta();
  }

  function exit() {
    if (!active) return;
    active = false;
    looking = false;
    clearTouchKeys();
    keys.clear();
    spatialAudio.setActive(false);
    headSpot.intensity = 0;
    stopRegatta();
    for (const m of Object.values(models)) m.visible = false;
    document.body.classList.remove('mvs-active');
    controls.enabled = true;
    controls.target.set(pos.x, Math.max(0, pos.y), pos.z);
    camera.position.set(pos.x - Math.sin(heading) * 44, Math.max(18, pos.y + 24), pos.z - Math.cos(heading) * 44);
    controls.update();
    onExit?.();
  }

  vehBtns.forEach(b => b.addEventListener('click', () => switchVehicle(b.dataset.mvs)));
  elCamBtn.addEventListener('click', () => { camModeIdx = (camModeIdx + 1) % CAM_LABELS.length; syncHudStatic(); });
  elCarBtn.addEventListener('click', cycleCarModel);
  elLightBtn.addEventListener('click', toggleHeadlights);
  elMuteBtn.addEventListener('click', toggleMute);
  elRaceBtn.addEventListener('click', () => {
    if (regattaState) stopRegatta();
    else startRegatta();
  });
  hud.querySelector('#mvs-exit-btn').addEventListener('click', exit);

  domElement.addEventListener('pointerdown', e => {
    if (!active || e.button !== 0) return;
    looking = true;
    ptrX = e.clientX;
    ptrY = e.clientY;
  });
  window.addEventListener('pointermove', e => {
    if (!active || !looking) return;
    camYawOff -= (e.clientX - ptrX) * 0.0046;
    camPitch = THREE.MathUtils.clamp(camPitch + (e.clientY - ptrY) * 0.0038, 0.05, 1.08);
    ptrX = e.clientX;
    ptrY = e.clientY;
  });
  window.addEventListener('pointerup', () => { looking = false; });
  domElement.addEventListener('wheel', e => {
    if (!active || camModeIdx === 2) return;
    e.preventDefault();
    camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.012, 5.5, 44);
  }, { passive: false });

  window.addEventListener('keydown', e => {
    if (!active) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Escape') { e.preventDefault(); exit(); return; }
    if (e.code === 'Digit1') { switchVehicle('drive'); return; }
    if (e.code === 'Digit2') { switchVehicle('boat'); return; }
    if (e.code === 'Digit3') { switchVehicle('fly'); return; }
    if (e.code === 'Digit4') { switchVehicle('cycle'); return; }
    if (e.code === 'KeyM') {
      const idx = (VEHICLE_SPECS.findIndex(s => s.id === curKind) + 1) % VEHICLE_SPECS.length;
      switchVehicle(VEHICLE_SPECS[idx].id);
      return;
    }
    if (e.code === 'KeyG' && curKind === 'drive') { cycleCarModel(); return; }
    if (e.code === 'KeyL' && (curKind === 'drive' || curKind === 'cycle')) { toggleHeadlights(); return; }
    if (e.code === 'KeyN') { toggleMute(); return; }
    if (e.code === 'KeyV') { camModeIdx = (camModeIdx + 1) % CAM_LABELS.length; syncHudStatic(); return; }
    keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  }, true);
  window.addEventListener('keyup', e => keys.delete(e.code));

  const desiredCam = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();

  function step(dtMs, sec = performance.now() * 0.001) {
    if (!active) return false;
    const dt = Math.min(Math.max(dtMs, 0) / 1000, 0.05);
    const activeMesh = ensureModel(curKind);

    const kFwd = (keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0;
    const kBack = (keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0;
    const kLeft = (keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0;
    const kRight = (keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0;
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const brake = curKind !== 'fly' && keys.has('Space');
    const throttle = kFwd - kBack;
    const maxMul = curKind === 'drive' ? (GARAGE_CARS[curCarIdx]?.maxMul || 1) : 1;

    speed = integrateSpeed(speed, throttle, dt, curKind, brake, boost, maxMul);

    const turnIn = kLeft - kRight;
    steer += (turnIn - steer) * Math.min(1, dt * (turnIn ? 7.5 : 10.5));
    const speedFactor = curKind === 'fly'
      ? 1.0
      : Math.min(1, Math.abs(speed) / 2.2) * (speed >= 0 ? 1 : -1);
    const yawRate = curKind === 'boat' ? 1.45 : curKind === 'fly' ? 1.75 : 2.15;
    heading += steer * yawRate / (1 + Math.abs(speed) * 0.035) * speedFactor * dt;

    const moveDist = Math.abs(speed * dt);
    const subSteps = Math.max(1, Math.min(8, Math.ceil(moveDist / 0.45)));
    const subDt = dt / subSteps;
    const [halfW, halfL] = getFootprintHalfExtents(curKind, activeMesh);
    const isTerrainOk = (tx, tz) =>
      inBounds(tx, tz) &&
      isVehicleTerrainAllowed(curKind, sampleSdfAt?.(tx, tz) ?? 0);
    const canOccupy = (tx, tz) =>
      isTerrainOk(tx, tz) &&
      !hitsSolid(tx, tz, curKind, heading, activeMesh);

    for (let s = 0; s < subSteps; s++) {
      let nx = pos.x + Math.sin(heading) * speed * subDt;
      let nz = pos.z + Math.cos(heading) * speed * subDt;

      if (curKind === 'drive' || curKind === 'cycle') {
        if (!isTerrainOk(nx, nz)) {
          if (isTerrainOk(nx, pos.z)) {
            nz = pos.z;
            speed *= 0.85;
          } else if (isTerrainOk(pos.x, nz)) {
            nx = pos.x;
            speed *= 0.85;
          } else {
            speed = Math.abs(speed) > 3 ? -speed * 0.24 : 0;
            break;
          }
        }

        if (buildingCollision?.resolveBuildingOBB) {
          const bMargin = curKind === 'drive' ? 0.38 : 0.22;
          const bh = buildingCollision.resolveBuildingOBB(nx, nz, heading, halfW, halfL, bMargin, bldgHitOut);
          if (bh.hit) {
            const rx = nx + bh.pushX;
            const rz = nz + bh.pushZ;
            if (isTerrainOk(rx, rz)) {
              nx = rx;
              nz = rz;
            } else {
              nx = pos.x;
              nz = pos.z;
            }
            const absSpd = Math.abs(speed);
            const vx = Math.sin(heading) * speed;
            const vz = Math.cos(heading) * speed;
            const vn = vx * bh.nx + vz * bh.nz;
            const headOnRatio = absSpd > 0.05 ? Math.abs(vn) / absSpd : 1;
            if (absSpd > 2.2 && sec - lastImpactSec > 0.25) {
              lastImpactSec = sec;
              const fx = Math.sin(heading), fz = Math.cos(heading);
              spatialAudio.playImpactAt(nx + fx * halfL, pos.y + 0.65, nz + fz * halfL, Math.min(1, absSpd / 18));
            }
            pos.x = nx;
            pos.z = nz;
            if (vn < 0) {
              if (headOnRatio > 0.55) {
                speed = absSpd > 3 ? -speed * 0.22 : 0;
                break;
              }
              speed *= 0.78;
            }
          } else {
            pos.x = nx;
            pos.z = nz;
          }
        } else if (canOccupy(nx, nz)) {
          pos.x = nx;
          pos.z = nz;
        } else {
          speed = Math.abs(speed) > 3 ? -speed * 0.22 : 0;
          break;
        }
      } else {
        if (canOccupy(nx, nz)) {
          pos.x = nx;
          pos.z = nz;
        } else if (canOccupy(nx, pos.z)) {
          pos.x = nx;
          speed *= 0.85;
        } else if (canOccupy(pos.x, nz)) {
          pos.z = nz;
          speed *= 0.85;
        } else {
          speed = Math.abs(speed) > 3 ? -speed * 0.22 : 0;
          break;
        }
      }

      if ((curKind === 'drive' || curKind === 'cycle') && obstacleIndex) {
        const ph = obstacleIndex.resolveCarOBB(pos.x, pos.z, heading, halfW, halfL, poleHitOut);
        if (ph.hit) {
          const rx = pos.x + ph.pushX;
          const rz = pos.z + ph.pushZ;
          if (canOccupy(rx, rz)) {
            pos.x = rx;
            pos.z = rz;
          }
          const absSpd = Math.abs(speed);
          const vx = Math.sin(heading) * speed;
          const vz = Math.cos(heading) * speed;
          const vn = vx * ph.nx + vz * ph.nz;
          const headOnRatio = absSpd > 0.05 ? Math.abs(vn) / absSpd : 1;
          if (absSpd > 2.2 && sec - lastImpactSec > 0.25) {
            lastImpactSec = sec;
            spatialAudio.playImpactAt(pos.x, pos.y + 0.6, pos.z, Math.min(1, absSpd / 16));
          }
          if (vn < 0) {
            speed = headOnRatio > 0.52 ? (absSpd > 3 ? -speed * 0.22 : 0) : speed * 0.7;
          }
          if (headOnRatio > 0.52) break;
        }
      }
    }

    const wy = getWaterY?.() ?? 0;
    const groundY = sampleSurfaceYAt?.(pos.x, pos.z) ?? 0;
    if (curKind === 'boat') {
      const targetY = wy + 0.06 + Math.sin(sec * 2.2) * 0.06;
      pos.y += (targetY - pos.y) * Math.min(1, dt * 10);
      activeMesh.userData.updateWake?.(dt, speed, steer, sec);
    } else if (curKind === 'fly') {
      const up = (keys.has('Space') || keys.has('KeyE')) ? 1 : 0;
      const down = (keys.has('KeyC') || keys.has('ControlLeft')) ? 1 : 0;
      const climb = up - down;
      const roofH = buildingCollision?.buildingHeightAt?.(pos.x, pos.z, 2.8) ?? 0;
      const floorY = Math.max(wy, groundY + roofH) + 2.2;
      pos.y = stepHeliAltitude(pos.y, floorY, climb, dt);
      if (activeMesh.userData.updateHeli) {
        activeMesh.userData.updateHeli(dt, speed, steer, climb, sec);
      } else if (activeMesh.userData.rotor) {
        activeMesh.userData.rotor.rotation.y += dt * 24;
      }
    } else {
      const surfY = Math.max(groundY, wy + 0.08);
      pos.y += (surfY - pos.y) * Math.min(1, dt * 16);
      if (curKind === 'drive') {
        activeMesh.userData.updateSuspension?.(dt, speed, steer, brake, boost);
      } else if (activeMesh.userData.updateCycle) {
        activeMesh.userData.updateCycle(dt, speed, steer);
      } else if (activeMesh.userData.wheels) {
        for (const w of activeMesh.userData.wheels) w.rotation.x += speed * dt * 2.4;
      }
    }

    activeMesh.position.copy(pos);
    if (curKind === 'drive' || curKind === 'cycle') {
      const sinH = Math.sin(heading), cosH = Math.cos(heading);
      const gyF = sampleSurfaceYAt?.(pos.x + sinH * 1.4, pos.z + cosH * 1.4) ?? groundY;
      const gyB = sampleSurfaceYAt?.(pos.x - sinH * 1.4, pos.z - cosH * 1.4) ?? groundY;
      const gyR = sampleSurfaceYAt?.(pos.x - cosH * 0.9, pos.z + sinH * 0.9) ?? groundY;
      const gyL = sampleSurfaceYAt?.(pos.x + cosH * 0.9, pos.z - sinH * 0.9) ?? groundY;
      const slopeF = THREE.MathUtils.clamp((gyF - gyB) / 2.8, -0.22, 0.22);
      const slopeR = THREE.MathUtils.clamp((gyR - gyL) / 1.8, -0.22, 0.22);
      _carNormal.set(-sinH * slopeF + cosH * slopeR, 1.0, -cosH * slopeF - sinH * slopeR).normalize();
      _qYaw.setFromAxisAngle(_upAxis, heading);
      _qTilt.setFromUnitVectors(_upAxis, _carNormal);
      _qTarget.multiplyQuaternions(_qTilt, _qYaw);
      activeMesh.quaternion.slerp(_qTarget, Math.min(1, dt * 12));
    } else {
      activeMesh.rotation.order = 'YXZ';
      activeMesh.rotation.y = heading;
      activeMesh.rotation.x = 0;
      activeMesh.rotation.z = 0;
    }

    // Phare physique SpotLight sans ombre (éclaire façades, poteaux et végétation devant le véhicule)
    const wantSpot = (curKind === 'drive' || curKind === 'cycle') && lightsOn ? (curKind === 'drive' ? 20 : 10) : 0;
    headSpot.intensity += (wantSpot - headSpot.intensity) * Math.min(1, dt * 12);
    if (headSpot.intensity > 0.05) {
      const fx = Math.sin(heading), fz = Math.cos(heading);
      const noseOff = curKind === 'drive' ? 1.75 : 0.75;
      headSpot.position.set(pos.x + fx * noseOff, pos.y + 0.85, pos.z + fz * noseOff);
      headSpot.target.position.set(pos.x + fx * 20, pos.y - 0.35, pos.z + fz * 20);
      headSpot.target.updateMatrixWorld();
    }

    spatialAudio.update({ kind: curKind, speed, boost });

    if (!looking && Math.abs(speed) > 1.5 && camModeIdx !== 2) {
      camYawOff *= Math.max(0, 1 - dt * 2.5);
    }

    const lookYOff = curKind === 'fly' ? 2.45 : 1.3;
    if (camModeIdx === 2) {
      camera.position.set(pos.x + Math.sin(heading) * 0.8, pos.y + (curKind === 'fly' ? 2.6 : 1.45), pos.z + Math.cos(heading) * 0.8);
      lookTarget.set(pos.x + Math.sin(heading) * 32, pos.y + (curKind === 'fly' ? 1.8 : 1.1), pos.z + Math.cos(heading) * 32);
      camera.lookAt(lookTarget);
      controls.target.copy(lookTarget);
    } else {
      const wantDist = camModeIdx === 1 ? camDist * 1.65 : camDist;
      const yaw = heading + camYawOff;
      const cosP = Math.cos(camPitch), sinP = Math.sin(camPitch);
      const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
      let safeDist = wantDist;
      if (buildingCollision) {
        const rawHoriz = cosP * wantDist;
        const rawCamX = pos.x - sinY * rawHoriz;
        const rawCamY = pos.y + sinP * wantDist + (curKind === 'fly' ? 3.2 : 1.8);
        const rawCamZ = pos.z - cosY * rawHoriz;
        if (buildingCollision.castCameraRay) {
          const rayT = buildingCollision.castCameraRay(
            pos.x, pos.y + lookYOff, pos.z,
            rawCamX, rawCamY, rawCamZ,
            groundY, 0.78
          );
          if (rayT < 1) {
            safeDist = Math.max(2.5, wantDist * rayT);
          }
        } else {
          let prevD = 0.2 * wantDist;
          for (let s = 0; s < 12; s++) {
            const d = wantDist * (0.2 + (s / 11) * 0.8);
            const horizS = cosP * d;
            const sx = pos.x - sinY * horizS;
            const sz = pos.z - cosY * horizS;
            if (buildingCollision(sx, sz, 0.85)) {
              safeDist = Math.max(2.6, prevD - 0.5);
              break;
            }
            prevD = d;
          }
        }
      }
      const horiz = cosP * safeDist;
      const extraLift = safeDist < wantDist * 0.7 ? (wantDist * 0.7 - safeDist) * 0.45 : 0;
      const camX = pos.x - sinY * horiz;
      const camZ = pos.z - cosY * horiz;
      const camGroundY = sampleSurfaceYAt?.(camX, camZ) ?? groundY;
      desiredCam.set(
        camX,
        Math.max(Math.max(wy, camGroundY) + 1.1, pos.y + sinP * safeDist + extraLift + (curKind === 'fly' ? 3.2 : 1.8)),
        camZ,
      );
      camera.position.lerp(desiredCam, Math.min(1, dt * 10));
      if (buildingCollision && curKind !== 'fly' && buildingCollision(camera.position.x, camera.position.z, 0.6)) {
        camera.position.copy(desiredCam);
      }
      lookTarget.set(pos.x + Math.sin(heading) * 2.5, pos.y + lookYOff, pos.z + Math.cos(heading) * 2.5);
      camera.lookAt(lookTarget);
      controls.target.copy(lookTarget);
    }

    const dispVal = curKind === 'boat' ? Math.round(Math.abs(speed) * 1.94384) : Math.round(Math.abs(speed) * 3.6);
    elSpd.textContent = `${dispVal}`;
    const depth = sampleDepthAt?.(pos.x, pos.z) ?? 0;
    elEnvMeta.textContent = curKind === 'fly'
      ? `Alt. ${Math.max(0, pos.y - Math.max(wy, groundY)).toFixed(1).replace('.', ',')} m`
      : depth > 0.05
        ? `Fond -${depth.toFixed(1).replace('.', ',')} m`
        : `Sol +${Math.max(0, pos.y - wy).toFixed(1).replace('.', ',')} m`;

    if (regattaState) {
      const elapsedSec = (performance.now() - regattaState.startMs) / 1000;
      elRaceMeta.textContent = `Bouée ${regattaState.gateIdx + 1}/${REGATTA_GATES.length} · ${elapsedSec.toFixed(2).replace('.', ',')} s`;
      updateRegattaGateVisuals(regattaState.gateIdx, sec);
      const gate = REGATTA_GATES[regattaState.gateIdx];
      if (gate && Math.hypot(pos.x - gate.x, pos.z - gate.z) < 42) {
        spatialAudio.playChimeAt(gate.x, wy + 2, gate.z);
        regattaState.gateIdx++;
        if (regattaState.gateIdx >= REGATTA_GATES.length) {
          const finalSec = Number(elapsedSec.toFixed(2));
          stopRegatta();
          showToast?.(`Régate terminée en ${formatArcadeValue('regate_baie', finalSec)} !`);
          import('./supabaseClient.js')
            .then(({ submitArcadeScore }) => submitArcadeScore({
              boardId: 'regate_baie',
              metricValue: finalSec,
              lowerIsBetter: true,
              vehicleLabel: curKind === 'fly' ? 'Hélicoptère' : 'Bateau Hors-Bord',
            }))
            .catch(() => {});
        } else {
          showToast?.(`Bouée ${regattaState.gateIdx}/${REGATTA_GATES.length} validée · Suivante : ${REGATTA_GATES[regattaState.gateIdx].name}`);
        }
      }
    }

    return true;
  }

  return {
    get active() { return active; },
    get kind() { return curKind; },
    enter,
    exit,
    switchVehicle,
    startRegatta,
    stopRegatta,
    step,
  };
}
