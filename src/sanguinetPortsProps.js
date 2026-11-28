import * as THREE from 'three';
import { createDetailedBoatFleet } from './boatModels.js';
import { applyDeckPlanks } from './deckTexture.js';
import { createStaticMerger } from './staticMerge.js';
import { getEzTreePrototypes } from './ezTreePrototypes.js';
import { applyPoliigonPbr } from './pbrTextures.js';

/**
 * High-realism Three.js 3D reconstruction of Sanguinet's remaining beaches & marinas
 * matched to Google Maps 200-380 m satellite + Z=18 IGN BD ORTHO + IGN LiDAR HD:
 *
 * 1. HALTE DU PAVILLON & PLAGE DU PAVILLON:
 *    - Curved 3D vegetated/earthen dike with inner paved walkway, quay wall, bollards & 22 moored boats
 *    - Wide sculpted 3D golden sandy beaches on BOTH east (main crescent) & west sides + parasols
 *    - Coastal concrete promenade curbs + wooden post-and-rail log barriers along Av. de Losa
 *    - 54 m weathered-wood pier + stone abutment on the NE shore (Lago Sanguinet)
 *    - 855 REAL IGN LiDAR HD trees
 *
 * 2. PORT DE L'ESTEY & PLAGE DE L'ESTEY:
 *    - Curved 3D west breakwater spit with pedestrian crest path, mouth stub pier & 16 moored boats
 *    - 5 parallel floating N-S main pontoons with E-W finger catways & ~78 sleek 3D moored boats
 *    - SE concrete slipway & small jetty + anchored boats in the east basin
 *    - Sculpted 3D golden sandy NW & NE beaches + wooden log borders & concrete parking curbs
 *    - 1 290 REAL IGN LiDAR HD trees
 */

function makeBarkTexture(isOak = false) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = isOak ? '#4a433a' : '#5a3d2e';
  ctx.fillRect(0, 0, 256, 512);
  let s = isOak ? 5119 : 3571;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 380; i++) {
    const x = rnd() * 256, y = rnd() * 512;
    const w = 3 + rnd() * 14, h = 24 + rnd() * 88;
    const tone = rnd();
    ctx.fillStyle = isOak
      ? (tone < 0.38 ? '#2f2b25' : tone < 0.75 ? '#5b5348' : '#6e685c')
      : (tone < 0.35 ? '#352219' : tone < 0.72 ? '#6e4936' : '#855c44');
    ctx.globalAlpha = 0.45 + rnd() * 0.45;
    ctx.fillRect(x, y, w, h);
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
  let s = 6197;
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
    for (let n = 0; n < 42; n++) {
      const na = rnd() * Math.PI * 2;
      const nlen = 22 + rnd() * 34;
      const shade = rnd();
      ctx.strokeStyle = shade < 0.35 ? '#1b3a22' : shade < 0.72 ? '#29512d' : '#3e6b36';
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
  let s = 3911;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 160; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = Math.sqrt(rnd()) * 185;
    const cx = 256 + Math.cos(ang) * dist;
    const cy = 256 + Math.sin(ang) * dist;
    const shade = rnd();
    ctx.fillStyle = shade < 0.32 ? '#264621' : shade < 0.68 ? '#3d682d' : '#588237';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 14 + rnd() * 18, 10 + rnd() * 14, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSandTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#e5d3ad';
  ctx.fillRect(0, 0, 256, 256);
  let s = 4129;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 950; i++) {
    ctx.fillStyle = rnd() < 0.45 ? '#d8c397' : (rnd() < 0.8 ? '#efe1c0' : '#cab385');
    ctx.globalAlpha = 0.25 + rnd() * 0.28;
    ctx.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 8, 2 + rnd() * 5);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 14);
  return tex;
}

function makeReedTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  let s = 7717;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 80; i++) {
    const x0 = 18 + rnd() * 220;
    const lean = (rnd() - 0.5) * 54;
    const topY = 22 + rnd() * 72;
    const tone = rnd();
    ctx.strokeStyle = tone < 0.35 ? '#c4b178' : tone < 0.72 ? '#a8a665' : '#859153';
    ctx.lineWidth = 2.4 + rnd() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x0, 256);
    ctx.quadraticCurveTo(x0 + lean * 0.45, (256 + topY) * 0.5, x0 + lean, topY);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mergeGeos(list) {
  let totalV = 0;
  const nonIdx = list.map(g => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIdx) totalV += g.attributes.position.count;
  const pos = new Float32Array(totalV * 3);
  const nrm = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  let off = 0;
  for (const g of nonIdx) {
    pos.set(g.attributes.position.array, off * 3);
    nrm.set(g.attributes.normal.array, off * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, off * 2);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

function buildPineTrunkGeo(variant = 0) {
  const parts = [];
  const main = new THREE.CylinderGeometry(0.11, 0.24, 0.78, 6);
  main.translate(0, 0.39, 0);
  parts.push(main);
  const nB = variant === 0 ? 4 : 5;
  for (let i = 0; i < nB; i++) {
    const a = (i / nB) * Math.PI * 2 + variant * 0.5;
    const br = new THREE.CylinderGeometry(0.04, 0.08, 0.34, 5);
    br.translate(0, 0.17, 0);
    br.rotateZ(0.75);
    br.rotateY(a);
    br.translate(0, variant === 0 ? 0.66 : (i % 2 === 0 ? 0.58 : 0.74), 0);
    parts.push(br);
  }
  return mergeGeos(parts);
}

function buildPineCrownGeo(variant = 0) {
  const cards = [];
  const layers = variant === 0
    ? [[0.72, 1.0, 0], [0.80, 0.92, 0.5], [0.88, 0.74, 1.1], [0.95, 0.48, 1.7]]
    : [[0.56, 0.72, 0.2], [0.68, 0.92, 0.9], [0.80, 0.84, 1.5], [0.91, 0.55, 2.2]];
  for (const [y, s, rot] of layers) {
    const p = new THREE.PlaneGeometry(s * 1.9, s * 1.9);
    p.rotateX(-Math.PI / 2 + 0.14);
    p.rotateY(rot);
    p.translate(0, y, 0);
    cards.push(p);
  }
  for (let k = 0; k < 3; k++) {
    const v = new THREE.PlaneGeometry(1.5, 0.36);
    v.rotateY((k / 3) * Math.PI);
    v.translate(0, 0.82, 0);
    cards.push(v);
  }
  return mergeGeos(cards);
}

function buildOakTrunkGeo() {
  const parts = [];
  const base = new THREE.CylinderGeometry(0.18, 0.28, 0.44, 6);
  base.translate(0, 0.22, 0);
  parts.push(base);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const limb = new THREE.CylinderGeometry(0.06, 0.13, 0.42, 5);
    limb.translate(0, 0.21, 0);
    limb.rotateZ(0.55);
    limb.rotateY(a);
    limb.translate(0, 0.36, 0);
    parts.push(limb);
  }
  return mergeGeos(parts);
}

function buildOakCrownGeo() {
  const cards = [];
  const specs = [
    [0.52, 0.92, 0, 0, 0], [0.68, 1.05, 0.25, 0.18, 0.6],
    [0.64, 0.96, -0.24, -0.15, 1.2], [0.80, 0.85, 0.12, -0.22, 1.9],
    [0.88, 0.65, -0.10, 0.14, 2.5],
  ];
  for (const [y, s, ox, oz, rot] of specs) {
    const p = new THREE.PlaneGeometry(s * 1.7, s * 1.7);
    p.rotateX(-Math.PI / 2 + 0.22);
    p.rotateY(rot);
    p.translate(ox, y, oz);
    cards.push(p);
  }
  for (let k = 0; k < 3; k++) {
    const v = new THREE.PlaneGeometry(1.55, 0.56);
    v.rotateY((k / 3) * Math.PI + 0.2);
    v.translate(0, 0.66, 0);
    cards.push(v);
  }
  return mergeGeos(cards);
}

function buildReedClumpGeo() {
  const cards = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(1.75, 1.0);
    g.translate(0, 0.46, 0);
    g.rotateX(0.32);
    g.rotateY((k / 3) * Math.PI * 2 + 0.25);
    cards.push(g);
  }
  const cap = new THREE.PlaneGeometry(1.65, 1.65);
  cap.rotateX(-Math.PI / 2 + 0.12);
  cap.translate(0, 0.58, 0);
  cards.push(cap);
  return mergeGeos(cards);
}

