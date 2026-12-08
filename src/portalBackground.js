// ═══════════════════════════════════════════════════════════════════════════
//  FOND ANIMÉ DE LA HOMEPAGE — fichier à modifier librement
//  Tout se règle dans l'objet FOND juste en dessous. Enregistre : la homepage ET la page de test
//  (fond-homepage.html) se mettent à jour toutes seules.
// ═══════════════════════════════════════════════════════════════════════════
import { SHORE_PATH, ISOBATH_PATHS, INTRO_VIEWBOX } from './introVectorData.js';
import { mountPortalWater } from './portalWater.js';

export const FOND = {
  // ── L'eau (couleurs du lac qui se remplit, calculées dans un Worker) ──
  eau: {
    actif: true,
    opacite: 0.58,          // 0 = invisible … 1 = pleine
    flou: 0.7,              // flou en pixels
    saturation: 1.05,
    remplissageMs: 7000,    // durée du remplissage au chargement de la page
  },
  // ── Lignes de profondeur (isobathes) ──
  isobathes: {
    actif: true,
    opacite: 0.9,           // opacité globale du dessin
    boostOpacite: 2.2,      // éclaircit les lignes (1 = d'origine)
    opaciteMax: 0.75,
    epaisseur: 1.3,
    traceMs: 2800,          // durée du tracé à l'ouverture
    decalageTraceMs: 40,    // retard entre deux couches
    rivage: 'rgba(159, 210, 245, 0.55)',   // ligne de la berge
    remplissageRivage: 'none',             // ex. 'rgba(18,109,168,0.14)' pour teinter le lac
  },
  // ── Comètes de lumière qui courent sur les lignes ──
  cometes: {
    actif: true,
    couleur: '#9fd2f5',
    epaisseur: 1.6,
    longueur: 0.035,        // part de la ligne éclairée (0.035 = 3,5 %)
    dureeBase: 14,          // secondes pour un tour (couche 1)
    dureeParCouche: 3,      // + secondes par couche plus profonde
    lueur: 1,               // intensité du halo (0 = aucun)
  },
  // ── Mouvements lents ──
  respiration: { actif: true, amplitude: 0.005, dureeBase: 11 },   // les lignes gonflent/dégonflent
  scintillement: { actif: true, duree: 7 },                        // les lignes pulsent en opacité
  parallaxe: { actif: true, force: 1 },                            // suit la souris (0 = fixe)
  // ── Placement ──
  position: {
    largeurMax: 900,        // px, petit écran
    largeurGrandEcran: 860, // px, écran ≥ 1100 px
    aDroiteSurGrandEcran: true,
    masque: 66,             // % du lac net avant le fondu sur les bords
    ratio: 1000 / 1080,
  },
};

const NS = 'http://www.w3.org/2000/svg';
const STYLE_ID = 'pbg-style';

const css = F => `
.pbg { position: fixed; inset: 0; pointer-events: none; display: grid; place-items: center; overflow: hidden; }
.pbg-inner { transition: transform 1.2s cubic-bezier(0.22, 1, 0.36, 1); will-change: transform; }
.pbg-lake { position: relative; width: min(92vw, ${F.position.largeurMax}px, calc(96vh * ${F.position.ratio.toFixed(4)}));
  aspect-ratio: ${F.position.ratio.toFixed(4)}; mask-image: radial-gradient(closest-side, #000 ${F.position.masque}%, transparent 100%); }
.pbg-lake > canvas, .pbg-lake > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.pbg-water { opacity: ${F.eau.opacite}; filter: blur(${F.eau.flou}px) saturate(${F.eau.saturation}); }
@media (min-width: 1100px) {
  ${F.position.aDroiteSurGrandEcran ? '.pbg { place-items: center end; padding-right: max(2vw, calc((100vw - 1180px) / 2 - 60px)); }' : ''}
  .pbg-lake { width: min(62vw, ${F.position.largeurGrandEcran}px, calc(98vh * ${F.position.ratio.toFixed(4)})); }
}
.pbg-svg { opacity: ${F.isobathes.opacite}; overflow: visible; }
.pbg-svg path { transform-box: view-box; transform-origin: 50% 52%; transition: translate 1.6s cubic-bezier(0.22, 1, 0.36, 1); }
.pbg-svg path.pbg-draw { stroke-dasharray: 1; stroke-dashoffset: 1; }
.pbg-svg .pbg-comet { fill: none; stroke-linecap: round; stroke-dasharray: ${F.cometes.longueur} ${(1 - F.cometes.longueur).toFixed(3)}; }
@keyframes pbg-draw { to { stroke-dashoffset: 0; } }
@keyframes pbg-breathe { from { scale: 1; } to { scale: var(--s, 1.01); } }
@keyframes pbg-shimmer { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } }
@keyframes pbg-comet { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
`;

const mk = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.appendChild(e);
  return e;
};

/**
 * Monte le fond animé. `host` : élément parent (par défaut <body>, le fond passe derrière le contenu).
 * `reglages` : surcharge partielle de FOND (ex. { cometes: { actif: false } }).
 * Retourne { dispose() }.
 */
