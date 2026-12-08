// 4 Versions de Sanguinet 3D V2 : Visite réaliste, Acteurs & Métiers, Atelier & Données libres, Fun & Jeux 3D.
export const LAKE_PROFILES = [
  {
    id: 'visite',
    icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
    short: 'Visite Sanguinet',
    title: 'Visite réaliste de Sanguinet',
    desc: 'Immersion photoréaliste dans Sanguinet, les ports, les plages, le musée 3D et les parcours découverte.',
    tags: ['Rendu photoréaliste', 'Visite 7 chapitres', 'Applications 3D'],
    accent: '#38bdf8',
  },
  {
    id: 'metiers',
    icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5Z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/></svg>`,
    short: 'Acteurs & Métiers',
    title: 'Acteurs, Domaines & Précision',
    desc: 'Mairie, commerces, associations et entreprises : données métier, relevés NGF/coupe et présentation.',
    tags: ['Domaines métier', 'Relevés précis', 'Export GeoJSON'],
    accent: '#34d399',
  },
  {
    id: 'studio',
    icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>`,
    short: 'Atelier & Données',
    title: 'Atelier, Code & Données libres',
    desc: 'Importez vos propres fichiers GeoJSON ou CSV en 3D, inspectez WebGL et ajoutez vos fonctions.',
    tags: ['Import GeoJSON/CSV', 'SDK & Télémétrie', 'Labos'],
    accent: '#f59e0b',
  },
  {
    id: 'fun',
    icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4"/><circle cx="15.5" cy="11" r="1"/><circle cx="17.5" cy="13" r="1"/></svg>`,
    short: 'Fun & Jeux',
    title: 'Version Fun & Jeux 3D',
    desc: 'Courses et missions dans Sanguinet, conduite libre sur le lac, chasse aux cités englouties et canyon.',
    tags: ['GTA Sanguinet', 'Conduite Lac', 'Chasse aux cités'],
    accent: '#c084fc',
  },
];

const PROFILE_ALIASES = {
  touriste: 'visite',
  decouverte: 'visite',
  patrimoine: 'visite',
  habitants: 'metiers',
  commerces: 'metiers',
  associations: 'metiers',
  mairie: 'metiers',
  specialistes: 'metiers',
  projet: 'studio',
  exploration: 'fun',
  jeux: 'fun',
};

export const getProfileById = id => {
  const norm = PROFILE_ALIASES[id] || id;
  return LAKE_PROFILES.find(p => p.id === norm) || LAKE_PROFILES[0];
};

