// Script compagnon pour Version C (« Immersif ») :
// Ajoute le titre discret haut-gauche et la barre flottante centrée en bas (#ui-c-dock) avec popovers
// sur Niveau / Rendu / Couches, en déléguant 100 % aux contrôles et id existants.

export function initUiC() {
  const ui = document.getElementById('ui');
  if (!ui || !document.getElementById('water-styles')) return;
  if (document.getElementById('ui-c-dock')) return;

  // 1. Titre discret en haut à gauche
  if (!document.getElementById('ui-c-title')) {
    const title = document.createElement('div');
    title.id = 'ui-c-title';
    title.innerHTML = '<span id="ui-c-sub">Landes · 20,70 m NGF</span><span class="uct-name">Lac de Cazaux-Sanguinet</span>';
    document.body.appendChild(title);
  }

  // 2. Indexation des sections de #ui pour les 3 popovers (niveau, rendu, couches)
  const uiBody = document.getElementById('ui-body');
  const blockRendu = document.getElementById('water-styles')?.closest('.block');
  const blockSliders = document.getElementById('ngf')?.closest('.sliders');
  const secLum = uiBody?.querySelector('details[data-sec="lumiere"]');
  const secAff = uiBody?.querySelector('details[data-sec="affichage"]');
  const secCouches = uiBody?.querySelector('details[data-sec="couches"]');
  const secDonnees = uiBody?.querySelector('details[data-sec="donnees"]');
  const quick = uiBody?.querySelector('.quick-actions');

  const panelMap = new Map([
    [blockSliders, ['niveau']],
    [secAff, ['niveau', 'rendu']],
    [blockRendu, ['rendu']],
    [secLum, ['rendu']],
    [secCouches, ['couches']],
    [secDonnees, ['couches']],
    [quick, ['couches']],
  ]);
  for (const [el, keys] of panelMap) {
    if (!el) continue;
    el.classList.add('c-item');
    el.dataset.cKeys = keys.join(' ');
  }

  // 3. Barre flottante centrée en bas (#ui-c-dock)
  const dock = document.createElement('nav');
  dock.id = 'ui-c-dock';
  dock.setAttribute('aria-label', 'Commandes principales');
  dock.innerHTML = `
    <div class="ucd-seg" role="group" aria-label="Vues">
      <button type="button" data-c-view="home" class="active">Ensemble</button>
      <button type="button" data-c-view="bay">Sanguinet</button>
      <button type="button" data-c-view="deep">Fosse</button>
    </div>
    <span class="ucd-sep" aria-hidden="true"></span>
    <button type="button" class="ucd-btn" data-c-pop="niveau"><span class="ucd-muted">Niveau</span><span id="ui-c-ngf">20,70</span></button>
    <button type="button" class="ucd-btn" data-c-pop="rendu"><span class="ucd-muted">Rendu</span><span id="ui-c-style">Hybride</span></button>
    <button type="button" class="ucd-btn" data-c-pop="couches">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>
      <span>Couches</span>
    </button>
    <span class="ucd-sep" aria-hidden="true"></span>
    <button type="button" class="ucd-btn" id="ui-c-cut">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/></svg>
      <span>Coupe</span>
    </button>
    <button type="button" id="ui-c-tour">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg>
      <span>Visite guidée</span>
    </button>
  `;
  document.body.appendChild(dock);

  const openPanel = key => {
    const same = ui.getAttribute('data-c-panel') === key;
    if (!key || same) {
      ui.removeAttribute('data-c-panel');
      for (const b of dock.querySelectorAll('button[data-c-pop]')) b.classList.remove('active');
      return;
    }
    ui.classList.remove('collapsed');
    ui.setAttribute('data-c-panel', key);
    for (const b of dock.querySelectorAll('button[data-c-pop]')) {
      b.classList.toggle('active', b.dataset.cPop === key);
    }
    if (uiBody) {
      for (const el of uiBody.querySelectorAll('.c-item')) {
        const show = (el.dataset.cKeys || '').split(' ').includes(key);
        el.classList.toggle('c-show', show);
        if (show && el.tagName === 'DETAILS') el.open = true;
      }
    }
  };

  const syncLabels = () => {
    const ngfTxt = document.getElementById('ngfv')?.textContent?.trim() || '20,70 m NGF';
    const sub = document.getElementById('ui-c-sub');
    const cNgf = document.getElementById('ui-c-ngf');
    if (sub) sub.textContent = `Landes · ${ngfTxt}`;
    if (cNgf) cNgf.textContent = ngfTxt.replace(/\s*m\s*NGF$/i, '');

    const activeStyle = document.querySelector('#water-styles .pill.active')?.textContent?.trim() || 'Hybride';
    const cStyle = document.getElementById('ui-c-style');
    if (cStyle) cStyle.textContent = activeStyle;

    const cutBtn = document.getElementById('btn-cut');
    const cCut = document.getElementById('ui-c-cut');
    if (cutBtn && cCut) cCut.classList.toggle('active', cutBtn.classList.contains('active'));
  };

  dock.addEventListener('click', e => {
    const viewBtn = e.target.closest('button[data-c-view]');
    if (viewBtn) {
      document.getElementById(viewBtn.dataset.cView)?.click();
      for (const b of dock.querySelectorAll('button[data-c-view]')) b.classList.toggle('active', b === viewBtn);
      return;
    }
    const popBtn = e.target.closest('button[data-c-pop]');
    if (popBtn) {
      openPanel(popBtn.dataset.cPop);
      return;
    }
    if (e.target.closest('#ui-c-cut')) {
      document.getElementById('btn-cut')?.click();
      syncLabels();
      return;
    }
    if (e.target.closest('#ui-c-tour')) {
      openPanel(null);
      document.getElementById('btn-tour')?.click();
    }
  });

  document.addEventListener('click', e => {
    if (!ui.hasAttribute('data-c-panel')) return;
    if (ui.contains(e.target) || dock.contains(e.target)) return;
    openPanel(null);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ui.hasAttribute('data-c-panel')) openPanel(null);
  });

  const ngfvEl = document.getElementById('ngfv');
  if (ngfvEl) new MutationObserver(syncLabels).observe(ngfvEl, { childList: true, characterData: true, subtree: true });
  document.getElementById('water-styles')?.addEventListener('click', () => setTimeout(syncLabels, 0));
  document.getElementById('btn-cut')?.addEventListener('click', () => setTimeout(syncLabels, 0));
  syncLabels();
}
