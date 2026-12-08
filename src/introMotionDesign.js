// Carte 2D vectorielle statique d'ouverture (0 contexte WebGL, 0 animation pendant le chargement -> zéro saccade) :
// - Vrai rivage de Cazaux-Sanguinet + 5 isobathes réelles Z17 (−2 m à −19 m) + 3 repères bathymétriques
// - Sortie en fondu croisé direct vers le lac 3D filaire : getCameraState() place la caméra 3D exactement sur le dessin
import { Vector3 } from 'three';
import { INTRO_VIEWBOX, INTRO_GEO, SHORE_PATH, ISOBATH_PATHS, INTRO_MARKERS } from './introVectorData.js';

export const INTRO_DRAW_MS = 0;
const MATCH_FOV = 40; // focale de la caméra 3D placée à la verticale du dessin

function injectMotionIntroStyles() {
  if (document.getElementById('intro-md-css')) return;
  const st = document.createElement('style');
  st.id = 'intro-md-css';
  st.textContent = `
    .imd-stage {
      position: absolute; inset: 0; z-index: 0;
      display: flex; align-items: center; justify-content: center;
      overflow: hidden; pointer-events: none;
      background:
        radial-gradient(ellipse 62% 52% at 50% 47%, rgba(56, 189, 248, 0.11) 0%, rgba(10, 40, 74, 0.22) 48%, transparent 78%),
        radial-gradient(circle at 50% 50%, #081525 0%, #050c16 100%);
    }
    .imd-grid {
      position: absolute; inset: 0; opacity: 1; transition: opacity 0.28s ease-out;
      background-image:
        linear-gradient(rgba(125, 211, 252, 0.045) 1px, transparent 1px),
        linear-gradient(90deg, rgba(125, 211, 252, 0.045) 1px, transparent 1px);
      background-size: 56px 56px;
      mask-image: radial-gradient(circle at 50% 48%, black 22%, transparent 76%);
      -webkit-mask-image: radial-gradient(circle at 50% 48%, black 22%, transparent 76%);
    }
    .imd-coords {
      position: absolute; top: 20px; left: 24px; z-index: 2; transition: opacity 0.26s ease-out;
      font-size: 11px; letter-spacing: 0.08em;
      color: rgba(186, 230, 253, 0.52); font-variant-numeric: tabular-nums;
    }
    .imd-coords-r {
      position: absolute; top: 20px; right: 24px; z-index: 2; transition: opacity 0.26s ease-out;
      font-size: 11px; letter-spacing: 0.08em;
      color: rgba(186, 230, 253, 0.52); font-variant-numeric: tabular-nums;
    }
    .imd-marker { transition: opacity 0.26s ease-out; }
    .imd-tilt {
      position: absolute; left: 4vw; right: 4vw; top: 18%; bottom: 30%;
      max-width: 660px; max-height: 720px; margin: auto;
    }
    .imd-svg {
      width: 100%; height: 100%; overflow: visible;
    }
    .imd-shore-stroke {
      fill: none; stroke: #7dd3fc; stroke-width: 2.6;
      stroke-linecap: round; stroke-linejoin: round;
    }
    .imd-iso {
      fill: none; stroke-width: 1.5;
      stroke-linecap: round; stroke-linejoin: round;
    }
    .imd-marker-lbl {
      font-family: "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      font-size: 21px; font-weight: 300; fill: #e0f2fe;
      letter-spacing: 0.01em;
    }
    .imd-marker-stat {
      font-family: "IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif;
      font-size: 18px; font-weight: 300; fill: #38bdf8;
    }
    @media (max-width: 640px) {
      .imd-coords, .imd-coords-r { display: none; }
      .imd-marker-lbl { font-size: 34px; }
      .imd-marker-stat { font-size: 30px; }
    }
    @media (max-height: 480px) {
      .imd-marker { display: none; }
    }
  `;
  document.head.appendChild(st);
}