export function injectProfileStyles() {
  if (document.getElementById('lake-profiles-css')) return;
  const st = document.createElement('style');
  st.id = 'lake-profiles-css';
  st.textContent = `
    /* ===== En-tête compact d'ouverture sur l'écran de chargement (#load) ===== */
    html body #load #load-box {
      width: min(560px, calc(100vw - 24px)) !important;
      max-height: min(82vh, 720px);
      padding: 18px 20px !important;
      border-radius: var(--r-panel, 6px) !important;
      font-weight: 300;
    }
    .lp-fixed-head {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      margin-bottom: 12px;
      border-radius: 10px;
      background:
        radial-gradient(90% 80% at 100% 0%, color-mix(in srgb, var(--p-accent, #7dc4f2) 14%, transparent), transparent 65%),
        rgba(255, 255, 255, 0.03);
      border: 1px solid color-mix(in srgb, var(--p-accent, #7dc4f2) 18%, rgba(255, 255, 255, 0.08));
    }
    .lp-fixed-sub {
      font-size: 10px;
      font-weight: 300;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: rgba(226, 233, 242, 0.62);
    }
    .lp-back-portal {
      height: 30px;
      padding: 0 11px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.045);
      color: rgba(236, 242, 249, 0.88);
      text-decoration: none;
      font-size: 11.5px;
      font-weight: 300;
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      transition: background 0.25s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s cubic-bezier(0.22, 1, 0.36, 1), color 0.25s;
    }
    .lp-back-portal:hover {
      border-color: rgba(125, 196, 242, 0.5);
      background: rgba(125, 196, 242, 0.12);
      color: #ffffff;
    }
    .lp-welcome-kicker {
      font-size: 12px;
      font-weight: 300;
      letter-spacing: 0.01em;
      text-transform: none;
      color: #7dd3fc;
      margin-bottom: 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .lp-welcome-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 14px;
    }
    .lp-choice {
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 13px 15px;
      border-radius: var(--r-panel, 6px);
      text-align: left;
      cursor: pointer;
      background:
        radial-gradient(125% 95% at 0% 0%, color-mix(in srgb, var(--p-accent, #38bdf8) 16%, transparent) 0%, transparent 64%),
        var(--glass-bg, rgba(10, 17, 27, 0.72));
      border: 1px solid color-mix(in srgb, var(--p-accent, #38bdf8) 28%, rgba(255, 255, 255, 0.12));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 8px 22px rgba(0, 0, 0, 0.34);
      color: #eef5fc;
      font: inherit;
      font-weight: 300;
      transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
    }
    .lp-choice:hover {
      transform: translateY(-2px);
      background:
        radial-gradient(135% 110% at 10% 0%, color-mix(in srgb, var(--p-accent, #38bdf8) 28%, transparent) 0%, transparent 68%),
        var(--glass-bg-strong, rgba(10, 17, 27, 0.86));
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 78%, #ffffff);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.22),
        0 14px 32px -6px rgba(0, 0, 0, 0.55),
        0 0 22px -4px color-mix(in srgb, var(--p-accent, #38bdf8) 38%, transparent);
    }
    .lp-choice:active {
      transform: translateY(0) scale(0.99);
    }
    .lp-choice.selected {
      background:
        radial-gradient(135% 105% at 8% 0%, color-mix(in srgb, var(--p-accent, #38bdf8) 26%, transparent) 0%, transparent 68%),
        var(--glass-bg-strong, rgba(10, 17, 27, 0.88));
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 84%, #ffffff);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.20),
        inset 0 -2px 0 var(--p-accent, #38bdf8),
        0 0 0 1px color-mix(in srgb, var(--p-accent, #38bdf8) 48%, transparent),
        0 12px 28px rgba(0, 0, 0, 0.45);
    }
    .lp-choice-head {
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .lp-choice-ico {
      width: 28px;
      height: 28px;
      border-radius: var(--r-ctl, 3px);
      flex-shrink: 0;
      display: grid;
      place-items: center;
      color: color-mix(in srgb, var(--p-accent, #38bdf8) 76%, #ffffff);
      background: color-mix(in srgb, var(--p-accent, #38bdf8) 18%, rgba(8, 15, 26, 0.86));
      border: 1px solid color-mix(in srgb, var(--p-accent, #38bdf8) 42%, rgba(255, 255, 255, 0.14));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18);
    }
    .lp-choice-title {
      font-size: 13.5px;
      font-weight: 300;
      line-height: 1.25;
      color: #f8fafc;
    }
    .lp-choice-desc {
      font-size: 11.5px;
      font-weight: 300;
      line-height: 1.42;
      color: rgba(203, 219, 236, 0.85);
    }
    .lp-choice-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-top: auto;
      padding-top: 3px;
    }
    .lp-choice-tags span {
      font-size: 10.2px;
      font-weight: 300;
      padding: 2px 8px;
      border-radius: var(--r-ctl, 3px);
      background: rgba(255, 255, 255, 0.06);
      color: rgba(224, 242, 254, 0.90);
      border: 1px solid rgba(255, 255, 255, 0.10);
    }
    .lp-choice:hover .lp-choice-tags span,
    .lp-choice.selected .lp-choice-tags span {
      background: color-mix(in srgb, var(--p-accent, #38bdf8) 18%, rgba(10, 17, 27, 0.6));
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 50%, transparent);
      color: #ffffff;
    }
    @media (max-width: 620px) {
      .lp-welcome-grid { grid-template-columns: 1fr; gap: 8px; }
      .lp-choice { padding: 11px 12px; }
      html body #load .load-stage-head { top: 8.5%; }
      html body #load .load-stages { display: none; }
    }

    /* ===== Sélecteur de version dans #top-tools ===== */
    .profile-wrap { position: relative; display: inline-flex; }
    #btn-profile {
      border-color: rgba(125, 211, 252, 0.42);
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.22), rgba(12, 24, 40, 0.86));
      font-weight: 300;
    }
    #profile-menu {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      z-index: 45;
      width: 304px;
      padding: 8px;
      border-radius: var(--r-panel, 6px);
      background: var(--glass-bg-strong, rgba(10, 17, 27, 0.92));
      backdrop-filter: blur(20px) saturate(150%);
      -webkit-backdrop-filter: blur(20px) saturate(150%);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #profile-menu[hidden] { display: none; }
    .pm-item {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      width: 100%;
      padding: 8px 10px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid transparent;
      background: transparent;
      color: #eef5fc;
      text-align: left;
      cursor: pointer;
      font: inherit;
      font-weight: 300;
      transition: background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
    }
    .pm-item:hover {
      background: rgba(56, 189, 248, 0.14);
      border-color: rgba(125, 211, 252, 0.35);
    }
    .pm-item.active {
      background: rgba(56, 189, 248, 0.20);
      border-color: rgba(125, 211, 252, 0.55);
      box-shadow: inset 0 -2px 0 #38bdf8;
    }
    .pm-item b { display: block; font-size: 12px; font-weight: 300; color: #f8fafc; }
    .pm-item small { display: block; font-size: 10.8px; font-weight: 300; line-height: 1.35; color: rgba(203, 219, 236, 0.80); margin-top: 2px; }

    /* ===== Adaptation de l'interface selon la version active ===== */
    body[data-profile="visite"] #sonar-box,
    body[data-profile="visite"] #btn-cut,
    body[data-profile="visite"] #ui-a-cut,
    body[data-profile="visite"] #btn-ps,
    body[data-profile="visite"] #ps-console,
    body[data-profile="visite"] details[data-sec="donnees"],
    body[data-profile="fun"] #sonar-box,
    body[data-profile="fun"] #btn-cut,
    body[data-profile="fun"] #ui-a-cut,
    body[data-profile="fun"] #btn-ps,
    body[data-profile="fun"] #ps-console,
    body[data-profile="fun"] details[data-sec="donnees"] {
      display: none !important;
    }
    body[data-profile="metiers"] #btn-ps,
    body[data-profile="metiers"] #ps-console {
      display: none !important;
    }
    body[data-profile="metiers"] #btn-cut {
      border-color: rgba(52, 211, 153, 0.62);
      background: linear-gradient(135deg, rgba(52, 211, 153, 0.24), rgba(6, 78, 59, 0.22));
      color: #d1fae5;
    }
    body[data-profile="metiers"] #sonar-box {
      border-color: rgba(52, 211, 153, 0.42);
    }

    /* ===== Portail « Version Fun & Jeux 3D » (#project-card) ===== */
    #hub-backdrop {
      position: fixed;
      inset: 0;
      z-index: 118;
      background: rgba(4, 9, 17, 0.62);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }
    #hub-backdrop[hidden] { display: none; }
    #project-card {
      position: fixed;
      top: 68px;
      right: 20px;
      z-index: 38;
      width: min(404px, calc(100vw - 28px));
      max-height: calc(100vh - 130px);
      overflow-y: auto;
      padding: 16px 18px;
      border-radius: var(--r-panel, 6px);
      font-weight: 300;
      background:
        radial-gradient(110% 70% at 10% 0%, rgba(192, 132, 252, 0.16), transparent 60%),
        var(--glass-bg-strong, rgba(10, 17, 27, 0.92));
      backdrop-filter: blur(22px) saturate(155%);
      -webkit-backdrop-filter: blur(22px) saturate(155%);
      border: 1px solid rgba(192, 132, 252, 0.42);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 24px 56px rgba(0, 0, 0, 0.62);
      color: #eef5fc;
    }
    body.intro #project-card {
      top: 50%;
      left: 50%;
      right: auto;
      transform: translate(-50%, -50%);
      width: min(580px, calc(100vw - 24px));
      max-height: min(86vh, 660px);
      z-index: 120;
    }
    body:not(.intro) #project-card .hub-intro-only { display: none; }
    #project-card[hidden] { display: none; }
    .proj-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
    .proj-head-l { display: flex; align-items: center; gap: 9px; }
    .proj-head-ico {
      width: 28px;
      height: 28px;
      border-radius: var(--r-ctl, 3px);
      display: grid;
      place-items: center;
      color: #e9d5ff;
      background: rgba(192, 132, 252, 0.24);
      border: 1px solid rgba(192, 132, 252, 0.55);
    }
    .proj-head h2 { font-size: 15px; font-weight: 300; color: #f8fafc; margin: 0; }
    .proj-close {
      width: 28px;
      height: 28px;
      border-radius: var(--r-ctl-sm, 2px);
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.06);
      color: #e2e8f0;
      cursor: pointer;
      display: grid;
      place-items: center;
    }
    .proj-close:hover {
      background: rgba(251, 113, 133, 0.24);
      border-color: rgba(251, 113, 133, 0.6);
      color: #ffffff;
    }
    .proj-lead { font-size: 11.8px; font-weight: 300; line-height: 1.45; color: rgba(203, 219, 236, 0.86); margin: 0 0 12px; }
    .proj-sec { margin-bottom: 12px; }
    .proj-sec h3 {
      font-size: 11px;
      font-weight: 300;
      letter-spacing: 0.02em;
      text-transform: none;
      color: rgba(203, 219, 236, 0.82);
      margin: 0 0 6px;
    }
    .hub-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 7px; }
    .hub-card-link {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 9px 11px;
      border-radius: var(--r-ctl, 3px);
      text-decoration: none;
      text-align: left;
      cursor: pointer;
      color: #f8fafc;
      font: inherit;
      font-weight: 300;
      background:
        radial-gradient(120% 100% at 0% 0%, color-mix(in srgb, var(--hc, #38bdf8) 18%, transparent) 0%, transparent 65%),
        rgba(8, 15, 26, 0.78);
      border: 1px solid color-mix(in srgb, var(--hc, #38bdf8) 32%, rgba(255, 255, 255, 0.10));
      transition: border-color 0.18s ease, background 0.18s ease;
    }
    .hub-card-link:hover {
      background:
        radial-gradient(130% 120% at 15% 0%, color-mix(in srgb, var(--hc, #38bdf8) 32%, transparent) 0%, transparent 70%),
        rgba(14, 24, 42, 0.94);
      border-color: color-mix(in srgb, var(--hc, #38bdf8) 80%, #ffffff);
    }
    .hub-card-link b { font-size: 12.2px; font-weight: 300; color: #ffffff; }
    .hub-card-link small { font-size: 10.6px; font-weight: 300; line-height: 1.32; color: rgba(203, 219, 236, 0.80); }
    .proj-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, 0.09); }
    .hub-enter-btn {
      flex: 1;
      padding: 9px 14px;
      border-radius: var(--r-ctl, 3px);
      font: inherit;
      font-weight: 300;
      font-size: 12.2px;
      cursor: pointer;
      color: #ffffff;
      background: linear-gradient(135deg, #c084fc 0%, #6366f1 55%, #3b0764 100%);
      border: 1px solid rgba(233, 213, 255, 0.65);
    }
    .hub-enter-btn:hover {
      border-color: #ffffff;
      box-shadow: 0 8px 22px -4px rgba(192, 132, 252, 0.55);
    }
    @media (max-width: 640px) {
      #project-card,
      body.intro #project-card {
        top: auto;
        left: 10px;
        right: 10px;
        bottom: 10px;
        transform: none;
        width: auto;
        max-height: 76vh;
        border-radius: var(--r-panel, 6px);
      }
      .hub-grid { grid-template-columns: 1fr; }
    }
  `;
  document.head.appendChild(st);
}

