// Utilitaires partagés par les maquettes (ports.html, sanguinet.html, caton.html, gourgue.html) :
// - Coupe bathymétrique interactive sur <canvas> Retina avec survol synchronisé au curseur 3D et export CSV
// - Placement des repères (.poi) par `translate` GPU sans chevauchement ni passage sous l'interface
// - Décalage doux du centre de projection à droite du panneau ouvert (bureau) et menu « Maquettes » sur mobile
// - Libération complète des ressources GPU (géométries, matériaux, textures) lors des changements de bloc

const nf = (v, digits = 1) => v.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/**
 * Libère récursivement les buffers GPU d'un sous-arbre Three.js (sans toucher aux textures partagées passées dans keepTextures).
 */
export function disposeSubtree(root, keepTextures = new Set()) {
  const seenGeo = new Set();
  const seenMat = new Set();
  root.traverse(obj => {
    if (obj.geometry && !obj.geometry.userData?.shared && !seenGeo.has(obj.geometry)) {
      seenGeo.add(obj.geometry);
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      if (!m || m.userData?.shared || seenMat.has(m)) continue;
      seenMat.add(m);
      for (const val of Object.values(m)) {
        if (val && val.isTexture && !val.userData?.shared && !keepTextures.has(val)) val.dispose();
      }
      m.dispose();
    }
    if (obj.isInstancedMesh) obj.dispose();
    else if (typeof obj.dispose === 'function' && obj !== root) obj.dispose();
  });
}

/**
 * Décalage horizontal de la caméra pour centrer la maquette dans l'espace libre à droite du panneau #ui sur bureau.
 */
export function createViewShift(cam, uiEl, reducedMotion = false) {
  let shift = 0, want = 0;
  const updateWant = () => {
    want = innerWidth >= 640 && uiEl && !uiEl.classList.contains('collapsed')
      ? uiEl.getBoundingClientRect().right * 0.45
      : 0;
  };
  updateWant();
  addEventListener('resize', () => {
    updateWant();
    if (shift > 0.25) cam.setViewOffset(innerWidth, innerHeight, -shift, 0, innerWidth, innerHeight);
  });
  return {
    updateWant,
    step() {
      if (Math.abs(want - shift) < 0.25 && shift === want) return;
      shift += (want - shift) * (reducedMotion ? 1 : 0.14);
      if (Math.abs(want - shift) < 0.25) shift = want;
      if (shift > 0.25) cam.setViewOffset(innerWidth, innerHeight, -shift, 0, innerWidth, innerHeight);
      else cam.clearViewOffset();
    },
  };
}

/**
 * Regroupe automatiquement les liens de navigation entre maquettes dans un menu « Maquettes » sur mobile (≤ 640 px),
 * exactement comme sur la page principale index.html (design.md § Performance).
 */
export function setupMaquetteTopBar() {
  const tools = document.getElementById('top-tools');
  if (!tools) return;

  // Remplace l'ancien « N » texte de la boussole par une aiguille SVG bi-ton identique à index.html
  const oldNeedle = document.getElementById('compass-needle');
  if (oldNeedle && oldNeedle.tagName.toLowerCase() !== 'svg') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'compass-needle';
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML =
      '<polygon points="12,3 15.5,12 12,10.5 8.5,12" fill="#f87171"/>' +
      '<polygon points="12,21 15.5,12 12,13.5 8.5,12" fill="rgba(226,232,240,0.45)"/>' +
      '<circle cx="12" cy="12" r="1.4" fill="#f8fafc"/>';
    oldNeedle.replaceWith(svg);
  }

  // Ajoute l'icône profil bathymétrique au bouton Coupe (#btn-measure) s'il n'en a pas
  const btnMeasure = document.getElementById('btn-measure');
  if (btnMeasure && !btnMeasure.querySelector('svg')) {
    const label = btnMeasure.textContent.trim() || 'Coupe';
    btnMeasure.innerHTML =
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>' +
      `<span>${label}</span>`;
  }

  // Ajoute un retour direct « Lac entier » à gauche de la barre sur toutes les maquettes
  if (!document.getElementById('btn-back-lake')) {
    const back = document.createElement('a');
    back.id = 'btn-back-lake';
    back.className = 'tool-pill';
    back.href = 'index.html';
    back.title = 'Retourner à la vue du lac entier';
    back.innerHTML =
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="m15 18-6-6 6-6"/></svg>' +
      '<span>Lac entier</span>';
    tools.insertBefore(back, tools.firstChild);
  }

  if (document.getElementById('btn-maq')) return;
  const links = [...tools.querySelectorAll('a.tool-pill')];
  // Garde « Lac entier » directement accessible, regroupe les 4 maquettes dans #maq-list
  const maqLinks = links.filter(a => a.id !== 'btn-back-lake' && !a.getAttribute('href')?.includes('index.html'));
  if (maqLinks.length < 2) return;

  const btn = document.createElement('button');
  btn.id = 'btn-maq';
  btn.type = 'button';
  btn.className = 'tool-pill';
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'maq-list');
  btn.innerHTML = '<span>Maquettes</span><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  const list = document.createElement('div');
  list.id = 'maq-list';
  const firstLink = maqLinks[0];
  tools.insertBefore(btn, firstLink);
  tools.insertBefore(list, firstLink);
  for (const a of maqLinks) list.appendChild(a);

  const setOpen = open => {
    tools.classList.toggle('maq-open', open);
    btn.setAttribute('aria-expanded', String(open));
  };
  btn.addEventListener('click', e => { e.stopPropagation(); setOpen(!tools.classList.contains('maq-open')); });
  document.addEventListener('click', e => { if (!tools.contains(e.target)) setOpen(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });
}

