// Bâtiments HD, Kit Voirie authentique & Abords Street View réels du centre-bourg de Sanguinet :
// 1. Pharmacie de Sanguinet HD (angle Place de la Mairie / D652, emprise IGN [49453, -3396])
// 2. Crédit Agricole Sanguinet HD (emprise IGN [49390, -3552], mitoyen à gauche de la Pharmacie)
// 3. Pavillon blanc à galerie verte + poste transformateur (emprises IGN [49182, -3807] & [49187, -3828],
//    d'après relevé Street View mars 2025 @44.4840748, -1.075931)
// 4. Kit Voirie Sanguinet v2 (calibré hors chaussée) + halos/flaques dorées de lampadaires la nuit
// 5. Arbres urbains texturés, pelouse & massif Photinia rouge de la Place de la Mairie / Route de Cazaux,
//    + décors patrimoniaux du Parc de la Mairie et du parvis de l'Église Saint-Sauveur.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { getSharedDracoLoader } from './landmarks.js';
import { loadSanguinetDecor } from './sanguinetDecors.js';
import { getBarkTexture, getLeafTexture } from './ezTreeTextures.js';
import { applyPoliigonPbr } from './pbrTextures.js';
import { PHARMACIE_POS, isExtraCenterBuilding } from './buildingFilters.js';
export { PHARMACIE_POS, isExtraCenterBuilding };

export const CREDIT_AGRICOLE_POS = {
  x: 4935.92,
  z: -356.95,
  yaw: -1.039, // mitoyen à gauche de la Pharmacie (emprise IGN [49390, -3552]), façade alignée Street View
  scaleX: 0.92,
};

// Placements calibrés & validés hors chaussée (audit spatial roads_cycleways.json + buildings.json)
const VOIRIE_PLACEMENTS = [
  // Panneau directionnel D652 Bordeaux / Arcachon / ZA de la Fagnère sur l'îlot triangulaire du carrefour
  { file: 'panneau_direction_d652', x: 4949.0, z: -318.0, yaw: 0.42 },

  // Barrières piétonnes le long des trottoirs de la Pharmacie & du Café du Lac (hors chaussée)
  { file: 'barriere_pietonne_module_2m', x: 4940.0, z: -332.8, yaw: -1.04 },
  { file: 'barriere_pietonne_module_2m', x: 4937.2, z: -336.5, yaw: -1.04 },
  { file: 'barriere_pietonne_module_2m', x: 4947.4, z: -331.4, yaw: 0.52 },
  { file: 'barriere_pietonne_module_2m', x: 4950.4, z: -333.2, yaw: 0.52 },
  { file: 'barriere_urbaine_basse',      x: 4955.1, z: -300.6, yaw: -2.25 },
  { file: 'barriere_urbaine_basse',      x: 4954.5, z: -301.5, yaw: -2.25 },

  // Lampadaires coniques blancs (trottoirs Place de la Mairie, Pharmacie, Crédit Agricole & Café du Lac)
  { file: 'lampadaire_conique_blanc', x: 4939.2, z: -332.2, yaw: 0.0, lampH: 5.2 },
  { file: 'lampadaire_conique_blanc', x: 4953.5, z: -329.6, yaw: 0.0, lampH: 5.2 },
  { file: 'lampadaire_conique_blanc', x: 4929.5, z: -314.0, yaw: 0.0, lampH: 5.2 },
  { file: 'lampadaire_conique_blanc', x: 4966.0, z: -297.5, yaw: 0.0, lampH: 5.2 },
  { file: 'lampadaire_conique_blanc', x: 4895.7, z: -376.7, yaw: 0.0, lampH: 5.2 },

  // Lampadaires doubles le long de l'Avenue des Grands Lacs (Mairie → Le Sherlock, vérifiés hors route)
  { file: 'lampadaire_double_rue', x: 4885.5, z: -222.0, yaw: -2.30, lampH: 5.6 },
  { file: 'lampadaire_double_rue', x: 4851.5, z: -177.5, yaw: -2.30, lampH: 5.6 },
  { file: 'lampadaire_double_rue', x: 4818.9, z: -146.2, yaw: -2.30, lampH: 5.6 },
  { file: 'lampadaire_double_rue', x: 4786.0, z: -106.0, yaw: -2.30, lampH: 5.6 },

  // Jardinières coniques crème & grises (fidèles à la photo Street View Pharmacie / Crédit Agricole + centre)
  { file: 'jardiniere_conique_creme', x: 4944.4, z: -331.4, yaw: 0.2 },
  { file: 'jardiniere_conique_grise', x: 4936.6, z: -343.6, yaw: 0.8 },
  { file: 'jardiniere_conique_creme', x: 4952.2, z: -335.4, yaw: 1.4 },
  { file: 'jardiniere_conique_creme', x: 4957.2, z: -301.2, yaw: 0.3 },
  { file: 'jardiniere_conique_grise', x: 4920.2, z: -322.0, yaw: 0.9 },
  { file: 'jardiniere_conique_creme', x: 4813.0, z: -127.5, yaw: 0.6 },
  { file: 'jardiniere_conique_grise', x: 4799.2, z: -112.5, yaw: 1.2 },

  // Bancs métalliques, poubelles urbaines, tri sélectif & panneaux
  { file: 'banc_metal_place',      x: 4924.8, z: -327.0, yaw: 0.52 },
  { file: 'banc_metal_place',      x: 4934.0, z: -306.5, yaw: -1.1 },
  { file: 'banc_metal_place',      x: 4953.0, z: -337.2, yaw: 0.52 },
  { file: 'poubelle_urbaine',      x: 4946.0, z: -332.0, yaw: 0.0 },
  { file: 'poubelle_urbaine',      x: 4958.5, z: -306.0, yaw: 0.0 },
  { file: 'poubelle_urbaine',      x: 4926.5, z: -326.0, yaw: 0.0 },
  { file: 'poubelle_urbaine',      x: 4800.5, z: -114.2, yaw: 0.0 },
  { file: 'conteneur_tri_vert',    x: 4925.8, z: -366.8, yaw: -1.04 },
  { file: 'conteneur_tri_vert',    x: 4924.6, z: -368.4, yaw: -1.04 },
  { file: 'panneau_cedez_passage', x: 4945.0, z: -317.0, yaw: 2.15 },
  { file: 'panneau_stationnement', x: 4900.6, z: -363.9, yaw: -0.28 },
];

