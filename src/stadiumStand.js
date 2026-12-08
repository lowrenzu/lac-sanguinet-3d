// Tribune du stade de Sanguinet (vue satellite, 24/11/2026) : gradins couverts d'une toiture en toile blanche à
// modules pointus, tournés vers le terrain de rugby. Elle remplace la « boîte » IGN de même emprise.
import * as THREE from 'three';
import { createStaticMerger } from './staticMerge.js';
import { isReplacedBuilding } from './buildingFilters.js';
export { isReplacedBuilding };

const PITCH_CENTER = [4276, -314];               // les gradins regardent le terrain principal

export function createStadiumStand(parentGroup, { buildingsData, sampleGroundYAt }) {
  const root = new THREE.Group();
  root.name = 'tribune-stade';
  parentGroup.add(root);
  const b = (buildingsData || []).find(isReplacedBuilding);
  if (!b) return { root, updateLayout: () => {}, setVisible: v => { root.visible = v; } };

  const cx = b[0] * 0.1, cz = b[1] * 0.1, H = b[2] * 0.1;
  const pts = [];
  for (let i = 0; i < b[3].length; i += 2) pts.push([cx + b[3][i] * 0.1, cz + b[3][i + 1] * 0.1]);
  // rectangle d'aire minimale de l'emprise
  let best = null;
  for (let a = 0; a < 180; a += 1) {
    const t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of pts) {
      const u = (x - cx) * c + (z - cz) * s, v = -(x - cx) * s + (z - cz) * c;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    if (!best || (u1 - u0) * (v1 - v0) < best.area) best = { area: (u1 - u0) * (v1 - v0), t, u0, u1, v0, v1 };
  }
  let len = best.u1 - best.u0, dep = best.v1 - best.v0, ang = best.t;
  if (dep > len) { [len, dep] = [dep, len]; ang += Math.PI / 2; }
  const ucx = (best.u0 + best.u1) / 2, vcx = (best.v0 + best.v1) / 2;
  const t0 = best.t;
  const gx = cx + ucx * Math.cos(t0) - vcx * Math.sin(t0), gz = cz + ucx * Math.sin(t0) + vcx * Math.cos(t0);
  // repère local : x le long de la tribune, z vers le terrain
  const ax = [Math.cos(ang), Math.sin(ang)];
  let nz = [-ax[1], ax[0]];
  if ((PITCH_CENTER[0] - gx) * nz[0] + (PITCH_CENTER[1] - gz) * nz[1] < 0) nz = [-nz[0], -nz[1]];

  const stand = new THREE.Group();
  root.add(stand);
  const concrete = new THREE.MeshStandardMaterial({ color: '#b9b6ae', roughness: 0.9 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#2f5d8a', roughness: 0.6 });
  const steel = new THREE.MeshStandardMaterial({ color: '#e8eaec', roughness: 0.45, metalness: 0.3 });
  const membrane = new THREE.MeshStandardMaterial({ color: '#f4f4f1', roughness: 0.75, side: THREE.DoubleSide });

  // gradins : 7 marches qui montent en s'éloignant du terrain (z local négatif = arrière)
  const steps = 7, stepD = dep / steps, stepH = 0.42;
  for (let k = 0; k < steps; k++) {
    const h = stepH * (k + 1);
    const g = new THREE.Mesh(new THREE.BoxGeometry(len, h, stepD), concrete);
    g.position.set(0, h / 2, dep / 2 - stepD * (k + 0.5));
    stand.add(g);
    if (k > 0) {                                   // rangée de sièges sur chaque marche
      const s = new THREE.Mesh(new THREE.BoxGeometry(len - 1.2, 0.38, 0.42), seatMat);
      s.position.set(0, h + 0.19, dep / 2 - stepD * (k + 0.5) - 0.05);
      stand.add(s);
    }
  }
  // mur arrière
  const back = new THREE.Mesh(new THREE.BoxGeometry(len, stepH * steps + 1.2, 0.3), concrete);
  back.position.set(0, (stepH * steps + 1.2) / 2, -dep / 2 + 0.15);
  stand.add(back);

  // toiture : modules de toile tendue en pointe, sur mâts blancs
  const modules = Math.max(3, Math.round(len / 5.5));
  const mw = len / modules;
  const roofLow = Math.max(4.6, H * 0.6), roofPeak = Math.max(6.5, H * 0.95);
  const overhang = 1.6;
  const tent = new THREE.BufferGeometry();
  {
    const hw = mw / 2, z0 = -dep / 2, z1 = dep / 2 + overhang, zc = (z0 + z1) / 2;
    const P = [[-hw, roofLow, z0], [hw, roofLow, z0], [hw, roofLow - 0.6, z1], [-hw, roofLow - 0.6, z1]];
    const top = [0, roofPeak, zc];
    const v = [];
    for (let i = 0; i < 4; i++) v.push(...P[i], ...P[(i + 1) % 4], ...top);
    tent.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    tent.computeVertexNormals();
  }
  for (let i = 0; i < modules; i++) {
    const x = -len / 2 + mw * (i + 0.5);
    const m = new THREE.Mesh(tent, membrane);
    m.position.x = x;
    stand.add(m);
  }
  for (let i = 0; i <= modules; i++) {             // mâts avant et arrière entre les modules
    const x = -len / 2 + mw * i;
    for (const [zz, hh] of [[-dep / 2 + 0.1, roofLow + 0.4], [dep / 2 + overhang - 0.1, roofLow - 0.2]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, hh, 8), steel);
      p.position.set(x, hh / 2, zz);
      stand.add(p);
    }
  }

  // rotation autour de Y : z local (sin θ, cos θ) = direction du terrain ; x local suit alors le grand côté
  stand.rotation.y = Math.atan2(nz[0], nz[1]);
  const merger = createStaticMerger(stand);

  const updateLayout = () => {
    stand.position.set(gx, sampleGroundYAt(gx, gz), gz);
    merger.run();
  };
  updateLayout();
  const dispose = () => {
    merger.dispose();
    const seenGeo = new Set();
    root.traverse(o => {
      if (o.geometry && !o.geometry.userData?.shared && !seenGeo.has(o.geometry)) {
        seenGeo.add(o.geometry);
        o.geometry.dispose();
      }
    });
    for (const m of [concrete, seatMat, membrane, steel]) {
      if (m && !m.userData?.shared) {
        m.userData.disposed = true;
        m.dispose();
      }
    }
    if (root.parent) root.parent.remove(root);
  };
  return { root, updateLayout, setVisible: v => { root.visible = v; }, dispose };
}
