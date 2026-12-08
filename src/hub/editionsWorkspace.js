// Panneaux spécialisés des versions Visite (visite), Atelier & Données (studio) et Fun & Jeux (fun)
import * as THREE from 'three';
import { MAQUETTES_ACTIVES } from '../maquettesConfig.js';
import { APP_SCOPE } from '../appScope.js';
import {
  parseStudioData,
  collectFieldKeys,
  buildTurnkeyPack,
  encodePackToUrlParam,
  buildStandaloneHtmlLauncher,
} from './studioFormats.js';

function buildVisiteStops(toXZ) {
  const [bx, bz] = toXZ(44.4876, -1.0748);
  const [cx, cz] = toXZ(44.4937, -1.0772);
  return [
    { id: 'mairie', name: 'Place de la Mairie', sub: 'Cœur de bourg HD & rues commerçantes', x: 4918, z: -340, dx: -250, dy: 145, dz: 300, walk: { x: 4944, z: -296, yaw: 1.08 } },
    { id: 'eglise', name: 'Église Saint-Sauveur', sub: 'Néo-roman landais & parvis monumental', x: 5122, z: -484, dx: -185, dy: 105, dz: 195, walk: { x: 5104.5, z: -476.5, yaw: -1.18 } },
    { id: 'grands-lacs', name: 'Av. des Grands Lacs', sub: 'Commerces, boutiques & promenade HD', x: 4835, z: -175, dx: 165, dy: 95, dz: -185, walk: { x: 4862.5, z: -211.0, yaw: 2.43 } },
    { id: 'place-marche', name: 'Place du Marché', sub: 'Halle landaise, étals, L’Amassa & arbres', x: 4872, z: -136, dx: -52, dy: 34, dz: -52, walk: { x: 4854.0, z: -154.5, yaw: -2.42 } },
    { id: 'cafe', name: 'Café du Lac', sub: 'Terrasse animée & portail jeu bourg', x: 4963, z: -306, dx: -185, dy: 98, dz: 195, walk: { x: 4947.5, z: -298.5, yaw: -1.12 } },
    { id: 'musee', name: 'Musée du Lac', sub: 'CRESS, pirogue illuminée & totem 3D', x: 4973.3, z: -212.8, dx: -155, dy: 88, dz: -185, walk: { x: 4960.8, z: -233.2, yaw: -2.59 } },
    { id: 'beaurivage', name: 'Port de Beaurivage', sub: 'Pontons, plage sud-est & plaisance', x: bx, z: bz, dx: -320, dy: 165, dz: 340, walk: { x: bx + 18, z: bz + 22, yaw: 2.2 } },
    { id: 'estey', name: 'Port de l’Estey', sub: 'Cinq pontons, flotte & passe ouest', x: 2875, z: -105, dx: 240, dy: 135, dz: 260, walk: { x: 2890, z: -8, yaw: 0.16 } },
    { id: 'caton', name: 'Plage de Caton', sub: 'Rivage de sable, pins & poste de secours', x: cx, z: cz, dx: -340, dy: 175, dz: 360, walk: { x: 4862, z: -1418, yaw: 1.38 } },
  ];
}

const SUNKEN_CITIES = [
  { id: 'losa', name: 'Losa', period: 'Gallo-romain (Ier–IIIe s.)', lat: 44.4962, lon: -1.0785, hint: 'Au nord de la baie de Sanguinet, près de l’exutoire' },
  { id: 'estey', name: 'L’Estey du Large', period: 'Âge du Fer (~7 m de fond)', lat: 44.4872, lon: -1.0965, hint: 'Entre l’Estey et le seuil central de la baie' },
  { id: 'put-blanc', name: 'Put Blanc', period: '23 pirogues monoxyles', lat: 44.4898, lon: -1.0890, hint: 'Hauts-fonds au large de Sanguinet et du Pavillon' },
  { id: 'matocq', name: 'Matocq', period: 'Âge du Bronze (1800 av. J.-C.)', lat: 44.4935, lon: -1.1165, hint: 'Ancien méandre profond de la vallée de la Gourgue' },
  { id: 'fort-eau', name: 'Fort-de-l’Eau', period: 'Site submergé ouest Estey', lat: 44.4835, lon: -1.1025, hint: 'Au sud-ouest vers le port de l’Estey' },
];

const SAMPLE_GEOJSON = JSON.stringify({
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { name: 'Pointe de Caton · Mesure', value: 4.5, color: '#38bdf8' }, geometry: { type: 'Point', coordinates: [-1.0802, 44.4948] } },
    { type: 'Feature', properties: { name: 'Sonde Fosse Centrale', value: 21.6, color: '#fbbf24' }, geometry: { type: 'Point', coordinates: [-1.1819, 44.4907] } },
    { type: 'Feature', properties: { name: 'Halte Bourg / Place Mairie', value: 8.0, color: '#34d399' }, geometry: { type: 'Point', coordinates: [-1.0758, 44.4836] } },
    { type: 'Feature', properties: { name: 'Transect Baie → Estey', color: '#f59e0b' }, geometry: { type: 'LineString', coordinates: [[-1.0762, 44.4867], [-1.0875, 44.4865], [-1.1015, 44.4820]] } },
  ],
}, null, 2);

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function injectEditionStyles() {
  if (document.getElementById('editions-ws-css')) return;
  const st = document.createElement('style');
  st.id = 'editions-ws-css';
  st.textContent = `
    body:is(.intro, .tour-on) :is(#visite-panel, #studio-panel, #fun-panel, #studio-custom-banner) {
      display: none !important;
    }
    body:not([data-profile="visite"]) #visite-panel,
    body:not([data-profile="studio"]) :is(#studio-panel, #studio-custom-banner),
    body:not([data-profile="fun"]) #fun-panel {
      display: none !important;
    }
    body.visite-contemplation :is(#visite-panel, #ui, #top-tools, #hud-left, #src, #pois, #zone-map-card, #sonar-box, #walk-btn, #walk-hint, #walk-minimap, #walk-portal-prompt) {
      opacity: 0 !important;
      pointer-events: none !important;
    }
    #vp-contemplation-exit {
      position: fixed;
      top: 14px;
      right: 14px;
      z-index: 60;
      height: 30px;
      padding: 0 11px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: var(--glass-bg-strong, rgba(10, 17, 27, 0.84));
      color: #eef5fc;
      font: inherit;
      font-weight: 300;
      font-size: 11.2px;
      cursor: pointer;
      display: none;
      align-items: center;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }
    body.visite-contemplation #vp-contemplation-exit { display: inline-flex; }
    #vp-contemplation-exit:hover { border-color: rgba(125, 211, 252, 0.72); color: #ffffff; }
    .ed-panel {
      position: fixed;
      top: 66px;
      right: 20px;
      z-index: 26;
      width: min(362px, calc(100vw - 24px));
      max-height: calc(100vh - 190px);
      display: flex;
      flex-direction: column;
      border-radius: var(--r-panel, 6px);
      background:
        radial-gradient(120% 70% at 15% 0%, color-mix(in srgb, var(--ed-accent, #38bdf8) 14%, transparent), transparent 64%),
        var(--glass-bg-strong, rgba(10, 17, 27, 0.86));
      backdrop-filter: blur(18px) saturate(145%);
      -webkit-backdrop-filter: blur(18px) saturate(145%);
      border: 1px solid color-mix(in srgb, var(--ed-accent, #38bdf8) 32%, rgba(255, 255, 255, 0.11));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 18px 46px rgba(0, 0, 0, 0.42);
      color: #eef5fc;
      overflow: hidden;
      font-weight: 300;
    }
    .ed-panel.collapsed { max-height: none; width: auto; min-width: 196px; max-width: 260px; }
    .ed-panel.collapsed .ed-body { display: none; }
    .ed-panel.collapsed .ed-kicker { display: none; }
    .ed-panel [hidden] { display: none !important; }
    .ed-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .ed-panel.collapsed .ed-head { border-bottom: 0; padding: 6px 10px; gap: 8px; }
    .ed-panel.collapsed .ed-title { font-size: 12.5px; white-space: nowrap; }
    .ed-head-l { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
    .ed-kicker {
      font-size: 10.6px;
      font-weight: 300;
      color: color-mix(in srgb, var(--ed-accent, #38bdf8) 76%, #ffffff);
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .ed-title {
      font-size: 13.5px;
      font-weight: 300;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ed-body {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 10px 12px 12px;
      overflow-y: auto;
      min-height: 0;
    }
    .ed-sec-lbl {
      font-size: 11px;
      font-weight: 300;
      color: rgba(203, 219, 236, 0.85);
      margin-bottom: 4px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .ed-row {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .ed-btn {
      height: 29px;
      padding: 0 9px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.13);
      background: rgba(255, 255, 255, 0.06);
      color: #eef5fc;
      font: inherit;
      font-weight: 300;
      font-size: 11px;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: border-color 0.16s ease, background 0.16s ease;
    }
    .ed-btn:hover {
      border-color: color-mix(in srgb, var(--ed-accent, #38bdf8) 74%, #ffffff);
      background: color-mix(in srgb, var(--ed-accent, #38bdf8) 18%, rgba(8, 18, 32, 0.72));
      color: #ffffff;
    }
    .ed-btn.active {
      border-color: var(--ed-accent, #38bdf8);
      background: color-mix(in srgb, var(--ed-accent, #38bdf8) 24%, rgba(8, 18, 32, 0.78));
      box-shadow: inset 0 -2px 0 var(--ed-accent, #38bdf8);
    }
    .ed-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }
    .ed-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ed-card {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 8px 10px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.10);
      background: rgba(8, 15, 26, 0.62);
      color: #eef5fc;
      text-align: left;
      text-decoration: none;
      font: inherit;
      font-weight: 300;
      cursor: pointer;
      transition: border-color 0.16s ease, background 0.16s ease;
    }
    .ed-card:hover {
      border-color: color-mix(in srgb, var(--ed-accent, #38bdf8) 76%, #ffffff);
      background: color-mix(in srgb, var(--ed-accent, #38bdf8) 14%, rgba(12, 22, 38, 0.88));
    }
    .ed-card-title { font-size: 12px; font-weight: 300; color: #ffffff; }
    .ed-card-sub { font-size: 10.6px; font-weight: 300; color: rgba(203, 219, 236, 0.80); line-height: 1.32; }
    .ed-mono {
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-size: 10.5px;
      font-weight: 300;
      color: #e2e8f0;
    }
    .ed-telem {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 5px;
      padding: 8px 9px;
      border-radius: var(--r-ctl, 3px);
      background: rgba(6, 13, 24, 0.68);
      border: 1px solid rgba(255, 255, 255, 0.09);
    }
    .ed-telem-cell { display: flex; flex-direction: column; gap: 1px; }
    .ed-telem-cell span { font-size: 10px; color: rgba(203, 219, 236, 0.68); }
    #studio-data-txt {
      width: 100%;
      padding: 7px 8px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.13);
      background: rgba(6, 13, 24, 0.78);
      color: #e2e8f0;
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-size: 10.5px;
      font-weight: 300;
      resize: vertical;
    }
    .ed-status {
      font-size: 11px;
      font-weight: 300;
      color: color-mix(in srgb, var(--ed-accent, #38bdf8) 78%, #ffffff);
      min-height: 15px;
    }
    .st-tabs {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4px;
      padding: 2px;
      border-radius: var(--r-ctl, 3px);
      background: rgba(6, 13, 24, 0.52);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .st-tab {
      height: 27px;
      border: 0;
      border-radius: 2px;
      background: transparent;
      color: rgba(203, 219, 236, 0.82);
      font: inherit;
      font-weight: 300;
      font-size: 11px;
      cursor: pointer;
    }
    .st-tab.active {
      background: linear-gradient(180deg, color-mix(in srgb, var(--ed-accent, #f59e0b) 26%, transparent), rgba(8, 18, 32, 0.72));
      box-shadow: inset 0 -2px 0 var(--ed-accent, #f59e0b);
      color: #ffffff;
    }
    .st-input {
      width: 100%;
      height: 28px;
      padding: 0 8px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.13);
      background: rgba(6, 13, 24, 0.78);
      color: #eef5fc;
      font: inherit;
      font-weight: 300;
      font-size: 11.4px;
      outline: none;
    }
    .st-input:focus { border-color: var(--ed-accent, #f59e0b); }
    .st-swatch {
      width: 17px;
      height: 17px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.35);
      cursor: pointer;
      padding: 0;
    }
    .st-swatch.active { outline: 2px solid #ffffff; outline-offset: 1px; }
    .st-field-pill {
      padding: 3px 7px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.04);
      color: rgba(203, 219, 236, 0.82);
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-size: 10px;
      font-weight: 300;
      cursor: pointer;
    }
    .st-field-pill.active {
      border-color: var(--ed-accent, #f59e0b);
      background: color-mix(in srgb, var(--ed-accent, #f59e0b) 22%, rgba(8, 18, 32, 0.78));
      color: #ffffff;
    }
    #studio-js-code {
      width: 100%;
      padding: 8px 9px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(5, 11, 20, 0.88);
      color: #e2e8f0;
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-size: 10.6px;
      font-weight: 300;
      line-height: 1.42;
      resize: vertical;
      tab-size: 2;
    }
    #studio-js-console {
      max-height: 112px;
      overflow-y: auto;
      padding: 7px 9px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.10);
      background: rgba(4, 9, 17, 0.84);
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-size: 10.2px;
      font-weight: 300;
      line-height: 1.4;
      color: #bae6fd;
      white-space: pre-wrap;
    }
    #studio-js-console.err {
      border-color: rgba(244, 63, 94, 0.55);
      color: #fda4af;
    }
    #studio-custom-banner {
      position: fixed;
      top: 62px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 22;
      max-width: min(460px, calc(100vw - 40px));
      padding: 8px 13px;
      border-radius: var(--r-panel, 6px);
      background: var(--glass-bg-strong, rgba(10, 17, 27, 0.84));
      backdrop-filter: blur(18px) saturate(145%);
      -webkit-backdrop-filter: blur(18px) saturate(145%);
      border: 1px solid color-mix(in srgb, var(--st-accent, #f59e0b) 44%, rgba(255, 255, 255, 0.12));
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.42);
      color: #eef5fc;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-weight: 300;
    }
    #studio-custom-banner[hidden] { display: none !important; }
    .scb-top { display: flex; align-items: center; gap: 8px; }
    .scb-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--st-accent, #f59e0b); flex-shrink: 0; }
    .scb-title { font-size: 13px; font-weight: 300; color: #ffffff; }
    .scb-sub { font-size: 11px; font-weight: 300; color: rgba(203, 219, 236, 0.82); }
    .scb-fields { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 2px; }
    .scb-kv {
      padding: 2px 6px;
      border-radius: 3px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.10);
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-size: 10px;
      font-weight: 300;
      color: #e2e8f0;
    }${import.meta.env.DEV ? `
    .st-assets-meta {
      margin-top: 4px;
      color: var(--muted);
      font-weight: 300;
    }
    .st-assets-top {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 6px;
    }
    .st-asset-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      padding: 6px 8px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid var(--glass-border);
      background: var(--glass-bg);
      color: var(--text);
      text-align: left;
      font: inherit;
      font-weight: 300;
      cursor: pointer;
      transition: border-color 0.16s ease, background 0.16s ease;
    }
    .st-asset-item:hover {
      border-color: var(--ed-accent);
      background: var(--glass-bg-strong);
    }
    .st-asset-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
      font-size: 11px;
      font-weight: 300;
      color: var(--text);
    }
    .st-asset-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }
    .st-asset-pb {
      font-size: 10.2px;
      font-weight: 300;
      color: var(--muted);
      line-height: 1.3;
    }` : ''}
    @media (max-width: 640px) {
      .ed-panel {
        top: auto;
        right: 10px;
        left: 10px;
        bottom: 92px;
        width: auto;
        max-height: 46vh;
      }
      .ed-panel.collapsed { left: auto; width: auto; }
    }
  `;
  document.head.appendChild(st);
}

