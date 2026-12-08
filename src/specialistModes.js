// Sous-modes Spécialistes (Design Pro Windy × Navionics × CRESS) :
// 1. Pêche & AAPPMA : Lac bathymétrie 5 m HD + Rives BD ORTHO HD + Ports + Herbiers/Roselières organiques
//    + Spots sonar animés + Champ de vent 3D animé en temps réel (Open-Meteo) + AAPPMA & La Boutique.
// 2. CRESS & Musée du Lac : Sites immergés, découvertes majeures, dernières vraies actus & vidéos + Musée 3D.
import * as THREE from 'three';

const LAKE_LAT = 44.4907;
const LAKE_LON = -1.1200;

// Icônes SVG vectorielles fines (style Lucide, zéro surcharge d'émojis)
const ICO = {
  fish: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z"/><path d="M18 12v.5"/><path d="M16 17.93a9.77 9.77 0 0 1 0-11.86"/><path d="M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33"/></svg>`,
  museum: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V10"/><path d="M9 21V10"/><path d="M15 21V10"/><path d="M19 21V10"/><path d="M2 10h20L12 3 2 10Z"/></svg>`,
  panel: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="3"/><path d="M15 3v18"/></svg>`,
  refresh: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`,
  close: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  pin: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  target: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>`,
  layers: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 10 5-10 5L2 7l10-5Z"/><path d="m2 12 10 5 10-5"/><path d="m2 17 10 5 10-5"/></svg>`,
  wind: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>`,
  video: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  ext: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>`,
  spark: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3z"/></svg>`,
};

export const FISHING_TOWN_POIS = [
  {
    id: 'aappma',
    short: 'AAPPMA Sanguinet',
    name: 'AAPPMA de Sanguinet',
    role: 'Association agréée de pêche',
    lat: 44.4796, lon: -1.0812, dist: 520,
    address: '26 Impasse des Genêts, 40460 Sanguinet',
    contact: 'Président M. André Lesage · 05 58 78 69 01 · 06 27 46 17 33',
    url: 'https://www.aappmasanguinet.com/',
    url2: 'https://www.cartedepeche.fr/',
    desc: 'Gestion piscicole du lac de Cazaux-Sanguinet (secteur Landes) et de la Gourgue, suivi des herbiers, frayères et réglementation.',
  },
  {
    id: 'la-boutique',
    short: 'La Boutique · Pêche',
    name: 'La Boutique — Articles de pêche',
    role: 'Magasin & cartes de pêche',
    lat: 44.4835, lon: -1.0750, dist: 460,
    address: '128 Avenue des Grands Lacs, 40460 Sanguinet',
    contact: 'Tél. 05 58 78 67 48 · pechesanguinet@gmail.com',
    url: 'https://www.boutique-peche-sanguinet.com/',
    desc: 'Leurres carnassiers (brochet, sandre, perche, black-bass), vifs, équipement bateau & float-tube, cartes de pêche et conseils locaux.',
  },
];

export const FISHING_SPOTS = [
  { id: 'spot-gourgue', short: 'Cassure Gourgue', name: 'Cassure vallée de la Gourgue', lat: 44.4945, lon: -1.1140, depth: '6 – 14 m', dist: 760, species: ['Sandre', 'Brochet', 'Perche'], tech: 'Verticale et linéaire souple sur les tombants de l’ancien lit.' },
  { id: 'spot-caton', short: 'Herbiers Caton', name: 'Pointe & herbiers de Caton', lat: 44.4948, lon: -1.0802, depth: '1,8 – 5 m', dist: 520, species: ['Brochet', 'Black-bass', 'Perche'], tech: 'Jerkbait, spinnerbait et chatterbait en bordure des herbiers.' },
  { id: 'spot-beaurivage', short: 'Roselières Beau-Rivage', name: 'Marais & roselières Beau-Rivage', lat: 44.4867, lon: -1.0762, depth: '1 – 3 m', dist: 420, species: ['Brochet', 'Black-bass', 'Tanche'], tech: 'Topwater à l’aube, montage texan anti-herbe le long des roseaux.' },
  { id: 'spot-estey', short: 'Tombant l’Estey', name: 'Anse & cale du Port de l’Estey', lat: 44.4820, lon: -1.1015, depth: '2 – 6 m', dist: 600, species: ['Perche', 'Sandre', 'Brochet'], tech: 'Mise à l’eau directe · dropshot et crankbait sur les cassures.' },
  { id: 'spot-pavillon', short: 'Haut-fond Pavillon', name: 'Plateau & herbiers du Pavillon', lat: 44.4865, lon: -1.0875, depth: '2 – 5,5 m', dist: 560, species: ['Perche', 'Brochet'], tech: 'Lames vibrantes et petits shads sur les chasses matinales.' },
  { id: 'spot-fosse', short: 'Fosse 21 m', name: 'Fosse centrale & pélagique', lat: 44.4907, lon: -1.1819, depth: '16 – 21 m', dist: 1150, species: ['Sandre', 'Brochet pélagique', 'Perche'], tech: 'Prospection sondeur et verticale plombée 14–21 g.' },
  { id: 'spot-ispe', short: 'Baie d’Ispe', name: 'Baie d’Ispe & anse Sud-Est', lat: 44.4480, lon: -1.1480, depth: '2 – 7 m', dist: 840, species: ['Brochet', 'Carpe', 'Sandre'], tech: 'Secteur abrité par vent d’Ouest, herbiers denses en bordure.' },
  { id: 'spot-cazaux', short: 'Plateau Cazaux', name: 'Plateau Nord & plage de Cazaux', lat: 44.5210, lon: -1.1480, depth: '3 – 8 m', dist: 960, species: ['Brochet', 'Perche', 'Sandre'], tech: 'Dérives longues au-dessus des herbiers immergés et cassures.' },
];

const WEEDBED_ZONES = [
  { lat: 44.4910, lon: -1.0825, rx: 220, rz: 165, rot: 0.25 },
  { lat: 44.4956, lon: -1.0815, rx: 190, rz: 120, rot: -0.35 },
  { lat: 44.4854, lon: -1.0885, rx: 205, rz: 130, rot: 0.12 },
  { lat: 44.4828, lon: -1.1040, rx: 210, rz: 130, rot: 0.45 },
  { lat: 44.4495, lon: -1.1450, rx: 280, rz: 180, rot: -0.20 },
  { lat: 44.4405, lon: -1.1765, rx: 260, rz: 165, rot: 0.30 },
  { lat: 44.5215, lon: -1.1460, rx: 285, rz: 170, rot: -0.18 },
];

