// Sanguinet Bord de Lac HD — Paillotes, Guinguettes, Restaurants de Plage & Vie Balnéaire
// Emprises IGN réelles & noms authentiques de Sanguinet :
// - [48838,-14567] : Paillote HA-LÔ · Plage de Caton (bar bois, pergola bambou, terrasse, paddles, beach-volley & parasols)
// - [42688,-6109]  : Restaurant Le Pavillon · Terrasse du Lac (terrasse panoramique, voiles d'ombrage & guirlandes)
// - [42847,-5929]  : Location Nautique Le Pavillon (paddles, kayaks & planches de surf colorés)
// - [50296,-6721]  : Guinguette de Beau-Rivage · Bar & Glaces du Port (terrasse bois, tables pique-nique & parasols)
// - [26964,-243]   : Restaurant Le Fanum · Port de l'Estey (pergola vue bateaux, bar à tapas & guirlandes chaudes)
import * as THREE from 'three';
import { applyPoliigonPbr } from './pbrTextures.js';
import { createStaticMerger } from './staticMerge.js';
export { SANGUINET_LAKESIDE_CENTER, isSanguinetLakesideBuilding } from './buildingFilters.js';

function makeLakesideSign(title, sub, bgHex, fgHex, accentHex = '#f59e0b') {
  const W = 512, H = 144;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);
  // Bande décorative haute & basse
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, W, 8);
  ctx.fillRect(0, H - 8, W, 8);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 14, W - 20, H - 28);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fgHex;
  ctx.font = '900 40px Inter, system-ui, sans-serif';
  ctx.fillText(title, W / 2, H * 0.42);
  ctx.font = '700 20px Inter, system-ui, sans-serif';
  ctx.globalAlpha = 0.92;
  ctx.fillText(sub, W / 2, H * 0.76);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function buildHippedRoofGeo(w, d, h) {
  const hw = w * 0.5, hd = d * 0.5;
  const ridge = Math.max(0.2, Math.abs(w - d) * 0.42);
  const alongX = w >= d;
  const rx = alongX ? ridge : 0;
  const rz = alongX ? 0 : ridge;
  const p = [
    [-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd],
    [-rx, h, -rz], [rx, h, rz],
  ];
  const tri = [];
  const uvs = [];
  const pushT = (a, b, c) => {
    const pa = p[a], pb = p[b], pc = p[c];
    tri.push(...pa, ...pb, ...pc);
    uvs.push(pa[0] * 0.35, pa[2] * 0.35, pb[0] * 0.35, pb[2] * 0.35, pc[0] * 0.35, pc[2] * 0.35);
  };
  if (alongX) {
    pushT(0, 1, 5); pushT(0, 5, 4);
    pushT(2, 3, 4); pushT(2, 4, 5);
    pushT(1, 2, 5); pushT(3, 0, 4);
  } else {
    pushT(1, 2, 5); pushT(1, 5, 4);
    pushT(3, 0, 4); pushT(3, 4, 5);
    pushT(2, 3, 5); pushT(0, 1, 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

export function createSanguinetLakesideHD(scene, { sampleGroundYAt, maxAniso = 8, skipBeaurivage = false } = {}) {
  const root = new THREE.Group();
  root.name = 'SanguinetLakesideHD';
  scene.add(root);

  const disposables = [];
  const track = r => { if (r) disposables.push(r); return r; };

  // Matériaux partagés avec textures PBR Poliigon optimisées
  const woodDeckMat = track(new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.84 }));
  applyPoliigonPbr(woodDeckMat, 'wood_shingle', { repeat: [3, 3], maxAniso, normalScale: 0.65, tint: '#cfa87a', roughness: 0.84, trackArr: disposables });

  const woodWallMat = track(new THREE.MeshStandardMaterial({ color: '#8f6340', roughness: 0.82 }));
  applyPoliigonPbr(woodWallMat, 'wood_shingle', { repeat: [2, 2], maxAniso, normalScale: 0.6, tint: '#a87c56', roughness: 0.82, trackArr: disposables });

  const darkBeamMat = track(new THREE.MeshStandardMaterial({ color: '#4c3422', roughness: 0.88 }));
  const bambooRoofMat = track(new THREE.MeshStandardMaterial({ color: '#d4b47c', roughness: 0.90 }));
  applyPoliigonPbr(bambooRoofMat, 'rattan', { repeat: [4, 4], maxAniso, normalScale: 0.75, tint: '#dfc28c', roughness: 0.88, trackArr: disposables });

  const stuccoMat = track(new THREE.MeshStandardMaterial({ color: '#f4eee2', roughness: 0.88 }));
  applyPoliigonPbr(stuccoMat, 'stucco', { repeat: [3, 2], maxAniso, normalScale: 0.45, tint: '#f7f2e8', roughness: 0.88, trackArr: disposables });

  const roofTileMat = track(new THREE.MeshStandardMaterial({ color: '#b46a49', roughness: 0.84 }));
  applyPoliigonPbr(roofTileMat, 'wood_shingle', { repeat: [4, 3], maxAniso, normalScale: 0.72, tint: '#c57856', roughness: 0.84, trackArr: disposables });

  const sailMat = track(new THREE.MeshStandardMaterial({
    color: '#fdf9f0', roughness: 0.82, side: THREE.DoubleSide,
  }));
  const glassMat = track(new THREE.MeshStandardMaterial({
    color: '#1e3547', emissive: '#ffcf86', emissiveIntensity: 0.35, roughness: 0.14, metalness: 0.55,
  }));
  const bulbMat = track(new THREE.MeshStandardMaterial({
    color: '#fff7d6', emissive: '#ffba52', emissiveIntensity: 1.5, roughness: 0.2,
  }));
  const netMat = track(new THREE.MeshStandardMaterial({
    color: '#f8fafc', roughness: 0.9, wireframe: true,
  }));
  const whiteLineMat = track(new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
  const metalPostMat = track(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.65 }));

  const signMats = [];
  const bulbPositions = []; // Regroupées en un seul InstancedMesh lumineux

  const unitBox = track(new THREE.BoxGeometry(1, 1, 1));
  const addBox = (parent, w, h, d, mat, x, y, z, ry = 0, cast = true) => {
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addSignPanel = (parent, title, sub, bg, fg, accent, w, h, x, y, z, ry = 0) => {
    const tex = track(makeLakesideSign(title, sub, bg, fg, accent));
    const mat = track(new THREE.MeshStandardMaterial({
      map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.38, roughness: 0.38,
    }));
    signMats.push(mat);
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, 0.12)), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    parent.add(m);
    return m;
  };

  // Guirlande guinguette entre 2 points locaux d'un groupe (stocke positions monde pour 1 seul InstancedMesh)
  const addStringLights = (group, ax, ay, az, bx, by, bz, count = 8, sag = 0.28) => {
    group.updateMatrixWorld(true);
    const pA = new THREE.Vector3(ax, ay, az);
    const pB = new THREE.Vector3(bx, by, bz);
    const tmp = new THREE.Vector3();
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      tmp.lerpVectors(pA, pB, t);
      tmp.y -= Math.sin(t * Math.PI) * sag;
      tmp.applyMatrix4(group.matrixWorld);
      bulbPositions.push([tmp.x, tmp.y, tmp.z]);
    }
  };

  // Helper table + bancs / tabourets de terrasse
  const addTerraceTable = (parent, x, y, z, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    addBox(g, 1.5, 0.08, 0.85, woodDeckMat, 0, 0.74, 0, 0, false);
    addBox(g, 0.10, 0.72, 0.72, darkBeamMat, -0.58, 0.36, 0, 0, false);
    addBox(g, 0.10, 0.72, 0.72, darkBeamMat, 0.58, 0.36, 0, 0, false);
    addBox(g, 1.45, 0.07, 0.32, woodWallMat, 0, 0.44, 0.62, 0, false);
    addBox(g, 1.45, 0.07, 0.32, woodWallMat, 0, 0.44, -0.62, 0, false);
    parent.add(g);
  };

  // Helper râtelier de planches de surf / stand-up paddles colorés
  const SURF_COLS = ['#06b6d4', '#f97316', '#facc15', '#ec4899', '#10b981', '#38bdf8'];
  const surfMatPool = SURF_COLS.map(c => track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.28, metalness: 0.12 })));
  const surfBoardGeo = track(new THREE.CapsuleGeometry(0.14, 1.75, 4, 8));
  const addSurfRack = (parent, x, y, z, ry = 0, count = 6) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const len = count * 0.42 + 0.5;
    addBox(g, len, 0.08, 0.55, darkBeamMat, 0, 0.04, 0, 0, false);
    addBox(g, len, 0.08, 0.08, darkBeamMat, 0, 0.92, -0.22, 0, false);
    for (let i = 0; i < count; i++) {
      const bx = -len * 0.5 + 0.45 + i * 0.42;
      const bMesh = new THREE.Mesh(surfBoardGeo, surfMatPool[i % surfMatPool.length]);
      bMesh.scale.set(1.0, 1.0, 0.26);
      bMesh.position.set(bx, 1.08, 0);
      bMesh.rotation.x = -0.14;
      bMesh.rotation.z = (i % 2 === 0 ? 0.04 : -0.04);
      g.add(bMesh);
    }
    parent.add(g);
  };

  // =========================================================================
  // 1. PAILLOTE HA-LÔ · PLAGE DE CATON (4883.8, -1456.7) + BEACH-VOLLEY
  // =========================================================================
  {
    const cx = 4883.8, cz = -1456.7;
    const gy = sampleGroundYAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, gy, cz);
    g.rotation.y = -2.65; // Ouvert vers le sable & le lac à l'ouest-sud-ouest
    root.add(g);

    // Grande terrasse en caillebotis bois sur pilotis bas
    addBox(g, 14.5, 0.28, 12.2, woodDeckMat, 0, 0.14, 1.2, 0, false);
    // Cabane bar paillote (bardage pin landais)
    addBox(g, 10.6, 3.0, 5.2, woodWallMat, 0, 1.78, -2.1);
    // Comptoir ouvert côté plage + auvent bambou
    addBox(g, 7.6, 1.05, 0.72, woodDeckMat, 0, 0.80, 0.65);
    addBox(g, 7.2, 1.25, 0.10, glassMat, 0, 2.02, 0.48, 0, false);
    // Toit paillote en rotin / chaume + avancée pergola sur 6 poteaux bois
    const roof = new THREE.Mesh(track(buildHippedRoofGeo(12.4, 7.2, 1.85)), bambooRoofMat);
    roof.position.set(0, 3.25, -1.6);
    roof.castShadow = true;
    g.add(roof);

    // Pergola bois & ombrière sur la terrasse avant
    for (const px of [-6.2, -2.1, 2.1, 6.2]) {
      addBox(g, 0.18, 3.05, 0.18, darkBeamMat, px, 1.80, 6.4);
      addBox(g, 0.18, 3.05, 0.18, darkBeamMat, px, 1.80, 1.2);
    }
    addBox(g, 12.8, 0.16, 0.18, darkBeamMat, 0, 3.30, 6.4, 0, false);
    addBox(g, 12.8, 0.08, 5.4, bambooRoofMat, 0, 3.38, 3.8, 0, false);

    // Enseigne lumineuse "PAILLOTE HA-LÔ"
    addSignPanel(g, 'PAILLOTE HA-LÔ', 'PLAGE DE CATON · BAR · TAPAS · GLACES', '#1f2937', '#fef3c7', '#f59e0b', 6.4, 1.35, 0, 3.78, 6.55);
    // Tables de terrasse + râtelier surf/paddles
    for (const tx of [-4.2, 0, 4.2]) {
      addTerraceTable(g, tx, 0.28, 3.2);
      addTerraceTable(g, tx, 0.28, 5.3);
    }
    addSurfRack(g, -6.2, 0.28, -0.4, Math.PI * 0.5, 6);

    // Guirlandes guinguette
    addStringLights(g, -6.1, 3.18, 6.3, 6.1, 3.18, 6.3, 11, 0.26);
    addStringLights(g, -6.1, 3.18, 1.4, 6.1, 3.18, 6.3, 9, 0.30);
    addStringLights(g, 6.1, 3.18, 1.4, -6.1, 3.18, 6.3, 9, 0.30);

    // Terrain de Beach-Volley sur le sable de Caton (à 28 m au sud-ouest de la paillote)
    const vx = 4858, vz = -1434;
    const vgy = sampleGroundYAt(vx, vz) + 0.05;
    const vg = new THREE.Group();
    vg.position.set(vx, vgy, vz);
    vg.rotation.y = 0.52;
    addBox(vg, 16.0, 0.03, 0.12, whiteLineMat, 0, 0.03, -4.0, 0, false);
    addBox(vg, 16.0, 0.03, 0.12, whiteLineMat, 0, 0.03, 4.0, 0, false);
    addBox(vg, 0.12, 0.03, 8.0, whiteLineMat, -8.0, 0.03, 0, 0, false);
    addBox(vg, 0.12, 0.03, 8.0, whiteLineMat, 8.0, 0.03, 0, 0, false);
    for (const sz of [-4.4, 4.4]) {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 2.55, 8)), metalPostMat);
      post.position.set(0, 1.27, sz);
      vg.add(post);
    }
    const net = new THREE.Mesh(track(new THREE.PlaneGeometry(8.6, 0.95, 16, 4)), netMat);
    net.position.set(0, 1.98, 0);
    net.rotation.y = Math.PI / 2;
    vg.add(net);
    root.add(vg);
  }

  // =========================================================================
  // 2. RESTAURANT LE PAVILLON & LOCATION NAUTIQUE (4268.8, -610.9 & 4284.7, -592.9)
  // =========================================================================
  {
    const cx = 4268.8, cz = -610.9;
    const gy = sampleGroundYAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, gy, cz);
    g.rotation.y = -2.18; // Orienté face à la plage du Pavillon & au lac
    root.add(g);

    // Grande terrasse panoramique bois
    addBox(g, 20.5, 0.32, 8.8, woodDeckMat, 0, 0.16, 6.2, 0, false);
    // Corps de bâtiment restaurant landais (crépi blanc + soubassement bois)
    addBox(g, 19.2, 4.2, 9.6, stuccoMat, 0, 2.1, -1.6);
    addBox(g, 19.4, 1.15, 9.8, woodWallMat, 0, 0.58, -1.6, 0, false);
    // Grandes baies vitrées face lac
    for (const bx of [-6.0, 0, 6.0]) {
      addBox(g, 4.6, 2.4, 0.12, glassMat, bx, 1.95, 3.24, 0, false);
    }
    // Toit 4 pentes tuiles canal
    const roof = new THREE.Mesh(track(buildHippedRoofGeo(20.6, 11.0, 2.35)), roofTileMat);
    roof.position.set(0, 4.2, -1.6);
    roof.castShadow = true;
    g.add(roof);

    // Voiles d'ombrage triangulaires crème sur poteaux inox
    for (const px of [-8.8, -2.9, 2.9, 8.8]) {
      addBox(g, 0.14, 3.4, 0.14, metalPostMat, px, 1.85, 10.1);
    }
    for (const sx of [-5.8, 0, 5.8]) {
      const sail = new THREE.Mesh(track(new THREE.PlaneGeometry(5.6, 6.2)), sailMat);
      sail.rotation.x = -Math.PI / 2 + 0.08;
      sail.position.set(sx, 3.45, 6.8);
      g.add(sail);
    }
    addSignPanel(g, 'LE PAVILLON', 'RESTAURANT · BAR DU LAC · COUCHER DE SOLEIL', '#0f2942', '#fff7ed', '#38bdf8', 7.8, 1.45, 0, 3.85, 3.35);

    for (const tx of [-7.0, -3.5, 0, 3.5, 7.0]) {
      addTerraceTable(g, tx, 0.32, 5.6);
      addTerraceTable(g, tx, 0.32, 8.4);
    }
    addStringLights(g, -8.8, 3.35, 10.0, 8.8, 3.35, 10.0, 14, 0.32);
    addStringLights(g, -8.8, 3.35, 3.6, 8.8, 3.35, 10.0, 10, 0.35);

    // Cabane voisine : Location Paddles / Pédalos / Kayaks (4284.7, -592.9)
    const nx = 4284.7, nz = -592.9;
    const ngy = sampleGroundYAt(nx, nz);
    const ng = new THREE.Group();
    ng.position.set(nx, ngy, nz);
    ng.rotation.y = -2.15;
    root.add(ng);
    addBox(ng, 10.4, 3.2, 6.8, woodWallMat, 0, 1.6, 0);
    const nRoof = new THREE.Mesh(track(buildHippedRoofGeo(11.6, 7.8, 1.65)), roofTileMat);
    nRoof.position.set(0, 3.2, 0);
    ng.add(nRoof);
    addSignPanel(ng, 'GLISSE & LAC', 'LOCATION PADDLES · PÉDALOS · KAYAKS', '#0c4a6e', '#ffffff', '#facc15', 5.8, 1.25, 0, 2.85, 3.48);
    addSurfRack(ng, -3.2, 0, 4.6, 0, 6);
    addSurfRack(ng, 2.8, 0, 4.6, 0, 6);
  }

  // =========================================================================
  // 3. GUINGUETTE DE BEAU-RIVAGE · BAR & GLACES DU PORT (5029.6, -672.1)
  // =========================================================================
  if (!skipBeaurivage) {
    const cx = 5029.6, cz = -672.1;
    const gy = sampleGroundYAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, gy, cz);
    g.rotation.y = -2.35; // Face au port de Beau-Rivage
    root.add(g);

    addBox(g, 13.0, 0.28, 7.4, woodDeckMat, 0, 0.14, 3.8, 0, false);
    addBox(g, 11.4, 3.3, 6.4, woodWallMat, 0, 1.65, -2.0);
    addBox(g, 8.6, 1.85, 0.12, glassMat, 0, 1.65, 1.24, 0, false);
    const roof = new THREE.Mesh(track(buildHippedRoofGeo(12.6, 7.6, 1.75)), roofTileMat);
    roof.position.set(0, 3.3, -2.0);
    roof.castShadow = true;
    g.add(roof);

    for (const px of [-5.8, 0, 5.8]) addBox(g, 0.16, 3.05, 0.16, darkBeamMat, px, 1.75, 7.0);
    addBox(g, 12.0, 0.08, 5.8, bambooRoofMat, 0, 3.25, 4.2, 0, false);
    addSignPanel(g, 'GUINGUETTE BEAU-RIVAGE', 'BAR DU PORT · GLACES · PLANCHES', '#3f1d2e', '#fff7ed', '#fb7185', 6.8, 1.32, 0, 3.65, 7.12);

    for (const tx of [-3.8, 0, 3.8]) addTerraceTable(g, tx, 0.28, 4.5);
    addSurfRack(g, 5.6, 0.28, 1.6, -Math.PI * 0.5, 5);
    addStringLights(g, -5.8, 3.10, 6.9, 5.8, 3.10, 6.9, 10, 0.25);
  }

  // =========================================================================
  // 4. RESTAURANT LE FANUM · PORT DE L'ESTEY (2696.4, -24.3)
  // =========================================================================
  {
    const cx = 2696.4, cz = -24.3;
    const gy = sampleGroundYAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, gy, cz);
    g.rotation.y = 1.15; // Orienté vers le bassin & les pontons du Port de l'Estey
    root.add(g);

    addBox(g, 13.8, 0.28, 7.6, woodDeckMat, 0, 0.14, 4.6, 0, false);
    addBox(g, 12.2, 3.5, 7.2, stuccoMat, 0, 1.75, -1.6);
    addBox(g, 12.4, 1.0, 7.4, woodWallMat, 0, 0.50, -1.6, 0, false);
    addBox(g, 9.2, 2.0, 0.12, glassMat, 0, 1.75, 2.04, 0, false);
    const roof = new THREE.Mesh(track(buildHippedRoofGeo(13.4, 8.4, 1.85)), roofTileMat);
    roof.position.set(0, 3.5, -1.6);
    roof.castShadow = true;
    g.add(roof);

    for (const px of [-6.2, -2.0, 2.0, 6.2]) addBox(g, 0.16, 3.1, 0.16, darkBeamMat, px, 1.78, 8.0);
    addBox(g, 12.8, 0.08, 6.0, bambooRoofMat, 0, 3.30, 5.0, 0, false);
    addSignPanel(g, 'LE FANUM', "PORT DE L'ESTEY · RESTAURANT & TAPAS", '#172554', '#fef3c7', '#fbbf24', 6.4, 1.35, 0, 3.72, 8.12);

    for (const tx of [-4.2, 0, 4.2]) {
      addTerraceTable(g, tx, 0.28, 4.2);
      addTerraceTable(g, tx, 0.28, 6.6);
    }
    addStringLights(g, -6.1, 3.16, 7.9, 6.1, 3.16, 7.9, 11, 0.28);
  }

  // =========================================================================
  // 5. AMPOULES DE GUIRLANDES GUINGUETTE (1 seul InstancedMesh pour toutes)
  // =========================================================================
  if (bulbPositions.length) {
    const bulbGeo = track(new THREE.SphereGeometry(0.11, 6, 5));
    const bulbIM = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPositions.length);
    const m = new THREE.Matrix4();
    for (let i = 0; i < bulbPositions.length; i++) {
      const [bx, by, bz] = bulbPositions[i];
      m.makeTranslation(bx, by, bz);
      bulbIM.setMatrixAt(i, m);
    }
    bulbIM.instanceMatrix.needsUpdate = true;
    bulbIM.matrixAutoUpdate = false;
    bulbIM.updateMatrix();
    root.add(bulbIM);
  }

  // =========================================================================
  // 6. PARASOLS COLORÉS & TRANSATS SUR LES 4 PLAGES (3 InstancedMesh = 3 draw calls)
  // =========================================================================
  const beachSpots = [
    // Plage de Caton (devant la Paillote HA-LÔ & le sable doré)
    { cx: 4836, cz: -1452, count: 8, spanX: 34, spanZ: 18, yaw: 0.45 },
    { cx: 4780, cz: -1425, count: 6, spanX: 28, spanZ: 14, yaw: 0.65 },
    // Plage du Pavillon
    { cx: 4236, cz: -632, count: 8, spanX: 32, spanZ: 16, yaw: -0.42 },
    // Plage de Beau-Rivage (désactivée quand port_beaurivage HD est monté)
    ...(skipBeaurivage ? [] : [{ cx: 5008, cz: -708, count: 6, spanX: 24, spanZ: 14, yaw: -0.75 }]),
    // Plage de l'Estey
    { cx: 2738, cz: -38, count: 6, spanX: 24, spanZ: 14, yaw: 0.95 },
  ];

  const parasolCoords = [];
  let rngS = 40461;
  const rnd = () => ((rngS = (rngS * 16807) % 2147483647) - 1) / 2147483646;
  for (const sp of beachSpots) {
    for (let i = 0; i < sp.count; i++) {
      const u = (i / Math.max(1, sp.count - 1)) - 0.5;
      const lx = u * sp.spanX + (rnd() - 0.5) * 2.4;
      const lz = (rnd() - 0.5) * sp.spanZ;
      const wx = sp.cx + lx * Math.cos(sp.yaw) - lz * Math.sin(sp.yaw);
      const wz = sp.cz + lx * Math.sin(sp.yaw) + lz * Math.cos(sp.yaw);
      const gy = sampleGroundYAt(wx, wz);
      if (gy < 0.08) continue; // Évite de poser un parasol dans l'eau
      parasolCoords.push({ x: wx, y: gy, z: wz, ry: sp.yaw + (rnd() - 0.5) * 0.5, ci: Math.floor(rnd() * 6) });
    }
  }

  if (parasolCoords.length) {
    const PARA_COLORS = [0x0ea5e9, 0xf97316, 0xfacc15, 0xec4899, 0x10b981, 0xf8fafc];
    const poleGeo = track(new THREE.CylinderGeometry(0.032, 0.036, 2.25, 6));
    const canopyGeo = track(new THREE.ConeGeometry(1.38, 0.48, 8));
    const loungerGeo = track(new THREE.BoxGeometry(0.72, 0.24, 1.85));

    const poleMat = track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5, metalness: 0.4 }));
    const canopyMat = track(new THREE.MeshStandardMaterial({ roughness: 0.78 }));
    const loungerMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.82 }));

    const poleIM = new THREE.InstancedMesh(poleGeo, poleMat, parasolCoords.length);
    const canopyIM = new THREE.InstancedMesh(canopyGeo, canopyMat, parasolCoords.length);
    const loungerIM = new THREE.InstancedMesh(loungerGeo, loungerMat, parasolCoords.length * 2);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    const col = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < parasolCoords.length; i++) {
      const p = parasolCoords[i];
      q.setFromAxisAngle(up, p.ry);
      pos.set(p.x, p.y + 1.12, p.z);
      m.compose(pos, q, sc);
      poleIM.setMatrixAt(i, m);

      pos.set(p.x, p.y + 2.22, p.z);
      m.compose(pos, q, sc);
      canopyIM.setMatrixAt(i, m);
      canopyIM.setColorAt(i, col.setHex(PARA_COLORS[p.ci % PARA_COLORS.length]));

      // 2 transats posés à côté de chaque parasol
      const rx = Math.cos(p.ry), rz = Math.sin(p.ry);
      for (let side = 0; side < 2; side++) {
        const off = side === 0 ? -0.95 : 0.95;
        pos.set(p.x + rx * off, p.y + 0.14, p.z + rz * off);
        m.compose(pos, q, sc);
        loungerIM.setMatrixAt(i * 2 + side, m);
      }
    }

    for (const im of [poleIM, canopyIM, loungerIM]) {
      im.instanceMatrix.needsUpdate = true;
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      root.add(im);
    }
    if (canopyIM.instanceColor) canopyIM.instanceColor.needsUpdate = true;
  }

  // Fusion statique par matériau : ~220 maillages -> ~14 draw calls (-93 %)
  const merger = createStaticMerger(root);
  merger.run();

  function setNightGlow(lvl = 0.4) {
    const k = Math.max(0, Math.min(1, lvl));
    bulbMat.emissiveIntensity = 0.65 + k * 3.8;
    glassMat.emissiveIntensity = 0.12 + k * 1.15;
    for (const sm of signMats) sm.emissiveIntensity = 0.22 + k * 0.78;
  }

  function dispose() {
    merger.dispose();
    scene.remove(root);
    for (const r of disposables) {
      if (!r || r.userData?.shared) continue;
      if (r.isMaterial) r.userData.disposed = true;
      r.dispose?.();
    }
  }

  return {
    root,
    setNightGlow,
    dispose,
  };
}
