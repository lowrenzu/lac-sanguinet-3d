// Flotte légère de plage et de bord de lac (Lot C — Nautisme & Ports) :
// Catamarans de sport (Hobie Cat 16), dériveurs légers, kayaks sit-on-top et stand-up paddles (SUP),
// répartis sur les plages aménagées et sur les eaux calmes à proximité, en InstancedMesh (~9 appels de dessin).
// Convention locale : +Z = étrave (avant), -Z = poupe (arrière), +Y = haut, y = 0 = ligne de contact sol / eau.
import * as THREE from 'three';

const rngFrom = seed => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function mergeGeos(list) {
  const clean = [];
  for (const g of list) {
    if (!g) continue;
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    clean.push(ng);
  }
  let totalV = 0;
  for (const g of clean) totalV += g.attributes.position.count;
  const pos = new Float32Array(totalV * 3);
  const nrm = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  let off = 0;
  for (const g of clean) {
    pos.set(g.attributes.position.array, off * 3);
    nrm.set(g.attributes.normal.array, off * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, off * 2);
    off += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

function buildCurvedSailGeo(footZ0, footZ1, mastZ, tackY, headY, belly = 0.24) {
  const cols = 6, rows = 9;
  const pos = [], nrm = [], uv = [], idx = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const y = tackY + (headY - tackY) * v;
    const zLead = mastZ - v * 0.14;
    const zTrail = footZ0 + (footZ1 - footZ0) * Math.pow(v, 0.85) + (mastZ - footZ0) * v * 0.88;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const z = zLead + (zTrail - zLead) * u;
      const x = Math.sin(u * Math.PI) * (1 - v * 0.62) * belly;
      pos.push(x, y, z);
      nrm.push(1, 0, 0);
      uv.push(u, v);
    }
  }
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c, b = a + 1, d = a + stride, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 1. Catamaran de sport (Hobie Cat 16 : ~4.8 x 2.35 m)
function buildCatamaranHullGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.14, -2.32);
  s.lineTo(0.14, -2.32);
  s.quadraticCurveTo(0.19, 0.2, 0.13, 1.85);
  s.quadraticCurveTo(0.05, 2.38, 0, 2.52);
  s.quadraticCurveTo(-0.05, 2.38, -0.13, 1.85);
  s.quadraticCurveTo(-0.19, 0.2, -0.14, -2.32);
  const gL = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 1 });
  gL.rotateX(Math.PI / 2);
  gL.translate(-1.05, 0.36, 0);
  const gR = gL.clone();
  gR.translate(2.10, 0, 0);
  return mergeGeos([gL, gR]);
}

function buildCatamaranRigGeo(rolledSail = false) {
  const parts = [];
  const tramp = new THREE.BoxGeometry(1.92, 0.045, 2.25);
  tramp.translate(0, 0.40, -0.25);
  parts.push(tramp);
  for (const bz of [0.85, -1.35]) {
    const beam = new THREE.BoxGeometry(2.26, 0.08, 0.10);
    beam.translate(0, 0.39, bz);
    parts.push(beam);
  }
  const mast = new THREE.CylinderGeometry(0.028, 0.038, 5.9, 6);
  mast.translate(0, 3.35, 0.72);
  const boom = new THREE.CylinderGeometry(0.024, 0.024, 2.45, 6);
  boom.rotateX(Math.PI / 2);
  boom.translate(0, 1.02, -0.50);
  parts.push(mast, boom);
  for (const rx of [-1.05, 1.05]) {
    const rudder = new THREE.BoxGeometry(0.04, 0.56, 0.22);
    rudder.translate(rx, 0.24, -2.42);
    parts.push(rudder);
  }
  if (rolledSail) {
    const roll = new THREE.CylinderGeometry(0.08, 0.08, 2.1, 7);
    roll.rotateX(Math.PI / 2);
    roll.translate(0, 0.48, -0.25);
    parts.push(roll);
  }
  return mergeGeos(parts);
}

