// Repères de lieux (vue du lac et maquettes) : pastille en verre avec une icône ronde colorée selon le type de lieu,
// le nom, et une fine tige qui descend jusqu'à un point lumineux posé sur le lieu exact. Voir design.md § Repères.
// Le style est injecté ici une seule fois pour toutes les pages ; chaque page garde son conteneur #pois.

const ICONS = {
  port: '<circle cx="12" cy="5" r="2.2"/><path d="M12 7.2V21M7 11h10M4.5 14a7.5 7.5 0 0 0 15 0"/>',
  plage: '<path d="M4 12a8 8 0 0 1 16 0z"/><path d="M12 12v7.5"/><path d="M3 21h18"/>',
  ville: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10v10h12V10"/><path d="M10.5 20v-5h3v5"/>',
  fond: '<path d="M3 7c2.2-1.6 4.1-1.6 6.3 0s4.1 1.6 6.3 0 3.9-1.6 5.4 0"/><path d="M12 11v9"/><path d="m8.5 16.5 3.5 3.5 3.5-3.5"/>',
  eau: '<path d="M3 9c2.2-1.6 4.1-1.6 6.3 0s4.1 1.6 6.3 0 3.9-1.6 5.4 0"/><path d="M3 15c2.2-1.6 4.1-1.6 6.3 0s4.1 1.6 6.3 0 3.9-1.6 5.4 0"/>',
  pont: '<path d="M2 17h20"/><path d="M4 17v-2.5a8 8 0 0 1 16 0V17"/><path d="M9 17v-4M15 17v-4"/>',
  archeo: '<path d="M4 20h16"/><path d="M6 17h12"/><path d="M7.5 17V10M12 17V10M16.5 17V10"/><path d="M5 10h14l-7-5z"/>',
  lieu: '<circle cx="12" cy="10" r="3"/><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/>',
  cafe: '<path d="M4.5 9h11v5.5a4.5 4.5 0 0 1-4.5 4.5h-2a4.5 4.5 0 0 1-4.5-4.5z"/><path d="M15.5 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.5"/><path d="M8 3.5c-.8 1 .8 2 0 3M11.5 3.5c-.8 1 .8 2 0 3"/>',
  musee: '<path d="M3.5 20.5h17"/><path d="M5 17.5h14"/><path d="M6.5 17.5v-7M10.5 17.5v-7M13.5 17.5v-7M17.5 17.5v-7"/><path d="M4 10.5h16L12 4.5z"/>',
};

export const POI_COLORS = {
  port: '#38bdf8',
  plage: '#f5b971',
  ville: '#e2e8f0',
  fond: '#818cf8',
  eau: '#5eead4',
  pont: '#c4a484',
  archeo: '#fbbf24',
  lieu: '#94a3b8',
  cafe: '#fbbf24',
  musee: '#38bdf8',
};

// Type de lieu d'après son nom (maquettes) quand la page ne le précise pas
export const poiKind = (label, isArcheo = false) => {
  if (isArcheo) return 'archeo';
  const l = label.toLowerCase();
  if (/port|halte|ponton|flotte|digue/.test(l)) return 'port';
  if (/plage|bassin & plage|spot/.test(l)) return 'plage';
  if (/pont/.test(l)) return 'pont';
  if (/rivi|gourgue|anse|mouillage|roseli/.test(l)) return /vall|engloutie|\(\d+ m\)/.test(l) ? 'fond' : 'eau';
  if (/fosse|vallée|\(\d+ m\)/.test(l)) return 'fond';
  if (/sanguinet|baie|bourg/.test(l)) return 'ville';
  return 'lieu';
};

