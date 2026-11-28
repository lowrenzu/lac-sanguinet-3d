import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// =============================================================================
// VITRINE 3D INTERACTIVE — COLLECTIONS DU MUSÉE DU LAC DE SANGUINET (CRESS)
// 5 objets emblématiques sculptés en 3D PBR, manipulables à 360°
// =============================================================================

export const MUSEUM_ARTIFACTS = [
  {
    id: 'pirogue',
    siteId: 'put-blanc',
    year: -700,
    icon: '🛶',
    short: 'Pirogue monoxyle',
    title: 'Pirogue monoxyle en pin (secteur Put Blanc)',
    era: '1ᵉʳ Âge du Fer · ~750 – 400 av. J.-C.',
    origin: 'Put Blanc · Profondeur −12 m',
    material: 'Pin maritime monoxyle (tronc creusé au feu et à l’herminette)',
    dimensions: 'Long. 5,80 m · Larg. 0,72 m · Fond plat',
    story: 'Sur les 39 pirogues recensées dans le lac par le CRESS, 23 sont concentrées autour de Put Blanc — un record en Europe. Creusée dans un seul tronc de pin, elle présente des membrures de renfort réservées dans la masse et des chevilles de réparation.',
    highlights: [
      'Bois gorgé d’eau préservé 2 600 ans dans le sable anaérobie',
      'Coque à fond plat adaptée aux hauts-fonds de la Gourgue',
      'Conservée par lyophilisation / polyéthylène glycol au Musée du Lac',
    ],
    camDist: 6.5,
    camY: 2.35,
  },
  {
    id: 'bronze',
    siteId: 'matocq',
    year: -1800,
    icon: '🗡️',
    short: 'Armes en bronze',
    title: 'Pointe de lance à douille & Hache en bronze',
    era: 'Âge du Bronze · ~1800 – 1200 av. J.-C.',
    origin: 'Matocq · Profondeur −13 m',
    material: 'Alliage cuivre-étain (patine vert-de-gris et bronze doré)',
    dimensions: 'Pointe : 21 cm · Hache à rebords : 15 cm',
    story: 'Témoignage des plus anciennes occupations de la vallée de la Gourgue avant la formation du lac. La métallurgie du bronze attestait déjà d’échanges longue distance le long du littoral atlantique.',
    highlights: [
      'Nervure médiane renforcée et trous de goupille sur la douille',
      'Patine minérale formée par l’immersion prolongée en eau douce',
      'Datation croisée avec la pirogue en chêne n°20 (~1684 av. J.-C.)',
    ],
    camDist: 3.9,
    camY: 1.7,
  },
  {
    id: 'ceramique',
    siteId: 'la-foret',
    year: -350,
    icon: '🏺',
    short: 'Vase protohistorique',
    title: 'Vase globulaire & Tessons à cordons digités',
    era: 'Âges du Fer · ~550 – 150 av. J.-C.',
    origin: 'La Forêt / Estey du Large · −7 à −10 m',
    material: 'Terre cuite modelée au colombin, dégraissant sableux',
    dimensions: 'Haut. 28 cm · Ø panse 24 cm',
    story: 'Plus de 30 000 tessons ont été prélevés sur les habitats protohistoriques immergés. Ces vases domestiques et de stockage, ornés de cordons à empreintes de doigts, servaient à conserver céréales, eau et salaisons.',
    highlights: [
      'Modelage à la main (avant la généralisation du tour romain)',
      'Traces de suie liées aux foyers domestiques sur la panse',
      'Profil typique du groupe culturel aquitain des âges du Fer',
    ],
    camDist: 3.8,
    camY: 1.5,
  },
  {
    id: 'garluche',
    siteId: 'estey-large',
    year: -50,
    icon: '🪨',
    short: 'Garluche & Fer',
    title: 'Minerai de garluche & Lingot de fer forgé',
    era: '2ᵉ Âge du Fer · ~100 av. J.-C. – Iᵉʳ s.',
    origin: 'L’Estey du Large · Profondeur −7 m',
    material: 'Grès ferrugineux des Landes (« pierre qui rouille ») & fer',
    dimensions: 'Bloc 26 × 19 cm · Lingot forgé 18 cm',
    story: 'À L’Estey du Large, les fouilles ont révélé toute la chaîne opératoire du fer : extraction de la garluche locale (fer des marais), réduction en bas-fourneau et forgeage sur une dalle d’agglomérat de ~3 m².',
    highlights: [
      'La garluche contient jusqu’à 30–40 % d’oxyde de fer exploitable',
      'Également utilisée en blocs de construction pour le fanum de Losa',
      'Scories de forge et tuyères retrouvées contre la palissade ouest',
    ],
    camDist: 3.9,
    camY: 1.55,
  },
  {
    id: 'monnaies',
    siteId: 'losa',
    year: 200,
    icon: '🪙',
    short: 'Trésor de Losa',
    title: 'Antoniniens romains, Lampe & Tegula de Losa',
    era: 'Époque Gallo-Romaine · Iᵉʳ – IVᵉ s. ap. J.-C.',
    origin: 'Losa (Voie des Longs Ponts & Fanum) · −4 m',
    material: 'Billon argenté, terre cuite sigillée & tuile romaine',
    dimensions: 'Pièces Ø 22 mm (lot de 48 monnaies) · Lampe 11 cm',
    story: 'Sur la voie secondaire de Losa, 48 monnaies romaines ont été mises au jour, dont ~94 % d’antoniniens du IIIᵉ siècle (empereurs à couronne radiée). Elles accompagnent les offrandes du fanum et les tuiles à rebords (tegulae) des toitures.',
    highlights: [
      '48 monnaies attestant le passage sur la voie Bordeaux–Dax',
      'Lampe à huile en terre cuite utilisée dans le sanctuaire (fanum)',
      'Fragment de tegula romaine typique des toitures de Losa',
    ],
    camDist: 3.8,
    camY: 1.9,
  },
];

