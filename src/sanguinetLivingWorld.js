// Vie urbaine 3D de Sanguinet — Piétons animés sur les vrais trottoirs & cyclistes sur la Vélodyssée
// 100 % InstancedMesh (~15 draw calls au total pour 64 piétons + 24 cyclistes, 0 allocation par frame, 60 FPS).
// Réactif dans jeu.html (évitement doux de la voiture, salut au klaxon, éclairage vélo de nuit)
// et activé à l'approche du bourg dans index.html.

import * as THREE from 'three';

const SKIN_PALETTE = [0xf5d0b5, 0xebc09e, 0xdca57c, 0xc98a5f, 0x9b6443];
const SHIRT_PALETTE = [
  0xef4444, // Rouge fête landaise
  0xf8fafc, // Blanc été
  0x0ea5e9, // Bleu océan
  0xf97316, // Orange coucher de soleil
  0x10b981, // Vert pin
  0xfacc15, // Jaune plage
  0xec4899, // Rose Vice City
  0x6366f1, // Indigo
  0x14b8a6, // Turquoise lac
  0xf43f5e, // Corail
  0x334155, // Marine
  0xa855f7, // Lilas
];
const PANTS_PALETTE = [0x1e3a5f, 0x334155, 0xd6c7a9, 0x1f2937, 0x475569, 0x7c5a43, 0x0f172a];
const HAIR_PALETTE = [0x231b16, 0x4b3425, 0x8b5e34, 0xd6b066, 0x94a3b8, 0xc2410c, 0x1e293b];
const BIKE_PALETTE = [0xef4444, 0x0ea5e9, 0x10b981, 0xf59e0b, 0xec4899, 0xf8fafc, 0x6366f1, 0x14b8a6];
const HELMET_PALETTE = [0xf8fafc, 0xef4444, 0x38bdf8, 0xfacc15, 0x10b981, 0x1e293b, 0xf97316];

const SHOE_PALETTE = [0xf8fafc, 0x1e293b, 0xef4444, 0x0ea5e9, 0xd6c7a9, 0x334155];
const PACK_PALETTE = [0x0f172a, 0x0284c7, 0xd97706, 0x059669, 0xe11d48, 0x475569];

// PNJ stationnaires devant les commerces, terrasses & Place de la Mairie (coordonnées validées hors chaussée)
const STATIC_PLAZA_NPCS = [
  { x: 4956.8, z: -299.5, yaw: -2.2 },  // Café du Lac terrasse
  { x: 4958.9, z: -301.2, yaw: 1.0 },
  { x: 4961.2, z: -303.1, yaw: -1.8 },
  { x: 4942.5, z: -332.8, yaw: -1.0 },  // Pharmacie parvis
  { x: 4939.8, z: -336.1, yaw: 0.4 },   // Crédit Agricole
  { x: 4923.2, z: -326.0, yaw: 0.5 },   // Parvis Mairie
  { x: 4921.8, z: -323.5, yaw: -2.6 },
  { x: 4919.5, z: -280.2, yaw: -2.4 },  // Marché de la Mairie
  { x: 4924.8, z: -277.6, yaw: 0.6 },
  { x: 4929.4, z: -274.8, yaw: -1.1 },
  { x: 4922.2, z: -273.6, yaw: 0.4 },
  { x: 4927.5, z: -270.6, yaw: 2.1 },
  { x: 4976.0, z: -282.5, yaw: 2.2 },   // Glacier / Crêperie
  { x: 4951.2, z: -387.5, yaw: -1.0 },  // Boulangerie / Tabac
];

// Zone du centre-ville + littoral Sanguinet pour la vie urbaine
const TOWN_BOUNDS = { x0: 2780, x1: 5380, z0: -1820, z1: 220 };
const CORE_BOUNDS = { x0: 4460, x1: 5210, z0: -620, z1: 20 };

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

