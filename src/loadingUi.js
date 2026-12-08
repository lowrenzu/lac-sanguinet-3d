// Écran d'ouverture (un seul écran, au design du portail : tools/loaderShellPlugin.mjs + src/loaderShell.css) : dessin vectoriel du lac (src/introMotionDesign.js, 0 WebGL, 0 animation en charge),
// suivi détaillé des étapes de chargement et fondu croisé direct vers la vue 3D (src/introSequence.js).
import { PARTS, getState, fraction, onProgress, request, applyDefaultChoices, allWantedDone } from './dataLoader.js';
import { LAKE_ZONES } from './lakeZones.js';
import { createIntroMotionDesign } from './introMotionDesign.js';
import { INTRO_GEO } from './introVectorData.js';
import { getProfileById, injectProfileStyles } from './lakeProfiles.js';

function getPortalHomepageLakeCameraState() {
  const svgEl = document.getElementById('portal-lake-svg');
  if (!svgEl) return null;
  const r = svgEl.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const fov = 40;
  const pxPerUnit = Math.min(r.width / INTRO_GEO.width, r.height / INTRO_GEO.height);
  const pxPerMetre = pxPerUnit * INTRO_GEO.scale;
  const wx = (INTRO_GEO.width / 2 - INTRO_GEO.ox) / INTRO_GEO.scale + INTRO_GEO.xmin;
  const wz = (INTRO_GEO.height / 2 - INTRO_GEO.oz) / INTRO_GEO.scale + INTRO_GEO.zmin;
  const dist = (window.innerHeight / 2) / (pxPerMetre * Math.tan((fov * Math.PI) / 360));
  return {
    pos: [wx, dist, wz + dist * 0.001],
    target: [wx, 0, wz],
    fov,
    exag: 1.0,
    offsetX: window.innerWidth / 2 - (r.left + r.width / 2),
    offsetY: window.innerHeight / 2 - (r.top + r.height / 2),
  };
}

const ZONE_WEIGHTS = {
  lac: { express: '1,9 Mo', hd: '+15 Mo HD après la crue' },
};

const mo = v => v.toLocaleString('fr-FR', { maximumFractionDigits: v < 10 ? 1 : 0 });

// Remplit <ul> avec une ligne par partie ; renvoie la fonction de mise à jour (branchée sur la progression)
export const mountPartsList = ul => {
  ul.textContent = '';
  const rows = PARTS.map(p => {
    const li = document.createElement('li');
    li.className = 'lp';
    const head = document.createElement('label');
    head.className = 'lp-head';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => request(p.id, box.checked));
    const name = document.createElement('span'); name.className = 'lp-name'; name.textContent = p.label;
    const size = document.createElement('span'); size.className = 'lp-size'; size.textContent = `${mo(p.mo)} Mo`;
    head.append(box, name, size);
    const desc = document.createElement('span'); desc.className = 'lp-desc'; desc.textContent = p.detail;
    const track = document.createElement('div'); track.className = 'lp-track';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', p.label);
    track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', '100');
    const bar = document.createElement('span'); bar.className = 'lp-bar'; track.append(bar);
    const pct = document.createElement('span'); pct.className = 'lp-pct';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Réessayer';
    retry.setAttribute('aria-label', 'Réessayer : ' + p.label);
    retry.onclick = () => request(p.id);
    li.append(head, desc, track, pct, retry);
    ul.append(li);
    return { p, li, box, bar, track, pct, retry };
  });
  const update = () => {
    for (const { p, li, box, bar, track, pct, retry } of rows) {
      const s = getState(p.id);
      retry.hidden = s.status !== 'error';
      const f = fraction(p.id);
      box.checked = s.wanted || s.status === 'done';
      box.disabled = Boolean(p.required) || s.status !== 'idle';
      bar.style.transform = `scaleX(${s.status === 'idle' && !s.wanted ? 0 : f})`;
      track.setAttribute('aria-valuenow', String(Math.round(f * 100)));
      li.dataset.status = s.status;
      pct.textContent = s.status === 'done' ? 'Chargé'
        : s.status === 'loading' ? `${Math.round(f * 100)} %`
        : s.status === 'error' ? 'Échec'
        : s.wanted ? 'En attente' : 'Non chargé';
    }
  };
  update();
  onProgress(update);
  return update;
};