export function mountPortalBackground(host = document.body, reglages = {}) {
  const F = {};
  for (const k of Object.keys(FOND)) F[k] = { ...FOND[k], ...(reglages[k] || {}) };
  if (reglages.position) F.position = { ...FOND.position, ...reglages.position };

  const calm = document.documentElement.dataset.motion === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;

  document.getElementById(STYLE_ID)?.remove();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css(F);
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.className = 'pbg pt-bg';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = '<div class="pbg-inner"><div class="pbg-lake"><canvas class="pbg-water"></canvas><svg class="pbg-svg"></svg></div></div>';
  host.prepend(root);

  const inner = root.querySelector('.pbg-inner');
  const canvas = root.querySelector('canvas');
  const svg = root.querySelector('svg');
  if (!F.eau.actif) canvas.remove();

  // ── lignes : berge + isobathes ──
  svg.setAttribute('viewBox', INTRO_VIEWBOX);
  const layers = [];
  if (F.isobathes.actif) {
    layers.push(mk('path', { d: SHORE_PATH, fill: F.isobathes.remplissageRivage, stroke: F.isobathes.rivage, 'stroke-width': 1.6 }, svg));
    for (const p of ISOBATH_PATHS) {
      const op = Math.min(F.isobathes.opaciteMax, p.opacity * 0.45 * F.isobathes.boostOpacite).toFixed(2);
      layers.push(mk('path', { d: p.d, fill: 'none', stroke: p.color, 'stroke-opacity': op, 'stroke-width': F.isobathes.epaisseur }, svg));
    }
  } else svg.remove();
  const n = Math.max(1, layers.length - 1);

  // ── comètes ──
  const comets = [];
  if (layers.length && F.cometes.actif) {
    const vbW = +INTRO_VIEWBOX.split(/[\s,]+/)[2] || 1000;
    const defs = mk('defs', {}, null); svg.prepend(defs);
    const glow = mk('filter', { id: 'pbg-glow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
    mk('feGaussianBlur', { stdDeviation: (vbW / 400 * F.cometes.lueur).toFixed(2), result: 'b' }, glow);
    const merge = mk('feMerge', {}, glow);
    if (F.cometes.lueur > 0) { mk('feMergeNode', { in: 'b' }, merge); mk('feMergeNode', { in: 'b' }, merge); }
    mk('feMergeNode', { in: 'SourceGraphic' }, merge);
    const g = mk('g', { filter: 'url(#pbg-glow)' }, svg);
    layers.forEach((p, i) => {
      if (!i) return;
      const el = mk('path', { class: 'pbg-comet', d: p.getAttribute('d'), pathLength: 1, stroke: F.cometes.couleur, 'stroke-width': F.cometes.epaisseur }, g);
      el._layer = i;
      el._comet = `pbg-comet ${(F.cometes.dureeBase + i * F.cometes.dureeParCouche).toFixed(1)}s linear ${(-i * 2.1).toFixed(1)}s infinite ${i % 2 ? 'reverse' : 'normal'}`;
      comets.push(el);
    });
  }

  // ── animations lentes de chaque couche (rivage = 0, fosse = dernière) ──
  layers.forEach((p, i) => {
    const k = i / n;
    const amp = F.respiration.actif ? (calm ? 0.4 : 1) * F.respiration.amplitude * (0.35 + k) : 0;
    p.style.setProperty('--s', (1 + amp).toFixed(4));
    const breathe = F.respiration.actif
      ? `pbg-breathe ${(F.respiration.dureeBase + (i % 5) * 1.7).toFixed(1)}s ease-in-out ${(-i * 1.3).toFixed(1)}s infinite alternate` : '';
    for (const c of comets) if (c._layer === i) {
      c.style.setProperty('--s', (1 + amp).toFixed(4));
      c.style.animation = [c._comet, breathe].filter(Boolean).join(', ');
    }
    const shimmer = F.scintillement.actif && i ? `pbg-shimmer ${F.scintillement.duree}s ease-in-out ${(2.8 + i * 0.45).toFixed(2)}s infinite` : '';
    const loop = [breathe, shimmer].filter(Boolean).join(', ');
    if (calm) { p.style.animation = loop; return; }
    p.setAttribute('pathLength', '1');
    p.classList.add('pbg-draw');
    const draw = `pbg-draw ${F.isobathes.traceMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${Math.min(i * F.isobathes.decalageTraceMs, 1400)}ms forwards`;
    p.style.animation = [draw, loop].filter(Boolean).join(', ');
  });

  // ── eau (Worker) ──
  let water = null;
  if (F.eau.actif) {
    water = mountPortalWater(canvas, {
      lowPower: !fine || (navigator.hardwareConcurrency || 8) <= 4,
      fillMs: calm ? 1 : F.eau.remplissageMs,
    });
    globalThis.__portalWater = water;
  }

  // ── parallaxe souris ──
  const onMove = e => {
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5, f = F.parallaxe.force;
    inner.style.transform = `translate3d(${x * -12 * f}px, ${y * -9 * f}px, 0) scale(1.02)`;
    const shift = i => `${(x * -14 * f * i / n).toFixed(1)}px ${(y * -11 * f * i / n).toFixed(1)}px`;
    layers.forEach((p, i) => { p.style.translate = shift(i); });
    for (const c of comets) c.style.translate = shift(c._layer);
  };
  const parallax = F.parallaxe.actif && fine && !calm;
  if (parallax) addEventListener('pointermove', onMove, { passive: true });

  return {
    dispose() {
      removeEventListener('pointermove', onMove);
      water?.dispose?.();
      root.remove();
      style.remove();
    },
  };
}
