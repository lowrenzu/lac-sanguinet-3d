import * as THREE from 'three';
import { createStaticMerger } from './staticMerge.js';
import { createDetailedBoatFleet } from './boatModels.js';
import { getEzTreePrototypes } from './ezTreePrototypes.js';

/**
 * Photo-accurate Three.js scenery for Plage de Caton (Sanguinet), rebuilt from the 20 real photos
 * in Photosdulac/plage_caton (Nov 2026) and aligned to the IGN HD ortho & LiDAR HD terrain:
 * - 1 248 REAL IGN LiDAR HD trees (maritime pines A/B, Landes oaks, coastal shrubs)
 * - Exact reedbed footprints (Pointe boisée NW cove + Grande Roselière Sud-Est peninsula + SE lagoon)
 * - Real curved concrete PMR path, dark timber-edged kiosk ramp & beach landing pad
 * - Real beach furniture: galvanized sand flagpole, wooden-framed info signboard ("112") + small post sign,
 *   2 rustic A-frame wooden bike racks, vertical wood-slat trash bins, parking bollards, chestnut ganivelle fence
 * - Natural coastal details: alios/garluche rock outcrops at the SE waterline, driftwood branches,
 *   standing dead snag near the SE reedbed, beach grass tufts & shoreline reed-wrack
 * - Octagonal kiosk fallback (green/yellow) auto-swapped for public/models/poste_secours_caton.glb
 */

function makeBarkTexture(isOak = false) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = isOak ? '#4c463e' : '#5e3c2c';
  ctx.fillRect(0, 0, 256, 512);
  let s = isOak ? 2027 : 1337;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 256, y = rnd() * 512;
    const w = 3 + rnd() * 14, h = 24 + rnd() * 88;
    const tone = rnd();
    if (isOak) {
      ctx.fillStyle = tone < 0.38 ? '#312d27' : tone < 0.75 ? '#5e574c' : '#746e62';
    } else {
      ctx.fillStyle = tone < 0.35 ? '#362118' : tone < 0.72 ? '#724935' : '#8d6047';
    }
    ctx.globalAlpha = 0.45 + rnd() * 0.45;
    ctx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = isOak ? '#656e54' : '#787167';
    ctx.globalAlpha = 0.16 + rnd() * 0.16;
    ctx.fillRect(rnd() * 256, rnd() * 512, 4 + rnd() * 12, 10 + rnd() * 32);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

function makePineFoliageTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  let s = 9001;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  ctx.strokeStyle = '#5c402c';
  ctx.lineCap = 'round';
  for (let b = 0; b < 9; b++) {
    const a = (b / 9) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
    const len = 110 + rnd() * 85;
    ctx.lineWidth = 4 + rnd() * 3;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 + Math.cos(a) * len, 256 + Math.sin(a) * len);
    ctx.stroke();
  }
  for (let c = 0; c < 44; c++) {
    const ang = rnd() * Math.PI * 2;
    const dist = Math.sqrt(rnd()) * 185;
    const cx = 256 + Math.cos(ang) * dist;
    const cy = 256 + Math.sin(ang) * dist;
    const needles = 34 + Math.floor(rnd() * 24);
    for (let n = 0; n < needles; n++) {
      const na = rnd() * Math.PI * 2;
      const nlen = 22 + rnd() * 34;
      const shade = rnd();
      ctx.strokeStyle = shade < 0.35 ? '#1c3b23' : shade < 0.72 ? '#2b532f' : '#3f6c38';
      ctx.lineWidth = 1.6 + rnd() * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(na) * nlen, cy + Math.sin(na) * nlen);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeOakFoliageTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  let s = 4242;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  ctx.strokeStyle = '#4c3e2e';
  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 + Math.cos(a) * 165, 256 + Math.sin(a) * 165);
    ctx.stroke();
  }
  // Landes oak leaves: olive-greens blended with warm golden-russet oak tones from real Caton photos
  for (let i = 0; i < 360; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 195;
    const x = 256 + Math.cos(a) * d;
    const y = 256 + Math.sin(a) * d;
    const rx = 11 + rnd() * 14, ry = 7 + rnd() * 9;
    const sh = rnd();
    ctx.fillStyle = sh < 0.28 ? '#314c25' : sh < 0.58 ? '#4c672f' : sh < 0.80 ? '#787539' : '#9c713b';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rnd() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeReedTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);
  let s = 777;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  // Lower olive-green sedge blades (matching caton_roseliere_sud_est.jpg & MVIMG_20261124_110941.jpg)
  for (let i = 0; i < 28; i++) {
    const bx = 20 + rnd() * 216;
    const topX = bx + (rnd() - 0.5) * 85;
    const topY = 270 + rnd() * 140;
    ctx.strokeStyle = rnd() < 0.55 ? '#566d32' : '#73823d';
    ctx.lineWidth = 2.4 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(bx, 512);
    ctx.quadraticCurveTo((bx + topX) * 0.5, (512 + topY) * 0.5, topX, topY);
    ctx.stroke();
  }
  // Tall golden-straw Phragmites reed stalks + feathery beige plumes
  for (let i = 0; i < 48; i++) {
    const bx = 22 + rnd() * 212;
    const topX = bx + (rnd() - 0.5) * 60;
    const topY = 18 + rnd() * 145;
    const sh = rnd();
    ctx.strokeStyle = sh < 0.30 ? '#8c7a4e' : sh < 0.68 ? '#b39c68' : '#c6b17f';
    ctx.lineWidth = 2.0 + rnd() * 2.1;
    ctx.beginPath();
    ctx.moveTo(bx, 512);
    ctx.quadraticCurveTo((bx + topX) * 0.5 + (rnd() - 0.5) * 18, (512 + topY) * 0.5, topX, topY);
    ctx.stroke();
    if (rnd() < 0.72) {
      ctx.fillStyle = rnd() < 0.5 ? '#d4c398' : '#c0ab7c';
      ctx.beginPath();
      ctx.ellipse(topX, topY + 14, 5 + rnd() * 4.5, 19 + rnd() * 14, (topX - bx) * 0.004, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBeachGrassTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  let s = 31415;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 44; i++) {
    const bx = 42 + rnd() * 172;
    const topX = bx + (rnd() - 0.5) * 120;
    const topY = 48 + rnd() * 125;
    const sh = rnd();
    ctx.strokeStyle = sh < 0.45 ? '#526b30' : sh < 0.78 ? '#72823c' : '#9c8b52';
    ctx.lineWidth = 2.4 + rnd() * 2.0;
    ctx.beginPath();
    ctx.moveTo(bx, 256);
    ctx.quadraticCurveTo((bx + topX) * 0.5, 190, topX, topY);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignboardTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 340;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ecebe6';
  ctx.fillRect(0, 0, 512, 340);
  // Subtle frame border
  ctx.strokeStyle = '#c8c4b8';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 332);
  // Top-left blue header & map block (matching caton1.jpg & caton_kiosque.jpg)
  ctx.fillStyle = '#1f5a96';
  ctx.fillRect(22, 22, 210, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('PLAGE DE CATON', 36, 52);
  // Map / lake graphic
  ctx.fillStyle = '#cfe0eb';
  ctx.fillRect(22, 78, 210, 145);
  ctx.fillStyle = '#86a678';
  ctx.beginPath();
  ctx.moveTo(22, 78); ctx.lineTo(135, 78); ctx.quadraticCurveTo(105, 150, 155, 223); ctx.lineTo(22, 223);
  ctx.closePath();
  ctx.fill();
  // Right column regulations / pictograms
  ctx.fillStyle = '#d6d4cc';
  ctx.fillRect(250, 22, 240, 200);
  ctx.fillStyle = '#334155';
  for (let r = 0; r < 8; r++) {
    ctx.fillRect(264, 38 + r * 20, 165 + ((r * 37) % 45), 7);
  }
  // Bottom emergency strip with red 112 (clearly visible in caton1.jpg / caton_kiosque.jpg)
  ctx.fillStyle = '#f8f7f2';
  ctx.fillRect(22, 240, 468, 76);
  ctx.fillStyle = '#c8232c';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('+ 112', 38, 294);
  // Safety pictograms next to 112
  const cols = ['#1f5a96', '#d97706', '#15803d', '#b91c1c'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = cols[i];
    ctx.beginPath();
    ctx.arc(240 + i * 60, 278, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(232 + i * 60, 274, 16, 8);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mergeGeos(geos) {
  let totalV = 0, totalI = 0;
  for (const g of geos) {
    totalV += g.attributes.position.count;
    totalI += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(totalV * 3);
  const nrm = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  const idx = new Uint32Array(totalI);
  let vOff = 0, iOff = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, vOff * 3);
    nrm.set(n.array, vOff * 3);
    uv.set(u.array, vOff * 2);
    if (g.index) {
      const gi = g.index.array;
      for (let k = 0; k < gi.length; k++) idx[iOff++] = gi[k] + vOff;
    } else {
      for (let k = 0; k < p.count; k++) idx[iOff++] = k + vOff;
    }
    vOff += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// Variant 1: Tall umbrella maritime pine trunk
function buildPineTrunkGeo(variant = 0) {
  const parts = [];
  const main = new THREE.CylinderGeometry(0.14, 0.30, 0.84, 7, 3);
  main.translate(0, 0.42, 0);
  const pa = main.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i);
    const dir = variant === 0 ? 1 : -1;
    pa.setX(i, pa.getX(i) + dir * Math.sin(y * 3.4) * 0.09);
    pa.setZ(i, pa.getZ(i) + Math.cos(y * 2.5) * 0.06);
  }
  main.computeVertexNormals();
  parts.push(main);

  const nLimbs = variant === 0 ? 3 : 4;
  for (let b = 0; b < nLimbs; b++) {
    const ang = (b / nLimbs) * Math.PI * 2 + (variant ? 0.9 : 0.4);
    const limb = new THREE.CylinderGeometry(0.05, 0.11, 0.28, 5, 1);
    limb.translate(0, 0.14, 0);
    limb.rotateZ(variant === 0 ? 0.72 : 0.56);
    limb.rotateY(ang);
    limb.translate(0, variant === 0 ? 0.72 : 0.62 + (b % 2) * 0.12, 0);
    parts.push(limb);
  }
  return mergeGeos(parts);
}

// Variant 1 (wide umbrella) & Variant 2 (tiered slender pine) crowns
function buildPineCrownGeo(variant = 0) {
  const cards = [];
  const tiers = variant === 0
    ? [
        { y: 0.74, r: 0.94, count: 5, size: 1.38, tilt: 0.26 },
        { y: 0.87, r: 0.72, count: 5, size: 1.46, tilt: 0.18 },
        { y: 0.98, r: 0.24, count: 3, size: 1.32, tilt: 0.08 },
      ]
    : [
        { y: 0.58, r: 0.78, count: 4, size: 1.25, tilt: 0.32 },
        { y: 0.74, r: 0.70, count: 5, size: 1.32, tilt: 0.24 },
        { y: 0.88, r: 0.48, count: 4, size: 1.26, tilt: 0.16 },
        { y: 0.99, r: 0.16, count: 2, size: 1.12, tilt: 0.06 },
      ];
  for (const t of tiers) {
    for (let k = 0; k < t.count; k++) {
      const a = (k / t.count) * Math.PI * 2 + t.y * 5.1;
      const g = new THREE.PlaneGeometry(t.size, t.size);
      g.rotateX(-Math.PI / 2 + t.tilt);
      g.rotateY(a);
      g.translate(Math.cos(a) * t.r * 0.55, t.y, Math.sin(a) * t.r * 0.55);
      cards.push(g);
    }
  }
  for (let k = 0; k < 2; k++) {
    const g = new THREE.PlaneGeometry(1.7, variant === 0 ? 0.36 : 0.46);
    g.rotateY(k * Math.PI * 0.5 + 0.35);
    g.translate(0, variant === 0 ? 0.86 : 0.78, 0);
    cards.push(g);
  }
  return mergeGeos(cards);
}

// Variant 3: Landes Oak trunk (thicker, splits lower into 4 spreading gnarled limbs)
function buildOakTrunkGeo() {
  const parts = [];
  const main = new THREE.CylinderGeometry(0.24, 0.42, 0.46, 7, 2);
  main.translate(0, 0.23, 0);
  parts.push(main);
  for (let b = 0; b < 4; b++) {
    const ang = (b / 4) * Math.PI * 2 + 0.5;
    const limb = new THREE.CylinderGeometry(0.08, 0.18, 0.42, 5, 1);
    limb.translate(0, 0.21, 0);
    limb.rotateZ(0.62 + (b % 2) * 0.14);
    limb.rotateY(ang);
    limb.translate(0, 0.38, 0);
    parts.push(limb);
  }
  return mergeGeos(parts);
}

// Variant 3: Rounded, full Landes Oak canopy
function buildOakCrownGeo() {
  const cards = [];
  const tiers = [
    { y: 0.46, r: 0.82, count: 5, size: 1.42, tilt: 0.42 },
    { y: 0.64, r: 0.90, count: 6, size: 1.52, tilt: 0.30 },
    { y: 0.82, r: 0.64, count: 5, size: 1.44, tilt: 0.20 },
    { y: 0.96, r: 0.22, count: 3, size: 1.28, tilt: 0.08 },
  ];
  for (const t of tiers) {
    for (let k = 0; k < t.count; k++) {
      const a = (k / t.count) * Math.PI * 2 + t.y * 4.3;
      const g = new THREE.PlaneGeometry(t.size, t.size);
      g.rotateX(-Math.PI / 2 + t.tilt);
      g.rotateY(a);
      g.translate(Math.cos(a) * t.r * 0.52, t.y, Math.sin(a) * t.r * 0.52);
      cards.push(g);
    }
  }
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(1.9, 0.58);
    g.rotateY((k / 3) * Math.PI);
    g.translate(0, 0.66, 0);
    cards.push(g);
  }
  return mergeGeos(cards);
}

// Variant 4: Low coastal shrub / young oak (< 7 m)
function buildShrubCrownGeo() {
  const cards = [];
  for (let k = 0; k < 4; k++) {
    const g = new THREE.PlaneGeometry(2.0, 0.72);
    g.rotateY((k / 4) * Math.PI);
    g.translate(0, 0.60, 0);
    cards.push(g);
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const g = new THREE.PlaneGeometry(1.65, 1.65);
    g.rotateX(-Math.PI / 2 + 0.32);
    g.rotateY(a);
    g.translate(Math.cos(a) * 0.35, 0.74, Math.sin(a) * 0.35);
    cards.push(g);
  }
  return mergeGeos(cards);
}

function buildReedTuftGeo() {
  const cards = [];
  for (let k = 0; k < 2; k++) {
    const g = new THREE.PlaneGeometry(1.35, 1.0);
    g.translate(0, 0.5, 0);
    g.rotateY(k * Math.PI * 0.5 + 0.25);
    cards.push(g);
  }
  return mergeGeos(cards);
}

export function createCatonScenery(parentGroup, {
  bounds,
  treesData,
  sampleDepthAt,
  sampleRawDepthAt,
  sampleReliefAt,
  sampleSdfAt,
  evalTerrainY,
  getWaterY,
}) {
  const root = new THREE.Group();
  root.name = 'CatonScenery3D';
  parentGroup.add(root);

  let seed = 444943;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const xMin = bounds.cx - bounds.len * 0.5;
  const xMax = bounds.cx + bounds.len * 0.5;
  const zMin = bounds.cz - bounds.wid * 0.5;
  const zMax = bounds.cz + bounds.wid * 0.5;

  // =========================================================================
  // 1. REAL IGN LiDAR HD TREES classified into 4 botanical variants
  // =========================================================================
  const pinesA = [];
  const pinesB = [];
  const oaks = [];
  const coastalShrubs = [];

  for (const [x, z, h, r] of treesData) {
    const sd = sampleSdfAt(x, z);
    const item = {
      x, z, sd,
      rawD: sampleRawDepthAt(x, z),
      relM: sampleReliefAt(x, z),
      h, r,
      tiltX: (rnd() - 0.5) * 0.055,
      tiltZ: (rnd() - 0.5) * 0.055,
      yaw: rnd() * Math.PI * 2,
      tone: rnd(),
    };
    const onPointeTip = x >= 4680 && x <= 4760 && z >= -1550 && z <= -1495;
    const onNorthCrescent = x >= 4745 && x <= 4840 && z >= -1605 && z <= -1515;
    const nearParking = x >= 4815 && x <= 4890 && z >= -1635 && z <= -1555;
    const oakChance = onPointeTip ? 0.88 : onNorthCrescent ? 0.84 : nearParking ? 0.54 : (sd > -24 ? 0.35 : 0.14);

    if (h < 7.0) {
      coastalShrubs.push(item);
    } else if (h < 19.5 && (rnd() < oakChance || (sd > -30 && r / h > 0.32))) {
      oaks.push(item);
    } else if (rnd() < 0.55) {
      pinesA.push(item);
    } else {
      pinesB.push(item);
    }
  }

  const reedTex = makeReedTexture();
  const grassTex = makeBeachGrassTexture();
  const ez = getEzTreePrototypes();

  const makeTreeInstPair = (list, tGeo, cGeo, tMat, cMat, warmBias = 0) => {
    const tInst = new THREE.InstancedMesh(tGeo, tMat, Math.max(1, list.length));
    const cInst = new THREE.InstancedMesh(cGeo, cMat, Math.max(1, list.length));
    const tmpCol = new THREE.Color();
    for (let i = 0; i < list.length; i++) {
      const t = list[i].tone;
      tmpCol.setRGB(
        0.84 + t * 0.24 + warmBias * 0.08,
        0.86 + t * 0.20,
        0.78 + t * 0.16 - warmBias * 0.06
      );
      cInst.setColorAt(i, tmpCol);
    }
    if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
    tInst.count = list.length;
    cInst.count = list.length;
    tInst.castShadow = true;
    tInst.receiveShadow = true;
    cInst.castShadow = true;
    cInst.receiveShadow = true;
    root.add(tInst, cInst);
    return { list, tInst, cInst };
  };

  const pineGroupA = makeTreeInstPair(pinesA, ez.pineA.trunkGeo, ez.pineA.crownGeo, ez.pineA.trunkMat, ez.pineA.crownMat, 0);
  const pineGroupB = makeTreeInstPair(pinesB, ez.pineB.trunkGeo, ez.pineB.crownGeo, ez.pineB.trunkMat, ez.pineB.crownMat, 0);
  const oakGroup = makeTreeInstPair(oaks, ez.oak.trunkGeo, ez.oak.crownGeo, ez.oak.trunkMat, ez.oak.crownMat, 1);
  const shrubGroup = makeTreeInstPair(coastalShrubs, ez.shrub.trunkGeo, ez.shrub.crownGeo, ez.shrub.trunkMat, ez.shrub.crownMat, 1);

  // =========================================================================
  // 2. PHOTO-ACCURATE INSTANCED REEDBEDS (aligned to IGN ortho + Nov 2026 photos)
  //    - NW Pointe boisée cove (visible on right of MVIMG_20261124_110716 & 141401)
  //    - Grande Roselière Sud-Est rounded peninsula jutting into the lake at z ≈ -1356
  //    - Southern cove & lagoon rim (caton_roseliere_sud_est, caton_vue_roseliere2)
  // =========================================================================
  const reedData = [];
  const reedPatches = [
    // NW cove / Pointe boisée
    { cx: 4755, cz: -1524, rx: 24, rz: 12, count: 140, maxSd: 34, minSd: -2.0 },
    { cx: 4728, cz: -1528, rx: 14, rz: 10, count: 70,  maxSd: 38, minSd: -2.0 },
    { cx: 4712, cz: -1506, rx: 12, rz: 9,  count: 55,  maxSd: 40, minSd: -1.5 },
    // Grande Roselière Sud-Est: prominent rounded peninsula visible in caton1, caton_roseliere_sud_est & ortho
    { cx: 4832, cz: -1356, rx: 30, rz: 22, count: 290, maxSd: 64, minSd: -2.0 },
    { cx: 4812, cz: -1344, rx: 18, rz: 14, count: 110, maxSd: 70, minSd: 0.0 },
    // Southern lagoon rim & SE cove reedbed
    { cx: 4878, cz: -1274, rx: 28, rz: 24, count: 240, maxSd: 58, minSd: -2.5 },
    { cx: 4852, cz: -1242, rx: 20, rz: 16, count: 110, maxSd: 56, minSd: -1.0 },
  ];
  for (const patch of reedPatches) {
    let n = 0, tries = 0;
    while (n < patch.count && tries < patch.count * 12) {
      tries++;
      const a = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd());
      const x = patch.cx + Math.cos(a) * patch.rx * rad + (rnd() - 0.5) * 5;
      const z = patch.cz + Math.sin(a) * patch.rz * rad + (rnd() - 0.5) * 5;
      if (x < xMin + 6 || x > xMax - 6 || z < zMin + 6 || z > zMax - 6) continue;
      const sd = sampleSdfAt(x, z);
      const d = sampleRawDepthAt(x, z);
      if (sd < patch.minSd || sd > patch.maxSd || d > 2.2) continue;
      reedData.push({
        x, z, sd,
        rawD: d,
        relM: sampleReliefAt(x, z),
        s: 1.45 + rnd() * 1.25,
        h: 1.7 + rnd() * 1.5,
        yaw: rnd() * Math.PI * 2,
        tone: rnd(),
      });
      n++;
    }
  }

  const reedInst = new THREE.InstancedMesh(
    buildReedTuftGeo(),
    new THREE.MeshStandardMaterial({ map: reedTex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.94 }),
    Math.max(1, reedData.length)
  );
  const tmpCol = new THREE.Color();
  for (let i = 0; i < reedData.length; i++) {
    const t = reedData[i].tone;
    tmpCol.setRGB(0.88 + t * 0.18, 0.84 + t * 0.16, 0.72 + t * 0.18);
    reedInst.setColorAt(i, tmpCol);
  }
  reedInst.count = reedData.length;
  reedInst.instanceColor.needsUpdate = true;
  reedInst.userData.reedbed = true;
  root.add(reedInst);

  // Low beach grass / sedge tufts along the SE sandy shore & back-beach (caton_roseliere_sud_est.jpg)
  const grassData = [];
  const grassZones = [
    { cx: 4888, cz: -1336, rx: 14, rz: 24, count: 65 },
    { cx: 4892, cz: -1382, rx: 10, rz: 22, count: 40 },
    { cx: 4778, cz: -1522, rx: 16, rz: 10, count: 30 },
  ];
  for (const gz of grassZones) {
    let n = 0, tries = 0;
    while (n < gz.count && tries < gz.count * 10) {
      tries++;
      const a = rnd() * Math.PI * 2, rad = Math.sqrt(rnd());
      const x = gz.cx + Math.cos(a) * gz.rx * rad;
      const z = gz.cz + Math.sin(a) * gz.rz * rad;
      const sd = sampleSdfAt(x, z);
      if (sd > -0.5 || sd < -28) continue;
      grassData.push({
        x, z, sd,
        rawD: sampleRawDepthAt(x, z),
        relM: sampleReliefAt(x, z),
        s: 0.75 + rnd() * 0.85,
        h: 0.35 + rnd() * 0.45,
        yaw: rnd() * Math.PI * 2,
      });
      n++;
    }
  }
  const grassInst = new THREE.InstancedMesh(
    buildReedTuftGeo(),
    new THREE.MeshStandardMaterial({ map: grassTex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.96 }),
    Math.max(1, grassData.length)
  );
  grassInst.count = grassData.length;
  root.add(grassInst);

  // =========================================================================
  // 3. REAL PHOTO-BASED LANDMARKS, PATHS & BEACH FURNITURE
  // =========================================================================
  const anchoredProps = [];
  const addAnchored = (obj, x, z, yOff = 0) => {
    obj.position.set(x, 0, z);
    root.add(obj);
    anchoredProps.push({
      obj, x, z, yOff,
      sd: sampleSdfAt(x, z),
      rawD: sampleRawDepthAt(x, z),
      relM: sampleReliefAt(x, z),
    });
  };

  // Fallback octagonal green/yellow kiosk (hidden automatically once poste_secours_caton.glb is loaded)
  const makeCabinFallback = () => {
    const g = new THREE.Group();
    const greenMat = new THREE.MeshStandardMaterial({ color: '#226d58', roughness: 0.88 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#4d3728', roughness: 0.9 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#e2bd22', roughness: 0.82 });
    const slabMat = new THREE.MeshStandardMaterial({ color: '#c8be9e', roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#8f523a', roughness: 0.86 });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.65, 0.36, 8), slabMat);
    deck.position.y = 0.08;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.65, 2.35, 8), greenMat);
    core.position.y = 1.28;
    g.add(deck, core);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.35, 7), postMat);
      post.position.set(Math.cos(a) * 4.35, 1.32, Math.sin(a) * 4.35);
      g.add(post);
      if (k >= 2 && k <= 4) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.0, 0.08), yellowMat);
        const da = (k / 8) * Math.PI * 2;
        door.position.set(Math.cos(da) * 3.52, 1.12, Math.sin(da) * 3.52);
        door.rotation.y = -da + Math.PI * 0.5;
        g.add(door);
      }
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.15, 2.45, 8), roofMat);
    roof.position.y = 3.65;
    roof.rotation.y = Math.PI / 8;
    g.add(roof);
    return g;
  };
  const cabin = makeCabinFallback();
  cabin.rotation.y = -0.68;
  cabin.userData.catonPavilion = true;
  addAnchored(cabin, 4883.8, -1456.7, -0.05);

  // Helper to build a terrain-hugging ribbon mesh along control points
  const ribbons = [];
  const addRibbon = (pts, halfW, segs, mat, yOff = 0.12) => {
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const xzList = [];
    const indices = [];
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const pt = curve.getPoint(t), tan = curve.getTangent(t);
      const nx = -tan.z, nz = tan.x;
      const lx = pt.x + nx * halfW, lz = pt.z + nz * halfW;
      const rx = pt.x - nx * halfW, rz = pt.z - nz * halfW;
      xzList.push(
        { x: lx, z: lz, sd: sampleSdfAt(lx, lz), rawD: sampleRawDepthAt(lx, lz), relM: sampleReliefAt(lx, lz) },
        { x: rx, z: rz, sd: sampleSdfAt(rx, rz), rawD: sampleRawDepthAt(rx, rz), relM: sampleReliefAt(rx, rz) }
      );
      positions[(i * 2) * 3] = lx; positions[(i * 2) * 3 + 2] = lz;
      positions[(i * 2 + 1) * 3] = rx; positions[(i * 2 + 1) * 3 + 2] = rz;
      if (i < segs) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
    ribbons.push({ geo, xzList, yOff });
  };

  // Main pale concrete PMR footpath (caton1.jpg, MVIMG_20261125_141401.jpg, caton_vue_de_roseliere.jpg)
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#bcb8ae', roughness: 0.92 });
  addRibbon([
    [4894, -1466], [4889, -1452], [4882, -1442], [4877, -1428],
    [4877, -1412], [4882, -1396], [4888, -1380],
  ], 1.05, 30, concreteMat, 0.10);

  // Dark timber-edged gravel/concrete walkway beside the kiosk (MVIMG_20261125_141401.jpg)
  const gravelMat = new THREE.MeshStandardMaterial({ color: '#8f8c82', roughness: 0.95 });
  const darkTimberMat = new THREE.MeshStandardMaterial({ color: '#2b2723', roughness: 0.92 });
  const rampPts = [[4884.5, -1451.5], [4878.5, -1450.5], [4872.5, -1447.5], [4868.5, -1443.5]];
  addRibbon(rampPts, 0.72, 14, gravelMat, 0.11);
  // Dark timber border beams flanking the kiosk ramp
  const rampCurve = new THREE.CatmullRomCurve3(rampPts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  for (const side of [-1, 1]) {
    const edgePts = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const pt = rampCurve.getPoint(t), tan = rampCurve.getTangent(t);
      edgePts.push([pt.x + (-tan.z) * side * 0.78, pt.z + tan.x * side * 0.78]);
    }
    addRibbon(edgePts, 0.08, 14, darkTimberMat, 0.13);
  }

  // Low timber-framed beach landing pad on the sand (caton1.jpg & MVIMG_20261125_141401.jpg)
  const landingPad = new THREE.Group();
  const padSlab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 2.2), concreteMat);
  padSlab.position.y = 0.08;
  const padEdge = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 0.14), darkTimberMat);
  padEdge.position.set(0, 0.09, 1.12);
  landingPad.add(padSlab, padEdge);
  landingPad.rotation.y = -0.38;
  addAnchored(landingPad, 4868.5, -1442.5, 0.02);

  // Subtle shoreline reed-wrack line along the SE cove curve (caton_vue_de_roseliere.jpg & MVIMG_20261125_141622.jpg)
  const wrackMat = new THREE.MeshStandardMaterial({ color: '#4a3d2d', roughness: 0.98 });
  addRibbon([
    [4860, -1418], [4866, -1398], [4872, -1376], [4876, -1356], [4882, -1336],
  ], 0.55, 22, wrackMat, 0.04);

  // Tall galvanized metal flagpole/post standing in the sand (caton1.jpg, MVIMG_20261124_110714 & 141401)
  const metalPoleMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.45, metalness: 0.65 });
  const sandPole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 4.3, 8), metalPoleMat);
  sandPole.position.y = 2.15;
  sandPole.castShadow = true;
  const sandPoleGroup = new THREE.Group();
  sandPoleGroup.add(sandPole);
  addAnchored(sandPoleGroup, 4862, -1448, 0.0);

  // Large wooden-framed info signboard with realistic canvas graphic + small white post sign (caton1.jpg, caton_kiosque.jpg)
  const weatheredWoodMat = new THREE.MeshStandardMaterial({ color: '#847561', roughness: 0.93 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#5c4b3b', roughness: 0.94 });
  const signTex = makeSignboardTexture();
  const makeSignboard = () => {
    const g = new THREE.Group();
    const panelFront = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 });
    const panelBack = new THREE.MeshStandardMaterial({ color: '#d8d4c8', roughness: 0.85 });
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.25, 0.13), weatheredWoodMat);
    pL.position.set(-0.98, 1.12, 0);
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.25, 0.13), weatheredWoodMat);
    pR.position.set(0.98, 1.12, 0);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.24, 0.08), [
      panelBack, panelBack, panelBack, panelBack, panelFront, panelBack,
    ]);
    board.position.set(0, 1.52, 0);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.10, 0.16), weatheredWoodMat);
    topRail.position.set(0, 2.18, 0);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.08, 0.14), weatheredWoodMat);
    botRail.position.set(0, 0.86, 0);
    g.add(pL, pR, board, topRail, botRail);
    return g;
  };
  const signboard = makeSignboard();
  signboard.rotation.y = -1.25; // faces WSW toward beach & lake
  addAnchored(signboard, 4883, -1439, 0.0);

  // Small white square sign on single wooden post just left of the big signboard (caton1.jpg, caton_kiosque.jpg)
  const smallSign = new THREE.Group();
  const ssPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.08), darkWoodMat);
  ssPost.position.y = 0.72;
  const ssPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.42, 0.03),
    new THREE.MeshStandardMaterial({ color: '#f1f1ed', roughness: 0.7 })
  );
  ssPlate.position.set(0, 1.28, 0.05);
  smallSign.add(ssPost, ssPlate);
  smallSign.rotation.y = -1.25;
  addAnchored(smallSign, 4882, -1443.5, 0.0);

  // Two rustic A-frame wooden bike racks on the sand north of the kiosk (MVIMG_20261124_110723.jpg)
  const rackWoodMat = new THREE.MeshStandardMaterial({ color: '#9c9282', roughness: 0.94 });
  const ironFootMat = new THREE.MeshStandardMaterial({ color: '#3b4046', roughness: 0.75, metalness: 0.3 });
  const makeWoodenBikeRack = () => {
    const g = new THREE.Group();
    const W = 2.35, H = 0.88, spread = 0.42;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(W, 0.08, 0.09), rackWoodMat);
    topBar.position.y = H;
    g.add(topBar);
    const nSlots = 5;
    for (let i = 0; i <= nSlots; i++) {
      const x = -W * 0.46 + (i / nSlots) * (W * 0.92);
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.075, H * 1.12, 0.075), rackWoodMat);
        leg.position.set(x, H * 0.48, side * spread * 0.5);
        leg.rotation.x = side * -0.44;
        g.add(leg);
      }
      if (i === 0 || i === nSlots) {
        for (const side of [-1, 1]) {
          const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.12), ironFootMat);
          foot.position.set(x, 0.07, side * spread);
          g.add(foot);
        }
      }
    }
    return g;
  };
  for (const [rx, rz, ry] of [[4865.0, -1479.0, 0.62], [4867.9, -1476.6, 0.58]]) {
    const rack = makeWoodenBikeRack();
    rack.rotation.y = ry;
    addAnchored(rack, rx, rz, 0.0);
  }

  // Vertical wooden-slat rectangular trash bins (caton_kiosque.jpg & MVIMG_20261124_110723.jpg)
  const makeWoodSlatBin = () => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 0.46), ironFootMat);
    core.position.y = 0.45;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.54), ironFootMat);
    rim.position.y = 0.91;
    g.add(core, rim);
    for (let f = 0; f < 4; f++) {
      const a = f * Math.PI * 0.5;
      for (let s = -2; s <= 2; s++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.86, 0.025), rackWoodMat);
        const lx = s * 0.095, lz = 0.255;
        slat.position.set(lx * Math.cos(a) - lz * Math.sin(a), 0.45, lx * Math.sin(a) + lz * Math.cos(a));
        slat.rotation.y = -a;
        g.add(slat);
      }
    }
    return g;
  };
  for (const [bx, bz, by] of [[4873.5, -1469.5, 0.45], [4880.5, -1418.0, 0.2]]) {
    const bin = makeWoodSlatBin();
    bin.rotation.y = by;
    addAnchored(bin, bx, bz, 0.0);
  }

  // Low wooden parking bollards lining the north-east beach / parking edge (MVIMG_20261124_110720 & 110721)
  const bollardLine = [[4812, -1526], [4836, -1512], [4856, -1498]];
  const bollardCurve = new THREE.CatmullRomCurve3(bollardLine.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  for (let i = 0; i <= 18; i++) {
    const pt = bollardCurve.getPoint(i / 18);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.14), rackWoodMat);
    post.position.y = 0.32;
    const pg = new THREE.Group();
    pg.add(post);
    pg.rotation.y = (rnd() - 0.5) * 0.18;
    addAnchored(pg, pt.x, pt.z, 0.0);
  }

  // Chestnut ganivelle fence + low green mesh section along the SE back-beach dune edge (caton_vue_de_roseliere.jpg)
  const ganivelleMat = new THREE.MeshStandardMaterial({ color: '#7e6e58', roughness: 0.96 });
  const greenFenceMat = new THREE.MeshStandardMaterial({ color: '#2b583d', roughness: 0.85, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const fencePts = [[4886, -1422], [4890, -1404], [4894, -1384], [4898, -1362]];
  for (let s = 0; s < fencePts.length - 1; s++) {
    const [x0, z0] = fencePts[s], [x1, z1] = fencePts[s + 1];
    const segL = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.floor(segL / 2.2));
    const yaw = -Math.atan2(z1 - z0, x1 - x0);
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      const fx = x0 + (x1 - x0) * t, fz = z0 + (z1 - z0) * t;
      const g = new THREE.Group();
      if (s === 0 && k < 3) {
        // Low green mesh fence section right near the northern start (caton_vue_de_roseliere.jpg)
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.05), greenFenceMat);
        mesh.position.y = 0.54;
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.15, 5), ironFootMat);
        p.position.set(-1.1, 0.56, 0);
        g.add(mesh, p);
      } else {
        // Vertical chestnut ganivelle pales + 2 wire rails
        const mainPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.25, 5), darkWoodMat);
        mainPost.position.set(-1.05, 0.60, 0);
        g.add(mainPost);
        for (let p = 0; p < 9; p++) {
          const pale = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.12 + (p % 2) * 0.05, 0.025), ganivelleMat);
          pale.position.set(-0.96 + p * 0.24, 0.56, 0);
          g.add(pale);
        }
        for (const wy of [0.34, 0.84]) {
          const wire = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.022, 0.03), ironFootMat);
          wire.position.y = wy;
          g.add(wire);
        }
      }
      g.rotation.y = yaw;
      addAnchored(g, fx, fz, 0.0);
    }
  }

  // Alios / garluche dark ironstone rock outcrops at the SE waterline (caton_vue_de_roseliere.jpg, caton_vue_roseliere.jpg)
  const aliosMat = new THREE.MeshStandardMaterial({ color: '#3b342c', roughness: 0.96 });
  for (const [ax, az, count] of [[4869, -1366, 7], [4876, -1352, 6], [4864, -1376, 5]]) {
    const cluster = new THREE.Group();
    for (let i = 0; i < count; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + rnd() * 0.55, 0), aliosMat);
      rock.scale.set(1.3 + rnd() * 0.6, 0.26 + rnd() * 0.18, 1.0 + rnd() * 0.7);
      rock.position.set((rnd() - 0.5) * 4.5, 0.06, (rnd() - 0.5) * 3.8);
      rock.rotation.y = rnd() * Math.PI * 2;
      cluster.add(rock);
    }
    addAnchored(cluster, ax, az, -0.02);
  }

  // Weathered standing dead snag on the SE back-beach (caton_roseliere_sud_est.jpg, left side of frame)
  const snagMat = new THREE.MeshStandardMaterial({ color: '#8d877a', roughness: 0.96 });
  const deadSnag = new THREE.Group();
  const snagTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 3.6, 6), snagMat);
  snagTrunk.position.y = 1.78;
  snagTrunk.rotation.z = 0.06;
  const stub1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.7, 5), snagMat);
  stub1.position.set(0.22, 2.7, 0.05);
  stub1.rotation.z = -0.85;
  const stub2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.55, 5), snagMat);
  stub2.position.set(-0.18, 3.1, -0.04);
  stub2.rotation.z = 0.72;
  deadSnag.add(snagTrunk, stub1, stub2);
  addAnchored(deadSnag, 4896, -1344, -0.05);

  // Scattered driftwood logs & fallen pine branches on the pale sand (caton1.jpg, caton_kiosque.jpg, MVIMG_20261124_110723.jpg)
  const driftwoodSpots = [
    [4874, -1462, 1.9, 0.4], [4871, -1456, 1.4, -0.7], [4868, -1464, 1.6, 1.2],
    [4864, -1472, 2.1, 0.2], [4862, -1482, 1.7, -0.5], [4876, -1447, 1.3, 0.9],
    [4874, -1388, 1.8, -0.3], [4882, -1366, 1.5, 0.8],
  ];
  for (const [dx, dz, len, ry] of driftwoodSpots) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.085, len, 6), snagMat);
    log.rotation.z = Math.PI * 0.5;
    log.rotation.y = ry;
    log.position.y = 0.05;
    const lg = new THREE.Group();
    lg.add(log);
    addAnchored(lg, dx, dz, 0.0);
  }

  // =========================================================================
  // 4. CALM OFFSHORE BOATS (well clear of the natural beach crescent)
  // =========================================================================
  const floatingCrafts = [];
  const catonBoatFleet = createDetailedBoatFleet(root, [
    { x: 4705, z: -1355, yaw: 0.45, lenScale: 0.92, widScale: 0.92, phase: 0.3, hasMast: true },
    { x: 4545, z: -1310, yaw: -0.90, lenScale: 1.00, widScale: 0.96, phase: 1.7, hasMast: true },
    { x: 4655, z: -1410, yaw: 2.20, lenScale: 0.88, widScale: 0.90, phase: 6.4, type: 1 },
  ]);
  let curDryCaton = false;

  // =========================================================================
  // 5. DYNAMIC HEIGHT SYNC + GENTLE WATER BOBBING
  // =========================================================================
  const dummy = new THREE.Object3D();
  const syncTreePair = (pair, radScale) => {
    for (let i = 0; i < pair.list.length; i++) {
      const p = pair.list[i];
      const baseY = evalTerrainY(p.sd, p.rawD, p.relM) - 0.35;
      dummy.position.set(p.x, baseY, p.z);
      dummy.rotation.set(p.tiltX, p.yaw, p.tiltZ);
      const sxz = Math.max(1.2, p.r * radScale);
      dummy.scale.set(sxz, p.h, sxz);
      dummy.updateMatrix();
      pair.tInst.setMatrixAt(i, dummy.matrix);
      pair.cInst.setMatrixAt(i, dummy.matrix);
    }
    pair.tInst.instanceMatrix.needsUpdate = true;
    pair.cInst.instanceMatrix.needsUpdate = true;
    pair.tInst.computeBoundingSphere();
    pair.cInst.computeBoundingSphere();
  };

  const updateLayout = (isDry = false) => {
    syncTreePair(pineGroupA, 1.08);
    syncTreePair(pineGroupB, 1.02);
    syncTreePair(oakGroup, 1.12);
    syncTreePair(shrubGroup, 0.96);

    const wy = getWaterY();
    for (let i = 0; i < reedData.length; i++) {
      const r = reedData[i];
      const bedY = evalTerrainY(r.sd, r.rawD, r.relM);
      const y = isDry ? bedY : Math.max(bedY, wy - 0.45);
      dummy.position.set(r.x, y, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(r.s, r.h, r.s);
      dummy.updateMatrix();
      reedInst.setMatrixAt(i, dummy.matrix);
    }
    reedInst.instanceMatrix.needsUpdate = true;
    reedInst.computeBoundingSphere();

    for (let i = 0; i < grassData.length; i++) {
      const g = grassData[i];
      const y = evalTerrainY(g.sd, g.rawD, g.relM) - 0.03;
      dummy.position.set(g.x, y, g.z);
      dummy.rotation.set(0, g.yaw, 0);
      dummy.scale.set(g.s, g.h, g.s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    grassInst.computeBoundingSphere();

    for (const rb of ribbons) {
      const pAttr = rb.geo.attributes.position;
      for (let i = 0; i < rb.xzList.length; i++) {
        const q = rb.xzList[i];
        pAttr.setY(i, evalTerrainY(q.sd, q.rawD, q.relM) + rb.yOff);
      }
      pAttr.needsUpdate = true;
      rb.geo.computeVertexNormals();
      rb.geo.computeBoundingSphere();
    }

    for (const item of anchoredProps) {
      item.obj.position.y = evalTerrainY(item.sd, item.rawD, item.relM) + item.yOff;
    }

    curDryCaton = isDry;
    catonBoatFleet.update(0, wy, isDry);
    for (const c of floatingCrafts) {
      const d = sampleDepthAt(c.x, c.z);
      c.mesh.visible = !isDry && d > 0.18;
      c.mesh.position.y = wy;
    }
    merger.run();
  };

  const update = (elapsed, camPos = null) => {
    const wy = getWaterY();
    catonBoatFleet.update(elapsed, wy, curDryCaton, camPos);
    for (const c of floatingCrafts) {
      if (!c.mesh.visible) continue;
      c.mesh.position.y = wy + Math.sin(elapsed * 1.6 + c.phase) * 0.08;
      c.mesh.rotation.z = Math.sin(elapsed * 1.2 + c.phase) * 0.035;
      c.mesh.rotation.x = Math.cos(elapsed * 1.4 + c.phase) * 0.025;
    }
  };

  const setVisible = v => { root.visible = v; };
  const merger = createStaticMerger(root, { exclude: [cabin, ...floatingCrafts.map(c => c.mesh)] });

  return {
    root, updateLayout, update, setVisible, merger,
    counts: { pinesA: pinesA.length, pinesB: pinesB.length, oaks: oaks.length, shrubs: coastalShrubs.length, reeds: reedData.length },
  };
}
