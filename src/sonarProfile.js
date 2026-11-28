// Coupe bathymétrique interactive (survol synchronisé 3D, cadrage latéral, sites archéologiques, export CSV)
// et sondeur temps réel SVG (extraits de src/main.js).
import * as THREE from 'three';

const PROF_GEOM = { Wsvg: 540, Hsvg: 120, padL: 36, padR: 12, padT: 14, padB: 22 };

export function createSonarAndProfileController({
  $, nf, cam, transect, cursor3D, clickPing, camFlight, archeo, poiItems,
  getExag, getWaterY, sampleDepthAt, flyTo, flySite, syncArcheo, showToast, homeTarget,
}) {
  let measureMode = false;
  let lastProfile = null;
  const profileSvgEl = $('profile-svg');
  const profileCsvBtn = $('profile-csv');
  const profileFrameBtn = $('profile-frame');

  // ---------- Sondeur temps réel SVG (squelette persistant : zéro réanalyse innerHTML au survol)
  const sonarSvg = $('sonar-svg');
  const sonarDepthEl = $('sonar-depth');
  const sonarRight = new THREE.Vector3();
  const sonarSamples = new Float32Array(53);
  let lastSonarX = NaN, lastSonarZ = NaN, lastSonarMaxD = 0;

  let sonarDom = null;
  if (sonarSvg) {
    const W_SVG = 256, TOP = 12;
    const x0 = 24, wPlot = W_SVG - x0 - 4, cx = x0 + wPlot * 0.5;
    sonarSvg.innerHTML =
      `<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34"/>` +
      `<stop offset="100%" stop-color="#0a3366" stop-opacity="0.72"/>` +
      `</linearGradient></defs>` +
      `<g id="sn-grid">` +
      [0, 1, 2, 3].map(i =>
        `<line data-i="${i}" x1="${x0}" x2="${W_SVG - 4}" stroke="rgba(186,230,253,${i === 0 ? 0.35 : 0.12})" stroke-dasharray="${i === 0 ? '' : '2 3'}"/>` +
        `<text data-i="${i}" x="${x0 - 3}" text-anchor="end" fill="rgba(186,230,253,0.58)" font-size="8"></text>`
      ).join('') +
      `</g>` +
      `<polygon id="sn-poly" fill="url(#sg)"/>` +
      `<polyline id="sn-line" fill="none" stroke="#7dd3fc" stroke-width="1.7" stroke-linejoin="round"/>` +
      `<line id="sn-beam" x1="${cx.toFixed(1)}" y1="${TOP}" x2="${cx.toFixed(1)}" stroke="#38bdf8" stroke-width="1.2" stroke-dasharray="2 2" opacity="0.85"/>` +
      `<circle id="sn-dot" cx="${cx.toFixed(1)}" r="3.2" fill="#e0f2fe" stroke="#38bdf8" stroke-width="1.5"/>` +
      `<path d="M${(cx - 7).toFixed(1)},${TOP - 1} L${(cx + 8).toFixed(1)},${TOP - 1} L${(cx + 5).toFixed(1)},${TOP + 2} L${(cx - 5).toFixed(1)},${TOP + 2} Z" fill="#e0f2fe" opacity="0.9"/>`;
    sonarDom = {
      lines: [...sonarSvg.querySelectorAll('#sn-grid line')],
      texts: [...sonarSvg.querySelectorAll('#sn-grid text')],
      poly: sonarSvg.querySelector('#sn-poly'),
      line: sonarSvg.querySelector('#sn-line'),
      beam: sonarSvg.querySelector('#sn-beam'),
      dot: sonarSvg.querySelector('#sn-dot'),
    };
  }

  const updateSonar = (wx, wz, force = false) => {
    if (!sonarDom) return;
    if (!force && Math.hypot(wx - lastSonarX, wz - lastSonarZ) < 1.5) return;
    lastSonarX = wx; lastSonarZ = wz;
    sonarRight.set(1, 0, 0).applyQuaternion(cam.quaternion);
    sonarRight.y = 0;
    const rLen = Math.hypot(sonarRight.x, sonarRight.z);
    const rx = rLen > 1e-4 ? sonarRight.x / rLen : 1;
    const rz = rLen > 1e-4 ? sonarRight.z / rLen : 0;

    const N = 52, HALF_SPAN = 150, W_SVG = 256, TOP = 12, BOT = 82;
    const x0 = 24, wPlot = W_SVG - x0 - 4;

    let maxLocal = 0;
    for (let k = 0; k <= N; k++) {
      const off = (k / N - 0.5) * 2 * HALF_SPAN;
      const dk = sampleDepthAt(wx + rx * off, wz + rz * off);
      sonarSamples[k] = dk;
      if (dk > maxLocal) maxLocal = dk;
    }
    const dCenter = sonarSamples[N >> 1];
    const MAX_D = maxLocal > 15.2 ? 22 : maxLocal > 7.5 ? 16 : 8;
    const toY = d => TOP + (Math.min(Math.max(d, 0), MAX_D) / MAX_D) * (BOT - TOP);

    if (MAX_D !== lastSonarMaxD) {
      lastSonarMaxD = MAX_D;
      const ticks = MAX_D === 22 ? [0, 7, 14, 22] : MAX_D === 16 ? [0, 5, 10, 15] : [0, 2, 4, 8];
      for (let i = 0; i < 4; i++) {
        const m = ticks[i];
        const gy = toY(m).toFixed(1);
        sonarDom.lines[i].setAttribute('y1', gy);
        sonarDom.lines[i].setAttribute('y2', gy);
        sonarDom.texts[i].setAttribute('y', (+gy + 3).toFixed(1));
        sonarDom.texts[i].textContent = m === 0 ? '0 m' : String(m);
      }
    }

    let pts = '';
    for (let k = 0; k <= N; k++) {
      pts += `${(x0 + (k / N) * wPlot).toFixed(1)},${toY(sonarSamples[k]).toFixed(1)} `;
    }
    const cyBed = toY(dCenter).toFixed(1);
    sonarDepthEl.textContent = dCenter > 0.05 ? `${nf(dCenter)} m` : 'Berge';
    sonarDom.poly.setAttribute('points', `${x0},${TOP} ${pts}${(x0 + wPlot).toFixed(1)},${TOP}`);
    sonarDom.line.setAttribute('points', pts);
    const showBeam = dCenter > 0.05;
    sonarDom.beam.style.display = showBeam ? '' : 'none';
    sonarDom.dot.style.display = showBeam ? '' : 'none';
    if (showBeam) {
      sonarDom.beam.setAttribute('y2', cyBed);
      sonarDom.dot.setAttribute('cy', cyBed);
    }
  };
  const refreshSonar = () => updateSonar(lastSonarX, lastSonarZ, true);
  if (homeTarget) updateSonar(homeTarget.x, homeTarget.z, true);

  // ---------- Coupe bathymétrique interactive (SVG + sites archéo + cadrage 3D + CSV)
  const findSitesNearProfile = profile => {
    const { dist, samples } = profile;
    if (!samples || samples.length < 2 || dist < 5) return [];
    const a = samples[0], b = samples[samples.length - 1];
    const tx = (b.x - a.x) / dist, tz = (b.z - a.z) / dist;
    const maxPerp = Math.max(180, Math.min(dist * 0.14, 340));
    const hits = [];
    for (const s of archeo.sites) {
      const dx = s.x - a.x, dz = s.z - a.z;
      const along = dx * tx + dz * tz;
      const perp = Math.abs(-dx * tz + dz * tx);
      if (along >= -30 && along <= dist + 30 && perp <= maxPerp) {
        const clamped = Math.min(Math.max(along, 0), dist);
        const idx = Math.round((clamped / dist) * (samples.length - 1));
        hits.push({ site: s, along: clamped, perp, depth: samples[idx].depth });
      }
    }
    return hits.sort((p, q) => p.along - q.along);
  };

  const frameProfile3D = profile => {
    if (!profile || profile.samples.length < 2) return;
    const a = profile.samples[0], b = profile.samples[profile.samples.length - 1];
    const d = Math.max(profile.dist, 40);
    const tx = (b.x - a.x) / d, tz = (b.z - a.z) / d;
    const nxP = -tz, nzP = tx;
    const midX = (a.x + b.x) * 0.5, midZ = (a.z + b.z) * 0.5;
    const midY = Math.min(0, -profile.avgD * getExag() * 0.35);
    const standBack = THREE.MathUtils.clamp(d * 0.88, 220, 9200);
    const camH = THREE.MathUtils.clamp(d * 0.44, 140, 4200);
    clickPing.trigger(midX, getWaterY(), midZ, '#ffd166');
    flyTo(
      new THREE.Vector3(midX, midY, midZ),
      new THREE.Vector3(midX + nxP * standBack, camH, midZ + nzP * standBack),
      1050
    );
  };

  const renderProfileSVG = profile => {
    lastProfile = profile;
    if (profileCsvBtn) profileCsvBtn.hidden = false;
    if (profileFrameBtn) profileFrameBtn.hidden = false;
    const { dist, maxD, avgD = 0, maxSlope = 0, samples } = profile;
    const maxScale = Math.max(Math.ceil(maxD / 2) * 2, 4);
    const { Wsvg, Hsvg, padL, padR, padT, padB } = PROF_GEOM;
    const plotW = Wsvg - padL - padR, plotH = Hsvg - padT - padB;
    const pts = samples.map(s => {
      const x = padL + (s.dist / Math.max(dist, 1)) * plotW;
      const y = padT + (Math.min(s.depth, maxScale) / maxScale) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const area = `M ${padL},${padT} L ${pts.join(' L ')} L ${padL + plotW},${padT} Z`;
    const curve = `M ${pts.join(' L ')}`;
    const midD = nf(maxScale / 2, maxScale % 2 ? 1 : 0);
    const slopeTxt = maxSlope > 0.5 ? ` · Pente max <b>${nf(Math.min(maxSlope, 99), 0)} %</b>` : '';
    const siteHits = findSitesNearProfile(profile);
    const sitesNote = siteHits.length ? ` · <span style="color:#fbbf24">${siteHits.length} site${siteHits.length > 1 ? 's' : ''} archéo</span>` : '';
    $('profile-info').innerHTML =
      `<b>Coupe</b> · Dist. <b>${nf(dist, 0)} m</b> · Max <b>${nf(maxD)} m</b> · Moy. <b>${nf(avgD)} m</b>${slopeTxt}${sitesNote}`;

    let lastLabelX = -1e9;
    const siteSvg = siteHits.map((h, idx) => {
      const sx = padL + (h.along / Math.max(dist, 1)) * plotW;
      const sy = padT + (Math.min(h.depth, maxScale) / maxScale) * plotH;
      const shortName = h.site.short.replace(/\s*\([^)]*\)/, '');
      const rowY = sx - lastLabelX < 52 && idx % 2 === 1 ? padT + 20 : padT + 9;
      if (sx - lastLabelX >= 52 || idx % 2 === 0) lastLabelX = sx;
      const anchor = sx < padL + 32 ? 'start' : sx > padL + plotW - 32 ? 'end' : 'middle';
      return `<g class="prof-site" data-site="${h.site.id}" style="cursor:pointer;">` +
        `<line x1="${sx.toFixed(1)}" y1="${padT}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" stroke="#fbbf24" stroke-width="1.1" stroke-dasharray="2 2" opacity="0.85"/>` +
        `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="3.6" fill="#fbbf24" stroke="#0b1523" stroke-width="1.2"/>` +
        `<text x="${sx.toFixed(1)}" y="${rowY}" text-anchor="${anchor}" fill="#fde68a" font-size="9.2">${shortName}</text>` +
        `</g>`;
    }).join('');

    profileSvgEl.setAttribute('viewBox', `0 0 ${Wsvg} ${Hsvg}`);
    profileSvgEl.innerHTML = `
      <defs>
        <linearGradient id="pgrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#63c5c8" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#0b3b6e" stop-opacity="0.88"/>
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${padT}" x2="${padL + plotW}" y2="${padT}" stroke="rgba(165,210,235,0.45)" stroke-dasharray="3 3"/>
      <line x1="${padL}" y1="${padT + plotH / 2}" x2="${padL + plotW}" y2="${padT + plotH / 2}" stroke="rgba(165,210,235,0.18)"/>
      <line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="rgba(165,210,235,0.22)"/>
      <path d="${area}" fill="url(#pgrad)"/>
      <path d="${curve}" fill="none" stroke="#ffd166" stroke-width="2" stroke-linejoin="round"/>
      ${siteSvg}
      <text x="${padL - 5}" y="${padT + 4}" text-anchor="end" fill="#9ad8f5" font-size="9.5">0 m</text>
      <text x="${padL - 5}" y="${padT + plotH / 2 + 3}" text-anchor="end" fill="#9ad8f5" font-size="9.5">${midD} m</text>
      <text x="${padL - 5}" y="${padT + plotH + 3}" text-anchor="end" fill="#9ad8f5" font-size="9.5">${maxScale} m</text>
      <text x="${padL}" y="${Hsvg - 5}" fill="#cfe6f5" font-size="9.5">0 m</text>
      <text x="${padL + plotW / 2}" y="${Hsvg - 5}" text-anchor="middle" fill="#cfe6f5" font-size="9.5">${nf(dist / 2, 0)} m</text>
      <text x="${padL + plotW}" y="${Hsvg - 5}" text-anchor="end" fill="#cfe6f5" font-size="9.5">${nf(dist, 0)} m</text>
      <g id="prof-hover" style="display:none;pointer-events:none;">
        <line id="prof-hline" y1="${padT}" y2="${padT + plotH}" stroke="#ffd166" stroke-width="1" stroke-dasharray="2 2" opacity="0.8"/>
        <circle id="prof-hdot" r="3.6" fill="#ffd166" stroke="#0b1523" stroke-width="1.2"/>
        <rect id="prof-hbg" rx="5" ry="5" height="17" fill="rgba(10,17,27,0.9)" stroke="rgba(255,209,102,0.4)" stroke-width="0.8"/>
        <text id="prof-htxt" fill="#fef3c7" font-size="10" text-anchor="middle"></text>
      </g>
    `;
    profileSvgEl.querySelectorAll('.prof-site').forEach(gEl => {
      gEl.addEventListener('click', ev => {
        ev.stopPropagation();
        const s = archeo.sites.find(it => it.id === gEl.dataset.site);
        if (!s) return;
        if ($('archeo') && !$('archeo').checked) { $('archeo').checked = true; syncArcheo(); }
        const poiMatch = poiItems.find(p => p.isArcheo && p.pos.x === s.x && p.pos.z === s.z);
        if (poiMatch) poiMatch.el.click();
        else flySite(s);
      });
    });
    profileSvgEl.dataset.maxScale = String(maxScale);
    $('profile-box').classList.add('open');
  };

  if (profileSvgEl) {
    profileSvgEl.style.cursor = 'crosshair';
    profileSvgEl.addEventListener('pointermove', e => {
      if (!lastProfile || !lastProfile.samples.length) return;
      const r = profileSvgEl.getBoundingClientRect();
      const { Wsvg, padL, padR, padT, padB, Hsvg } = PROF_GEOM;
      const plotW = Wsvg - padL - padR, plotH = Hsvg - padT - padB;
      const svgX = ((e.clientX - r.left) / Math.max(1, r.width)) * Wsvg;
      const u = Math.min(Math.max((svgX - padL) / plotW, 0), 1);
      const idx = Math.round(u * (lastProfile.samples.length - 1));
      const s = lastProfile.samples[idx];
      const maxScale = +(profileSvgEl.dataset.maxScale || 4);
      const hx = padL + u * plotW;
      const hy = padT + (Math.min(s.depth, maxScale) / maxScale) * plotH;
      const hg = $('prof-hover');
      if (hg) {
        hg.style.display = '';
        $('prof-hline').setAttribute('x1', hx.toFixed(1));
        $('prof-hline').setAttribute('x2', hx.toFixed(1));
        $('prof-hdot').setAttribute('cx', hx.toFixed(1));
        $('prof-hdot').setAttribute('cy', hy.toFixed(1));
        const label = `${nf(s.dist, 0)} m · ${nf(s.depth)} m`;
        const tw = Math.max(66, label.length * 5.8 + 12);
        const bx = Math.min(Math.max(hx - tw * 0.5, padL + 2), padL + plotW - tw - 2);
        const by = Math.max(padT + 1, hy - 22);
        $('prof-hbg').setAttribute('x', bx.toFixed(1));
        $('prof-hbg').setAttribute('y', by.toFixed(1));
        $('prof-hbg').setAttribute('width', tw.toFixed(1));
        const ht = $('prof-htxt');
        ht.setAttribute('x', (bx + tw * 0.5).toFixed(1));
        ht.setAttribute('y', (by + 11.8).toFixed(1));
        ht.textContent = label;
      }
      cursor3D.setPoint(s.x, s.z, Math.max(s.depth, 0.08), getExag(), getWaterY());
      if (s.depth > 0.05) updateSonar(s.x, s.z);
    });
    profileSvgEl.addEventListener('pointerleave', () => {
      const hg = $('prof-hover');
      if (hg) hg.style.display = 'none';
      cursor3D.hide();
    });
    profileSvgEl.addEventListener('click', e => {
      if (!lastProfile || !lastProfile.samples.length) return;
      const r = profileSvgEl.getBoundingClientRect();
      const { Wsvg, padL, padR } = PROF_GEOM;
      const plotW = Wsvg - padL - padR;
      const svgX = ((e.clientX - r.left) / Math.max(1, r.width)) * Wsvg;
      const u = Math.min(Math.max((svgX - padL) / plotW, 0), 1);
      const s = lastProfile.samples[Math.round(u * (lastProfile.samples.length - 1))];
      clickPing.trigger(s.x, getWaterY(), s.z, '#ffd166');
      camFlight.focusPoint(new THREE.Vector3(s.x, 0, s.z), { zoomFactor: 0.78, minDist: 200, maxDist: 3600, maxArc: 420 });
    });
  }

  if (profileFrameBtn) {
    profileFrameBtn.onclick = () => { if (lastProfile) frameProfile3D(lastProfile); };
  }

  if (profileCsvBtn) {
    profileCsvBtn.onclick = () => {
      if (!lastProfile) return;
      const rows = ['distance_m;profondeur_m;x_local_m;z_local_m'];
      for (const s of lastProfile.samples) {
        rows.push(`${s.dist.toFixed(2)};${s.depth.toFixed(2)};${s.x.toFixed(2)};${s.z.toFixed(2)}`);
      }
      const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `coupe_lac_sanguinet_${Math.round(lastProfile.dist)}m.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('Coupe CSV téléchargée');
    };
  }

  const closeMeasurePanel = () => {
    measureMode = false;
    lastProfile = null;
    if (profileCsvBtn) profileCsvBtn.hidden = true;
    if (profileFrameBtn) profileFrameBtn.hidden = true;
    document.body.classList.remove('measure-mode');
    $('btn-cut').classList.remove('active');
    transect.clear();
    $('profile-box').classList.remove('open');
  };

  const setMeasureMode = on => {
    measureMode = on;
    document.body.classList.toggle('measure-mode', on);
    $('btn-cut').classList.toggle('active', on);
    if (on) {
      lastProfile = null;
      if (profileCsvBtn) profileCsvBtn.hidden = true;
      if (profileFrameBtn) profileFrameBtn.hidden = true;
      $('profile-info').innerHTML = '<b>Coupe bathymétrique</b> — cliquez un 1ᵉʳ point sur le lac';
      profileSvgEl.replaceChildren();
      $('profile-box').classList.add('open');
    }
  };

  $('btn-cut').onclick = () => {
    if (measureMode || $('profile-box').classList.contains('open')) closeMeasurePanel();
    else setMeasureMode(true);
  };
  $('profile-close').onclick = closeMeasurePanel;

  return {
    isMeasureMode: () => measureMode,
    getLastProfile: () => lastProfile,
    closeMeasurePanel,
    setMeasureMode,
    renderProfileSVG,
    updateSonar,
    refreshSonar,
  };
}