// Reusable tapered boat hull geometry (unit size ~1.9 x 5.2 m, scaled per boat via InstancedMesh!)
function buildBoatHullGeo() {
  const hShape = new THREE.Shape();
  const hw = 0.95, hl = 2.6;
  hShape.moveTo(-hw * 0.84, -hl);
  hShape.lineTo(hw * 0.84, -hl);
  hShape.quadraticCurveTo(hw * 1.05, 0, hw * 0.88, hl * 0.42);
  hShape.quadraticCurveTo(hw * 0.42, hl * 0.88, 0, hl);
  hShape.quadraticCurveTo(-hw * 0.42, hl * 0.88, -hw * 0.88, hl * 0.42);
  hShape.quadraticCurveTo(-hw * 1.05, 0, -hw * 0.84, -hl);
  const hull = new THREE.ExtrudeGeometry(hShape, { depth: 0.46, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 1 });
  hull.rotateX(Math.PI / 2);
  hull.translate(0, 0.42, 0);
  return hull;
}

function buildBoatTopGeo() {
  const parts = [];
  const consoleBox = new THREE.BoxGeometry(0.92, 0.34, 0.95);
  consoleBox.translate(0, 0.60, 0.35);
  const glass = new THREE.BoxGeometry(1.02, 0.26, 0.08);
  glass.rotateX(-0.42);
  glass.translate(0, 0.82, 0.72);
  const motor = new THREE.BoxGeometry(0.32, 0.44, 0.36);
  motor.translate(0, 0.48, -2.68);
  parts.push(consoleBox, glass, motor);
  return mergeGeos(parts);
}

