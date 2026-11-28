import * as THREE from 'three';
import { createDetailedBoatFleet } from './boatModels.js';
import { applyDeckPlanks } from './deckTexture.js';
import { createStaticMerger } from './staticMerge.js';
import { getEzTreePrototypes } from './ezTreePrototypes.js';
import { applyPoliigonPbr } from './pbrTextures.js';

/**
 * High-realism Three.js 3D reconstruction of Port de Beaurivage (Sanguinet)
 * built directly from Google Street View 360° panorama + Z=18 IGN BD ORTHO + IGN LiDAR HD:
 * - 1 895 REAL IGN LiDAR HD trees (maritime pines, lakeside deciduous/oaks, coastal shrubs)
 * - Exact wooden pontoon / jetty on pairs of dark timber pilings + sloped approach ramp (5017,-746 -> 4989,-772)
 * - Concrete boat ramp / slipway with yellow edge markings & "5" speed-limit sign
 * - Wooden "RÉGLEMENTATION" information kiosk with pitched shingled gable roof
 * - Tall white mast/flagpole with equipment box, tapered lampposts, wooden bollards & log rails
 * - Sandy beach wooden picnic table & small slatted wooden footbridge
 * - Sheltered harbor cove reedbeds, green channel buoy & 18 moored boats (sailboat + motorboats)
 */

function makeBarkTexture(isOak = false) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = isOak ? '#4a433a' : '#5a3d2e';
  ctx.fillRect(0, 0, 256, 512);
  let s = isOak ? 4051 : 2719;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 420; i++) {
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
  let s = 7331;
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
  let s = 4481;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 160; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = Math.sqrt(rnd()) * 185;
    const cx = 256 + Math.cos(ang) * dist;
    const cy = 256 + Math.sin(ang) * dist;
    const rx = 14 + rnd() * 18, ry = 10 + rnd() * 14;
    const shade = rnd();
    ctx.fillStyle = shade < 0.32 ? '#264621' : shade < 0.68 ? '#3d682d' : '#588237';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeReedTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  let s = 8821;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 84; i++) {
    const x0 = 18 + rnd() * 220;
    const lean = (rnd() - 0.5) * 56;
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

function makePlankTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#a59e93';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = (y / 16) % 2 === 0 ? '#b1aa9e' : '#9b9488';
    ctx.fillRect(0, y, 256, 14);
    ctx.fillStyle = '#5c554c';
    ctx.fillRect(0, y + 14, 256, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 12);
  return tex;
}

function makeBridgeSideTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#8b8378';
  ctx.fillRect(0, 0, 256, 256);
  let s = 3191;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const rows = 8;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const v = Math.round(132 + (rnd() - 0.5) * 24);
    ctx.fillStyle = `rgb(${v + 8},${v + 2},${v - 7})`;
    ctx.fillRect(0, y, 256, rh - 3);
    for (let k = 0; k < 24; k++) {
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(62,52,44,0.16)' : 'rgba(215,208,196,0.12)';
      ctx.fillRect(rnd() * 256, y + rnd() * (rh - 5), 24 + rnd() * 64, 1.5 + rnd() * 2);
    }
    ctx.fillStyle = '#473e36';
    ctx.fillRect(0, y + rh - 3, 256, 3);
  }
  // Taches sombres d'humidité / tanins en haut de joue (photo Pont de la Gourgue)
  for (let i = 0; i < 18; i++) {
    const x = rnd() * 256;
    const w = 8 + rnd() * 22;
    const h = 18 + rnd() * 44;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(46,37,31,0.52)');
    g.addColorStop(1, 'rgba(46,37,31,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSignTexture(label, bg = '#f8fafc', border = '#dc2626', fg = '#0f172a') {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = border;
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = fg;
  ctx.font = 'bold 68px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 68);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mergeGeos(list, sphericalCrownY = null) {
  let totalV = 0;
  const nonIdx = list.map(g => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIdx) totalV += g.attributes.position.count;
  const pos = new Float32Array(totalV * 3);
  const nrm = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  let off = 0;
  for (const g of nonIdx) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const u = g.attributes.uv ? g.attributes.uv.array : null;
    pos.set(p, off * 3);
    nrm.set(n, off * 3);
    if (u) uv.set(u, off * 2);
    off += g.attributes.position.count;
  }
  if (sphericalCrownY !== null) {
    for (let i = 0; i < totalV; i++) {
      const x = pos[i * 3] * 0.88, y = (pos[i * 3 + 1] - sphericalCrownY) * 1.25 + 0.35, z = pos[i * 3 + 2] * 0.88;
      const l = Math.hypot(x, y, z) || 1;
      nrm[i * 3] = x / l; nrm[i * 3 + 1] = y / l; nrm[i * 3 + 2] = z / l;
    }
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
  return mergeGeos(cards, 0.68);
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
  return mergeGeos(cards, 0.68);
}

function buildReedClumpGeo() {
  const cards = [];
  // 3 softly splayed cards + 1 angled top tuft so reeds look lush from both eye-level AND overhead (no dark X-crosses)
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

export function createBeaurivageScenery(parentGroup, {
  treesData,
  sampleDepthAt,
  sampleRawDepthAt,
  sampleReliefAt,
  sampleSdfAt,
  evalTerrainY,
  sampleGroundYAt,
  getWaterY,
}) {
  const root = new THREE.Group();
  root.name = 'BeaurivageScenery3D';
  parentGroup.add(root);

  let seed = 444869;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // =========================================================================
  // 1. REAL IGN LiDAR HD TREES (1 895 trees around Port de Beaurivage)
  // =========================================================================
  const pinesA = [], pinesB = [], oaks = [], shrubs = [];
  for (const [x, z, h, r] of treesData) {
    const sd = sampleSdfAt(x, z);
    // Exclure tout arbre LiDAR tombant dans l'eau ou sur l'estran mouillé (corrige les houppiers flottant sur la plage ouest)
    if (sd > -3.2) continue;
    // Évite tout arbre LiDAR poussant dans la passerelle de la Gourgue ou au milieu du lit du ruisseau
    if (Math.hypot(x - 5018.55, z + 697.35) < 7.5) continue;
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
    const nearTurnaround = x >= 4990 && x <= 5090 && z >= -775 && z <= -700;
    const oakChance = nearTurnaround ? 0.68 : (sd > -28 ? 0.36 : 0.14);
    if (h < 7.0) shrubs.push(item);
    else if (h < 20.0 && rnd() < oakChance) oaks.push(item);
    else if (rnd() < 0.55) pinesA.push(item);
    else pinesB.push(item);
  }
  // Aulnes et petits chênes alignés sur la crête sud-ouest de la digue de Beau-Rivage (visibles sur ortho_ports.jpg)
  for (const [tx, tz, th, tr] of [
    [4983, -736, 8.2, 2.9], [4973, -743, 7.6, 2.7], [4962, -751, 8.4, 3.0],
    [4950, -760, 7.4, 2.6], [4938, -769, 8.0, 2.9], [4931, -776, 6.8, 2.5],
  ]) {
    oaks.push({
      x: tx, z: tz, sd: -4.0, rawD: 0, relM: sampleReliefAt(tx, tz),
      h: th, r: tr, tiltX: (rnd() - 0.5) * 0.05, tiltZ: (rnd() - 0.5) * 0.05, yaw: rnd() * Math.PI * 2, tone: rnd(),
    });
  }

  const ez = getEzTreePrototypes();

  const makeTreeInstPair = (list, tGeo, cGeo, tMat, cMat, warmBias = 0) => {
    const tInst = new THREE.InstancedMesh(tGeo, tMat, Math.max(1, list.length));
    const cInst = new THREE.InstancedMesh(cGeo, cMat, Math.max(1, list.length));
    tInst.castShadow = true;
    cInst.castShadow = true;
    cInst.receiveShadow = true;
    const tmpCol = new THREE.Color();
    for (let i = 0; i < list.length; i++) {
      const t = list[i].tone;
      tmpCol.setRGB(0.80 + t * 0.22 + warmBias * 0.06, 0.84 + t * 0.18, 0.74 + t * 0.15 - warmBias * 0.05);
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

  // =========================================================================
  // 2. STREET VIEW LANDMARKS (exact Z=18 ortho coordinates)
  // =========================================================================
  const anchoredProps = [];
  const anchorAt = (obj, x, z, yOff = 0) => {
    obj.position.set(x, 0, z);
    root.add(obj);
    anchoredProps.push({ obj, x, z, sd: sampleSdfAt(x, z), rawD: sampleRawDepthAt(x, z), relM: sampleReliefAt(x, z), yOff });
    return obj;
  };

  const plankMat = new THREE.MeshStandardMaterial({ map: makePlankTexture(), roughness: 0.90 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#473628', roughness: 0.94 });
  const weatheredWoodMat = new THREE.MeshStandardMaterial({ color: '#7a6855', roughness: 0.92 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#b7b4ac', roughness: 0.94 });
  applyPoliigonPbr(concreteMat, 'concrete_floor', { repeat: [4, 4], normalScale: 0.65, tint: '#d4d0c7', roughness: 0.92 });
  const whiteMetalMat = new THREE.MeshStandardMaterial({ color: '#e5e9ee', roughness: 0.42, metalness: 0.35 });
  applyPoliigonPbr(whiteMetalMat, 'zinc', { repeat: [1, 2], normalScale: 0.35, tint: '#edf1f5', roughness: 0.48 });
  const lampGlowMat = new THREE.MeshStandardMaterial({ color: '#fff8e1', emissive: '#ffebb3', emissiveIntensity: 0.45, roughness: 0.25 });

  // 2A. Ponton en bois clair de Beau-Rivage (ortho_ports.jpg : 5017,-747 -> 4985,-774)
  const jettyGroup = new THREE.Group();
  const jx0 = 5017, jz0 = -747, jx1 = 4985, jz1 = -774;
  const jLen = Math.hypot(jx1 - jx0, jz1 - jz0);
  const jYaw = Math.atan2(jx1 - jx0, jz1 - jz0);
  const jettyDeckMat = new THREE.MeshStandardMaterial({ map: plankMat.map, color: '#d4cec3', roughness: 0.82 });
  const bvIronMat = new THREE.MeshStandardMaterial({ color: '#262d35', roughness: 0.45, metalness: 0.72 });
  const bvInoxMat = new THREE.MeshStandardMaterial({ color: '#dde5ee', roughness: 0.22, metalness: 0.85 });
  const bvAlgaeMat = new THREE.MeshStandardMaterial({ color: '#2e442b', roughness: 0.95 });
  const bvOrangeMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.42 });
  const bvRedBeaconMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.35, roughness: 0.38 });

  const deckGeo = new THREE.BoxGeometry(1.95, 0.14, jLen);
  const deck = new THREE.Mesh(deckGeo, jettyDeckMat);
  deck.position.set(0, 0.72, jLen * 0.5);
  jettyGroup.add(deck);
  for (const sx of [-0.98, 0.98]) {
    const wale = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, jLen + 0.06), darkWoodMat);
    wale.position.set(sx, 0.71, jLen * 0.5);
    jettyGroup.add(wale);
  }
  const rampGeo = new THREE.BoxGeometry(1.95, 0.14, 4.2);
  const ramp = new THREE.Mesh(rampGeo, jettyDeckMat);
  ramp.position.set(0, 0.38, -1.9);
  ramp.rotation.x = 0.16;
  jettyGroup.add(ramp);
  const pileGeo = new THREE.CylinderGeometry(0.09, 0.11, 3.4, 7);
  for (let d = 0.8; d <= jLen - 0.4; d += 2.6) {
    for (const side of [-0.82, 0.82]) {
      const p = new THREE.Mesh(pileGeo, darkWoodMat);
      p.position.set(side, -0.82, d);
      const alg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.36, 7), bvAlgaeMat);
      alg.position.set(side, 0.02, d);
      jettyGroup.add(p, alg);
    }
    if (d <= 9.0) {
      for (const tilt of [-0.42, 0.42]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.09), darkWoodMat);
        brace.position.set(0, 0.18, d);
        brace.rotation.z = tilt;
        jettyGroup.add(brace);
      }
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 0.14), darkWoodMat);
    cross.position.set(0, 0.58, d);
    jettyGroup.add(cross);
    if (Math.round(d * 10) % 52 < 26) {
      for (const side of [-0.88, 0.88]) {
        const cl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, 0.22), bvIronMat);
        cl.position.set(side, 0.82, d);
        jettyGroup.add(cl);
      }
    }
  }
  // Jetty outer tip safety ladder & lifebuoy post
  const jLifePost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.5, 6), whiteMetalMat);
  jLifePost.position.set(0.75, 1.48, jLen - 0.65);
  const jLifeRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 7, 14), bvOrangeMat);
  jLifeRing.position.set(0.75, 1.96, jLen - 0.58);
  jettyGroup.add(jLifePost, jLifeRing);
  for (const sz of [-0.18, 0.18]) {
    const lRail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.25, 6), bvInoxMat);
    lRail.position.set(-1.02, 0.42, jLen - 1.35 + sz);
    jettyGroup.add(lRail);
  }
  jettyGroup.position.set(jx0, 0, jz0);
  jettyGroup.rotation.y = jYaw;
  root.add(jettyGroup);

  // 2B. Boat ramp markers: let the REAL Z=18 concrete slipway show through (no floating beige box!), add only the twin low concrete curbs + "5" sign
  const slipGroup = new THREE.Group();
  const sx0 = 5026, sz0 = -747, sx1 = 5011, sz1 = -760;
  const sLen = Math.hypot(sx1 - sx0, sz1 - sz0);
  const sYaw = Math.atan2(sx1 - sx0, sz1 - sz0);
  for (const ex of [-2.25, 2.25]) {
    const sideCurb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, sLen * 0.65), concreteMat);
    sideCurb.position.set(ex, 0.08, sLen * 0.32);
    sideCurb.rotation.x = -0.04;
    slipGroup.add(sideCurb);
  }
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), whiteMetalMat);
  signPost.position.set(-2.5, 1.1, 2.0);
  const sign5 = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.60, 0.05), new THREE.MeshStandardMaterial({ map: makeSignTexture('5'), roughness: 0.5 }));
  sign5.position.set(-2.5, 2.05, 2.0);
  slipGroup.add(signPost, sign5);
  slipGroup.position.set(sx0, 0, sz0);
  slipGroup.rotation.y = sYaw;
  root.add(slipGroup);

  // 2C. Wooden "RÉGLEMENTATION" information kiosk with pitched shingled gable roof (5030, -751)
  const kiosk = new THREE.Group();
  const kPostGeo = new THREE.BoxGeometry(0.18, 2.55, 0.18);
  for (const sx of [-1.25, 1.25]) {
    const p = new THREE.Mesh(kPostGeo, darkWoodMat);
    p.position.set(sx, 1.27, 0);
    kiosk.add(p);
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.35, 0.12), new THREE.MeshStandardMaterial({ color: '#d6ccb8', roughness: 0.85 }));
  board.position.set(0, 1.55, 0);
  kiosk.add(board);
  const roofMat = new THREE.MeshStandardMaterial({ color: '#5c5349', roughness: 0.92 });
  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.15), roofMat);
    slope.position.set(0, 2.75, side * 0.48);
    slope.rotation.x = side * 0.44;
    kiosk.add(slope);
  }
  kiosk.rotation.y = 0.65;
  anchorAt(kiosk, 5030, -751, 0);

  // 2D. Tall white/silver mast / flagpole with equipment box on left grassy verge (5018, -736)
  const mast = new THREE.Group();
  const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 11.5, 8), whiteMetalMat);
  mPole.position.y = 5.75;
  const mBox = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.35), new THREE.MeshStandardMaterial({ color: '#d7dce2', roughness: 0.5 }));
  mBox.position.set(0.18, 3.2, 0);
  const mFoot = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.65), concreteMat);
  mFoot.position.y = 0.22;
  mast.add(mPole, mBox, mFoot);
  anchorAt(mast, 5018, -736, 0);

  // 2E. Tapered white/silver lampposts with flared conical luminaires
  const makeLamppost = () => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.10, 5.2, 8), whiteMetalMat);
    pole.position.y = 2.6;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.12, 0.42, 10), lampGlowMat);
    cone.position.y = 5.35;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.09, 10), new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.45 }));
    cap.position.y = 5.58;
    g.add(pole, cone, cap);
    return g;
  };
  for (const [lx, lz] of [[5026, -752], [5046, -758], [5056, -742], [5020, -728]]) {
    anchorAt(makeLamppost(), lx, lz, 0);
  }

  // 2F. Weathered wooden picnic table with benches on sandy beach (5037, -759)
  const picnic = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.85), weatheredWoodMat);
  top.position.y = 0.78;
  picnic.add(top);
  for (const bz of [-0.72, 0.72]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.30), weatheredWoodMat);
    bench.position.set(0, 0.45, bz);
    picnic.add(bench);
  }
  for (const lx of [-0.75, 0.75]) {
    for (const dir of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.92, 0.11), darkWoodMat);
      leg.position.set(lx, 0.40, dir * 0.25);
      leg.rotation.x = dir * 0.42;
      picnic.add(leg);
    }
  }
  picnic.rotation.y = 0.55;
  anchorAt(picnic, 5037, -759, 0);

  // 2G. Wooden footbridges: small ditch bridge (5058,-746) & ARCHED WOODEN BRIDGE over La Gourgue (pont_gourgue_beaurivage.jpg: 5022,-711)
  const makeFlatFootbridge = (w, len) => {
    const bridge = new THREE.Group();
    const bDeck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, len), plankMat);
    bDeck.position.y = 0.36;
    bridge.add(bDeck);
    for (const sx of [-w * 0.46, w * 0.46]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, len), darkWoodMat);
      rail.position.set(sx, 1.20, 0);
      bridge.add(rail);
      for (let z = -len * 0.45; z <= len * 0.46; z += 0.85) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.08), darkWoodMat);
        slat.position.set(sx, 0.78, z);
        bridge.add(slat);
      }
    }
    return bridge;
  };
  const bridgeSideMat = new THREE.MeshStandardMaterial({ map: makeBridgeSideTexture(), roughness: 0.90 });
  const makeArchedGourgueBridge = (w = 2.4, len = 15.2, archH = 1.48) => {
    const bridge = new THREE.Group();
    const segs = 18;
    const archY = z => archH * (1.0 - Math.pow(z / (len * 0.5), 2));

    // Tablier courbé continu en un seul BufferGeometry (zéro chevauchement coplanaire → zéro z-fighting !)
    const dPos = [], dUvs = [], dIdx = [];
    const hw = w * 0.5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = -len * 0.5 + t * len;
      const y = archY(z) + 0.25;
      dPos.push(-hw, y, z,  hw, y, z);
      dUvs.push(0, t * 8,  1, t * 8);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      dIdx.push(a, c, b,  b, c, d);
    }
    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dUvs, 2));
    deckGeo.setIndex(dIdx);
    deckGeo.computeVertexNormals();
    const deckMesh = new THREE.Mesh(deckGeo, plankMat);
    bridge.add(deckMesh);

    for (let i = 0; i < segs; i++) {
      const z0 = -len * 0.5 + (i / segs) * len;
      const z1 = -len * 0.5 + ((i + 1) / segs) * len;
      const zm = (z0 + z1) * 0.5;
      const y0 = archY(z0), y1 = archY(z1), ym = (y0 + y1) * 0.5;
      const segLen = Math.hypot(z1 - z0, y1 - y0);
      const pitch = -Math.atan2(y1 - y0, z1 - z0);
      for (const sx of [-w * 0.48, w * 0.48]) {
        // Joues pleines et lisses sans chevauchement (segLen exact → zéro z-fighting)
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, segLen), bridgeSideMat);
        cheek.position.set(sx, ym + 0.26, zm);
        cheek.rotation.x = pitch;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, segLen), weatheredWoodMat);
        rail.position.set(sx, ym + 1.18, zm);
        rail.rotation.x = pitch;
        const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, segLen), weatheredWoodMat);
        midRail.position.set(sx, ym + 0.90, zm);
        midRail.rotation.x = pitch;
        bridge.add(cheek, rail, midRail);
      }
      // Poteaux verticaux externes bridant les joues jusqu'à la main courante
      const extX = w * 0.51;
      for (const sx of [-extX, extX]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.32, 0.09), darkWoodMat);
        post.position.set(sx, y0 + 0.54, z0);
        bridge.add(post);
      }
    }
    // Poteaux d'extrémité & culées béton ancrées dans les berges
    for (const endS of [-1, 1]) {
      const zEnd = endS * (len * 0.5);
      for (const sx of [-w * 0.51, w * 0.51]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.32, 0.09), darkWoodMat);
        post.position.set(sx, 0.54, zEnd);
        bridge.add(post);
      }
      const abut = new THREE.Mesh(new THREE.BoxGeometry(w + 0.15, 0.72, 0.55), concreteMat);
      abut.position.set(0, -0.46, endS * (len * 0.5 + 0.18));
      bridge.add(abut);
    }
    return bridge;
  };
  const bParking = makeFlatFootbridge(2.3, 4.4);
  bParking.rotation.y = -0.35;
  anchorAt(bParking, 5058, -746, 0);

  // Source de vérité unique pour la passerelle sur La Gourgue : segment OSM cycleway [5013.3,-691.9] -> [5023.8,-702.8]
  const GOURGUE_BRIDGE = { ax: 5013.3, az: -691.9, bx: 5023.8, bz: -702.8 };
  const gbDx = GOURGUE_BRIDGE.bx - GOURGUE_BRIDGE.ax;
  const gbDz = GOURGUE_BRIDGE.bz - GOURGUE_BRIDGE.az;
  const gbMidX = (GOURGUE_BRIDGE.ax + GOURGUE_BRIDGE.bx) * 0.5;
  const gbMidZ = (GOURGUE_BRIDGE.az + GOURGUE_BRIDGE.bz) * 0.5;
  const gbLen = Math.hypot(gbDx, gbDz) + 0.2;
  const gbYaw = Math.atan2(gbDx, gbDz);

  const bCreek = makeArchedGourgueBridge(2.4, gbLen, 1.48);
  bCreek.rotation.y = gbYaw;
  anchorAt(bCreek, gbMidX, gbMidZ, 0.24);

  // Tube limnimétrique bleu sous l'arche du pont de la Gourgue + échelle blanche graduée
  const gaugeGroup = new THREE.Group();
  const gaugePipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.45 })
  );
  gaugePipe.position.y = 1.1;
  const gaugePlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 1.15, 0.03),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 })
  );
  gaugePlate.position.set(0, 1.25, 0.07);
  gaugeGroup.add(gaugePipe, gaugePlate);
  gaugeGroup.rotation.y = gbYaw;
  anchorAt(gaugeGroup, gbMidX - 0.75, gbMidZ + 0.75, -0.35);

  // 5 bornes cylindriques bois patinées le long de la pelouse d'approche gauche
  const approachBollardGeo = new THREE.CylinderGeometry(0.085, 0.09, 0.58, 8);
  approachBollardGeo.translate(0, 0.29, 0);
  for (const [bx, bz] of [[5003, -711], [5005, -713], [5007.5, -715], [5010, -717], [5012.5, -719]]) {
    anchorAt(new THREE.Mesh(approachBollardGeo, weatheredWoodMat), bx, bz, 0);
  }

  // 2H-bis. Ruisseau de la Gourgue (passe exactement sous gbMidX/gbMidZ, prolongé jusqu'au pont D652)
  const gourgueCtrl = [
    [4958, -736, 14.5], // embouchure fondue directement dans l'eau du Port de Beaurivage
    [4972, -726, 11.4],
    [4988, -715, 9.0],
    [5004, -706, 7.6],
    [gbMidX, gbMidZ, 7.0], // passe exactement sous le centre de la passerelle bois
    [5036, -689, 7.0],
    [5060, -682, 7.2],
    [5095, -674, 7.6],
    [5132, -664, 7.8],
    [5168, -650, 7.6],
    [5200, -636, 7.4],
    [5228, -622, 7.2], // passe sous le pont de la D652
  ];
  const gCurve = new THREE.CatmullRomCurve3(gourgueCtrl.map(p => new THREE.Vector3(p[0], 0, p[1])));
  const gSegs = 110;
  const gCross = 6;
  const gVerts = [], gUvs = [], gIdx = [], gMeta = [];
  const sampleWidth = t => {
    const f = t * (gourgueCtrl.length - 1);
    const i0 = Math.min(Math.floor(f), gourgueCtrl.length - 2);
    return gourgueCtrl[i0][2] + (gourgueCtrl[i0 + 1][2] - gourgueCtrl[i0][2]) * (f - i0);
  };
  for (let i = 0; i <= gSegs; i++) {
    const v = i / gSegs;
    const pt = gCurve.getPoint(v);
    const tan = gCurve.getTangent(v).normalize();
    const nx = -tan.z, nz = tan.x;
    const halfW = sampleWidth(v) * 0.5;
    for (let j = 0; j <= gCross; j++) {
      const u = j / gCross;
      const off = (u - 0.5) * 2.0 * halfW;
      const x = pt.x + nx * off;
      const z = pt.z + nz * off;
      gVerts.push(x, 0, z);
      gUvs.push(u, v);
      gMeta.push({ x, z, u, v, sd: sampleSdfAt(x, z), rawD: sampleRawDepthAt(x, z), relM: sampleReliefAt(x, z) });
    }
  }
  const gStride = gCross + 1;
  for (let i = 0; i < gSegs; i++) {
    for (let j = 0; j < gCross; j++) {
      const a = i * gStride + j, b = a + 1, c = a + gStride, d = c + 1;
      gIdx.push(a, c, b, b, c, d);
    }
  }
  const gourgueRiverGeo = new THREE.BufferGeometry();
  gourgueRiverGeo.setAttribute('position', new THREE.Float32BufferAttribute(gVerts, 3));
  gourgueRiverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUvs, 2));
  gourgueRiverGeo.setIndex(gIdx);

  const gourgueRiverU = {
    uTime: { value: 0 },
    uSun: { value: new THREE.Vector3(0.45, 0.58, 0.68).normalize() },
    uSunCol: { value: new THREE.Color('#fff4df') },
    uSkyH: { value: new THREE.Color('#c8dce8') },
    uSkyZ: { value: new THREE.Color('#5a8fb4') },
  };
  const gourgueRiverMat = new THREE.ShaderMaterial({
    uniforms: gourgueRiverU,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vW;
      uniform float uTime;
      uniform vec3 uSun, uSunCol, uSkyH, uSkyZ;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        // Downstream current flows from inland (v = 1) toward the lake cove (v = 0)
        vec2 flow1 = vec2(vUv.x * 6.5, vUv.y * 56.0 + uTime * 0.52);
        vec2 flow2 = vec2(vUv.x * 13.0 + 3.1, vUv.y * 96.0 + uTime * 0.85);
        float h0 = vnoise(flow1) * 0.6 + vnoise(flow2) * 0.4;
        float hx = vnoise(flow1 + vec2(0.08, 0.0)) * 0.6 + vnoise(flow2 + vec2(0.08, 0.0)) * 0.4;
        float hy = vnoise(flow1 + vec2(0.0, 0.08)) * 0.6 + vnoise(flow2 + vec2(0.0, 0.08)) * 0.4;
        vec3 N = normalize(vec3((h0 - hx) * 1.55, 1.0, (h0 - hy) * 1.55));

        vec3 V = normalize(cameraPosition - vW);
        float cosT = max(dot(N, V), 0.0);
        float F = 0.02 + 0.98 * pow(1.0 - cosT, 4.8);

        vec3 Rv = reflect(-V, N);
        vec3 skyc = mix(uSkyH, uSkyZ, pow(clamp(Rv.y, 0.0, 1.0), 0.55));
        vec3 H = normalize(V + uSun);
        float spec = pow(max(dot(N, H), 0.0), 160.0) * 0.92;

        // Eau de rivière bleu-vert profond à reflets ciel lumineux (lisible en vue aérienne comme sur la photo satellite)
        float inland = smoothstep(0.0, 0.20, vUv.y);
        float centerMask = smoothstep(0.0, 0.32, vUv.x) * smoothstep(1.0, 0.68, vUv.x);
        vec3 coveCol    = vec3(0.08, 0.22, 0.26);
        vec3 shallowCol = mix(coveCol, vec3(0.07, 0.17, 0.19), inland);
        vec3 deepCol    = mix(vec3(0.04, 0.14, 0.20), vec3(0.04, 0.11, 0.16), inland);
        vec3 bodyCol    = mix(shallowCol, deepCol, centerMask);
        bodyCol += vec3(0.04, 0.06, 0.07) * smoothstep(0.55, 0.92, h0);

        float reflW = clamp(F * 0.56 + 0.16, 0.0, 0.68);
        vec3 col = mix(bodyCol, skyc, reflW) + uSunCol * spec * 0.68;

        float bankAlpha = smoothstep(0.0, 0.20, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
        float endAlpha  = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        float alpha = bankAlpha * endAlpha * clamp(0.84 + F * 0.14, 0.0, 0.95);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const gourgueRiverMesh = new THREE.Mesh(gourgueRiverGeo, gourgueRiverMat);
  gourgueRiverMesh.renderOrder = 3;
  root.add(gourgueRiverMesh);

  // Pont de la D652 sur La Gourgue ([5225, -622]) : parapets béton bas parallèles à l'axe D652
  const bridgeParapetMat = new THREE.MeshStandardMaterial({ color: '#c8c4ba', roughness: 0.88 });
  for (const [bx, bz] of [[5220.5, -623.6], [5229.5, -620.4]]) {
    const par = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.95, 0.42), bridgeParapetMat);
    par.position.y = 0.48;
    const wrap = new THREE.Group();
    wrap.add(par);
    wrap.rotation.y = 1.22;
    anchorAt(wrap, bx, bz, 0.15);
  }

  // Grande haie de cyprès taillés bordant la D652 en haut de la prairie de La Gourgue (très visible sur la vue satellite)
  const d652HedgeMat = new THREE.MeshStandardMaterial({ color: '#274a22', roughness: 0.92 });
  const hAx = 5218.0, hAz = -612.0, hBx = 5192.0, hBz = -542.0;
  const hLen = Math.hypot(hBx - hAx, hBz - hAz);
  const hSeg = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, hLen), d652HedgeMat);
  hSeg.position.y = 1.35;
  const hWrap = new THREE.Group();
  hWrap.add(hSeg);
  hWrap.rotation.y = Math.atan2(hBx - hAx, hBz - hAz);
  anchorAt(hWrap, (hAx + hBx) * 0.5, (hAz + hBz) * 0.5, 0);

  // Digue entrance warning sign ("RISQUE D'AFFAISSEMENT" yellow triangle + red/white interdit from parking_beaurivage2.jpg!)
  const warnSign = new THREE.Group();
  const wPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.35, 6), whiteMetalMat);
  wPole.position.y = 1.17;
  const tri = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.62, 3), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 }));
  tri.position.set(0, 2.08, 0.04);
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.04), new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.5 }));
  plaque.position.set(0, 1.62, 0.04);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 14), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 }));
  disc.rotation.x = Math.PI / 2;
  disc.position.set(0, 1.15, 0.04);
  warnSign.add(wPole, tri, plaque, disc);
  warnSign.rotation.y = -0.5;
  anchorAt(warnSign, 5002, -736, 0);

  // Wooden park bench on east sandy glade (from beaurivage_est.jpg: 5050, -782)
  const benchG = new THREE.Group();
  const bSeat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.42), weatheredWoodMat);
  bSeat.position.set(0, 0.46, 0);
  const bBack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 0.06), weatheredWoodMat);
  bBack.position.set(0, 0.74, -0.20);
  bBack.rotation.x = -0.18;
  for (const lx of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.48, 0.40), darkWoodMat);
    leg.position.set(lx, 0.24, 0);
    benchG.add(leg);
  }
  benchG.add(bSeat, bBack);
  benchG.rotation.y = -1.2;
  anchorAt(benchG, 5050, -782, 0);

  // 2H. Short cylindrical wooden bollards around the turnaround edge
  const bollardGeo = new THREE.CylinderGeometry(0.09, 0.10, 0.68, 7);
  bollardGeo.translate(0, 0.34, 0);
  const bollardCoords = [
    [5014, -741], [5017, -742], [5020, -744], [5023, -745],
    [5027, -748], [5033, -753], [5036, -755], [5040, -757],
  ];
  for (const [bx, bz] of bollardCoords) {
    anchorAt(new THREE.Mesh(bollardGeo, darkWoodMat), bx, bz, 0);
  }

  // 2I. DIGUE DE BEAU-RIVAGE : axe exact relevé sur ortho_ports.jpg (4988,-736 -> 4928,-781), quai bois côté bassin NE (-X local),
  //     10 catways sur pieux et plateforme carrée en bois clair à l'extrémité nord-est du musoir
  const digueGroup = new THREE.Group();
  const dx0 = 4988, dz0 = -736, dx1 = 4928, dz1 = -781;
  const dLen = Math.hypot(dx1 - dx0, dz1 - dz0);
  const dYaw = Math.atan2(dx1 - dx0, dz1 - dz0);

  const catwayMat = new THREE.MeshStandardMaterial({ map: plankMat.map, color: '#d8d2c7', roughness: 0.82 });

  // Poutre de couronnement du quai sur la rive nord-est de la digue (local X = -4.2 m)
  const quayBeam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, dLen - 1.5), weatheredWoodMat);
  quayBeam.position.set(-4.2, 0.46, dLen * 0.5);
  digueGroup.add(quayBeam);

  // Plateforme carrée en platelage bois clair à l'extrémité nord-est du musoir (exactement comme sur la vue satellite)
  const tipPlanks = 12;
  for (let k = 0; k < tipPlanks; k++) {
    const pk = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.12, 0.52), catwayMat);
    pk.position.set(-7.1, 0.56, dLen - 6.4 + k * 0.56);
    digueGroup.add(pk);
  }
  // Feu d'entrée de port rouge + échelle inox sur la plateforme du musoir
  const bvBeaconMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.55, 8), whiteMetalMat);
  bvBeaconMast.position.set(-9.4, 1.90, dLen - 0.8);
  const bvBeaconTop = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 8), bvRedBeaconMat);
  bvBeaconTop.position.set(-9.4, 3.28, dLen - 0.8);
  digueGroup.add(bvBeaconMast, bvBeaconTop);

  for (const px of [-4.3, -9.9]) {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 6.8), darkWoodMat);
    stringer.position.set(px, 0.44, dLen - 3.2);
    digueGroup.add(stringer);
    for (const pz of [dLen - 6.2, dLen - 3.2, dLen - 0.2]) {
      const tp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 2.4, 7), darkWoodMat);
      tp.position.set(px, -0.65, pz);
      const alg = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.34, 7), bvAlgaeMat);
      alg.position.set(px, 0.02, pz);
      digueGroup.add(tp, alg);
    }
  }

  // 10 catways sur pieux côté bassin nord-est (-X local) + bittes d'amarrage en bois & taquets fonte
  const catwayZs = [];
  for (let i = 0; i < 10; i++) {
    const cz = 6.2 + i * 6.3;
    catwayZs.push(cz);
    const cw = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.11, 0.68), catwayMat);
    cw.position.set(-4.2 - 2.8, 0.50, cz);
    const cwTip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 0.72), darkWoodMat);
    cwTip.position.set(-4.2 - 5.62, 0.48, cz);
    const qBollard = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.46, 0.20), darkWoodMat);
    qBollard.position.set(-4.15, 0.72, cz + 1.4);
    const qRing = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 5, 10), bvIronMat);
    qRing.rotation.y = Math.PI / 2;
    qRing.position.set(-4.28, 0.80, cz + 1.4);
    digueGroup.add(cw, cwTip, qBollard, qRing);
    for (const clX of [-5.2, -9.2]) {
      const cl = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.07), bvIronMat);
      cl.position.set(clX, 0.58, cz + 0.24);
      digueGroup.add(cl);
    }
    for (const px of [-4.5, -9.5]) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 2.4, 7), darkWoodMat);
      pile.position.set(px, -0.45, cz);
      const alg = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.096, 0.32, 7), bvAlgaeMat);
      alg.position.set(px, 0.02, cz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.08, 7), bvInoxMat);
      cap.position.set(px, 0.79, cz);
      digueGroup.add(pile, alg, cap);
    }
  }

  digueGroup.position.set(dx0, 0, dz0);
  digueGroup.rotation.y = dYaw;
  root.add(digueGroup);

  // Pas de faux ruban brun 3D par-dessus l'estran : l'orthophoto Z=18 et le shader de rive portent directement le vrai sable clair
  const beachMeshes = [];
  const curbMat = new THREE.MeshStandardMaterial({ color: '#c4c0b6', roughness: 0.88 });
  const railWoodMat = new THREE.MeshStandardMaterial({ color: '#6b5642', roughness: 0.93 });

  // 3D Wooden post-and-rail log barriers (lisses bois) & concrete turnaround curbs from Street View!
  const borderNodes = [];
  const addLogFence = (pts, railH = 0.62, spacing = 2.6) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
    const len = curve.getLength();
    const nSeg = Math.max(2, Math.round(len / spacing));
    const samples = curve.getPoints(nSeg);
    const postGeo = new THREE.CylinderGeometry(0.08, 0.09, railH + 0.22, 7);
    postGeo.translate(0, (railH + 0.22) * 0.5, 0);
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      const post = new THREE.Mesh(postGeo, darkWoodMat);
      anchorAt(post, p.x, p.z, 0);
      if (i < samples.length - 1) {
        const q = samples[i + 1];
        const segLen = Math.hypot(q.x - p.x, q.z - p.z);
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, segLen + 0.08, 7), railWoodMat);
        rail.rotation.x = Math.PI / 2;
        const wrap = new THREE.Group();
        wrap.add(rail);
        wrap.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
        anchorAt(wrap, (p.x + q.x) * 0.5, (p.z + q.z) * 0.5, railH);
      }
    }
  };

  // Horizontal wooden log barriers along the turnaround / beach border & Allée du Lac (seen in Street View!)
  addLogFence([[5034, -756], [5043, -763], [5051, -768], [5055, -756]], 0.62, 2.5);
  addLogFence([[5058, -740], [5072, -734], [5088, -728], [5104, -724]], 0.64, 2.8);
  addLogFence([[5004, -733], [5012, -729], [5021, -726]], 0.58, 2.4);

  // Raised concrete curb (bordure béton) framing the asphalt turnaround & grassy edge
  const addCurbChain = (pts, w = 0.24, h = 0.18) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
    const samples = curve.getPoints(Math.max(4, Math.round(curve.getLength() / 2.2)));
    for (let i = 0; i < samples.length - 1; i++) {
      const p = samples[i], q = samples[i + 1];
      const segLen = Math.hypot(q.x - p.x, q.z - p.z);
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, segLen + 0.06), curbMat);
      block.position.y = h * 0.5;
      const wrap = new THREE.Group();
      wrap.add(block);
      wrap.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
      anchorAt(wrap, (p.x + q.x) * 0.5, (p.z + q.z) * 0.5, 0);
    }
  };
  addCurbChain([[5012, -741], [5021, -745], [5031, -752], [5041, -759], [5050, -757], [5054, -746], [5048, -737], [5035, -732], [5022, -733]], 0.26, 0.20);
  // Timber retaining border along the inner harbor beach edge between digue root & wooden jetty
  addCurbChain([[4994, -738], [5002, -740], [5010, -742], [5016, -745]], 0.34, 0.42);

  // White regulatory beach panel on twin metal posts (visible right of picnic table in Street View View 1!)
  const regSign = new THREE.Group();
  for (const sx of [-0.55, 0.55]) {
    const mp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.25, 6), whiteMetalMat);
    mp.position.set(sx, 1.12, 0);
    regSign.add(mp);
  }
  const rPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 0.95, 0.05),
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45 })
  );
  rPanel.position.set(0, 1.85, 0);
  regSign.add(rPanel);
  regSign.rotation.y = 0.65;
  anchorAt(regSign, 5043, -764, 0);

  // Authentic natural beach (keep clean of artificial parasols as seen in user's on-site photos!)
  void borderNodes;

  // =========================================================================
  // 3. HARBOR COVE REEDBEDS (natural muted autumn-tan reeds hugging the shallow banks, NO glowing yellow!)
  // =========================================================================
  const reedData = [];
  const reedPatches = [
    { cx: 4922, cz: -764, rx: 12, rz: 8, count: 55 },
    { cx: 4956, cz: -738, rx: 14, rz: 8, count: 55 },
    { cx: 4984, cz: -720, rx: 12, rz: 7, count: 40 },
    { cx: 4994, cz: -846, rx: 10, rz: 16, count: 55 },
  ];
  for (const patch of reedPatches) {
    let n = 0, tries = 0;
    while (n < patch.count && tries < patch.count * 12) {
      tries++;
      const a = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd());
      const x = patch.cx + Math.cos(a) * patch.rx * rad;
      const z = patch.cz + Math.sin(a) * patch.rz * rad;
      const sd = sampleSdfAt(x, z);
      if (sd < -2.0 || sd > 14.0) continue;
      reedData.push({
        x, z, sd,
        rawD: sampleRawDepthAt(x, z),
        relM: sampleReliefAt(x, z),
        h: 0.95 + rnd() * 0.70,
        s: 0.75 + rnd() * 0.55,
        yaw: rnd() * Math.PI * 2,
      });
      n++;
    }
  }
  const reedMat = new THREE.MeshStandardMaterial({
    map: makeReedTexture(),
    color: '#8e815c',
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.94,
  });
  const reedInst = new THREE.InstancedMesh(buildReedClumpGeo(), reedMat, Math.max(1, reedData.length));
  reedInst.count = reedData.length;
  reedInst.userData.reedbed = true;   // remplacé par le modèle « roseaux » quand les Décors 3D sont chargés (src/lakeDecor.js)
  root.add(reedInst);

  // =========================================================================
  // 4. MOORED HARBOR BOATS (instanced PBR 3D fleet: Open, Timonier, Sailboat & RIB — zero draw-call bloat!)
  // =========================================================================
  const floatingCrafts = [];
  const beaurivageBoats = [];
  const ux = (dx1 - dx0) / dLen, uz = (dz1 - dz0) / dLen;
  const nx = -uz, nz = ux; // outward NE normal into harbor water
  const boatYaw = Math.atan2(nx, nz);
  const occupiedSlips = [
    [0, 0, false], [1, 1, false], [2, 0, true], [3, 0, false], [3, 1, false],
    [4, 1, false], [5, 0, false], [6, 1, true], [7, 0, false], [8, 0, false],
  ];
  occupiedSlips.forEach(([s, sub, isSail], bIdx) => {
    const distAlong = sub === 0 ? catwayZs[s] + 2.0 : catwayZs[s + 1] - 2.0;
    const lenScale = isSail ? 0.90 : 0.78 + rnd() * 0.22;
    const widScale = isSail ? 0.90 : 0.84 + rnd() * 0.14;
    const offN = 3.85 + 2.9 * lenScale + 0.55;
    const bx = dx0 + ux * distAlong + nx * offN;
    const bz = dz0 + uz * distAlong + nz * offN;
    const bowToQuay = !isSail && (bIdx % 3 !== 1);
    beaurivageBoats.push({
      x: bx, z: bz, yaw: (bowToQuay ? boatYaw + Math.PI : boatYaw) + (rnd() - 0.5) * 0.06,
      lenScale, widScale, phase: bIdx * 0.91, hasMast: isSail,
    });
  });
  // 2 boats moored in the curved SE corner berths
  for (const [bx, bz, yaw, sail] of [[5000, -746, 2.95, true], [5006, -748, 2.82, false]]) {
    beaurivageBoats.push({ x: bx, z: bz, yaw, lenScale: 0.86, widScale: 0.88, phase: bx * 0.1, hasMast: sail });
  }
  const boatFleet = createDetailedBoatFleet(root, beaurivageBoats);

  // Channel & swimming zone buoys floating in the bay (green + red + yellow from vue_plage_beaurivage (2).jpg!)
  const makeBuoy = (bx, bz, col, phase) => {
    const buoy = new THREE.Group();
    const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.48, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }));
    bBase.position.y = 0.22;
    const bTop = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.40 }));
    bTop.position.y = 0.72;
    buoy.add(bBase, bTop);
    buoy.position.set(bx, 0, bz);
    root.add(buoy);
    floatingCrafts.push({ mesh: buoy, x: bx, z: bz, phase });
  };
  makeBuoy(4998, -786, '#15803d', 2.4); // green channel buoy
  makeBuoy(4968, -818, '#dc2626', 1.1); // red channel buoy
  makeBuoy(4982, -804, '#eab308', 3.7); // yellow swimming zone buoy

  // =========================================================================
  // 5. DYNAMIC HEIGHT SYNC + GENTLE WATER BOBBING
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

  let curDryBv = false;
  const updateLayout = (isDry = false) => {
    syncTreePair(pineGroupA, 1.28, 1.0);
    syncTreePair(pineGroupB, 1.20, 0.95);
    syncTreePair(oakGroup, 1.26, 1.12);
    syncTreePair(shrubGroup, 1.05, 0.85);

    const wy = getWaterY();
    jettyGroup.position.y = wy;
    digueGroup.position.y = isDry ? 0 : wy;
    slipGroup.position.y = evalTerrainY(sampleSdfAt(sx0, sz0), sampleRawDepthAt(sx0, sz0), sampleReliefAt(sx0, sz0));

    for (const bm of beachMeshes) {
      const pAttr = bm.geo.attributes.position;
      for (let i = 0; i < bm.gridMeta.length; i++) {
        const g = bm.gridMeta[i];
        const baseY = evalTerrainY(g.sd, g.rawD, g.relM);
        // Sit cleanly ABOVE both terrain and waterline so the bright Caton-style sand is 100% visible!
        const surfY = isDry ? (baseY + 0.18 + Math.sin(g.t * Math.PI) * 0.25) : Math.max(baseY + 0.20, wy + g.waterRelH);
        pAttr.setY(i, surfY);
      }
      pAttr.needsUpdate = true;
      bm.geo.computeVertexNormals();
      bm.geo.computeBoundingSphere();
    }

    // Sync La Gourgue river water ribbon right onto the exact rendered groundMesh surface (including edgeCells < 26 ramp!)
    gourgueRiverMesh.visible = !isDry;
    const gAttr = gourgueRiverGeo.attributes.position;
    for (let i = 0; i < gMeta.length; i++) {
      const gm = gMeta[i];
      const baseY = sampleGroundYAt ? sampleGroundYAt(gm.x, gm.z) : evalTerrainY(gm.sd, gm.rawD, gm.relM);
      // Smoothly rises inland with the actual groundMesh while staying flush with the lake at the mouth (v = 0)
      const mouthBlend = Math.min(1.0, gm.v / 0.10);
      const y = wy * (1.0 - mouthBlend) + Math.max(baseY + 0.36, wy + 0.08) * mouthBlend;
      gAttr.setY(i, y);
    }
    gAttr.needsUpdate = true;
    gourgueRiverGeo.computeVertexNormals();
    gourgueRiverGeo.computeBoundingSphere();

    for (const item of anchoredProps) {
      const gy = sampleGroundYAt ? sampleGroundYAt(item.obj.position.x, item.obj.position.z) : evalTerrainY(item.sd, item.rawD, item.relM);
      item.obj.position.y = gy + item.yOff;
    }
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

    curDryBv = isDry;
    boatFleet.update(0, wy, isDry);
    for (const c of floatingCrafts) {
      const d = sampleDepthAt(c.x, c.z);
      c.mesh.visible = !isDry && d > 0.12;
      c.mesh.position.y = wy;
    }
    merger.run();   // objets fixes fusionnés par matériau (les embarcations qui tanguent restent à part)
    root.traverse(o => {
      if (o.isMesh && o !== reedInst && o !== gourgueRiverMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  };

  const update = (elapsed, camPos = null) => {
    const wy = getWaterY();
    gourgueRiverU.uTime.value = elapsed;
    boatFleet.update(elapsed, wy, curDryBv, camPos);
    for (const c of floatingCrafts) {
      if (!c.mesh.visible) continue;
      c.mesh.position.y = wy + Math.sin(elapsed * 1.5 + c.phase) * 0.06;
      c.mesh.rotation.z = Math.sin(elapsed * 1.2 + c.phase) * 0.03;
      c.mesh.rotation.x = Math.cos(elapsed * 1.4 + c.phase) * 0.02;
    }
  };

  const setVisible = v => { root.visible = v; };

  applyDeckPlanks(root, [plankMat, catwayMat, jettyDeckMat]);       // lames de bois à l'échelle (src/deckTexture.js)
  const merger = createStaticMerger(root, { exclude: floatingCrafts.map(c => c.mesh) });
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