// Résumé pour la section « Données » du panneau : « 42 % » tant que des parties facultatives chargent
export const mountSummary = el => {
  const upd = () => {
    let got = 0, total = 0, loading = false;
    let errors = 0;
    for (const p of PARTS) {
      const s = getState(p.id);
      if (p.required || !s.wanted || s.status === 'done') continue;
      if (s.status === 'error') { errors++; continue; }
      loading = true; got += s.got; total += s.total;
    }
    const percent = loading && total ? `${Math.round(Math.min(0.99, got / total) * 100)} %` : '';
    el.textContent = [percent, errors ? `${errors} en échec` : ''].filter(Boolean).join(' · ');
  };
  upd();
  onProgress(upd);
};

function injectHubLoadStyles() {
  if (document.getElementById('hub-load-css')) return;
  const st = document.createElement('style');
  st.id = 'hub-load-css';
  st.textContent = `
    html body #load {
      background:
        radial-gradient(70% 55% at 50% -10%, rgba(56, 132, 196, 0.22) 0%, transparent 70%),
        radial-gradient(60% 50% at 100% 100%, rgba(40, 70, 120, 0.12) 0%, transparent 70%),
        #05080d !important;
      overflow: hidden;
      justify-content: flex-end;
      align-items: center;
      padding: clamp(20px, 4vh, 44px) 16px max(22px, env(safe-area-inset-bottom));
    }
    /* même place et mêmes styles que #intro-title : le titre ne bouge pas quand la vue 3D prend le relais */
    html body #load .load-stage-head {
      position: absolute; left: 50%; top: 12.5%; width: min(92vw, 680px); z-index: 2;
      transform: translate(-50%, -50%);
      text-align: center; pointer-events: none;
      color: #f5f7fa; text-shadow: none;
    }
    html body #load #load-box {
      position: relative; z-index: 2; margin-top: auto;
      width: min(560px, calc(100vw - 24px)); padding: 16px 18px; border-radius: 12px;
      background: rgba(12, 17, 25, 0.72);
      backdrop-filter: saturate(160%) blur(18px); -webkit-backdrop-filter: saturate(160%) blur(18px);
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: 0 30px 80px -30px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.04);
      transition: opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1), transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
    }
    html body #load #load-box { overflow-y: auto; overscroll-behavior: contain; }
    html body #load :is(#load-box, #load-box *) { scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.16) transparent; }
    html body #load #load-box > * { flex-shrink: 0; }
    html body #load.exiting #load-box {
      opacity: 0; transform: translateY(12px) scale(0.985);
    }
    html body #load #load-spin { display: none !important; }
    html body #load .load-stages {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px 12px;
      margin: 10px 0 6px; padding: 9px 11px; border-radius: 10px;
      background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.07);
      list-style: none; font-size: 11px; line-height: 1.35;
    }
    html body #load .load-st {
      display: flex; align-items: center; gap: 6px; color: rgba(226, 233, 242, 0.44);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    html body #load .load-st-dot {
      width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0;
      background: rgba(226, 233, 242, 0.28);
    }
    html body #load .load-st[data-s="active"] { color: #f5f7fa; font-weight: 400; }
    html body #load .load-st[data-s="active"] .load-st-dot { background: #7dc4f2; }
    html body #load .load-st[data-s="done"] { color: rgba(95, 211, 160, 0.9); }
    html body #load .load-st[data-s="done"] .load-st-dot { background: #5fd3a0; }
    @media (max-width: 520px) {
      html body #load .load-stages { grid-template-columns: 1fr; }
    }
  `;
  document.head.appendChild(st);
}

