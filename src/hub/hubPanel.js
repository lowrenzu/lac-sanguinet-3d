// Panneau Hub Territorial V2 connecté à Supabase (Dossiers & Mesures 3D, Lieux, Agenda, Zones, Acteurs & Modération Mairie)
let _sb = null;
const getSb = () => (_sb ??= import('./supabaseClient.js'));
import {
  formatMetricDistance,
  formatMetricArea,
  dossierToGeoJSON,
  dossierToDXF,
} from './metiersTools.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function injectHubPanelStyles() {
  if (document.getElementById('hub-panel-css')) return;
  const st = document.createElement('style');
  st.id = 'hub-panel-css';
  st.textContent = `
    body:is(.intro, .tour-on) #hub-panel,
    body:is(.intro, .tour-on) #hub-actor-modal,
    body:not([data-profile="metiers"]) #hub-panel {
      display: none !important;
    }
    #hub-panel {
      position: fixed;
      top: 66px;
      right: 20px;
      z-index: 26;
      width: min(358px, calc(100vw - 24px));
      max-height: calc(100vh - 190px);
      display: flex;
      flex-direction: column;
      border-radius: var(--r-panel, 6px);
      background:
        radial-gradient(120% 70% at 15% 0%, color-mix(in srgb, var(--hub-accent, #38bdf8) 14%, transparent), transparent 64%),
        var(--glass-bg-strong, rgba(10, 17, 27, 0.86));
      backdrop-filter: blur(18px) saturate(145%);
      -webkit-backdrop-filter: blur(18px) saturate(145%);
      border: 1px solid color-mix(in srgb, var(--hub-accent, #38bdf8) 32%, rgba(255, 255, 255, 0.11));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 18px 46px rgba(0, 0, 0, 0.42);
      color: #eef5fc;
      overflow: hidden;
      transition: transform 0.2s ease, opacity 0.2s ease;
    }
    #hub-panel.collapsed {
      max-height: none;
      width: auto;
    }
    #hub-panel.collapsed .hp-body {
      display: none;
    }
    .hp-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    #hub-panel.collapsed .hp-head {
      border-bottom: 0;
    }
    .hp-head-l {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }
    .hp-kicker {
      font-size: 10.5px;
      color: color-mix(in srgb, var(--hub-accent, #38bdf8) 72%, #ffffff);
      letter-spacing: 0.03em;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .hp-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #34d399;
      box-shadow: 0 0 8px rgba(52, 211, 153, 0.85);
      flex-shrink: 0;
    }
    .hp-dot.off {
      background: #fbbf24;
      box-shadow: none;
    }
    .hp-title {
      font-size: 13.5px;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hp-head-actions {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }
    .hp-btn {
      height: 28px;
      padding: 0 9px;
      border-radius: 3px;
      border: 1px solid rgba(255, 255, 255, 0.13);
      background: linear-gradient(180deg, rgba(125, 211, 252, 0.12), rgba(4, 10, 20, 0.42));
      color: #eef5fc;
      font: inherit;
      font-size: 11px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      transition: border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
    }
    .hp-btn:hover {
      border-color: color-mix(in srgb, var(--hub-accent, #38bdf8) 72%, #ffffff);
      background: radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--hub-accent, #38bdf8) 32%, transparent), transparent 70%), linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(8, 18, 32, 0.56));
      box-shadow: 0 6px 18px -4px color-mix(in srgb, var(--hub-accent, #38bdf8) 38%, transparent);
      color: #ffffff;
    }
    .hp-body {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px 12px;
      overflow-y: auto;
      min-height: 0;
    }
    .hp-spaces {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .hp-sp-pill {
      padding: 4px 8px;
      border-radius: 3px;
      border: 1px solid rgba(255, 255, 255, 0.10);
      background: rgba(255, 255, 255, 0.04);
      color: rgba(203, 219, 236, 0.88);
      font: inherit;
      font-size: 10.8px;
      cursor: pointer;
      transition: border-color 0.16s ease, background 0.16s ease, color 0.16s ease;
    }
    .hp-sp-pill:hover {
      border-color: color-mix(in srgb, var(--sp-c, #38bdf8) 65%, #ffffff);
      color: #ffffff;
    }
    .hp-sp-pill.active {
      background: linear-gradient(180deg, color-mix(in srgb, var(--sp-c, #38bdf8) 26%, transparent), color-mix(in srgb, var(--sp-c, #38bdf8) 10%, rgba(6, 15, 28, 0.6)));
      border-color: color-mix(in srgb, var(--sp-c, #38bdf8) 62%, transparent);
      box-shadow: inset 0 -2px 0 var(--sp-c, #38bdf8);
      color: #ffffff;
    }
    .hp-search-row {
      display: flex;
      gap: 6px;
    }
    #hub-search {
      flex: 1;
      height: 30px;
      padding: 0 10px;
      border-radius: 3px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(6, 13, 24, 0.65);
      color: #eef5fc;
      font: inherit;
      font-size: 12px;
      outline: none;
    }
    #hub-search:focus {
      border-color: var(--hub-accent, #38bdf8);
    }
    .hp-tabs {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 3px;
      padding: 2px;
      border-radius: 3px;
      background: rgba(6, 13, 24, 0.5);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .hp-tab {
      height: 26px;
      padding: 0 3px;
      border: 0;
      border-radius: 2px;
      background: transparent;
      color: rgba(203, 219, 236, 0.82);
      font: inherit;
      font-weight: 300;
      font-size: 10.6px;
      white-space: nowrap;
      cursor: pointer;
    }
    .hp-tab.active {
      background: linear-gradient(180deg, color-mix(in srgb, var(--hub-accent, #38bdf8) 28%, transparent), rgba(8, 18, 32, 0.65));
      box-shadow: inset 0 -2px 0 var(--hub-accent, #38bdf8);
      color: #ffffff;
    }
    .hp-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow-y: auto;
      max-height: 360px;
      padding-right: 2px;
    }
    .hp-card {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 8px 10px;
      border-radius: 4px;
      text-align: left;
      cursor: pointer;
      border: 1px solid rgba(255, 255, 255, 0.09);
      background: linear-gradient(160deg, rgba(255, 255, 255, 0.06), rgba(8, 15, 26, 0.62));
      color: #eef5fc;
      font: inherit;
      transition: border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
    }
    .hp-card:hover {
      border-color: color-mix(in srgb, var(--hub-accent, #38bdf8) 72%, #ffffff);
      background: radial-gradient(125% 120% at 10% 0%, color-mix(in srgb, var(--hub-accent, #38bdf8) 24%, transparent), transparent 68%), linear-gradient(155deg, rgba(24, 42, 66, 0.90), rgba(9, 17, 29, 0.92));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 8px 20px -6px color-mix(in srgb, var(--hub-accent, #38bdf8) 38%, transparent);
    }
    .hp-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .hp-card-name {
      font-size: 12.2px;
      color: #ffffff;
    }
    .hp-badge {
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-size: 9.8px;
      padding: 2px 6px;
      border-radius: 999px;
      background: rgba(52, 211, 153, 0.16);
      border: 1px solid rgba(52, 211, 153, 0.45);
      color: #a7f3d0;
      white-space: nowrap;
    }
    .hp-badge.pending {
      background: rgba(251, 191, 36, 0.16);
      border-color: rgba(251, 191, 36, 0.45);
      color: #fde68a;
    }
    .hp-card-sub {
      font-size: 11px;
      color: rgba(203, 219, 236, 0.82);
    }
    .hp-card-meta {
      font-size: 10.5px;
      color: color-mix(in srgb, var(--hub-accent, #38bdf8) 65%, #ffffff);
    }
    .hp-mod-bar {
      display: flex;
      gap: 6px;
      margin-top: 4px;
    }
    /* Modale Espace Acteurs */
    #hub-actor-modal {
      position: fixed;
      inset: 0;
      z-index: 130;
      background: rgba(4, 9, 17, 0.65);
      backdrop-filter: blur(8px);
      display: grid;
      place-items: center;
      padding: 16px;
    }
    #hub-actor-modal[hidden] {
      display: none;
    }
    .ham-box {
      width: min(460px, 100%);
      max-height: 86vh;
      overflow-y: auto;
      padding: 16px 18px;
      border-radius: 8px;
      background: radial-gradient(110% 70% at 15% 0%, rgba(56, 189, 248, 0.14), transparent 60%), var(--glass-bg-strong, rgba(10, 17, 27, 0.94));
      border: 1px solid rgba(125, 211, 252, 0.35);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.62);
      color: #eef5fc;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .ham-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .ham-head h3 {
      margin: 0;
      font-size: 15px;
      color: #ffffff;
    }
    .ham-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 11px;
      color: rgba(203, 219, 236, 0.85);
    }
    .ham-field :is(input, select, textarea) {
      width: 100%;
      padding: 7px 9px;
      border-radius: 3px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(6, 13, 24, 0.78);
      color: #ffffff;
      font: inherit;
      font-size: 12px;
    }
    .ham-cta {
      height: 34px;
      padding: 0 14px;
      border-radius: 3px;
      border: 1px solid rgba(125, 211, 252, 0.68);
      background: linear-gradient(135deg, #0ea5e9, #0369a1 52%, #082f49);
      color: #ffffff;
      font: inherit;
      font-size: 12.2px;
      cursor: pointer;
    }
    .ham-google-btn {
      width: 100%;
      height: 36px;
      padding: 0 12px;
      border-radius: 3px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(255, 255, 255, 0.08);
      color: #ffffff;
      font: inherit;
      font-size: 12.2px;
      font-weight: 300;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      cursor: pointer;
      transition: background 0.16s ease, border-color 0.16s ease;
    }
    .ham-google-btn:hover {
      background: rgba(255, 255, 255, 0.14);
      border-color: rgba(255, 255, 255, 0.36);
    }
    .ham-google-btn:disabled {
      opacity: 0.6;
      cursor: wait;
    }
    .ham-sep {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 10.5px;
      color: rgba(203, 219, 236, 0.6);
    }
    .ham-sep::before,
    .ham-sep::after {
      content: '';
      flex: 1;
      height: 1px;
      background: rgba(255, 255, 255, 0.1);
    }
    .ham-err {
      font-size: 11.2px;
      color: #fda4af;
      min-height: 14px;
    }
    .ham-info {
      font-size: 11.2px;
      color: #7dd3fc;
      min-height: 14px;
    }
    .hp-precision-bar,
    .hp-footer-bar {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .hp-pick-box {
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 7px 9px;
      border-radius: var(--r-ctl, 3px);
      background: rgba(6, 13, 24, 0.72);
      border: 1px solid color-mix(in srgb, var(--hub-accent, #34d399) 34%, rgba(255, 255, 255, 0.1));
      font-size: 10.6px;
      font-weight: 300;
      color: #e2e8f0;
    }
    .hp-pick-box[hidden] { display: none; }
    .hp-pick-mono {
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-size: 10.3px;
      color: #a7f3d0;
    }
    .hp-btn.active {
      border-color: var(--hub-accent, #34d399);
      background: color-mix(in srgb, var(--hub-accent, #34d399) 24%, rgba(8, 18, 32, 0.75));
      color: #ffffff;
    }
    .hp-draw-bar {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px 9px;
      border-radius: var(--r-ctl, 3px);
      background: rgba(6, 13, 24, 0.82);
      border: 1px solid color-mix(in srgb, var(--hub-accent, #38bdf8) 44%, rgba(255, 255, 255, 0.12));
    }
    .hp-draw-bar[hidden] { display: none; }
    .hp-draw-row {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }
    .hp-input {
      flex: 1;
      min-width: 110px;
      height: 26px;
      padding: 0 8px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(8, 17, 30, 0.78);
      color: #eef5fc;
      font: inherit;
      font-weight: 300;
      font-size: 11.2px;
      outline: none;
    }
    .hp-input:focus {
      border-color: var(--hub-accent, #38bdf8);
    }
    .hp-swatch {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.35);
      cursor: pointer;
      padding: 0;
      flex-shrink: 0;
    }
    .hp-swatch.active {
      outline: 2px solid #ffffff;
      outline-offset: 1px;
    }
    .hp-editor-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 9px 10px;
      border-radius: var(--r-ctl, 3px);
      background: rgba(6, 14, 26, 0.72);
      border: 1px solid color-mix(in srgb, var(--hub-accent, #38bdf8) 28%, rgba(255, 255, 255, 0.10));
    }
    .hp-editor-lbl {
      font-size: 10.6px;
      font-weight: 300;
      color: rgba(203, 219, 236, 0.85);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .hp-feat-chip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 5px 7px;
      border-radius: 3px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
      font-size: 11px;
      cursor: pointer;
    }
    .hp-feat-chip:hover {
      border-color: color-mix(in srgb, var(--hub-accent, #38bdf8) 55%, #ffffff);
    }
    .hp-num {
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-variant-numeric: tabular-nums;
      font-size: 10.2px;
      color: #a7f3d0;
    }
    .hp-badge.link {
      background: rgba(56, 189, 248, 0.16);
      border-color: rgba(56, 189, 248, 0.45);
      color: #bae6fd;
    }
    .hp-badge.priv {
      background: rgba(148, 163, 184, 0.16);
      border-color: rgba(148, 163, 184, 0.42);
      color: #cbd5e1;
    }
    @media (max-width: 640px) {
      #hub-panel {
        top: auto;
        right: 10px;
        left: 10px;
        bottom: 92px;
        width: auto;
        max-height: 46vh;
      }
      #hub-panel.collapsed {
        left: auto;
        width: auto;
      }
    }
  `;
  document.head.appendChild(st);
}