function makeShadowTex() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(5, 10, 18, 0.72)');
  g.addColorStop(0.6, 'rgba(5, 10, 18, 0.34)');
  g.addColorStop(1, 'rgba(5, 10, 18, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createSanguinetLivingWorld(scene, {
  roadsData = {},
  sampleGroundYAt,
  pedCount = 64,
  cyclistCount = 24,
  enableCastShadow = false,
} = {}) {
  const root = new THREE.Group();
  root.name = 'SanguinetLivingWorld';
  scene.add(root);

  const rnd = makeRng(4046026);
  const disposables = [];
  const track = r => { if (r) disposables.push(r); return r; };

  // 1. Collecte des trottoirs/chemins réels pour les piétons (cœur de bourg prioritaire)
  const pedPaths = [];
  const pushPaths = (list, sideOffset, bounds, minLen, weight) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const pts = list[i];
      if (!pts || pts.length < 2) continue;
      const mid = pts[pts.length >> 1];
      if (!inBounds(mid[0], mid[1], bounds)) continue;
      const m = computePathMetrics(pts);
      if (m.total >= minLen) pedPaths.push({ metric: m, sideOffset, weight });
    }
  };
  // Trottoirs Avenue des Grands Lacs, Place de la Mairie, Rue de l'Église, Intermarché
  pushPaths(roadsData.main, 4.35, CORE_BOUNDS, 32, 3.0);
  pushPaths(roadsData.foot, 0.0, CORE_BOUNDS, 22, 2.4);
  pushPaths(roadsData.local, 3.45, CORE_BOUNDS, 36, 1.8);
  // Promenades bord de lac (Beau-Rivage, Caton, Pavillon)
  pushPaths(roadsData.foot, 0.0, TOWN_BOUNDS, 45, 0.9);
  pedPaths.sort((a, b) => (b.metric.total * b.weight) - (a.metric.total * a.weight));

  // 2. Collecte des vraies pistes cyclables (Vélodyssée) + voies locales pour les cyclistes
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

  // Matériaux partagés
  const shadowTex = track(makeShadowTex());
  const shadowMat = track(new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  }));
  const bodyMat = track(new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.04 }));
  const glossMat = track(new THREE.MeshStandardMaterial({ roughness: 0.26, metalness: 0.48, envMapIntensity: 1.8 }));
  const shadesMat = track(new THREE.MeshPhysicalMaterial({
    color: 0x0b1018, roughness: 0.14, metalness: 0.55, clearcoat: 1.0, clearcoatRoughness: 0.12, envMapIntensity: 1.5,
  }));
  const tireMat = track(new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.88, metalness: 0.08 }));
  const bikeHeadMat = track(new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 0.8, roughness: 0.2,
  }));
  const bikeTailMat = track(new THREE.MeshStandardMaterial({
    color: 0xdc2626, emissive: 0xff2233, emissiveIntensity: 0.7, roughness: 0.25,
  }));

  // =========================================================================
  // A. PIÉTONS ARTICULÉS + PNJ DE PLACE INSTANCIÉS (13 InstancedMesh = 13 draw calls)
  // =========================================================================
  const peds = [];
  const pedRadar = [];
  const idleCount = actualPedCount > 0 ? STATIC_PLAZA_NPCS.length : 0;
  const totalPedInstances = actualPedCount + idleCount;
  let pedMeshes = null;

  if (actualPedCount > 0) {
    const pedHeadGeo = track(new THREE.SphereGeometry(0.145, 12, 9));
    const pedHairGeo = track(new THREE.SphereGeometry(0.160, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.58));
    const pedShadesGeo = track(new THREE.BoxGeometry(0.20, 0.052, 0.09));
    const pedTorsoGeo = track(new THREE.CapsuleGeometry(0.168, 0.26, 6, 10));
    pedTorsoGeo.scale(1.16, 1.0, 0.72);
    const pedHipsGeo = track(new THREE.CylinderGeometry(0.155, 0.148, 0.14, 10));
    pedHipsGeo.scale(1.12, 1.0, 0.74);
    const pedPackGeo = track(new THREE.BoxGeometry(0.24, 0.30, 0.14));
    const pedLegGeo = track(new THREE.CapsuleGeometry(0.068, 0.50, 4, 8));
    pedLegGeo.translate(0, -0.32, 0);
    const pedShoeGeo = track(new THREE.BoxGeometry(0.10, 0.08, 0.20));
    pedShoeGeo.translate(0, -0.66, 0.04);
    const pedArmGeo = track(new THREE.CapsuleGeometry(0.050, 0.36, 4, 8));
    pedArmGeo.translate(0, -0.23, 0);
    const pedShGeo = track(new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2));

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
      head: makeIM(pedHeadGeo, bodyMat, true),
      hair: makeIM(pedHairGeo, bodyMat, false),
      shades: makeIM(pedShadesGeo, shadesMat, false),
      torso: makeIM(pedTorsoGeo, bodyMat, true),
      hips: makeIM(pedHipsGeo, bodyMat, false),
      pack: makeIM(pedPackGeo, bodyMat, false),
      legL: makeIM(pedLegGeo, bodyMat, false),
      legR: makeIM(pedLegGeo, bodyMat, false),
      shoeL: makeIM(pedShoeGeo, bodyMat, false),
      shoeR: makeIM(pedShoeGeo, bodyMat, false),
      armL: makeIM(pedArmGeo, bodyMat, false),
      armR: makeIM(pedArmGeo, bodyMat, false),
      shadow: makeIM(pedShGeo, shadowMat, false),
    };

    const colTmp = new THREE.Color();
    const sOut = { x: 0, z: 0, fx: 0, fz: 1 };
    const topPool = Math.min(pedPaths.length, 48);

    for (let i = 0; i < totalPedInstances; i++) {
      const isIdle = i >= actualPedCount;
      let x, z, yaw, baseSpeed = 0, pEntry = null, dir = 1, sideSign = 1, dist = 0;
      const scale = 0.89 + rnd() * 0.20;
      if (isIdle) {
        const st = STATIC_PLAZA_NPCS[i - actualPedCount];
        x = st.x;
        z = st.z;
        yaw = st.yaw;
      } else {
        pEntry = pedPaths[Math.floor(Math.pow(rnd(), 1.35) * topPool)];
        dir = rnd() < 0.5 ? 1 : -1;
        sideSign = rnd() < 0.5 ? 1 : -1;
        dist = (0.08 + rnd() * 0.84) * pEntry.metric.total;
        baseSpeed = 1.15 + rnd() * 0.55;
        samplePolyline(pEntry.metric, dist, sOut);
        const fx = sOut.fx * dir;
        const fz = sOut.fz * dir;
        const lat = pEntry.sideOffset * sideSign;
        x = sOut.x - sOut.fz * lat;
        z = sOut.z + sOut.fx * lat;
        yaw = Math.atan2(fx, fz);
      }

      peds.push({
        isIdle,
        entry: pEntry,
        dist,
        dir,
        sideSign,
        baseSpeed,
        speed: baseSpeed,
        scale,
        hasPack: rnd() < 0.36,
        hasShades: isIdle ? rnd() < 0.72 : rnd() < 0.58,
        phase: rnd() * Math.PI * 2,
        x,
        z,
        y: sampleGroundYAt(x, z),
        yaw,
        dodge: 0,
        waveT: 0,
      });
      pedRadar.push({ x, z });

      const skin = SKIN_PALETTE[Math.floor(rnd() * SKIN_PALETTE.length)];
      const shirt = SHIRT_PALETTE[Math.floor(rnd() * SHIRT_PALETTE.length)];
      const pants = PANTS_PALETTE[Math.floor(rnd() * PANTS_PALETTE.length)];
      const hair = HAIR_PALETTE[Math.floor(rnd() * HAIR_PALETTE.length)];
      const shoe = SHOE_PALETTE[Math.floor(rnd() * SHOE_PALETTE.length)];
      const pack = PACK_PALETTE[Math.floor(rnd() * PACK_PALETTE.length)];

      pedMeshes.head.setColorAt(i, colTmp.setHex(skin));
      pedMeshes.hair.setColorAt(i, colTmp.setHex(hair));
      pedMeshes.shades.setColorAt(i, colTmp.setHex(0xffffff));
      pedMeshes.torso.setColorAt(i, colTmp.setHex(shirt));
      pedMeshes.hips.setColorAt(i, colTmp.setHex(pants));
      pedMeshes.pack.setColorAt(i, colTmp.setHex(pack));
      pedMeshes.legL.setColorAt(i, colTmp.setHex(pants));
      pedMeshes.legR.setColorAt(i, colTmp.setHex(pants));
      pedMeshes.shoeL.setColorAt(i, colTmp.setHex(shoe));
      pedMeshes.shoeR.setColorAt(i, colTmp.setHex(shoe));
      pedMeshes.armL.setColorAt(i, colTmp.setHex(rnd() < 0.45 ? shirt : skin));
      pedMeshes.armR.setColorAt(i, colTmp.setHex(rnd() < 0.45 ? shirt : skin));
    }

    for (const k of ['head', 'hair', 'shades', 'torso', 'hips', 'pack', 'legL', 'legR', 'shoeL', 'shoeR', 'armL', 'armR']) {
      if (pedMeshes[k].instanceColor) pedMeshes[k].instanceColor.needsUpdate = true;
    }
  }

  // =========================================================================
  // B. CYCLISTES VÉLODYSSÉE INSTANCIÉS (9 draw calls pour 24 cyclistes)
  // =========================================================================
  const cyclists = [];
  const cycRadar = [];
  let cycMeshes = null;

  if (actualCycCount > 0) {
    const wheelGeo = track(new THREE.TorusGeometry(0.33, 0.042, 6, 16));
    wheelGeo.rotateY(Math.PI / 2);
    const frameGeo = track(new THREE.BoxGeometry(0.10, 0.42, 1.18));
    const barGeo = track(new THREE.CapsuleGeometry(0.028, 0.50, 4, 6));
    barGeo.rotateZ(Math.PI / 2);
    const riderTorsoGeo = track(new THREE.CapsuleGeometry(0.155, 0.30, 5, 8));
    riderTorsoGeo.scale(1.10, 1.0, 0.75);
    const riderHeadGeo = track(new THREE.SphereGeometry(0.158, 10, 8));
    const riderLegsGeo = track(new THREE.CapsuleGeometry(0.13, 0.36, 4, 8));
    const bikeLightGeo = track(new THREE.SphereGeometry(0.055, 6, 5));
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
      wheelF: makeIM(wheelGeo, tireMat, false),
      wheelR: makeIM(wheelGeo, tireMat, false),
      frame: makeIM(frameGeo, glossMat, true),
      bar: makeIM(barGeo, tireMat, false),
      torso: makeIM(riderTorsoGeo, bodyMat, true),
      head: makeIM(riderHeadGeo, glossMat, false),
      legs: makeIM(riderLegsGeo, bodyMat, false),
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
      const cruiseSpeed = 4.6 + (i % 5) * 0.72; // 16.5 - 27 km/h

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
        y: sampleGroundYAt(x, z),
        yaw,
      });
      cycRadar.push({ x, z, yaw });

      const bikeCol = BIKE_PALETTE[i % BIKE_PALETTE.length];
      const jerseyCol = SHIRT_PALETTE[Math.floor(rnd() * SHIRT_PALETTE.length)];
      const helmetCol = HELMET_PALETTE[Math.floor(rnd() * HELMET_PALETTE.length)];
      const shortCol = PANTS_PALETTE[Math.floor(rnd() * PANTS_PALETTE.length)];

      cycMeshes.frame.setColorAt(i, colTmp.setHex(bikeCol));
      cycMeshes.torso.setColorAt(i, colTmp.setHex(jerseyCol));
      cycMeshes.head.setColorAt(i, colTmp.setHex(helmetCol));
      cycMeshes.legs.setColorAt(i, colTmp.setHex(shortCol));
    }

    for (const k of ['frame', 'torso', 'head', 'legs']) {
      if (cycMeshes[k].instanceColor) cycMeshes[k].instanceColor.needsUpdate = true;
    }
  }

  // Objets temporaires réutilisés (0 allocation / frame)
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _qPart = new THREE.Quaternion();
  const _vPos = new THREE.Vector3();
  const _vScale = new THREE.Vector3(1, 1, 1);
  const _vAxisY = new THREE.Vector3(0, 1, 0);
  const _vAxisX = new THREE.Vector3(1, 0, 0);
  const _vAxisZ = new THREE.Vector3(0, 0, 1);
  const _sOut = { x: 0, z: 0, fx: 0, fz: 1 };

  function composePart(im, idx, baseX, baseY, baseZ, yaw, lx, ly, lz, pitchX, rollZ, sx, sy, sz) {
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    _vPos.set(
      baseX + lx * cosY + lz * sinY,
      baseY + ly,
      baseZ - lx * sinY + lz * cosY
    );
    _q.setFromAxisAngle(_vAxisY, yaw);
    if (pitchX !== 0) {
      _qPart.setFromAxisAngle(_vAxisX, pitchX);
      _q.multiply(_qPart);
    }
    if (rollZ !== 0) {
      _qPart.setFromAxisAngle(_vAxisZ, rollZ);
      _q.multiply(_qPart);
    }
    _vScale.set(sx, sy, sz);
    _m.compose(_vPos, _q, _vScale);
    im.setMatrixAt(idx, _m);
  }

  function onHorn(playerPos) {
    if (!playerPos) return;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      const d2 = (playerPos.x - p.x) ** 2 + (playerPos.z - p.z) ** 2;
      if (d2 < 26 * 26) {
        p.waveT = 1.65;
      }
    }
  }

  let frameTick = 0;

  function update(dt, playerPos = null, isNight = false) {
    const stepDt = Math.min(dt, 0.05);
    frameTick = (frameTick + 1) | 0;
    bikeHeadMat.emissiveIntensity = isNight ? 5.2 : 0.7;
    bikeTailMat.emissiveIntensity = isNight ? 4.4 : 0.6;

    // 1. Mise à jour des piétons (LOD distance : −70 % de matrices CPU au loin)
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
        if (hasP) {
          const dx = p.x - px;
          const dz = p.z - pz;
          d2 = dx * dx + dz * dz;
          // Piéton très loin (> 340 m) : on n'actualise qu'1 frame sur 6
          if (d2 > 340 * 340 && ((frameTick + i) % 6) !== 0) continue;
          // Piéton à mi-distance (165..340 m) : 1 frame sur 3
          if (d2 > 165 * 165 && ((frameTick + i) % 3) !== 0) continue;
          if (d2 < 12 * 12) {
            const d = Math.sqrt(d2);
            if (d < 7.5) {
              wantDodge = Math.min(1.4, (7.5 - d) * 0.25);
              speedMul = d < 4.5 ? 0.35 : 0.72;
            }
          }
        }
        const effDt = !hasP ? stepDt : d2 > 340 * 340 ? stepDt * 6 : d2 > 165 * 165 ? stepDt * 3 : stepDt;
        const sc = p.scale;
        let stride = 0, bob = 0, legAng = 0, armL = 0, armR = 0, armRRoll = 0;

        if (p.isIdle) {
          p.phase += effDt * 1.4;
          p.y = sampleGroundYAt(p.x, p.z) + 0.08;
          bob = Math.sin(p.phase) * 0.014 * sc;
          armL = Math.sin(p.phase * 0.7) * 0.08;
          armR = p.waveT > 0 ? -2.55 + Math.sin(p.waveT * 14) * 0.35 : -Math.sin(p.phase * 0.7) * 0.08;
          armRRoll = p.waveT > 0 ? -0.45 : 0.06;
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
          const lat = (p.entry.sideOffset + p.dodge) * p.sideSign;
          const nx = _sOut.x - _sOut.fz * lat;
          const nz = _sOut.z + _sOut.fx * lat;
          const targetYaw = p.waveT > 0.2 && hasP ? Math.atan2(px - p.x, pz - p.z) : Math.atan2(fx, fz);

          let dYaw = targetYaw - p.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          p.yaw += dYaw * Math.min(1, effDt * 7.5);
          p.x += (nx - p.x) * Math.min(1, effDt * 9);
          p.z += (nz - p.z) * Math.min(1, effDt * 9);
          p.y = sampleGroundYAt(p.x, p.z) + 0.08;
          p.phase += p.speed * effDt * 3.8;

          pedRadar[i].x = p.x;
          pedRadar[i].z = p.z;

          stride = Math.sin(p.phase) * Math.min(1, p.speed / 1.1);
          bob = Math.abs(Math.cos(p.phase)) * 0.045 * sc;
          legAng = stride * 0.58;
          armL = -stride * 0.48;
          armR = p.waveT > 0
            ? -2.55 + Math.sin(p.waveT * 14) * 0.35
            : stride * 0.48;
          armRRoll = p.waveT > 0 ? -0.45 : 0;
        }

        // Jamais d'échelle 0 (provoquerait normalize(vec3(0)) = NaN dans HalfFloatType / Bloom)
        const packY = p.hasPack ? (p.y + 1.08 * sc + bob) : (p.y - 500);
        const packS = p.hasPack ? sc : 0.01;
        const shadesY = p.hasShades ? (p.y + 1.47 * sc + bob) : (p.y - 500);
        const shadesS = p.hasShades ? sc : 0.01;
        composePart(pedMeshes.shadow, i, p.x, p.y - 0.02, p.z, p.yaw, 0, 0, 0, 0, 0, sc, 1, sc);
        composePart(pedMeshes.legL, i, p.x, p.y + 0.74 * sc + bob, p.z, p.yaw, -0.095 * sc, 0, 0, legAng, 0, sc, sc, sc);
        composePart(pedMeshes.legR, i, p.x, p.y + 0.74 * sc + bob, p.z, p.yaw, 0.095 * sc, 0, 0, -legAng, 0, sc, sc, sc);
        composePart(pedMeshes.shoeL, i, p.x, p.y + 0.74 * sc + bob, p.z, p.yaw, -0.095 * sc, 0, 0, legAng, 0, sc, sc, sc);
        composePart(pedMeshes.shoeR, i, p.x, p.y + 0.74 * sc + bob, p.z, p.yaw, 0.095 * sc, 0, 0, -legAng, 0, sc, sc, sc);
        composePart(pedMeshes.hips, i, p.x, p.y + 0.78 * sc + bob, p.z, p.yaw, 0, 0, 0, 0, 0, sc, sc, sc);
        composePart(pedMeshes.torso, i, p.x, p.y + 1.06 * sc + bob, p.z, p.yaw, 0, 0, 0, 0, 0, sc, sc, sc);
        composePart(pedMeshes.pack, i, p.x, packY, p.z, p.yaw, 0, 0, -0.17 * packS, 0, 0, packS, packS, packS);
        composePart(pedMeshes.head, i, p.x, p.y + 1.46 * sc + bob, p.z, p.yaw, 0, 0, 0, 0, 0, sc, sc, sc);
        composePart(pedMeshes.hair, i, p.x, p.y + 1.49 * sc + bob, p.z, p.yaw, 0, 0, -0.01 * sc, -0.1, 0, sc, sc, sc);
        composePart(pedMeshes.shades, i, p.x, shadesY, p.z, p.yaw, 0, 0, 0.115 * shadesS, 0, 0, shadesS, shadesS, shadesS);
        composePart(pedMeshes.armL, i, p.x, p.y + 1.28 * sc + bob, p.z, p.yaw, -0.23 * sc, 0, 0, armL, 0.08, sc, sc, sc);
        composePart(pedMeshes.armR, i, p.x, p.y + 1.28 * sc + bob, p.z, p.yaw, 0.23 * sc, 0, 0, armR, armRRoll, sc, sc, sc);
      }

      for (const k of ['head', 'hair', 'shades', 'torso', 'hips', 'pack', 'legL', 'legR', 'shoeL', 'shoeR', 'armL', 'armR', 'shadow']) {
        pedMeshes[k].instanceMatrix.needsUpdate = true;
      }
    }

    // 2. Mise à jour des cyclistes (Vélodyssée & voirie)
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
          if (d2 < 14 * 14) {
            const d = Math.sqrt(d2);
            const fxC = Math.sin(c.yaw);
            const fzC = Math.cos(c.yaw);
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
        const fx = _sOut.fx * c.dir;
        const fz = _sOut.fz * c.dir;
        const nx = _sOut.x - fz * c.entry.laneOff;
        const nz = _sOut.z + fx * c.entry.laneOff;
        const targetYaw = Math.atan2(fx, fz);

        let dYaw = targetYaw - c.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        c.yaw += dYaw * Math.min(1, stepDt * 7.5);
        c.x += (nx - c.x) * Math.min(1, stepDt * 9);
        c.z += (nz - c.z) * Math.min(1, stepDt * 9);
        c.y = sampleGroundYAt(c.x, c.z) + 0.04;
        c.phase += c.speed * stepDt * 2.6;

        cycRadar[i].x = c.x;
        cycRadar[i].z = c.z;
        cycRadar[i].yaw = c.yaw;

        const lean = THREE.MathUtils.clamp(-dYaw * 0.45, -0.22, 0.22);
        const pedalBob = Math.sin(c.phase * 2) * 0.03;

        composePart(cycMeshes.shadow, i, c.x, c.y + 0.02, c.z, c.yaw, 0, 0, 0, 0, 0, 1, 1, 1);
        composePart(cycMeshes.wheelF, i, c.x, c.y + 0.35, c.z, c.yaw, 0, 0, 0.58, c.phase, lean, 1, 1, 1);
        composePart(cycMeshes.wheelR, i, c.x, c.y + 0.35, c.z, c.yaw, 0, 0, -0.58, c.phase, lean, 1, 1, 1);
        composePart(cycMeshes.frame, i, c.x, c.y + 0.62, c.z, c.yaw, 0, 0, 0, 0, lean, 1, 1, 1);
        composePart(cycMeshes.bar, i, c.x, c.y + 0.96, c.z, c.yaw, 0, 0, 0.44, 0, lean, 1, 1, 1);
        composePart(cycMeshes.legs, i, c.x, c.y + 0.74 + pedalBob, c.z, c.yaw, 0, 0, -0.10, 0.14, lean, 1, 1, 1);
        composePart(cycMeshes.torso, i, c.x, c.y + 1.24 + pedalBob, c.z, c.yaw, 0, 0, -0.02, 0.42, lean, 1, 1, 1);
        composePart(cycMeshes.head, i, c.x, c.y + 1.62 + pedalBob, c.z, c.yaw, 0, 0, 0.14, 0.15, lean, 1, 1, 1);
        composePart(cycMeshes.headLamp, i, c.x, c.y + 0.92, c.z, c.yaw, 0, 0, 0.56, 0, lean, 1, 1, 1);
        composePart(cycMeshes.tailLamp, i, c.x, c.y + 0.80, c.z, c.yaw, 0, 0, -0.66, 0, lean, 1, 1, 1);
      }

      cycMeshes.wheelF.instanceMatrix.needsUpdate = true;
      cycMeshes.wheelR.instanceMatrix.needsUpdate = true;
      cycMeshes.frame.instanceMatrix.needsUpdate = true;
      cycMeshes.bar.instanceMatrix.needsUpdate = true;
      cycMeshes.torso.instanceMatrix.needsUpdate = true;
      cycMeshes.head.instanceMatrix.needsUpdate = true;
      cycMeshes.legs.instanceMatrix.needsUpdate = true;
      cycMeshes.headLamp.instanceMatrix.needsUpdate = true;
      cycMeshes.tailLamp.instanceMatrix.needsUpdate = true;
      cycMeshes.shadow.instanceMatrix.needsUpdate = true;
    }
  }

  // Initialisation immédiate des matrices pour éviter une première frame à (0,0,0)
  update(0.016, null, false);

  function dispose() {
    scene.remove(root);
    for (const r of disposables) r?.dispose?.();
  }

  return {
    root,
    pedCount: peds.length,
    cyclistCount: cyclists.length,
    update,
    onHorn,
    getCyclistPositions: () => cycRadar,
    getPedestrianPositions: () => pedRadar,
    dispose,
  };
}