// 2. Dériveur léger (type Laser / Optimist ~3.45 x 1.35 m)
function buildDinghyHullGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.44, -1.68);
  s.lineTo(0.44, -1.68);
  s.quadraticCurveTo(0.68, -0.2, 0.56, 0.88);
  s.quadraticCurveTo(0.28, 1.54, 0, 1.72);
  s.quadraticCurveTo(-0.28, 1.54, -0.56, 0.88);
  s.quadraticCurveTo(-0.68, -0.2, -0.44, -1.68);
  const hull = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 1 });
  hull.rotateX(Math.PI / 2);
  hull.translate(0, 0.34, 0);
  const deckRim = new THREE.BoxGeometry(0.68, 0.06, 0.24);
  deckRim.translate(0, 0.37, 0.62);
  const rudder = new THREE.BoxGeometry(0.04, 0.42, 0.20);
  rudder.translate(0, 0.22, -1.78);
  return mergeGeos([hull, deckRim, rudder]);
}

function buildDinghyRigGeo() {
  const mast = new THREE.CylinderGeometry(0.025, 0.032, 4.3, 6);
  mast.translate(0, 2.45, 0.72);
  const boom = new THREE.CylinderGeometry(0.022, 0.022, 2.15, 6);
  boom.rotateX(Math.PI / 2);
  boom.translate(0, 0.88, -0.34);
  const cockpit = new THREE.BoxGeometry(0.66, 0.04, 1.55);
  cockpit.translate(0, 0.35, -0.45);
  return mergeGeos([mast, boom, cockpit]);
}

// 3. Kayak sit-on-top (~3.1 x 0.78 m) + pagaie double
function buildKayakHullGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, -1.56);
  s.quadraticCurveTo(0.32, -1.10, 0.39, 0);
  s.quadraticCurveTo(0.32, 1.10, 0, 1.58);
  s.quadraticCurveTo(-0.32, 1.10, -0.39, 0);
  s.quadraticCurveTo(-0.32, -1.10, 0, -1.56);
  const hull = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 1 });
  hull.rotateX(Math.PI / 2);
  hull.translate(0, 0.24, 0);
  const coaming = new THREE.CylinderGeometry(0.24, 0.27, 0.08, 10);
  coaming.scale(1, 1, 1.55);
  coaming.translate(0, 0.28, -0.10);
  return mergeGeos([hull, coaming]);
}

function buildKayakTrimGeo() {
  const seatBack = new THREE.BoxGeometry(0.40, 0.24, 0.08);
  seatBack.rotateX(-0.22);
  seatBack.translate(0, 0.36, -0.42);
  const shaft = new THREE.CylinderGeometry(0.016, 0.016, 2.15, 5);
  shaft.rotateZ(Math.PI / 2);
  shaft.rotateY(0.18);
  shaft.translate(0, 0.34, 0.14);
  const b1 = new THREE.BoxGeometry(0.42, 0.02, 0.15);
  b1.rotateY(0.18);
  b1.translate(-0.98, 0.34, 0.32);
  const b2 = new THREE.BoxGeometry(0.42, 0.02, 0.15);
  b2.rotateY(0.18);
  b2.translate(0.98, 0.34, -0.04);
  return mergeGeos([seatBack, shaft, b1, b2]);
}

// 4. Stand-Up Paddle (SUP ~3.2 x 0.80 m) + pad EVA + pagaie posée
function buildSupBoardGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.22, -1.56);
  s.lineTo(0.22, -1.56);
  s.quadraticCurveTo(0.42, -0.65, 0.40, 0.45);
  s.quadraticCurveTo(0.36, 1.28, 0, 1.62);
  s.quadraticCurveTo(-0.36, 1.28, -0.40, 0.45);
  s.quadraticCurveTo(-0.42, -0.65, -0.22, -1.56);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.10, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 });
  g.rotateX(Math.PI / 2);
  g.translate(0, 0.11, 0);
  return g;
}

function buildSupTrimGeo() {
  const pad = new THREE.BoxGeometry(0.54, 0.02, 1.85);
  pad.translate(0, 0.13, -0.10);
  const shaft = new THREE.CylinderGeometry(0.015, 0.015, 1.85, 5);
  shaft.rotateX(Math.PI / 2);
  shaft.rotateY(0.08);
  shaft.translate(0.46, 0.04, 0);
  const blade = new THREE.BoxGeometry(0.18, 0.02, 0.40);
  blade.rotateY(0.08);
  blade.translate(0.39, 0.04, -0.88);
  return mergeGeos([pad, shaft, blade]);
}

