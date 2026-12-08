// Montage 3D direct dans la page d'accueil (index.html) :
// aucun changement de page ni écran de chargement intermédiaire. Le portail affiche la progression
// directement dans sa carte, monte le HUD de visite.html en arrière-plan, puis fond directement sur
// l'ouverture 3D (Acte I : lac 3D filaire seul sur fond #05080d).

let _launchPromise = null;

function installInlineGuardCss() {
  if (document.getElementById('portal-inline-guard')) return;
  const st = document.createElement('style');
  st.id = 'portal-inline-guard';
  st.textContent = `
    body.portal-inline-3d #load,
    body.portal-inline-3d #intro-title {
      display: none !important;
    }
    body.pt-loading-3d {
      height: auto !important;
      min-height: 100% !important;
      overflow-x: hidden !important;
      overflow-y: auto !important;
      background: #05080d !important;
    }
    body.pt-loading-3d > canvas:not([id]) {
      position: fixed !important;
      inset: 0 !important;
      z-index: 0 !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
    body.pt-loading-3d :is(
      #ui, #top-tools, #pois, #bottom-bar, #sonar-box, #profile-box,
      #archeo-card, #tour-card, #pt-dock, #ui-a-headbar, #zone-map-card,
      #intro-skip-pill, #intro-lb-top, #intro-lb-bot, #hd-load-pill, #walk-pill
    ) {
      opacity: 0 !important;
      pointer-events: none !important;
    }
    html.pt-3d-live,
    body.pt-3d-live {
      width: 100% !important;
      height: 100% !important;
      overflow: hidden !important;
      background: #05080d !important;
    }
    body.pt-3d-live > canvas:not([id]) {
      position: fixed !important;
      inset: 0 !important;
      z-index: 0 !important;
      display: block !important;
      width: 100% !important;
      height: 100% !important;
    }
    body.pt-3d-live .pt-shell {
      position: relative;
      z-index: 40;
      pointer-events: none !important;
      opacity: 0 !important;
      transition: opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1) !important;
    }
    body.pt-3d-live .pt-bg,
    body.pt-3d-live .pt-grain {
      position: fixed;
      z-index: 39;
      pointer-events: none !important;
      opacity: 0 !important;
      transition: opacity 0.52s cubic-bezier(0.22, 1, 0.36, 1) !important;
    }
  `;
  document.head.appendChild(st);
}

function syncNavDockWhenReady() {
  const run = () => {
    if (!document.getElementById('pt-dock')) return false;
    globalThis.__reanchorSiteNav?.();
    return true;
  };
  if (run()) return;
  const obs = new MutationObserver(() => {
    if (run()) obs.disconnect();
  });
  obs.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => obs.disconnect(), 15000);
}

export function launchInlineSanguinet3D({ targetHtml = './visite.html', edition = 'visite' } = {}) {
  if (_launchPromise) return _launchPromise;
  _launchPromise = (async () => {
    installInlineGuardCss();
    document.body.dataset.fixedEdition = edition;
    document.body.classList.add('portal-inline-3d', 'pt-loading-3d', 'intro');

    const res = await fetch(targetHtml);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const htmlText = await res.text();
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');

    // 1. Précharge et applique les feuilles de style compilées + styles inline de visite.html
    const cssWaits = [];
    for (const link of doc.head.querySelectorAll('link[rel="stylesheet"], link[rel="modulepreload"]')) {
      const href = link.getAttribute('href');
      if (!href) continue;
      if (document.head.querySelector(`link[href="${CSS.escape(href)}"]`)) continue;
      const el = document.createElement('link');
      for (const { name, value } of link.attributes) el.setAttribute(name, value);
      if (link.rel === 'stylesheet') {
        cssWaits.push(new Promise(resolve => {
          const done = () => resolve();
          el.addEventListener('load', done, { once: true });
          el.addEventListener('error', done, { once: true });
          setTimeout(done, 2500);
        }));
      }
      document.head.appendChild(el);
    }
    for (const st of doc.head.querySelectorAll('style')) {
      const clone = document.createElement('style');
      clone.dataset.fromVisite = '1';
      clone.textContent = st.textContent;
      document.head.insertBefore(clone, document.getElementById('portal-inline-guard'));
    }
    if (cssWaits.length) await Promise.all(cssWaits);

    // 2. Évite toute collision d'id #src entre le pied du portail et la barre 3D
    const portalFootSrc = document.querySelector('.pt-foot #src');
    if (portalFootSrc) portalFootSrc.id = 'pt-foot-src';

    // 3. Adopte les nœuds HUD de visite.html (hors <script> ; #load reste masqué)
    const frag = document.createDocumentFragment();
    for (const node of [...doc.body.children]) {
      if (node.tagName === 'SCRIPT') continue;
      const adopted = document.adoptNode(node);
      if (adopted.id === 'load' || adopted.id === 'intro-title') {
        adopted.hidden = true;
        adopted.style.display = 'none';
      }
      frag.appendChild(adopted);
    }
    document.body.appendChild(frag);

    // 4. Bascule directe vers la scène 3D dès que main.js appelle loadScreen.sceneReady
    globalThis.__onPortalInline3DReady = () => {
      globalThis.__onPortalInline3DReady = null;
      try { globalThis.__portalWater?.dispose?.(); } catch {}
      globalThis.__portalWater = null;
      try { window.scrollTo(0, 0); } catch {}
      if (doc.title) document.title = doc.title;
      document.documentElement.classList.add('pt-3d-live');
      document.body.classList.remove('pt-loading-3d', 'pt-launching');
      document.body.classList.add('pt-3d-live');
      syncNavDockWhenReady();
      setTimeout(() => {
        for (const sel of ['.pt-shell', '.pt-bg', '.pt-grain']) {
          document.querySelector(sel)?.remove();
        }
      }, 580);
    };

    // 5. Exécute l'entrée module principale de visite.html (/src/main.js en dev, /assets/main-*.js au build Vite 8)
    const modScripts = [...doc.querySelectorAll('script[type="module"][src]')];
    const mainScript = modScripts.find(s => /\/main(?:-[^/?#]+)?\.js(?:[?#]|$)/.test(s.getAttribute('src') || ''))
      || modScripts.at(-1);
    const rawSrc = mainScript?.getAttribute('src') || '/src/main.js';
    const entryUrl = new URL(rawSrc, new URL(targetHtml, window.location.href)).href;
    await import(/* @vite-ignore */ entryUrl);
  })().catch(err => {
    console.error('[portalInline3D] échec du lancement 3D en page :', err);
    _launchPromise = null;
    window.location.href = targetHtml;
  });
  return _launchPromise;
}