const REEDBED_ZONES = [
  { lat: 44.4864, lon: -1.0764, rx: 95, rz: 54, rot: 0.35 },
  { lat: 44.4968, lon: -1.0745, rx: 110, rz: 62, rot: -0.22 },
  { lat: 44.4796, lon: -1.0975, rx: 100, rz: 54, rot: 0.15 },
  { lat: 44.4448, lon: -1.1445, rx: 130, rz: 66, rot: -0.30 },
  { lat: 44.4358, lon: -1.1760, rx: 120, rz: 58, rot: 0.18 },
];

const CRESS_DISCOVERIES = [
  { badge: '39 pirogues', title: 'Collection unique de pirogues monoxyles', text: '39 embarcations taillées dans un seul tronc (pin et chêne), de l’Âge du Bronze (~1800 av. J.-C.) au Moyen Âge, jusqu’à 9,30 m — dont 23 autour de Put Blanc.' },
  { badge: 'Gallo-romain', title: 'Losa : fanum en garluche & Longs Ponts', text: 'Chaussée antique de 156 m sur 161 pieux datés −36/−35 av. J.-C., accompagnée d’un sanctuaire (11,70 × 9,45 m) et de 48 monnaies romaines.' },
  { badge: 'Âge du Fer', title: 'L’Estey du Large : enceinte & métallurgie', text: 'Village elliptique de 80 × 65 m à double palissade à 7 m de fond : plus de 30 000 tessons et chaîne complète du fer des marais.' },
  { badge: 'Conservation', title: 'Restauration 2018–2025 (158 objets métal)', text: 'Programme pluriannuel de stabilisation de 158 objets métalliques issus des fouilles subaquatiques avant la nouvelle scénographie.' },
];

const CRESS_NEWS_VIDEOS = [
  { kind: 'Actu · Nov. 2026', title: 'Réouverture du Musée du Lac de Sanguinet', text: 'Nouvelle scénographie financée avec la DRAC Nouvelle-Aquitaine autour de « L’eau, le sable et l’homme » : 3 000 ans d’histoire, objets restaurés et immersion virtuelle.', href: 'https://www.musee-lac-sanguinet.fr/', cta: 'Site du Musée' },
  { kind: 'CRESS × DRASSM', title: 'Campagnes subaquatiques & conférences', text: 'Prospections continues des plongeurs bénévoles du CRESS (Bernard Dubos, André Tartas) avec le DRASSM (Anaïs Diméglio) et le Département des Landes.', href: 'https://www.ville-sanguinet.fr/', cta: 'Actualités Sanguinet' },
  { kind: 'Documentaire', title: 'L’écume de tes ondes : Les villages engloutis', text: 'Docu-fiction et témoignages sur la mémoire des villages protohistoriques et gallo-romains submergés sous le lac de Sanguinet.', href: 'https://www.youtube.com/results?search_query=%22L%27%C3%A9cume+de+tes+ondes%22+Sanguinet+villages+engloutis', cta: 'Regarder sur YouTube' },
  { kind: 'Reportages', title: 'Plongées archéologiques CRESS & France 3', text: 'Coulisses des campagnes de fouilles à Losa et conservation des pirogues monoxyles (Département des Landes & France 3 Nouvelle-Aquitaine).', href: 'https://www.youtube.com/results?search_query=CRESS+Sanguinet+Mus%C3%A9e+du+Lac+Losa+pirogues', cta: 'Voir les vidéos' },
];

const WMO_FR = {
  0: 'Ciel dégagé', 1: 'Peu nuageux', 2: 'Éclaircies', 3: 'Couvert',
  45: 'Brouillard', 48: 'Brouillard givrant', 51: 'Bruine légère', 53: 'Bruine',
  61: 'Pluie faible', 63: 'Pluie modérée', 65: 'Pluie forte',
  80: 'Averses', 81: 'Averses modérées', 95: 'Orage',
};
const COMPASS_16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
const degToCompass = deg => COMPASS_16[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];