// Décors patrimoniaux fidèles aux vrais emplacements (Parc de la Mairie & Parvis de l'Église — jamais sur la route !)
const VILLAGE_DECORS = [
  { id: 'fontaine_saint_basile',  x: 4912.0, z: -280.0, yaw: 0.45 },
  { id: 'aire_jeux_balancoire',   x: 4935.0, z: -264.0, yaw: -0.65 },
  { id: 'aire_jeux_toboggan',     x: 4942.0, z: -258.0, yaw: -0.85 },
  { id: 'pin_gemme',              x: 4947.0, z: -276.0, yaw: 0.25 },
  { id: 'pot_resine_palette',     x: 4948.4, z: -275.2, yaw: 0.90 },
  { id: 'gisant_poilu_eglise',    x: 5114.0, z: -474.0, yaw: 0.35 },
];

// Arbres urbains & pins maritimes / chênes le long de la Route de Cazaux (validés >= 2,5 m hors chaussée & bâtiments)
const URBAN_TREES = [
  // Côté gauche Route de Cazaux (derrière parking & massif Photinia rouge)
  { x: 4888.5, z: -376.0, s: 1.05, kind: 'oak' },
  { x: 4884.0, z: -382.5, s: 1.15, kind: 'pine' },
  { x: 4899.3, z: -404.5, s: 1.12, kind: 'oak' },
  { x: 4874.2, z: -410.4, s: 1.22, kind: 'pine' },
  { x: 4870.5, z: -421.5, s: 1.14, kind: 'pine' },
  // Côté droit Route de Cazaux & derrière le Crédit Agricole / Pavillon blanc
  { x: 4908.0, z: -396.0, s: 1.10, kind: 'oak' },
  { x: 4905.0, z: -410.0, s: 1.16, kind: 'pine' },
  { x: 4901.0, z: -422.0, s: 1.18, kind: 'pine' },
  { x: 4934.0, z: -372.0, s: 1.14, kind: 'oak' },
  { x: 4945.0, z: -364.0, s: 1.06, kind: 'oak' },
];

// Guirlandes discrètes accrochées uniquement aux vrais auvents/terrasses (Café du Lac & Le Sherlock)
const GUINGUETTE_SPANS = [
  { a: [4955.8, -304.2], b: [4962.5, -298.8], h: 3.15, sag: 0.22, bulbs: 9 }, // Auvent Café du Lac
  { a: [4801.0, -114.5], b: [4813.2, -127.8], h: 3.35, sag: 0.28, bulbs: 12 }, // Terrasse Le Sherlock
];

