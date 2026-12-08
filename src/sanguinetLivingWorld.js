// Vie urbaine 3D de Sanguinet — Piétons articulés 2 segments (genoux/coudes), groupes de vie, joggeurs & cyclistes Vélodyssée
// 100 % InstancedMesh (0 allocation par frame, 60 FPS), hauteur calibrée sur les trottoirs 3D et évitement des façades.
// Réactif dans jeu.html (évitement voiture, salut au klaxon, éclairage vélo de nuit) et immersif en balade piéton sur visite.html.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadRealCarFleet, pickCarArchetypeIndex, REAL_CAR_PALETTE } from './carFleetAssets.js';
import { mountStreetProps3D } from './streetProps3d.js';

const SKIN_PALETTE = [0xf4d2b8, 0xeac09e, 0xdba67e, 0xc48b64, 0x946142];
const SHIRT_PALETTE = [
  0xf3efe6, // Lin écru
  0x1e3a5f, // Bleu marin
  0x4a7c9b, // Chambray côtier
  0xb8563c, // Terracotta doux
  0x5c7a62, // Vert sauge
  0xd4a359, // Ocre sable
  0xc9645b, // Corail doux
  0x556347, // Olive
  0x742d37, // Bordeaux
  0x3b4958, // Ardoise
  0xe8ecf0, // Blanc cassé
  0x25606e, // Bleu pétrole
];
const PANTS_PALETTE = [0x28415c, 0xc9ba9e, 0x2b323b, 0x1b2838, 0x5b5d49, 0xdcd3c2, 0x6e503b];
const HAIR_PALETTE = [0x231b16, 0x4b3425, 0x7c5432, 0xc59f5c, 0x8e99a6, 0x9c3d22, 0x1b222c];
const HAT_PALETTE = [0xe2cfa6, 0xf0ece1, 0x22354d, 0xa8523b, 0x5f6b52];
const BIKE_PALETTE = [0x2b4c6f, 0x9f332c, 0x3b6e52, 0x475569, 0xb87638, 0xd8dee6, 0x1e293b, 0x2e6f73];
const HELMET_PALETTE = [0xf1f5f9, 0x334155, 0x38bdf8, 0xd97706, 0x10b981, 0x1e293b, 0xc2410c];
const CAR_PALETTE = [
  0xf1f5f9, 0x94a3b8, 0x475569, 0x1e3a5f, 0x4d5e4c, 0x7f1d1d, 0xc6b79f, 0x273444,
];
const SHOE_PALETTE = [0xf4f4f0, 0x262e3a, 0x6e4f3a, 0x2d4866, 0xc9bfa8, 0x455246];
const PACK_PALETTE = [0x1b2430, 0x2c4e6b, 0x8b6239, 0x3f5e4d, 0x6b2f35, 0x475569];
const BAG_PALETTE = [0xd6be92, 0xc4a272, 0x3b5973, 0x9e513e, 0x586b54];

// Coordonnées locales de Place de la Mairie / Musée du Lac / Beaurivage / Caton (dégagées du spawn Musée 4960.8,-233.2)
const STATIC_PLAZA_NPCS = [
  // 1. Musée du Lac (visiteurs devant totem, stèle pirogue & allée pavée)
  { x: 4966.2, z: -222.8, yaw: 0.45, pose: 'admire', yOff: 0.14 },
  { x: 4968.6, z: -221.9, yaw: -0.65, pose: 'talk', yOff: 0.14 },
  { x: 4976.1, z: -224.2, yaw: 0.25, pose: 'admire', yOff: 0.14 },
  { x: 4971.6, z: -228.4, yaw: 2.35, pose: 'listen', yOff: 0.14 },

  // 2. Café du Lac & Glacier (terrasses & discussion)
  { x: 4956.8, z: -299.5, yaw: -2.2, pose: 'talk', yOff: 0.09 },
  { x: 4958.4, z: -301.1, yaw: 0.95, pose: 'listen', yOff: 0.09 },
  { x: 4961.4, z: -303.0, yaw: -1.8, pose: 'talk', yOff: 0.09 },
  { x: 4975.8, z: -282.2, yaw: 2.15, pose: 'shop', yOff: 0.15 },
  { x: 4977.4, z: -283.1, yaw: -0.98, pose: 'listen', yOff: 0.15 },
  { x: 4964.2, z: -300.6, yaw: 2.65, pose: 'admire', yOff: 0.09 },

  // 3. Place de la Mairie & Marché des Producteurs
  { x: 4923.4, z: -326.0, yaw: 0.42, pose: 'talk', yOff: 0.15 },
  { x: 4922.0, z: -324.4, yaw: -2.65, pose: 'listen', yOff: 0.15 },
  { x: 4919.5, z: -280.2, yaw: -2.4, pose: 'shop', yOff: 0.14 },
  { x: 4924.8, z: -277.6, yaw: 0.65, pose: 'talk', yOff: 0.14 },
  { x: 4926.1, z: -276.6, yaw: -2.45, pose: 'listen', yOff: 0.14 },
  { x: 4929.4, z: -274.8, yaw: -1.1, pose: 'shop', yOff: 0.14 },
  { x: 4922.2, z: -273.6, yaw: 0.4, pose: 'admire', yOff: 0.14 },
  { x: 4927.5, z: -270.6, yaw: 2.1, pose: 'talk', yOff: 0.14 },

  // 4. Pharmacie, Crédit Agricole & Boulangerie
  { x: 4942.5, z: -332.8, yaw: -1.0, pose: 'shop', yOff: 0.28 },
  { x: 4939.8, z: -336.1, yaw: 0.4, pose: 'talk', yOff: 0.28 },
  { x: 4951.2, z: -387.5, yaw: -1.0, pose: 'shop', yOff: 0.26 },
  { x: 4952.6, z: -386.6, yaw: 2.1, pose: 'listen', yOff: 0.26 },

  // 5. Avenue des Grands Lacs & Le Sherlock
  { x: 4858.0, z: -206.5, yaw: -2.4, pose: 'talk', yOff: 0.34 },
  { x: 4856.9, z: -205.4, yaw: 0.75, pose: 'listen', yOff: 0.34 },
  { x: 4842.0, z: -186.0, yaw: -0.9, pose: 'shop', yOff: 0.34 },
  { x: 4812.5, z: -129.0, yaw: 0.85, pose: 'talk', yOff: 0.28 },
  { x: 4813.8, z: -127.8, yaw: -2.25, pose: 'listen', yOff: 0.28 },

  // 6. Parvis de l'Église Saint-Sauveur
  { x: 5111.5, z: -472.5, yaw: 0.42, pose: 'admire', yOff: 0.16 },
  { x: 5109.2, z: -474.2, yaw: 0.72, pose: 'talk', yOff: 0.16 },
  { x: 5110.5, z: -472.9, yaw: -2.35, pose: 'listen', yOff: 0.16 },
  { x: 5118.2, z: -468.5, yaw: -1.45, pose: 'admire', yOff: 0.16 },

  // 7. Port de Beaurivage
  { x: 4969.0, z: -764.0, yaw: -2.55, pose: 'admire', yOff: 0.14 },
  { x: 4970.4, z: -765.0, yaw: 0.65, pose: 'listen', yOff: 0.14 },
  { x: 4982.5, z: -758.0, yaw: -2.2, pose: 'talk', yOff: 0.14 },
  { x: 4984.0, z: -757.0, yaw: 0.9, pose: 'listen', yOff: 0.14 },

  // 8. Plage de Caton (promenade côté lac)
  { x: 4855.5, z: -1416.0, yaw: -2.15, pose: 'admire', yOff: 0.08 },
  { x: 4857.0, z: -1414.8, yaw: 1.05, pose: 'talk', yOff: 0.08 },
  { x: 4869.0, z: -1424.5, yaw: -1.9, pose: 'admire', yOff: 0.08 },
];

const TOWN_BOUNDS = { x0: 2780, x1: 5380, z0: -1820, z1: 220 };
const CORE_BOUNDS = { x0: 4460, x1: 5210, z0: -620, z1: 20 };

// Dimensions articulaires (total taille 1,72 m à scale = 1, plante de chaussure à y = 0)
const ANKLE_H = 0.08;
const CALF_LEN = 0.38;
const THIGH_LEN = 0.39;
const HIP_Y = ANKLE_H + CALF_LEN + THIGH_LEN; // 0.85
const TORSO_Y = 1.05;
const SHOULDER_Y = 1.34;
const NECK_Y = 1.49;
const UPPER_ARM_LEN = 0.26;
const FORE_ARM_LEN = 0.25;

function inBounds(x, z, b) {
  return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
}

function makeRng(seed = 40460) {
  let s = seed | 0;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function computePathMetrics(pts) {
  const cum = new Float32Array(pts.length);
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dz = pts[i][1] - pts[i - 1][1];
    total += Math.hypot(dx, dz);
    cum[i] = total;
  }
  return { pts, cum, total };
}

function samplePolyline(metric, dist, out) {
  const { pts, cum, total } = metric;
  const d = Math.max(0, Math.min(total, dist));
  let lo = 0;
  let hi = pts.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const segLen = Math.max(1e-4, cum[lo + 1] - cum[lo]);
  const t = (d - cum[lo]) / segLen;
  const x0 = pts[lo][0];
  const z0 = pts[lo][1];
  const x1 = pts[lo + 1][0];
  const z1 = pts[lo + 1][1];
  out.x = x0 + (x1 - x0) * t;
  out.z = z0 + (z1 - z0) * t;
  out.fx = (x1 - x0) / segLen;
  out.fz = (z1 - z0) / segLen;
}

// Prépare et homogénéise toutes les géométries avant mergeGeometries (évite tout mismatch uv/color/index)
function prepMergePart(geo, vertexHex = null) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (vertexHex !== null) {
    const c = new THREE.Color(vertexHex);
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  } else if (g.attributes.color) {
    g.deleteAttribute('color');
  }
  geo.dispose();
  return g;
}