export function createSanguinetPortsScenery(parentGroup, {
  treesData,
  sampleDepthAt,
  sampleRawDepthAt,
  sampleReliefAt,
  sampleSdfAt,
  evalTerrainY,
  getWaterY,
  boundsFilter = null,
}) {
  const root = new THREE.Group();
  root.name = 'SanguinetPortsScenery3D';
  parentGroup.add(root);

  let seed = 444859;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // =========================================================================
  // 1. REAL IGN LiDAR HD TREES (2 145 trees: 855 Pavillon + 1 290 Estey)
  // =========================================================================
  const pinesA = [], pinesB = [], oaks = [], shrubs = [];
  for (const [x, z, h, r] of treesData) {
    const sd = sampleSdfAt(x, z);
    const item = {
      x, z, sd,
      rawD: sampleRawDepthAt(x, z),
      relM: sampleReliefAt(x, z),
      h, r,
      tiltX: (rnd() - 0.5) * 0.05,
      tiltZ: (rnd() - 0.5) * 0.05,
      yaw: rnd() * Math.PI * 2,
      tone: rnd(),
    };
    const oakChance = sd > -28 ? 0.46 : 0.16;
    if (h < 7.0) shrubs.push(item);
    else if (h < 20.0 && rnd() < oakChance) oaks.push(item);
    else if (rnd() < 0.55) pinesA.push(item);
    else pinesB.push(item);
  }

  const ez = getEzTreePrototypes();

  const makeTreeInstPair = (list, tGeo, cGeo, tMat, cMat, warmBias = 0) => {
    const tInst = new THREE.InstancedMesh(tGeo, tMat, Math.max(1, list.length));
    const cInst = new THREE.InstancedMesh(cGeo, cMat, Math.max(1, list.length));
    const tmpCol = new THREE.Color();
    for (let i = 0; i < list.length; i++) {
      const t = list[i].tone;
      tmpCol.setRGB(0.84 + t * 0.24 + warmBias * 0.06, 0.86 + t * 0.20, 0.78 + t * 0.16 - warmBias * 0.05);
      cInst.setColorAt(i, tmpCol);
    }
    if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
    tInst.count = list.length;
    cInst.count = list.length;
    root.add(tInst, cInst);
    return { list, tInst, cInst };
  };

  const pineGroupA = makeTreeInstPair(pinesA, ez.pineA.trunkGeo, ez.pineA.crownGeo, ez.pineA.trunkMat, ez.pineA.crownMat, 0);
  const pineGroupB = makeTreeInstPair(pinesB, ez.pineB.trunkGeo, ez.pineB.crownGeo, ez.pineB.trunkMat, ez.pineB.crownMat, 0);
  const oakGroup = makeTreeInstPair(oaks, ez.oak.trunkGeo, ez.oak.crownGeo, ez.oak.trunkMat, ez.oak.crownMat, 1);
  const shrubGroup = makeTreeInstPair(shrubs, ez.shrub.trunkGeo, ez.shrub.crownGeo, ez.shrub.trunkMat, ez.shrub.crownMat, 1);

  // Shared materials
  const beachSandMat = new THREE.MeshStandardMaterial({ map: makeSandTexture(), roughness: 0.94 });
  applyPoliigonPbr(beachSandMat, 'sand', { repeat: [6, 18], normalScale: 0.72, tint: '#f3e5c8', roughness: 0.94 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#4c3b2c', roughness: 0.94 });
  const railWoodMat = new THREE.MeshStandardMaterial({ color: '#6b5642', roughness: 0.93 });
  const pierWoodMat = new THREE.MeshStandardMaterial({ color: '#aba499', roughness: 0.88 });
  const pontoonMat = new THREE.MeshStandardMaterial({ color: '#d4d1c9', roughness: 0.78 });
  const curbMat = new THREE.MeshStandardMaterial({ color: '#c4c0b6', roughness: 0.88 });
  const grassDikeMat = new THREE.MeshStandardMaterial({ color: '#5b6d43', roughness: 0.95 });
  const pathMat = new THREE.MeshStandardMaterial({ color: '#c2b9a5', roughness: 0.90 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#8f8b82', roughness: 0.92 });
  const whiteMetalMat = new THREE.MeshStandardMaterial({ color: '#e5e9ee', roughness: 0.42, metalness: 0.35 });

  const anchoredProps = [];
  const anchorAt = (obj, x, z, yOff = 0) => {
    if (boundsFilter && !boundsFilter(x, z)) return obj;
    obj.position.set(x, 0, z);
    root.add(obj);
    anchoredProps.push({ obj, x, z, sd: sampleSdfAt(x, z), rawD: sampleRawDepthAt(x, z), relM: sampleReliefAt(x, z), yOff });
    return obj;
  };

  // Beach sand is now rendered seamlessly by the Caton-style terrain shader (no hard rectangular ribbon overlays!)
  const beachMeshes = [];
  const buildBeachRibbon = () => null;

  // Helper: natural terrain-integrated dike edge (weathered timber quay promenade on pilings +
  // mooring bollards + natural waterline stone riprap — lets real Z=18 terrain & trees show through!)
  const waterAnchoredGroups = [];
  const boulderGeo = new THREE.DodecahedronGeometry(0.62, 0);
  const boulderMats = [
    new THREE.MeshStandardMaterial({ color: '#8f897c', roughness: 0.94 }),
    new THREE.MeshStandardMaterial({ color: '#787368', roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: '#a39b8c', roughness: 0.92 }),
  ];
  const buildCurvedDike = (ctrlPts, width = 7.6, innerSide = 1, segs = 32) => {
    const curve = new THREE.CatmullRomCurve3(ctrlPts.map(p => new THREE.Vector3(p[0], 0, p[1])));
    if (boundsFilter && !ctrlPts.some(p => boundsFilter(p[0], p[1]))) return curve;
    const g = new THREE.Group();
    const pts = curve.getPoints(segs);
    const pileG = new THREE.CylinderGeometry(0.09, 0.11, 2.2, 6);
    const bollardG = new THREE.CylinderGeometry(0.08, 0.10, 0.42, 6);
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const yaw = Math.atan2(q.x - p.x, q.z - p.z);
      const t = i / (pts.length - 1);
      const wLoc = width * (1.0 - t * 0.28);
      const edgeX = innerSide * (wLoc * 0.42);
      const seg = new THREE.Group();

      // Low weathered-wood quay edge & narrow harbor-side boardwalk hugging the real bank
      const walk = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, len + 0.18), pierWoodMat);
      walk.position.set(edgeX - innerSide * 0.65, 0.46, len * 0.5);
      const quayBeam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, len + 0.18), darkWoodMat);
      quayBeam.position.set(edgeX + innerSide * 0.08, 0.24, len * 0.5);
      seg.add(walk, quayBeam);

      // Timber pilings & mooring bollards every ~2 segments
      if (i % 2 === 0) {
        const pil = new THREE.Mesh(pileG, darkWoodMat);
        pil.position.set(edgeX + innerSide * 0.10, -0.58, len * 0.5);
        const bol = new THREE.Mesh(bollardG, darkWoodMat);
        bol.position.set(edgeX - innerSide * 0.10, 0.72, len * 0.5);
        seg.add(pil, bol);
      }

      // Natural varied stone riprap armor tucked low along the bank edge (blends seamlessly into sand & grass)
      for (let r = 0; r < 2; r++) {
        const rock = new THREE.Mesh(boulderGeo, boulderMats[(i + r) % boulderMats.length]);
        const rs = 0.55 + rnd() * 0.55;
        rock.scale.set(rs * 1.15, rs * 0.55, rs * 1.05);
        rock.position.set(edgeX - innerSide * (1.55 + rnd() * 0.55), 0.14 + rnd() * 0.16, (r + 0.25 + rnd() * 0.4) * (len * 0.5));
        rock.rotation.set(rnd() * 0.4, rnd() * Math.PI, rnd() * 0.4);
        seg.add(rock);
      }

      seg.position.set(p.x, 0, p.z);
      seg.rotation.y = yaw;
      g.add(seg);
    }
    root.add(g);
    waterAnchoredGroups.push(g);
    return curve;
  };

  // Helper: wooden log barriers & concrete curbs
  const addLogFence = (pts, railH = 0.62, spacing = 3.0) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
    const samples = curve.getPoints(Math.max(2, Math.round(curve.getLength() / spacing)));
    const postGeo = new THREE.CylinderGeometry(0.08, 0.09, railH + 0.22, 6);
    postGeo.translate(0, (railH + 0.22) * 0.5, 0);
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      anchorAt(new THREE.Mesh(postGeo, darkWoodMat), p.x, p.z, 0);
      if (i < samples.length - 1) {
        const q = samples[i + 1];
        const segLen = Math.hypot(q.x - p.x, q.z - p.z);
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, segLen + 0.08, 6), railWoodMat);
        rail.rotation.x = Math.PI / 2;
        const wrap = new THREE.Group();
        wrap.add(rail);
        wrap.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
        anchorAt(wrap, (p.x + q.x) * 0.5, (p.z + q.z) * 0.5, railH);
      }
    }
  };

  const addCurbChain = (pts, w = 0.28, h = 0.20) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
    const samples = curve.getPoints(Math.max(4, Math.round(curve.getLength() / 2.8)));
    for (let i = 0; i < samples.length - 1; i++) {
      const p = samples[i], q = samples[i + 1];
      const segLen = Math.hypot(q.x - p.x, q.z - p.z);
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, segLen + 0.08), curbMat);
      block.position.y = h * 0.5;
      const wrap = new THREE.Group();
      wrap.add(block);
      wrap.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
      anchorAt(wrap, (p.x + q.x) * 0.5, (p.z + q.z) * 0.5, 0);
    }
  };

  const addParasols = spots => {
    const cols = ['#e11d48', '#0284c7', '#f59e0b', '#0d9488', '#ea580c'];
    spots.forEach(([px, pz], idx) => {
      const pg = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.1, 6), whiteMetalMat);
      pole.position.y = 1.05;
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.25, 0.42, 8),
        new THREE.MeshStandardMaterial({ color: cols[idx % cols.length], roughness: 0.72, side: THREE.DoubleSide })
      );
      canopy.position.y = 2.02;
      const towel = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.03, 1.75),
        new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? '#bae6fd' : '#fde68a', roughness: 0.9 })
      );
      towel.position.set(0.65, 0.04, 0.25);
      towel.rotation.y = 0.4 + idx * 0.6;
      pg.add(pole, canopy, towel);
      anchorAt(pg, px, pz, 0.34);
    });
  };

  // Boat instance registry (all boats across Pavillon & Estey rendered via 2 ultra-fast InstancedMeshes!)
  const boatList = [];
  const registerBoat = (x, z, yaw, lenScale = 1.0, widScale = 1.0, hasMast = false) => {
    boatList.push({ x, z, yaw, lenScale, widScale, phase: (x + z) * 0.13, hasMast });
  };

  // =========================================================================
  // 2. HALTE DU PAVILLON & PLAGE DU PAVILLON
  // =========================================================================
  // 2A. Curved 3D dike (SE root 4106,-545 -> curving NNW -> N tip 4014,-756)
  // Note: with local +Z = SE->NW, local -X is East (harbor/boats) -> innerSide = -1!
  const pavCurve = buildCurvedDike([
    [4106, -545], [4082, -582], [4058, -624], [4036, -668], [4020, -714], [4014, -756],
  ], 8.6, -1, 26);

  // 22 boats moored neatly along the sheltered east face of the Pavillon dike!
  for (let i = 0; i < 22; i++) {
    const t = 0.14 + (i / 21) * 0.78;
    const pt = pavCurve.getPoint(t);
    const tan = pavCurve.getTangent(t);
    // East outward normal from tangent (tx, tz) where tz < 0: right-hand normal = (-tz, tx) -> (+E, -N)!
    const nx = -tan.z, nz = tan.x;
    const wLoc = 8.6 * (1.0 - t * 0.28);
    const bLenS = 0.88 + rnd() * 0.24;
    const off = wLoc * 0.5 + 2.6 * bLenS + 0.55;
    registerBoat(pt.x + nx * off, pt.z + nz * off, Math.atan2(nx, nz), bLenS, 0.92 + rnd() * 0.16, i === 6 || i === 15);
  }

  // 2B. 54 m weathered-wood pier on pilings at Lago Sanguinet / Plage de Pavillon (4283,-695 -> 4278,-748)
  const floatTubMat = new THREE.MeshStandardMaterial({ color: '#2b333c', roughness: 0.86, metalness: 0.06 });
  const ironCleatMat = new THREE.MeshStandardMaterial({ color: '#262d35', roughness: 0.45, metalness: 0.72 });
  const inoxMat = new THREE.MeshStandardMaterial({ color: '#dde5ee', roughness: 0.22, metalness: 0.85 });
  const algaeCollarMat = new THREE.MeshStandardMaterial({ color: '#2f452c', roughness: 0.95 });
  const redBeaconMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.35, roughness: 0.38 });
  const greenBeaconMat = new THREE.MeshStandardMaterial({ color: '#16a34a', emissive: '#14532d', emissiveIntensity: 0.35, roughness: 0.38 });
  const orangeSafetyMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.42 });
  const blueTapMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.38 });

  // Reusable port furniture builders (service pedestals, harbor beacons, safety ladders, lifebuoy stands & algae-collared piles)
  const makeMooringPile = (h = 3.05) => {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, h, 8), darkWoodMat);
    shaft.position.y = h * 0.5 - 1.25;
    const algae = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.126, 0.38, 8), algaeCollarMat);
    algae.position.y = 0.02;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.08, 8), inoxMat);
    collar.position.y = h - 1.36;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.11, 8), inoxMat);
    cap.position.y = h - 1.20;
    g.add(shaft, algae, collar, cap);
    return g;
  };
  const makeHarborBeacon = isGreen => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.36, 8), curbMat);
    base.position.y = 0.18;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.75, 8), whiteMetalMat);
    mast.position.y = 1.72;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.118, 0.55, 8), isGreen ? greenBeaconMat : redBeaconMat);
    band.position.y = 2.65;
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.18, 0.08, 8), ironCleatMat);
    gallery.position.y = 3.12;
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 8), isGreen ? greenBeaconMat : redBeaconMat);
    lantern.position.y = 3.30;
    const dome = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.12, 8), ironCleatMat);
    dome.position.y = 3.50;
    g.add(base, mast, band, gallery, lantern, dome);
    return g;
  };
  const makeServicePedestal = () => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.96, 0.22), whiteMetalMat);
    body.position.y = 0.48;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.10, 0.25), blueTapMat);
    cap.position.y = 1.01;
    const socket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.24), blueTapMat);
    socket.position.y = 0.68;
    g.add(body, cap, socket);
    return g;
  };
  const makeSafetyLadder = () => {
    const g = new THREE.Group();
    for (const sz of [-0.19, 0.19]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.25, 6), inoxMat);
      rail.position.set(0, -0.22, sz);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.016, 5, 10, Math.PI), inoxMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(-0.14, 0.40, sz);
      g.add(rail, arch);
    }
    for (let ry = -0.72; ry <= 0.20; ry += 0.28) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.38, 6), inoxMat);
      rung.rotation.x = Math.PI / 2;
      rung.position.set(0, ry, 0);
      g.add(rung);
    }
    return g;
  };
  const makeLifebuoyPost = () => {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.55, 6), whiteMetalMat);
    post.position.y = 0.78;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.065, 7, 14), orangeSafetyMat);
    ring.position.set(0, 1.28, 0.06);
    g.add(post, ring);
    return g;
  };

  // Port entrance green beacon & lifebuoy at the tip of Halte du Pavillon dike (4014, -756)
  if (!boundsFilter || boundsFilter(4014, -756)) {
    const pavTipGroup = new THREE.Group();
    const pavBeacon = makeHarborBeacon(true);
    pavBeacon.position.set(4014, 0.48, -756);
    const pavLife = makeLifebuoyPost();
    pavLife.position.set(4021, 0.48, -714);
    pavTipGroup.add(pavBeacon, pavLife);
    root.add(pavTipGroup);
    waterAnchoredGroups.push(pavTipGroup);
  }

  if (!boundsFilter || boundsFilter(4283, -695)) {
    const pavPier = new THREE.Group();
    const px0 = 4283, pz0 = -695, px1 = 4278, pz1 = -748;
    const pLen = Math.hypot(px1 - px0, pz1 - pz0);
    const pYaw = Math.atan2(px1 - px0, pz1 - pz0);
    const pDeck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, pLen), pierWoodMat);
    pDeck.position.set(0, 0.62, pLen * 0.5);
    pavPier.add(pDeck);
    for (const sx of [-1.02, 1.02]) {
      const wale = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, pLen), darkWoodMat);
      wale.position.set(sx, 0.62, pLen * 0.5);
      pavPier.add(wale);
    }
    // Wider belvedere end-head + ladder + lifebuoy + cleats
    const pHead = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.15, 3.2), pierWoodMat);
    pHead.position.set(0, 0.63, pLen - 1.2);
    const pLife = makeLifebuoyPost();
    pLife.position.set(1.25, 0.70, pLen - 1.2);
    const pLad = makeSafetyLadder();
    pLad.position.set(-1.68, 0.63, pLen - 1.4);
    pavPier.add(pHead, pLife, pLad);
    // Squared stone/concrete seawall abutment at shore root
    const abut = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.8, 5.0), stoneMat);
    abut.position.set(0, 0.1, -1.8);
    pavPier.add(abut);
    for (let d = 2.0; d <= pLen - 0.5; d += 3.6) {
      for (const sx of [-0.85, 0.85]) {
        const pl = makeMooringPile(2.55);
        pl.position.set(sx, -0.58, d);
        pavPier.add(pl);
      }
      if (Math.round(d) % 7 < 4) {
        for (const sx of [-0.94, 0.94]) {
          const cl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.24), ironCleatMat);
          cl.position.set(sx, 0.73, d);
          pavPier.add(cl);
        }
      }
    }
    pavPier.position.set(px0, 0, pz0);
    pavPier.rotation.y = pYaw;
    root.add(pavPier);
    waterAnchoredGroups.push(pavPier);
  }

  // 2C. Sculpted 3D Plage du Pavillon golden sandy beaches (East main crescent + West pocket beach)
  buildBeachRibbon([
    [4114, -568, 4126, -542],
    [4148, -588, 4166, -560],
    [4184, -610, 4204, -584],
    [4218, -636, 4236, -616],
    [4246, -662, 4260, -648],
  ], 30);
  buildBeachRibbon([
    [4072, -562, 4092, -536],
    [4054, -534, 4078, -516],
    [4028, -502, 4050, -490],
    [3994, -476, 4012, -464],
    [3962, -456, 3978, -446],
  ], 26);

  // 2D. Coastal promenade borders (concrete curb + wooden log rails along Av. de Losa) + parasols
  addCurbChain([[4122, -536], [4160, -556], [4202, -582], [4236, -614], [4264, -650], [4282, -688]], 0.30, 0.22);
  addLogFence([[4118, -538], [4155, -558], [4198, -584], [4232, -616]], 0.62, 3.0);
  addLogFence([[4084, -514], [4056, -494], [4022, -470]], 0.62, 3.0);
  addParasols([[4142, -572], [4162, -582], [4180, -594], [4198, -608], [4216, -624], [4062, -532], [4044, -512]]);

  // =========================================================================
  // 3. PORT DE L'ESTEY & PLAGE DE L'ESTEY (recalibrated pixel-for-pixel to Z=18 IGN ortho)
  // =========================================================================
  // 3A. Natural terrain-integrated west breakwater edge hugging the exact Z=18 shoreline curve
  // Local +Z = S->N->NE; local -X is East/South (inside harbor basin!) -> innerSide = -1
  const esteyCurve = buildCurvedDike([
    [2744, -52], [2734, -66], [2725, -88], [2720, -114], [2714, -140],
    [2707, -164], [2710, -182], [2726, -198], [2748, -212], [2770, -224],
  ], 1.4, -1, 44);

  // 26 varied boats moored snugly along the inner face of the curved Estey west breakwater
  for (let i = 0; i < 26; i++) {
    const t = 0.05 + (i / 25) * 0.90;
    const pt = esteyCurve.getPoint(t);
    const tan = esteyCurve.getTangent(t);
    const nx = -tan.z, nz = tan.x; // inward harbor normal
    const bLenS = 0.84 + rnd() * 0.24;
    const off = 0.85 + 2.6 * bLenS + 0.45;
    registerBoat(pt.x + nx * off, pt.z + nz * off, Math.atan2(nx, nz), bLenS, 0.90 + rnd() * 0.16, i === 8 || i === 18);
  }

  // 3B. 5 Parallel Floating N-S Spine Pontoons (épines flottantes sur flotteurs, têtes en T, doigts catways,
  //     piquets d'amarrage sombres au bout des doigts, passerelles articulées à garde-corps, bornes & échelles)
  const esteyPontoons = [
    { x: 2763, z0: -56, z1: -132, gangZ: -47 }, // Pontoon 1 (west)
    { x: 2796, z0: -47, z1: -155, gangZ: -39 }, // Pontoon 2 (longest)
    { x: 2824, z0: -43, z1: -148, gangZ: -35 }, // Pontoon 3 (longest)
    { x: 2852, z0: -39, z1: -144, gangZ: -31 }, // Pontoon 4
    { x: 2879, z0: -32, z1: -136, gangZ: -24 }, // Pontoon 5 (east)
  ];
  const esteyMarinaGroup = new THREE.Group();
  const spineDeckY = 0.34;
  const spineW = 1.96;

  // Port & Starboard harbor entrance navigation beacons at Estey breakwater head (2770,-224) & channel marker
  const esteyRedBeacon = makeHarborBeacon(false);
  esteyRedBeacon.position.set(2770, 0.46, -224);
  const esteyGreenBeacon = makeHarborBeacon(true);
  esteyGreenBeacon.position.set(2879, spineDeckY + 0.08, -138.2);
  esteyMarinaGroup.add(esteyRedBeacon, esteyGreenBeacon);

  for (let pi = 0; pi < esteyPontoons.length; pi++) {
    const p = esteyPontoons[pi];
    const len = Math.abs(p.z1 - p.z0);
    const midZ = (p.z0 + p.z1) * 0.5;

    // Floating spine timber deck + weathered side wales (`lisses de rive`) + dark flotation tubs (`flotteurs`)
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(spineW, 0.12, len), pontoonMat);
    mainDeck.position.set(p.x, spineDeckY, midZ);
    esteyMarinaGroup.add(mainDeck);
    for (const sx of [-1, 1]) {
      const wale = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.20, len + 0.06), darkWoodMat);
      wale.position.set(p.x + sx * (spineW * 0.5 + 0.02), spineDeckY - 0.02, midZ);
      esteyMarinaGroup.add(wale);
    }
    for (let fz = p.z0 - 2.2; fz >= p.z1 + 1.8; fz -= 4.6) {
      const tub = new THREE.Mesh(new THREE.BoxGeometry(spineW - 0.18, 0.42, 3.1), floatTubMat);
      tub.position.set(p.x, 0.08, fz);
      esteyMarinaGroup.add(tub);
    }

    // Transverse T-head (`ponton_epine_tete`) at the north end `p.z1` with twin mooring piles, safety ladder & lifebuoy
    const headW = 4.6, headD = 2.4;
    const headDeck = new THREE.Mesh(new THREE.BoxGeometry(headW, 0.13, headD), pontoonMat);
    headDeck.position.set(p.x, spineDeckY + 0.01, p.z1 - headD * 0.45);
    const headTub = new THREE.Mesh(new THREE.BoxGeometry(headW - 0.24, 0.42, headD - 0.24), floatTubMat);
    headTub.position.set(p.x, 0.08, p.z1 - headD * 0.45);
    const headWale = new THREE.Mesh(new THREE.BoxGeometry(headW + 0.08, 0.20, 0.10), darkWoodMat);
    headWale.position.set(p.x, spineDeckY - 0.01, p.z1 - headD * 0.95);
    esteyMarinaGroup.add(headDeck, headTub, headWale);
    for (const hx of [-1.85, 1.85]) {
      const hp = makeMooringPile(3.15);
      hp.position.set(p.x + hx, 0, p.z1 - headD * 0.5);
      esteyMarinaGroup.add(hp);
    }
    const ladder = makeSafetyLadder();
    ladder.rotation.y = Math.PI * 0.5;
    ladder.position.set(p.x - 1.35, spineDeckY + 0.04, p.z1 - headD * 0.96);
    esteyMarinaGroup.add(ladder);
    if (pi % 2 === 0) {
      const lb = makeLifebuoyPost();
      lb.position.set(p.x + 0.72, spineDeckY + 0.06, p.z0 - 1.6);
      esteyMarinaGroup.add(lb);
    }

    // Articulated aluminum/wood shore gangway (`passerelle d'accès` with tubular handrails, mid-rails & stanchions)
    const gangLen = Math.abs(p.gangZ - p.z0) + 1.5;
    const gangMidZ = (p.gangZ + p.z0) * 0.5;
    const gangPitch = Math.atan2(0.38, gangLen);
    const gangGroup = new THREE.Group();
    gangGroup.position.set(p.x, 0.54, gangMidZ);
    gangGroup.rotation.x = gangPitch;
    const gangDeck = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.09, gangLen), pierWoodMat);
    gangGroup.add(gangDeck);
    for (const sx of [-0.66, 0.66]) {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, gangLen), inoxMat);
      stringer.position.set(sx, 0.02, 0);
      const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, gangLen, 6), inoxMat);
      topRail.rotation.x = Math.PI / 2;
      topRail.position.set(sx, 0.96, 0);
      const midRail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, gangLen, 6), inoxMat);
      midRail.rotation.x = Math.PI / 2;
      midRail.position.set(sx, 0.52, 0);
      gangGroup.add(stringer, topRail, midRail);
      const nPosts = Math.max(3, Math.round(gangLen / 1.45));
      for (let k = 0; k <= nPosts; k++) {
        const gz = -gangLen * 0.48 + (k / nPosts) * gangLen * 0.96;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.96, 6), inoxMat);
        post.position.set(sx, 0.48, gz);
        gangGroup.add(post);
      }
    }
    esteyMarinaGroup.add(gangGroup);

    // Concrete shore abutment + coping slab
    const abut = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.92, 2.5), curbMat);
    abut.position.set(p.x, 0.38, p.gangZ + 0.85);
    esteyMarinaGroup.add(abut);

    // Spine guide pilings + water/electricity service pedestals (`bornes eau/électricité`) every ~22 m
    let pedCount = 0;
    for (let z = p.z0 - 3.5; z >= p.z1 + 4.0; z -= 11.2) {
      const pil = makeMooringPile(3.05);
      pil.position.set(p.x + (pedCount % 2 === 0 ? -0.82 : 0.82), 0, z);
      esteyMarinaGroup.add(pil);
      if (pedCount % 2 === 0) {
        const ped = makeServicePedestal();
        ped.position.set(p.x, spineDeckY + 0.06, z + 1.4);
        esteyMarinaGroup.add(ped);
      }
      pedCount++;
    }

    // E-W floating finger catways (`doigts`), outer dark mooring piles (`piquets de guidage`) & moored fleet
    let slipIdx = 0;
    const catwayLen = 4.6;
    for (let z = p.z0 - 5.0; z >= p.z1 + 4.5; z -= 8.4) {
      for (const side of [-1, 1]) {
        const cx = p.x + side * (spineW * 0.5 + catwayLen * 0.5);
        const cw = new THREE.Mesh(new THREE.BoxGeometry(catwayLen, 0.10, 0.72), pontoonMat);
        cw.position.set(cx, spineDeckY - 0.03, z);
        const cwTub = new THREE.Mesh(new THREE.BoxGeometry(catwayLen - 0.35, 0.36, 0.58), floatTubMat);
        cwTub.position.set(cx, 0.06, z);
        const cwTip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 0.76), darkWoodMat);
        cwTip.position.set(p.x + side * (spineW * 0.5 + catwayLen + 0.03), spineDeckY - 0.04, z);
        esteyMarinaGroup.add(cw, cwTub, cwTip);

        // Twin cast-iron mooring cleats on each finger catway + spine edge
        for (const clOff of [0.8, catwayLen - 0.45]) {
          const cl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.07), ironCleatMat);
          cl.position.set(p.x + side * (spineW * 0.5 + clOff), spineDeckY + 0.045, z + 0.24);
          esteyMarinaGroup.add(cl);
        }

        // Characteristic dark outer mooring guide pile (`pieu d'amarrage`) framing the slip
        const outerPile = makeMooringPile(2.95);
        outerPile.position.set(p.x + side * (spineW * 0.5 + catwayLen + 1.35), 0, z - 4.2);
        esteyMarinaGroup.add(outerPile);

        // Berth boats inside the 8.4 m bay (realistic mix: ~75% bow-in toward spine pontoon, ~25% stern-in)
        if ((pi + slipIdx + (side > 0 ? 1 : 0)) % 5 !== 0) {
          const bLenS = 0.86 + rnd() * 0.22;
          const isSail = pi >= 2 && slipIdx % 5 === 1;
          const bowIn = !isSail && ((pi * 3 + slipIdx + (side > 0 ? 1 : 0)) % 4 !== 0);
          const yawBase = bowIn
            ? (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5)
            : (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
          const bx = p.x + side * (spineW * 0.5 + 2.85 * bLenS + 0.55);
          const bz = z - 2.35;
          if (bz > p.z1 + 2.0) {
            registerBoat(bx, bz, yawBase + (rnd() - 0.5) * 0.05, bLenS, 0.92 + rnd() * 0.14, isSail);
          }
          // Second companion berth in ~45% of double-berth bays (`8.4 m` bay holds 2 boats side by side!)
          if ((pi * 5 + slipIdx) % 9 < 4 && z - 6.05 > p.z1 + 2.2) {
            const bLen2 = 0.80 + rnd() * 0.18;
            const bx2 = p.x + side * (spineW * 0.5 + 2.75 * bLen2 + 0.52);
            const yaw2 = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            registerBoat(bx2, z - 6.05, yaw2 + (rnd() - 0.5) * 0.05, bLen2, 0.88 + rnd() * 0.12, false);
          }
        }
      }
      slipIdx++;
    }
  }

  // 3C. SE Concrete Slipway extended cleanly to parking (z = -10..-34), boarding pier & NE floating service barge
  const esteySlip = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 24.0), curbMat);
  esteySlip.position.set(2904, 0.16, -22);
  esteySlip.rotation.x = 0.042;
  const esteySlipPier = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.13, 22.0), pierWoodMat);
  esteySlipPier.position.set(2900.5, 0.44, -28);
  const esteySlipTub = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.36, 20.5), floatTubMat);
  esteySlipTub.position.set(2900.5, 0.08, -28);
  const serviceBarge = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 11.5), pontoonMat);
  serviceBarge.position.set(2904, 0.28, -172);
  serviceBarge.rotation.y = 0.08;
  const bargeTub = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.48, 11.1), floatTubMat);
  bargeTub.position.set(2904, 0.02, -172);
  bargeTub.rotation.y = 0.08;
  esteyMarinaGroup.add(esteySlip, esteySlipPier, esteySlipTub, serviceBarge, bargeTub);

  // 8 boats at anchor on mooring buoys (`corps-morts` white/blue) in the open east basin (2920..2978, -135..-45)
  const mooringBuoyWhite = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.38 });
  for (const [ax, az, ay] of [[2932, -118, 0.3], [2945, -104, -0.4], [2958, -94, 0.8], [2926, -86, 0.1], [2940, -76, -0.2], [2962, -64, 0.5], [2936, -54, -0.6], [2978, -96, 1.1]]) {
    registerBoat(ax, az, ay, 0.95, 0.95, ax > 2950);
    const mb = new THREE.Group();
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mooringBuoyWhite);
    sphere.position.y = 0.12;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.08, 10), blueTapMat);
    stripe.position.y = 0.12;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 5, 8), inoxMat);
    ring.position.y = 0.38;
    mb.add(sphere, stripe, ring);
    mb.position.set(ax + Math.sin(ay) * 3.9, 0, az + Math.cos(ay) * 3.9);
    esteyMarinaGroup.add(mb);
  }
  if (!boundsFilter || boundsFilter(2824, -95)) {
    root.add(esteyMarinaGroup);
    waterAnchoredGroups.push(esteyMarinaGroup);
  }

  // 3D. Sculpted 3D Plage de l'Estey beaches (NW outer beach + NE outer pocket beach) & land-only south borders
  buildBeachRibbon([
    [2676, -242, 2694, -214],
    [2702, -252, 2722, -220],
    [2730, -256, 2748, -230],
    [2756, -248, 2770, -234],
  ], 22);
  buildBeachRibbon([
    [3072, -206, 3098, -196],
    [3078, -190, 3106, -182],
    [3088, -176, 3112, -168],
  ], 16);
  // Strictly on the dry south promenade behind the 5 pontoon abutments (never cutting across the water!)
  addCurbChain([[2746, -45], [2772, -46], [2798, -39], [2826, -35], [2854, -31], [2880, -23], [2902, -12]], 0.28, 0.20);
  addLogFence([[2744, -43], [2772, -44], [2798, -37], [2826, -33], [2854, -29], [2880, -21]], 0.62, 3.0);
  addParasols([[2704, -232], [2722, -238], [2738, -240], [3092, -188]]);

  // =========================================================================
  // 4. DETAILED 3D BOAT FLEET (4 authentic lake archetypes: Open, Timonier, Sailboat w/ furled sail, RIB)
  // =========================================================================
  const activeBoats = boundsFilter ? boatList.filter(b => boundsFilter(b.x, b.z)) : boatList;
  const boatFleet = createDetailedBoatFleet(root, activeBoats);

  // =========================================================================
  // 5. SUNLIT REEDBEDS (Pavillon west dike flank + Estey east headland & islet)
  // =========================================================================
  const reedData = [];
  const reedPatches = [
    { cx: 4046, cz: -586, rx: 14, rz: 18, count: 80 },
    { cx: 4008, cz: -658, rx: 10, rz: 24, count: 70 },
    { cx: 2890, cz: -248, rx: 16, rz: 14, count: 75 },
    { cx: 2998, cz: -182, rx: 16, rz: 24, count: 85 },
  ];
  for (const patch of reedPatches) {
    let n = 0, tries = 0;
    while (n < patch.count && tries < patch.count * 10) {
      tries++;
      const a = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd());
      const x = patch.cx + Math.cos(a) * patch.rx * rad;
      const z = patch.cz + Math.sin(a) * patch.rz * rad;
      if (boundsFilter && !boundsFilter(x, z)) continue;
      const sd = sampleSdfAt(x, z);
      if (sd < -2.0 || sd > 26.0) continue;
      reedData.push({ x, z, sd, rawD: sampleRawDepthAt(x, z), relM: sampleReliefAt(x, z), h: 1.05 + rnd() * 0.85, s: 0.85 + rnd() * 0.7, yaw: rnd() * Math.PI * 2 });
      n++;
    }
  }
  const reedMat = new THREE.MeshStandardMaterial({
    map: makeReedTexture(),
    color: '#d8cfa2',
    emissive: '#6e683b',
    emissiveIntensity: 0.28,
    alphaTest: 0.30,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const reedInst = new THREE.InstancedMesh(buildReedClumpGeo(), reedMat, Math.max(1, reedData.length));
  reedInst.count = reedData.length;
  reedInst.visible = reedData.length > 0;
  root.add(reedInst);

  // =========================================================================
  // 6. DYNAMIC HEIGHT SYNC + GENTLE WATER BOBBING
  // =========================================================================
  const dummy = new THREE.Object3D();
  const syncTreePair = (pair, crownRadScale, trunkRadScale) => {
    for (let i = 0; i < pair.list.length; i++) {
      const p = pair.list[i];
      const baseY = evalTerrainY(p.sd, p.rawD, p.relM) - 0.35;
      dummy.position.set(p.x, baseY, p.z);
      dummy.rotation.set(p.tiltX, p.yaw, p.tiltZ);
      const sxz = Math.max(1.2, p.r * crownRadScale);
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

  let curDry = false;
  const syncBoats = (elapsed = 0, camPos = null) => {
    boatFleet.update(elapsed, getWaterY(), curDry, camPos);
  };

  const updateLayout = (isDry = false) => {
    curDry = isDry;
    syncTreePair(pineGroupA, 1.12, 1.0);
    syncTreePair(pineGroupB, 1.02, 0.95);
    syncTreePair(oakGroup, 1.18, 1.12);
    syncTreePair(shrubGroup, 0.95, 0.85);

    const wy = getWaterY();
    for (const wg of waterAnchoredGroups) wg.position.y = isDry ? 0 : wy;

    for (const bm of beachMeshes) {
      const pAttr = bm.geo.attributes.position;
      for (let i = 0; i < bm.gridMeta.length; i++) {
        const g = bm.gridMeta[i];
        pAttr.setY(i, evalTerrainY(g.sd, g.rawD, g.relM) + g.berm);
      }
      pAttr.needsUpdate = true;
      bm.geo.computeVertexNormals();
      bm.geo.computeBoundingSphere();
    }

    for (const item of anchoredProps) {
      item.obj.position.y = evalTerrainY(item.sd, item.rawD, item.relM) + item.yOff;
    }

    for (let i = 0; i < reedData.length; i++) {
      const r = reedData[i];
      const bedY = evalTerrainY(r.sd, r.rawD, r.relM);
      dummy.position.set(r.x, isDry ? bedY : Math.max(bedY, wy - 0.45), r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(r.s, r.h, r.s);
      dummy.updateMatrix();
      reedInst.setMatrixAt(i, dummy.matrix);
    }
    reedInst.instanceMatrix.needsUpdate = true;
    reedInst.computeBoundingSphere();
    syncBoats(0);
    merger.run();   // objets fixes fusionnés par matériau (≈ 1 000 appels de dessin → quelques dizaines)
    root.traverse(o => {
      if (o.isMesh && o !== reedInst) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  };

  const update = (elapsed, camPos = null) => syncBoats(elapsed, camPos);
  const setVisible = v => { root.visible = v; };

  applyDeckPlanks(root, [pierWoodMat, pontoonMat]);   // lames de bois à l'échelle (src/deckTexture.js)
  const merger = createStaticMerger(root);
  const dispose = () => {
    merger.dispose();
    boatFleet.dispose?.();
    const seenGeo = new Set(), seenMat = new Set(), seenTex = new Set();
    root.traverse(o => {
      if (o.geometry && !o.geometry.userData?.shared && !seenGeo.has(o.geometry)) {
        seenGeo.add(o.geometry);
        o.geometry.dispose();
      }
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        if (!m || seenMat.has(m)) continue;
        seenMat.add(m);
        for (const k of ['map', 'roughnessMap', 'bumpMap', 'normalMap', 'alphaMap']) {
          if (m[k] && !seenTex.has(m[k])) { seenTex.add(m[k]); m[k].dispose(); }
        }
        m.dispose();
      }
    });
    if (root.parent) root.parent.remove(root);
  };
  return { root, updateLayout, update, setVisible, merger, dispose };
}
