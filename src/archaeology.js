import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStaticMerger } from './staticMerge.js';
import { getBarkTexture, getLeafTexture } from './ezTreeTextures.js';

function mergeGroupByMaterial(group, skipPred = null) {
  group.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const toRemove = [];
  group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    if (!o.geometry || !o.material || o.material.transparent) return;
    if (skipPred && skipPred(o)) return;
    const key = o.material.uuid;
    let b = buckets.get(key);
    if (!b) { b = { mat: o.material, geos: [] }; buckets.set(key, b); }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, o.matrixWorld);
    g.applyMatrix4(rel);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    b.geos.push(g);
    toRemove.push(o);
  });
  if (!toRemove.length) return;
  for (const o of toRemove) {
    if (o.parent) o.parent.remove(o);
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
  }
  for (const { mat, geos } of buckets.values()) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (merged) group.add(new THREE.Mesh(merged, mat));
  }
}

/**
 * 3D Archaeological Reconstruction Layer for the submerged valley of La Gourgue
 * (based on CRESS Sanguinet & Musée du Lac de Sanguinet documented dimensions & depths).
 */
export const ARCHEO_SITES = [
  {
    id: 'losa',
    name: 'Losa · Fanum, Village & Longs Ponts',
    short: 'Losa (4 m)',
    period: 'Gallo-romain · 75 av. J.-C. – 450 ap. J.-C.',
    depthLabel: '4 à 8 m',
    x: 4225, z: -990,
    camDist: 105,
    desc: 'Agglomération gallo-romaine traversée par une voie sur pieux (« Longs Ponts ») orientée ~30° E, avec un fanum en fer des marais à une vingtaine de mètres de la voie et une voie secondaire plus tardive à 500 m en amont.',
    evidence: [
      ['A', 'Voie principale orientée ~30° E du nord : profil de 156 m, franchissement sur pieux sur ~80 m, emprise ~15 m.'],
      ['A', '161 pieux de chêne ou de pin en bande de 4 m de large au plus : 25 sur 0–12 m, 63 entre 20 et 41 m, 43 entre 62 et 80 m.'],
      ['A', 'Trois pieux de chêne datés vers −36 / −35 av. J.-C.'],
      ['A', 'Voie secondaire à 500 m en amont : remblai de 7–8 m × ~2 m, travée de 14 m sur 27 pieux ; 48 monnaies, ~94 % d’antoniniens du IIIᵉ s.'],
      ['A', 'Fanum à ~20 m à l’est de la voie, soubassements en blocs de fer des marais.'],
      ['A', 'Plan du fanum (11,70 × 9,45 m), couloir et habitat 18 × 6 m d’après Aquitania 2000 (Fig. 1–3).'],
      ['H', 'Souches parmi les ruines : village détruit avant son immersion, vers le Vᵉ s.'],
      ['H', '3 pirogues près du Long Pont : non citées par les sources lues.'],
      ['R', 'Élévations, toitures et domaine (modes Élévations / Domaine).'],
    ],
  },
  {
    id: 'estey-large',
    name: "L'Estey du Large · Enceinte du Fer",
    short: "L'Estey du Large (7 m)",
    period: '1ᵉʳ Âge du Fer → début Iᵉʳ s. ap. J.-C.',
    depthLabel: '≈ 7 m (14 m NGF)',
    x: 3150, z: -985,
    camDist: 150,
    desc: 'Village fortifié sur la rive gauche du lit noyé de la Gourgue : enceinte elliptique d’environ 80 × 65 m à double palissade sur assise de troncs, habitations intégrées au rempart et atelier de forge. Abandonné au début du Iᵉʳ s. ap. J.-C. avec la montée des eaux.',
    evidence: [
      ['A', 'Rive gauche du lit noyé de la Gourgue, ~7 m de fond (14 m NGF), pente ~10 % vers la rivière.'],
      ['A', 'Enceinte elliptique de plus de 3 000 m² (~80 × 65 m).'],
      ['A', 'Double palissade, rangées espacées de 2,50 à 3 m ; ~100 pieux de chêne ou de pin subsistent, surtout à l’ouest, au sud et à l’est ; pieux extérieurs plus gros.'],
      ['A', 'Planches de 3–5 cm posées de chant entre les pieux ; pieux inclinés à ~45° (arcs-boutants probables).'],
      ['A', 'Assise de troncs de pin Ø 20–27 cm en deux couches croisées sur un terrassement, plus dense face à la rivière.'],
      ['A', 'Aucun bâtiment à l’intérieur : habitations intégrées à l’enceinte, surtout à l’ouest (pièce de ~25 m², plus de 500 tessons).'],
      ['A', 'Nombreux foyers simples ; dalle d’agglomérat de 8–10 cm (~3 m²), probable résidu de forge ; toute la chaîne du fer, du minerai des marais au forgeage.'],
      ['A', 'Couche archéologique de 20–30 cm sous 10–15 cm de sable ; ~30 000 tessons prélevés.'],
      ['A', 'Pieux datés −100, −75 et −35 ; abandon au début du Iᵉʳ s. ap. J.-C.'],
      ['R', 'Grand axe le long des courbes de niveau ; emplacement exact des pieux, foyers et dalle.'],
      ['R', 'Palissade de 2,2 m et toiture de la pièce ouest (mode Élévations).'],
      ['H', 'Entrée côté terre, autres habitations le long de l’enceinte, ponton (mode Domaine).'],
    ],
  },
  {
    id: 'la-foret',
    name: 'La Forêt · Souches & Pieux',
    short: 'La Forêt (10 m)',
    period: 'Âges du Fer (1ᵉʳ et 2ᵉ)',
    depthLabel: '10 à 13 m',
    x: 2500, z: -1180,
    camDist: 95,
    desc: 'Zone archéologique des 1ᵉʳ et 2ᵉ âges du Fer avec espaces d’habitat. Les vestiges représentés ici (souches, pieux, pirogue) restent à confirmer.',
    evidence: [
      ['A', 'Zone archéologique des 1ᵉʳ et 2ᵉ âges du Fer, avec espaces d’habitat.'],
      ['H', 'Souches, 4 ensembles de pieux, fond de cabane, pointe de lance en bronze et pirogue : non confirmés par les sources lues.'],
    ],
  },
  {
    id: 'put-blanc',
    name: 'Put Blanc · Habitats & Pirogues',
    short: 'Put Blanc (12 m)',
    period: '1ᵉʳ Âge du Fer · 750 – 400 av. J.-C.',
    depthLabel: '12 à 13 m',
    x: 1850, z: -1440,
    camDist: 75,
    desc: 'Trois habitats du 1ᵉʳ Âge du Fer à 12–13 m de fond et la plus forte concentration de pirogues du lac (23 sur les 39 recensées au musée), avec périmètre de protection de 50 m autour de Put Blanc III et parc à pirogues aménagé dans les années 1990.',
    evidence: [
      ['A', 'Trois habitats du 1ᵉʳ Âge du Fer (750–400 av. J.-C.) à 12–13 m de fond.'],
      ['A', '23 pirogues monoxyles en pin à fond plat concentrées dans le secteur (30 étudiées par Dubos ; 39 au musée dont 37 encore immergées).'],
      ['A', 'Zone de protection carrée de 50 m autour de Put Blanc III ; « parc à pirogues » de stockage aménagé dans les années 1990.'],
      ['H', 'Premier port à la pointe orientale du lac primitif (interprétation).'],
      ['H', 'Cabane de 4,60 × 3,30 m, plancher et élévations des 3 habitats : dimensions absentes des sources lues (mode Domaine).'],
    ],
  },
  {
    id: 'matocq',
    name: 'Matocq · Habitat de l’âge du Bronze',
    short: 'Matocq (13 m)',
    period: 'Âge du Bronze – 1ᵉʳ Fer · ~1800 – 450 av. J.-C.',
    depthLabel: '13 à 17 m',
    x: 1200, z: -1500,
    camDist: 85,
    desc: 'Site parmi les plus anciens et profonds de la vallée, avec des espaces d’habitat. Les pieux, pirogues et dépôts représentés en mode Domaine restent à confirmer.',
    evidence: [
      ['A', 'Espaces d’habitat mentionnés par les sources.'],
      ['H', '156 pieux, dépôt de haches et pointes de lance en bronze : non confirmés par les sources lues (mode Domaine).'],
      ['H', 'Pirogues placées en mode Domaine : n°20 (chêne, ~1684 av. J.-C., rainure de poupe), n°22 (chêne, réparation par languettes) et n°7 (pin) non localisées par les sources lues.'],
    ],
  },
];

// Build a sculpted dugout canoe (pirogue monoxyle) with flat/round hull, ribs, dowels, stern groove & repair strips
function makePirogue(length, width, height, woodMat, darkWoodMat, opts = {}) {
  const {
    species = 'pin',
    hull: hullType = 'flat',
    ribs = 3,
    pegs = true,
    sternGroove = false,
    repairStrips = false,
    modelHint = null,
  } = opts;
  const g = new THREE.Group();
  // Repère pour les Décors 3D (src/lakeDecor.js) : la coque simplifiée est remplacée par le modèle détaillé
  g.userData.pirogue = { length, width, height, species, oak: species === 'chene', hull: hullType, modelHint };

  if (hullType === 'flat') {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(length * 0.92, height * 0.22, width * 0.78), woodMat);
    floor.position.y = height * 0.14;
    g.add(floor);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(length * 0.92, height * 0.76, width * 0.12), woodMat);
      wall.position.set(0, height * 0.50, side * width * 0.40);
      wall.rotation.x = side * 0.14;
      g.add(wall);
    }
  } else {
    const hullGeo = new THREE.CylinderGeometry(width * 0.48, width * 0.42, length, 10, 1, false, 0, Math.PI);
    hullGeo.rotateZ(Math.PI / 2);
    hullGeo.rotateX(Math.PI);
    hullGeo.scale(1, height / (width * 0.5), 1);
    const hull = new THREE.Mesh(hullGeo, woodMat);
    hull.position.y = height * 0.55;
    g.add(hull);
  }

  const localShared = [];
  const shareLocal = g => { g.userData.shared = true; localShared.push(g); return g; };

  // Tapered bow & stern tips
  const tipGeo = shareLocal(new THREE.ConeGeometry(width * 0.42, length * 0.13, 8));
  tipGeo.rotateZ(-Math.PI / 2);
  const bow = new THREE.Mesh(tipGeo, woodMat);
  bow.position.set(length * 0.5 + length * 0.04, height * 0.42, 0);
  const stern = new THREE.Mesh(tipGeo, darkWoodMat);
  stern.rotation.y = Math.PI;
  stern.position.set(-length * 0.5 - length * 0.03, height * 0.42, 0);
  g.add(bow, stern);

  // Transverse ribs sculpted from solid trunk (28/30 pirogues)
  if (ribs > 0) {
    const ribGeo = shareLocal(new THREE.BoxGeometry(0.14, height * 0.42, width * 0.76));
    for (let i = 0; i < ribs; i++) {
      const frac = ribs === 1 ? 0 : -0.30 + (i / (ribs - 1)) * 0.60;
      const rib = new THREE.Mesh(ribGeo, darkWoodMat);
      rib.position.set(length * frac, height * 0.34, 0);
      g.add(rib);
    }
  }
  // Wooden dowels plugging thickness-gauge bottom holes (23/30 pirogues)
  if (pegs) {
    const pegGeo = shareLocal(new THREE.CylinderGeometry(0.035, 0.035, height * 0.12, 6));
    for (const frac of [-0.18, 0.18]) {
      const peg = new THREE.Mesh(pegGeo, darkWoodMat);
      peg.position.set(length * frac, height * 0.25, 0);
      g.add(peg);
    }
  }
  // Stern groove & removable transom board (n°20)
  if (sternGroove) {
    const transom = new THREE.Mesh(new THREE.BoxGeometry(0.08, height * 0.65, width * 0.72), darkWoodMat);
    transom.position.set(-length * 0.43, height * 0.46, 0);
    g.add(transom);
  }
  // Repair wooden strips fastened along hull (n°22)
  if (repairStrips) {
    const stripGeo = shareLocal(new THREE.BoxGeometry(length * 0.22, 0.07, 0.05));
    for (const side of [-1, 1]) {
      const st = new THREE.Mesh(stripGeo, darkWoodMat);
      st.position.set(length * 0.08, height * 0.52, side * (width * 0.46));
      g.add(st);
    }
  }
  mergeGroupByMaterial(g);
  for (const sg of localShared) sg.dispose();
  return g;
}

// Procedural architectural CanvasTexture generators (reusable across all historic sites)
function makeCanvasTex(size, drawFn, repeatX = 1, repeatY = 1, isAlpha = false) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = isAlpha ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = isAlpha ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!isAlpha) t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

function makeTileTex() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#a8492c';
    ctx.fillRect(0, 0, s, s);
    const cols = 16, rows = 10;
    const cw = s / cols, rh = s / rows;
    const palette = ['#b85435', '#c76140', '#9f4428', '#b04d30', '#bd5a3b', '#963e25'];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = palette[(r * 7 + c * 13) % palette.length];
        ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
        // Raised imbrex rib highlight & shadow
        ctx.fillStyle = 'rgba(255,220,185,0.16)';
        ctx.fillRect(c * cw + 1, r * rh, 3, rh);
        ctx.fillStyle = 'rgba(40,12,5,0.28)';
        ctx.fillRect((c + 1) * cw - 2.5, r * rh, 2.5, rh);
      }
      // Horizontal course shadow
      ctx.fillStyle = 'rgba(35,10,5,0.32)';
      ctx.fillRect(0, (r + 1) * rh - 2, s, 2);
    }
  }, 3, 2);
}

function makeGarlucheTex() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#9c8b73'; // sandy mortar joints
    ctx.fillRect(0, 0, s, s);
    const rows = 8, rh = s / rows;
    const tones = ['#6b452d', '#5c3b27', '#784e34', '#503220', '#6e4933'];
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -18;
      let idx = r * 11;
      while (x < s) {
        const w = 26 + ((idx * 17) % 24);
        ctx.fillStyle = tones[idx % tones.length];
        ctx.fillRect(x + 2, r * rh + 2, w - 3, rh - 3);
        ctx.fillStyle = 'rgba(255,215,175,0.08)';
        ctx.fillRect(x + 2, r * rh + 2, w - 3, 4);
        x += w;
        idx++;
      }
    }
  }, 2, 1);
}

function makePlasterTex() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#e5d6ba';
    ctx.fillRect(0, 0, s, s);
    // Warm aged torchis plaster mottling
    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % s, y = (i * 137) % s, r = 6 + (i % 14);
      ctx.fillStyle = i % 2 ? 'rgba(182,155,116,0.12)' : 'rgba(250,242,226,0.12)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    // Lower garluche stone plinth band (bottom 18%)
    ctx.fillStyle = '#6c4d38';
    ctx.fillRect(0, s * 0.82, s, s * 0.18);
    ctx.fillStyle = '#533826';
    ctx.fillRect(0, s * 0.81, s, 4);
  }, 2, 1);
}

