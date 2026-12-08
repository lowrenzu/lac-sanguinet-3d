// Choix de chargement au démarrage (portail → carte « Sanguinet 3D »).
// Le portail enregistre les cases cochées ; main.js les relit au lancement et ne charge que ce qui est coché.
// Poids = téléchargement compressé mesuré le 08/12/2026 (arrondi) ; la scène en mémoire GPU pèse davantage.
// Les photos IGN ne sont plus proposées ni chargées : le sol utilise les textures d'herbe.
import { Group } from 'three';

const KEY = 'sanguinet.loadOptions.v1';

export const LOAD_OPTION_DEFS = Object.freeze([
  { id: 'lac', label: 'Le lac', hint: 'Eau, bathymétrie et relief du fond', mb: 5, locked: true },
  { id: 'terre', label: 'La terre', hint: 'Sol et textures d’herbe, sans photos IGN', mb: 4 },
  { id: 'routes', label: 'Routes, chemins et pistes cyclables', hint: 'Voirie, trottoirs, pistes', mb: 2 },
  { id: 'batiments', label: 'Immeubles, maisons et commerces', hint: 'Bourg HD, quartiers, monuments, ports', mb: 35 },
  { id: 'arbres', label: 'Arbres', hint: 'Pins, chênes, forêt des Landes', mb: 4 },
  { id: 'vegetation', label: 'Végétation', hint: 'Herbes, oyats, roseaux (avec les arbres)', mb: 1, parent: 'arbres' },
  { id: 'decors', label: 'Décors divers et vie', hint: 'Mobilier, pontons, plages, parcs, repères', mb: 12 },
]);

export const DEFAULT_LOAD_OPTIONS = Object.freeze({
  lac: true, terre: false, routes: false, batiments: false, arbres: false, vegetation: false, decors: false,
});

const ALL_ON = Object.freeze({ lac: true, terre: true, routes: true, batiments: true, arbres: true, vegetation: true, decors: true });

/** Cases cochées. `?load=all` (adresse de la page) charge tout, pour les tests. */
export function readLoadOptions() {
  try {
    if (new URLSearchParams(location.search).get('load') === 'all') return { ...ALL_ON };
  } catch {}
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
  const o = { ...DEFAULT_LOAD_OPTIONS };
  if (saved && typeof saved === 'object') for (const k of Object.keys(o)) if (typeof saved[k] === 'boolean') o[k] = saved[k];
  o.lac = true;
  if (!o.arbres) o.vegetation = false;
  return o;
}

export function saveLoadOptions(o) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {}
}

/** Poids total (Mo) des cases cochées. */
export const loadOptionsMb = o => LOAD_OPTION_DEFS.reduce((s, d) => s + (o[d.id] ? d.mb : 0), 0);

/**
 * Couche « vide » : remplace la fabrique d'une couche non cochée. Expose un groupe vide (root), une promesse
 * déjà résolue (ready), des tableaux vides (colliders…) et accepte tout appel de méthode sans rien faire.
 */
// Valeur « vide » universelle : appelable, itérable (0 élément), accepte toute propriété, ne fait rien.
const makeNoop = () => {
  const fn = function () {};
  const self = new Proxy(fn, {
    get: (t, k) => {
      if (k === Symbol.iterator) return function* () {};
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'then' || typeof k === 'symbol') return undefined;
      if (k === 'length') return 0;
      if (k === 'ready') return Promise.resolve();
      return self;
    },
    apply: () => self,
    construct: () => self,
  });
  return self;
};
const NOOP = makeNoop();
export function makeNullLayer() {
  const root = new Group();
  root.name = 'CoucheNonChargee';
  const base = { root, ready: Promise.resolve(), colliders: [], trees: [], items: [], sites: [] };
  return new Proxy(base, {
    get: (t, k) => (k in t ? t[k] : (typeof k === 'symbol' || k === 'then' ? undefined : NOOP)),
    set: (t, k, v) => { t[k] = v; return true; },
  });
}