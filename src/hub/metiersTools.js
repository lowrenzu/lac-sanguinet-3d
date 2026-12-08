// Moteur de mesures métriques 3D, dessin géométrique (points, tracés, surfaces) & Mode Présentation 3D (Version Métiers)
import * as THREE from 'three';

function toXZPair(p) {
  return Array.isArray(p) ? [Number(p[0]) || 0, Number(p[1]) || 0] : [Number(p?.x) || 0, Number(p?.z) || 0];
}

export function computePolylineLengthM(ptsXZ) {
  if (!Array.isArray(ptsXZ) || ptsXZ.length < 2) return 0;
  let total = 0;
  let prev = toXZPair(ptsXZ[0]);
  for (let i = 1; i < ptsXZ.length; i++) {
    const cur = toXZPair(ptsXZ[i]);
    total += Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    prev = cur;
  }
  return total;
}

export function computePolygonMetricsM(ptsXZ) {
  if (!Array.isArray(ptsXZ) || ptsXZ.length === 0) {
    return { area_m2: 0, perimeter_m: 0, centroid: [0, 0] };
  }
  const pts = ptsXZ.map(toXZPair);
  if (pts.length < 3) {
    const sum = pts.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
    return {
      area_m2: 0,
      perimeter_m: computePolylineLengthM(pts),
      centroid: [sum[0] / pts.length, sum[1] / pts.length],
    };
  }
  let area2 = 0;
  let perimeter = 0;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % pts.length];
    area2 += x0 * z1 - x1 * z0;
    perimeter += Math.hypot(x1 - x0, z1 - z0);
    cx += x0;
    cz += z0;
  }
  return {
    area_m2: Math.abs(area2) * 0.5,
    perimeter_m: perimeter,
    centroid: [cx / pts.length, cz / pts.length],
  };
}

export function formatMetricDistance(meters) {
  const m = Math.max(0, Number(meters) || 0);
  if (m >= 1000) return `${(m / 1000).toFixed(2).replace('.', ',')} km`;
  if (m >= 100) return `${Math.round(m)} m`;
  return `${m.toFixed(1).replace('.', ',')} m`;
}

export function formatMetricArea(areaM2) {
  const a = Math.max(0, Number(areaM2) || 0);
  if (a >= 10000) return `${(a / 10000).toFixed(2).replace('.', ',')} ha`;
  return `${Math.round(a)} m²`;
}

export function dossierToGeoJSON(dossier) {
  const feats = Array.isArray(dossier?.features) ? dossier.features : [];
  return {
    type: 'FeatureCollection',
    exported_at: new Date().toISOString(),
    properties: {
      title: dossier?.title || 'Dossier Sanguinet 3D',
      domain: dossier?.domain || 'mairie',
      visibility: dossier?.visibility || 'private',
      share_token: dossier?.share_token || null,
    },
    features: feats.map((f, idx) => {
      const coords = Array.isArray(f.coords) ? f.coords : [];
      let geometry = null;
      if (f.kind === 'point' && coords.length >= 1) {
        geometry = { type: 'Point', coordinates: coords[0] };
      } else if (f.kind === 'line' && coords.length >= 2) {
        geometry = { type: 'LineString', coordinates: coords };
      } else if (f.kind === 'polygon' && coords.length >= 3) {
        const first = coords[0];
        const last = coords[coords.length - 1];
        const closed = first[0] === last[0] && first[1] === last[1] ? coords : [...coords, first];
        geometry = { type: 'Polygon', coordinates: [closed] };
      }
      return {
        type: 'Feature',
        id: f.id || `feat-${idx + 1}`,
        properties: {
          kind: f.kind,
          label: f.label || `Entité ${idx + 1}`,
          color: f.color || '#38bdf8',
          length_m: f.length_m ?? null,
          area_m2: f.area_m2 ?? null,
          perimeter_m: f.perimeter_m ?? null,
          depth_m: f.depth_m ?? null,
          rel_m: f.rel_m ?? null,
          ngf_m: f.ngf_m ?? null,
        },
        geometry,
      };
    }),
  };
}