let _hubHooks = { onEnterLake: null, onStartTour: null };

export function ensureGamesHubCard() {
  injectProfileStyles();
  let backdrop = document.getElementById('hub-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'hub-backdrop';
    backdrop.hidden = true;
    document.body.appendChild(backdrop);
  }
  let projCard = document.getElementById('project-card');
  if (!projCard) {
    const pFun = getProfileById('fun');
    projCard = document.createElement('aside');
    projCard.id = 'project-card';
    projCard.hidden = true;
    projCard.setAttribute('aria-label', 'Version Fun & Jeux 3D');
    projCard.innerHTML = `
      <div class="proj-head">
        <div class="proj-head-l">
          <span class="proj-head-ico" aria-hidden="true">${pFun.icon}</span>
          <h2>Version Fun &amp; Jeux 3D</h2>
        </div>
        <button type="button" class="proj-close" id="proj-close" aria-label="Fermer">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <p class="proj-lead">
        Lancez immédiatement un jeu complet à Sanguinet ou ouvrez la carte 3D en mode Arcade (chasse aux cités englouties et canyon asséché).
      </p>
      <div class="proj-sec">
        <h3>Jeux &amp; Conduite 3D</h3>
        <div class="hub-grid">
          <a class="hub-card-link" style="--hc:#c084fc" href="./jeu.html">
            <b>Sanguinet · Exploration &amp; Course</b>
            <small>Circuits Mairie &amp; Grand Tour, missions, trafic et audio</small>
          </a>
          <a class="hub-card-link" style="--hc:#fbbf24" href="./conduire.html">
            <b>Mod Conduite · Carte du Lac</b>
            <small>Conduite libre sur tout le relief bathymétrique 3D</small>
          </a>
          <a class="hub-card-link" style="--hc:#f59e0b" href="./balade.html">
            <b>Route des Lacs · Parallaxe</b>
            <small>Balade sans fin entre pins maritimes et rives</small>
          </a>
        </div>
      </div>
      <div class="proj-sec">
        <h3>Aventures immersives</h3>
        <div class="hub-grid">
          <a class="hub-card-link" style="--hc:#38bdf8" href="./musee.html">
            <b>Villages engloutis · 4 000 ans</b>
            <small>Récit animé du Bronze à Sanguinet 2026 et collection CRESS</small>
          </a>
          <button type="button" class="hub-card-link" id="hub-start-tour" style="--hc:#38bdf8">
            <b>Visite guidée · 7 chapitres</b>
            <small>Survol commenté de la fosse 21 m au Musée du Lac</small>
          </button>
          <a class="hub-card-link" style="--hc:#34d399" href="./guide.html">
            <b>Station de terrain · La Gourgue</b>
            <small>Descente interactive du méandre immergé</small>
          </a>
        </div>
      </div>
      <div class="proj-actions hub-intro-only">
        <button type="button" class="hub-enter-btn" id="hub-enter-lake">Jouer sur la carte 3D (Chasse aux cités &amp; Canyon)</button>
      </div>
    `;
    document.body.appendChild(projCard);

    const closeHub = () => {
      projCard.hidden = true;
      backdrop.hidden = true;
    };
    projCard.querySelector('#proj-close')?.addEventListener('click', closeHub);
    backdrop.addEventListener('click', closeHub);
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !projCard.hidden && document.body.classList.contains('intro')) closeHub();
    });
    projCard.querySelector('#hub-enter-lake')?.addEventListener('click', () => {
      closeHub();
      _hubHooks.onEnterLake?.();
    });
    projCard.querySelector('#hub-start-tour')?.addEventListener('click', () => {
      closeHub();
      if (document.body.classList.contains('intro')) _hubHooks.onStartTour?.();
      else document.getElementById('btn-tour')?.click();
    });
  }
  return { projCard, backdrop };
}

