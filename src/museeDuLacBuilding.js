// Modélisation 3D dédiée du Musée du Lac de Sanguinet (112 Place de la Mairie · emprise IGN [49733, -2128])
// - Emprise exacte : 15,13 m × 14,13 m, orientée à +31,5° (façade principale -Z donnant sur la Place de la Mairie,
//   flanc sud-est +Z longeant l'Allée de la Pirogue)
// - Architecture landaise + extension muséographique : enduit chaux crème, soubassement en pierre/garluche,
//   chaînages d'angle en pierre blonde, bardage bois maritime contemporain, toiture 4 pans en tuiles canal
//   terre cuite avec lanterneau vitré zénithal, porche d'entrée vitré laissant apercevoir une pirogue éclairée
//   à l'intérieur, enseigne « MUSÉE DU LAC · MUSÉE DE FRANCE », parvis dallé, bancs & totem bleu-or.
import * as THREE from 'three';
import { applyPoliigonPbr } from './pbrTextures.js';
import { createStaticMerger } from './staticMerge.js';

import { MUSEE_LAC_POS, isMuseeDuLacBuilding } from './buildingFilters.js';
export { MUSEE_LAC_POS, isMuseeDuLacBuilding };

function makePlasterTex() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#efe5d1';
  ctx.fillRect(0, 0, 256, 256);
  let s = 811;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 650; i++) {
    const v = Math.round(225 + (rnd() - 0.5) * 24);
    ctx.fillStyle = `rgba(${v},${v - 10},${v - 26},0.35)`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 3 + rnd() * 6, 3 + rnd() * 6);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  return tex;
}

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