function makePanelShell(id, accent, kickerText, titleText) {
  const el = document.createElement('aside');
  el.id = id;
  el.className = 'ed-panel';
  el.style.setProperty('--ed-accent', accent);
  el.setAttribute('aria-label', titleText);
  el.innerHTML = `
    <div class="ed-head">
      <div class="ed-head-l">
        <span class="ed-kicker">${kickerText}</span>
        <span class="ed-title">${titleText}</span>
      </div>
      <button type="button" class="ed-btn ed-collapse" aria-expanded="true" title="Réduire / Ouvrir">−</button>
    </div>
    <div class="ed-body"></div>
  `;
  const btn = el.querySelector('.ed-collapse');
  btn.addEventListener('click', () => {
    const col = el.classList.toggle('collapsed');
    btn.textContent = col ? '+' : '−';
    btn.setAttribute('aria-expanded', String(!col));
  });
  document.body.appendChild(el);
  return { el, body: el.querySelector('.ed-body') };
}

function compassDirection(dx, dz) {
  const deg = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
  const dirs = ['Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest', 'Ouest', 'Nord-Ouest'];
  return dirs[Math.round(deg / 45) % 8];
}

export function createEditionsWorkspace({
  scene,
  camera,
  controls,
  renderer,
  sunLight = null,
  flyTo,
  clickPing,
  toXZ,
  toLatLon,
  sampleDepthAt,
  sampleSurfaceYAt = null,
  getLandInfoAt,
  getWaterY,
  getExag,
  getCurNgf,
  animateWaterLevel,
  getWaterStyle,
  setWaterStyle,
  setWaveStrength = null,
  getWaveStrength = null,
  setFoam = null,
  walkMode,
  multiVehicleSandbox,
  setMapInterceptor,
  onSelectEdition,
  forceRender,
  showToast,
}) {
  injectEditionStyles();
  let activeEdition = 'visite';
  const VISITE_STOPS = buildVisiteStops(toXZ);

  // ===== 1. VISITE RÉALISTE DE SANGUINET (#visite-panel) =====
  const visite = makePanelShell('visite-panel', '#38bdf8', 'Version Découverte photoréaliste', 'Visite réaliste de Sanguinet');
  visite.body.innerHTML = `
    <div>
      <div class="ed-sec-lbl"><span>Exploration</span></div>
      <div class="ed-row">
        <button type="button" class="ed-btn active" id="vp-mode-drone">Drone libre</button>
        <button type="button" class="ed-btn" id="vp-mode-walk">Piéton 1,72 m</button>
        <button type="button" class="ed-btn" id="vp-start-tour">Visite 7 chapitres</button>
      </div>
    </div>
    <div>
      <div class="ed-sec-lbl"><span>Moment de la journée</span></div>
      <div class="ed-row">
        <button type="button" class="ed-btn" data-vlight="morning">Matin</button>
        <button type="button" class="ed-btn" data-vlight="noon">Midi</button>
        <button type="button" class="ed-btn" data-vlight="sunset">Soir</button>
      </div>
    </div>
    <div class="vp-water">
      <div class="ed-sec-lbl"><span>Eau du lac</span></div>
      <div class="vp-wrow">
        <span class="vp-wlbl">Aspect</span>
        <div class="ed-row vp-seg" id="vp-wstyle">
          <button type="button" class="ed-btn" data-vwstyle="natural">Naturel</button>
          <button type="button" class="ed-btn" data-vwstyle="hybrid">Photo</button>
          <button type="button" class="ed-btn" data-vwstyle="bathy">Profondeurs</button>
        </div>
      </div>
      <div class="vp-wrow">
        <span class="vp-wlbl">Clarté</span>
        <input type="range" class="vp-range" id="vp-clarity" min="0" max="100" step="1" value="100" aria-label="Clarté de l’eau" />
        <span class="vp-wval" id="vp-clarity-v">100 %</span>
      </div>
      <div class="vp-wrow">
        <span class="vp-wlbl">Niveau</span>
        <div class="ed-row vp-seg" id="vp-level">
          <button type="button" class="ed-btn active" data-vngf="real" title="Niveau actuel du lac (20,70 m NGF)">Actuel</button>
          <button type="button" class="ed-btn" data-vngf="16.50" title="Époque gallo-romaine · −4,2 m">−4 m</button>
          <button type="button" class="ed-btn" data-vngf="13.40" title="Âge du Fer · −7,3 m">−7 m</button>
          <button type="button" class="ed-btn" data-vngf="7.40" title="Âge du Bronze · −13,3 m">−13 m</button>
        </div>
      </div>
      <div class="vp-wrow">
        <span class="vp-wlbl">Écume</span>
        <div class="ed-row vp-seg" id="vp-foam">
          <button type="button" class="ed-btn active" data-vfoam="1">Oui</button>
          <button type="button" class="ed-btn" data-vfoam="0">Non</button>
        </div>
      </div>
    </div>
    <div>
      <div class="ed-sec-lbl"><span>Immersion</span></div>
      <div class="ed-row">
        <button type="button" class="ed-btn" id="vp-sound-btn">Son nature</button>
        <button type="button" class="ed-btn" id="vp-contemplation-btn" title="Masquer l’interface (touche H)">Plein écran (H)</button>
      </div>
    </div>
    <!-- 07/12/2026 : section « Objectif caméra » retirée du menu à la demande de Low (la caméra reste en 48°).
    <div>
      <div class="ed-sec-lbl"><span>Objectif caméra</span></div>
      <div class="ed-row" id="vp-lenses">
        <button type="button" class="ed-btn active" data-vlens="wide">48°</button>
        <button type="button" class="ed-btn" data-vlens="cinema">36°</button>
        <button type="button" class="ed-btn" data-vlens="tele">26°</button>
        <button type="button" class="ed-btn" data-vlens="ortho">Ortho</button>
      </div>
    </div> -->
    <div>
      <div class="ed-sec-lbl"><span>Escales à Sanguinet</span></div>
      <div class="ed-grid" id="vp-stops"></div>
    </div>
    <div>
      <div class="ed-sec-lbl"><span>Jeux &amp; applications découverte</span></div>
      <div class="ed-list">
        <a class="ed-card" href="./jeu.html">
          <span class="ed-card-title">Jeu Sanguinet · Exploration bourg 3D</span>
          <span class="ed-card-sub">Circuits Tour Mairie, Grand Tour et circulation locale</span>
        </a>
        <a class="ed-card" href="./musee.html">
          <span class="ed-card-title">Musée &amp; Villages engloutis 3D</span>
          <span class="ed-card-sub">4 000 ans d’histoire subaquatique et collection CRESS</span>
        </a>
        <a class="ed-card" href="./balade.html">
          <span class="ed-card-title">Route des Lacs · Balade parallaxe</span>
          <span class="ed-card-sub">Promenade entre pins maritimes et rivages landais</span>
        </a>
      </div>
    </div>
    ${MAQUETTES_ACTIVES ? `<div>
      <div class="ed-sec-lbl"><span>Maquettes HD dédiées</span></div>
      <div class="ed-row">
        <a class="ed-btn" href="./sanguinet.html">Bourg HD</a>
        <a class="ed-btn" href="./ports.html">Ports 3D</a>
        <a class="ed-btn" href="./caton.html">Caton</a>
        <a class="ed-btn" href="./gourgue.html">Gourgue</a>
      </div>
    </div>` : ''}
  `;
  // Périmètre réduit (src/appScope.js) : visite 7 chapitres, escales et liens vers les jeux / pages annexes masqués
  if (!APP_SCOPE.guidedTour) {
    visite.body.querySelector('#vp-start-tour')?.style.setProperty('display', 'none');
    const stopsSec = visite.body.querySelector('#vp-stops')?.parentElement;
    if (stopsSec) stopsSec.style.display = 'none';
  }
  if (!APP_SCOPE.annexPages) {
    for (const lbl of visite.body.querySelectorAll('.ed-sec-lbl')) {
      if (/Jeux/.test(lbl.textContent)) lbl.parentElement.style.display = 'none';
    }
  }
  const btnModeDrone = visite.body.querySelector('#vp-mode-drone');
  const btnModeWalk = visite.body.querySelector('#vp-mode-walk');
  const setVisiteCollapsed = col => {
    const btnCol = visite.el.querySelector('.ed-collapse');
    visite.el.classList.toggle('collapsed', Boolean(col));
    if (btnCol) {
      btnCol.textContent = col ? '+' : '−';
      btnCol.setAttribute('aria-expanded', String(!col));
    }
  };
  const syncWalkUi = isWalk => {
    btnModeDrone?.classList.toggle('active', !isWalk);
    btnModeWalk?.classList.toggle('active', Boolean(isWalk));
  };
  btnModeDrone?.addEventListener('click', () => {
    walkMode?.exit?.();
    syncWalkUi(false);
    setVisiteCollapsed(false);
  });
  btnModeWalk?.addEventListener('click', () => {
    walkMode?.enter?.();
    syncWalkUi(Boolean(walkMode?.active));
    if (walkMode?.active) setVisiteCollapsed(true);
  });

  const vpStops = visite.body.querySelector('#vp-stops');
  for (const s of VISITE_STOPS) {
    const b = document.createElement('div');
    b.className = 'ed-card';
    b.role = 'button';
    b.tabIndex = 0;
    b.innerHTML = `
      <span class="ed-card-title">${s.name}</span>
      <span class="ed-card-sub">${s.sub}</span>
      <div class="ed-row" style="margin-top:5px">
        <button type="button" class="ed-btn" data-walk-stop="${s.id}" style="height:22px;padding:0 7px;font-size:10px">À pied</button>
      </div>
    `;
    const flyStop = () => {
      if (walkMode?.active) walkMode.exit();
      walkMode?.setPreferredSpawn?.(s.walk);
      flyTo(new THREE.Vector3(s.x, 8, s.z), new THREE.Vector3(s.x + s.dx, s.dy, s.z + s.dz), 950);
      clickPing?.trigger?.(s.x, getWaterY?.() ?? 0, s.z, '#38bdf8');
    };
    b.addEventListener('click', flyStop);
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flyStop(); } });
    b.querySelector('[data-walk-stop]')?.addEventListener('click', e => {
      e.stopPropagation();
      walkMode?.enter?.(s.walk);
      syncWalkUi(Boolean(walkMode?.active));
      if (walkMode?.active) setVisiteCollapsed(true);
    });
    vpStops.appendChild(b);
  }
  visite.body.querySelectorAll('[data-vlight]').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelector(`#light-presets [data-light="${b.dataset.vlight}"]`)?.click();
    });
  });
  // ===== Eau du lac (07/12/2026) : réglages simples, branchés sur les commandes d'origine de main.js =====
  if (!document.getElementById('vp-water-style')) {
    const st = document.createElement('style');
    st.id = 'vp-water-style';
    st.textContent = `
      .vp-water { display: flex; flex-direction: column; gap: 7px; }
      .vp-water .ed-sec-lbl { margin-bottom: 0; }
      .vp-wrow { display: grid; grid-template-columns: 52px 1fr auto; align-items: center; gap: 8px; }
      .vp-wrow .vp-seg { grid-column: 2 / 4; flex-wrap: nowrap; gap: 4px; }
      .vp-wrow .vp-seg .ed-btn { flex: 1 1 0; min-width: 0; height: 26px; padding: 0 6px; }
      .vp-wlbl { font-size: 10.5px; font-weight: 300; color: rgba(203, 219, 236, 0.62); letter-spacing: 0.02em; }
      .vp-wval { font-size: 10.5px; font-weight: 300; color: rgba(226, 238, 250, 0.82); font-variant-numeric: tabular-nums; min-width: 34px; text-align: right; }
      .vp-range { -webkit-appearance: none; appearance: none; width: 100%; height: 22px; background: transparent; margin: 0; cursor: pointer; }
      .vp-range::-webkit-slider-runnable-track { height: 2px; border-radius: 2px;
        background: linear-gradient(90deg, var(--ed-accent, #38bdf8) var(--vp-fill, 100%), rgba(255, 255, 255, 0.14) var(--vp-fill, 100%)); }
      .vp-range::-moz-range-track { height: 2px; border-radius: 2px; background: rgba(255, 255, 255, 0.14); }
      .vp-range::-moz-range-progress { height: 2px; border-radius: 2px; background: var(--ed-accent, #38bdf8); }
      .vp-range::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 12px; margin-top: -5px; border-radius: 50%;
        background: #f1f7fd; border: 0; box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.22); }
      .vp-range::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; background: #f1f7fd; border: 0; box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.22); }
    `;
    document.head.appendChild(st);
  }
  const vpPick = (sel, attr, val) => {
    for (const b of visite.body.querySelectorAll(sel)) b.classList.toggle('active', b.dataset[attr] === String(val));
  };
  const syncWaterUi = () => {
    vpPick('[data-vwstyle]', 'vwstyle', getWaterStyle?.() ?? 'hybrid');
    const op = document.getElementById('op');
    const clr = visite.body.querySelector('#vp-clarity');
    if (op && clr && document.activeElement !== clr) {
      clr.value = op.value;
      clr.style.setProperty('--vp-fill', `${op.value}%`);
      visite.body.querySelector('#vp-clarity-v').textContent = `${Math.round(+op.value)} %`;
    }
    const ngf = getCurNgf?.();
    if (Number.isFinite(ngf)) {
      for (const b of visite.body.querySelectorAll('[data-vngf]')) {
        const era = document.querySelector(`#ngf-eras [data-ngf="${b.dataset.vngf}"]`);
        b.classList.toggle('active', Boolean(era?.classList.contains('active')));
      }
    }
  };
  visite.body.querySelectorAll('[data-vwstyle]').forEach(b => {
    b.addEventListener('click', () => { setWaterStyle?.(b.dataset.vwstyle, false); syncWaterUi(); });
  });
  visite.body.querySelectorAll('[data-vwave]').forEach(b => {
    b.addEventListener('click', () => {
      setWaveStrength?.(+b.dataset.vwave);
      vpPick('[data-vwave]', 'vwave', b.dataset.vwave);
      forceRender?.();
    });
  });
  visite.body.querySelectorAll('[data-vfoam]').forEach(b => {
    b.addEventListener('click', () => {
      setFoam?.(+b.dataset.vfoam);
      vpPick('[data-vfoam]', 'vfoam', b.dataset.vfoam);
      forceRender?.();
    });
  });
  visite.body.querySelector('#vp-clarity')?.addEventListener('input', e => {
    const op = document.getElementById('op');
    if (!op) return;
    op.value = e.target.value;
    op.dispatchEvent(new Event('input', { bubbles: true }));
    e.target.style.setProperty('--vp-fill', `${e.target.value}%`);
    visite.body.querySelector('#vp-clarity-v').textContent = `${Math.round(+e.target.value)} %`;
  });
  visite.body.querySelectorAll('[data-vngf]').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelector(`#ngf-eras [data-ngf="${b.dataset.vngf}"]`)?.click();
      setTimeout(syncWaterUi, 1300);
    });
  });
  syncWaterUi();

  visite.body.querySelectorAll('[data-vlens]').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelector(`#cam-lenses [data-lens="${b.dataset.vlens}"]`)?.click();
    });
  });
  visite.body.querySelector('#vp-start-tour')?.addEventListener('click', () => {
    if (walkMode?.active) walkMode.exit();
    document.getElementById('btn-tour')?.click();
  });

  // Synthèse sonore douce Web Audio (brise dans les pins maritimes, clapotis du lac & oiseaux discrets)
  let natureAudio = null;
  let natureOn = false;
  const btnNatureSound = visite.body.querySelector('#vp-sound-btn');
  const toggleNatureSound = force => {
    const want = force !== undefined ? Boolean(force) : !natureOn;
    natureOn = want;
    btnNatureSound?.classList.toggle('active', want);
    if (want) {
      if (!natureAudio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { showToast?.('Audio Web non disponible sur ce navigateur'); natureOn = false; btnNatureSound?.classList.remove('active'); return; }
        const ctx = new AC();
        const master = ctx.createGain();
        master.gain.value = 0.0;
        master.connect(ctx.destination);

        const len = ctx.sampleRate * 3;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + w * 0.029;
          b1 = 0.985 * b1 + w * 0.032;
          b2 = 0.950 * b2 + w * 0.048;
          ch[i] = (b0 + b1 + b2) * 0.25;
        }
        const windSrc = ctx.createBufferSource();
        windSrc.buffer = buf;
        windSrc.loop = true;
        const windFilter = ctx.createBiquadFilter();
        windFilter.type = 'bandpass';
        windFilter.frequency.value = 340;
        windFilter.Q.value = 0.7;
        const windGain = ctx.createGain();
        windGain.gain.value = 0.22;
        const windLfo = ctx.createOscillator();
        windLfo.frequency.value = 0.14;
        const windLfoGain = ctx.createGain();
        windLfoGain.gain.value = 120;
        windLfo.connect(windLfoGain);
        windLfoGain.connect(windFilter.frequency);
        windSrc.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(master);

        const waterSrc = ctx.createBufferSource();
        waterSrc.buffer = buf;
        waterSrc.loop = true;
        const waterFilter = ctx.createBiquadFilter();
        waterFilter.type = 'lowpass';
        waterFilter.frequency.value = 210;
        const waterGain = ctx.createGain();
        waterGain.gain.value = 0.18;
        const waterLfo = ctx.createOscillator();
        waterLfo.frequency.value = 0.22;
        const waterLfoGain = ctx.createGain();
        waterLfoGain.gain.value = 0.09;
        waterLfo.connect(waterLfoGain);
        waterLfoGain.connect(waterGain.gain);
        waterSrc.connect(waterFilter);
        waterFilter.connect(waterGain);
        waterGain.connect(master);

        windSrc.start();
        windLfo.start();
        waterSrc.start();
        waterLfo.start();
        const chirpTimer = APP_SCOPE.birds ? setInterval(() => {
          if (!natureOn || ctx.state !== 'running') return;
          const t = ctx.currentTime;
          const osc = ctx.createOscillator();
          const cg = ctx.createGain();
          osc.type = 'sine';
          const f0 = 2600 + Math.random() * 1100;
          osc.frequency.setValueAtTime(f0, t);
          osc.frequency.exponentialRampToValueAtTime(f0 * (1.18 + Math.random() * 0.2), t + 0.08);
          cg.gain.setValueAtTime(0.0001, t);
          cg.gain.linearRampToValueAtTime(0.018, t + 0.02);
          cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
          osc.connect(cg);
          cg.connect(master);
          osc.start(t);
          osc.stop(t + 0.16);
        }, 4200) : 0;
        natureAudio = { ctx, master, chirpTimer };
      }
      natureAudio.ctx.resume?.();
      natureAudio.master.gain.setTargetAtTime(0.65, natureAudio.ctx.currentTime, 0.35);
      showToast?.('Ambiance sonore des Landes activée');
    } else if (natureAudio) {
      natureAudio.master.gain.setTargetAtTime(0.0001, natureAudio.ctx.currentTime, 0.2);
      showToast?.('Son nature coupé');
    }
  };
  btnNatureSound?.addEventListener('click', () => toggleNatureSound());

  // Mode Contemplation (masque toute l'interface avec un seul bouton discret de retour, touche H)
  const exitContemplationBtn = document.createElement('button');
  exitContemplationBtn.id = 'vp-contemplation-exit';
  exitContemplationBtn.type = 'button';
  exitContemplationBtn.textContent = 'Afficher l’interface · H';
  document.body.appendChild(exitContemplationBtn);
  const btnContemplation = visite.body.querySelector('#vp-contemplation-btn');
  const setContemplation = on => {
    const next = Boolean(on) && activeEdition === 'visite';
    document.body.classList.toggle('visite-contemplation', next);
    btnContemplation?.classList.toggle('active', next);
  };
  btnContemplation?.addEventListener('click', () => setContemplation(!document.body.classList.contains('visite-contemplation')));
  exitContemplationBtn.addEventListener('click', () => setContemplation(false));
  window.addEventListener('keydown', e => {
    if (activeEdition !== 'visite') return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'KeyH' && !e.repeat) {
      setContemplation(!document.body.classList.contains('visite-contemplation'));
    } else if (e.code === 'Escape' && document.body.classList.contains('visite-contemplation')) {
      setContemplation(false);
    }
  });

  // ===== 2. ATELIER, CODE & DONNÉES LIBRES (#studio-panel) =====
  const studio = makePanelShell('studio-panel', '#f59e0b', 'Double Studio Sans-Code & SDK', 'Atelier, Code & Données libres');
  const studioGroup = new THREE.Group();
  studioGroup.name = 'StudioCustomGeoLayer';
  const pluginGroup = new THREE.Group();
  pluginGroup.name = 'StudioPluginLayer';
  scene.add(studioGroup, pluginGroup);

  const SAMPLE_GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1">
  <wpt lat="44.4948" lon="-1.0802"><name>Pointe de Caton</name><ele>21.2</ele><desc>Départ parcours nautique</desc></wpt>
  <wpt lat="44.4876" lon="-1.0748"><name>Port de Beaurivage</name><ele>20.7</ele><desc>Mise à l'eau principale</desc></wpt>
  <trk><name>Boucle Baie de Sanguinet</name><trkseg>
    <trkpt lat="44.4876" lon="-1.0748"></trkpt>
    <trkpt lat="44.4912" lon="-1.0842"></trkpt>
    <trkpt lat="44.4948" lon="-1.0802"></trkpt>
    <trkpt lat="44.4876" lon="-1.0748"></trkpt>
  </trkseg></trk>
