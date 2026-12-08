// Navigation commune à TOUTES les pages : bouton « Pages » + palette rapide (Ctrl+K, recherche,
// page précédente/suivante), reflet lumineux au curseur (--mx/--my) et transitions douces.
// Autonome : injecte son propre CSS, aucune dépendance (utilisable aussi sur jeu.html).
import { MAQUETTES_ACTIVES } from './maquettesConfig.js';
import { APP_SCOPE, CORE_PAGES } from './appScope.js';

const ALL_SITE_PAGES = [
  { group: 'Espaces', accent: '#7dc4f2', items: [
    ['index.html', 'Portail', 'Accueil et choix de l’espace'],
    ['carte.html', 'Carte du lac', 'Le lac complet en 3D'],
    ['strates.html', 'Strates 3D', 'Explorer & composer par calques HQ'],
    ['bibliotheque.html', 'Bibliothèque 3D', 'Catalogue visuel des assets HQ'],
    ['visite.html', 'Visite réaliste', 'Visite guidée en 7 chapitres'],
    ['metiers.html', 'Acteurs & Métiers', 'Mairie, commerces, relevés'],
    ['studio.html', 'Atelier & Données libres', 'Import GeoJSON/CSV, labos'],
    ['arcade.html', 'Fun & Jeux 3D', 'Tous les jeux et records'],
  ] },
  { group: 'Maquettes', accent: '#5fd3a0', items: [
    ['gourgue.html', 'Vallée de la Gourgue', 'Sites engloutis en coupe'],
    ['caton.html', 'Plage de Caton', 'Maquette 960 × 480 m'],
    ['ports.html', 'Les ports', 'Beaurivage, Pavillon, l’Estey…'],
    ['sanguinet.html', 'Baie de Sanguinet', 'Maquette en coupe'],
    ['apercu_sanguinet.html', 'Aperçu du bourg', 'Bâtiments de Sanguinet'],
  ] },
  { group: 'Jeux', accent: '#b9a2f0', items: [
    ['jeu.html', 'Sanguinet Drive', 'Conduite dans le bourg'],
    ['conduire.html', 'Conduire sur le lac', 'Bateau et véhicules'],
    ['balade.html', 'Route des Lacs', 'Balade en voiture'],
  ] },
  { group: 'Histoire', accent: '#eab66a', items: [
    ['musee.html', 'Musée du lac', '3 800 ans d’histoire en 3D'],
    ['guide.html', 'Station de terrain', 'La vallée avant le lac'],
  ] },
  { group: 'Outils & données', accent: '#8ab4f8', items: [
    ['assets.html', 'Tableau de bord', 'Inventaire des assets'],
    ['donnees.html', 'Données', 'Bathymétrie, ortho, vecteurs'],
    ['intro_lab.html', 'Labo intro', 'Introduction rapide'],
    ['splat_lab.html', 'Labo 3DStreet & Splats', 'Assets Draco et Gaussian Splats'],
  ] },
];

// Maquettes retirées pour l'instant : le groupe disparaît, l'aperçu du bourg rejoint « Outils & données ».
const SITE_PAGES_MAQUETTES = MAQUETTES_ACTIVES ? ALL_SITE_PAGES : ALL_SITE_PAGES
  .filter(g => g.group !== 'Maquettes')
  .map(g => (g.group === 'Outils & données'
    ? { ...g, items: [['apercu_sanguinet.html', 'Aperçu du bourg', 'Bâtiments HD de Sanguinet'], ...g.items] }
    : g));
// Périmètre réduit (src/appScope.js) : seules les pages de l'application restent dans le menu
export const SITE_PAGES = APP_SCOPE.annexPages ? SITE_PAGES_MAQUETTES : SITE_PAGES_MAQUETTES
  .map(g => ({ ...g, items: g.items.filter(([href]) => CORE_PAGES.includes(href)) }))
  .filter(g => g.items.length)
  .map(g => ({ ...g, items: g.items.map(([href, t, d]) => (href === 'visite.html' ? [href, 'Sanguinet 3D', 'Le lac, la végétation et la ville entière'] : [href, t, d])) }));

const FLAT_PAGES = SITE_PAGES.flatMap(g => g.items.map(([href, title, desc]) => ({
  href, title, desc, group: g.group, accent: g.accent,
})));

