// Quartier Place du Marché HD · L'Amassa · École maternelle · Allée Raba (calé sur Google Maps 2026 & ortho IGN 25 cm) :
//   1. Place du Marché 100 % ouverte (sol minéral gris-beige clair + esplanade calcaire flush aux arcades + 2 allées d'étals + alignement d'arbres)
//   2. Complexe 2026 « L'Amassa · Office de Tourisme · Halle couverte » (côté NE, remplaçant l'ancien bloc en U démoli) :
//      - Halle couverte ouverte sur la place + Office de Tourisme + rooftop gris anthracite
//      - Grand corps principal L'Amassa (tuiles canal Poly Haven CC0, baies vitrées, brise-soleil bois)
//      - Nouvelle École maternelle (2 ailes à panneaux solaires photovoltaïques + cour ludique en forme de « 8 »)
//   3. Bâtiment civique/scolaire [49253,-1307] (toiture 4 pentes tuiles canal Poly Haven CC0) + cour aménagée (jeux, voile blanc, arbres)
//   4. Allée Raba (rangée de stationnements + voitures garées le long de la résidence en L, face au cimetière).
import * as THREE from 'three';
import { applyPoliigonPbr, getSharedLampGlowTexture } from './pbrTextures.js';
import { createPolyhavenRoofMaterial, projectSlopeRoofUVs, ROOF_TILE_SCALE_M } from './roofTilesPbr.js';
import { loadSanguinetDecor } from './sanguinetDecors.js';
import { getPackTrees } from './foliageTreeUpgrade.js';
import { mountRealParkedCars } from './carFleetAssets.js';
import { createStaticMerger } from './staticMerge.js';

export const PLACE_MARCHE_CENTER = { x: 4870.5, z: -136.5 };

// Repère orthonormé exact relevé sur ortho_coeur_25cm.jpg & Google Maps 2026 :
//   +lx : axe longitudinal NW -> SE (u = (0.6626, 0.7490))
//   +lz : axe transversal  NE -> SW (w = (-0.7490, 0.6626))  (-lz = vers L'Amassa / École maternelle)
const UX = 0.6626;
const UZ = 0.7490;
const PLACE_YAW = Math.atan2(-UZ, UX); // -0.8465 rad (-48.5°)

const toWorld = (lx, lz) => [
  PLACE_MARCHE_CENTER.x + lx * UX - lz * UZ,
  PLACE_MARCHE_CENTER.z + lx * UZ + lz * UX,
];

function makeCanvasTex(w, h, drawFn, { repeat = [1, 1], maxAniso = 8 } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function makeSignTexture(title, subtitle, { bg = '#1b232c', fg = '#f7f3ea', accent = '#d99b43' } = {}) {
  return makeCanvasTex(512, 128, (ctx, W, H) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 30px "IBM Plex Sans", system-ui, sans-serif';
    ctx.fillText(title, W / 2, subtitle ? 46 : H / 2);
    if (subtitle) {
      ctx.fillStyle = accent;
      ctx.font = '500 19px "IBM Plex Sans", system-ui, sans-serif';
      ctx.fillText(subtitle, W / 2, 88);
    }
  }, { repeat: [1, 1] });
}

function makeAwningTex(cA, cB) {
  return makeCanvasTex(256, 128, (ctx, W, H) => {
    const stripes = 8;
    const sw = W / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? cA : cB;
      ctx.fillRect(i * sw, 0, sw, H);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, H - 18, W, 18);
  }, { repeat: [2, 1] });
}