const SAIL_PALETTE = ['#0ea5e9', '#f97316', '#eab308', '#10b981', '#e11d48', '#f8fafc'];
const HULL_PALETTE = ['#f8fafc', '#f1f5f9', '#38bdf8', '#fb923c', '#facc15', '#34d399'];
const KAYAK_PALETTE = ['#eab308', '#06b6d4', '#f97316', '#22c55e', '#3b82f6', '#ef4444'];
const SUP_PALETTE = ['#38bdf8', '#fb7185', '#a78bfa', '#f59e0b', '#2dd4bf', '#f8fafc'];

const SITES = [
  { name: 'Pavillon', lat: 44.4859, lon: -1.0842, seed: 401, beachR: 155, cat: 4, dinghy: 4, kayak: 6, sup: 6, waterSail: 3, waterPaddle: 4 },
  { name: 'Caton', lat: 44.4937, lon: -1.0772, seed: 409, beachR: 180, cat: 4, dinghy: 3, kayak: 5, sup: 6, waterSail: 2, waterPaddle: 3 },
  { name: 'Estey', lat: 44.4817, lon: -1.1018, seed: 419, beachR: 130, cat: 2, dinghy: 3, kayak: 4, sup: 4, waterSail: 1, waterPaddle: 3 },
  { name: 'Beau-Rivage', lat: 44.4876, lon: -1.0748, seed: 421, beachR: 110, cat: 0, dinghy: 0, kayak: 3, sup: 4, waterSail: 0, waterPaddle: 2 },
  { name: 'Cazaux', lat: 44.5250, lon: -1.1480, seed: 431, beachR: 190, cat: 3, dinghy: 3, kayak: 5, sup: 5, waterSail: 2, waterPaddle: 2 },
  { name: 'Navarrosse', lat: 44.4368, lon: -1.1795, seed: 439, beachR: 170, cat: 3, dinghy: 3, kayak: 5, sup: 5, waterSail: 2, waterPaddle: 2 },
];

