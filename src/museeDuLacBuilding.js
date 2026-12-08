// Modélisation 3D dédiée du Musée du Lac de Sanguinet (112 Place de la Mairie · emprise IGN [49733, -2128])
// - Emprise exacte : 15,13 m × 14,13 m, orientée à +31,5° (façade principale -Z donnant sur la Place de la Mairie,
//   flanc sud-est +Z longeant l'Allée de la Pirogue)
// - Architecture landaise + extension muséographique : enduit chaux crème, soubassement en pierre/garluche,
//   chaînages d'angle en pierre blonde, bardage bois maritime contemporain, toiture 4 pans en tuiles canal
//   terre cuite avec lanterneau vitré zénithal, porche d'entrée vitré laissant apercevoir une pirogue éclairée
//   à l'intérieur, enseigne « MUSÉE DU LAC · MUSÉE DE FRANCE », parvis dallé, bancs & totem bleu-or.
import * as THREE from 'three';
import { applyPoliigonPbr, applyPoliigonNormalRough, getSharedCanalTileTextures, getSharedPlasterTextures } from './pbrTextures.js';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { getLeafTexture } from './ezTreeTextures.js';
import { createSharedGltfLoader } from './landmarks.js';
import { createStaticMerger } from './staticMerge.js';
import { mergeStaticMeshesByMaterial } from './geometryBatch.js';

import { MUSEE_LAC_POS, isMuseeDuLacBuilding } from './buildingFilters.js';
export { MUSEE_LAC_POS, isMuseeDuLacBuilding };

function makeTimberCladdingTex() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#8b623f';
  ctx.fillRect(0, 0, 256, 256);
  const slats = 18;
  const sw = 256 / slats;
  for (let i = 0; i < slats; i++) {
    const x = i * sw;
    const tone = (i % 3 === 0 ? 10 : i % 3 === 1 ? -8 : 2);
    ctx.fillStyle = `rgb(${144 + tone},${102 + tone},${66 + tone})`;
    ctx.fillRect(x + 1, 0, sw - 2, 256);
    ctx.fillStyle = 'rgba(28,16,8,0.45)';
    ctx.fillRect(x, 0, 1.5, 256);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.4, 1.2);
  return tex;
}

