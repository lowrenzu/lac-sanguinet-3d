// Missions Express GTA & 12 Trésors des Landes pour Sanguinet Drive 3D
// - 8 contrats réels de livraison entre les vrais commerces & quartiers de Sanguinet (enchaînement + bonus temps & série)
// - 12 emblèmes dorés « Trésors des Landes » tournoyants à collecter (+150 € chacun, sauvegarde localStorage)
// - Balise lumineuse magenta/cyan + flèche GPS 3D dédiée (0 allocation par frame)

import * as THREE from 'three';

const STORAGE_CASH = 'sanguinet-drive:cash-v1';
const STORAGE_MISSIONS = 'sanguinet-drive:missions-done-v1';
const STORAGE_TREASURES = 'sanguinet-drive:treasures-v1';

const MISSION_CONTRACTS = [
  {
    title: 'Pizza Express · Kiosque → Café du Lac',
    pickupName: '🍕 Le Kiosque à Pizzas',
    pickupJoke: '🍕 4 fromages brûlante chargée ! Ne la mange pas au feu rouge !',
    pickupX: 4531, pickupZ: -137,
    dropName: '☕ Terrasse du Café du Lac',
    dropJoke: '☕ Client ravi : « Enfin une pizza plus rapide que le Tour de France ! »',
    dropX: 4950, dropZ: -304,
    parSec: 38,
    reward: 220,
  },
  {
    title: 'Chocolatines Chaudes · Chez Guillaume → Clos du Musée',
    pickupName: '🥐 Chez Guillaume (Rte Cazaux)',
    pickupJoke: '🥐 12 chocolatines à bord ! (Interdit de dire "pain au chocolat" ici)',
    pickupX: 4815, pickupZ: -314,
    dropName: '🏊 Résidence Clos du Musée',
    dropJoke: '🥐 Livraison validée : « 100 % pur beurre, 0 % miette sur le cuir ! »',
    dropX: 5055, dropZ: -266,
    parSec: 32,
    reward: 180,
  },
  {
    title: 'Courses Express · Intermarché → Parvis Église',
    pickupName: '🛒 Intermarché SUPER Drive',
    pickupJoke: '🛒 Coffre plein : magret, glaçons et crème indice 50 !',
    pickupX: 4568, pickupZ: -102,
    dropName: '⛪ Église Saint-Sauveur',
    dropJoke: '⛪ Livraison bénie : « Pile à l’heure pour la fête du bourg ! »',
    dropX: 5112, dropZ: -472,
    parSec: 44,
    reward: 260,
  },
  {
    title: 'Fournée Fraîche · Fournil de Losa → École',
    pickupName: '🥖 Le Fournil de Losa',
    pickupJoke: '🥖 Baguettes tradition encore fumantes ! Attention aux dos-d’âne !',
    pickupX: 4808, pickupZ: -168,
    dropName: '🏫 École & City-Stade',
    dropJoke: '🏫 Goûter sauvé : « Les meilleures baguettes du centre-ville ! »',
    dropX: 4968, dropZ: -153,
    parSec: 28,
    reward: 180,
  },
  {
    title: 'Fûts Frais · Le Bargaim → Place du Marché',
    pickupName: '🍺 Le Bargaim · Av. Grands Lacs',
    pickupX: 4814, pickupZ: -211,
    dropName: '🎭 L\'Amassa · Place du Marché',
    dropX: 4867, dropZ: -113,
    parSec: 26,
    reward: 170,
  },
  {
    title: 'Colis Express · Le Sherlock → Mairie',
    pickupName: '🍺 Le Sherlock · Av. Grands Lacs',
    pickupX: 4807, pickupZ: -123,
    dropName: '🏛️ Mairie & Musée du Lac',
    dropX: 4905, dropZ: -328,
    parSec: 30,
    reward: 190,
  },
];