// Texture organique douce à bords fondus (zéro ovale géométrique plat façon PowerPoint)
function makeOrganicPatchTexture(rgbCenter, rgbEdge, seed = 17) {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  // 18 lobes organiques superposés pour casser toute forme elliptique artificielle
  for (let i = 0; i < 22; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * N * 0.24;
    const cx = N * 0.5 + Math.cos(a) * d;
    const cy = N * 0.5 + Math.sin(a) * d;
    const r = N * (0.14 + rnd() * 0.16);
    const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    g.addColorStop(0, `rgba(${rgbCenter}, 0.32)`);
    g.addColorStop(0.55, `rgba(${rgbEdge}, 0.16)`);
    g.addColorStop(1, `rgba(${rgbEdge}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Texture d'anneau sonar concentrique fin (remplace les anciens cylindres + boules)
function makeSonarRingTexture() {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const cx = N * 0.5;
  const g = ctx.createRadialGradient(cx, cx, 4, cx, cx, cx);
  g.addColorStop(0.0, 'rgba(52, 211, 153, 0.85)');
  g.addColorStop(0.10, 'rgba(52, 211, 153, 0.25)');
  g.addColorStop(0.45, 'rgba(16, 185, 129, 0.04)');
  g.addColorStop(0.76, 'rgba(52, 211, 153, 0.45)');
  g.addColorStop(0.84, 'rgba(52, 211, 153, 0.0)');
  g.addColorStop(0.93, 'rgba(167, 243, 208, 0.55)');
  g.addColorStop(1.0, 'rgba(52, 211, 153, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, N, N);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function injectSpecialistStyles() {
  if (document.getElementById('specialist-modes-css')) return;
  const st = document.createElement('style');
  st.id = 'specialist-modes-css';
  st.textContent = `
    /* Sélecteur intégré dans le panneau Spécialistes (aucune barre flottante superposée en haut) */
    .sp-mode-tabs {
      display: grid; grid-template-columns: 1fr 1fr; gap: 5px;
      padding: 8px 12px 9px; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(4, 10, 19, 0.45); flex-shrink: 0;
    }
    .spec-tab-btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 7px 10px; border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.08); background: rgba(255, 255, 255, 0.03);
      color: rgba(203, 219, 236, 0.80);
      font: inherit; font-size: 11.5px; cursor: pointer; white-space: nowrap;
      transition: all 0.16s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .spec-tab-btn:hover { background: rgba(255, 255, 255, 0.09); color: #fff; }
    .spec-tab-btn.active[data-sub="peche"] {
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.30), rgba(6, 182, 212, 0.24));
      border-color: rgba(52, 211, 153, 0.72); color: #ecfdf5;
    }
    .spec-tab-btn.active[data-sub="cress"] {
      background: linear-gradient(135deg, rgba(245, 158, 11, 0.30), rgba(217, 119, 6, 0.24));
      border-color: rgba(251, 191, 36, 0.72); color: #fffbeb;
    }
    #spec-reopen { display: none; }
    body[data-profile="specialistes"]:not(.intro):not(:has(#spec-drawer.open)) #spec-reopen {
      display: inline-flex; align-items: center; gap: 6px;
    }

    /* Fiche latérale Pro (Windy × Navionics) */
    #spec-drawer {
      position: fixed; top: 60px; right: 14px; z-index: 25;
      width: min(344px, calc(100vw - 28px)); max-height: calc(100vh - 116px);
      display: none; flex-direction: column; overflow: hidden; border-radius: 18px;
      background: var(--ui-bg-strong, rgba(9, 17, 30, 0.88));
      backdrop-filter: blur(28px) saturate(170%); -webkit-backdrop-filter: blur(28px) saturate(170%);
      border: 1px solid rgba(255, 255, 255, 0.13);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.12);
      color: #eef5fc;
    }
    body[data-profile="specialistes"]:not(.intro) #spec-drawer.open { display: flex; }
    .sp-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 13px 15px 11px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); flex-shrink: 0;
    }
    .sp-head-title { display: inline-flex; align-items: center; gap: 8px; }
    .sp-head h2 { font-size: 13px; margin: 0; color: #f8fafc; }
    .sp-head-btns { display: inline-flex; gap: 5px; }
    .sp-icon-btn {
      width: 28px; height: 28px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.05); color: #cbd5e1; cursor: pointer;
      display: grid; place-items: center; transition: background 0.15s ease, color 0.15s ease;
    }
    .sp-icon-btn:hover { background: rgba(255, 255, 255, 0.14); color: #fff; }
    .sp-body {
      padding: 12px 14px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 11px;
      scrollbar-width: thin; scrollbar-color: rgba(186, 230, 253, 0.22) transparent;
    }

    /* Carte Météo Live Windy-grade */
    .wx-pro {
      padding: 12px 13px; border-radius: 16px;
      background: linear-gradient(150deg, rgba(16, 185, 129, 0.14), rgba(14, 116, 144, 0.12));
      border: 1px solid rgba(52, 211, 153, 0.28);
    }
    .wx-pro-head {
      display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;
    }
    .wx-live-tag {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 10px; letter-spacing: 0.10em; text-transform: uppercase; color: #6ee7b7;
    }
    .wx-live-dot { width: 6px; height: 6px; border-radius: 50%; background: #34d399; box-shadow: 0 0 8px #34d399; }
    .wx-wind-toggle {
      display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(6, 14, 24, 0.55);
      color: #cbd5e1; font: inherit; font-size: 10.5px; cursor: pointer;
    }
    .wx-wind-toggle.on {
      border-color: rgba(56, 189, 248, 0.65); background: rgba(56, 189, 248, 0.20); color: #e0f2fe;
    }
    .wx-metrics {
      display: grid; grid-template-columns: 1fr 1.15fr; gap: 8px;
    }
    .wx-tile {
      padding: 9px 10px; border-radius: 12px;
      background: rgba(6, 13, 24, 0.62); border: 1px solid rgba(255, 255, 255, 0.07);
    }
    .wx-k { font-size: 9.8px; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(186, 214, 240, 0.65); }
    .wx-big { font-size: 21px; line-height: 1.15; color: #ffffff; margin-top: 3px; font-variant-numeric: tabular-nums; }
    .wx-meta { font-size: 10.8px; color: rgba(203, 219, 236, 0.78); margin-top: 3px; }
    .wx-rose-row { display: flex; align-items: center; gap: 9px; margin-top: 3px; }
    .wx-rose { width: 42px; height: 42px; flex-shrink: 0; }
    .wx-baro {
      margin-top: 8px; padding: 9px 10px 7px; border-radius: 12px;
      background: rgba(6, 13, 24, 0.62); border: 1px solid rgba(255, 255, 255, 0.07);
    }
    .wx-baro-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
    .wx-trend { font-size: 11px; padding: 2px 7px; border-radius: 999px; }
    .wx-trend.up { background: rgba(74, 222, 128, 0.16); color: #86efac; }
    .wx-trend.down { background: rgba(251, 146, 60, 0.18); color: #fdba74; }
    .wx-trend.flat { background: rgba(56, 189, 248, 0.16); color: #bae6fd; }
    .wx-baro-svg { width: 100%; height: 34px; margin-top: 5px; display: block; }
    .wx-baro-foot { display: flex; justify-content: space-between; font-size: 9.8px; color: rgba(186, 214, 240, 0.56); margin-top: 2px; }

    /* Sous-onglets propres (style segmented control) */
    .sp-subtabs {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px;
      padding: 3px; border-radius: 12px; background: rgba(255, 255, 255, 0.055);
    }
    .sp-subtab {
      display: inline-flex; align-items: center; justify-content: center; gap: 5px;
      padding: 7px 6px; border-radius: 9px; border: none; background: transparent;
      color: rgba(203, 219, 236, 0.76); font: inherit; font-size: 11px; cursor: pointer;
    }
    .sp-subtab:hover { color: #fff; }
    .sp-subtab.active {
      background: rgba(var(--ui-accent-rgb, 16, 185, 129), 0.24);
      color: #ffffff;
      box-shadow: inset 0 0 0 1px rgba(var(--ui-accent-rgb, 16, 185, 129), 0.44);
    }

    /* Cartes propres sans surcharge */
    .sp-list { display: flex; flex-direction: column; gap: 7px; }
    .sp-card {
      width: 100%; text-align: left; padding: 11px 12px; border-radius: 14px; font: inherit;
      background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.085);
      color: #eef5fc; cursor: pointer; transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1), background 0.15s ease, border-color 0.15s ease;
    }
    .sp-card:hover {
      transform: translateY(-1px);
      background: rgba(255, 255, 255, 0.08);
      border-color: rgba(var(--ui-accent-rgb, 56, 189, 248), 0.45);
    }
    .sp-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .sp-card-title { font-size: 12.5px; color: #f8fafc; }
    .sp-card-role { font-size: 10.5px; color: rgba(186, 214, 240, 0.68); margin-top: 1px; }
    .sp-badge {
      font-size: 10px; padding: 2px 8px; border-radius: 999px; white-space: nowrap; flex-shrink: 0;
      background: rgba(var(--ui-accent-rgb, 16, 185, 129), 0.18);
      color: #e0f2fe; border: 1px solid rgba(var(--ui-accent-rgb, 16, 185, 129), 0.34);
    }
    .sp-card p { font-size: 11.3px; line-height: 1.45; color: rgba(203, 219, 236, 0.84); margin: 6px 0 0; }
    .sp-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
    .sp-tags span {
      font-size: 10px; padding: 2px 7px; border-radius: 6px;
      background: rgba(255, 255, 255, 0.06); color: rgba(226, 232, 240, 0.88);
    }
    .sp-links { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .sp-link {
      display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; border-radius: 8px;
      font-size: 11px; text-decoration: none; color: #e0f2fe;
      background: rgba(255, 255, 255, 0.07); border: 1px solid rgba(255, 255, 255, 0.14);
    }
    .sp-link:hover { background: rgba(var(--ui-accent-rgb, 56, 189, 248), 0.24); border-color: rgba(var(--ui-accent-rgb, 56, 189, 248), 0.5); }

    .sp-layer-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 9px 11px; border-radius: 12px; background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08); cursor: pointer;
    }
    .sp-layer-row:hover { background: rgba(255, 255, 255, 0.075); }
    .sp-layer-left { display: flex; align-items: center; gap: 9px; }
    .sp-swatch { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
    .sp-switch {
      width: 34px; height: 19px; border-radius: 999px; background: rgba(255, 255, 255, 0.14);
      position: relative; transition: background 0.18s ease; flex-shrink: 0;
    }
    .sp-switch::after {
      content: ''; position: absolute; top: 2.5px; left: 2.5px; width: 14px; height: 14px;
      border-radius: 50%; background: #fff; transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .sp-layer-row.on .sp-switch { background: var(--ui-accent, #10b981); }
    .sp-layer-row.on .sp-switch::after { transform: translateX(15px); }

    .sp-cta-musee {
      display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 14px;
      border-radius: 12px; text-decoration: none; font-size: 12px;
      color: #fffbeb; background: linear-gradient(135deg, #d97706, #b45309);
      border: 1px solid rgba(253, 224, 71, 0.45); box-shadow: 0 8px 20px rgba(217, 119, 6, 0.28);
    }
    .sp-cta-musee:hover { filter: brightness(1.08); }

    .poi.spec-peche {
      border-color: rgba(52, 211, 153, 0.65) !important;
      background: rgba(6, 30, 26, 0.84) !important; color: #d1fae5 !important;
    }
    .poi.spec-shop {
      border-color: rgba(56, 189, 248, 0.78) !important;
      background: rgba(8, 26, 46, 0.88) !important; color: #e0f2fe !important;
    }
  `;
  document.head.appendChild(st);
}

export function createSpecialistController({
  $,
  scene,
  toXZ,
  sampleGroundYAt,
  sampleRawDepthAt,
  getWaterY,
  poiRoot,
  poiItems,
  flyTo,
  flySite,
  archeo,
  clickPing,
  requestDataPart,
  setWaterStyle,
  photoLand,
  syncBldg,
  syncSceneryVisibility,
  syncArcheoVisibility,
  forceRender,
  showToast,
}) {
  injectSpecialistStyles();

  let active = false;
  let subMode = 'peche';
  let pecheTab = 'asso';
  let cressTab = 'sites';
  const layers = { wind: true, herbiers: true, roselieres: true, spots: true, asso: true };
  let weatherData = null;
  let weatherFetching = false;

  // ---------- 1. Calques 3D Pêche organiques + Champ de Vent 3D animé (Windy-style) ----------
  const fishingRoot = new THREE.Group();
  fishingRoot.name = 'specialist-fishing-layer';
  fishingRoot.visible = false;
  scene.add(fishingRoot);

  const weedGroup = new THREE.Group();
  const reedGroup = new THREE.Group();
  const spotGroup = new THREE.Group();
  const windGroup = new THREE.Group();
  fishingRoot.add(weedGroup, reedGroup, spotGroup, windGroup);

  const ownedGeo = [];
  const ownedMat = [];
  const ownedTex = [];
  const regG = g => { ownedGeo.push(g); return g; };
  const regM = m => { ownedMat.push(m); return m; };
  const regT = t => { ownedTex.push(t); return t; };

  // A. Herbiers aquatiques organiques (textures nuageuses émeraude à bords fondus, posées sous la surface)
  const planeGeo = regG(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
  const weedTex = regT(makeOrganicPatchTexture('16, 185, 129', '5, 150, 105', 31));
  const weedMat = regM(new THREE.MeshBasicMaterial({
    map: weedTex, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  }));
  const weedMeshes = WEEDBED_ZONES.map(wz => {
    const [wx, wzPos] = toXZ(wz.lat, wz.lon);
    const m = new THREE.Mesh(planeGeo, weedMat);
    m.scale.set(wz.rx, 1, wz.rz);
    m.rotation.y = wz.rot;
    m.position.set(wx, 0.08, wzPos);
    weedGroup.add(m);
    return m;
  });

  // B. Roselières littorales organiques (franges dorées fondues)
  const reedTex = regT(makeOrganicPatchTexture('245, 158, 11', '180, 83, 9', 73));
  const reedMat = regM(new THREE.MeshBasicMaterial({
    map: reedTex, transparent: true, opacity: 0.84, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  }));
  const reedMeshes = REEDBED_ZONES.map(rz => {
    const [rx, rzPos] = toXZ(rz.lat, rz.lon);
    const m = new THREE.Mesh(planeGeo, reedMat);
    m.scale.set(rz.rx, 1, rz.rz);
    m.rotation.y = rz.rot;
    m.position.set(rx, 0.22, rzPos);
    reedGroup.add(m);
    return m;
  });

  // C. Spots de pêche : anneaux sonar concentriques animés sur l'eau (zéro cylindre/boule maquette !)
  const sonarTex = regT(makeSonarRingTexture());
  const sonarMat = regM(new THREE.MeshBasicMaterial({
    map: sonarTex, transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const spotRipples = FISHING_SPOTS.map((sp, i) => {
    const [sx, sz] = toXZ(sp.lat, sp.lon);
    const m = new THREE.Mesh(planeGeo, sonarMat);
    m.position.set(sx, 0.45, sz);
    m.scale.set(38, 1, 38);
    spotGroup.add(m);
    return { m, phase: i * 0.82 };
  });

  // D. Champ de vent 3D animé en temps réel sur toute la surface du lac (180 filets fluides, 1 seul draw call !)
  const WIND_N = 180;
  const windPositions = new Float32Array(WIND_N * 6);
  const windColors = new Float32Array(WIND_N * 6);
  const windGeo = regG(new THREE.BufferGeometry());
  windGeo.setAttribute('position', new THREE.BufferAttribute(windPositions, 3));
  windGeo.setAttribute('color', new THREE.BufferAttribute(windColors, 3));
  const windMat = regM(new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const windLines = new THREE.LineSegments(windGeo, windMat);
  windLines.frustumCulled = false;
  windGroup.add(windLines);

  // Particules de vent distribuées sur l'eau réelle du lac (sampleRawDepthAt > 0.3 m)
  const windSeeds = [];
  let ws = 1337;
  const wrnd = () => ((ws = (ws * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < WIND_N; i++) {
    let x = 0, z = 0;
    for (let tries = 0; tries < 40; tries++) {
      const lat = 44.432 + wrnd() * 0.100;
      const lon = -1.215 + wrnd() * 0.142;
      const [tx, tz] = toXZ(lat, lon);
      if (sampleRawDepthAt(tx, tz) > 0.35) { x = tx; z = tz; break; }
    }
    windSeeds.push({ x, z, life: wrnd(), speedMul: 0.78 + wrnd() * 0.48 });
  }

  let windClock = 0;
  const step = dtSec => {
    if (!active || subMode !== 'peche') return false;
    windClock += dtSec;

    // Pulsation douce des anneaux sonar sur les spots de pêche
    if (layers.spots) {
      for (let i = 0; i < spotRipples.length; i++) {
        const sr = spotRipples[i];
        const s = 32 + 16 * Math.sin(windClock * 1.9 + sr.phase);
        sr.m.scale.set(s, 1, s);
      }
    }

    // Avancée fluide des 180 filets de vent 3D dans la direction & vitesse réelles Open-Meteo
    if (layers.wind) {
      const wy = getWaterY() + 14;
      const fromDeg = weatherData?.live ? (weatherData.windDeg || 280) : 290;
      const kmh = weatherData?.live ? Math.max(4, weatherData.windKmh || 12) : 14;
      // Vent météo = direction D'OÙ il vient -> vecteur de déplacement = +180° (Nord = -Z, Est = +X)
      const blowRad = ((fromDeg + 180) * Math.PI) / 180;
      const vx = Math.sin(blowRad);
      const vz = -Math.cos(blowRad);
      const spd = 22 + kmh * 3.8; // m/s visuel proportionnel à la vitesse réelle
      const streakLen = 135 + kmh * 5.2;

      for (let i = 0; i < WIND_N; i++) {
        const p = windSeeds[i];
        p.life += dtSec * 0.28 * p.speedMul;
        p.x += vx * spd * p.speedMul * dtSec;
        p.z += vz * spd * p.speedMul * dtSec;
        if (p.life >= 1 || sampleRawDepthAt(p.x, p.z) < 0.15) {
          p.life = 0;
          for (let tries = 0; tries < 24; tries++) {
            const lat = 44.432 + wrnd() * 0.100;
            const lon = -1.215 + wrnd() * 0.142;
            const [tx, tz] = toXZ(lat, lon);
            if (sampleRawDepthAt(tx, tz) > 0.35) { p.x = tx; p.z = tz; break; }
          }
        }
        const fade = Math.sin(p.life * Math.PI);
        const k = i * 6;
        // Queue du filet (douce) -> tête lumineuse
        windPositions[k] = p.x - vx * streakLen;
        windPositions[k + 1] = wy;
        windPositions[k + 2] = p.z - vz * streakLen;
        windPositions[k + 3] = p.x;
        windPositions[k + 4] = wy;
        windPositions[k + 5] = p.z;

        windColors[k] = 0.08 * fade;
        windColors[k + 1] = 0.42 * fade;
        windColors[k + 2] = 0.56 * fade;
        windColors[k + 3] = 0.78 * fade;
        windColors[k + 4] = 0.96 * fade;
        windColors[k + 5] = 1.00 * fade;
      }
      windGeo.attributes.position.needsUpdate = true;
      windGeo.attributes.color.needsUpdate = true;
      return true;
    }
    return layers.spots;
  };

  const updateLayout = () => {
    const wy = getWaterY();
    for (const m of weedMeshes) m.position.y = wy + 0.12;
    for (const m of reedMeshes) m.position.y = wy + 0.24;
    for (const sr of spotRipples) sr.m.position.y = wy + 0.45;
  };
  updateLayout();

  // ---------- 2. Repères 3D interactifs (AAPPMA, La Boutique, Spots) ----------
  const flyToLatLon = (lat, lon, dist = 520, color = '#34d399') => {
    const [px, pz] = toXZ(lat, lon);
    const wy = Math.max(getWaterY(), sampleGroundYAt(px, pz));
    const tgt = new THREE.Vector3(px, wy, pz);
    const off = new THREE.Vector3(dist * 0.42, Math.max(dist * 0.52, 95), dist * 0.78);
    clickPing?.trigger(px, wy, pz, color);
    flyTo(tgt, tgt.clone().add(off), 1050);
  };

  const addSpecPoi = (label, lat, lon, dist, cls, groupTag, onPick) => {
    const [px, pz] = toXZ(lat, lon);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `poi ${cls}`;
    el.innerHTML = `<span class="poi-txt">${label}</span>`;
    el.style.display = 'none';
    el.onclick = e => {
      e.stopPropagation();
      flyToLatLon(lat, lon, dist, cls.includes('shop') ? '#38bdf8' : '#34d399');
      onPick?.();
    };
    poiRoot.appendChild(el);
    const y = Math.max(getWaterY() + 12, sampleGroundYAt(px, pz) + 14);
    poiItems.push({ el, pos: new THREE.Vector3(px, y, pz), isArcheo: false, specTag: groupTag });
    delete poiRoot._archeoFirst;
  };

  for (const tp of FISHING_TOWN_POIS) {
    addSpecPoi(tp.short, tp.lat, tp.lon, tp.dist, 'spec-shop', 'peche-asso', () => {
      showToast?.(`${tp.name} · ${tp.address}`);
    });
  }
  for (const sp of FISHING_SPOTS) {
    addSpecPoi(sp.short, sp.lat, sp.lon, sp.dist, 'spec-peche', 'peche-spots', () => {
      showToast?.(`${sp.name} (${sp.depth}) · ${sp.species.join(', ')}`);
    });
  }

  // ---------- 3. Météo LIVE Open-Meteo (12 h pression + vent + T°) ----------
  const fetchLiveWeather = async (force = false) => {
    if (weatherFetching && !force) return;
    weatherFetching = true;
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAKE_LAT}&longitude=${LAKE_LON}&current=temperature_2m,apparent_temperature,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code&hourly=pressure_msl&past_hours=12&forecast_hours=1&timezone=Europe%2FParis`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const cur = json.current || {};
      const hPress = Array.isArray(json.hourly?.pressure_msl) ? json.hourly.pressure_msl.filter(v => Number.isFinite(v)) : [];
      const nowP = Number.isFinite(cur.pressure_msl) ? cur.pressure_msl : (hPress[hPress.length - 1] ?? 1015);
      const p3h = hPress.length >= 4 ? hPress[hPress.length - 4] : (hPress[0] ?? nowP);
      const p12h = hPress.length ? hPress[0] : nowP;
      weatherData = {
        live: true,
        temp: cur.temperature_2m,
        feels: cur.apparent_temperature,
        pressure: nowP,
        delta3h: +(nowP - p3h).toFixed(1),
        delta12h: +(nowP - p12h).toFixed(1),
        historyP: hPress.slice(-13),
        windKmh: cur.wind_speed_10m,
        gustKmh: cur.wind_gusts_10m,
        windDeg: cur.wind_direction_10m,
        code: cur.weather_code,
        updatedAt: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      };
    } catch {
      weatherData = { live: false, error: 'Météo temps réel indisponible hors ligne.' };
    } finally {
      weatherFetching = false;
      if (active && subMode === 'peche') renderDrawer();
    }
  };

  // ---------- 4. Interface Spécialistes Pro (unifiée dans le tiroir droit, zéro barre flottante en double) ----------
  const drawer = document.createElement('aside');
  drawer.id = 'spec-drawer';
  drawer.setAttribute('aria-label', 'Panneau Spécialistes');
  drawer.innerHTML = `
    <div class="sp-head">
      <div class="sp-head-title"><span id="sp-head-ico">${ICO.fish}</span><h2 id="sp-drawer-title">Pêche &amp; AAPPMA Sanguinet</h2></div>
      <div class="sp-head-btns">
        <button type="button" class="sp-icon-btn" id="sp-refresh-wx" title="Actualiser la météo en direct">${ICO.refresh}</button>
        <button type="button" class="sp-icon-btn" id="sp-close" title="Réduire le panneau">${ICO.close}</button>
      </div>
    </div>
    <div class="sp-mode-tabs" role="tablist" aria-label="Espaces Spécialistes">
      <button type="button" class="spec-tab-btn active" data-sub="peche" role="tab" aria-selected="true">${ICO.fish}<span>Pêche &amp; AAPPMA</span></button>
      <button type="button" class="spec-tab-btn" data-sub="cress" role="tab" aria-selected="false">${ICO.museum}<span>CRESS &amp; Musée</span></button>
    </div>
    <div class="sp-body" id="sp-body"></div>
  `;
  document.body.appendChild(drawer);

  // Bouton discret dans #top-tools pour rouvrir le panneau Spécialistes lorsqu'il est fermé
  let reopenBtn = document.getElementById('spec-reopen');
  if (!reopenBtn) {
    reopenBtn = document.createElement('button');
    reopenBtn.id = 'spec-reopen';
    reopenBtn.type = 'button';
    reopenBtn.title = 'Ouvrir le panneau Spécialistes (Pêche / CRESS)';
    reopenBtn.innerHTML = `${ICO.panel}<span>Panneau</span>`;
    const topTools = document.getElementById('top-tools');
    const compass = document.getElementById('compass');
    if (topTools && compass) topTools.insertBefore(reopenBtn, compass);
    else topTools?.appendChild(reopenBtn);
  }

  const bodyEl = drawer.querySelector('#sp-body');
  const titleEl = drawer.querySelector('#sp-drawer-title');
  const headIcoEl = drawer.querySelector('#sp-head-ico');
  const refreshBtn = drawer.querySelector('#sp-refresh-wx');
  const closeBtn = drawer.querySelector('#sp-close');

  closeBtn.addEventListener('click', () => drawer.classList.remove('open'));
  reopenBtn.addEventListener('click', () => drawer.classList.add('open'));
  refreshBtn.addEventListener('click', () => {
    fetchLiveWeather(true);
    showToast?.('Actualisation météo temps réel du lac…');
  });
  drawer.querySelectorAll('.spec-tab-btn').forEach(b => {
    b.addEventListener('click', () => setSubMode(b.dataset.sub, { openDrawer: true }));
  });

  const buildBaroAreaSvg = vals => {
    if (!vals || vals.length < 2) return '';
    const min = Math.min(...vals) - 0.6;
    const max = Math.max(...vals) + 0.6;
    const span = Math.max(1.0, max - min);
    const W = 280, H = 34;
    const coords = vals.map((v, i) => [
      +((i / (vals.length - 1)) * W).toFixed(1),
      +(H - 4 - ((v - min) / span) * (H - 8)).toFixed(1),
    ]);
    const line = coords.map(c => c.join(',')).join(' ');
    const area = `0,${H} ${line} ${W},${H}`;
    const last = coords[coords.length - 1];
    return `<svg class="wx-baro-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="baroFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#34d399" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#34d399" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      <polygon points="${area}" fill="url(#baroFill)"/>
      <polyline points="${line}" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${last[0]}" cy="${last[1]}" r="3" fill="#ecfdf5" stroke="#10b981" stroke-width="1.5"/>
    </svg>`;
  };

  const renderWeatherHtml = () => {
    if (!weatherData) {
      return `<div class="wx-pro"><div class="wx-live-tag"><span class="wx-live-dot"></span>Météo live · Lac</div><div class="wx-meta" style="margin-top:6px">Connexion à Open-Meteo…</div></div>`;
    }
    if (!weatherData.live) {
      return `<div class="wx-pro"><div class="wx-live-tag">Météo live</div><div class="wx-meta" style="margin-top:6px">${weatherData.error}</div></div>`;
    }
    const wTxt = WMO_FR[weatherData.code] || 'Temps variable';
    const d3 = weatherData.delta3h;
    const d12 = weatherData.delta12h;
    const tCls = d3 > 0.4 ? 'up' : d3 < -0.4 ? 'down' : 'flat';
    const tTxt = d3 > 0.4 ? `↗ +${d3.toFixed(1)} hPa / 3h` : d3 < -0.4 ? `↘ ${d3.toFixed(1)} hPa / 3h` : `→ ${d3 >= 0 ? '+' : ''}${d3.toFixed(1)} hPa / 3h`;
    const windDir = degToCompass(weatherData.windDeg || 0);
    const knots = Math.round((weatherData.windKmh || 0) / 1.852);
    const blowDeg = ((weatherData.windDeg || 0) + 180) % 360;

    return `
      <div class="wx-pro">
        <div class="wx-pro-head">
          <span class="wx-live-tag"><span class="wx-live-dot"></span>Météo live · ${weatherData.updatedAt}</span>
          <button type="button" class="wx-wind-toggle ${layers.wind ? 'on' : ''}" data-layer="wind">${ICO.wind}<span>Vent 3D</span></button>
        </div>
        <div class="wx-metrics">
          <div class="wx-tile">
            <div class="wx-k">Température</div>
            <div class="wx-big">${weatherData.temp.toFixed(1)}°C</div>
            <div class="wx-meta">${wTxt} · Res. ${weatherData.feels.toFixed(0)}°</div>
          </div>
          <div class="wx-tile">
            <div class="wx-k">Vent · ${windDir} (${Math.round(weatherData.windDeg)}°)</div>
            <div class="wx-rose-row">
              <svg class="wx-rose" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="20" fill="rgba(56,189,248,0.08)" stroke="rgba(125,211,252,0.32)" stroke-width="1"/>
                <text x="22" y="8" text-anchor="middle" fill="rgba(226,232,240,0.65)" font-size="6.5" font-weight="700">N</text>
                <text x="38" y="24" text-anchor="middle" fill="rgba(226,232,240,0.45)" font-size="6">E</text>
                <text x="22" y="40" text-anchor="middle" fill="rgba(226,232,240,0.45)" font-size="6">S</text>
                <text x="6" y="24" text-anchor="middle" fill="rgba(226,232,240,0.45)" font-size="6">O</text>
                <g transform="rotate(${blowDeg} 22 22)">
                  <path d="M22 10 L26.5 29 L22 25.5 L17.5 29 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.9"/>
                </g>
              </svg>
              <div>
                <div class="wx-big" style="font-size:17px">${Math.round(weatherData.windKmh)} <span style="font-size:11px;opacity:0.75">km/h</span></div>
                <div class="wx-meta">${knots} nds · Raf. ${Math.round(weatherData.gustKmh)}</div>
              </div>
            </div>
          </div>
        </div>
        <div class="wx-baro">
          <div class="wx-baro-top">
            <div>
              <div class="wx-k">Pression atmosphérique</div>
              <div class="wx-big" style="font-size:17px">${weatherData.pressure.toFixed(1)} <span style="font-size:11px;opacity:0.75">hPa</span></div>
            </div>
            <span class="wx-trend ${tCls}">${tTxt}</span>
          </div>
          ${buildBaroAreaSvg(weatherData.historyP)}
          <div class="wx-baro-foot"><span>−12 h</span><span>Variation 12 h : ${d12 >= 0 ? '+' : ''}${d12.toFixed(1)} hPa</span><span>Maintenant</span></div>
        </div>
      </div>
    `;
  };

  const renderDrawer = () => {
    drawer.dataset.sub = subMode;
    refreshBtn.style.display = subMode === 'peche' ? '' : 'none';

    if (subMode === 'peche') {
      headIcoEl.innerHTML = ICO.fish;
      titleEl.textContent = 'Pêche & AAPPMA Sanguinet';
      let tabHtml = '';
      if (pecheTab === 'asso') {
        tabHtml = `<div class="sp-list">
          ${FISHING_TOWN_POIS.map(tp => `
            <article class="sp-card" style="cursor:default">
              <div class="sp-card-top">
                <div><div class="sp-card-title">${tp.name}</div><div class="sp-card-role">${tp.role}</div></div>
                <button type="button" class="sp-badge" style="cursor:pointer" data-fly-lat="${tp.lat}" data-fly-lon="${tp.lon}" data-fly-dist="${tp.dist}">Localiser 3D</button>
              </div>
              <p><b>${tp.address}</b><br/>${tp.contact}</p>
              <p>${tp.desc}</p>
              <div class="sp-links">
                <a class="sp-link" href="${tp.url}" target="_blank" rel="noopener">Site officiel ${ICO.ext}</a>
                ${tp.url2 ? `<a class="sp-link" href="${tp.url2}" target="_blank" rel="noopener">Carte de pêche ${ICO.ext}</a>` : ''}
              </div>
            </article>
          `).join('')}
        </div>`;
      } else if (pecheTab === 'spots') {
        tabHtml = `<div class="sp-list">
          ${FISHING_SPOTS.map(sp => `
            <button type="button" class="sp-card" data-fly-lat="${sp.lat}" data-fly-lon="${sp.lon}" data-fly-dist="${sp.dist}">
              <div class="sp-card-top">
                <div class="sp-card-title">${sp.name}</div>
                <span class="sp-badge">${sp.depth}</span>
              </div>
              <div class="sp-tags">${sp.species.map(s => `<span>${s}</span>`).join('')}</div>
              <p>${sp.tech}</p>
            </button>
          `).join('')}
        </div>`;
      } else {
        const layerRows = [
          ['wind', 'Champ de vent 3D animé', 'Direction et vitesse en temps réel', '#38bdf8'],
          ['herbiers', 'Herbiers immergés', 'Characées & lagarosiphon (1,5–5 m)', '#10b981'],
          ['roselieres', 'Roselières littorales', 'Franges de bordure et frayères', '#f59e0b'],
          ['spots', 'Spots de pêche (8)', 'Anneaux sonar animés sur le lac', '#34d399'],
          ['asso', 'AAPPMA & La Boutique', 'Repères sur la carte de Sanguinet', '#60a5fa'],
        ];
        tabHtml = `<div class="sp-list">
          ${layerRows.map(([key, lbl, sub, col]) => `
            <button type="button" class="sp-layer-row ${layers[key] ? 'on' : ''}" data-layer="${key}">
              <span class="sp-layer-left">
                <span class="sp-swatch" style="background:${col};box-shadow:0 0 8px ${col}"></span>
                <span style="text-align:left"><span class="sp-card-title" style="display:block">${lbl}</span><span class="sp-card-role" style="display:block">${sub}</span></span>
              </span>
              <span class="sp-switch" aria-hidden="true"></span>
            </button>
          `).join('')}
        </div>`;
      }

      bodyEl.innerHTML = `
        ${renderWeatherHtml()}
        <div class="sp-subtabs" role="tablist">
          <button type="button" class="sp-subtab ${pecheTab === 'asso' ? 'active' : ''}" data-ptab="asso">${ICO.pin}<span>AAPPMA</span></button>
          <button type="button" class="sp-subtab ${pecheTab === 'spots' ? 'active' : ''}" data-ptab="spots">${ICO.target}<span>Spots (8)</span></button>
          <button type="button" class="sp-subtab ${pecheTab === 'calques' ? 'active' : ''}" data-ptab="calques">${ICO.layers}<span>Calques</span></button>
        </div>
        ${tabHtml}
      `;

      bodyEl.querySelectorAll('.sp-subtab').forEach(t => {
        t.addEventListener('click', () => { pecheTab = t.dataset.ptab; renderDrawer(); });
      });
      bodyEl.querySelectorAll('[data-layer]').forEach(ch => {
        ch.addEventListener('click', () => {
          layers[ch.dataset.layer] = !layers[ch.dataset.layer];
          syncFishingLayerVisibility();
          forceRender?.();
          renderDrawer();
        });
      });
      bodyEl.querySelectorAll('[data-fly-lat]').forEach(el => {
        el.addEventListener('click', e => {
          if (e.target.closest('a')) return;
          flyToLatLon(+el.dataset.flyLat, +el.dataset.flyLon, +el.dataset.flyDist);
        });
      });
    } else {
      headIcoEl.innerHTML = ICO.museum;
      titleEl.textContent = 'CRESS & Musée du Lac';
      const sitesList = archeo?.sites || [];
      let tabHtml = '';
      if (cressTab === 'sites') {
        tabHtml = `<div class="sp-list">
          ${sitesList.map(s => `
            <button type="button" class="sp-card" data-site-id="${s.id}">
              <div class="sp-card-top">
                <div class="sp-card-title">${s.name}</div>
                <span class="sp-badge">${s.depthLabel}</span>
              </div>
              <div class="sp-card-role">${s.period}</div>
              <p>${s.desc}</p>
            </button>
          `).join('')}
        </div>`;
      } else if (cressTab === 'decouvertes') {
        tabHtml = `<div class="sp-list">
          ${CRESS_DISCOVERIES.map(d => `
            <div class="sp-card" style="cursor:default">
              <div class="sp-card-top">
                <div class="sp-card-title">${d.title}</div>
                <span class="sp-badge">${d.badge}</span>
              </div>
              <p>${d.text}</p>
            </div>
          `).join('')}
        </div>`;
      } else {
        tabHtml = `<div class="sp-list">
          ${CRESS_NEWS_VIDEOS.map(n => `
            <div class="sp-card" style="cursor:default">
              <div class="sp-card-top">
                <div class="sp-card-title">${n.title}</div>
                <span class="sp-badge">${n.kind}</span>
              </div>
              <p>${n.text}</p>
              <div class="sp-links">
                <a class="sp-link" href="${n.href}" target="_blank" rel="noopener">${n.cta} ${ICO.ext}</a>
              </div>
            </div>
          `).join('')}
        </div>`;
      }

      bodyEl.innerHTML = `
        <a class="sp-cta-musee" href="./musee.html" target="_blank" rel="noopener">${ICO.museum}<span>Ouvrir le Musée du Lac en 3D</span></a>
        <div class="sp-subtabs" role="tablist">
          <button type="button" class="sp-subtab ${cressTab === 'sites' ? 'active' : ''}" data-ctab="sites">${ICO.pin}<span>Sites lac</span></button>
          <button type="button" class="sp-subtab ${cressTab === 'decouvertes' ? 'active' : ''}" data-ctab="decouvertes">${ICO.spark}<span>Découvertes</span></button>
          <button type="button" class="sp-subtab ${cressTab === 'actu' ? 'active' : ''}" data-ctab="actu">${ICO.video}<span>Infos &amp; Vidéos</span></button>
        </div>
        ${tabHtml}
      `;

      bodyEl.querySelectorAll('.sp-subtab').forEach(t => {
        t.addEventListener('click', () => { cressTab = t.dataset.ctab; renderDrawer(); });
      });
      bodyEl.querySelectorAll('[data-site-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const site = sitesList.find(s => s.id === btn.dataset.siteId);
          if (site) {
            flySite(site);
            const archeoCard = document.getElementById('archeo-card');
            if (archeoCard) {
              document.getElementById('archeo-title').textContent = site.name;
              document.getElementById('archeo-meta').textContent = `${site.period} · Prof. ${site.depthLabel}`;
              document.getElementById('archeo-desc').textContent = site.desc;
              archeoCard.classList.add('open');
            }
          }
        });
      });
    }
  };

  const syncFishingLayerVisibility = () => {
    const on = active && subMode === 'peche';
    fishingRoot.visible = on;
    windGroup.visible = on && layers.wind;
    weedGroup.visible = on && layers.herbiers;
    reedGroup.visible = on && layers.roselieres;
    spotGroup.visible = on && layers.spots;
  };

  const setSubMode = (nextSub, { openDrawer = true, notify = true } = {}) => {
    subMode = nextSub === 'cress' ? 'cress' : 'peche';
    document.body.dataset.specSub = subMode;
    drawer.querySelectorAll('.spec-tab-btn').forEach(b => {
      const isAct = b.dataset.sub === subMode;
      b.classList.toggle('active', isAct);
      b.setAttribute('aria-selected', String(isAct));
    });

    const setCheck = (id, v) => { const el = $(id); if (el) el.checked = Boolean(v); };
    setCheck('bldg', false);
    setCheck('roads', false);

    // Active les VRAIES rives HD (BD ORTHO IGN 0,5 m) pour éliminer la nappe verte maquette !
    photoLand?.(92);

    if (subMode === 'peche') {
      setWaterStyle?.('hybrid', true);
      setCheck('iso', true);
      setCheck('decor', true);
      setCheck('archeo', false);
      setCheck('adminborders', true);
      requestDataPart?.('detail', true);
      requestDataPart?.('decor', true);
      requestDataPart?.('sang', true);
      requestDataPart?.('nord', true);
      requestDataPart?.('sud', true);
      if (!weatherData) fetchLiveWeather();
      if (notify) showToast?.('Mode Pêche & AAPPMA activé — rives HD, vent 3D & météo live');
    } else {
      setWaterStyle?.('bathy', true);
      setCheck('iso', true);
      setCheck('decor', true);
      setCheck('archeo', true);
      setCheck('adminborders', false);
      requestDataPart?.('detail', true);
      requestDataPart?.('decor', true);
      if (notify) showToast?.('Mode CRESS & Musée du Lac activé');
    }

    syncBldg?.();
    syncArcheoVisibility?.();
    syncSceneryVisibility?.(false);
    syncFishingLayerVisibility();
    updateLayout();
    renderDrawer();
    if (openDrawer) drawer.classList.add('open');
    forceRender?.();
  };

  const setActive = (isOn, { initialSub = null, openDrawer = true } = {}) => {
    active = Boolean(isOn);
    if (!active) {
      delete document.body.dataset.specSub;
      fishingRoot.visible = false;
      drawer.classList.remove('open');
      return;
    }
    setSubMode(initialSub || subMode, { openDrawer, notify: false });
  };

  const shouldShowPoi = item => {
    if (item.specTag === 'peche-asso') return active && subMode === 'peche' && layers.asso;
    if (item.specTag === 'peche-spots') return active && subMode === 'peche' && layers.spots;
    if (active) {
      if (item.isCafeGame) return false;
      if (subMode === 'peche' && item.isMuseeHist) return false;
      if (subMode === 'cress' && !item.isArcheo && !item.isMuseeHist && item.kind !== 'fond') return false;
    }
    return true;
  };

  const dispose = () => {
    fishingRoot.removeFromParent();
    for (const g of ownedGeo) g.dispose();
    for (const m of ownedMat) m.dispose();
    for (const t of ownedTex) t.dispose();
    reopenBtn?.remove();
    drawer.remove();
  };

  return {
    setActive,
    setSubMode,
    step,
    updateLayout,
    shouldShowPoi,
    getSubMode: () => subMode,
    dispose,
  };
}