export function openGamesHubModal(hooks = {}) {
  if (hooks.onEnterLake) _hubHooks.onEnterLake = hooks.onEnterLake;
  if (hooks.onStartTour) _hubHooks.onStartTour = hooks.onStartTour;
  const { projCard, backdrop } = ensureGamesHubCard();
  backdrop.hidden = !document.body.classList.contains('intro');
  projCard.hidden = false;
  return projCard;
}

export function createProfileController({
  $,
  setWaterStyle,
  syncBldg,
  syncSceneryVisibility,
  syncArcheoVisibility,
  updateViewShiftWant,
  requestDataPart,
  onProfileChange,
  showToast,
}) {
  injectProfileStyles();

  let currentId = 'visite';
  const { projCard, backdrop } = ensureGamesHubCard();

  const EDITION_PAGES = {
    visite: './visite.html',
    metiers: './metiers.html',
    studio: './studio.html',
    fun: './arcade.html',
  };
  const btnProfile = $('btn-profile');
  const btnProfileLabel = $('btn-profile-label');
  const menu = $('profile-menu');
  const menuItems = [];
  if (menu) {
    menu.textContent = '';
    const portalLink = document.createElement('a');
    portalLink.className = 'pm-item';
    portalLink.href = './index.html';
    portalLink.style.borderBottom = '1px solid rgba(255,255,255,0.08)';
    portalLink.style.marginBottom = '3px';
    portalLink.innerHTML = `<span style="line-height:1.2;color:#94a3b8"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg></span><span><b>Portail d’accueil V2</b><small>Revenir au choix des 4 versions</small></span>`;
    menu.appendChild(portalLink);

    for (const p of LAKE_PROFILES) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'pm-item';
      item.dataset.profile = p.id;
      item.innerHTML = `<span style="line-height:1.2;color:${p.accent}">${p.icon}</span><span><b>${p.title}</b><small>${p.desc}</small></span>`;
      item.addEventListener('click', () => {
        menu.hidden = true;
        if ((document.body.dataset.fixedEdition || p.id === 'fun') && p.id !== currentId && EDITION_PAGES[p.id]) {
          window.location.href = EDITION_PAGES[p.id];
          return;
        }
        apply(p.id, { notify: true, openProjectCard: false });
      });
      menu.appendChild(item);
      menuItems.push(item);
    }
  }
  if (btnProfile && menu) {
    btnProfile.addEventListener('click', e => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
    });
    window.addEventListener('click', () => { if (!menu.hidden) menu.hidden = true; });
  }

  const setCheck = (id, val) => {
    const el = $(id);
    if (el) el.checked = Boolean(val);
  };
  const setSecOpen = (secName, open) => {
    const el = document.querySelector(`details.sec[data-sec="${secName}"]`);
    if (el) el.open = Boolean(open);
  };

  const apply = (id, { notify = false, openProjectCard = false } = {}) => {
    const p = getProfileById(id);
    currentId = p.id;
    document.body.dataset.profile = p.id;
    if (btnProfileLabel) btnProfileLabel.textContent = p.short;
    if (btnProfile) btnProfile.style.borderColor = `color-mix(in srgb, ${p.accent} 52%, rgba(255,255,255,0.14))`;
    for (const it of menuItems) it.classList.toggle('active', it.dataset.profile === p.id);

    const uiEl = $('ui');
    const toggleBtn = $('toggle-ui');
    const setUiCollapsed = col => {
      if (!uiEl) return;
      uiEl.classList.toggle('collapsed', col);
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', String(!col));
        toggleBtn.textContent = col ? '⚙ Réglages' : '✕';
      }
      updateViewShiftWant?.();
    };

    setUiCollapsed(true);

    if (p.id === 'visite') {
      setWaterStyle?.('natural', true);
      setCheck('iso', false);
      setCheck('bldg', true);
      setCheck('decor', true);
      setCheck('roads', true);
      setCheck('archeo', true);
      setCheck('adminborders', false);
      setCheck('showpoi', true);
      requestDataPart?.('decor', true);
      if (projCard) projCard.hidden = true;
      if (backdrop) backdrop.hidden = true;
    } else if (p.id === 'metiers') {
      setWaterStyle?.('hybrid', true);
      setCheck('iso', true);
      setCheck('bldg', true);
      setCheck('decor', true);
      setCheck('roads', true);
      setCheck('archeo', true);
      setCheck('adminborders', true);
      setCheck('showpoi', true);
      setSecOpen('couches', true);
      setSecOpen('donnees', false);
      requestDataPart?.('decor', true);
      requestDataPart?.('detail', true);
      if (projCard) projCard.hidden = true;
      if (backdrop) backdrop.hidden = true;
    } else if (p.id === 'studio') {
      setWaterStyle?.('hybrid', true);
      setCheck('iso', true);
      setCheck('bldg', true);
      setCheck('decor', true);
      setCheck('roads', true);
      setCheck('archeo', true);
      setCheck('adminborders', true);
      setCheck('showpoi', true);
      setSecOpen('couches', true);
      setSecOpen('donnees', true);
      requestDataPart?.('decor', true);
      requestDataPart?.('detail', true);
      if (projCard) projCard.hidden = true;
      if (backdrop) backdrop.hidden = true;
    } else if (p.id === 'fun') {
      setWaterStyle?.('natural', true);
      setCheck('iso', false);
      setCheck('bldg', true);
      setCheck('decor', true);
      setCheck('roads', true);
      setCheck('archeo', true);
      setCheck('adminborders', false);
      setCheck('showpoi', true);
      requestDataPart?.('decor', true);
      const showIntroPortal = Boolean(openProjectCard && document.body.classList.contains('intro'));
      if (projCard) projCard.hidden = !showIntroPortal;
      if (backdrop) backdrop.hidden = !showIntroPortal;
    }

    syncBldg?.();
    syncArcheoVisibility?.();
    syncSceneryVisibility?.(false);
    onProfileChange?.(p.id, { notify, openProjectCard });

    if (notify) {
      showToast?.(`${p.title} activée`);
    }
    return p;
  };

  return {
    apply,
    getCurrent: () => currentId,
    openProjectCard: () => { if (projCard) projCard.hidden = false; },
  };
}
