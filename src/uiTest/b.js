// Script compagnon pour Version B (« Carte marine ») :
// Sur la vue du lac (index.html), ajoute le rail d'onglets à droite, le titre carte marine en haut à gauche
// et la frise « Remonter le temps » en bas, tout en conservant intacts tous les id existants.

const TABS = [
  {
    id: 'vue',
    label: 'Vue',
    svg: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  },
  {
    id: 'eau',
    label: 'Eau',
    svg: '<path d="M2 9c3 0 3-2 5-2s2 2 5 2 3-2 5-2 2 2 5 2M2 15c3 0 3-2 5-2s2 2 5 2 3-2 5-2 2 2 5 2"/>',
  },
  {
    id: 'lumiere',
    label: 'Lumière',
    svg: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
  },
  {
    id: 'couches',
    label: 'Couches',
    svg: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  },
  {
    id: 'archeo',
    label: 'Archéologie',
    svg: '<path d="M3 20h18M5 20V10M9 20V10M15 20V10M19 20V10M3 10l9-6 9 6z"/>',
  },
  {
    id: 'donnees',
    label: 'Données',
    svg: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  },
];

export function initUiB() {
  const ui = document.getElementById('ui');
  if (!ui) return;

  // Sur les maquettes/autres pages sans #water-styles, on ouvre le tiroir sur desktop
  const isMainLake = Boolean(document.getElementById('water-styles'));
  if (!isMainLake) {
    if (window.innerWidth > 640 && ui.classList.contains('collapsed')) {
      document.getElementById('ui-toggle')?.click();
    }
    return;
  }

  // Vue du lac : garde le tiroir droit ouvert sur desktop
  if (window.innerWidth > 640 && ui.classList.contains('collapsed')) {
    ui.classList.remove('collapsed');
    const tog = document.getElementById('toggle-ui');
    if (tog) tog.setAttribute('aria-expanded', 'true');
  }

  if (document.getElementById('ui-b-rail')) return;

  // 1. Titre carte marine haut-gauche
  if (!document.getElementById('ui-b-title')) {
    const title = document.createElement('div');
    title.id = 'ui-b-title';
    title.innerHTML = '<span class="ubt-coord">44°29′ N · 1°07′ O</span><span class="ubt-name">Lac de Cazaux-Sanguinet</span>';
    document.body.appendChild(title);
  }

  // 2. En-tête du volet actif dans #ui-head
  const head = document.getElementById('ui-head');
  if (head && !document.getElementById('ui-b-pane-head')) {
    const ph = document.createElement('div');
    ph.id = 'ui-b-pane-head';
    ph.innerHTML = '<h2 id="ui-b-pane-title">Eau</h2><span id="ui-b-pane-count">2 / 6</span>';
    head.prepend(ph);
  }

  // 3. Indexation douce des blocs existants de #ui-body par onglet (sans modifier ni déplacer aucun id)
  const uiBody = document.getElementById('ui-body');
  if (uiBody) {
    const secLum = uiBody.querySelector('details[data-sec="lumiere"]');
    const secAff = uiBody.querySelector('details[data-sec="affichage"]');
    const secCouches = uiBody.querySelector('details[data-sec="couches"]');
    const secDonnees = uiBody.querySelector('details[data-sec="donnees"]');
    const blockRendu = document.getElementById('water-styles')?.closest('.block');
    const blockSliders = document.getElementById('ngf')?.closest('.sliders');
    const blockViews = document.getElementById('home')?.closest('.block');
    const blockTools = document.getElementById('btn-tour')?.closest('.block');
    const quick = uiBody.querySelector('.quick-actions');

    const map = new Map([
      [blockRendu, ['eau']],
      [blockSliders, ['eau']],
      [secAff, ['eau', 'vue']],
      [blockViews, ['vue']],
      [blockTools, ['vue', 'archeo']],
      [quick, ['vue']],
      [secLum, ['lumiere']],
      [secCouches, ['couches', 'archeo']],
      [secDonnees, ['donnees']],
    ]);

    for (const [el, tabs] of map) {
      if (!el) continue;
      el.classList.add('b-item');
      el.dataset.bTabs = tabs.join(' ');
    }

    const rail = document.createElement('nav');
    rail.id = 'ui-b-rail';
    rail.setAttribute('aria-label', 'Sections du panneau');
    rail.innerHTML = TABS.map(t => `
      <button type="button" data-b-tab="${t.id}" aria-label="${t.label}" title="${t.label}" aria-current="${t.id === 'eau' ? 'true' : 'false'}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">${t.svg}</svg>
      </button>
    `).join('');
    ui.prepend(rail);

    const setTab = tabId => {
      const idx = Math.max(0, TABS.findIndex(t => t.id === tabId));
      const meta = TABS[idx];
      ui.dataset.bActive = meta.id;
      const pTitle = document.getElementById('ui-b-pane-title');
      const pCount = document.getElementById('ui-b-pane-count');
      if (pTitle) pTitle.textContent = meta.label;
      if (pCount) pCount.textContent = `${idx + 1} / ${TABS.length}`;
      for (const b of rail.querySelectorAll('button[data-b-tab]')) {
        b.setAttribute('aria-current', b.dataset.bTab === meta.id ? 'true' : 'false');
      }
      for (const item of uiBody.querySelectorAll('.b-item')) {
        const list = (item.dataset.bTabs || '').split(' ');
        const show = list.includes(meta.id);
        item.classList.toggle('b-show', show);
        if (show && item.tagName === 'DETAILS') item.open = true;
      }
    };

    rail.addEventListener('click', e => {
      const btn = e.target.closest('button[data-b-tab]');
      if (!btn) return;
      if (ui.classList.contains('collapsed')) ui.classList.remove('collapsed');
      setTab(btn.dataset.bTab);
    });

    setTab('eau');
  }

  // 4. Frise interactive « Remonter le temps » en bas, synchronisée avec #ngf et les .era-btn
  const ngfInput = document.getElementById('ngf');
  if (ngfInput && !document.getElementById('ui-b-ruler')) {
    const ruler = document.createElement('div');
    ruler.id = 'ui-b-ruler';
    ruler.innerHTML = `
      <div class="ubr-head">
        <span>Remonter le temps</span>
        <span class="ubr-hint">glisser pour baisser le lac · <span id="ui-b-ngf-val" class="ut-mono">20,70 m NGF</span></span>
      </div>
      <div class="ubr-track" role="slider" aria-label="Frise historique du niveau du lac" tabindex="0">
        <div class="ubr-line"></div>
        <div class="ubr-ticks"></div>
        <span class="ubr-marker" id="ui-b-marker"></span>
        <div class="ubr-labels">
          <button type="button" data-b-era="7.40">Bronze · 7,40</button>
          <button type="button" data-b-era="13.40">Fer · 13,40</button>
          <button type="button" data-b-era="16.50">Losa · 16,50</button>
          <button type="button" data-b-era="real" class="active">Actuel · 20,70</button>
        </div>
      </div>
    `;
    document.body.appendChild(ruler);

    const marker = ruler.querySelector('#ui-b-marker');
    const ngfSpan = ruler.querySelector('#ui-b-ngf-val');
    const track = ruler.querySelector('.ubr-track');
    const minV = parseFloat(ngfInput.min) || 7.0;
    const maxV = parseFloat(ngfInput.max) || 21.6;

    const syncRuler = () => {
      const v = parseFloat(ngfInput.value) || 20.7;
      const pct = Math.max(0, Math.min(100, ((v - minV) / (maxV - minV)) * 100));
      marker.style.left = `${pct.toFixed(1)}%`;
      ngfSpan.textContent = document.getElementById('ngfv')?.textContent || `${v.toFixed(2).replace('.', ',')} m NGF`;
      for (const b of ruler.querySelectorAll('.ubr-labels button')) {
        const target = b.dataset.bEra === 'real' ? 20.7 : parseFloat(b.dataset.bEra);
        b.classList.toggle('active', Math.abs(v - target) < 0.25);
      }
    };

    const applyVal = v => {
      ngfInput.value = String(Math.max(minV, Math.min(maxV, v)).toFixed(2));
      ngfInput.dispatchEvent(new Event('input', { bubbles: true }));
      ngfInput.dispatchEvent(new Event('change', { bubbles: true }));
      syncRuler();
    };

    ruler.querySelector('.ubr-labels').addEventListener('click', e => {
      const btn = e.target.closest('button[data-b-era]');
      if (!btn) return;
      const eraKey = btn.dataset.bEra;
      const realEraBtn = document.querySelector(`#ngf-eras .era-btn[data-ngf="${eraKey}"]`);
      if (realEraBtn) realEraBtn.click();
      else applyVal(eraKey === 'real' ? 20.7 : parseFloat(eraKey));
    });

    let dragging = false;
    const pickX = clientX => {
      const r = track.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
      applyVal(minV + t * (maxV - minV));
    };
    track.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      dragging = true;
      pickX(e.clientX);
    });
    window.addEventListener('pointermove', e => { if (dragging) pickX(e.clientX); });
    window.addEventListener('pointerup', () => { dragging = false; });

    ngfInput.addEventListener('input', syncRuler);
    const ngfvEl = document.getElementById('ngfv');
    if (ngfvEl) new MutationObserver(syncRuler).observe(ngfvEl, { childList: true, characterData: true, subtree: true });
    syncRuler();
  }
}