</gpx>`;

  const SDK_PRESETS = {
    bouees: `// Exemple 1 : Couronne de 12 bouées lumineuses autour de Losa
const [lx, lz] = sdk.toXZ(44.4962, -1.0785);
const buoys = [];
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2;
  const x = lx + Math.cos(a) * 190;
  const z = lz + Math.sin(a) * 190;
  const mesh = new sdk.THREE.Mesh(
    new sdk.THREE.SphereGeometry(8, 12, 10),
    new sdk.THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.7 })
  );
  mesh.position.set(x, 6, z);
  sdk.pluginGroup.add(mesh);
  buoys.push({ mesh, phase: a });
}
sdk.onTick((_dt, t) => {
  for (const b of buoys) b.mesh.position.y = 5 + Math.sin(t * 2.4 + b.phase) * 2.2;
});
sdk.flyTo({ x: lx, y: 0, z: lz }, { x: lx - 480, y: 310, z: lz + 540 }, 950);
sdk.log('12 bouées 3D animées créées autour de Losa');`,
    scan: `// Exemple 2 : Scan bathymétrique le long d'un transect
const [x0, z0] = sdk.toXZ(44.4876, -1.0748);
const [x1, z1] = sdk.toXZ(44.4962, -1.0965);
let maxD = 0, sum = 0;
const n = 20;
for (let i = 0; i <= n; i++) {
  const k = i / n;
  const x = x0 + (x1 - x0) * k;
  const z = z0 + (z1 - z0) * k;
  const d = sdk.sampleDepthAt(x, z) || 0;
  if (d > maxD) maxD = d;
  sum += d;
  const h = Math.max(8, d * 12);
  const col = new sdk.THREE.Mesh(
    new sdk.THREE.CylinderGeometry(3.5, 5.5, h, 8),
    new sdk.THREE.MeshStandardMaterial({ color: d > 5 ? '#f59e0b' : '#34d399', emissive: '#0ea5e9', emissiveIntensity: 0.25 })
  );
  col.position.set(x, h * 0.5, z);
  sdk.pluginGroup.add(col);
}
sdk.flyTo({ x: (x0 + x1) * 0.5, y: 0, z: (z0 + z1) * 0.5 }, { x: x0 + 280, y: 620, z: z0 + 780 }, 950);
sdk.log(\`Scan 21 sondes · prof. max \${maxD.toFixed(2)} m · moy. \${(sum / (n + 1)).toFixed(2)} m\`);`,
    ngf: `// Exemple 3 : Simulation douce d'étiage NGF
let phase = 0;
sdk.setWaterNgf(19.65, 900);
sdk.onTick(dt => {
  phase += dt * 0.45;
  const target = 20.15 + Math.sin(phase) * 0.65;
  sdk.setWaterNgf(target, 0);
});
sdk.log('Oscillation NGF active (19,50 m à 20,80 m NGF)');`,
  };

  let studioItems = [];
  let studioActiveTab = 'nocode';
  let studioConfig = {
    title: '',
    subtitle: '',
    accent: '#f59e0b',
    visibleFields: null,
  };
  let selectedStudioItem = null;
  let pluginTickCbs = [];
  let pluginCleanups = [];
  let pluginElapsed = 0;

  const customBanner = document.createElement('aside');
  customBanner.id = 'studio-custom-banner';
  customBanner.hidden = true;
  document.body.appendChild(customBanner);

  studio.body.innerHTML = `
    <div class="st-tabs" role="tablist">
      <button type="button" class="st-tab active" data-sttab="nocode">Sans-Code &amp; Données</button>
      <button type="button" class="st-tab" data-sttab="dev">Code JS &amp; Inspecteur</button>
    </div>

    <div id="st-pane-nocode" style="display:flex;flex-direction:column;gap:9px">
      <div>
        <div class="ed-sec-lbl">
          <span>Multi-formats (CSV, GeoJSON, GPX, KML)</span>
          <span class="ed-mono" id="studio-layer-count">0 entité</span>
        </div>
        <input type="file" id="studio-file-in" accept=".geojson,.json,.csv,.tsv,.gpx,.kml" hidden />
        <div class="ed-row" style="margin-bottom:5px">
          <button type="button" class="ed-btn" id="studio-import-btn">Importer</button>
          <button type="button" class="ed-btn" id="studio-gpx-btn">Exemple GPX</button>
          <button type="button" class="ed-btn" id="studio-sample-btn">Exemple GeoJSON</button>
          <button type="button" class="ed-btn" id="studio-tpl-btn">Modèle CSV</button>
          <button type="button" class="ed-btn" id="studio-clear-btn">Vider</button>
        </div>
        <textarea id="studio-data-txt" rows="4" placeholder='GeoJSON, CSV (lat,lon,name,value,color), GPX (<gpx>), KML (<kml>) ou Pack JSON'></textarea>
        <div class="ed-row" style="margin-top:5px">
          <button type="button" class="ed-btn active" id="studio-apply-btn" style="flex:1">Projeter sur le lac 3D</button>
        </div>
        <div class="ed-status" id="studio-status"></div>
      </div>

      <div>
        <div class="ed-sec-lbl"><span>Personnalisation sans code</span></div>
        <div style="display:flex;flex-direction:column;gap:5px">
          <input type="text" class="st-input" id="studio-cfg-title" placeholder="Titre personnalisé de la carte…" />
          <input type="text" class="st-input" id="studio-cfg-sub" placeholder="Sous-titre / organisme (optionnel)" />
          <div class="ed-row" style="align-items:center">
            <span class="ed-card-sub" style="margin-right:2px">Accent</span>
            <button type="button" class="st-swatch active" data-stcol="#f59e0b" style="background:#f59e0b" aria-label="Ambre"></button>
            <button type="button" class="st-swatch" data-stcol="#38bdf8" style="background:#38bdf8" aria-label="Bleu lac"></button>
            <button type="button" class="st-swatch" data-stcol="#34d399" style="background:#34d399" aria-label="Émeraude"></button>
            <button type="button" class="st-swatch" data-stcol="#f43f5e" style="background:#f43f5e" aria-label="Rubis"></button>
            <button type="button" class="st-swatch" data-stcol="#a78bfa" style="background:#a78bfa" aria-label="Violet"></button>
          </div>
          <div id="studio-fields-wrap" class="ed-row" style="gap:4px"></div>
        </div>
      </div>

      <div>
        <div class="ed-sec-lbl"><span>Export clé-en-main</span></div>
        <div class="ed-row">
          <button type="button" class="ed-btn active" id="studio-export-html">HTML autonome</button>
          <button type="button" class="ed-btn" id="studio-export-pack">Pack JSON</button>
          <button type="button" class="ed-btn" id="studio-copy-pack">Lien clé-en-main</button>
          <button type="button" class="ed-btn" id="studio-export-glb">Modèle .GLB 3D</button>
        </div>
      </div>

      <div class="ed-list" id="studio-items"></div>
    </div>

    <div id="st-pane-dev" hidden style="display:flex;flex-direction:column;gap:9px">
      <div>
        <div class="ed-sec-lbl">
          <span>Plugin JS en direct · window.SanguinetSDK</span>
        </div>
        <div class="ed-row" style="margin-bottom:5px">
          <button type="button" class="ed-btn active" data-sdkpreset="bouees">Bouées Losa</button>
          <button type="button" class="ed-btn" data-sdkpreset="scan">Scan bathy</button>
          <button type="button" class="ed-btn" data-sdkpreset="ngf">Étiage NGF</button>
        </div>
        <textarea id="studio-js-code" rows="7" spellcheck="false"></textarea>
        <div class="ed-row" style="margin-top:5px">
          <button type="button" class="ed-btn active" id="studio-js-run" style="flex:1">Exécuter sur le lac</button>
          <button type="button" class="ed-btn" id="studio-js-clear">Nettoyer plugins</button>
        </div>
        <pre id="studio-js-console" style="margin-top:6px">Prêt · window.SanguinetSDK v2.1 disponible.</pre>
      </div>

      <div>
        <div class="ed-sec-lbl"><span>Inspecteur 3D &amp; GPU en direct</span></div>
        <div class="ed-telem">
          <div class="ed-telem-cell"><span>FPS</span><b class="ed-mono" id="st-fps">—</b></div>
          <div class="ed-telem-cell"><span>Appels dessin</span><b class="ed-mono" id="st-calls">—</b></div>
          <div class="ed-telem-cell"><span>Triangles</span><b class="ed-mono" id="st-tris">—</b></div>
          <div class="ed-telem-cell"><span>Géométries / Tex.</span><b class="ed-mono" id="st-mem">—</b></div>
          <div class="ed-telem-cell"><span>Shaders actifs</span><b class="ed-mono" id="st-prog">—</b></div>
          <div class="ed-telem-cell"><span>Caméra (m)</span><b class="ed-mono" id="st-cam">—</b></div>
        </div>
      </div>${import.meta.env.DEV ? `

      <div id="st-assets-sec">
        <div class="ed-sec-lbl"><span>Assets de l'app</span></div>
        <div class="ed-telem">
          <div class="ed-telem-cell"><span>Utilisés</span><b class="ed-mono" id="st-as-used">—</b></div>
          <div class="ed-telem-cell"><span>Inutilisés</span><b class="ed-mono" id="st-as-unused">—</b></div>
          <div class="ed-telem-cell"><span>À améliorer</span><b class="ed-mono" id="st-as-improve">—</b></div>
          <div class="ed-telem-cell"><span>À importer</span><b class="ed-mono" id="st-as-missing">—</b></div>
          <div class="ed-telem-cell"><span>À créer</span><b class="ed-mono" id="st-as-todo">—</b></div>
          <div class="ed-telem-cell"><span>À supprimer</span><b class="ed-mono" id="st-as-del">—</b></div>
        </div>
        <div class="ed-mono st-assets-meta" id="st-as-time">Scanné à —</div>
        <div class="st-assets-top" id="st-as-top"></div>
        <div class="ed-row" style="margin-top:6px">
          <a class="ed-btn" id="st-as-open" href="/assets.html" target="_blank" rel="noopener">Inventaire complet</a>
        </div>
      </div>` : ''}

      <div>
        <div class="ed-sec-lbl"><span>Outils techniques &amp; maillage</span></div>
        <div class="ed-row">
          <button type="button" class="ed-btn" data-stcheck="wire">Filaire</button>
          <button type="button" class="ed-btn" data-stcheck="drylake">Sans eau</button>
          <button type="button" class="ed-btn" data-stcheck="lakeonly">Lac seul</button>
          <button type="button" class="ed-btn" id="st-ps-btn">Console PS</button>
          <button type="button" class="ed-btn" id="st-ui-btn">Réglages</button>
        </div>
        <div class="ed-row" style="margin-top:5px">
          <button type="button" class="ed-btn" data-sthelper="grid">Axes &amp; Grille</button>
          <button type="button" class="ed-btn" data-sthelper="shadow">Ombre solaire</button>
          <button type="button" class="ed-btn" data-sthelper="bounds">Boîtes 3D</button>
        </div>
      </div>

      <div>
        <div class="ed-sec-lbl"><span>Labos &amp; Dépôt</span></div>
        <div class="ed-row">
          <a class="ed-btn" href="./intro_lab.html">Labo Intro GPU</a>
          <a class="ed-btn" href="./test_webgpu.html">Test WebGPU</a>
          <a class="ed-btn" href="./apercu_sanguinet.html">Aperçu bourg</a>
          <a class="ed-btn" href="./apercu_decors.html">Aperçu décors</a>
          <a class="ed-btn" href="https://github.com/lowrenzu/lac-sanguinet-3d" target="_blank" rel="noopener">GitHub</a>
        </div>
      </div>
    </div>
  `;

  const elStCount = studio.body.querySelector('#studio-layer-count');
  const elStStatus = studio.body.querySelector('#studio-status');
  const elStTxt = studio.body.querySelector('#studio-data-txt');
  const elStList = studio.body.querySelector('#studio-items');
  const elStFile = studio.body.querySelector('#studio-file-in');
  const elCfgTitle = studio.body.querySelector('#studio-cfg-title');
  const elCfgSub = studio.body.querySelector('#studio-cfg-sub');
  const elFieldsWrap = studio.body.querySelector('#studio-fields-wrap');
  const elJsCode = studio.body.querySelector('#studio-js-code');
  const elJsConsole = studio.body.querySelector('#studio-js-console');
  const elPaneNoCode = studio.body.querySelector('#st-pane-nocode');
  const elPaneDev = studio.body.querySelector('#st-pane-dev');

  elJsCode.value = SDK_PRESETS.bouees;

  function logSdk(msg, isErr = false) {
    const line = typeof msg === 'string' ? msg : JSON.stringify(msg);
    elJsConsole.classList.toggle('err', Boolean(isErr));
    elJsConsole.textContent = line;
  }

  function renderCustomBanner() {
    const hasTitle = Boolean((studioConfig.title || '').trim());
    if (!hasTitle && !selectedStudioItem) {
      customBanner.hidden = true;
      return;
    }
    customBanner.hidden = false;
    customBanner.style.setProperty('--st-accent', studioConfig.accent || '#f59e0b');
    studio.el.style.setProperty('--ed-accent', studioConfig.accent || '#f59e0b');

    const titleTxt = (studioConfig.title || '').trim() || selectedStudioItem?.name || 'Carte personnalisée';
    const subTxt = selectedStudioItem
      ? `${selectedStudioItem.name} (${selectedStudioItem.kind})`
      : (studioConfig.subtitle || '');

    let kvs = '';
    if (selectedStudioItem?.fields) {
      const allowed = studioConfig.visibleFields;
      const entries = Object.entries(selectedStudioItem.fields)
        .filter(([k]) => !allowed || allowed.includes(k))
        .slice(0, 6);
      kvs = entries.map(([k, v]) => `<span class="scb-kv">${esc(k)} : ${esc(v)}</span>`).join('');
    }
    customBanner.innerHTML = `
      <div class="scb-top">
        <span class="scb-dot"></span>
        <span class="scb-title">${esc(titleTxt)}</span>
        ${studioConfig.subtitle && !selectedStudioItem ? `<span class="scb-sub">· ${esc(studioConfig.subtitle)}</span>` : ''}
      </div>
      ${selectedStudioItem ? `<div class="scb-sub">${esc(subTxt)}</div>` : ''}
      ${kvs ? `<div class="scb-fields">${kvs}</div>` : ''}
    `;
  }

  function renderFieldPills() {
    const keys = collectFieldKeys(studioItems);
    elFieldsWrap.replaceChildren();
    if (!keys.length) return;
    if (!studioConfig.visibleFields) studioConfig.visibleFields = [...keys];
    for (const k of keys) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `st-field-pill${studioConfig.visibleFields.includes(k) ? ' active' : ''}`;
      btn.textContent = k;
      btn.addEventListener('click', () => {
        const cur = new Set(studioConfig.visibleFields || keys);
        if (cur.has(k)) cur.delete(k);
        else cur.add(k);
        studioConfig.visibleFields = [...cur];
        renderFieldPills();
        renderCustomBanner();
      });
      elFieldsWrap.appendChild(btn);
    }
  }

  const TEX_SLOTS = ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'bumpMap', 'alphaMap'];
  function disposeMaterialDeep(mat) {
    if (!mat) return;
    for (const slot of TEX_SLOTS) {
      const tex = mat[slot];
      if (tex && tex.isTexture && !tex.userData?.shared) tex.dispose();
    }
    mat.dispose?.();
  }

  function disposeGroupChildren(grp) {
    if (!grp) return;
    grp.traverse(obj => {
      if (obj === grp) return;
      obj.geometry?.dispose?.();
      if (Array.isArray(obj.material)) obj.material.forEach(disposeMaterialDeep);
      else disposeMaterialDeep(obj.material);
    });
    grp.clear();
  }

  function clearPlugins() {
    pluginTickCbs = [];
    for (const fn of pluginCleanups) {
      try { fn(); } catch {}
    }
    pluginCleanups = [];
    disposeGroupChildren(pluginGroup);
    forceRender?.();
  }

  function clearGeoData() {
    disposeGroupChildren(studioGroup);
    studioItems = [];
    selectedStudioItem = null;
    elStCount.textContent = '0 entité';
    elStList.replaceChildren();
    elStStatus.textContent = '';
    renderFieldPills();
    renderCustomBanner();
    forceRender?.();
  }

  function surfaceYAt(x, z) {
    const wy = getWaterY?.() ?? 0;
    const d = sampleDepthAt?.(x, z) ?? 0;
    if (d > 0.02) return wy + 0.8;
    if (typeof sampleSurfaceYAt === 'function') {
      return Math.max(wy + 0.8, sampleSurfaceYAt(x, z) + 0.8);
    }
    const ex = getExag?.() ?? 1;
    const landScale = 1 + (ex - 1) * 0.04;
    const info = getLandInfoAt?.(x, z);
    return Math.max(wy + 0.8, (info?.relM ?? 4) * landScale + 0.8);
  }

  const noRay = obj => { obj.raycast = () => {}; return obj; };
  const studioRaycaster = new THREE.Raycaster();
  studioRaycaster.params.Line.threshold = 18;
  const studioNdc = new THREE.Vector2();

  function selectStudioItemByRef(item, { fly = false } = {}) {
    if (!item) return;
    selectedStudioItem = item;
    const idx = studioItems.indexOf(item);
    elStList.querySelectorAll('.ed-card').forEach((card, i) => {
      card.classList.toggle('active', i === idx);
    });
    renderCustomBanner();
    clickPing?.trigger?.(item.x, getWaterY?.() ?? 0, item.z, item.color || studioConfig.accent);
    if (fly) {
      flyTo(new THREE.Vector3(item.x, 8, item.z), new THREE.Vector3(item.x - 420, 290, item.z + 480), 850);
    }
    forceRender?.();
  }

  function tryPickStudioEntity(pointerEvent) {
    if (activeEdition !== 'studio' || !studioGroup.children.length || !pointerEvent) return false;
    const rect = renderer?.domElement?.getBoundingClientRect?.();
    if (!rect || rect.width <= 0 || rect.height <= 0) return false;
    studioNdc.set(
      ((pointerEvent.clientX - rect.left) / rect.width) * 2 - 1,
      -((pointerEvent.clientY - rect.top) / rect.height) * 2 + 1
    );
    studioRaycaster.setFromCamera(studioNdc, camera);
    const hits = studioRaycaster.intersectObjects(studioGroup.children, true);
    const hit = hits.find(h => h.object?.userData?.studioItem);
    if (!hit) return false;
    selectStudioItemByRef(hit.object.userData.studioItem, { fly: false });
    return true;
  }

  function renderStudioItems(items, formatLabel = '') {
    disposeGroupChildren(studioGroup);
    studioItems = Array.isArray(items) ? items : [];
    selectedStudioItem = null;
    if (!studioItems.length) {
      elStCount.textContent = '0 entité';
      elStStatus.textContent = 'Aucune entité géométrique valide détectée.';
      elStList.replaceChildren();
      renderFieldPills();
      renderCustomBanner();
      return 0;
    }

    const colGeo = new THREE.CylinderGeometry(7, 11, 1, 12);
    const orbGeo = new THREE.SphereGeometry(18, 12, 10);

    for (const item of studioItems) {
      const colHex = item.color || studioConfig.accent || '#f59e0b';
      if (item.kind === 'Point') {
        const [lon, lat] = item.coords;
        const [x, z] = toXZ(lat, lon);
        const y0 = surfaceYAt(x, z);
        const h = Math.max(36, Math.min(240, 36 + (Number(item.value) || 1) * 7));
        const mat = new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.42, roughness: 0.35 });
        const pole = new THREE.Mesh(colGeo.clone(), mat);
        pole.name = `StudioPointColumn:${item.name}`;
        pole.userData.studioItem = item;
        pole.scale.set(1, h, 1);
        pole.position.set(x, y0 + h * 0.5, z);
        pole.matrixAutoUpdate = false;
        pole.updateMatrix();
        const orb = new THREE.Mesh(orbGeo.clone(), mat.clone());
        orb.name = `StudioPointOrb:${item.name}`;
        orb.userData.studioItem = item;
        orb.position.set(x, y0 + h + 14, z);
        orb.matrixAutoUpdate = false;
        orb.updateMatrix();
        studioGroup.add(pole, orb);
        item.x = x;
        item.z = z;
      } else if (item.kind === 'LineString' && item.coords.length >= 2) {
        const pts = item.coords.map(([lon, lat]) => {
          const [x, z] = toXZ(lat, lon);
          return new THREE.Vector3(x, surfaceYAt(x, z) + 6, z);
        });
        const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
        lGeo.computeBoundingSphere();
        const lMat = new THREE.LineBasicMaterial({ color: colHex });
        const line = new THREE.Line(lGeo, lMat);
        line.name = `StudioLine:${item.name}`;
        line.userData.studioItem = item;
        line.matrixAutoUpdate = false;
        line.updateMatrix();
        studioGroup.add(line);
        item.x = pts[0].x;
        item.z = pts[0].z;
      } else if (item.kind === 'Polygon' && item.coords.length >= 3) {
        const ptsXZ = item.coords.map(([lon, lat]) => toXZ(lat, lon));
        const pts3D = ptsXZ.map(([x, z]) => new THREE.Vector3(x, surfaceYAt(x, z) + 4, z));
        const lGeo = new THREE.BufferGeometry().setFromPoints([...pts3D, pts3D[0]]);
        const outline = noRay(new THREE.Line(lGeo, new THREE.LineBasicMaterial({ color: colHex })));
        outline.name = `StudioPolyOutline:${item.name}`;
        outline.matrixAutoUpdate = false;
        outline.updateMatrix();
        studioGroup.add(outline);
        const contour = ptsXZ.map(([x, z]) => new THREE.Vector2(x, z));
        if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
        const faces = THREE.ShapeUtils.triangulateShape(contour, []);
        if (faces.length) {
          const verts = [];
          for (const [ia, ib, ic] of faces) {
            const pa = ptsXZ[ia] || ptsXZ[0], pb = ptsXZ[ib] || ptsXZ[0], pc = ptsXZ[ic] || ptsXZ[0];
            verts.push(
              pa[0], surfaceYAt(pa[0], pa[1]) + 2, pa[1],
              pb[0], surfaceYAt(pb[0], pb[1]) + 2, pb[1],
              pc[0], surfaceYAt(pc[0], pc[1]) + 2, pc[1],
            );
          }
          const fGeo = new THREE.BufferGeometry();
          fGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          fGeo.computeVertexNormals();
          fGeo.computeBoundingSphere();
          const polyMesh = new THREE.Mesh(fGeo, new THREE.MeshBasicMaterial({
            color: colHex, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide,
          }));
          polyMesh.name = `StudioPolyFill:${item.name}`;
          polyMesh.userData.studioItem = item;
          polyMesh.matrixAutoUpdate = false;
          polyMesh.updateMatrix();
          studioGroup.add(polyMesh);
        }
        item.x = ptsXZ[0][0];
        item.z = ptsXZ[0][1];
      }
    }
    colGeo.dispose();
    orbGeo.dispose();

    elStCount.textContent = `${studioItems.length} entité${studioItems.length > 1 ? 's' : ''}`;
    elStStatus.textContent = `${studioItems.length} entité(s) projetée(s)${formatLabel ? ` · format ${formatLabel.toUpperCase()}` : ''}.`;
    renderFieldPills();
    renderCustomBanner();

    elStList.replaceChildren();
    for (const it of studioItems) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-card';
      b.innerHTML = `<span class="ed-card-title">${esc(it.name)}</span><span class="ed-card-sub">${esc(it.kind)} · valeur ${esc(it.value)}</span>`;
      b.addEventListener('click', () => selectStudioItemByRef(it, { fly: true }));
      elStList.appendChild(b);
    }
    forceRender?.();
    return studioItems.length;
  }

  function applyPackConfig(pack) {
    if (!pack || typeof pack !== 'object') return 0;
    studioConfig.title = pack.title || '';
    studioConfig.subtitle = pack.subtitle || '';
    studioConfig.accent = pack.accent || '#f59e0b';
    studioConfig.visibleFields = Array.isArray(pack.visibleFields) ? [...pack.visibleFields] : null;
    elCfgTitle.value = studioConfig.title;
    elCfgSub.value = studioConfig.subtitle;
    studio.body.querySelectorAll('[data-stcol]').forEach(sw => sw.classList.toggle('active', sw.dataset.stcol === studioConfig.accent));
    if (pack.waterStyle) setWaterStyle?.(pack.waterStyle, true);
    if (Number.isFinite(+pack.ngf)) animateWaterLevel?.(+pack.ngf, 900);
    const count = renderStudioItems(pack.items || [], 'pack');
    if (pack.pluginCode) elJsCode.value = pack.pluginCode;
    if (studioItems[0]) {
      flyTo(new THREE.Vector3(studioItems[0].x, 8, studioItems[0].z), new THREE.Vector3(studioItems[0].x - 650, 520, studioItems[0].z + 820), 900);
    }
    return count;
  }

  function importGeoData(rawText) {
    const parsed = parseStudioData(rawText, { defaultColor: studioConfig.accent || '#f59e0b' });
    if (parsed.format === 'pack' && parsed.packMeta) {
      return applyPackConfig({ ...parsed.packMeta, items: parsed.items });
    }
    studioConfig.visibleFields = null;
    return renderStudioItems(parsed.items, parsed.format);
  }

  function currentPackPayload() {
    return buildTurnkeyPack({
      title: studioConfig.title || 'Carte personnalisée Sanguinet 3D',
      subtitle: studioConfig.subtitle,
      accent: studioConfig.accent,
      visibleFields: studioConfig.visibleFields,
      waterStyle: getWaterStyle?.() || 'hybrid',
      ngf: getCurNgf?.() ?? 20.70,
      items: studioItems.map(({ x, z, ...rest }) => rest),
      pluginCode: elJsCode.value,
    });
  }

  studio.body.querySelectorAll('.st-tab').forEach(tb => {
    tb.addEventListener('click', () => {
      studioActiveTab = tb.dataset.sttab;
      studio.body.querySelectorAll('.st-tab').forEach(x => x.classList.toggle('active', x === tb));
      elPaneNoCode.hidden = studioActiveTab !== 'nocode';
      elPaneNoCode.style.display = studioActiveTab === 'nocode' ? 'flex' : 'none';
      elPaneDev.hidden = studioActiveTab !== 'dev';
      elPaneDev.style.display = studioActiveTab === 'dev' ? 'flex' : 'none';
      syncAssetsPolling();
    });
  });

  elCfgTitle.addEventListener('input', () => {
    studioConfig.title = elCfgTitle.value;
    renderCustomBanner();
  });
  elCfgSub.addEventListener('input', () => {
    studioConfig.subtitle = elCfgSub.value;
    renderCustomBanner();
  });
  studio.body.querySelectorAll('[data-stcol]').forEach(sw => {
    sw.addEventListener('click', () => {
      studioConfig.accent = sw.dataset.stcol;
      studio.body.querySelectorAll('[data-stcol]').forEach(x => x.classList.toggle('active', x === sw));
      renderCustomBanner();
    });
  });

  studio.body.querySelector('#studio-import-btn')?.addEventListener('click', () => elStFile?.click());
  elStFile?.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    elStTxt.value = text;
    try {
      const n = importGeoData(text);
      showToast?.(`${file.name} : ${n} entité(s) affichée(s) en 3D`);
    } catch (err) {
      elStStatus.textContent = err.message || 'Erreur de lecture du fichier';
    }
    e.target.value = '';
  });
  studio.body.querySelector('#studio-gpx-btn')?.addEventListener('click', () => {
    elStTxt.value = SAMPLE_GPX;
    importGeoData(SAMPLE_GPX);
    if (studioItems[0]) flyTo(new THREE.Vector3(studioItems[0].x, 8, studioItems[0].z), new THREE.Vector3(studioItems[0].x - 650, 520, studioItems[0].z + 820), 900);
  });
  studio.body.querySelector('#studio-sample-btn')?.addEventListener('click', () => {
    elStTxt.value = SAMPLE_GEOJSON;
    importGeoData(SAMPLE_GEOJSON);
    if (studioItems[0]) flyTo(new THREE.Vector3(studioItems[0].x, 8, studioItems[0].z), new THREE.Vector3(studioItems[0].x - 650, 520, studioItems[0].z + 820), 900);
  });
  studio.body.querySelector('#studio-apply-btn')?.addEventListener('click', () => {
    try {
      importGeoData(elStTxt.value);
    } catch (err) {
      elStStatus.textContent = err.message || 'Format invalide';
    }
  });
  studio.body.querySelector('#studio-clear-btn')?.addEventListener('click', clearGeoData);
  studio.body.querySelector('#studio-tpl-btn')?.addEventListener('click', () => {
    const csv = 'lat,lon,name,value,color,secteur\n44.4948,-1.0802,Balise Caton,5,#38bdf8,Nord\n44.4836,-1.0758,Place Mairie,8,#34d399,Bourg\n44.4907,-1.1819,Fosse 21 m,21.6,#fbbf24,Centre\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sanguinet_modele_donnees.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  });

  studio.body.querySelector('#studio-export-html')?.addEventListener('click', () => {
    const pack = currentPackPayload();
    const html = buildStandaloneHtmlLauncher(pack, window.location.origin);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sanguinet-carte-personnalisee.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    showToast?.('Application HTML clé-en-main exportée');
  });
  studio.body.querySelector('#studio-export-pack')?.addEventListener('click', () => {
    const pack = currentPackPayload();
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sanguinet-pack.sanguinet.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    showToast?.('Pack clé-en-main JSON exporté');
  });
  studio.body.querySelector('#studio-copy-pack')?.addEventListener('click', async () => {
    const pack = currentPackPayload();
    const encoded = encodePackToUrlParam(pack);
    if (encoded.length > 8000) {
      showToast?.('Jeu de données volumineux : utilisez Export Pack JSON ou HTML autonome');
      return;
    }
    const url = `${window.location.origin}/studio.html?pack=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast?.('Lien clé-en-main copié');
    } catch {
      showToast?.(url);
    }
  });
  studio.body.querySelector('#studio-export-glb')?.addEventListener('click', async () => {
    const hasStudio = studioGroup.children.length > 0;
    const hasPlugin = pluginGroup.children.length > 0;
    if (!hasStudio && !hasPlugin) {
      showToast?.('Projetez d’abord des données 3D ou exécutez un plugin SDK pour exporter en .GLB');
      return;
    }
    try {
      const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
      const exporter = new GLTFExporter();
      const exportRoot = new THREE.Group();
      exportRoot.name = 'LacSanguinetStudioExport';
      if (hasStudio) exportRoot.add(studioGroup.clone());
      if (hasPlugin) exportRoot.add(pluginGroup.clone());
      const buffer = await new Promise((resolve, reject) => {
        exporter.parse(exportRoot, resolve, reject, { binary: true });
      });
      const blob = new Blob([buffer], { type: 'model/gltf-binary' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'sanguinet-studio-3d.glb';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      showToast?.(`Modèle binaire .GLB exporté (${Math.max(1, Math.round(blob.size / 1024))} Ko)`);
    } catch (err) {
      showToast?.(`Erreur export .GLB : ${err?.message || err}`);
    }
  });

  studio.body.querySelectorAll('[data-sdkpreset]').forEach(btn => {
    btn.addEventListener('click', () => {
      studio.body.querySelectorAll('[data-sdkpreset]').forEach(x => x.classList.toggle('active', x === btn));
      elJsCode.value = SDK_PRESETS[btn.dataset.sdkpreset] || SDK_PRESETS.bouees;
    });
  });

  async function runSdkPlugin(code) {
    clearPlugins();
    try {
      const fn = new Function('sdk', 'THREE', `"use strict";\nreturn (async () => {\n${code}\n})();`);
      await fn(window.SanguinetSDK, THREE);
      if (elJsConsole.textContent === 'Prêt · window.SanguinetSDK v2.1 disponible.') {
        logSdk('Plugin exécuté avec succès.');
      }
      forceRender?.();
    } catch (err) {
      logSdk(`Erreur JS : ${err?.message || err}`, true);
    }
  }
  studio.body.querySelector('#studio-js-run')?.addEventListener('click', () => runSdkPlugin(elJsCode.value));
  studio.body.querySelector('#studio-js-clear')?.addEventListener('click', () => {
    clearPlugins();
    logSdk('Plugins nettoyés.');
  });
  elJsCode.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      runSdkPlugin(elJsCode.value);
    }
  });

  studio.body.querySelectorAll('[data-stcheck]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cb = document.getElementById(btn.dataset.stcheck);
      if (cb) {
        cb.checked = !cb.checked;
        cb.dispatchEvent(new Event('change'));
        btn.classList.toggle('active', cb.checked);
      }
    });
  });
  studio.body.querySelector('#st-ps-btn')?.addEventListener('click', () => document.getElementById('btn-ps')?.click());
  studio.body.querySelector('#st-ui-btn')?.addEventListener('click', () => document.getElementById('toggle-ui')?.click());

  // Suite d'aides visuelles techniques Three.js (threejs-helpers) : strictement réservée au Studio et nettoyée à la désactivation
  const debugHelpersGroup = new THREE.Group();
  debugHelpersGroup.name = 'StudioDebugHelpers';
  scene.add(debugHelpersGroup);
  const helperState = { grid: false, shadow: false, bounds: false };
  const helperInstances = { grid: [], shadow: [], bounds: [] };
  const disableHelperRay = obj => { obj.traverse(c => { c.raycast = () => {}; }); return obj; };

  function clearHelperBucket(kind) {
    const list = helperInstances[kind];
    if (!list) return;
    while (list.length) {
      const h = list.pop();
      debugHelpersGroup.remove(h);
      h.dispose?.();
    }
  }

  function clearAllHelpers() {
    for (const k of Object.keys(helperState)) {
      helperState[k] = false;
      clearHelperBucket(k);
    }
    studio.body.querySelectorAll('[data-sthelper]').forEach(b => b.classList.remove('active'));
  }

  function setHelperActive(kind, on) {
    helperState[kind] = Boolean(on);
    clearHelperBucket(kind);
    studio.body.querySelectorAll(`[data-sthelper="${kind}"]`).forEach(b => b.classList.toggle('active', helperState[kind]));
    if (!helperState[kind]) {
      forceRender?.();
      return;
    }
    if (kind === 'grid') {
      const cx = controls?.target?.x ?? 4160;
      const cz = controls?.target?.z ?? -760;
      const cy = (getWaterY?.() ?? 0) + 0.45;
      const grid = disableHelperRay(new THREE.GridHelper(4000, 20, 0x38bdf8, 0x334155));
      grid.name = 'StudioDebugGrid';
      grid.position.set(cx, cy, cz);
      const axes = disableHelperRay(new THREE.AxesHelper(350));
      axes.name = 'StudioDebugAxes';
      axes.position.set(cx, cy + 0.5, cz);
      debugHelpersGroup.add(grid, axes);
      helperInstances.grid.push(grid, axes);
    } else if (kind === 'shadow') {
      if (sunLight?.shadow?.camera) {
        const camH = disableHelperRay(new THREE.CameraHelper(sunLight.shadow.camera));
        camH.name = 'StudioShadowFrustumHelper';
        const dirH = disableHelperRay(new THREE.DirectionalLightHelper(sunLight, 180, 0xfbbf24));
        dirH.name = 'StudioSunDirHelper';
        camH.update();
        dirH.update();
        debugHelpersGroup.add(camH, dirH);
        helperInstances.shadow.push(camH, dirH);
      } else {
        helperState.shadow = false;
        showToast?.('Lumière directionnelle indisponible pour CameraHelper');
      }
    } else if (kind === 'bounds') {
      const targets = [
        ...studioGroup.children,
        ...pluginGroup.children,
      ];
      if (!targets.length) {
        const bldg = scene.getObjectByName('IGNBuildings3D');
        if (bldg) targets.push(bldg);
      }
      const box = new THREE.Box3();
      for (const t of targets.slice(0, 48)) {
        box.setFromObject(t);
        if (box.isEmpty()) continue;
        const bh = disableHelperRay(new THREE.Box3Helper(box.clone(), 0xf59e0b));
        bh.name = `StudioBoxHelper:${t.name || t.type}`;
        debugHelpersGroup.add(bh);
        helperInstances.bounds.push(bh);
      }
    }
    forceRender?.();
  }

  studio.body.querySelectorAll('[data-sthelper]').forEach(btn => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.sthelper;
      if (k in helperState) setHelperActive(k, !helperState[k]);
    });
  });

  let rafFrames = 0, rafLast = performance.now(), lastFps = 60;
  const elFps = studio.body.querySelector('#st-fps');
  const elCalls = studio.body.querySelector('#st-calls');
  const elTris = studio.body.querySelector('#st-tris');
  const elMem = studio.body.querySelector('#st-mem');
  const elProg = studio.body.querySelector('#st-prog');
  const elCam = studio.body.querySelector('#st-cam');
  const updateTelemetryCells = fpsVal => {
    elFps.textContent = `${fpsVal}`;
    elCalls.textContent = `${renderer.info.render.calls}`;
    elTris.textContent = renderer.info.render.triangles.toLocaleString('fr-FR');
    elMem.textContent = `${renderer.info.memory.geometries} / ${renderer.info.memory.textures}`;
    elProg.textContent = `${renderer.info.programs?.length ?? 0}`;
    elCam.textContent = `${Math.round(camera.position.x)}, ${Math.round(camera.position.y)}, ${Math.round(camera.position.z)}`;
  };
  const stepTelemetry = (dtMs = 16, now = performance.now()) => {
    const dt = Math.min(0.05, Math.max(0, (dtMs || 0) / 1000));
    if (helperState.shadow && activeEdition === 'studio') {
      for (const h of helperInstances.shadow) h.update?.();
    }
    if (pluginTickCbs.length) {
      pluginElapsed += dt;
      for (const cb of pluginTickCbs) {
        try { cb(dt, pluginElapsed); } catch {}
      }
    }
    if (activeEdition !== 'studio') return;
    rafFrames++;
    if (now - rafLast >= 600) {
      lastFps = Math.round((rafFrames * 1000) / Math.max(now - rafLast, 1));
      rafFrames = 0;
      rafLast = now;
      updateTelemetryCells(lastFps);
    }
  };

  let syncAssetsPolling = () => {};
  if (import.meta.env.DEV) {
    const elAsUsed = studio.body.querySelector('#st-as-used');
    const elAsUnused = studio.body.querySelector('#st-as-unused');
    const elAsImprove = studio.body.querySelector('#st-as-improve');
    const elAsMissing = studio.body.querySelector('#st-as-missing');
    const elAsTodo = studio.body.querySelector('#st-as-todo');
    const elAsDel = studio.body.querySelector('#st-as-del');
    const elAsTime = studio.body.querySelector('#st-as-time');
    const elAsTop = studio.body.querySelector('#st-as-top');

    const SEV = { fort: 3, moyen: 2, nettoyer: 2, faible: 1 };
    const realProblems = a => (a.problemes || []).filter(p => p.code !== 'parasite' && p.code !== 'code_mort');
    const fmtInt = n => new Intl.NumberFormat('fr-FR').format(n);
    const fmtMo = ko => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(ko / 1024)} Mo`;
    const fmtKoOrMo = ko => (ko >= 1024 ? fmtMo(ko) : `${fmtInt(ko)} Ko`);

    const copyAssetPath = async chemin => {
      if (!chemin) return;
      try {
        await navigator.clipboard.writeText(chemin);
        showToast?.(`Chemin copié : ${chemin}`);
      } catch {
        showToast?.(chemin);
      }
    };

    const renderAssetsReport = r => {
      if (!r || !Array.isArray(r.assets)) return;
      const assets = r.assets;
      const used = assets.filter(a => a.statut === 'utilise');
      const usedKo = used.reduce((s, a) => s + (a.ko || 0), 0);
      const unusedCount = assets.filter(a => a.statut === 'inutilise').length;
      const amel = assets.filter(a => a.statut !== 'parasite' && realProblems(a).length > 0);
      const delCount = assets.filter(a => a.statut === 'parasite').length;

      if (elAsUsed) elAsUsed.textContent = `${fmtInt(used.length)} · ${fmtMo(usedKo)}`;
      if (elAsUnused) elAsUnused.textContent = fmtInt(unusedCount);
      if (elAsImprove) elAsImprove.textContent = fmtInt(amel.length);
      if (elAsMissing) elAsMissing.textContent = fmtInt((r.manquants || []).length);
      if (elAsTodo) elAsTodo.textContent = fmtInt((r.a_creer || []).length);
      if (elAsDel) elAsDel.textContent = fmtInt(delCount);
      if (elAsTime) {
        elAsTime.textContent = r.genere
          ? `Scanné à ${new Date(r.genere).toLocaleTimeString('fr-FR')}`
          : 'Scanné à —';
      }

      if (!elAsTop) return;
      const ranked = amel
        .map(a => {
          const probs = [...realProblems(a)].sort((p1, p2) => (SEV[p2.niveau] || 1) - (SEV[p1.niveau] || 1));
          const maxSev = SEV[probs[0]?.niveau] || 1;
          return { a, maxSev, firstPb: probs[0] };
        })
        .sort((x, y) => y.maxSev - x.maxSev || (y.a.ko || 0) - (x.a.ko || 0))
        .slice(0, 5);

      elAsTop.replaceChildren();
      for (const { a, firstPb } of ranked) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'st-asset-item';
        btn.title = a.chemin || '';
        btn.innerHTML = `<span class="st-asset-head"><span class="st-asset-name">${esc(a.nom)}</span><span class="ed-mono">${esc(fmtKoOrMo(a.ko || 0))}</span></span><span class="st-asset-pb">${esc(firstPb?.texte || '')}</span>`;
        btn.addEventListener('click', () => copyAssetPath(a.chemin));
        elAsTop.appendChild(btn);
      }
    };

    let assetsTimer = null;
    let assetsInFlight = false;
    const fetchAssetsReport = async () => {
      if (assetsInFlight) return;
      assetsInFlight = true;
      try {
        const res = await fetch('/' + '__assets/rapport.json', { cache: 'no-store' });
        if (!res.ok) return;
        renderAssetsReport(await res.json());
      } catch {
        // Ignore en cas de coupure passagère du serveur de dev
      } finally {
        assetsInFlight = false;
      }
    };

    syncAssetsPolling = () => {
      const visible = activeEdition === 'studio' && studioActiveTab === 'dev';
      if (visible) {
        if (!assetsTimer) {
          fetchAssetsReport();
          assetsTimer = setInterval(fetchAssetsReport, 5000);
        }
      } else if (assetsTimer) {
        clearInterval(assetsTimer);
        assetsTimer = null;
      }
    };

    window.addEventListener('pagehide', () => {
      if (assetsTimer) {
        clearInterval(assetsTimer);
        assetsTimer = null;
      }
    });
  }

  // ===== 3. VERSION FUN & JEUX 3D (#fun-panel) =====
  const fun = makePanelShell('fun-panel', '#c084fc', 'Version Fun & Arcade 3D', 'Jeux & Défis du Lac');
  const foundIds = new Set();
  let huntStartMs = 0;
  fun.body.innerHTML = `
    <div>
      <div class="ed-sec-lbl"><span>Sandbox Multi-Véhicules sur le lac</span></div>
      <div class="ed-row" style="margin-bottom:4px">
        <button type="button" class="ed-btn" data-funveh="drive">Voiture</button>
        <button type="button" class="ed-btn" data-funveh="boat">Bateau</button>
        <button type="button" class="ed-btn" data-funveh="fly">Hélicoptère</button>
        <button type="button" class="ed-btn" data-funveh="cycle">Vélo</button>
        <button type="button" class="ed-btn active" id="fun-regatta-btn">Régate Chrono</button>
      </div>
    </div>
    <div>
      <div class="ed-sec-lbl"><span>Jeux complets Sanguinet</span></div>
      <div class="ed-list">
        <a class="ed-card" href="./jeu.html">
          <span class="ed-card-title">GTA Sanguinet · Missions, Courses &amp; Mode Fun</span>
          <span class="ed-card-sub">Conduite dans le bourg 3D, trafic et radio embarquée</span>
        </a>
        <a class="ed-card" href="./conduire.html">
          <span class="ed-card-title">Conduite Libre sur tout le Lac</span>
          <span class="ed-card-sub">Circulez sur le relief complet et les plages</span>
        </a>
        <a class="ed-card" href="./balade.html">
          <span class="ed-card-title">Route des Lacs · Course sans fin</span>
          <span class="ed-card-sub">Défilement arcade à travers les pins landais</span>
        </a>
      </div>
    </div>
    <div>
      <div class="ed-sec-lbl">
        <span>Défi carte 3D · Chasse aux 5 cités englouties</span>
        <span class="ed-mono" id="fun-score">0 / 5</span>
      </div>
      <div class="ed-row" style="margin-bottom:5px">
        <button type="button" class="ed-btn" id="fun-hunt-btn" style="flex:1">Activer le radar de chasse</button>
      </div>
      <div class="ed-status" id="fun-hunt-msg">Activez le radar puis cliquez sur le lac pour localiser les cités immergées.</div>
      <div class="ed-list" id="fun-found-list" style="margin-top:4px"></div>
    </div>
    <div>
      <div class="ed-sec-lbl"><span>Modes spectaculaires en 1 clic</span></div>
      <div class="ed-row">
        <button type="button" class="ed-btn" id="fun-canyon-btn">Canyon Asséché ×8</button>
        <button type="button" class="ed-btn" id="fun-reset-btn">Remettre le lac en eau</button>
      </div>
    </div>
  `;

  const elFunScore = fun.body.querySelector('#fun-score');
  const elFunMsg = fun.body.querySelector('#fun-hunt-msg');
  const elFunBtn = fun.body.querySelector('#fun-hunt-btn');
  const elFunList = fun.body.querySelector('#fun-found-list');
  let huntOn = false;

  function stopHunt() {
    if (!huntOn) return;
    huntOn = false;
    elFunBtn.classList.remove('active');
    elFunBtn.textContent = 'Activer le radar de chasse';
    setMapInterceptor?.(null);
  }

  function renderFoundList() {
    elFunScore.textContent = `${foundIds.size} / ${SUNKEN_CITIES.length}`;
    elFunList.replaceChildren();
    for (const c of SUNKEN_CITIES) {
      if (!foundIds.has(c.id)) continue;
      const d = document.createElement('div');
      d.className = 'ed-card';
      d.style.cursor = 'default';
      d.innerHTML = `<span class="ed-card-title">${c.name} · trouvée</span><span class="ed-card-sub">${c.period}</span>`;
      elFunList.appendChild(d);
    }
  }

  fun.body.querySelectorAll('[data-funveh]').forEach(btn => {
    btn.addEventListener('click', () => multiVehicleSandbox?.enter?.(btn.dataset.funveh));
  });
  fun.body.querySelector('#fun-regatta-btn')?.addEventListener('click', () => {
    multiVehicleSandbox?.enter?.('boat', { startRegatta: true });
  });

  elFunBtn?.addEventListener('click', () => {
    if (huntOn) {
      stopHunt();
      return;
    }
    if (foundIds.size >= SUNKEN_CITIES.length) foundIds.clear();
    renderFoundList();
    huntOn = true;
    huntStartMs = performance.now();
    elFunBtn.classList.add('active');
    elFunBtn.textContent = 'Radar actif (cliquer sur le lac)';
    const nextTarget = () => SUNKEN_CITIES.find(c => !foundIds.has(c.id));
    const t0 = nextTarget();
    if (t0) elFunMsg.textContent = `Cible en cours : ${t0.name} — ${t0.hint}`;

    setMapInterceptor?.(pt => {
      const target = nextTarget();
      if (!target) {
        stopHunt();
        return;
      }
      const [tx, tz] = toXZ(target.lat, target.lon);
      const dx = tx - pt.x;
      const dz = tz - pt.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 320) {
        foundIds.add(target.id);
        clickPing?.trigger?.(tx, getWaterY?.() ?? 0, tz, '#fbbf24');
        flyTo(new THREE.Vector3(tx, 4, tz), new THREE.Vector3(tx - 260, 190, tz + 310), 850);
        renderFoundList();
        const nxt = nextTarget();
        if (!nxt) {
          const secTime = Number(((performance.now() - huntStartMs) / 1000).toFixed(2));
          elFunMsg.textContent = `Bravo : les 5 cités englouties localisées en ${secTime.toFixed(2).replace('.', ',')} s !`;
          showToast?.(`Chasse aux 5 cités réussie (${secTime.toFixed(2).replace('.', ',')} s)`);
          import('./supabaseClient.js')
            .then(({ submitArcadeScore }) => submitArcadeScore({ boardId: 'chasse_cites', metricValue: secTime, lowerIsBetter: true, vehicleLabel: 'Radar 3D' }))
            .catch(() => {});
          stopHunt();
        } else {
          elFunMsg.textContent = `${target.name} validée ! Prochaine cible : ${nxt.name} (${nxt.hint})`;
          showToast?.(`${target.name} trouvée (${foundIds.size}/5)`);
        }
      } else {
        clickPing?.trigger?.(pt.x, getWaterY?.() ?? 0, pt.z, '#c084fc');
        const dir = compassDirection(dx, dz);
        elFunMsg.textContent = `Écho radar à ${Math.round(dist)} m au ${dir} de votre clic (${target.name}).`;
      }
    });
  });

  fun.body.querySelector('#fun-canyon-btn')?.addEventListener('click', () => {
    const dry = document.getElementById('drylake');
    if (dry && !dry.checked) {
      dry.checked = true;
      dry.dispatchEvent(new Event('change'));
    }
    const ex = document.getElementById('exag');
    if (ex) {
      ex.value = '8';
      ex.dispatchEvent(new Event('input'));
    }
    flyTo(new THREE.Vector3(1850, 0, -1080), new THREE.Vector3(3100, 1250, 760), 1100);
    showToast?.('Canyon de la Gourgue asséché ×8');
  });

  fun.body.querySelector('#fun-reset-btn')?.addEventListener('click', () => {
    const dry = document.getElementById('drylake');
    if (dry && dry.checked) {
      dry.checked = false;
      dry.dispatchEvent(new Event('change'));
    }
    const ex = document.getElementById('exag');
    if (ex) {
      ex.value = '1';
      ex.dispatchEvent(new Event('input'));
    }
    showToast?.('Lac remis à la cote réelle (×1)');
  });

  window.SanguinetSDK = Object.freeze({
    version: '2.1',
    THREE,
    scene,
    camera,
    controls,
    renderer,
    pluginGroup,
    flyTo,
    toXZ,
    toLatLon,
    sampleDepthAt,
    getLandInfoAt,
    getWaterNgf: () => getCurNgf?.() ?? 20.70,
    setWaterNgf: (ngf, ms = 600) => animateWaterLevel?.(ngf, ms),
    getWaterStyle: () => getWaterStyle?.() || 'hybrid',
    setWaterStyle: (st, instant = true) => setWaterStyle?.(st, instant),
    importGeoData,
    clearGeoData,
    loadPack: applyPackConfig,
    exportPack: currentPackPayload,
    onTick: cb => { if (typeof cb === 'function') pluginTickCbs.push(cb); },
    registerCleanup: fn => { if (typeof fn === 'function') pluginCleanups.push(fn); },
    clearPlugins,
    loadingStats: () => ({ ...(globalThis.__loadingTelemetry || { active: 0, loaded: 0, total: 0, errors: 0, lastUrl: '' }) }),
    log: logSdk,
    setEdition: id => onSelectEdition?.(id),
  });

  window.addEventListener('message', e => {
    if (e.data && e.data.type === 'SANGUINET_LOAD_PACK' && e.data.pack) {
      applyPackConfig(e.data.pack);
    }
  });
  if (window.parent && window.parent !== window) {
    try { window.parent.postMessage({ type: 'SANGUINET_READY' }, '*'); } catch {}
  }

  return {
    setEdition(id) {
      activeEdition = id;
      if (id === 'studio') {
        rafFrames = 0;
        rafLast = performance.now();
        updateTelemetryCells(lastFps);
      }
      if (id !== 'studio') clearAllHelpers();
      syncAssetsPolling();
      if (id !== 'fun') stopHunt();
      if (id !== 'visite' && walkMode?.active) walkMode.exit();
    },
    stepTelemetry,
    isStudioAnimActive: () => activeEdition === 'studio' && (pluginTickCbs.length > 0 || helperState.shadow),
    syncWalkUi(isWalk) {
      syncWalkUi(isWalk);
      if (isWalk) setVisiteCollapsed(true);
    },
    tryPickStudioEntity,
    importGeoData,
    clearGeoData,
    loadStudioPack: applyPackConfig,
  };
}
