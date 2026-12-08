// Sélecteur non-intrusif de version d'interface (A · Instrument affiné, B · Carte marine, C · Immersif).
// Règle absolue : sans paramètre ?ui=a|b|c ni valeur mémorisée en localStorage, ce module ne fait RIEN.
const STORAGE_KEY = 'lac-ui-test';
const MODES = new Set(['a', 'b', 'c']);
const MODE_META = {
  a: { short: 'A', label: 'A · Instrument affiné' },
  b: { short: 'B', label: 'B · Carte marine' },
  c: { short: 'C', label: 'C · Immersif' },
};

function resolveUiMode() {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('ui')?.trim().toLowerCase();
    if (q === 'off' || q === '0' || q === 'normal') {
      localStorage.removeItem(STORAGE_KEY);
      return { mode: null, showBadge: false };
    }
    if (q && MODES.has(q)) {
      localStorage.setItem(STORAGE_KEY, q);
      return { mode: q, showBadge: true };
    }
    const saved = localStorage.getItem(STORAGE_KEY)?.trim().toLowerCase();
    if (saved && MODES.has(saved)) {
      return { mode: saved, showBadge: saved !== 'a' };
    }
    return { mode: 'a', showBadge: false };
  } catch {
    return { mode: 'a', showBadge: false };
  }
}

function mountSwitcherBadge(mode) {
  if (document.getElementById('ui-test-badge')) return;
  const wrap = document.createElement('div');
  wrap.id = 'ui-test-badge';
  wrap.innerHTML = `
    <button id="ui-test-btn" type="button" aria-haspopup="true" aria-expanded="false" title="Changer de version d'interface test">
      <span class="utb-dot" aria-hidden="true"></span>
      <span>Test UI · ${MODE_META[mode].short}</span>
    </button>
    <div id="ui-test-menu" role="menu" aria-label="Versions d'interface" hidden>
      <button type="button" role="menuitemradio" data-ui-val="a" aria-checked="${mode === 'a'}">A · Instrument affiné</button>
      <button type="button" role="menuitemradio" data-ui-val="b" aria-checked="${mode === 'b'}">B · Carte marine</button>
      <button type="button" role="menuitemradio" data-ui-val="c" aria-checked="${mode === 'c'}">C · Immersif</button>
      <button type="button" role="menuitemradio" data-ui-val="off" aria-checked="false">Version normale</button>
    </div>
  `;
  document.body.appendChild(wrap);

  const btn = wrap.querySelector('#ui-test-btn');
  const menu = wrap.querySelector('#ui-test-menu');
  const closeMenu = () => {
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  };

  btn.addEventListener('click', e => {
    e.stopPropagation();
    const open = menu.hidden;
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  menu.addEventListener('click', e => {
    const item = e.target.closest('button[data-ui-val]');
    if (!item) return;
    const val = item.dataset.uiVal;
    try {
      if (val === 'off') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, val);
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.set('ui', val);
    window.location.href = url.toString();
  });

  document.addEventListener('click', e => {
    if (!wrap.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menu.hidden) closeMenu();
  });
}

const { mode: activeMode, showBadge } = resolveUiMode();
if (activeMode) {
  document.documentElement.dataset.ui = activeMode;
  const onDom = fn => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  };

  import('./uiTest/common.css');
  if (activeMode === 'a') {
    // thème « Portail » (style du portail d'accueil) posé après a.css
    import('./uiTest/a.css').then(() => import('./uiTest/portal.css'));
    import('./uiTest/portal.js').then(m => onDom(() => m.initPortalTheme()));
    import('./uiTest/a.js').then(m => onDom(() => m.initUiA()));
  } else if (activeMode === 'b') {
    import('./uiTest/b.css');
    import('./uiTest/b.js').then(m => onDom(() => m.initUiB()));
  } else if (activeMode === 'c') {
    import('./uiTest/c.css');
    import('./uiTest/c.js').then(m => onDom(() => m.initUiC()));
  }

  if (showBadge) onDom(() => mountSwitcherBadge(activeMode));
}