/**
 * Placement performant des repères .poi sans chevauchement ni recouvrement par les panneaux de l'interface.
 */
export function createPoiProjector(hudIds = ['ui', 'top-tools', 'zone-map-card', 'hud-bottom', 'archeo-card', 'profile-box']) {
  let hudRects = [], lastHudT = -1e9;
  const refreshHud = now => {
    lastHudT = now;
    hudRects = [];
    for (const id of hudIds) {
      const el = document.getElementById(id);
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) hudRects.push(r);
    }
  };
  const boxHitsHud = box => {
    for (const r of hudRects) {
      if (box[2] > r.left - 5 && box[0] < r.right + 5 && box[3] > r.top - 5 && box[1] < r.bottom + 5) return true;
    }
    return false;
  };

  const orderCache = new WeakMap();
  return function projectPois(items, cam, projV, now = performance.now(), evalY = null) {
    cam.updateMatrixWorld();
    if (now - lastHudT > 320) refreshHud(now);
    const placed = [];
    let ordered = orderCache.get(items);
    if (!ordered) {
      ordered = [...items.filter(p => p.archeo), ...items.filter(p => !p.archeo)];
      orderCache.set(items, ordered);
    }
    const vw = innerWidth, vh = innerHeight;
    for (const item of ordered) {
      const el = item.el;
      const wy = evalY ? evalY(item) : item.y;
      projV.set(item.x, wy, item.z).project(cam);
      let vis = projV.z < 1 && projV.x >= -0.995 && projV.x <= 0.995 && projV.y >= -0.995 && projV.y <= 0.995;
      const x = (projV.x * 0.5 + 0.5) * vw;
      const y = (-projV.y * 0.5 + 0.5) * vh;
      let dx = 0;
      if (vis) {
        if (item._shown && !item._w) { item._w = el.offsetWidth; item._h = el.offsetHeight; }
        const w = item._w || (46 + (item.label || el.textContent).length * 7.1), h = item._h || 27;
        const maxShift = Math.max(0, w * 0.5 - 14);
        if (x - w * 0.5 < 8) dx = Math.min(maxShift, 8 - (x - w * 0.5));
        else if (x + w * 0.5 > vw - 8) dx = -Math.min(maxShift, (x + w * 0.5) - (vw - 8));
        const box = [x + dx - w * 0.5 - 3, y - 15 - h - 3, x + dx + w * 0.5 + 3, y + 4];
        if (box[0] < 4 || box[2] > vw - 4 || box[1] < 6 || box[3] > vh - 6 || boxHitsHud(box)) {
          vis = false;
        } else if (placed.some(q => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) {
          vis = false;
        } else {
          placed.push(box);
        }
      }
      if (vis !== item._shown) {
        el.style.display = vis ? '' : 'none';
        item._shown = vis;
        if (vis && !item._w) {
          item._w = el.offsetWidth;
          item._h = el.offsetHeight;
          const maxShift = Math.max(0, item._w * 0.5 - 14);
          if (x - item._w * 0.5 < 8) dx = Math.min(maxShift, 8 - (x - item._w * 0.5));
          else if (x + item._w * 0.5 > vw - 8) dx = -Math.min(maxShift, (x + item._w * 0.5) - (vw - 8));
          const realBox = [x + dx - item._w * 0.5 - 3, y - 15 - item._h - 3, x + dx + item._w * 0.5 + 3, y + 4];
          if (realBox[0] < 4 || realBox[2] > vw - 4 || realBox[1] < 6 || realBox[3] > vh - 6 || boxHitsHud(realBox)) {
            el.style.display = 'none';
            item._shown = false;
            placed.pop();
            continue;
          }
          placed[placed.length - 1] = realBox;
        }
      }
      if (vis) {
        if (!item._anchored) { el.style.left = '0px'; el.style.top = '0px'; item._anchored = true; }
        const dxStr = `${dx.toFixed(1)}px`;
        if (dxStr !== item._dx) { el.style.setProperty('--poi-dx', dxStr); item._dx = dxStr; }
        const tr = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
        if (tr !== item._tr) { el.style.translate = tr; item._tr = tr; }
      }
    }
  };
}

