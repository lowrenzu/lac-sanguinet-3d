// Thème « Portail » de l'interface 3D.
// 1. UN SEUL MENU (#pt-dock) : en-tête (titre + changement d'espace), outils rapides, puis deux onglets —
//    « Espace » (panneau de l'édition : visite, métiers, atelier…) et « Réglages » (panneau du lac #ui).
//    Les éléments d'origine sont DÉPLACÉS (pas recréés) : leurs id et écouteurs restent ceux de main.js.
// 2. Lueur qui suit la souris sur le menu et les cartes (variables --mx / --my).
const KEY = 'lac-portal-dock';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const save = (st) => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* stockage bloqué */ } };

// Maquettes (caton, gourgue, ports, baie) : pas d'en-tête a.js → on fabrique l'en-tête du menu
// à partir de #ui-head (titre + sous-titre), pour obtenir le même menu unique que la carte.
function maquetteHeadbar() {
  const ui = document.getElementById('ui');
  const uiHead = document.getElementById('ui-head');
  if (!ui || !uiHead || document.getElementById('water-styles')) return null;
  const title = uiHead.querySelector('.brand-title')?.textContent?.trim() || document.title;
  const sub = uiHead.querySelector('.brand-sub')?.textContent?.trim() || 'Maquette 3D';
  const bar = document.createElement('div');
  bar.innerHTML = `<div class="uah-brand"><span class="uah-kicker"></span><span class="uah-name"></span></div>`;
  const kickEl = bar.querySelector('.uah-kicker');
  const nameEl = bar.querySelector('.uah-name');
  kickEl.textContent = sub;
  nameEl.textContent = title;
  // le titre change avec le port / la zone choisie : on suit #ui-head
  new MutationObserver(() => {
    nameEl.textContent = uiHead.querySelector('.brand-title')?.textContent?.trim() || title;
    kickEl.textContent = uiHead.querySelector('.brand-sub')?.textContent?.trim() || sub;
  }).observe(uiHead, { subtree: true, childList: true, characterData: true });
  ui.classList.remove('collapsed');
  document.body.classList.add('pt-maquette');
  return bar;
}