function makeSolarPanelTex(maxAniso = 8) {
  return makeCanvasTex(256, 256, (ctx, W, H) => {
    ctx.fillStyle = '#152236';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#3b587d';
    ctx.lineWidth = 3;
    for (let x = 0; x <= W; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(180,210,245,0.22)';
    ctx.lineWidth = 1;
    for (let y = 16; y < H; y += 16) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
  }, { repeat: [3, 1], maxAniso });
}

function buildDrapedRectGeo(x0, x1, z0, z1, step = 1.8, tileU = 4.0, tileV = 4.0) {
  const nx = Math.max(2, Math.ceil((x1 - x0) / step));
  const nz = Math.max(2, Math.ceil((z1 - z0) / step));
  const count = (nx + 1) * (nz + 1);
  const pos = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const worldX = new Float32Array(count);
  const worldZ = new Float32Array(count);

  let k = 0;
  for (let iz = 0; iz <= nz; iz++) {
    const lz = z0 + (z1 - z0) * (iz / nz);
    for (let ix = 0; ix <= nx; ix++) {
      const lx = x0 + (x1 - x0) * (ix / nx);
      const [wx, wz] = toWorld(lx, lz);
      pos[k * 3] = wx;
      pos[k * 3 + 1] = 0;
      pos[k * 3 + 2] = wz;
      uvs[k * 2] = (lx - x0) / tileU;
      uvs[k * 2 + 1] = (lz - z0) / tileV;
      worldX[k] = wx;
      worldZ[k] = wz;
      k++;
    }
  }
  const idx = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix;
      const b = a + 1;
      const c = a + (nx + 1);
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  return { geo, worldX, worldZ };
}

function buildHippedRoofGeo(w, d, peakH) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const ridgeAlongX = w >= d;
  const rHalf = Math.max(0.35, Math.abs(w - d) * 0.5);
  const p0 = [-hw, 0, -hd], p1 = [hw, 0, -hd], p2 = [hw, 0, hd], p3 = [-hw, 0, hd];
  const rA = ridgeAlongX ? [-rHalf, peakH, 0] : [0, peakH, -rHalf];
  const rB = ridgeAlongX ? [rHalf, peakH, 0] : [0, peakH, rHalf];
  const verts = [];
  const push = (a, b, c) => verts.push(...a, ...b, ...c);
  if (ridgeAlongX) {
    push(p0, rA, rB); push(p0, rB, p1);
    push(p2, rB, rA); push(p2, rA, p3);
    push(p3, rA, p0);
    push(p1, rB, p2);
  } else {
    push(p3, rA, p0); push(p3, rB, rA);
    push(p1, rB, p2); push(p1, rA, rB);
    push(p0, rA, p1);
    push(p2, rB, p3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildGableRoofGeo(w, d, peakH) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const ridgeAlongX = w >= d;
  const p0 = [-hw, 0, -hd], p1 = [hw, 0, -hd], p2 = [hw, 0, hd], p3 = [-hw, 0, hd];
  const verts = [];
  const push = (a, b, c) => verts.push(...a, ...b, ...c);
  if (ridgeAlongX) {
    const rL = [-hw, peakH, 0], rR = [hw, peakH, 0];
    push(p0, rL, rR); push(p0, rR, p1);
    push(p2, rR, rL); push(p2, rL, p3);
    // Pignons triangulaires fermés
    push(p3, rL, p0);
    push(p1, rR, p2);
  } else {
    const rN = [0, peakH, -hd], rS = [0, peakH, hd];
    push(p3, rN, p0); push(p3, rS, rN);
    push(p1, rS, p2); push(p1, rN, rS);
    // Pignons triangulaires fermés
    push(p0, rN, p1);
    push(p2, rS, p3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createPlaceDuMarcheHD(parentGroup, {
  sampleGroundYAt,
  maxAniso = 8,
  nightLights = true,
} = {}) {
  const root = new THREE.Group();
  root.name = 'PlaceDuMarcheHD';
  parentGroup.add(root);

  const ownedGeos = [];
  const ownedMats = [];
  const ownedTex = [];
  const trackGeo = g => { if (g) ownedGeos.push(g); return g; };
  const trackMat = m => { if (m) ownedMats.push(m); return m; };
  const trackTex = t => { if (t) ownedTex.push(t); return t; };

  const drapedSurfaces = [];
  const groundedObjs = [];
  const roofMeshes = [];
  const nightEmissives = [];
  const glowSprites = [];
  const colliders = [];
  let disposed = false;
  let nightLevel = 0;

  // ---------------------------------------------------------------------------
  // 1. MATÉRIAUX PARTAGÉS
  // ---------------------------------------------------------------------------
  const stoneSlabMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#e5ded2',
    roughness: 0.90,
    metalness: 0.01,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }));
  applyPoliigonPbr(stoneSlabMat, 'sidewalk', { repeat: [1, 1], maxAniso, normalScale: 0.50, tint: '#eae3d7', roughness: 0.94, trackArr: ownedTex });

  // Cœur de place minéral gris-beige clair (fidèle à la photo satellite 2026)
  const mineralCourtMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#cfc9be',
    roughness: 0.94,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
  applyPoliigonPbr(mineralCourtMat, 'gravel', { repeat: [1, 1], maxAniso, normalScale: 0.42, tint: '#d4cec2', roughness: 0.96, trackArr: ownedTex });

  // Cour d'école enrobé gris clair & îlots sable ludiques
  const schoolYardMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#9aa0a8',
    roughness: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }));
  applyPoliigonPbr(schoolYardMat, 'concrete_floor', { repeat: [1, 1], maxAniso, normalScale: 0.45, tint: '#a6acb4', roughness: 0.94, trackArr: ownedTex });

  const playSandMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#d8be92',
    roughness: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
  const playTrackMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#555b62',
    roughness: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  }));
  const playLawnMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#5e8042',
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  }));
  const asphaltYardMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#888e96',
    roughness: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }));
  applyPoliigonPbr(asphaltYardMat, 'gt:weathered_tarmac', { repeat: [1, 1], maxAniso, normalScale: 0.45, tint: '#a6acb5', roughness: 0.94, trackArr: ownedTex });
  const lightPrefabMat = trackMat(new THREE.MeshStandardMaterial({ color: '#c4ccd4', roughness: 0.72, metalness: 0.14 }));
  const modularWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#eef2f5', roughness: 0.68, metalness: 0.08 }));

  const curbStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ddd5c7', roughness: 0.88 }));
  const stuccoMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ede5d6', roughness: 0.88 }));
  applyPoliigonPbr(stuccoMat, 'stucco', { repeat: [3, 2], maxAniso, normalScale: 0.38, tint: '#f2ebde', roughness: 0.92, trackArr: ownedTex });

  const warmWallMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e6d8c3', roughness: 0.88 }));
  const brickBaseMat = trackMat(new THREE.MeshStandardMaterial({ color: '#b87658', roughness: 0.88 }));
  applyPoliigonPbr(brickBaseMat, 'brick_light', { repeat: [3, 1.5], maxAniso, normalScale: 0.55, tint: '#c98a6c', roughness: 0.90, trackArr: ownedTex });

  const timberMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9a6d45', roughness: 0.78 }));
  const soffitWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cfa97c', roughness: 0.82 }));
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2b313a', roughness: 0.42, metalness: 0.58 }));
  const rooftopMat = trackMat(new THREE.MeshStandardMaterial({ color: '#474e57', roughness: 0.84, metalness: 0.08 }));
  const zincMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5c646e', roughness: 0.46, metalness: 0.55 }));
  const glassMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#1e3346',
    roughness: 0.10,
    metalness: 0.28,
    envMapIntensity: 1.7,
    emissive: new THREE.Color('#ffd38a'),
    emissiveIntensity: 0.10,
  }));
  nightEmissives.push({ mat: glassMat, col: new THREE.Color('#ffd38a'), base: 0.08, boost: 0.45 });

  const solarMat = trackMat(new THREE.MeshStandardMaterial({
    map: trackTex(makeSolarPanelTex(maxAniso)),
    roughness: 0.18,
    metalness: 0.65,
    envMapIntensity: 1.5,
  }));

  const paintLineMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f1f3f5', roughness: 0.80, polygonOffset: true, polygonOffsetFactor: -3 }));
  const whiteSailMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f6f5f0', roughness: 0.82, side: THREE.DoubleSide }));
  const soilDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5c4b37', roughness: 0.96 }));
  const foliagePotMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4d7337', roughness: 0.88 }));
  const flowerLavMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8168b8', roughness: 0.85 }));
  const flowerGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e6a82e', roughness: 0.82 }));
  const fallbackRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9c5236', roughness: 0.88 }));

  const lanternMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: new THREE.Color('#ffcb77'),
    emissiveIntensity: 0.30,
    roughness: 0.25,
  }));
  nightEmissives.push({ mat: lanternMat, col: new THREE.Color('#ffcb77'), base: 0.28, boost: 2.2 });

  const bulbMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#fff8e7',
    emissive: new THREE.Color('#ffd07a'),
    emissiveIntensity: 0.40,
    roughness: 0.2,
  }));
  nightEmissives.push({ mat: bulbMat, col: new THREE.Color('#ffd07a'), base: 0.35, boost: 2.5 });

  const lampGlowTex = getSharedLampGlowTexture();

  // Helper pour enregistrer un toit Poly Haven
  const registerRoof = (mesh, variant = 'a') => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    roofMeshes.push({ mesh, variant });
    return mesh;
  };

  // ---------------------------------------------------------------------------
  // 2. SOLS DRAPÉS SUR LE RELIEF (Place du Marché + Parvis L'Amassa + Cours d'école)
  // ---------------------------------------------------------------------------
  const addDrapedRect = (x0, x1, z0, z1, mat, yOff, step = 1.8, tileU = 4.0, tileV = 4.0) => {
    const s = buildDrapedRectGeo(x0, x1, z0, z1, step, tileU, tileV);
    trackGeo(s.geo);
    const mesh = new THREE.Mesh(s.geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    root.add(mesh);
    drapedSurfaces.push({ ...s, yOff });
    return mesh;
  };

  // Grande esplanade piétonne calcaire clair (Place du Marché + Rue du Château d'Eau + allée SW au ras des arcades)
  addDrapedRect(-26.5, 36.0, -20.0, 16.2, stoneSlabMat, 0.08, 1.8, 3.6, 3.6);
  // Cœur de place minéral gris-beige clair (100 % ouvert, zéro pavillon au milieu !)
  addDrapedRect(-23.5, 23.5, -9.8, 9.8, mineralCourtMat, 0.11, 1.8, 4.5, 4.5);
  // Allées piétonnes dallées en pierre traversant la place
  addDrapedRect(-23.5, 23.5, -1.5, 1.5, stoneSlabMat, 0.125, 1.8, 3.2, 3.2);
  addDrapedRect(-1.6, 1.6, -9.8, 9.8, stoneSlabMat, 0.125, 1.8, 3.2, 3.2);
  // Sol revêtu de la cour École maternelle + Office de Tourisme (emprises réelles IGN 49178/48862/48864)
  addDrapedRect(-49.0, 26.0, -90.5, -20.5, schoolYardMat, 0.08, 2.4, 5.0, 5.0);
  // Cour & parking enrobé entre 107 Rue du Château d'Eau, l'École élémentaire (49682,-1534) et les modulaires (49589,-915)
  addDrapedRect(25.0, 99.0, -95.0, -21.0, asphaltYardMat, 0.075, 2.6, 5.5, 5.5);

  // Bordures pierre autour du cœur de place
  const placeCurb = (lx, lz, lenX, lenZ, h = 0.12) => {
    const [wx, wz] = toWorld(lx, lz);
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(lenX, h, lenZ)), curbStoneMat);
    m.position.set(wx, 0, wz);
    m.rotation.y = PLACE_YAW;
    m.receiveShadow = true;
    m.castShadow = true;
    root.add(m);
    groundedObjs.push({ obj: m, x: wx, z: wz, yOff: 0.08 + h * 0.5 });
  };
  placeCurb(-12.8, -10.0, 21.4, 0.42);
  placeCurb(12.8, -10.0, 21.4, 0.42);
  placeCurb(-12.8, 10.0, 21.4, 0.42);
  placeCurb(12.8, 10.0, 21.4, 0.42);
  placeCurb(-23.7, -5.8, 0.42, 8.2);
  placeCurb(-23.7, 5.8, 0.42, 8.2);
  placeCurb(23.7, -5.8, 0.42, 8.2);
  placeCurb(23.7, 5.8, 0.42, 8.2);

  // ---------------------------------------------------------------------------
  // 3. COMPLEXE 2026 : L'AMASSA · OFFICE DE TOURISME · HALLE COUVERTE · ÉCOLE MATERNELLE
  //    (emprise exacte de l'ancien bloc en U sur Google Maps 2026, côté NE de la Place)
  // ---------------------------------------------------------------------------
  const buildCivicVolume = ({ lx, lz, w, d, wallH, roofH, roofType = 'hip', wallMat = stuccoMat, roofVar = 'a', addWindows = true, addSolar = false, addBaseBrick = false }) => {
    const [wx, wz] = toWorld(lx, lz);
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    g.rotation.y = PLACE_YAW;

    // Socle discret anti-pente
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.3, 0.65, d + 0.3)), curbStoneMat);
    plinth.position.y = -0.22;
    plinth.receiveShadow = true;
    g.add(plinth);

    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, wallH, d)), wallMat);
    body.position.y = wallH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    if (addBaseBrick) {
      const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.08, 1.35, d + 0.08)), brickBaseMat);
      band.position.y = 0.68;
      band.receiveShadow = true;
      g.add(band);
    }

    if (addWindows) {
      const floors = wallH > 5.0 ? 2 : 1;
      const winGeo = trackGeo(new THREE.BoxGeometry(1.45, 1.55, 0.08));
      const frameGeo = trackGeo(new THREE.BoxGeometry(1.62, 1.70, 0.05));
      for (let fl = 0; fl < floors; fl++) {
        const wy = fl === 0 ? 1.55 : 4.25;
        const nx = Math.max(2, Math.floor(w / 3.4));
        for (let i = 0; i < nx; i++) {
          const ox = -w * 0.5 + ((i + 0.5) * w) / nx;
          for (const side of [-1, 1]) {
            const fr = new THREE.Mesh(frameGeo, darkSteelMat);
            fr.position.set(ox, wy, side * (d * 0.5 + 0.02));
            const gl = new THREE.Mesh(winGeo, glassMat);
            gl.position.set(ox, wy, side * (d * 0.5 + 0.05));
            g.add(fr, gl);
          }
        }
        const nz = Math.max(2, Math.floor(d / 3.8));
        for (let i = 0; i < nz; i++) {
          const oz = -d * 0.5 + ((i + 0.5) * d) / nz;
          for (const side of [-1, 1]) {
            const fr = new THREE.Mesh(frameGeo, darkSteelMat);
            fr.position.set(side * (w * 0.5 + 0.02), wy, oz);
            fr.rotation.y = Math.PI * 0.5;
            const gl = new THREE.Mesh(winGeo, glassMat);
            gl.position.set(side * (w * 0.5 + 0.05), wy, oz);
            gl.rotation.y = Math.PI * 0.5;
            g.add(fr, gl);
          }
        }
      }
    }

    if (roofType === 'flat') {
      // Toit-terrasse / rooftop moderne avec acrotère
      const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w - 0.3, 0.14, d - 0.3)), rooftopMat);
      deck.position.y = wallH + 0.04;
      deck.receiveShadow = true;
      g.add(deck);
      for (const sz of [-d * 0.5 + 0.14, d * 0.5 - 0.14]) {
        const p = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.1, 0.72, 0.26)), darkSteelMat);
        p.position.set(0, wallH + 0.36, sz);
        p.castShadow = true;
        g.add(p);
      }
      for (const sx of [-w * 0.5 + 0.14, w * 0.5 - 0.14]) {
        const p = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.72, d + 0.1)), darkSteelMat);
        p.position.set(sx, wallH + 0.36, 0);
        p.castShadow = true;
        g.add(p);
      }
    } else {
      const rw = w + 1.2;
      const rd = d + 1.2;
      const rawRoof = roofType === 'gable' ? buildGableRoofGeo(rw, rd, roofH) : buildHippedRoofGeo(rw, rd, roofH);
      const slopeGeo = trackGeo(projectSlopeRoofUVs(rawRoof, null, ROOF_TILE_SCALE_M));
      rawRoof.dispose();
      const rm = registerRoof(new THREE.Mesh(slopeGeo, fallbackRoofMat), roofVar);
      rm.position.y = wallH;
      g.add(rm);

      if (addSolar) {
        // Panneaux photovoltaïques sur le versant exposé au soleil (+Z pour faîtage X, +X pour faîtage Z)
        const ridgeAlongX = rw >= rd;
        if (ridgeAlongX) {
          const slopeAng = Math.atan2(roofH, rd * 0.5);
          const slopeLen = Math.hypot(roofH, rd * 0.5);
          const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.80, 0.08, slopeLen * 0.64)), solarMat);
          panel.position.set(0, wallH + roofH * 0.52 + 0.08, rd * 0.25);
          panel.rotation.x = slopeAng;
          panel.castShadow = true;
          g.add(panel);
        } else {
          const slopeAng = Math.atan2(roofH, rw * 0.5);
          const slopeLen = Math.hypot(roofH, rw * 0.5);
          const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(slopeLen * 0.64, 0.08, d * 0.82)), solarMat);
          panel.position.set(rw * 0.25, wallH + roofH * 0.52 + 0.08, 0);
          panel.rotation.z = -slopeAng;
          panel.castShadow = true;
          g.add(panel);
        }
      }
    }

    root.add(g);
    groundedObjs.push({ obj: g, x: wx, z: wz, yOff: 0.09 });
    colliders.push({ x: wx, z: wz, w: w + 0.4, d: d + 0.4, yaw: PLACE_YAW, h: wallH + roofH });
    return g;
  };

  // ---------------------------------------------------------------------------
  // A. OFFICE DE TOURISME DE SANGUINET (calé sur IGN 48864,-1626 & Google Maps 2026)
  //    Grand corps principal en tuiles canal face à la Place du Marché + aile SE + retour SW
  // ---------------------------------------------------------------------------
  const officeMain = buildCivicVolume({
    lx: -1.5, lz: -31.5, w: 23.5, d: 14.5, wallH: 5.4, roofH: 3.1,
    roofType: 'hip', wallMat: stuccoMat, roofVar: 'a', addWindows: true, addBaseBrick: true,
  });
  // Porche vitré & enseigne « OFFICE DE TOURISME · SANGUINET » côté Rue du Château d'Eau (+Z local)
  {
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.6, 0.22, 2.4)), darkSteelMat);
    canopy.position.set(-1.5, 3.35, 8.3);
    canopy.castShadow = true;
    const signTex = trackTex(makeSignTexture('OFFICE DE TOURISME', 'SANGUINET · GRANDS LACS'));
    const signMat = trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 }));
    const sign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.72, 0.12)), signMat);
    sign.position.set(-1.5, 3.82, 9.52);
    officeMain.add(canopy, sign);
  }
  // Aile SE de l'Office de Tourisme le long de la Rue du Château d'Eau
  buildCivicVolume({
    lx: 16.0, lz: -30.5, w: 13.5, d: 7.4, wallH: 4.2, roofH: 1.9,
    roofType: 'gable', wallMat: stuccoMat, roofVar: 'a', addWindows: true,
  });
  // Retour SW vers l'Av. des Grands Lacs / D652 (emprise IGN 48784,-1868)
  buildCivicVolume({
    lx: -26.5, lz: -31.0, w: 15.0, d: 8.2, wallH: 4.2, roofH: 2.1,
    roofType: 'hip', wallMat: warmWallMat, roofVar: 'b', addWindows: true,
  });

  // ---------------------------------------------------------------------------
  // B. ÉCOLE MATERNELLE (emprises IGN 48862,-2017 / 48948,-2168 / 48962,-2002 / 49178,-1901)
  //    2 ailes parallèles solaires côté D652 + aile NE solaire face Av. du Born + cour ludique en « 8 »
  // ---------------------------------------------------------------------------
  buildCivicVolume({
    lx: -45.5, lz: -56.5, w: 8.8, d: 44.0, wallH: 3.9, roofH: 2.0,
    roofType: 'gable', wallMat: warmWallMat, roofVar: 'b', addWindows: true, addSolar: true,
  });
  buildCivicVolume({
    lx: -34.5, lz: -55.5, w: 7.8, d: 31.5, wallH: 3.8, roofH: 1.9,
    roofType: 'gable', wallMat: warmWallMat, roofVar: 'b', addWindows: true, addSolar: true,
  });
  buildCivicVolume({
    lx: -22.5, lz: -85.0, w: 27.5, d: 10.2, wallH: 4.0, roofH: 2.1,
    roofType: 'gable', wallMat: warmWallMat, roofVar: 'b', addWindows: true, addSolar: true,
  });

  // C. Cour ludique en forme de « 8 » de l'École maternelle (entre les 3 ailes solaires et l'Office de Tourisme)
  {
    const fig8 = [
      { lx: -15.5, lz: -53.5, r: 8.6 },
      { lx: -7.5,  lz: -62.0, r: 9.0 },
    ];
    for (const c of fig8) {
      const [wx, wz] = toWorld(c.lx, c.lz);
      const track = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(c.r + 1.15, c.r + 1.15, 0.22, 28)), playTrackMat);
      track.position.set(wx, 0, wz);
      track.receiveShadow = true;
      const border = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(c.r + 0.35, c.r + 0.35, 0.26, 28)), curbStoneMat);
      border.position.set(wx, 0, wz);
      border.receiveShadow = true;
      const sand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(c.r, c.r, 0.30, 28)), playSandMat);
      sand.position.set(wx, 0, wz);
      sand.receiveShadow = true;
      root.add(track, border, sand);
      groundedObjs.push({ obj: track, x: wx, z: wz, yOff: 0.08 });
      groundedObjs.push({ obj: border, x: wx, z: wz, yOff: 0.09 });
      groundedObjs.push({ obj: sand, x: wx, z: wz, yOff: 0.10 });
    }
    // Îlot central planté (lobe NE) + jeu en bois (lobe SW)
    const [ix, iz] = toWorld(-7.5, -62.0);
    const mound = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.8, 3.4, 0.42, 20)), playLawnMat);
    mound.position.set(ix, 0, iz);
    mound.receiveShadow = true;
    root.add(mound);
    groundedObjs.push({ obj: mound, x: ix, z: iz, yOff: 0.20 });

    const [jx, jz] = toWorld(-15.5, -53.5);
    const playDome = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.6, 2.0, 7)), timberMat);
    playDome.position.set(jx, 1.0, jz);
    playDome.castShadow = true;
    root.add(playDome);
    groundedObjs.push({ obj: playDome, x: jx, z: jz, yOff: 0.24 });

    // Préau clair incurvé reliant la cour maternelle à la liaison centrale
    const [px, pz] = toWorld(10.5, -45.5);
    const preau = new THREE.Group();
    preau.position.set(px, 0, pz);
    preau.rotation.y = PLACE_YAW;
    const pRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 0.20, 7.2)), modularWhiteMat);
    pRoof.position.y = 3.25;
    pRoof.castShadow = true;
    pRoof.receiveShadow = true;
    preau.add(pRoof);
    const pCol = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 6));
    for (const cx of [-4.4, 0, 4.4]) {
      for (const cz of [-2.9, 2.9]) {
        const col = new THREE.Mesh(pCol, darkSteelMat);
        col.position.set(cx, 1.6, cz);
        col.castShadow = true;
        preau.add(col);
      }
    }
    root.add(preau);
    groundedObjs.push({ obj: preau, x: px, z: pz, yOff: 0.09 });
  }

  // ---------------------------------------------------------------------------
  // 4. 107 RUE DU CHÂTEAU D'EAU (L'AMASSA / SALLE DES FÊTES — IGN 49253,-1307),
  //    ÉCOLE ÉLÉMENTAIRE / ESPACE GEMME (IGN 49682,-1534) & MODULAIRES BLANCS (IGN 49589,-915)
  // ---------------------------------------------------------------------------
  // Grand corps principal 107 Rue du Château d'Eau (toit tuiles 4 pentes Poly Haven CC0)
  buildCivicVolume({
    lx: 46.5, lz: -35.0, w: 25.0, d: 21.5, wallH: 6.4, roofH: 3.6,
    roofType: 'hip', wallMat: stuccoMat, roofVar: 'a', addWindows: true, addBaseBrick: false,
  });
  // Volume liaison moderne toit-terrasse anthracite (entre Office de Tourisme, Cour 8 et 107 Rue du Château d'Eau)
  buildCivicVolume({
    lx: 24.0, lz: -44.0, w: 15.0, d: 12.5, wallH: 4.5, roofH: 0.4,
    roofType: 'flat', wallMat: warmWallMat, addWindows: true,
  });

  // Grand chapiteau pyramidal blanc au bord NW de la cour (très visible sur Google Maps 2026)
  {
    const [sx, sz] = toWorld(25.0, -59.5);
    const sail = new THREE.Group();
    sail.position.set(sx, 0, sz);
    sail.rotation.y = PLACE_YAW;
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6));
    for (const px of [-3.8, 3.8]) {
      for (const pz of [-3.8, 3.8]) {
        const p = new THREE.Mesh(poleGeo, darkSteelMat);
        p.position.set(px, 1.6, pz);
        p.castShadow = true;
        sail.add(p);
      }
    }
    const tent = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(5.6, 2.1, 4).rotateY(Math.PI * 0.25)), whiteSailMat);
    tent.position.y = 4.15;
    tent.castShadow = true;
    tent.receiveShadow = true;
    sail.add(tent);
    root.add(sail);
    groundedObjs.push({ obj: sail, x: sx, z: sz, yOff: 0.09 });
  }

  // École élémentaire / Espace Gemme (emprise IGN 49682,-1534 alignée exactement sur PLACE_YAW)
  buildCivicVolume({
    lx: 31.5, lz: -77.5, w: 11.2, d: 23.5, wallH: 4.6, roofH: 2.3,
    roofType: 'hip', wallMat: warmWallMat, roofVar: 'b', addWindows: true,
  });
  buildCivicVolume({
    lx: 55.5, lz: -88.5, w: 34.0, d: 10.6, wallH: 4.6, roofH: 2.2,
    roofType: 'hip', wallMat: stuccoMat, roofVar: 'a', addWindows: true,
  });
  buildCivicVolume({
    lx: 77.0, lz: -77.5, w: 12.2, d: 16.5, wallH: 4.4, roofH: 2.2,
    roofType: 'hip', wallMat: stuccoMat, roofVar: 'a', addWindows: true,
  });
  // Bâtiment préfabriqué gris clair au cœur de la cour/parking (visible juste derrière 107 Rue du Château d'Eau)
  buildCivicVolume({
    lx: 56.0, lz: -69.5, w: 18.0, d: 8.6, wallH: 3.4, roofH: 0.3,
    roofType: 'flat', wallMat: lightPrefabMat, addWindows: true,
  });

  // Ensemble de modulaires blancs en grille (emprise IGN 49589,-915 — entre 107 Rue du Château d'Eau et le Cimetière)
  {
    const modSpecs = [
      { lx: 85.5, lz: -43.5, w: 10.5, d: 15.5, h: 3.3 },
      { lx: 94.5, lz: -36.5, w: 11.0, d: 19.5, h: 3.3 },
      { lx: 86.5, lz: -29.5, w: 8.5,  d: 10.5, h: 3.2 },
    ];
    for (const ms of modSpecs) {
      const [wx, wz] = toWorld(ms.lx, ms.lz);
      const mg = new THREE.Group();
      mg.position.set(wx, 0, wz);
      mg.rotation.y = PLACE_YAW;
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ms.w, ms.h, ms.d)), modularWhiteMat);
      body.position.y = ms.h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      mg.add(body);
      // Joints de toiture modulaire gris clair (effet grille fidèle à Google Maps 2026)
      const nRibs = Math.max(2, Math.floor(ms.d / 3.0));
      for (let ri = 0; ri <= nRibs; ri++) {
        const rz = -ms.d * 0.5 + (ri * ms.d) / nRibs;
        const rib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ms.w + 0.08, 0.08, 0.14)), zincMat);
        rib.position.set(0, ms.h + 0.04, rz);
        mg.add(rib);
      }
      const midRib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.08, ms.d + 0.08)), zincMat);
      midRib.position.set(0, ms.h + 0.04, 0);
      mg.add(midRib);
      root.add(mg);
      groundedObjs.push({ obj: mg, x: wx, z: wz, yOff: 0.08 });
      colliders.push({ x: wx, z: wz, w: ms.w + 0.3, d: ms.d + 0.3, yaw: PLACE_YAW, h: ms.h + 0.2 });
    }
  }

  // Marquages blancs de la cour/parking derrière 107 Rue du Château d'Eau
  {
    const [cx, cz] = toWorld(56.0, -56.5);
    const lotGroup = new THREE.Group();
    lotGroup.position.set(cx, 0, cz);
    lotGroup.rotation.y = PLACE_YAW;
    for (let i = 0; i < 8; i++) {
      const lx = -12.0 + i * 3.2;
      const ln = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.02, 4.6)), paintLineMat);
      ln.position.set(lx, 0.02, 0);
      lotGroup.add(ln);
    }
    root.add(lotGroup);
    groundedObjs.push({ obj: lotGroup, x: cx, z: cz, yOff: 0.10 });
  }

  // ---------------------------------------------------------------------------
  // 5. MARCHÉ DE PLEIN AIR SUR LA PLACE 100 % OUVERTE (barnums rayés + étals GLB)
  // ---------------------------------------------------------------------------
  const crateColors = ['#d9462f', '#e88d25', '#4c9438', '#f2d04e', '#e8dcd0', '#8d4c8a'];
  const crateMats = crateColors.map(c => trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.84 })));
  const clothMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 0.9 })),
    trackMat(new THREE.MeshStandardMaterial({ color: '#c84b36', roughness: 0.88 })),
    trackMat(new THREE.MeshStandardMaterial({ color: '#2b5f8a', roughness: 0.88 })),
  ];
  const crateGeo = trackGeo(new THREE.BoxGeometry(0.54, 0.24, 0.42));

  const awningPalettes = [
    ['#c95134', '#f7f1e3'],
    ['#2a628f', '#f4f7fa'],
    ['#3d7044', '#f4efe2'],
    ['#d9932c', '#faf4e6'],
  ];
  const awningMats = awningPalettes.map(([a, b]) => trackMat(new THREE.MeshStandardMaterial({
    map: trackTex(makeAwningTex(a, b)),
    roughness: 0.86,
    side: THREE.DoubleSide,
  })));

  const buildMarketStall = (lx, lz, faceDirZ, paletteIdx) => {
    const [wx, wz] = toWorld(lx, lz);
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    g.rotation.y = PLACE_YAW + (faceDirZ < 0 ? Math.PI : 0);

    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 2.45, 6));
    for (const px of [-1.55, 1.55]) {
      for (const pz of [-0.95, 0.95]) {
        const p = new THREE.Mesh(poleGeo, darkSteelMat);
        p.position.set(px, 1.22, pz);
        p.castShadow = true;
        g.add(p);
      }
    }
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.06, 2.4)), awningMats[paletteIdx % awningMats.length]);
    roof.position.set(0, 2.42, 0.08);
    roof.rotation.x = 0.15;
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    const tbl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.0, 0.82, 0.92)), clothMats[paletteIdx % clothMats.length]);
    tbl.position.set(0, 0.41, 0.22);
    tbl.castShadow = true;
    tbl.receiveShadow = true;
    g.add(tbl);

    for (let ci = 0; ci < 5; ci++) {
      const cr = new THREE.Mesh(crateGeo, crateMats[(paletteIdx * 2 + ci) % crateMats.length]);
      cr.position.set(-1.12 + ci * 0.56, 0.94, 0.22);
      cr.castShadow = true;
      g.add(cr);
    }

    root.add(g);
    groundedObjs.push({ obj: g, x: wx, z: wz, yOff: 0.11 });
  };

  for (const [lx, pi] of [[-19.5, 0], [-12.5, 1], [-5.5, 2], [5.5, 3], [12.5, 0], [19.5, 1]]) {
    buildMarketStall(lx, -5.8, +1, pi);
    buildMarketStall(lx, 5.8, -1, (pi + 2) % 4);
  }

  // ---------------------------------------------------------------------------
  // 6. JEUNES ARBRES D'ALIGNEMENT PROPORTIONNÉS (5,2–6,2 m) + ARBRES DES COURS
  // ---------------------------------------------------------------------------
  const treeSpots = [];
  for (const lx of [-20, -12, -4, 4, 12, 20]) {
    treeSpots.push({ lx, lz: -10.4, h: 5.3 + ((Math.abs(lx) * 7) % 11) * 0.06, pit: true });
    treeSpots.push({ lx, lz: 10.4,  h: 5.4 + ((Math.abs(lx) * 9) % 11) * 0.06, pit: true });
  }
  // Arbres d'ombrage dans la cour maternelle (autour du 8) et sur le parking / cour derrière 107 Rue du Château d'Eau
  treeSpots.push({ lx: -22.5, lz: -66.5, h: 6.2, pit: false });
  treeSpots.push({ lx: -6.5,  lz: -63.0, h: 5.8, pit: false });
  treeSpots.push({ lx: 3.5,   lz: -57.5, h: 6.0, pit: false });
  treeSpots.push({ lx: 43.0,  lz: -58.0, h: 6.4, pit: false });
  treeSpots.push({ lx: 69.5,  lz: -58.5, h: 6.2, pit: false });

  const pitCurbGeo = trackGeo(new THREE.BoxGeometry(1.55, 0.12, 1.55));
  const pitSoilGeo = trackGeo(new THREE.BoxGeometry(1.26, 0.14, 1.26));
  for (const ts of treeSpots) {
    const [wx, wz] = toWorld(ts.lx, ts.lz);
    ts.x = wx;
    ts.z = wz;
    if (ts.pit) {
      const pit = new THREE.Group();
      pit.position.set(wx, 0, wz);
      pit.rotation.y = PLACE_YAW;
      const c = new THREE.Mesh(pitCurbGeo, curbStoneMat);
      c.position.y = 0.06;
      c.receiveShadow = true;
      const s = new THREE.Mesh(pitSoilGeo, soilDarkMat);
      s.position.y = 0.06;
      s.receiveShadow = true;
      pit.add(c, s);
      root.add(pit);
      groundedObjs.push({ obj: pit, x: wx, z: wz, yOff: 0.09 });
    }
  }

  let treeTrunkInst = null;
  let treeCrownInst = null;
  const updateTreeInstances = () => {
    if (!treeTrunkInst || !treeCrownInst) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeSpots.length; i++) {
      const ts = treeSpots[i];
      const gy = sampleGroundYAt(ts.x, ts.z) + 0.12;
      const r = ts.h * 0.52; // houppier large, arbres de place bien fournis
      dummy.position.set(ts.x, gy, ts.z);
      dummy.rotation.set(0, (i * 2.39996) % (Math.PI * 2), 0);
      dummy.scale.set(r, ts.h, r);
      dummy.updateMatrix();
      treeTrunkInst.setMatrixAt(i, dummy.matrix);
      treeCrownInst.setMatrixAt(i, dummy.matrix);
    }
    treeTrunkInst.instanceMatrix.needsUpdate = true;
    treeCrownInst.instanceMatrix.needsUpdate = true;
    treeTrunkInst.computeBoundingSphere();
    treeCrownInst.computeBoundingSphere();
  };

  // ---------------------------------------------------------------------------
  // 7. MOBILIER URBAIN, PARKING NW & STATIONNEMENTS ALLÉE RABA (face au cimetière)
  // ---------------------------------------------------------------------------
  const buildBench = (lx, lz, faceSign) => {
    const [wx, wz] = toWorld(lx, lz);
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    g.rotation.y = PLACE_YAW + (faceSign < 0 ? Math.PI : 0);
    const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.08, 0.48)), timberMat);
    seat.position.set(0, 0.46, 0);
    seat.castShadow = true;
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.36, 0.07)), timberMat);
    back.position.set(0, 0.72, -0.22);
    back.rotation.x = -0.14;
    back.castShadow = true;
    for (const bx of [-0.76, 0.76]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.46, 0.46)), darkSteelMat);
      leg.position.set(bx, 0.23, 0);
      g.add(leg);
    }
    g.add(seat, back);
    root.add(g);
    groundedObjs.push({ obj: g, x: wx, z: wz, yOff: 0.10 });
  };
  for (const lx of [-16, -8, 0, 8, 16]) {
    buildBench(lx, -10.4, +1);
    buildBench(lx, 10.4, -1);
  }

  // Potelets piétons entrée NW
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.06, 0.85, 8));
  const bollardCapGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.058, 0.10, 8));
  for (let i = 0; i < 12; i++) {
    const lz = -14.8 + i * 1.95;
    const [wx, wz] = toWorld(-25.8, lz);
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    const body = new THREE.Mesh(bollardGeo, darkSteelMat);
    body.position.y = 0.425;
    body.castShadow = true;
    const cap = new THREE.Mesh(bollardCapGeo, paintLineMat);
    cap.position.y = 0.76;
    g.add(body, cap);
    root.add(g);
    groundedObjs.push({ obj: g, x: wx, z: wz, yOff: 0.08 });
  }

  // Jardinières fleuries aux entrées
  const planterCoords = [
    [-24.4, -3.2], [-24.4, 3.2],
    [25.2, -3.2], [25.2, 3.2],
    [-10.0, -14.5], [10.0, -14.5],
  ];
  const planterBoxGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.56, 0.75));
  const bushGeo = trackGeo(new THREE.DodecahedronGeometry(0.32, 1));
  const bloomGeo = trackGeo(new THREE.DodecahedronGeometry(0.14, 0));
  planterCoords.forEach(([lx, lz], pi) => {
    const [wx, wz] = toWorld(lx, lz);
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    g.rotation.y = PLACE_YAW + (Math.abs(lx) > 20 ? Math.PI * 0.5 : 0);
    const box = new THREE.Mesh(planterBoxGeo, curbStoneMat);
    box.position.y = 0.28;
    box.castShadow = true;
    box.receiveShadow = true;
    g.add(box);
    for (const bx of [-0.42, 0, 0.42]) {
      const b = new THREE.Mesh(bushGeo, foliagePotMat);
      b.position.set(bx, 0.66, 0);
      b.scale.set(1.0, 0.75, 0.85);
      b.castShadow = true;
      g.add(b);
      const fl = new THREE.Mesh(bloomGeo, pi % 2 === 0 ? flowerLavMat : flowerGoldMat);
      fl.position.set(bx + 0.06, 0.88, 0.04);
      g.add(fl);
    }
    root.add(g);
    groundedObjs.push({ obj: g, x: wx, z: wz, yOff: 0.09 });
  });

  // 6 candélabres de place le long de la promenade
  const lampCoords = [
    [-22.5, -13.2], [-6.5, -13.2], [9.5, -13.2], [24.5, -13.2],
    [-16.0, 11.4], [8.0, 11.4],
  ];
  const mastGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.09, 4.7, 8));
  const headGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.16, 0.34, 10));
  for (const [lx, lz] of lampCoords) {
    const [wx, wz] = toWorld(lx, lz);
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    const mast = new THREE.Mesh(mastGeo, darkSteelMat);
    mast.position.y = 2.35;
    mast.castShadow = true;
    const head = new THREE.Mesh(headGeo, lanternMat);
    head.position.y = 4.76;
    const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 0.16, 10)), darkSteelMat);
    cap.position.y = 4.98;
    g.add(mast, head, cap);

    if (nightLights && lampGlowTex) {
      const spMat = trackMat(new THREE.SpriteMaterial({
        map: lampGlowTex,
        color: '#ffcf7a',
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      const sp = new THREE.Sprite(spMat);
      sp.position.set(0, 4.72, 0);
      sp.scale.set(3.4, 3.4, 1);
      g.add(sp);
      glowSprites.push(spMat);
    }
    root.add(g);
    groundedObjs.push({ obj: g, x: wx, z: wz, yOff: 0.09 });
  }

  // Panneau totem « PLACE DU MARCHÉ · L'AMASSA »
  {
    const [wx, wz] = toWorld(-25.4, -12.6);
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    g.rotation.y = PLACE_YAW + Math.PI * 0.5;
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 2.35, 0.14)), darkSteelMat);
    frame.position.y = 1.18;
    frame.castShadow = true;
    const faceTex = trackTex(makeSignTexture('PLACE DU MARCHÉ', 'MERCREDI & SAMEDI · L’AMASSA'));
    const faceMat = trackMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.42 }));
    const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.02, 0.52, 0.16)), faceMat);
    panel.position.y = 1.82;
    g.add(frame, panel);
    root.add(g);
    groundedObjs.push({ obj: g, x: wx, z: wz, yOff: 0.08 });
  }

  // Voitures garées : poche NW (4 voitures) + rangée Allée Raba côté SW de la résidence en L (7 voitures, visible Google Maps 2026)
  const parkingSlots = [];
  const carColors = ['#3b5978', '#c8cdd4', '#8f2d2d', '#2b313a', '#d4c9b2', '#3c6b53', '#e5e7eb'];
  for (let i = 0; i < 6; i++) {
    if (i === 2 || i === 5) continue;
    const lz = -12.2 + i * 2.55;
    const [cx, cz] = toWorld(-29.8, lz);
    parkingSlots.push({ x: cx, z: cz, yaw: PLACE_YAW + 0.18 + Math.PI * 0.5, color: carColors[i % carColors.length] });
  }
  // Quelques voitures garées dans le parking derrière 107 Rue du Château d'Eau (visible Google Maps 2026)
  for (let i = 0; i < 6; i++) {
    if (i === 2) continue;
    const [cx, cz] = toWorld(45.5 + i * 3.2, -56.5);
    parkingSlots.push({ x: cx, z: cz, yaw: PLACE_YAW + Math.PI * 0.5, color: carColors[(i + 1) % carColors.length] });
  }
  // Allée Raba (bande de stationnement libre côté SW de l'aile principale de la résidence : lx = -18..+10, lz = +25.0)
  for (let i = 0; i < 8; i++) {
    const lx = -17.5 + i * 3.4;
    const [wx, wz] = toWorld(lx, 24.8);
    const mark = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.02, 4.4)), paintLineMat);
    mark.position.set(wx, 0, wz);
    mark.rotation.y = PLACE_YAW;
    root.add(mark);
    groundedObjs.push({ obj: mark, x: wx, z: wz, yOff: 0.09 });
    if (i < 7 && i !== 3) {
      const [cx, cz] = toWorld(lx + 1.7, 24.8);
      parkingSlots.push({ x: cx, z: cz, yaw: PLACE_YAW + Math.PI * 0.5, color: carColors[(i + 2) % carColors.length] });
    }
  }

  // ---------------------------------------------------------------------------
  // 8. CHARGEMENTS ASYNCHRONES (tuiles Poly Haven, arbres pack, étals GLB, voitures)
  // ---------------------------------------------------------------------------
  let parkedCarsCtrl = null;
  let staticMerger = null;

  const rebuildStaticMerge = () => {
    if (!staticMerger) {
      const excl = [];
      if (parkedCarsCtrl?.group) excl.push(parkedCarsCtrl.group);
      staticMerger = createStaticMerger(root, { exclude: excl });
    }
    root.updateMatrixWorld(true);
    staticMerger.run();
  };

  const updateLayout = () => {
    for (const s of drapedSurfaces) {
      const pos = s.geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, sampleGroundYAt(s.worldX[i], s.worldZ[i]) + s.yOff);
      }
      pos.needsUpdate = true;
      s.geo.computeVertexNormals();
      s.geo.computeBoundingBox();
      s.geo.computeBoundingSphere();
    }
    for (const p of groundedObjs) {
      p.obj.position.y = sampleGroundYAt(p.x, p.z) + p.yOff;
    }
    updateTreeInstances();
    parkedCarsCtrl?.refresh?.();
    if (staticMerger) rebuildStaticMerge();
  };

  const ready = (async () => {
    const roofTask = Promise.all([
      createPolyhavenRoofMaterial({ variant: 'a', maxAniso, vertexColors: false, color: '#ffffff' }),
      createPolyhavenRoofMaterial({ variant: 'b', maxAniso, vertexColors: false, color: '#ffffff' }),
    ]).then(([matA, matB]) => {
      if (disposed) { matA.dispose(); matB.dispose(); return; }
      trackMat(matA);
      trackMat(matB);
      for (const { mesh, variant } of roofMeshes) {
        mesh.material = variant === 'b' ? matB : matA;
      }
    }).catch(() => {});

    const treesTask = getPackTrees().then(pack => {
      if (disposed || !pack?.oak) return;
      const oak = pack.oak;
      // Mêmes matériaux que les arbres de Beau-Rivage (couleurs de sommets, textures, alphaTest)
      const trunkMat = trackMat(oak.barkMat.clone());
      const leafMat = trackMat(oak.leafMat.clone());

      treeTrunkInst = new THREE.InstancedMesh(oak.trunkGeo, trunkMat, treeSpots.length);
      treeCrownInst = new THREE.InstancedMesh(oak.crownGeo, leafMat, treeSpots.length);
      treeTrunkInst.castShadow = true;
      treeTrunkInst.receiveShadow = true;
      treeCrownInst.castShadow = true;
      treeCrownInst.receiveShadow = true;
      treeTrunkInst.matrixAutoUpdate = false;
      treeCrownInst.matrixAutoUpdate = false;
      treeTrunkInst.updateMatrix();
      treeCrownInst.updateMatrix();
      root.add(treeTrunkInst, treeCrownInst);
      updateTreeInstances();
    }).catch(() => {});

    const glbStalls = [
      { id: 'etal_marche_producteur', lx: -16.0, lz: -5.8, rot: 0 },
      { id: 'etal_marche_nocturne',   lx: -9.0,  lz: -5.8, rot: 0 },
      { id: 'etal_marche_producteur', lx: 9.0,   lz: -5.8, rot: 0 },
      { id: 'etal_marche_nocturne',   lx: 16.0,  lz: -5.8, rot: 0 },
      { id: 'etal_marche_producteur', lx: -16.0, lz: 5.8,  rot: Math.PI },
      { id: 'etal_marche_nocturne',   lx: -9.0,  lz: 5.8,  rot: Math.PI },
      { id: 'etal_marche_producteur', lx: 9.0,   lz: 5.8,  rot: Math.PI },
      { id: 'etal_marche_nocturne',   lx: 16.0,  lz: 5.8,  rot: Math.PI },
    ];
    const stallsTask = Promise.all(glbStalls.map(async st => {
      try {
        const src = await loadSanguinetDecor(st.id);
        if (!src || disposed) return;
        const obj = src.clone(true);
        const [wx, wz] = toWorld(st.lx, st.lz);
        obj.position.set(wx, sampleGroundYAt(wx, wz) + 0.11, wz);
        obj.rotation.y = PLACE_YAW + st.rot;
        obj.traverse(o => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        root.add(obj);
        groundedObjs.push({ obj, x: wx, z: wz, yOff: 0.11 });
      } catch {}
    }));

    const carsTask = Promise.resolve().then(() => {
      if (disposed || !parkingSlots.length) return;
      parkedCarsCtrl = mountRealParkedCars(
        root,
        () => parkingSlots.map(s => ({
          x: s.x,
          y: sampleGroundYAt(s.x, s.z) + 0.08,
          z: s.z,
          yaw: s.yaw,
          color: s.color,
        })),
        {
          castShadow: true,
          receiveShadow: true,
          name: 'PlaceMarcheAndRabaCars',
        },
      );
    }).catch(() => {});

    await Promise.all([roofTask, treesTask, stallsTask, carsTask]);
    if (!disposed) rebuildStaticMerge();
  })();

  const setNightGlow = lvl => {
    nightLevel = Math.max(0, Math.min(1, lvl));
    for (const e of nightEmissives) {
      e.mat.emissive.copy(e.col);
      e.mat.emissiveIntensity = e.base + nightLevel * e.boost;
    }
    for (const sp of glowSprites) {
      sp.opacity = nightLevel * 0.55;
    }
  };

  updateLayout();
  setNightGlow(0);

  const dispose = () => {
    disposed = true;
    staticMerger?.dispose?.();
    parkedCarsCtrl?.dispose?.();
    for (const g of ownedGeos) g.dispose?.();
    for (const m of ownedMats) {
      if (!m?.userData?.shared) m?.dispose?.();
    }
    for (const t of ownedTex) {
      if (!t?.userData?.shared) t?.dispose?.();
    }
    root.removeFromParent();
  };

  return {
    root,
    ready,
    colliders,
    updateLayout,
    setNightGlow,
    setVisible: v => { root.visible = Boolean(v); },
    dispose,
  };
}