// Conversion WGS84 (lon, lat) -> coordonnées métriques locales centrées sur Sanguinet (mètres) pour DAO/CAO
const DXF_REF_LON = -1.102;
const DXF_REF_LAT = 44.492;
const DXF_M_PER_DEG_LAT = 111132.95;
const DXF_M_PER_DEG_LON = 111319.49 * Math.cos((DXF_REF_LAT * Math.PI) / 180);

function coordToDxfXY(pt) {
  const lon = Number(pt?.[0]) || 0;
  const lat = Number(pt?.[1]) || 0;
  // Si déjà en coordonnées métriques locales (|x| > 180 ou |y| > 90), conserver tel quel
  if (Math.abs(lon) > 180 || Math.abs(lat) > 90) return [lon, -lat];
  return [
    (lon - DXF_REF_LON) * DXF_M_PER_DEG_LON,
    (lat - DXF_REF_LAT) * DXF_M_PER_DEG_LAT,
  ];
}

function cleanDxfText(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .trim();
}

/**
 * Exporte un dossier Métiers (points, polylignes, polygones fermés + étiquettes métriques)
 * au format AutoCAD DXF R12 (unités : mètres, compatible AutoCAD / QGIS / LibreCAD).
 */
export function dossierToDXF(dossier) {
  const feats = Array.isArray(dossier?.features) ? dossier.features : [];
  const out = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1009',
    '9', '$INSUNITS', '70', '6',
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'TABLES',
    '0', 'TABLE', '2', 'LAYER', '70', '4',
    '0', 'LAYER', '2', 'SANGUINET_POINTS', '70', '0', '62', '4', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'SANGUINET_LIGNES', '70', '0', '62', '3', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'SANGUINET_ZONES',  '70', '0', '62', '2', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'SANGUINET_LABELS', '70', '0', '62', '7', '6', 'CONTINUOUS',
    '0', 'ENDTAB',
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  ];

  const pushText = (x, y, z, text) => {
    const clean = cleanDxfText(text);
    if (!clean) return;
    out.push(
      '0', 'TEXT',
      '8', 'SANGUINET_LABELS',
      '10', x.toFixed(3), '20', y.toFixed(3), '30', z.toFixed(3),
      '40', '4.0',
      '1', clean,
    );
  };

  feats.forEach((f, idx) => {
    const coords = Array.isArray(f.coords) ? f.coords : [];
    const z = Number.isFinite(Number(f.ngf_m)) ? Number(f.ngf_m) : 0;
    const baseLabel = f.label || `Entite ${idx + 1}`;

    if (f.kind === 'point' && coords.length >= 1) {
      const [x, y] = coordToDxfXY(coords[0]);
      out.push(
        '0', 'POINT',
        '8', 'SANGUINET_POINTS',
        '10', x.toFixed(3), '20', y.toFixed(3), '30', z.toFixed(3),
      );
      pushText(x + 2, y + 2, z, baseLabel);
    } else if ((f.kind === 'line' && coords.length >= 2) || (f.kind === 'polygon' && coords.length >= 3)) {
      const isPoly = f.kind === 'polygon';
      const layer = isPoly ? 'SANGUINET_ZONES' : 'SANGUINET_LIGNES';
      const pts = coords.map(coordToDxfXY);
      out.push(
        '0', 'POLYLINE',
        '8', layer,
        '66', '1',
        '70', isPoly ? '1' : '0',
      );
      let sx = 0, sy = 0;
      for (const [x, y] of pts) {
        sx += x; sy += y;
        out.push(
          '0', 'VERTEX',
          '8', layer,
          '10', x.toFixed(3), '20', y.toFixed(3), '30', z.toFixed(3),
        );
      }
      out.push('0', 'SEQEND', '8', layer);
      const metric = isPoly && f.area_m2 != null
        ? ` (${formatMetricArea(f.area_m2)})`
        : !isPoly && f.length_m != null
          ? ` (${formatMetricDistance(f.length_m)})`
          : '';
      pushText(sx / pts.length, sy / pts.length, z, `${baseLabel}${metric}`);
    }
  });

  out.push('0', 'ENDSEC', '0', 'EOF', '');
  return out.join('\n');
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function injectMetiersToolsCss() {
  if (document.getElementById('metiers-tools-css')) return;
  const st = document.createElement('style');
  st.id = 'metiers-tools-css';
  st.textContent = `
    body.pres-on :is(#ui, #top-tools, #hub-panel, #visite-panel, #studio-panel, #fun-panel, #quick-dock, #sonar-box, #archeo-card, #version-switcher) {
      display: none !important;
    }
    #metiers-pres-bar {
      position: fixed;
      left: 50%;
      bottom: 24px;
      transform: translateX(-50%);
      z-index: 65;
      width: min(680px, calc(100vw - 24px));
      padding: 12px 15px;
      border-radius: var(--r-panel, 6px);
      background:
        radial-gradient(110% 80% at 15% 0%, rgba(56, 189, 248, 0.14), transparent 60%),
        var(--glass-bg-strong, rgba(10, 17, 27, 0.88));
      backdrop-filter: blur(20px) saturate(150%);
      -webkit-backdrop-filter: blur(20px) saturate(150%);
      border: 1px solid rgba(125, 211, 252, 0.34);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 22px 54px rgba(0, 0, 0, 0.55);
      color: #eef5fc;
      display: none;
      flex-direction: column;
      gap: 9px;
      font-weight: 300;
    }
    body.pres-on #metiers-pres-bar {
      display: flex;
    }
    .mpb-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .mpb-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .mpb-count {
      font-family: var(--font-num, "Geist Mono Variable", monospace);
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      padding: 2px 7px;
      border-radius: var(--r-ctl, 3px);
      background: rgba(56, 189, 248, 0.16);
      border: 1px solid rgba(125, 211, 252, 0.38);
      color: #bae6fd;
      white-space: nowrap;
    }
    .mpb-dossier {
      font-size: 11px;
      color: rgba(203, 219, 236, 0.8);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .mpb-title {
      font-size: 15px;
      color: #ffffff;
      line-height: 1.25;
    }
    .mpb-note {
      font-size: 12px;
      line-height: 1.45;
      color: rgba(219, 232, 246, 0.9);
    }
    .mpb-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding-top: 4px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }
    .mpb-nav, .mpb-tools {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .mpb-btn {
      height: 29px;
      padding: 0 10px;
      border-radius: var(--r-ctl, 3px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.06);
      color: #eef5fc;
      font: inherit;
      font-weight: 300;
      font-size: 11.2px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      transition: border-color 0.16s ease, background 0.16s ease;
    }
    .mpb-btn:hover:not(:disabled) {
      border-color: rgba(125, 211, 252, 0.65);
      background: rgba(56, 189, 248, 0.18);
      color: #ffffff;
    }
    .mpb-btn:disabled {
      opacity: 0.45;
      cursor: default;
    }
    .mpb-btn.primary {
      border-color: rgba(125, 211, 252, 0.55);
      background: rgba(14, 165, 233, 0.25);
    }
    @media (max-width: 640px) {
      #metiers-pres-bar {
        bottom: 14px;
        padding: 10px 12px;
      }
    }
  `;
  document.head.appendChild(st);
}

