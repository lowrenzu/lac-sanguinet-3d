// Interface utilisateur « Portail » pour Strates 3D · Lac & Sanguinet :
// Un seul panneau latéral #pt-dock (onglets Calques / Atelier HQ) + barre basse (Séquenceur 0→10 & Caméras).
import { STRATE_PRESETS, STRATE_CAMERAS } from './layerDefinitions.js';
import { getCatalogForLayer } from './hqAssetCatalog.js';

const normText = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const SVG_EYE_ON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>';
const SVG_EYE_OFF = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 3l18 18"/><path d="M10.6 5.6A10.6 10.6 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a18 18 0 0 1-3.3 4.1"/><path d="M6.6 6.7C3.8 8.6 2 12 2 12s3.8 6.5 10 6.5c1.5 0 2.9-.3 4.1-.9"/></svg>';
const SVG_LOCK = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const SVG_UNLOCK = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.6"/></svg>';
const SVG_COLLAPSE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 9l6 6 6-6"/></svg>';

const fmtNum = n => Number(n || 0).toLocaleString('fr-FR');

export function mountStratesUi({
  layerManager,
  editor,
  world,
  env,
  onSelectCamera,
}) {
  let activeTab = 'calques';
  let activeCameraId = STRATE_CAMERAS[0].id;
  let activeLightPreset = 'afternoon';
  let toastTimer = 0;
  let assetSearchQuery = '';
  let assetFamilyFilter = 'all';
  let lastCatalogLayer = null;

  // ── Toast statut ─────────────────────────────────────────────────────────────
  const toastEl = document.createElement('div');
  toastEl.className = 'st-status-toast';
  toastEl.setAttribute('role', 'status');
  toastEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(toastEl);

  const showToast = msg => {
    if (!msg) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-open');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-open'), 2600);
  };

  // ── HUD haut-gauche ──────────────────────────────────────────────────────────
  const hudEl = document.createElement('div');
  hudEl.id = 'strates-hud';
  hudEl.innerHTML = `
    <div class="sh-item"><span>Strates actives</span><strong id="sh-layers">10 / 10</strong></div>
    <div class="sh-sep"></div>
    <div class="sh-item"><span>Éléments 3D</span><strong id="sh-inst">0</strong></div>
    <div class="sh-sep"></div>
    <div class="sh-item"><span>Posés (Atelier)</span><strong id="sh-user">0</strong></div>
    <div class="sh-sep"></div>
    <div class="sh-item"><span>Niveau lac</span><strong id="sh-ngf">20,70 m NGF</strong></div>
  `;
  document.body.appendChild(hudEl);

  // ── Dock latéral unique #pt-dock ─────────────────────────────────────────────
  const dock = document.createElement('aside');
  dock.id = 'pt-dock';
  dock.setAttribute('aria-label', 'Contrôle des strates et atelier HQ');
  dock.innerHTML = `
    <header class="ptd-head">
      <div class="uah-brand">
        <span class="uah-kicker">Lac de Cazaux-Sanguinet</span>
        <span class="uah-title">Strates 3D · Assets HQ</span>
      </div>
      <button type="button" class="ptd-collapse" title="Replier / Déplier le panneau" aria-expanded="true">${SVG_COLLAPSE}</button>
    </header>

    <div class="st-dock-tabs" role="tablist">
      <button type="button" class="st-tab is-active" data-tab="calques" role="tab" aria-selected="true">Calques</button>
      <button type="button" class="st-tab" data-tab="atelier" role="tab" aria-selected="false">Atelier HQ</button>
    </div>

    <div class="st-dock-body">
      <!-- ONGLET 1 : CALQUES -->
      <div class="st-panel" data-panel="calques">
        <section class="st-sec">
          <div class="st-sec-head">
            <span class="st-label">Combinaisons rapides</span>
            <button type="button" class="st-mini" id="st-clear-solo" hidden>Quitter Solo</button>
          </div>
          <div class="st-pills" id="st-presets"></div>
        </section>

        <section class="st-sec">
          <div class="st-sec-head">
            <span class="st-label">Empilement des strates (10 → 01)</span>
            <span class="st-mono" id="st-layer-summary">10 actives</span>
          </div>
          <div class="st-layer-list" id="st-layer-list"></div>
        </section>

        <section class="st-sec">
          <div class="st-sec-head">
            <span class="st-label">Inspection & Coupe</span>
          </div>
          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Opacité · <span id="st-op-name">Arbres</span></span>
              <span class="st-mono" id="st-op-val">100 %</span>
            </div>
            <input type="range" id="st-opacity" min="10" max="100" step="5" value="100" />
          </div>
          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Vue éclatée verticale</span>
              <span class="st-mono" id="st-exp-val">0 m</span>
            </div>
            <input type="range" id="st-explode" min="0" max="36" step="1" value="0" />
          </div>
          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Niveau d’eau du lac</span>
              <span class="st-mono" id="st-ngf-val">20,70 m NGF</span>
            </div>
            <input type="range" id="st-ngf" min="16.0" max="22.0" step="0.1" value="20.7" />
          </div>
        </section>

        <section class="st-sec">
          <div class="st-sec-head">
            <span class="st-label">Sol, Herbe HQ &amp; Lumière</span>
          </div>
          <div class="st-pills" id="st-soil-mode" style="margin-bottom:6px">
            <button type="button" class="st-btn is-active" data-soil="pbr">Sol PBR net</button>
            <button type="button" class="st-btn" data-soil="ortho">Photo IGN</button>
          </div>
          <div class="st-pills" id="st-grass-density" style="margin-bottom:6px">
            <button type="button" class="st-btn" data-gd="normale">Herbe normale</button>
            <button type="button" class="st-btn is-active" data-gd="riche">Herbe riche</button>
            <button type="button" class="st-btn" data-gd="luxuriante">Luxuriante</button>
          </div>
          <div class="st-pills" id="st-lights">
            <button type="button" class="st-btn" data-light="morning">Matin</button>
            <button type="button" class="st-btn" data-light="noon">Midi</button>
            <button type="button" class="st-btn is-active" data-light="afternoon">Après-midi</button>
            <button type="button" class="st-btn" data-light="sunset">Coucher</button>
            <button type="button" class="st-btn" data-light="cinema">Cinéma</button>
          </div>
        </section>
      </div>

      <!-- ONGLET 2 : ATELIER HQ -->
      <div class="st-panel" data-panel="atelier" hidden>
        <section class="st-sec">
          <div class="st-sec-head">
            <span class="st-label">Calque cible</span>
            <span class="st-mono" id="st-ed-count">0 posés</span>
          </div>
          <div class="st-pills" id="st-ed-layers"></div>
        </section>

        <section class="st-sec">
          <div class="st-sec-head">
            <span class="st-label">Outil</span>
            <div class="st-layer-actions">
              <button type="button" class="st-mini" id="st-undo" title="Annuler (Ctrl+Z)">↶</button>
              <button type="button" class="st-mini" id="st-redo" title="Rétablir (Ctrl+Y)">↷</button>
            </div>
          </div>
          <div class="st-tool-grid" id="st-tools">
            <button type="button" class="st-btn is-active" data-tool="select">Sélect.</button>
            <button type="button" class="st-btn" data-tool="place">Placer</button>
            <button type="button" class="st-btn" data-tool="brush">Pinceau</button>
            <button type="button" class="st-btn" data-tool="erase">Gomme</button>
          </div>
        </section>

        <section class="st-sec">
          <div class="st-sec-head">
            <span class="st-label">Assets Blender HQ du calque</span>
            <div class="st-layer-actions">
              <span class="st-mono" id="st-cat-count">0 modèles</span>
              <a class="st-mini" href="./bibliotheque.html" style="text-decoration:none" title="Ouvrir la bibliothèque complète des 514 assets 3D">Bibliothèque</a>
            </div>
          </div>
          <div class="st-cat-filter">
            <input type="search" id="st-asset-search" class="st-search" placeholder="Filtrer (rocher, pin, herbe, voiture…)" aria-label="Rechercher un asset HQ dans ce calque" />
            <div class="st-fam-strip" id="st-asset-families" role="group" aria-label="Filtrer par famille"></div>
          </div>
          <div class="st-asset-grid" id="st-asset-grid"></div>
        </section>

        <section class="st-sec" id="st-place-opts">
          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Rotation (touche R)</span>
              <span class="st-mono" id="st-yaw-val">0°</span>
            </div>
            <input type="range" id="st-yaw" min="0" max="345" step="15" value="0" />
          </div>
          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Échelle ([ / ])</span>
              <span class="st-mono" id="st-scale-val">1,00×</span>
            </div>
            <input type="range" id="st-scale" min="0.4" max="2.2" step="0.05" value="1.0" />
          </div>
        </section>

        <section class="st-sec" id="st-brush-opts" hidden>
          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Rayon pinceau / gomme</span>
              <span class="st-mono" id="st-br-rad-val">14 m</span>
            </div>
            <input type="range" id="st-br-rad" min="3" max="40" step="1" value="14" />
          </div>
          <div class="st-slider-row">
            <div class="st-slider-head">
              <span>Densité par coup</span>
              <span class="st-mono" id="st-br-den-val">4</span>
            </div>
            <input type="range" id="st-br-den" min="1" max="12" step="1" value="4" />
          </div>
          <div class="st-check-row">
            <label><input type="checkbox" id="st-avoid-water" checked /> Éviter l’eau</label>
            <label><input type="checkbox" id="st-avoid-roads" checked /> Éviter les routes</label>
          </div>
        </section>

        <section class="st-sec" id="st-sel-box" hidden>
          <div class="st-sec-head">
            <span class="st-label">Objet sélectionné</span>
            <span class="st-mono" id="st-sel-name">—</span>
          </div>
          <div class="st-pills">
            <button type="button" class="st-btn" data-tmode="translate">Déplacer</button>
            <button type="button" class="st-btn" data-tmode="rotate">Pivoter</button>
            <button type="button" class="st-btn" data-tmode="scale">Échelle</button>
            <button type="button" class="st-btn" id="st-dup">Dupliquer</button>
            <button type="button" class="st-btn is-danger" id="st-del">Supprimer</button>
          </div>
        </section>

        <section class="st-sec">
          <div class="st-hint-box" id="st-tool-hint">
            Cliquez sur un asset posé pour le manipuler. Utilisez <strong>Placer</strong> ou <strong>Pinceau</strong> (Shift + glisser pour peindre en continu).
          </div>
        </section>

        <section class="st-sec">
          <div class="st-sec-head">
            <span class="st-label">Projet & Export Blender</span>
          </div>
          <div class="st-pills">
            <button type="button" class="st-btn" id="st-exp-json">Sauver JSON</button>
            <button type="button" class="st-btn" id="st-imp-json">Charger JSON</button>
            <button type="button" class="st-btn is-primary" id="st-exp-glb">Exporter GLB</button>
            <button type="button" class="st-btn is-danger" id="st-clear-user">Vider</button>
          </div>
          <input type="file" id="st-file-input" accept="application/json,.json" hidden />
        </section>
      </div>
    </div>
  `;
  document.body.appendChild(dock);

  // ── Barre basse : Séquenceur 0→10 + Caméras rapides ──────────────────────────
  const bar = document.createElement('div');
  bar.id = 'strates-bar';
  bar.innerHTML = `
    <div class="sb-seq">
      <button type="button" class="st-btn is-primary" id="sb-play" title="Construire couche par couche">Lire</button>
      <div class="sb-steps" id="sb-steps"></div>
    </div>
    <div class="sb-cams" id="sb-cams"></div>
  `;
  document.body.appendChild(bar);

  // ── Références DOM ───────────────────────────────────────────────────────────
  const collapseBtn = dock.querySelector('.ptd-collapse');
  const tabBtns = [...dock.querySelectorAll('.st-tab')];
  const panels = [...dock.querySelectorAll('.st-panel')];
  const presetsHost = dock.querySelector('#st-presets');
  const clearSoloBtn = dock.querySelector('#st-clear-solo');
  const layerListEl = dock.querySelector('#st-layer-list');
  const layerSummaryEl = dock.querySelector('#st-layer-summary');
  const opNameEl = dock.querySelector('#st-op-name');
  const opValEl = dock.querySelector('#st-op-val');
  const opSlider = dock.querySelector('#st-opacity');
  const expValEl = dock.querySelector('#st-exp-val');
  const expSlider = dock.querySelector('#st-explode');
  const ngfValEl = dock.querySelector('#st-ngf-val');
  const ngfSlider = dock.querySelector('#st-ngf');
  const soilModeBtns = [...dock.querySelectorAll('#st-soil-mode .st-btn')];
  const grassDensityBtns = [...dock.querySelectorAll('#st-grass-density .st-btn')];
  const lightBtns = [...dock.querySelectorAll('#st-lights .st-btn')];

  const edLayersHost = dock.querySelector('#st-ed-layers');
  const edCountEl = dock.querySelector('#st-ed-count');
  const undoBtn = dock.querySelector('#st-undo');
  const redoBtn = dock.querySelector('#st-redo');
  const toolBtns = [...dock.querySelectorAll('#st-tools .st-btn')];
  const catCountEl = dock.querySelector('#st-cat-count');
  const assetSearchEl = dock.querySelector('#st-asset-search');
  const assetFamiliesEl = dock.querySelector('#st-asset-families');
  const assetGridEl = dock.querySelector('#st-asset-grid');
  const placeOptsEl = dock.querySelector('#st-place-opts');
  const brushOptsEl = dock.querySelector('#st-brush-opts');
  const yawSlider = dock.querySelector('#st-yaw');
  const yawValEl = dock.querySelector('#st-yaw-val');
  const scaleSlider = dock.querySelector('#st-scale');
  const scaleValEl = dock.querySelector('#st-scale-val');
  const brRadSlider = dock.querySelector('#st-br-rad');
  const brRadValEl = dock.querySelector('#st-br-rad-val');
  const brDenSlider = dock.querySelector('#st-br-den');
  const brDenValEl = dock.querySelector('#st-br-den-val');
  const avoidWaterCb = dock.querySelector('#st-avoid-water');
  const avoidRoadsCb = dock.querySelector('#st-avoid-roads');
  const selBoxEl = dock.querySelector('#st-sel-box');
  const selNameEl = dock.querySelector('#st-sel-name');
  const tModeBtns = [...dock.querySelectorAll('[data-tmode]')];
  const toolHintEl = dock.querySelector('#st-tool-hint');
  const fileInput = dock.querySelector('#st-file-input');

  const sbPlayBtn = bar.querySelector('#sb-play');
  const sbStepsEl = bar.querySelector('#sb-steps');
  const sbCamsEl = bar.querySelector('#sb-cams');

  // ── Peupler Presets, Caméras et Étapes du Séquenceur ─────────────────────────
  for (const p of STRATE_PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'st-btn';
    b.textContent = p.label;
    b.addEventListener('click', () => {
      layerManager.applyPreset(p.id);
      showToast(`Preset : ${p.label}`);
    });
    presetsHost.appendChild(b);
  }

  for (const c of STRATE_CAMERAS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `st-btn${c.id === activeCameraId ? ' is-active' : ''}`;
    b.dataset.cam = c.id;
    b.title = c.subtitle;
    b.textContent = c.label;
    b.addEventListener('click', () => {
      activeCameraId = c.id;
      for (const btn of sbCamsEl.querySelectorAll('.st-btn')) {
        btn.classList.toggle('is-active', btn.dataset.cam === c.id);
      }
      onSelectCamera?.(c);
    });
    sbCamsEl.appendChild(b);
  }

  // ── Interactions onglets & repli ─────────────────────────────────────────────
  collapseBtn.addEventListener('click', () => {
    const collapsed = dock.classList.toggle('is-collapsed');
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
  });

  const switchTab = tab => {
    activeTab = tab;
    for (const b of tabBtns) {
      const on = b.dataset.tab === tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    }
    for (const p of panels) {
      p.hidden = p.dataset.panel !== tab;
    }
    editor.setEnabled(tab === 'atelier');
    if (tab === 'atelier') {
      const curSpec = layerManager.getSpec(layerManager.activeLayerId);
      if (!curSpec?.editable) layerManager.setActiveLayer('arbres');
    }
  };
  for (const b of tabBtns) b.addEventListener('click', () => switchTab(b.dataset.tab));

  clearSoloBtn.addEventListener('click', () => layerManager.clearSolo());

  opSlider.addEventListener('input', () => {
    const val = Number(opSlider.value) / 100;
    layerManager.setOpacity(layerManager.activeLayerId, val);
  });

  expSlider.addEventListener('input', () => {
    layerManager.setExplode(Number(expSlider.value));
  });

  ngfSlider.addEventListener('input', () => {
    const ngf = world.setWaterNgf(Number(ngfSlider.value));
    const txt = `${ngf.toFixed(2).replace('.', ',')} m NGF`;
    ngfValEl.textContent = txt;
    hudEl.querySelector('#sh-ngf').textContent = txt;
  });

  for (const b of soilModeBtns) {
    b.addEventListener('click', () => {
      const useOrtho = b.dataset.soil === 'ortho';
      world.setOrthoLand?.(useOrtho);
      for (const o of soilModeBtns) o.classList.toggle('is-active', o === b);
    });
  }

  for (const b of grassDensityBtns) {
    b.addEventListener('click', () => {
      world.setGrassDensity?.(b.dataset.gd);
      for (const o of grassDensityBtns) o.classList.toggle('is-active', o === b);
      showToast(`Densité herbe HQ : ${b.textContent}`);
    });
  }

  for (const b of lightBtns) {
    b.addEventListener('click', () => {
      activeLightPreset = b.dataset.light;
      for (const o of lightBtns) o.classList.toggle('is-active', o === b);
      env.applyPreset?.(activeLightPreset);
    });
  }

  // Séquenceur Lecture / Pause
  sbPlayBtn.addEventListener('click', () => layerManager.togglePlaySequence());

  // Outils Atelier
  for (const b of toolBtns) {
    b.addEventListener('click', () => editor.setTool(b.dataset.tool));
  }
  undoBtn.addEventListener('click', () => editor.undo());
  redoBtn.addEventListener('click', () => editor.redo());
  yawSlider.addEventListener('input', () => editor.setPlaceYawDeg(Number(yawSlider.value)));
  scaleSlider.addEventListener('input', () => editor.setPlaceScale(Number(scaleSlider.value)));
  brRadSlider.addEventListener('input', () => editor.setBrushRadius(Number(brRadSlider.value)));
  brDenSlider.addEventListener('input', () => editor.setBrushDensity(Number(brDenSlider.value)));
  avoidWaterCb.addEventListener('change', () => editor.setAvoidWater(avoidWaterCb.checked));
  avoidRoadsCb.addEventListener('change', () => editor.setAvoidRoads(avoidRoadsCb.checked));

  for (const b of tModeBtns) {
    b.addEventListener('click', () => editor.setTransformMode(b.dataset.tmode));
  }
  dock.querySelector('#st-dup').addEventListener('click', () => void editor.duplicateSelected());
  dock.querySelector('#st-del').addEventListener('click', () => editor.deleteSelected());
  dock.querySelector('#st-clear-user').addEventListener('click', () => {
    editor.clearAllUserPlaced();
    showToast('Objets Atelier retirés (Annuler disponible).');
  });

  dock.querySelector('#st-exp-json').addEventListener('click', () => {
    const data = editor.exportProjectJson();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sanguinet_strates_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    showToast(`Projet JSON sauvegardé (${data.items.length} objets HQ).`);
  });

  dock.querySelector('#st-imp-json').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      await editor.importProjectJson(json);
    } catch (err) {
      showToast(`Erreur import JSON : ${err.message}`);
    }
    fileInput.value = '';
  });

  dock.querySelector('#st-exp-glb').addEventListener('click', () => void editor.exportUserGlb());
  assetSearchEl.addEventListener('input', () => {
    assetSearchQuery = assetSearchEl.value;
    renderEditor(editor.getSnapshot());
  });

  // ── Rendus réactifs ──────────────────────────────────────────────────────────
  const renderLayers = snap => {
    clearSoloBtn.hidden = !snap.soloId;
    layerSummaryEl.textContent = snap.soloId
      ? `Solo · ${layerManager.getSpec(snap.soloId)?.shortLabel || ''}`
      : `${snap.totals.visibleCount} / ${snap.totals.totalCount} actives`;

    hudEl.querySelector('#sh-layers').textContent = `${snap.totals.visibleCount} / ${snap.totals.totalCount}`;
    hudEl.querySelector('#sh-inst').textContent = fmtNum(snap.totals.instances);
    hudEl.querySelector('#sh-user').textContent = fmtNum(snap.totals.userObjects);

    // Empilement visuel 10 → 01 (haut vers bas)
    layerListEl.innerHTML = '';
    for (let i = snap.layers.length - 1; i >= 0; i--) {
      const l = snap.layers[i];
      const row = document.createElement('div');
      row.className = 'st-layer-row'
        + (l.id === snap.activeLayerId ? ' is-selected' : '')
        + (!l.effectiveVisible ? ' is-hidden' : '')
        + (snap.soloId === l.id ? ' is-solo' : '');
      row.dataset.layer = l.id;

      const statusLabel = l.status === 'loading' ? 'chargement…'
        : l.status === 'error' ? 'erreur'
        : l.stats.instances > 0 ? `${fmtNum(l.stats.instances)} él.` : 'prêt';
      const userTag = l.stats.userObjects > 0 ? ` · +${l.stats.userObjects} HQ` : '';

      row.innerHTML = `
        <button type="button" class="st-eye${l.effectiveVisible ? '' : ' is-off'}" title="Afficher / Masquer ${l.shortLabel}">${l.effectiveVisible ? SVG_EYE_ON : SVG_EYE_OFF}</button>
        <div class="st-layer-main" title="${l.description}">
          <div class="st-layer-top">
            <span class="st-dot" style="background:${l.accent}"></span>
            <span class="st-code">${l.code}</span>
            <span class="st-lname">${l.label}</span>
          </div>
          <div class="st-layer-sub"><span>${statusLabel}${userTag}</span></div>
        </div>
        <div class="st-layer-actions">
          <button type="button" class="st-mini st-solo${snap.soloId === l.id ? ' is-on' : ''}" title="Mode Solo">S</button>
          <button type="button" class="st-mini st-lock${l.locked ? ' is-on' : ''}" title="${l.locked ? 'Verrouillé' : 'Modifiable'}">${l.locked ? SVG_LOCK : SVG_UNLOCK}</button>
        </div>
      `;

      row.querySelector('.st-eye').addEventListener('click', e => {
        e.stopPropagation();
        layerManager.toggleVisible(l.id);
      });
      row.querySelector('.st-layer-main').addEventListener('click', () => {
        layerManager.setActiveLayer(l.id);
      });
      row.querySelector('.st-solo').addEventListener('click', e => {
        e.stopPropagation();
        layerManager.toggleSolo(l.id);
      });
      row.querySelector('.st-lock').addEventListener('click', e => {
        e.stopPropagation();
        layerManager.toggleLocked(l.id);
      });
      layerListEl.appendChild(row);
    }

    // Opacité du calque sélectionné + vue éclatée
    const activeL = snap.layers.find(l => l.id === snap.activeLayerId);
    if (activeL) {
      opNameEl.textContent = activeL.shortLabel;
      const pct = Math.round(activeL.opacity * 100);
      opValEl.textContent = `${pct} %`;
      opSlider.value = String(pct);
    }
    expValEl.textContent = `${snap.explodeMeters} m`;
    expSlider.value = String(snap.explodeMeters);

    // Séquenceur bas 01 → 10
    sbPlayBtn.textContent = snap.isPlayingSequence ? 'Pause' : 'Lire';
    sbStepsEl.innerHTML = '';
    snap.layers.forEach((l, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const stepNum = idx + 1;
      const isOn = snap.soloId ? snap.soloId === l.id : l.visible;
      const isHead = !snap.soloId && snap.sequenceStep === stepNum;
      btn.className = `sb-step${isOn ? ' is-on' : ''}${isHead ? ' is-head' : ''}`;
      btn.textContent = `${l.code} ${l.shortLabel}`;
      btn.title = `Afficher jusqu’à ${l.code} · ${l.label}`;
      btn.addEventListener('click', () => {
        layerManager.setPlayingSequence(false);
        layerManager.setStep(stepNum, { animate: true });
      });
      sbStepsEl.appendChild(btn);
    });

    // Sélecteur calques éditables dans l'onglet Atelier
    edLayersHost.innerHTML = '';
    for (const l of snap.layers) {
      if (!l.editable) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `st-btn${l.id === snap.activeLayerId ? ' is-active' : ''}`;
      b.textContent = `${l.code} ${l.shortLabel}`;
      b.addEventListener('click', () => layerManager.setActiveLayer(l.id));
      edLayersHost.appendChild(b);
    }
  };

  const renderEditor = edSnap => {
    edCountEl.textContent = `${edSnap.placedCount} posé${edSnap.placedCount > 1 ? 's' : ''}`;
    undoBtn.disabled = !edSnap.canUndo;
    redoBtn.disabled = !edSnap.canRedo;

    for (const b of toolBtns) b.classList.toggle('is-active', b.dataset.tool === edSnap.tool);

    placeOptsEl.hidden = edSnap.tool !== 'place' && edSnap.tool !== 'brush';
    brushOptsEl.hidden = edSnap.tool !== 'brush' && edSnap.tool !== 'erase';

    yawSlider.value = String(edSnap.placeYawDeg);
    yawValEl.textContent = `${edSnap.placeYawDeg}°`;
    scaleSlider.value = String(edSnap.placeScale);
    scaleValEl.textContent = `${edSnap.placeScale.toFixed(2).replace('.', ',')}×`;
    brRadSlider.value = String(edSnap.brushRadius);
    brRadValEl.textContent = `${edSnap.brushRadius} m`;
    brDenSlider.value = String(edSnap.brushDensity);
    brDenValEl.textContent = String(edSnap.brushDensity);
    avoidWaterCb.checked = edSnap.avoidWater;
    avoidRoadsCb.checked = edSnap.avoidRoads;

    if (edSnap.tool === 'select') {
      toolHintEl.textContent = 'Cliquez sur un asset HQ posé pour le déplacer, pivoter, dupliquer (D) ou supprimer (Suppr).';
    } else if (edSnap.tool === 'place') {
      toolHintEl.textContent = 'Cliquez sur le terrain pour poser le modèle HQ sélectionné. Touche R pour pivoter, [ et ] pour l’échelle.';
    } else if (edSnap.tool === 'brush') {
      toolHintEl.textContent = 'Cliquez pour disperser une grappe, ou maintenez Shift + glisser pour peindre en continu sur le relief IGN.';
    } else {
      toolHintEl.textContent = 'Cliquez (ou Shift + glisser) pour effacer les objets posés appartenant uniquement au calque actif.';
    }

    selBoxEl.hidden = !edSnap.selected;
    if (edSnap.selected) {
      selNameEl.textContent = edSnap.selected.label;
      for (const b of tModeBtns) b.classList.toggle('is-active', b.dataset.tmode === edSnap.selected.transformMode);
    }

    // Grille des assets Blender HQ du calque actif (+ recherche & filtres par famille)
    const fullList = getCatalogForLayer(edSnap.activeLayerId);
    if (lastCatalogLayer !== edSnap.activeLayerId) {
      lastCatalogLayer = edSnap.activeLayerId;
      assetFamilyFilter = 'all';
      assetSearchQuery = '';
      if (assetSearchEl.value) assetSearchEl.value = '';
    }

    const families = [...new Set(fullList.map(i => i.family).filter(Boolean))];
    if (assetFamilyFilter !== 'all' && !families.includes(assetFamilyFilter)) {
      assetFamilyFilter = 'all';
    }
    assetFamiliesEl.innerHTML = '';
    if (families.length > 1) {
      const mkChip = (val, text) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `st-fam-chip${assetFamilyFilter === val ? ' is-active' : ''}`;
        b.textContent = text;
        b.addEventListener('click', () => {
          assetFamilyFilter = val;
          renderEditor(editor.getSnapshot());
        });
        return b;
      };
      assetFamiliesEl.appendChild(mkChip('all', `Toutes (${fullList.length})`));
      for (const fam of families) assetFamiliesEl.appendChild(mkChip(fam, fam));
      assetFamiliesEl.hidden = false;
    } else {
      assetFamiliesEl.hidden = true;
    }

    const tokens = normText(assetSearchQuery).split(/\s+/).filter(Boolean);
    const list = fullList.filter(item => {
      if (assetFamilyFilter !== 'all' && item.family !== assetFamilyFilter) return false;
      if (tokens.length) {
        const hay = normText(`${item.label} ${item.family} ${item.id}`);
        if (!tokens.every(t => hay.includes(t))) return false;
      }
      return true;
    });

    catCountEl.textContent = list.length === fullList.length
      ? `${fullList.length} modèles HQ`
      : `${list.length} / ${fullList.length}`;
    assetGridEl.innerHTML = '';
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'st-empty-cat';
      empty.textContent = 'Aucun asset dans ce filtre.';
      assetGridEl.appendChild(empty);
    }
    for (const item of list) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `st-asset-card${item.id === edSnap.activeAssetId ? ' is-active' : ''}`;
      card.innerHTML = `<span class="fam">${item.family}</span><span class="name">${item.label}</span>`;
      card.addEventListener('click', () => {
        editor.setActiveAsset(item.id);
        if (edSnap.tool === 'select' || edSnap.tool === 'erase') {
          editor.setTool(item.brush ? 'brush' : 'place');
        }
      });
      assetGridEl.appendChild(card);
    }
  };

  layerManager.subscribe(snap => {
    renderLayers(snap);
    renderEditor(editor.getSnapshot());
  });
  editor.subscribe(renderEditor);

  renderLayers(layerManager.getSnapshot());
  renderEditor(editor.getSnapshot());

  return {
    showToast,
    switchTab,
    refreshCatalog: () => renderEditor(editor.getSnapshot()),
    getUiContext: () => ({ cameraId: activeCameraId, lightPreset: activeLightPreset }),
  };
}
