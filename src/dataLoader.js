import { Cache } from 'three';
Cache.enabled = true;
import { GZ_DATA_RE, gunzipIfNeeded } from './maquettePerf.js';

// Chargement par parties : la « base » du lac (≈ 11,5 Mo) s'affiche d'abord, le reste arrive ensuite selon les choix
// du visiteur (écran de chargement, puis section « Données » du panneau). Tailles en Mo = poids réel transféré
// (grilles .bin et gros JSON en .gz, photos en WebP) : elles servent de dénominateur au pourcentage tant que la taille exacte
// n'est pas connue. À mettre à jour si les fichiers de public/data changent beaucoup.
export const PARTS = [
  { id: 'base', label: 'Base Express du lac', detail: 'Relief 10 m, vallée de la Gourgue, aperçu aérien', mo: 2.2, required: true },
  { id: 'sang', label: 'Sanguinet et ports', detail: 'Photo haute définition : Beau Rivage, Pavillon, Estey', mo: 6.8 },
  { id: 'decor', label: 'Décors 3D & Monuments HD', detail: 'Mairie, Église Saint-Sauveur, Av. des Grands Lacs, plages, pirogues & pontons', mo: 19.1 },
  { id: 'detail', label: 'Profondeurs détaillées', detail: 'Grille de 5 m sur tout le lac', mo: 2.3 },
  { id: 'photo', label: 'Photo haute définition du lac', detail: 'Vue aérienne large + rives et forêt à 0,5 m', mo: 13.5 },
  { id: 'nord', label: 'Nord du lac', detail: 'Photo haute définition de Cazaux', mo: 1.3 },
  { id: 'sud', label: 'Sud du lac', detail: 'Photo haute définition de Navarrosse et Ispe', mo: 4 },
];

const st = Object.fromEntries(PARTS.map(p => [p.id, {
  got: 0, total: p.mo * 1e6, status: p.required ? 'loading' : 'idle', wanted: Boolean(p.required),
}]));
const subs = new Set();
let raf = 0;
const emit = () => {
  if (raf) return;
  raf = setTimeout(() => { raf = 0; subs.forEach(f => f()); }, 60);
};
export const onProgress = f => { subs.add(f); return () => subs.delete(f); };
export const getState = id => st[id];
export const fraction = id => {
  const s = st[id];
  return s.status === 'done' ? 1 : Math.min(0.99, s.got / Math.max(s.total, 1));
};

// ---------- téléchargement suivi (grilles .bin servies en .gz, décompressées ici)
const readTracked = async (r, part) => {
  const s = st[part];
  const chunks = [];
  let n = 0;
  if (r.body) {
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      n += value.length;
      s.got += value.length;
      if (s.got > s.total) s.total = s.got * 1.02;
      emit();
    }
  } else {
    const b = new Uint8Array(await r.arrayBuffer());
    chunks.push(b); n = b.length; s.got += n;
    emit();
  }
  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
};
// Même usage que fetch() : renvoie une Response (.json(), .arrayBuffer(), .blob()). `part` = partie suivie.
// Les GLB sont dédupliqués : un même fichier demandé par plusieurs modules (fetchT ou GLTFLoader) n'est téléchargé qu'une fois.
const GLB_RE = /\.glb(\?|$)/i;
const glbInflight = new Map();
const fetchTRaw = async (url, part) => {
  const gz = GZ_DATA_RE.test(url) && typeof DecompressionStream !== 'undefined';
  let r = gz ? await fetch(`${url}.gz`) : null;
  if (!r || !r.ok) r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  return gunzipIfNeeded(await readTracked(r, part));
};
export const fetchT = async (url, part = 'base') => {
  if (GLB_RE.test(url)) {
    const key = `file:${url}`;
    let bytes = Cache.get(key);
    if (bytes === undefined) {
      let p = glbInflight.get(url);
      if (!p) {
        p = fetchTRaw(url, part).then(b => {
          const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
          Cache.add(key, ab);
          return ab;
        }).finally(() => glbInflight.delete(url));
        glbInflight.set(url, p);
      }
      bytes = await p;
    }
    return new Response(bytes);
  }
  return new Response(await fetchTRaw(url, part));
};

// ---------- file d'attente des parties facultatives (jusqu'à 2 téléchargements simultanés)
const apply = {};
let baseDone = false;
let paused = false;
const resumeWaiters = [];
let activeWorkers = 0;
const MAX_CONCURRENT = 2;

export const registerAppliers = map => Object.assign(apply, map);
export const waitUnpaused = () => (paused ? new Promise(r => resumeWaiters.push(r)) : Promise.resolve());
export const markDone = id => {
  const s = st[id];
  s.status = 'done'; s.total = Math.max(s.got, 1);
  emit();
};
const runWorker = async () => {
  activeWorkers++;
  try {
    for (;;) {
      if (paused) break;
      const next = PARTS.find(p => !p.required && st[p.id].wanted && st[p.id].status === 'idle');
      if (!next) break;
      st[next.id].status = 'loading';
      emit();
      try {
        await apply[next.id]();
        markDone(next.id);
      } catch (e) {
        console.warn(`[chargement] ${next.id} : échec`, e);
        st[next.id].status = 'error';
        emit();
      }
    }
  } finally {
    activeWorkers--;
  }
};
const pump = () => {
  if (!baseDone || paused) return;
  while (activeWorkers < MAX_CONCURRENT) {
    const hasIdle = PARTS.some(p => !p.required && st[p.id].wanted && st[p.id].status === 'idle');
    if (!hasIdle) break;
    runWorker();
  }
};
export const setPaused = v => {
  paused = Boolean(v);
  if (!paused) {
    while (resumeWaiters.length) resumeWaiters.shift()();
    pump();
  }
};
export const baseReady = () => { baseDone = true; markDone('base'); pump(); };
// Demande (ou retire la demande de) une partie facultative ; ne peut plus être annulée une fois commencée
export const request = (id, wanted = true) => {
  const s = st[id];
  if (!s) return;
  if (s.status === 'error' && wanted) {
    s.status = 'idle';
    s.got = 0;
  }
  if (s.status !== 'idle') return;
  s.wanted = wanted;
  emit();
  if (wanted) pump();
};

// Réglage par défaut : l'image IGN étant à 0 % au départ, aucune dalle orthophoto (sang/photo/nord/sud = 25,6 Mo)
// n'est pré-téléchargée tant que le visiteur n'active pas les curseurs Photo IGN ou ne les coche pas dans « Données ».
export const applyDefaultChoices = () => {
  const c = navigator.connection;
  const light = Boolean(c && (c.saveData || /(^|-)2g$|3g/.test(c.effectiveType || ''))) || matchMedia('(max-width: 640px)').matches;
  for (const p of PARTS) {
    if (!p.required) st[p.id].wanted = !light && (p.id === 'decor' || p.id === 'detail');
  }
  emit();
};
export const allWantedDone = () => PARTS.every(p => p.required || !st[p.id].wanted || st[p.id].status === 'done' || st[p.id].status === 'error');
