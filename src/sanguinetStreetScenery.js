// Décor urbain & résidentiel "Vrai Jeu" sur toutes les rues habitées de Sanguinet (InstancedMesh + géométries fusionnées, 60 FPS) :
// 1. Marquages routiers blancs (pointillés centraux + lignes de rive) sur les routes résidentielles & principales
// 2. Haies taillées (laurier/thuya PBR) & clôtures bois landaises / murets clairs le long des trottoirs résidentiels
// 3. Allées d'accès gravillonnées devant les maisons + boîtes aux lettres normalisées
// 4. Lampadaires routiers modernes avec vasque lumineuse chaude (s'allument au crépuscule Vice City & la nuit)
// 5. Voitures stationnées réalistes le long des rues résidentielles

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyPoliigonPbr } from './pbrTextures.js';

const BOUNDS = { x0: 2720, x1: 5400, z0: -1840, z1: 300 };

function distPtToSegSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const rx = px - (ax + dx * t);
  const rz = pz - (az + dz * t);
  return rx * rx + rz * rz;
}

function makeHedgeTexture() {
  const N = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#2d4c24';
  ctx.fillRect(0, 0, N, N);
  let s = 8191;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const cols = ['#1e3818', '#2a4a21', '#3b642c', '#4f7a35', '#689140'];
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = cols[(rnd() * cols.length) | 0];
    ctx.beginPath();
    ctx.ellipse(rnd() * N, rnd() * N, 3 + rnd() * 5, 2 + rnd() * 4, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeFenceTexture() {
  const N = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  // Muret bas crépi clair en bas + lisses bois pin des Landes en haut
  ctx.fillStyle = '#dfd6c7';
  ctx.fillRect(0, N * 0.52, N, N * 0.48);
  ctx.fillStyle = '#c8bfb0';
  ctx.fillRect(0, N * 0.50, N, 6);
  // Planches bois chaudes en partie haute
  ctx.fillStyle = '#7c5338';
  ctx.fillRect(0, 0, N, N * 0.50);
  let s = 4421;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let x = 0; x < N; x += 16) {
    const shade = Math.round((rnd() - 0.5) * 24);
    ctx.fillStyle = `rgb(${126 + shade},${85 + Math.round(shade * 0.7)},${56 + Math.round(shade * 0.5)})`;
    ctx.fillRect(x + 1, 2, 13, N * 0.48);
    ctx.fillStyle = 'rgba(30,16,8,0.45)';
    ctx.fillRect(x, 0, 1.5, N * 0.50);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createSanguinetStreetScenery(scene, {
  roadsData = {},
  buildingsData = [],
  sampleGroundYAt,
  isMobile = false,
  maxAniso = 4,
} = {}) {
  const root = new THREE.Group();
  root.name = 'SanguinetStreetScenery';
  scene.add(root);

  const disposables = [];
  const track = r => { if (r) disposables.push(r); return r; };

  // 1. Index spatial O(1) des routes et des maisons
  const CELL = 24;
  const roadGrid = new Map();
  const addSeg = (ax, az, bx, bz, halfW, lineId) => {
    const seg = { ax, az, bx, bz, halfW, lineId };
    const x0 = Math.floor((Math.min(ax, bx) - 6) / CELL);
    const x1 = Math.floor((Math.max(ax, bx) + 6) / CELL);
    const z0 = Math.floor((Math.min(az, bz) - 6) / CELL);
    const z1 = Math.floor((Math.max(az, bz) + 6) / CELL);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const k = (gx << 16) ^ (gz & 0xffff);
        let b = roadGrid.get(k);
        if (!b) { b = []; roadGrid.set(k, b); }
        b.push(seg);
      }
    }
  };
  const indexLines = (list, hw, pfx) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const pts = list[i];
      if (!pts || pts.length < 2) continue;
      for (let j = 0; j < pts.length - 1; j++) {
        addSeg(pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1], hw, `${pfx}_${i}`);
      }
    }
  };
  indexLines(roadsData.main, 4.8, 'm');
  indexLines(roadsData.local, 3.7, 'l');
  indexLines(roadsData.service, 2.8, 's');

  const hitsCrossRoad = (px, pz, myId, extra = 1.2) => {
    const b = roadGrid.get((Math.floor(px / CELL) << 16) ^ (Math.floor(pz / CELL) & 0xffff));
    if (!b) return false;
    for (let i = 0; i < b.length; i++) {
      const s = b[i];
      if (s.lineId === myId) continue;
      const r = s.halfW + extra;
      if (distPtToSegSq(px, pz, s.ax, s.az, s.bx, s.bz) < r * r) return true;
    }
    return false;
  };

  // Maisons indexées pour placer haies, clôtures, boîtes aux lettres et allées uniquement là où il y a des maisons !
  const BCELL = 36;
  const bldgNear = new Map();
  for (let i = 0; i < buildingsData.length; i++) {
    const cx = buildingsData[i][0] * 0.1;
    const cz = buildingsData[i][1] * 0.1;
    if (cx < BOUNDS.x0 || cx > BOUNDS.x1 || cz < BOUNDS.z0 || cz > BOUNDS.z1) continue;
    // Évite de surcharger l'hyper-centre Place de la Mairie déjà modélisé sur-mesure
    if (cx > 4885 && cx < 5045 && cz > -365 && cz < -275) continue;
    const gx = Math.floor(cx / BCELL), gz = Math.floor(cz / BCELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const k = ((gx + dx) << 16) ^ ((gz + dz) & 0xffff);
        let arr = bldgNear.get(k);
        if (!arr) { arr = []; bldgNear.set(k, arr); }
        arr.push([cx, cz]);
      }
    }
  }

  const nearestHouseDist = (px, pz) => {
    const arr = bldgNear.get((Math.floor(px / BCELL) << 16) ^ (Math.floor(pz / BCELL) & 0xffff));
    if (!arr) return Infinity;
    let best = Infinity;
    for (let i = 0; i < arr.length; i++) {
      const dx = arr[i][0] - px, dz = arr[i][1] - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
  };

  // ---------- A. Marquages routiers blancs (pointillés centraux sur les routes locales & principales) ----------
  const dashPos = [];
  const collectDashes = (lines, isMain) => {
    if (!Array.isArray(lines)) return;
    const dashLen = isMain ? 3.0 : 2.2;
    const gapLen = isMain ? 5.5 : 4.8;
    const period = dashLen + gapLen;
    const hw = isMain ? 0.075 : 0.06;
    for (let li = 0; li < lines.length; li++) {
      const pts = lines[li];
      if (!pts || pts.length < 2) continue;
      const lineId = `${isMain ? 'm' : 'l'}_${li}`;
      let acc = 0;
      for (let k = 0; k < pts.length - 1; k++) {
        const ax = pts[k][0], az = pts[k][1];
        const bx = pts[k + 1][0], bz = pts[k + 1][1];
        if (ax < BOUNDS.x0 || ax > BOUNDS.x1 || az < BOUNDS.z0 || az > BOUNDS.z1) continue;
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        const ux = (bx - ax) / len, uz = (bz - az) / len;
        const nx = -uz, nz = ux;
        let t = (period - (acc % period)) % period;
        while (t + dashLen <= len) {
          const mx = ax + ux * (t + dashLen * 0.5);
          const mz = az + uz * (t + dashLen * 0.5);
          if (!hitsCrossRoad(mx, mz, lineId, 0.8)) {
            const x0 = ax + ux * t, z0 = az + uz * t;
            const x1 = ax + ux * (t + dashLen), z1 = az + uz * (t + dashLen);
            const y0 = sampleGroundYAt(x0, z0) + 0.145;
            const y1 = sampleGroundYAt(x1, z1) + 0.145;
            dashPos.push(
              x0 - nx * hw, y0, z0 - nz * hw,
              x0 + nx * hw, y0, z0 + nz * hw,
              x1 + nx * hw, y1, z1 + nz * hw,
              x0 - nx * hw, y0, z0 - nz * hw,
              x1 + nx * hw, y1, z1 + nz * hw,
              x1 - nx * hw, y1, z1 - nz * hw,
            );
          }
          t += period;
        }
        acc += len;
      }
    }
  };
  collectDashes(roadsData.local, false);

  if (dashPos.length) {
    const dGeo = track(new THREE.BufferGeometry());
    dGeo.setAttribute('position', new THREE.Float32BufferAttribute(dashPos, 3));
    dGeo.computeVertexNormals();
    dGeo.computeBoundingSphere();
    const dMat = track(new THREE.MeshStandardMaterial({
      color: '#ecebe6',
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }));
    const dMesh = new THREE.Mesh(dGeo, dMat);
    dMesh.receiveShadow = true;
    dMesh.matrixAutoUpdate = false;
    dMesh.updateMatrix();
    root.add(dMesh);
  }

  // ---------- B. Collecte le long des trottoirs résidentiels : Haies, Clôtures bois, Lampadaires, Boîtes aux lettres, Allées & Voitures garées ----------
  const hedges = [];
  const fences = [];
  const driveways = [];
  const mailboxes = [];
  const lamps = [];
  const parkedCars = [];

  let seed = 90460;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  const scanStreetProps = (lines, isMain) => {
    if (!Array.isArray(lines)) return;
    const fenceOff = isMain ? 5.65 : 4.35; // juste derrière le trottoir !
    const lampOff = isMain ? 5.15 : 3.95;
    const parkOff = isMain ? 2.65 : 2.05;
    const segStep = 5.2;

    for (let li = 0; li < lines.length; li++) {
      const pts = lines[li];
      if (!pts || pts.length < 2) continue;
      const lineId = `${isMain ? 'm' : 'l'}_${li}`;
      let distAlong = 0;
      let nextLamp = 8 + rnd() * 14;
      let nextParked = 18 + rnd() * 28;

      for (let k = 0; k < pts.length - 1; k++) {
        const ax = pts[k][0], az = pts[k][1];
        const bx = pts[k + 1][0], bz = pts[k + 1][1];
        if (ax < BOUNDS.x0 || ax > BOUNDS.x1 || az < BOUNDS.z0 || az > BOUNDS.z1) continue;
        const segLen = Math.hypot(bx - ax, bz - az);
        if (segLen < 2.0) continue;
        const ux = (bx - ax) / segLen, uz = (bz - az) / segLen;
        const nx = -uz, nz = ux;
        const yaw = Math.atan2(ux, uz);

        const nSteps = Math.floor(segLen / segStep);
        for (let s = 0; s < nSteps; s++) {
          const dLocal = (s + 0.5) * segStep;
          const curD = distAlong + dLocal;
          const cx = ax + ux * dLocal;
          const cz = az + uz * dLocal;

          // Lampadaires routiers alternés dans les zones habitées
          if (curD >= nextLamp) {
            const lSide = ((lamps.length % 2) === 0 ? 1 : -1);
            const lx = cx + nx * lSide * lampOff;
            const lz = cz + nz * lSide * lampOff;
            const hd = nearestHouseDist(lx, lz);
            if (hd < 44 && !hitsCrossRoad(lx, lz, lineId, 1.5)) {
              lamps.push({ x: lx, z: lz, yaw: yaw + (lSide > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) });
              nextLamp = curD + (isMobile ? 46 : 32) + rnd() * 8;
            } else {
              nextLamp = curD + 14;
            }
          }

          // Voitures garées résidentielles (uniquement rues locales calmes)
          if (!isMain && curD >= nextParked && parkedCars.length < (isMobile ? 45 : 95)) {
            const pSide = rnd() > 0.5 ? 1 : -1;
            const px = cx + nx * pSide * (parkOff + 1.55); // sur accotement / entrée bateau
            const pz = cz + nz * pSide * (parkOff + 1.55);
            const hd = nearestHouseDist(px, pz);
            if (hd > 6.5 && hd < 28 && !hitsCrossRoad(px, pz, lineId, 3.2)) {
              parkedCars.push({ x: px, z: pz, yaw: yaw + (pSide > 0 ? 0 : Math.PI), colorIdx: (rnd() * 8) | 0 });
              nextParked = curD + 38 + rnd() * 45;
            } else {
              nextParked = curD + 16;
            }
          }

          // Haies taillées, clôtures bois landaises & entrées gravillonnées de chaque côté
          for (const side of [-1, 1]) {
            const fx = cx + nx * side * fenceOff;
            const fz = cz + nz * side * fenceOff;
            const hd = nearestHouseDist(fx, fz);
            if (hd < 5.2 || hd > 29) continue; // uniquement devant une vraie parcelle bâtie, sans toucher les murs !
            if (hitsCrossRoad(fx, fz, lineId, 1.4)) continue;

            const slotRoll = ((li * 31 + k * 17 + s * 7 + (side > 0 ? 3 : 0)) % 10);
            if (slotRoll === 0) {
              // Entrée de garage / allée gravillonnée + boîte aux lettres !
              const dx = cx + nx * side * (fenceOff + 2.4);
              const dz = cz + nz * side * (fenceOff + 2.4);
              driveways.push({ x: dx, z: dz, yaw });
              if (mailboxes.length < (isMobile ? 90 : 220)) {
                mailboxes.push({
                  x: fx + ux * 2.1,
                  z: fz + uz * 2.1,
                  yaw: yaw + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5),
                });
              }
            } else if (((li + k) % 3) === 0) {
              if (fences.length < (isMobile ? 550 : 1350)) {
                fences.push({ x: fx, z: fz, yaw, h: 1.15 + (rnd() * 0.2) });
              }
            } else {
              if (hedges.length < (isMobile ? 700 : 1650)) {
                hedges.push({ x: fx, z: fz, yaw, h: 1.25 + (rnd() * 0.45), tone: rnd() });
              }
            }
          }
        }
        distAlong += segLen;
      }
    }
  };

  scanStreetProps(roadsData.main, true);
  scanStreetProps(roadsData.local, false);

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  // 1. InstancedMesh Haies taillées
  if (hedges.length) {
    const hGeo = track(new THREE.BoxGeometry(0.82, 1.0, 4.95));
    hGeo.translate(0, 0.5, 0);
    const hTex = track(makeHedgeTexture());
    hTex.repeat.set(3.2, 1.0);
    const hMat = track(new THREE.MeshStandardMaterial({ map: hTex, roughness: 0.92 }));
    const hInst = new THREE.InstancedMesh(hGeo, hMat, hedges.length);
    const HEDGE_TINTS = [new THREE.Color('#95b884'), new THREE.Color('#80a672'), new THREE.Color('#adc488'), new THREE.Color('#749968')];
    for (let i = 0; i < hedges.length; i++) {
      const h = hedges[i];
      dummy.position.set(h.x, sampleGroundYAt(h.x, h.z) - 0.08, h.z);
      dummy.rotation.set(0, h.yaw, 0);
      dummy.scale.set(1, h.h, 1);
      dummy.updateMatrix();
      hInst.setMatrixAt(i, dummy.matrix);
      cTmp.copy(HEDGE_TINTS[i % HEDGE_TINTS.length]).multiplyScalar(0.90 + h.tone * 0.20);
      hInst.setColorAt(i, cTmp);
    }
    hInst.instanceMatrix.needsUpdate = true;
    if (hInst.instanceColor) hInst.instanceColor.needsUpdate = true;
    hInst.castShadow = !isMobile;
    hInst.receiveShadow = true;
    hInst.computeBoundingSphere();
    hInst.matrixAutoUpdate = false;
    hInst.updateMatrix();
    root.add(hInst);
    track(hInst);
  }

  // 2. InstancedMesh Clôtures bois & muret landais
  if (fences.length) {
    const fPanel = new THREE.BoxGeometry(0.14, 1.0, 4.95);
    fPanel.translate(0, 0.5, 0);
    const postL = new THREE.BoxGeometry(0.22, 1.08, 0.22);
    postL.translate(0, 0.54, -2.42);
    const postR = new THREE.BoxGeometry(0.22, 1.08, 0.22);
    postR.translate(0, 0.54, 2.42);
    const fGeo = track(mergeGeometries([fPanel, postL, postR], false));
    fPanel.dispose(); postL.dispose(); postR.dispose();

    const fTex = track(makeFenceTexture());
    fTex.repeat.set(2.5, 1.0);
    const fMat = track(new THREE.MeshStandardMaterial({ map: fTex, roughness: 0.88 }));
    const fInst = new THREE.InstancedMesh(fGeo, fMat, fences.length);
    for (let i = 0; i < fences.length; i++) {
      const f = fences[i];
      dummy.position.set(f.x, sampleGroundYAt(f.x, f.z) - 0.06, f.z);
      dummy.rotation.set(0, f.yaw, 0);
      dummy.scale.set(1, f.h, 1);
      dummy.updateMatrix();
      fInst.setMatrixAt(i, dummy.matrix);
    }
    fInst.instanceMatrix.needsUpdate = true;
    fInst.castShadow = !isMobile;
    fInst.receiveShadow = true;
    fInst.computeBoundingSphere();
    fInst.matrixAutoUpdate = false;
    fInst.updateMatrix();
    root.add(fInst);
    track(fInst);
  }

  // 3. InstancedMesh Allées d'accès gravillonnées PBR
  if (driveways.length) {
    const dwGeo = track(new THREE.PlaneGeometry(5.2, 3.8));
    dwGeo.rotateX(-Math.PI / 2);
    const dwMat = track(new THREE.MeshStandardMaterial({
      color: '#cbc2b2',
      roughness: 0.94,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));
    applyPoliigonPbr(dwMat, 'gravel', { repeat: [2, 2], maxAniso, normalScale: 0.75, tint: '#d8cfc0', trackArr: disposables });
    const dwInst = new THREE.InstancedMesh(dwGeo, dwMat, driveways.length);
    for (let i = 0; i < driveways.length; i++) {
      const d = driveways[i];
      dummy.position.set(d.x, sampleGroundYAt(d.x, d.z) + 0.06, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dwInst.setMatrixAt(i, dummy.matrix);
    }
    dwInst.instanceMatrix.needsUpdate = true;
    dwInst.receiveShadow = true;
    dwInst.computeBoundingSphere();
    dwInst.matrixAutoUpdate = false;
    dwInst.updateMatrix();
    root.add(dwInst);
    track(dwInst);
  }

  // 4. InstancedMesh Boîtes aux lettres françaises
  if (mailboxes.length) {
    const pole = new THREE.CylinderGeometry(0.04, 0.045, 1.05, 6);
    pole.translate(0, 0.525, 0);
    const box = new THREE.BoxGeometry(0.34, 0.30, 0.40);
    box.translate(0, 1.12, 0);
    const mbGeo = track(mergeGeometries([pole, box], false));
    pole.dispose(); box.dispose();
    const mbMat = track(new THREE.MeshStandardMaterial({ color: '#d8cfbe', roughness: 0.55, metalness: 0.25 }));
    const mbInst = new THREE.InstancedMesh(mbGeo, mbMat, mailboxes.length);
    const MB_COLS = [new THREE.Color('#e2dcd0'), new THREE.Color('#2c4c3e'), new THREE.Color('#eab308'), new THREE.Color('#334155')];
    for (let i = 0; i < mailboxes.length; i++) {
      const m = mailboxes[i];
      dummy.position.set(m.x, sampleGroundYAt(m.x, m.z) - 0.02, m.z);
      dummy.rotation.set(0, m.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mbInst.setMatrixAt(i, dummy.matrix);
      mbInst.setColorAt(i, MB_COLS[i % MB_COLS.length]);
    }
    mbInst.instanceMatrix.needsUpdate = true;
    if (mbInst.instanceColor) mbInst.instanceColor.needsUpdate = true;
    mbInst.computeBoundingSphere();
    mbInst.matrixAutoUpdate = false;
    mbInst.updateMatrix();
    root.add(mbInst);
    track(mbInst);
  }

  // 5. Lampadaires routiers sur toutes les rues habitées (mât acier anthracite + vasque LED chaude)
  let lampBulbMat = null;
  if (lamps.length) {
    const mast = new THREE.CylinderGeometry(0.065, 0.11, 6.2, 6);
    mast.translate(0, 3.1, 0);
    const arm = new THREE.BoxGeometry(0.08, 0.08, 1.25);
    arm.translate(0, 6.15, 0.55);
    const head = new THREE.BoxGeometry(0.28, 0.10, 0.56);
    head.translate(0, 6.14, 1.12);
    const poleGeo = track(mergeGeometries([mast, arm, head], false));
    mast.dispose(); arm.dispose(); head.dispose();

    const bulbGeo = track(new THREE.BoxGeometry(0.22, 0.05, 0.44));
    bulbGeo.translate(0, 6.08, 1.12);

    const poleMat = track(new THREE.MeshStandardMaterial({ color: '#2b333c', roughness: 0.52, metalness: 0.65 }));
    lampBulbMat = track(new THREE.MeshStandardMaterial({
      color: '#fff4d6',
      emissive: '#ffbe6b',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }));

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lamps.length);
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      dummy.position.set(l.x, sampleGroundYAt(l.x, l.z) - 0.05, l.z);
      dummy.rotation.set(0, l.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);
      bulbInst.setMatrixAt(i, dummy.matrix);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    poleInst.castShadow = !isMobile;
    poleInst.computeBoundingSphere();
    bulbInst.computeBoundingSphere();
    poleInst.matrixAutoUpdate = false; poleInst.updateMatrix();
    bulbInst.matrixAutoUpdate = false; bulbInst.updateMatrix();
    root.add(poleInst, bulbInst);
    track(poleInst); track(bulbInst);
  }

  // 6. Voitures stationnées le long des rues résidentielles (2 draw calls : carrosserie vernie + vitres/roues)
  if (parkedCars.length) {
    const lower = new THREE.BoxGeometry(1.72, 0.54, 4.15);
    lower.translate(0, 0.48, 0);
    const cabin = new THREE.BoxGeometry(1.48, 0.50, 2.15);
    cabin.translate(0, 0.98, -0.18);
    const carBodyGeo = track(mergeGeometries([lower, cabin], false));
    lower.dispose(); cabin.dispose();

    const wGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 10);
    wGeo.rotateZ(Math.PI / 2);
    const wParts = [[-0.82, 0.31, 1.26], [0.82, 0.31, 1.26], [-0.82, 0.31, -1.26], [0.82, 0.31, -1.26]].map(([x, y, z]) => {
      const c = wGeo.clone(); c.translate(x, y, z); return c;
    });
    const win = new THREE.BoxGeometry(1.51, 0.40, 2.02);
    win.translate(0, 0.98, -0.18);
    wParts.push(win);
    wGeo.dispose();
    const carTrimGeo = track(mergeGeometries(wParts, false));
    for (const p of wParts) p.dispose();

    const carBodyMat = track(new THREE.MeshPhysicalMaterial({ roughness: 0.28, metalness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.12 }));
    const carTrimMat = track(new THREE.MeshStandardMaterial({ color: '#18202a', roughness: 0.55, metalness: 0.25 }));

    const bInst = new THREE.InstancedMesh(carBodyGeo, carBodyMat, parkedCars.length);
    const tInst = new THREE.InstancedMesh(carTrimGeo, carTrimMat, parkedCars.length);
    const PARK_COLS = [
      new THREE.Color('#f1f5f9'), new THREE.Color('#334155'), new THREE.Color('#1e3a5f'),
      new THREE.Color('#991b1b'), new THREE.Color('#64748b'), new THREE.Color('#d6d3d1'),
      new THREE.Color('#0f766e'), new THREE.Color('#cbd5e1'),
    ];
    for (let i = 0; i < parkedCars.length; i++) {
      const p = parkedCars[i];
      dummy.position.set(p.x, sampleGroundYAt(p.x, p.z) + 0.02, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bInst.setMatrixAt(i, dummy.matrix);
      tInst.setMatrixAt(i, dummy.matrix);
      bInst.setColorAt(i, PARK_COLS[p.colorIdx % PARK_COLS.length]);
    }
    bInst.instanceMatrix.needsUpdate = true;
    tInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    bInst.castShadow = !isMobile;
    bInst.receiveShadow = true;
    bInst.computeBoundingSphere();
    tInst.computeBoundingSphere();
    bInst.matrixAutoUpdate = false; bInst.updateMatrix();
    tInst.matrixAutoUpdate = false; tInst.updateMatrix();
    root.add(bInst, tInst);
    track(bInst); track(tInst);
  }

  const setNightGlow = lvl => {
    if (lampBulbMat) lampBulbMat.emissiveIntensity = 0.45 + lvl * 2.8;
  };

  const dispose = () => {
    for (const d of disposables) d?.dispose?.();
    root.removeFromParent();
  };

  return { root, setNightGlow, dispose };
}