function makeMuseumSignTex() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 512, 128);
  g.addColorStop(0, '#0f284c');
  g.addColorStop(1, '#1a4173');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 42px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MUSÉE DU LAC', 256, 64);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 20px Inter, Arial, sans-serif';
  ctx.fillText('ARCHÉOLOGIE SUBAQUATIQUE · SANGUINET', 256, 100);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTotemTex() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 384;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 384);
  g.addColorStop(0, '#0c2344');
  g.addColorStop(0.7, '#133768');
  g.addColorStop(1, '#1b4a82');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 384);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 0, 128, 12);
  ctx.fillRect(16, 126, 96, 3);
  ctx.fillStyle = '#fffbeb';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MUSÉE', 64, 58);
  ctx.fillText('DU LAC', 64, 86);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 13px Inter, Arial, sans-serif';
  ctx.fillText('3 800 ANS', 64, 162);
  ctx.fillText('D’HISTOIRE', 64, 182);
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 12px Inter, Arial, sans-serif';
  ctx.fillText('PIROGUES', 64, 224);
  ctx.fillText('VILLAGES', 64, 244);
  ctx.fillText('ENGLOUTIS', 64, 264);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMuseumGalleryBackdropTex() {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 512;
  const ctx = cv.getContext('2d');

  // Fond architectural muséographique bleu-nuit ardoise
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0.0, '#0a1628');
  bg.addColorStop(0.65, '#112540');
  bg.addColorStop(1.0, '#0b192d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Cônes de lumière zénithale chaude des rails de spots
  for (const sx of [210, 512, 814]) {
    const beam = ctx.createRadialGradient(sx, 70, 12, sx, 250, 260);
    beam.addColorStop(0.0, 'rgba(255, 222, 158, 0.36)');
    beam.addColorStop(0.45, 'rgba(245, 198, 120, 0.14)');
    beam.addColorStop(1.0, 'rgba(245, 198, 120, 0)');
    ctx.fillStyle = beam;
    ctx.fillRect(sx - 260, 0, 520, 512);
  }

  // Halo subaquatique CRESS (stratigraphie & pieux immergés de Losa / Matocq)
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.24)';
  ctx.lineWidth = 2;
  for (let w = 0; w < 5; w++) {
    ctx.beginPath();
    const y0 = 268 + w * 26;
    for (let x = 40; x <= 984; x += 24) {
      const yy = y0 + Math.sin(x * 0.015 + w * 1.1) * 8;
      if (x === 40) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Silhouettes de pieux archéologiques et silhouette de pirogue sur la fresque
  ctx.fillStyle = 'rgba(166, 114, 68, 0.38)';
  for (const px of [120, 158, 195, 232, 792, 830, 868, 906]) {
    const h = 110 + ((px * 13) % 42);
    ctx.fillRect(px, 470 - h, 14, h);
  }
  ctx.beginPath();
  ctx.ellipse(512, 342, 190, 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(196, 140, 82, 0.28)';
  ctx.fill();

  // Panneaux latéraux encadrés dorés
  for (const [bx, title, sub] of [
    [54, 'VILLAGES', 'LOSA · PUT BLANC · MATOCQ'],
    [714, 'ARCHÉOLOGIE', '44 PIROGUES MONOXYLES'],
  ]) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.48)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(bx, 116, 256, 238);
    ctx.fillStyle = 'rgba(15, 35, 62, 0.62)';
    ctx.fillRect(bx + 2, 118, 252, 234);
    ctx.fillStyle = '#fde68a';
    ctx.font = '600 22px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, bx + 128, 162);
    ctx.fillStyle = '#bae6fd';
    ctx.font = '400 13px Inter, Arial, sans-serif';
    ctx.fillText(sub, bx + 128, 190);
  }

  // Frise centrale dorée
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(140, 48, 744, 3);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 34px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('3 800 ANS SOUS LES EAUX', 512, 96);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '500 17px Inter, Arial, sans-serif';
  ctx.fillText('CENTRE DE RECHERCHES ET D’ÉTUDES SCIENTIFIQUES DE SANGUINET', 512, 128);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBumpFromCanvas(srcCanvas) {
  const cv = document.createElement('canvas');
  cv.width = srcCanvas.width; cv.height = srcCanvas.height;
  const ctx = cv.getContext('2d');
  ctx.drawImage(srcCanvas, 0, 0);
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
    d[i] = d[i + 1] = d[i + 2] = lum;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  // Linear non-color data map (threejs-textures)
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createMuseeDuLac(scene, { sampleGroundYAt, maxAniso = 4 } = {}) {
  const root = new THREE.Group();
  root.name = 'MuseeDuLacSanguinet';
  scene.add(root);

  const plasterTex = getSharedPlasterTextures({ repeat: [3, 1.5], maxAniso }).map;
  const timberTex = makeTimberCladdingTex();
  const { map: roofTex, bumpMap: roofBumpTex } = getSharedCanalTileTextures({ variant: 'warm', repeat: [3.2, 2.4], maxAniso });
  const signTex = makeMuseumSignTex();
  const totemTex = makeTotemTex();
  const galleryBackdropTex = makeMuseumGalleryBackdropTex();
  const timberBumpTex = makeBumpFromCanvas(timberTex.image);
  timberBumpTex.repeat.copy(timberTex.repeat);

  for (const t of [timberTex, signTex, totemTex, galleryBackdropTex, timberBumpTex]) {
    t.anisotropy = maxAniso;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
  }

  const owned = [galleryBackdropTex];
  const plasterMat = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.88, metalness: 0.02 });
  applyPoliigonNormalRough(plasterMat, 'stucco', { repeat: [2.5, 1.5], maxAniso, normalScale: 0.28, roughness: 0.88, trackArr: owned });
  const timberMat = new THREE.MeshStandardMaterial({ map: timberTex, bumpMap: timberBumpTex, bumpScale: 0.16, roughness: 0.82, metalness: 0.04 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, color: '#e6d5c4', bumpMap: roofBumpTex, bumpScale: 0.28, roughness: 0.84, metalness: 0.03 });
  const ridgeMat = new THREE.MeshStandardMaterial({ color: '#b88264', roughness: 0.84 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#d5c6ac', roughness: 0.86 });
  applyPoliigonPbr(stoneMat, 'stone', { repeat: [2, 2], maxAniso, normalScale: 0.45, tint: '#dfd3bc', roughness: 0.86, trackArr: owned });
  const garlucheMat = new THREE.MeshStandardMaterial({ color: '#6b4228', roughness: 0.94 });
  applyPoliigonPbr(garlucheMat, 'stone', { repeat: [3, 1.5], maxAniso, normalScale: 0.92, tint: '#966544', roughness: 0.95, trackArr: owned });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#263240', roughness: 0.45, metalness: 0.65 });
  applyPoliigonPbr(darkMetalMat, 'zinc', { repeat: [1.5, 1.5], maxAniso, normalScale: 0.42, tint: '#48596c', roughness: 0.52, trackArr: owned });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#cfeaf7', roughness: 0.08, metalness: 0.22, transparent: true, opacity: 0.32, envMapIntensity: 1.65,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffe5b0', emissive: '#ffbe63', emissiveIntensity: 0.85, roughness: 0.6,
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex, roughness: 0.38, metalness: 0.15, emissive: '#173866', emissiveIntensity: 0.32,
  });
  const totemMat = new THREE.MeshStandardMaterial({
    map: totemTex, roughness: 0.38, metalness: 0.18, emissive: '#112a4f', emissiveIntensity: 0.25,
  });
  const parvisMat = new THREE.MeshStandardMaterial({ color: '#d8ceb9', roughness: 0.90 });
  applyPoliigonPbr(parvisMat, 'sidewalk', { repeat: [6, 6], maxAniso, normalScale: 0.55, tint: '#efe6d4', roughness: 0.90, trackArr: owned });
  const woodDarkMat = new THREE.MeshStandardMaterial({ color: '#5c3c22', roughness: 0.85 });
  const pirogueOakMat = new THREE.MeshStandardMaterial({
    color: '#8c5a32', emissive: '#3b210c', emissiveIntensity: 0.35, roughness: 0.72, metalness: 0.04,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    map: getLeafTexture('oak'), color: '#6d9452', alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.88,
  });

  const bldg = new THREE.Group();
  root.add(bldg);
  const forecourtGrp = new THREE.Group();
  const proceduralShell = new THREE.Group();
  bldg.add(forecourtGrp, proceduralShell);

  const W = 15.1, D = 14.1, H = 5.4;

  // 1. Stone forecourt & foundation skirt (handles sloped ground cleanly)
  const parvis = new THREE.Mesh(new THREE.BoxGeometry(W + 3.6, 1.5, D + 5.2), parvisMat);
  parvis.position.set(0, -0.62, -1.2);
  parvis.receiveShadow = true;
  forecourtGrp.add(parvis);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.35, 1.15, D + 0.35), garlucheMat);
  plinth.position.y = 0.55;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  proceduralShell.add(plinth);

  // 2. Main limestone-plastered hall + contemporary timber-clad museum extension wing (west/north)
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), plasterMat);
  mainBody.position.y = H * 0.5 + 0.2;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  proceduralShell.add(mainBody);

  // Contemporary timber cladding accent panels (left & right wings)
  const sideCladL = new THREE.Mesh(new THREE.BoxGeometry(4.2, H - 0.8, 0.28), timberMat);
  sideCladL.position.set(-4.8, H * 0.5 + 0.45, -D * 0.5 - 0.08);
  const sideCladR = new THREE.Mesh(new THREE.BoxGeometry(4.2, H - 0.8, 0.28), timberMat);
  sideCladR.position.set(4.8, H * 0.5 + 0.45, -D * 0.5 - 0.08);
  const rearClad = new THREE.Mesh(new THREE.BoxGeometry(0.28, H - 0.8, 7.6), timberMat);
  rearClad.position.set(-W * 0.5 - 0.08, H * 0.5 + 0.45, 0);
  proceduralShell.add(sideCladL, sideCladR, rearClad);

  // Corner blonde-stone quoins (chaînages d'angle)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const quoin = new THREE.Mesh(new THREE.BoxGeometry(0.62, H + 0.1, 0.62), stoneMat);
      quoin.position.set(sx * (W * 0.5 - 0.18), H * 0.5 + 0.2, sz * (D * 0.5 - 0.18));
      proceduralShell.add(quoin);
    }
  }

  // 3. Authentic 4-slope hipped terracotta canal-tile roof + generous eaves + central skylight lantern
  const roofOver = 0.85;
  const roofH = 3.15;
  const roofGeo = new THREE.ConeGeometry(Math.hypot(W + roofOver * 2, D + roofOver * 2) * 0.5, roofH, 4);
  roofGeo.rotateY(Math.PI / 4);
  // Scale XZ to match exact rectangular aspect ratio
  const diagSq = Math.SQRT2;
  const baseRad = Math.hypot(W + roofOver * 2, D + roofOver * 2) * 0.5;
  const sxRoof = ((W + roofOver * 2) / (baseRad * diagSq));
  const szRoof = ((D + roofOver * 2) / (baseRad * diagSq));
  roofGeo.scale(sxRoof, 1, szRoof);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = H + 0.18 + roofH * 0.5;
  roof.castShadow = true;
  roof.receiveShadow = true;
  proceduralShell.add(roof);

  // Ridge cap beam & museum zenithal skylight over the pirogue gallery
  const skylightFrame = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.72, 2.2), darkMetalMat);
  skylightFrame.position.set(0, H + roofH * 0.88, 0);
  const skylightGlass = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.55, 1.85), warmGlowMat);
  skylightGlass.position.set(0, H + roofH * 0.96, 0);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 0.30), ridgeMat);
  ridge.position.set(0, H + 0.18 + roofH + 0.04, 0);
  proceduralShell.add(skylightFrame, skylightGlass, ridge);

  // 4. Glazed Entrance Canopy & Illuminated Museum Lobby on -Z (facing Place de la Mairie!)
  const porchZ = -D * 0.5 - 1.35;
  const galleryWallMat = new THREE.MeshStandardMaterial({
    map: galleryBackdropTex,
    emissive: '#ffffff',
    emissiveIntensity: 0.35,
    roughness: 0.55,
  });
  const galleryFloorMat = new THREE.MeshStandardMaterial({
    color: '#d8ceb9',
    emissive: '#3b2d1b',
    emissiveIntensity: 0.14,
    roughness: 0.42,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#b47c3c', roughness: 0.34, metalness: 0.78 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: '#c46c44', roughness: 0.74, metalness: 0.04 });
  const showcaseGlassMat = new THREE.MeshStandardMaterial({
    color: '#dff4ff', roughness: 0.06, metalness: 0.14, transparent: true, opacity: 0.24, envMapIntensity: 1.5, depthWrite: false,
  });
  owned.push(galleryWallMat, galleryFloorMat, bronzeMat, terracottaMat, showcaseGlassMat);

  // Fond scénographique CRESS rétroéclairé + sol dallé + plafond lattes bois + rails LED
  const lobbyMural = new THREE.Mesh(new THREE.BoxGeometry(5.75, 3.65, 0.10), galleryWallMat);
  lobbyMural.position.set(0, 2.08, -D * 0.5 - 0.06);
  const lobbyFloor = new THREE.Mesh(new THREE.BoxGeometry(5.78, 0.14, 1.56), galleryFloorMat);
  lobbyFloor.position.set(0, 0.20, -D * 0.5 - 0.78);
  const lobbySoffit = new THREE.Mesh(new THREE.BoxGeometry(5.78, 0.14, 1.56), timberMat);
  lobbySoffit.position.set(0, 3.92, -D * 0.5 - 0.78);
  proceduralShell.add(lobbyMural, lobbyFloor, lobbySoffit);

  for (const sx of [-1.85, 0, 1.85]) {
    const spotHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.18, 10), darkMetalMat);
    spotHousing.position.set(sx, 3.76, -D * 0.5 - 0.75);
    const spotLens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10), warmGlowMat);
    spotLens.position.set(sx, 3.66, -D * 0.5 - 0.75);
    proceduralShell.add(spotHousing, spotLens);
  }

  function buildDugoutCanoeGeo(len = 3.8, beam = 0.58, depth = 0.34) {
    const N = 12;
    const rings = [];
    const ringPts = 9; // boucle U fermée : fond ext, flanc ext, plat-bord, flanc int, fond int
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const s = u * 2 - 1;
      const x = s * (len * 0.5);
      const env = Math.pow(Math.max(0.015, 1 - s * s), 0.58);
      const wO = (beam * 0.5) * env;
      const wI = Math.max(0.008, wO * 0.78);
      const sheer = depth * (1.0 + 0.36 * Math.pow(Math.abs(s), 3));
      const rocker = depth * 0.24 * Math.pow(Math.abs(s), 4);
      const botO = rocker;
      const botI = rocker + depth * 0.22;
      const midY = botO + (sheer - botO) * 0.45;
      rings.push([
        [x, botO, 0],
        [x, midY, -wO * 0.84],
        [x, sheer, -wO],
        [x, sheer, -wI],
        [x, botI, -wI * 0.62],
        [x, botI, wI * 0.62],
        [x, sheer, wI],
        [x, sheer, wO],
        [x, midY, wO * 0.84],
      ]);
    }
    const pos = [];
    const uv = [];
    const pushQuad = (a, b, c, d, ua, ub, va, vb) => {
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(ua, va, ub, va, ub, vb, ua, va, ub, vb, ua, vb);
    };
    for (let i = 0; i < N; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      const ua = i / N, ub = (i + 1) / N;
      for (let k = 0; k < ringPts; k++) {
        const kn = (k + 1) % ringPts;
        pushQuad(r0[k], r1[k], r1[kn], r0[kn], ua, ub, k / ringPts, kn / ringPts);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }

  // Pirogue monoxyle sculptée illuminée + 2 vitrines archéologiques encadrantes visibles derrière la baie vitrée !
  const showcasePlinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.52, 0.72), stoneMat);
  showcasePlinth.position.set(0, 0.52, -D * 0.5 - 0.72);
  showcasePlinth.castShadow = true;
  showcasePlinth.receiveShadow = true;
  const miniPirogue = new THREE.Mesh(buildDugoutCanoeGeo(3.55, 0.58, 0.34), pirogueOakMat);
  miniPirogue.position.set(0, 0.94, -D * 0.5 - 0.72);
  miniPirogue.rotation.set(0.14, 0.08, 0);
  miniPirogue.castShadow = true;
  proceduralShell.add(showcasePlinth, miniPirogue);

  // Vitrines latérales (amphore gallo-romaine à gauche, hache de bronze à droite)
  const amphoraProfile = [
    new THREE.Vector2(0.02, 0.00),
    new THREE.Vector2(0.09, 0.06),
    new THREE.Vector2(0.18, 0.28),
    new THREE.Vector2(0.15, 0.44),
    new THREE.Vector2(0.07, 0.56),
    new THREE.Vector2(0.10, 0.64),
  ];
  const amphoraGeo = new THREE.LatheGeometry(amphoraProfile, 14);
  for (const vx of [-2.22, 2.22]) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.05, 0.64), darkMetalMat);
    ped.position.set(vx, 0.78, -D * 0.5 - 0.66);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.58), showcaseGlassMat);
    hood.position.set(vx, 1.70, -D * 0.5 - 0.66);
    proceduralShell.add(ped, hood);
    if (vx < 0) {
      const amphora = new THREE.Mesh(amphoraGeo, terracottaMat);
      amphora.position.set(vx, 1.32, -D * 0.5 - 0.66);
      proceduralShell.add(amphora);
    } else {
      const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.05), bronzeMat);
      axeBlade.position.set(vx, 1.56, -D * 0.5 - 0.66);
      axeBlade.rotation.z = -0.22;
      const axeStand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.20), stoneMat);
      axeStand.position.set(vx, 1.34, -D * 0.5 - 0.66);
      proceduralShell.add(axeBlade, axeStand);
    }
  }

  // Baie vitrée frontale + retours latéraux (sans boîte pleine devant la pirogue pour garder la profondeur nette)
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(5.76, 3.66, 0.06), glassMat);
  frontGlass.position.set(0, 2.08, -D * 0.5 - 1.52);
  const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.66, 1.52), glassMat);
  sideGlassL.position.set(-2.88, 2.08, -D * 0.5 - 0.76);
  const sideGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.66, 1.52), glassMat);
  sideGlassR.position.set(2.88, 2.08, -D * 0.5 - 0.76);
  proceduralShell.add(frontGlass, sideGlassL, sideGlassR);

  // Dark steel mullions & overhanging wooden/steel museum canopy
  for (const mx of [-2.85, -1.0, 1.0, 2.85]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.9, 0.16), darkMetalMat);
    post.position.set(mx, 2.05, porchZ - 0.15);
    proceduralShell.add(post);
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.36, 3.1), darkMetalMat);
  canopy.position.set(0, 4.12, porchZ - 0.2);
  canopy.castShadow = true;
  proceduralShell.add(canopy);

  // Bold "MUSÉE DU LAC" illuminated fascia sign mounted on the canopy facing Place de la Mairie
  const signPanel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.32, 0.14), [
    darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, signMat,
  ]);
  signPanel.position.set(0, 4.88, porchZ - 1.65);
  proceduralShell.add(signPanel);

  // Side gallery tall windows (east & west facades)
  for (const side of [-1, 1]) {
    for (const wz of [-3.6, 0, 3.6]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.6, 1.85), darkMetalMat);
      frame.position.set(side * (W * 0.5 + 0.04), 2.75, wz);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.35, 1.62), glassMat);
      pane.position.set(side * (W * 0.5 + 0.06), 2.75, wz);
      proceduralShell.add(frame, pane);
    }
  }

  // 5. Forecourt Details: Museum Blue-Gold Totem, Outdoor Pirogue Stele, Benches & Planters
  const totem = new THREE.Mesh(new THREE.BoxGeometry(0.86, 2.85, 0.24), [
    darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, totemMat, totemMat,
  ]);
  totem.position.set(-5.6, 1.55, porchZ - 1.6);
  totem.rotation.y = 0.22;
  totem.castShadow = true;
  forecourtGrp.add(totem);

  // Outdoor sculptural dugout canoe pedestal on right side of forecourt
  const steleBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 1.15), stoneMat);
  steleBase.position.set(5.1, 0.4, porchZ - 1.5);
  const outdoorPirogue = new THREE.Mesh(buildDugoutCanoeGeo(3.3, 0.56, 0.32), pirogueOakMat);
  outdoorPirogue.position.set(5.1, 0.70, porchZ - 1.5);
  outdoorPirogue.rotation.set(0.08, -0.14, 0);
  outdoorPirogue.castShadow = true;
  forecourtGrp.add(steleBase, outdoorPirogue);

  // Wooden slatted visitor benches (with cast-iron legs & backrest) & ornamental Landes shrubs
  const seatSlatGeo = new THREE.BoxGeometry(1.78, 0.055, 0.13);
  const backSlatGeo = new THREE.BoxGeometry(1.78, 0.11, 0.045);
  const legGeo = new THREE.BoxGeometry(0.08, 0.44, 0.46);
  const postGeo = new THREE.BoxGeometry(0.07, 0.46, 0.06);
  for (const bx of [-3.1, 3.1]) {
    const benchGrp = new THREE.Group();
    benchGrp.position.set(bx, 0.13, porchZ - 2.15);
    for (const sx of [-0.74, 0.74]) {
      const leg = new THREE.Mesh(legGeo, darkMetalMat);
      leg.position.set(sx, 0.22, 0);
      leg.castShadow = true;
      const post = new THREE.Mesh(postGeo, darkMetalMat);
      post.position.set(sx, 0.60, 0.22);
      post.rotation.x = 0.16;
      benchGrp.add(leg, post);
    }
    for (const sz of [-0.15, 0.0, 0.15]) {
      const slat = new THREE.Mesh(seatSlatGeo, woodDarkMat);
      slat.position.set(0, 0.45, sz);
      slat.castShadow = true;
      benchGrp.add(slat);
    }
    for (const sy of [0.62, 0.78]) {
      const bSlat = new THREE.Mesh(backSlatGeo, woodDarkMat);
      bSlat.position.set(0, sy, 0.22 + (sy - 0.62) * 0.16);
      bSlat.rotation.x = 0.16;
      bSlat.castShadow = true;
      benchGrp.add(bSlat);
    }
    forecourtGrp.add(benchGrp);
  }
  for (const [px, pz] of [[-7.3, porchZ - 1.35], [7.3, porchZ - 1.35], [-7.6, 3.8], [7.6, 3.8]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.65, 10), stoneMat);
    pot.position.set(px, 0.45, pz);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.08, 10), woodDarkMat);
    soil.position.set(px, 0.76, pz);
    forecourtGrp.add(pot, soil);
    for (let k = 0; k < 5; k++) {
      const bushCard = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.18), foliageMat);
      bushCard.position.set(px, 1.05, pz);
      bushCard.rotation.set((k % 2 === 0 ? 1 : -1) * 0.22, (k * Math.PI) / 5 + px * 0.2, 0);
      bushCard.castShadow = true;
      forecourtGrp.add(bushCard);
    }
  }

  // Allée piétonne en pierre calcaire + bordures & 4 bornes lumineuses vers Place de la Mairie
  const walkway = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 6.6), parvisMat);
  walkway.position.set(0, 0.06, porchZ - 5.4);
  walkway.receiveShadow = true;
  forecourtGrp.add(walkway);
  for (const cx of [-1.78, 1.78]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 6.6), stoneMat);
    curb.position.set(cx, 0.09, porchZ - 5.4);
    curb.receiveShadow = true;
    forecourtGrp.add(curb);
  }
  for (const bx of [-2.05, 2.05]) {
    for (const bz of [porchZ - 3.6, porchZ - 7.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.84, 10), darkMetalMat);
      post.position.set(bx, 0.42, bz);
      post.castShadow = true;
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.11, 10), warmGlowMat);
      lens.position.set(bx, 0.72, bz);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.05, 10), darkMetalMat);
      cap.position.set(bx, 0.86, bz);
      forecourtGrp.add(post, lens, cap);
    }
  }

  const merger = createStaticMerger(forecourtGrp);
  let mergedOnce = false;
  let disposed = false;

  const updateLayout = () => {
    const gy = sampleGroundYAt ? sampleGroundYAt(MUSEE_LAC_POS.x, MUSEE_LAC_POS.z) : 0;
    bldg.position.set(MUSEE_LAC_POS.x, gy, MUSEE_LAC_POS.z);
    bldg.rotation.y = MUSEE_LAC_POS.yaw;
    bldg.updateMatrixWorld(true);
    if (!mergedOnce) {
      mergedOnce = true;
      merger.run();
    }
    // Freeze static child matrices to eliminate per-frame matrix updates (threejs-objects / threejs-performance)
    bldg.traverse(o => {
      if (o !== root) {
        o.updateMatrix();
        o.matrixAutoUpdate = false;
      }
    });
  };
  updateLayout();

  // Chargement asynchrone du modèle 3D réaliste (d'après Street View) avec LOD0/LOD1 en remplacement de la coquille procédurale
  const prepareMuseeScene = model => {
    model.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const isGlass = mats.some(m => /vitrage|glass/i.test(`${m?.name || ''} ${o.name || ''}`));
      o.castShadow = !isGlass;
      o.receiveShadow = true;
      o.geometry?.computeBoundingSphere?.();
      owned.push(o.geometry);
      for (const m of mats) {
        if (!m) continue;
        owned.push(m);
        for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) {
          if (m[k]) { m[k].anisotropy = maxAniso; owned.push(m[k]); }
        }
      }
    });
    const batch = mergeStaticMeshesByMaterial(model, {
      skipPredicate: o => Boolean(o.material?.transparent),
    });
    for (const g of batch.createdGeometries) owned.push(g);
    model.updateMatrixWorld(true);
    model.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
    return model;
  };

  const ready = (async () => {
    try {
      await waitUnpaused();
      const res = await fetchT('/models/musee_du_lac_sanguinet.glb', 'decor');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      if (disposed) return;
      const loader = createSharedGltfLoader();
      const gltf = await new Promise((resolve, reject) => loader.parse(buf, '', resolve, reject));
      if (disposed) return;

      const lod = new THREE.LOD();
      lod.name = 'MuseeDuLacLOD';
      lod.position.set(0, 0.12, 0);
      lod.rotation.y = Math.PI;
      lod.updateMatrix();
      lod.matrixAutoUpdate = false;
      lod.addLevel(prepareMuseeScene(gltf.scene), 0, 0.06);
      bldg.add(lod);
      proceduralShell.visible = false;

      try {
        await waitUnpaused();
        const r1 = await fetchT('/models/musee_du_lac_sanguinet_lod1.glb', 'decor');
        if (r1.ok && !disposed) {
          const b1 = await r1.arrayBuffer();
          if (!disposed) {
            const g1 = await new Promise((resolve, reject) => loader.parse(b1, '', resolve, reject));
            if (!disposed && g1?.scene) {
              lod.addLevel(prepareMuseeScene(g1.scene), 220, 0.06);
            }
          }
        }
      } catch (e1) {
        console.warn('[musee] LOD1 indisponible :', e1);
      }

      try {
        await waitUnpaused();
        const r2 = await fetchT('/models/musee_du_lac_sanguinet_lod2.glb', 'decor');
        if (r2.ok && !disposed) {
          const b2 = await r2.arrayBuffer();
          if (!disposed) {
            const g2 = await new Promise((resolve, reject) => loader.parse(b2, '', resolve, reject));
            if (!disposed && g2?.scene) {
              lod.addLevel(prepareMuseeScene(g2.scene), 540, 0.06);
            }
          }
        }
      } catch (e2) {
        console.warn('[musee] LOD2 indisponible :', e2);
      }
    } catch (err) {
      console.warn('[musee] modèle 3D indisponible, façade procédurale conservée :', err);
    }
  })();

  return {
    root,
    pos: MUSEE_LAC_POS,
    ready,
    updateLayout,
    setVisible: v => { root.visible = v; },
    dispose: () => {
      disposed = true;
      merger.dispose();
      for (const t of [timberTex, signTex, totemTex, timberBumpTex, ...owned]) {
        if (!t || t.userData?.shared) continue;
        if (t.isMaterial) t.userData.disposed = true;
        t.dispose?.();
      }
      root.traverse(o => {
        if (o.isMesh) {
          if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(m => {
            if (m && !m.userData?.shared) {
              m.userData.disposed = true;
              m.dispose();
            }
          });
        }
      });
    },
  };
}