export function createBeachNautics(parentGroup, {
  toXZ,
  sampleSdfAt,
  sampleGroundYAt,
  sampleRawDepthAt,
  getWaterY,
  clip = () => true,
  nearBuilding = () => false,
  nearRoad = () => false,
  obstacles = [],
  sdGrad,
}) {
  const root = new THREE.Group();
  root.name = 'BeachNautics3D';
  parentGroup.add(root);

  const yawZ = (vx, vz) => Math.atan2(vx, vz);
  const nearObstacle = (x, z, pad = 3.0) => {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (Math.hypot(x - o[0], z - o[1]) < o[2] + pad) return true;
    }
    return false;
  };

  // Listes d'instances par archétype
  const catRigged = [];
  const catBare = [];
  const dinghies = [];
  const kayaks = [];
  const sups = [];
  const allPlaced = [];

  for (const site of SITES) {
    const rnd = rngFrom(site.seed);
    const [cx, cz] = toXZ(site.lat, site.lon);

    const sandSpots = [];
    for (let x = cx - site.beachR; x <= cx + site.beachR; x += 4) {
      for (let z = cz - site.beachR; z <= cz + site.beachR; z += 4) {
        if (Math.hypot(x - cx, z - cz) > site.beachR || !clip(x, z)) continue;
        // À l'Estey, exclure la zone des 5 pontons/passerelles de la marina (x 2748..2888, z -65..-15)
        if (site.name === 'Estey' && x > 2746 && x < 2890 && z > -65 && z < -12) continue;
        const sd = sampleSdfAt(x, z);
        if (sd > -10.5 && sd < -2.6 && !nearBuilding(x, z, 6) && !nearRoad(x, z, 5)) {
          sandSpots.push([x, z]);
        }
      }
    }

    const pickSand = (minSpacing, obsPad, count) => {
      const out = [];
      for (let k = 0; k < sandSpots.length * 4 && out.length < count; k++) {
        const p = sandSpots[(rnd() * sandSpots.length) | 0];
        if (!p) break;
        if (nearObstacle(p[0], p[1], obsPad)) continue;
        if (allPlaced.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < minSpacing)) continue;
        allPlaced.push(p);
        out.push(p);
      }
      return out;
    };

    for (const [x, z] of pickSand(7.5, 4.2, site.cat)) {
      const [wx, wz] = sdGrad(x, z);
      const item = { x, z, yaw: yawZ(wx, wz) + (rnd() - 0.5) * 0.25, water: false, colIdx: (rnd() * 6) | 0, phase: (x + z) * 0.1 };
      if (rnd() < 0.65) catRigged.push(item);
      else catBare.push(item);
    }
    for (const [x, z] of pickSand(5.5, 3.2, site.dinghy)) {
      const [wx, wz] = sdGrad(x, z);
      dinghies.push({ x, z, yaw: yawZ(wx, wz) + (rnd() - 0.5) * 0.35, water: false, colIdx: (rnd() * 6) | 0, sailIdx: (rnd() * 6) | 0, phase: (x + z) * 0.11 });
    }
    for (const [x, z] of pickSand(4.2, 2.4, site.kayak)) {
      const [wx, wz] = sdGrad(x, z);
      kayaks.push({ x, z, yaw: yawZ(wx, wz) + (rnd() - 0.5) * 0.5, water: false, colIdx: (rnd() * 6) | 0, phase: (x + z) * 0.12 });
    }
    for (const [x, z] of pickSand(4.0, 2.4, site.sup)) {
      const [wx, wz] = sdGrad(x, z);
      sups.push({ x, z, yaw: yawZ(wx, wz) + (rnd() - 0.5) * 0.45, water: false, colIdx: (rnd() * 6) | 0, phase: (x + z) * 0.13 });
    }

    // Embarcations légères en navigation sur les eaux peu profonde devant la plage
    const waterCands = [];
    const rW = site.beachR + 90;
    for (let x = cx - rW; x <= cx + rW; x += 12) {
      for (let z = cz - rW; z <= cz + rW; z += 12) {
        const dCenter = Math.hypot(x - cx, z - cz);
        if (dCenter > rW || dCenter < 22 || !clip(x, z)) continue;
        if (sampleSdfAt(x, z) > 16 && sampleRawDepthAt(x, z) > 0.7) waterCands.push([x, z]);
      }
    }
    const pickWater = count => {
      const out = [];
      for (let k = 0; k < waterCands.length * 3 && out.length < count; k++) {
        const p = waterCands[(rnd() * waterCands.length) | 0];
        if (!p) break;
        if (allPlaced.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 16)) continue;
        allPlaced.push(p);
        out.push(p);
      }
      return out;
    };
    for (const [x, z] of pickWater(site.waterSail)) {
      const item = { x, z, yaw: rnd() * 6.283, water: true, colIdx: (rnd() * 6) | 0, sailIdx: (rnd() * 6) | 0, phase: (x + z) * 0.15 };
      if (rnd() < 0.55) catRigged.push(item);
      else dinghies.push(item);
    }
    for (const [x, z] of pickWater(site.waterPaddle)) {
      const item = { x, z, yaw: rnd() * 6.283, water: true, colIdx: (rnd() * 6) | 0, phase: (x + z) * 0.17 };
      if (rnd() < 0.5) kayaks.push(item);
      else sups.push(item);
    }
  }

  // Matériaux partagés
  const hullMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.34, metalness: 0.04 });
  const rigMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.52, metalness: 0.45 });
  const sailMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, side: THREE.DoubleSide });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.85 });

  const makeIM = (geo, mat, items, palette = null, colorKey = 'colIdx', castShadow = true) => {
    if (!items.length) { geo.dispose(); return null; }
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    im.castShadow = castShadow;
    im.receiveShadow = true;
    if (palette) {
      const col = new THREE.Color();
      for (let i = 0; i < items.length; i++) {
        col.set(palette[items[i][colorKey] % palette.length]);
        im.setColorAt(i, col);
      }
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    root.add(im);
    return { im, items };
  };

  const catAll = [...catRigged, ...catBare];
  const catHullIM = makeIM(buildCatamaranHullGeo(), hullMat, catAll, ['#ffffff', '#f8fafc', '#e0f2fe', '#fef3c7', '#f1f5f9', '#e2e8f0']);
  const catRigRiggedIM = makeIM(buildCatamaranRigGeo(false), rigMat, catRigged);
  const catRigBareIM = makeIM(buildCatamaranRigGeo(true), rigMat, catBare);
  const catSailIM = makeIM(buildCurvedSailGeo(-1.55, -0.45, 0.72, 1.04, 6.25, 0.28), sailMat, catRigged, SAIL_PALETTE);

  const dinghyHullIM = makeIM(buildDinghyHullGeo(), hullMat, dinghies, HULL_PALETTE);
  const dinghyRigIM = makeIM(buildDinghyRigGeo(), rigMat, dinghies);
  const dinghySailIM = makeIM(buildCurvedSailGeo(-1.35, -0.35, 0.72, 0.90, 4.75, 0.22), sailMat, dinghies, SAIL_PALETTE, 'sailIdx');

  const kayakHullIM = makeIM(buildKayakHullGeo(), hullMat, kayaks, KAYAK_PALETTE);
  const kayakTrimIM = makeIM(buildKayakTrimGeo(), trimMat, kayaks);

  const supBoardIM = makeIM(buildSupBoardGeo(), hullMat, sups, SUP_PALETTE);
  const supTrimIM = makeIM(buildSupTrimGeo(), trimMat, sups, null, 'colIdx', false);

  const groups = [
    catHullIM, catRigRiggedIM, catRigBareIM, catSailIM,
    dinghyHullIM, dinghyRigIM, dinghySailIM,
    kayakHullIM, kayakTrimIM,
    supBoardIM, supTrimIM,
  ].filter(Boolean);

  // Pré-calcule le niveau de sol des pièces posées sur le sable
  const syncGroup = (g, wy, t = 0) => {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < g.items.length; i++) {
      const it = g.items[i];
      if (it.water) {
        const deepEnough = sampleRawDepthAt(it.x, it.z) > 0.35;
        if (!deepEnough) {
          dummy.scale.setScalar(0.0001);
          dummy.position.set(it.x, -50, it.z);
          dummy.updateMatrix();
          g.im.setMatrixAt(i, dummy.matrix);
          continue;
        }
        const bob = Math.sin(t * 1.45 + it.phase) * 0.04;
        const roll = Math.sin(t * 1.15 + it.phase) * 0.032;
        const pitch = Math.cos(t * 1.3 + it.phase) * 0.022;
        dummy.position.set(it.x, wy - 0.06 + bob, it.z);
        dummy.rotation.set(pitch, it.yaw, roll);
      } else {
        const gy = sampleGroundYAt(it.x, it.z);
        dummy.position.set(it.x, gy + 0.03, it.z);
        dummy.rotation.set(0, it.yaw, 0);
      }
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      g.im.setMatrixAt(i, dummy.matrix);
    }
    g.im.instanceMatrix.needsUpdate = true;
    g.im.computeBoundingSphere();
  };

  // Sous-groupes purement flottants ou statiques : on ne ré-actualise à chaque frame que si un groupe a des instances `water`
  const waterGroups = groups.filter(g => g.items.some(it => it.water));

  const updateLayout = () => {
    const wy = getWaterY();
    for (const g of groups) syncGroup(g, wy, 0);
  };
  updateLayout();

  let lastAnim = -1;
  const update = (elapsed, wy) => {
    if (!root.visible || !waterGroups.length) return;
    if (elapsed - lastAnim < 0.045) return; // ~22 Hz pour économiser le CPU sans perte visuelle sur l'onde lente
    lastAnim = elapsed;
    const dummy = new THREE.Object3D();
    for (const g of waterGroups) {
      let touched = false;
      for (let i = 0; i < g.items.length; i++) {
        const it = g.items[i];
        if (!it.water || sampleRawDepthAt(it.x, it.z) <= 0.35) continue;
        const bob = Math.sin(elapsed * 1.45 + it.phase) * 0.04;
        const roll = Math.sin(elapsed * 1.15 + it.phase) * 0.032;
        const pitch = Math.cos(elapsed * 1.3 + it.phase) * 0.022;
        dummy.position.set(it.x, wy - 0.06 + bob, it.z);
        dummy.rotation.set(pitch, it.yaw, roll);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        g.im.setMatrixAt(i, dummy.matrix);
        touched = true;
      }
      if (touched) g.im.instanceMatrix.needsUpdate = true;
    }
  };

  const count = () => catAll.length + dinghies.length + kayaks.length + sups.length;

  const dispose = () => {
    for (const g of groups) {
      g.im.geometry.dispose();
      g.im.dispose();
    }
    for (const m of [hullMat, rigMat, sailMat, trimMat]) m.dispose();
    if (root.parent) root.parent.remove(root);
  };

  return { root, updateLayout, update, count, dispose };
}