/**
 * Coupe bathymétrique interactive sur <canvas> HD (grille graduée, survol lié au curseur 3D, sites archéo proches, cadrage 3D et export CSV).
 */
export function createInteractiveProfileChart({ canvas, statsEl, sites = [], onFrameProfile = null, onClickSample = null, onHoverSample, onLeave }) {
  let curProfile = null;
  let curSiteHits = [];
  let hoverIdx = -1;

  const computeSiteHits = prof => {
    if (!prof || !sites.length || prof.samples.length < 2 || prof.dist < 5) return [];
    const a = prof.samples[0], b = prof.samples[prof.samples.length - 1];
    const tx = (b.x - a.x) / prof.dist, tz = (b.z - a.z) / prof.dist;
    const maxPerp = Math.max(95, Math.min(prof.dist * 0.14, 240));
    const out = [];
    for (const s of sites) {
      const dx = s.x - a.x, dz = s.z - a.z;
      const along = dx * tx + dz * tz;
      const perp = Math.abs(-dx * tz + dz * tx);
      if (along >= -20 && along <= prof.dist + 20 && perp <= maxPerp) {
        const clamped = Math.min(Math.max(along, 0), prof.dist);
        const idx = Math.round((clamped / prof.dist) * (prof.samples.length - 1));
        out.push({ site: s, along: clamped, depth: prof.samples[idx].depth });
      }
    }
    return out.sort((p, q) => p.along - q.along);
  };

  // Ajoute les boutons discrets « Cadrer 3D » et « CSV » à côté du bouton Fermer s'ils n'existent pas encore
  const head = statsEl?.parentElement;
  if (head && !head.querySelector('.profile-csv-btn')) {
    const actions = document.createElement('div');
    actions.style.cssText = 'display:inline-flex;align-items:center;gap:6px;flex-shrink:0;';

    if (onFrameProfile) {
      const frameBtn = document.createElement('button');
      frameBtn.type = 'button';
      frameBtn.className = 'chip profile-frame-btn';
      frameBtn.title = 'Placer la caméra 3D de profil face au trait de coupe';
      frameBtn.textContent = 'Cadrer 3D';
      frameBtn.hidden = true;
      frameBtn.addEventListener('click', () => { if (curProfile) onFrameProfile(curProfile); });
      actions.appendChild(frameBtn);
    }

    const csvBtn = document.createElement('button');
    csvBtn.type = 'button';
    csvBtn.className = 'chip profile-csv-btn';
    csvBtn.title = 'Exporter les points de la coupe au format CSV';
    csvBtn.textContent = 'CSV';
    csvBtn.hidden = true;
    csvBtn.addEventListener('click', () => {
      if (!curProfile) return;
      const rows = ['distance_m;profondeur_m;x_m;z_m'];
      for (const s of curProfile.samples) {
        rows.push(`${s.dist.toFixed(2)};${s.depth.toFixed(2)};${s.x.toFixed(2)};${s.z.toFixed(2)}`);
      }
      const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `coupe_lac_sanguinet_${Math.round(curProfile.dist)}m.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    });
    const closeBtn = head.querySelector('#profile-close');
    if (closeBtn) {
      head.insertBefore(actions, closeBtn);
      actions.append(csvBtn, closeBtn);
    }
  }
  const csvBtn = head?.querySelector('.profile-csv-btn');
  const frameBtn = head?.querySelector('.profile-frame-btn');

  const draw = () => {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(260, canvas.clientWidth || 480);
    const cssH = Math.max(96, canvas.clientHeight || 110);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);
    if (!curProfile || !curProfile.samples.length) { ctx.restore(); return; }

    const { dist, maxD, samples } = curProfile;
    const maxScale = Math.max(Math.ceil(maxD / 2) * 2, 2);
    const padL = 34, padR = 10, padT = 10, padB = 20;
    const plotW = cssW - padL - padR, plotH = cssH - padT - padB;
    const xOf = i => padL + (i / Math.max(1, samples.length - 1)) * plotW;
    const yOf = d => padT + (Math.min(d, maxScale) / maxScale) * plotH;

    // Lignes de grille horizontales (0, mi-profondeur, max)
    ctx.font = '300 9.5px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const [m, alpha, dash] of [[0, 0.42, [3, 3]], [maxScale * 0.5, 0.16, []], [maxScale, 0.22, []]]) {
      const gy = yOf(m);
      ctx.strokeStyle = `rgba(165, 210, 235, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.setLineDash(dash);
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL + plotW, gy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
      ctx.fillText(`${nf(m, m % 1 ? 1 : 0)} m`, padL - 5, gy);
    }

    // Remplissage dégradé
    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, 'rgba(88, 199, 203, 0.48)');
    grad.addColorStop(1, 'rgba(10, 56, 110, 0.86)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    samples.forEach((s, i) => ctx.lineTo(xOf(i), yOf(s.depth)));
    ctx.lineTo(padL + plotW, padT);
    ctx.closePath();
    ctx.fill();

    // Courbe du fond
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    samples.forEach((s, i) => { if (i === 0) ctx.moveTo(xOf(i), yOf(s.depth)); else ctx.lineTo(xOf(i), yOf(s.depth)); });
    ctx.stroke();

    // Repères des sites archéologiques croisés par la coupe
    if (curSiteHits.length) {
      let lastLx = -1e9;
      ctx.font = '300 9.5px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif';
      curSiteHits.forEach((h, idx) => {
        const sx = padL + (h.along / Math.max(dist, 1)) * plotW;
        const sy = yOf(h.depth);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.82)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath(); ctx.moveTo(sx, padT); ctx.lineTo(sx, sy); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(sx, sy, 3.3, 0, Math.PI * 2); ctx.fill();
        const shortName = h.site.short.replace(/\s*\([^)]*\)/, '');
        const ly = sx - lastLx < 54 && idx % 2 === 1 ? padT + 18 : padT + 8;
        if (sx - lastLx >= 54 || idx % 2 === 0) lastLx = sx;
        ctx.fillStyle = '#fde68a';
        ctx.textBaseline = 'middle';
        ctx.textAlign = sx < padL + 30 ? 'left' : sx > padL + plotW - 30 ? 'right' : 'center';
        ctx.fillText(shortName, sx, ly);
      });
    }

    // Axe des distances
    ctx.fillStyle = 'rgba(207, 230, 245, 0.8)';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left'; ctx.fillText('0 m', padL, cssH - 4);
    ctx.textAlign = 'center'; ctx.fillText(`${nf(dist * 0.5, 0)} m`, padL + plotW * 0.5, cssH - 4);
    ctx.textAlign = 'right'; ctx.fillText(`${nf(dist, 0)} m`, padL + plotW, cssH - 4);

    // Réticule de survol synchronisé
    if (hoverIdx >= 0 && hoverIdx < samples.length) {
      const s = samples[hoverIdx];
      const hx = xOf(hoverIdx), hy = yOf(s.depth);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.72)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + plotH); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(hx, hy, 3.4, 0, Math.PI * 2); ctx.fill();
      const label = `${nf(s.dist, 0)} m · ${nf(s.depth, 1)} m`;
      ctx.font = '300 10.5px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 10;
      const bx = Math.min(Math.max(hx - tw * 0.5, padL + 2), padL + plotW - tw - 2);
      const by = Math.max(padT + 2, hy - 22);
      ctx.fillStyle = 'rgba(10, 17, 27, 0.88)';
      ctx.beginPath(); ctx.roundRect(bx, by, tw, 17, 5); ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 5, by + 8.5);
    }
    ctx.restore();
  };

  if (canvas) {
    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointermove', e => {
      if (!curProfile || !curProfile.samples.length) return;
      const r = canvas.getBoundingClientRect();
      const padL = 34, padR = 10;
      const u = Math.min(Math.max((e.clientX - r.left - padL) / Math.max(1, r.width - padL - padR), 0), 1);
      hoverIdx = Math.round(u * (curProfile.samples.length - 1));
      draw();
      if (onHoverSample) onHoverSample(curProfile.samples[hoverIdx]);
    });
    canvas.addEventListener('pointerleave', () => {
      if (hoverIdx === -1) return;
      hoverIdx = -1;
      draw();
      if (onLeave) onLeave();
    });
    canvas.addEventListener('click', e => {
      if (!curProfile || !curProfile.samples.length || !onClickSample) return;
      const r = canvas.getBoundingClientRect();
      const padL = 34, padR = 10;
      const u = Math.min(Math.max((e.clientX - r.left - padL) / Math.max(1, r.width - padL - padR), 0), 1);
      onClickSample(curProfile.samples[Math.round(u * (curProfile.samples.length - 1))]);
    });
  }

  return {
    render(prof) {
      curProfile = prof;
      curSiteHits = computeSiteHits(prof);
      hoverIdx = -1;
      if (csvBtn) csvBtn.hidden = !prof;
      if (frameBtn) frameBtn.hidden = !prof;
      if (prof && statsEl) {
        const slopeTxt = prof.maxSlope > 0.5 ? ` · Pente max ${nf(Math.min(prof.maxSlope, 99), 0)} %` : '';
        const siteTxt = curSiteHits.length ? ` · ${curSiteHits.length} site${curSiteHits.length > 1 ? 's' : ''} archéo` : '';
        statsEl.textContent = `Distance ${nf(prof.dist, 0)} m · Max ${nf(prof.maxD, 1)} m · Moy. ${nf(prof.avgD, 1)} m${slopeTxt}${siteTxt}`;
      }
      requestAnimationFrame(draw);
    },
    clear() {
      curProfile = null;
      curSiteHits = [];
      hoverIdx = -1;
      if (csvBtn) csvBtn.hidden = true;
      if (frameBtn) frameBtn.hidden = true;
      draw();
    },
  };
}

