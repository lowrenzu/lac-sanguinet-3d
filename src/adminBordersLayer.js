import * as THREE from 'three';

/**
 * 3D Administrative Borders Layer for Lac de Cazaux-Sanguinet:
 * - Departmental border Landes (40) / Gironde (33) cutting right across the lake (warm gold dashed line)
 * - Commune borders (Sanguinet, Biscarrosse, La Teste-de-Buch) in crisp translucent sky-white
 */

function densify(pts, maxStep = 28) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d < 0.5) continue;
    const n = Math.max(1, Math.ceil(d / maxStep));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export function createAdminBordersLayer(parentGroup, { data, sampleGroundYAt, getWaterY }) {
  const group = new THREE.Group();
  group.name = 'AdminBorders3D';
  parentGroup.add(group);

  const deptMat = new THREE.LineDashedMaterial({
    color: '#fbbf24',
    dashSize: 55,
    gapSize: 28,
    transparent: true,
    opacity: 0.92,
  });
  const comMat = new THREE.LineDashedMaterial({
    color: '#e2e8f0',
    dashSize: 32,
    gapSize: 22,
    transparent: true,
    opacity: 0.55,
  });

  const entries = [];
  const addLines = (ways, mat, yBoost) => {
    for (const raw of (ways || [])) {
      if (!raw || raw.length < 2) continue;
      const pts = densify(raw, 28);
      const pos = new Float32Array(pts.length * 3);
      for (let i = 0; i < pts.length; i++) {
        pos[i * 3] = pts[i][0];
        pos[i * 3 + 2] = pts[i][1];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const line = new THREE.Line(geo, mat);
      line.renderOrder = 6;
      line.matrixAutoUpdate = false;
      line.updateMatrix();
      group.add(line);
      entries.push({ line, geo, pts, yBoost });
    }
  };

  addLines(data?.dept, deptMat, 1.8);
  addLines(data?.commune, comMat, 1.2);

  const updateLayout = () => {
    const wy = getWaterY();
    for (const e of entries) {
      const pos = e.geo.attributes.position;
      for (let i = 0; i < e.pts.length; i++) {
        const [x, z] = e.pts[i];
        const gy = sampleGroundYAt(x, z);
        pos.setY(i, Math.max(gy, wy) + e.yBoost);
      }
      pos.needsUpdate = true;
      e.line.computeLineDistances();
      e.geo.computeBoundingSphere();
    }
  };

  const setVisible = v => { group.visible = Boolean(v); };
  group.visible = false; // toggled cleanly via "Limites 40/33" chip in COUCHES

  const dispose = () => {
    for (const e of entries) e.geo.dispose();
    deptMat.dispose();
    comMat.dispose();
  };

  return { group, updateLayout, setVisible, dispose };
}