const CSS = `
@keyframes poiDotPulse {
  0%, 100% { box-shadow: 0 0 0 2px rgba(10, 17, 27, 0.55), 0 0 8px var(--poi-c); }
  50% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--poi-c) 32%, transparent), 0 0 14px var(--poi-c); }
}
.poi {
  --poi-c: var(--accent, #38bdf8);
  --poi-dx: 0px;
  --poi-dy: 0px;
  position: absolute;
  transform: translate(calc(-50% + var(--poi-dx, 0px)), calc(-100% - 15px + var(--poi-dy, 0px)));
  scale: 1;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 27px;
  padding: 3px 11px 3px 3.5px;
  border-radius: 999px;
  background: var(--glass-bg);
  backdrop-filter: blur(16px) saturate(165%);
  -webkit-backdrop-filter: blur(16px) saturate(165%);
  border: 1px solid transparent;                       /* anneau d'ombre plutôt que bordure (ui-surfaces) */
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.10), 0 8px 22px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.09);
  color: var(--text, #eef5fc);
  font: 300 12px/1.15 "IBM Plex Sans Variable", "IBM Plex Sans", -apple-system, "Segoe UI", system-ui, sans-serif;
  letter-spacing: -0.005em;
  white-space: nowrap;
  cursor: pointer;
  will-change: translate;
  transition:
    scale 0.15s ease-out,
    background 0.18s ease,
    box-shadow 0.2s ease,
    color 0.18s ease;
}
/* tige vers le lieu et point lumineux posé dessus (reste ancré au point 3D même si --poi-dy décale la pastille) */
.poi::after {
  content: "";
  position: absolute;
  left: calc(50% - var(--poi-dx, 0px));
  top: 100%;
  width: 1.5px;
  height: calc(14px - var(--poi-dy, 0px));
  transform: translateX(-50%);
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0.58), rgba(255, 255, 255, 0.10));
  pointer-events: none;
  transition: background 0.2s ease;
}
.poi::before {
  content: "";
  position: absolute;
  left: calc(50% - var(--poi-dx, 0px));
  top: calc(100% + 12px - var(--poi-dy, 0px));
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transform: translateX(-50%);
  scale: 1;
  background: var(--poi-c);
  box-shadow: 0 0 0 2px rgba(10, 17, 27, 0.55), 0 0 8px var(--poi-c);
  pointer-events: none;
  transition: scale 0.18s ease-out;
}
.poi-ico {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 50%;
  color: var(--poi-c);
  background: color-mix(in srgb, var(--poi-c) 20%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--poi-c) 45%, transparent);
  scale: 1;
  transition: scale 0.18s ease-out, background 0.18s ease;
}
.poi-ico svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.poi:hover, .poi:focus-visible {
  background: var(--glass-bg-strong);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--poi-c) 68%, transparent), 0 14px 28px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.poi:hover .poi-ico {
  scale: 1.08;
  background: color-mix(in srgb, var(--poi-c) 28%, transparent);
}
.poi:hover::before { scale: 1.18; }
.poi:active {
  scale: 0.97;
  transition-duration: 0.08s;
}
.poi.is-selected {
  background: var(--glass-bg-strong);
  color: #ffffff;
  box-shadow:
    0 0 0 1.5px color-mix(in srgb, var(--poi-c) 82%, white),
    0 14px 32px rgba(0, 0, 0, 0.46),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
.poi.is-selected::after {
  background: linear-gradient(to bottom, var(--poi-c), rgba(255, 255, 255, 0.2));
}
.poi.is-selected::before {
  animation: poiDotPulse 1.8s ease-in-out infinite;
}
.poi:focus-visible { outline: 2px solid var(--accent, #38bdf8); outline-offset: 2px; }
.poi[data-kind="port"]   { --poi-c: #38bdf8; }
.poi[data-kind="plage"]  { --poi-c: #f5b971; }
.poi[data-kind="ville"]  { --poi-c: #e2e8f0; }
.poi[data-kind="fond"]   { --poi-c: #818cf8; }
.poi[data-kind="eau"]    { --poi-c: #5eead4; }
.poi[data-kind="pont"]   { --poi-c: #c4a484; }
.poi[data-kind="archeo"] { --poi-c: #fbbf24; color: #fef3c7; }
.poi[data-kind="lieu"]   { --poi-c: #94a3b8; }
.poi[data-kind="cafe"]   { --poi-c: #fbbf24; }
.poi[data-kind="musee"]  { --poi-c: #38bdf8; }
`;

let injected = false;
const injectCss = () => {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const st = document.createElement('style');
  st.id = 'poi-style';
  st.textContent = CSS;
  document.head.appendChild(st);
};

let selectedEl = null;
export const selectPoiEl = el => {
  if (selectedEl && selectedEl !== el) selectedEl.classList.remove('is-selected');
  selectedEl = el || null;
  if (selectedEl) selectedEl.classList.add('is-selected');
};

// Remplit un bouton .poi : icône + nom (+ profondeur « 13 m » séparée en valeur chiffrée) ;
// le type est lu dans `kind` ou deviné d'après le nom
export const decoratePoi = (el, label, kind, tag = '') => {
  injectCss();
  const k = kind || poiKind(label);
  el.classList.add('poi');
  el.dataset.kind = k;
  el.setAttribute('aria-label', tag ? `${label} · ${tag}` : label);
  const m = label.match(/^(.*?)\s*\((\d+(?:[,.]\d+)?\s?m)\)\s*$/);
  const name = m ? m[1] : label;
  el.innerHTML = `<span class="poi-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[k] || ICONS.lieu}</svg></span><span class="poi-txt"></span>`;
  el.querySelector('.poi-txt').textContent = name;
  if (m) {
    const meta = document.createElement('span');
    meta.className = 'poi-meta';
    meta.setAttribute('aria-hidden', 'true');
    meta.textContent = m[2].replace(/\s?m$/, ' m');
    el.appendChild(meta);
  }
  if (tag) {
    const t = document.createElement('span');
    t.className = 'poi-tag';
    t.setAttribute('aria-hidden', 'true');
    t.textContent = tag;
    el.appendChild(t);
  }
  return el;
};
