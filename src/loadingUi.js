// Écran d'ouverture : dessin vectoriel statique du lac (src/introMotionDesign.js, 0 WebGL, 0 animation en charge),
// suivi détaillé des étapes de chargement et fondu croisé direct vers la vue 3D (src/introSequence.js).
import { PARTS, getState, fraction, onProgress, request, applyDefaultChoices, allWantedDone } from './dataLoader.js';
import { LAKE_ZONES } from './lakeZones.js';
import { createIntroMotionDesign } from './introMotionDesign.js';
import { LAKE_PROFILES, getProfileById, injectProfileStyles, openGamesHubModal } from './lakeProfiles.js';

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
      background: #060f1a !important;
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
      color: #f0f6fc; text-shadow: 0 4px 28px rgba(0, 0, 0, 0.65);
    }
    html body #load #load-box {
      position: relative; z-index: 2; margin-top: auto;
      width: min(560px, calc(100vw - 24px)); padding: 15px 18px; border-radius: 16px;
      background: var(--glass-bg-strong);
      backdrop-filter: blur(22px) saturate(155%); -webkit-backdrop-filter: blur(22px) saturate(155%);
      border: 1px solid rgba(255, 255, 255, 0.10);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      transition: opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1), transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
    }
    html body #load #load-box { overflow-y: auto; overscroll-behavior: contain; }
    html body #load :is(#load-box, #load-box *) { scrollbar-width: thin; scrollbar-color: rgba(186, 230, 253, 0.28) transparent; }
    html body #load #load-box > * { flex-shrink: 0; }
    html body #load.exiting #load-box {
      opacity: 0; transform: translateY(12px) scale(0.985);
    }
    html body #load #load-spin { display: none !important; }
    html body #load .load-stages {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px 12px;
      margin: 10px 0 4px; padding: 8px 10px; border-radius: 11px;
      background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.06);
      list-style: none; font-size: 11px; line-height: 1.3;
    }
    html body #load .load-st {
      display: flex; align-items: center; gap: 6px; color: rgba(186, 214, 240, 0.48);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    html body #load .load-st-dot {
      width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0;
      background: rgba(148, 163, 184, 0.35);
    }
    html body #load .load-st[data-s="active"] { color: #e0f2fe; font-weight: 500; }
    html body #load .load-st[data-s="active"] .load-st-dot { background: #38bdf8; }
    html body #load .load-st[data-s="done"] { color: rgba(134, 239, 172, 0.88); }
    html body #load .load-st[data-s="done"] .load-st-dot { background: #4ade80; }
    @media (max-width: 520px) {
      html body #load .load-stages { grid-template-columns: 1fr; }
    }
  `;
  document.head.appendChild(st);
}

export const initLoadScreen = ({ initialProfile = null, autoEnter = false } = {}) => {
  applyDefaultChoices();
  injectHubLoadStyles();
  injectProfileStyles();

  const loadEl = document.getElementById('load');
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
  const note = document.getElementById('load-note');
  mountPartsList(document.getElementById('load-parts'));

  // Titre (copie de #intro-title, une seule source pour les textes) + dessin vectoriel statique du lac
  const stageHead = document.createElement('div');
  stageHead.className = 'load-stage-head';
  stageHead.setAttribute('aria-hidden', 'true');
  stageHead.innerHTML = document.getElementById('intro-title').innerHTML;
  loadEl.insertBefore(stageHead, loadEl.firstChild);

  // Grille des 4 profils d'accès au lac (Tourisme · Habitants · Spécialistes CRESS/AAPPMA · Jeux / Animations / Tests)
  let selectedProfileId = initialProfile && LAKE_PROFILES.some(p => p.id === initialProfile) ? initialProfile : 'touriste';
  let userPickedProfile = Boolean(autoEnter);

  const kicker = document.createElement('div');
  kicker.className = 'lp-welcome-kicker';
  kicker.innerHTML = '<span>Choisissez votre utilisation du lac</span><span style="opacity:0.72;font-weight:300;letter-spacing:0.04em;text-transform:none">Lac 3D · sans surcharge urbaine</span>';

  const grid = document.createElement('div');
  grid.className = 'lp-welcome-grid';
  grid.setAttribute('role', 'radiogroup');
  grid.setAttribute('aria-label', 'Profil d’utilisation de la carte 3D du lac');

  const launchTourAfterEnter = () => {
    selectedProfileId = 'touriste';
    const triggerTour = () => {
      if (!document.getElementById('lac-tour')?.classList.contains('open')) {
        document.getElementById('btn-tour')?.click();
      }
    };
    const obs = new MutationObserver(() => {
      if (!document.body.classList.contains('intro')) {
        obs.disconnect();
        setTimeout(triggerTour, 260);
      }
    });
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    if (ready) enter();
    else {
      userPickedProfile = true;
      if (msg) msg.textContent = 'Ouverture de la visite guidée dès que le lac est prêt…';
    }
  };

  const profileButtons = [];
  for (const p of LAKE_PROFILES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `lp-choice${p.id === selectedProfileId ? ' selected' : ''}`;
    card.style.setProperty('--p-accent', p.accent);
    card.dataset.profile = p.id;
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', String(p.id === selectedProfileId));
    card.innerHTML = `
      <div class="lp-choice-head">
        <span class="lp-choice-ico" aria-hidden="true">${p.icon}</span>
        <span class="lp-choice-title">${p.title}</span>
      </div>
      <div class="lp-choice-desc">${p.desc}</div>
      <div class="lp-choice-tags">${p.tags.map(t => `<span>${t}</span>`).join('')}</div>
    `;
    card.addEventListener('mouseenter', () => btn?.style.setProperty('--cta-accent', p.accent));
    card.addEventListener('mouseleave', () => btn?.style.setProperty('--cta-accent', getProfileById(selectedProfileId).accent));
    card.addEventListener('click', () => {
      selectedProfileId = p.id;
      for (const b of profileButtons) {
        const on = b.dataset.profile === selectedProfileId;
        b.classList.toggle('selected', on);
        b.setAttribute('aria-checked', String(on));
      }
      syncZoneUI(activeZone);
      if (p.id === 'projet') {
        openGamesHubModal({
          onEnterLake: () => {
            if (ready) enter();
            else {
              userPickedProfile = true;
              if (msg) msg.textContent = `${p.title} sélectionné — ouverture dès que le lac est prêt…`;
            }
          },
          onStartTour: launchTourAfterEnter,
        });
        return;
      }
      userPickedProfile = true;
      if (ready) enter();
      else if (msg) msg.textContent = `${p.title} sélectionné — ouverture dès que le lac est prêt…`;
    });
    grid.appendChild(card);
    profileButtons.push(card);
  }
  if (loadBox) {
    loadBox.insertBefore(grid, loadBox.firstChild);
    loadBox.insertBefore(kicker, grid);
  }

  const BOOT_STAGES = [
    { id: 'download', label: 'Bathymétrie & relief IGN' },
    { id: 'terrain', label: 'Maillage 3D & textures GPU' },
    { id: 'buildings', label: 'Bâtiments & archéologie' },
    { id: 'ports', label: 'Ports & plages 3D' },
    { id: 'land', label: 'Routes & forêt des Landes' },
    { id: 'shaders', label: 'Compilation shaders WebGL' },
  ];
  const stageList = document.createElement('ul');
  stageList.className = 'load-stages';
  const stageEls = new Map();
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
      currentStageText = detailText;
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
      btn.textContent = ready ? `Ouvrir · ${p.short}` : 'Chargement du lac…';
      btn.disabled = !ready;
      if (ready) msg.textContent = 'Lac prêt — choisissez un profil ci-dessus';
    } else {
      btn.style.setProperty('--cta-accent', '#38bdf8');
      btn.textContent = `Ouvrir ${target.short} (${w.express})`;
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
      metaEl.textContent = `${mo(baseState.got / 1e6)} / ${mo(Math.max(baseState.total, 2.2e6) / 1e6)} Mo`;
    }

    if (!ready) {
      if (currentStageIdx === 0) {
        setBarImmediate(0.03 + fBase * 0.32);
        if (activeZone.id === 'lac') {
          msg.textContent = `Téléchargement données (${mo(baseState.got / 1e6)} Mo) — bathymétrie, relief & bâtiments…`;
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
      autoTimer = setTimeout(enter, 180);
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
      btn.textContent = 'Réessayer';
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