function makeCanalTileTex() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#a85233';
  ctx.fillRect(0, 0, 256, 256);
  const cols = 12, rows = 8;
  const cw = 256 / cols, rh = 256 / rows;
  let s = 307;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = (rnd() - 0.5) * 34;
      const cr = Math.round(176 + t);
      const cg = Math.round(88 + t * 0.65);
      const cb = Math.round(54 + t * 0.45);
      const x = c * cw, y = r * rh;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0.0, `rgb(${Math.max(40, cr - 34)},${Math.max(24, cg - 22)},${Math.max(18, cb - 14)})`);
      g.addColorStop(0.45, `rgb(${Math.min(245, cr + 20)},${Math.min(225, cg + 16)},${Math.min(200, cb + 12)})`);
      g.addColorStop(1.0, `rgb(${Math.max(36, cr - 38)},${Math.max(22, cg - 26)},${Math.max(16, cb - 18)})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh);
      ctx.fillStyle = 'rgba(25,14,10,0.28)';
      ctx.fillRect(x, y + rh - 2.4, cw, 2.4);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 2.4);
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

  const plasterTex = makePlasterTex();
  const timberTex = makeTimberCladdingTex();
  const roofTex = makeCanalTileTex();
  const signTex = makeMuseumSignTex();
  const totemTex = makeTotemTex();
  const roofBumpTex = makeBumpFromCanvas(roofTex.image);
  roofBumpTex.repeat.copy(roofTex.repeat);
  const timberBumpTex = makeBumpFromCanvas(timberTex.image);
  timberBumpTex.repeat.copy(timberTex.repeat);

  for (const t of [plasterTex, timberTex, roofTex, signTex, totemTex, roofBumpTex, timberBumpTex]) {
    t.anisotropy = maxAniso;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
  }

  const plasterMat = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.88, metalness: 0.02 });
  const timberMat = new THREE.MeshStandardMaterial({ map: timberTex, bumpMap: timberBumpTex, bumpScale: 0.16, roughness: 0.82, metalness: 0.04 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, color: '#e6d5c4', bumpMap: roofBumpTex, bumpScale: 0.28, roughness: 0.84, metalness: 0.03 });
  const ridgeMat = new THREE.MeshStandardMaterial({ color: '#b88264', roughness: 0.84 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#d5c6ac', roughness: 0.86 });
  const garlucheMat = new THREE.MeshStandardMaterial({ color: '#6b4228', roughness: 0.94 });
  applyPoliigonPbr(garlucheMat, 'stone', { repeat: [3, 1.5], maxAniso, normalScale: 0.92, tint: '#966544', roughness: 0.95 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#263240', roughness: 0.45, metalness: 0.65 });
  applyPoliigonPbr(darkMetalMat, 'zinc', { repeat: [1.5, 1.5], maxAniso, normalScale: 0.42, tint: '#48596c', roughness: 0.52 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#8ecae6', roughness: 0.14, metalness: 0.12, transparent: true, opacity: 0.58,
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
  applyPoliigonPbr(parvisMat, 'sidewalk', { repeat: [6, 6], maxAniso, normalScale: 0.55, tint: '#efe6d4', roughness: 0.90 });
  const woodDarkMat = new THREE.MeshStandardMaterial({ color: '#5c3c22', roughness: 0.85 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#3b6434', roughness: 0.92 });

  const bldg = new THREE.Group();
  root.add(bldg);

  const W = 15.1, D = 14.1, H = 5.4;

  // 1. Stone forecourt & foundation skirt (handles sloped ground cleanly)
  const parvis = new THREE.Mesh(new THREE.BoxGeometry(W + 3.6, 1.5, D + 5.2), parvisMat);
  parvis.position.set(0, -0.62, -1.2);
  parvis.receiveShadow = true;
  bldg.add(parvis);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.35, 1.15, D + 0.35), garlucheMat);
  plinth.position.y = 0.55;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  bldg.add(plinth);

  // 2. Main limestone-plastered hall + contemporary timber-clad museum extension wing (west/north)
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), plasterMat);
  mainBody.position.y = H * 0.5 + 0.2;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  bldg.add(mainBody);

  // Contemporary timber cladding accent panels (left & right wings)
  const sideCladL = new THREE.Mesh(new THREE.BoxGeometry(4.2, H - 0.8, 0.28), timberMat);
  sideCladL.position.set(-4.8, H * 0.5 + 0.45, -D * 0.5 - 0.08);
  const sideCladR = new THREE.Mesh(new THREE.BoxGeometry(4.2, H - 0.8, 0.28), timberMat);
  sideCladR.position.set(4.8, H * 0.5 + 0.45, -D * 0.5 - 0.08);
  const rearClad = new THREE.Mesh(new THREE.BoxGeometry(0.28, H - 0.8, 7.6), timberMat);
  rearClad.position.set(-W * 0.5 - 0.08, H * 0.5 + 0.45, 0);
  bldg.add(sideCladL, sideCladR, rearClad);

  // Corner blonde-stone quoins (chaînages d'angle)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const quoin = new THREE.Mesh(new THREE.BoxGeometry(0.62, H + 0.1, 0.62), stoneMat);
      quoin.position.set(sx * (W * 0.5 - 0.18), H * 0.5 + 0.2, sz * (D * 0.5 - 0.18));
      bldg.add(quoin);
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
  bldg.add(roof);

  // Ridge cap beam & museum zenithal skylight over the pirogue gallery
  const skylightFrame = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.72, 2.2), darkMetalMat);
  skylightFrame.position.set(0, H + roofH * 0.88, 0);
  const skylightGlass = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.55, 1.85), warmGlowMat);
  skylightGlass.position.set(0, H + roofH * 0.96, 0);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 0.30), ridgeMat);
  ridge.position.set(0, H + 0.18 + roofH + 0.04, 0);
  bldg.add(skylightFrame, skylightGlass, ridge);

  // 4. Glazed Entrance Canopy & Illuminated Museum Lobby on -Z (facing Place de la Mairie!)
  const porchZ = -D * 0.5 - 1.35;
  const lobbyBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 0.4), warmGlowMat);
  lobbyBack.position.set(0, 2.15, -D * 0.5 + 0.12);
  bldg.add(lobbyBack);

  // Miniature illuminated pirogue visible right inside the glazed museum showcase bay!
  const miniPirogue = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.36, 0.62), woodDarkMat);
  miniPirogue.position.set(0, 1.25, -D * 0.5 - 0.35);
  miniPirogue.rotation.y = 0.08;
  bldg.add(miniPirogue);

  const glassBay = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.7, 1.55), glassMat);
  glassBay.position.set(0, 2.05, -D * 0.5 - 0.75);
  bldg.add(glassBay);

  // Dark steel mullions & overhanging wooden/steel museum canopy
  for (const mx of [-2.85, -1.0, 1.0, 2.85]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.9, 0.16), darkMetalMat);
    post.position.set(mx, 2.05, porchZ - 0.15);
    bldg.add(post);
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.36, 3.1), darkMetalMat);
  canopy.position.set(0, 4.12, porchZ - 0.2);
  canopy.castShadow = true;
  bldg.add(canopy);

  // Bold "MUSÉE DU LAC" illuminated fascia sign mounted on the canopy facing Place de la Mairie
  const signPanel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.32, 0.14), [
    darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, signMat,
  ]);
  signPanel.position.set(0, 4.88, porchZ - 1.65);
  bldg.add(signPanel);

  // Side gallery tall windows (east & west facades)
  for (const side of [-1, 1]) {
    for (const wz of [-3.6, 0, 3.6]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.6, 1.85), darkMetalMat);
      frame.position.set(side * (W * 0.5 + 0.04), 2.75, wz);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.35, 1.62), glassMat);
      pane.position.set(side * (W * 0.5 + 0.06), 2.75, wz);
      bldg.add(frame, pane);
    }
  }

  // 5. Forecourt Details: Museum Blue-Gold Totem, Outdoor Pirogue Stele, Benches & Planters
  const totem = new THREE.Mesh(new THREE.BoxGeometry(0.86, 2.85, 0.24), [
    darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, totemMat, totemMat,
  ]);
  totem.position.set(-5.6, 1.55, porchZ - 1.6);
  totem.rotation.y = 0.22;
  totem.castShadow = true;
  bldg.add(totem);

  // Outdoor sculptural dugout canoe pedestal on right side of forecourt
  const steleBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 1.15), stoneMat);
  steleBase.position.set(5.1, 0.4, porchZ - 1.5);
  const outdoorPirogue = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.34, 0.64), woodDarkMat);
  outdoorPirogue.position.set(5.1, 0.88, porchZ - 1.5);
  outdoorPirogue.rotation.y = -0.14;
  bldg.add(steleBase, outdoorPirogue);

  // Wooden visitor benches & ornamental Landes shrubs
  for (const bx of [-3.2, 2.8]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.55), woodDarkMat);
    bench.position.set(bx, 0.36, porchZ - 2.2);
    bldg.add(bench);
  }
  for (const [px, pz] of [[-7.2, porchZ - 1.2], [7.2, porchZ - 1.2], [-7.6, 3.8], [7.6, 3.8]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.65, 10), stoneMat);
    pot.position.set(px, 0.45, pz);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 1), foliageMat);
    bush.position.set(px, 1.15, pz);
    bldg.add(pot, bush);
  }

  const merger = createStaticMerger(bldg);
  let mergedOnce = false;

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

  return {
    root,
    pos: MUSEE_LAC_POS,
    updateLayout,
    setVisible: v => { root.visible = v; },
    dispose: () => {
      merger.dispose();
      for (const t of [plasterTex, timberTex, roofTex, signTex, totemTex, roofBumpTex, timberBumpTex]) t.dispose();
      root.traverse(o => {
        if (o.isMesh) {
          o.geometry?.dispose();
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(m => m?.dispose());
        }
      });
    },
  };
}
