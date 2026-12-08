import * as THREE from 'three';

/**
 * Analyse la scène active pour détecter les anomalies coûteuses Three.js :
 * - matériaux avec `transmission > 0` (déclenchent un 2e rendu complet de toute la scène opaque)
 * - matériaux `transparent && DoubleSide && !forceSinglePass` (dessinés 2 fois)
 * - comptage des `castShadow`, meshes visibles et top groupes par nombre de meshes.
 */
export function auditScenePerformance(scene) {
  let visibleMeshes = 0;
  let visibleInstanced = 0;
  let shadowCasters = 0;
  let transmissionMats = 0;
  let doublePassTransparent = 0;
  let dynamicMatrixStatic = 0;
  const seenMats = new Set();
  const groupCounts = new Map();

  scene.traverse(o => {
    if (!o.visible) return;
    if (o.isMesh) {
      // Vérifie que toute la chaîne parente est visible
      let cur = o.parent;
      while (cur) {
        if (!cur.visible) return;
        cur = cur.parent;
      }
      visibleMeshes++;
      if (o.isInstancedMesh) visibleInstanced++;
      if (o.castShadow) shadowCasters++;
      if (o.matrixAutoUpdate) dynamicMatrixStatic++;

      // Rattache au premier enfant direct de la scène pour le palmarès des groupes
      let rootChild = o;
      while (rootChild.parent && rootChild.parent !== scene) rootChild = rootChild.parent;
      const gName = rootChild.name || rootChild.type || 'Unnamed';
      groupCounts.set(gName, (groupCounts.get(gName) || 0) + 1);

      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m || seenMats.has(m)) continue;
        seenMats.add(m);
        if (m.transmission > 0) transmissionMats++;
        if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) doublePassTransparent++;
      }
    }
  });

  const topGroups = [...groupCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, meshes]) => ({ name, meshes }));

  return {
    visibleMeshes,
    visibleInstanced,
    shadowCasters,
    uniqueMaterials: seenMats.size,
    transmissionMats,
    doublePassTransparent,
    matrixAutoUpdateMeshes: dynamicMatrixStatic,
    topGroups,
  };
}

/**
 * Moniteur de performance léger (activé uniquement par `?perf=1` ou appel `window.__perfReport()`).
 * Lit `renderer.info` immédiatement après `renderer.render(scene, cam)` pour refléter la frame courante.
 */
export function createPerfMonitor({ renderer, scene, quality = null, showHud = false }) {
  let cpuAccum = 0;
  let frameAccum = 0;
  let lastFrameT = performance.now();
  let dtAccum = 0;
  let avgCpuMs = 0;
  let avgFps = 0;
  let lastRender = { calls: 0, triangles: 0, lines: 0, points: 0 };
  let hudEl = null;

  if (showHud && typeof document !== 'undefined') {
    hudEl = document.createElement('div');
    hudEl.id = 'perf-monitor-hud';
    hudEl.style.cssText = [
      'position:fixed', 'left:12px', 'top:12px', 'z-index:9999',
      'padding:8px 11px', 'border-radius:8px',
      'background:rgba(6,15,26,0.82)', 'backdrop-filter:blur(8px)',
      'border:1px solid rgba(186,230,253,0.22)',
      'color:#e2f1ff', 'font:400 11px/1.45 "Geist Mono",ui-monospace,monospace',
      'pointer-events:none', 'white-space:pre', 'font-variant-numeric:tabular-nums',
    ].join(';');
    document.body.appendChild(hudEl);
  }

  const getReport = () => {
    const audit = auditScenePerformance(scene);
    const mem = renderer.info?.memory || {};
    const programs = Array.isArray(renderer.info?.programs) ? renderer.info.programs.length : 0;
    return {
      fps: +avgFps.toFixed(1),
      cpuRenderMs: +avgCpuMs.toFixed(2),
      calls: lastRender.calls,
      triangles: lastRender.triangles,
      lines: lastRender.lines,
      points: lastRender.points,
      geometries: mem.geometries ?? 0,
      textures: mem.textures ?? 0,
      programs,
      pixelRatio: quality?.state?.pixelRatio ?? renderer.getPixelRatio(),
      ...audit,
    };
  };

  let hudTick = 0;
  const afterRender = (cpuMs) => {
    const now = performance.now();
    const dt = now - lastFrameT;
    lastFrameT = now;
    if (dt > 0 && dt < 250) dtAccum += dt;
    cpuAccum += cpuMs;
    frameAccum++;
    const r = renderer.info?.render;
    if (r) {
      lastRender = {
        calls: r.calls ?? r.drawCalls ?? 0,
        triangles: r.triangles ?? 0,
        lines: r.lines ?? 0,
        points: r.points ?? 0,
      };
    }
    if (frameAccum >= 30) {
      avgCpuMs = cpuAccum / frameAccum;
      avgFps = dtAccum > 0 ? (frameAccum * 1000) / dtAccum : 0;
      cpuAccum = 0;
      dtAccum = 0;
      frameAccum = 0;
      if (hudEl) {
        const rep = getReport();
        const warn = [];
        if (rep.transmissionMats > 0) warn.push(`TRANS:${rep.transmissionMats}`);
        if (rep.doublePassTransparent > 0) warn.push(`2PASS:${rep.doublePassTransparent}`);
        hudTick++;
        hudEl.textContent = [
          `FPS ${rep.fps.toFixed(0).padStart(3)} | CPU ${rep.cpuRenderMs.toFixed(1)} ms | DPR ${rep.pixelRatio.toFixed(2)}`,
          `CALLS ${rep.calls} | TRIS ${(rep.triangles / 1000).toFixed(0)}k | CAST ${rep.shadowCasters}`,
          `GEO ${rep.geometries} | TEX ${rep.textures} | PROG ${rep.programs}`,
          warn.length ? `WARN ${warn.join(' ')}` : `OK 0 trans · 0 double-pass`,
        ].join('\n');
      }
    }
  };

  const dispose = () => {
    if (hudEl && hudEl.isConnected) hudEl.remove();
    hudEl = null;
  };

  return { afterRender, getReport, dispose };
}