export const initLoadScreen = ({ initialProfile = null, autoEnter = false, fixedEdition = null } = {}) => {
  applyDefaultChoices();
  const inlinePortal = document.getElementById('pt-inline-loader');
  const loadEl = document.getElementById('load');

  const BOOT_STAGES = [
    { id: 'download', label: 'Bathymétrie & relief IGN' },
    { id: 'terrain', label: 'Maillage 3D & relief du lac' },
    { id: 'buildings', label: 'Bâtiments & archéologie' },
    { id: 'ports', label: 'Ports & plages 3D' },
    { id: 'land', label: 'Routes & forêt des Landes' },
    { id: 'bourg', label: 'Bourg HD, Place du Marché & monuments' },
    { id: 'textures', label: 'Textures PBR, végétation & modèles 3D' },
    { id: 'shaders', label: 'Compilation shaders & préchauffage GPU' },
  ];

  // Mode intégré dans la homepage (index.html) : aucune page de loader séparée, jauge directement sur le portail
  // puis enchaînement immédiat sur l'animation 3D dans la même page.
  if (inlinePortal) {
    if (loadEl) {
      loadEl.hidden = true;
      loadEl.style.display = 'none';
      loadEl.classList.add('done');
    }
    const activeProf = getProfileById(fixedEdition || initialProfile || 'visite');
    const selectedProfileId = activeProf.id;
    const inlineFill = document.getElementById('pt-load-fill');
    const inlineMsg = document.getElementById('pt-load-msg');
    const inlinePct = document.getElementById('pt-load-pct');
    let dispFrac = 0.04;
    let currentStageIdx = 0;
    let ready = false;
    let entered = false;

    const setInlineBar = f => {
      dispFrac = Math.max(dispFrac, Math.min(1, f));
      if (inlineFill) inlineFill.style.transform = `scaleX(${dispFrac.toFixed(4)})`;
      if (inlinePct) inlinePct.textContent = `${Math.round(dispFrac * 100)} %`;
    };
    setInlineBar(0.04);

    const stopProgress = onProgress(() => {
      if (entered || ready) return;
      if (currentStageIdx === 0) {
        setInlineBar(0.04 + fraction('base') * 0.24);
        if (inlineMsg) inlineMsg.textContent = `${BOOT_STAGES[0].label}…`;
      }
    });

    return {
      setStage(stageId, detailText = null, frac = null) {
        if (entered) return;
        const idx = BOOT_STAGES.findIndex(s => s.id === stageId);
        if (idx >= 0) currentStageIdx = Math.max(currentStageIdx, idx);
        if (inlineMsg && !ready) {
          inlineMsg.textContent = idx >= 0 ? `${BOOT_STAGES[currentStageIdx].label}…` : (detailText || '');
        }
        if (typeof frac === 'number') setInlineBar(frac);
      },
      showDownloadError() {
        stopProgress();
        if (inlineMsg) inlineMsg.textContent = 'Chargement interrompu — cliquez pour réessayer';
        inlinePortal.classList.add('is-error');
        inlinePortal.onclick = () => window.location.reload();
      },
      sceneReady(cb) {
        if (entered) return;
        ready = true;
        entered = true;
        stopProgress();
        setInlineBar(1);
        if (inlineMsg) inlineMsg.textContent = 'Ouverture 3D…';
        const portalCamState = getPortalHomepageLakeCameraState();
        try { globalThis.__onPortalInline3DReady?.(); } catch {}
        cb(portalCamState, selectedProfileId);
      },
    };
  }

  // Écran écrit dans le HTML par tools/loaderShellPlugin.mjs (styles : src/loaderShell.css) : on le reprend tel quel
  const shell = loadEl.classList.contains('ld-shell');
  // Loader minimal (tools/loaderShellPlugin.mjs) : intitulés d'étape courts au lieu des messages techniques
  const minimal = loadEl.classList.contains('ld-minimal');
  if (!shell) injectHubLoadStyles();
  injectProfileStyles();

  const loadBox = document.getElementById('load-box');
  const msg = document.getElementById('load-msg');
  const pctEl = document.getElementById('load-pct');
  const metaEl = document.getElementById('load-meta');
  const zonesEl = document.getElementById('load-zones');
  const masterFill = document.getElementById('load-master-fill');
  const packSummary = document.getElementById('load-pack-summary');
  const detailsEl = document.getElementById('load-details');
  const spin = document.getElementById('load-spin');
  const btn = document.getElementById('load-enter');
  // le libellé seul change : la flèche du bouton (style du portail) reste
  const btnLabel = btn.querySelector('.ld-cta-label') || btn;
  const note = document.getElementById('load-note');
  mountPartsList(document.getElementById('load-parts'));

  // Titre (copie de #intro-title, une seule source pour les textes) + dessin vectoriel statique du lac
  if (!loadEl.querySelector('.load-stage-head')) {
    const stageHead = document.createElement('div');
    stageHead.className = 'load-stage-head';
    stageHead.setAttribute('aria-hidden', 'true');
    stageHead.innerHTML = document.getElementById('intro-title').innerHTML;
    loadEl.insertBefore(stageHead, loadEl.firstChild);
  }

  // En-tête compact d'ouverture directe (le choix des 4 espaces est désormais sur index.html)
  const activeProf = getProfileById(fixedEdition || initialProfile || 'visite');
  const selectedProfileId = activeProf.id;
  const userPickedProfile = Boolean(autoEnter || fixedEdition);

  const headTitle = document.documentElement.dataset.mod === 'conduire'
    ? 'Conduire sur le lac'
    : (fixedEdition || initialProfile)
      ? activeProf.title
      : 'Carte 3D du lac';
  const fixedHead = document.createElement('div');
  fixedHead.className = 'lp-fixed-head';
  fixedHead.style.setProperty('--p-accent', activeProf.accent);
  fixedHead.innerHTML = `
    <span class="lp-choice-ico" aria-hidden="true">${activeProf.icon}</span>
    <div style="min-width:0;flex:1">
      <div class="lp-fixed-sub">Ouverture directe</div>
      <div class="lp-choice-title">${headTitle}</div>
    </div>
    <a class="lp-back-portal" href="./index.html">← Portail</a>
  `;
  // L'écran du portail a sa propre barre (nom de l'espace + retour au portail)
  if (loadBox && !shell) loadBox.insertBefore(fixedHead, loadBox.firstChild);

  const stageEls = new Map();
  const staticStages = loadEl.querySelectorAll('.load-st[data-stage]');
  if (staticStages.length) {
    for (const li of staticStages) stageEls.set(li.dataset.stage, li);
  } else {
    const stageList = document.createElement('ul');
    stageList.className = 'load-stages';
    for (const st of BOOT_STAGES) {
      const li = document.createElement('li');
      li.className = 'load-st';
      li.dataset.s = st.id === 'download' ? 'active' : 'pending';
      li.innerHTML = `<span class="load-st-dot"></span><span>${st.label}</span>`;
      stageList.appendChild(li);
      stageEls.set(st.id, li);
    }
    const masterBar = masterFill?.parentElement;
    if (masterBar && masterBar.parentElement) {
      masterBar.parentElement.insertBefore(stageList, masterBar.nextSibling);
    }
  }

  let activeZone = LAKE_ZONES[0];
  let ready = false, enterCb = null, entered = false, autoTimer = 0;
  let dispFrac = 0.03, currentStageIdx = 0, currentStageText = 'Téléchargement bathymétrie & relief IGN…';
  let userBrowsingZones = false, userCustomizing = false;

  const setBarImmediate = f => {
    dispFrac = Math.max(dispFrac, Math.min(1, f));
    if (masterFill) masterFill.style.transform = `scaleX(${dispFrac.toFixed(4)})`;
    if (pctEl) pctEl.textContent = `${Math.round(dispFrac * 100)} %`;
  };
  setBarImmediate(0.03);

  const setStage = (stageId, detailText = null, frac = null) => {
    if (entered) return;
    const idx = BOOT_STAGES.findIndex(s => s.id === stageId);
    if (idx >= 0) {
      currentStageIdx = Math.max(currentStageIdx, idx);
      BOOT_STAGES.forEach((st, i) => {
        const el = stageEls.get(st.id);
        if (!el) return;
        el.dataset.s = i < currentStageIdx ? 'done' : i === currentStageIdx ? 'active' : 'pending';
      });
    }
    if (detailText) {
      currentStageText = minimal ? `${BOOT_STAGES[currentStageIdx].label}…` : detailText;
      if (msg && activeZone.id === 'lac' && !ready) msg.textContent = detailText;
    }
    if (typeof frac === 'number') setBarImmediate(frac);
  };

  const syncZoneUI = (z = activeZone) => {
    const target = z || activeZone;
    const w = ZONE_WEIGHTS[target.id] || ZONE_WEIGHTS.lac;
    if (target.id === 'lac') {
      const p = getProfileById(selectedProfileId);
      btn.style.setProperty('--cta-accent', p.accent);
      btnLabel.textContent = ready ? `Ouvrir · ${p.short}` : 'Chargement du lac…';
      btn.disabled = !ready;
      if (ready) msg.textContent = 'Lac prêt — ouverture…';
    } else {
      btn.style.setProperty('--cta-accent', '#38bdf8');
      btnLabel.textContent = `Ouvrir ${target.short} (${w.express})`;
      btn.disabled = false;
      msg.textContent = `${target.name} · ${target.sub}`;
    }
  };

  const openDirectZone = z => {
    if (entered) return;
    entered = true;
    clearTimeout(autoTimer);
    window.removeEventListener('keydown', onKey);
    loadEl.classList.add('exiting');
    hub.accelerateExit(z);
    setTimeout(() => { window.location.href = z.href; }, 220);
  };

  let hub = null;
  try {
    hub = createIntroMotionDesign({ container: loadEl });
  } catch {
    hub = { setHovered() {}, setSelected() {}, setProgress() {}, accelerateExit() {}, getCameraState: () => null, freeze() {}, dispose() {} };
  }

  // Masquer les puces de zones sur l'écran d'intro pour garder le lac filaire pur + options de données
  if (zonesEl) zonesEl.hidden = true;

  if (detailsEl) {
    detailsEl.addEventListener('toggle', () => {
      userCustomizing = detailsEl.open;
      if (userCustomizing) { clearTimeout(autoTimer); autoTimer = 0; }
      else if (ready && !userBrowsingZones && !entered) autoTimer = setTimeout(enter, 450);
    });
  }

  const onKey = e => {
    if (entered || e.target.closest?.('button,input,summary,a,select,textarea')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      if (activeZone.id !== 'lac') { e.preventDefault(); openDirectZone(activeZone); }
      else if (ready) { e.preventDefault(); enter(); }
    }
  };
  window.addEventListener('keydown', onKey);

  const enter = () => {
    if (entered) return;
    if (activeZone.id !== 'lac') { openDirectZone(activeZone); return; }
    if (!ready) return;
    entered = true;
    clearTimeout(autoTimer);
    window.removeEventListener('keydown', onKey);
    loadEl.classList.add('exiting');
    hub.accelerateExit(null);
    // Déclenche le lac 3D filaire immédiatement (16 ms) pour un vrai fondu croisé direct 2D -> 3D (0,75 s)
    setTimeout(() => {
      const state = hub.getCameraState ? hub.getCameraState() : null;
      if (hub.freeze) hub.freeze();
      enterCb(state, selectedProfileId);
      setTimeout(() => {
        if (hub.dispose) hub.dispose();
      }, 820);
    }, 16);
  };
  btn.addEventListener('click', enter);

  const update = () => {
    if (entered) return;
    const baseState = getState('base');
    const fBase = fraction('base');

    if (packSummary) {
      const wanted = PARTS.filter(p => getState(p.id).wanted || p.required);
      const done = wanted.filter(p => getState(p.id).status === 'done').length;
      packSummary.textContent = `${done}/${wanted.length} couches`;
    }
    if (metaEl) {
      const decorState = getState('decor');
      const totalGot = (baseState.got || 0) + (decorState?.got || 0);
      const totalExpected = Math.max(baseState.total || 2.2e6, 2.2e6) + (decorState?.got ? Math.max(decorState.total || 0, decorState.got) : 0);
      metaEl.textContent = `${mo(totalGot / 1e6)} / ${mo(totalExpected / 1e6)} Mo`;
    }

    if (!ready) {
      if (currentStageIdx === 0) {
        setBarImmediate(0.03 + fBase * 0.24);
        if (activeZone.id === 'lac') {
          msg.textContent = minimal
            ? `${BOOT_STAGES[0].label}…`
            : `Téléchargement données (${mo(baseState.got / 1e6)} Mo) — bathymétrie, relief & bâtiments…`;
        }
      } else if (activeZone.id === 'lac' && msg) {
        msg.textContent = currentStageText;
      }
      return;
    }

    for (const st of BOOT_STAGES) {
      const el = stageEls.get(st.id);
      if (el) el.dataset.s = 'done';
    }
    setBarImmediate(1);
    syncZoneUI(activeZone);
    if (userPickedProfile && !userBrowsingZones && !userCustomizing && !autoTimer) {
      autoTimer = setTimeout(enter, 16);
    }
  };
  const stopProgress = onProgress(update);
  update();

  return {
    setStage,
    showDownloadError() {
      stopProgress();
      window.removeEventListener('keydown', onKey);
      btn.removeEventListener('click', enter);
      msg.textContent = 'Les données du lac n’ont pas pu être chargées.';
      if (spin) spin.hidden = true;
      btn.disabled = false;
      btnLabel.textContent = 'Réessayer';
      btn.onclick = () => window.location.reload();
    },
    sceneReady(cb) {
      ready = true;
      enterCb = cb;
      if (spin) spin.hidden = true;
      btn.classList.add('ready');
      if (note) note.hidden = allWantedDone();
      syncZoneUI(activeZone);
      update();
    },
  };
};

