// Console technique & téléchargements façon Windows PowerShell (compacte, temps réel, zéro allocation par frame)
import { PARTS, getState, fraction, onProgress } from './dataLoader.js';

const PART_SHORT = {
  base: 'base-10m.bin',
  detail: 'bathy-5m.bin',
  sang: 'ortho-sanguinet',
  decor: 'decor-3d-hd.glb',
  photo: 'ortho-lac-hd',
  nord: 'ortho-cazaux',
  sud: 'ortho-navarrosse',
};

const padR = (s, n) => (s.length >= n ? s.slice(0, n) : s + ' '.repeat(n - s.length));
const padL = (s, n) => (s.length >= n ? s : ' '.repeat(n - s.length) + s);
const fmtMo = bytes => `${(bytes / 1e6).toFixed(1)} Mo`;
const nowHms = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
};

function makeBar(f, width = 10) {
  const filled = Math.max(0, Math.min(width, Math.round(f * width)));
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

function injectPsStyles() {
  if (document.getElementById('ps-console-css')) return;
  const st = document.createElement('style');
  st.id = 'ps-console-css';
  st.textContent = `
    #ps-console {
      position: fixed;
      left: 14px;
      bottom: 64px;
      z-index: 23;
      width: min(236px, calc(100vw - 24px));
      border-radius: 9px;
      overflow: hidden;
      background: rgba(8, 15, 25, 0.62);
      backdrop-filter: blur(14px) saturate(135%);
      -webkit-backdrop-filter: blur(14px) saturate(135%);
      border: 1px solid rgba(148, 197, 255, 0.14);
      box-shadow: 0 8px 22px rgba(0, 0, 0, 0.28);
      font-family: "Cascadia Mono", "Cascadia Code", Consolas, ui-monospace, monospace;
      color: rgba(226, 241, 255, 0.88);
      opacity: 0.78;
      transition: left 0.22s ease, opacity 0.18s ease, width 0.2s ease, background 0.18s ease;
      user-select: text;
    }
    #ps-console:hover,
    #ps-console:focus-within {
      opacity: 1;
      background: rgba(8, 15, 25, 0.78);
      border-color: rgba(148, 197, 255, 0.24);
    }
    #ps-console.minimized {
      width: auto;
      max-width: min(224px, calc(100vw - 24px));
      border-radius: 999px;
    }
    body.intro #ps-console,
    body.tour-on #ps-console {
      opacity: 0;
      pointer-events: none;
    }
    #ps-console.hidden {
      display: none !important;
    }
    /* Décale proprement la console quand le panneau #ui de gauche est ouvert : zéro superposition */
    body:has(#ui:not(.collapsed)) #ps-console {
      left: 294px;
    }
    .ps-titlebar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 4px 7px 4px 8px;
      background: rgba(255, 255, 255, 0.03);
      border-bottom: 1px solid rgba(148, 197, 255, 0.10);
      user-select: none;
      cursor: pointer;
    }
    #ps-console.minimized .ps-titlebar {
      border-bottom: none;
      padding: 3px 6px 3px 9px;
    }
    .ps-title-left {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }
    .ps-badge-ico {
      color: rgba(125, 211, 252, 0.85);
      font-size: 9px;
      letter-spacing: -0.02em;
      flex-shrink: 0;
    }
    .ps-title-txt {
      font-size: 9px;
      color: rgba(203, 219, 236, 0.74);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #ps-console.minimized .ps-title-txt {
      display: none;
    }
    .ps-status-pill {
      padding: 1px 5px;
      border-radius: 999px;
      font-size: 8.5px;
      background: rgba(52, 211, 153, 0.10);
      border: 1px solid rgba(52, 211, 153, 0.24);
      color: rgba(110, 231, 183, 0.90);
      white-space: nowrap;
      flex-shrink: 0;
      font-variant-numeric: tabular-nums;
    }
    .ps-status-pill.dl {
      background: rgba(56, 189, 248, 0.14);
      border-color: rgba(56, 189, 248, 0.36);
      color: #bae6fd;
    }
    .ps-win-btns {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
    }
    .ps-wbtn {
      width: 17px;
      height: 16px;
      border-radius: 4px;
      border: none;
      background: transparent;
      color: rgba(203, 219, 236, 0.62);
      font: inherit;
      font-size: 9.5px;
      line-height: 1;
      cursor: pointer;
      display: grid;
      place-items: center;
    }
    .ps-wbtn:hover { background: rgba(255, 255, 255, 0.10); color: #fff; }
    .ps-wbtn:focus-visible { outline: 2px solid #38bdf8; outline-offset: 1px; }

    .ps-body {
      padding: 5px 7px 6px;
      font-size: 8.8px;
      line-height: 1.32;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #ps-console.minimized .ps-body { display: none; }

    .ps-sec-head {
      display: flex;
      justify-content: space-between;
      font-size: 8.2px;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: rgba(148, 197, 238, 0.56);
      border-bottom: 1px solid rgba(148, 197, 255, 0.09);
      padding-bottom: 2px;
    }
    .ps-dl-list {
      display: flex;
      flex-direction: column;
      gap: 1px;
      white-space: pre;
      font-variant-numeric: tabular-nums;
      max-height: 76px;
      overflow-y: auto;
      --scrollbar-thumb: rgba(148, 184, 224, 0.45);
      --scrollbar-track: transparent;
      scrollbar-width: thin;
      scrollbar-color: var(--scrollbar-thumb) var(--scrollbar-track);
    }
    .ps-row { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
    .ps-tag-ok { color: rgba(52, 211, 153, 0.85); }
    .ps-tag-dl { color: #38bdf8; }
    .ps-tag-wait { color: #fbbf24; }
    .ps-tag-err { color: #f87171; }
    .ps-tag-idle { color: rgba(148, 163, 184, 0.50); }
    .ps-bar-txt { color: rgba(56, 189, 248, 0.82); }
    .ps-bar-done { color: rgba(52, 211, 153, 0.72); }
    .ps-dim { color: rgba(186, 214, 240, 0.54); }

    .ps-tech {
      padding: 4px 6px;
      border-radius: 5px;
      background: rgba(0, 10, 22, 0.34);
      border: 1px solid rgba(148, 197, 255, 0.09);
      white-space: pre-wrap;
      font-variant-numeric: tabular-nums;
      color: rgba(219, 234, 254, 0.84);
      font-size: 8.6px;
      line-height: 1.38;
    }
    .ps-tech b { color: rgba(125, 211, 252, 0.88); font-weight: 400 !important; }
    .ps-tech em { font-style: normal; color: rgba(110, 231, 183, 0.88); }

    .ps-log {
      font-size: 8.2px;
      color: rgba(186, 230, 253, 0.58);
      border-top: 1px solid rgba(148, 197, 255, 0.08);
      padding-top: 3px;
      max-height: 15px;
      overflow: hidden;
    }
    .ps-log-line {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    @media (max-width: 720px) {
      #ps-console {
        left: 10px !important;
        bottom: 58px;
      }
    }
  `;
  document.head.appendChild(st);
}

export function createPsConsole({ toggleBtn, getProfileLabel, getWaterNgf } = {}) {
  injectPsStyles();

  const root = document.createElement('section');
  root.id = 'ps-console';
  root.className = 'minimized';
  root.setAttribute('aria-label', 'Console technique PowerShell');
  root.innerHTML = `
    <div class="ps-titlebar" title="Cliquer pour déplier ou réduire la télémétrie">
      <div class="ps-title-left">
        <span class="ps-badge-ico" aria-hidden="true">&gt;_</span>
        <span class="ps-title-txt">Télémétrie</span>
      </div>
      <span class="ps-status-pill" id="ps-pill">PRÊT</span>
      <div class="ps-win-btns">
        <button type="button" class="ps-wbtn" id="ps-min" title="Déplier / réduire" aria-label="Déplier la console">+</button>
        <button type="button" class="ps-wbtn" id="ps-close" title="Masquer (rouvrir avec >_ PS)" aria-label="Masquer la console">✕</button>
      </div>
    </div>
    <div class="ps-body">
      <div class="ps-sec-head"><span>Couches</span><span id="ps-dl-sum">0.0 Mo</span></div>
      <div class="ps-dl-list" id="ps-dl-list"></div>
      <div class="ps-sec-head"><span>WebGL</span><span id="ps-fps-tag">-- FPS</span></div>
      <div class="ps-tech" id="ps-tech">Initialisation…</div>
      <div class="ps-log" id="ps-log"></div>
    </div>
  `;
  document.body.appendChild(root);

  const titlebarEl = root.querySelector('.ps-titlebar');
  const pillEl = root.querySelector('#ps-pill');
  const dlSumEl = root.querySelector('#ps-dl-sum');
  const dlListEl = root.querySelector('#ps-dl-list');
  const fpsTagEl = root.querySelector('#ps-fps-tag');
  const techEl = root.querySelector('#ps-tech');
  const logEl = root.querySelector('#ps-log');
  const minBtn = root.querySelector('#ps-min');
  const closeBtn = root.querySelector('#ps-close');

  const logs = [];
  const lastStatus = new Map();

  const pushLog = (msg) => {
    logs.push(`${nowHms()} ${msg}`);
    if (logs.length > 1) logs.shift();
    logEl.replaceChildren();
    for (const l of logs) {
      const div = document.createElement('div');
      div.className = 'ps-log-line';
      div.textContent = l;
      logEl.appendChild(div);
    }
  };

  pushLog('WebGL2 prêt · IGN LiDAR HD');

  const syncToggleBtn = () => {
    if (!toggleBtn) return;
    const vis = !root.classList.contains('hidden');
    toggleBtn.classList.toggle('active', vis);
    toggleBtn.setAttribute('aria-pressed', String(vis));
  };

  const toggleMinimized = () => {
    const m = root.classList.toggle('minimized');
    minBtn.textContent = m ? '+' : '−';
    minBtn.setAttribute('aria-label', m ? 'Déplier la console' : 'Réduire la console');
  };

  minBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMinimized();
  });
  titlebarEl.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    toggleMinimized();
  });
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    root.classList.add('hidden');
    syncToggleBtn();
  });
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      if (root.classList.contains('hidden')) {
        root.classList.remove('hidden', 'minimized');
        minBtn.textContent = '−';
      } else if (root.classList.contains('minimized')) {
        root.classList.remove('minimized');
        minBtn.textContent = '−';
      } else {
        root.classList.add('hidden');
      }
      syncToggleBtn();
    });
    syncToggleBtn();
  }

  let activeDownloads = 0;

  const renderDownloads = () => {
    let totalGot = 0;
    let wantedDone = 0;
    let wantedTotal = 0;
    activeDownloads = 0;

    const lines = [];
    for (const p of PARTS) {
      const s = getState(p.id);
      const prev = lastStatus.get(p.id);
      if (prev !== s.status) {
        lastStatus.set(p.id, s.status);
        if (s.status === 'loading') pushLog(`GET /data/${PART_SHORT[p.id] || p.id}…`);
        else if (s.status === 'done') pushLog(`OK  ${PART_SHORT[p.id] || p.id} (${fmtMo(Math.max(s.got, p.mo * 1e6))})`);
        else if (s.status === 'error') pushLog(`ERR ${PART_SHORT[p.id] || p.id} (échec réseau)`);
      }

      if (!p.required && !s.wanted && s.status === 'idle') continue;
      wantedTotal++;
      if (s.status === 'done') wantedDone++;
      if (s.status === 'loading') activeDownloads++;

      const bytes = s.status === 'done' ? Math.max(s.got, p.mo * 1e6) : s.got;
      totalGot += bytes;
      const frac = fraction(p.id);
      const name = padR((PART_SHORT[p.id] || p.id).replace(/\.(bin|glb)$/, ''), 12);

      let tagCls = 'ps-tag-idle';
      let tag = '·';
      if (s.status === 'done') { tagCls = 'ps-tag-ok'; tag = '✓'; }
      else if (s.status === 'loading') { tagCls = 'ps-tag-dl'; tag = '↓'; }
      else if (s.status === 'error') { tagCls = 'ps-tag-err'; tag = '!'; }
      else if (s.wanted) { tagCls = 'ps-tag-wait'; tag = '…'; }

      const barCls = s.status === 'done' ? 'ps-bar-done' : 'ps-bar-txt';
      lines.push(
        `<div class="ps-row">` +
          `<span><span class="${tagCls}">${tag}</span> ${name}</span>` +
          `<span><span class="${barCls}">${makeBar(frac, 5)}</span> <span class="ps-dim">${padL(fmtMo(bytes), 6)}</span></span>` +
        `</div>`
      );
    }

    dlListEl.innerHTML = lines.join('');
    dlSumEl.textContent = `${wantedDone}/${wantedTotal} · ${fmtMo(totalGot)}`;

    if (activeDownloads > 0) {
      pillEl.textContent = `DL ${wantedDone}/${wantedTotal}`;
      pillEl.classList.add('dl');
    } else {
      pillEl.textContent = `HD ${wantedDone}/${wantedTotal}`;
      pillEl.classList.remove('dl');
    }
  };

  onProgress(renderDownloads);
  renderDownloads();

  // Télémétrie GPU/WebGL cadencée à ~2 Hz (appelée depuis la boucle de rendu sans allocation)
  let frames = 0;
  let accMs = 0;
  let lastT = performance.now();

  const tick = (renderMs, renderer, qualityState, busyNow, camPos) => {
    frames++;
    accMs += renderMs;
    const now = performance.now();
    const elapsed = now - lastT;
    if (elapsed < 500) return;

    const fps = Math.round((frames * 1000) / elapsed);
    const cpuMs = (accMs / Math.max(frames, 1)).toFixed(1);
    frames = 0;
    accMs = 0;
    lastT = now;

    if (root.classList.contains('hidden')) return;

    const modeTag = busyNow ? '' : ' veille';
    fpsTagEl.textContent = `${fps} FPS · ${cpuMs} ms${modeTag}`;
    if (activeDownloads === 0) {
      pillEl.textContent = `${fps} FPS`;
    }

    if (root.classList.contains('minimized')) return;

    const ri = renderer.info.render;
    const rm = renderer.info.memory;
    const dpr = qualityState?.pixelRatio ? qualityState.pixelRatio.toFixed(2) : window.devicePixelRatio.toFixed(2);
    const w = renderer.domElement.width;
    const h = renderer.domElement.height;
    const alt = camPos ? Math.round(camPos.y) : 0;
    const prof = getProfileLabel ? getProfileLabel() : (document.body.dataset.profile || 'lac');
    const ngfRaw = getWaterNgf ? getWaterNgf() : '20,70 m';
    const ngf = ngfRaw.replace(/\s*NGF$/i, '').trim();
    const probe = document.getElementById('read')?.textContent?.trim() || '—';

    techEl.innerHTML =
      `<b>GPU</b> ${ri.calls} draws · ${(ri.triangles / 1000).toFixed(0)}k tri · ${rm.textures} tex\n` +
      `<b>VUE</b> ${w}×${h} · Alt ${alt} m · <em>${ngf}</em>`;
  };

  return {
    el: root,
    tick,
    log: pushLog,
    show() { root.classList.remove('hidden'); syncToggleBtn(); },
    hide() { root.classList.add('hidden'); syncToggleBtn(); },
  };
}