export function createIntroMotionDesign({ container }) {
  // Dessin déjà écrit dans le HTML (tools/loaderShellPlugin.mjs) : on le reprend, sans le redessiner
  const existing = container.querySelector('.imd-stage');
  const stage = existing || document.createElement('div');
  if (!existing) injectMotionIntroStyles();
  if (!existing) {
  stage.className = 'imd-stage';
  stage.setAttribute('aria-hidden', 'true');

  const isobathsMarkup = ISOBATH_PATHS.map((iso, i) => (
    `<path class="imd-iso" data-iso="${i}" d="${iso.d}" stroke="${iso.color}" stroke-opacity="${iso.opacity}" />`
  )).join('');

  const markersMarkup = INTRO_MARKERS.map((m, i) => {
    const [x, y] = m.pos;
    const tx = x + m.dx;
    return `
      <g class="imd-marker" data-m="${i}">
        <circle cx="${x}" cy="${y}" r="14" fill="rgba(56,189,248,0.18)" />
        <circle cx="${x}" cy="${y}" r="5.5" fill="#7dd3fc" stroke="#060f1a" stroke-width="2" />
        <text class="imd-marker-lbl" x="${tx}" y="${y + m.dy}" text-anchor="${m.anchor}">${m.label}</text>
        <text class="imd-marker-stat" x="${tx}" y="${y + m.dy}" dy="1.15em" text-anchor="${m.anchor}">${m.stat}</text>
      </g>
    `;
  }).join('');

  stage.innerHTML = `
    <div class="imd-grid"></div>
    <div class="imd-coords">44°29'N · 01°09'O — Landes &amp; Gironde</div>
    <div class="imd-coords-r">5 800 ha · profondeur max. 21,7 m</div>
    <div class="imd-tilt">
      <svg class="imd-svg" viewBox="${INTRO_VIEWBOX}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="imd-lake-grad" cx="46%" cy="46%" r="54%">
            <stop offset="0%" stop-color="#0a4886" stop-opacity="0.58" />
            <stop offset="55%" stop-color="#126da8" stop-opacity="0.34" />
            <stop offset="100%" stop-color="#58c7cb" stop-opacity="0.16" />
          </radialGradient>
          <clipPath id="imd-shore-clip">
            <path d="${SHORE_PATH}" />
          </clipPath>
        </defs>
        <path class="imd-shore-fill" d="${SHORE_PATH}" fill="url(#imd-lake-grad)" />
        <g clip-path="url(#imd-shore-clip)">
          ${isobathsMarkup}
        </g>
        <path class="imd-shore-stroke" d="${SHORE_PATH}" />
        ${markersMarkup}
      </svg>
    </div>
  `;
  container.insertBefore(stage, container.firstChild);
  }

  const tiltEl = stage.querySelector('.imd-tilt');
  const markerEls = [...stage.querySelectorAll('.imd-marker')];
  const gridEl = stage.querySelector('.imd-grid');
  const coordEls = [...stage.querySelectorAll('.imd-coords, .imd-coords-r')];
  const svgEl = stage.querySelector('.imd-svg');

  // Le dessin occupe la place libre entre le titre et la carte de chargement
  const head = container.querySelector('.load-stage-head');
  const box = container.querySelector('#load-box');
  const fit = () => {
    if (!head || !box || !box.offsetHeight) return;
    const headBottom = head.offsetTop + head.offsetHeight / 2;
    const padBottom = parseFloat(getComputedStyle(container).paddingBottom) || 0;
    box.style.maxHeight = `${Math.max(120, Math.floor(container.clientHeight - headBottom - 8 - padBottom))}px`;
    tiltEl.style.top = `${Math.round(headBottom + 8)}px`;
    tiltEl.style.bottom = `${Math.max(0, Math.round(container.clientHeight - box.offsetTop + 8))}px`;
  };
  const sizeWatch = new ResizeObserver(fit);
  for (const el of [container, head, box]) if (el) sizeWatch.observe(el);
  fit();

  let exited = false, disposed = false;
  return {
    setHovered() {},
    setSelected() {},
    setProgress() {},
    accelerateExit() {
      if (exited) return;
      exited = true;
      sizeWatch.disconnect();
      if (gridEl) gridEl.style.opacity = '0';
      for (const c of coordEls) c.style.opacity = '0';
      for (const m of markerEls) m.style.opacity = '0';
    },
    getCameraState() {
      const r = svgEl.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const pxPerUnit = Math.min(r.width / INTRO_GEO.width, r.height / INTRO_GEO.height);
      const pxPerMetre = pxPerUnit * INTRO_GEO.scale;
      const wx = (INTRO_GEO.width / 2 - INTRO_GEO.ox) / INTRO_GEO.scale + INTRO_GEO.xmin;
      const wz = (INTRO_GEO.height / 2 - INTRO_GEO.oz) / INTRO_GEO.scale + INTRO_GEO.zmin;
      const dist = innerHeight / 2 / (pxPerMetre * Math.tan((MATCH_FOV * Math.PI) / 360));
      return {
        pos: new Vector3(wx, dist, wz + dist * 0.001),
        target: new Vector3(wx, 0, wz),
        fov: MATCH_FOV,
        exag: 1.0,
        offsetX: innerWidth / 2 - (r.left + r.width / 2),
        offsetY: innerHeight / 2 - (r.top + r.height / 2),
        velAz: 1e-6,
      };
    },
    freeze() {},
    dispose() {
      if (disposed) return;
      disposed = true;
      sizeWatch.disconnect();
      stage.remove();
    },
  };
}