function makeRoadTex() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    // Soft feathered gravel/sand Roman road with twin wheel ruts (no hard CAD edges!)
    for (let y = 0; y < s; y += 2) {
      const fy = Math.min(y / 32, (s - y) / 32, 1);
      const ay = fy * fy * (3 - 2 * fy);
      const grad = ctx.createLinearGradient(0, 0, s, 0);
      grad.addColorStop(0.00, `rgba(176,154,118,0)`);
      grad.addColorStop(0.16, `rgba(182,160,124,${(0.45 * ay).toFixed(3)})`);
      grad.addColorStop(0.32, `rgba(198,178,142,${(0.76 * ay).toFixed(3)})`);
      grad.addColorStop(0.38, `rgba(162,140,106,${(0.80 * ay).toFixed(3)})`); // left rut
      grad.addColorStop(0.50, `rgba(202,184,148,${(0.78 * ay).toFixed(3)})`);
      grad.addColorStop(0.62, `rgba(162,140,106,${(0.80 * ay).toFixed(3)})`); // right rut
      grad.addColorStop(0.68, `rgba(198,178,142,${(0.76 * ay).toFixed(3)})`);
      grad.addColorStop(0.84, `rgba(182,160,124,${(0.45 * ay).toFixed(3)})`);
      grad.addColorStop(1.00, `rgba(176,154,118,0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, s, 2);
    }
    // Fine gravel speckles inside the feathered road band
    for (let i = 0; i < 900; i++) {
      const u = ((i * 97) % 180) + 38;
      const v = ((i * 53) % 210) + 23;
      ctx.fillStyle = i % 3 ? 'rgba(232,220,194,0.22)' : 'rgba(115,94,68,0.24)';
      ctx.fillRect(u, v, 2, 2);
    }
  }, 1, 1, true);
}

function makeCourtyardTex() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const rg = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.14, s * 0.5, s * 0.5, s * 0.50);
    rg.addColorStop(0.0, 'rgba(194,174,138,0.82)');
    rg.addColorStop(0.62, 'rgba(178,158,122,0.68)');
    rg.addColorStop(0.84, 'rgba(155,138,104,0.32)');
    rg.addColorStop(1.0, 'rgba(140,125,95,0.0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, s, s);
    // Warm packed earth & scattered cobble variation
    for (let i = 0; i < 650; i++) {
      const a = (i * 2.39996);
      const rad = Math.sqrt(i / 650) * s * 0.43;
      const x = s * 0.5 + Math.cos(a) * rad;
      const y = s * 0.5 + Math.sin(a) * rad;
      ctx.fillStyle = i % 2 ? 'rgba(225,210,178,0.22)' : 'rgba(122,102,74,0.20)';
      ctx.fillRect(x, y, 3, 2);
    }
  }, 1, 1, true);
}

function makeThatchTex() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#9c8154';
    ctx.fillRect(0, 0, s, s);
    // Layered golden-brown reed/straw thatch bundles
    const tones = ['#a88c5c', '#8d7246', '#b59969', '#7d633b', '#9e8355'];
    for (let i = 0; i < 650; i++) {
      const x = (i * 41) % s;
      const y = (i * 89) % s;
      ctx.fillStyle = tones[i % tones.length];
      ctx.fillRect(x, y, 2 + (i % 2), 18 + (i % 16));
    }
    // Horizontal layered thatch step shadows
    for (let y = 32; y < s; y += 36) {
      ctx.fillStyle = 'rgba(42,30,14,0.22)';
      ctx.fillRect(0, y, s, 3);
    }
  }, 2, 2);
}

// True mitered 4-sided hipped roof skirt (zero overlapping corner slabs)
function makeHippedRoofSkirt(outW, outD, inW, inD, yLow, yHigh, cx = 0) {
  const ox = outW * 0.5, oz = outD * 0.5, ix = inW * 0.5, iz = inD * 0.5;
  const o0 = [-ox, yLow, -oz], o1 = [ox, yLow, -oz], o2 = [ox, yLow, oz], o3 = [-ox, yLow, oz];
  const i0 = [cx - ix, yHigh, -iz], i1 = [cx + ix, yHigh, -iz], i2 = [cx + ix, yHigh, iz], i3 = [cx - ix, yHigh, iz];
  const verts = [];
  const uvs = [];
  const pushQuad = (a, b, c, d, uScale, vScale) => {
    verts.push(...a, ...b, ...c, ...a, ...c, ...d);
    uvs.push(0, 0, uScale, 0, uScale, vScale, 0, 0, uScale, vScale, 0, vScale);
  };
  pushQuad(o0, o1, i1, i0, outW / 3.5, 1.4); // North slope
  pushQuad(o1, o2, i2, i1, outD / 3.5, 1.4); // East slope
  pushQuad(o2, o3, i3, i2, outW / 3.5, 1.4); // South slope
  pushQuad(o3, o0, i0, i3, outD / 3.5, 1.4); // West slope
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

export function createArchaeologyLayer(scene, sampleRawDepthAt, options = {}) {
  const useMerge = options.merge !== false;
  const root = new THREE.Group();
  root.name = 'ArcheologyLayer';
  scene.add(root);

  const nearestSiteId = (x, z) => {
    let bestId = ARCHEO_SITES[0].id;
    let bestD2 = Infinity;
    for (const s of ARCHEO_SITES) {
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestId = s.id; }
    }
    return bestId;
  };

  const tileTex = makeTileTex();
  const thatchTex = makeThatchTex();
  const garlucheTex = makeGarlucheTex();
  const plasterTex = makePlasterTex();
  const roadTex = makeRoadTex();
  const yardTex = makeCourtyardTex();

  // Shared materials (earthy, authentic archaeological palette with procedural PBR detail)
  const garlucheMat = new THREE.MeshStandardMaterial({ map: garlucheTex, roughness: 0.92, metalness: 0.04 });
  const limeMat = new THREE.MeshStandardMaterial({ color: '#dfd2ba', roughness: 0.85, metalness: 0.02 });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#5c432e', roughness: 0.90, metalness: 0.02 });
  const pineMat = new THREE.MeshStandardMaterial({ color: '#7e5d3e', roughness: 0.88, metalness: 0.02 });
  const clayMat = new THREE.MeshStandardMaterial({ color: '#b5926b', roughness: 0.94, metalness: 0.0 });
  const lateWoodMat = new THREE.MeshStandardMaterial({ color: '#9c7850', roughness: 0.86, metalness: 0.02 });
  const coinMat = new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.40, metalness: 0.72 });
  const zoneMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const occMat = new THREE.MeshBasicMaterial({ color: '#c4a672', transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const hearthMat = new THREE.MeshStandardMaterial({
    color: '#d97736', emissive: '#9a3412', emissiveIntensity: 0.55, roughness: 0.85,
  });
  const beaconMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24', transparent: true, opacity: 0.48, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex, transparent: true, opacity: 0.92, roughness: 0.96, depthWrite: false, side: THREE.FrontSide,
  });
  const yardMat = new THREE.MeshStandardMaterial({
    map: yardTex, transparent: true, opacity: 0.90, roughness: 0.96, depthWrite: false, side: THREE.FrontSide,
  });

  // Hypothetical restitution materials (Roman tegulae, Protohistoric reed thatch, torchis & foliage)
  const plasterMat = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.90, metalness: 0.0 });
  const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.80, metalness: 0.04, side: THREE.DoubleSide });
  const thatchMat = new THREE.MeshStandardMaterial({ map: thatchTex, roughness: 0.94, metalness: 0.0, side: THREE.DoubleSide });
  const tileRidgeMat = new THREE.MeshStandardMaterial({ color: '#8f3b22', roughness: 0.84, metalness: 0.04 });
  const timberMat = new THREE.MeshStandardMaterial({ color: '#563a24', roughness: 0.88, metalness: 0.02 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#47301e', roughness: 0.90, metalness: 0.02 });
  const darkVoidMat = new THREE.MeshStandardMaterial({ color: '#1b1410', roughness: 0.96, metalness: 0.0 });
  const foliagePineMat = new THREE.MeshStandardMaterial({
    map: getLeafTexture('pine'), color: '#9ab58a', alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.90, metalness: 0.0,
  });
  const foliageOakMat = new THREE.MeshStandardMaterial({
    map: getLeafTexture('oak'), color: '#a8b87d', alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.90, metalness: 0.0,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    map: getBarkTexture('pine', 'color', { x: 1, y: 2 }), color: '#c4a890', roughness: 0.95, metalness: 0.0,
  });
  const wattleMat = new THREE.MeshStandardMaterial({ color: '#8c6e4b', roughness: 0.94, metalness: 0.0 });

  const haloRoot = new THREE.Group();
  root.add(haloRoot);

  // 3-mode hierarchy:
  // - 'vestiges': root only (strictly attested foundations/piles/dugouts)
  // - 'strict':   root + strictRoot (elevations strictly on attested footprints only)
  // - 'domaine':  root + strictRoot + domaineRoot (full living historic estate/village)
  const strictRoot = new THREE.Group();
  strictRoot.visible = false;
  root.add(strictRoot);

  const domaineRoot = new THREE.Group();
  domaineRoot.visible = false;
  root.add(domaineRoot);

  const anchoredObjects = []; // { group, x, z, yOff, isRestit, maxH, siteId, baseY }
  const drapedMeshes = []; // { mesh, geo, cx, cz, rotY, yOff, localXZ, siteId }
  const pirogueGroups = []; // exclues de la fusion statique pour permettre leur remplacement GLB par lakeDecor
  const extraDisposables = []; // matériaux propres à un site
  const extraExagUpdaters = [];
  const strictBuilders = [];
  const domaineBuilders = [];
  const anchor = (group, x, z, yOff = 0, parent = root) => {
    if (!useMerge && !group.userData?.pirogue) mergeGroupByMaterial(group);
    group.position.set(x, 0, z);
    parent.add(group);
    if (group.userData?.pirogue) pirogueGroups.push(group);
    const isRestit = parent === strictRoot || parent === domaineRoot;
    const boxMaxY = new THREE.Box3().setFromObject(group).max.y;
    const maxH = Number.isFinite(boxMaxY) && boxMaxY > 0.25 ? boxMaxY : (isRestit ? 8.8 : 2.2);
    anchoredObjects.push({ group, x, z, yOff, isRestit, maxH, siteId: nearestSiteId(x, z), baseY: 0 });
    return group;
  };
  const drape = (geo, mat, cx, cz, rotY = 0, yOff = 0.14, parent = root) => {
    const pos = geo.attributes.position;
    const localXZ = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      localXZ[i * 2] = pos.getX(i);
      localXZ[i * 2 + 1] = pos.getZ(i);
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(cx, 0, cz);
    m.rotation.y = rotY;
    parent.add(m);
    drapedMeshes.push({ mesh: m, geo, cx, cz, rotY, yOff, localXZ, siteId: nearestSiteId(cx, cz) });
    return m;
  };

  // Subtle golden ground halo (hidden automatically when Restitution hypothétique is ON)
  const addSiteHalo = (x, z, r) => {
    const g = new THREE.RingGeometry(r * 0.88, r, 64);
    g.rotateX(-Math.PI / 2);
    drape(g, beaconMat, x, z, 0, 0.22, haloRoot);
  };

  // Reusable estate prop helpers (Landes maritime pine, oak tree, woven wattle fence, stone well, Roman cart)
  const sharedGeos = [];
  const markSharedGeo = g => {
    g.userData.shared = true;
    sharedGeos.push(g);
    return g;
  };
  const rosettePlaneGeo = markSharedGeo(new THREE.PlaneGeometry(1, 1));
  const pineTrunkUnitGeo = markSharedGeo(new THREE.CylinderGeometry(0.14, 0.24, 1, 6));
  const oakTrunkUnitGeo = markSharedGeo(new THREE.CylinderGeometry(0.20, 0.32, 1, 6));

  const addLeafRosette = (g, r, cx, cy, cz, mat, seed) => {
    const w = r * 2.35, hCard = r * 1.45;
    for (let k = 0; k < 3; k++) {
      const card = new THREE.Mesh(rosettePlaneGeo, mat);
      card.scale.set(w, hCard, 1);
      card.position.set(cx, cy, cz);
      card.rotation.set(((k % 2) ? 0.32 : -0.26), seed + (k * Math.PI) / 3, 0);
      g.add(card);
    }
  };

  const makePineTree = (h = 7.5, seed = 1) => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(pineTrunkUnitGeo, barkMat);
    trunk.scale.set(1, h * 0.72, 1);
    trunk.position.y = h * 0.36;
    trunk.rotation.z = Math.sin(seed * 3.1) * 0.04;
    g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const r = (2.1 - i * 0.42) * (h / 7.5);
      addLeafRosette(
        g, r,
        Math.sin(seed + i * 2.2) * 0.55,
        h * (0.64 + i * 0.12),
        Math.cos(seed + i * 1.9) * 0.55,
        foliagePineMat,
        seed + i * 0.9
      );
    }
    return g;
  };

  const makeOakTree = (h = 6.0, seed = 1) => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(oakTrunkUnitGeo, barkMat);
    trunk.scale.set(1, h * 0.45, 1);
    trunk.position.y = h * 0.225;
    g.add(trunk);
    for (let i = 0; i < 4; i++) {
      const a = seed + i * 1.6;
      const r = (1.65 - (i === 3 ? 0.2 : 0)) * (h / 6.0);
      addLeafRosette(
        g, r,
        Math.cos(a) * (i === 3 ? 0 : 0.9),
        h * (0.52 + (i === 3 ? 0.18 : 0.04)),
        Math.sin(a) * (i === 3 ? 0 : 0.9),
        foliageOakMat,
        seed + i * 1.1
      );
    }
    return g;
  };

  const makeWattleFence = (len, h = 1.05) => {
    const g = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.10, h * 0.82, len), wattleMat);
    panel.position.y = h * 0.44;
    g.add(panel);
    const postGeo = markSharedGeo(new THREE.CylinderGeometry(0.06, 0.07, h, 5));
    const n = Math.max(2, Math.round(len / 1.8));
    for (let i = 0; i <= n; i++) {
      const p = new THREE.Mesh(postGeo, timberMat);
      p.position.set(0, h * 0.5, -len / 2 + (i / n) * len);
      g.add(p);
    }
    return g;
  };

  const makeStoneWell = () => {
    const g = new THREE.Group();
    const curb = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.90, 10), garlucheMat);
    curb.position.y = 0.45;
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.92, 10), darkVoidMat);
    hole.position.y = 0.46;
    g.add(curb, hole);
    const postGeo = markSharedGeo(new THREE.BoxGeometry(0.12, 1.55, 0.12));
    for (const sz of [-0.75, 0.75]) {
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(0, 1.35, sz);
      g.add(post);
    }
    const roofGeo = markSharedGeo(new THREE.BoxGeometry(1.15, 0.10, 1.95));
    for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(roofGeo, tileMat);
      r.position.set(sx * 0.42, 2.28, 0);
      r.rotation.z = -sx * 0.58;
      g.add(r);
    }
    return g;
  };

  const makeRomanCart = () => {
    const g = new THREE.Group();
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.32, 2.35), pineMat);
    bed.position.y = 0.85;
    g.add(bed);
    const wheelGeo = markSharedGeo(new THREE.CylinderGeometry(0.58, 0.58, 0.12, 12));
    wheelGeo.rotateZ(Math.PI / 2);
    for (const sx of [-0.82, 0.82]) {
      const w = new THREE.Mesh(wheelGeo, timberMat);
      w.position.set(sx, 0.58, 0);
      g.add(w);
    }
    const shaftGeo = markSharedGeo(new THREE.BoxGeometry(0.08, 0.08, 1.5));
    for (const sx of [-0.45, 0.45]) {
      const shaft = new THREE.Mesh(shaftGeo, timberMat);
      shaft.position.set(sx, 0.72, 1.75);
      g.add(shaft);
    }
    return g;
  };

  // Reusable Protohistoric / Bronze & Iron Age wattle-and-daub + reed-thatch dwelling
  const makeThatchHut = (len = 5.2, wid = 3.6, wallH = 1.85, roofH = 2.05, raisedY = 0) => {
    const g = new THREE.Group();
    const baseY = raisedY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(wid, wallH, len), plasterMat);
    body.position.y = baseY + wallH * 0.5;
    g.add(body);
    // Corner & side oak posts
    const pGeo = markSharedGeo(new THREE.CylinderGeometry(0.09, 0.11, wallH + 0.12, 6));
    for (const sx of [-wid / 2, wid / 2]) {
      for (const sz of [-len / 2, 0, len / 2]) {
        const p = new THREE.Mesh(pGeo, timberMat);
        p.position.set(sx, baseY + wallH * 0.5, sz);
        g.add(p);
      }
    }
    // Low timber doorway
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.38, 0.95), darkVoidMat);
    door.position.set(wid / 2 + 0.03, baseY + 0.70, 0);
    g.add(door);
    // Steep overhanging reed-thatch pitched roof
    const halfSpan = wid / 2 + 0.65;
    const slopeLen = Math.hypot(halfSpan, roofH);
    const slopeAng = Math.atan2(roofH, halfSpan);
    const rGeo = markSharedGeo(new THREE.BoxGeometry(slopeLen, 0.22, len + 1.35));
    for (const sx of [-1, 1]) {
      const rp = new THREE.Mesh(rGeo, thatchMat);
      rp.position.set(sx * halfSpan * 0.5, baseY + wallH + roofH * 0.5 - 0.05, 0);
      rp.rotation.z = -sx * slopeAng;
      g.add(rp);
    }
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, len + 1.4, 6), oakMat);
    ridge.rotation.x = Math.PI / 2;
    ridge.position.set(0, baseY + wallH + roofH, 0);
    g.add(ridge);
    // Wattle gable ends
    const gs = new THREE.Shape();
    gs.moveTo(-wid / 2, 0); gs.lineTo(wid / 2, 0); gs.lineTo(0, roofH - 0.1); gs.closePath();
    const gGeo = markSharedGeo(new THREE.ExtrudeGeometry(gs, { depth: 0.18, bevelEnabled: false }));
    for (const sz of [-1, 1]) {
      const gb = new THREE.Mesh(gGeo, wattleMat);
      gb.position.set(0, baseY + wallH, sz * (len / 2 - 0.09) - (sz > 0 ? 0.09 : 0));
      g.add(gb);
    }
    return g;
  };

  // Reusable raised timber granary on 4 stilts (grenier protohistorique)
  const makeStiltGranary = () => {
    const g = new THREE.Group();
    const stiltGeo = markSharedGeo(new THREE.CylinderGeometry(0.10, 0.12, 1.3, 6));
    for (const sx of [-1.0, 1.0]) {
      for (const sz of [-1.0, 1.0]) {
        const s = new THREE.Mesh(stiltGeo, oakMat);
        s.position.set(sx, 0.65, sz);
        g.add(s);
      }
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 2.6), pineMat);
    deck.position.y = 1.32;
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.45, 2.2), wattleMat);
    box.position.y = 2.12;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.45, 4), thatchMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.55;
    g.add(deck, box, roof);
    return g;
  };

  // Reusable wooden fish/hide drying rack & timber jetty
  const makeDryingRack = () => {
    const g = new THREE.Group();
    const pGeo = markSharedGeo(new THREE.CylinderGeometry(0.06, 0.07, 1.9, 5));
    for (const sz of [-1.4, 1.4]) {
      const p = new THREE.Mesh(pGeo, timberMat);
      p.position.set(0, 0.95, sz);
      g.add(p);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.1, 5), pineMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.y = 1.75;
    g.add(bar);
    return g;
  };

  const makeWoodJetty = (len = 8.5, wid = 2.1) => {
    const g = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(wid, 0.16, len), pineMat);
    deck.position.y = 0.85;
    g.add(deck);
    const pGeo = markSharedGeo(new THREE.CylinderGeometry(0.09, 0.11, 1.6, 6));
    for (let z = -len / 2 + 0.5; z <= len / 2; z += 2.2) {
      for (const sx of [-wid / 2 + 0.15, wid / 2 - 0.15]) {
        const p = new THREE.Mesh(pGeo, oakMat);
        p.position.set(sx, 0.65, z);
        g.add(p);
      }
    }
    return g;
  };

  // =========================================================================
  // 1. LOSA — Plan général Aquitania 2000 (Fig. 1, 2, 3):
  //    Fanum (11.70 × 9.45 m), Couloir tassé (22 m), Habitat (18 × 6 m),
  //    Voie principale ("Long Pont" 1, 30° E, 3 clusters de pieux + 2 ponts bois),
  //    Voie secondaire ("Long Pont" 2, 500 m amont, levée 7.5 m + pont 14 m / 27 pieux)
  // =========================================================================
  let losaMainPiles = 0, losaSecPiles = 0, losaSecDist = 0;
  {
    const fx = 4225, fz = -990;
    const ang = THREE.MathUtils.degToRad(30); // 30° E of N (Aquitania Fig. 1)
    const dx = Math.sin(ang), dz = -Math.cos(ang); // North-Northeast road direction
    const rxW = -Math.cos(ang), rzW = -Math.sin(ang); // West-Northwest perpendicular

    const fanum = new THREE.Group();
    const wallH = 0.75, wallT = 0.45;
    const outerW = 11.70, outerD = 9.45; // E-W × N-S

    // Natural alios foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(outerW + 1.0, 0.42, outerD + 1.0), oakMat);
    plinth.position.y = 0.14;
    fanum.add(plinth);

    // Outer gallery walls built of garluche blocks (with 2.70 m east entrance vestibule)
    const nWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, wallH, wallT), garlucheMat);
    nWall.position.set(0, wallH * 0.5 + 0.28, -outerD / 2);
    const sWall = nWall.clone();
    sWall.position.z = outerD / 2;
    const wWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, outerD), garlucheMat);
    wWall.position.set(-outerW / 2, wallH * 0.5 + 0.28, 0);
    const eSeg = (outerD - 2.70) / 2;
    const eWallN = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, eSeg), garlucheMat);
    eWallN.position.set(outerW / 2, wallH * 0.5 + 0.28, -outerD / 2 + eSeg / 2);
    const eWallS = eWallN.clone();
    eWallS.position.z = outerD / 2 - eSeg / 2;
    const vestN = new THREE.Mesh(new THREE.BoxGeometry(2.2, wallH * 0.82, wallT), garlucheMat);
    vestN.position.set(outerW / 2 + 1.1, wallH * 0.41 + 0.28, -1.35);
    const vestS = vestN.clone();
    vestS.position.z = 1.35;
    fanum.add(nWall, sWall, wWall, eWallN, eWallS, vestN, vestS);

    // Dressed garluche stone blocks along top of ruined walls for authentic submerged texture
    const blkGeo = markSharedGeo(new THREE.BoxGeometry(0.68, 0.28, 0.50));
    for (let bx = -5.2; bx <= 5.2; bx += 1.05) {
      const b1 = new THREE.Mesh(blkGeo, garlucheMat);
      b1.position.set(bx, wallH + 0.34, -outerD / 2);
      b1.rotation.y = (Math.sin(bx * 3.1) * 0.08);
      const b2 = b1.clone(); b2.position.z = outerD / 2;
      fanum.add(b1, b2);
    }

    // Imported pale limestone corner quoins
    const quoinGeo = markSharedGeo(new THREE.BoxGeometry(0.76, wallH + 0.12, 0.76));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const q = new THREE.Mesh(quoinGeo, limeMat);
        q.position.set(sx * outerW / 2, wallH * 0.5 + 0.30, sz * outerD / 2);
        fanum.add(q);
      }
    }

    // Central square cella (2.60 × 2.60 m interior -> 3.50 m outer)
    const cW = 3.50, cH = 1.10;
    const cN = new THREE.Mesh(new THREE.BoxGeometry(cW, cH, wallT), garlucheMat);
    cN.position.set(-0.35, cH * 0.5 + 0.28, -cW / 2);
    const cS = cN.clone(); cS.position.z = cW / 2;
    const cWll = new THREE.Mesh(new THREE.BoxGeometry(wallT, cH, cW), garlucheMat);
    cWll.position.set(-0.35 - cW / 2, cH * 0.5 + 0.28, 0);
    const cEN = new THREE.Mesh(new THREE.BoxGeometry(wallT, cH, 1.05), garlucheMat);
    cEN.position.set(-0.35 + cW / 2, cH * 0.5 + 0.28, -1.22);
    const cES = cEN.clone(); cES.position.z = 1.22;
    fanum.add(cN, cS, cWll, cEN, cES);

    anchor(fanum, fx, fz, -0.2);
    addSiteHalo(fx, fz, 15);

    // Organic compacted sandy-gravel Roman road (feathered edges & wheel ruts, no flat CAD rectangle)
    const roadAxisX = fx + rxW * 20.0, roadAxisZ = fz + rzW * 20.0;
    const corridorGeo = new THREE.PlaneGeometry(16.5, 68.0, 12, 32);
    corridorGeo.rotateX(-Math.PI / 2);
    drape(corridorGeo, roadMat, roadAxisX, roadAxisZ, -ang, 0.12);

    // Village habitat west of the road corridor (16 m NGF / -5 m):
    // 2 parallel rows of small stakes (18 m long × 6 m apart, CRESS) + Losa storage dolia
    const habX = roadAxisX + rxW * 20.0, habZ = roadAxisZ + rzW * 20.0;
    const habGrp = new THREE.Group();
    habGrp.rotation.y = -ang;
    const stakeGeo = markSharedGeo(new THREE.CylinderGeometry(0.08, 0.10, 1.35, 5));
    const habFloor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 18.4), oakMat);
    habFloor.position.y = 0.08;
    habGrp.add(habFloor);
    for (let s = -9; s <= 9; s += 1.2) {
      for (const side of [-3.0, 3.0]) {
        const st = new THREE.Mesh(stakeGeo, pineMat);
        st.position.set(side, 0.65, s);
        habGrp.add(st);
      }
    }
    // Iconic Losa pitch/resin storage jars (dolia)
    const doliaGeo = markSharedGeo(new THREE.CylinderGeometry(0.42, 0.28, 0.95, 10));
    for (const [jx, jz] of [[-1.2, -4.5], [1.4, -2.0], [-0.8, 3.5], [1.1, 5.2]]) {
      const jar = new THREE.Mesh(doliaGeo, clayMat);
      jar.position.set(jx, 0.55, jz);
      habGrp.add(jar);
    }
    anchor(habGrp, habX, habZ, -0.05);

    // -----------------------------------------------------------------------
    // HYPOTHETICAL RESTITUTION — Realistic Gallo-Roman Estate & Sanctuary
    // (Fanum with mitered tegulae roof & téménos enclosure + U-shaped Losa
    //  property courtyard with veranda domus, resin workshop, granary,
    //  wattle fences, stone well, Roman cart, and Landes pines/oaks)
    // -----------------------------------------------------------------------
    {
      // Helper: Detailed Gallo-Roman timber-framed house with veranda porch, shutters & chimney
      const buildGalloHouse = (len, wid, wallH = 2.65, roofH = 1.95, opts = {}) => {
        const { veranda = false, chimney = false, openFront = false } = opts;
        const hg = new THREE.Group();

        // Dressed garluche stone plinth
        const plinthB = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.35, 0.42, len + 0.35), garlucheMat);
        plinthB.position.y = 0.21;
        hg.add(plinthB);

        if (!openFront) {
          const body = new THREE.Mesh(new THREE.BoxGeometry(wid, wallH, len), plasterMat);
          body.position.y = wallH * 0.5 + 0.32;
          hg.add(body);
        } else {
          // Open-sided timber lean-to / resin workshop with back & end walls
          const backW = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH, len), plasterMat);
          backW.position.set(-wid / 2 + 0.12, wallH * 0.5 + 0.32, 0);
          hg.add(backW);
          for (const sz of [-1, 1]) {
            const endW = new THREE.Mesh(new THREE.BoxGeometry(wid, wallH, 0.24), plasterMat);
            endW.position.set(0, wallH * 0.5 + 0.32, sz * (len / 2 - 0.12));
            hg.add(endW);
          }
        }

        // Exposed oak timber framing (posts, wall plates, and diagonal corner braces)
        const postGeo = markSharedGeo(new THREE.BoxGeometry(0.18, wallH + 0.12, 0.18));
        const nBays = Math.max(2, Math.round(len / 3.2));
        for (let bi = 0; bi <= nBays; bi++) {
          const pz = -len / 2 + (bi / nBays) * len;
          for (const sx of [-1, 1]) {
            const p = new THREE.Mesh(postGeo, timberMat);
            p.position.set(sx * (wid / 2 + 0.02), wallH * 0.5 + 0.32, pz);
            hg.add(p);
          }
        }
        const plateGeo = markSharedGeo(new THREE.BoxGeometry(0.22, 0.20, len + 0.35));
        for (const sx of [-1, 1]) {
          const pl = new THREE.Mesh(plateGeo, timberMat);
          pl.position.set(sx * (wid / 2 + 0.02), wallH + 0.36, 0);
          hg.add(pl);
        }

        if (!openFront) {
          // Recessed arched/timber doorway + shuttered windows facing the courtyard (+X)
          const door = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.95, 1.30), darkVoidMat);
          door.position.set(wid / 2 + 0.04, 1.28, 0);
          const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 1.65), timberMat);
          lintel.position.set(wid / 2 + 0.05, 2.30, 0);
          hg.add(door, lintel);

          const winSpacing = Math.max(2.6, len / (nBays + 0.2));
          for (let wz = -len * 0.34; wz <= len * 0.35; wz += winSpacing) {
            if (Math.abs(wz) < 1.4) continue;
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.68), darkVoidMat);
            win.position.set(wid / 2 + 0.04, 1.72, wz);
            hg.add(win);
            for (const sw of [-0.46, 0.46]) {
              const shut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.24), shutterMat);
              shut.position.set(wid / 2 + 0.06, 1.72, wz + sw);
              hg.add(shut);
            }
          }
        }

        // Covered front colonnade veranda (galerie de façade) facing the courtyard
        if (veranda) {
          const vDepth = 2.1, vH = 2.15;
          const vDeck = new THREE.Mesh(new THREE.BoxGeometry(vDepth, 0.28, len + 0.2), pineMat);
          vDeck.position.set(wid / 2 + vDepth * 0.5, 0.16, 0);
          hg.add(vDeck);
          const vPostGeo = markSharedGeo(new THREE.CylinderGeometry(0.10, 0.12, vH, 6));
          for (let bi = 0; bi <= nBays; bi++) {
            const pz = -len / 2 + (bi / nBays) * len;
            const vp = new THREE.Mesh(vPostGeo, timberMat);
            vp.position.set(wid / 2 + vDepth - 0.15, 0.30 + vH * 0.5, pz);
            hg.add(vp);
          }
          const vBeam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, len + 0.3), timberMat);
          vBeam.position.set(wid / 2 + vDepth - 0.15, 0.30 + vH + 0.06, 0);
          hg.add(vBeam);
          const vSlope = Math.hypot(vDepth + 0.45, 0.65);
          const vRoof = new THREE.Mesh(new THREE.BoxGeometry(vSlope, 0.12, len + 0.8), tileMat);
          vRoof.position.set(wid / 2 + vDepth * 0.5 + 0.12, 0.30 + vH + 0.32, 0);
          vRoof.rotation.z = -Math.atan2(0.65, vDepth + 0.45);
          hg.add(vRoof);
        }

        // Pitched terracotta tegulae roof with overhanging eaves & ridge tiles
        const overhangX = 0.62, overhangZ = 0.72;
        const halfSpan = wid / 2 + overhangX;
        const slopeLen = Math.hypot(halfSpan, roofH);
        const slopeAng = Math.atan2(roofH, halfSpan);
        const roofPanelGeo = markSharedGeo(new THREE.BoxGeometry(slopeLen, 0.15, len + overhangZ * 2));
        for (const sx of [-1, 1]) {
          const panel = new THREE.Mesh(roofPanelGeo, tileMat);
          panel.position.set(sx * halfSpan * 0.5, wallH + 0.36 + roofH * 0.5, 0);
          panel.rotation.z = -sx * slopeAng;
          hg.add(panel);
        }
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.24, len + overhangZ * 2 + 0.12), tileRidgeMat);
        ridge.position.set(0, wallH + 0.42 + roofH, 0);
        hg.add(ridge);

        // Triangular lime-plastered gables with timber collar beams
        const gableShape = new THREE.Shape();
        gableShape.moveTo(-wid / 2, 0);
        gableShape.lineTo(wid / 2, 0);
        gableShape.lineTo(0, roofH);
        gableShape.closePath();
        const gableGeo = markSharedGeo(new THREE.ExtrudeGeometry(gableShape, { depth: 0.22, bevelEnabled: false }));
        for (const sz of [-1, 1]) {
          const gb = new THREE.Mesh(gableGeo, plasterMat);
          gb.position.set(0, wallH + 0.34, sz * (len / 2 - 0.11) - (sz > 0 ? 0.11 : 0));
          hg.add(gb);
        }

        if (chimney) {
          const ch = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.55, 0.75), garlucheMat);
          ch.position.set(-wid * 0.18, wallH + roofH + 0.25, -len * 0.22);
          const chCap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.92), tileRidgeMat);
          chCap.position.set(-wid * 0.18, wallH + roofH + 1.05, -len * 0.22);
          hg.add(ch, chCap);
        }
        return hg;
      };

      strictBuilders.push(() => {
        // A) Fanum of Losa — True mitered hipped ambulatory roof + cella tower
        const fRest = new THREE.Group();
      const cellaX = -0.35;
      const cellaBaseY = 1.32, cellaUpperH = 4.15;

      const cellaTower = new THREE.Mesh(new THREE.BoxGeometry(cW, cellaUpperH, cW), plasterMat);
      cellaTower.position.set(cellaX, cellaBaseY + cellaUpperH * 0.5, 0);
      fRest.add(cellaTower);

      // Limestone corner pilasters & molded cornice on cella tower
      const pilGeo = markSharedGeo(new THREE.BoxGeometry(0.32, cellaUpperH + 0.12, 0.32));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pil = new THREE.Mesh(pilGeo, limeMat);
          pil.position.set(cellaX + sx * (cW * 0.5), cellaBaseY + cellaUpperH * 0.5, sz * (cW * 0.5));
          fRest.add(pil);
        }
      }
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(cW + 0.42, 0.22, cW + 0.42), limeMat);
      cornice.position.set(cellaX, cellaBaseY + cellaUpperH + 0.04, 0);
      fRest.add(cornice);

      // Cella east doorway & high clerestory windows
      const cellaDoor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 1.30), darkVoidMat);
      cellaDoor.position.set(cellaX + cW * 0.5 + 0.02, 1.55, 0);
      fRest.add(cellaDoor);
      for (const sz of [-1, 1]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.58, 0.16), darkVoidMat);
        win.position.set(cellaX, cellaBaseY + cellaUpperH - 0.85, sz * (cW * 0.5 + 0.02));
        fRest.add(win);
      }

      // Pyramidal Roman terracotta tile roof atop the cella tower
      const pyrGeo = new THREE.ConeGeometry(cW * 0.94, 2.05, 4);
      pyrGeo.rotateY(Math.PI / 4);
      const cellaRoof = new THREE.Mesh(pyrGeo, tileMat);
      cellaRoof.position.set(cellaX, cellaBaseY + cellaUpperH + 1.12, 0);
      fRest.add(cellaRoof);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), tileRidgeMat);
      finial.position.set(cellaX, cellaBaseY + cellaUpperH + 2.20, 0);
      fRest.add(finial);

      // Ambulatory gallery limestone columns with capitals & architrave beams
      const colH = 1.95, colY = wallH + 0.28 + colH * 0.5;
      const colGeo = markSharedGeo(new THREE.CylinderGeometry(0.16, 0.19, colH, 10));
      const capGeo = markSharedGeo(new THREE.BoxGeometry(0.46, 0.16, 0.46));
      const addCol = (cx, cz) => {
        const c = new THREE.Mesh(colGeo, limeMat);
        c.position.set(cx, colY, cz);
        const cap = new THREE.Mesh(capGeo, limeMat);
        cap.position.set(cx, colY + colH * 0.5 + 0.04, cz);
        fRest.add(c, cap);
      };
      for (let bx = -outerW / 2; bx <= outerW / 2 + 0.01; bx += outerW / 4) {
        addCol(bx, -outerD / 2);
        addCol(bx, outerD / 2);
      }
      for (let bz = -outerD / 2 + outerD / 3; bz < outerD / 2 - 0.1; bz += outerD / 3) {
        addCol(-outerW / 2, bz);
        if (Math.abs(bz) > 1.2) addCol(outerW / 2, bz);
      }
      const beamY = wallH + 0.28 + colH + 0.18;
      const bNS = new THREE.Mesh(new THREE.BoxGeometry(outerW + 0.45, 0.24, 0.34), timberMat);
      bNS.position.set(0, beamY, -outerD / 2);
      const bNS2 = bNS.clone(); bNS2.position.z = outerD / 2;
      const bEW = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, outerD + 0.45), timberMat);
      bEW.position.set(-outerW / 2, beamY, 0);
      const bEW2 = bEW.clone(); bEW2.position.x = outerW / 2;
      fRest.add(bNS, bNS2, bEW, bEW2);

      // True mitered 4-sided hipped ambulatory gallery roof (zero overlapping corners!)
      const skirtGeo = makeHippedRoofSkirt(outerW + 1.35, outerD + 1.35, cW + 0.12, cW + 0.12, beamY + 0.05, beamY + 1.32, cellaX);
      const skirtMesh = new THREE.Mesh(skirtGeo, tileMat);
      fRest.add(skirtMesh);

      // East entrance vestibule columns, stone steps & gabled porch roof
      const porchX = outerW / 2 + 1.15;
      addCol(outerW / 2 + 2.15, -1.35);
      addCol(outerW / 2 + 2.15, 1.35);
      for (let st = 0; st < 2; st++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 2.75), limeMat);
        step.position.set(outerW / 2 + 2.55 + st * 0.48, 0.24 - st * 0.14, 0);
        fRest.add(step);
      }
      const pSlopeLen = Math.hypot(1.88, 0.96);
      const pTilt = Math.atan2(0.96, 1.88);
      const pRoofGeo = markSharedGeo(new THREE.BoxGeometry(2.85, 0.14, pSlopeLen));
      for (const sz of [-1, 1]) {
        const pr = new THREE.Mesh(pRoofGeo, tileMat);
        pr.position.set(porchX + 0.15, beamY + 0.56, sz * 0.88);
        pr.rotation.x = sz * pTilt;
        fRest.add(pr);
      }
      const pRidge = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.20, 0.22), tileRidgeMat);
      pRidge.position.set(porchX + 0.15, beamY + 1.06, 0);
      fRest.add(pRidge);

      // Strict mode: ONLY the attested Fanum elevation & main 18 × 6 m house
      anchor(fRest, fx, fz, -0.2, strictRoot);
      const mainHouse = buildGalloHouse(17.6, 5.8, 2.75, 2.05, { veranda: true, chimney: true });
      mainHouse.rotation.y = -ang;
      anchor(mainHouse, habX, habZ, -0.05, strictRoot);
      });

      domaineBuilders.push(() => {
      // Sacred stone altar (ara) & low garluche téménos enclosure wall (Domaine mode only)
      const fDom = new THREE.Group();
      const altar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 0.85), limeMat);
      altar.position.set(outerW / 2 + 5.2, 0.52, 0);
      const altarCap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.16, 1.02), limeMat);
      altarCap.position.set(outerW / 2 + 5.2, 1.10, 0);
      fDom.add(altar, altarCap);

      const temW = 24.5, temD = 19.5, temH = 0.95;
      const tN = new THREE.Mesh(new THREE.BoxGeometry(temW, temH, 0.36), garlucheMat);
      tN.position.set(1.5, temH * 0.5, -temD / 2);
      const tS = tN.clone(); tS.position.z = temD / 2;
      const tW = new THREE.Mesh(new THREE.BoxGeometry(0.36, temH, temD), garlucheMat);
      tW.position.set(1.5 - temW / 2, temH * 0.5, 0);
      const tE1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, temH, temD * 0.36), garlucheMat);
      tE1.position.set(1.5 + temW / 2, temH * 0.5, -temD * 0.32);
      const tE2 = tE1.clone(); tE2.position.z = temD * 0.32;
      fDom.add(tN, tS, tW, tE1, tE2);

      // Domaine mode: sanctuary téménos, forecourt, U-shaped courtyard, wings, fences, well, cart & trees
      anchor(fDom, fx, fz, -0.2, domaineRoot);
      const temYardGeo = new THREE.PlaneGeometry(29.0, 24.0, 10, 10);
      temYardGeo.rotateX(-Math.PI / 2);
      drape(temYardGeo, yardMat, fx + 1.5, fz, 0, 0.08, domaineRoot);

      const yardCenterX = habX - rxW * 8.0, yardCenterZ = habZ - rzW * 8.0;
      const estYardGeo = new THREE.PlaneGeometry(26.0, 44.0, 12, 16);
      estYardGeo.rotateX(-Math.PI / 2);
      drape(estYardGeo, yardMat, yardCenterX, yardCenterZ, -ang, 0.09, domaineRoot);

      const southWing = buildGalloHouse(10.5, 5.0, 2.30, 1.65, { openFront: true });
      southWing.rotation.y = -ang + Math.PI * 0.5;
      anchor(southWing, yardCenterX - dx * 15.5 + rxW * 1.5, yardCenterZ - dz * 15.5 + rzW * 1.5, -0.05, domaineRoot);

      const northWing = buildGalloHouse(9.2, 4.8, 2.35, 1.68, { chimney: false });
      northWing.rotation.y = -ang - Math.PI * 0.5;
      anchor(northWing, yardCenterX + dx * 15.2 + rxW * 1.2, yardCenterZ + dz * 15.2 + rzW * 1.2, -0.05, domaineRoot);

      const fenceGrp = new THREE.Group();
      fenceGrp.rotation.y = -ang;
      const fFrontS = makeWattleFence(10.5);
      fFrontS.position.set(10.5, 0, 9.2);
      const fFrontN = makeWattleFence(10.5);
      fFrontN.position.set(10.5, 0, -9.2);
      for (const gz of [-3.6, 3.6]) {
        const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.1, 6), timberMat);
        gp.position.set(10.5, 1.05, gz);
        fenceGrp.add(gp);
      }
      const fBackS = makeWattleFence(7.0);
      fBackS.position.set(-8.5, 0, 12.2);
      const fBackN = makeWattleFence(7.0);
      fBackN.position.set(-8.5, 0, -12.2);
      fenceGrp.add(fFrontS, fFrontN, fBackS, fBackN);
      anchor(fenceGrp, yardCenterX, yardCenterZ, -0.02, domaineRoot);

      const well = makeStoneWell();
      well.rotation.y = -ang + 0.35;
      anchor(well, yardCenterX - rxW * 1.5 + dx * 1.5, yardCenterZ - rzW * 1.5 + dz * 1.5, -0.02, domaineRoot);

      const cart = makeRomanCart();
      cart.rotation.y = -ang - 0.55;
      anchor(cart, yardCenterX - dx * 7.5 - rxW * 2.5, yardCenterZ - dz * 7.5 - rzW * 2.5, 0.0, domaineRoot);

      const treeSpecs = [
        [habX + rxW * 9.5 + dx * 10.5, habZ + rzW * 9.5 + dz * 10.5, 8.2, 'pine', 1.2],
        [habX + rxW * 11.0 - dx * 6.0, habZ + rzW * 11.0 - dz * 6.0, 6.8, 'oak', 2.4],
        [habX + rxW * 8.5 - dx * 17.5, habZ + rzW * 8.5 - dz * 17.5, 7.6, 'pine', 3.7],
        [habX - rxW * 14.0 - dx * 22.0, habZ - rzW * 14.0 - dz * 22.0, 6.2, 'oak', 4.9],
        [fx - 13.5, fz - 11.0, 8.5, 'pine', 5.3],
        [fx - 12.0, fz + 12.5, 7.2, 'pine', 6.1],
        [fx + 14.5, fz - 12.0, 6.5, 'oak', 7.4],
        [fx + 16.0, fz + 10.5, 7.8, 'pine', 8.2],
      ];
      for (const [tx, tz, th, kind, seed] of treeSpecs) {
        const tree = kind === 'pine' ? makePineTree(th, seed) : makeOakTree(th, seed);
        anchor(tree, tx, tz, -0.1, domaineRoot);
      }
      });
    }

    // Voie Romaine Principale ("Long Pont" 1, Fig. 1 p. 212) — bande de pieux ≤ 4 m (offsets -1,7..+1,7 m) :
    // Effectif attesté : 25 pieux sur 0–12 m + 10 (pont 1) + 63 sur 20–41 m + 20 (pont 2) + 43 sur 62–80 m = 161 pieux
    const lpStartX = roadAxisX + dx * 26.0, lpStartZ = roadAxisZ + dz * 26.0;
    const pileGeo = markSharedGeo(new THREE.CylinderGeometry(0.13, 0.15, 2.3, 6));
    const bridgeDeckGeo = markSharedGeo(new THREE.BoxGeometry(4.0, 0.20, 1.4));
    const fascineGeo = markSharedGeo(new THREE.CylinderGeometry(0.14, 0.14, 3.9, 6));
    fascineGeo.rotateZ(Math.PI / 2);

    extraDisposables.push(lateWoodMat, coinMat, zoneMat, occMat);

    const pushRow = (s, offsets, isBridge, deckY = 1.55) => {
      const seg = new THREE.Group();
      seg.rotation.y = -ang;
      for (const side of offsets) {
        const pile = new THREE.Mesh(pileGeo, oakMat);
        pile.position.set(side, 0.55, 0);
        seg.add(pile);
      }
      if (isBridge) {
        const deck = new THREE.Mesh(bridgeDeckGeo, pineMat);
        deck.position.set(0, deckY, 0);
        seg.add(deck);
      } else {
        const log = new THREE.Mesh(fascineGeo, pineMat);
        log.position.set(0, 1.15, 0);
        seg.add(log);
      }
      anchor(seg, lpStartX + dx * s, lpStartZ + dz * s, -0.35);
      return offsets.length;
    };

    // 0–12 m : 25 pieux (5 rangées × 4 + 1 rangée × 5)
    for (let r = 0; r < 6; r++) losaMainPiles += pushRow(r * 2.4, r === 5 ? [-1.7, -0.85, 0, 0.85, 1.7] : [-1.7, -0.55, 0.55, 1.7], false);
    // 12–20 m : pont bois 1 (5 travées × 2 pieux = 10 pieux)
    for (let r = 0; r < 5; r++) losaMainPiles += pushRow(13.3 + r * 1.35, [-1.6, 1.6], true);
    // 20–41 m : 63 pieux (15 rangées × 4 + 1 rangée × 3)
    for (let r = 0; r < 16; r++) losaMainPiles += pushRow(20.0 + r * 1.4, r === 15 ? [-1.6, 0, 1.6] : [-1.7, -0.55, 0.55, 1.7], false);
    // 41–62 m : pont bois 2 (10 travées × 2 pieux = 20 pieux)
    for (let r = 0; r < 10; r++) losaMainPiles += pushRow(42.5 + r * 1.9, [-1.6, 1.6], true);
    // 62–80 m : 43 pieux (10 rangées × 4 + 1 rangée × 3)
    for (let r = 0; r < 11; r++) losaMainPiles += pushRow(62.0 + r * 1.8, r === 10 ? [-1.6, 0, 1.6] : [-1.7, -0.55, 0.55, 1.7], false);

    // Northern approach causeway (15 m wide feathered sandy-gravel embankment with timber edge kerbs, 84 m -> 142 m)
    const northRoadGeo = new THREE.PlaneGeometry(14.8, 60.0, 10, 26);
    northRoadGeo.rotateX(-Math.PI / 2);
    drape(northRoadGeo, roadMat, lpStartX + dx * 112.0, lpStartZ + dz * 112.0, -ang, 0.20);
    const kerbGeo = markSharedGeo(new THREE.CylinderGeometry(0.14, 0.14, 10.5, 6));
    kerbGeo.rotateX(Math.PI / 2);
    for (let s = 88; s <= 134; s += 11.5) {
      const kg = new THREE.Group();
      kg.rotation.y = -ang;
      for (const side of [-4.6, 4.6]) {
        const k = new THREE.Mesh(kerbGeo, oakMat);
        k.position.set(side, 0.16, 0);
        kg.add(k);
      }
      anchor(kg, lpStartX + dx * s, lpStartZ + dz * s, 0.02);
    }

    domaineBuilders.push(() => {
    // 3 pirogues gallo-romaines à fond arrondi près du Long Pont (Hypothèse [H] -> domaineRoot uniquement)
    for (const [along, side, len, rot] of [[24, 9, 7.64, 0.35], [31, 13, 6.87, -0.7], [38, -10, 6.58, 1.15]]) {
      const p = makePirogue(len, 0.72, 0.50, pineMat, oakMat, {
        species: 'pin', hull: 'round', ribs: 3, pegs: true, modelHint: 'pirogue_galloromaine_pin_arrondie',
      });
      p.rotation.y = rot;
      anchor(p, lpStartX + dx * along + rxW * side, lpStartZ + dz * along + rzW * side, 0.05, domaineRoot);
    }

    // Souches parmi les ruines de Losa (Hypothèse [H] : village détruit avant immersion ~Ve s.)
    const losaStumpGeo = markSharedGeo(new THREE.CylinderGeometry(0.24, 0.42, 0.95, 7));
    for (const [ox, oz, tilt] of [
      [-8, -7, 0.08], [9, 6, -0.06], [14, -5, 0.05], [-13, 8, -0.09],
      [-26, -12, 0.07], [-32, 4, -0.05], [-19, 14, 0.09], [-4, -14, -0.04],
    ]) {
      const st = new THREE.Group();
      const sm = new THREE.Mesh(losaStumpGeo, oakMat);
      sm.position.y = 0.45;
      sm.rotation.z = tilt;
      st.add(sm);
      anchor(st, fx + ox, fz + oz, -0.08, domaineRoot);
    }
    });

    // Voie Secondaire ("Long Pont" 2, 500 m en amont dans le lit noyé de la Gourgue, IIIe s. ap. J.-C.) :
    // Remblai ~7–8 m de large × ~2 m de haut + travée bois de 14 m sur exactement 27 pieux (caractère plus tardif)
    const secX = fx + 490, secZ = fz - 90;
    losaSecDist = Math.round(Math.hypot(secX - fx, secZ - fz));
    const secAng = THREE.MathUtils.degToRad(-25);
    const sdx = Math.sin(secAng), sdz = -Math.cos(secAng);
    const secLogGeo = markSharedGeo(new THREE.CylinderGeometry(0.15, 0.15, 7.6, 6));
    secLogGeo.rotateZ(Math.PI / 2);
    const secPileGeo = markSharedGeo(new THREE.CylinderGeometry(0.12, 0.14, 2.75, 6));

    // 9 palées espacées de 1,75 m × 3 pieux = exactement 27 pieux sous la travée de 14 m (s = -7..+7)
    for (let i = 0; i < 9; i++) {
      const s = -7.0 + i * 1.75;
      const seg = new THREE.Group();
      seg.rotation.y = -secAng;
      for (const side of [-3.0, 0, 3.0]) {
        const pile = new THREE.Mesh(secPileGeo, lateWoodMat);
        pile.position.set(side, 1.15, 0);
        seg.add(pile);
        losaSecPiles++;
      }
      const deckSeg = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 1.85), lateWoodMat);
      deckSeg.position.y = 2.25;
      seg.add(deckSeg);
      anchor(seg, secX + sdx * s, secZ + sdz * s, -0.2);
    }
    // Remblais d'approche (~7,5 m large × ~2,0 m haut) en amont et aval de la travée
    for (const dir of [-1, 1]) {
      for (let dist = 9.5; dist <= 29; dist += 3.2) {
        const s = dir * dist;
        const seg = new THREE.Group();
        seg.rotation.y = -secAng;
        const embBot = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.1, 3.3), clayMat);
        embBot.position.y = 0.55;
        const embTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 3.3), lateWoodMat);
        embTop.position.y = 1.55;
        const log = new THREE.Mesh(secLogGeo, lateWoodMat);
        log.position.y = 2.02;
        seg.add(embBot, embTop, log);
        anchor(seg, secX + sdx * s, secZ + sdz * s, -0.2);
      }
    }
    // Repère discret du dépôt monétaire IIIe s. (48 monnaies dont ~94 % d'antoniniens) au pied de la travée
    {
      const coins = new THREE.Group();
      const coinGeo = markSharedGeo(new THREE.CylinderGeometry(0.10, 0.10, 0.03, 8));
      for (let c = 0; c < 8; c++) {
        const cm = new THREE.Mesh(coinGeo, coinMat);
        cm.position.set(3.8 + (c % 3) * 0.22, 0.15, ((c / 3) | 0) * 0.24);
        coins.add(cm);
      }
      anchor(coins, secX, secZ, -0.15);
    }
  }

  // =========================================================================
  // 2. L'ESTEY DU LARGE — Enceinte elliptique (~80 × 65 m, > 3 000 m²) sur pente vers la Gourgue
  //    Sources : Univ. Bordeaux-Montaigne (palissade, assise, pièce ouest, dalle de forge),
  //    tourismelandes (chaîne du fer), vvanat (30 000 tessons).
  //    root = attesté · strictRoot = restitution sur emprises attestées · domaineRoot = hypothèses
  // =========================================================================
  {
    const ex = 3150, ez = -985;
    const A = 40, B = 32.5;      // demi-axes : 80 m le long des courbes, 65 m dans la pente
    const GAP = 2.75;            // 2,50 à 3 m entre les deux rangées
    const hash = k => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

    // Sens de la pente mesuré sur la bathymétrie réelle (v = vers le lit de la Gourgue)
    const gdx = sampleRawDepthAt(ex + 30, ez) - sampleRawDepthAt(ex - 30, ez);
    const gdz = sampleRawDepthAt(ex, ez + 30) - sampleRawDepthAt(ex, ez - 30);
    const gl = Math.hypot(gdx, gdz) || 1;
    const vx = gdx / gl, vz = gdz / gl;
    const ux = -vz, uz = vx;     // le long des courbes de niveau (grand axe)
    const yawOf = (dx, dz) => Math.atan2(-dz, dx);

    // Point de l'ellipse (rétrécie de `inset` m) + tangente, normale extérieure et exposition à la rivière
    const ring = (t, inset = 0) => {
      const a = A - inset, b = B - inset;
      const lx = Math.cos(t) * a, lz = Math.sin(t) * b;
      let tx = -Math.sin(t) * a, tz = Math.cos(t) * b;
      const tl = Math.hypot(tx, tz); tx /= tl; tz /= tl;
      let nx = Math.cos(t) * b, nz = Math.sin(t) * a;
      const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      return {
        x: ex + ux * lx + vx * lz, z: ez + uz * lx + vz * lz,
        tx: ux * tx + vx * tz, tz: uz * tx + vz * tz,
        nx: ux * nx + vx * nz, nz: uz * nx + vz * nz,
        river: Math.sin(t),
      };
    };
    const tFacing = (dx, dz) => {
      let best = 0, bestDot = -2;
      for (let i = 0; i < 360; i++) {
        const t = (i / 360) * Math.PI * 2, p = ring(t);
        const d = p.nx * dx + p.nz * dz;
        if (d > bestDot) { bestDot = d; best = t; }
      }
      return best;
    };
    const tWest = tFacing(-1, 0);
    const angDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

    const sherdMat = new THREE.MeshStandardMaterial({ color: '#9a5b3b', roughness: 0.9, metalness: 0.0 });
    const slagMat = new THREE.MeshStandardMaterial({ color: '#3f2c20', roughness: 1.0, metalness: 0.08 });
    const charcoalMat = new THREE.MeshStandardMaterial({ color: '#221a15', roughness: 1.0, metalness: 0.0 });
    const embankMat = new THREE.MeshStandardMaterial({ color: '#7d6849', roughness: 0.98, metalness: 0.0 });
    const sandLayerMat = new THREE.MeshStandardMaterial({ color: '#c8b48a', roughness: 0.98, metalness: 0.0 });
    const archLayerMat = new THREE.MeshStandardMaterial({ color: '#3d2c1f', roughness: 0.98, metalness: 0.0 });
    extraDisposables.push(sherdMat, slagMat, charcoalMat, embankMat, sandLayerMat, archLayerMat);

    // --- Terrassement sous l'assise (bande elliptique drapée sur le fond)
    {
      const g = new THREE.RingGeometry(1 - (GAP + 3) / A, 1 + 3 / A, 120, 2);
      g.rotateX(-Math.PI / 2);
      g.scale(A, 1, B);
      // local +z de drape = −v : la géométrie est symétrique, seule l'orientation compte
      drape(g, embankMat, ex, ez, yawOf(ux, uz), 0.06);
    }

    // --- Assise en troncs de pin Ø 20–27 cm, deux couches : // courbes (dessous) puis ⟂ pente (dessus)
    const logGeos = [0.10, 0.12, 0.135].map(r => {
      const lg = markSharedGeo(new THREE.CylinderGeometry(r, r, 3.4, 7));
      lg.rotateZ(Math.PI / 2);
      return lg;
    });
    const SEG = 48;
    for (let i = 0; i < SEG; i++) {
      const t = (i / SEG) * Math.PI * 2;
      const c = ring(t, GAP / 2);
      const facing = Math.max(0, c.river);           // 1 face à la rivière, 0 côté terre
      const perLayer = 1 + Math.round(facing * 3);   // plus dense face à la rivière
      const grp = new THREE.Group();
      for (let layer = 0; layer < 2; layer++) {
        const dirx = layer === 0 ? ux : vx, dirz = layer === 0 ? uz : vz;
        for (let k = 0; k < perLayer; k++) {
          const h1 = hash(i * 31 + layer * 7 + k), h2 = hash(i * 17 + layer * 3 + k * 5 + 1);
          const offN = (h1 - 0.5) * (GAP + 4.5), offT = (h2 - 0.5) * 3.2;
          const log = new THREE.Mesh(logGeos[(i + k + layer) % 3], pineMat);
          log.position.set(c.nx * offN + c.tx * offT, layer === 0 ? 0.13 : 0.37, c.nz * offN + c.tz * offT);
          log.rotation.y = yawOf(dirx, dirz) + (h1 - 0.5) * 0.2;
          grp.add(log);
        }
      }
      anchor(grp, c.x, c.z, 0);
    }

    // --- Double palissade : ~100 pieux conservés (surtout O, S, E), extérieurs plus gros
    const outerGeo = markSharedGeo(new THREE.CylinderGeometry(0.15, 0.17, 1, 7));
    const innerGeo = markSharedGeo(new THREE.CylinderGeometry(0.10, 0.12, 1, 7));
    const plankStub = markSharedGeo(new THREE.BoxGeometry(1, 0.28, 0.04));
    const RINGS = [
      { inset: 0, n: 67, geo: outerGeo, outer: true },
      { inset: GAP, n: 62, geo: innerGeo, outer: false },
    ];
    let keptCount = 0;
    const wallSlots = []; // pour la restitution : toutes les positions des deux rangées
    for (const R of RINGS) {
      let prev = null;
      for (let i = 0; i <= R.n; i++) {
        const t = ((i % R.n) / R.n) * Math.PI * 2;
        const p = ring(t, R.inset);
        const seed = i * 13 + (R.outer ? 0 : 1000);
        const northFacing = p.nz < -0.55;                    // côté le moins bien conservé
        const kept = hash(seed) < (northFacing ? 0.25 : 0.9);
        if (i < R.n) wallSlots.push({ p, outer: R.outer });
        if (kept && i < R.n) {
          keptCount++;
          const hgt = 0.7 + hash(seed + 3) * 0.6;
          const pile = new THREE.Mesh(R.geo, hash(seed + 5) < 0.5 ? oakMat : pineMat);
          pile.scale.y = hgt;
          pile.position.y = hgt / 2 + 0.3;
          const g = new THREE.Group(); g.add(pile);
          anchor(g, p.x, p.z, 0);
        }
        // Fragments de planches de chant (3–5 cm) entre deux pieux conservés voisins
        if (kept && prev && prev.kept && hash(seed + 9) < 0.35) {
          const mx = (p.x + prev.p.x) / 2, mz = (p.z + prev.p.z) / 2;
          const len = Math.hypot(p.x - prev.p.x, p.z - prev.p.z);
          const pl = new THREE.Mesh(plankStub, oakMat);
          pl.scale.x = len * 0.9;
          pl.position.y = 0.45;
          pl.rotation.y = yawOf(p.x - prev.p.x, p.z - prev.p.z);
          const g = new THREE.Group(); g.add(pl);
          anchor(g, mx, mz, 0);
        }
        prev = { p, kept: kept && i < R.n };
      }
    }

    // --- Pieux inclinés à ~45° (arcs-boutants), à l'extérieur, côté pente
    const braceGeo = markSharedGeo(new THREE.CylinderGeometry(0.11, 0.13, 1.75, 7));
    for (let i = 0; i < 67; i += 5) {
      const t = (i / 67) * Math.PI * 2;
      const p = ring(t, 0);
      if (p.river < 0.15) continue;
      const g = new THREE.Group();
      const br = new THREE.Mesh(braceGeo, oakMat);
      br.rotation.z = -Math.PI / 4;
      br.position.set(0.62, 0.62 + 0.3, 0);
      g.add(br);
      g.rotation.y = yawOf(-p.nx, -p.nz);   // local +x vers l'enceinte
      anchor(g, p.x + p.nx * 1.25, p.z + p.nz * 1.25, 0);
    }

    // --- Pièce ouest intégrée à l'enceinte (~25 m² entre les deux rangées) : sol d'argile + > 500 tessons
    const ROOM_HALF = 4.6 / ((A + B) / 2);  // ~9 m d'arc
    const roomCells = [];
    for (let k = -1; k <= 1; k++) {
      const t = tWest + k * (ROOM_HALF * 2 / 3);
      const c = ring(t, GAP / 2);
      roomCells.push({ t, c });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.10, GAP - 0.3), clayMat);
      floor.position.y = 0.52;
      const g = new THREE.Group(); g.add(floor);
      g.rotation.y = yawOf(c.tx, c.tz);
      anchor(g, c.x, c.z, 0);
    }

    // --- Tessons : nuages d'éclats fusionnés en 1 seul InstancedMesh
    const shardGeo = new THREE.BoxGeometry(0.10, 0.02, 0.07);
    const allShards = [];
    const shardCluster = (x, z, count, radius, yBase, seed) => {
      for (let j = 0; j < count; j++) {
        const a = hash(seed + j * 3) * Math.PI * 2, r = Math.sqrt(hash(seed + j * 3 + 1)) * radius;
        allShards.push({
          wx: x + Math.cos(a) * r,
          wz: z + Math.sin(a) * r,
          yBase,
          rx: (hash(seed + j) - 0.5) * 0.6,
          ry: hash(seed + j * 7) * Math.PI,
        });
      }
    };
    roomCells.forEach(({ c }, k) => shardCluster(c.x, c.z, 60, 1.3, 0.59, 500 + k * 97));
    for (let i = 0; i < 26; i++) {
      const t = hash(i * 41) * Math.PI * 2;
      if (angDist(t, tWest) > 1.9 && hash(i * 43) < 0.55) continue;   // surtout à l'ouest
      const c = ring(t, GAP / 2 + (hash(i * 47) - 0.5) * 2);
      shardCluster(c.x, c.z, 14, 1.0, 0.45, 900 + i * 29);
    }

    // --- Foyers simples (sans structure construite), à l'intérieur
    const hearthGeo = markSharedGeo(new THREE.CylinderGeometry(0.55, 0.62, 0.06, 14));
    const stoneGeo = markSharedGeo(new THREE.DodecahedronGeometry(0.13, 0));
    const hearthSpots = [];
    for (let i = 0; i < 9; i++) {
      const t = hash(i * 61) * Math.PI * 2, rr = 0.25 + hash(i * 67) * 0.55;
      const x = ex + (ux * Math.cos(t) * A + vx * Math.sin(t) * B) * rr;
      const z = ez + (uz * Math.cos(t) * A + vz * Math.sin(t) * B) * rr;
      hearthSpots.push([x, z]);
      const g = new THREE.Group();
      const h = new THREE.Mesh(hearthGeo, charcoalMat);
      h.position.y = 0.04;
      g.add(h);
      for (let s = 0; s < 5; s++) {
        const st = new THREE.Mesh(stoneGeo, garlucheMat);
        const a = (s / 5) * Math.PI * 2 + hash(i + s);
        st.position.set(Math.cos(a) * 0.62, 0.07, Math.sin(a) * 0.62);
        g.add(st);
      }
      anchor(g, x, z, 0);
      if (i % 3 === 0) shardCluster(x, z, 10, 1.4, 0.03, 1500 + i * 13);
    }
    if (allShards.length) {
      const shardIm = new THREE.InstancedMesh(shardGeo, sherdMat, allShards.length);
      const shardDummy = new THREE.Object3D();
      const exDepth = sampleRawDepthAt(ex, ez);
      const shardSync = exag => {
        for (let j = 0; j < allShards.length; j++) {
          const sh = allShards[j];
          const relY = (-sampleRawDepthAt(sh.wx, sh.wz) + exDepth) * exag + sh.yBase;
          shardDummy.position.set(sh.wx - ex, relY, sh.wz - ez);
          shardDummy.rotation.set(sh.rx, sh.ry, 0);
          shardDummy.updateMatrix();
          shardIm.setMatrixAt(j, shardDummy.matrix);
        }
        shardIm.instanceMatrix.needsUpdate = true;
        shardIm.computeBoundingSphere();
      };
      shardSync(1.0);
      const sg = new THREE.Group();
      sg.add(shardIm);
      anchor(sg, ex, ez, 0);
      extraExagUpdaters.push(shardSync);
    }

    // --- Dalle d'agglomérat ~3 m² (8–10 cm) : résidu de forge, avec quelques scories
    const tForge = tWest + 0.55;
    const fc = ring(tForge, GAP + 7);
    {
      const g = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.09, 1.5), slagMat);
      slab.position.y = 0.05;
      g.add(slab);
      for (let s = 0; s < 7; s++) {
        const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09 + hash(s + 77) * 0.08, 0), slagMat);
        lump.position.set((hash(s * 5) - 0.5) * 3.4, 0.06, (hash(s * 9) - 0.5) * 2.8);
        g.add(lump);
      }
      g.rotation.y = yawOf(fc.tx, fc.tz);
      anchor(g, fc.x, fc.z, 0);
    }

    // --- Témoin stratigraphique (sondage 3 × 1 m) : 20–30 cm de couche archéologique sous 10–15 cm de sable
    {
      const sc = ring(tWest + Math.PI * 0.75, GAP + 9);
      const g = new THREE.Group();
      const arch = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 1.0), archLayerMat);
      arch.position.y = 0.125;
      const sand = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 1.0), sandLayerMat);
      sand.position.y = 0.31;
      g.add(arch, sand);
      g.rotation.y = yawOf(ux, uz);
      anchor(g, sc.x, sc.z, 0);
    }

    // ===== STRICT : élévation de la double palissade (2,2 m) sur les emprises attestées + toiture de la pièce ouest
    const tLand = tFacing(-vx, -vz);    // entrée supposée côté terre (laissée ouverte)
    const wallH = 2.2;
    const roofBay = (c, len, seedTint) => {
      const g = new THREE.Group();
      const halfW = GAP / 2 + 0.4;
      const rise = 0.9;
      const slope = Math.hypot(halfW, rise), ang = Math.atan2(rise, halfW);
      for (const s of [-1, 1]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, slope), thatchMat);
        r.position.set(0, wallH + 0.35 + rise / 2, s * halfW / 2);
        r.rotation.x = s * ang;
        g.add(r);
      }
      g.rotation.y = yawOf(c.tx, c.tz) + seedTint * 0;
      return g;
    };
    strictBuilders.push(() => {
    const strictPostGeo = markSharedGeo(new THREE.CylinderGeometry(0.13, 0.15, wallH + 0.6, 7));
    const strictPlankGeo = markSharedGeo(new THREE.BoxGeometry(1, wallH, 0.045));
    for (const R of RINGS) {
      for (let i = 0; i < R.n; i++) {
        const t0 = (i / R.n) * Math.PI * 2, t1 = ((i + 1) / R.n) * Math.PI * 2;
        const p0 = ring(t0, R.inset), p1 = ring(t1, R.inset);
        const g = new THREE.Group();
        const post = new THREE.Mesh(strictPostGeo, R.outer ? oakMat : pineMat);
        post.scale.set(R.outer ? 1 : 0.75, 1, R.outer ? 1 : 0.75);
        post.position.y = (wallH + 0.6) / 2 + 0.3;
        g.add(post);
        const gate = angDist((t0 + t1) / 2, tLand) < 0.07;
        if (!gate) {
          const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
          const wall = new THREE.Mesh(strictPlankGeo, wattleMat);
          wall.scale.x = len;
          wall.position.set((p1.x - p0.x) / 2, wallH / 2 + 0.35, (p1.z - p0.z) / 2);
          wall.rotation.y = yawOf(p1.x - p0.x, p1.z - p0.z);
          g.add(wall);
        }
        anchor(g, p0.x, p0.z, 0, strictRoot);
      }
    }
    roomCells.forEach(({ c }) => anchor(roofBay(c, 3.15, 0), c.x, c.z, 0, strictRoot));
    // Cloisons de fermeture de la pièce ouest
    for (const k of [-1, 1]) {
      const c = ring(tWest + k * ROOM_HALF, GAP / 2);
      const g = new THREE.Group();
      const part = new THREE.Mesh(new THREE.BoxGeometry(0.05, wallH, GAP), wattleMat);
      part.position.y = wallH / 2 + 0.35;
      g.add(part);
      g.rotation.y = yawOf(c.tx, c.tz);
      anchor(g, c.x, c.z, 0, strictRoot);
    }
    });

    // ===== DOMAINE : autres habitations intégrées au rempart (O et S), ponton vers la rivière, arbres
    domaineBuilders.push(() => {
    for (let k = 0; k < 7; k++) {
      const t = tWest + (k < 4 ? -(1.0 + k * 0.32) : (0.9 + (k - 4) * 0.34));
      if (angDist(t, tLand) < 0.25) continue;
      const c = ring(t, GAP / 2);
      anchor(roofBay(c, 4.2, k), c.x, c.z, 0, domaineRoot);
    }
    {
      const forgeShelter = new THREE.Group();
      for (const sx of [-1.6, 1.6]) for (const sz of [-1.2, 1.2]) {
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.3, 6), timberMat);
        fp.position.set(sx, 1.15, sz);
        forgeShelter.add(fp);
      }
      const fr = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.15, 3.2), thatchMat);
      fr.position.y = 2.35; fr.rotation.z = 0.14;
      forgeShelter.add(fr);
      forgeShelter.rotation.y = yawOf(fc.tx, fc.tz);
      anchor(forgeShelter, fc.x, fc.z, 0, domaineRoot);
    }
    anchor(makeDryingRack(), hearthSpots[1][0], hearthSpots[1][1], 0, domaineRoot);
    {
      const pr = ring(Math.PI / 2, -6);  // face à la rivière
      const jetty = makeWoodJetty(12.0, 2.2);
      jetty.rotation.y = yawOf(vx, vz) - Math.PI / 2;
      anchor(jetty, pr.x, pr.z, -0.25, domaineRoot);
    }
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2 + 0.3;
      if (Math.sin(t) > 0.4) continue;                     // pas d'arbres côté rivière
      const p = ring(t, -(9 + hash(i * 3) * 8));
      const kind = hash(i * 5) < 0.5 ? 'pine' : 'oak';
      const th = 7 + hash(i * 7) * 1.8;
      anchor(kind === 'pine' ? makePineTree(th, i + 1.3) : makeOakTree(th, i + 1.7), p.x, p.z, -0.1, domaineRoot);
    }
    });

    addSiteHalo(ex, ez, A + 7);
    console.info(`[archeo] Estey du Large : ${keptCount} pieux conservés modélisés`);
  }

  // =========================================================================
  // 3. LA FORÊT — Zones d'habitat 1er et 2e âges du Fer ([A]) ; souches/pieux/pirogue en Hypothèse ([H] -> domaineRoot)
  // =========================================================================
  {
    const lx = 2500, lz = -1180;
    // Seul l'espace d'habitat est attesté en mode Vestiges
    const lfOcc = new THREE.CircleGeometry(14, 28);
    lfOcc.rotateX(-Math.PI / 2);
    drape(lfOcc, occMat, lx, lz, 0, 0.14);
    addSiteHalo(lx, lz, 24);

    // Hypothèses non confirmées (souches, pieux, pirogue et plateforme) réservées au mode Domaine
    domaineBuilders.push(() => {
    const stumpGeo = markSharedGeo(new THREE.CylinderGeometry(0.28, 0.45, 1.15, 7));
    const stakeGeo = markSharedGeo(new THREE.CylinderGeometry(0.10, 0.12, 1.6, 5));
    const stumpCoords = [];
    for (let k = 0; k < 22; k++) {
      const a = k * 2.39996;
      const r = 4 + (k % 7) * 4.8;
      const wx = lx + Math.cos(a) * r, wz = lz + Math.sin(a) * r * 0.65;
      const m = new THREE.Mesh(k % 3 === 0 ? stumpGeo : stakeGeo, k % 2 === 0 ? oakMat : pineMat);
      m.position.y = 0.55;
      m.rotation.z = ((k % 5) - 2) * 0.06;
      const g = new THREE.Group(); g.add(m);
      anchor(g, wx, wz, -0.1, domaineRoot);
      if (k % 3 === 0) stumpCoords.push([wx, wz, k]);
    }
    const p = makePirogue(6.8, 0.72, 0.45, pineMat, oakMat, {
      species: 'pin', hull: 'flat', ribs: 3, pegs: true, modelHint: 'pirogue_n23_pin_chevilles',
    });
    p.rotation.y = 0.55;
    anchor(p, lx + 12, lz - 8, 0.05, domaineRoot);

    const lfPlat = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.18, 4.6), pineMat);
    deck.position.y = 1.05;
    lfPlat.add(deck);
    lfPlat.add(makeThatchHut(4.2, 3.2, 1.75, 1.75, 1.14));
    anchor(lfPlat, lx, lz, -0.1, domaineRoot);

    const lfYard = new THREE.PlaneGeometry(26, 20, 10, 10);
    lfYard.rotateX(-Math.PI / 2);
    drape(lfYard, yardMat, lx + 2, lz, 0, 0.08, domaineRoot);
    for (const [sx, sz, k] of stumpCoords) {
      anchor(k % 2 === 0 ? makeOakTree(7.4, k) : makePineTree(8.5, k), sx, sz, -0.1, domaineRoot);
    }
    const lfJetty = makeWoodJetty(8.5, 2.0);
    lfJetty.rotation.y = 0.45;
    anchor(lfJetty, lx + 9.5, lz - 5.0, -0.25, domaineRoot);
    anchor(makeDryingRack(), lx - 5.5, lz + 4.5, 0, domaineRoot);
    anchor(makeStiltGranary(), lx - 8.0, lz - 4.0, 0, domaineRoot);
    });
  }

  // =========================================================================
  // 4. PUT BLANC — 3 habitats du 1er Fer (12-13 m), Zone carrée 50 m (Put Blanc III) & 23 pirogues + parc années 1990
  // =========================================================================
  let putBlancPirogues = 0;
  {
    const px = 1850, pz = -1440;
    const postGeo = markSharedGeo(new THREE.CylinderGeometry(0.11, 0.13, 1.9, 6));

    // 3 habitats attestés sur le plateau 12–13 m (Put Blanc I, II, III) : pieux, foyers simples & zones d'occupation
    const pbHabitats = [
      { ox: 0, oz: 0, nPiles: 14, r: 5.5, hR: 0.52 },       // Put Blanc III (centre-est)
      { ox: -12, oz: -11, nPiles: 12, r: 4.8, hR: 0.48 },   // Put Blanc II (NO)
      { ox: -16, oz: 9, nPiles: 10, r: 4.5, hR: 0.46 },     // Put Blanc I (SO)
    ];
    for (const hb of pbHabitats) {
      const occ = new THREE.CircleGeometry(hb.r + 1.2, 22);
      occ.rotateX(-Math.PI / 2);
      drape(occ, occMat, px + hb.ox, pz + hb.oz, 0, 0.10);

      const hearth = new THREE.Group();
      const hm = new THREE.Mesh(new THREE.CylinderGeometry(hb.hR, hb.hR + 0.05, 0.16, 16), hearthMat);
      hm.position.y = 0.08;
      hearth.add(hm);
      anchor(hearth, px + hb.ox, pz + hb.oz, -0.02);

      for (let k = 0; k < hb.nPiles; k++) {
        const a = k * 2.25 + hb.ox;
        const rad = 1.8 + (k % 4) * 1.1;
        const pm = new THREE.Mesh(postGeo, k % 2 ? oakMat : pineMat);
        pm.scale.y = 0.72 + (k % 3) * 0.12;
        pm.position.y = 0.62;
        const g = new THREE.Group(); g.add(pm);
        anchor(g, px + hb.ox + Math.cos(a) * rad, pz + hb.oz + Math.sin(a) * rad * 0.85, -0.15);
      }
    }

    // Zone de protection carrée de 50 × 50 m autour de Put Blanc III ([A]) : bordure drapée + 4 piquets d'angle
    for (const [bx, bz, bw, bd] of [
      [0, -25, 50.6, 0.6], [0, 25, 50.6, 0.6], [-25, 0, 0.6, 50.6], [25, 0, 0.6, 50.6],
    ]) {
      const bar = new THREE.PlaneGeometry(bw, bd, bw > 2 ? 18 : 2, bd > 2 ? 18 : 2);
      bar.rotateX(-Math.PI / 2);
      drape(bar, zoneMat, px + bx, pz + bz, 0, 0.22);
    }
    const cornerMarkerGeo = markSharedGeo(new THREE.CylinderGeometry(0.11, 0.12, 1.45, 6));
    const cornerCapGeo = markSharedGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 6));
    for (const sx of [-25, 25]) {
      for (const sz of [-25, 25]) {
        const g = new THREE.Group();
        const st = new THREE.Mesh(cornerMarkerGeo, lateWoodMat);
        st.position.y = 0.72;
        const cap = new THREE.Mesh(cornerCapGeo, coinMat);
        cap.position.y = 1.38;
        g.add(st, cap);
        anchor(g, px + sx, pz + sz, -0.1);
      }
    }

    // 23 pirogues monoxyles en pin à fond plat (de 3,90 m n°10 à 9,30 m n°24) :
    // 14 rangées en 2 files dans le « parc à pirogues » (années 1990) + 9 aux abords des habitats I et II
    const parkCanoes = [
      [11, -13, 9.26, 0.85, 0.62, 0.05, 'pirogue_n24_longue_pin'],
      [11, -9,  8.00, 0.77, 0.52, -0.04, 'pirogue_n5_fer_pin'],
      [11, -5,  7.18, 0.79, 0.56, 0.08, 'pirogue_n7_pin'],
      [11, -1,  6.84, 0.73, 0.50, -0.02, 'pirogue_n7_pin'],
      [11,  3,  6.05, 0.72, 0.48, 0.06, 'pirogue_n23_pin_chevilles'],
      [11,  7,  5.26, 0.71, 0.48, -0.06, 'pirogue_n23_pin_chevilles'],
      [11, 11,  4.83, 0.65, 0.44, 0.03, 'pirogue_n10_courte_pin'],
      [21, -12, 8.95, 0.82, 0.58, 0.04, 'pirogue_n24_longue_pin'],
      [21, -8,  7.62, 0.76, 0.52, -0.05, 'pirogue_n5_fer_pin'],
      [21, -4,  6.40, 0.74, 0.49, 0.09, 'pirogue_n23_pin_chevilles'],
      [21,  0,  5.92, 0.70, 0.46, -0.03, 'pirogue_n23_pin_chevilles'],
      [21,  4,  5.45, 0.69, 0.46, 0.05, 'pirogue_n23_pin_chevilles'],
      [21,  8,  4.30, 0.62, 0.42, -0.07, 'pirogue_n10_courte_pin'],
      [21, 12,  3.90, 0.60, 0.40, 0.02, 'pirogue_n10_courte_pin'],
    ];
    const outerCanoes = [
      [-6,  -15, 7.80, 0.76, 0.52, 0.45, 'pirogue_n5_fer_pin'],
      [-20, -14, 6.25, 0.72, 0.48, -0.75, 'pirogue_n23_pin_chevilles'],
      [-23,  -5, 5.10, 0.68, 0.46, 0.95, 'pirogue_n23_pin_chevilles'],
      [-22,  14, 7.10, 0.75, 0.52, 0.30, 'pirogue_n7_pin'],
      [-12,  17, 6.45, 0.73, 0.49, -0.45, 'pirogue_n23_pin_chevilles'],
      [-4,   15, 4.65, 0.64, 0.44, 0.85, 'pirogue_n10_courte_pin'],
      [3,   -17, 8.40, 0.80, 0.55, -0.25, 'pirogue_n5_fer_pin'],
      [-9,   -3, 5.75, 0.70, 0.47, 1.25, 'pirogue_n23_pin_chevilles'],
      [2,    12, 4.15, 0.62, 0.42, -0.60, 'pirogue_n10_courte_pin'],
    ];
    for (const [ox, oz, len, w, h, rot, hint] of [...parkCanoes, ...outerCanoes]) {
      const c = makePirogue(len, w, h, pineMat, oakMat, {
        species: 'pin', hull: 'flat', ribs: 3, pegs: true, modelHint: hint,
      });
      c.rotation.y = rot;
      anchor(c, px + ox, pz + oz, 0.05);
      putBlancPirogues++;
    }

    // DOMAINE / HYPOTHÈSES : cabane 4,60 × 3,30 m sur Put Blanc III + 2 habitats I & II + village du 1er âge du Fer
    domaineBuilders.push(() => {
    const pbYard = new THREE.PlaneGeometry(36, 30, 12, 10);
    pbYard.rotateX(-Math.PI / 2);
    drape(pbYard, yardMat, px - 6, pz, 0, 0.08, domaineRoot);

    const hut = new THREE.Group();
    const logBase = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.35, 3.6), oakMat);
    logBase.position.y = 0.18;
    const clayFloor = new THREE.Mesh(new THREE.BoxGeometry(4.60, 0.22, 3.30), clayMat);
    clayFloor.position.y = 0.44;
    const postTallGeo = markSharedGeo(new THREE.CylinderGeometry(0.11, 0.13, 2.2, 6));
    for (const sx of [-2.2, 0, 2.2]) {
      for (const sz of [-1.55, 1.55]) {
        const post = new THREE.Mesh(postTallGeo, pineMat);
        post.position.set(sx, 1.15, sz);
        hut.add(post);
      }
    }
    hut.add(logBase, clayFloor, makeThatchHut(3.30, 4.60, 1.95, 1.95, 0.52));
    anchor(hut, px, pz, -0.1, domaineRoot);

    const pbHut2 = makeThatchHut(5.2, 3.6, 1.85, 1.95, 0.15);
    pbHut2.rotation.y = 0.55;
    anchor(pbHut2, px - 12, pz - 11, -0.05, domaineRoot);

    const pbHut3 = makeThatchHut(4.8, 3.4, 1.80, 1.85, 0.15);
    pbHut3.rotation.y = -0.35;
    anchor(pbHut3, px - 16, pz + 9, -0.05, domaineRoot);

    anchor(makeStiltGranary(), px - 2.0, pz + 10.5, 0, domaineRoot);
    anchor(makeDryingRack(), px + 5.0, pz + 6.5, 0, domaineRoot);
    const pbJetty = makeWoodJetty(9.5, 2.2);
    pbJetty.rotation.y = Math.PI * 0.48;
    anchor(pbJetty, px + 6.0, pz - 2.0, -0.25, domaineRoot);
    const pbFence = makeWattleFence(11.0);
    pbFence.rotation.y = 0.2;
    anchor(pbFence, px - 21.0, pz + 1.0, 0, domaineRoot);

    for (const [tx, tz, th, kind, sd] of [
      [-19, -15, 7.6, 'oak', 1.4], [-22, 12, 8.2, 'pine', 2.8], [-4, -18, 7.8, 'pine', 3.9], [15, 16, 6.8, 'oak', 5.1],
    ]) {
      anchor(kind === 'pine' ? makePineTree(th, sd) : makeOakTree(th, sd), px + tx, pz + tz, -0.1, domaineRoot);
    }
    });
    addSiteHalo(px, pz, 28);
  }

  // =========================================================================
  // 5. MATOCQ — Espaces d'habitat ([A] en Vestiges) ; pieux & pirogues n°20, n°22, n°7 (pin) en Hypothèse ([H] -> domaineRoot)
  // =========================================================================
  {
    const mx = 1200, mz = -1500;
    const matOcc = new THREE.CircleGeometry(14, 28);
    matOcc.rotateX(-Math.PI / 2);
    drape(matOcc, occMat, mx, mz, 0, 0.14);
    addSiteHalo(mx, mz, 24);

    // Hypothèses non confirmées (pieux de chêne, pirogues n°20, n°22, n°7 en pin & élévations) -> domaineRoot
    domaineBuilders.push(() => {
    const pileGeo = markSharedGeo(new THREE.CylinderGeometry(0.11, 0.12, 1.85, 6));
    for (let k = 0; k < 34; k++) {
      const a = k * 2.15;
      const r = 3 + (k % 8) * 3.1;
      const post = new THREE.Mesh(pileGeo, oakMat);
      post.position.y = 0.85;
      const g = new THREE.Group(); g.add(post);
      anchor(g, mx + Math.cos(a) * r, mz + Math.sin(a) * r * 0.7, -0.15, domaineRoot);
    }
    // 3 pirogues : n°20 (chêne ~1684 av. J.-C., rainure de poupe), n°22 (chêne, languettes), n°7 (PIN !)
    for (const [ox, oz, len, w, h, rot, matU, opts] of [
      [12, -8, 4.84, 1.15, 0.63,  0.6,  oakMat,  { species: 'chene', hull: 'flat', sternGroove: true, pegs: true, modelHint: 'pirogue_n20_bronze_chene' }],
      [-6,  9, 9.08, 1.16, 0.56, -0.35, oakMat,  { species: 'chene', hull: 'flat', repairStrips: true, pegs: true, modelHint: 'pirogue_n22_bronze_chene' }],
      [14,  9, 7.30, 0.97, 0.42,  1.3,  pineMat, { species: 'pin',   hull: 'flat', pegs: true, modelHint: 'pirogue_n7_pin' }],
    ]) {
      const c = makePirogue(len, w, h, matU, matU === oakMat ? pineMat : oakMat, opts);
      c.rotation.y = rot;
      anchor(c, mx + ox, mz + oz, 0.05, domaineRoot);
    }

    const matStrict = new THREE.Group();
    const mDeck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.20, 5.2), oakMat);
    mDeck.position.y = 1.25;
    matStrict.add(mDeck);
    matStrict.add(makeThatchHut(4.4, 3.4, 1.80, 1.85, 1.35));
    anchor(matStrict, mx, mz, -0.15, domaineRoot);

    const matYard = new THREE.PlaneGeometry(30, 24, 12, 10);
    matYard.rotateX(-Math.PI / 2);
    drape(matYard, yardMat, mx, mz, 0, 0.08, domaineRoot);

    const mJetty = makeWoodJetty(10.5, 2.2);
    mJetty.rotation.y = 0.78;
    anchor(mJetty, mx + 7.5, mz + 3.5, -0.25, domaineRoot);
    anchor(makeStiltGranary(), mx - 8.5, mz - 5.5, 0, domaineRoot);
    anchor(makeDryingRack(), mx + 4.5, mz - 8.5, 0, domaineRoot);
    const mHearth = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.25, 14), hearthMat);
    mHearth.position.y = 0.14;
    const mhGrp = new THREE.Group(); mhGrp.add(mHearth);
    anchor(mhGrp, mx - 5.5, mz + 3.0, 0, domaineRoot);

    for (const [tx, tz, th, kind, sd] of [
      [-15, -10, 7.8, 'oak', 2.1], [-18, 12, 8.4, 'pine', 3.4], [10, -14, 7.4, 'oak', 4.6], [19, -2, 8.0, 'pine', 6.2],
    ]) {
      anchor(kind === 'pine' ? makePineTree(th, sd) : makeOakTree(th, sd), mx + tx, mz + tz, -0.1, domaineRoot);
    }
    });
  }

  root.userData.archeoStats = {
    losaMainPiles,
    losaSecPiles,
    losaSecDist,
    putBlancPirogues,
    totalPirogues: pirogueGroups.length,
  };

  // Fusion statique des maillages archéologiques par couche active (pirogues exclues pour upgradePirogues)
  let strictBuilt = false;
  let domaineBuilt = false;
  const vestigesMerger = useMerge ? createStaticMerger(root, { exclude: [haloRoot, strictRoot, domaineRoot, ...pirogueGroups] }) : null;
  const pirogueMergers = useMerge ? pirogueGroups.map(pg => createStaticMerger(pg)) : [];
  if (pirogueMergers.length) {
    for (const pm of pirogueMergers) pm.run();
  }
  let strictMerger = null;
  let domaineMerger = null;
  let strictDirty = true;
  let domaineDirty = true;
  const siteProgress = Object.fromEntries(ARCHEO_SITES.map(s => [s.id, 1]));

  // Snap all archaeological structures cleanly to the lakebed elevation for any vertical exaggeration
  // and keep restored buildings/trees submerged beneath the water surface when water is present
  let lastExag = null;
  let lastWaterY = 0;
  let lastIsDry = false;
  let pendingExag = null;

  const syncItemBatch = (startObjIdx, startDrapeIdx, exag, waterY, isDry) => {
    for (let i = startObjIdx; i < anchoredObjects.length; i++) {
      const item = anchoredObjects[i];
      const d = sampleRawDepthAt(item.x, item.z);
      const baseY = -d * exag + item.yOff;
      item.baseY = baseY;
      const sp = useMerge ? 1 : (siteProgress[item.siteId] ?? 1);
      item.group.position.y = baseY - (1 - sp) * 4.5;
      if (item.isRestit) {
        item.group.scale.y = (isDry ? 1.0 : Math.min(1.0, Math.max(0.6, (waterY - 0.45) - baseY) / item.maxH)) * (useMerge ? 1 : Math.max(0.01, sp));
      } else {
        item.group.scale.y = useMerge ? 1.0 : Math.max(0.01, sp);
      }
    }
    for (let j = startDrapeIdx; j < drapedMeshes.length; j++) {
      const dm = drapedMeshes[j];
      const pos = dm.geo.attributes.position;
      const cosR = Math.cos(dm.rotY), sinR = Math.sin(dm.rotY);
      for (let i = 0; i < pos.count; i++) {
        const lx = dm.localXZ[i * 2];
        const lz = dm.localXZ[i * 2 + 1];
        const wx = dm.cx + lx * cosR + lz * sinR;
        const wz = dm.cz - lx * sinR + lz * cosR;
        const d = sampleRawDepthAt(wx, wz);
        pos.setY(i, -d * exag + dm.yOff);
      }
      pos.needsUpdate = true;
      dm.geo.computeVertexNormals();
    }
  };

  const ensureStrictBuilt = () => {
    if (strictBuilt) return;
    strictBuilt = true;
    const o0 = anchoredObjects.length, d0 = drapedMeshes.length;
    for (const fn of strictBuilders) fn();
    if (useMerge) strictMerger = createStaticMerger(strictRoot, { exclude: pirogueGroups });
    const ex = lastExag ?? pendingExag?.exag;
    if (ex !== undefined && ex !== null) {
      syncItemBatch(o0, d0, ex, lastWaterY, lastIsDry);
      if (strictMerger) { strictMerger.run(); strictDirty = false; }
    }
  };

  const ensureDomaineBuilt = () => {
    if (domaineBuilt) return;
    domaineBuilt = true;
    const o0 = anchoredObjects.length, d0 = drapedMeshes.length;
    for (const fn of domaineBuilders) fn();
    if (useMerge) domaineMerger = createStaticMerger(domaineRoot, { exclude: pirogueGroups });
    const ex = lastExag ?? pendingExag?.exag;
    if (ex !== undefined && ex !== null) {
      syncItemBatch(o0, d0, ex, lastWaterY, lastIsDry);
      if (domaineMerger) { domaineMerger.run(); domaineDirty = false; }
    }
  };

  if (!useMerge) {
    ensureStrictBuilt();
    ensureDomaineBuilt();
  }

  const updateExag = (exag, waterY = 0, isDry = false) => {
    lastWaterY = waterY;
    lastIsDry = isDry;
    pendingExag = { exag, waterY, isDry };
    if (!root.visible) return;
    const exagChanged = lastExag === null || Math.abs(exag - lastExag) > 1e-4;
    let restitScaleChanged = false;
    for (const item of anchoredObjects) {
      if (!exagChanged && !item.isRestit) continue;
      const d = sampleRawDepthAt(item.x, item.z);
      const baseY = -d * exag + item.yOff;
      item.baseY = baseY;
      const sp = useMerge ? 1 : (siteProgress[item.siteId] ?? 1);
      if (exagChanged) item.group.position.y = baseY - (1 - sp) * 4.5;
      if (item.isRestit) {
        const nextScale = (isDry ? 1.0 : Math.min(1.0, Math.max(0.6, (waterY - 0.45) - baseY) / item.maxH)) * (useMerge ? 1 : Math.max(0.01, sp));
        if (Math.abs(item.group.scale.y - nextScale) > 1e-4) {
          item.group.scale.y = nextScale;
          restitScaleChanged = true;
        }
      } else {
        item.group.scale.y = useMerge ? 1.0 : Math.max(0.01, sp);
      }
    }
    if (exagChanged) {
      for (const fn of extraExagUpdaters) fn(exag);
      for (const dm of drapedMeshes) {
        const pos = dm.geo.attributes.position;
        const cosR = Math.cos(dm.rotY), sinR = Math.sin(dm.rotY);
        for (let i = 0; i < pos.count; i++) {
          const lx = dm.localXZ[i * 2];
          const lz = dm.localXZ[i * 2 + 1];
          const wx = dm.cx + lx * cosR + lz * sinR;
          const wz = dm.cz - lx * sinR + lz * cosR;
          const d = sampleRawDepthAt(wx, wz);
          pos.setY(i, -d * exag + dm.yOff);
        }
        pos.needsUpdate = true;
        dm.geo.computeVertexNormals();
      }
      if (vestigesMerger) vestigesMerger.run();
    }
    if (exagChanged || restitScaleChanged) {
      if (strictRoot.visible) { if (strictMerger) strictMerger.run(); strictDirty = false; } else { strictDirty = true; }
      if (domaineRoot.visible) { if (domaineMerger) domaineMerger.run(); domaineDirty = false; } else { domaineDirty = true; }
    }
    lastExag = exag;
    pendingExag = null;
  };

  const setSiteProgress = (siteId, progress) => {
    if (useMerge) return;
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const prev = siteProgress[siteId];
    if (prev !== undefined && Math.abs(prev - p) < 0.002) return;
    siteProgress[siteId] = p;
    const vis = p > 0.008;
    const ease = 1 - Math.pow(1 - p, 3);
    const sXZ = 0.72 + 0.28 * ease;
    const sY = Math.max(0.01, ease);
    for (const item of anchoredObjects) {
      if (item.siteId !== siteId) continue;
      item.group.visible = vis;
      if (vis) {
        item.group.position.y = item.baseY - (1 - ease) * 4.5;
        item.group.scale.set(sXZ, sY, sXZ);
      }
    }
    for (const dm of drapedMeshes) {
      if (dm.siteId !== siteId) continue;
      dm.mesh.visible = p > 0.05;
    }
  };

  let disposed = false;
  let callerVisible = true;
  let cullHidden = false;
  const _cullCamPos = new THREE.Vector3();
  let prevSceneBeforeRender = scene.onBeforeRender;
  let archeoOnBeforeRender = null;
  if (scene.name === 'LacCazauxSanguinetScene') {
    archeoOnBeforeRender = function (...args) {
      if (typeof prevSceneBeforeRender === 'function') prevSceneBeforeRender.apply(this, args);
      if (disposed) return;
      const cam = args[2];
      if (!cam || !cam.isPerspectiveCamera || !callerVisible) return;
      _cullCamPos.setFromMatrixPosition(cam.matrixWorld);
      const dist = Math.hypot(_cullCamPos.x - 2780, _cullCamPos.z + 1200);
      if (cullHidden && dist < 2700) {
        cullHidden = false;
        root.visible = true;
        if (pendingExag) updateExag(pendingExag.exag, pendingExag.waterY, pendingExag.isDry);
      } else if (!cullHidden && dist > 2900) {
        cullHidden = true;
        root.visible = false;
      }
    };
    archeoOnBeforeRender._prev = prevSceneBeforeRender;
    archeoOnBeforeRender._setPrev = fn => { prevSceneBeforeRender = fn; };
    scene.onBeforeRender = archeoOnBeforeRender;
  }

  const setVisible = v => {
    callerVisible = !!v;
    root.visible = callerVisible && !cullHidden;
    if (root.visible && pendingExag) updateExag(pendingExag.exag, pendingExag.waterY, pendingExag.isDry);
  };
  // mode: 'vestiges' (attested plans only) | 'strict' (elevations on attested footprints) | 'domaine' (full living estate)
  const setRestitutionMode = mode => {
    const isStrict = mode === 'strict' || mode === 'domaine';
    const isDomaine = mode === 'domaine';
    if (isStrict) ensureStrictBuilt();
    if (isDomaine) ensureDomaineBuilt();
    strictRoot.visible = isStrict;
    domaineRoot.visible = isDomaine;
    haloRoot.visible = !isStrict;
    if (isStrict && strictDirty) { if (strictMerger) strictMerger.run(); strictDirty = false; }
    if (isDomaine && domaineDirty) { if (domaineMerger) domaineMerger.run(); domaineDirty = false; }
  };

  const dispose = () => {
    disposed = true;
    if (archeoOnBeforeRender) {
      if (scene.onBeforeRender === archeoOnBeforeRender) {
        scene.onBeforeRender = prevSceneBeforeRender;
      } else {
        let cur = scene.onBeforeRender;
        while (cur && typeof cur === 'function') {
          if (cur._prev === archeoOnBeforeRender) {
            cur._prev = prevSceneBeforeRender;
            cur._setPrev?.(prevSceneBeforeRender);
            break;
          }
          cur = cur._prev;
        }
      }
    }
    if (vestigesMerger) vestigesMerger.dispose();
    for (const pm of pirogueMergers) pm.dispose();
    if (strictMerger) strictMerger.dispose();
    if (domaineMerger) domaineMerger.dispose();
    root.traverse(obj => {
      if (obj.geometry && !obj.geometry.userData?.shared) obj.geometry.dispose();
    });
    for (const g of sharedGeos) g.dispose();
    for (const t of [tileTex, thatchTex, garlucheTex, plasterTex, roadTex, yardTex]) t.dispose();
    for (const m of [
      garlucheMat, limeMat, oakMat, pineMat, clayMat, hearthMat, beaconMat,
      roadMat, yardMat, plasterMat, tileMat, thatchMat, tileRidgeMat, timberMat, shutterMat,
      darkVoidMat, foliagePineMat, foliageOakMat, barkMat, wattleMat,
    ]) m.dispose();
    for (const d of extraDisposables) d.dispose();
  };

  const siteLifecycleCache = new Map();
  const setSiteLifecycle = (siteId, { built = 1, submergence = 0, keepRestitUnderwater = false } = {}) => {
    if (useMerge) return;
    const b = THREE.MathUtils.clamp(built, 0, 1);
    const sub = THREE.MathUtils.clamp(submergence, 0, 1);
    const kKeep = keepRestitUnderwater ? 1 : 0;
    const prev = siteLifecycleCache.get(siteId);
    if (prev && Math.abs(prev.b - b) < 0.002 && Math.abs(prev.sub - sub) < 0.002 && prev.kKeep === kKeep) return;
    siteLifecycleCache.set(siteId, { b, sub, kKeep });
    siteProgress[siteId] = b;
    const restitEff = kKeep ? b : b * (1 - sub);
    for (const item of anchoredObjects) {
      if (item.siteId !== siteId) continue;
      const baseY = item.baseY ?? (-sampleRawDepthAt(item.x, item.z) * (lastExag ?? 3.5) + item.yOff);
      if (item.isRestit) {
        const vis = restitEff > 0.015;
        item.group.visible = vis;
        if (vis) {
          const ease = 1 - Math.pow(1 - restitEff, 3);
          item.group.position.y = baseY - (1 - ease) * 4.0;
          item.group.scale.set(0.76 + 0.24 * ease, Math.max(0.02, ease), 0.76 + 0.24 * ease);
        }
      } else {
        const vis = b > 0.015;
        item.group.visible = vis;
        if (vis) {
          const ease = 1 - Math.pow(1 - b, 3);
          item.group.position.y = baseY - (1 - ease) * 3.0;
          item.group.scale.set(0.86 + 0.14 * ease, Math.max(0.02, ease), 0.86 + 0.14 * ease);
        }
      }
    }
    for (const dm of drapedMeshes) {
      if (dm.siteId !== siteId) continue;
      dm.mesh.visible = b > 0.05;
    }
  };
  const setElevationProgress = p => {
    const k = THREE.MathUtils.clamp(p, 0, 1);
    strictRoot.position.y = -3.8 * (1 - k);
    domaineRoot.position.y = -4.2 * (1 - k);
  };

  return { root, sites: ARCHEO_SITES, updateExag, setVisible, setRestitutionMode, setElevationProgress, setSiteProgress, setSiteLifecycle, dispose };
}