const TREASURE_SPOTS = [
  { id: 'cafe', name: 'Café du Lac', x: 4954, z: -304 },
  { id: 'intermarche', name: 'Intermarché SUPER', x: 4578, z: -104 },
  { id: 'kiosque', name: 'Le Kiosque à Pizzas', x: 4534, z: -142 },
  { id: 'bargaim', name: 'Le Bargaim · Av. Grands Lacs', x: 4812, z: -214 },
  { id: 'guillaume', name: 'Chez Guillaume', x: 4818, z: -320 },
  { id: 'amassa', name: "L'Amassa · Place du Marché", x: 4868, z: -118 },
  { id: 'ecole', name: 'École & City-Stade', x: 4965, z: -156 },
  { id: 'eglise', name: 'Église Saint-Sauveur', x: 5112, z: -472 },
  { id: 'garage', name: 'Garage des Grands Lacs', x: 4681, z: -64 },
  { id: 'sherlock', name: 'Le Sherlock', x: 4804, z: -128 },
];

function snapToRoad(x, z, roadPaths) {
  if (!roadPaths || !roadPaths.length) return { x, z };
  let bestD2 = Infinity;
  let bx = x;
  let bz = z;
  for (let i = 0; i < roadPaths.length; i++) {
    const pts = roadPaths[i];
    for (let j = 0; j < pts.length; j++) {
      const dx = pts[j][0] - x;
      const dz = pts[j][1] - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bx = pts[j][0];
        bz = pts[j][1];
      }
    }
  }
  return bestD2 < 70 * 70 ? { x: bx, z: bz } : { x, z };
}