// ---------- Procedural PBR Texture Generators (lightweight, crisp, museum realism)
function makeWoodGrainTex(baseHex = '#6c492b', darkHex = '#3c2514') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.14) * 0.5 + 0.5;
    ctx.fillStyle = wave > 0.55 ? darkHex : baseHex;
    ctx.globalAlpha = 0.16 + Math.random() * 0.16;
    ctx.fillRect(0, y, 512, 2 + Math.random() * 2);
  }
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#24140a';
  for (let i = 0; i < 42; i++) {
    ctx.beginPath();
    const sy = Math.random() * 256;
    ctx.moveTo(0, sy);
    ctx.bezierCurveTo(170, sy + (Math.random() - 0.5) * 14, 340, sy + (Math.random() - 0.5) * 14, 512, sy);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeBronzePatinaTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#9a7b46');
  g.addColorStop(0.5, '#68593c');
  g.addColorStop(1, '#3e6c5c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(65,134,112,0.22)' : 'rgba(205,168,94,0.24)';
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 11, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeClayTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#a86544');
  g.addColorStop(0.55, '#8c4e32');
  g.addColorStop(1, '#483128'); // fire-darkened base
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(235,196,158,0.16)' : 'rgba(32,18,12,0.18)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2);
  }
  // Finger-impressed cordon band
  ctx.fillStyle = 'rgba(42,22,14,0.34)';
  for (let x = 0; x < 256; x += 14) {
    ctx.beginPath();
    ctx.ellipse(x + 7, 94, 4.5, 6.5, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function makeGarlucheTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c311b';
  ctx.fillRect(0, 0, 256, 256);
  const cols = ['#8c4620', '#b56128', '#3c1f13', '#6e3b1f', '#24150e'];
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = cols[i % cols.length];
    ctx.globalAlpha = 0.35 + Math.random() * 0.45;
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 1.5 + Math.random() * 7, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeRomanCoinTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  g.addColorStop(0, '#e5d4a6');
  g.addColorStop(0.65, '#b69c65');
  g.addColorStop(1, '#5d4d32');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Beaded coin rim
  ctx.strokeStyle = '#f8ebc4';
  ctx.lineWidth = 4;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Stylized Roman radiate emperor silhouette
  ctx.fillStyle = '#f3e1b2';
  ctx.beginPath();
  ctx.arc(128, 128, 44, 0, Math.PI * 2);
  ctx.fill();
  // Radiate crown spikes
  for (let i = 0; i < 5; i++) {
    const a = -2.35 + i * 0.42;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a - 0.1) * 38, 128 + Math.sin(a - 0.1) * 38);
    ctx.lineTo(128 + Math.cos(a) * 72, 128 + Math.sin(a) * 72);
    ctx.lineTo(128 + Math.cos(a + 0.1) * 38, 128 + Math.sin(a + 0.1) * 38);
    ctx.fill();
  }
  ctx.fillStyle = '#7c6740';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('IMP · LOSA · AVG', 128, 224);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Linear non-color grayscale bump texture helper (threejs-textures)