/**
 * Remplit une fiche archéologique (#archeo-card) avec ses preuves Attesté / Restitution / Hypothèse (design.md).
 */
export function fillArcheoCard(cardEl, site) {
  if (!cardEl || !site) return;
  const title = cardEl.querySelector('#archeo-title');
  const meta = cardEl.querySelector('#archeo-meta');
  const desc = cardEl.querySelector('#archeo-desc');
  if (title) title.textContent = site.name;
  if (meta) meta.textContent = `${site.period} · Prof. ${site.depthLabel}`;
  if (desc) desc.textContent = site.desc;
  let ev = cardEl.querySelector('#archeo-evidence');
  if (!ev && site.evidence?.length) {
    ev = document.createElement('ul');
    ev.id = 'archeo-evidence';
    cardEl.appendChild(ev);
  }
  if (ev) {
    const LABEL = { A: 'Attesté', R: 'Restitution', H: 'Hypothèse' };
    ev.replaceChildren();
    for (const [lvl, txt] of site.evidence || []) {
      const li = document.createElement('li');
      li.className = `ev ev-${lvl}`;
      const tag = document.createElement('span');
      tag.className = 'ev-tag';
      tag.textContent = LABEL[lvl] || lvl;
      li.append(tag, document.createTextNode(txt));
      ev.appendChild(li);
    }
    ev.hidden = !ev.children.length;
  }
  cardEl.classList.add('open');
  cardEl.inert = false;
}

