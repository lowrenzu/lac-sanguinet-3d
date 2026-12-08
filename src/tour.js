import * as THREE from 'three';
import { MAQUETTES_ACTIVES } from './maquettesConfig.js';

/**
 * Présentation & Visite guidée interactive — Lac de Cazaux-Sanguinet 3D
 * Conforme à design.md :
 * - Typographie IBM Plex Sans 300 + Geist Mono (tabulaire), aucun gras (font-weight: 300)
 * - Surfaces verre (--glass-bg / --glass-bg-strong), anneau 1 px, rayons 3 px / 6 px, zéro émoji
 * - `#src` toujours visible et sans chevauchement (body.tour-on)
 * - 7 chapitres fluides (68 s) : lac entier -> fosse 21,6 m -> Gourgue NGF -> 5 villages -> baie/ports -> bourg & Musée -> outils
 */

const DURATION_S = 68.0;

const SCENES = [
  {
    id: 'lac',
    start: 0.0,
    end: 8.0,
    shortLabel: 'Le grand lac',
    accent: '#38bdf8',
    kicker: 'Vue d’ensemble · Landes & Gironde',
    title: 'Le deuxième plus grand lac d’eau douce de France',
    desc: 'Retenu derrière le cordon dunaire atlantique, le lac de Cazaux-Sanguinet couvre 5 800 hectares entre forêt landaise et océan. Cette carte 3D réunit le relief LiDAR HD de l’IGN et la bathymétrie complète du bassin.',
    metrics: [
      { to: 5800, suffix: ' ha', label: 'Surface en eau' },
      { value: '20,70 m NGF', label: 'Niveau réel' },
      { value: '5 m', label: 'Maille du fond' },
    ],
    links: [],
    chips: [],
  },
  {
    id: 'fosse',
    start: 8.0,
    end: 22.0,
    shortLabel: 'La fosse · 21,6 m',
    accent: '#38bdf8',
    kicker: 'Bathymétrie & Clarté',
    title: 'Des plages en pente douce jusqu’à la fosse de 21,6 m',
    desc: 'À l’est, les plages descendent en pente très douce ; vers l’ouest, le fond plonge jusqu’à 21,6 m au pied des dunes littorales. L’eau devient transparente, le relief se creuse et les courbes de niveau dessinent la fosse.',
    liveGauge: { label: 'Profondeur sondée', tone: '#38bdf8' },
    metrics: [],
    links: [],
    chips: [],
  },
  {
    id: 'gourgue',
    start: 22.0,
    end: 32.0,
    shortLabel: 'Vallée noyée',
    accent: '#fb923c',
    kicker: 'Simulation du niveau NGF',
    title: 'Sous le lac : l’ancienne vallée de la Gourgue',
    desc: 'En abaissant virtuellement le plan d’eau sous sa cote réelle de 20,70 m NGF, le lit sinueux de l’ancienne rivière Gourgue réapparaît. Le barrage éolien des dunes a lentement ennoyé toute la vallée.',
    liveGauge: { label: 'Niveau d’eau simulé', tone: '#fb923c' },
    metrics: [],
    links: [],
    chips: [],
  },
  {
    id: 'archeo',
    start: 32.0,
    end: 43.0,
    shortLabel: '5 villages CRESS',
    accent: '#fbbf24',
    kicker: 'Archéologie subaquatique · CRESS',
    title: 'Cinq villages engloutis sur 3 800 ans',
    desc: 'Plus un site est profond, plus il est ancien : Matocq (13 m, âge du Bronze), Put Blanc et ses 23 pirogues (12 m), La Forêt (10 m), l’enceinte de L’Estey du Large (7 m) et le temple gallo-romain de Losa (4 m).',
    metrics: [],
    links: [
      { label: 'Ouvrir l’animation Histoire 3D (3 800 ans) →', href: './musee.html', primary: true },
    ],
    chips: [],
  },
  {
    id: 'baie',
    start: 43.0,
    end: 51.0,
    shortLabel: 'Baie & ports',
    accent: '#2dd4bf',
    kicker: 'Littoral & ports · LiDAR 3 m',
    title: 'La baie de Sanguinet, ses plages et ses trois ports',
    desc: MAQUETTES_ACTIVES
      ? 'Les hauts-fonds de sable clair relient la plage de Caton aux ports de Beau-Rivage, du Pavillon et de l’Estey. Chaque secteur dispose d’une maquette 3D en coupe dédiée.'
      : 'Les hauts-fonds de sable clair relient la plage de Caton aux ports de Beau-Rivage, du Pavillon et de l’Estey, tous modélisés en HD dans la carte du lac.',
    metrics: [],
    links: MAQUETTES_ACTIVES ? [
      { label: 'Baie de Sanguinet →', href: './sanguinet.html' },
      { label: 'Plage de Caton →', href: './caton.html' },
      { label: 'Les 6 ports →', href: './ports.html' },
    ] : [
      { label: 'Aperçu du Port de Beaurivage HD →', href: './apercu_sanguinet.html#port_beaurivage' },
    ],
    chips: [],
  },
  {
    id: 'bourg',
    start: 51.0,
    end: 59.0,
    shortLabel: 'Bourg & Musée',
    accent: '#34d399',
    kicker: 'Bourg 3D & Patrimoine',
    title: 'Le centre-bourg de Sanguinet et le Musée du Lac',
    desc: 'Sur le plateau oriental s’étend le bourg actuel : Place de la Mairie, Musée du Lac abritant les collections du CRESS, Église Saint-Sauveur, Café du Lac, voirie et plus de 7 700 bâtiments.',
    metrics: [
      { to: 7739, suffix: '', label: 'Bâtiments IGN' },
      { to: 23788, suffix: '', label: 'Arbres LiDAR' },
      { to: 39, suffix: '', label: 'Pirogues recensées' },
    ],
    links: [
      { label: 'Musée · Histoire 3D →', href: './musee.html', primary: true },
      { label: 'Parcourir Sanguinet →', href: './jeu.html' },
    ],
    chips: [],
  },
  {
    id: 'outils',
    start: 59.0,
    end: 68.0,
    shortLabel: 'Explorer',
    accent: '#38bdf8',
    kicker: 'Outils d’analyse & Navigation libre',
    title: 'Explorer et mesurer le lac librement',
    desc: 'Survolez l’eau pour sonder la profondeur exacte, tracez une coupe entre deux rives, modifiez la cote NGF ou cliquez sur un lieu pour ouvrir sa fiche.',
    metrics: [],
    links: [],
    chips: ['Sondeur temps réel', 'Outil Coupe 2D', 'Curseur NGF & Ères', 'Fiches Archéo CRESS'],
  },
];