function makeBumpTex(srcTex, maxAniso = 8) {
  const src = srcTex.image;
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
    d[i] = d[i + 1] = d[i + 2] = lum;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = srcTex.wrapS;
  t.wrapT = srcTex.wrapT;
  t.anisotropy = maxAniso;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  return t;
}

// ---------- Build the 5 High-Detail Museum Artifact Models
function buildPirogueModel(woodTex, woodBump) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodBump, bumpScale: 0.045, roughness: 0.78, metalness: 0.04 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#3b2413', roughness: 0.88, metalness: 0.03 });
  const standMat = new THREE.MeshStandardMaterial({ color: '#1b2636', roughness: 0.45, metalness: 0.55 });

  // Sculpted hollowed dugout hull along X (-2.4 .. +2.4)
  const segs = 36;
  const hullLen = 4.6;
  const outerGeo = new THREE.BoxGeometry(hullLen, 0.46, 0.86, segs, 4, 8);
  const pos = outerGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / (hullLen * 0.5); // -1..1
    const absX = Math.abs(nx);
    // Taper smoothly toward bow & stern
    const taper = Math.pow(Math.max(0.06, 1 - Math.pow(absX, 2.3)), 0.55);
    z *= taper;
    // Slight upward sheer at bow & stern
    const sheer = Math.pow(absX, 2.2) * 0.17;
    // Hollow out interior trough on top face
    const insideX = absX < 0.84;
    const insideZ = Math.abs(z) < 0.30 * taper;
    if (y > 0.12 && insideX && insideZ) {
      y = -0.09 + sheer;
    } else {
      y += sheer;
    }
    // Rounded bilge at bottom
    if (y < -0.1) z *= 0.84;
    pos.setXYZ(i, x, y, z);
  }
  outerGeo.computeVertexNormals();
  const hull = new THREE.Mesh(outerGeo, hullMat);
  hull.position.y = 0.55;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // Carved internal transverse ribs (membrures réservées dans la masse)
  for (const rx of [-1.25, -0.4, 0.45, 1.3]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.52), darkWood);
    rib.position.set(rx, 0.50, 0);
    g.add(rib);
  }

  // Repair strip (languette chevillée) on port gunwale
  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.12), darkWood);
  patch.position.set(0.35, 0.78, 0.34);
  patch.rotation.x = 0.25;
  g.add(patch);

  // Wooden paddle resting diagonally across the canoe
  const paddle = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.65, 10), hullMat);
  shaft.rotation.z = Math.PI / 2;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.15), darkWood);
  blade.position.x = 0.82;
  paddle.add(shaft, blade);
  paddle.position.set(-0.2, 0.83, 0.02);
  paddle.rotation.y = 0.32;
  g.add(paddle);

  // Museum acrylic/metal display cradles
  for (const sx of [-1.15, 1.15]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.34, 12), standMat);
    post.position.set(sx, 0.17, 0);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.62), standMat);
    yoke.position.set(sx, 0.34, 0);
    g.add(post, yoke);
  }
  return g;
}