const normText = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const CSS = `
body.sn-leaving{opacity:0!important;transition:opacity .16s cubic-bezier(.22,1,.36,1)!important}
#site-nav-btn{position:fixed;z-index:70;left:20px;bottom:20px;height:34px;padding:0 12px;display:inline-flex;align-items:center;gap:7px;touch-action:manipulation;
  border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(12,17,25,.72);color:rgba(236,242,249,.88);
  font:300 12px/1 "IBM Plex Sans Variable","IBM Plex Sans",system-ui,sans-serif;letter-spacing:0;cursor:pointer;
  backdrop-filter:saturate(160%) blur(16px);-webkit-backdrop-filter:saturate(160%) blur(16px);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 18px 40px -20px rgba(0,0,0,.8);
  transition:background .24s cubic-bezier(.22,1,.36,1),border-color .24s cubic-bezier(.22,1,.36,1),color .24s,transform .22s cubic-bezier(.22,1,.36,1),box-shadow .24s}
#site-nav-btn:hover{color:#fff;border-color:rgba(125,196,242,.48);background:linear-gradient(180deg,rgba(125,196,242,.16),rgba(125,196,242,.06)),rgba(16,24,36,.84);transform:translateY(-1px);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 10px 24px -12px rgba(125,196,242,.48)}
#site-nav-btn:active{transform:scale(.97)}
#site-nav-btn svg{width:14px;height:14px;flex-shrink:0}
#site-nav-btn .sn-kbd{font-family:"Geist Mono Variable",ui-monospace,monospace;font-size:10px;padding:2px 5px;border-radius:5px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.10);color:rgba(226,233,242,.56);margin-left:2px}
#site-nav{position:fixed;inset:0;z-index:90;display:none;place-items:center;padding:20px;background:rgba(3,6,11,.68);
  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-family:"IBM Plex Sans Variable","IBM Plex Sans",system-ui,sans-serif;font-weight:300}
#site-nav.open{display:grid;animation:sn-bg-in .28s cubic-bezier(.22,1,.36,1)}
@keyframes sn-bg-in{from{opacity:0}to{opacity:1}}
@keyframes sn-box-in{from{opacity:0;transform:translateY(10px) scale(.985);filter:blur(4px)}to{opacity:1;transform:none;filter:none}}
#site-nav .sn-box{position:relative;isolation:isolate;width:min(940px,100%);max-height:calc(100vh - 40px);max-height:calc(100dvh - 40px);display:flex;flex-direction:column;overflow:hidden;padding:22px 24px 20px;border-radius:14px;
  background:radial-gradient(90% 50% at 100% 0%,rgba(125,196,242,.11),transparent 68%),linear-gradient(170deg,rgba(14,20,30,.94),rgba(8,12,19,.95));
  border:1px solid rgba(255,255,255,.10);box-shadow:0 40px 100px -28px rgba(0,0,0,.92),inset 0 1px 0 rgba(255,255,255,.07);
  color:#f5f7fa;animation:sn-box-in .34s cubic-bezier(.22,1,.36,1) both}
#site-nav .sn-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:2px 10px 4px;margin:0 -10px;
  scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.16) transparent}
#site-nav .sn-head,#site-nav .sn-search-row{flex-shrink:0}
#site-nav .sn-box::after{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;
  background:radial-gradient(300px circle at var(--mx,50%) var(--my,0%),rgba(125,196,242,.55),transparent 70%);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;
  opacity:0;transition:opacity .4s cubic-bezier(.22,1,.36,1)}
#site-nav .sn-box:hover::after{opacity:.55}
#site-nav .sn-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}
#site-nav .sn-kicker{display:inline-flex;align-items:center;gap:8px;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:rgba(226,233,242,.56)}
#site-nav .sn-kicker::before{content:"";width:18px;height:1px;background:currentColor;opacity:.55}
#site-nav .sn-title{font-size:21px;font-weight:400;letter-spacing:-.025em;margin-top:3px;
  background:linear-gradient(180deg,#fff 0%,#fff 50%,rgba(214,226,240,.72) 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
#site-nav .sn-head-r{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
#site-nav .sn-quick{height:32px;padding:0 11px;border-radius:8px;border:1px solid rgba(255,255,255,.10);background:rgba(255,255,255,.04);
  color:rgba(236,242,249,.84);text-decoration:none;font:inherit;font-size:12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;
  transition:background .22s cubic-bezier(.22,1,.36,1),border-color .22s,color .22s,transform .2s}
#site-nav .sn-quick:hover{color:#fff;border-color:rgba(125,196,242,.48);background:rgba(125,196,242,.14);transform:translateY(-1px)}
#site-nav .sn-close{width:32px;height:32px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:rgba(236,242,249,.86);cursor:pointer;font-size:15px;display:grid;place-items:center;
  transition:background .22s,border-color .22s,color .22s}
#site-nav .sn-close:hover{background:rgba(248,113,113,.16);border-color:rgba(248,113,113,.45);color:#fff}
#site-nav .sn-search-row{display:flex;align-items:center;gap:10px;margin-bottom:16px;padding:0 12px;height:38px;border-radius:10px;
  background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);transition:border-color .22s,background .22s}
#site-nav .sn-search-row:focus-within{border-color:rgba(125,196,242,.52);background:rgba(125,196,242,.06)}
#site-nav .sn-search-row svg{width:14px;height:14px;color:rgba(226,233,242,.48);flex-shrink:0}
#site-nav #sn-search{flex:1;min-width:0;border:0;background:transparent;color:#f5f7fa;font:inherit;font-size:13px;outline:none}
#site-nav #sn-search::placeholder{color:rgba(226,233,242,.40)}
#site-nav .sn-hint{font-family:"Geist Mono Variable",ui-monospace,monospace;font-size:10.5px;color:rgba(226,233,242,.42);white-space:nowrap}
#site-nav .sn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(256px,1fr));gap:16px 20px}
#site-nav .sn-group[hidden]{display:none}
#site-nav .sn-group h3{display:flex;align-items:center;gap:7px;font-size:10.5px;font-weight:400;letter-spacing:.08em;text-transform:uppercase;color:rgba(226,233,242,.54);margin:0 0 8px;
  padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,.08)}
#site-nav .sn-group h3 i{width:6px;height:6px;border-radius:50%;background:var(--g-acc,#7dc4f2);box-shadow:0 0 8px color-mix(in srgb,var(--g-acc,#7dc4f2) 60%,transparent)}
#site-nav .sn-item{position:relative;display:flex;flex-direction:column;gap:2px;padding:8px 26px 8px 10px;margin:2px -10px;border-radius:8px;border:1px solid transparent;text-decoration:none;color:#f5f7fa;
  transition:background .22s cubic-bezier(.22,1,.36,1),border-color .22s,translate .26s cubic-bezier(.22,1,.36,1),box-shadow .22s}
#site-nav .sn-item[hidden]{display:none}
#site-nav .sn-item::after{content:"→";position:absolute;right:10px;top:50%;translate:0 -50%;font-size:12px;color:rgba(226,233,242,.36);opacity:0;transition:opacity .22s,translate .26s cubic-bezier(.22,1,.36,1),color .22s}
#site-nav .sn-item:hover,#site-nav .sn-item.sn-focus{background:color-mix(in srgb,var(--g-acc,#7dc4f2) 13%,rgba(255,255,255,.03));border-color:color-mix(in srgb,var(--g-acc,#7dc4f2) 42%,rgba(255,255,255,.10));translate:3px 0}
#site-nav .sn-item:hover::after,#site-nav .sn-item.sn-focus::after{opacity:1;translate:3px -50%;color:#fff}
#site-nav .sn-item .t{font-size:13.5px;font-weight:400;letter-spacing:-.01em;display:inline-flex;align-items:center;gap:7px}
#site-nav .sn-item .d{font-size:11.5px;color:rgba(226,233,242,.54)}
#site-nav .sn-item.cur{background:linear-gradient(180deg,color-mix(in srgb,var(--g-acc,#7dc4f2) 22%,rgba(16,24,36,.8)),color-mix(in srgb,var(--g-acc,#7dc4f2) 10%,rgba(11,17,27,.84)));
  border-color:color-mix(in srgb,var(--g-acc,#7dc4f2) 50%,rgba(255,255,255,.12));box-shadow:inset 0 1px 0 rgba(255,255,255,.14)}
#site-nav .sn-item.cur .t::after{content:"actuelle";font-family:"Geist Mono Variable",ui-monospace,monospace;font-size:9.5px;letter-spacing:.04em;text-transform:uppercase;
  padding:1px 6px;border-radius:5px;background:color-mix(in srgb,var(--g-acc,#7dc4f2) 22%,transparent);color:color-mix(in srgb,var(--g-acc,#7dc4f2) 85%,#fff);border:1px solid color-mix(in srgb,var(--g-acc,#7dc4f2) 42%,transparent)}
#site-nav .sn-empty{padding:28px 12px;text-align:center;color:rgba(226,233,242,.52);font-size:13px}
#site-nav-link{display:inline-flex;align-items:center;gap:6px}
#site-nav-link svg{width:13px;height:13px;flex-shrink:0}
/* Socle commun (spécificité nulle) : le bouton Pages et le lien « ← Portail » gardent le même aspect
   sur toutes les pages, même quand la barre hôte ne les stylise pas (ex. splat_lab). */
:where(#site-nav-link,#site-portal-link){height:32px;padding:0 11px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(12,17,25,.62);
  color:rgba(236,242,249,.88);font:300 12px/1 "IBM Plex Sans Variable","IBM Plex Sans",system-ui,sans-serif;letter-spacing:0;text-decoration:none;cursor:pointer;
  white-space:nowrap;flex:0 0 auto;align-self:flex-start;width:auto;display:inline-flex;align-items:center;gap:6px;
  transition:background .22s cubic-bezier(.22,1,.36,1),border-color .22s,color .22s}
:where(#site-nav-link,#site-portal-link):hover{color:#fff;border-color:rgba(125,196,242,.48);background:rgba(125,196,242,.14)}
#site-portal-link.in-dock,#site-nav-btn.in-dock{height:32px;padding:0 10px;font-size:11.5px;background:rgba(255,255,255,.045);border-color:rgba(255,255,255,.12)}
/* En-tête du menu 3D (#pt-dock) : titre + repli sur la 1re ligne, commandes sur la 2e (plus de titre tronqué) */
#pt-dock .ptd-head{flex-wrap:wrap;row-gap:10px}
#pt-dock .ptd-head .uah-brand{flex:1 1 calc(100% - 52px)!important;order:0}
#pt-dock .ptd-head .ptd-collapse{order:1}
#pt-dock .ptd-head > :not(.uah-brand):not(.ptd-collapse){order:2}
#pt-dock.is-collapsed .ptd-head > :not(.uah-brand):not(.ptd-collapse){display:none!important}
#site-nav-btn.sn-inline{position:static;margin-right:8px;height:36px;padding:0 14px;border-radius:999px;background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.16);box-shadow:none}
#site-nav-btn.sn-inline:hover{background:rgba(125,196,242,.14);border-color:rgba(125,196,242,.48)}
#site-nav-btn.in-dock{position:static;height:32px;padding:0 10px;box-shadow:none;background:rgba(255,255,255,.045);border-color:rgba(255,255,255,.12);flex-shrink:0;font-size:11.5px}
#site-nav-btn.in-dock .sn-kbd{display:none}
#site-nav-btn.in-dock:hover{background:rgba(125,196,242,.14);border-color:rgba(125,196,242,.48);transform:none}

/* Effet reflet de verre au curseur sur les panneaux à couleur de fond explicite */
:is(#zone-map-card,#doc-banner,#timeline-dock,#hub-console,#history-panel,#depth-legend,#sonar-box,#archeo-card,#tour-card,.camera-card,.ledger-card,.ar-side,#info):not(#_fx){
  background-image:radial-gradient(260px circle at var(--mx,50%) var(--my,0%),rgba(125,196,242,.08),transparent 65%)
}

@media (max-width:640px){
  #site-nav-link.hud-pill span,#site-nav-link.pill-btn span,#site-nav-btn .sn-kbd,#site-nav .sn-hint{display:none}
  #site-nav-btn{left:12px;bottom:max(12px,env(safe-area-inset-bottom))}
  #site-nav{padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));align-items:flex-start}
  #site-nav .sn-box{padding:14px 16px 16px;max-height:calc(100dvh - 24px)}
  #site-nav .sn-head{gap:10px;margin-bottom:10px}
  #site-nav .sn-title{font-size:18px}
  #site-nav .sn-quick{height:30px;padding:0 9px;font-size:11.5px}
  #site-nav .sn-close{width:34px;height:34px}
  #site-nav .sn-search-row{margin-bottom:12px;height:40px}
  #site-nav .sn-grid{grid-template-columns:1fr;gap:14px}
  #site-nav .sn-item{min-height:44px;justify-content:center;padding:8px 26px 8px 10px}
}
@media (max-width:440px){#site-nav-btn.in-dock span{display:none}#site-nav-btn.in-dock{padding:0 8px}}
#site-nav-btn:focus-visible,#site-nav :is(.sn-quick,.sn-close,.sn-item):focus-visible{outline:2px solid #9fd2f5;outline-offset:2px}
#site-nav :is(.sn-quick,.sn-close,.sn-item){touch-action:manipulation}
@media (prefers-reduced-motion:reduce){#site-nav.open,#site-nav .sn-box{animation:none!important}body.sn-leaving,#site-nav-btn,#site-nav :is(.sn-quick,.sn-close,.sn-item){transition:none!important}}
@media print{#site-nav-btn,#site-nav,#site-portal-link{display:none!important}}
`;

