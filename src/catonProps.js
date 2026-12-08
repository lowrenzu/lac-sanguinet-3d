import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStaticMerger } from './staticMerge.js';
import { createDetailedBoatFleet } from './boatModels.js';
import { getEzTreePrototypes, createTreeLodCluster } from './ezTreePrototypes.js';
import { getReedTexture, getBeachGrassTexture } from './ezTreeTextures.js';
import { loadDecorModels } from './decorAssets.js';
import { loadPack, FOLIAGE_PACK_URL } from './retroWorldPropsV2.js';

/**
 * Photo-accurate Three.js scenery for Plage de Caton (Sanguinet), rebuilt from the 20 real photos
 * in Photosdulac/plage_caton (Nov 2026) and aligned to the IGN HD ortho & LiDAR HD terrain:
 * - 1 248 REAL IGN LiDAR HD trees (3-tier spatial LOD + near-only crown shadows)
 * - Exact reedbed footprints, PMR path, kiosk, beach furniture, alios outcrops & driftwood.
 */

function makeSignboardTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 340;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ecebe6';
  ctx.fillRect(0, 0, 512, 340);
  // Subtle frame border
  ctx.strokeStyle = '#c8c4b8';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 332);
  // Top-left blue header & map block (matching caton1.jpg & caton_kiosque.jpg)
  ctx.fillStyle = '#1f5a96';
  ctx.fillRect(22, 22, 210, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('PLAGE DE CATON', 36, 52);
  // Map / lake graphic
  ctx.fillStyle = '#cfe0eb';
  ctx.fillRect(22, 78, 210, 145);
  ctx.fillStyle = '#86a678';
  ctx.beginPath();
  ctx.moveTo(22, 78); ctx.lineTo(135, 78); ctx.quadraticCurveTo(105, 150, 155, 223); ctx.lineTo(22, 223);
  ctx.closePath();
  ctx.fill();
  // Right column regulations / pictograms
  ctx.fillStyle = '#d6d4cc';
  ctx.fillRect(250, 22, 240, 200);
  ctx.fillStyle = '#334155';
  for (let r = 0; r < 8; r++) {
    ctx.fillRect(264, 38 + r * 20, 165 + ((r * 37) % 45), 7);
  }
  // Bottom emergency strip with red 112 (clearly visible in caton1.jpg / caton_kiosque.jpg)
  ctx.fillStyle = '#f8f7f2';
  ctx.fillRect(22, 240, 468, 76);
  ctx.fillStyle = '#c8232c';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('+ 112', 38, 294);
  // Safety pictograms next to 112
  const cols = ['#1f5a96', '#d97706', '#15803d', '#b91c1c'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = cols[i];
    ctx.beginPath();
    ctx.arc(240 + i * 60, 278, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(232 + i * 60, 274, 16, 8);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  return tex;
}

function buildReedTuftGeo() {
  const cards = [];
  for (let k = 0; k < 2; k++) {
    const g = new THREE.PlaneGeometry(1.35, 1.0);
    g.translate(0, 0.5, 0);
    g.rotateY(k * Math.PI * 0.5 + 0.25);
    cards.push(g);
  }
  const merged = mergeGeometries(cards, false);
  for (const c of cards) c.dispose();
  return merged;
}

export function createCatonScenery(parentGroup, {
  bounds,
  treesData,
  sampleDepthAt,
  sampleRawDepthAt,
  sampleReliefAt,
  sampleSdfAt,
  evalTerrainY,
  getWaterY,
}) {
  const root = new THREE.Group();
  root.name = 'CatonScenery3D';
  parentGroup.add(root);

  let seed = 444943;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const xMin = bounds.cx - bounds.len * 0.5;
  const xMax = bounds.cx + bounds.len * 0.5;
  const zMin = bounds.cz - bounds.wid * 0.5;
  const zMax = bounds.cz + bounds.wid * 0.5;

  // =========================================================================
  // 1. REAL IGN LiDAR HD TREES classified into 4 botanical variants (3-tier LOD)
  // =========================================================================
  const pinesA = [];
  const pinesB = [];
  const oaks = [];
  const coastalShrubs = [];

  for (const [x, z, h, r] of treesData) {
    const sd = sampleSdfAt(x, z);
    const item = {
      x, z, sd,
      rawD: sampleRawDepthAt(x, z),
      relM: sampleReliefAt(x, z),
      h, r,
      tiltX: (rnd() - 0.5) * 0.055,
      tiltZ: (rnd() - 0.5) * 0.055,
      yaw: rnd() * Math.PI * 2,
      tone: rnd(),
    };
    const onPointeTip = x >= 4680 && x <= 4760 && z >= -1550 && z <= -1495;
    const onNorthCrescent = x >= 4745 && x <= 4840 && z >= -1605 && z <= -1515;
    const nearParking = x >= 4815 && x <= 4890 && z >= -1635 && z <= -1555;
    const oakChance = onPointeTip ? 0.88 : onNorthCrescent ? 0.84 : nearParking ? 0.54 : (sd > -24 ? 0.35 : 0.14);

    if (h < 7.0) {
      coastalShrubs.push(item);
    } else if (h < 19.5 && (rnd() < oakChance || (sd > -30 && r / h > 0.32))) {
      oaks.push(item);
    } else if (rnd() < 0.55) {
      pinesA.push(item);
    } else {
      pinesB.push(item);
    }
  }

  const reedTex = getReedTexture();
  const grassTex = getBeachGrassTexture();
  const ez = getEzTreePrototypes();

  const treeLod = createTreeLodCluster(root, {
    name: 'CatonTreesLOD',
    cellSize: 220,
    shadowDist: 120,
    lod1Dist: 200,
    lod2Dist: 900,
    cullDist: 1600,
    species: [
      { proto: ez.pineA, list: pinesA, radScale: 1.08, warmBias: 0 },
      { proto: ez.pineB, list: pinesB, radScale: 1.02, warmBias: 0 },
      { proto: ez.oak, list: oaks, radScale: 1.12, warmBias: 1 },
      { proto: ez.shrub, list: coastalShrubs, radScale: 0.96, warmBias: 1 },
    ],
  });

  // =========================================================================
  // 2. PHOTO-ACCURATE INSTANCED REEDBEDS (aligned to IGN ortho + Nov 2026 photos)
  // =========================================================================
  const reedData = [];
  const reedPatches = [
    { cx: 4755, cz: -1524, rx: 24, rz: 12, count: 140, maxSd: 34, minSd: -2.0 },
    { cx: 4728, cz: -1528, rx: 14, rz: 10, count: 70,  maxSd: 38, minSd: -2.0 },
    { cx: 4712, cz: -1506, rx: 12, rz: 9,  count: 55,  maxSd: 40, minSd: -1.5 },
    { cx: 4832, cz: -1356, rx: 30, rz: 22, count: 290, maxSd: 64, minSd: -2.0 },
    { cx: 4812, cz: -1344, rx: 18, rz: 14, count: 110, maxSd: 70, minSd: 0.0 },
    { cx: 4878, cz: -1274, rx: 28, rz: 24, count: 240, maxSd: 58, minSd: -2.5 },
    { cx: 4852, cz: -1242, rx: 20, rz: 16, count: 110, maxSd: 56, minSd: -1.0 },
  ];
  for (const patch of reedPatches) {
    let n = 0, tries = 0;
    while (n < patch.count && tries < patch.count * 12) {
      tries++;
      const a = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd());
      const x = patch.cx + Math.cos(a) * patch.rx * rad + (rnd() - 0.5) * 5;
      const z = patch.cz + Math.sin(a) * patch.rz * rad + (rnd() - 0.5) * 5;
      if (x < xMin + 6 || x > xMax - 6 || z < zMin + 6 || z > zMax - 6) continue;
      const sd = sampleSdfAt(x, z);
      const d = sampleRawDepthAt(x, z);
      if (sd < patch.minSd || sd > patch.maxSd || d > 2.2) continue;
      reedData.push({
        x, z, sd,
        rawD: d,
        relM: sampleReliefAt(x, z),
        s: 1.15 + rnd() * 0.85,
        h: 1.35 + rnd() * 0.95,
        yaw: rnd() * Math.PI * 2,
        tone: rnd(),
      });
      n++;
    }
  }

  const reedTuftGeo = buildReedTuftGeo();
  const reedInst = new THREE.InstancedMesh(
    reedTuftGeo,
    new THREE.MeshStandardMaterial({ map: reedTex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.94 }),
    Math.max(1, reedData.length)
  );
  const tmpCol = new THREE.Color();
  for (let i = 0; i < reedData.length; i++) {
    const t = reedData[i].tone;
    tmpCol.setRGB(0.88 + t * 0.18, 0.84 + t * 0.16, 0.72 + t * 0.18);
    reedInst.setColorAt(i, tmpCol);
  }
  reedInst.count = reedData.length;
  reedInst.instanceColor.needsUpdate = true;
  reedInst.userData.reedbed = true;
  root.add(reedInst);

  // Low beach grass / sedge tufts along the SE sandy shore & back-beach (géométrie remplacée plus bas par les touffes du pack V2)
  const grassData = [];
  const grassZones = [
    { cx: 4888, cz: -1336, rx: 14, rz: 24, count: 65 },
    { cx: 4892, cz: -1382, rx: 10, rz: 22, count: 40 },
    { cx: 4778, cz: -1522, rx: 16, rz: 10, count: 30 },
  ];
  for (const gz of grassZones) {
    let n = 0, tries = 0;
    while (n < gz.count && tries < gz.count * 10) {
      tries++;
      const a = rnd() * Math.PI * 2, rad = Math.sqrt(rnd());
      const x = gz.cx + Math.cos(a) * gz.rx * rad;
      const z = gz.cz + Math.sin(a) * gz.rz * rad;
      const sd = sampleSdfAt(x, z);
      if (sd > -0.5 || sd < -28) continue;
      grassData.push({
        x, z, sd,
        rawD: sampleRawDepthAt(x, z),
        relM: sampleReliefAt(x, z),
        s: 0.75 + rnd() * 0.85,
        h: 0.35 + rnd() * 0.45,
        yaw: rnd() * Math.PI * 2,
      });
      n++;
    }
  }
  const grassTuftGeo = reedTuftGeo.clone();
  const grassInst = new THREE.InstancedMesh(
    grassTuftGeo,
    new THREE.MeshStandardMaterial({ map: grassTex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.96 }),
    Math.max(1, grassData.length)
  );
  grassInst.count = grassData.length;
  root.add(grassInst);
  // roseaux & herbes : quenouilles (Cattail_A) & herbes denses du pack de végétation V2
  import('./foliageTreeUpgrade.js').then(m => m.upgradeReedSets({
    geo: reedTuftGeo,
    grassGeo: grassTuftGeo,
    reedMats: [reedInst.material],
    grassMats: [grassInst.material],
  })).catch(() => {});

  // =========================================================================
  // 3. REAL PHOTO-BASED LANDMARKS, PATHS & BEACH FURNITURE
  // =========================================================================
  const anchoredProps = [];
  const addAnchored = (obj, x, z, yOff = 0) => {
    obj.position.set(x, 0, z);
    root.add(obj);
    anchoredProps.push({
      obj, x, z, yOff,
      sd: sampleSdfAt(x, z),
      rawD: sampleRawDepthAt(x, z),
      relM: sampleReliefAt(x, z),
    });
  };

  // Fallback octagonal green/yellow kiosk (hidden automatically once poste_secours_caton.glb is loaded)
  const makeCabinFallback = () => {
    const g = new THREE.Group();
    const greenMat = new THREE.MeshStandardMaterial({ color: '#226d58', roughness: 0.88 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#4d3728', roughness: 0.9 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#e2bd22', roughness: 0.82 });
    const slabMat = new THREE.MeshStandardMaterial({ color: '#c8be9e', roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#8f523a', roughness: 0.86 });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.65, 0.36, 8), slabMat);
    deck.position.y = 0.08;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.65, 2.35, 8), greenMat);
    core.position.y = 1.28;
    g.add(deck, core);
    const kPostGeo = new THREE.CylinderGeometry(0.11, 0.12, 2.35, 7);
    const kDoorGeo = new THREE.BoxGeometry(0.92, 2.0, 0.08);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const post = new THREE.Mesh(kPostGeo, postMat);
      post.position.set(Math.cos(a) * 4.35, 1.32, Math.sin(a) * 4.35);
      g.add(post);
      if (k >= 2 && k <= 4) {
        const door = new THREE.Mesh(kDoorGeo, yellowMat);
        const da = (k / 8) * Math.PI * 2;
        door.position.set(Math.cos(da) * 3.52, 1.12, Math.sin(da) * 3.52);
        door.rotation.y = -da + Math.PI * 0.5;
        g.add(door);
      }
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.15, 2.45, 8), roofMat);
    roof.position.y = 3.65;
    roof.rotation.y = Math.PI / 8;
    g.add(roof);
    return g;
  };
  const cabin = makeCabinFallback();
  cabin.rotation.y = -0.68;
  cabin.userData.catonPavilion = true;
  addAnchored(cabin, 4883.8, -1456.7, -0.05);

  // Helper to build a terrain-hugging ribbon mesh along control points
  const ribbons = [];
  const addRibbon = (pts, halfW, segs, mat, yOff = 0.12) => {
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const xzList = [];
    const indices = [];
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const pt = curve.getPoint(t), tan = curve.getTangent(t);
      const nx = -tan.z, nz = tan.x;
      const lx = pt.x + nx * halfW, lz = pt.z + nz * halfW;
      const rx = pt.x - nx * halfW, rz = pt.z - nz * halfW;
      xzList.push(
        { x: lx, z: lz, sd: sampleSdfAt(lx, lz), rawD: sampleRawDepthAt(lx, lz), relM: sampleReliefAt(lx, lz) },
        { x: rx, z: rz, sd: sampleSdfAt(rx, rz), rawD: sampleRawDepthAt(rx, rz), relM: sampleReliefAt(rx, rz) }
      );
      positions[(i * 2) * 3] = lx; positions[(i * 2) * 3 + 2] = lz;
      positions[(i * 2 + 1) * 3] = rx; positions[(i * 2 + 1) * 3 + 2] = rz;
      if (i < segs) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
    ribbons.push({ geo, xzList, yOff });
  };

  // Main pale concrete PMR footpath (caton1.jpg, MVIMG_20261125_141401.jpg, caton_vue_de_roseliere.jpg)
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#bcb8ae', roughness: 0.92 });
  addRibbon([
    [4894, -1466], [4889, -1452], [4882, -1442], [4877, -1428],
    [4877, -1412], [4882, -1396], [4888, -1380],
  ], 1.05, 30, concreteMat, 0.10);

  // Dark timber-edged gravel/concrete walkway beside the kiosk (MVIMG_20261125_141401.jpg)
  const gravelMat = new THREE.MeshStandardMaterial({ color: '#8f8c82', roughness: 0.95 });
  const darkTimberMat = new THREE.MeshStandardMaterial({ color: '#2b2723', roughness: 0.92 });
  const rampPts = [[4884.5, -1451.5], [4878.5, -1450.5], [4872.5, -1447.5], [4868.5, -1443.5]];
  addRibbon(rampPts, 0.72, 14, gravelMat, 0.11);
  // Dark timber border beams flanking the kiosk ramp
  const rampCurve = new THREE.CatmullRomCurve3(rampPts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  for (const side of [-1, 1]) {
    const edgePts = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const pt = rampCurve.getPoint(t), tan = rampCurve.getTangent(t);
      edgePts.push([pt.x + (-tan.z) * side * 0.78, pt.z + tan.x * side * 0.78]);
    }
    addRibbon(edgePts, 0.08, 14, darkTimberMat, 0.13);
  }

  // Low timber-framed beach landing pad on the sand (caton1.jpg & MVIMG_20261125_141401.jpg)
  const landingPad = new THREE.Group();
  const padSlab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 2.2), concreteMat);
  padSlab.position.y = 0.08;
  const padEdge = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 0.14), darkTimberMat);
  padEdge.position.set(0, 0.09, 1.12);
  landingPad.add(padSlab, padEdge);
  landingPad.rotation.y = -0.38;
  addAnchored(landingPad, 4868.5, -1442.5, 0.02);

  // Subtle shoreline reed-wrack line along the SE cove curve (caton_vue_de_roseliere.jpg & MVIMG_20261125_141622.jpg)
  const wrackMat = new THREE.MeshStandardMaterial({ color: '#4a3d2d', roughness: 0.98 });
  addRibbon([
    [4860, -1418], [4866, -1398], [4872, -1376], [4876, -1356], [4882, -1336],
  ], 0.55, 22, wrackMat, 0.04);

  // Tall galvanized metal flagpole/post standing in the sand (caton1.jpg, MVIMG_20261124_110714 & 141401)
  const metalPoleMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.45, metalness: 0.65 });
  const sandPole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 4.3, 8), metalPoleMat);
  sandPole.position.y = 2.15;
  sandPole.castShadow = true;
  const sandPoleGroup = new THREE.Group();
  sandPoleGroup.add(sandPole);
  addAnchored(sandPoleGroup, 4862, -1448, 0.0);

  // Large wooden-framed info signboard with realistic canvas graphic + small white post sign (caton1.jpg, caton_kiosque.jpg)
  const weatheredWoodMat = new THREE.MeshStandardMaterial({ color: '#847561', roughness: 0.93 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#5c4b3b', roughness: 0.94 });
  const signTex = makeSignboardTexture();
  const makeSignboard = () => {
    const g = new THREE.Group();
    const panelFront = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 });
    const panelBack = new THREE.MeshStandardMaterial({ color: '#d8d4c8', roughness: 0.85 });
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.25, 0.13), weatheredWoodMat);
    pL.position.set(-0.98, 1.12, 0);
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.25, 0.13), weatheredWoodMat);
    pR.position.set(0.98, 1.12, 0);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.24, 0.08), [
      panelBack, panelBack, panelBack, panelBack, panelFront, panelBack,
    ]);
    board.position.set(0, 1.52, 0);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.10, 0.16), weatheredWoodMat);
    topRail.position.set(0, 2.18, 0);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.08, 0.14), weatheredWoodMat);
    botRail.position.set(0, 0.86, 0);
    g.add(pL, pR, board, topRail, botRail);
    return g;
  };
  const signboard = makeSignboard();
  signboard.rotation.y = -1.25; // faces WSW toward beach & lake
  addAnchored(signboard, 4883, -1439, 0.0);

  // Small white square sign on single wooden post just left of the big signboard (caton1.jpg, caton_kiosque.jpg)
  const smallSign = new THREE.Group();
  const ssPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.08), darkWoodMat);
  ssPost.position.y = 0.72;
  const ssPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.42, 0.03),
    new THREE.MeshStandardMaterial({ color: '#f1f1ed', roughness: 0.7 })
  );
  ssPlate.position.set(0, 1.28, 0.05);
  smallSign.add(ssPost, ssPlate);
  smallSign.rotation.y = -1.25;
  addAnchored(smallSign, 4882, -1443.5, 0.0);

  // Râteliers vélos, poubelles, bornes bois, ganivelles & chicot mort chargés depuis les GLB de la Bibliothèque
  const bollardLine = [[4812, -1526], [4836, -1512], [4856, -1498]];
  const bollardCurve = new THREE.CatmullRomCurve3(bollardLine.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const bollardPts = [];
  for (let i = 0; i <= 18; i++) {
    const pt = bollardCurve.getPoint(i / 18);
    bollardPts.push([pt.x, pt.z, (rnd() - 0.5) * 0.18]);
  }
  const fencePts = [[4886, -1422], [4890, -1404], [4894, -1384], [4898, -1362]];
  const ganivelleSpots = [];
  for (let s = 0; s < fencePts.length - 1; s++) {
    const [x0, z0] = fencePts[s], [x1, z1] = fencePts[s + 1];
    const segL = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.floor(segL / 2.2));
    const yaw = -Math.atan2(z1 - z0, x1 - x0);
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      ganivelleSpots.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, yaw]);
    }
  }

  let disposedCaton = false;
  const catonDecorMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  Promise.all([
    loadDecorModels().catch(() => ({})),
    loadPack(FOLIAGE_PACK_URL).catch(() => null),
  ]).then(([geos, folPack]) => {
    if (disposedCaton) return;
    const spawnDecor = (geo, x, z, yaw = 0, yOff = 0) => {
      if (!geo) return;
      const m = new THREE.Mesh(geo, catonDecorMat);
      m.castShadow = true;
      m.receiveShadow = true;
      const wrap = new THREE.Group();
      wrap.add(m);
      wrap.rotation.y = yaw;
      addAnchored(wrap, x, z, yOff);
    };
    for (const [rx, rz, ry] of [[4865.0, -1479.0, 0.62], [4867.9, -1476.6, 0.58]]) {
      spawnDecor(geos.rack_velos, rx, rz, ry);
    }
    for (const [bx, bz, by] of [[4873.5, -1469.5, 0.45], [4880.5, -1418.0, 0.2]]) {
      spawnDecor(geos.poubelle, bx, bz, by);
    }
    for (const [px, pz, py] of bollardPts) {
      spawnDecor(geos.borne_bois, px, pz, py);
    }
    for (const [fx, fz, fy] of ganivelleSpots) {
      spawnDecor(geos.ganivelle_module, fx, fz, fy);
    }
    const snagNode = folPack?.getObjectByName?.('DeadSnag_A');
    if (snagNode) {
      snagNode.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(snagNode.matrixWorld).invert();
      const rel = new THREE.Matrix4();
      const sg = new THREE.Group();
      snagNode.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        for (let a = o; a && a !== snagNode; a = a.parent) if (/LOD[1-9]/i.test(a.name || '')) return;
        rel.multiplyMatrices(inv, o.matrixWorld);
        const g = o.geometry.clone();
        g.applyMatrix4(rel);
        if (g.attributes?.color) g.deleteAttribute('color');
        const mat = (Array.isArray(o.material) ? o.material[0] : o.material)?.clone?.() || snagNode.material;
        if (mat) mat.vertexColors = false;
        const m = new THREE.Mesh(g, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        sg.add(m);
      });
      if (sg.children.length) {
        const bb = new THREE.Box3().setFromObject(sg);
        for (const ch of sg.children) ch.position.y -= bb.min.y;
        addAnchored(sg, 4896, -1344, -0.05);
      }
    }
    updateLayout(curDryCaton);
  });

  // Bois flottés de plage gérés en HQ via src/lakeShorePropsHQ.js (bois_flotte_plage_hq.glb)

  // =========================================================================
  // 4. CALM OFFSHORE BOATS (well clear of the natural beach crescent)
  // =========================================================================
  const floatingCrafts = [];
  const catonBoatFleet = createDetailedBoatFleet(root, [
    { x: 4705, z: -1355, yaw: 0.45, lenScale: 0.92, widScale: 0.92, phase: 0.3, hasMast: true },
    { x: 4545, z: -1310, yaw: -0.90, lenScale: 1.00, widScale: 0.96, phase: 1.7, hasMast: true },
    { x: 4655, z: -1410, yaw: 2.20, lenScale: 0.88, widScale: 0.90, phase: 6.4, type: 1 },
  ]);
  const catonHullShadowMeshes = [];
  catonBoatFleet.group.children.forEach((m, idx) => {
    if (!m.isMesh) return;
    const slot = idx % 6;
    if (slot === 0 || slot === 1) catonHullShadowMeshes.push(m);
    else m.castShadow = false;
  });
  let catonBoatShadowOn = true;
  let curDryCaton = false;

  // =========================================================================
  // 5. DYNAMIC HEIGHT SYNC + GENTLE WATER BOBBING
  // =========================================================================
  const dummy = new THREE.Object3D();

  const updateLayout = (isDry = false) => {
    treeLod.sync(p => evalTerrainY(p.sd, p.rawD, p.relM));

    const wy = getWaterY();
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

    for (let i = 0; i < grassData.length; i++) {
      const g = grassData[i];
      const y = evalTerrainY(g.sd, g.rawD, g.relM) - 0.03;
      dummy.position.set(g.x, y, g.z);
      dummy.rotation.set(0, g.yaw, 0);
      dummy.scale.set(g.s, g.h, g.s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    grassInst.computeBoundingSphere();

    for (const rb of ribbons) {
      const pAttr = rb.geo.attributes.position;
      for (let i = 0; i < rb.xzList.length; i++) {
        const q = rb.xzList[i];
        pAttr.setY(i, evalTerrainY(q.sd, q.rawD, q.relM) + rb.yOff);
      }
      pAttr.needsUpdate = true;
      rb.geo.computeVertexNormals();
      rb.geo.computeBoundingSphere();
    }

    for (const item of anchoredProps) {
      item.obj.position.y = evalTerrainY(item.sd, item.rawD, item.relM) + item.yOff;
    }

    curDryCaton = isDry;
    catonBoatFleet.update(0, wy, isDry);
    for (const c of floatingCrafts) {
      const d = sampleDepthAt(c.x, c.z);
      c.mesh.visible = !isDry && d > 0.18;
      c.mesh.position.y = wy;
    }
    merger.run();
  };

  const update = (elapsed, camPos = null) => {
    const wy = getWaterY();
    if (camPos) {
      const d = Math.hypot(camPos.x - 4640, camPos.z + 1380);
      const wantSh = camPos.y <= 240 && (catonBoatShadowOn ? d <= 280 : d <= 240);
      if (wantSh !== catonBoatShadowOn) {
        catonBoatShadowOn = wantSh;
        for (const m of catonHullShadowMeshes) m.castShadow = wantSh;
      }
    }
    catonBoatFleet.update(elapsed, wy, curDryCaton, camPos);
    for (const c of floatingCrafts) {
      if (!c.mesh.visible) continue;
      c.mesh.position.y = wy + Math.sin(elapsed * 1.6 + c.phase) * 0.08;
      c.mesh.rotation.z = Math.sin(elapsed * 1.2 + c.phase) * 0.035;
      c.mesh.rotation.x = Math.cos(elapsed * 1.4 + c.phase) * 0.025;
    }
  };

  const setVisible = v => { root.visible = v; };
  const merger = createStaticMerger(root, { exclude: [cabin, ...floatingCrafts.map(c => c.mesh)] });
  const dispose = () => {
    disposedCaton = true;
    merger.dispose();
    treeLod.dispose();
    catonBoatFleet.dispose?.();
    const mats = new Set();
    const geos = new Set();
    root.traverse(o => {
      if (o.geometry && !o.geometry.userData?.shared) geos.add(o.geometry);
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of list) if (m) mats.add(m);
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) {
      for (const k of ['map', 'alphaMap', 'normalMap', 'roughnessMap', 'bumpMap']) {
        if (m[k] && !m[k].userData?.shared) m[k].dispose();
      }
      if (!m.userData?.shared) m.dispose();
    }
    root.removeFromParent();
  };

  return {
    root, updateLayout, update, setVisible, merger, dispose,
    counts: { pinesA: pinesA.length, pinesB: pinesB.length, oaks: oaks.length, shrubs: coastalShrubs.length, reeds: reedData.length },
  };
}