function buildBronzeModel(patinaTex, patinaBump) {
  const g = new THREE.Group();
  const bronzeMat = new THREE.MeshStandardMaterial({
    map: patinaTex, bumpMap: patinaBump, bumpScale: 0.028, roughness: 0.34, metalness: 0.82,
  });
  const slateMat = new THREE.MeshStandardMaterial({ color: '#1a2330', roughness: 0.78, metalness: 0.15 });

  // Black museum cushion block
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 1.5), slateMat);
  slab.position.y = 0.07;
  g.add(slab);

  // Socketed Bronze Spearhead (Pointe de lance à douille)
  const spear = new THREE.Group();
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.115, 0.58, 16), bronzeMat);
  socket.rotation.z = Math.PI / 2;
  socket.position.x = -0.82;
  spear.add(socket);

  // Leaf-shaped blade with raised central rib
  const bladeGeo = new THREE.ConeGeometry(0.24, 1.55, 4);
  bladeGeo.scale(1.0, 1.0, 0.22);
  bladeGeo.rotateZ(-Math.PI / 2);
  const blade = new THREE.Mesh(bladeGeo, bronzeMat);
  blade.position.x = 0.18;
  spear.add(blade);

  const midrib = new THREE.Mesh(new THREE.ConeGeometry(0.068, 1.48, 10), bronzeMat);
  midrib.rotation.z = -Math.PI / 2;
  midrib.position.x = 0.14;
  spear.add(midrib);

  spear.position.set(-0.08, 0.42, -0.26);
  spear.rotation.set(0.12, -0.14, 0.14);
  g.add(spear);

  // Flanged Bronze Axe (Hache à rebords)
  const axe = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.28), bronzeMat);
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 20, 1, false, -Math.PI * 0.45, Math.PI * 0.9), bronzeMat);
  edge.rotation.x = Math.PI / 2;
  edge.scale.set(0.8, 1.0, 1.0);
  edge.position.x = 0.42;
  // Side flanges
  const fl1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.045), bronzeMat);
  fl1.position.set(-0.08, 0, 0.14);
  const fl2 = fl1.clone(); fl2.position.z = -0.14;
  axe.add(body, edge, fl1, fl2);
  axe.position.set(0.18, 0.28, 0.34);
  axe.rotation.set(0.06, 0.42, 0.08);
  g.add(axe);

  // Brass support pins
  const brass = new THREE.MeshStandardMaterial({ color: '#cfa14b', roughness: 0.3, metalness: 0.85 });
  for (const [px, pz, h] of [[-0.65, -0.25, 0.26], [0.25, -0.25, 0.34], [0.1, 0.34, 0.18]]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, h, 8), brass);
    pin.position.set(px, 0.14 + h * 0.5, pz);
    g.add(pin);
  }
  return g;
}

function buildCeramicModel(clayTex, clayBump) {
  const g = new THREE.Group();
  const clayMat = new THREE.MeshStandardMaterial({
    map: clayTex, bumpMap: clayBump, bumpScale: 0.042, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide,
  });

  // Iron Age globular vessel turned with LatheGeometry
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.02),
    new THREE.Vector2(0.56, 0.22),
    new THREE.Vector2(0.78, 0.62),
    new THREE.Vector2(0.84, 0.96),
    new THREE.Vector2(0.72, 1.28),
    new THREE.Vector2(0.56, 1.46),
    new THREE.Vector2(0.66, 1.64),
    new THREE.Vector2(0.60, 1.66),
    new THREE.Vector2(0.50, 1.46),
    new THREE.Vector2(0.64, 1.24),
    new THREE.Vector2(0.74, 0.94),
    new THREE.Vector2(0.50, 0.16),
    new THREE.Vector2(0.0, 0.12),
  ];
  const vaseGeo = new THREE.LatheGeometry(pts, 44);
  const vase = new THREE.Mesh(vaseGeo, clayMat);
  vase.position.set(-0.22, 0.04, 0);
  g.add(vase);

  // Decorative finger-impressed relief cordon around shoulder
  const cordon = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.032, 10, 42), clayMat);
  cordon.rotation.x = Math.PI / 2;
  cordon.position.set(-0.22, 1.22, 0);
  g.add(cordon);

  // Two excavated terracotta sherds (tessons) resting beside the vessel
  const sherdGeo = new THREE.SphereGeometry(0.48, 12, 8, 0, 0.95, 0.9, 0.85);
  const sh1 = new THREE.Mesh(sherdGeo, clayMat);
  sh1.position.set(0.88, 0.14, 0.28);
  sh1.rotation.set(1.2, 0.4, 0.3);
  const sh2 = new THREE.Mesh(sherdGeo, clayMat);
  sh2.scale.setScalar(0.78);
  sh2.position.set(0.74, 0.11, -0.34);
  sh2.rotation.set(1.35, 2.2, -0.2);
  g.add(sh1, sh2);
  return g;
}