const SCENE_PINS = {
  lac: [
    { label: 'Baie de Sanguinet', sub: 'Est', x: 4200, y: 12, z: -820 },
    { label: 'Fosse centrale', sub: '21,6 m', x: -3498, y: 12, z: -1097 },
    { label: 'Plage de Cazaux', sub: 'Nord', x: -808, y: 12, z: -4911 },
    { label: 'Port de Navarrosse', sub: 'Sud', x: -3308, y: 12, z: 4897 },
  ],
  fosse: [
    { label: 'Fosse centrale', sub: '21,6 m', x: -3498, y: 6, z: -1097 },
    { label: 'Embouchure de la Gourgue', sub: '15 m', x: 950, y: 6, z: -1480 },
  ],
  gourgue: [
    { label: 'Vallée noyée de la Gourgue', sub: 'Talweg', x: 2150, y: -4, z: -1310 },
  ],
  archeo: [
    { label: 'Matocq', sub: '13 m · Bronze', x: 1200, y: -13, z: -1500 },
    { label: 'Put Blanc', sub: '12 m · 23 pirogues', x: 1850, y: -12, z: -1440 },
    { label: 'La Forêt', sub: '10 m · Âges du Fer', x: 2500, y: -10, z: -1180 },
    { label: 'L’Estey du Large', sub: '7 m · Enceinte', x: 3150, y: -7, z: -985 },
    { label: 'Losa', sub: '4 m · Fanum & Ponts', x: 4225, y: -4, z: -990 },
  ],
  baie: [
    { label: 'Plage de Caton', sub: 'Hauts-fonds', x: 4640, y: 12, z: -1410 },
    { label: 'Port de Beau-Rivage', sub: 'Sud-est', x: 4985, y: 12, z: -765 },
    { label: 'Halte du Pavillon', sub: 'Voile', x: 4195, y: 12, z: -670 },
    { label: 'Port de l’Estey', sub: 'Nord', x: 2875, y: 12, z: -105 },
  ],
  bourg: [
    { label: 'Musée du Lac', sub: '112 Pl. Mairie', x: 4973.3, y: 14, z: -212.8 },
    { label: 'Mairie de Sanguinet', sub: 'Bourg', x: 4905.4, y: 14, z: -328.2 },
    { label: 'Café du Lac', sub: 'Place Mairie', x: 4963, y: 12, z: -306 },
    { label: 'Église Saint-Sauveur', sub: 'Centre', x: 5129.5, y: 16, z: -486.7 },
  ],
  outils: [],
};

// Keyframes caméra continus (zéro saut brutal, garde au sol +38 m min)
const CAM_KEYS = [
  { t:  0.0, pos: new THREE.Vector3(6480, 1220,  -960), tgt: new THREE.Vector3(3600,   0, -1050) }, // capturée au lancement
  { t:  8.0, pos: new THREE.Vector3(4650, 1220,   420), tgt: new THREE.Vector3(1850,   0,  -980) }, // Ch 1 -> Ch 2
  // Ch 2 · la fosse : approche haute depuis l'est, plongée, puis spirale basse autour du point le plus profond
  { t: 11.5, pos: new THREE.Vector3(-400, 1350,  1150), tgt: new THREE.Vector3(-3200, -14, -1100) },
  { t: 15.0, pos: new THREE.Vector3(-2100,  640,   650), tgt: new THREE.Vector3(-3500, -18, -1100) },
  { t: 18.0, pos: new THREE.Vector3(-4950,  430,   250), tgt: new THREE.Vector3(-3500, -18, -1100) },
  { t: 20.5, pos: new THREE.Vector3(-5250,  560, -2050), tgt: new THREE.Vector3(-3450, -18, -1150) },
  // Ch 3 · remontée vers l'est le long de la vallée de la Gourgue
  { t: 22.0, pos: new THREE.Vector3(-1800, 1250,   900), tgt: new THREE.Vector3(-300,  -14, -1150) },
  { t: 26.0, pos: new THREE.Vector3(600,   1050,   900), tgt: new THREE.Vector3(1500,  -12, -1250) },
  { t: 32.0, pos: new THREE.Vector3(2480,   680,  -180), tgt: new THREE.Vector3(2250,  -10, -1260) }, // Ch 3 -> Ch 4
  { t: 37.5, pos: new THREE.Vector3(2520,   235,  -660), tgt: new THREE.Vector3(2850,   -8, -1060) }, // Ch 4 milieu vallée
  { t: 43.0, pos: new THREE.Vector3(3960,   195,  -650), tgt: new THREE.Vector3(4225,   -4,  -990) }, // Ch 4 fin (Losa) -> Ch 5
  { t: 47.0, pos: new THREE.Vector3(3780,   430, -1520), tgt: new THREE.Vector3(4520,    0,  -920) }, // Ch 5 Caton / Beaurivage
  { t: 51.0, pos: new THREE.Vector3(4520,   280, -1040), tgt: new THREE.Vector3(4760,    4,  -640) }, // Ch 5 -> Ch 6
  { t: 59.0, pos: new THREE.Vector3(4785,   108,  -430), tgt: new THREE.Vector3(4960,   14,  -255) }, // Ch 6 Place de la Mairie / Musée -> Ch 7
  { t: 68.0, pos: new THREE.Vector3(6480,  1220,  -960), tgt: new THREE.Vector3(3600,    0, -1050) }, // Ch 7 -> HOME
];

function evalTimedSafe(keys, tSec, field, out) {
  if (tSec <= keys[0].t) return out.copy(keys[0][field]);
  const last = keys.length - 1;
  if (tSec >= keys[last].t) return out.copy(keys[last][field]);
  let i = 0;
  while (i < last - 1 && tSec > keys[i + 1].t) i++;
  const k1 = keys[i][field];
  const k2 = keys[i + 1][field];
  const raw = (tSec - keys[i].t) / Math.max(0.001, keys[i + 1].t - keys[i].t);
  const s = raw * raw * raw * (raw * (raw * 6 - 15) + 10);
  return out.lerpVectors(k1, k2, s);
}

const nfTour = (v, dec = 0) => v.toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec });

export const createTour = ({
  camera,
  controls,
  sampleGroundYAt,
  setWaterStyle,
  getWaterStyle,
  applyHour,
  getHour,
  setClarity,
  getClarity,
  setWire,
  getWire,
  setPhotoLandFast,
  getPhotoLand,
  setExagBoost,
  setExagDiscrete,
  getExag,
  setLakeOnly,
  getLakeOnly,
  setDryLakeFast,
  setSceneDecorVisible,
  setWaterLevelFast,
  restoreWaterLevel,
  getNgf,
  refNgf = 20.70,
  setFillGlow,
  onTourToggle,
}) => {
  const $ = id => document.getElementById(id);
  const startBtn = $('btn-tour');
  if (!startBtn) return { isActive: () => false, start: () => {}, step: () => false };

  const style = document.createElement('style');
  style.textContent = `
    #lac-tour {
      --lt-accent: #38bdf8;
      --lt-glass: var(--glass-bg, rgba(10, 17, 27, 0.72));
      --lt-glass-strong: var(--glass-bg-strong, rgba(10, 17, 27, 0.84));
      --lt-ring: 0 0 0 1px rgba(255, 255, 255, 0.10);
      --lt-text: var(--text, #eef5fc);
      --lt-muted: var(--muted, rgba(203, 219, 236, 0.85));
      --lt-font-ui: var(--font-ui, "IBM Plex Sans Variable", "IBM Plex Sans", -apple-system, "Segoe UI", system-ui, sans-serif);
      --lt-font-num: var(--font-num, "Geist Mono Variable", "Geist Mono", ui-monospace, monospace);
      position: fixed; inset: 0; z-index: 45; pointer-events: none;
      display: none; overflow: hidden;
      font-family: var(--lt-font-ui);
      font-weight: 300;
      font-synthesis-weight: none;
      color: var(--lt-text);
    }
    #lac-tour *, #lac-tour *::before, #lac-tour *::after {
      box-sizing: border-box;
      font-weight: 300 !important;
      font-synthesis-weight: none;
    }
    #lac-tour.open { display: block; }

    /* Masquage propre des interfaces de fond (version normale + ?ui=a|b|c), #src reste TOUJOURS visible */
    body.tour-on :is(
      #ui, #top-tools, #pois, #probe-tip, #hud-left, #quick-dock,
      #sonar-box, #zone-map-card, #archeo-card, #profile-box, #app-toast,
      #ui-a-headbar, #ui-a-toggle,
      #ui-b-title, #ui-b-rail, #ui-b-ruler,
      #ui-c-title, #ui-c-sub, #ui-c-dock
    ),
    body.tour-on #bottom-bar > :not(#src) {
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
    html:not(#_a) body.tour-on:not(#_b) #bottom-bar {
      display: flex !important;
      visibility: visible !important;
      opacity: 1 !important;
      background: transparent !important;
      border: 0 !important;
      box-shadow: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      pointer-events: none !important;
    }
    html:not(#_a) body.tour-on:not(#_b) #src {
      display: inline-block !important;
      visibility: visible !important;
      opacity: 1 !important;
      position: fixed !important;
      left: auto !important;
      top: auto !important;
      transform: none !important;
      right: 20px !important;
      bottom: 108px !important;
      z-index: 48 !important;
      pointer-events: auto !important;
    }

    .lt-vignette {
      position: absolute; inset: 0; pointer-events: none;
      background: radial-gradient(ellipse at 50% 48%, transparent 58%, rgba(4, 10, 20, 0.36) 100%);
    }

    /* 1. En-tête compact en haut */
    #lt-topbar {
      position: fixed; top: 16px; left: 20px; right: 20px; z-index: 47;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      pointer-events: none;
    }
    .lt-top-grp { display: flex; align-items: center; gap: 8px; pointer-events: auto; }
    .lt-brand {
      display: flex; flex-direction: column; gap: 1px;
      padding: 6px 12px; border-radius: 6px;
      background: var(--lt-glass); box-shadow: var(--lt-ring), 0 10px 26px rgba(0, 0, 0, 0.26);
      backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    }
    .lt-brand-kicker { font-size: 10.5px; color: var(--lt-muted); letter-spacing: 0.02em; }
    .lt-brand-name { font-size: 14px; color: var(--lt-text); }

    .lt-top-btn {
      display: inline-flex; align-items: center; gap: 6px;
      height: 34px; padding: 0 12px; border: 0; border-radius: 3px;
      background: linear-gradient(180deg, rgba(125, 211, 252, 0.11), rgba(4, 10, 20, 0.42)), var(--lt-glass);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), var(--lt-ring), 0 8px 20px rgba(0, 0, 0, 0.26);
      backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
      color: var(--lt-text); font-family: inherit; font-size: 12px;
      cursor: pointer; white-space: nowrap;
      transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .lt-top-btn:hover {
      background: radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--lt-accent) 28%, transparent), transparent 70%), linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(8, 18, 32, 0.65)), var(--lt-glass-strong);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 0 0 1px var(--lt-accent), 0 10px 24px -4px color-mix(in srgb, var(--lt-accent) 38%, transparent);
      color: #ffffff;
    }
    .lt-top-btn.close { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 -2px 0 var(--lt-accent), var(--lt-ring); }

    /* Repères 3D sobres style Maquette A (profondeur positive, aucun chevauchement) */
    #lt-pins { position: absolute; inset: 0; z-index: 44; pointer-events: none; overflow: hidden; }
    .lt-pin {
      position: absolute; left: 0; top: 0; display: none; align-items: center; gap: 6px;
      height: 24px; padding: 0 10px 0 8px; border-radius: 3px;
      background: var(--lt-glass-strong);
      box-shadow: 0 0 0 1px color-mix(in srgb, var(--lt-accent) 48%, rgba(255, 255, 255, 0.14)), 0 6px 18px rgba(0, 0, 0, 0.34);
      backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
      color: var(--lt-text); font-size: 11.5px; white-space: nowrap; will-change: translate;
    }
    .lt-pin-dot {
      width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0;
      background: var(--lt-accent);
    }
    .lt-pin::after {
      content: ''; position: absolute; left: 50%; bottom: -8px; transform: translateX(-50%);
      width: 1px; height: 8px; background: rgba(255, 255, 255, 0.45);
    }
    .lt-pin-sub {
      font-family: var(--lt-font-num); font-size: 10.5px; color: var(--lt-muted);
      font-variant-numeric: tabular-nums;
    }

    /* 2. Carte narrative unifiée en bas à gauche */
    #lt-card {
      position: fixed; left: 20px; bottom: 108px; z-index: 47;
      width: min(404px, calc(100vw - 40px));
      padding: 14px 16px; border-radius: 6px;
      background: var(--lt-glass-strong);
      backdrop-filter: blur(18px) saturate(140%); -webkit-backdrop-filter: blur(18px) saturate(140%);
      box-shadow: var(--lt-ring), 0 18px 46px rgba(0, 0, 0, 0.38);
      display: flex; flex-direction: column; gap: 10px;
      pointer-events: auto;
    }
    .lt-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .lt-head-l { display: flex; align-items: center; gap: 8px; min-width: 0; }
    #lt-badge {
      padding: 2px 7px; border-radius: 2px;
      font-family: var(--lt-font-num); font-size: 10.5px; font-variant-numeric: tabular-nums;
      background: color-mix(in srgb, var(--lt-accent) 18%, transparent);
      color: color-mix(in srgb, var(--lt-accent) 65%, #ffffff);
      white-space: nowrap;
    }
    #lt-kicker {
      font-size: 11.5px; color: var(--lt-muted);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    #lt-clock {
      font-family: var(--lt-font-num); font-size: 11.5px; color: var(--lt-muted);
      font-variant-numeric: tabular-nums; white-space: nowrap;
    }

    #lt-title { font-size: 17px; line-height: 1.26; color: #ffffff; margin: 0; }
    #lt-desc { font-size: 12.5px; line-height: 1.48; color: rgba(226, 232, 240, 0.92); margin: 0; }

    /* Jauge en direct (chapitres Clarté & Simulation NGF) */
    #lt-gauge {
      display: none; flex-direction: column; gap: 6px;
      padding: 9px 11px; border-radius: 4px;
      background: rgba(255, 255, 255, 0.04); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
    }
    #lt-gauge.show { display: flex; }
    .lt-gauge-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 11.5px; }
    #lt-gauge-lbl { color: var(--lt-muted); }
    #lt-gauge-val { font-family: var(--lt-font-num); font-size: 12.5px; color: var(--lt-accent); font-variant-numeric: tabular-nums; }
    .lt-gauge-track { width: 100%; height: 4px; border-radius: 2px; background: rgba(255, 255, 255, 0.12); overflow: hidden; }
    #lt-gauge-fill {
      width: 100%; height: 100%; transform-origin: left center; transform: scaleX(0);
      background: var(--lt-accent); will-change: transform;
    }

    /* Indicateurs chiffrés sobres */
    #lt-metrics { display: none; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    #lt-metrics.show { display: grid; }
    .lt-metric {
      padding: 7px 9px; border-radius: 4px;
      background: rgba(255, 255, 255, 0.04); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
      display: flex; flex-direction: column; gap: 2px;
    }
    .lt-metric-val { font-family: var(--lt-font-num); font-size: 13px; color: #ffffff; font-variant-numeric: tabular-nums; }
    .lt-metric-lbl { font-size: 10.5px; color: var(--lt-muted); }

    /* Puces & liens d'action contextuels */
    #lt-chips { display: none; flex-wrap: wrap; gap: 6px; }
    #lt-chips.show { display: flex; }
    .lt-chip {
      padding: 4px 9px; border-radius: 3px; font-size: 11px;
      background: rgba(255, 255, 255, 0.05); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
      color: var(--lt-text);
    }

    #lt-links { display: none; flex-wrap: wrap; gap: 6px; }
    #lt-links.show { display: flex; }
    .lt-link {
      display: inline-flex; align-items: center; height: 28px; padding: 0 10px; border-radius: 3px;
      background: linear-gradient(180deg, rgba(125, 211, 252, 0.10), rgba(4, 10, 20, 0.38));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.11);
      color: var(--lt-text); text-decoration: none; font-size: 11.5px;
      transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .lt-link:hover {
      background: radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--lt-accent) 30%, transparent), transparent 70%), linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(8, 18, 32, 0.55));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 0 0 1px var(--lt-accent), 0 6px 16px -4px color-mix(in srgb, var(--lt-accent) 38%, transparent);
      color: #ffffff;
    }
    .lt-link.primary {
      background: linear-gradient(135deg, color-mix(in srgb, var(--lt-accent) 34%, transparent), color-mix(in srgb, var(--lt-accent) 14%, rgba(6, 15, 28, 0.65)));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26), inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 55%, transparent);
      color: #ffffff;
    }

    /* Contrôles de chapitre en bas de carte */
    .lt-nav {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.08);
    }
    .lt-nav-grp { display: flex; gap: 5px; }
    .lt-btn {
      height: 30px; padding: 0 11px; border: 0; border-radius: 3px;
      background: linear-gradient(180deg, rgba(125, 211, 252, 0.10), rgba(4, 10, 20, 0.36));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.09);
      color: var(--lt-text);
      font-family: inherit; font-size: 11.5px; cursor: pointer; white-space: nowrap;
      transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .lt-btn:hover:not(:disabled) {
      background: radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--lt-accent) 28%, transparent), transparent 70%), linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(8, 18, 32, 0.55));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26), inset 0 0 0 1px var(--lt-accent), 0 6px 16px -4px color-mix(in srgb, var(--lt-accent) 36%, transparent);
      color: #ffffff;
    }
    .lt-btn:disabled { opacity: 0.36; cursor: default; }
    .lt-btn.primary {
      background: linear-gradient(135deg, color-mix(in srgb, var(--lt-accent) 44%, #0284c7), color-mix(in srgb, var(--lt-accent) 22%, #082f49));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 65%, #ffffff);
      color: #ffffff;
    }
    .lt-btn.primary:hover {
      background: linear-gradient(135deg, color-mix(in srgb, var(--lt-accent) 62%, #38bdf8), color-mix(in srgb, var(--lt-accent) 32%, #0369a1));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 0 0 1px #ffffff, 0 8px 20px -4px color-mix(in srgb, var(--lt-accent) 50%, transparent);
    }

    /* 3. Frise basse des 7 chapitres */
    #lt-dock {
      position: fixed; left: 20px; right: 20px; bottom: 16px; z-index: 47;
      padding: 8px 10px; border-radius: 6px;
      background: var(--lt-glass-strong);
      backdrop-filter: blur(18px) saturate(140%); -webkit-backdrop-filter: blur(18px) saturate(140%);
      box-shadow: var(--lt-ring), 0 16px 40px rgba(0, 0, 0, 0.36);
      pointer-events: auto;
    }
    .lt-ep-row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
    .lt-ep {
      position: relative; padding: 7px 9px 10px; border: 0; border-radius: 3px;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(4, 10, 20, 0.25));
      color: var(--lt-muted);
      font-family: inherit; text-align: left; cursor: pointer; overflow: hidden;
      display: flex; flex-direction: column; gap: 2px;
      transition: background 0.18s ease, box-shadow 0.18s ease, color 0.18s ease;
    }
    .lt-ep:hover {
      background: radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--lt-accent) 22%, transparent), transparent 70%), rgba(255, 255, 255, 0.10);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 45%, transparent);
      color: #ffffff;
    }
    .lt-ep.active {
      background: linear-gradient(180deg, color-mix(in srgb, var(--lt-accent) 22%, rgba(255, 255, 255, 0.08)), rgba(6, 15, 28, 0.48));
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 -2px 0 var(--lt-accent);
      color: #ffffff;
    }
    .lt-ep-n { font-family: var(--lt-font-num); font-size: 10.5px; color: var(--lt-accent); font-variant-numeric: tabular-nums; }
    .lt-ep-t { font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: inherit; }
    .lt-ep-bar {
      position: absolute; left: 0; right: 0; bottom: 0; height: 2px;
      background: var(--lt-accent); transform-origin: left center; transform: scaleX(0);
      opacity: 0.72; will-change: transform;
    }
    .lt-ep.active .lt-ep-bar { opacity: 1; }

    #lac-tour button:focus-visible, #lac-tour a:focus-visible {
      outline: 2px solid var(--lt-accent); outline-offset: 2px;
    }

    @media (max-width: 860px) {
      .lt-ep-row { display: flex; overflow-x: auto; gap: 6px; scrollbar-width: none; }
      .lt-ep-row::-webkit-scrollbar { display: none; }
      .lt-ep { flex: 0 0 auto; min-width: 118px; }
    }
    @media (max-width: 640px) {
      #lt-topbar { top: 10px; left: 10px; right: 10px; }
      .lt-brand-kicker { display: none; }
      .lt-brand { padding: 6px 10px; }
      .lt-brand-name { font-size: 12.5px; }
      .lt-top-btn { height: 30px; padding: 0 9px; font-size: 11px; }
      #lt-card { left: 10px; right: 10px; width: auto; bottom: 128px; padding: 11px 12px; gap: 8px; }
      #lt-title { font-size: 15px; }
      #lt-desc { font-size: 12px; }
      #lt-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
      .lt-btn { min-height: 36px; padding: 0 10px; }
      #lt-dock { left: 10px; right: 10px; bottom: 10px; padding: 6px 8px; }
      .lt-ep { padding: 6px 8px 8px; min-width: 108px; }
      html:not(#_a) body.tour-on:not(#_b) #src {
        right: 10px !important; bottom: 98px !important;
        font-size: 9.5px !important; padding: 3px 7px !important;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .lt-top-btn, .lt-btn, .lt-ep, .lt-link { transition: none; }
    }

    /* ===== Habillage « Portail » (30/11/2026) : verre sombre, arrondis 8–12 px, choix actif blanc ===== */
    #lac-tour { --lt-ease: cubic-bezier(0.22, 1, 0.36, 1); --lt-blur: saturate(160%) blur(20px); }
    .lt-vignette { background: radial-gradient(ellipse at 50% 46%, transparent 55%, rgba(4, 8, 14, 0.5) 100%); }
    :is(.lt-brand, #lt-card, #lt-dock) {
      border-radius: 12px !important;
      background: rgba(11, 16, 24, 0.74) !important;
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08), 0 24px 60px -24px rgba(0, 0, 0, 0.8) !important;
      backdrop-filter: var(--lt-blur) !important; -webkit-backdrop-filter: var(--lt-blur) !important;
    }
    .lt-brand { padding: 8px 14px !important; }
    .lt-brand-kicker { font-size: 10px; letter-spacing: 0.09em; text-transform: uppercase; color: color-mix(in srgb, var(--lt-accent) 70%, #d6e8f5); }
    #lt-card {
      padding: 18px 18px 14px !important; gap: 12px !important; width: min(420px, calc(100vw - 40px)) !important;
      background:
        radial-gradient(90% 60% at 100% 0%, color-mix(in srgb, var(--lt-accent) 14%, transparent), transparent 70%),
        rgba(11, 16, 24, 0.76) !important;
    }
    #lt-card.lt-swap > :not(.lt-nav) { animation: ltIn 0.7s var(--lt-ease) both; }
    #lt-card.lt-swap > :nth-child(2) { animation-delay: 0.05s; }
    #lt-card.lt-swap > :nth-child(3) { animation-delay: 0.1s; }
    #lt-card.lt-swap > :nth-child(n+4) { animation-delay: 0.15s; }
    @keyframes ltIn { from { opacity: 0; translate: 0 8px; filter: blur(4px); } to { opacity: 1; translate: 0 0; filter: none; } }
    #lt-badge { border-radius: 6px !important; padding: 3px 8px !important; }
    #lt-kicker { font-size: 10.5px; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(226, 233, 242, 0.5); }
    #lt-title { font-size: 21px !important; line-height: 1.2 !important; letter-spacing: -0.02em; }
    #lt-desc { font-size: 13px !important; line-height: 1.55 !important; color: rgba(226, 233, 242, 0.72) !important; }
    :is(#lt-gauge, .lt-metric) { border-radius: 10px !important; background: rgba(255, 255, 255, 0.035) !important; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.07) !important; }
    #lt-gauge { padding: 11px 13px !important; }
    #lt-gauge-val { font-size: 15px !important; color: #fff !important; }
    .lt-gauge-track { height: 3px !important; }
    #lt-gauge-fill { background: linear-gradient(90deg, color-mix(in srgb, var(--lt-accent) 60%, #fff), var(--lt-accent)) !important; }
    .lt-metric-val { font-size: 15px !important; }
    :is(.lt-top-btn, .lt-btn, .lt-link, .lt-chip) {
      border-radius: 8px !important;
      background: rgba(255, 255, 255, 0.05) !important;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.10) !important;
      transition: background 0.25s var(--lt-ease), box-shadow 0.25s var(--lt-ease), color 0.25s var(--lt-ease), translate 0.25s var(--lt-ease) !important;
    }
    .lt-top-btn { background: rgba(11, 16, 24, 0.7) !important; backdrop-filter: var(--lt-blur) !important; -webkit-backdrop-filter: var(--lt-blur) !important; }
    :is(.lt-top-btn, .lt-btn, .lt-link):hover:not(:disabled) {
      background: color-mix(in srgb, var(--lt-accent) 16%, rgba(255, 255, 255, 0.05)) !important;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 55%, transparent) !important;
      color: #fff !important; translate: 0 -1px;
    }
    :is(.lt-btn.primary, .lt-link.primary) {
      background: linear-gradient(135deg, color-mix(in srgb, var(--lt-accent) 34%, #0f1c2e), color-mix(in srgb, var(--lt-accent) 16%, #0a1220)) !important;
      color: #f5f9ff !important;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 58%, rgba(255, 255, 255, 0.2)), 0 10px 26px -12px color-mix(in srgb, var(--lt-accent) 68%, transparent) !important;
    }
    :is(.lt-btn.primary, .lt-link.primary):hover {
      background: linear-gradient(135deg, color-mix(in srgb, var(--lt-accent) 46%, #13253c), color-mix(in srgb, var(--lt-accent) 24%, #0d1a2c)) !important;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 78%, #ffffff), 0 14px 32px -12px color-mix(in srgb, var(--lt-accent) 78%, transparent) !important;
      color: #ffffff !important;
    }
    .lt-nav { border-top-color: rgba(255, 255, 255, 0.07) !important; padding-top: 12px !important; }
    #lt-dock { padding: 8px !important; }
    .lt-ep { border-radius: 8px !important; background: transparent !important; box-shadow: none !important; transition: background 0.25s var(--lt-ease), color 0.25s var(--lt-ease) !important; }
    .lt-ep:hover { background: rgba(255, 255, 255, 0.06) !important; }
    .lt-ep.active { background: rgba(255, 255, 255, 0.08) !important; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 35%, transparent) !important; }
    .lt-ep-bar { height: 2px !important; border-radius: 2px; left: 9px !important; right: 9px !important; bottom: 5px !important; }

    /* repères : étiquettes de verre, apparition en cascade, la fosse « respire » pendant le sondage */
    .lt-pin {
      height: 26px !important; border-radius: 7px !important; padding: 0 10px 0 9px !important; gap: 7px !important;
      background: rgba(9, 13, 20, 0.66) !important;
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.10), 0 10px 24px -12px rgba(0, 0, 0, 0.75) !important;
      backdrop-filter: saturate(160%) blur(14px) !important; -webkit-backdrop-filter: saturate(160%) blur(14px) !important;
      animation: ltPin 0.7s var(--lt-ease) both; animation-delay: calc(var(--i, 0) * 140ms + 250ms);
    }
    @keyframes ltPin { from { opacity: 0; scale: 0.9; } to { opacity: 1; scale: 1; } }
    .lt-pin-dot { box-shadow: 0 0 0 3px color-mix(in srgb, var(--lt-accent) 20%, transparent), 0 0 10px var(--lt-accent); }
    .lt-pin::after { bottom: -10px !important; height: 10px !important; background: linear-gradient(to bottom, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0.05)) !important; }
    .lt-pin-sub { color: rgba(226, 233, 242, 0.5) !important; }
    #lac-tour.lt-sounding .lt-pin.hot { box-shadow: 0 0 0 1px color-mix(in srgb, var(--lt-accent) 70%, transparent), 0 0 0 6px color-mix(in srgb, var(--lt-accent) 14%, transparent), 0 10px 24px -12px rgba(0, 0, 0, 0.75) !important; }
    #lac-tour.lt-sounding .lt-pin.hot .lt-pin-dot { animation: ltPing 1.1s ease-out infinite; }
    @keyframes ltPing { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--lt-accent) 70%, transparent); } 100% { box-shadow: 0 0 0 12px transparent; } }
    #lac-tour.lt-sounding #lt-gauge { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lt-accent) 40%, transparent) !important; }
  `;
  document.head.appendChild(style);

  const overlay = document.createElement('div');
  overlay.id = 'lac-tour';
  overlay.setAttribute('role', 'region');
  overlay.setAttribute('aria-label', 'Visite guidée du lac');
  overlay.innerHTML = `
    <div class="lt-vignette" aria-hidden="true"></div>
    <div id="lt-pins"></div>

    <header id="lt-topbar">
      <div class="lt-top-grp">
        <div class="lt-brand">
          <span class="lt-brand-kicker">Présentation interactive · 7 chapitres</span>
          <span class="lt-brand-name">Lac de Cazaux-Sanguinet</span>
        </div>
      </div>
      <div class="lt-top-grp">
        <button class="lt-top-btn" id="lt-replay" type="button">Rejouer</button>
        <button class="lt-top-btn close" id="lt-close" type="button" title="Quitter la visite (Échap)">Quitter · Échap</button>
      </div>
    </header>

    <section id="lt-card" aria-live="polite">
      <div class="lt-head">
        <div class="lt-head-l">
          <span id="lt-badge">Chapitre 1 / 7</span>
          <span id="lt-kicker"></span>
        </div>
        <span id="lt-clock">0,0 s / 68,0 s</span>
      </div>

      <h2 id="lt-title"></h2>
      <p id="lt-desc"></p>

      <div id="lt-gauge">
        <div class="lt-gauge-top">
          <span id="lt-gauge-lbl"></span>
          <span id="lt-gauge-val"></span>
        </div>
        <div class="lt-gauge-track"><div id="lt-gauge-fill"></div></div>
      </div>

      <div id="lt-metrics"></div>
      <div id="lt-chips"></div>
      <div id="lt-links"></div>

      <div class="lt-nav">
        <div class="lt-nav-grp">
          <button class="lt-btn" id="lt-prev" type="button">← Précédent</button>
          <button class="lt-btn" id="lt-play" type="button">Pause</button>
        </div>
        <button class="lt-btn primary" id="lt-next" type="button">Suivant →</button>
      </div>
    </section>

    <footer id="lt-dock">
      <div class="lt-ep-row" id="lt-ep-row">
        ${SCENES.map((s, idx) => `
          <button class="lt-ep" type="button" data-ep="${idx}">
            <span class="lt-ep-n">${String(idx + 1).padStart(2, '0')}</span>
            <span class="lt-ep-t">${s.shortLabel}</span>
            <span class="lt-ep-bar"></span>
          </button>
        `).join('')}
      </div>
    </footer>
  `;
  document.body.appendChild(overlay);

  const elTopbar = overlay.querySelector('#lt-topbar');
  const elCard = overlay.querySelector('#lt-card');
  const elDock = overlay.querySelector('#lt-dock');
  const elPins = overlay.querySelector('#lt-pins');
  const elBadge = overlay.querySelector('#lt-badge');
  const elKicker = overlay.querySelector('#lt-kicker');
  const elClock = overlay.querySelector('#lt-clock');
  const elTitle = overlay.querySelector('#lt-title');
  const elDesc = overlay.querySelector('#lt-desc');
  const elGauge = overlay.querySelector('#lt-gauge');
  const elGaugeLbl = overlay.querySelector('#lt-gauge-lbl');
  const elGaugeVal = overlay.querySelector('#lt-gauge-val');
  const elGaugeFill = overlay.querySelector('#lt-gauge-fill');
  const elMetrics = overlay.querySelector('#lt-metrics');
  const elChips = overlay.querySelector('#lt-chips');
  const elLinks = overlay.querySelector('#lt-links');
  const elPrev = overlay.querySelector('#lt-prev');
  const elPlay = overlay.querySelector('#lt-play');
  const elNext = overlay.querySelector('#lt-next');
  const elReplay = overlay.querySelector('#lt-replay');
  const elClose = overlay.querySelector('#lt-close');
  const epBtns = [...overlay.querySelectorAll('.lt-ep')];
  const epBars = epBtns.map(b => b.querySelector('.lt-ep-bar'));

  const setArcheo = on => {
    const cb = $('archeo');
    if (!cb || cb.checked === on) return;
    cb.checked = on;
    cb.dispatchEvent(new Event('change', { bubbles: true }));
  };

  let running = false;
  let paused = false;
  let elapsed = 0;
  let curIdx = -1;
  let saved = null;
  let activeCounters = [];
  let activePins = [];
  let lastTextSync = -1;
  let jumpBlend = null; // { fromPos, fromTgt, t0, dur }

  const camP = new THREE.Vector3();
  const camT = new THREE.Vector3();
  const pinProj = new THREE.Vector3();

  function setPins(list) {
    elPins.replaceChildren();
    activePins = [];
    if (!list || !list.length) return;
    for (const p of list) {
      const el = document.createElement('div');
      el.className = 'lt-pin';
      const dot = document.createElement('span');
      dot.className = 'lt-pin-dot';
      dot.setAttribute('aria-hidden', 'true');
      const lbl = document.createElement('span');
      lbl.textContent = p.label;
      el.append(dot, lbl);
      if (p.sub) {
        const sub = document.createElement('span');
        sub.className = 'lt-pin-sub';
        sub.textContent = p.sub;
        el.append(sub);
      }
      el.style.setProperty('--i', String(activePins.length));
      if (/^Fosse/.test(p.label)) el.classList.add('hot');
      elPins.append(el);
      activePins.push({ el, pos: new THREE.Vector3(p.x, p.y, p.z) });
    }
  }

  function updatePins() {
    if (!activePins.length) return;
    const w = window.innerWidth, h = window.innerHeight;
    const topRect = elTopbar.getBoundingClientRect();
    const cardRect = elCard.getBoundingClientRect();
    const dockRect = elDock.getBoundingClientRect();
    const blockedRects = [topRect, cardRect, dockRect];
    const placed = [];

    camera.updateMatrixWorld();
    for (const item of activePins) {
      pinProj.copy(item.pos).project(camera);
      const inFrustum = pinProj.z >= -1 && pinProj.z <= 1 && Math.abs(pinProj.x) <= 0.92 && pinProj.y >= -0.82 && pinProj.y <= 0.86;
      if (!inFrustum) {
        item.el.style.display = 'none';
        continue;
      }
      const sx = (pinProj.x * 0.5 + 0.5) * w;
      const sy = (-pinProj.y * 0.5 + 0.5) * h;

      // Évite de chevaucher un élément de HUD ou une autre pastille déjà affichée
      let collides = false;
      for (const r of blockedRects) {
        if (sx >= r.left - 58 && sx <= r.right + 58 && sy >= r.top - 10 && sy <= r.bottom + 30) {
          collides = true;
          break;
        }
      }
      if (!collides) {
        for (const p of placed) {
          if (Math.abs(sx - p.sx) < 142 && Math.abs(sy - p.sy) < 30) {
            collides = true;
            break;
          }
        }
      }
      if (collides) {
        item.el.style.display = 'none';
        continue;
      }
      placed.push({ sx, sy });
      item.el.style.display = 'inline-flex';
      item.el.style.translate = `${sx.toFixed(1)}px ${sy.toFixed(1)}px`;
      item.el.style.transform = 'translate(-50%, -100%)';
    }
  }

  function applySceneEffects(sc) {
    setExagBoost?.(0);
    setLakeOnly?.(false);
    setDryLakeFast?.(false);
    setSceneDecorVisible?.(true, sc.id === 'bourg');

    if (sc.id === 'lac') {
      setArcheo(false);
      if (saved) setExagDiscrete?.(saved.exag);
      setWaterStyle?.('hybrid', true);
      setClarity?.(0.72);
      setWire?.(0);
      setFillGlow?.(0);
      setWaterLevelFast?.(refNgf);
      setPhotoLandFast?.(0.35);
      applyHour?.(16.6);
    } else if (sc.id === 'fosse') {
      setArcheo(false);
      if (saved) setExagDiscrete?.(saved.exag);
      setPhotoLandFast?.(1);
      setWaterStyle?.('bathy', true);
      setClarity?.(0.22);
      setWire?.(0);
      setFillGlow?.(0);
      setWaterLevelFast?.(refNgf);
      applyHour?.(15.6);
    } else if (sc.id === 'gourgue') {
      setArcheo(false);
      if (saved) setExagDiscrete?.(Math.max(4, saved.exag));
      setPhotoLandFast?.(1);
      setWaterStyle?.('bathy', true);
      setClarity?.(0.86);
      setWire?.(0.12);
      setWaterLevelFast?.(refNgf);
      applyHour?.(15.0);
    } else if (sc.id === 'archeo') {
      setExagDiscrete?.(3);
      setPhotoLandFast?.(1);
      setFillGlow?.(0);
      setWaterLevelFast?.(refNgf);
      setWaterStyle?.('bathy', true);
      setClarity?.(0.98);
      setWire?.(0);
      setArcheo(true);
      applyHour?.(15.4);
    } else if (sc.id === 'baie') {
      if (saved) setExagDiscrete?.(saved.exag);
      setArcheo(false);
      setPhotoLandFast?.(1);
      setFillGlow?.(0);
      setWaterLevelFast?.(refNgf);
      setWaterStyle?.('hybrid', true);
      setClarity?.(0.72);
      setWire?.(0);
      applyHour?.(17.0);
    } else if (sc.id === 'bourg') {
      if (saved) setExagDiscrete?.(saved.exag);
      setArcheo(false);
      setPhotoLandFast?.(1);
      setFillGlow?.(0);
      setWaterLevelFast?.(refNgf);
      setWaterStyle?.('natural', true);
      setClarity?.(0.66);
      setWire?.(0);
      applyHour?.(18.1);
    } else {
      if (saved) setExagDiscrete?.(saved.exag);
      setArcheo(false);
      setPhotoLandFast?.(1);
      setFillGlow?.(0);
      setWaterLevelFast?.(refNgf);
      setWaterStyle?.(saved?.style || 'natural', true);
      setClarity?.(saved?.clarity ?? 0.62);
      setWire?.(0);
      applyHour?.(saved?.hour ?? 16.5);
    }
  }

  function enterScene(idx) {
    curIdx = idx;
    const sc = SCENES[idx];
    overlay.classList.remove('lt-sounding');
    // relance l'animation d'entrée de la carte et des repères à chaque chapitre
    elCard.classList.remove('lt-swap');
    void elCard.offsetWidth;
    elCard.classList.add('lt-swap');
    overlay.style.setProperty('--lt-accent', sc.accent);
    elBadge.textContent = `Chapitre ${idx + 1} / ${SCENES.length}`;
    elKicker.textContent = sc.kicker;
    elTitle.textContent = sc.title;
    elDesc.textContent = sc.desc;

    elPrev.disabled = idx === 0;
    elNext.textContent = idx === SCENES.length - 1 ? 'Explorer le lac' : 'Suivant →';

    epBtns.forEach((b, k) => {
      b.classList.toggle('active', k === idx);
      if (k === idx) b.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    });

    // Jauge en direct
    elGauge.classList.toggle('show', Boolean(sc.liveGauge));
    if (sc.liveGauge) {
      elGaugeLbl.textContent = sc.liveGauge.label;
      elGaugeFill.style.background = sc.liveGauge.tone || sc.accent;
    }

    // Métriques sobres
    elMetrics.replaceChildren();
    activeCounters = [];
    elMetrics.classList.toggle('show', sc.metrics.length > 0);
    for (const m of sc.metrics) {
      const box = document.createElement('div');
      box.className = 'lt-metric';
      const val = document.createElement('span');
      val.className = 'lt-metric-val';
      val.textContent = m.value || `${m.prefix || ''}0${m.suffix || ''}`;
      const lbl = document.createElement('span');
      lbl.className = 'lt-metric-lbl';
      lbl.textContent = m.label;
      box.append(val, lbl);
      elMetrics.append(box);
      if (typeof m.to === 'number') activeCounters.push({ el: val, spec: m });
    }

    // Puces simples (Chapitre 7)
    elChips.replaceChildren();
    elChips.classList.toggle('show', sc.chips.length > 0);
    for (const txt of sc.chips) {
      const sp = document.createElement('span');
      sp.className = 'lt-chip';
      sp.textContent = txt;
      elChips.append(sp);
    }

    // Liens d'accès directs aux modules
    elLinks.replaceChildren();
    elLinks.classList.toggle('show', sc.links.length > 0);
    for (const l of sc.links) {
      const a = document.createElement('a');
      a.className = l.primary ? 'lt-link primary' : 'lt-link';
      a.href = l.href;
      a.textContent = l.label;
      elLinks.append(a);
    }

    setPins(SCENE_PINS[sc.id] || null);
    applySceneEffects(sc);
  }

  function jumpToScene(idx) {
    const targetIdx = THREE.MathUtils.clamp(idx, 0, SCENES.length - 1);
    const sc = SCENES[targetIdx];
    jumpBlend = {
      fromPos: camera.position.clone(),
      fromTgt: controls.target.clone(),
      t0: performance.now(),
      dur: 650,
    };
    elapsed = sc.start + 0.01;
    curIdx = -1;
    lastTextSync = -1;
  }

  function step(dtMs) {
    if (!running) return false;
    const dt = Math.min(dtMs / 1000, 0.05);

    if (!paused) {
      elapsed += dt;
      if (elapsed >= DURATION_S) {
        elapsed = DURATION_S;
        end();
        return false;
      }
    }

    let idx = SCENES.length - 1;
    for (let k = 0; k < SCENES.length; k++) {
      if (elapsed < SCENES[k].end) { idx = k; break; }
    }
    if (idx !== curIdx) enterScene(idx);

    const sc = SCENES[idx];
    const localT = Math.min(1, Math.max(0, (elapsed - sc.start) / Math.max(0.01, sc.end - sc.start)));

    // Trajectoire continue avec garde au sol (+38 m min) et transition manuelle douce (650 ms)
    evalTimedSafe(CAM_KEYS, elapsed, 'pos', camP);
    evalTimedSafe(CAM_KEYS, elapsed, 'tgt', camT);
    if (typeof sampleGroundYAt === 'function') {
      const minCamY = Math.max(sampleGroundYAt(camP.x, camP.z), 0) + 38;
      if (camP.y < minCamY) camP.y = minCamY;
    }
    if (jumpBlend) {
      const ju = Math.min(1, (performance.now() - jumpBlend.t0) / jumpBlend.dur);
      const je = 1 - Math.pow(1 - ju, 3);
      camera.position.lerpVectors(jumpBlend.fromPos, camP, je);
      controls.target.lerpVectors(jumpBlend.fromTgt, camT, je);
      if (ju >= 1) jumpBlend = null;
    } else {
      camera.position.copy(camP);
      controls.target.copy(camT);
    }
    camera.lookAt(controls.target);
    updatePins();

    // Démonstrations visuelles en direct
    let gaugeFrac = 0;
    let gaugeText = '';

    if (sc.id === 'lac') {
      const p = Math.min(1, 0.35 + localT * 0.85);
      setPhotoLandFast?.(p);
    } else if (sc.id === 'fosse') {
      // 1) l'eau devient transparente  2) sondage : la profondeur défile jusqu'à 21,6 m pendant la plongée
      // 3) le relief se creuse (exagération) et les courbes de niveau s'allument  4) tout revient en douceur
      const sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
      setClarity?.(0.22 + 0.74 * sm(0.0, 0.3, localT));
      const dig = sm(0.28, 0.55, localT) * (1 - sm(0.82, 1.0, localT));
      setExagBoost?.(dig * 14.0);
      const wire = sm(0.22, 0.42, localT) * (1 - sm(0.86, 1.0, localT));
      setWire?.(wire * (0.42 + 0.12 * Math.sin(elapsed * 3.2)));
      setFillGlow?.(Math.sin(sm(0.3, 0.62, localT) * Math.PI) * 0.45);
      const depth = 21.6 * sm(0.18, 0.6, localT);
      gaugeFrac = depth / 21.6;
      gaugeText = `${nfTour(depth, 1)} m`;
      overlay.classList.toggle('lt-sounding', localT > 0.18 && localT < 0.66);
    } else if (sc.id === 'gourgue') {
      let downFrac = 0;
      if (localT < 0.50) {
        const u = localT / 0.50;
        downFrac = u * u * (3 - 2 * u);
      } else if (localT < 0.66) {
        downFrac = 1;
      } else {
        const u = (localT - 0.66) / 0.34;
        downFrac = 1 - u * u * (3 - 2 * u);
      }
      const curLevel = refNgf - (refNgf - 9.40) * downFrac;
      setWaterLevelFast?.(curLevel);
      setFillGlow?.(Math.sin(downFrac * Math.PI * 0.5) * 0.55);
      gaugeFrac = (curLevel - 9.40) / (refNgf - 9.40);
      gaugeText = `${nfTour(curLevel, 2)} m NGF`;
    }

    if (sc.liveGauge) {
      elGaugeFill.style.transform = `scaleX(${Math.max(0, Math.min(1, gaugeFrac)).toFixed(4)})`;
    }

    for (let k = 0; k < SCENES.length; k++) {
      const bar = epBars[k];
      if (!bar) continue;
      const frac = k < idx ? 1 : k > idx ? 0 : localT;
      bar.style.transform = `scaleX(${frac.toFixed(4)})`;
    }

    if (elapsed - lastTextSync > 0.05 || lastTextSync < 0) {
      lastTextSync = elapsed;
      if (sc.liveGauge) elGaugeVal.textContent = gaugeText;
      const countP = paused ? 1 : 1 - Math.pow(2, -9 * Math.min(1, localT * 2.2));
      for (const c of activeCounters) {
        const val = c.spec.to * countP;
        c.el.textContent = `${c.spec.prefix || ''}${nfTour(val, c.spec.dec || 0)}${c.spec.suffix || ''}`;
      }
      elClock.textContent = `${nfTour(elapsed, 1)} s / ${nfTour(DURATION_S, 1)} s`;
    }

    return true;
  }

  function begin() {
    if (running) return;
    document.body.classList.add('tour-on');
    onTourToggle?.(true);

    const ui = $('ui');
    saved = {
      archeo: Boolean($('archeo') && $('archeo').checked),
      uiOpen: Boolean(ui && !ui.classList.contains('collapsed')),
      style: getWaterStyle ? getWaterStyle() : 'natural',
      hour: getHour ? getHour() : 18.75,
      clarity: getClarity ? getClarity() : 0.62,
      wire: getWire ? getWire() : 0,
      ngf: getNgf ? getNgf() : refNgf,
      photoLand: getPhotoLand ? getPhotoLand() : 1,
      exag: getExag ? getExag() : 10,
      lakeOnly: getLakeOnly ? getLakeOnly() : false,
      dryLake: Boolean($('drylake') && $('drylake').checked),
    };
    if (saved.uiOpen) $('toggle-ui')?.click();
    $('archeo-card')?.classList.remove('open');

    camera.clearViewOffset();
    camera.updateProjectionMatrix();

    // Calage exact sur la vue courante du lac (zéro saut au démarrage)
    CAM_KEYS[0].pos.copy(camera.position);
    CAM_KEYS[0].tgt.copy(controls.target);

    running = true;
    paused = false;
    elapsed = 0;
    curIdx = -1;
    lastTextSync = -1;
    jumpBlend = null;
    elPlay.textContent = 'Pause';

    startBtn.classList.add('active');
    $('ui-a-tour')?.classList.add('active');
    overlay.classList.add('open');
    enterScene(0);
  }

  function end() {
    if (!running) return;
    running = false;
    jumpBlend = null;
    setPins(null);
    overlay.classList.remove('open', 'lt-sounding');
    document.body.classList.remove('tour-on');
    startBtn.classList.remove('active');
    $('ui-a-tour')?.classList.remove('active');
    onTourToggle?.(false);

    if (saved) {
      setFillGlow?.(0);
      setExagBoost?.(0);
      setLakeOnly?.(saved.lakeOnly);
      setDryLakeFast?.(saved.dryLake);
      setSceneDecorVisible?.(true);
      setPhotoLandFast?.(saved.photoLand);
      setExagDiscrete?.(saved.exag);
      restoreWaterLevel?.(saved.ngf);
      setArcheo(saved.archeo);
      setWaterStyle?.(saved.style, true);
      setClarity?.(saved.clarity);
      setWire?.(saved.wire);
      applyHour?.(saved.hour);
      if (saved.uiOpen && $('ui')?.classList.contains('collapsed')) $('toggle-ui')?.click();
      saved = null;
    }
    requestAnimationFrame(() => startBtn.focus({ preventScroll: true }));
  }

  startBtn.addEventListener('click', begin);
  elClose.addEventListener('click', end);
  elPlay.addEventListener('click', () => {
    paused = !paused;
    elPlay.textContent = paused ? 'Reprendre' : 'Pause';
  });
  elReplay.addEventListener('click', () => {
    paused = false;
    elPlay.textContent = 'Pause';
    jumpToScene(0);
  });
  elPrev.addEventListener('click', () => {
    if (curIdx > 0) jumpToScene(curIdx - 1);
  });
  elNext.addEventListener('click', () => {
    if (curIdx >= SCENES.length - 1) end();
    else jumpToScene(curIdx + 1);
  });
  epBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => jumpToScene(idx));
  });

  addEventListener('keydown', e => {
    if (!running) return;
    if (e.key === 'Escape') { e.preventDefault(); end(); }
    else if (e.code === 'Space') { e.preventDefault(); elPlay.click(); }
    else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (curIdx < SCENES.length - 1) jumpToScene(curIdx + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (curIdx > 0) jumpToScene(curIdx - 1);
    }
  });

  return {
    isActive: () => running,
    start: begin,
    step,
  };
};