function makeBeamAlphaTex() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.20)');
  g.addColorStop(0.84, 'rgba(255,255,255,0.62)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.88)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function createGtaMissionsAndTreasures(scene, {
  roadPaths = [],
  sampleGroundYAt,
  onPickup,
  onDeliveryComplete,
  onTreasureFound,
  onCashChange,
} = {}) {
  const disposables = [];
  const track = r => { if (r) disposables.push(r); return r; };

  // Chargement progression sauvegardée
  let cash = 0;
  let completedCount = 0;
  let collectedSet = new Set();
  try {
    const c = Number(localStorage.getItem(STORAGE_CASH));
    if (Number.isFinite(c) && c >= 0) cash = Math.round(c);
    const m = Number(localStorage.getItem(STORAGE_MISSIONS));
    if (Number.isFinite(m) && m >= 0) completedCount = Math.round(m);
    const tRaw = JSON.parse(localStorage.getItem(STORAGE_TREASURES) || '[]');
    if (Array.isArray(tRaw)) collectedSet = new Set(tRaw.filter(x => typeof x === 'string'));
  } catch {
    // localStorage indisponible
  }

  const saveProgress = () => {
    try {
      localStorage.setItem(STORAGE_CASH, String(cash));
      localStorage.setItem(STORAGE_MISSIONS, String(completedCount));
      localStorage.setItem(STORAGE_TREASURES, JSON.stringify([...collectedSet]));
    } catch {
      // ignore
    }
  };

  const addCash = (amount, reason = '') => {
    const delta = Math.round(amount);
    if (delta <= 0) return;
    cash += delta;
    saveProgress();
    onCashChange?.({ cash, delta, reason, completedCount, treasures: collectedSet.size, totalTreasures: TREASURE_SPOTS.length });
  };

  // =========================================================================
  // 1. Contrats de livraison projetés sur les vraies routes
  // =========================================================================
  const contracts = MISSION_CONTRACTS.map(c => {
    const p = snapToRoad(c.pickupX, c.pickupZ, roadPaths);
    const d = snapToRoad(c.dropX, c.dropZ, roadPaths);
    return {
      ...c,
      pickupX: p.x, pickupZ: p.z, pickupY: sampleGroundYAt(p.x, p.z),
      dropX: d.x, dropZ: d.z, dropY: sampleGroundYAt(d.x, d.z),
    };
  });

  // Balise lumineuse mission (magenta pour retrait, cyan/vert pour livraison)
  const beaconGroup = new THREE.Group();
  beaconGroup.name = 'gta-mission-beacon';
  beaconGroup.visible = false;
  scene.add(beaconGroup);

  const beamAlpha = track(makeBeamAlphaTex());
  const beamGeo = track(new THREE.CylinderGeometry(4.2, 5.2, 48, 24, 1, true));
  const beamMat = track(new THREE.MeshBasicMaterial({
    color: 0xec4899,
    alphaMap: beamAlpha,
    transparent: true,
    opacity: 0.40,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.y = 24;
  beaconGroup.add(beamMesh);

  const ringGeo = track(new THREE.RingGeometry(4.3, 6.0, 32).rotateX(-Math.PI / 2));
  const ringMat = track(new THREE.MeshBasicMaterial({
    color: 0xf472b6,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  }));
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.y = 0.28;
  beaconGroup.add(ringMesh);

  const crateGeo = track(new THREE.OctahedronGeometry(1.1, 0));
  const crateMat = track(new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.45,
  }));
  const crateMesh = new THREE.Mesh(crateGeo, crateMat);
  crateMesh.position.y = 4.5;
  beaconGroup.add(crateMesh);

  // Flèche GPS 3D dédiée au mode Mission (au-dessus de la voiture)
  const arrowGroup = new THREE.Group();
  arrowGroup.name = 'gta-mission-gps-arrow';
  arrowGroup.visible = false;
  scene.add(arrowGroup);

  const aShape = new THREE.Shape();
  aShape.moveTo(0, 1.0);
  aShape.lineTo(0.72, -0.05);
  aShape.lineTo(0.30, 0.05);
  aShape.lineTo(0.30, -0.78);
  aShape.lineTo(-0.30, -0.78);
  aShape.lineTo(-0.30, 0.05);
  aShape.lineTo(-0.72, -0.05);
  aShape.closePath();

  const aGeo = track(new THREE.ExtrudeGeometry(aShape, {
    depth: 0.20, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2,
  }));
  aGeo.rotateX(Math.PI / 2);
  aGeo.center();
  const aMat = track(new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xdb2777,
    emissiveIntensity: 1.05,
    roughness: 0.25,
    metalness: 0.25,
  }));
  const aOutMat = track(new THREE.MeshBasicMaterial({ color: 0x09111f, side: THREE.BackSide }));
  const arrowTilt = new THREE.Group();
  const aMesh = new THREE.Mesh(aGeo, aMat);
  const aOut = new THREE.Mesh(aGeo, aOutMat);
  aOut.scale.setScalar(1.09);
  arrowTilt.add(aMesh, aOut);
  arrowGroup.add(arrowTilt);

  // =========================================================================
  // 2. 12 Trésors des Landes (planches dorées tournoyantes sur les spots réels)
  // =========================================================================
  const treasureGroup = new THREE.Group();
  treasureGroup.name = 'gta-landes-treasures';
  scene.add(treasureGroup);

  // Planche de surf dorée stylisée + halo au sol
  const surfShape = new THREE.Shape();
  surfShape.moveTo(0, 1.15);
  surfShape.bezierCurveTo(0.46, 0.72, 0.44, -0.58, 0.22, -1.08);
  surfShape.lineTo(-0.22, -1.08);
  surfShape.bezierCurveTo(-0.44, -0.58, -0.46, 0.72, 0, 1.15);
  const surfGeo = track(new THREE.ExtrudeGeometry(surfShape, {
    depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2,
  }));
  surfGeo.center();

  const surfMat = track(new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.22,
    metalness: 0.78,
  }));
  const tRingGeo = track(new THREE.RingGeometry(1.15, 1.55, 24).rotateX(-Math.PI / 2));
  const tRingMat = track(new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  }));

  const treasures = TREASURE_SPOTS.map(sp => {
    const pt = snapToRoad(sp.x, sp.z, roadPaths);
    const y = sampleGroundYAt(pt.x, pt.z);
    const g = new THREE.Group();
    g.position.set(pt.x, y, pt.z);
    const board = new THREE.Mesh(surfGeo, surfMat);
    board.position.y = 1.65;
    board.rotation.z = 0.22;
    const halo = new THREE.Mesh(tRingGeo, tRingMat);
    halo.position.y = 0.26;
    g.add(board, halo);
    const collected = collectedSet.has(sp.id);
    g.visible = !collected;
    treasureGroup.add(g);
    return { ...sp, x: pt.x, z: pt.z, y, group: g, board, halo, collected };
  });

  // =========================================================================
  // État Mission active
  // =========================================================================
  let active = false;
  let contractIdx = completedCount % contracts.length;
  let stage = 'pickup'; // 'pickup' | 'dropoff'
  let elapsed = 0;
  let streak = 0;

  const syncBeaconColors = () => {
    const isDrop = stage === 'dropoff';
    const colHex = isDrop ? 0x22d3ee : 0xec4899;
    const ringHex = isDrop ? 0x38bdf8 : 0xf472b6;
    beamMat.color.setHex(colHex);
    ringMat.color.setHex(ringHex);
    crateMat.color.setHex(ringHex);
    crateMat.emissive.setHex(colHex);
    aMat.color.setHex(ringHex);
    aMat.emissive.setHex(colHex);
  };

  const placeMissionBeacon = () => {
    const c = contracts[contractIdx];
    const tx = stage === 'pickup' ? c.pickupX : c.dropX;
    const tz = stage === 'pickup' ? c.pickupZ : c.dropZ;
    const ty = stage === 'pickup' ? c.pickupY : c.dropY;
    beaconGroup.position.set(tx, ty, tz);
    syncBeaconColors();
  };

  function start(forceIdx = null) {
    if (Number.isInteger(forceIdx)) contractIdx = ((forceIdx % contracts.length) + contracts.length) % contracts.length;
    active = true;
    stage = 'pickup';
    elapsed = 0;
    placeMissionBeacon();
    beaconGroup.visible = true;
    arrowGroup.visible = true;
    return contracts[contractIdx];
  }

  function stop() {
    active = false;
    streak = 0;
    beaconGroup.visible = false;
    arrowGroup.visible = false;
  }

  function toggle() {
    if (active) { stop(); return false; }
    start();
    return true;
  }

  const stateOut = {
    active: false,
    stage: 'pickup',
    title: '',
    targetName: '',
    targetX: 0,
    targetZ: 0,
    targetYaw: 0,
    dist: 0,
    elapsed: 0,
    parSec: 40,
    reward: 200,
    streak: 0,
    cash,
    completedCount,
    treasuresFound: collectedSet.size,
    totalTreasures: TREASURE_SPOTS.length,
  };

  function update(dt, playerPos, sec) {
    // 1. Animation & collecte des 12 Trésors des Landes (actifs même en exploration libre)
    for (let i = 0; i < treasures.length; i++) {
      const tr = treasures[i];
      if (tr.collected) continue;
      const dx = tr.x - playerPos.x;
      const dz = tr.z - playerPos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 320 * 320) {
        tr.board.rotation.y = sec * 2.4 + i * 0.7;
        tr.board.position.y = 1.68 + Math.sin(sec * 3.4 + i) * 0.24;
        const p = 1.0 + Math.sin(sec * 4.5 + i) * 0.14;
        tr.halo.scale.set(p, 1, p);
      }
      if (d2 < 6.4 * 6.4) {
        tr.collected = true;
        tr.group.visible = false;
        collectedSet.add(tr.id);
        addCash(150, `Trésor · ${tr.name}`);
        onTreasureFound?.({
          name: tr.name,
          found: collectedSet.size,
          total: TREASURE_SPOTS.length,
          reward: 150,
          cash,
        });
      }
    }

    // 2. Mission Express active
    stateOut.active = active;
    stateOut.cash = cash;
    stateOut.completedCount = completedCount;
    stateOut.treasuresFound = collectedSet.size;
    stateOut.streak = streak;
    if (!active) return stateOut;

    elapsed += dt;
    const c = contracts[contractIdx];
    const tx = stage === 'pickup' ? c.pickupX : c.dropX;
    const tz = stage === 'pickup' ? c.pickupZ : c.dropZ;
    const dx = tx - playerPos.x;
    const dz = tz - playerPos.z;
    const dist = Math.hypot(dx, dz);

    // Animation balise & flèche GPS 3D
    const pulse = 1 + Math.sin(sec * 5.6) * 0.12;
    ringMesh.scale.set(pulse, 1, pulse);
    crateMesh.rotation.y = sec * 2.5;
    crateMesh.position.y = 4.4 + Math.sin(sec * 3.6) * 0.5;

    const targetYaw = Math.atan2(dx, dz);
    arrowGroup.position.set(playerPos.x, playerPos.y + 2.42 + Math.sin(sec * 4.6) * 0.10, playerPos.z);
    arrowGroup.rotation.y = targetYaw;
    arrowTilt.rotation.x = 0.22;

    if (dist <= 10.5) {
      if (stage === 'pickup') {
        stage = 'dropoff';
        elapsed = 0;
        placeMissionBeacon();
        onPickup?.({
          title: c.title,
          pickupName: c.pickupName,
          dropName: c.dropName,
          parSec: c.parSec,
        });
      } else {
        // Livraison terminée ! Calcul prime rapidité + série
        const timeLeft = Math.max(0, c.parSec - elapsed);
        const speedBonus = Math.round(timeLeft * 3.5);
        streak += 1;
        const streakBonus = (streak - 1) * 35;
        const totalReward = c.reward + speedBonus + streakBonus;
        completedCount += 1;
        addCash(totalReward, c.title);

        const finishedContract = c;
        const deliveryTime = elapsed;
        contractIdx = (contractIdx + 1) % contracts.length;
        stage = 'pickup';
        elapsed = 0;
        placeMissionBeacon();

        onDeliveryComplete?.({
          title: finishedContract.title,
          dropName: finishedContract.dropName,
          time: deliveryTime,
          speedBonus,
          streakBonus,
          totalReward,
          streak,
          cash,
          nextPickup: contracts[contractIdx].pickupName,
          nextTitle: contracts[contractIdx].title,
        });
      }
    }

    const curC = contracts[contractIdx];
    const curX = stage === 'pickup' ? curC.pickupX : curC.dropX;
    const curZ = stage === 'pickup' ? curC.pickupZ : curC.dropZ;
    stateOut.stage = stage;
    stateOut.title = curC.title;
    stateOut.targetName = stage === 'pickup' ? curC.pickupName : curC.dropName;
    stateOut.targetX = curX;
    stateOut.targetZ = curZ;
    stateOut.targetYaw = Math.atan2(curX - playerPos.x, curZ - playerPos.z);
    stateOut.dist = Math.hypot(curX - playerPos.x, curZ - playerPos.z);
    stateOut.elapsed = elapsed;
    stateOut.parSec = curC.parSec;
    stateOut.reward = curC.reward;
    stateOut.streak = streak;
    stateOut.cash = cash;
    stateOut.completedCount = completedCount;
    return stateOut;
  }

  function dispose() {
    scene.remove(beaconGroup);
    scene.remove(arrowGroup);
    scene.remove(treasureGroup);
    for (const r of disposables) r?.dispose?.();
  }

  return {
    start,
    stop,
    toggle,
    isActive: () => active,
    addCash,
    getCash: () => cash,
    getTreasures: () => treasures,
    getProgress: () => ({
      cash,
      completedCount,
      treasuresFound: collectedSet.size,
      totalTreasures: TREASURE_SPOTS.length,
    }),
    update,
    dispose,
  };
}