function buildGarlucheModel(garlucheTex, garlucheBump) {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    map: garlucheTex, bumpMap: garlucheBump, bumpScale: 0.075, roughness: 0.90, metalness: 0.22,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#4a4d55', roughness: 0.48, metalness: 0.84,
  });

  // Sculpted porous Landes garluche boulder
  const rockGeo = new THREE.IcosahedronGeometry(0.82, 3);
  const pos = rockGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const n = Math.sin(vx * 5.2 + vy * 3.8) * Math.cos(vz * 4.7) * 0.14
            + Math.sin(vx * 11.0 - vz * 9.5) * 0.06;
    const s = 1 + n;
    pos.setXYZ(i, vx * s * 1.18, Math.max(-0.48, vy * s * 0.78), vz * s * 0.95);
  }
  rockGeo.computeVertexNormals();
  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.position.set(-0.35, 0.46, -0.05);
  g.add(rock);

  // Hand-forged Iron Age bloom / bar (lingot de fer forgé) resting alongside
  const barGeo = new THREE.BoxGeometry(1.18, 0.22, 0.32, 10, 2, 2);
  const bp = barGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i);
    const t = 1 - Math.abs(x) / 0.68;
    bp.setY(i, bp.getY(i) * (0.55 + 0.55 * t));
    bp.setZ(i, bp.getZ(i) * (0.62 + 0.45 * t));
  }
  barGeo.computeVertexNormals();
  const bar = new THREE.Mesh(barGeo, ironMat);
  bar.position.set(0.68, 0.20, 0.42);
  bar.rotation.set(0.05, -0.58, 0.04);
  g.add(bar);

  // Iron slag nodule (scorie de forge)
  const slag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), ironMat);
  slag.scale.set(1.2, 0.65, 0.9);
  slag.position.set(0.75, 0.14, -0.35);
  g.add(slag);
  return g;
}

function buildLosaTreasureModel(coinTex, coinBump, clayTex, clayBump) {
  const g = new THREE.Group();
  const coinFaceMat = new THREE.MeshStandardMaterial({
    map: coinTex, bumpMap: coinBump, bumpScale: 0.032, roughness: 0.28, metalness: 0.88,
  });
  const coinEdgeMat = new THREE.MeshStandardMaterial({
    color: '#9c8656', roughness: 0.38, metalness: 0.88,
  });
  const tileMat = new THREE.MeshStandardMaterial({
    map: clayTex, bumpMap: clayBump, bumpScale: 0.035, color: '#c46342', roughness: 0.82, metalness: 0.04,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#b44f32', roughness: 0.62, metalness: 0.06,
  });

  // Sculpted Roman tegula roof tile fragment as backdrop
  const teg = new THREE.Group();
  const flat = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.09, 1.15), tileMat);
  const rim1 = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.22, 0.11), tileMat);
  rim1.position.set(0, 0.09, 0.52);
  const rim2 = rim1.clone(); rim2.position.z = -0.52;
  teg.add(flat, rim1, rim2);
  teg.position.set(-0.35, 0.48, -0.42);
  teg.rotation.set(0.55, 0.24, -0.08);
  g.add(teg);

  // Roman oil lamp (lampe à huile)
  const lamp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.18, 24), lampMat);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 0.34, 14), lampMat);
  nozzle.rotation.z = -Math.PI / 2;
  nozzle.position.set(0.32, 0.01, 0);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 16, Math.PI * 1.3), lampMat);
  handle.position.set(-0.32, 0.06, 0);
  handle.rotation.z = Math.PI * 0.35;
  const wickFlame = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ffb347' })
  );
  wickFlame.scale.set(0.7, 1.6, 0.7);
  wickFlame.position.set(0.47, 0.12, 0);
  lamp.add(body, nozzle, handle, wickFlame);
  lamp.position.set(0.68, 0.14, 0.08);
  lamp.rotation.y = -0.55;
  g.add(lamp);

  // Stack & scatter of Roman Antoniniani coins (48 monnaies de Losa)
  const coinGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.034, 28);
  const coinPositions = [
    [-0.12, 0.03, 0.52, 0, 0, 0],
    [-0.10, 0.066, 0.51, 0, 0.7, 0],
    [-0.13, 0.102, 0.53, 0, 1.4, 0],
    [-0.11, 0.138, 0.52, 0, 2.2, 0],
    [0.24, 0.03, 0.62, 0, 0.4, 0],
    [0.26, 0.066, 0.60, 0, 1.9, 0],
    [-0.52, 0.03, 0.56, 0, 1.1, 0],
    // Hero tilted showcase coin standing upright
    [0.08, 0.25, 0.34, Math.PI * 0.42, 0.3, 0.15],
  ];
  for (const [cx, cy, cz, rx, ry, rz] of coinPositions) {
    const coin = new THREE.Mesh(coinGeo, [coinEdgeMat, coinFaceMat, coinFaceMat]);
    coin.position.set(cx, cy, cz);
    coin.rotation.set(rx, ry, rz);
    g.add(coin);
  }
  return g;
}

