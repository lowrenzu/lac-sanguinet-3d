import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';
import './guideTerrain.css';
import './buttonSystem.css';
import './uiTest.js';
import { createWoodlandValley, CHAPTER_POSES } from './woodlandValleyScene.js';
import { createScrollMeshSurvey } from './scrollMeshSurvey.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const valley = createWoodlandValley({
  canvas: document.getElementById('valley-canvas'),
  reducedMotion,
});

const COMPANION_SVG = {
  pirogue: {
    title: 'Profil compagnon · Coupe longitudinale',
    scale: 'Échelle 1:50',
    outer: 'M16 52 Q92 22 180 26 Q270 30 344 50 Q282 64 180 65 Q82 64 16 52 Z',
    mesh: 'M56 39 L96 61 M96 31 L138 64 M138 27 L180 65 M180 26 L224 64 M224 29 L268 62 M268 35 L312 56 M40 48 L322 48',
  },
  pin: {
    title: 'Profil compagnon · Silhouette & couronne',
    scale: 'Échelle 1:250',
    outer: 'M172 67 L174 36 C134 38 118 24 140 16 C152 8 206 7 220 17 C242 25 224 39 186 36 L188 67 Z',
    mesh: 'M180 10 L180 67 M142 24 L218 24 M154 15 L206 34 M206 15 L154 34 M174 44 L186 52 M186 44 L174 52',
  },
  rocher: {
    title: 'Profil compagnon · Relevé photogrammétrique',
    scale: 'Échelle 1:20',
    outer: 'M72 64 L88 34 L132 18 L194 14 L248 26 L284 46 L276 64 Z',
    mesh: 'M88 34 L162 42 L132 18 M132 18 L194 14 L162 42 M194 14 L224 44 L248 26 M162 42 L224 44 L276 64 M72 64 L162 42 L144 64 M224 44 L284 46',
  },
};

const figCaption = document.getElementById('survey-fig');
const specLatin = document.getElementById('survey-latin');
const surveyRange = document.getElementById('survey-range');
const surveyPct = document.getElementById('survey-pct');
const companionFig = document.getElementById('companion-fig');
const compTitle = document.getElementById('companion-title');
const compScale = document.getElementById('companion-scale');
const compSolid = document.getElementById('companion-solid-path');
const compWireOuter = document.getElementById('companion-wire-outer');
const compWireMesh = document.getElementById('companion-wire-mesh');

const survey = createScrollMeshSurvey({
  canvas: document.getElementById('survey-canvas'),
  container: document.getElementById('survey-art'),
  reducedMotion,
  onSpecimenChange: (spec) => {
    if (figCaption) figCaption.textContent = spec.fig;
    if (specLatin) specLatin.textContent = spec.latin;
    const svg = COMPANION_SVG[spec.id] || COMPANION_SVG.pirogue;
    if (compTitle) compTitle.textContent = svg.title;
    if (compScale) compScale.textContent = svg.scale;
    if (compSolid) compSolid.setAttribute('d', svg.outer);
    if (compWireOuter) compWireOuter.setAttribute('d', svg.outer);
    if (compWireMesh) compWireMesh.setAttribute('d', svg.mesh);
  },
});

const heroEl = document.getElementById('hero');
const surveySec = document.getElementById('releve');
const clearingEl = document.getElementById('clairiere');
const footerEl = document.getElementById('horizon');
const dockLinks = [...document.querySelectorAll('.dock a[data-chapter]')];
const camBtns = [...document.querySelectorAll('.cam-pills button[data-pose]')];

let manualCameraLock = false;
let manualSurveyLock = false;

const clamp01 = v => Math.max(0, Math.min(1, v));

function updateFromScroll(snap = false) {
  const vh = window.innerHeight || 1;

  // 1. Progression du scan topologique (formule exacte scroll-mesh-survey)
  if (surveySec && !manualSurveyLock) {
    const r = surveySec.getBoundingClientRect();
    const prog = clamp01((vh - r.top) / (vh + r.height));
    survey.setProgress(prog, true);
    const pct = Math.round(prog * 100);
    if (surveyRange) surveyRange.value = String(pct);
    if (surveyPct) surveyPct.textContent = `${pct} %`;
    if (companionFig) companionFig.style.setProperty('--scan-pos', `${pct}%`);
  }

  // 2. Chorégraphie des 3 poses caméra (woodland-chapter-cameras)
  if (!manualCameraLock) {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    const globalP = clamp01(window.scrollY / maxScroll) * (CHAPTER_POSES.length - 1);
    valley.setChapterProgress(globalP, snap);

    const activeIdx = Math.round(globalP);
    camBtns.forEach((b, i) => b.classList.toggle('active', i === activeIdx));
  }

  // 3. Synchronisation du dock aria-current="location"
  const sections = [
    { id: 'hero', el: heroEl },
    { id: 'releve', el: surveySec },
    { id: 'clairiere', el: clearingEl },
    { id: 'horizon', el: footerEl },
  ];
  let currentId = 'hero';
  for (const s of sections) {
    if (s.el && s.el.getBoundingClientRect().top <= vh * 0.45) currentId = s.id;
  }
  for (const a of dockLinks) {
    if (a.dataset.chapter === currentId) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  }
}

window.addEventListener('scroll', () => {
  manualCameraLock = false;
  manualSurveyLock = false;
  updateFromScroll(false);
}, { passive: true });

window.addEventListener('resize', () => updateFromScroll(false), { passive: true });

// Deep links : snap immédiat sur la pose cible
function handleHash() {
  const hash = window.location.hash.replace('#', '');
  const idx = CHAPTER_POSES.findIndex(p => p.id === hash);
  if (idx >= 0) {
    valley.setChapterProgress(idx, true);
    camBtns.forEach((b, i) => b.classList.toggle('active', i === idx));
  }
}
window.addEventListener('hashchange', handleHash);

// Sélecteur direct des 3 caméras de chapitre
camBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.pose);
    manualCameraLock = true;
    valley.setChapterProgress(idx, reducedMotion);
    camBtns.forEach((b, i) => b.classList.toggle('active', i === idx));
  });
});

// Sélecteur des 3 spécimens 3D (Pirogue / Pin maritime / Rocher)
const specBtns = [...document.querySelectorAll('.spec-tabs button[data-spec]')];
specBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    specBtns.forEach(b => b.classList.toggle('active', b === btn));
    survey.selectSpecimen(btn.dataset.spec);
  });
});

// Curseur range manuel synchronisé avec le scan filaire + figure SVG
surveyRange?.addEventListener('input', () => {
  manualSurveyLock = true;
  const pct = Number(surveyRange.value);
  survey.setProgress(pct / 100, true);
  if (surveyPct) surveyPct.textContent = `${pct} %`;
  if (companionFig) companionFig.style.setProperty('--scan-pos', `${pct}%`);
});

// Bouton Pause / Lecture (WCAG 2.2.2 : sans aria-pressed puisque le libellé alterne)
let isPaused = false;
const pauseBtn = document.getElementById('btn-pause-motion');
pauseBtn?.addEventListener('click', () => {
  isPaused = !isPaused;
  valley.setPaused(isPaused);
  survey.setPaused(isPaused);
  pauseBtn.textContent = isPaused ? 'Lecture' : 'Pause';
});

// État initial (deep link prioritaire)
handleHash();
updateFromScroll(true);
