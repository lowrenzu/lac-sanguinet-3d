// Carte 3D filaire interactive des zones du lac (en haut à droite sur les 5 pages, remplace l'ancien menu texte).
// Affiche simultanément le lac entier en 3D filaire (#060f1a) et les emprises réelles de toutes les zones / maquettes :
// l'utilisateur survole ou clique directement une zone 3D (ou le lac entier) pour s'y rendre.
import * as THREE from 'three';
import {
  getDecodedGrid, buildSubdividedLakeGeo, WIRE_LAKE_FRAGMENT_GLSL,
  GRID_MIN_X, GRID_MIN_Z, GRID_STEP, GNX, GNZ, DMAX, DEPTH_STOPS,
} from './loadingWireframe.js';

import { LAKE_ZONES } from './lakeZones.js';
export { LAKE_ZONES };

let cssReady = false;
function injectZoneMapStyles() {
  if (cssReady) return;
  cssReady = true;
  const st = document.createElement('style');
  st.id = 'zone-map-nav-css';
  st.textContent = `
    html body #zone-map-card {
      position: fixed;
      top: 56px;
      right: 14px;
      z-index: 22;
      width: 312px;
      border-radius: 16px;
      background: var(--glass-bg-strong);
      backdrop-filter: blur(22px) saturate(155%);
      -webkit-backdrop-filter: blur(22px) saturate(155%);
      box-shadow: var(--ring, 0 0 0 1px rgba(255,255,255,0.085)), 0 24px 60px rgba(0, 0, 0, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      overflow: hidden;
      transition:
        width 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        border-radius 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        opacity 0.2s ease,
        transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 0.22s ease;
    }
    html body.intro #zone-map-card,
    html body.tour-on #zone-map-card {
      opacity: 0;
      pointer-events: none;
      visibility: hidden;
    }
    html body #zone-map-card.collapsed {
      width: auto;
      border-radius: 999px;
      background: var(--glass-bg);
    }
    html body #zone-map-card.collapsed .zm-body {
      display: none;
    }
    html body #zone-map-card.expanded {
      top: 50%;
      right: auto;
      left: 50%;
      transform: translate(-50%, -50%);
      width: min(820px, calc(100vw - 28px));
      z-index: 44;
      box-shadow: 0 0 0 1px var(--accent-border), 0 32px 90px rgba(0, 0, 0, 0.72);
    }
    html body #zone-map-backdrop {
      position: fixed;
      inset: 0;
      z-index: 43;
      background: var(--glass-bg-strong);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease;
    }
    html body #zone-map-backdrop.open {
      opacity: 1;
      pointer-events: auto;
    }
    html body .zm-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 9px 7px 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    }
    html body #zone-map-card.collapsed .zm-head {
      padding: 5px 8px 5px 12px;
      border-bottom: none;
    }
    html body .zm-title-wrap {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
      cursor: pointer;
    }
    html body .zm-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent);
      flex-shrink: 0;
    }
    html body .zm-title {
      font-size: 12px;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    html body .zm-actions {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    html body .zm-icon-btn {
      width: 25px;
      height: 25px;
      border-radius: 999px;
      border: none;
      background: rgba(255, 255, 255, 0.07);
      color: var(--muted);
      font: inherit;
      font-size: 12px;
      display: grid;
      place-items: center;
      cursor: pointer;
      transition: background 0.16s ease, color 0.16s ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
    }
    html body .zm-icon-btn:hover {
      background: rgba(255, 255, 255, 0.15);
      color: var(--text);
    }
    html body .zm-icon-btn:active {
      transform: scale(0.92);
    }
    html body .zm-icon-btn:focus-visible,
    html body .zm-chip:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    html body #zone-map-card.collapsed #zm-expand {
      display: none;
    }
    html body .zm-stage {
      position: relative;
      width: 100%;
      height: 172px;
      background: #060f1a;
      overflow: hidden;
    }
    html body #zone-map-card.expanded .zm-stage {
      height: min(58vh, 460px);
    }
    html body .zm-canvas {
      display: block;
      width: 100%;
      height: 100%;
      cursor: pointer;
      touch-action: none;
    }
    html body .zm-badge {
      position: absolute;
      left: 9px;
      bottom: 8px;
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--glass-bg-strong);
      box-shadow: var(--ring, 0 0 0 1px rgba(255,255,255,0.08));
      font-size: 10.5px;
      color: #e0f2fe;
      pointer-events: none;
      max-width: calc(100% - 18px);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    html body .zm-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      padding: 7px 8px 8px;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
    }
    html body .zm-chip {
      padding: 4px 8px;
      border-radius: 7px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.07);
      color: var(--muted);
      font-size: 11px;
      text-decoration: none;
      white-space: nowrap;
      transition: background 0.22s cubic-bezier(0.22, 1, 0.36, 1), color 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
    }
    html body .zm-chip:active {
      transform: scale(0.96);
    }
    html body #zone-map-card.expanded .zm-chip {
      padding: 5px 10px;
      font-size: 12px;
    }
    html body .zm-chip:hover,
    html body .zm-chip.hovered {
      background: rgba(125, 196, 242, 0.14);
      border-color: rgba(125, 196, 242, 0.45);
      color: #ffffff;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
    }
    html body .zm-chip.active {
      background: linear-gradient(180deg, rgba(125, 196, 242, 0.26), rgba(125, 196, 242, 0.12));
      border-color: rgba(125, 196, 242, 0.56);
      color: #f5f9ff;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 6px 16px -8px rgba(125, 196, 242, 0.62);
    }
    @media (min-width: 641px) {
      html body:has(#zone-map-card.collapsed) #archeo-card {
        top: 98px;
        max-height: calc(100vh - 156px);
        overflow-y: auto;
      }
      html body:has(#zone-map-card:not(.collapsed):not(.expanded)) #archeo-card {
        top: 362px;
        max-height: calc(100vh - 416px);
        overflow-y: auto;
      }
      html body:has(#spec-drawer.open) #zone-map-card:not(.expanded) {
        right: 372px;
      }
    }
    @media (max-width: 640px) {
      html body #zone-map-card {
        top: 56px;
        right: 14px;
        width: min(312px, calc(100vw - 28px));
      }
      html body:has(#ui.collapsed) #zone-map-card {
        top: 104px;
      }
    }
  `;
  document.head.appendChild(st);
}

