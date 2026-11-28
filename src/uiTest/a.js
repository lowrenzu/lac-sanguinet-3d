// Script compagnon pour Version A (« Instrument affiné » — référence : maquette_ui_A.html).
// Sur la vue du lac (index.html / conduire.html), installe l'en-tête haut-gauche,
// les outils Visite/Coupe/Lumière dans #top-tools, et ouvre le panneau flotteur gauche,
// tout en conservant 100 % des id existants pour src/main.js.

export function initUiA() {
  const ui = document.getElementById('ui');
  if (!ui || !document.getElementById('water-styles')) return;

  // Sur desktop, panneau ouvert par défaut (y compris après l'initialisation asynchrone des profils),
  // tant que l'utilisateur n'a pas cliqué sur le bouton de repli.
  if (window.innerWidth > 640) {
    let userToggled = false;
    const ensureOpen = () => {
      if (userToggled) return;
      ui.classList.remove('collapsed');
      document.getElementById('toggle-ui')?.setAttribute('aria-expanded', 'true');
      for (const sec of ['affichage', 'couches']) {
        const det = ui.querySelector(`details[data-sec="${sec}"]`);
        if (det) det.open = true;
      }
    };
    ensureOpen();
    document.getElementById('load-enter')?.addEventListener('click', () => {
      requestAnimationFrame(ensureOpen);
      setTimeout(ensureOpen, 120);
    }, { once: true });
    const bootObs = new MutationObserver(() => {
      if (!userToggled && ui.classList.contains('collapsed')) ensureOpen();
    });
    bootObs.observe(ui, { attributes: true, attributeFilter: ['class'] });
    setTimeout(() => bootObs.disconnect(), 4000);
    document.getElementById('toggle-ui')?.addEventListener('click', () => { userToggled = true; });
  }

  // 1. En-tête haut-gauche : carte titre 2 lignes + profil Découverte + repli panneau
  if (!document.getElementById('ui-a-headbar')) {
    const bar = document.createElement('div');
    bar.id = 'ui-a-headbar';
    bar.innerHTML = `
      <div class="uah-brand">
        <span class="uah-kicker">Landes · bathymétrie SHOM / IGN</span>
        <span class="uah-name">Lac de Cazaux-Sanguinet</span>
      </div>
    `;

    const profWrap = document.querySelector('#top-tools .profile-wrap');
    if (profWrap) bar.appendChild(profWrap);

    const tog = document.createElement('button');
    tog.type = 'button';
    tog.id = 'ui-a-toggle';
    tog.setAttribute('aria-label', 'Afficher ou masquer les réglages');
    tog.setAttribute('aria-expanded', ui.classList.contains('collapsed') ? 'false' : 'true');
    tog.title = 'Réglages du lac';
    tog.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    tog.addEventListener('click', () => {
      document.getElementById('toggle-ui')?.click();
    });
    bar.appendChild(tog);

    document.body.appendChild(bar);

    new MutationObserver(() => {
      tog.setAttribute('aria-expanded', ui.classList.contains('collapsed') ? 'false' : 'true');
    }).observe(ui, { attributes: true, attributeFilter: ['class'] });
  }

  // 2. Outils Visite / Coupe / Lumière en haut à droite avant la boussole (#compass)
  const topTools = document.getElementById('top-tools');
  const compass = document.getElementById('compass');
  if (topTools && compass && !document.getElementById('ui-a-tour')) {
    const mkTool = (id, srcId, html, title) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = id;
      btn.className = 'ua-tool-btn';
      btn.title = title;
      btn.innerHTML = html;
      const src = document.getElementById(srcId);
      if (src) {
        btn.classList.toggle('active', src.classList.contains('active'));
        btn.addEventListener('click', () => src.click());
        new MutationObserver(() => {
          btn.classList.toggle('active', src.classList.contains('active'));
        }).observe(src, { attributes: true, attributeFilter: ['class'] });
      }
      topTools.insertBefore(btn, compass);
    };

    mkTool(
      'ui-a-tour',
      'btn-tour',
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 4l14 8-14 8z"/></svg><span>Visite</span>',
      'Visite guidée du lac',
    );
    mkTool(
      'ui-a-cut',
      'btn-cut',
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/></svg><span>Coupe</span>',
      'Tracer une coupe bathymétrique',
    );
    mkTool(
      'ui-a-light',
      'btn-cinema',
      '<span>Lumière</span>',
      'Ambiance lumineuse Golden Hour',
    );
  }
}