function safeMerge(parts) {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

function makeShadowTex() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(5, 10, 18, 0.74)');
  g.addColorStop(0.6, 'rgba(5, 10, 18, 0.34)');
  g.addColorStop(1, 'rgba(5, 10, 18, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Texture visage neutre (fond blanc teinté par instanceColor de la peau, visage centré sur u = 0.5 -> +Z)
function makeFaceTexture() {
  const W = 256, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Subtil ombrage cou & dessous de menton (v bas = y bas, canvas y haut = 1-v)
  const neckShade = ctx.createLinearGradient(0, H * 0.68, 0, H);
  neckShade.addColorStop(0, 'rgba(0,0,0,0)');
  neckShade.addColorStop(1, 'rgba(42,20,12,0.18)');
  ctx.fillStyle = neckShade;
  ctx.fillRect(0, H * 0.68, W, H * 0.32);

  // Légère ombre rosée sous les pommettes autour de u = 0.5
  for (const dx of [-22, 22]) {
    const cg = ctx.createRadialGradient(128 + dx, 122, 2, 128 + dx, 122, 18);
    cg.addColorStop(0, 'rgba(185, 88, 72, 0.12)');
    cg.addColorStop(1, 'rgba(185, 88, 72, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(104 + dx - 18, 102, 40, 40);
  }

  // Yeux + sourcils doux centrés autour de x = 128 (u = 0.5 -> +Z, ey = 100 aligné avec y = 0.042)
  for (const side of [-1, 1]) {
    const ex = 128 + side * 14;
    const ey = 100;
    // Sourcil
    ctx.strokeStyle = 'rgba(48, 32, 24, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 7, ey - 10);
    ctx.quadraticCurveTo(ex, ey - 13, ex + 7, ey - 9);
    ctx.stroke();

    // Blanc de l'œil + iris sombre + reflet
    ctx.fillStyle = 'rgba(246, 244, 240, 0.92)';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 6.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1c1816';
    ctx.beginPath();
    ctx.arc(ex, ey, 3.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 1.0, ey - 1.0, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ombre douce de l'arête du nez
  ctx.fillStyle = 'rgba(72, 36, 22, 0.14)';
  ctx.beginPath();
  ctx.ellipse(128, 118, 3.2, 10.0, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bouche naturelle
  ctx.strokeStyle = 'rgba(142, 68, 60, 0.72)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(119, 146);
  ctx.quadraticCurveTo(128, 150.5, 137, 146);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// Micro-grain de trame textile pour un rendu mat naturel
function makeClothBumpTexture() {
  const N = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, N, N);
  let s = 1337;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let y = 0; y < N; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y, N, 1);
  }
  for (let x = 0; x < N; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, 0, 1, N);
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(rnd() * N, rnd() * N, 2, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

// Construction des géométries anatomiques des piétons
function buildHumanGeometries() {
  // 1. Tête + cou + nez + oreilles avec UV cylindrique exactement centrée sur u = 0.5 (+Z)
  const headProfile = [
    new THREE.Vector2(0.00, -0.105),
    new THREE.Vector2(0.056, -0.095),
    new THREE.Vector2(0.052, -0.042),
    new THREE.Vector2(0.072, -0.020),
    new THREE.Vector2(0.096, 0.015),
    new THREE.Vector2(0.104, 0.058),
    new THREE.Vector2(0.092, 0.104),
    new THREE.Vector2(0.052, 0.128),
    new THREE.Vector2(0.00, 0.134),
  ];
  const skull = new THREE.LatheGeometry(headProfile, 16);
  skull.scale(0.92, 1.0, 1.02);
  const nose = new THREE.SphereGeometry(0.022, 8, 6);
  nose.scale(0.85, 1.25, 1.15);
  nose.translate(0, 0.022, 0.102);
  const earL = new THREE.SphereGeometry(0.022, 6, 6);
  earL.scale(0.45, 1.25, 0.85);
  earL.translate(0.094, 0.032, -0.005);
  const earR = new THREE.SphereGeometry(0.022, 6, 6);
  earR.scale(0.45, 1.25, 0.85);
  earR.translate(-0.094, 0.032, -0.005);
  const pedHeadGeo = safeMerge([
    prepMergePart(skull),
    prepMergePart(nose),
    prepMergePart(earL),
    prepMergePart(earR),
  ]);
  const hp = pedHeadGeo.attributes.position;
  const huv = new Float32Array(hp.count * 2);
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    huv[i * 2] = 0.5 + Math.atan2(x, z) / (Math.PI * 2);
    huv[i * 2 + 1] = THREE.MathUtils.clamp((y + 0.105) / 0.24, 0, 1);
  }
  pedHeadGeo.setAttribute('uv', new THREE.BufferAttribute(huv, 2));

  // 2. Chevelure sculptée (calotte + nuque arrière + volume latéral)
  const hairTop = new THREE.SphereGeometry(0.109, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.58);
  hairTop.scale(0.94, 1.0, 1.04);
  hairTop.translate(0, 0.040, -0.012);
  hairTop.rotateX(-0.18);
  const hairBack = new THREE.CapsuleGeometry(0.072, 0.085, 4, 10);
  hairBack.scale(1.18, 1.0, 0.68);
  hairBack.translate(0, 0.018, -0.062);
  const pedHairGeo = safeMerge([prepMergePart(hairTop), prepMergePart(hairBack)]);

  // 3. Chapeau d'été / Panama (couronne + ruban + bord)
  const hatBrim = new THREE.CylinderGeometry(0.195, 0.205, 0.016, 16);
  hatBrim.translate(0, 0.098, 0.005);
  const hatCrown = new THREE.CylinderGeometry(0.092, 0.112, 0.090, 14);
  hatCrown.translate(0, 0.140, 0.002);
  const pedHatGeo = safeMerge([prepMergePart(hatBrim), prepMergePart(hatCrown)]);

  // 4. Lunettes de soleil profilées (verre G + verre D + pont)
  const shL = new THREE.BoxGeometry(0.056, 0.032, 0.020); shL.translate(0.038, 0.042, 0.098);
  const shR = new THREE.BoxGeometry(0.056, 0.032, 0.020); shR.translate(-0.038, 0.042, 0.098);
  const shBridge = new THREE.BoxGeometry(0.028, 0.010, 0.018); shBridge.translate(0, 0.048, 0.102);
  const pedShadesGeo = safeMerge([prepMergePart(shL), prepMergePart(shR), prepMergePart(shBridge)]);

  // 5. Torse sculpté + col polo discret
  const torsoProfile = [
    new THREE.Vector2(0.00, -0.175),
    new THREE.Vector2(0.138, -0.165),
    new THREE.Vector2(0.132, -0.04),
    new THREE.Vector2(0.166, 0.11),
    new THREE.Vector2(0.184, 0.25),
    new THREE.Vector2(0.145, 0.315),
    new THREE.Vector2(0.072, 0.335),
    new THREE.Vector2(0.00, 0.335),
  ];
  const torsoShell = new THREE.LatheGeometry(torsoProfile, 14);
  torsoShell.scale(1.16, 1.0, 0.72);
  const collar = new THREE.TorusGeometry(0.072, 0.018, 6, 12);
  collar.rotateX(Math.PI / 2);
  collar.scale(1.1, 0.9, 1.0);
  collar.translate(0, 0.325, 0.008);
  const pedTorsoGeo = safeMerge([prepMergePart(torsoShell), prepMergePart(collar)]);

  // 6. Bassin / taille ajustée
  const pedHipsGeo = new THREE.CylinderGeometry(0.156, 0.152, 0.16, 12);
  pedHipsGeo.scale(1.14, 1.0, 0.74);

  // 7. Cuisse fuselée (pivot hanche (0,0,0), extrémité genou y = -THIGH_LEN)
  const thShaft = new THREE.CylinderGeometry(0.074, 0.056, THIGH_LEN, 10);
  thShaft.translate(0, -THIGH_LEN * 0.5, 0);
  const thHipBall = new THREE.SphereGeometry(0.072, 8, 6);
  const thKneeBall = new THREE.SphereGeometry(0.056, 8, 6);
  thKneeBall.translate(0, -THIGH_LEN, 0);
  const pedThighGeo = safeMerge([prepMergePart(thShaft), prepMergePart(thHipBall), prepMergePart(thKneeBall)]);

  // 8. Mollet fuselé (pivot genou (0,0,0), extrémité cheville y = -CALF_LEN)
  const cfShaft = new THREE.CylinderGeometry(0.056, 0.039, CALF_LEN, 10);
  cfShaft.translate(0, -CALF_LEN * 0.5, 0);
  const cfAnkleBall = new THREE.SphereGeometry(0.039, 8, 6);
  cfAnkleBall.translate(0, -CALF_LEN, 0);
  const pedCalfGeo = safeMerge([prepMergePart(cfShaft), prepMergePart(cfAnkleBall)]);

  // 9. Chaussure / Basket avec semelle blanche contrastée (pivot cheville (0,0,0), plante à y = -ANKLE_H)
  const shoeSole = new THREE.BoxGeometry(0.096, 0.028, 0.225);
  shoeSole.translate(0, -ANKLE_H + 0.014, 0.052);
  const shoeUpper = new THREE.CapsuleGeometry(0.044, 0.125, 4, 8);
  shoeUpper.rotateX(Math.PI / 2);
  shoeUpper.scale(1.02, 0.72, 1.0);
  shoeUpper.translate(0, -ANKLE_H + 0.048, 0.050);
  const shoeTongue = new THREE.CylinderGeometry(0.042, 0.044, 0.052, 8);
  shoeTongue.translate(0, -ANKLE_H + 0.068, 0.0);
  const pedShoeGeo = safeMerge([
    prepMergePart(shoeSole, 0xf2f4f7),
    prepMergePart(shoeUpper, 0xffffff),
    prepMergePart(shoeTongue, 0xffffff),
  ]);

  // 10. Bras supérieur (pivot épaule (0,0,0), extrémité coude y = -UPPER_ARM_LEN)
  const uaShaft = new THREE.CylinderGeometry(0.049, 0.040, UPPER_ARM_LEN, 8);
  uaShaft.translate(0, -UPPER_ARM_LEN * 0.5, 0);
  const uaShoulder = new THREE.SphereGeometry(0.049, 8, 6);
  const uaElbow = new THREE.SphereGeometry(0.040, 8, 6);
  uaElbow.translate(0, -UPPER_ARM_LEN, 0);
  const pedUpperArmGeo = safeMerge([prepMergePart(uaShaft), prepMergePart(uaShoulder), prepMergePart(uaElbow)]);

  // 11. Avant-bras + main arrondie (pivot coude (0,0,0), main y = -FORE_ARM_LEN)
  const faShaft = new THREE.CylinderGeometry(0.040, 0.031, FORE_ARM_LEN * 0.88, 8);
  faShaft.translate(0, -FORE_ARM_LEN * 0.44, 0);
  const faHand = new THREE.SphereGeometry(0.036, 7, 6);
  faHand.scale(0.82, 1.25, 1.05);
  faHand.translate(0, -FORE_ARM_LEN * 0.94, 0.008);
  const pedForeArmGeo = safeMerge([prepMergePart(faShaft), prepMergePart(faHand)]);

  // 12. Sac à dos ergonomique + bretelles
  const packBody = new THREE.CapsuleGeometry(0.115, 0.18, 5, 8);
  packBody.scale(1.15, 1.0, 0.65);
  const packPocket = new THREE.BoxGeometry(0.19, 0.14, 0.06);
  packPocket.translate(0, -0.06, -0.075);
  const pedPackGeo = safeMerge([prepMergePart(packBody), prepMergePart(packPocket)]);

  // 13. Sac cabas / panier du marché (pivot poignée en haut à (0, 0, 0))
  const bagBody = new THREE.CylinderGeometry(0.135, 0.105, 0.25, 8);
  bagBody.scale(0.55, 1.0, 1.15);
  bagBody.translate(0, -0.19, 0);
  const bagHandle = new THREE.TorusGeometry(0.065, 0.012, 5, 10, Math.PI);
  bagHandle.rotateY(Math.PI / 2);
  bagHandle.translate(0, -0.065, 0);
  const pedBagGeo = safeMerge([prepMergePart(bagBody), prepMergePart(bagHandle)]);

  const pedShGeo = new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2);

  return {
    pedHeadGeo, pedHairGeo, pedHatGeo, pedShadesGeo,
    pedTorsoGeo, pedHipsGeo, pedThighGeo, pedCalfGeo, pedShoeGeo,
    pedUpperArmGeo, pedForeArmGeo, pedPackGeo, pedBagGeo, pedShGeo,
  };
}

// Géométrie tubulaire de cadre de vélo diamant + selle noire + pédalier (vertexColors pour garder la selle sombre)
function buildBikeFrameGeo() {
  const tube = (a, b, r, col = 0xffffff) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const d = vb.clone().sub(va);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 7);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    g.applyQuaternion(q);
    g.translate((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
    return prepMergePart(g, col);
  };
  const parts = [
    tube([0, 0.31, -0.06], [0, 0.83, -0.18], 0.021),        // Tube de selle
    tube([0, 0.83, -0.18], [0, 0.84, 0.34], 0.020),         // Tube supérieur
    tube([0, 0.31, -0.06], [0, 0.78, 0.35], 0.024),         // Tube diagonal
    tube([0, 0.88, 0.33], [0, 0.68, 0.37], 0.024),          // Douille de direction
    tube([0, 0.88, 0.33], [0, 1.00, 0.37], 0.018),          // Potence
    // Bases & haubans arrière
    tube([0.048, 0.33, -0.54], [0.02, 0.31, -0.06], 0.013),
    tube([-0.048, 0.33, -0.54], [-0.02, 0.31, -0.06], 0.013),
    tube([0.048, 0.33, -0.54], [0.016, 0.81, -0.18], 0.012),
    tube([-0.048, 0.33, -0.54], [-0.016, 0.81, -0.18], 0.012),
    // Fourche avant
    tube([0.045, 0.33, 0.54], [0.024, 0.70, 0.37], 0.014),
    tube([-0.045, 0.33, 0.54], [-0.024, 0.70, 0.37], 0.014),
    // Tige & selle noire
    tube([0, 0.83, -0.18], [0, 0.94, -0.21], 0.014, 0x262d36),
  ];
  const saddle = new THREE.CapsuleGeometry(0.055, 0.14, 4, 8);
  saddle.rotateX(Math.PI / 2);
  saddle.scale(1.15, 0.45, 1.0);
  saddle.translate(0, 0.955, -0.21);
  parts.push(prepMergePart(saddle, 0x1a1e24));
  const crank = new THREE.CylinderGeometry(0.095, 0.095, 0.04, 12);
  crank.rotateZ(Math.PI / 2);
  crank.translate(0, 0.31, -0.06);
  parts.push(prepMergePart(crank, 0x9aa3ad));
  return safeMerge(parts);
}

// Roue de vélo avec pneu noir, jante aluminium et 6 rayons métalliques
function buildBikeWheelGeo() {
  const parts = [];
  const tire = new THREE.TorusGeometry(0.305, 0.028, 7, 20);
  tire.rotateY(Math.PI / 2);
  parts.push(prepMergePart(tire, 0x1a1d22));
  const rim = new THREE.TorusGeometry(0.282, 0.012, 6, 20);
  rim.rotateY(Math.PI / 2);
  parts.push(prepMergePart(rim, 0xcbd5e1));
  const hub = new THREE.CylinderGeometry(0.024, 0.024, 0.08, 8);
  hub.rotateZ(Math.PI / 2);
  parts.push(prepMergePart(hub, 0x94a3b8));
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.CylinderGeometry(0.005, 0.005, 0.56, 4);
    sp.rotateX((i * Math.PI) / 6);
    parts.push(prepMergePart(sp, 0xd8dee6));
  }
  return safeMerge(parts);
}

// Résout la cinématique inverse 2 segments (hanche -> genou -> pédale) dans le plan YZ local
function solveLeg2BoneIK(hipY, hipZ, pedY, pedZ, l1, l2, out) {
  const dy = pedY - hipY;
  const dz = pedZ - hipZ;
  const maxD = (l1 + l2) * 0.985;
  const minD = Math.abs(l1 - l2) + 0.02;
  const d = THREE.MathUtils.clamp(Math.hypot(dy, dz), minD, maxD);
  // Angle base depuis (0,-1) vers (dy, dz) : r = asin(dz/d) avec signe (-theta -> +Z)
  const basePitch = -Math.atan2(dz, -dy);
  const cosA = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -0.999, 0.999);
  const alpha = Math.acos(cosA);
  // Solution genou vers l'avant (+Z -> angle plus négatif pour la cuisse)
  const thighPitch = basePitch - alpha;
  const kneeY = hipY - Math.cos(thighPitch) * l1;
  const kneeZ = hipZ - Math.sin(thighPitch) * l1;
  const calfPitch = -Math.atan2(pedZ - kneeZ, -(pedY - kneeY));
  out.thighPitch = thighPitch;
  out.kneeY = kneeY;
  out.kneeZ = kneeZ;
  out.calfPitch = calfPitch;
}

export function createSanguinetLivingWorld(scene, {
  roadsData = {},
  buildingsData = null,
  sampleGroundYAt,
  pedCount = 64,
  cyclistCount = 24,
  carCount = 14,
  enableCastShadow = false,
} = {}) {
  const root = new THREE.Group();
  root.name = 'SanguinetLivingWorld';
  scene.add(root);

  const streetProps3d = mountStreetProps3D(root, sampleGroundYAt);

  const rnd = makeRng(4046026);
  const disposables = [];
  const track = r => { if (r) disposables.push(r); return r; };

  // Index spatial des bâtiments & zones bâties (correspond exactement à townSidewalks.js)
  const BLDG_CELL = 16;
  const INHAB_CELL = 48;
  const bldgGrid = new Map();
  const inhabitedGrid = new Set();
  if (Array.isArray(buildingsData)) {
    for (let i = 0; i < buildingsData.length; i++) {
      const b = buildingsData[i];
      const cx = b[0] / 10, cz = b[1] / 10;
      if (cx < TOWN_BOUNDS.x0 - 40 || cx > TOWN_BOUNDS.x1 + 40 || cz < TOWN_BOUNDS.z0 - 40 || cz > TOWN_BOUNDS.z1 + 40) continue;
      const icx = Math.floor(cx / INHAB_CELL), icz = Math.floor(cz / INHAB_CELL);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          inhabitedGrid.add(((icx + dx) << 16) ^ ((icz + dz) & 0xffff));
        }
      }
      const pts = b[3];
      if (!pts || pts.length < 6) continue;
      const n = pts.length >> 1;
      const ring = [];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let k = 0; k < n; k++) {
        const px = cx + pts[k * 2] / 10;
        const pz = cz + pts[k * 2 + 1] / 10;
        ring.push([px, pz]);
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
      }
      const rec = { minX: minX - 0.5, maxX: maxX + 0.5, minZ: minZ - 0.5, maxZ: maxZ + 0.5, ring };
      const gx0 = Math.floor(rec.minX / BLDG_CELL), gx1 = Math.floor(rec.maxX / BLDG_CELL);
      const gz0 = Math.floor(rec.minZ / BLDG_CELL), gz1 = Math.floor(rec.maxZ / BLDG_CELL);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = (gx << 16) ^ (gz & 0xffff);
          let arr = bldgGrid.get(key);
          if (!arr) { arr = []; bldgGrid.set(key, arr); }
          arr.push(rec);
        }
      }
    }
  }

  const isNearBuildings = (x, z) => {
    if (!inhabitedGrid.size) return false;
    return inhabitedGrid.has((Math.floor(x / INHAB_CELL) << 16) ^ (Math.floor(z / INHAB_CELL) & 0xffff));
  };

  const hitsBuilding = (x, z) => {
    if (!bldgGrid.size) return false;
    const arr = bldgGrid.get((Math.floor(x / BLDG_CELL) << 16) ^ (Math.floor(z / BLDG_CELL) & 0xffff));
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && pointInPoly(x, z, b.ring)) return true;
    }
    return false;
  };

  const sampleWalkY = (x, z, kind) => {
    const gy = sampleGroundYAt(x, z);
    if (kind === 'main') return gy + (isNearBuildings(x, z) ? 0.35 : 0.19);
    if (kind === 'local') return gy + (isNearBuildings(x, z) ? 0.31 : 0.17);
    return gy + 0.16;
  };

  // 1. Collecte des trottoirs/chemins réels pour les piétons (cœur de bourg prioritaire)
  const pedPaths = [];
  const pushPaths = (list, sideOffset, bounds, minLen, weight, kind) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const pts = list[i];
      if (!pts || pts.length < 2) continue;
      const mid = pts[pts.length >> 1];
      if (!inBounds(mid[0], mid[1], bounds)) continue;
      const m = computePathMetrics(pts);
      if (m.total >= minLen) pedPaths.push({ metric: m, sideOffset, weight, kind });
    }
  };
  pushPaths(roadsData.main, 4.35, CORE_BOUNDS, 32, 3.0, 'main');
  pushPaths(roadsData.foot, 0.0, CORE_BOUNDS, 22, 2.4, 'foot');
  pushPaths(roadsData.local, 3.35, CORE_BOUNDS, 36, 1.8, 'local');
  pushPaths(roadsData.foot, 0.0, TOWN_BOUNDS, 45, 0.95, 'foot');
  pedPaths.sort((a, b) => (b.metric.total * b.weight) - (a.metric.total * a.weight));
  const footOnlyPaths = pedPaths.filter(p => p.kind === 'foot');

  // 2. Collecte des vraies pistes cyclables (Vélodyssée) + voies locales
  const cyclePaths = [];
  const pushCycle = (list, laneOff, minLen) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const pts = list[i];
      if (!pts || pts.length < 2) continue;
      const mid = pts[pts.length >> 1];
      if (!inBounds(mid[0], mid[1], TOWN_BOUNDS)) continue;
      const m = computePathMetrics(pts);
      if (m.total >= minLen) cyclePaths.push({ metric: m, laneOff });
    }
  };
  pushCycle(roadsData.cycle, 0.62, 55);
  pushCycle(roadsData.main, 2.75, 110);
  pushCycle(roadsData.local, 2.15, 90);
  cyclePaths.sort((a, b) => b.metric.total - a.metric.total);

  const actualPedCount = pedPaths.length > 0 ? pedCount : 0;
  const actualCycCount = cyclePaths.length > 0 ? cyclistCount : 0;

  // 2bis. Axes routiers du bourg pour la circulation automobile locale
  const carPaths = [];
  const pushCarPaths = (list, laneOff, roadYOff, minLen) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const pts = list[i];
      if (!pts || pts.length < 2) continue;
      const mid = pts[pts.length >> 1];
      if (!inBounds(mid[0], mid[1], TOWN_BOUNDS)) continue;
      const m = computePathMetrics(pts);
      if (m.total >= minLen) carPaths.push({ metric: m, laneOff, roadYOff });
    }
  };
  pushCarPaths(roadsData.main, 1.82, 0.23, 110);
  pushCarPaths(roadsData.local, 1.42, 0.20, 125);
  carPaths.sort((a, b) => b.metric.total - a.metric.total);
  const actualCarCount = carPaths.length > 0 ? Math.max(0, carCount) : 0;

  // Matériaux partagés
  const shadowTex = track(makeShadowTex());
  const faceTex = track(makeFaceTexture());
  const shadowMat = track(new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  }));
  const applySkinSubsurfaceShader = (mat, cacheKey) => {
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if ( NUM_DIR_LIGHTS > 0 )
        {
          vec3 sDir = directionalLights[ 0 ].direction;
          vec3 sCol = directionalLights[ 0 ].color;
          float ndl = dot( geometryNormal, sDir );
          float skinWrap = clamp( ( ndl + 0.55 ) / 1.55, 0.0, 1.0 ) * ( 1.0 - clamp( ndl, 0.0, 1.0 ) );
          vec3 backDir = normalize( -sDir + geometryNormal * 0.42 );
          float backScatter = pow( clamp( dot( geometryViewDir, backDir ), 0.0, 1.0 ), 2.8 );
          float viewRim = pow( 1.0 - max( dot( geometryViewDir, geometryNormal ), 0.0 ), 3.4 );
          vec3 dermisTint = vec3( 1.06, 0.52, 0.38 );
          reflectedLight.directDiffuse += ( diffuseColor.rgb / PI ) * sCol * dermisTint * ( skinWrap * 0.42 + backScatter * 0.24 );
          reflectedLight.indirectDiffuse += diffuseColor.rgb * dermisTint * viewRim * 0.10;
        }
        #endif`
      );
    };
    return mat;
  };

  const applyClothSheenShader = (mat, cacheKey) => {
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vClothLocalY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClothLocalY = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vClothLocalY;')
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          {
            float hemAO = mix( 0.86, 1.04, smoothstep( -0.22, 0.15, vClothLocalY ) );
            reflectedLight.indirectDiffuse *= hemAO;
            float clothFresnel = pow( 1.0 - max( dot( geometryViewDir, geometryNormal ), 0.0 ), 3.6 );
            #if ( NUM_DIR_LIGHTS > 0 )
              float cNdl = dot( geometryNormal, directionalLights[ 0 ].direction );
              float foldWrap = clamp( ( cNdl + 0.38 ) / 1.38, 0.0, 1.0 ) * ( 1.0 - clamp( cNdl, 0.0, 1.0 ) );
              reflectedLight.directDiffuse += ( diffuseColor.rgb / PI ) * directionalLights[ 0 ].color * ( foldWrap * 0.20 );
            #endif
            reflectedLight.indirectDiffuse += mix( diffuseColor.rgb, vec3( 0.92, 0.94, 0.96 ), 0.35 ) * clothFresnel * 0.16;
          }`
        );
    };
    return mat;
  };

  const headMat = applySkinSubsurfaceShader(
    track(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.64, metalness: 0.02 })),
    'pnj-skin-sss-v1'
  );
  const skinMat = applySkinSubsurfaceShader(
    track(new THREE.MeshStandardMaterial({ roughness: 0.64, metalness: 0.02 })),
    'pnj-skin-sss-v1'
  );
  const clothMat = applyClothSheenShader(
    track(new THREE.MeshStandardMaterial({
      roughness: 0.85, metalness: 0.02,
    })),
    'pnj-cloth-sheen-v1'
  );
  const shoeMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 }));
  const glossMat = track(new THREE.MeshStandardMaterial({ roughness: 0.26, metalness: 0.48, envMapIntensity: 1.8 }));
  const vcGlossMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.42, envMapIntensity: 1.5 }));
  const shadesMat = track(new THREE.MeshStandardMaterial({
    color: 0x0b1018, roughness: 0.12, metalness: 0.58, envMapIntensity: 1.5,
  }));
  const tireMat = track(new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.88, metalness: 0.08 }));
  const bikeHeadMat = track(new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 0.8, roughness: 0.2,
  }));
  const bikeTailMat = track(new THREE.MeshStandardMaterial({
    color: 0xdc2626, emissive: 0xff2233, emissiveIntensity: 0.7, roughness: 0.25,
  }));

  const humanGeos = buildHumanGeometries();
  for (const g of Object.values(humanGeos)) track(g);

  // =========================================================================
  // A. PIÉTONS ARTICULÉS 2 SEGMENTS + GROUPES DE VIE SUR PLACES ET ESCALES
  // =========================================================================
  const peds = [];
  const pedRadar = [];
  const idleCount = actualPedCount > 0 ? STATIC_PLAZA_NPCS.length : 0;
  const totalPedInstances = actualPedCount + idleCount;
  let pedMeshes = null;

  if (actualPedCount > 0) {
    const makeIM = (geo, mat, cast = false) => {
      const im = new THREE.InstancedMesh(geo, mat, totalPedInstances);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.castShadow = enableCastShadow && cast;
      im.receiveShadow = false;
      root.add(im);
      return im;
    };

    pedMeshes = {
      head: makeIM(humanGeos.pedHeadGeo, headMat, true),
      hair: makeIM(humanGeos.pedHairGeo, clothMat, false),
      hat: makeIM(humanGeos.pedHatGeo, clothMat, false),
      shades: makeIM(humanGeos.pedShadesGeo, shadesMat, false),
      torso: makeIM(humanGeos.pedTorsoGeo, clothMat, true),
      hips: makeIM(humanGeos.pedHipsGeo, clothMat, false),
      pack: makeIM(humanGeos.pedPackGeo, clothMat, false),
      bag: makeIM(humanGeos.pedBagGeo, clothMat, false),
      thighL: makeIM(humanGeos.pedThighGeo, clothMat, true),
      thighR: makeIM(humanGeos.pedThighGeo, clothMat, true),
      calfL: makeIM(humanGeos.pedCalfGeo, clothMat, false),
      calfR: makeIM(humanGeos.pedCalfGeo, clothMat, false),
      shoeL: makeIM(humanGeos.pedShoeGeo, shoeMat, false),
      shoeR: makeIM(humanGeos.pedShoeGeo, shoeMat, false),
      upperArmL: makeIM(humanGeos.pedUpperArmGeo, clothMat, false),
      upperArmR: makeIM(humanGeos.pedUpperArmGeo, clothMat, false),
      foreArmL: makeIM(humanGeos.pedForeArmGeo, skinMat, false),
      foreArmR: makeIM(humanGeos.pedForeArmGeo, skinMat, false),
      shadow: makeIM(humanGeos.pedShGeo, shadowMat, false),
    };

    const colTmp = new THREE.Color();
    const sOut = { x: 0, z: 0, fx: 0, fz: 1 };
    const topPool = Math.min(pedPaths.length, 52);

    let pairMaster = null;
    for (let i = 0; i < totalPedInstances; i++) {
      const isIdle = i >= actualPedCount;
      let x, z, yaw, baseSpeed = 0, pEntry = null, dir = 1, sideSign = 1, dist = 0;
      let isJogger = false;
      let latPairOff = 0;
      let idlePose = 'talk';
      let yOffStatic = 0.14;
      const scale = 0.90 + rnd() * 0.18;

      if (isIdle) {
        const st = STATIC_PLAZA_NPCS[i - actualPedCount];
        x = st.x;
        z = st.z;
        yaw = st.yaw;
        idlePose = st.pose || 'talk';
        yOffStatic = st.yOff ?? 0.14;
        pairMaster = null;
      } else if (pairMaster) {
        // Deuxième promeneur en duo côte à côte sur le même segment
        pEntry = pairMaster.entry;
        dir = pairMaster.dir;
        sideSign = pairMaster.sideSign;
        dist = pairMaster.dist;
        baseSpeed = pairMaster.baseSpeed;
        latPairOff = -0.60;
        pairMaster = null;

        samplePolyline(pEntry.metric, dist, sOut);
        const fx = sOut.fx * dir, fz = sOut.fz * dir;
        const lat = pEntry.sideOffset * sideSign + latPairOff;
        x = sOut.x - sOut.fz * lat;
        z = sOut.z + sOut.fx * lat;
        yaw = Math.atan2(fx, fz);
      } else {
        isJogger = footOnlyPaths.length > 0 && rnd() < 0.16;
        pEntry = isJogger
          ? footOnlyPaths[Math.floor(rnd() * Math.min(footOnlyPaths.length, 16))]
          : pedPaths[Math.floor(Math.pow(rnd(), 1.35) * topPool)];
        dir = rnd() < 0.5 ? 1 : -1;
        sideSign = rnd() < 0.5 ? 1 : -1;
        dist = (0.08 + rnd() * 0.84) * pEntry.metric.total;
        baseSpeed = isJogger ? (2.55 + rnd() * 0.45) : (1.12 + rnd() * 0.44);

        samplePolyline(pEntry.metric, dist, sOut);
        const fx = sOut.fx * dir, fz = sOut.fz * dir;
        let lat = pEntry.sideOffset * sideSign;
        let candX = sOut.x - sOut.fz * lat;
        let candZ = sOut.z + sOut.fx * lat;
        if (hitsBuilding(candX, candZ)) {
          sideSign = -sideSign;
          lat = pEntry.sideOffset * sideSign;
          candX = sOut.x - sOut.fz * lat;
          candZ = sOut.z + sOut.fx * lat;
        }
        x = candX;
        z = candZ;
        yaw = Math.atan2(fx, fz);

        // ~24 % forment un couple de promeneurs (hors joggeurs)
        if (!isJogger && i + 1 < actualPedCount && rnd() < 0.24) {
          pairMaster = { entry: pEntry, dir, sideSign, dist, baseSpeed };
          latPairOff = 0.25;
        }
      }

      const isShorts = isJogger || rnd() < 0.36;
      const isLongSleeve = !isJogger && !isShorts && rnd() < 0.30;
      const hasHat = !isJogger && rnd() < 0.26;
      const hasPack = !isIdle && !isJogger && rnd() < 0.28;
      const hasBag = !isJogger && !hasPack && rnd() < 0.22;
      const hairLen = rnd() < 0.42 ? 1.35 : 0.88;
      const startY = isIdle ? (sampleGroundYAt(x, z) + yOffStatic) : sampleWalkY(x, z, pEntry.kind);

      peds.push({
        isIdle,
        idlePose,
        yOffStatic,
        isJogger,
        entry: pEntry,
        dist,
        dir,
        sideSign,
        latPairOff,
        baseSpeed,
        speed: baseSpeed,
        scale,
        hairLen,
        hasHat,
        hasPack,
        hasBag,
        hasShades: isIdle ? rnd() < 0.55 : rnd() < 0.40,
        phase: rnd() * Math.PI * 2,
        headYaw: 0,
        x,
        z,
        y: startY,
        yaw,
        dodge: 0,
        waveT: 0,
      });
      pedRadar.push({ x, z });

      const skin = SKIN_PALETTE[Math.floor(rnd() * SKIN_PALETTE.length)];
      const shirt = SHIRT_PALETTE[Math.floor(rnd() * SHIRT_PALETTE.length)];
      const pants = PANTS_PALETTE[Math.floor(rnd() * PANTS_PALETTE.length)];
      const hair = HAIR_PALETTE[Math.floor(rnd() * HAIR_PALETTE.length)];
      const hat = HAT_PALETTE[Math.floor(rnd() * HAT_PALETTE.length)];
      const shoe = SHOE_PALETTE[Math.floor(rnd() * SHOE_PALETTE.length)];
      const pack = PACK_PALETTE[Math.floor(rnd() * PACK_PALETTE.length)];
      const bag = BAG_PALETTE[Math.floor(rnd() * BAG_PALETTE.length)];

      pedMeshes.head.setColorAt(i, colTmp.setHex(skin));
      pedMeshes.hair.setColorAt(i, colTmp.setHex(hair));
      pedMeshes.hat.setColorAt(i, colTmp.setHex(hat));
      pedMeshes.shades.setColorAt(i, colTmp.setHex(0xffffff));
      pedMeshes.torso.setColorAt(i, colTmp.setHex(shirt));
      pedMeshes.hips.setColorAt(i, colTmp.setHex(pants));
      pedMeshes.pack.setColorAt(i, colTmp.setHex(pack));
      pedMeshes.bag.setColorAt(i, colTmp.setHex(bag));
      pedMeshes.thighL.setColorAt(i, colTmp.setHex(pants));
      pedMeshes.thighR.setColorAt(i, colTmp.setHex(pants));
      pedMeshes.calfL.setColorAt(i, colTmp.setHex(isShorts ? skin : pants));
      pedMeshes.calfR.setColorAt(i, colTmp.setHex(isShorts ? skin : pants));
      pedMeshes.shoeL.setColorAt(i, colTmp.setHex(shoe));
      pedMeshes.shoeR.setColorAt(i, colTmp.setHex(shoe));
      pedMeshes.upperArmL.setColorAt(i, colTmp.setHex(shirt));
      pedMeshes.upperArmR.setColorAt(i, colTmp.setHex(shirt));
      pedMeshes.foreArmL.setColorAt(i, colTmp.setHex(isLongSleeve ? shirt : skin));
      pedMeshes.foreArmR.setColorAt(i, colTmp.setHex(isLongSleeve ? shirt : skin));
    }

    for (const k of [
      'head', 'hair', 'hat', 'shades', 'torso', 'hips', 'pack', 'bag',
      'thighL', 'thighR', 'calfL', 'calfR', 'shoeL', 'shoeR',
      'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR',
    ]) {
      if (pedMeshes[k].instanceColor) pedMeshes[k].instanceColor.needsUpdate = true;
    }
  }

  // =========================================================================
  // B. CYCLISTES VÉLODYSSÉE (Cadre diamant tubulaire + pédalage 2 segments IK)
  // =========================================================================
  const cyclists = [];
  const cycRadar = [];
  let cycMeshes = null;

  if (actualCycCount > 0) {
    const wheelGeo = track(buildBikeWheelGeo());
    const frameGeo = track(buildBikeFrameGeo());
    const barGeo = track(new THREE.CapsuleGeometry(0.020, 0.46, 4, 6).rotateZ(Math.PI / 2));
    const riderHeadGeo = track(humanGeos.pedHeadGeo.clone());
    const helmetGeo = track(new THREE.SphereGeometry(0.122, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(0.95, 0.88, 1.18));
    const riderTorsoGeo = track(humanGeos.pedTorsoGeo.clone());
    const riderThighGeo = track(humanGeos.pedThighGeo.clone());
    const riderCalfGeo = track(humanGeos.pedCalfGeo.clone());
    const riderArmGeo = track(new THREE.CapsuleGeometry(0.038, 0.44, 4, 7).translate(0, -0.22, 0));
    const bikeLightGeo = track(new THREE.SphereGeometry(0.052, 6, 5));
    const cycShGeo = track(new THREE.PlaneGeometry(0.95, 2.05).rotateX(-Math.PI / 2));

    const makeIM = (geo, mat, cast = false) => {
      const im = new THREE.InstancedMesh(geo, mat, actualCycCount);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.castShadow = enableCastShadow && cast;
      im.receiveShadow = false;
      root.add(im);
      return im;
    };

    cycMeshes = {
      wheelF: makeIM(wheelGeo, vcGlossMat, false),
      wheelR: makeIM(wheelGeo, vcGlossMat, false),
      frame: makeIM(frameGeo, vcGlossMat, true),
      bar: makeIM(barGeo, tireMat, false),
      torso: makeIM(riderTorsoGeo, clothMat, true),
      head: makeIM(riderHeadGeo, headMat, false),
      helmet: makeIM(helmetGeo, glossMat, false),
      armL: makeIM(riderArmGeo, clothMat, false),
      armR: makeIM(riderArmGeo, clothMat, false),
      thighL: makeIM(riderThighGeo, clothMat, false),
      thighR: makeIM(riderThighGeo, clothMat, false),
      calfL: makeIM(riderCalfGeo, skinMat, false),
      calfR: makeIM(riderCalfGeo, skinMat, false),
      headLamp: makeIM(bikeLightGeo, bikeHeadMat, false),
      tailLamp: makeIM(bikeLightGeo, bikeTailMat, false),
      shadow: makeIM(cycShGeo, shadowMat, false),
    };

    const colTmp = new THREE.Color();
    const sOut = { x: 0, z: 0, fx: 0, fz: 1 };
    const topPool = Math.min(cyclePaths.length, 32);

    for (let i = 0; i < actualCycCount; i++) {
      const cEntry = cyclePaths[i % topPool];
      const dir = i % 2 === 0 ? 1 : -1;
      const dist = (0.08 + ((i * 0.29) % 0.84)) * cEntry.metric.total;
      const cruiseSpeed = 4.6 + (i % 5) * 0.72;

      samplePolyline(cEntry.metric, dist, sOut);
      const fx = sOut.fx * dir;
      const fz = sOut.fz * dir;
      const x = sOut.x - fz * cEntry.laneOff;
      const z = sOut.z + fx * cEntry.laneOff;
      const yaw = Math.atan2(fx, fz);

      cyclists.push({
        entry: cEntry,
        dist,
        dir,
        cruiseSpeed,
        speed: cruiseSpeed,
        phase: rnd() * Math.PI * 2,
        x,
        z,
        y: sampleGroundYAt(x, z) + 0.04,
        yaw,
      });
      cycRadar.push({ x, z, yaw });

      const bikeCol = BIKE_PALETTE[i % BIKE_PALETTE.length];
      const jerseyCol = SHIRT_PALETTE[Math.floor(rnd() * SHIRT_PALETTE.length)];
      const helmetCol = HELMET_PALETTE[Math.floor(rnd() * HELMET_PALETTE.length)];
      const shortCol = PANTS_PALETTE[Math.floor(rnd() * PANTS_PALETTE.length)];
      const skin = SKIN_PALETTE[Math.floor(rnd() * SKIN_PALETTE.length)];

      cycMeshes.frame.setColorAt(i, colTmp.setHex(bikeCol));
      cycMeshes.torso.setColorAt(i, colTmp.setHex(jerseyCol));
      cycMeshes.armL.setColorAt(i, colTmp.setHex(jerseyCol));
      cycMeshes.armR.setColorAt(i, colTmp.setHex(jerseyCol));
      cycMeshes.helmet.setColorAt(i, colTmp.setHex(helmetCol));
      cycMeshes.head.setColorAt(i, colTmp.setHex(skin));
      cycMeshes.thighL.setColorAt(i, colTmp.setHex(shortCol));
      cycMeshes.thighR.setColorAt(i, colTmp.setHex(shortCol));
      cycMeshes.calfL.setColorAt(i, colTmp.setHex(skin));
      cycMeshes.calfR.setColorAt(i, colTmp.setHex(skin));
    }

    for (const k of ['frame', 'torso', 'armL', 'armR', 'helmet', 'head', 'thighL', 'thighR', 'calfL', 'calfR']) {
      if (cycMeshes[k].instanceColor) cycMeshes[k].instanceColor.needsUpdate = true;
    }
  }

  // =========================================================================
  // C. CIRCULATION AUTOMOBILE LOCALE (Vraies voitures LOD1 instanciées par archétype)
  // =========================================================================
  const cars = [];
  const carBuckets = [];
  let livingDisposed = false;
  if (actualCarCount > 0) {
    const cOut = { x: 0, z: 0, fx: 0, fz: 1 };
    const topCarPool = Math.min(carPaths.length, 24);
    for (let i = 0; i < actualCarCount; i++) {
      const entry = carPaths[i % topCarPool];
      const dir = i % 2 === 0 ? 1 : -1;
      const dist = (0.06 + ((i * 0.37) % 0.88)) * entry.metric.total;
      const cruiseSpeed = 7.6 + (i % 5) * 0.85;
      samplePolyline(entry.metric, dist, cOut);
      const fx = cOut.fx * dir;
      const fz = cOut.fz * dir;
      const x = cOut.x - fz * entry.laneOff;
      const z = cOut.z + fx * entry.laneOff;
      const archIdx = pickCarArchetypeIndex(i * 3.17, { allowVan: true, allowSport: true });
      cars.push({
        entry, dist, dir, cruiseSpeed, speed: cruiseSpeed,
        x, z, y: sampleGroundYAt(x, z), yaw: Math.atan2(fx, fz), pitchX: 0,
        archIdx, bucketIdx: -1, slotIdx: -1,
        color: REAL_CAR_PALETTE[(i * 3) % REAL_CAR_PALETTE.length],
      });
    }

    loadRealCarFleet().then(fleet => {
      if (livingDisposed || !fleet || !fleet.archetypes.length) return;
      const byArch = new Map();
      for (const v of cars) {
        const ai = Math.min(v.archIdx, fleet.archetypes.length - 1);
        if (!byArch.has(ai)) byArch.set(ai, []);
        byArch.get(ai).push(v);
      }
      const cTmp = new THREE.Color();
      for (const [ai, list] of byArch.entries()) {
        const arch = fleet.archetypes[ai];
        const bIdx = carBuckets.length;
        const makeIM = (geo, mat, cast) => {
          const im = new THREE.InstancedMesh(geo, mat, list.length);
          im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          im.frustumCulled = false;
          im.castShadow = enableCastShadow && cast;
          im.receiveShadow = true;
          im.name = `LivingCars_${arch.id}`;
          root.add(im);
          return im;
        };
        const body = makeIM(arch.bodyGeo, fleet.bodyMat, true);
        const detail = makeIM(arch.detailGeo, fleet.detailMat, false);
        for (let k = 0; k < list.length; k++) {
          const v = list[k];
          v.bucketIdx = bIdx;
          v.slotIdx = k;
          body.setColorAt(k, cTmp.set(v.color));
          buildPoseQuat(_q, v.yaw, v.pitchX, 0);
          _vPos.set(v.x, v.y, v.z);
          composeWorld(body, k, _vPos, _q, 1, 1, 1);
          composeWorld(detail, k, _vPos, _q, 1, 1, 1);
        }
        if (body.instanceColor) body.instanceColor.needsUpdate = true;
        body.instanceMatrix.needsUpdate = true;
        detail.instanceMatrix.needsUpdate = true;
        carBuckets.push({ body, detail });
      }
    });
  }

  // Objets temporaires préalloués (zéro allocation / frame)
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _qPart = new THREE.Quaternion();
  const _qUpper = new THREE.Quaternion();
  const _qLower = new THREE.Quaternion();
  const _vPos = new THREE.Vector3();
  const _vScale = new THREE.Vector3(1, 1, 1);
  const _vHip = new THREE.Vector3();
  const _vKnee = new THREE.Vector3();
  const _vAnkle = new THREE.Vector3();
  const _vShoulder = new THREE.Vector3();
  const _vElbow = new THREE.Vector3();
  const _vHand = new THREE.Vector3();
  const _vAxisY = new THREE.Vector3(0, 1, 0);
  const _vAxisX = new THREE.Vector3(1, 0, 0);
  const _vAxisZ = new THREE.Vector3(0, 0, 1);
  const _sOut = { x: 0, z: 0, fx: 0, fz: 1 };
  const _ikOut = { thighPitch: 0, kneeY: 0, kneeZ: 0, calfPitch: 0 };

  function buildPoseQuat(outQ, yaw, pitchX, rollZ) {
    outQ.setFromAxisAngle(_vAxisY, yaw);
    if (pitchX !== 0) {
      _qPart.setFromAxisAngle(_vAxisX, pitchX);
      outQ.multiply(_qPart);
    }
    if (rollZ !== 0) {
      _qPart.setFromAxisAngle(_vAxisZ, rollZ);
      outQ.multiply(_qPart);
    }
    return outQ;
  }

  function composeWorld(im, idx, worldPos, q, sx, sy, sz) {
    _vScale.set(sx, sy, sz);
    _m.compose(worldPos, q, _vScale);
    im.setMatrixAt(idx, _m);
  }

  function localToWorld(out, bx, by, bz, yaw, lx, ly, lz) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    out.set(bx + lx * c + lz * s, by + ly, bz - lx * s + lz * c);
    return out;
  }

  function composePart(im, idx, baseX, baseY, baseZ, yaw, lx, ly, lz, pitchX, rollZ, sx, sy, sz) {
    localToWorld(_vPos, baseX, baseY, baseZ, yaw, lx, ly, lz);
    buildPoseQuat(_q, yaw, pitchX, rollZ);
    composeWorld(im, idx, _vPos, _q, sx, sy, sz);
  }

  // Chaîne cinématique exacte cuisse -> genou -> mollet -> cheville -> chaussure
  function composeArticulatedLeg(imThigh, imCalf, imShoe, idx, bx, baseY, bz, yaw, sideX, sc, hipPitch, kneeFlex, shoePitch) {
    localToWorld(_vHip, bx, baseY + HIP_Y * sc, bz, yaw, sideX * sc, 0, 0);
    buildPoseQuat(_qUpper, yaw, hipPitch, 0);
    composeWorld(imThigh, idx, _vHip, _qUpper, sc, sc, sc);

    _vKnee.set(0, -THIGH_LEN * sc, 0).applyQuaternion(_qUpper).add(_vHip);
    buildPoseQuat(_qLower, yaw, hipPitch + kneeFlex, 0); // kneeFlex >= 0 plie le mollet vers l'arrière (-Z)
    composeWorld(imCalf, idx, _vKnee, _qLower, sc, sc, sc);

    _vAnkle.set(0, -CALF_LEN * sc, 0).applyQuaternion(_qLower).add(_vKnee);
    buildPoseQuat(_q, yaw, shoePitch, 0);
    composeWorld(imShoe, idx, _vAnkle, _q, sc, sc, sc);
  }

  // Chaîne cinématique exacte épaule -> coude -> avant-bras -> main
  function composeArticulatedArm(imUpper, imFore, imBag, idx, bx, baseY, bz, yaw, sideX, sc, armPitch, armRoll, elbowFlex) {
    localToWorld(_vShoulder, bx, baseY + SHOULDER_Y * sc, bz, yaw, sideX * sc, 0, 0);
    buildPoseQuat(_qUpper, yaw, armPitch, armRoll);
    composeWorld(imUpper, idx, _vShoulder, _qUpper, sc, sc, sc);

    _vElbow.set(0, -UPPER_ARM_LEN * sc, 0).applyQuaternion(_qUpper).add(_vShoulder);
    buildPoseQuat(_qLower, yaw, armPitch - elbowFlex, armRoll * 0.35); // elbowFlex >= 0 plie l'avant-bras vers l'avant (+Z)
    composeWorld(imFore, idx, _vElbow, _qLower, sc, sc, sc);

    if (imBag) {
      _vHand.set(0, -FORE_ARM_LEN * 0.92 * sc, 0.01 * sc).applyQuaternion(_qLower).add(_vElbow);
      buildPoseQuat(_q, yaw, armPitch * 0.25, 0);
      composeWorld(imBag, idx, _vHand, _q, sc, sc, sc);
    }
  }

  function onHorn(playerPos) {
    if (!playerPos) return;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      const d2 = (playerPos.x - p.x) ** 2 + (playerPos.z - p.z) ** 2;
      if (d2 < 26 * 26) p.waveT = 1.65;
    }
  }

  let frameTick = 0;

  function update(dt, playerPos = null, isNight = false, opts = null) {
    const stepDt = Math.min(dt, 0.05);
    frameTick = (frameTick + 1) | 0;
    const vehicleAvoid = opts ? Boolean(opts.vehicleAvoid) : true;
    bikeHeadMat.emissiveIntensity = isNight ? 5.2 : 0.7;
    bikeTailMat.emissiveIntensity = isNight ? 4.4 : 0.6;

    // 1. Piétons articulés 2 segments
    if (pedMeshes) {
      const hasP = Boolean(playerPos);
      const px = hasP ? playerPos.x : 0;
      const pz = hasP ? playerPos.z : 0;

      for (let i = 0; i < peds.length; i++) {
        const p = peds[i];
        if (p.waveT > 0) p.waveT = Math.max(0, p.waveT - stepDt);

        let d2 = 0;
        let wantDodge = 0;
        let speedMul = 1.0;
        let lookAtVisitor = false;

        if (hasP) {
          const dx = p.x - px;
          const dz = p.z - pz;
          d2 = dx * dx + dz * dz;
          if (d2 > 340 * 340 && ((frameTick + i) % 6) !== 0) continue;
          if (d2 > 165 * 165 && ((frameTick + i) % 3) !== 0) continue;
          if (vehicleAvoid && d2 < 12 * 12) {
            const d = Math.sqrt(d2);
            if (d < 7.5) {
              wantDodge = Math.min(1.4, (7.5 - d) * 0.25);
              speedMul = d < 4.5 ? 0.35 : 0.72;
            }
          } else if (!vehicleAvoid && d2 < 16.0) {
            const d = Math.sqrt(d2);
            if (d < 1.35) {
              wantDodge = Math.min(0.65, (1.35 - d) * 0.55);
              speedMul = 0.55;
            }
            if (d < 4.0) lookAtVisitor = true;
          }
        }

        const effDt = !hasP ? stepDt : d2 > 340 * 340 ? stepDt * 6 : d2 > 165 * 165 ? stepDt * 3 : stepDt;
        const sc = p.scale;
        let bob = 0, stride = 0;
        let hipL = 0, hipR = 0, kneeL = 0.04, kneeR = 0.04, shoePL = 0, shoePR = 0;
        let armL = 0, armR = 0, armLRoll = 0.07, armRRoll = -0.07, elbowL = 0.16, elbowR = 0.16;
        let torsoPitch = 0, headPitch = 0, wantHeadYaw = 0;

        if (p.isIdle) {
          p.phase += effDt * 1.45;
          p.y = sampleGroundYAt(p.x, p.z) + p.yOffStatic;
          bob = Math.sin(p.phase) * 0.008 * sc;
          if (p.idlePose === 'talk') {
            wantHeadYaw = Math.sin(p.phase * 0.55) * 0.26;
            headPitch = Math.sin(p.phase * 1.2) * 0.06;
            armL = -0.14 + Math.sin(p.phase * 0.9) * 0.14;
            elbowL = 0.65 + Math.sin(p.phase * 1.1) * 0.22;
            armR = p.waveT > 0 ? -2.45 + Math.sin(p.waveT * 14) * 0.30 : (-0.28 - Math.sin(p.phase * 0.8) * 0.18);
            elbowR = p.waveT > 0 ? 0.35 : (0.92 + Math.cos(p.phase * 1.3) * 0.24);
            armRRoll = p.waveT > 0 ? -0.35 : -0.10;
          } else if (p.idlePose === 'listen') {
            wantHeadYaw = Math.sin(p.phase * 0.4) * 0.14;
            headPitch = Math.max(0, Math.sin(p.phase * 0.9)) * 0.09;
            armL = 0.06; elbowL = 0.42;
            armR = p.waveT > 0 ? -2.45 + Math.sin(p.waveT * 14) * 0.30 : -0.08;
            elbowR = p.waveT > 0 ? 0.35 : 0.72;
          } else {
            wantHeadYaw = Math.sin(p.phase * 0.35) * 0.32;
            headPitch = -0.05;
            armL = 0.04; elbowL = 0.25;
            armR = p.waveT > 0 ? -2.45 + Math.sin(p.waveT * 14) * 0.30 : 0.04;
            elbowR = p.waveT > 0 ? 0.35 : 0.32;
          }
          kneeL = 0.05; kneeR = 0.06;
        } else {
          p.dodge += (wantDodge - p.dodge) * Math.min(1, effDt * 6);
          p.speed += (p.baseSpeed * speedMul - p.speed) * Math.min(1, effDt * 5);

          p.dist += p.dir * p.speed * effDt;
          if (p.dist >= p.entry.metric.total - 1.5) {
            p.dist = p.entry.metric.total - 1.5;
            p.dir = -1;
          } else if (p.dist <= 1.5) {
            p.dist = 1.5;
            p.dir = 1;
          }

          samplePolyline(p.entry.metric, p.dist, _sOut);
          const fx = _sOut.fx * p.dir;
          const fz = _sOut.fz * p.dir;
          const lat = (p.entry.sideOffset + p.dodge) * p.sideSign + p.latPairOff;
          let nx = _sOut.x - _sOut.fz * lat;
          let nz = _sOut.z + _sOut.fx * lat;
          if (hitsBuilding(nx, nz)) {
            const altLat = -p.entry.sideOffset * p.sideSign + p.latPairOff;
            nx = _sOut.x - _sOut.fz * altLat;
            nz = _sOut.z + _sOut.fx * altLat;
          }
          const targetYaw = p.waveT > 0.2 && hasP ? Math.atan2(px - p.x, pz - p.z) : Math.atan2(fx, fz);

          let dYaw = targetYaw - p.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          p.yaw += dYaw * Math.min(1, effDt * 7.5);
          p.x += (nx - p.x) * Math.min(1, effDt * 9);
          p.z += (nz - p.z) * Math.min(1, effDt * 9);
          p.y = sampleWalkY(p.x, p.z, p.entry.kind);

          pedRadar[i].x = p.x;
          pedRadar[i].z = p.z;

          if (p.isJogger) {
            p.phase += p.speed * effDt * 3.9;
            stride = Math.sin(p.phase);
            const opp = -stride;
            bob = (Math.abs(Math.cos(p.phase)) * 0.055 - 0.028) * sc;
            hipL = stride * 0.72;
            hipR = opp * 0.72;
            // Genou se fléchit davantage pendant la phase d'oscillation (jambe montante)
            kneeL = 0.24 + Math.max(0, Math.cos(p.phase + 0.5)) * 0.92;
            kneeR = 0.24 + Math.max(0, Math.cos(p.phase + Math.PI + 0.5)) * 0.92;
            shoePL = stride * 0.25;
            shoePR = opp * 0.25;
            torsoPitch = 0.11;
            armL = -stride * 0.64;
            armR = p.waveT > 0 ? -2.45 + Math.sin(p.waveT * 14) * 0.30 : -opp * 0.64;
            elbowL = 1.28;
            elbowR = p.waveT > 0 ? 0.35 : 1.28;
          } else {
            p.phase += p.speed * effDt * 3.7;
            stride = Math.sin(p.phase) * Math.min(1, p.speed / 1.15);
            const opp = -stride;
            bob = (Math.abs(Math.cos(p.phase)) * 0.026 - 0.014) * sc;
            hipL = stride * 0.48;
            hipR = opp * 0.48;
            kneeL = 0.08 + Math.max(0, Math.cos(p.phase + 0.45)) * 0.54;
            kneeR = 0.08 + Math.max(0, Math.cos(p.phase + Math.PI + 0.45)) * 0.54;
            shoePL = stride * 0.28;
            shoePR = opp * 0.28;
            torsoPitch = 0.03;
            armL = -stride * 0.34;
            armR = p.waveT > 0 ? -2.45 + Math.sin(p.waveT * 14) * 0.30 : (p.hasBag ? -0.10 : -opp * 0.34);
            elbowL = 0.20 + Math.max(0, -armL) * 0.38;
            elbowR = p.waveT > 0 ? 0.35 : (p.hasBag ? 0.30 : (0.20 + Math.max(0, -armR) * 0.38));
          }
        }

        if (lookAtVisitor && hasP) {
          let rel = Math.atan2(px - p.x, pz - p.z) - p.yaw;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          wantHeadYaw = THREE.MathUtils.clamp(rel, -0.75, 0.75);
        }
        p.headYaw += (wantHeadYaw - p.headYaw) * Math.min(1, effDt * 6.5);

        const baseY = p.y + bob;
        const headYawAbs = p.yaw + p.headYaw;

        composePart(pedMeshes.shadow, i, p.x, p.y + 0.01, p.z, p.yaw, 0, 0, 0, 0, 0, sc, 1, sc);
        composePart(pedMeshes.hips, i, p.x, baseY + 0.87 * sc, p.z, p.yaw, 0, 0, 0, torsoPitch * 0.5, 0, sc, sc, sc);
        composePart(pedMeshes.torso, i, p.x, baseY + TORSO_Y * sc, p.z, p.yaw, 0, 0, 0, torsoPitch, 0, sc, sc, sc);

        // Jambes articulées 2 segments + chaussures posées à p.y
        composeArticulatedLeg(pedMeshes.thighL, pedMeshes.calfL, pedMeshes.shoeL, i, p.x, baseY, p.z, p.yaw, 0.095, sc, hipL, kneeL, shoePL);
        composeArticulatedLeg(pedMeshes.thighR, pedMeshes.calfR, pedMeshes.shoeR, i, p.x, baseY, p.z, p.yaw, -0.095, sc, hipR, kneeR, shoePR);

        // Bras articulés 2 segments + cabas optionnel sur main droite (-X)
        composeArticulatedArm(pedMeshes.upperArmL, pedMeshes.foreArmL, null, i, p.x, baseY, p.z, p.yaw, 0.188, sc, armL, armLRoll, elbowL);
        composeArticulatedArm(
          pedMeshes.upperArmR,
          pedMeshes.foreArmR,
          p.hasBag ? pedMeshes.bag : null,
          i, p.x, baseY, p.z, p.yaw, -0.188, sc, armR, armRRoll, elbowR
        );
        if (!p.hasBag) {
          composePart(pedMeshes.bag, i, p.x, p.y - 500, p.z, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
        }

        if (p.hasPack) {
          composePart(pedMeshes.pack, i, p.x, baseY + 1.15 * sc, p.z, p.yaw, 0, 0, -0.165 * sc, torsoPitch, 0, sc, sc, sc);
        } else {
          composePart(pedMeshes.pack, i, p.x, p.y - 500, p.z, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
        }

        // Tête, chevelure, chapeau & lunettes avec rotation douce du regard
        composePart(pedMeshes.head, i, p.x, baseY + NECK_Y * sc, p.z, headYawAbs, 0, 0, 0, headPitch, 0, sc, sc, sc);
        composePart(
          pedMeshes.hair, i, p.x, baseY + NECK_Y * sc, p.z, headYawAbs,
          0, 0, 0, headPitch, 0, sc, sc, sc * (p.hasHat ? 0.92 : p.hairLen)
        );
        if (p.hasHat) {
          composePart(pedMeshes.hat, i, p.x, baseY + NECK_Y * sc, p.z, headYawAbs, 0, 0, 0, headPitch, 0, sc, sc, sc);
        } else {
          composePart(pedMeshes.hat, i, p.x, p.y - 500, p.z, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
        }
        if (p.hasShades) {
          composePart(pedMeshes.shades, i, p.x, baseY + NECK_Y * sc, p.z, headYawAbs, 0, 0, 0, headPitch, 0, sc, sc, sc);
        } else {
          composePart(pedMeshes.shades, i, p.x, p.y - 500, p.z, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
        }
      }

      for (const k of [
        'head', 'hair', 'hat', 'shades', 'torso', 'hips', 'pack', 'bag',
        'thighL', 'thighR', 'calfL', 'calfR', 'shoeL', 'shoeR',
        'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'shadow',
      ]) {
        pedMeshes[k].instanceMatrix.needsUpdate = true;
      }
    }

    // 2. Cyclistes Vélodyssée avec pédalage IK 2 segments sur vraies manivelles
    if (cycMeshes) {
      const hasP = Boolean(playerPos);
      const px = hasP ? playerPos.x : 0;
      const pz = hasP ? playerPos.z : 0;

      for (let i = 0; i < cyclists.length; i++) {
        const c = cyclists[i];
        let targetSpd = c.cruiseSpeed;
        let d2 = 0;
        if (hasP) {
          const dx = px - c.x;
          const dz = pz - c.z;
          d2 = dx * dx + dz * dz;
          if (d2 > 420 * 420 && ((frameTick + i) % 5) !== 0) continue;
          if (d2 > 220 * 220 && ((frameTick + i) % 2) !== 0) continue;
          if (vehicleAvoid && d2 < 14 * 14) {
            const d = Math.sqrt(d2);
            const fxC = Math.sin(c.yaw), fzC = Math.cos(c.yaw);
            const dot = (dx * fxC + dz * fzC) / Math.max(0.05, d);
            if (dot > 0.35 && d < 12) targetSpd = d < 5.2 ? 0.5 : c.cruiseSpeed * 0.45;
          }
        }
        const effDt = !hasP ? stepDt : d2 > 420 * 420 ? stepDt * 5 : d2 > 220 * 220 ? stepDt * 2 : stepDt;
        c.speed += (targetSpd - c.speed) * Math.min(1, effDt * 6);
        c.dist += c.dir * c.speed * effDt;
        if (c.dist >= c.entry.metric.total - 2.0) {
          c.dist = c.entry.metric.total - 2.0;
          c.dir = -1;
          c.speed *= 0.35;
        } else if (c.dist <= 2.0) {
          c.dist = 2.0;
          c.dir = 1;
          c.speed *= 0.35;
        }

        samplePolyline(c.entry.metric, c.dist, _sOut);
        const fx = _sOut.fx * c.dir, fz = _sOut.fz * c.dir;
        const nx = _sOut.x - fz * c.entry.laneOff;
        const nz = _sOut.z + fx * c.entry.laneOff;
        const targetYaw = Math.atan2(fx, fz);

        let dYaw = targetYaw - c.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        c.yaw += dYaw * Math.min(1, effDt * 7.5);
        c.x += (nx - c.x) * Math.min(1, effDt * 9);
        c.z += (nz - c.z) * Math.min(1, effDt * 9);
        c.y = sampleGroundYAt(c.x, c.z) + 0.06;
        c.phase += c.speed * effDt * 1.9;

        cycRadar[i].x = c.x;
        cycRadar[i].z = c.z;
        cycRadar[i].yaw = c.yaw;

        const lean = THREE.MathUtils.clamp(-dYaw * 0.42, -0.20, 0.20);
        const wheelSpin = c.phase * 1.6;
        const hipLocalY = 0.99;
        const hipLocalZ = -0.19;

        composePart(cycMeshes.shadow, i, c.x, c.y + 0.01, c.z, c.yaw, 0, 0, 0, 0, 0, 1, 1, 1);
        composePart(cycMeshes.wheelF, i, c.x, c.y + 0.33, c.z, c.yaw, 0, 0, 0.54, wheelSpin, lean, 1, 1, 1);
        composePart(cycMeshes.wheelR, i, c.x, c.y + 0.33, c.z, c.yaw, 0, 0, -0.54, wheelSpin, lean, 1, 1, 1);
        composePart(cycMeshes.frame, i, c.x, c.y, c.z, c.yaw, 0, 0, 0, 0, lean, 1, 1, 1);
        composePart(cycMeshes.bar, i, c.x, c.y + 1.00, c.z, c.yaw, 0, 0, 0.38, 0, lean, 1, 1, 1);
        composePart(cycMeshes.headLamp, i, c.x, c.y + 0.96, c.z, c.yaw, 0, 0, 0.44, 0, lean, 1, 1, 1);
        composePart(cycMeshes.tailLamp, i, c.x, c.y + 0.80, c.z, c.yaw, 0, 0, -0.58, 0, lean, 1, 1, 1);

        // Buste incliné + tête + casque + 2 bras tendus vers les poignées du guidon
        composePart(cycMeshes.torso, i, c.x, c.y + 1.15, c.z, c.yaw, 0, 0, -0.05, 0.48, lean, 0.94, 0.94, 0.94);
        composePart(cycMeshes.head, i, c.x, c.y + 1.50, c.z, c.yaw, 0, 0, 0.14, 0.14, lean, 0.96, 0.96, 0.96);
        composePart(cycMeshes.helmet, i, c.x, c.y + 1.55, c.z, c.yaw, 0, 0, 0.14, 0.08, lean, 0.96, 0.96, 0.96);
        composePart(cycMeshes.armL, i, c.x, c.y + 1.33, c.z, c.yaw, 0.19, 0, 0.08, -0.66, lean, 1, 1, 1);
        composePart(cycMeshes.armR, i, c.x, c.y + 1.33, c.z, c.yaw, -0.19, 0, 0.08, -0.66, lean, 1, 1, 1);

        // Pédalage 2 segments IK gauche (phase) et droit (phase + PI)
        for (const [isLeft, pa, imT, imC] of [
          [true, c.phase, cycMeshes.thighL, cycMeshes.calfL],
          [false, c.phase + Math.PI, cycMeshes.thighR, cycMeshes.calfR],
        ]) {
          const sx = isLeft ? 0.115 : -0.115;
          const pedY = 0.31 + Math.sin(pa) * 0.15;
          const pedZ = -0.06 + Math.cos(pa) * 0.15;
          solveLeg2BoneIK(hipLocalY, hipLocalZ, pedY, pedZ, THIGH_LEN, CALF_LEN, _ikOut);
          composePart(imT, i, c.x, c.y + hipLocalY, c.z, c.yaw, sx, 0, hipLocalZ, _ikOut.thighPitch, lean, 0.95, 1, 0.95);
          composePart(imC, i, c.x, c.y + _ikOut.kneeY, c.z, c.yaw, sx, 0, _ikOut.kneeZ, _ikOut.calfPitch, lean, 0.95, 1, 0.95);
        }
      }

      for (const k of [
        'wheelF', 'wheelR', 'frame', 'bar', 'torso', 'head', 'helmet',
        'armL', 'armR', 'thighL', 'thighR', 'calfL', 'calfR', 'headLamp', 'tailLamp', 'shadow',
      ]) {
        cycMeshes[k].instanceMatrix.needsUpdate = true;
      }
    }

    // 3. Circulation automobile locale (vraies voitures LOD1)
    if (carBuckets.length) {
      const hasP = Boolean(playerPos);
      const px = hasP ? playerPos.x : 0;
      const pz = hasP ? playerPos.z : 0;
      const camLow = hasP && (playerPos.y - sampleGroundYAt(px, pz) < 12);

      for (let i = 0; i < cars.length; i++) {
        const v = cars[i];
        let targetSpd = v.cruiseSpeed;
        let d2 = 0;
        if (hasP) {
          const dx = px - v.x;
          const dz = pz - v.z;
          d2 = dx * dx + dz * dz;
          if (d2 > 550 * 550 && ((frameTick + i) % 4) !== 0) continue;
          if (camLow && d2 < 20 * 20) {
            const d = Math.sqrt(d2);
            const fxV = Math.sin(v.yaw), fzV = Math.cos(v.yaw);
            const dot = (dx * fxV + dz * fzV) / Math.max(0.05, d);
            if (dot > 0.25 && d < 18) targetSpd = d < 8 ? 0.0 : v.cruiseSpeed * 0.32;
          }
        }
        const effDt = !hasP ? stepDt : d2 > 550 * 550 ? stepDt * 4 : stepDt;
        v.speed += (targetSpd - v.speed) * Math.min(1, effDt * 4.5);
        v.dist += v.dir * v.speed * effDt;
        if (v.dist >= v.entry.metric.total - 3.0) {
          v.dist = v.entry.metric.total - 3.0;
          v.dir = -1;
          v.speed *= 0.25;
        } else if (v.dist <= 3.0) {
          v.dist = 3.0;
          v.dir = 1;
          v.speed *= 0.25;
        }

        samplePolyline(v.entry.metric, v.dist, _sOut);
        const fx = _sOut.fx * v.dir, fz = _sOut.fz * v.dir;
        const nx = _sOut.x - fz * v.entry.laneOff;
        const nz = _sOut.z + fx * v.entry.laneOff;
        const targetYaw = Math.atan2(fx, fz);

        let dYaw = targetYaw - v.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        v.yaw += dYaw * Math.min(1, effDt * 6.5);
        v.x += (nx - v.x) * Math.min(1, effDt * 8);
        v.z += (nz - v.z) * Math.min(1, effDt * 8);
        const fyFront = sampleGroundYAt(v.x + fx * 1.4, v.z + fz * 1.4);
        const fyRear = sampleGroundYAt(v.x - fx * 1.4, v.z - fz * 1.4);
        v.y = 0.5 * (fyFront + fyRear) + (v.entry.roadYOff ?? 0.22);
        v.pitchX = -Math.atan2(fyFront - fyRear, 2.8);

        if (v.bucketIdx >= 0) {
          const bk = carBuckets[v.bucketIdx];
          buildPoseQuat(_q, v.yaw, v.pitchX, 0);
          _vPos.set(v.x, v.y, v.z);
          composeWorld(bk.body, v.slotIdx, _vPos, _q, 1, 1, 1);
          composeWorld(bk.detail, v.slotIdx, _vPos, _q, 1, 1, 1);
        }
      }

      for (const bk of carBuckets) {
        bk.body.instanceMatrix.needsUpdate = true;
        bk.detail.instanceMatrix.needsUpdate = true;
      }
    }

    // 4. Habillage vivant 3DStreet (cyclistes/piétons animés & mobilier sur Caton, Beaurivage, Musée/Mairie)
    streetProps3d.update(stepDt, playerPos);
  }

  update(0.016, null, false, { vehicleAvoid: false });

  function dispose() {
    livingDisposed = true;
    streetProps3d.dispose();
    for (const bk of carBuckets) {
      root.remove(bk.body, bk.detail);
      bk.body.dispose();
      bk.detail.dispose();
    }
    scene.remove(root);
    for (const r of disposables) {
      if (!r || r.userData?.shared) continue;
      if (r.isMaterial) r.userData.disposed = true;
      r.dispose?.();
    }
  }

  return {
    root,
    pedCount: peds.length,
    cyclistCount: cyclists.length,
    carCount: cars.length,
    update,
    onHorn,
    getCyclistPositions: () => cycRadar,
    getPedestrianPositions: () => pedRadar,
    dispose,
  };
}
