// Fond du portail : le lac se remplit d'eau (version 2D légère de l'onde de remplissage de loadingWireframe.js).
// Zéro WebGL, zéro téléchargement : la profondeur est tirée des isobathes vectorielles (introVectorData.js).
// Le calcul tourne dans un Worker (OffscreenCanvas) : l'eau reste fluide pendant le chargement de la 3D, qui occupe
// le thread principal. Repli sur le thread principal si OffscreenCanvas / Worker ne sont pas disponibles.
import { startPortalWater, portalWaterSize } from './portalWaterCore.js';

export function mountPortalWater(canvas, opts = {}) {
  const canWorker = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined'
    && typeof canvas.transferControlToOffscreen === 'function';
  if (canWorker) {
    try {
      const { W, H } = portalWaterSize(Boolean(opts.lowPower));
      canvas.width = W; canvas.height = H;           // doit être fixé avant le transfert
      const worker = new Worker(new URL('./portalWater.worker.js', import.meta.url), { type: 'module' });
      const off = canvas.transferControlToOffscreen();
      worker.postMessage({ type: 'init', canvas: off, opts }, [off]);
      const onVis = () => worker.postMessage({ type: 'hidden', hidden: document.hidden });
      document.addEventListener('visibilitychange', onVis);
      return {
        dispose() {
          document.removeEventListener('visibilitychange', onVis);
          worker.postMessage({ type: 'dispose' });
          setTimeout(() => worker.terminate(), 200);
        },
      };
    } catch (err) {
      console.warn('[portail] eau en Worker indisponible, repli thread principal', err);
    }
  }
  const engine = startPortalWater(canvas, opts, {
    makeCanvas: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
    raf: cb => requestAnimationFrame(cb),
    caf: id => cancelAnimationFrame(id),
  });
  const onVis = () => engine.setHidden(document.hidden);
  document.addEventListener('visibilitychange', onVis);
  return { dispose() { document.removeEventListener('visibilitychange', onVis); engine.dispose(); } };
}