const METIER_DOMAINS = [
  { id: 'tous', short: 'Tous domaines', title: 'Tous les acteurs & domaines', accent: '#34d399', spaceMatch: null },
  { id: 'mairie', short: 'Mairie', title: 'Mairie, Services & Territoire', accent: '#60a5fa', spaceMatch: 'mairie' },
  { id: 'commerces', short: 'Commerces', title: 'Commerces & Entreprises locales', accent: '#34d399', spaceMatch: 'commerces' },
  { id: 'associations', short: 'Assos & Lac', title: 'Associations, Nautisme & Pêche', accent: '#f59e0b', spaceMatch: 'associations' },
  { id: 'patrimoine', short: 'Patrimoine', title: 'Patrimoine & Musée (CRESS)', accent: '#fbbf24', spaceMatch: 'patrimoine' },
];

export function createHubPanelController({
  flyTo,
  clickPing,
  getWaterY,
  requestMapPick,
  metiersTools,
  toLatLon,
  sampleDepthAt,
  getLandInfoAt,
  getCurNgf,
  onDomainSwitch,
  onSpaceSwitch,
  showToast,
}) {
  injectHubPanelStyles();

  let currentDomainId = 'tous';
  let currentTab = 'dossiers';
  let directory = { communes: [], places: [], events: [], zones: [], dossiers: [], online: false };
  let actorState = { user: null, profile: null };
  let googleAbort = null;
  let pickingActive = false;
  let pickedCoord = null;
  let lastFilteredPlaces = [];
  let lastFilteredZones = [];
  let drawColor = '#38bdf8';
  let drawLabel = '';
  let drawDraftInfo = { mode: 'none', count: 0, stats: { length_m: 0, area_m2: 0, perimeter_m: 0 } };

  const makeEmptyDossier = () => ({
    id: null,
    commune_id: 'sanguinet',
    owner_id: null,
    author_label: '',
    domain: currentDomainId === 'tous' ? 'mairie' : currentDomainId,
    title: 'Nouveau relevé territorial',
    description: '',
    visibility: 'private',
    share_token: null,
    approved: false,
    features: [],
    slides: [],
  });
  let activeDossier = makeEmptyDossier();

  const panel = document.createElement('aside');
  panel.id = 'hub-panel';
  panel.setAttribute('aria-label', 'Acteurs, Domaines & Précision');
  panel.innerHTML = `
    <div class="hp-head">
      <div class="hp-head-l">
        <span class="hp-kicker"><span class="hp-dot off" id="hp-dot"></span><span id="hp-commune-lbl">Sanguinet · Live Supabase</span></span>
        <span class="hp-title" id="hp-space-title">Tous les acteurs &amp; domaines</span>
      </div>
      <div class="hp-head-actions">
        <button type="button" class="hp-btn" id="hub-auth-btn" title="Connexion Commerçant, Association ou Mairie">Acteurs</button>
        <button type="button" class="hp-btn" id="hub-collapse-btn" aria-expanded="true" title="Réduire / Ouvrir">−</button>
      </div>
    </div>
    <div class="hp-body">
      <div class="hp-spaces" id="hp-spaces"></div>
      <div class="hp-precision-bar">
        <button type="button" class="hp-btn" data-draw="point" title="Poser un point GPS / cote NGF sur la carte">Point NGF</button>
        <button type="button" class="hp-btn" data-draw="line" title="Mesurer une distance multi-points en 3D">Distance</button>
        <button type="button" class="hp-btn" data-draw="polygon" title="Mesurer une surface et un périmètre en 3D">Surface</button>
        <button type="button" class="hp-btn" id="hp-cut-btn" title="Tracer une coupe bathymétrique">Coupe</button>
        <button type="button" class="hp-btn" id="hp-export-btn" title="Exporter en GeoJSON">GeoJSON</button>
        <button type="button" class="hp-btn" id="hp-export-dxf-btn" title="Exporter en DXF (AutoCAD / QGIS)">DXF</button>
        <button type="button" class="hp-btn" id="hp-shot-btn" title="Télécharger une capture PNG">PNG</button>
      </div>
      <div class="hp-draw-bar" id="hp-draw-bar" hidden>
        <div class="hp-draw-row">
          <input type="text" class="hp-input" id="hp-draw-label" placeholder="Nom du relevé ou de la zone…" />
          <button type="button" class="hp-swatch active" data-dcol="#38bdf8" style="background:#38bdf8" aria-label="Bleu lac"></button>
          <button type="button" class="hp-swatch" data-dcol="#34d399" style="background:#34d399" aria-label="Vert émeraude"></button>
          <button type="button" class="hp-swatch" data-dcol="#f59e0b" style="background:#f59e0b" aria-label="Ambre"></button>
          <button type="button" class="hp-swatch" data-dcol="#f43f5e" style="background:#f43f5e" aria-label="Rubis"></button>
        </div>
        <div class="hp-editor-lbl">
          <span class="hp-num" id="hp-draw-metrics">Cliquez sur la carte 3D…</span>
        </div>
        <div class="hp-draw-row">
          <button type="button" class="hp-btn active" id="hp-draw-finish">Terminer tracé</button>
          <button type="button" class="hp-btn" id="hp-draw-undo">Retirer 1 pt</button>
          <button type="button" class="hp-btn" id="hp-draw-cancel">Annuler</button>
        </div>
      </div>
      <div class="hp-pick-box" id="hp-pick-readout" hidden></div>
      <div class="hp-search-row">
        <input type="search" id="hub-search" placeholder="Rechercher dossier, lieu, commerce, asso…" aria-label="Rechercher dans les domaines" />
      </div>
      <div class="hp-tabs" role="tablist">
        <button type="button" class="hp-tab active" data-htab="dossiers">Dossiers (0)</button>
        <button type="button" class="hp-tab" data-htab="places">Lieux (0)</button>
        <button type="button" class="hp-tab" data-htab="events">Agenda (0)</button>
        <button type="button" class="hp-tab" data-htab="zones">Zones (0)</button>
      </div>
      <div class="hp-list" id="hp-list"></div>
    </div>
  `;
  document.body.appendChild(panel);

  const modal = document.createElement('div');
  modal.id = 'hub-actor-modal';
  modal.hidden = true;
  modal.innerHTML = `
    <div class="ham-box" role="dialog" aria-modal="true" aria-label="Espace Acteurs Locaux">
      <div class="ham-head">
        <h3>Espace Acteurs · Sanguinet Hub</h3>
        <button type="button" class="hp-btn" id="ham-close">Fermer</button>
      </div>
      <div id="ham-content"></div>
    </div>
  `;
  document.body.appendChild(modal);

  const elDot = panel.querySelector('#hp-dot');
  const elCommune = panel.querySelector('#hp-commune-lbl');
  const elSpaceTitle = panel.querySelector('#hp-space-title');
  const elSpaces = panel.querySelector('#hp-spaces');
  const elSearch = panel.querySelector('#hub-search');
  const elList = panel.querySelector('#hp-list');
  const elAuthBtn = panel.querySelector('#hub-auth-btn');
  const elCollapseBtn = panel.querySelector('#hub-collapse-btn');
  const drawBtns = [...panel.querySelectorAll('[data-draw]')];
  const elDrawBar = panel.querySelector('#hp-draw-bar');
  const elDrawLabel = panel.querySelector('#hp-draw-label');
  const elDrawMetrics = panel.querySelector('#hp-draw-metrics');
  const elDrawFinish = panel.querySelector('#hp-draw-finish');
  const elDrawUndo = panel.querySelector('#hp-draw-undo');
  const elDrawCancel = panel.querySelector('#hp-draw-cancel');
  const elCutBtn = panel.querySelector('#hp-cut-btn');
  const elPickReadout = panel.querySelector('#hp-pick-readout');
  const elExportBtn = panel.querySelector('#hp-export-btn');
  const elExportDxfBtn = panel.querySelector('#hp-export-dxf-btn');
  const elShotBtn = panel.querySelector('#hp-shot-btn');
  const tabBtns = [...panel.querySelectorAll('.hp-tab')];
  const hamContent = modal.querySelector('#ham-content');

  // Raccourcis vers les Domaines métier
  for (const dom of METIER_DOMAINS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hp-sp-pill';
    b.dataset.space = dom.id;
    b.style.setProperty('--sp-c', dom.accent);
    b.textContent = dom.short;
    b.addEventListener('click', () => {
      setDomain(dom.id);
      onDomainSwitch?.(dom.id);
      onSpaceSwitch?.(dom.id);
    });
    elSpaces.appendChild(b);
  }

  function renderPickReadout() {
    if (!pickedCoord) {
      elPickReadout.hidden = true;
      return;
    }
    elPickReadout.hidden = false;
    const altLabel = pickedCoord.depth_m > 0.02
      ? `Profondeur ${pickedCoord.depth_m.toFixed(2).replace('.', ',')} m · Fond ${(pickedCoord.ngf_m - pickedCoord.depth_m).toFixed(2).replace('.', ',')} m NGF`
      : `Sol IGN +${pickedCoord.rel_m.toFixed(2).replace('.', ',')} m · Cote ${(pickedCoord.ngf_m + pickedCoord.rel_m).toFixed(2).replace('.', ',')} m NGF`;
    elPickReadout.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <span class="hp-pick-mono">WGS84 ${pickedCoord.lat.toFixed(5)}, ${pickedCoord.lon.toFixed(5)}</span>
        <button type="button" class="hp-btn" id="hp-copy-pick" style="height:22px;padding:0 7px;font-size:10px">Copier</button>
      </div>
      <span class="hp-pick-mono">Carte (${pickedCoord.x_m} m, ${pickedCoord.z_m} m) · ${altLabel}</span>
    `;
    elPickReadout.querySelector('#hp-copy-pick')?.addEventListener('click', async () => {
      const txt = `${pickedCoord.lat}, ${pickedCoord.lon} | x=${pickedCoord.x_m}m z=${pickedCoord.z_m}m | ${altLabel}`;
      try {
        await navigator.clipboard.writeText(txt);
        showToast?.('Coordonnées copiées');
      } catch {
        showToast?.(txt);
      }
    });
  }

  function startMapPick({ onPicked } = {}) {
    if (!requestMapPick) return;
    if (pickingActive) {
      pickingActive = false;
      requestMapPick(null);
      return;
    }
    metiersTools?.cancelDraw?.();
    pickingActive = true;
    requestMapPick(pt => {
      pickingActive = false;
      if (!pt) return;
      const ll = toLatLon?.(pt.x, pt.z) || { lat: 44.4838, lon: -1.0760 };
      const d = sampleDepthAt?.(pt.x, pt.z) ?? 0;
      const land = getLandInfoAt?.(pt.x, pt.z);
      const ngf = getCurNgf?.() ?? 20.70;
      pickedCoord = {
        x_m: Math.round(pt.x),
        z_m: Math.round(pt.z),
        lat: Number(ll.lat.toFixed(6)),
        lon: Number(ll.lon.toFixed(6)),
        depth_m: Number(d.toFixed(2)),
        rel_m: Number((land?.relM ?? 0).toFixed(2)),
        ngf_m: Number(ngf.toFixed(2)),
      };
      clickPing?.trigger?.(pt.x, getWaterY?.() ?? 0, pt.z, '#34d399');
      renderPickReadout();
      onPicked?.(pickedCoord);
    });
  }

  function syncDrawBar() {
    const mode = drawDraftInfo.mode;
    drawBtns.forEach(b => b.classList.toggle('active', b.dataset.draw === mode));
    elDrawBar.hidden = mode === 'none';
    if (mode === 'none') return;
    if (mode === 'point') {
      elDrawMetrics.textContent = 'Cliquez sur la carte pour relever un point GPS / NGF';
      elDrawFinish.style.display = 'none';
      elDrawUndo.style.display = 'none';
    } else if (mode === 'line') {
      elDrawFinish.style.display = '';
      elDrawUndo.style.display = '';
      elDrawFinish.disabled = drawDraftInfo.count < 2;
      elDrawMetrics.textContent = drawDraftInfo.count < 2
        ? `${drawDraftInfo.count} point — cliquez au moins 2 points`
        : `${drawDraftInfo.count} pts · Distance : ${formatMetricDistance(drawDraftInfo.stats.length_m)}`;
    } else if (mode === 'polygon') {
      elDrawFinish.style.display = '';
      elDrawUndo.style.display = '';
      elDrawFinish.disabled = drawDraftInfo.count < 3;
      elDrawMetrics.textContent = drawDraftInfo.count < 3
        ? `${drawDraftInfo.count} sommet — cliquez au moins 3 sommets`
        : `${drawDraftInfo.count} pts · Surface : ${formatMetricArea(drawDraftInfo.stats.area_m2)} · Pér. ${formatMetricDistance(drawDraftInfo.stats.perimeter_m)}`;
    }
  }

  function triggerDrawTool(kind) {
    if (!metiersTools) return;
    pickingActive = false;
    const cutBtn = document.getElementById('btn-cut');
    if (cutBtn?.classList.contains('active')) cutBtn.click();
    metiersTools.startDraw(kind, {
      label: drawLabel,
      color: drawColor,
      onPointSampled: sample => {
        pickedCoord = sample;
        renderPickReadout();
      },
      onFeatureAdded: feat => {
        activeDossier.features = [...activeDossier.features, feat];
        metiersTools.renderFeatures(activeDossier.features);
        currentTab = 'dossiers';
        tabBtns.forEach(x => x.classList.toggle('active', x.dataset.htab === 'dossiers'));
        elDrawLabel.value = '';
        drawLabel = '';
        showToast?.(`${feat.label} ajouté au dossier`);
        renderList();
      },
      onDraftUpdate: info => {
        drawDraftInfo = info;
        syncDrawBar();
      },
      onDrawModeChange: mode => {
        drawDraftInfo = { mode, count: 0, stats: { length_m: 0, area_m2: 0, perimeter_m: 0 } };
        syncDrawBar();
      },
    });
  }

  drawBtns.forEach(b => b.addEventListener('click', () => triggerDrawTool(b.dataset.draw)));
  elDrawLabel?.addEventListener('input', () => {
    drawLabel = elDrawLabel.value;
    metiersTools?.setDraftStyle?.({ label: drawLabel });
  });
  panel.querySelectorAll('[data-dcol]').forEach(sw => {
    sw.addEventListener('click', () => {
      drawColor = sw.dataset.dcol;
      panel.querySelectorAll('[data-dcol]').forEach(x => x.classList.toggle('active', x === sw));
      metiersTools?.setDraftStyle?.({ color: drawColor });
    });
  });
  elDrawFinish?.addEventListener('click', () => metiersTools?.finishDraw?.());
  elDrawUndo?.addEventListener('click', () => metiersTools?.undoLastVertex?.());
  elDrawCancel?.addEventListener('click', () => metiersTools?.cancelDraw?.());

  elCutBtn?.addEventListener('click', () => {
    metiersTools?.cancelDraw?.();
    document.getElementById('btn-cut')?.click();
  });
  elShotBtn?.addEventListener('click', () => document.getElementById('btn-shot')?.click());
  elExportDxfBtn?.addEventListener('click', () => {
    const feats = activeDossier.features.length
      ? activeDossier.features
      : [
          ...lastFilteredPlaces.map(p => ({ kind: 'point', label: p.name, coords: [[p.lon, p.lat]] })),
          ...lastFilteredZones
            .filter(z => Array.isArray(z.geom) && z.geom.length >= 3)
            .map(z => ({ kind: 'polygon', label: z.label, coords: z.geom })),
        ];
    if (!feats.length) {
      showToast?.('Aucune géométrie à exporter en DXF');
      return;
    }
    const dxf = dossierToDXF({ ...activeDossier, features: feats });
    const blob = new Blob([dxf], { type: 'application/dxf;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sanguinet-dossier-${activeDossier.domain || currentDomainId}.dxf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    showToast?.(`Export DXF (${feats.length} entité(s))`);
  });

  elExportBtn?.addEventListener('click', () => {
    if (activeDossier.features.length) {
      const fc = dossierToGeoJSON(activeDossier);
      const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `sanguinet-dossier-${activeDossier.domain || currentDomainId}.geojson`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      showToast?.(`Export GeoJSON (${fc.features.length} mesure(s))`);
      return;
    }
    const features = [
      ...lastFilteredPlaces.map(p => ({
        type: 'Feature',
        properties: {
          kind: 'place',
          name: p.name,
          space: p.space,
          category: p.category,
          subtitle: p.subtitle,
          opening_hours: p.opening_hours,
          status: p.status,
          x_m: p.x_m,
          z_m: p.z_m,
        },
        geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
      })),
      ...lastFilteredZones.map(z => ({
        type: 'Feature',
        properties: {
          kind: 'zone',
          label: z.label,
          zone_kind: z.kind,
          description: z.description,
          color: z.color,
        },
        geometry: null,
      })),
    ];
    const fc = { type: 'FeatureCollection', exported_at: new Date().toISOString(), domain: currentDomainId, features };
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sanguinet-${currentDomainId}.geojson`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    showToast?.(`Export GeoJSON (${features.length} entité(s))`);
  });

  elCollapseBtn.addEventListener('click', () => {
    const col = panel.classList.toggle('collapsed');
    elCollapseBtn.textContent = col ? '+' : '−';
    elCollapseBtn.setAttribute('aria-expanded', String(!col));
  });

  tabBtns.forEach(tb => {
    tb.addEventListener('click', () => {
      currentTab = tb.dataset.htab;
      tabBtns.forEach(x => x.classList.toggle('active', x === tb));
      renderList();
    });
  });

  const closeModal = () => {
    googleAbort?.abort();
    googleAbort = null;
    modal.hidden = true;
  };
  elSearch.addEventListener('input', () => renderList());
  modal.querySelector('#ham-close').addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

  elAuthBtn.addEventListener('click', async () => {
    const { getSessionActor } = await getSb();
    actorState = await getSessionActor();
    renderActorModal();
    modal.hidden = false;
  });

  function featureMetricLabel(f) {
    if (f.kind === 'polygon' && Number.isFinite(f.area_m2)) {
      return `${formatMetricArea(f.area_m2)} · ${formatMetricDistance(f.perimeter_m || 0)}`;
    }
    if (f.kind === 'line' && Number.isFinite(f.length_m)) {
      return formatMetricDistance(f.length_m);
    }
    if (Number.isFinite(f.depth_m) && f.depth_m > 0.02) {
      return `-${f.depth_m.toFixed(2).replace('.', ',')} m`;
    }
    return `${(f.ngf_m ?? 20.70).toFixed(2).replace('.', ',')} m NGF`;
  }

  function loadDossierIntoEditor(d, { fly = true } = {}) {
    activeDossier = {
      id: d.id || null,
      commune_id: d.commune_id || 'sanguinet',
      owner_id: d.owner_id || null,
      author_label: d.author_label || '',
      domain: d.domain || 'mairie',
      title: d.title || 'Dossier sans titre',
      description: d.description || '',
      visibility: d.visibility || 'private',
      share_token: d.share_token || null,
      approved: Boolean(d.approved),
      features: Array.isArray(d.features) ? d.features.map(f => ({ ...f, coords: (f.coords || []).map(c => [...c]) })) : [],
      slides: Array.isArray(d.slides) ? d.slides.map(s => ({ ...s })) : [],
    };
    metiersTools?.renderFeatures?.(activeDossier.features);
    if (fly && activeDossier.features[0]) {
      metiersTools?.flyToFeature?.(activeDossier.features[0]);
    }
    renderList();
  }

  async function copyDossierShareLink(token, pres = true) {
    if (!token) return;
    const url = `${window.location.origin}/metiers.html?dossier=${encodeURIComponent(token)}${pres ? '&pres=1' : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast?.('Lien partageable copié dans le presse-papiers');
    } catch {
      showToast?.(url);
    }
  }

  function renderList() {
    const q = (elSearch.value || '').trim().toLowerCase();
    const dom = METIER_DOMAINS.find(d => d.id === currentDomainId) || METIER_DOMAINS[0];
    const isMod = Boolean(actorState.profile && (actorState.profile.role === 'admin' || (actorState.profile.role === 'mairie' && actorState.profile.verified)));

    const dossiersFiltered = (directory.dossiers || []).filter(d => {
      if (q) return `${d.title} ${d.description} ${d.author_label} ${d.domain}`.toLowerCase().includes(q);
      if (dom.id === 'mairie' && isMod && d.visibility === 'public' && !d.approved) return true;
      if (dom.id === 'tous') return true;
      return d.domain === dom.id;
    });
    const placesFiltered = directory.places.filter(p => {
      if (q) {
        return `${p.name} ${p.subtitle} ${p.description} ${(p.tags || []).join(' ')}`.toLowerCase().includes(q);
      }
      if (dom.id === 'mairie' && isMod && p.status === 'pending') return true;
      if (!dom.spaceMatch) return true;
      return p.space === dom.spaceMatch;
    });
    const eventsFiltered = directory.events.filter(ev => {
      if (q) return `${ev.title} ${ev.description}`.toLowerCase().includes(q);
      if (!dom.spaceMatch || dom.id === 'mairie') return true;
      return ev.space === dom.spaceMatch;
    });
    const zonesFiltered = directory.zones.filter(z => `${z.label} ${z.description} ${z.kind}`.toLowerCase().includes(q));
    lastFilteredPlaces = placesFiltered;
    lastFilteredZones = zonesFiltered;

    tabBtns[0].textContent = `Dossiers (${dossiersFiltered.length})`;
    tabBtns[1].textContent = `Lieux (${placesFiltered.length})`;
    tabBtns[2].textContent = `Agenda (${eventsFiltered.length})`;
    tabBtns[3].textContent = `Zones (${zonesFiltered.length})`;

    elList.replaceChildren();
    const empty = txt => {
      const d = document.createElement('div');
      d.className = 'hp-card-sub';
      d.style.padding = '8px 2px';
      d.textContent = txt;
      elList.appendChild(d);
    };

    if (currentTab === 'dossiers') {
      const editor = document.createElement('div');
      editor.className = 'hp-editor-box';
      const shareUrl = activeDossier.share_token && activeDossier.visibility !== 'private'
        ? `${window.location.origin}/metiers.html?dossier=${encodeURIComponent(activeDossier.share_token)}&pres=1`
        : '';
      editor.innerHTML = `
        <div class="hp-editor-lbl">
          <span>Dossier actif · ${activeDossier.id ? 'Enregistré' : 'Brouillon local'}</span>
          <span class="hp-num">${activeDossier.features.length} mesure(s) · ${activeDossier.slides.length} vue(s)</span>
        </div>
        <input type="text" class="hp-input" id="hp-dos-title" maxlength="140" value="${esc(activeDossier.title)}" placeholder="Titre du dossier 3D" />
        <select class="hp-input" id="hp-dos-vis" aria-label="Visibilité du dossier">
          <option value="private" ${activeDossier.visibility === 'private' ? 'selected' : ''}>Privé (brouillon interne)</option>
          <option value="link" ${activeDossier.visibility === 'link' ? 'selected' : ''}>Lien partageable immédiat</option>
          <option value="public" ${activeDossier.visibility === 'public' ? 'selected' : ''}>Public communal (soumis à validation Mairie)</option>
        </select>
        <div id="hp-dos-feats" style="display:flex;flex-direction:column;gap:4px"></div>
        <div class="hp-draw-row">
          <button type="button" class="hp-btn" id="hp-add-slide-btn">+ Capturer vue 3D</button>
          <button type="button" class="hp-btn active" id="hp-pres-btn">Présentation 3D</button>
          <button type="button" class="hp-btn" id="hp-save-dos-btn">Enregistrer</button>
          <button type="button" class="hp-btn" id="hp-new-dos-btn">Nouveau</button>
        </div>
        ${shareUrl ? `
          <div class="hp-draw-row" style="padding-top:2px">
            <span class="hp-num" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(shareUrl)}</span>
            <button type="button" class="hp-btn" id="hp-copy-dos-link" style="height:22px;padding:0 7px;font-size:10px">Copier lien</button>
          </div>
        ` : ''}
      `;
      const elDosTitle = editor.querySelector('#hp-dos-title');
      const elDosVis = editor.querySelector('#hp-dos-vis');
      const elDosFeats = editor.querySelector('#hp-dos-feats');
      elDosTitle.addEventListener('input', () => { activeDossier.title = elDosTitle.value; });
      elDosVis.addEventListener('change', () => { activeDossier.visibility = elDosVis.value; });

      for (const f of activeDossier.features) {
        const row = document.createElement('div');
        row.className = 'hp-feat-chip';
        row.innerHTML = `
          <span style="display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden">
            <span style="width:7px;height:7px;border-radius:50%;background:${esc(f.color || '#38bdf8')};flex-shrink:0"></span>
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.label)}</span>
          </span>
          <span style="display:flex;align-items:center;gap:6px;flex-shrink:0">
            <span class="hp-num">${esc(featureMetricLabel(f))}</span>
            <button type="button" class="hp-btn" data-rm-feat="${esc(f.id)}" style="height:20px;padding:0 6px;font-size:10px" title="Retirer">×</button>
          </span>
        `;
        row.addEventListener('click', () => metiersTools?.flyToFeature?.(f));
        row.querySelector('[data-rm-feat]')?.addEventListener('click', e => {
          e.stopPropagation();
          activeDossier.features = activeDossier.features.filter(x => x.id !== f.id);
          metiersTools?.renderFeatures?.(activeDossier.features);
          renderList();
        });
        elDosFeats.appendChild(row);
      }

      editor.querySelector('#hp-add-slide-btn').addEventListener('click', () => {
        const idx = activeDossier.slides.length + 1;
        const slide = metiersTools?.captureCurrentSlide?.({
          title: `${idx}. ${activeDossier.title || 'Vue 3D'}`,
          note: activeDossier.features.length ? `${activeDossier.features.length} mesure(s) affichée(s)` : 'Panorama sur la baie',
        });
        if (!slide) return;
        activeDossier.slides = [...activeDossier.slides, slide];
        showToast?.(`Vue 3D ${idx} capturée (${slide.ngf.toFixed(2).replace('.', ',')} m NGF)`);
        renderList();
      });

      editor.querySelector('#hp-pres-btn').addEventListener('click', () => {
        metiersTools?.startPresentation?.(activeDossier, 0);
      });

      editor.querySelector('#hp-new-dos-btn').addEventListener('click', () => {
        activeDossier = makeEmptyDossier();
        metiersTools?.renderFeatures?.([]);
        renderList();
      });

      editor.querySelector('#hp-copy-dos-link')?.addEventListener('click', () => {
        copyDossierShareLink(activeDossier.share_token, true);
      });

      editor.querySelector('#hp-save-dos-btn').addEventListener('click', async () => {
        const { getSessionActor, saveHubDossier } = await getSb();
        actorState = await getSessionActor();
        if (!actorState.user) {
          showToast?.('Connectez-vous (Google ou Email) pour enregistrer sur Supabase');
          renderActorModal('signin');
          modal.hidden = false;
          return;
        }
        const titleTrim = (activeDossier.title || '').trim();
        if (!titleTrim) {
          showToast?.('Saisissez un titre pour le dossier');
          return;
        }
        const domSave = activeDossier.domain && activeDossier.domain !== 'tous'
          ? activeDossier.domain
          : (currentDomainId === 'tous' ? 'mairie' : currentDomainId);
        const autoApprove = isMod && activeDossier.visibility === 'public';
        try {
          const saved = await saveHubDossier({
            id: activeDossier.id || undefined,
            commune_id: actorState.profile?.commune_id || 'sanguinet',
            owner_id: actorState.user.id,
            author_label: actorState.profile?.org_name || actorState.user.email || 'Acteur Sanguinet',
            domain: domSave,
            title: titleTrim,
            description: activeDossier.description || '',
            visibility: activeDossier.visibility,
            approved: autoApprove,
            features: activeDossier.features,
            slides: activeDossier.slides,
          });
          activeDossier = { ...saved };
          showToast?.(
            saved.visibility === 'private'
              ? 'Dossier enregistré en brouillon privé'
              : saved.visibility === 'link'
                ? 'Dossier enregistré — lien partageable prêt'
                : autoApprove
                  ? 'Dossier publié sur le Hub communal'
                  : 'Dossier transmis pour validation Mairie',
          );
          await refresh();
        } catch (err) {
          showToast?.(err.message || 'Erreur lors de l’enregistrement');
        }
      });

      elList.appendChild(editor);

      if (!dossiersFiltered.length) {
        empty('Aucun dossier publié pour ce domaine.');
      } else {
        for (const d of dossiersFiltered) {
          const card = document.createElement('div');
          card.className = 'hp-card';
          card.style.cursor = 'default';
          const visBadge = d.visibility === 'public'
            ? (d.approved ? '<span class="hp-badge">Public</span>' : '<span class="hp-badge pending">À valider</span>')
            : d.visibility === 'link'
              ? '<span class="hp-badge link">Lien partagé</span>'
              : '<span class="hp-badge priv">Privé</span>';
          const fCount = Array.isArray(d.features) ? d.features.length : 0;
          const sCount = Array.isArray(d.slides) ? d.slides.length : 0;
          const isOwner = actorState.user && actorState.user.id === d.owner_id;
          card.innerHTML = `
            <div class="hp-card-top">
              <span class="hp-card-name">${esc(d.title)}</span>
              ${visBadge}
            </div>
            <span class="hp-card-sub">${esc(d.author_label || d.domain)}${d.description ? ` · ${esc(d.description)}` : ''}</span>
            <span class="hp-num">${fCount} mesure(s) · ${sCount} vue(s)</span>
            <div class="hp-mod-bar" style="flex-wrap:wrap">
              <button type="button" class="hp-btn" data-dos-load="${esc(d.id)}">Charger</button>
              <button type="button" class="hp-btn active" data-dos-pres="${esc(d.id)}">Présentation 3D</button>
              ${d.visibility !== 'private' && d.share_token ? `<button type="button" class="hp-btn" data-dos-link="${esc(d.share_token)}">Lien</button>` : ''}
              ${isMod && d.visibility === 'public' && !d.approved ? `<button type="button" class="hp-btn" data-dos-mod="${esc(d.id)}">Valider</button>` : ''}
              ${isOwner || isMod ? `<button type="button" class="hp-btn" data-dos-del="${esc(d.id)}">Suppr.</button>` : ''}
            </div>
          `;
          card.querySelector('[data-dos-load]')?.addEventListener('click', () => {
            loadDossierIntoEditor(d, { fly: true });
            showToast?.(`Dossier chargé : ${d.title}`);
          });
          card.querySelector('[data-dos-pres]')?.addEventListener('click', () => {
            loadDossierIntoEditor(d, { fly: false });
            metiersTools?.startPresentation?.(d, 0);
          });
          card.querySelector('[data-dos-link]')?.addEventListener('click', () => {
            copyDossierShareLink(d.share_token, true);
          });
          card.querySelector('[data-dos-mod]')?.addEventListener('click', async () => {
            const { moderateHubDossier } = await getSb();
            await moderateHubDossier(d.id, true);
            showToast?.(`${d.title} validé et publié`);
            await refresh();
          });
          card.querySelector('[data-dos-del]')?.addEventListener('click', async () => {
            const { deleteHubDossier } = await getSb();
            await deleteHubDossier(d.id);
            if (activeDossier.id === d.id) activeDossier = makeEmptyDossier();
            showToast?.('Dossier supprimé');
            await refresh();
          });
          elList.appendChild(card);
        }
      }
      return;
    }

    if (currentTab === 'places') {
      if (!placesFiltered.length) return empty('Aucun lieu pour ce filtre.');
      for (const p of placesFiltered) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'hp-card';
        const badge = p.status === 'pending'
          ? '<span class="hp-badge pending">À valider</span>'
          : p.is_open_now ? '<span class="hp-badge">Ouvert</span>' : '';
        card.innerHTML = `
          <div class="hp-card-top">
            <span class="hp-card-name">${p.name}</span>
            ${badge}
          </div>
          <span class="hp-card-sub">${p.subtitle || p.category}</span>
          ${p.opening_hours ? `<span class="hp-card-meta">${p.opening_hours}</span>` : ''}
        `;
        card.addEventListener('click', () => {
          const target = { x: p.x_m, y: 8, z: p.z_m };
          const pos = { x: p.x_m - 260, y: 170, z: p.z_m + 340 };
          flyTo?.(target, pos, 950);
          clickPing?.trigger?.(p.x_m, getWaterY?.() ?? 0, p.z_m, dom.accent);
        });
        if (isMod && p.status === 'pending') {
          const modRow = document.createElement('div');
          modRow.className = 'hp-mod-bar';
          const okBtn = document.createElement('button');
          okBtn.type = 'button';
          okBtn.className = 'hp-btn';
          okBtn.textContent = 'Valider & publier';
          okBtn.addEventListener('click', async e => {
            e.stopPropagation();
            const { moderateHubPlace } = await getSb();
            await moderateHubPlace(p.id, 'published');
            showToast?.(`${p.name} publié`);
            await refresh();
          });
          modRow.appendChild(okBtn);
          card.appendChild(modRow);
        }
        elList.appendChild(card);
      }
    } else if (currentTab === 'events') {
      if (!eventsFiltered.length) return empty('Aucun événement à venir.');
      for (const ev of eventsFiltered) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'hp-card';
        const dStr = new Date(ev.starts_at).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
        card.innerHTML = `
          <div class="hp-card-top">
            <span class="hp-card-name">${ev.title}</span>
            <span class="hp-badge">${dStr}</span>
          </div>
          <span class="hp-card-sub">${ev.description}</span>
        `;
        card.addEventListener('click', () => {
          flyTo?.({ x: ev.x_m, y: 8, z: ev.z_m }, { x: ev.x_m - 280, y: 185, z: ev.z_m + 360 }, 950);
          clickPing?.trigger?.(ev.x_m, getWaterY?.() ?? 0, ev.z_m, dom.accent);
        });
        elList.appendChild(card);
      }
    } else {
      if (!zonesFiltered.length) return empty('Aucune zone réglementaire active.');
      for (const z of zonesFiltered) {
        const card = document.createElement('div');
        card.className = 'hp-card';
        card.style.cursor = 'default';
        card.innerHTML = `
          <div class="hp-card-top">
            <span class="hp-card-name">${z.label}</span>
            <span class="hp-badge" style="border-color:${z.color};color:${z.color}">${z.kind}</span>
          </div>
          <span class="hp-card-sub">${z.description}</span>
        `;
        elList.appendChild(card);
      }
    }
  }

  function renderActorModal(mode = 'signin') {
    if (actorState.user) {
      const prof = actorState.profile || { role: 'visiteur', org_name: actorState.user.email, verified: false };
      const providerLabel = actorState.user.app_metadata?.provider === 'google' ? 'Compte Google' : 'Email';
      const currentRole = prof.role || 'visiteur';
      hamContent.innerHTML = `
        <div class="hp-card" style="cursor:default">
          <div class="hp-card-top">
            <span class="hp-card-name">${esc(prof.org_name || actorState.user.email)}</span>
            <span class="hp-badge">${esc(currentRole)}${prof.verified ? ' · vérifié' : ' · en attente'}</span>
          </div>
          <span class="hp-card-sub">Commune : ${esc(prof.commune_id || 'sanguinet')} · ${providerLabel}${actorState.user.email ? ` (${esc(actorState.user.email)})` : ''}</span>
        </div>
        ${!prof.verified ? `
          <form id="ham-profile-form" style="display:flex;flex-direction:column;gap:6px;padding:8px 10px;border:1px solid rgba(255,255,255,0.1);border-radius:4px;background:rgba(255,255,255,0.03)">
            <span class="hp-card-meta">Compléter votre profil acteur local</span>
            <label class="ham-field">Rôle sur le territoire
              <select name="role">
                <option value="commercant" ${currentRole === 'commercant' ? 'selected' : ''}>Commerçant / Hébergement / Camping</option>
                <option value="association" ${currentRole === 'association' ? 'selected' : ''}>Association / Club nautique / AAPPMA</option>
                <option value="cress" ${currentRole === 'cress' ? 'selected' : ''}>Patrimoine / CRESS / Musée</option>
                <option value="visiteur" ${currentRole === 'visiteur' ? 'selected' : ''}>Citoyen / Contributeur</option>
              </select>
            </label>
            <label class="ham-field">Nom de la structure
              <input name="org_name" required value="${esc(prof.org_name || '')}" placeholder="Ex. Club Voile Sanguinet" />
            </label>
            <button type="submit" class="hp-btn" style="align-self:flex-start">Mettre à jour le profil</button>
          </form>
        ` : ''}
        <div class="ham-field"><span>Ajouter une fiche sur la carte 3D (Sanguinet)</span></div>
        <form id="ham-place-form" style="display:flex;flex-direction:column;gap:8px">
          <label class="ham-field">Nom du lieu / commerce / asso
            <input name="name" required placeholder="Ex. Restaurant du Port" />
          </label>
          <label class="ham-field">Espace Hub
            <select name="space">
              <option value="commerces">Vie Locale &amp; Commerces</option>
              <option value="associations">Associations, Nautisme &amp; Pêche</option>
              <option value="decouverte">Découverte &amp; Tourisme</option>
              <option value="patrimoine">Patrimoine &amp; Musée</option>
              <option value="mairie">Mairie &amp; Territoire</option>
            </select>
          </label>
          <label class="ham-field">Adresse / sous-titre
            <input name="subtitle" placeholder="Ex. Av. des Grands Lacs" />
          </label>
          <label class="ham-field">Horaires
            <input name="opening_hours" placeholder="Ex. 09h-19h" />
          </label>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
            <span class="hp-card-sub" id="ham-coord-lbl">${pickedCoord ? `Position relevée : ${pickedCoord.lat.toFixed(5)}, ${pickedCoord.lon.toFixed(5)}` : 'Position par défaut : Bourg de Sanguinet'}</span>
            <button type="button" class="hp-btn" id="ham-pick-coord">Pointer sur la carte</button>
          </div>
          <div style="display:flex;gap:6px">
            <button type="submit" class="ham-cta" style="flex:1">Enregistrer la fiche</button>
            <button type="button" class="hp-btn" id="ham-signout">Déconnexion</button>
          </div>
          <div class="ham-err" id="ham-err"></div>
        </form>
      `;
      hamContent.querySelector('#ham-pick-coord')?.addEventListener('click', () => {
        modal.hidden = true;
        showToast?.('Cliquez sur la carte 3D pour placer votre fiche');
        startMapPick({
          onPicked: c => {
            modal.hidden = false;
            const lbl = hamContent.querySelector('#ham-coord-lbl');
            if (lbl && c) lbl.textContent = `Position relevée : ${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}`;
          },
        });
      });
      const profileForm = hamContent.querySelector('#ham-profile-form');
      if (profileForm) {
        profileForm.addEventListener('submit', async e => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const { updateActorProfile } = await getSb();
            const updated = await updateActorProfile({
              userId: actorState.user.id,
              role: fd.get('role'),
              orgName: String(fd.get('org_name') || '').trim(),
              communeId: prof.commune_id || 'sanguinet',
            });
            actorState = { user: actorState.user, profile: updated };
            elAuthBtn.textContent = updated?.role || 'Acteurs';
            showToast?.('Profil acteur mis à jour');
            renderActorModal();
          } catch (err) {
            hamContent.querySelector('#ham-err').textContent = err.message || 'Impossible de mettre à jour le profil';
          }
        });
      }
      hamContent.querySelector('#ham-signout').addEventListener('click', async () => {
        const { signOutActor } = await getSb();
        await signOutActor();
        actorState = { user: null, profile: null };
        elAuthBtn.textContent = 'Acteurs';
        renderActorModal('signin');
      });
      hamContent.querySelector('#ham-place-form').addEventListener('submit', async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const { submitHubPlace } = await getSb();
          await submitHubPlace({
            commune_id: prof.commune_id || 'sanguinet',
            owner_id: actorState.user.id,
            space: fd.get('space'),
            category: prof.role === 'association' ? 'association' : 'commerce',
            name: fd.get('name'),
            subtitle: fd.get('subtitle') || '',
            opening_hours: fd.get('opening_hours') || '',
            lat: pickedCoord?.lat ?? 44.4838,
            lon: pickedCoord?.lon ?? -1.0760,
            x_m: pickedCoord?.x_m ?? 4905,
            z_m: pickedCoord?.z_m ?? -328,
            status: 'pending',
          });
          showToast?.('Fiche transmise pour validation Mairie');
          modal.hidden = true;
          await refresh();
        } catch (err) {
          hamContent.querySelector('#ham-err').textContent = err.message || 'Erreur lors de l’envoi';
        }
      });
      return;
    }

    const isUp = mode === 'signup';
    hamContent.innerHTML = `
      <div style="display:flex;gap:6px">
        <button type="button" class="hp-btn" id="ham-tab-in" style="flex:1;justify-content:center">Connexion</button>
        <button type="button" class="hp-btn" id="ham-tab-up" style="flex:1;justify-content:center">Créer un compte acteur</button>
      </div>
      <button type="button" class="ham-google-btn" id="ham-google-btn">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.46a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.55-5.15 3.55-8.86z"/>
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24z"/>
          <path fill="#FBBC05" d="M5.27 14.29A7.22 7.22 0 0 1 4.89 12c0-.79.14-1.56.38-2.29V6.6H1.27a12 12 0 0 0 0 10.8l4-3.11z"/>
          <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4 3.11C6.22 6.86 8.87 4.75 12 4.75z"/>
        </svg>
        <span>Continuer avec Google</span>
      </button>
      <div class="ham-sep">ou par email</div>
      <form id="ham-auth-form" style="display:flex;flex-direction:column;gap:8px">
        <label class="ham-field">Email professionnel / associatif
          <input type="email" name="email" required placeholder="contact@..." />
        </label>
        <label class="ham-field">Mot de passe
          <input type="password" name="password" required minlength="6" />
        </label>
        ${isUp ? `
          <label class="ham-field">Rôle sur le territoire
            <select name="role">
              <option value="commercant">Commerçant / Hébergement / Camping</option>
              <option value="association">Association / Club nautique / AAPPMA</option>
              <option value="cress">Patrimoine / CRESS / Musée</option>
              <option value="visiteur">Citoyen / Contributeur</option>
            </select>
          </label>
          <label class="ham-field">Nom de la structure
            <input name="org_name" required placeholder="Ex. Club Voile Sanguinet" />
          </label>
        ` : ''}
        <button type="submit" class="ham-cta">${isUp ? 'Créer le compte acteur' : 'Se connecter'}</button>
        <div class="ham-err" id="ham-err"></div>
      </form>
    `;
    hamContent.querySelector('#ham-tab-in').addEventListener('click', () => {
      googleAbort?.abort();
      googleAbort = null;
      renderActorModal('signin');
    });
    hamContent.querySelector('#ham-tab-up').addEventListener('click', () => {
      googleAbort?.abort();
      googleAbort = null;
      renderActorModal('signup');
    });
    const googleBtn = hamContent.querySelector('#ham-google-btn');
    googleBtn.addEventListener('click', async () => {
      googleAbort?.abort();
      const ac = new AbortController();
      googleAbort = ac;
      const errEl = hamContent.querySelector('#ham-err');
      errEl.className = 'ham-info';
      errEl.textContent = 'Validation Google ouverte dans un nouvel onglet — sélectionnez votre compte Google…';
      googleBtn.disabled = true;
      try {
        const { signInWithGoogle, getSessionActor } = await getSb();
        await signInWithGoogle({ signal: ac.signal });
        if (googleAbort === ac) googleAbort = null;
        actorState = await getSessionActor();
        elAuthBtn.textContent = actorState.profile?.role || 'Acteurs';
        showToast?.('Connecté avec Google');
        renderActorModal();
        await refresh();
      } catch (err) {
        if (googleAbort === ac) googleAbort = null;
        if (err?.name === 'AbortError') return;
        errEl.className = 'ham-err';
        errEl.textContent = err.message || 'Connexion Google indisponible';
        googleBtn.disabled = false;
      }
    });
    hamContent.querySelector('#ham-auth-form').addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const { signUpActor, signInActor, getSessionActor } = await getSb();
        if (isUp) {
          await signUpActor({
            email: fd.get('email'),
            password: fd.get('password'),
            role: fd.get('role'),
            orgName: fd.get('org_name'),
          });
          showToast?.('Compte créé — vérifiez votre boîte mail ou connectez-vous');
        } else {
          await signInActor(fd.get('email'), fd.get('password'));
        }
        actorState = await getSessionActor();
        elAuthBtn.textContent = actorState.profile?.org_name ? actorState.profile.role : 'Acteurs';
        renderActorModal();
        await refresh();
      } catch (err) {
        hamContent.querySelector('#ham-err').textContent = err.message || 'Authentification refusée';
      }
    });
  }

  let authHooked = false;
  const ensureAuthListener = async () => {
    if (authHooked) return;
    authHooked = true;
    try {
      const { onActorAuthChange, getSessionActor } = await getSb();
      onActorAuthChange(async event => {
        if (!['SIGNED_IN', 'TOKEN_REFRESHED', 'SIGNED_OUT'].includes(event)) return;
        actorState = await getSessionActor();
        elAuthBtn.textContent = actorState.profile?.role || 'Acteurs';
        if (!modal.hidden) renderActorModal();
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') await refresh();
      });
    } catch {}
  };

  function setDomain(domainId) {
    const dom = METIER_DOMAINS.find(d => d.id === domainId) || METIER_DOMAINS[0];
    currentDomainId = dom.id;
    panel.style.setProperty('--hub-accent', dom.accent);
    elSpaceTitle.textContent = dom.title;
    elSpaces.querySelectorAll('.hp-sp-pill').forEach(b => b.classList.toggle('active', b.dataset.space === dom.id));
    renderList();
  }

  setDomain(currentDomainId);

  async function refresh() {
    await ensureAuthListener();
    const { fetchHubDirectory, getSessionActor } = await getSb();
    directory = await fetchHubDirectory('sanguinet');
    actorState = await getSessionActor();
    elDot.classList.toggle('off', !directory.online);
    elCommune.textContent = directory.online ? 'Sanguinet · Live Supabase' : 'Sanguinet · Mode hors-ligne';
    if (actorState.profile?.role) elAuthBtn.textContent = actorState.profile.role;
    renderList();
  }

  async function openSharedDossier(token, { autoPresent = false } = {}) {
    if (!token) return null;
    try {
      const localMatch = (directory.dossiers || []).find(d => d.share_token === token);
      const dossier = localMatch || await (await getSb()).fetchSharedDossierByToken(token);
      if (!dossier) {
        showToast?.('Dossier partagé introuvable ou expiré');
        return null;
      }
      currentTab = 'dossiers';
      tabBtns.forEach(x => x.classList.toggle('active', x.dataset.htab === 'dossiers'));
      loadDossierIntoEditor(dossier, { fly: !autoPresent });
      if (autoPresent) {
        metiersTools?.startPresentation?.(dossier, 0);
      } else {
        showToast?.(`Dossier partagé chargé : ${dossier.title}`);
      }
      return dossier;
    } catch (err) {
      showToast?.(err.message || 'Impossible d’ouvrir le dossier partagé');
      return null;
    }
  }

  if (document.body.dataset.profile === 'metiers') {
    refresh();
  } else {
    const profObs = new MutationObserver(() => {
      if (document.body.dataset.profile === 'metiers') {
        profObs.disconnect();
        refresh();
      }
    });
    profObs.observe(document.body, { attributes: true, attributeFilter: ['data-profile'] });
  }

  return {
    setDomain,
    getDomain: () => currentDomainId,
    setSpace: setDomain,
    refresh,
    openSharedDossier,
    getDirectory: () => directory,
    setCollapsed: col => {
      panel.classList.toggle('collapsed', col);
      elCollapseBtn.textContent = col ? '+' : '−';
      elCollapseBtn.setAttribute('aria-expanded', String(!col));
    },
  };
}
