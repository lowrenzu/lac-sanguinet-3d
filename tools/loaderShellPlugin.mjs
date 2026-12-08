// Écran de chargement unique des vues du lac (visite, carte, métiers, atelier, conduite).
// Écrit directement dans le HTML, au même design que le portail (index.html) : il s'affiche dès la
// première image, avant le moindre JavaScript, puis src/loadingUi.js le reprend tel quel (plus de
// second écran qui remplace le premier). Le lac est tracé en SVG à partir de src/introVectorData.js
// (même source que le portail et que getCameraState() de src/introMotionDesign.js).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');

// Accent et nom de chaque espace : mêmes couleurs que les cartes du portail
const EDITIONS = {
  visite: { name: 'Visite réaliste', c: '#7cc4f2' },
  metiers: { name: 'Acteurs & Métiers', c: '#7fd1ae' },
  studio: { name: 'Atelier & Données libres', c: '#e8b86a' },
  conduire: { name: 'Conduire sur le lac', c: '#b9a2f0' },
  carte: { name: 'Carte 3D du lac', c: '#7cc4f2' },
};

// Étapes affichées : ids identiques à BOOT_STAGES de src/loadingUi.js
export const LOADER_STAGES = [
  ['download', 'Bathymétrie & relief IGN'],
  ['terrain', 'Maillage 3D & relief du lac'],
  ['buildings', 'Bâtiments & archéologie'],
  ['ports', 'Ports & plages 3D'],
  ['land', 'Routes & forêt des Landes'],
  ['bourg', 'Bourg HD & monuments'],
  ['textures', 'Textures, végétation & modèles'],
  ['shaders', 'Préchauffage GPU'],
];

const esc = s => String(s).replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const loadVectors = async () => {
  const url = pathToFileURL(resolve(ROOT, 'src/introVectorData.js')).href;
  // ?t= : relit le fichier s'il a été régénéré (tools/gen_intro_svg.mjs) pendant que Vite tourne
  return import(`${url}?t=${Date.now()}`);
};

// Le lac du portail : eau qui monte depuis la Gourgue (masque SMIL, 0 JS), rivage et isobathes tracés,
// comètes de lumière, repères. Sans requête réseau.
const lakeSvg = ({ INTRO_VIEWBOX, INTRO_GEO, SHORE_PATH, ISOBATH_PATHS, INTRO_MARKERS }) => {
  const [, , VW, VH] = INTRO_VIEWBOX.split(/\s+/).map(Number);
  // source de la crue : vallée de la Gourgue (même point que src/portalWater.js)
  const sx = ((3950 - INTRO_GEO.xmin) * INTRO_GEO.scale + INTRO_GEO.ox).toFixed(1);
  const sz = ((-880 - INTRO_GEO.zmin) * INTRO_GEO.scale + INTRO_GEO.oz).toFixed(1);
  const isos = [...ISOBATH_PATHS].sort((a, b) => a.depth - b.depth);
  const fills = isos.map((p, i) =>
    `<path d="${p.d}" fill="#0a3c6e" fill-opacity="${(0.16 + i * 0.05).toFixed(2)}"/>`).join('');
  const strokes = isos.map((p, i) =>
    `<path class="ld-iso" pathLength="1" style="--i:${i + 1}" d="${p.d}" stroke-opacity="${Math.min(0.8, p.opacity * 1.05).toFixed(2)}"/>`).join('');
  const comets = isos.map((p, i) =>
    `<path class="ld-comet" pathLength="1" style="--i:${i + 1};animation-duration:${14 + i * 3}s;animation-delay:${(-i * 2.1).toFixed(1)}s;animation-direction:${i % 2 ? 'reverse' : 'normal'}" d="${p.d}"/>`).join('');
  const markers = INTRO_MARKERS.map((m, i) => {
    const [x, y] = m.pos;
    const tx = x + m.dx;
    return `<g class="imd-marker" style="--i:${i}"><circle cx="${x}" cy="${y}" r="12" fill="rgba(124,196,242,0.16)"/><circle cx="${x}" cy="${y}" r="5" fill="#cfe8fa" stroke="#05080d" stroke-width="2"/><text class="imd-marker-lbl" x="${tx}" y="${y + m.dy}" text-anchor="${m.anchor}">${esc(m.label)}</text><text class="imd-marker-stat" x="${tx}" y="${y + m.dy}" dy="1.2em" text-anchor="${m.anchor}">${esc(m.stat)}</text></g>`;
  }).join('');
  return `<svg class="imd-svg" viewBox="${INTRO_VIEWBOX}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="ld-water" cx="46%" cy="46%" r="56%">
            <stop offset="0%" stop-color="#0c4f8f" stop-opacity="0.62"/>
            <stop offset="60%" stop-color="#1773ad" stop-opacity="0.36"/>
            <stop offset="100%" stop-color="#5bbfd8" stop-opacity="0.18"/>
          </radialGradient>
          <radialGradient id="ld-flood-edge">
            <stop offset="0%" stop-color="#fff"/><stop offset="86%" stop-color="#fff"/><stop offset="100%" stop-color="#000"/>
          </radialGradient>
          <mask id="ld-flood" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}">
            <circle cx="${sx}" cy="${sz}" r="0" fill="url(#ld-flood-edge)">
              <animate attributeName="r" values="0;${Math.round(Math.hypot(VW, VH) * 1.05)}" dur="5.2s" begin="0.25s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.45 0 0.25 1"/>
            </circle>
          </mask>
          <clipPath id="ld-shore-clip"><path d="${SHORE_PATH}"/></clipPath>
          <filter id="ld-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="b"/>
            <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>
        <g class="ld-water" mask="url(#ld-flood)">
          <path d="${SHORE_PATH}" fill="url(#ld-water)"/>
          <g clip-path="url(#ld-shore-clip)">${fills}</g>
        </g>
        <g clip-path="url(#ld-shore-clip)" fill="none">${strokes}</g>
        <path class="ld-shore" pathLength="1" d="${SHORE_PATH}"/>
        <g class="ld-comets" clip-path="url(#ld-shore-clip)" filter="url(#ld-glow)">${comets}</g>
        ${markers}
      </svg>`;
};