function makeWarmGlowTexture(innerRgba, midRgba, outerRgba) {
  const N = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(N / 2, N / 2, N * 0.04, N / 2, N / 2, N * 0.48);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.42, midRgba);
  g.addColorStop(1.0, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, N, N);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePavilionRoofTextures(maxAniso = 8) {
  const N = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const bCv = document.createElement('canvas'); bCv.width = bCv.height = N;
  const bCtx = bCv.getContext('2d');
  ctx.fillStyle = '#9b583d';
  ctx.fillRect(0, 0, N, N);
  bCtx.fillStyle = 'rgb(92,92,92)';
  bCtx.fillRect(0, 0, N, N);
  const cols = 12, rows = 8, cw = N / cols, rh = N / rows;
  let s = 913;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = (rnd() - 0.5) * 34;
      const cr = Math.max(70, Math.min(205, Math.round(156 + t)));
      const cg = Math.max(50, Math.min(155, Math.round(92 + t * 0.65)));
      const cb = Math.max(40, Math.min(120, Math.round(64 + t * 0.45)));
      const x = c * cw, y = r * rh;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0.0, `rgb(${cr - 26},${cg - 20},${cb - 14})`);
      g.addColorStop(0.5, `rgb(${cr + 16},${cg + 12},${cb + 8})`);
      g.addColorStop(1.0, `rgb(${cr - 26},${cg - 20},${cb - 14})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh);
      ctx.fillStyle = 'rgba(28, 16, 10, 0.34)';
      ctx.fillRect(x, y + rh - 3.5, cw, 3.5);
      const bg = bCtx.createLinearGradient(x, 0, x + cw, 0);
      bg.addColorStop(0.0, 'rgb(52,52,52)');
      bg.addColorStop(0.5, 'rgb(228,228,228)');
      bg.addColorStop(1.0, 'rgb(52,52,52)');
      bCtx.fillStyle = bg;
      bCtx.fillRect(x, y, cw, rh);
      bCtx.fillStyle = 'rgb(34,34,34)';
      bCtx.fillRect(x, y + rh - 3.5, cw, 3.5);
    }
  }
  const wrap = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(7, 4);
    t.anisotropy = maxAniso;
    return t;
  };
  return { map: wrap(cv, true), bumpMap: wrap(bCv, false) };
}

export function createSanguinetAssetsHD(parentGroup, {
  sampleGroundYAt,
  fetcher = url => fetchT(url, 'decor'),
  maxAniso = 8,
  nightLights = false,
  onPharmacieReady = null,
}) {
  const root = new THREE.Group();
  root.name = 'SanguinetAssetsHD';
  parentGroup.add(root);

  const pharmGroup = new THREE.Group();
  pharmGroup.name = 'PharmacieHD';
  pharmGroup.position.set(PHARMACIE_POS.x, 0, PHARMACIE_POS.z);
  pharmGroup.rotation.y = PHARMACIE_POS.yaw;
  root.add(pharmGroup);

  const caGroup = new THREE.Group();
  caGroup.name = 'CreditAgricoleHD';
  caGroup.position.set(CREDIT_AGRICOLE_POS.x, 0, CREDIT_AGRICOLE_POS.z);
  caGroup.rotation.y = CREDIT_AGRICOLE_POS.yaw;
  if (CREDIT_AGRICOLE_POS.scaleX) caGroup.scale.set(CREDIT_AGRICOLE_POS.scaleX, 1, 1);
  root.add(caGroup);

  const voirieGroup = new THREE.Group();
  voirieGroup.name = 'VoirieSanguinetKitV2';
  root.add(voirieGroup);

  const villageGroup = new THREE.Group();
  villageGroup.name = 'VillageCenterLife';
  root.add(villageGroup);

  const ownedRes = [];
  const reg = r => { ownedRes.push(r); return r; };

  // Socles de fondation discrets pour absorber la légère pente du terrain
  const plinthMat = reg(new THREE.MeshStandardMaterial({ color: '#c4bcb0', roughness: 0.94, metalness: 0.02 }));
  applyPoliigonPbr(plinthMat, 'curb', { repeat: [4, 1], maxAniso, normalScale: 0.65, tint: '#d6cfc2', roughness: 0.95, trackArr: ownedRes });
  const pharmPlinth = new THREE.Mesh(reg(new THREE.BoxGeometry(16.6, 0.9, 10.6)), plinthMat);
  pharmPlinth.position.set(0, -0.44, 0);
  pharmPlinth.receiveShadow = true;
  pharmGroup.add(pharmPlinth);

  const caPlinth = new THREE.Mesh(reg(new THREE.BoxGeometry(14.4, 0.9, 10.2)), plinthMat);
  caPlinth.position.set(0, -0.44, 0.5);
  caPlinth.receiveShadow = true;
  caGroup.add(caPlinth);

  // =========================================================================
  // PAVILLON BLANC À GALERIE VERTE (idx 4241) + POSTE TRANSFORMATEUR (idx 4240)
  // Relevé Street View mars 2025 (@44.4840748, -1.075931) — côté droit Route de Cazaux
  // =========================================================================
  const pavGroup = new THREE.Group();
  pavGroup.name = 'PavillonEtTransfoCazaux';
  pavGroup.position.set(4920.2, 0, -385.0);
  pavGroup.rotation.y = -1.26; // galerie verte & muret orientés OSO face à la Route de Cazaux, transfo au 1er plan SSE
  root.add(pavGroup);

  const matPavWhite = reg(new THREE.MeshStandardMaterial({ color: '#efede7', roughness: 0.88 }));
  applyPoliigonPbr(matPavWhite, 'stucco', { repeat: [3, 1.5], maxAniso, normalScale: 0.45, tint: '#f5f2eb', roughness: 0.94, trackArr: ownedRes });
  const matTransfoCream = reg(new THREE.MeshStandardMaterial({ color: '#ded5be', roughness: 0.90 }));
  applyPoliigonPbr(matTransfoCream, 'concrete_wall', { repeat: [2, 1.5], maxAniso, normalScale: 0.68, tint: '#eae2ce', roughness: 0.93, trackArr: ownedRes });
  const matTransfoDoor = reg(new THREE.MeshStandardMaterial({ color: '#cfc4aa', roughness: 0.82 }));
  applyPoliigonPbr(matTransfoDoor, 'metal_painted', { repeat: [1, 1], maxAniso, normalScale: 0.35, tint: '#dfd5bc', roughness: 0.72, trackArr: ownedRes });
  const matGreenRail = reg(new THREE.MeshStandardMaterial({ color: '#1f4d36', roughness: 0.48, metalness: 0.35 }));
  applyPoliigonPbr(matGreenRail, 'metal_painted', { repeat: [2, 1], maxAniso, normalScale: 0.38, tint: '#387556', roughness: 0.58, trackArr: ownedRes });
  const matStoneLow = reg(new THREE.MeshStandardMaterial({ color: '#aba498', roughness: 0.94 }));
  applyPoliigonPbr(matStoneLow, 'stone', { repeat: [3.2, 0.8], maxAniso, normalScale: 0.95, tint: '#dfd9ce', roughness: 0.95, trackArr: ownedRes });
  const pavRoofTex = makePavilionRoofTextures(maxAniso);
  reg(pavRoofTex.map);
  reg(pavRoofTex.bumpMap);
  const matRoofTile = reg(new THREE.MeshStandardMaterial({
    map: pavRoofTex.map,
    bumpMap: pavRoofTex.bumpMap,
    bumpScale: 0.065,
    roughness: 0.85,
  }));
  const matLouver = reg(new THREE.MeshStandardMaterial({ color: '#8f887a', roughness: 0.78 }));
  const matDarkWin = reg(new THREE.MeshStandardMaterial({ color: '#243442', roughness: 0.22, metalness: 0.25 }));

  const addLocalBox = (parent, w, h, d, m, x, y, z, shadow = true) => {
    const mesh = new THREE.Mesh(reg(new THREE.BoxGeometry(w, h, d)), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Corps principal du pavillon blanc (1 seul niveau, h = 3.05 m)
  addLocalBox(pavGroup, 10.6, 3.05, 8.2, matPavWhite, 0.2, 1.52, -0.6);
  // Débord blanc de sous-face + vraie toiture landaise 4 pentes à faîtage horizontal (fini la pyramide)
  addLocalBox(pavGroup, 11.4, 0.14, 9.0, matPavWhite, 0.2, 3.06, -0.6);
  {
    const rw = 11.4, rd = 9.0, peakH = 1.65, hw = rw * 0.5, hd = rd * 0.5, rHalf = (rw - rd) * 0.5;
    const p0 = [-hw, 0, -hd], p1 = [hw, 0, -hd], p2 = [hw, 0, hd], p3 = [-hw, 0, hd];
    const rA = [-rHalf, peakH, 0], rB = [rHalf, peakH, 0];
    const rPos = [], rUv = [];
    const pushSlope = (a, b, c) => {
      rPos.push(...a, ...b, ...c);
      const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
      const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
      const useX = Math.abs(e1x * e2y - e1y * e2x) >= Math.abs(e1y * e2z - e1z * e2y);
      for (const p of [a, b, c]) rUv.push((useX ? p[0] : p[2]) * 0.24, Math.hypot(useX ? p[2] : p[0], p[1]) * 0.24);
    };
    pushSlope(p0, rA, rB); pushSlope(p0, rB, p1);
    pushSlope(p2, rB, rA); pushSlope(p2, rA, p3);
    pushSlope(p3, rA, p0); pushSlope(p1, rB, p2);
    const pavRoofGeo = reg(new THREE.BufferGeometry());
    pavRoofGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    pavRoofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
    pavRoofGeo.computeVertexNormals();
    const pavRoof = new THREE.Mesh(pavRoofGeo, matRoofTile);
    pavRoof.position.set(0.2, 3.13, -0.6);
    pavRoof.castShadow = true;
    pavRoof.receiveShadow = true;
    pavGroup.add(pavRoof);
    addLocalBox(pavGroup, rHalf * 2 + 0.3, 0.14, 0.20, matRoofTile, 0.2, 3.13 + peakH, -0.6, false);
  }
  // Galerie / véranda ouverte en façade avant (+Z) avec poteaux & garde-corps métal vert
  for (const px of [-4.6, -1.6, 1.6, 4.6]) {
    addLocalBox(pavGroup, 0.14, 2.95, 0.14, matPavWhite, px, 1.48, 3.45);
  }
  addLocalBox(pavGroup, 9.4, 0.06, 0.06, matGreenRail, 0.0, 0.96, 3.45, false);
  addLocalBox(pavGroup, 9.4, 0.05, 0.05, matGreenRail, 0.0, 0.22, 3.45, false);
  for (let bx = -4.4; bx <= 4.4; bx += 0.38) {
    addLocalBox(pavGroup, 0.03, 0.74, 0.03, matGreenRail, bx, 0.59, 3.45, false);
  }
  // Volet vert foncé sur la fenêtre de côté gauche (-X) + porte/baies
  addLocalBox(pavGroup, 0.08, 1.25, 0.95, matDarkWin, -5.12, 1.65, 0.2, false);
  addLocalBox(pavGroup, 0.08, 1.25, 0.55, matGreenRail, -5.14, 1.65, 1.0, false);
  // Muret de clôture pierre grise bas devant la galerie
  addLocalBox(pavGroup, 8.8, 0.92, 0.22, matStoneLow, -0.2, 0.46, 4.45);
  // Poste transformateur crème (idx 4240) au 1er plan droit (côté SSE, face à la route)
  addLocalBox(pavGroup, 4.4, 2.65, 3.6, matTransfoCream, 6.2, 1.32, 2.2);
  addLocalBox(pavGroup, 4.56, 0.14, 3.76, matStoneLow, 6.2, 2.68, 2.2);
  addLocalBox(pavGroup, 1.55, 2.05, 0.08, matTransfoDoor, 5.7, 1.05, 4.02, false);
  addLocalBox(pavGroup, 0.82, 0.65, 0.06, matLouver, 7.25, 1.65, 4.02, false);
  // Socle commun pavillon + transfo
  addLocalBox(pavGroup, 15.6, 0.85, 10.6, plinthMat, 1.6, -0.42, 0.4, false);

  // =========================================================================
  // ABORDS STREET VIEW ROUTE DE CAZAUX (pelouse verte, massif Photinia rouge,
  // dos d'âne triangles blancs, 3 voitures garées & alignement d'arbres urbains)
  // =========================================================================
  const streetScape = new THREE.Group();
  streetScape.name = 'AbordsRouteDeCazaux';
  root.add(streetScape);

  const matLawnGreen = reg(new THREE.MeshStandardMaterial({
    color: '#4e7c36', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  applyPoliigonPbr(matLawnGreen, 'grass', { repeat: [3.5, 3.5], maxAniso, normalScale: 0.85, tint: '#b8cc9e', roughness: 0.98, trackArr: ownedRes });
  const matBumpWhite = reg(new THREE.MeshBasicMaterial({
    color: '#eef2f6', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  }));

  // Pelouse triangulaire côté gauche (derrière la bordure du parking Street View — 100 % hors chaussée)
  const lawnMesh = new THREE.Mesh(reg(new THREE.CircleGeometry(4.2, 18).rotateX(-Math.PI / 2)), matLawnGreen);
  lawnMesh.scale.set(1.15, 1, 0.85);
  lawnMesh.position.set(4895.1, 0, -376.5);
  lawnMesh.receiveShadow = true;
  streetScape.add(lawnMesh);

  // Arbres urbains texturés EZ-Tree (pins maritimes & chênes le long de la Route de Cazaux)
  const oakBark = getBarkTexture('oak', 'color');
  const pineBark = getBarkTexture('pine', 'color');
  const oakLeaf = getLeafTexture('oak');
  const pineLeaf = getLeafTexture('pine');
  const matOakBark = reg(new THREE.MeshStandardMaterial({
    map: oakBark, color: '#d4c4b0', roughness: 0.92,
  }));
  const matPineBark = reg(new THREE.MeshStandardMaterial({
    map: pineBark, color: '#c8b098', roughness: 0.92,
  }));
  const matOakCrown = reg(new THREE.MeshStandardMaterial({
    map: oakLeaf, alphaTest: 0.35, side: THREE.DoubleSide, forceSinglePass: true,
    roughness: 0.85, color: '#6b9448', emissive: '#223818', emissiveIntensity: 0.42,
  }));
  const matPineCrown = reg(new THREE.MeshStandardMaterial({
    map: pineLeaf, alphaTest: 0.35, side: THREE.DoubleSide, forceSinglePass: true,
    roughness: 0.86, color: '#466e3c', emissive: '#162d14', emissiveIntensity: 0.38,
  }));
  const matPhotiniaRed = reg(new THREE.MeshStandardMaterial({
    map: oakLeaf, alphaTest: 0.32, side: THREE.DoubleSide, forceSinglePass: true,
    roughness: 0.86, color: '#b42a34', emissive: '#380e12', emissiveIntensity: 0.30,
  }));
  const matPhotiniaLeaf = reg(new THREE.MeshStandardMaterial({
    map: oakLeaf, alphaTest: 0.32, side: THREE.DoubleSide, forceSinglePass: true,
    roughness: 0.88, color: '#4a7436', emissive: '#162a12', emissiveIntensity: 0.28,
  }));
  const cardGeo = reg(new THREE.PlaneGeometry(1, 1));

  // Massif signature Photinia rouge feuillu (sur l'îlot pelouse hors chaussée — cartes feuillage alpha-cutout)
  const photGroup = new THREE.Group();
  photGroup.position.set(4895.1, 0, -376.5);
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996;
    const r = 0.25 + (i % 5) * 0.36;
    const isRed = i % 3 !== 0;
    const card = new THREE.Mesh(cardGeo, isRed ? matPhotiniaRed : matPhotiniaLeaf);
    const sz = 1.18 + (i % 3) * 0.24;
    card.scale.set(sz, sz * 0.88, 1);
    card.position.set(Math.cos(a) * r * 1.25, 0.58 + (i % 3) * 0.26, Math.sin(a) * r * 0.92);
    card.rotation.set(((i % 3) - 1) * 0.42, a, ((i % 2) - 0.5) * 0.32);
    card.castShadow = true;
    photGroup.add(card);
  }
  streetScape.add(photGroup);

  // Triangles blancs du plateau ralentisseur centrés sur main[82] (Route de Cazaux)
  const bumpGroup = new THREE.Group();
  bumpGroup.position.set(4910.0, 0, -366.2);
  bumpGroup.rotation.y = 0.53;
  const triGeo = reg(new THREE.ConeGeometry(0.42, 1.05, 3).rotateX(-Math.PI / 2));
  for (let k = -3; k <= 3; k++) {
    const tri = new THREE.Mesh(triGeo, matBumpWhite);
    tri.scale.set(1, 0.02, 1);
    tri.position.set(k * 0.82, 0.05, 0);
    bumpGroup.add(tri);
  }
  streetScape.add(bumpGroup);

  const urbanTreeGroups = [];

  for (let ti = 0; ti < URBAN_TREES.length; ti++) {
    const t = URBAN_TREES[ti];
    const tg = new THREE.Group();
    tg.position.set(t.x, 0, t.z);
    const isPine = t.kind === 'pine';
    const trunkH = (isPine ? 7.8 : 4.2) * t.s;
    const trunk = new THREE.Mesh(
      reg(new THREE.CylinderGeometry(0.20 * t.s, 0.34 * t.s, trunkH, 7)),
      isPine ? matPineBark : matOakBark
    );
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    tg.add(trunk);

    const crownY = isPine ? trunkH * 0.95 : trunkH + 1.8 * t.s;
    const cMat = isPine ? matPineCrown : matOakCrown;
    const count = isPine ? 14 : 18;
    for (let k = 0; k < count; k++) {
      const a = k * 2.39996 + ti * 1.7;
      const rad = (0.7 + (k % 4) * 0.75) * t.s;
      const dy = ((k % 3) - 1) * (isPine ? 0.95 : 1.15) * t.s;
      const sz = (isPine ? 3.2 : 2.9) * t.s;
      const card = new THREE.Mesh(cardGeo, cMat);
      card.scale.set(sz, sz, 1);
      card.position.set(Math.cos(a) * rad, crownY + dy, Math.sin(a) * rad);
      card.rotation.set(((k % 3) - 1) * 0.45, a, ((k % 2) - 0.5) * 0.35);
      card.castShadow = true;
      tg.add(card);
    }
    streetScape.add(tg);
    urbanTreeGroups.push({ g: tg, x: t.x, z: t.z });
  }

  // Halos et flaques de lumière au sol des lampadaires (additifs, 0 coût GPU lumière)
  const lampHaloTex = reg(makeWarmGlowTexture('rgba(255,244,210,0.92)', 'rgba(255,204,128,0.45)', 'rgba(255,180,80,0)'));
  const lampPoolTex = reg(makeWarmGlowTexture('rgba(255,214,140,0.42)', 'rgba(255,186,98,0.16)', 'rgba(255,160,60,0)'));
  const lampHaloMat = reg(new THREE.SpriteMaterial({
    map: lampHaloTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const lampPoolGeo = reg(new THREE.PlaneGeometry(11.5, 11.5).rotateX(-Math.PI * 0.5));
  const lampPoolMat = reg(new THREE.MeshBasicMaterial({
    map: lampPoolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2,
  }));

  // Guirlandes discrètes sous les vrais auvents (Café du Lac & Le Sherlock uniquement)
  const bulbGeo = reg(new THREE.SphereGeometry(0.055, 6, 5));
  const bulbMat = reg(new THREE.MeshStandardMaterial({
    color: '#fff3cf', emissive: '#ffb347', emissiveIntensity: 0.25, roughness: 0.3,
  }));
  const totalBulbs = GUINGUETTE_SPANS.reduce((s, sp) => s + sp.bulbs, 0);
  const bulbsInst = new THREE.InstancedMesh(bulbGeo, bulbMat, totalBulbs);
  bulbsInst.frustumCulled = false;
  const cableMat = reg(new THREE.LineBasicMaterial({ color: '#242930', transparent: true, opacity: 0.65 }));
  const cableGeo = reg(new THREE.BufferGeometry());
  const cableLines = new THREE.LineSegments(cableGeo, cableMat);
  villageGroup.add(bulbsInst, cableLines);

  // Éclairages d'ambiance nocturne (jeu.html)
  const nightPointLights = [];
  if (nightLights) {
    const pLight = new THREE.PointLight('#6ee7b7', 0, 14, 1.5);
    pLight.position.set(4.5, 4.2, 5.2);
    pLight.castShadow = false;
    pharmGroup.add(pLight);
    nightPointLights.push({ light: pLight, maxI: 7.5 });

    const caLight = new THREE.PointLight('#bae6fd', 0, 13, 1.5);
    caLight.position.set(1.5, 3.0, 5.8);
    caLight.castShadow = false;
    caGroup.add(caLight);
    nightPointLights.push({ light: caLight, maxI: 7.0 });
  }

  let disposed = false;
  let nightLevel = 0;
  const emissiveTargets = [];
  const placedProps = [];
  const lampFX = [];
  const dummy = new THREE.Object3D();

  const updateGuinguette = () => {
    const cablePos = [];
    let bi = 0;
    for (const sp of GUINGUETTE_SPANS) {
      const ya = sampleGroundYAt(sp.a[0], sp.a[1]) + sp.h;
      const yb = sampleGroundYAt(sp.b[0], sp.b[1]) + sp.h;
      const segs = sp.bulbs + 1;
      let prevX = sp.a[0], prevY = ya, prevZ = sp.a[1];
      for (let k = 1; k <= segs; k++) {
        const t = k / segs;
        const x = sp.a[0] + (sp.b[0] - sp.a[0]) * t;
        const z = sp.a[1] + (sp.b[1] - sp.a[1]) * t;
        const sagY = Math.sin(t * Math.PI) * sp.sag;
        const y = ya + (yb - ya) * t - sagY;
        cablePos.push(prevX, prevY, prevZ, x, y, z);
        prevX = x; prevY = y; prevZ = z;
        if (k <= sp.bulbs) {
          dummy.position.set(x, y - 0.06, z);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          bulbsInst.setMatrixAt(bi++, dummy.matrix);
        }
      }
    }
    bulbsInst.instanceMatrix.needsUpdate = true;
    bulbsInst.computeBoundingSphere();
    cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePos, 3));
    cableGeo.computeBoundingSphere();
  };

  const applyNightGlow = lvl => {
    nightLevel = lvl;
    for (const { mat, col, base, boost } of emissiveTargets) {
      mat.emissive.copy(col);
      mat.emissiveIntensity = base + lvl * boost;
    }
    lampHaloMat.opacity = lvl * 0.85;
    lampPoolMat.opacity = lvl * 0.72;
    bulbMat.emissiveIntensity = 0.20 + lvl * 2.4;
    for (const nl of nightPointLights) nl.light.intensity = lvl * nl.maxI;
  };

  const sampleBldgY = (pos, ptsLocal) => {
    const sinY = Math.sin(pos.yaw), cosY = Math.cos(pos.yaw);
    let sum = 0;
    for (const [lx, lz] of ptsLocal) {
      const wx = pos.x + lx * cosY + lz * sinY;
      const wz = pos.z - lx * sinY + lz * cosY;
      sum += sampleGroundYAt(wx, wz);
    }
    return sum / ptsLocal.length;
  };

  const updateLayout = () => {
    pharmGroup.position.y = sampleBldgY(PHARMACIE_POS, [[-6, 4], [6, 4], [-6, -4], [6, -4]]) + 0.02;
    caGroup.position.y = sampleBldgY(CREDIT_AGRICOLE_POS, [[-6, 4], [6, 4], [-6, -4], [6, -4]]) + 0.02;
    pavGroup.position.y = sampleGroundYAt(4919.6, -384.2) + 0.02;
    lawnMesh.position.y = sampleGroundYAt(4895.1, -376.5) + 0.05;
    photGroup.position.y = sampleGroundYAt(4895.1, -376.5) + 0.02;
    bumpGroup.position.y = sampleGroundYAt(4910.0, -366.2) + 0.02;
    for (const ut of urbanTreeGroups) ut.g.position.y = sampleGroundYAt(ut.x, ut.z) - 0.05;
    for (const item of placedProps) item.obj.position.y = sampleGroundYAt(item.x, item.z) + 0.01;
    for (const fx of lampFX) {
      const gy = sampleGroundYAt(fx.x, fx.z);
      fx.halo.position.set(fx.x, gy + fx.h, fx.z);
      fx.pool.position.set(fx.x, gy + 0.04, fx.z);
    }
    updateGuinguette();
    root.updateMatrixWorld(true);
  };
  updateLayout();

  const parseGlb = async (loader, url) => {
    await waitUnpaused();
    const res = await fetcher(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
    const buf = await res.arrayBuffer();
    if (disposed) return null;
    return new Promise((resolve, reject) => loader.parse(buf, '', resolve, reject));
  };

  const tuneModel = (model, { isLamp = false, isPharm = false, isCA = false } = {}) => {
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.geometry?.computeBoundingSphere?.();
      ownedRes.push(o.geometry);

      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (!m) continue;
        ownedRes.push(m);
        if (m.map) { m.map.anisotropy = maxAniso; ownedRes.push(m.map); }
        if (m.normalMap) { m.normalMap.anisotropy = maxAniso; ownedRes.push(m.normalMap); }
        if (m.roughnessMap) ownedRes.push(m.roughnessMap);

        const c = m.color;
        if (isPharm && c && c.g > 0.42 && c.g > c.r * 1.6 && c.g > c.b * 1.4 && !m.map) {
          emissiveTargets.push({ mat: m, col: new THREE.Color('#22c55e'), base: 0.35, boost: 1.8 });
        }
        if ((isPharm || isCA) && m.transparent && m.opacity < 0.85) {
          o.castShadow = false;
        }
        if (isLamp && c && (c.r + c.g + c.b) > 2.15) {
          emissiveTargets.push({ mat: m, col: new THREE.Color('#ffe4b0'), base: 0.12, boost: 2.2 });
        }
      }
    });
  };

  const ready = (async () => {
    const loader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());

    try {
      const gltf = await parseGlb(loader, '/models/pharmacie_sanguinet.glb');
      if (gltf && !disposed) {
        tuneModel(gltf.scene, { isPharm: true });
        pharmGroup.add(gltf.scene);
        onPharmacieReady?.();
      }
    } catch (e) {
      console.warn('[SanguinetAssetsHD] Pharmacie :', e);
    }

    try {
      const gltf = await parseGlb(loader, '/models/credit_agricole_sanguinet.glb');
      if (gltf && !disposed) {
        tuneModel(gltf.scene, { isCA: true });
        caGroup.add(gltf.scene);
      }
    } catch (e) {
      console.warn('[SanguinetAssetsHD] Crédit Agricole :', e);
    }

    const uniqueFiles = [...new Set(VOIRIE_PLACEMENTS.map(p => p.file))];
    const protoMap = new Map();
    await Promise.all(uniqueFiles.map(async file => {
      try {
        const gltf = await parseGlb(loader, `/models/voirie_sanguinet/${file}.glb`);
        if (!gltf || disposed) return;
        tuneModel(gltf.scene, { isLamp: file.startsWith('lampadaire') });
        protoMap.set(file, gltf.scene);
      } catch (e) {
        console.warn(`[VoirieSanguinet] ${file} :`, e);
      }
    }));

    if (!disposed) {
      for (const p of VOIRIE_PLACEMENTS) {
        const proto = protoMap.get(p.file);
        if (!proto) continue;
        const inst = proto.clone(true);
        const gy = sampleGroundYAt(p.x, p.z);
        inst.position.set(p.x, gy + 0.01, p.z);
        inst.rotation.y = p.yaw || 0;
        voirieGroup.add(inst);
        placedProps.push({ obj: inst, x: p.x, z: p.z });

        if (p.lampH) {
          const halo = new THREE.Sprite(lampHaloMat);
          halo.scale.set(2.4, 2.4, 1);
          halo.position.set(p.x, gy + p.lampH, p.z);
          const pool = new THREE.Mesh(lampPoolGeo, lampPoolMat);
          pool.position.set(p.x, gy + 0.04, p.z);
          pool.renderOrder = 1;
          voirieGroup.add(halo, pool);
          lampFX.push({ halo, pool, x: p.x, z: p.z, h: p.lampH });
        }
      }
    }

    await Promise.all(VILLAGE_DECORS.map(async item => {
      try {
        const grp = await loadSanguinetDecor(item.id);
        if (!grp || disposed) return;
        const gy = sampleGroundYAt(item.x, item.z);
        grp.position.set(item.x, gy + 0.01, item.z);
        grp.rotation.y = item.yaw || 0;
        villageGroup.add(grp);
        placedProps.push({ obj: grp, x: item.x, z: item.z });
      } catch (e) {
        console.warn(`[VillageDecor] ${item.id} :`, e);
      }
    }));

    if (!disposed) {
      applyNightGlow(nightLevel);
      updateLayout();
    }
  })();

  return {
    root,
    pharmGroup,
    caGroup,
    voirieGroup,
    villageGroup,
    ready,
    updateLayout,
    setNightGlow: applyNightGlow,
    setVisible: v => { root.visible = Boolean(v); },
    dispose: () => {
      disposed = true;
      for (const nl of nightPointLights) nl.light.dispose();
      const seen = new Set();
      for (const r of ownedRes) {
        if (!r || seen.has(r)) continue;
        seen.add(r);
        r.dispose?.();
      }
      root.removeFromParent();
    },
  };
}