// Pastille HUD flottante en haut au centre : indique en direct le chargement des couches HD
// (notamment Mairie, Église Saint-Sauveur & orthos HD) et confirme quand la version HD est prête.
export const mountHdHudBadge = () => {
  const pill = document.createElement('div');
  pill.id = 'hd-load-pill';
  pill.setAttribute('role', 'status');
  pill.setAttribute('aria-live', 'polite');
  pill.innerHTML =
    '<span class="hd-dot" aria-hidden="true"></span>' +
    '<div class="hd-txt"><span class="hd-main">Chargement HD…</span><span class="hd-sub"></span></div>' +
    '<span class="hd-pct"></span>' +
    '<div class="hd-bar"><i class="hd-bar-fill"></i></div>';
  document.body.appendChild(pill);

  const mainEl = pill.querySelector('.hd-main');
  const subEl = pill.querySelector('.hd-sub');
  const pctEl = pill.querySelector('.hd-pct');
  const fillEl = pill.querySelector('.hd-bar-fill');

  let wasLoading = false;
  let hideTimer = 0;

  const update = () => {
    // Ne pas afficher par-dessus l'écran de chargement initial
    const loadEl = document.getElementById('load');
    if (loadEl && !loadEl.classList.contains('exiting') && !loadEl.hidden && getComputedStyle(loadEl).display !== 'none') {
      pill.classList.remove('visible');
      return;
    }

    const optWanted = PARTS.filter(p => !p.required && getState(p.id).wanted);
    if (!optWanted.length) {
      pill.classList.remove('visible');
      return;
    }

    const loading = optWanted.filter(p => getState(p.id).status === 'loading');
    const pending = optWanted.filter(p => getState(p.id).status === 'idle');
    const doneCount = optWanted.filter(p => getState(p.id).status === 'done').length;

    let gotBytes = 0, totalBytes = 0;
    for (const p of optWanted) {
      const s = getState(p.id);
      const tot = Math.max(s.total, p.mo * 1e6);
      totalBytes += tot;
      gotBytes += s.status === 'done' ? tot : Math.min(s.got, tot * 0.99);
    }
    const pct = totalBytes > 0 ? Math.min(99, Math.round((gotBytes / totalBytes) * 100)) : 0;

    if (loading.length || pending.length) {
      wasLoading = true;
      clearTimeout(hideTimer);
      pill.classList.remove('done');
      pill.classList.add('visible');
      const cur = loading[0] || pending[0];
      const decorPending = getState('decor').wanted && getState('decor').status !== 'done';
      mainEl.textContent = `Chargement HD (${doneCount}/${optWanted.length})`;
      subEl.textContent = decorPending && cur.id === 'decor'
        ? 'Mairie, Église & décors 3D HD…'
        : `${cur.label}…`;
      pctEl.textContent = `${pct} %`;
      fillEl.style.transform = `scaleX(${Math.max(0.04, pct / 100).toFixed(3)})`;
    } else if (doneCount < optWanted.length) {
      clearTimeout(hideTimer);
      pill.classList.remove('done');
      pill.classList.add('visible');
      mainEl.textContent = 'Chargement HD incomplet';
      subEl.textContent = 'Réessayer dans le panneau Données';
      pctEl.textContent = doneCount + '/' + optWanted.length;
      fillEl.style.transform = 'scaleX(' + doneCount / optWanted.length + ')';
    } else if (wasLoading) {
      wasLoading = false;
      pill.classList.add('visible', 'done');
      mainEl.textContent = 'Version HD chargée';
      subEl.textContent = 'Mairie, Église & photos HD prêts';
      pctEl.textContent = '✓';
      fillEl.style.transform = 'scaleX(1)';
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { pill.classList.remove('visible'); }, 4500);
    }
  };

  onProgress(update);
  // Réévalue dès que l'écran d'intro disparaît
  const loadEl = document.getElementById('load');
  if (loadEl) {
    const moObs = new MutationObserver(update);
    moObs.observe(loadEl, { attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  update();
  return { el: pill, update };
};
