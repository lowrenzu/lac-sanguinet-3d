// Sélecteur universel entre le Portail V2 et les 4 Versions dédiées
export const EDITION_LINKS = [
  {
    id: 'portail',
    short: 'Portail',
    title: 'Portail d’accueil Sanguinet 3D',
    href: './index.html',
    accent: '#94a3b8',
    // flèche retour (l'icône grille est réservée au bouton « Pages » commun)
    icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>`,
  },
  {
    id: 'visite',
    short: 'Visite Sanguinet',
    title: 'Visite réaliste de Sanguinet',
    href: './visite.html',
    accent: '#38bdf8',
    icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  },
  {
    id: 'metiers',
    short: 'Acteurs & Métiers',
    title: 'Acteurs, Domaines & Précision',
    href: './metiers.html',
    accent: '#34d399',
    icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5Z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/></svg>`,
  },
  {
    id: 'studio',
    short: 'Atelier & Données',
    title: 'Atelier, Code & Données libres',
    href: './studio.html',
    accent: '#f59e0b',
    icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>`,
  },
  {
    id: 'fun',
    short: 'Fun & Jeux',
    title: 'Version Fun & Jeux 3D',
    href: './arcade.html',
    accent: '#c084fc',
    icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4"/><circle cx="15.5" cy="11" r="1"/><circle cx="17.5" cy="13" r="1"/></svg>`,
  },
];

function injectSwitcherCss() {
  if (document.getElementById('version-switcher-css')) return;
  const st = document.createElement('style');
  st.id = 'version-switcher-css';
  st.textContent = `
    .vs-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .vs-pill {
      height: 30px;
      padding: 0 11px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.13);
      background: var(--glass-bg, rgba(10, 17, 27, 0.70));
      color: rgba(224, 242, 254, 0.88);
      text-decoration: none;
      font: inherit;
      font-weight: 300;
      font-size: 11.5px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: border-color 0.16s ease, background 0.16s ease, color 0.16s ease;
    }
    .vs-pill:hover {
      border-color: color-mix(in srgb, var(--vs-c, #38bdf8) 72%, #ffffff);
      background: color-mix(in srgb, var(--vs-c, #38bdf8) 18%, rgba(10, 17, 27, 0.84));
      color: #ffffff;
    }
    .vs-pill.active {
      border-color: color-mix(in srgb, var(--vs-c, #38bdf8) 82%, #ffffff);
      background: color-mix(in srgb, var(--vs-c, #38bdf8) 22%, rgba(10, 17, 27, 0.88));
      box-shadow: inset 0 -2px 0 var(--vs-c, #38bdf8);
      color: #ffffff;
    }
  `;
  document.head.appendChild(st);
}

export function mountVersionBar({ activeId = 'portail', mountTarget } = {}) {
  injectSwitcherCss();
  if (!mountTarget) return null;
  const nav = document.createElement('nav');
  nav.className = 'vs-bar';
  nav.setAttribute('aria-label', 'Changer de version Sanguinet 3D');
  for (const item of EDITION_LINKS) {
    const a = document.createElement('a');
    a.className = `vs-pill${item.id === activeId ? ' active' : ''}`;
    a.href = item.href;
    a.style.setProperty('--vs-c', item.accent);
    a.title = item.title;
    if (item.id === activeId) a.setAttribute('aria-current', 'page');
    a.innerHTML = `<span style="display:inline-flex;color:${item.accent}">${item.icon}</span><span>${item.short}</span>`;
    nav.appendChild(a);
  }
  mountTarget.replaceChildren(nav);
  return nav;
}