const here = () => (location.pathname.split('/').pop() || 'index.html');

function bindPointerSheen() {
  if (window.__snSheenBound || !matchMedia('(pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  window.__snSheenBound = true;
  const SEL = '#pt-dock,#zone-map-card,#mvs-hud,#doc-banner,#timeline-dock,#hub-console,#history-panel,#depth-legend,#sonar-box,#archeo-card,#tour-card,.camera-card,.ledger-card,.ar-card,.ar-side,.ed-card,.hp-card,#site-nav .sn-box,#info';
  let raf = 0, ev = null;
  const apply = () => {
    raf = 0;
    if (!(ev?.target instanceof Element)) return;
    const el = ev.target.closest(SEL);
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${(ev.clientX - r.left).toFixed(1)}px`);
    el.style.setProperty('--my', `${(ev.clientY - r.top).toFixed(1)}px`);
  };
  document.addEventListener('pointermove', e => {
    if (!(e.target instanceof Element) || !e.target.closest(SEL)) return;
    ev = e;
    if (!raf) raf = requestAnimationFrame(apply);
  }, { passive: true });
}

function bindSmoothTransitions() {
  if (window.__snTransBound) return;
  window.__snTransBound = true;
  window.addEventListener('pageshow', () => document.body.classList.remove('sn-leaving'));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const href = a.getAttribute('href') || '';
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;
    let url;
    try { url = new URL(a.href, location.href); } catch { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    e.preventDefault();
    document.body.classList.add('sn-leaving');
    setTimeout(() => { location.href = url.href; }, 145);
  });
}

let _reanchorFn = null;
export function reanchorSiteNav() {
  (_reanchorFn || globalThis.__reanchorSiteNav)?.();
}

export function mountSiteNav({ position } = {}) {
  if (document.getElementById('site-nav-btn') || document.getElementById('site-nav-link')) return;
  const style = document.createElement('style');
  style.id = 'site-nav-css';
  style.textContent = CSS;
  document.head.appendChild(style);

  bindPointerSheen();
  bindSmoothTransitions();

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'site-nav-btn';
  btn.title = 'Toutes les pages (Ctrl+K)';
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg><span>Pages</span>';
  if (position) Object.assign(btn.style, position);

  const cur = here();
  const curIdx = Math.max(0, FLAT_PAGES.findIndex(p => p.href === cur));
  const prevPage = FLAT_PAGES[(curIdx - 1 + FLAT_PAGES.length) % FLAT_PAGES.length];
  const nextPage = FLAT_PAGES[(curIdx + 1) % FLAT_PAGES.length];

  const nav = document.createElement('div');
  nav.id = 'site-nav';
  nav.setAttribute('role', 'dialog');
  nav.setAttribute('aria-modal', 'true');
  nav.setAttribute('aria-label', 'Toutes les pages');
  nav.innerHTML = `<div class="sn-box">
    <div class="sn-head">
      <div>
        <div class="sn-kicker">Lac de Cazaux-Sanguinet 3D</div>
        <div class="sn-title">Navigation rapide</div>
      </div>
      <div class="sn-head-r">
        ${cur !== 'index.html' ? '<a class="sn-quick" href="./index.html">← Portail</a>' : ''}
        <a class="sn-quick" href="./${prevPage.href}" title="${prevPage.title}">← ${prevPage.title}</a>
        <a class="sn-quick" href="./${nextPage.href}" title="${nextPage.title}">${nextPage.title} →</a>
        <button type="button" class="sn-close" aria-label="Fermer">✕</button>
      </div>
    </div>
    <div class="sn-search-row">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input id="sn-search" name="site-nav-search" type="search" spellcheck="false" placeholder="Filtrer les ${FLAT_PAGES.length} pages (ex. Gourgue, Musée, Conduire, Données…)" autocomplete="off" aria-label="Filtrer les pages" />
      <span class="sn-hint">↑↓ · Entrée · Échap</span>
    </div>
    <div class="sn-scroll">
      <div class="sn-grid">${SITE_PAGES.map(g => `<section class="sn-group" style="--g-acc:${g.accent}"><h3><i></i>${g.group}</h3>${g.items.map(([href, t, d]) =>
        `<a class="sn-item${href === cur ? ' cur' : ''}" href="./${href}" data-q="${normText(`${g.group} ${t} ${d} ${href}`)}"${href === cur ? ' aria-current="page"' : ''}><span class="t">${t}</span><span class="d">${d}</span></a>`).join('')}</section>`).join('')}</div>
      <div class="sn-empty" role="status" aria-live="polite" hidden>Aucune page ne correspond à cette recherche.</div>
    </div>
  </div>`;

  const scrollEl = nav.querySelector('.sn-scroll');
  const searchInput = nav.querySelector('#sn-search');
  const groups = [...nav.querySelectorAll('.sn-group')];
  const allItems = [...nav.querySelectorAll('.sn-item')];
  const emptyEl = nav.querySelector('.sn-empty');
  let focusIdx = -1;

  const visibleItems = () => allItems.filter(a => !a.hidden);
  const setFocus = idx => {
    const vis = visibleItems();
    allItems.forEach(a => a.classList.remove('sn-focus'));
    if (idx < 0 || !vis.length) { focusIdx = -1; return; }
    focusIdx = ((idx % vis.length) + vis.length) % vis.length;
    vis[focusIdx].classList.add('sn-focus');
    vis[focusIdx].scrollIntoView({ block: 'nearest' });
  };
  const applyFilter = () => {
    const q = normText(searchInput.value.trim());
    let shown = 0;
    for (const g of groups) {
      let gShown = 0;
      for (const a of g.querySelectorAll('.sn-item')) {
        const ok = !q || a.dataset.q.includes(q);
        a.hidden = !ok;
        if (ok) gShown++;
      }
      g.hidden = gShown === 0;
      shown += gShown;
    }
    emptyEl.hidden = shown > 0;
    setFocus(q ? 0 : -1);
  };
  searchInput.addEventListener('input', applyFilter);

  const open = v => {
    const wasOpen = nav.classList.contains('open');
    nav.classList.toggle('open', v);
    if (v) {
      searchInput.value = '';
      applyFilter();
      if (scrollEl) scrollEl.scrollTop = 0;
      if (matchMedia('(pointer: fine)').matches) {
        setTimeout(() => searchInput.focus({ preventScroll: true }), 10);
      }
    } else if (wasOpen) {
      btn.focus({ preventScroll: true });
    }
  };
  btn.addEventListener('click', () => open(true));
  nav.addEventListener('click', e => { if (e.target === nav || e.target.closest('.sn-close')) open(false); });
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      open(!nav.classList.contains('open'));
      return;
    }
    if (!nav.classList.contains('open')) return;
    if (e.key === 'Escape') { e.stopPropagation(); open(false); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setFocus(focusIdx + 1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setFocus(focusIdx <= 0 ? visibleItems().length - 1 : focusIdx - 1); return; }
    if (e.key === 'Enter' && document.activeElement === searchInput) {
      const vis = visibleItems();
      const target = vis[Math.max(0, focusIdx)];
      if (target) { e.preventDefault(); target.click(); }
    }
  }, true);
  document.body.append(btn, nav);

  // Harmonisation : chaque page (hors portail) affiche un lien « ← Portail » visible à côté du bouton Pages,
  // avec le même libellé partout (les liens existants « Portail » / « Portail V2 » sont renommés).
  const isPortalHref = a => /^(?:\.\/)?(?:index\.html)?(?:[?#].*)?$/.test(a.getAttribute('href') || 'x') && (a.getAttribute('href') || '') !== '';
  const ensurePortalLink = slot => {
    const inline3d = document.body.classList.contains('portal-inline-3d');
    if ((cur === 'index.html' && !inline3d) || document.getElementById('site-portal-link')) return;
    const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
    const existing = [...document.querySelectorAll('a[href]')].filter(a => isPortalHref(a) && !a.closest('#site-nav'));
    for (const a of existing) {
      const label = a.textContent.replace(/\s+/g, ' ').trim();
      if (/^(←\s*)?Portail(\s*V2)?$/i.test(label) && !a.querySelector('svg')) a.textContent = '← Portail';
    }
    // Seuls les liens libellés « Portail » comptent (un logo/titre cliquable ne suffit pas), et pas ceux
    // cachés dans un menu déroulant.
    const labelled = existing.filter(a => /portail/i.test(`${a.textContent} ${a.title} ${a.getAttribute('aria-label') || ''}`)
      && !a.closest('[id*="menu"],[role="menu"],details:not([open])'));
    // Menu 3D (#pt-dock) : seul un lien déjà présent DANS le menu compte (l'écran de chargement a le sien,
    // visible au montage puis masqué).
    const scope = slot?.mode === 'dock' ? labelled.filter(a => a.closest('#pt-dock')) : labelled;
    if (scope.some(a => visible(a) || btn.parentElement?.contains(a))) return;
    const link = document.createElement('a');
    link.id = 'site-portal-link';
    link.href = './index.html';
    link.textContent = '← Portail';
    link.title = 'Retour au portail';
    if (inline3d) {
      link.addEventListener('click', e => {
        e.preventDefault();
        window.location.reload();
      });
    }
    if (slot?.mode === 'dock') link.className = 'in-dock';
    else if (slot?.mode !== 'before' && slot?.cls) link.className = slot.cls;
    const host = btn.parentElement;
    if (!host) return;
    const hs = getComputedStyle(host);
    if (hs.display !== 'flex' && hs.display !== 'inline-flex' || hs.flexDirection.startsWith('column')) {
      // Barre verticale (ex. panneau du labo) : les deux boutons côte à côte sur une même ligne
      const row = document.createElement('div');
      row.className = 'sn-pair';
      row.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap';
      host.insertBefore(row, btn);
      row.append(link, btn);
    } else {
      host.insertBefore(link, btn);
    }
  };

  // Emplacement : on range le bouton dans la barre d'outils de la page quand elle existe
  const SLOTS = [
    { sel: '#pt-dock .ptd-head', mode: 'dock' },
    { sel: '#hud .hud-top .hud-tools', cls: 'hud-pill' },
    { sel: '.tb-group', cls: 'pill-btn' },
    { sel: '.vs-bar', cls: 'vs-pill' },
    { sel: '.cluster', cls: 'pill' },
    { sel: 'nav.dock', cls: '' },
    { sel: '#lab-right', cls: 'top-link', prepend: true },
    { sel: '.pt-topbar .pt-auth-wrap', mode: 'before' },
    { sel: '.shell .top-r', cls: 'top-btn', prepend: true },
    { sel: 'header .live', cls: 'btn' },
    { sel: '.ap-head', cls: '' },
  ];
  const place = () => {
    for (const slot of SLOTS) {
      const host = document.querySelector(slot.sel);
      if (!host) continue;
      btn.removeAttribute('style');
      btn.classList.remove('in-dock', 'sn-inline');
      if (slot.mode === 'dock') {
        btn.id = 'site-nav-btn';
        btn.className = 'in-dock';
        host.insertBefore(btn, host.querySelector('.ptd-collapse'));
      } else if (slot.mode === 'before') {
        btn.classList.add('sn-inline');
        host.parentElement.insertBefore(btn, host);
      } else {
        btn.id = 'site-nav-link';
        btn.className = slot.cls;
        if (slot.prepend) host.insertBefore(btn, host.firstChild); else host.appendChild(btn);
      }
      ensurePortalLink(slot);
      return true;
    }
    return false;
  };
  _reanchorFn = () => {
    if (document.body.classList.contains('portal-inline-3d')) {
      for (const a of allItems) {
        const isVisite = a.getAttribute('href') === './visite.html';
        a.classList.toggle('cur', isVisite);
        if (isVisite) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      }
      const portalItem = allItems.find(a => a.getAttribute('href') === './index.html');
      if (portalItem && !portalItem._inlineBound) {
        portalItem._inlineBound = true;
        portalItem.addEventListener('click', e => {
          e.preventDefault();
          window.location.reload();
        });
      }
    }
    place();
  };
  globalThis.__reanchorSiteNav = _reanchorFn;
  if (!place()) {
    let raf = 0;
    const mo = new MutationObserver(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; if (place()) mo.disconnect(); });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => mo.disconnect(), 30000);
  }
}

const auto = () => mountSiteNav();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto, { once: true });
else auto();