function buildDock() {
  const ui = document.getElementById('ui');
  const headbar = document.getElementById('ui-a-headbar') || (document.getElementById('pt-dock') ? null : maquetteHeadbar());
  if (!ui || !headbar || document.getElementById('pt-dock')) return null;
  const st = load();

  const dock = document.createElement('aside');
  dock.id = 'pt-dock';
  dock.setAttribute('aria-label', 'Menu du lac');
  dock.innerHTML = `
    <header class="ptd-head"></header>
    <div class="ptd-tools"></div>
    <nav class="ptd-tabs" role="tablist">
      <button type="button" class="ptd-tab" role="tab" data-tab="space" hidden>Espace</button>
      <button type="button" class="ptd-tab" role="tab" data-tab="settings">Réglages du lac</button>
    </nav>
    <div class="ptd-scroll">
      <section class="ptd-pane" data-pane="space" hidden></section>
      <section class="ptd-pane" data-pane="settings" hidden></section>
    </div>`;
  const head = dock.querySelector('.ptd-head');
  const tools = dock.querySelector('.ptd-tools');
  const paneSpace = dock.querySelector('[data-pane="space"]');
  const paneSettings = dock.querySelector('[data-pane="settings"]');
  const tabSpace = dock.querySelector('[data-tab="space"]');

  // en-tête : titre du lac, sélecteur d'espace, repli
  const brand = headbar.querySelector('.uah-brand');
  if (brand) head.appendChild(brand);
  const prof = document.querySelector('.profile-wrap');
  if (prof) head.appendChild(prof);
  const collapse = document.createElement('button');
  collapse.type = 'button';
  collapse.className = 'ptd-collapse';
  collapse.title = 'Réduire / ouvrir le menu';
  collapse.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
  head.appendChild(collapse);

  // outils rapides (créés par a.js dans #top-tools, ou bouton WebXR #btn-xr)
  for (const b of document.querySelectorAll('#top-tools .ua-tool-btn, #top-tools #btn-xr')) {
    b.classList.add('ua-tool-btn');
    tools.appendChild(b);
  }
  // lien « Retour Arcade » (conduire.html) : rangé dans les outils du menu au lieu de flotter par-dessus
  const back = document.getElementById('back-arcade');
  if (back) { back.removeAttribute('style'); back.className = 'ua-tool-btn'; tools.appendChild(back); }

  // réglages du lac : #ui entier (main.js le garde « replié », ce qui évite le décalage de caméra prévu pour un panneau à gauche)
  paneSettings.appendChild(ui);

  document.body.appendChild(dock);

  // onglets : un onglet n'apparaît que si son contenu est visible pour l'espace courant
  // (ex. la visite masque volontairement les réglages techniques #ui)
  const tabSettings = dock.querySelector('[data-tab="settings"]');
  const nav = dock.querySelector('.ptd-tabs');
  let current = null;
  const select = (name, user = false) => {
    current = name;
    for (const t of dock.querySelectorAll('.ptd-tab')) t.setAttribute('aria-selected', String(t.dataset.tab === name));
    paneSpace.hidden = name !== 'space';
    paneSettings.hidden = name !== 'settings';
    if (user) { st.tab = name; save(st); }
  };
  nav.addEventListener('click', e => {
    const t = e.target.closest('.ptd-tab');
    if (t) select(t.dataset.tab, true);
  });

  // panneaux d'espace (visite, atelier, jeux, métiers…) : créés plus tard par editionsWorkspace / le hub.
  // On les accueille tous ; leurs propres règles (body[data-profile]) décident lequel est visible.
  const visiblePanel = () => [...paneSpace.children].find(p => getComputedStyle(p).display !== 'none');
  const refresh = () => {
    const panel = visiblePanel();
    const uiOn = getComputedStyle(ui).display !== 'none';
    const title = panel?.querySelector('.ed-title, .hp-title')?.textContent?.trim();
    tabSpace.textContent = title && title.length < 34 ? title : 'Espace';
    tabSpace.hidden = !panel;
    tabSettings.hidden = !uiOn;
    nav.hidden = !(panel && uiOn);
    dock.classList.toggle('no-content', !panel && !uiOn);
    const want = (current === 'space' && panel) || (current === 'settings' && uiOn) ? current
      : panel && (st.tab !== 'settings' || !uiOn) ? 'space' : uiOn ? 'settings' : null;
    if (want !== current) select(want);
  };
  const adopt = () => {
    for (const panel of document.querySelectorAll('body > .ed-panel, body > #hub-panel')) {
      panel.classList.remove('collapsed');
      paneSpace.appendChild(panel);
    }
    refresh();
  };
  adopt();
  new MutationObserver(adopt).observe(document.body, { childList: true });
  new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ['data-profile', 'data-spec-sub', 'data-fixed-edition'] });
  setInterval(refresh, 1500);

  // repli : sur téléphone (portrait OU paysage), toujours replié à l'ouverture de page pour dégager la vue 3D
  const isCompact = () => innerWidth < 640 || innerHeight < 520;
  const setCollapsed = (v, persist = true) => {
    dock.classList.toggle('is-collapsed', v);
    if (persist && !isCompact()) { st.collapsed = v; save(st); }
  };
  collapse.addEventListener('click', () => setCollapsed(!dock.classList.contains('is-collapsed'), true));
  setCollapsed(isCompact() ? true : (st.collapsed ?? false), false);

  // hauteur : s'arrête au-dessus du sondeur / de la barre du bas / légende / sources (dvh / visualViewport sur Android)
  const fit = () => {
    const dr = dock.getBoundingClientRect();
    const vh = Math.round(window.visualViewport?.height || innerHeight);
    let limit = vh - (isCompact() ? 24 : 20);
    for (const id of ['sonar-box', 'bottom-bar', 'hud-bottom', 'src']) {
      const el = document.getElementById(id);
      if (!el || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.height && r.left < dr.right && r.right > dr.left && r.top > dr.top + 80) limit = Math.min(limit, r.top - 12);
    }
    dock.style.setProperty('--pt-dock-max', `${Math.max(140, limit - dr.top)}px`);
  };
  fit();
  addEventListener('resize', fit);
  window.visualViewport?.addEventListener?.('resize', fit);
  setInterval(fit, 1200);
  return dock;
}

function trackPointer() {
  if (!matchMedia('(pointer: fine)').matches) return;
  let raf = 0, ev = null;
  const apply = () => {
    raf = 0;
    for (const el of [ev.target.closest('.ed-card, .hp-card'), ev.target.closest('#pt-dock')]) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${ev.clientX - r.left}px`);
      el.style.setProperty('--my', `${ev.clientY - r.top}px`);
    }
  };
  document.addEventListener('pointermove', e => {
    if (!(e.target instanceof Element) || !e.target.closest('#pt-dock, .ed-card, .hp-card')) return;
    ev = e;
    if (!raf) raf = requestAnimationFrame(apply);
  }, { passive: true });
}

export function initPortalTheme() {
  trackPointer();
  // a.js installe l'en-tête et les outils de façon asynchrone : on attend qu'ils soient là
  let tries = 0;
  const wait = () => {
    if (buildDock() || ++tries > 100) return;
    setTimeout(wait, 100);
  };
  wait();
}