// =============================================================================
// CONTROLLER: Interactive Museum 3D Showcase Modal
// =============================================================================
export function createMuseumShowcase({ onVisitSite } = {}) {
  const modal = document.getElementById('vitrine-modal');
  const stageEl = document.getElementById('vit-stage');
  const tabsEl = document.getElementById('vit-tabs');
  if (!modal || !stageEl || !tabsEl) return { open: () => {}, close: () => {} };

  let initialized = false;
  let isOpen = false;
  let autoSpin = true;
  let wireMode = false;
  let currentIdx = 0;
  let rafId = 0;

  let renderer, scene, cam, ctl, pivot, dustPoints, spotLight, envRT;
  const timer = new THREE.Timer();
  timer.connect(document);
  const models = new Map();
  const ownedTextures = [];

  function init3D() {
    if (initialized) return;
    initialized = true;

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    stageEl.appendChild(renderer.domElement);
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    scene = new THREE.Scene();

    // Gallery IBL via PMREMGenerator (threejs-textures) so bronze, Roman coins & brass reflect crisp highlights
    {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color('#0c182a');
      const p1 = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: '#fff0d4', side: THREE.DoubleSide }));
      p1.position.set(6, 8, 6); p1.lookAt(0, 0, 0);
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), new THREE.MeshBasicMaterial({ color: '#7dd3fc', side: THREE.DoubleSide }));
      p2.position.set(-7, 4, -5); p2.lookAt(0, 0, 0);
      const p3 = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide }));
      p3.position.set(0, -4, 7); p3.lookAt(0, 0, 0);
      envScene.add(p1, p2, p3);
      envRT = pmrem.fromScene(envScene, 0.06);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.65;
      for (const p of [p1, p2, p3]) { p.geometry.dispose(); p.material.dispose(); }
      pmrem.dispose();
    }

    cam = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    cam.position.set(3.2, 2.0, 3.6);

    ctl = new OrbitControls(cam, renderer.domElement);
    ctl.enableDamping = true;
    ctl.dampingFactor = 0.07;
    ctl.minDistance = 1.8;
    ctl.maxDistance = 9.0;
    ctl.maxPolarAngle = Math.PI * 0.49;
    ctl.target.set(0, 0.62, 0);

    // Museum gallery spotlighting
    scene.add(new THREE.HemisphereLight('#d6e8ff', '#1b1612', 0.85));
    spotLight = new THREE.DirectionalLight('#fff2da', 2.65);
    spotLight.position.set(3.6, 6.2, 3.8);
    scene.add(spotLight);
    const rimLight = new THREE.DirectionalLight('#60b5f8', 1.25);
    rimLight.position.set(-4.2, 3.4, -3.6);
    scene.add(rimLight);
    const warmBounce = new THREE.PointLight('#f59e0b', 1.4, 12);
    warmBounce.position.set(0, 0.9, 2.2);
    scene.add(warmBounce);

    // Velvet museum turntable pedestal + brass rim
    const pedGrp = new THREE.Group();
    const pedBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.55, 0.28, 64),
      new THREE.MeshStandardMaterial({ color: '#0f1a2b', roughness: 0.72, metalness: 0.22 })
    );
    pedBase.position.y = -0.14;
    const brassRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.36, 0.032, 12, 64),
      new THREE.MeshStandardMaterial({ color: '#d4a348', roughness: 0.28, metalness: 0.88 })
    );
    brassRing.rotation.x = Math.PI / 2;
    brassRing.position.y = -0.005;
    const glowRing = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.34, 64),
      new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.004;
    pedGrp.add(pedBase, brassRing, glowRing);
    scene.add(pedGrp);

    // Subtle floating museum spotlight dust motes
    const dustCount = 48;
    const dPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dPos[i * 3] = (Math.random() - 0.5) * 4.8;
      dPos[i * 3 + 1] = 0.2 + Math.random() * 2.8;
      dPos[i * 3 + 2] = (Math.random() - 0.5) * 4.8;
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    dustPoints = new THREE.Points(
      dGeo,
      new THREE.PointsMaterial({ color: '#fde68a', size: 0.038, transparent: true, opacity: 0.45 })
    );
    scene.add(dustPoints);

    pivot = new THREE.Group();
    scene.add(pivot);

    // Build all 5 artifacts with sRGB albedo + linear NoColorSpace bump maps & anisotropy (threejs-textures)
    const woodTex = makeWoodGrainTex();
    const patinaTex = makeBronzePatinaTex();
    const clayTex = makeClayTex();
    const garlucheTex = makeGarlucheTex();
    const coinTex = makeRomanCoinTex();
    for (const t of [woodTex, patinaTex, clayTex, garlucheTex, coinTex]) {
      t.anisotropy = maxAniso;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
    }
    const woodBump = makeBumpTex(woodTex, maxAniso);
    const patinaBump = makeBumpTex(patinaTex, maxAniso);
    const clayBump = makeBumpTex(clayTex, maxAniso);
    const garlucheBump = makeBumpTex(garlucheTex, maxAniso);
    const coinBump = makeBumpTex(coinTex, maxAniso);
    ownedTextures.push(woodTex, patinaTex, clayTex, garlucheTex, coinTex, woodBump, patinaBump, clayBump, garlucheBump, coinBump);

    models.set('pirogue', buildPirogueModel(woodTex, woodBump));
    models.set('bronze', buildBronzeModel(patinaTex, patinaBump));
    models.set('ceramique', buildCeramicModel(clayTex, clayBump));
    models.set('garluche', buildGarlucheModel(garlucheTex, garlucheBump));
    models.set('monnaies', buildLosaTreasureModel(coinTex, coinBump, clayTex, clayBump));

    for (const m of models.values()) {
      m.visible = false;
      pivot.add(m);
    }

    const resize = () => {
      if (!isOpen) return;
      const r = stageEl.getBoundingClientRect();
      const w = Math.max(240, r.width);
      const h = Math.max(240, r.height);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', resize);
    stageEl._resize = resize;
  }

  function applyWireframe() {
    for (const m of models.values()) {
      m.traverse(o => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mat of mats) mat.wireframe = wireMode;
      });
    }
  }

  function showArtifact(idx) {
    currentIdx = (idx + MUSEUM_ARTIFACTS.length) % MUSEUM_ARTIFACTS.length;
    const art = MUSEUM_ARTIFACTS[currentIdx];

    for (const [id, m] of models) m.visible = id === art.id;
    if (pivot) pivot.rotation.y = 0.25;
    if (cam && ctl) {
      cam.position.set(art.camDist * 0.72, art.camY, art.camDist * 0.76);
      ctl.target.set(0, art.id === 'ceramique' ? 0.8 : 0.45, 0);
      ctl.update();
    }

    // Update info panel
    document.getElementById('vit-era').textContent = art.era;
    document.getElementById('vit-title').textContent = art.title;
    document.getElementById('vit-origin').textContent = art.origin;
    document.getElementById('vit-mat').textContent = art.material;
    document.getElementById('vit-dim').textContent = art.dimensions;
    document.getElementById('vit-story').textContent = art.story;
    const ul = document.getElementById('vit-highlights');
    ul.replaceChildren();
    for (const h of art.highlights) {
      const li = document.createElement('li');
      li.textContent = h;
      ul.appendChild(li);
    }
    const visitBtn = document.getElementById('vit-visit-site');
    if (visitBtn) {
      const siteClean = art.origin.split('·')[0].replace(/\s*\(.*?\)/g, '').trim();
      visitBtn.textContent = `📍 Voir le site de découverte : ${siteClean}`;
    }

    tabsEl.querySelectorAll('button').forEach((b, i) => b.classList.toggle('active', i === currentIdx));
  }

  // Build artifact carousel tabs
  MUSEUM_ARTIFACTS.forEach((art, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vit-tab';
    b.innerHTML = `<span>${art.icon}</span><span>${art.short}</span>`;
    b.onclick = () => showArtifact(idx);
    tabsEl.appendChild(b);
  });

  function loop() {
    if (!isOpen) return;
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.08);
    if (autoSpin && pivot) pivot.rotation.y += dt * 0.34;
    if (dustPoints) dustPoints.rotation.y = timer.getElapsed() * 0.04;
    ctl.update();
    renderer.render(scene, cam);
  }

  function open(artifactIdOrSiteId = null) {
    init3D();
    isOpen = true;
    if (!modal.open) modal.showModal();
    requestAnimationFrame(() => stageEl._resize?.());

    let idx = currentIdx;
    if (artifactIdOrSiteId) {
      const found = MUSEUM_ARTIFACTS.findIndex(a => a.id === artifactIdOrSiteId || a.siteId === artifactIdOrSiteId);
      if (found >= 0) idx = found;
    }
    showArtifact(idx);
    timer.update();
    renderer.setAnimationLoop(loop);
  }

  function onDialogClose() {
    isOpen = false;
    modal.returnValue = '';
    if (renderer) renderer.setAnimationLoop(null);
  }

  function close() {
    if (modal.open) modal.close();
    else onDialogClose();
  }

  function dispose() {
    close();
    timer.dispose();
    for (const t of ownedTextures) t.dispose();
    envRT?.dispose();
    if (scene) {
      scene.traverse(o => {
        if (o.isMesh || o.isPoints) {
          o.geometry?.dispose();
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(m => m?.dispose());
        }
      });
    }
    renderer?.dispose();
  }

  // Controls wiring
  modal.addEventListener('close', onDialogClose);
  // Progressive enhancement fallback where <dialog closedby="any"> is not yet supported (e.g. Safari)
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    modal.addEventListener('pointerdown', e => { pressedOutside = outside(e, modal); });
    modal.addEventListener('pointerup', e => {
      if (pressedOutside && outside(e, modal)) modal.close();
      pressedOutside = false;
    });
  }
  document.getElementById('vit-prev')?.addEventListener('click', () => showArtifact(currentIdx - 1));
  document.getElementById('vit-next')?.addEventListener('click', () => showArtifact(currentIdx + 1));

  const spinBtn = document.getElementById('vit-spin');
  spinBtn?.addEventListener('click', () => {
    autoSpin = !autoSpin;
    spinBtn.classList.toggle('active', autoSpin);
  });

  const wireBtn = document.getElementById('vit-wire');
  wireBtn?.addEventListener('click', () => {
    wireMode = !wireMode;
    wireBtn.classList.toggle('active', wireMode);
    applyWireframe();
  });

  document.getElementById('vit-visit-site')?.addEventListener('click', () => {
    const art = MUSEUM_ARTIFACTS[currentIdx];
    close();
    onVisitSite?.(art);
  });

  window.addEventListener('keydown', e => {
    if (!isOpen) return;
    if (e.key === 'ArrowRight') showArtifact(currentIdx + 1);
    else if (e.key === 'ArrowLeft') showArtifact(currentIdx - 1);
  });

  return { open, close, isOpen: () => isOpen, dispose };
}
