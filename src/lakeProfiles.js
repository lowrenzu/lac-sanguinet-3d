// Profils d'utilisation de la carte 3D du lac (écran d'accueil + sélecteur rapide dans le HUD).
// Tous les profils sont centrés sur le(s) lac(s) — sans villes ni habitations par défaut.

export const LAKE_PROFILES = [
  {
    id: 'touriste',
    icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
    short: 'Découverte',
    title: 'Découvrir Sanguinet · Tourisme',
    desc: 'Plages, ports, visite guidée, sites archéologiques engloutis et panoramas sur le lac.',
    tags: ['Visite guidée', 'Plages & Ports', 'Archéo 3D'],
    accent: '#38bdf8',
  },
  {
    id: 'habitants',
    icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><path d="M12 7.5V21"/><path d="M5 13H2a10 10 0 0 0 20 0h-3"/></svg>`,
    short: 'Habitants',
    title: 'Habitants, Commerces & Administratif',
    desc: 'Niveau NGF en direct, accès ports et cales, pistes cyclables et limites 40/33.',
    tags: ['Niveau NGF', 'Ports & Accès', 'Limites 40/33'],
    accent: '#34d399',
  },
  {
    id: 'specialistes',
    icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
    short: 'Spécialistes',
    title: 'Spécialistes · Pêcheurs / AAPPMA & CRESS',
    desc: '2 espaces experts : Pêcheurs (AAPPMA, La Boutique, herbiers, roselières, vent 3D & météo live) et CRESS / Musée du Lac.',
    tags: ['Pêche & AAPPMA', 'CRESS & Musée', 'Météo & Bathy 5 m'],
    accent: '#fbbf24',
  },
  {
    id: 'projet',
    icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4"/><circle cx="15.5" cy="11" r="1"/><circle cx="17.5" cy="13" r="1"/></svg>`,
    short: 'Jeux & Tests',
    title: 'Jeux / Animations / Tests',
    desc: 'Conduite libre à Sanguinet, balade parallaxe, histoire 3D engloutie, visite guidée et labos de test.',
    tags: ['Jeux 3D', 'Animations', 'Tests & Labos'],
    accent: '#c084fc',
  },
];

export const getProfileById = id => {
  const norm = id === 'jeux' ? 'projet' : id;
  return LAKE_PROFILES.find(p => p.id === norm) || LAKE_PROFILES[0];
};