export function createMetiersToolsController({
  scene,
  camera,
  controls,
  toXZ,
  toLatLon,
  sampleDepthAt,
  getLandInfoAt,
  getWaterY,
  getExag,
  getCurNgf,
  animateWaterLevel,
  getWaterStyle,
  setWaterStyle,
  flyTo,
  clickPing,
  setMapClickInterceptor,
  forceRender,
  showToast,
}) {
  injectMetiersToolsCss();

  const layerGroup = new THREE.Group();
  layerGroup.name = 'MetiersDossierLayer';
  const draftGroup = new THREE.Group();
  draftGroup.name = 'MetiersDraftLayer';
  scene.add(layerGroup, draftGroup);

  let currentFeatures = [];
  let drawMode = 'none';
  let draftCoords = [];
  let draftLabel = '';
  let draftColor = '#38bdf8';
  let drawListeners = {};
  let presState = null;

  const noRaycast = obj => { obj.raycast = () => {}; return obj; };

  function clearGroup(grp) {
    while (grp.children.length) {
      const child = grp.children.pop();
      child.geometry?.dispose?.();
      if (Array.isArray(child.material)) child.material.forEach(m => m?.dispose?.());
      else child.material?.dispose?.();
    }
  }

  function surfaceYAt(x, z, offset = 1.8) {
    const wy = getWaterY?.() ?? 0;
    const d = sampleDepthAt?.(x, z) ?? 0;
    if (d > 0.02) return wy + offset;
    const ex = getExag?.() ?? 1;
    const landScale = 1 + (ex - 1) * 0.04;
    const info = getLandInfoAt?.(x, z);
    return Math.max(wy + offset, (info?.relM ?? 0.6) * landScale + offset);
  }

  function addRibbonSegment(grp, p0, p1, color, halfWidth = 2.6, opacity = 0.92) {
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const nx = (-dz / len) * halfWidth;
    const nz = (dx / len) * halfWidth;
    const positions = new Float32Array([
      p0.x - nx, p0.y, p0.z - nz,
      p0.x + nx, p0.y, p0.z + nz,
      p1.x + nx, p1.y, p1.z + nz,
      p0.x - nx, p0.y, p0.z - nz,
      p1.x + nx, p1.y, p1.z + nz,
      p1.x - nx, p1.y, p1.z - nz,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.computeVertexNormals();
    const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false, side: THREE.DoubleSide });
    grp.add(noRaycast(new THREE.Mesh(g, m)));
  }

  function addVertexSphere(grp, p, color, radius = 6.5) {
    const g = new THREE.SphereGeometry(radius, 12, 10);
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.35 });
    const mesh = noRaycast(new THREE.Mesh(g, m));
    mesh.position.set(p.x, p.y, p.z);
    grp.add(mesh);
  }

  function renderFeatureIntoGroup(grp, feat, { isDraft = false } = {}) {
    const color = feat?.color || '#38bdf8';
    const coords = Array.isArray(feat?.coords) ? feat.coords : [];
    if (!coords.length) return;

    const ptsXZ = coords.map(([lon, lat]) => toXZ(lat, lon));
    const pts3D = ptsXZ.map(([x, z]) => new THREE.Vector3(x, surfaceYAt(x, z, feat.kind === 'polygon' ? 1.5 : 2.1), z));

    if (feat.kind === 'point') {
      const [x, z] = ptsXZ[0];
      const y0 = surfaceYAt(x, z, 0.4);
      const colH = 54;
      const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.42, roughness: 0.32 });
      const pole = noRaycast(new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.2, colH, 12), mat));
      pole.position.set(x, y0 + colH * 0.5, z);
      const orb = noRaycast(new THREE.Mesh(new THREE.SphereGeometry(11, 14, 10), mat.clone()));
      orb.position.set(x, y0 + colH + 7, z);
      const ringGeo = new THREE.RingGeometry(10, 15, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
      const ring = noRaycast(new THREE.Mesh(ringGeo, ringMat));
      ring.position.set(x, y0 + 0.6, z);
      grp.add(pole, orb, ring);
      return;
    }

    if (feat.kind === 'line') {
      pts3D.forEach((p, idx) => {
        addVertexSphere(grp, p, color, idx === 0 || idx === pts3D.length - 1 ? 7 : 4.8);
        if (idx > 0) addRibbonSegment(grp, pts3D[idx - 1], p, color, isDraft ? 3.2 : 2.8, isDraft ? 0.85 : 0.94);
      });
      if (pts3D.length >= 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts3D.map(p => new THREE.Vector3(p.x, p.y + 0.6, p.z)));
        const lineMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 });
        grp.add(noRaycast(new THREE.Line(lineGeo, lineMat)));
      }
      return;
    }

    if (feat.kind === 'polygon') {
      pts3D.forEach((p, idx) => {
        addVertexSphere(grp, p, color, 5.8);
        if (idx > 0) addRibbonSegment(grp, pts3D[idx - 1], p, color, 2.8, 0.92);
      });
      if (pts3D.length >= 3) {
        addRibbonSegment(grp, pts3D[pts3D.length - 1], pts3D[0], color, 2.8, isDraft ? 0.6 : 0.92);
        const contour2D = ptsXZ.map(([x, z]) => new THREE.Vector2(x, z));
        if (THREE.ShapeUtils.isClockWise(contour2D)) contour2D.reverse();
        const faces = THREE.ShapeUtils.triangulateShape(contour2D, []);
        if (faces.length) {
          const verts = [];
          for (const [ia, ib, ic] of faces) {
            const pa = ptsXZ[ia] || ptsXZ[0];
            const pb = ptsXZ[ib] || ptsXZ[0];
            const pc = ptsXZ[ic] || ptsXZ[0];
            const ya = surfaceYAt(pa[0], pa[1], 1.1);
            const yb = surfaceYAt(pb[0], pb[1], 1.1);
            const yc = surfaceYAt(pc[0], pc[1], 1.1);
            verts.push(pa[0], ya, pa[1], pb[0], yb, pb[1], pc[0], yc, pc[1]);
          }
          const fillGeo = new THREE.BufferGeometry();
          fillGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          fillGeo.computeVertexNormals();
          const fillMat = new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: isDraft ? 0.22 : 0.30,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          grp.add(noRaycast(new THREE.Mesh(fillGeo, fillMat)));
        }
      }
    }
  }

  function renderFeatures(features = currentFeatures) {
    currentFeatures = Array.isArray(features) ? features : [];
    clearGroup(layerGroup);
    for (const f of currentFeatures) renderFeatureIntoGroup(layerGroup, f);
    forceRender?.();
  }

  function computeDraftStats() {
    const ptsXZ = draftCoords.map(([lon, lat]) => toXZ(lat, lon));
    if (drawMode === 'line') {
      return { length_m: computePolylineLengthM(ptsXZ), area_m2: 0, perimeter_m: 0 };
    }
    if (drawMode === 'polygon') {
      const m = computePolygonMetricsM(ptsXZ);
      return { length_m: 0, area_m2: m.area_m2, perimeter_m: m.perimeter_m };
    }
    return { length_m: 0, area_m2: 0, perimeter_m: 0 };
  }

  function renderDraft() {
    clearGroup(draftGroup);
    if (drawMode !== 'none' && draftCoords.length) {
      renderFeatureIntoGroup(draftGroup, { kind: drawMode, color: draftColor, coords: draftCoords }, { isDraft: true });
    }
    drawListeners.onDraftUpdate?.({
      mode: drawMode,
      count: draftCoords.length,
      stats: computeDraftStats(),
    });
    forceRender?.();
  }

  function sampleGeoAt(pt) {
    const ll = toLatLon?.(pt.x, pt.z) || { lat: 44.4838, lon: -1.0760 };
    const d = sampleDepthAt?.(pt.x, pt.z) ?? 0;
    const land = getLandInfoAt?.(pt.x, pt.z);
    const ngf = getCurNgf?.() ?? 20.70;
    return {
      x_m: Math.round(pt.x),
      z_m: Math.round(pt.z),
      lat: Number(ll.lat.toFixed(6)),
      lon: Number(ll.lon.toFixed(6)),
      depth_m: Number(d.toFixed(2)),
      rel_m: Number((land?.relM ?? 0).toFixed(2)),
      ngf_m: Number(ngf.toFixed(2)),
    };
  }

  function stopDrawInternal(notify = true) {
    drawMode = 'none';
    draftCoords = [];
    clearGroup(draftGroup);
    setMapClickInterceptor?.(null);
    if (notify) {
      drawListeners.onDrawModeChange?.('none');
      drawListeners.onDraftUpdate?.({ mode: 'none', count: 0, stats: { length_m: 0, area_m2: 0, perimeter_m: 0 } });
    }
    forceRender?.();
  }

  function finishDraw() {
    if (drawMode === 'line' && draftCoords.length < 2) {
      showToast?.('Ajoutez au moins 2 points pour mesurer une distance');
      return null;
    }
    if (drawMode === 'polygon' && draftCoords.length < 3) {
      showToast?.('Ajoutez au moins 3 sommets pour mesurer une surface');
      return null;
    }
    const stats = computeDraftStats();
    const lastLonLat = draftCoords[draftCoords.length - 1];
    const [lx, lz] = toXZ(lastLonLat[1], lastLonLat[0]);
    const depth = sampleDepthAt?.(lx, lz) ?? 0;
    const feat = {
      id: `feat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind: drawMode,
      label: (draftLabel || '').trim() || (drawMode === 'line' ? `Tracé ${formatMetricDistance(stats.length_m)}` : `Zone ${formatMetricArea(stats.area_m2)}`),
      color: draftColor,
      coords: draftCoords.map(c => [...c]),
      length_m: drawMode === 'line' ? Math.round(stats.length_m * 10) / 10 : null,
      area_m2: drawMode === 'polygon' ? Math.round(stats.area_m2) : null,
      perimeter_m: drawMode === 'polygon' ? Math.round(stats.perimeter_m) : null,
      ngf_m: Number((getCurNgf?.() ?? 20.70).toFixed(2)),
      depth_m: Number(depth.toFixed(2)),
    };
    stopDrawInternal(true);
    drawListeners.onFeatureAdded?.(feat);
    return feat;
  }

  function startDraw(mode, { label = '', color = '#38bdf8', onPointSampled, onFeatureAdded, onDraftUpdate, onDrawModeChange } = {}) {
    drawListeners = { onPointSampled, onFeatureAdded, onDraftUpdate, onDrawModeChange };
    if (mode === 'none' || mode === drawMode) {
      stopDrawInternal(true);
      return;
    }
    drawMode = mode;
    draftCoords = [];
    draftLabel = label;
    draftColor = color;
    clearGroup(draftGroup);
    onDrawModeChange?.(mode);
    onDraftUpdate?.({ mode, count: 0, stats: { length_m: 0, area_m2: 0, perimeter_m: 0 } });

    setMapClickInterceptor?.(pt => {
      if (!pt) return;
      const sample = sampleGeoAt(pt);
      onPointSampled?.(sample);
      clickPing?.trigger?.(pt.x, getWaterY?.() ?? 0, pt.z, draftColor);

      if (drawMode === 'point') {
        const feat = {
          id: `feat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'point',
          label: (draftLabel || '').trim() || `Relevé ${sample.lat.toFixed(4)}, ${sample.lon.toFixed(4)}`,
          color: draftColor,
          coords: [[sample.lon, sample.lat]],
          depth_m: sample.depth_m,
          rel_m: sample.rel_m,
          ngf_m: sample.ngf_m,
        };
        stopDrawInternal(true);
        onFeatureAdded?.(feat);
        return;
      }

      draftCoords.push([sample.lon, sample.lat]);
      renderDraft();
    });
  }

  function setDraftStyle({ label, color } = {}) {
    if (typeof label === 'string') draftLabel = label;
    if (typeof color === 'string' && color) {
      draftColor = color;
      if (drawMode !== 'none') renderDraft();
    }
  }

  function undoLastVertex() {
    if (drawMode === 'none' || !draftCoords.length) return;
    draftCoords.pop();
    renderDraft();
  }

  function flyToFeature(feat) {
    const coords = Array.isArray(feat?.coords) ? feat.coords : [];
    if (!coords.length) return;
    const ptsXZ = coords.map(([lon, lat]) => toXZ(lat, lon));
    const m = computePolygonMetricsM(ptsXZ);
    const [cx, cz] = ptsXZ.length >= 3 ? m.centroid : ptsXZ[0];
    const span = feat.kind === 'point'
      ? 280
      : Math.max(320, Math.min(2400, (feat.perimeter_m || feat.length_m || 420) * 0.72));
    flyTo?.({ x: cx, y: 4, z: cz }, { x: cx - span * 0.72, y: Math.max(190, span * 0.55), z: cz + span * 0.84 }, 950);
    clickPing?.trigger?.(cx, getWaterY?.() ?? 0, cz, feat.color || '#38bdf8');
  }

  function captureCurrentSlide({ title = '', note = '' } = {}) {
    const p = camera?.position;
    const t = controls?.target;
    if (!p || !t) return null;
    return {
      id: `slide-${Date.now().toString(36)}`,
      title: (title || '').trim() || 'Vue 3D enregistrée',
      note: (note || '').trim(),
      camPos: [Math.round(p.x), Math.round(p.y), Math.round(p.z)],
      target: [Math.round(t.x), Math.round(t.y), Math.round(t.z)],
      ngf: Number((getCurNgf?.() ?? 20.70).toFixed(2)),
      waterStyle: getWaterStyle?.() || 'natural',
    };
  }

  // ===== LECTEUR MODE PRÉSENTATION 3D (#metiers-pres-bar) =====
  const presBar = document.createElement('section');
  presBar.id = 'metiers-pres-bar';
  presBar.setAttribute('aria-label', 'Mode Présentation 3D');
  presBar.innerHTML = `
    <div class="mpb-top">
      <div class="mpb-meta">
        <span class="mpb-count" id="mpb-count">1 / 1</span>
        <span class="mpb-count" id="mpb-ngf">20,70 m NGF</span>
        <span class="mpb-dossier" id="mpb-dossier"></span>
      </div>
      <button type="button" class="mpb-btn" id="mpb-exit">Quitter</button>
    </div>
    <div class="mpb-title" id="mpb-title"></div>
    <div class="mpb-note" id="mpb-note"></div>
    <div class="mpb-actions">
      <div class="mpb-nav">
        <button type="button" class="mpb-btn" id="mpb-prev">Précédent</button>
        <button type="button" class="mpb-btn primary" id="mpb-next">Suivant</button>
      </div>
      <div class="mpb-tools">
        <button type="button" class="mpb-btn" id="mpb-share">Copier lien</button>
        <button type="button" class="mpb-btn" id="mpb-shot">Capture PNG</button>
      </div>
    </div>
  `;
  document.body.appendChild(presBar);

  const elCount = presBar.querySelector('#mpb-count');
  const elNgf = presBar.querySelector('#mpb-ngf');
  const elDossier = presBar.querySelector('#mpb-dossier');
  const elTitle = presBar.querySelector('#mpb-title');
  const elNote = presBar.querySelector('#mpb-note');
  const elPrev = presBar.querySelector('#mpb-prev');
  const elNext = presBar.querySelector('#mpb-next');

  function applyPresSlide(index) {
    if (!presState) return;
    const slides = presState.slides;
    const idx = Math.max(0, Math.min(slides.length - 1, index));
    presState.index = idx;
    const slide = slides[idx];

    elCount.textContent = `${idx + 1} / ${slides.length}`;
    const ngfVal = Number.isFinite(slide.ngf) ? slide.ngf : 20.70;
    elNgf.textContent = `${ngfVal.toFixed(2).replace('.', ',')} m NGF`;
    elDossier.textContent = presState.dossierTitle || 'Présentation Sanguinet 3D';
    elTitle.textContent = slide.title || `Vue ${idx + 1}`;
    elNote.textContent = slide.note || '';
    elNote.style.display = slide.note ? '' : 'none';
    elPrev.disabled = idx === 0;
    elNext.disabled = idx >= slides.length - 1;

    if (slide.waterStyle) setWaterStyle?.(slide.waterStyle, true);
    if (Number.isFinite(slide.ngf)) animateWaterLevel?.(slide.ngf, 900);
    if (Array.isArray(slide.target) && Array.isArray(slide.camPos)) {
      flyTo?.(
        { x: slide.target[0], y: slide.target[1], z: slide.target[2] },
        { x: slide.camPos[0], y: slide.camPos[1], z: slide.camPos[2] },
        1150,
      );
    }
  }

  function buildFallbackSlides(dossier) {
    const feats = Array.isArray(dossier?.features) ? dossier.features : [];
    if (feats.length) {
      return feats.map((f, i) => {
        const coords = Array.isArray(f.coords) ? f.coords : [];
        const ptsXZ = coords.map(([lon, lat]) => toXZ(lat, lon));
        const m = computePolygonMetricsM(ptsXZ);
        const [cx, cz] = ptsXZ.length >= 3 ? m.centroid : (ptsXZ[0] || [4200, -900]);
        const span = Math.max(420, (f.perimeter_m || f.length_m || 480) * 0.72);
        return {
          id: `auto-slide-${i + 1}`,
          title: `${i + 1}. ${f.label || 'Entité'}`,
          note: f.area_m2
            ? `Surface mesurée : ${formatMetricArea(f.area_m2)} · Périmètre ${formatMetricDistance(f.perimeter_m)}`
            : f.length_m
              ? `Longueur mesurée : ${formatMetricDistance(f.length_m)}`
              : `Cote de référence : ${(f.ngf_m ?? 20.70).toFixed(2).replace('.', ',')} m NGF`,
          camPos: [Math.round(cx - span * 0.72), Math.round(Math.max(240, span * 0.56)), Math.round(cz + span * 0.84)],
          target: [Math.round(cx), 0, Math.round(cz)],
          ngf: f.ngf_m ?? 20.70,
          waterStyle: 'natural',
        };
      });
    }
    return [captureCurrentSlide({ title: dossier?.title || 'Panorama Baie de Sanguinet', note: dossier?.description || '' })].filter(Boolean);
  }

  function startPresentation(dossier, startIndex = 0) {
    stopDrawInternal(true);
    if (Array.isArray(dossier?.features)) renderFeatures(dossier.features);
    const slides = Array.isArray(dossier?.slides) && dossier.slides.length
      ? dossier.slides
      : buildFallbackSlides(dossier);
    if (!slides.length) return;
    presState = {
      dossierTitle: dossier?.title || 'Présentation Sanguinet 3D',
      shareToken: dossier?.share_token || null,
      slides,
      index: 0,
    };
    document.body.classList.add('pres-on');
    applyPresSlide(startIndex);
  }

  function stopPresentation() {
    if (!presState) return;
    presState = null;
    document.body.classList.remove('pres-on');
  }

  elPrev.addEventListener('click', () => presState && applyPresSlide(presState.index - 1));
  elNext.addEventListener('click', () => presState && applyPresSlide(presState.index + 1));
  presBar.querySelector('#mpb-exit').addEventListener('click', stopPresentation);
  presBar.querySelector('#mpb-shot').addEventListener('click', () => document.getElementById('btn-shot')?.click());
  presBar.querySelector('#mpb-share').addEventListener('click', async () => {
    const token = presState?.shareToken;
    if (!token) {
      showToast?.('Enregistrez le dossier sur Supabase en mode Lien ou Public pour obtenir un lien');
      return;
    }
    const url = `${window.location.origin}/metiers.html?dossier=${encodeURIComponent(token)}&pres=1`;
    try {
      await navigator.clipboard.writeText(url);
      showToast?.('Lien de présentation copié');
    } catch {
      showToast?.(url);
    }
  });

  window.addEventListener('keydown', e => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (presState) {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); applyPresSlide(presState.index + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); applyPresSlide(presState.index - 1); }
      else if (e.key === 'Escape') { e.preventDefault(); stopPresentation(); }
      return;
    }
    if (drawMode !== 'none') {
      if (e.key === 'Enter' && (drawMode === 'line' || drawMode === 'polygon')) {
        e.preventDefault();
        finishDraw();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        undoLastVertex();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        stopDrawInternal(true);
      }
    }
  });

  return {
    renderFeatures,
    getFeatures: () => currentFeatures,
    startDraw,
    setDraftStyle,
    finishDraw,
    undoLastVertex,
    cancelDraw: () => stopDrawInternal(true),
    getDrawMode: () => drawMode,
    flyToFeature,
    captureCurrentSlide,
    startPresentation,
    stopPresentation,
    isPresenting: () => Boolean(presState),
    dispose: () => {
      stopDrawInternal(false);
      stopPresentation();
      clearGroup(layerGroup);
      clearGroup(draftGroup);
      scene.remove(layerGroup, draftGroup);
      presBar.remove();
    },
  };
}