// Rampes dérivées des shaders de rendu pour synchroniser la barre #legend en mode « Naturel » ou « Sans eau / Asséché »
export const NATURAL_LEGEND_STOPS = [
  [0.0, '#c8b282'], [1.2, '#4c7378'], [3.5, '#22414a'], [9.0, '#0e2436'], [22.0, '#06101e'],
];
export const DRY_LEGEND_STOPS = [
  [0.0, '#d6c499'], [2.5, '#a89268'], [6.5, '#7c6b4c'], [13.5, '#524633'], [22.0, '#362f23'],
];

/**
 * Met à jour la barre #legend-bar (et #legend-title s'il existe) selon le mode actif :
 * - 'bathy' / 'hybrid' : rampe unique DEPTH_STOPS
 * - 'natural' / 'nat'  : colonne d'eau optique naturelle
 * - 'dry'              : cuvette exondée sable & limon
 */
export function syncLegendPalette({ mode = 'bathy', depthStops, dMax = 22 }) {
  const bar = document.getElementById('legend-bar');
  if (!bar) return;
  const stops = mode === 'dry'
    ? DRY_LEGEND_STOPS
    : (mode === 'natural' || mode === 'nat')
      ? NATURAL_LEGEND_STOPS
      : depthStops;
  if (!stops || !stops.length) return;
  bar.style.background = `linear-gradient(90deg, ${stops.map(([d, c]) => `${c} ${(d / dMax * 100).toFixed(2)}%`).join(', ')})`;
  const titleSpan = document.querySelector('#legend-title > span:first-child');
  if (titleSpan) {
    titleSpan.textContent = mode === 'dry' ? 'Fond à sec (m)' : mode === 'nat' || mode === 'natural' ? 'Eau naturelle (m)' : 'Profondeur (m)';
  }
}

