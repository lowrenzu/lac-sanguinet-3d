// Worker du lac du portail : calcule et dessine l'eau dans un OffscreenCanvas, hors du thread principal.
import { startPortalWater } from './portalWaterCore.js';

const raf = typeof requestAnimationFrame === 'function'
  ? cb => requestAnimationFrame(cb)
  : cb => setTimeout(() => cb(performance.now()), 16);
const caf = typeof cancelAnimationFrame === 'function' ? id => cancelAnimationFrame(id) : id => clearTimeout(id);
const env = { makeCanvas: (w, h) => new OffscreenCanvas(w, h), raf, caf };

let engine = null;
self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    engine = startPortalWater(m.canvas, m.opts, env);
    self.postMessage({ type: 'ready' });
  } else if (m.type === 'hidden') engine?.setHidden(m.hidden);
  else if (m.type === 'dispose') { engine?.dispose(); engine = null; self.close(); }
};