// Tri des zones à emprise du plus petit rectangle au plus grand pour un pointage précis au survol
const BOX_ZONES_SORTED = LAKE_ZONES
  .filter(z => z.box)
  .toSorted((a, b) => (a.box.len * a.box.wid) - (b.box.len * b.box.wid));

function isPointInZoneBox(wx, wz, box, pad = 0) {
  const dx = wx - box.cx, dz = wz - box.cz;
  const ct = Math.cos(box.theta || 0), st = Math.sin(box.theta || 0);
  const u = dx * ct + dz * st;
  const v = -dx * st + dz * ct;
  return Math.abs(u) <= box.len * 0.5 + pad && Math.abs(v) <= box.wid * 0.5 + pad;
}

export function mountZoneMapNav({ activeZone = 'lac', initialCollapsed = window.innerWidth < 640 || window.innerHeight < 520, onSelectZone = null, onClickLakePoint = null } = {}) {
  injectZoneMapStyles();

  let currentId = activeZone;
  let hoveredId = null;

  const backdrop = document.createElement('div');
  backdrop.id = 'zone-map-backdrop';
  document.body.appendChild(backdrop);

  const card = document.createElement('aside');
  card.id = 'zone-map-card';
  card.setAttribute('aria-label', 'Carte 3D des zones du lac');
  if (initialCollapsed) card.classList.add('collapsed');

  card.innerHTML = `
    <div class="zm-head">
      <div class="zm-title-wrap" id="zm-head-toggle" title="Afficher ou replier la carte des zones">
        <span class="zm-dot"></span>
        <span class="zm-title" id="zm-title">Zones du lac</span>
      </div>
      <div class="zm-actions">
        <button type="button" class="zm-icon-btn" id="zm-expand" title="Agrandir la carte 3D des zones" aria-label="Agrandir la carte 3D des zones">⤢</button>
        <button type="button" class="zm-icon-btn" id="zm-collapse" title="Replier / ouvrir la carte" aria-label="Replier ou ouvrir la carte">${initialCollapsed ? '+' : '−'}</button>
      </div>
    </div>
    <div class="zm-body">
      <div class="zm-stage">
        <canvas class="zm-canvas"></canvas>
        <div class="zm-badge" id="zm-badge"></div>
      </div>
      <nav class="zm-chips" aria-label="Choisir une zone ou le lac entier"></nav>
    </div>
  `;
  document.body.appendChild(card);

  const titleEl = card.querySelector('#zm-title');
  const badgeEl = card.querySelector('#zm-badge');
  const chipsEl = card.querySelector('.zm-chips');
  const canvas = card.querySelector('.zm-canvas');
  const stage = card.querySelector('.zm-stage');
  const btnExpand = card.querySelector('#zm-expand');
  const btnCollapse = card.querySelector('#zm-collapse');
  const headToggle = card.querySelector('#zm-head-toggle');

  const chipMap = new Map();
  const triggerZone = zone => {
    if (card.classList.contains('expanded')) setExpanded(false);
    if (onSelectZone && onSelectZone(zone) === true) {
      setActive(zone.id);
      return;
    }
    const a = chipMap.get(zone.id);
    if (a) a.click();
    else window.location.href = zone.href;
  };

  for (const z of LAKE_ZONES) {
    const a = document.createElement('a');
    a.className = 'zm-chip';
    a.href = z.href;
    a.textContent = z.short;
    a.title = `${z.name} (${z.sub})`;
    a.addEventListener('pointerenter', () => setHovered(z.id));
    a.addEventListener('pointerleave', () => setHovered(null));
    a.addEventListener('click', e => {
      if (onSelectZone && onSelectZone(z) === true) {
        e.preventDefault();
        if (card.classList.contains('expanded')) setExpanded(false);
        setActive(z.id);
      }
    });
    chipsEl.appendChild(a);
    chipMap.set(z.id, a);
  }

  // ---------- Scène 3D filaire identique à la capture de référence + cadres de toutes les zones
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  } catch {
    stage.style.display = 'none';
    return { setActive() {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor('#060f1a', 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(38, 1.8, 40, 60000);

  const { raw, half } = getDecodedGrid();
  const W = (GNX - 1) * GRID_STEP;
  const D = (GNZ - 1) * GRID_STEP;

  const dataTex = new THREE.DataTexture(half, GNX, GNZ, THREE.RGFormat, THREE.HalfFloatType);
  dataTex.minFilter = dataTex.magFilter = THREE.LinearFilter;
  dataTex.needsUpdate = true;

  const rc = document.createElement('canvas');
  rc.width = 256; rc.height = 1;
  const rx = rc.getContext('2d');
  const grd = rx.createLinearGradient(0, 0, 256, 0);
  for (const [d, c] of DEPTH_STOPS) grd.addColorStop(d / DMAX, c);
  rx.fillStyle = grd;
  rx.fillRect(0, 0, 256, 1);
  const rampTex = new THREE.CanvasTexture(rc);
  rampTex.colorSpace = THREE.SRGBColorSpace;

  const geo = buildSubdividedLakeGeo(2);

  const uniforms = {
    uData: { value: dataTex },
    uRamp: { value: rampTex },
    uOrigin: { value: new THREE.Vector2(GRID_MIN_X, GRID_MIN_Z) },
    uSize: { value: new THREE.Vector2(W, D) },
    uN: { value: new THREE.Vector2(GNX, GNZ) },
    uExag: { value: 36 },
    uTime: { value: 1.35 },
    uProgress: { value: 1.0 },
    uExit: { value: 0 },
    uDMax: { value: DMAX },
    uFocusCenter: { value: new THREE.Vector2(0, 0) },
    uFocusHalf: { value: new THREE.Vector2(0, 0) },
    uFocusRot: { value: new THREE.Vector2(1, 0) }, // cosT, sinT
    uFocusMode: { value: 0 }, // 0 = lac entier, 1 = zone active, 2 = zone survolée
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      attribute float aSink;
      uniform float uExag;
      varying vec3 vW;
      void main() {
        vec3 p = position;
        p.y = -aSink * uExag;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: WIRE_LAKE_FRAGMENT_GLSL,
  });
  scene.add(new THREE.Mesh(geo, mat));

  // ---------- Cadres filaires 3D simultanés pour TOUTES les zones du lac
  const zoneVisuals = new Map();
  const dotGeo = new THREE.RingGeometry(85, 135, 24);
  dotGeo.rotateX(-Math.PI / 2);
  const coreGeo = new THREE.CircleGeometry(58, 16);
  coreGeo.rotateX(-Math.PI / 2);

  for (const z of LAKE_ZONES) {
    if (!z.box) continue;
    const { cx, cz, len, wid, theta = 0 } = z.box;
    const ct = Math.cos(theta), st = Math.sin(theta);
    const hw = len * 0.5, hd = wid * 0.5;
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [-hw, -hd]].map(([u, v]) => [
      cx + u * ct - v * st,
      cz + u * st + v * ct,
    ]);
    const pts = [];
    for (const [x, zz] of corners) pts.push(x, 26, zz);
    const lGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lMat = new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.55 });
    const line = new THREE.Line(lGeo, lMat);
    scene.add(line);

    // Pastille repère lumineuse au centre des petites zones portuaires / plages pour une lisibilité immédiate
    let marker = null, markerMat = null;
    if (len < 1200) {
      markerMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true });
      marker = new THREE.Group();
      marker.add(new THREE.Mesh(dotGeo, markerMat), new THREE.Mesh(coreGeo, markerMat));
      marker.position.set(cx, 32, cz);
      scene.add(marker);
    }
    zoneVisuals.set(z.id, { zone: z, line, lMat, marker, markerMat });
  }

  // ---------- Cône de visée 3D de la caméra en direct + mire du point visé + curseur de clic libre
  const camGroup = new THREE.Group();
  camGroup.visible = false;
  camGroup.renderOrder = 8;
  scene.add(camGroup);

  const WEDGE_R = 1450, HALF_FOV = 0.40, WEDGE_SEGS = 12;
  const wedgeVerts = [0, 0, 0];
  for (let i = 0; i <= WEDGE_SEGS; i++) {
    const a = -HALF_FOV + (2 * HALF_FOV * i) / WEDGE_SEGS;
    wedgeVerts.push(Math.sin(a) * WEDGE_R, 0, Math.cos(a) * WEDGE_R);
  }
  const wedgeIdx = [];
  for (let i = 1; i <= WEDGE_SEGS; i++) wedgeIdx.push(0, i, i + 1);
  const wedgeGeo = new THREE.BufferGeometry();
  wedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(wedgeVerts, 3));
  wedgeGeo.setIndex(wedgeIdx);
  const wedgeMat = new THREE.MeshBasicMaterial({
    color: '#ffd166', transparent: true, opacity: 0.20, side: THREE.DoubleSide, depthWrite: false, depthTest: false, forceSinglePass: true,
  });
  camGroup.add(new THREE.Mesh(wedgeGeo, wedgeMat));

  const veePts = [
    Math.sin(-HALF_FOV) * WEDGE_R, 2, Math.cos(-HALF_FOV) * WEDGE_R,
    0, 2, 0,
    Math.sin(HALF_FOV) * WEDGE_R, 2, Math.cos(HALF_FOV) * WEDGE_R,
  ];
  const veeGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(veePts, 3));
  const veeMat = new THREE.LineBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.88, depthTest: false });
  camGroup.add(new THREE.Line(veeGeo, veeMat));

  const camDotGeo = new THREE.CircleGeometry(105, 20);
  camDotGeo.rotateX(-Math.PI / 2);
  const camDotMat = new THREE.MeshBasicMaterial({ color: '#fffbeb', transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false, depthTest: false, forceSinglePass: true });
  camGroup.add(new THREE.Mesh(camDotGeo, camDotMat));

  const camTargetDot = new THREE.Mesh(
    new THREE.RingGeometry(70, 118, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false, depthTest: false, forceSinglePass: true })
  );
  camTargetDot.visible = false;
  camTargetDot.renderOrder = 8;
  scene.add(camTargetDot);

  const freeHoverRing = new THREE.Mesh(
    new THREE.RingGeometry(95, 148, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, depthTest: false, forceSinglePass: true })
  );
  freeHoverRing.visible = false;
  freeHoverRing.renderOrder = 9;
  scene.add(freeHoverRing);

  let lastCamX = 1e9, lastCamZ = 1e9, lastTgtX = 1e9, lastTgtZ = 1e9, lastPoseUpdate = 0;
  const setCameraPose = (camPos, tgtPos) => {
    const now = performance.now();
    if (now - lastPoseUpdate < 60) return;
    if (
      Math.hypot(camPos.x - lastCamX, camPos.z - lastCamZ) < 18 &&
      Math.hypot(tgtPos.x - lastTgtX, tgtPos.z - lastTgtZ) < 18
    ) return;
    lastPoseUpdate = now;
    lastCamX = camPos.x; lastCamZ = camPos.z;
    lastTgtX = tgtPos.x; lastTgtZ = tgtPos.z;

    const cx = THREE.MathUtils.clamp(camPos.x, -5600, 5600);
    const cz = THREE.MathUtils.clamp(camPos.z, -5900, 5900);
    const tx = THREE.MathUtils.clamp(tgtPos.x, -5400, 5400);
    const tz = THREE.MathUtils.clamp(tgtPos.z, -5750, 5750);
    const dx = tgtPos.x - camPos.x, dz = tgtPos.z - camPos.z;
    const dist = Math.hypot(dx, dz);

    camGroup.position.set(cx, 54, cz);
    camGroup.rotation.y = Math.atan2(dx, dz);
    const coneScale = THREE.MathUtils.clamp(dist / 2400, 0.55, 1.55);
    camGroup.scale.setScalar(coneScale);
    camGroup.visible = true;

    camTargetDot.position.set(tx, 46, tz);
    camTargetDot.visible = true;

    if (!card.classList.contains('collapsed') && !rafId) {
      requestAnimationFrame(ts => renderOnce(ts));
    }
  };

  let yaw = 0.08, pitch = 0.50, targetYaw = 0.08, targetPitch = 0.50;
  let rafId = 0, pointerInside = false, lastActiveAt = performance.now();
  const lookTarget = new THREE.Vector3(-120, -240, -150);
  const targetGoal = new THREE.Vector3(-120, -240, -150);

  const syncVisualHighlight = () => {
    const focusId = hoveredId || currentId;
    const focusZone = LAKE_ZONES.find(z => z.id === focusId) || LAKE_ZONES[0];
    titleEl.textContent = focusZone.short === 'Lac entier' ? 'Carte des zones · Lac entier' : `Zone : ${focusZone.short}`;
    badgeEl.textContent = `${focusZone.name} · ${focusZone.sub}`;

    for (const [id, a] of chipMap) {
      a.classList.toggle('active', id === currentId);
      a.classList.toggle('hovered', id === hoveredId && id !== currentId);
    }

    if (focusZone.box) {
      const b = focusZone.box;
      uniforms.uFocusCenter.value.set(b.cx, b.cz);
      uniforms.uFocusHalf.value.set(b.len * 0.5, b.wid * 0.5);
      uniforms.uFocusRot.value.set(Math.cos(b.theta || 0), Math.sin(b.theta || 0));
      uniforms.uFocusMode.value = hoveredId ? 2 : 1;
      targetGoal.set(b.cx * 0.18 - 100, -240, b.cz * 0.18 - 120);
    } else {
      uniforms.uFocusMode.value = 0;
      targetGoal.set(-120, -240, -150);
    }

    for (const [id, vis] of zoneVisuals) {
      const isHov = id === hoveredId;
      const isAct = id === currentId;
      vis.lMat.color.set(isHov ? '#ffd166' : isAct ? '#38bdf8' : '#7dd3fc');
      vis.lMat.opacity = isHov ? 1.0 : isAct ? 0.95 : 0.46;
      vis.line.position.y = isHov ? 36 : isAct ? 16 : 0;
      if (vis.markerMat) {
        vis.markerMat.color.set(isHov ? '#ffd166' : isAct ? '#38bdf8' : '#7dd3fc');
        vis.markerMat.opacity = isHov ? 1.0 : isAct ? 0.95 : 0.68;
        vis.marker.scale.setScalar(isHov ? 1.45 : isAct ? 1.2 : 1.0);
      }
    }
    wakeUp();
  };

  const syncSize = () => {
    if (card.classList.contains('collapsed')) return;
    const w = Math.max(stage.clientWidth, 160);
    const h = Math.max(stage.clientHeight, 100);
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };

  const renderOnce = now => {
    if (card.classList.contains('collapsed')) return;
    syncSize();
    uniforms.uTime.value = now / 1000;
    yaw += (targetYaw - yaw) * 0.12;
    pitch += (targetPitch - pitch) * 0.12;
    lookTarget.lerp(targetGoal, 0.12);
    const aspectFit = Math.max(1, 1.72 / Math.max(cam.aspect, 0.5));
    const radius = (card.classList.contains('expanded') ? 13200 : 14200) * aspectFit;
    cam.position.set(
      lookTarget.x + Math.sin(yaw) * Math.cos(pitch) * radius,
      lookTarget.y + Math.sin(pitch) * radius,
      lookTarget.z + Math.cos(yaw) * Math.cos(pitch) * radius
    );
    cam.lookAt(lookTarget);
    renderer.render(scene, cam);
  };

  const tick = now => {
    rafId = 0;
    renderOnce(now);
    const expanded = card.classList.contains('expanded');
    if (pointerInside || expanded || now - lastActiveAt < 650) {
      rafId = requestAnimationFrame(tick);
    }
  };
  function wakeUp() {
    lastActiveAt = performance.now();
    if (!rafId && !card.classList.contains('collapsed')) {
      rafId = requestAnimationFrame(tick);
    }
  }

  // ---------- Pointage 3D rayon -> plan du lac y = 0 pour sélectionner une zone à la souris / au toucher
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const planeY0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPt = new THREE.Vector3();

  const pickZoneAt = (clientX, clientY) => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, cam);
    if (!raycaster.ray.intersectPlane(planeY0, hitPt)) return null;
    const pad = card.classList.contains('expanded') ? 160 : 280;
    for (const z of BOX_ZONES_SORTED) {
      const boxPad = z.box.len < 1200 ? pad : 0;
      if (isPointInZoneBox(hitPt.x, hitPt.z, z.box, boxPad)) return z;
    }
    // Vérifie si le clic tombe sur le lac lui-même -> « Lac entier »
    const gi = Math.round((hitPt.x - GRID_MIN_X) / GRID_STEP);
    const gj = Math.round((hitPt.z - GRID_MIN_Z) / GRID_STEP);
    if (gi >= 0 && gj >= 0 && gi < GNX && gj < GNZ && raw[gj * GNX + gi] > 0) {
      return LAKE_ZONES[0];
    }
    return null;
  };

  let dragging = false, downX = 0, downY = 0, prevX = 0, prevY = 0;
  canvas.addEventListener('pointerdown', e => {
    dragging = true;
    downX = prevX = e.clientX;
    downY = prevY = e.clientY;
    wakeUp();
  });
  window.addEventListener('pointerup', () => { dragging = false; }, { passive: true });
  canvas.addEventListener('pointermove', e => {
    pointerInside = true;
    wakeUp();
    if (dragging && Math.hypot(e.clientX - downX, e.clientY - downY) > 5) {
      targetYaw = THREE.MathUtils.clamp(targetYaw - (e.clientX - prevX) * 0.005, -0.65, 0.85);
      targetPitch = THREE.MathUtils.clamp(targetPitch + (e.clientY - prevY) * 0.004, 0.26, 1.15);
      prevX = e.clientX;
      prevY = e.clientY;
      return;
    }
    const z = pickZoneAt(e.clientX, e.clientY);
    if (z && z.id === 'lac' && onClickLakePoint) {
      freeHoverRing.position.set(hitPt.x, 48, hitPt.z);
      freeHoverRing.visible = true;
      setHovered(null);
      badgeEl.textContent = 'Cliquer pour voler vers ce secteur du lac';
    } else {
      freeHoverRing.visible = false;
      setHovered(z ? z.id : null);
    }
  });
  canvas.addEventListener('pointerup', e => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const z = pickZoneAt(e.clientX, e.clientY);
    if (!z) return;
    if (z.id === 'lac' && onClickLakePoint) {
      if (card.classList.contains('expanded')) setExpanded(false);
      onClickLakePoint({ x: hitPt.x, z: hitPt.z });
      return;
    }
    triggerZone(z);
  });
  card.addEventListener('pointerenter', () => { pointerInside = true; wakeUp(); });
  card.addEventListener('pointerleave', () => { pointerInside = false; freeHoverRing.visible = false; setHovered(null); });

  function setHovered(id) {
    if (hoveredId === id) return;
    hoveredId = id;
    syncVisualHighlight();
  }
  function setActive(id) {
    currentId = id;
    syncVisualHighlight();
  }
  function setExpanded(open) {
    card.classList.remove('collapsed');
    card.classList.toggle('expanded', open);
    backdrop.classList.toggle('open', open);
    btnExpand.textContent = open ? '⤡' : '⤢';
    btnCollapse.textContent = '−';
    setTimeout(() => { syncSize(); wakeUp(); }, 20);
  }
  const toggleCollapse = () => {
    if (card.classList.contains('expanded')) { setExpanded(false); return; }
    const c = card.classList.toggle('collapsed');
    btnCollapse.textContent = c ? '+' : '−';
    if (!c) setTimeout(() => { syncSize(); wakeUp(); }, 20);
  };

  btnExpand.addEventListener('click', e => { e.stopPropagation(); setExpanded(!card.classList.contains('expanded')); });
  btnCollapse.addEventListener('click', e => { e.stopPropagation(); toggleCollapse(); });
  headToggle.addEventListener('click', toggleCollapse);
  backdrop.addEventListener('click', () => setExpanded(false));
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && card.classList.contains('expanded')) setExpanded(false);
  });
  window.addEventListener('resize', () => { syncSize(); wakeUp(); });

  syncVisualHighlight();
  requestAnimationFrame(now => renderOnce(now));

  return { setActive, setExpanded, setCameraPose, element: card };
}