export function injectProfileStyles() {
  if (document.getElementById('lake-profiles-css')) return;
  const st = document.createElement('style');
  st.id = 'lake-profiles-css';
  st.textContent = `
    /* ===== 4 cartes de choix sur l'écran d'accueil (#load) ===== */
    html body #load #load-box {
      width: min(760px, calc(100vw - 24px)) !important;
      max-height: min(78vh, 660px);
      padding: 18px 20px !important;
    }
    .lp-welcome-kicker {
      font-size: 11px; font-weight: 300; letter-spacing: 0.14em; text-transform: uppercase;
      color: #7dd3fc; margin-bottom: 10px; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .lp-welcome-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;
      margin-bottom: 14px;
    }
    .lp-choice {
      position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 6px;
      padding: 12px 14px; border-radius: 13px; text-align: left; cursor: pointer;
      background:
        radial-gradient(125% 95% at 0% 0%, color-mix(in srgb, var(--p-accent, #38bdf8) 18%, transparent) 0%, transparent 64%),
        linear-gradient(160deg, rgba(20, 35, 56, 0.86) 0%, rgba(9, 17, 29, 0.94) 100%);
      border: 1px solid color-mix(in srgb, var(--p-accent, #38bdf8) 26%, rgba(255, 255, 255, 0.11));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 8px 22px rgba(0, 0, 0, 0.34);
      color: #eef5fc; font: inherit;
      transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.22s ease, background 0.22s ease, box-shadow 0.22s ease;
    }
    .lp-choice::after {
      content: ""; position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(112deg, transparent 24%, color-mix(in srgb, var(--p-accent, #38bdf8) 22%, rgba(255, 255, 255, 0.20)) 48%, transparent 72%);
      transform: translateX(-125%);
      transition: transform 0.58s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .lp-choice:hover::after {
      transform: translateX(125%);
    }
    .lp-choice:hover {
      transform: translateY(-2px);
      background:
        radial-gradient(135% 110% at 10% 0%, color-mix(in srgb, var(--p-accent, #38bdf8) 32%, transparent) 0%, transparent 68%),
        linear-gradient(155deg, rgba(26, 47, 74, 0.94) 0%, rgba(10, 20, 35, 0.96) 100%);
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 78%, #ffffff);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.26),
        0 14px 32px -6px rgba(0, 0, 0, 0.55),
        0 0 24px -4px color-mix(in srgb, var(--p-accent, #38bdf8) 42%, transparent);
    }
    .lp-choice:active {
      transform: translateY(0) scale(0.99);
    }
    .lp-choice.selected {
      background:
        radial-gradient(135% 105% at 8% 0%, color-mix(in srgb, var(--p-accent, #38bdf8) 28%, transparent) 0%, transparent 68%),
        linear-gradient(158deg, rgba(24, 44, 70, 0.94) 0%, rgba(10, 19, 34, 0.96) 100%);
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 84%, #ffffff);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.22),
        inset 0 -2px 0 var(--p-accent, #38bdf8),
        0 0 0 1px color-mix(in srgb, var(--p-accent, #38bdf8) 55%, transparent),
        0 12px 28px rgba(0, 0, 0, 0.45);
    }
    .lp-choice-head {
      display: flex; align-items: center; gap: 8px;
    }
    .lp-choice-ico {
      width: 28px; height: 28px; border-radius: 8px; flex-shrink: 0;
      display: grid; place-items: center; font-size: 15px;
      color: color-mix(in srgb, var(--p-accent, #38bdf8) 74%, #ffffff);
      background: linear-gradient(145deg, color-mix(in srgb, var(--p-accent, #38bdf8) 30%, rgba(255, 255, 255, 0.12)), color-mix(in srgb, var(--p-accent, #38bdf8) 10%, rgba(8, 15, 26, 0.88)));
      border: 1px solid color-mix(in srgb, var(--p-accent, #38bdf8) 44%, rgba(255, 255, 255, 0.14));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
      transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease, border-color 0.22s ease;
    }
    .lp-choice:hover .lp-choice-ico,
    .lp-choice.selected .lp-choice-ico {
      transform: scale(1.06);
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 78%, #ffffff);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.34), 0 0 14px color-mix(in srgb, var(--p-accent, #38bdf8) 44%, transparent);
    }
    .lp-choice-title {
      font-size: 13px; font-weight: 300; line-height: 1.22; color: #f8fafc;
    }
    .lp-choice-desc {
      font-size: 11.3px; line-height: 1.4; color: rgba(203, 219, 236, 0.84);
    }
    .lp-choice-tags {
      display: flex; flex-wrap: wrap; gap: 4px; margin-top: auto; padding-top: 3px;
    }
    .lp-choice-tags span {
      font-size: 10px; font-weight: 300; padding: 2px 8px; border-radius: 999px;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.09), rgba(255, 255, 255, 0.03));
      color: rgba(224, 242, 254, 0.90);
      border: 1px solid rgba(255, 255, 255, 0.10);
      transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
    }
    .lp-choice:hover .lp-choice-tags span,
    .lp-choice.selected .lp-choice-tags span {
      background: linear-gradient(180deg, color-mix(in srgb, var(--p-accent, #38bdf8) 22%, rgba(255, 255, 255, 0.08)), color-mix(in srgb, var(--p-accent, #38bdf8) 8%, rgba(10, 17, 27, 0.55)));
      border-color: color-mix(in srgb, var(--p-accent, #38bdf8) 52%, transparent);
      color: #ffffff;
    }
    @media (max-width: 620px) {
      .lp-welcome-grid { grid-template-columns: 1fr; gap: 8px; }
      .lp-choice { padding: 10px 12px; }
      html body #load .load-stage-head { top: 8.5%; }
      html body #load .load-stages { display: none; }
    }

    /* ===== Sélecteur de profil dans #top-tools ===== */
    .profile-wrap { position: relative; display: inline-flex; }
    #btn-profile {
      border-color: rgba(125, 211, 252, 0.42);
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.22), rgba(12, 24, 40, 0.86));
    }
    #profile-menu {
      position: absolute; top: calc(100% + 8px); right: 0; z-index: 45;
      width: 288px; padding: 8px; border-radius: 14px;
      background: var(--glass-bg-strong, rgba(10, 17, 27, 0.92));
      backdrop-filter: blur(20px) saturate(150%);
      -webkit-backdrop-filter: blur(20px) saturate(150%);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.55);
      display: flex; flex-direction: column; gap: 4px;
    }
    #profile-menu[hidden] { display: none; }
    .pm-item {
      display: flex; align-items: flex-start; gap: 9px; width: 100%;
      padding: 8px 10px; border-radius: 10px; border: 1px solid transparent;
      background: transparent; color: #eef5fc; text-align: left; cursor: pointer; font: inherit;
      transition: background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
    }
    .pm-item:hover {
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.16), rgba(255, 255, 255, 0.05));
      border-color: rgba(125, 211, 252, 0.35);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
    }
    .pm-item.active {
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.24), rgba(14, 165, 233, 0.08));
      border-color: rgba(125, 211, 252, 0.55);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 -2px 0 #38bdf8;
    }
    .pm-item b { display: block; font-size: 12px; font-weight: 300; color: #f8fafc; }
    .pm-item small { display: block; font-size: 10.6px; line-height: 1.32; color: rgba(203, 219, 236, 0.78); margin-top: 1px; }

    /* ===== Adaptation de l'interface par profil ===== */
    body[data-profile="touriste"] #sonar-box,
    body[data-profile="touriste"] #btn-cut,
    body[data-profile="touriste"] details[data-sec="donnees"] {
      display: none !important;
    }
    body[data-profile="habitants"] #sonar-box {
      display: none !important;
    }
    body[data-profile="specialistes"] #btn-cut {
      border-color: rgba(251, 191, 36, 0.65);
      background: linear-gradient(135deg, rgba(251, 191, 36, 0.28), rgba(180, 83, 9, 0.18));
      color: #fef3c7;
    }

    /* ===== Hub « Jeux / Animations / Tests » (#project-card) ===== */
    #hub-backdrop {
      position: fixed; inset: 0; z-index: 118;
      background: rgba(4, 9, 17, 0.62);
      backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
    }
    #hub-backdrop[hidden] { display: none; }
    #project-card {
      position: fixed; top: 68px; right: 20px; z-index: 38;
      width: min(404px, calc(100vw - 28px)); max-height: calc(100vh - 130px); overflow-y: auto;
      padding: 16px 18px; border-radius: 8px;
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
      top: 50%; left: 50%; right: auto; transform: translate(-50%, -50%);
      width: min(580px, calc(100vw - 24px)); max-height: min(86vh, 660px); z-index: 120;
    }
    body:not(.intro) #project-card .hub-intro-only { display: none; }
    #project-card[hidden] { display: none; }
    .proj-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
    .proj-head-l { display: flex; align-items: center; gap: 9px; }
    .proj-head-ico {
      width: 28px; height: 28px; border-radius: 6px; display: grid; place-items: center;
      color: #e9d5ff;
      background: linear-gradient(145deg, rgba(192, 132, 252, 0.34), rgba(109, 40, 217, 0.22));
      border: 1px solid rgba(192, 132, 252, 0.55);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24);
    }
    .proj-head h2 { font-size: 15px; font-weight: 300; color: #f8fafc; margin: 0; }
    .proj-close {
      width: 28px; height: 28px; border-radius: 4px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.10), rgba(255, 255, 255, 0.03));
      color: #e2e8f0; cursor: pointer; font-size: 12px; display: grid; place-items: center;
      transition: background 0.18s ease, border-color 0.18s ease;
    }
    .proj-close:hover {
      background: linear-gradient(180deg, rgba(251, 113, 133, 0.26), rgba(251, 113, 133, 0.10));
      border-color: rgba(251, 113, 133, 0.6); color: #ffffff;
    }
    .proj-lead { font-size: 11.8px; line-height: 1.45; color: rgba(203, 219, 236, 0.86); margin: 0 0 12px; }
    .proj-sec { margin-bottom: 12px; }
    .proj-sec h3 {
      font-size: 10.5px; font-weight: 300; letter-spacing: 0.10em; text-transform: uppercase;
      color: rgba(203, 219, 236, 0.78); margin: 0 0 6px;
    }
    .hub-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 7px; }
    .hub-card-link {
      position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 3px;
      padding: 9px 11px; border-radius: 5px; text-decoration: none; text-align: left; cursor: pointer;
      color: #f8fafc; font: inherit;
      background:
        radial-gradient(120% 100% at 0% 0%, color-mix(in srgb, var(--hc, #38bdf8) 18%, transparent) 0%, transparent 65%),
        linear-gradient(160deg, rgba(255, 255, 255, 0.08) 0%, rgba(8, 15, 26, 0.78) 100%);
      border: 1px solid color-mix(in srgb, var(--hc, #38bdf8) 32%, rgba(255, 255, 255, 0.10));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 4px 14px rgba(0, 0, 0, 0.28);
      transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
    }
    .hub-card-link::after {
      content: ""; position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(112deg, transparent 26%, color-mix(in srgb, var(--hc, #38bdf8) 24%, rgba(255, 255, 255, 0.22)) 48%, transparent 70%);
      transform: translateX(-125%); transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .hub-card-link:hover::after { transform: translateX(125%); }
    .hub-card-link:hover {
      transform: translateY(-1px);
      background:
        radial-gradient(130% 120% at 15% 0%, color-mix(in srgb, var(--hc, #38bdf8) 34%, transparent) 0%, transparent 70%),
        linear-gradient(155deg, rgba(28, 46, 70, 0.94) 0%, rgba(10, 19, 34, 0.96) 100%);
      border-color: color-mix(in srgb, var(--hc, #38bdf8) 80%, #ffffff);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26), 0 10px 24px -6px color-mix(in srgb, var(--hc, #38bdf8) 42%, transparent);
    }
    .hub-card-link b { font-size: 12.2px; font-weight: 300; color: #ffffff; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .hub-card-link small { font-size: 10.6px; line-height: 1.32; color: rgba(203, 219, 236, 0.80); }
    .hub-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .hub-chip-link {
      padding: 6px 10px; border-radius: 4px; text-decoration: none; cursor: pointer; font: inherit; font-size: 11.2px;
      color: #e2e8f0;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(8, 15, 26, 0.65));
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
      transition: border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .hub-chip-link:hover {
      border-color: rgba(192, 132, 252, 0.72);
      background: radial-gradient(120% 140% at 50% 0%, rgba(192, 132, 252, 0.28), transparent 72%), linear-gradient(135deg, rgba(255, 255, 255, 0.12), rgba(14, 24, 42, 0.86));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 6px 18px -4px rgba(192, 132, 252, 0.35);
      color: #ffffff;
    }
    .proj-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, 0.09); }
    .hub-enter-btn {
      flex: 1; padding: 9px 14px; border-radius: 4px; font: inherit; font-size: 12.2px; cursor: pointer; color: #ffffff;
      background-image:
        linear-gradient(112deg, transparent 30%, rgba(255, 255, 255, 0.28) 48%, transparent 66%),
        linear-gradient(135deg, #c084fc 0%, #6366f1 50%, #3b0764 100%);
      background-size: 240% 100%, 180% 180%;
      background-position: 130% 0, 0% 50%;
      border: 1px solid rgba(233, 213, 255, 0.65);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.36), 0 8px 22px -4px rgba(192, 132, 252, 0.45);
      transition: background-position 0.4s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease;
    }
    .hub-enter-btn:hover {
      background-position: -30% 0, 100% 50%;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.46), 0 12px 28px -4px rgba(192, 132, 252, 0.62);
    }
    @media (max-width: 640px) {
      #project-card,
      body.intro #project-card {
        top: auto; left: 10px; right: 10px; bottom: 10px; transform: none;
        width: auto; max-height: 76vh; border-radius: 8px;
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
    const p4 = getProfileById('projet');
    projCard = document.createElement('aside');
    projCard.id = 'project-card';
    projCard.hidden = true;
    projCard.setAttribute('aria-label', 'Jeux / Animations / Tests');
    projCard.innerHTML = `
      <div class="proj-head">
        <div class="proj-head-l">
          <span class="proj-head-ico" aria-hidden="true">${p4.icon}</span>
          <h2>Jeux / Animations / Tests</h2>
        </div>
        <button type="button" class="proj-close" id="proj-close" aria-label="Fermer">✕</button>
      </div>
      <p class="proj-lead">
        Accès direct aux expériences 3D interactives, récits animés, scènes spécialisées et variantes d'interface.
      </p>
      <div class="proj-sec">
        <h3>Jeux &amp; Conduite 3D</h3>
        <div class="hub-grid">
          <a class="hub-card-link" style="--hc:#fbbf24" href="./jeu.html">
            <b>Sanguinet · Exploration &amp; Course <span>→</span></b>
            <small>Circuits Mairie &amp; Grand Tour, trafic et audio</small>
          </a>
          <a class="hub-card-link" style="--hc:#fbbf24" href="./conduire.html">
            <b>Mod Conduite · Carte du Lac <span>→</span></b>
            <small>Conduite libre sur le relief bathymétrique complet</small>
          </a>
          <a class="hub-card-link" style="--hc:#f59e0b" href="./balade.html">
            <b>Route des Lacs · Parallaxe <span>→</span></b>
            <small>Balade sans fin entre pins maritimes et rives</small>
          </a>
        </div>
      </div>
      <div class="proj-sec">
        <h3>Animations &amp; Récits 3D</h3>
        <div class="hub-grid">
          <a class="hub-card-link" style="--hc:#38bdf8" href="./musee.html">
            <b>Histoire 3D · Villages engloutis <span>→</span></b>
            <small>4 000 ans de montée des eaux jusqu’à Sanguinet 2026</small>
          </a>
          <button type="button" class="hub-card-link" id="hub-start-tour" style="--hc:#38bdf8">
            <b>Visite guidée · 7 chapitres <span>→</span></b>
            <small>Survol animé de la fosse centrale au Musée du Lac</small>
          </button>
          <a class="hub-card-link" style="--hc:#34d399" href="./guide.html">
            <b>Station de Terrain · La Gourgue <span>→</span></b>
            <small>Narration 3D au fil du méandre et de la forêt</small>
          </a>
        </div>
      </div>
      <div class="proj-sec">
        <h3>Tests, Scènes &amp; Interfaces</h3>
        <div class="hub-chips">
          <a class="hub-chip-link" href="./intro_lab.html">Labo Intro GPU</a>
          <a class="hub-chip-link" href="./sanguinet.html">Bourg Sanguinet HD</a>
          <a class="hub-chip-link" href="./ports.html">Ports 3D</a>
          <a class="hub-chip-link" href="./caton.html">Plage de Caton</a>
          <a class="hub-chip-link" href="./gourgue.html">Vallée Gourgue</a>
          <button type="button" class="hub-chip-link" data-hub-ui="a">Test UI · A</button>
          <button type="button" class="hub-chip-link" data-hub-ui="b">Test UI · B</button>
          <button type="button" class="hub-chip-link" data-hub-ui="c">Test UI · C</button>
          <button type="button" class="hub-chip-link" data-hub-ui="off">UI Classique</button>
        </div>
      </div>
      <div class="proj-actions hub-intro-only">
        <button type="button" class="hub-enter-btn" id="hub-enter-lake">Explorer la carte 3D du lac →</button>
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
    projCard.querySelectorAll('[data-hub-ui]').forEach(el => {
      el.addEventListener('click', () => {
        const v = el.dataset.hubUi;
        try {
          if (v === 'off') localStorage.removeItem('lac-ui-test');
          else localStorage.setItem('lac-ui-test', v);
        } catch {}
        const url = new URL(window.location.href);
        url.searchParams.set('ui', v);
        window.location.href = url.toString();
      });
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

  let currentId = 'touriste';
  const { projCard, backdrop } = ensureGamesHubCard();

  // Menu déroulant de changement de profil dans #top-tools
  const btnProfile = $('btn-profile');
  const btnProfileLabel = $('btn-profile-label');
  const menu = $('profile-menu');
  const menuItems = [];
  if (menu) {
    menu.textContent = '';
    for (const p of LAKE_PROFILES) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'pm-item';
      item.dataset.profile = p.id;
      item.innerHTML = `<span style="font-size:15px;line-height:1.2">${p.icon}</span><span><b>${p.title}</b><small>${p.desc}</small></span>`;
      item.addEventListener('click', () => {
        menu.hidden = true;
        apply(p.id, { notify: true, openProjectCard: p.id === 'projet' });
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

    // Tous les profils se concentrent sur le(s) lac(s) : pas de bâtiments urbains par défaut
    // et le panneau technique gauche démarre toujours replié en pastille pour dégager 80%+ du lac !
    setCheck('bldg', false);
    setUiCollapsed(true);

    if (p.id === 'touriste') {
      setWaterStyle?.('hybrid', true);
      setCheck('iso', false);
      setCheck('archeo', true);
      setCheck('decor', true);
      setCheck('roads', false);
      setCheck('adminborders', false);
      setCheck('showpoi', true);
      if (projCard) projCard.hidden = true;
      if (backdrop) backdrop.hidden = true;
    } else if (p.id === 'habitants') {
      setWaterStyle?.('hybrid', true);
      setCheck('iso', true);
      setCheck('archeo', false);
      setCheck('decor', true);
      setCheck('roads', true);
      setCheck('adminborders', true);
      setCheck('showpoi', true);
      setSecOpen('couches', true);
      setSecOpen('donnees', false);
      if (projCard) projCard.hidden = true;
      if (backdrop) backdrop.hidden = true;
    } else if (p.id === 'specialistes') {
      setWaterStyle?.('bathy', true);
      setCheck('iso', true);
      setCheck('archeo', true);
      setCheck('decor', true);
      setCheck('roads', false);
      setCheck('adminborders', true);
      setCheck('showpoi', true);
      setSecOpen('affichage', false);
      setSecOpen('couches', true);
      setSecOpen('donnees', false);
      requestDataPart?.('detail', true);
      if (projCard) projCard.hidden = true;
      if (backdrop) backdrop.hidden = true;
    } else if (p.id === 'projet') {
      setWaterStyle?.('hybrid', true);
      setCheck('iso', true);
      setCheck('archeo', true);
      setCheck('decor', true);
      setCheck('roads', false);
      setCheck('adminborders', true);
      setCheck('showpoi', true);
      setSecOpen('couches', true);
      setSecOpen('donnees', true);
      requestDataPart?.('detail', true);
      if (projCard) projCard.hidden = !openProjectCard;
      if (backdrop) backdrop.hidden = !openProjectCard || !document.body.classList.contains('intro');
    }

    syncBldg?.();
    syncArcheoVisibility?.();
    syncSceneryVisibility?.(false);
    onProfileChange?.(p.id, { notify, openProjectCard });

    if (notify) {
      showToast?.(`Mode ${p.title} activé`);
    }
    return p;
  };

  return {
    apply,
    getCurrent: () => currentId,
    openProjectCard: () => { if (projCard) projCard.hidden = false; },
  };
}