const renderLoader = (vec, { edition, title, btnLabel }) => {
  const ed = EDITIONS[edition] || EDITIONS.carte;
  const stages = LOADER_STAGES.map(([id, label], i) =>
    `<li class="load-st" data-stage="${id}" data-s="${i ? 'pending' : 'active'}"><span class="load-st-dot"></span><span>${esc(label)}</span></li>`).join('');
  const arrow = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  // 07/12/2026 : loader minimal (« ld-minimal », src/loaderShell.css) — plus de carte, d'étapes, de bouton ni d'options :
  // le portail mène directement à l'animation ; seuls le lac dessiné, le titre et une fine jauge restent visibles.
  // Le balisage complet est conservé (src/loadingUi.js le lit) ; retirer « ld-minimal » rétablit l'ancien écran.
  return `<div id="load" class="ld-shell ld-minimal" style="--c:${ed.c}">
    <div class="imd-stage ld-stage" aria-hidden="true">
      <div class="imd-tilt">
      ${lakeSvg(vec)}
      </div>
    </div>
    <div class="ld-grain" aria-hidden="true"></div>
    <header class="ld-top">
      <div class="ld-brand">
        <span class="ld-logo" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="none" stroke="#9fd2f5" stroke-width="2.4"/><circle cx="16" cy="16" r="4.5" fill="#9fd2f5"/></svg></span>
        <span class="ld-brand-name">Sanguinet 3D</span>
        <span class="ld-status"><span class="ld-dot" aria-hidden="true"></span><span>${esc(ed.name)} · ouverture</span></span>
      </div>
      <a class="ld-back" href="./index.html"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>Portail</a>
    </header>
    <div class="load-stage-head" aria-hidden="true">${title}</div>
    <div id="load-box" role="group" aria-label="Chargement du lac">
      <div id="load-status-row">
        <div id="load-msg" aria-live="polite">Relevés bathymétriques &amp; vallée de la Gourgue…</div>
        <span id="load-pct" aria-hidden="true">0 %</span>
      </div>
      <div id="load-master-bar" aria-hidden="true"><span id="load-master-fill"></span></div>
      <ul class="load-stages">${stages}</ul>
      <div id="load-zones" role="group" aria-label="Choisir une zone ou le lac entier" hidden></div>
      <div id="load-actions">
        <div class="spinner" id="load-spin" aria-hidden="true"></div>
        <span id="load-meta" aria-live="off"></span>
        <button id="load-enter" type="button" disabled><span class="ld-cta-label">${esc(btnLabel)}</span><span class="ld-cta-arrow" aria-hidden="true">${arrow}${arrow}</span></button>
      </div>
      <details id="load-details">
        <summary>
          <span>Personnaliser les couches HD</span>
          <span id="load-pack-summary"></span>
        </summary>
        <div id="load-details-body">
          <ul id="load-parts" class="parts"></ul>
          <p id="load-note">Les parties cochées continuent de charger en arrière-plan : vous les retrouverez dans « Données » du panneau.</p>
        </div>
      </details>
    </div>
  </div>`;
};

// Remplace le bloc <div id="load"> d'origine (laissé dans le HTML comme repli) par l'écran complet
export const LOAD_BLOCK_RE = /<div id="load">[\s\S]*?\r?\n {2}<\/div>(?=\s*<div id="pois">)/;

export const transformLoaderHtml = async (html, file = '') => {
  if (!LOAD_BLOCK_RE.test(html) || !/src\/main\.js/.test(html)) return html;
  const vec = await loadVectors();
  const edition = (html.match(/data-fixed-edition="(\w+)"/) || [])[1]
    || (/data-mod="conduire"/.test(html) ? 'conduire' : /carte\.html$/.test(file) ? 'carte' : 'carte');
  // titre : celui de #intro-title (une seule source pour les textes, design.md § Animation d'ouverture)
  const t = html.match(/<div id="intro-title"[^>]*>\s*([\s\S]*?<div class="it-sub">[\s\S]*?<\/div>)/);
  const title = t ? t[1].trim() : '';
  const btnLabel = (html.slice(html.search(LOAD_BLOCK_RE)).match(/<button id="load-enter"[^>]*>([^<]*)</) || [])[1] || 'Explorer le lac';
  const out = html.replace(LOAD_BLOCK_RE, renderLoader(vec, { edition, title, btnLabel }));
  // feuille de style de l'écran : en tête, après le <style> de la page, donc prioritaire à égalité
  return out.replace(/<\/head>/, '  <link rel="stylesheet" href="/src/loaderShell.css" />\n</head>');
};

export default function loaderShellPlugin() {
  return {
    name: 'lac-loader-shell',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, ctx) => transformLoaderHtml(html, ctx?.filename || ctx?.path || ''),
    },
  };
}

// node tools/loaderShellPlugin.mjs visite.html > apercu.html : aperçu sans Vite
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = process.argv[2] || 'visite.html';
  process.stdout.write(await transformLoaderHtml(readFileSync(resolve(ROOT, f), 'utf8'), f));
}