/**
 * Régulateur d'économie GPU au repos :
 * - Réveil instantané (60–120 i/s) au moindre mouvement de souris, clic, molette, touche ou contrôle UI
 * - Après `idleAfterMs` d'immobilité complète sans animation proche, abaisse la cadence à `sleepIntervalMs` (~4 i/s)
 */
export function createIdleThrottle({ idleAfterMs = 1650, sleepIntervalMs = 240 } = {}) {
  let lastWake = performance.now();
  let lastDraw = 0;
  const wake = () => { lastWake = performance.now(); };
  for (const ev of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'input', 'change', 'click', 'touchstart', 'resize']) {
    addEventListener(ev, wake, { passive: true, capture: true });
  }
  return {
    wake,
    shouldRender(now, busy = false) {
      if (busy) {
        lastWake = now;
        lastDraw = now;
        return true;
      }
      if (now - lastWake < idleAfterMs) {
        lastDraw = now;
        return true;
      }
      if (now - lastDraw >= sleepIntervalMs) {
        lastDraw = now;
        return true;
      }
      return false;
    },
  };
}

let maqToastTimer = 0;
/**
 * Notification discrète en pastille verre en haut de l'écran (#app-toast).
 */
export function showToast(msg) {
  let el = document.getElementById('app-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'app-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(maqToastTimer);
  maqToastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

/**
 * Ajoute les actions rapides (Partager / Capture HD avec cartouche) en bas du panneau #ui-body des maquettes.
 */
export function mountMaquetteQuickActions({
  renderer,
  scene,
  camera,
  controls = null,
  getTitle = () => document.title,
  getSubtitle = () => '',
  getFilename = () => 'lac_sanguinet_maquette.png',
  getLegendStops = null,
  dMax = 22,
} = {}) {
  let hasSharedCam = false;
  if (camera && controls) {
    const rawHash = location.hash.startsWith('#') ? location.hash.slice(1) : '';
    if (rawHash.includes('v=')) {
      const v = new URLSearchParams(rawHash).get('v')?.split(',').map(Number);
      if (v && v.length === 6 && v.every(Number.isFinite)) {
        const prevDamp = controls.enableDamping;
        controls.enableDamping = false;
        controls.target.set(v[0], v[1], v[2]);
        camera.position.set(v[3], Math.max(4, v[4]), v[5]);
        controls.update();
        controls.enableDamping = prevDamp;
        hasSharedCam = true;
      }
    }
  }

  const uiBody = document.getElementById('ui-body');
  if (!uiBody || uiBody.querySelector('.quick-actions')) return { hasSharedCam };

  const row = document.createElement('div');
  row.className = 'quick-actions';

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.id = 'btn-share';
  shareBtn.className = 'qbtn';
  shareBtn.title = 'Copier le lien direct vers cette vue 3D';
  shareBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>' +
    '<span>Partager</span>';
  shareBtn.addEventListener('click', async () => {
    let shareUrl = window.location.href;
    if (camera && controls) {
      const p = new URLSearchParams();
      p.set('v', [
        Math.round(controls.target.x),
        Math.round(controls.target.y),
        Math.round(controls.target.z),
        Math.round(camera.position.x),
        Math.round(camera.position.y),
        Math.round(camera.position.z),
      ].join(','));
      const hash = `#${p.toString()}`;
      try { history.replaceState(null, '', hash); } catch { /* ignore */ }
      shareUrl = `${location.origin}${location.pathname}${location.search}${hash}`;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Lien de la vue copié dans le presse-papiers');
    } catch {
      showToast('Lien mis à jour dans la barre d’adresse');
    }
  });

  const shotBtn = document.createElement('button');
  shotBtn.type = 'button';
  shotBtn.id = 'btn-shot';
  shotBtn.className = 'qbtn';
  shotBtn.title = 'Télécharger une capture PNG haute définition avec cartouche (Maj+Clic : image brute)';
  shotBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>' +
    '<circle cx="12" cy="13" r="4"/></svg>' +
    '<span>Capture HD</span>';
  shotBtn.addEventListener('click', ev => {
    if (!renderer || !scene || !camera) return;
    const prevPR = renderer.getPixelRatio();
    const hdPR = Math.min(window.devicePixelRatio || 1, 2);
    if (hdPR > prevPR) renderer.setPixelRatio(hdPR);
    renderer.render(scene, camera);

    const srcCv = renderer.domElement;
    const outCv = document.createElement('canvas');
    outCv.width = srcCv.width;
    outCv.height = srcCv.height;
    const ctx = outCv.getContext('2d');
    ctx.drawImage(srcCv, 0, 0);
    if (hdPR !== prevPR) renderer.setPixelRatio(prevPR);

    if (!ev.shiftKey) {
      const s = outCv.width / Math.max(innerWidth, 1);
      const pad = Math.round(18 * s);
      const titleTxt = getTitle() || 'Lac de Cazaux-Sanguinet 3D';
      const subTxt = getSubtitle() || '';
      const stops = typeof getLegendStops === 'function' ? getLegendStops() : null;

      ctx.save();
      ctx.font = `300 ${Math.round(13 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      const titleW = ctx.measureText(titleTxt).width;
      ctx.font = `300 ${Math.round(11 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      const subW = subTxt ? ctx.measureText(subTxt).width : 0;
      const rampW = stops && stops.length ? Math.round(148 * s) : 0;
      const boxW = Math.round(Math.max(titleW, subW, rampW + (rampW ? 52 * s : 0)) + 28 * s);
      const boxH = Math.round((stops && stops.length ? 58 : (subTxt ? 44 : 30)) * s);
      const bx = pad, by = outCv.height - boxH - pad;

      ctx.fillStyle = 'rgba(10, 17, 27, 0.80)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = Math.max(1, s);
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, Math.round(11 * s));
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#eef5fc';
      ctx.font = `300 ${Math.round(13 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(titleTxt, bx + Math.round(14 * s), by + Math.round(9 * s));

      if (subTxt) {
        ctx.fillStyle = 'rgba(203, 219, 236, 0.88)';
        ctx.font = `300 ${Math.round(10.5 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
        ctx.fillText(subTxt, bx + Math.round(14 * s), by + Math.round(26 * s));
      }

      if (stops && stops.length) {
        const rx0 = bx + Math.round(14 * s), ry0 = by + Math.round(43 * s), rh = Math.round(5 * s);
        const grad = ctx.createLinearGradient(rx0, 0, rx0 + rampW, 0);
        for (const [d, c] of stops) grad.addColorStop(Math.min(1, Math.max(0, d / dMax)), c);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(rx0, ry0, rampW, rh, rh * 0.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(203, 219, 236, 0.82)';
        ctx.font = `300 ${Math.round(9.5 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.fillText(`0 → ${dMax} m`, rx0 + rampW + Math.round(7 * s), ry0 + rh * 0.5);
      }

      const srcTxt = '© IGN · OpenStreetMap · i-Boating';
      ctx.font = `300 ${Math.round(10 * s)}px "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif`;
      const sw = Math.round(ctx.measureText(srcTxt).width + 20 * s);
      const sh = Math.round(24 * s);
      const sx = outCv.width - sw - pad, sy = outCv.height - sh - pad;
      if (sx > bx + boxW + Math.round(12 * s)) {
        ctx.fillStyle = 'rgba(10, 17, 27, 0.72)';
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, Math.round(9 * s));
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(203, 219, 236, 0.85)';
        ctx.textBaseline = 'middle';
        ctx.fillText(srcTxt, sx + Math.round(10 * s), sy + sh * 0.5);
      }
      ctx.restore();
    }

    outCv.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = getFilename();
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(ev.shiftKey ? 'Capture PNG brute enregistrée' : 'Capture PNG avec cartouche enregistrée');
    }, 'image/png');
  });

  row.append(shareBtn, shotBtn);
  uiBody.appendChild(row);
  return { hasSharedCam };
}

export function observeInertPanel(el) {
  if (!el || el._inertBound) return;
  el._inertBound = true;
  const syncInert = () => {
    el.inert = !(el.classList.contains('open') || el.classList.contains('on'));
  };
  syncInert();
  new MutationObserver(syncInert).observe(el, { attributes: true, attributeFilter: ['class'] });
}

/**
 * Accessibilité unifiée des maquettes :
 * - rend inertes les tiroirs flottants fermés (#profile-box, #archeo-card) pour qu'ils quittent l'ordre Tab
 * - synchronise aria-valuetext sur tous les curseurs <input type="range">
 */
export function bindMaquetteAccessibility() {
  for (const id of ['profile-box', 'archeo-card']) {
    observeInertPanel(document.getElementById(id));
  }
  for (const input of document.querySelectorAll('.row input[type="range"]')) {
    const out = input.closest('.row')?.querySelector('.row-val');
    if (!out) continue;
    const syncText = () => input.setAttribute('aria-valuetext', out.textContent.trim());
    syncText();
    new MutationObserver(syncText).observe(out, { childList: true, characterData: true, subtree: true });
  }
}

/**
 * Applique la coupe schématique landaise (design.md § Parois de terre : litière, sable clair, bande d'alios, sable ocre,
 * vase sous le lac, liseré clair suivant le profil du sol, sans étiquette géologique) à un MeshStandardMaterial de jupe.
 * Les horizons s'adaptent proportionnellement à la hauteur réelle de la paroi (ex. Gourgue ×16 comme Ports ×4).
 */
export function applyStratigraphySkirtShader(skirtMat, skirtU) {
  skirtMat.customProgramCacheKey = () => 'maquette-skirt-v1';
  skirtMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, skirtU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTop;\nattribute float aSd;\nvarying vec3 vW;\nvarying float vTop;\nvarying float vSd;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTop = aTop;\nvSd = aSd;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vW;
varying float vTop;
varying float vSd;
uniform float uBaseY;
vec3 srgbS(vec3 c) { return pow(c, vec3(2.2)); }
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `
float wallH = max(abs(uBaseY) * 1.06, 38.0);
float wallScale = clamp(wallH / 46.0, 0.85, 8.8);
float t = (vW.x + vW.z) / pow(wallScale, 0.65);
float bRaw = max(vTop - vW.y, 0.0);
float b = bRaw / wallScale;
float lake = smoothstep(-2.0, 2.0, vSd);
float w1 = (n1(t * 0.035) - 0.5) * 2.4 + (n1(t * 0.21) - 0.5) * 0.6;
float w2 = (n1(t * 0.05 + 40.0) - 0.5) * 3.0;
vec3 cl = srgbS(vec3(0.21, 0.16, 0.11));
cl = mix(cl, srgbS(vec3(0.82, 0.80, 0.74)), smoothstep(0.45, 0.95, b));
float aT = 3.2 + w1;
float aB = aT + 1.55 + w2 * 0.35;
cl = mix(cl, srgbS(vec3(0.34, 0.19, 0.09)), smoothstep(aT - 0.3, aT + 0.3, b));
cl = mix(cl, srgbS(vec3(0.83, 0.65, 0.41)), smoothstep(aB - 0.4, aB + 0.7, b));
vec3 cw = srgbS(vec3(0.24, 0.24, 0.19));
cw = mix(cw, srgbS(vec3(0.62, 0.60, 0.54)), smoothstep(0.7, 1.4, b));
cw = mix(cw, srgbS(vec3(0.83, 0.65, 0.41)), smoothstep(5.0 + w1, 7.5 + w1, b));
vec3 c = mix(cl, cw, lake);
float dz = 14.5 + w2 * 1.6;
c = mix(c, srgbS(vec3(0.70, 0.52, 0.33)), smoothstep(dz - 1.5, dz + 1.5, b));
c = mix(c, srgbS(vec3(0.43, 0.40, 0.37)), smoothstep(27.0 + w1 * 2.0, 36.0 + w1 * 2.0, b));
float fw = fwidth(b);
float lam = sin(b * 5.0 + n1(t * 0.1) * 6.0) * (1.0 - smoothstep(0.08, 0.32, fw));
c *= 0.95 + 0.05 * lam;
float grain = h2(floor(vec2(t, b) * 6.0)) - 0.5;
c *= 1.0 + 0.14 * grain * (1.0 - smoothstep(0.05, 0.22, fw));
c *= mix(1.0, 0.52, smoothstep(0.0, 1.0, bRaw / max(vTop - uBaseY, 1.0)));
float edge = 1.0 - smoothstep(0.0, max(fw * 2.0, 0.15), b);
c = mix(c, mix(srgbS(vec3(0.96, 0.92, 0.80)), srgbS(vec3(0.80, 0.95, 1.0)), lake), edge * 0.9);
diffuseColor.rgb = c;
`);
  };
}
