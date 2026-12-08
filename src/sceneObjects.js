import * as THREE from 'three';

/**
 * 3D sounding cursor: sleek animated sonar reticle + rotating precision ticks + vertical laser plumb to lakebed.
 */
export function createSoundingCursor(scene) {
  const group = new THREE.Group();
  group.name = 'SoundingCursor3D';
  group.visible = false;
  scene.add(group);

  const surfaceGroup = new THREE.Group();
  surfaceGroup.position.y = 0.55;

  // Crisp glowing center pinpoint & inner collar
  const coreGeo = new THREE.CircleGeometry(1.05, 24);
  coreGeo.rotateX(-Math.PI / 2);
  const coreMat = new THREE.MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  const coreDot = new THREE.Mesh(coreGeo, coreMat);

  const collarGeo = new THREE.RingGeometry(2.15, 2.85, 36);
  collarGeo.rotateX(-Math.PI / 2);
  const collarMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  const collarRing = new THREE.Mesh(collarGeo, collarMat);

  // 4 rotating precision crosshair ticks
  const crosshair = new THREE.Group();
  const tickGeo = new THREE.PlaneGeometry(0.68, 3.1);
  tickGeo.rotateX(-Math.PI / 2);
  const tickMat = new THREE.MeshBasicMaterial({
    color: '#bae6fd', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  const tickOffset = 6.8;
  for (let k = 0; k < 4; k++) {
    const tick = new THREE.Mesh(tickGeo, tickMat);
    const a = k * (Math.PI / 2);
    tick.position.set(Math.sin(a) * tickOffset, 0.02, Math.cos(a) * tickOffset);
    tick.rotation.y = a;
    crosshair.add(tick);
  }

  // Dual staggered sonar pulse rings
  const pulseGeo = new THREE.RingGeometry(5.5, 6.35, 48);
  pulseGeo.rotateX(-Math.PI / 2);
  const pulseMat1 = new THREE.MeshBasicMaterial({
    color: '#38bdf8', transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  const pulseMat2 = new THREE.MeshBasicMaterial({
    color: '#7dd3fc', transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  const pulse1 = new THREE.Mesh(pulseGeo, pulseMat1);
  const pulse2 = new THREE.Mesh(pulseGeo, pulseMat2);

  surfaceGroup.add(coreDot, collarRing, crosshair, pulse1, pulse2);

  // Vertical laser plumb line down to the lakebed
  const lineGeo = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0.55, 0, 0, -10, 0], 3)
  );
  const lineMat = new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72 });
  const plumb = new THREE.Line(lineGeo, lineMat);

  // Lakebed impact target ring + glowing core dot
  const bedGroup = new THREE.Group();
  const bedCoreGeo = new THREE.CircleGeometry(1.15, 20);
  bedCoreGeo.rotateX(-Math.PI / 2);
  const bedCoreMat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe', transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  const bedRingGeo = new THREE.RingGeometry(3.0, 3.85, 32);
  bedRingGeo.rotateX(-Math.PI / 2);
  const bedRingMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8', transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  bedGroup.add(new THREE.Mesh(bedCoreGeo, bedCoreMat), new THREE.Mesh(bedRingGeo, bedRingMat));

  group.add(surfaceGroup, plumb, bedGroup);

  let curDepth = 0;
  const setPoint = (x, z, depth, exag, waterY = 0) => {
    curDepth = depth;
    if (depth <= 0.05) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const bedRelY = -depth * exag;
    group.position.set(x, waterY, z);
    const posAttr = plumb.geometry.attributes.position;
    posAttr.setY(1, bedRelY);
    posAttr.needsUpdate = true;
    bedGroup.position.y = bedRelY + 0.12;
  };

  const update = (sec, cam) => {
    if (!group.visible) return;
    const dist = cam.position.distanceTo(group.position);
    const s = Math.min(Math.max(dist * 0.0032, 0.36), 3.4);
    surfaceGroup.scale.setScalar(s);
    bedGroup.scale.setScalar(s * 0.92);

    // Smooth slow crosshair rotation
    crosshair.rotation.y = sec * 0.55;

    // Dual staggered sonar waves (1.65s cycle, cubic ease-out expansion)
    const period = 1.65;
    const p1 = (sec / period) % 1;
    const p2 = ((sec / period) + 0.5) % 1;
    const e1 = 1 - Math.pow(1 - p1, 3);
    const e2 = 1 - Math.pow(1 - p2, 3);
    pulse1.scale.setScalar(0.52 + e1 * 2.15);
    pulseMat1.opacity = (1 - p1) * (1 - p1) * 0.72;
    pulse2.scale.setScalar(0.52 + e2 * 2.15);
    pulseMat2.opacity = (1 - p2) * (1 - p2) * 0.72;

    // Subtle breathing glow on lakebed target ring
    bedRingMat.opacity = 0.42 + 0.34 * (0.5 + 0.5 * Math.sin(sec * 3.6));
    bedGroup.visible = curDepth > 0.15;
  };

  const hide = () => { group.visible = false; };

  const dispose = () => {
    coreGeo.dispose(); coreMat.dispose();
    collarGeo.dispose(); collarMat.dispose();
    tickGeo.dispose(); tickMat.dispose();
    pulseGeo.dispose(); pulseMat1.dispose(); pulseMat2.dispose();
    lineGeo.dispose(); lineMat.dispose();
    bedCoreGeo.dispose(); bedCoreMat.dispose();
    bedRingGeo.dispose(); bedRingMat.dispose();
  };

  return { group, setPoint, update, hide, dispose };
}

/**
 * Interactive 2-point Bathymetric Cross-Section (Coupe bathymétrique) 3D transect + live preview.
 */
export function createTransectTool(scene, sampleDepthAt) {
  const group = new THREE.Group();
  group.name = 'BathymetricTransect3D';
  scene.add(group);

  const lineMat = new THREE.LineBasicMaterial({ color: '#ffd166' });
  const previewMat = new THREE.LineDashedMaterial({
    color: '#ffd166', dashSize: 8, gapSize: 6, transparent: true, opacity: 0.75,
  });
  const bedMat = new THREE.LineBasicMaterial({ color: '#5ce1e6' });
  const pinGeo = new THREE.SphereGeometry(5.5, 16, 12);
  const pinMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });

  let surfLine = null, bedLine = null, prevLine = null;
  const pins = [];
  let pA = null, pB = null;
  let lastWaterY = 0;

  const clearPreview = () => {
    if (prevLine) { group.remove(prevLine); prevLine.geometry.dispose(); prevLine = null; }
  };

  const clear = () => {
    clearPreview();
    if (surfLine) { group.remove(surfLine); surfLine.geometry.dispose(); surfLine = null; }
    if (bedLine) { group.remove(bedLine); bedLine.geometry.dispose(); bedLine = null; }
    while (pins.length) group.remove(pins.pop());
    pA = pB = null;
  };

  const addPin = (x, z, waterY = 0, scale = 1) => {
    const m = new THREE.Mesh(pinGeo, pinMat);
    m.position.set(x, waterY + 1.2, z);
    m.scale.setScalar(scale);
    group.add(m);
    pins.push(m);
  };

  const buildProfile = (a, b, exag, waterY = lastWaterY) => {
    lastWaterY = waterY;
    const N = 160;
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const surfPts = [], bedPts = [], samples = [];
    let maxD = 0, sumD = 0, maxSlope = 0;
    for (let k = 0; k <= N; k++) {
      const t = k / N;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const d = sampleDepthAt(x, z);
      if (d > maxD) maxD = d;
      sumD += d;
      if (k > 0 && dist > 1) {
        const stepM = dist / N;
        const slope = Math.abs(d - samples[k - 1].depth) / stepM * 100;
        if (slope > maxSlope) maxSlope = slope;
      }
      samples.push({ dist: t * dist, depth: d, x, z });
      surfPts.push(x, waterY + 0.9, z);
      bedPts.push(x, waterY - d * exag + 0.45, z);
    }
    const avgD = sumD / (N + 1);
    if (surfLine) { group.remove(surfLine); surfLine.geometry.dispose(); }
    if (bedLine) { group.remove(bedLine); bedLine.geometry.dispose(); bedLine = null; }
    surfLine = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(surfPts, 3)),
      lineMat
    );
    bedLine = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(bedPts, 3)),
      bedMat
    );
    group.add(surfLine, bedLine);
    const pinScale = Math.min(Math.max(dist * 0.004, 0.35), 1.35);
    for (const m of pins) {
      m.position.y = waterY + 1.2;
      m.scale.setScalar(pinScale);
    }
    return { dist, maxD, avgD, maxSlope, samples };
  };

  const previewPoint = (pt, exag, waterY = lastWaterY) => {
    if (!pA || pB || !pt) { clearPreview(); return null; }
    lastWaterY = waterY;
    const dist = Math.hypot(pt.x - pA.x, pt.z - pA.z);
    if (dist < 0.5) { clearPreview(); return null; }
    const pts = [pA.x, waterY + 0.9, pA.z, pt.x, waterY + 0.9, pt.z];
    if (!prevLine) {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      prevLine = new THREE.Line(g, previewMat);
      group.add(prevLine);
    } else {
      const attr = prevLine.geometry.attributes.position;
      attr.setXYZ(0, pA.x, waterY + 0.9, pA.z);
      attr.setXYZ(1, pt.x, waterY + 0.9, pt.z);
      attr.needsUpdate = true;
      prevLine.geometry.computeBoundingSphere();
    }
    prevLine.computeLineDistances();
    return { dist, dEnd: sampleDepthAt(pt.x, pt.z) };
  };

  const addPoint = (pt, exag, waterY = 0) => {
    lastWaterY = waterY;
    if (!pA || (pA && pB)) {
      clear();
      pA = pt.clone();
      addPin(pA.x, pA.z, waterY, 0.75);
      return { state: 'first', pA };
    }
    clearPreview();
    pB = pt.clone();
    addPin(pB.x, pB.z, waterY, 0.75);
    return { state: 'complete', profile: buildProfile(pA, pB, exag, waterY) };
  };

  const refreshExag = (exag, waterY = lastWaterY) => {
    lastWaterY = waterY;
    if (pA && pB) return buildProfile(pA, pB, exag, waterY);
    for (const m of pins) m.position.y = waterY + 1.2;
    return null;
  };

  const dispose = () => {
    clear();
    pinGeo.dispose(); pinMat.dispose();
    lineMat.dispose(); previewMat.dispose(); bedMat.dispose();
  };

  return { group, clear, clearPreview, previewPoint, addPoint, refreshExag, dispose };
}

/**
 * Découpe une emprise polygonale en ailes rectangulaires alignées sur l'orientation `theta` (rad).
 * Utilise une grille compacte en Uint8Array et fusionne en priorité les grandes ailes continues.
 */
function extractWingRects(ring, theta, minWing = 2.0, maxWing = 26.0) {
  const nPts = ring.length;
  const c = Math.cos(theta), sn = Math.sin(theta);
  const uRaw = new Float64Array(nPts), vRaw = new Float64Array(nPts);
  const uvX = new Float64Array(nPts), uvY = new Float64Array(nPts);
  for (let i = 0; i < nPts; i++) {
    const u = ring[i].x * c + ring[i].y * sn;
    const v = -ring[i].x * sn + ring[i].y * c;
    uRaw[i] = uvX[i] = u;
    vRaw[i] = uvY[i] = v;
  }
  uRaw.sort();
  vRaw.sort();
  const cluster = (sorted, tol) => {
    const out = [];
    let sum = sorted[0], cnt = 1, last = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const val = sorted[i];
      if (val - last > tol) {
        out.push(sum / cnt);
        sum = val; cnt = 1; last = val;
      } else {
        sum += val; cnt++; last = val;
      }
    }
    out.push(sum / cnt);
    return out;
  };
  const us = cluster(uRaw, 0.9), vs = cluster(vRaw, 0.9);
  const nu = us.length - 1, nv = vs.length - 1;
  if (nu < 1 || nv < 1 || nu * nv > 900) return [];

  const cell = new Uint8Array(nv * nu);
  for (let j = 0; j < nv; j++) {
    const y = 0.5 * (vs[j] + vs[j + 1]);
    for (let i = 0; i < nu; i++) {
      const x = 0.5 * (us[i] + us[i + 1]);
      let ins = 0;
      for (let a = 0, b = nPts - 1; a < nPts; b = a++) {
        const yi = uvY[a], yj = uvY[b];
        if ((yi > y) !== (yj > y) && x < ((uvX[b] - uvX[a]) * (y - yi)) / (yj - yi) + uvX[a]) ins ^= 1;
      }
      cell[j * nu + i] = ins;
    }
  }

  const rects = [];
  while (true) {
    let bi = -1, bi1 = -1, bj = -1, bj1 = -1, bScore = -1, bArea = 0, bMin = 0;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        if (cell[j * nu + i] !== 1) continue;
        let i1 = i;
        while (i1 + 1 < nu && cell[j * nu + i1 + 1] === 1) i1++;
        let j1 = j;
        outerH: while (j1 + 1 < nv) {
          const row = (j1 + 1) * nu;
          for (let k = i; k <= i1; k++) if (cell[row + k] !== 1) break outerH;
          j1++;
        }
        const wH = us[i1 + 1] - us[i], dH = vs[j1 + 1] - vs[j];
        const minH = wH < dH ? wH : dH, areaH = wH * dH;
        const scH = areaH * (minH >= 3.0 ? 1.0 : 0.22);
        if (scH > bScore) { bScore = scH; bi = i; bi1 = i1; bj = j; bj1 = j1; bArea = areaH; bMin = minH; }

        let j2 = j;
        while (j2 + 1 < nv && cell[(j2 + 1) * nu + i] === 1) j2++;
        let i2 = i;
        outerV: while (i2 + 1 < nu) {
          for (let r = j; r <= j2; r++) if (cell[r * nu + i2 + 1] !== 1) break outerV;
          i2++;
        }
        const wV = us[i2 + 1] - us[i], dV = vs[j2 + 1] - vs[j];
        const minV = wV < dV ? wV : dV, areaV = wV * dV;
        const scV = areaV * (minV >= 3.0 ? 1.0 : 0.22);
        if (scV > bScore) { bScore = scV; bi = i; bi1 = i2; bj = j; bj1 = j2; bArea = areaV; bMin = minV; }
      }
    }
    if (bi < 0) break;
    for (let jj = bj; jj <= bj1; jj++) for (let ii = bi; ii <= bi1; ii++) cell[jj * nu + ii] = 2;
    if (bMin >= minWing && bMin <= maxWing) {
      rects.push({ c, sn, u0: us[bi], u1: us[bi1 + 1], v0: vs[bj], v1: vs[bj1 + 1], area: bArea });
    }
  }
  return rects;
}

/**
 * Merged 3D IGN BD TOPO buildings (single draw call, GPU-scaled with Exagération slider).
 */
export function createIGNBuildings(scene, { buildingsData, getLandInfoAt, uniforms, groundU, groundY, tints = null }) {
  const positions = [];
  const normals = [];
  const aGround = []; // (baseRelM, edgeBlend, eaveH)
  const aWall = [];   // façades : (u, longueur, style + seed) ; toit tuiles : (cx, cz, -2) ; clocher : -3 ; terrasse : -1
  const tintRanges = []; // [premier sommet, clé « cxDm_czDm »] par bâtiment, pour poser les couleurs relevées (building_tints.json)

  const pushTri = (p1, p2, p3, relM, edgeBlend, refH, wx, wz, wCode) => {
    const e1x = p2[0] - p1[0], e1y = p2[1] - p1[1], e1z = p2[2] - p1[2];
    const e2x = p3[0] - p1[0], e2y = p3[1] - p1[1], e2z = p3[2] - p1[2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    if (ny < 0) {
      const tmp = p2; p2 = p3; p3 = tmp;
      nx = -nx; ny = -ny; nz = -nz;
    }
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    positions.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    for (let k = 0; k < 3; k++) {
      normals.push(nx, ny, nz);
      aGround.push(relM, edgeBlend, refH);
      aWall.push(wx, wz, wCode);
    }
  };

  const pushHipRoof = (rc, yEave, slope, maxRise, overhang, relM, edgeBlend, cx, cz, roofCode = -2) => {
    let L = rc.u1 - rc.u0, Wd = rc.v1 - rc.v0, ux = rc.c, uz = rc.sn;
    if (Wd > L) { const t = L; L = Wd; Wd = t; ux = -rc.sn; uz = rc.c; }
    const vx = -uz, vz = ux;
    const um = 0.5 * (rc.u0 + rc.u1), vm = 0.5 * (rc.v0 + rc.v1);
    const ccx = um * rc.c - vm * rc.sn, ccz = um * rc.sn + vm * rc.c;
    const hl = 0.5 * L + overhang, hw = 0.5 * Wd + overhang;
    const rise = Math.min(slope * 0.5 * Wd, maxRise);
    const r = Math.max(0, 0.5 * L - 0.5 * Wd);
    const P = (u, v, y) => [ccx + ux * u + vx * v, y, ccz + uz * u + vz * v];
    const A = P(-hl, -hw, yEave), B = P(hl, -hw, yEave), C = P(hl, hw, yEave), D = P(-hl, hw, yEave);
    const R0 = P(-r, 0, yEave + rise), R1 = P(r, 0, yEave + rise);
    pushTri(A, B, R1, relM, edgeBlend, yEave, cx, cz, roofCode);
    pushTri(A, R1, R0, relM, edgeBlend, yEave, cx, cz, roofCode);
    pushTri(C, D, R0, relM, edgeBlend, yEave, cx, cz, roofCode);
    pushTri(C, R0, R1, relM, edgeBlend, yEave, cx, cz, roofCode);
    pushTri(B, C, R1, relM, edgeBlend, yEave, cx, cz, roofCode);
    pushTri(D, A, R0, relM, edgeBlend, yEave, cx, cz, roofCode);
  };

  const pushBoxPavilion = (px, pz, c, sn, halfU, halfV, y0, y1, relM, edgeBlend, wallTag, slope, maxRise, overhang, cx, cz, roofCode = -2) => {
    const vx = -sn, vz = c;
    const C2 = (u, v) => ({ x: px + c * u + vx * v, y: pz + sn * u + vz * v });
    const pRing = [C2(-halfU, -halfV), C2(halfU, -halfV), C2(halfU, halfV), C2(-halfU, halfV)];
    // Check orientation CCW in (x, z)
    const sArea = (pRing[1].x - pRing[0].x) * (pRing[2].y - pRing[0].y) - (pRing[2].x - pRing[0].x) * (pRing[1].y - pRing[0].y);
    if (sArea < 0) pRing.reverse();
    for (let i = 0; i < 4; i++) {
      const q0 = pRing[i], q1 = pRing[(i + 1) % 4];
      const dx = q1.x - q0.x, dz = q1.y - q0.y, len = Math.hypot(dx, dz) || 1;
      const nx = dz / len, nz = -dx / len;
      positions.push(
        q0.x, y0, q0.y,  q1.x, y1, q1.y,  q1.x, y0, q1.y,
        q0.x, y0, q0.y,  q0.x, y1, q0.y,  q1.x, y1, q1.y
      );
      for (let k = 0; k < 6; k++) {
        normals.push(nx, 0, nz);
        aGround.push(relM, edgeBlend, y1);
      }
      for (const u of [0, len, len, 0, 0, len]) aWall.push(u, len, wallTag);
    }
    const uProj = px * c + pz * sn, vProj = -px * sn + pz * c;
    pushHipRoof(
      { c, sn, u0: uProj - halfU, u1: uProj + halfU, v0: vProj - halfV, v1: vProj + halfV },
      y1, slope, maxRise, overhang, relM, edgeBlend, cx, cz, roofCode
    );
  };

  for (let b = 0; b < buildingsData.length; b++) {
    const [cxDm, czDm, hDm, relPts] = buildingsData[b];
    const cx = cxDm * 0.1, cz = czDm * 0.1, h = hDm * 0.1;
    const nPts = relPts.length >> 1;
    if (nPts < 3) continue;

    // Build 2D ring and ensure positive signed area (CCW in (x, z))
    const ring = [];
    for (let i = 0; i < nPts; i++) {
      ring.push(new THREE.Vector2(cx + relPts[2 * i] * 0.1, cz + relPts[2 * i + 1] * 0.1));
    }
    let area2 = 0;
    for (let i = 0; i < nPts; i++) {
      const p1 = ring[i], p2 = ring[(i + 1) % nPts];
      area2 += p1.x * p2.y - p2.x * p1.y;
    }
    if (Math.abs(area2) < 1e-3) continue;
    if (tints) tintRanges.push([positions.length / 3, `${cxDm}_${czDm}`]);
    if (area2 < 0) ring.reverse();
    const polyArea = Math.abs(area2) * 0.5;

    const { relM, edgeBlend } = getLandInfoAt(cx, cz);
    const isChurch = (cxDm === 51295 && czDm === -4867); // Église Saint-Sauveur de Sanguinet

    // Découpe des toitures à quatre pans (tuiles canal landaises) :
    // 1) Emprise quasi-rectangulaire : rectangle englobant minimal.
    // 2) Emprise complexe en L, U, cour d'école, mairie ou résidence à ailes multiples : orientation murale dominante
    //    (histogramme circulaire modulo 90°, insensible aux pans coupés et aux ailes en L) + seconde orientation éventuelle.
    let roofRects = [];
    let covRatio = 0;
    let primaryTheta = 0;
    {
      let best = null;
      for (let i = 0; i < nPts; i++) {
        const a = ring[i], c2 = ring[(i + 1) % nPts];
        if (Math.hypot(c2.x - a.x, c2.y - a.y) < 0.4) continue;
        const t = Math.atan2(c2.y - a.y, c2.x - a.x), c = Math.cos(t), sn = Math.sin(t);
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (let k = 0; k < nPts; k++) {
          const q = ring[k], u = q.x * c + q.y * sn, v = -q.x * sn + q.y * c;
          if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
        }
        const ar = (u1 - u0) * (v1 - v0);
        if (!best || ar < best.ar) best = { ar, t, c, sn, u0, u1, v0, v1 };
      }
      if (best) {
        primaryTheta = best.t;
        const fill = polyArea / best.ar;
        const minSide = Math.min(best.u1 - best.u0, best.v1 - best.v0);
        if (h <= 18 && fill >= 0.74 && minSide <= 21 && minSide >= 2.6) {
          roofRects.push({ c: best.c, sn: best.sn, u0: best.u0, u1: best.u1, v0: best.v0, v1: best.v1, area: best.ar });
          covRatio = 1.0;
        } else if (h <= 25) {
          const bins = new Float64Array(90);
          const eL = [], eD = [];
          for (let i = 0; i < nPts; i++) {
            const a = ring[i], c2 = ring[(i + 1) % nPts];
            const L = Math.hypot(c2.x - a.x, c2.y - a.y);
            if (L < 0.8) continue;
            let deg = (Math.atan2(c2.y - a.y, c2.x - a.x) * 180 / Math.PI) % 90;
            if (deg < 0) deg += 90;
            eL.push(L); eD.push(deg);
            bins[deg | 0] += L;
          }
          if (eL.length) {
            let bestDeg = 0, bestW = -1;
            for (let d = 0; d < 90; d++) {
              let w = 0;
              for (let k = -3; k <= 3; k++) w += bins[(d + k + 90) % 90] * (4 - Math.abs(k));
              if (w > bestW) { bestW = w; bestDeg = d + 0.5; }
            }
            let s1 = 0, c1 = 0, aligned = 0, total = 0;
            const remBins = new Float64Array(90);
            for (let i = 0; i < eL.length; i++) {
              const L = eL[i], deg = eD[i];
              total += L;
              let df = Math.abs(deg - bestDeg);
              if (df > 45) df = 90 - df;
              if (df <= 14) {
                aligned += L;
                const a4 = deg * 4 * Math.PI / 180;
                c1 += L * Math.cos(a4); s1 += L * Math.sin(a4);
              } else {
                remBins[deg | 0] += L;
              }
            }
            if (aligned / total >= 0.44) {
              primaryTheta = 0.25 * Math.atan2(s1, c1);
              let rects = extractWingRects(ring, primaryTheta, 2.0, 26.0);
              // Seconde orientation d'aile (ex. Mairie + Salle des fêtes, écoles à aile biaise)
              if (total - aligned > 16 && (total - aligned) / total >= 0.15) {
                let deg2 = 0, w2 = -1;
                for (let d = 0; d < 90; d++) {
                  let w = 0;
                  for (let k = -3; k <= 3; k++) w += remBins[(d + k + 90) % 90] * (4 - Math.abs(k));
                  if (w > w2) { w2 = w; deg2 = d + 0.5; }
                }
                let s2 = 0, c2 = 0, len2 = 0;
                for (let i = 0; i < eL.length; i++) {
                  let df = Math.abs(eD[i] - deg2);
                  if (df > 45) df = 90 - df;
                  if (df <= 12) {
                    len2 += eL[i];
                    const a4 = eD[i] * 4 * Math.PI / 180;
                    c2 += eL[i] * Math.cos(a4); s2 += eL[i] * Math.sin(a4);
                  }
                }
                if (len2 >= 13) {
                  const cand2 = extractWingRects(ring, 0.25 * Math.atan2(s2, c2), 3.0, 24.0);
                  for (const r2 of cand2) {
                    const um = 0.5 * (r2.u0 + r2.u1), vm = 0.5 * (r2.v0 + r2.v1);
                    const wx = um * r2.c - vm * r2.sn, wz = um * r2.sn + vm * r2.c;
                    const covered = rects.some(r1 => {
                      const u = wx * r1.c + wz * r1.sn, v = -wx * r1.sn + wz * r1.c;
                      return u >= r1.u0 + 0.8 && u <= r1.u1 - 0.8 && v >= r1.v0 + 0.8 && v <= r1.v1 - 0.8;
                    });
                    if (!covered) rects.push(r2);
                  }
                }
              }
              covRatio = rects.reduce((s, r) => s + r.area, 0) / polyArea;
              if (covRatio >= 0.70) roofRects = rects.slice(0, 24);
            }
          }
        }
      }
    }
    const hip = roofRects.length > 0;

    // Hauteur d'égout réaliste : dans la BD TOPO IGN, `h` inclut souvent le faîtage ou le pavillon d'angle le plus haut
    // (ex. Place du Marché : h = 12,7 m au belvédère R+3 alors que les ailes courantes sont en R+2 à ~8,4 m d'égout).
    let hEave = h;
    if (hip && !isChurch) {
      if (h <= 5.2) hEave = Math.max(2.65, h - 0.55);
      else if (h <= 8.4) hEave = Math.max(4.55, h * 0.86 - 0.30);
      else hEave = Math.min(7.4, 6.2 + (h - 8.4) * 0.35);
    } else if (isChurch) {
      hEave = 7.8;
    }

    const seed = ((b * 0.6180339887) % 1) * 0.998 + 0.001;
    // Code de style architectural transmis dans la partie entière de aWall.z :
    // 0 = maison landaise, 1 = école / mairie / bâtiment civique, 2 = résidence néo-landaise à colombages & arcades (cœur de bourg),
    // 3 = halle commerciale à toit-terrasse, 4 = église en pierre blonde.
    const isCentralArcadeRes = h >= 9.4 && polyArea >= 240 && cx >= 4740 && cx <= 5120 && cz >= -460 && cz <= 40;
    const styleCode = isChurch ? 4
      : (!hip && polyArea >= 450) ? 3
      : isCentralArcadeRes ? 2
      : (polyArea >= 320 || h >= 8.6) ? 1
      : 0;
    const wallTag = styleCode + seed;

    const roofSlope = isChurch ? 0.52 : 0.34;
    const roofMaxRise = isChurch ? 4.8 : 3.6;
    const roofOverhang = styleCode === 2 ? 0.48 : 0.38;
    for (const rc of roofRects) {
      pushHipRoof(rc, hEave, roofSlope, roofMaxRise, roofOverhang, relM, edgeBlend, cx, cz, -2);
    }

    // Plafond / terrasse : ferme les toits-terrasses commerciaux ET scelle les éventuels pans coupés / balcons (< 4 cm sous l'égout)
    if (!hip || (nPts > 6 && covRatio < 0.99)) {
      const yCap = hip ? hEave - 0.04 : hEave;
      const tris = THREE.ShapeUtils.triangulateShape(ring, []);
      for (let t = 0; t < tris.length; t++) {
        const [ia, ib, ic] = tris[t];
        const pa = ring[ia], pb = ring[ic], pc = ring[ib];
        positions.push(pa.x, yCap, pa.y, pb.x, yCap, pb.y, pc.x, yCap, pc.y);
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
        aGround.push(relM, edgeBlend, yCap, relM, edgeBlend, yCap, relM, edgeBlend, yCap);
        aWall.push(cx, cz, -1, cx, cz, -1, cx, cz, -1);
      }
    }

    // Extrude vertical walls with -0.6 m foundation skirt to prevent floating on slopes
    const yBot = -0.6;
    for (let i = 0; i < nPts; i++) {
      const p0 = ring[i], p1 = ring[(i + 1) % nPts];
      const dx = p1.x - p0.x, dz = p1.y - p0.y;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const nx = dz / len, nz = -dx / len;

      positions.push(
        p0.x, yBot, p0.y,   p1.x, hEave, p1.y,   p1.x, yBot, p1.y,
        p0.x, yBot, p0.y,   p0.x, hEave, p0.y,   p1.x, hEave, p1.y
      );
      for (let k = 0; k < 6; k++) {
        normals.push(nx, 0, nz);
        aGround.push(relM, edgeBlend, hEave);
      }
      for (const u of [0, len, len, 0, 0, len]) aWall.push(u, len, wallTag);
    }

    // Pavillons / belvédères R+3 en décroché sur les grandes résidences néo-landaises du centre-bourg (Place du Marché)
    if (styleCode === 2 && hip && !isChurch && h >= 10.0 && polyArea >= 650 && roofRects.length >= 2) {
      const cP = Math.cos(primaryTheta), snP = Math.sin(primaryTheta);
      const hPav = Math.min(h - 0.8, hEave + 2.65);
      if (cxDm === 48666 && czDm === -1125) {
        // Résidence Place du Marché : belvédère nord-ouest face à l'avenue des Grands Lacs + tourelle d'angle intérieure
        pushBoxPavilion(4840.2, -138.6, cP, snP, 5.6, 5.6, hEave - 0.2, hPav, relM, edgeBlend, wallTag, 0.38, 2.4, 0.58, cx, cz, -2);
        pushBoxPavilion(4868.5, -99.5, cP, snP, 5.8, 5.8, hEave - 0.2, hPav - 0.3, relM, edgeBlend, wallTag, 0.38, 2.4, 0.55, cx, cz, -2);
      } else {
        // Pavillon d'angle sur l'aile principale
        const r0 = roofRects[0];
        const um = r0.u0 + Math.min(5.5, 0.25 * (r0.u1 - r0.u0)), vm = 0.5 * (r0.v0 + r0.v1);
        const px = um * r0.c - vm * r0.sn, pz = um * r0.sn + vm * r0.c;
        const hw = Math.min(5.4, 0.46 * Math.min(r0.u1 - r0.u0, r0.v1 - r0.v0));
        if (hw >= 3.2) pushBoxPavilion(px, pz, r0.c, r0.sn, hw, hw, hEave - 0.2, hPav, relM, edgeBlend, wallTag, 0.38, 2.3, 0.52, cx, cz, -2);
      }
    }

    // Clocher-porche et flèche de l'église Saint-Sauveur de Sanguinet
    if (isChurch) {
      const cC = Math.cos(primaryTheta), snC = Math.sin(primaryTheta);
      pushBoxPavilion(5115.6, -486.8, cC, snC, 3.25, 3.25, -0.4, 15.2, relM, edgeBlend, wallTag, 2.15, 7.2, 0.32, cx, cz, -3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aGround', new THREE.Float32BufferAttribute(aGround, 3));
  geo.setAttribute('aWall', new THREE.Float32BufferAttribute(aWall, 3));
  if (tints) {
    // Couleurs relevées par bâtiment (façade, toit) : w = 1 si la couleur est connue, 0 sinon (le shader garde alors son rendu procédural)
    const nV = positions.length / 3;
    const aFac = new Float32Array(nV * 4), aRof = new Float32Array(nV * 4);
    const put = (arr, v0, v1, hex) => {
      if (!hex) return;
      const n = parseInt(hex.slice(1), 16);   // sRGB brut : le shader applique lui-même srgbB()
      const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
      for (let v = v0; v < v1; v++) { arr[v * 4] = r; arr[v * 4 + 1] = g; arr[v * 4 + 2] = b; arr[v * 4 + 3] = 1; }
    };
    for (let i = 0; i < tintRanges.length; i++) {
      const t = tints[tintRanges[i][1]];
      if (!t) continue;
      const v0 = tintRanges[i][0], v1 = i + 1 < tintRanges.length ? tintRanges[i + 1][0] : nV;
      put(aFac, v0, v1, t[0]);
      put(aRof, v0, v1, t[1]);
    }
    geo.setAttribute('aFac', new THREE.BufferAttribute(aFac, 4));
    geo.setAttribute('aRof', new THREE.BufferAttribute(aRof, 4));
  }
  geo.computeBoundingSphere();

  const tslMod = globalThis.__LAKE_TSL__;
  let mat;
  let depthMat = null;
  if (tslMod?.createIgnBuildingsMaterialTSL) {
    const res = tslMod.createIgnBuildingsMaterialTSL({ uniforms, groundU, groundY, tints });
    mat = res.mat;
    depthMat = res.depthMat || null;
  } else {
  mat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.02 });
  mat.customProgramCacheKey = () => (tints ? 'ign-tints' : 'ign');
  mat.onBeforeCompile = sh => {
    sh.uniforms.uExag = uniforms.uExag;
    sh.uniforms.uGroundY = { value: groundY };
    sh.uniforms.uOrtho = uniforms.uOrtho;
    sh.uniforms.uOrthoWide = uniforms.uOrthoWide;
    sh.uniforms.uOrthoSanguinet = uniforms.uOrthoSanguinet;
    sh.uniforms.uOrthoSouth = uniforms.uOrthoSouth;
    sh.uniforms.uOrthoNorth = uniforms.uOrthoNorth;
    sh.uniforms.uOrigin = uniforms.uOrigin;
    sh.uniforms.uSize = uniforms.uSize;
    sh.uniforms.uWideOrigin = groundU.uWideOrigin;
    sh.uniforms.uWideSize = groundU.uWideSize;
    sh.uniforms.uSangOrigin = uniforms.uSangOrigin;
    sh.uniforms.uSangSize = uniforms.uSangSize;
    sh.uniforms.uSouthOrigin = uniforms.uSouthOrigin;
    sh.uniforms.uSouthSize = uniforms.uSouthSize;
    sh.uniforms.uNorthOrigin = uniforms.uNorthOrigin;
    sh.uniforms.uNorthSize = uniforms.uNorthSize;
    sh.uniforms.uPhotoLand = uniforms.uPhotoLand;
    sh.uniforms.uSunDir = uniforms.uSunDir;
    for (const k of ['uHasOrtho', 'uHasSang', 'uHasSouth', 'uHasNorth']) sh.uniforms[k] = uniforms[k] || { value: 1 };
    sh.uniforms.uBldgGain = uniforms.uBldgGain || { value: 1 };   // maquettes plus éclairées : < 1
    if (tints) {
      sh.vertexShader = `#define USE_TINTS\n${sh.vertexShader}`;
      sh.fragmentShader = `#define USE_TINTS\n${sh.fragmentShader}`;
    }

    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aGround;
attribute vec3 aWall;
varying vec3 vWall;
#ifdef USE_TINTS
attribute vec4 aFac;
attribute vec4 aRof;
varying vec4 vFac;
varying vec4 vRof;
#endif
uniform float uExag, uGroundY;
varying vec3 vW;
varying vec3 vObjN;
varying float vLocalY;
varying float vTopDist;
varying float vRoofRelY;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float landScale = 1.0 + (uExag - 1.0) * 0.04;
float bldgScale = 1.0 + (uExag - 1.0) * 0.012;
float yGround = mix(uGroundY, aGround.x * landScale, aGround.y);
vLocalY = transformed.y;
vTopDist = max(aGround.z - transformed.y, 0.0);
vRoofRelY = max(transformed.y - aGround.z, 0.0);
transformed.y = yGround + transformed.y * bldgScale;
vObjN = objectNormal;
vWall = aWall;
#ifdef USE_TINTS
vFac = aFac; vRof = aRof;
#endif
vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);

    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uOrtho, uOrthoWide, uOrthoSanguinet, uOrthoSouth, uOrthoNorth;
uniform vec2 uOrigin, uSize, uWideOrigin, uWideSize, uSangOrigin, uSangSize, uSouthOrigin, uSouthSize, uNorthOrigin, uNorthSize;
uniform float uPhotoLand;
uniform vec3 uSunDir;
uniform float uHasOrtho, uHasSang, uHasSouth, uHasNorth, uBldgGain;
varying vec3 vW;
varying vec3 vObjN;
varying float vLocalY;
varying float vTopDist;
varying float vRoofRelY;
varying vec3 vWall;
#ifdef USE_TINTS
varying vec4 vFac;
varying vec4 vRof;
#endif
vec3 srgbB(vec3 c) { return pow(c, vec3(2.2)); }
// Photo IGN en un point (même empilement que pour le sol), avec flou réglable — lectures conditionnelles
vec3 photoAtP(vec2 p, float bias) {
  vec2 wg = (p - uWideOrigin) / uWideSize;
  vec3 c = texture2D(uOrthoWide, clamp(wg, 0.001, 0.999), bias).rgb;
  vec2 g = (p - uOrigin) / uSize;
  float inI = step(0.0, g.x) * step(g.x, 1.0) * step(0.0, g.y) * step(g.y, 1.0) * uHasOrtho;
  if (inI > 0.0) c = texture2D(uOrtho, clamp(g, 0.001, 0.999), bias).rgb;
  vec2 sg = (p - uSangOrigin) / uSangSize;
  float inS = step(0.0, sg.x) * step(sg.x, 1.0) * step(0.0, sg.y) * step(sg.y, 1.0) * uHasSang;
  if (inS > 0.0) c = texture2D(uOrthoSanguinet, clamp(sg, 0.001, 0.999), bias).rgb;
  vec2 sog = (p - uSouthOrigin) / uSouthSize;
  float inSo = step(0.0, sog.x) * step(sog.x, 1.0) * step(0.0, sog.y) * step(sog.y, 1.0) * uHasSouth;
  if (inSo > 0.0) c = texture2D(uOrthoSouth, clamp(sog, 0.001, 0.999), bias).rgb;
  vec2 nog = (p - uNorthOrigin) / uNorthSize;
  float inN = step(0.0, nog.x) * step(nog.x, 1.0) * step(0.0, nog.y) * step(nog.y, 1.0) * uHasNorth;
  if (inN > 0.0) c = texture2D(uOrthoNorth, clamp(nog, 0.001, 0.999), bias).rgb;
  return c;
}
float hashB(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noiseB(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hashB(i), hashB(i + vec2(1.0, 0.0)), u.x),
    mix(hashB(i + vec2(0.0, 1.0)), hashB(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
// Façades régionales de Sanguinet et des Landes :
// - style 0 : maison landaise (crépi clair, volets persiennés rouge basque / vert pin / bleu-gris / bois, porte en chêne)
// - style 1 : école, mairie, équipement public (enduit blanc lumineux ou pierre blonde, volets rouges, consoles sous égout)
// - style 2 : résidence néo-landaise du bourg (Place du Marché, av. des Grands Lacs, Pas du Braou : arcades blanches en
//             rez-de-chaussée, colombages bleu-gris ou bois avec croix de Saint-André, briquolettes orangées et loggias)
// - style 3 : halle commerciale contemporaine (bardage architectural clair, bandeau vitré d'entrée, acrotère)
// - style 4 : église Saint-Sauveur (pierre blonde appareillée, baies romanes en plein cintre, abat-sons du clocher)
vec3 landesFacade(vec3 wall, float u, float L, float y, float h, float bStyle, float seed, vec3 litScale, float goldenGlow, out float outGlass, out vec3 outEmit) {
  outGlass = 0.0;
  outEmit = vec3(0.0);
  if (L < 2.0 || h < 2.1 || y < 0.0) return wall;
  vec3 glassDeep = srgbB(vec3(0.08, 0.13, 0.18));
  vec3 glassSky = srgbB(vec3(0.24, 0.34, 0.44));
  vec3 glass = mix(glassDeep, glassSky, 0.50) * mix(vec3(1.0), litScale, 0.42);
  vec3 darkRecess = srgbB(vec3(0.16, 0.15, 0.14)) * litScale;
  float slatAA = 1.0 - smoothstep(0.18, 0.65, fwidth(y * 12.0));

  // --- Style 4 : Église Saint-Sauveur (pierre blonde, baies en plein cintre, abat-sons en haut de tour) ---
  if (bStyle > 3.5) {
    vec3 stone = srgbB(vec3(0.89, 0.82, 0.68)) * litScale;
    float jointY = step(0.92, fract(y * 2.2));
    float jointX = step(0.94, fract(u * 1.1 + 0.5 * floor(y * 2.2)));
    stone *= 1.0 - 0.06 * max(jointX, jointY);
    if (h > 12.0 && y > 10.6 && y < 14.3 && L < 8.5) {
      // Abat-sons géminés du clocher
      float cuT = u - 0.5 * L;
      float pair = abs(abs(cuT) - 0.85);
      float archY = 13.4 - 0.55 * clamp(1.0 - (pair / 0.52) * (pair / 0.52), 0.0, 1.0);
      float inLouv = step(pair, 0.52) * step(11.1, y) * step(y, archY);
      float slats = 0.72 + 0.28 * step(0.5, fract(y * 7.0));
      stone = mix(stone, srgbB(vec3(0.26, 0.24, 0.22)) * litScale * slats, inLouv);
    } else if (L >= 4.5 && y > 1.6 && y < h - 1.1) {
      float nBay = max(1.0, floor(L / 4.8 + 0.3));
      float pitch = L / nBay;
      float cu = u - (floor(u / pitch) + 0.5) * pitch;
      float hw = 0.48;
      float rTop = min(h - 1.5, 5.4);
      float inRect = step(abs(cu), hw) * step(2.0, y) * step(y, rTop - hw);
      float inArch = step(length(vec2(cu, max(0.0, y - (rTop - hw)))), hw) * step(rTop - hw, y);
      float win = clamp(inRect + inArch, 0.0, 1.0);
      float surround = clamp(step(abs(cu), hw + 0.16) * step(1.88, y) * step(y, rTop + 0.14) - win, 0.0, 1.0);
      stone = mix(stone, srgbB(vec3(0.94, 0.89, 0.78)) * litScale, surround * 0.7);
      stone = mix(stone, srgbB(vec3(0.18, 0.21, 0.26)) * litScale, win);
      outGlass = win * 0.75;
      outEmit = vec3(1.0, 0.64, 0.26) * win * goldenGlow * 0.24;
    }
    return stone;
  }

  // --- Style 3 : Halle commerciale à toit-terrasse (bardage contemporain sobre, sans volets domestiques) ---
  if (bStyle > 2.5) {
    vec3 clad = srgbB(vec3(0.86, 0.85, 0.82)) * litScale;
    float seam = step(0.93, fract(y * 1.1));
    clad *= 1.0 - 0.05 * seam;
    float fascia = step(h - 0.85, y);
    clad = mix(clad, srgbB(vec3(0.36, 0.40, 0.44)) * litScale, fascia * 0.75);
    if (L >= 14.0 && y < 3.4) {
      float band = step(0.25, u / L) * step(u / L, 0.75) * step(0.1, y) * step(y, 3.1);
      float mullion = step(0.92, fract(u * 0.45));
      float paneB = band * (1.0 - mullion);
      vec3 gBand = mix(glassDeep, glassSky, clamp(y / 3.1, 0.0, 1.0)) * mix(vec3(1.0), litScale, 0.42);
      clad = mix(clad, mix(gBand, clad, mullion * 0.65), band * 0.88);
      outGlass = paneB * 0.85;
      outEmit = vec3(1.0, 0.78, 0.48) * paneB * goldenGlow * 0.22;
    }
    return clad;
  }

  // --- Style 2 : Résidence néo-landaise à arcades & colombages (Place du Marché, av. des Grands Lacs, Pas du Braou) ---
  if (bStyle > 1.5) {
    vec3 whiteBase = srgbB(vec3(0.95, 0.94, 0.90)) * litScale;
    float groundH = 3.05;
    if (y < groundH) {
      vec3 c0 = whiteBase;
      // Bandeau mouluré séparant le soubassement à arcades des étages à colombages
      float cornice = step(groundH - 0.18, y);
      float corniceShadow = step(groundH - 0.34, y) * (1.0 - cornice);
      c0 *= 1.0 - 0.14 * corniceShadow;
      c0 = mix(c0, whiteBase * 1.05, cornice);
      if (L >= 6.8) {
        float usable0 = L - 1.2;
        float nArch = max(1.0, floor(usable0 / 3.85 + 0.35));
        float pitch0 = usable0 / nArch;
        float lu0 = u - 0.6;
        if (lu0 > 0.0 && lu0 < usable0) {
          float bi0 = floor(lu0 / pitch0);
          float cu0 = lu0 - (bi0 + 0.5) * pitch0;
          float archW = min(1.32, pitch0 * 0.36);
          float springY = 1.65;
          float inBody = step(abs(cu0), archW) * step(y, springY);
          float dyA = max(0.0, y - springY);
          float inCrown = step(length(vec2(cu0 / archW, dyA / 0.92)), 1.0) * step(springY, y);
          float openA = clamp(inBody + inCrown, 0.0, 1.0);
          float archivolt = clamp(step(length(vec2(cu0 / (archW + 0.16), dyA / 1.08)), 1.0) * step(springY - 0.05, y) - openA, 0.0, 1.0);
          // Galerie ombrée sous arcade + vitrine commerciale au fond
          float vitrine = step(abs(cu0), archW * 0.76) * step(0.15, y) * step(y, 2.22);
          float vLit = step(0.45, hashB(vec2(bi0 * 2.13, seed * 89.7))) * goldenGlow;
          vec3 vitCol = mix(glassDeep, glassSky, clamp((y - 0.15) / 2.07, 0.0, 1.0)) * mix(vec3(1.0), litScale, 0.42);
          vec3 shopWarm = vec3(1.0, 0.68, 0.30);
          vitCol = mix(vitCol, shopWarm * 0.42, vLit * 0.55);
          vec3 galleryCol = mix(darkRecess * 1.08, vitCol, vitrine * 0.80);
          c0 = mix(c0, whiteBase * 1.04, archivolt * 0.6);
          c0 = mix(c0, galleryCol, openA * 0.90);
          outGlass = openA * vitrine * 0.72;
          outEmit = shopWarm * openA * vitrine * vLit * 0.38;
        }
      }
      return c0;
    }

    // Étages courants en colombages landais (bleu-gris ardoise ou chêne) + remplissage crépi crème / briquolettes
    float storey = 2.75;
    float uy = y - groundH;
    float fi = floor(uy / storey);
    float maxFl = max(1.0, floor((h - groundH + 0.45) / storey));
    if (fi >= maxFl) return wall;
    float vy = uy - fi * storey;

    bool blueTimber = fract(seed * 19.31) < 0.68;
    vec3 timber = (blueTimber ? srgbB(vec3(0.36, 0.46, 0.57)) : srgbB(vec3(0.45, 0.31, 0.21))) * litScale;
    vec3 creamFill = srgbB(vec3(0.94, 0.91, 0.85)) * litScale;
    vec3 brickFill = srgbB(vec3(0.80, 0.53, 0.38)) * litScale;

    float usable = max(1.0, L - 0.8);
    float nBay = max(1.0, floor(usable / 3.65 + 0.35));
    float pitch = usable / nBay;
    float lu = clamp(u - 0.4, 0.0, usable);
    float bi = floor(min(lu / pitch, nBay - 0.001));
    float cu = lu - (bi + 0.5) * pitch;

    // Alternance douce entre travées enduit crème et travées briquolettes terre cuite pâle
    float brickBay = step(0.64, fract(seed * 11.7 + bi * 0.37 + fi * 0.23));
    vec3 panel = mix(creamFill, brickFill, brickBay * 0.46);

    // Loggia en retrait toutes les ~4 travées sur les longues façades
    float isLoggia = (L >= 12.5 && nBay >= 4.0 && mod(bi + floor(seed * 5.0), 4.0) < 0.5) ? 1.0 : 0.0;
    if (isLoggia > 0.5) {
      float inOpen = step(abs(cu), pitch * 0.42) * step(0.12, vy) * step(vy, storey - 0.18);
      float rail = step(vy, 0.98) * step(0.14, vy);
      float bars = step(0.55, fract(cu * 5.5));
      vec3 logCol = mix(darkRecess * 1.05, timber * 0.88, rail * (0.45 + 0.45 * bars));
      float post = step(pitch * 0.42, abs(cu)) + step(vy, 0.12) + step(storey - 0.18, vy);
      return mix(logCol, timber, clamp(post, 0.0, 1.0) * (1.0 - inOpen));
    }

    // Ossature bois : sablières horizontales, poteaux de travée, montants de baie et croix de Saint-André
    float hBeam = step(vy, 0.09) + step(storey - 0.09, vy) + step(abs(vy - 0.86), 0.045);
    float vPost = step(pitch * 0.5 - 0.065, abs(cu)) + step(abs(abs(cu) - 0.62), 0.045);
    // Croix de Saint-André dans les panneaux latéraux ou d'allège
    float sideX = abs(cu) - 0.66;
    float sideW = max(0.35, pitch * 0.5 - 0.72);
    float nxP = sideX / sideW;
    float nyP = (vy - 0.90) / max(0.4, storey - 1.02);
    float stAndrew = step(0.0, nxP) * step(nxP, 1.0) * step(0.0, nyP) * step(nyP, 1.0)
                   * (step(abs(nxP - nyP), 0.085) + step(abs(nxP - (1.0 - nyP)), 0.085));
    float frameMask = clamp(hBeam + vPost + stAndrew * 0.85, 0.0, 1.0);

    vec3 c = mix(panel, timber, frameMask * 0.92);

    // Fenêtre détaillée (croisillons, appui, reflet ciel, lueur chaude crépusculaire) + volets persiennés
    float hw = 0.50;
    float sillY = 0.88, topY = 2.16;
    float inY = step(sillY, vy) * step(vy, topY);
    float inWin = step(abs(cu), hw) * inY;
    float shut = (1.0 - step(abs(cu), hw)) * step(abs(cu), hw + 0.40) * inY;
    float shutShadow = (1.0 - step(abs(cu), hw + 0.40)) * step(abs(cu), hw + 0.47) * inY;
    float louver = mix(1.0, 0.86 + 0.16 * sin(vy * 42.0), slatAA);
    float winV = clamp((vy - sillY) / (topY - sillY), 0.0, 1.0);
    float wFrame = inWin * (1.0 - step(abs(cu), hw - 0.065) * step(sillY + 0.065, vy) * step(vy, topY - 0.065));
    float muntin = inWin * clamp(step(abs(cu), 0.028) + step(abs(winV - 0.56), 0.032), 0.0, 1.0);
    float sillBar = step(abs(cu), hw + 0.08) * step(sillY - 0.08, vy) * step(vy, sillY);
    float sillDrop = step(abs(cu), hw + 0.07) * step(sillY - 0.16, vy) * step(vy, sillY - 0.08);
    float wRnd2 = hashB(vec2(bi * 1.91 + fi * 13.7, seed * 97.3));
    float isLit2 = step(0.54, wRnd2) * goldenGlow;
    vec3 warmCol2 = mix(vec3(1.0, 0.56, 0.20), vec3(1.0, 0.72, 0.34), fract(wRnd2 * 7.13));
    float lampGrad2 = smoothstep(0.0, 0.32, winV) * (1.0 - 0.42 * smoothstep(0.65, 1.0, winV));
    vec3 paneCol2 = mix(glassDeep, glassSky, winV) * mix(vec3(1.0), litScale, 0.42);
    paneCol2 *= mix(0.76, 1.0, smoothstep(0.0, 0.18, 1.0 - winV)); // ombre légère du linteau en haut du vitrage
    paneCol2 = mix(paneCol2, warmCol2 * 0.42, isLit2 * 0.62);
    c *= 1.0 - 0.18 * shutShadow - 0.16 * sillDrop;
    c = mix(c, creamFill * 1.06, sillBar * 0.90);
    c = mix(c, timber * 0.96 * louver, shut * 0.90);
    c = mix(c, paneCol2, inWin);
    c = mix(c, creamFill * 1.04, clamp(wFrame + muntin * 0.88, 0.0, 1.0));
    float glassMask2 = inWin * (1.0 - clamp(wFrame + muntin, 0.0, 1.0));
    outGlass = glassMask2;
    outEmit = warmCol2 * isLit2 * (0.26 + 0.38 * lampGrad2) * glassMask2;
    return c;
  }

  // --- Styles 0 & 1 : Maison landaise individuelle (0) et École / Mairie / Édifice civique (1) ---
  bool isCivic = bStyle > 0.5;
  float storey = isCivic ? 3.05 : 2.85;
  float floors = max(1.0, floor((h + 0.35) / storey));
  float fi = floor(y / storey);
  if (fi >= floors) return wall;
  float vy = y - fi * storey;
  float usable = L - 1.4;
  if (usable < 0.8) return wall;
  float spacing = isCivic ? 3.55 : 4.6;
  float nWin = max(1.0, floor(usable / spacing + 0.25));
  float pitch = usable / nWin;
  float lu = u - 0.7;
  if (lu < 0.0 || lu > usable) return wall;
  float wi = floor(lu / pitch);
  float cu = lu - (wi + 0.5) * pitch;
  bool doorWall = L >= 5.0 && fract(seed * 31.0 + floor(L) * 0.618) < 0.55;
  float isDoor = (doorWall && fi < 0.5 && abs(wi - floor(mod(seed * 7.0, nWin))) < 0.5) ? 1.0 : 0.0;
  float hw = mix(isCivic ? 0.54 : 0.50, 0.50, isDoor);
  float sillY = mix(fi < 0.5 ? 0.92 : 0.84, 0.0, isDoor);
  float topY = mix(sillY + (isCivic ? 1.42 : 1.25), 2.18, isDoor);
  float inY = step(sillY, vy) * step(vy, topY);
  float inWin = step(abs(cu), hw) * inY;
  float shutter = (1.0 - step(abs(cu), hw)) * step(abs(cu), hw + 0.46) * inY * (1.0 - isDoor);
  float shutShadow = (1.0 - step(abs(cu), hw + 0.46)) * step(abs(cu), hw + 0.54) * inY * (1.0 - isDoor);
  float shutBorder = shutter * (1.0 - step(hw + 0.05, abs(cu)) * step(abs(cu), hw + 0.41) * step(sillY + 0.06, vy) * step(vy, topY - 0.06));
  float louver = mix(1.0, 0.84 + 0.18 * sin(vy * 42.0), slatAA * (1.0 - shutBorder));
  float winV = clamp((vy - sillY) / max(topY - sillY, 0.1), 0.0, 1.0);
  float frame = inWin * (1.0 - step(abs(cu), hw - 0.07) * step(sillY + 0.07, vy) * step(vy, topY - 0.07));
  float muntin = inWin * (1.0 - isDoor) * clamp(step(abs(cu), 0.028) + step(abs(winV - 0.55), 0.032) + (isCivic ? step(abs(winV - 0.27), 0.028) : 0.0), 0.0, 1.0);
  float sillBar = (1.0 - isDoor) * step(abs(cu), hw + 0.08) * step(sillY - 0.08, vy) * step(vy, sillY);
  float sillDrop = (1.0 - isDoor) * step(abs(cu), hw + 0.07) * step(sillY - 0.16, vy) * step(vy, sillY - 0.08);
  vec3 door = srgbB(vec3(0.40, 0.27, 0.18)) * litScale * (0.94 + 0.08 * step(0.16, abs(cu)) * step(abs(cu), 0.36) * step(0.20, winV) * step(winV, 0.86));
  float sk = fract(seed * 13.37);
  vec3 shutCol = isCivic
    ? (sk < 0.72 ? srgbB(vec3(0.58, 0.23, 0.19)) : srgbB(vec3(0.36, 0.46, 0.55))) // rouge basque des écoles ou gris-bleu mairie
    : (sk < 0.34 ? srgbB(vec3(0.55, 0.24, 0.20))
     : sk < 0.60 ? srgbB(vec3(0.30, 0.43, 0.32))
     : sk < 0.80 ? srgbB(vec3(0.42, 0.50, 0.58))
     : sk < 0.92 ? srgbB(vec3(0.47, 0.35, 0.24))
                 : srgbB(vec3(0.91, 0.89, 0.85)));
  float wRnd = hashB(vec2(wi * 1.43 + fi * 17.1, seed * 113.7));
  float isLit = step(0.56, wRnd) * goldenGlow * (1.0 - isDoor);
  vec3 warmCol = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.72, 0.34), fract(wRnd * 9.31));
  float lampGrad = smoothstep(0.0, 0.34, winV) * (1.0 - 0.44 * smoothstep(0.66, 1.0, winV)) * (1.0 - 0.30 * abs(cu) / max(hw, 0.1));
  vec3 paneCol = mix(glassDeep, glassSky, winV) * mix(vec3(1.0), litScale, 0.42);
  paneCol *= mix(0.75, 1.0, smoothstep(0.0, 0.18, 1.0 - winV));
  paneCol = mix(paneCol, warmCol * 0.44, isLit * 0.64);
  vec3 c = wall;
  c *= 1.0 - 0.18 * shutShadow - 0.16 * sillDrop;
  c = mix(c, wall * 1.07, sillBar * 0.92);
  c = mix(c, shutCol * litScale * louver * mix(1.0, 0.92, shutBorder), shutter);
  c = mix(c, mix(paneCol, door, isDoor), inWin);
  c = mix(c, wall * 1.06, clamp(frame + muntin * 0.88, 0.0, 1.0));
  float glassMask = inWin * (1.0 - isDoor) * (1.0 - clamp(frame + muntin, 0.0, 1.0));
  outGlass = glassMask;
  outEmit = warmCol * isLit * (0.28 + 0.40 * lampGrad) * glassMask;
  return c;
}`)
      .replace('#include <map_fragment>', `
vec3 ignWinEmit = vec3(0.0);
float ignGlassMask = 0.0;
float ignMossMask = 0.0;
vec3 tileRoof = srgbB(vec3(0.60, 0.37, 0.26));
vec3 roofCol = tileRoof;
bool isRoof = vWall.z < -0.5;
if (isRoof) {
  if (vWall.z < -2.5) {
    // Flèche d'ardoise / zinc patiné du clocher de l'église Saint-Sauveur
    vec3 slate = srgbB(vec3(0.30, 0.34, 0.39));
    float courseS = smoothstep(0.0, 0.3, fract(vLocalY * 7.0));
    roofCol = slate * (0.90 + 0.14 * courseS);
  } else if (vWall.z < -1.5) {
    // Pans de tuiles canal landaises réalistes : variation chromatique par bâtiment (terre cuite fraîche, ocre chaud, patinée/moussue)
    vec3 avg = photoAtP(vWall.xy, 4.0);
    float al = dot(avg, vec3(0.3, 0.5, 0.2));
    float bH1 = hashB(vWall.xy * 0.37 + vec2(3.1, 7.7));
    float bH2 = hashB(vWall.xy * 0.61 + vec2(19.4, 5.2));
    float bH3 = hashB(vWall.xy * 0.89 + vec2(11.3, 23.9));
    vec3 freshTerra = srgbB(vec3(0.62, 0.36, 0.24));
    vec3 warmOchre  = srgbB(vec3(0.72, 0.50, 0.34));
    vec3 deepSienna = srgbB(vec3(0.49, 0.30, 0.21));
    vec3 weathered  = srgbB(vec3(0.50, 0.42, 0.33));
    vec3 bPalette = mix(freshTerra, warmOchre, smoothstep(0.18, 0.82, bH1));
    bPalette = mix(bPalette, deepSienna, smoothstep(0.55, 1.0, bH2) * 0.58);
    bPalette = mix(bPalette, weathered, smoothstep(0.62, 1.0, bH3) * 0.52);
    // Moduler avec la luminance et la chaleur de l'orthophoto IGN pour rester fidèle au terrain
    vec3 terraPhoto = mix(srgbB(vec3(0.56, 0.34, 0.22)), srgbB(vec3(0.70, 0.47, 0.32)), clamp((al - 0.08) * 5.2, 0.0, 1.0));
    float warm = clamp((avg.r - avg.b) * 5.5, 0.0, 1.0);
    roofCol = mix(bPalette, mix(weathered, terraPhoto, 0.45 + 0.55 * warm), 0.34);
    float macroTileVar = noiseB(vW.xz * 0.32 + vWall.xy * 0.07);
    roofCol *= 0.90 + 0.20 * macroTileVar;

    // Repère orienté selon la pente réelle du pan (vObjN.xz) : colonnes de tuiles canal (~28 cm) & rangs (~44 cm)
    vec2 sXZ = vObjN.xz;
    float sLen = length(sXZ);
    vec2 slopeDir = sLen > 0.04 ? sXZ / sLen : vec2(1.0, 0.0);
    vec2 ridgeDir = vec2(-slopeDir.y, slopeDir.x);
    float uTile = dot(vW.xz, ridgeDir) * 3.55;
    float vTile = dot(vW.xz, slopeDir) * 2.25;
    float aaCol = 1.0 - smoothstep(0.24, 0.78, fwidth(uTile));
    float aaRow = 1.0 - smoothstep(0.24, 0.78, fwidth(vTile));
    vec2 tileId = floor(vec2(uTile, vTile));
    float tRnd1 = hashB(tileId + vWall.xy * 0.13);
    float tRnd2 = hashB(tileId * 1.73 + vec2(19.3, 7.1));
    // Panachage individuel de tuiles (terre cuite vive, ocre blond, brique sombre, tuiles patinées)
    vec3 tShade = mix(srgbB(vec3(0.53, 0.27, 0.17)), srgbB(vec3(0.81, 0.50, 0.31)), tRnd1);
    tShade = mix(tShade, srgbB(vec3(0.72, 0.54, 0.36)), smoothstep(0.62, 1.0, tRnd2) * 0.48);
    tShade = mix(tShade, srgbB(vec3(0.42, 0.36, 0.27)), smoothstep(0.84, 1.0, fract(tRnd1 + tRnd2)) * (0.25 + 0.35 * bH3));
    roofCol = mix(roofCol, mix(roofCol, tShade, 0.62), max(aaCol, aaRow) * 0.92);

    // Galbe doux de la tuile canal (crête ensoleillée + creux nuancé, sans rayures noires)
    float fu = fract(uTile);
    float fv = fract(vTile);
    float flute = 0.84 + 0.25 * sin(fu * 3.14159265);
    // Ombre fine de recouvrement entre rangs successifs
    float lip = mix(0.74, 1.04, smoothstep(0.0, 0.18, fv)) * mix(1.0, 0.90, smoothstep(0.85, 1.0, fv));
    roofCol *= mix(1.0, flute, aaCol * 0.88) * mix(1.0, lip, aaRow * 0.84);

    // Lichen / mousse organique discrète sur les pans anciens ou exposés au nord et près de l'égout
    float northBias = clamp(-vObjN.z * 0.55 + 0.45, 0.0, 1.0);
    float mossNoise = noiseB(vW.xz * 0.46 + vWall.xy * 0.11) * 0.65 + noiseB(vW.xz * 1.45) * 0.35;
    float eaveBand = 1.0 - smoothstep(0.0, 1.35, vRoofRelY);
    float mossAmt = smoothstep(0.56, 0.84, mossNoise + eaveBand * 0.16) * (0.28 + 0.72 * northBias) * smoothstep(0.32, 0.95, bH3);
    roofCol = mix(roofCol, srgbB(vec3(0.37, 0.39, 0.25)), mossAmt * 0.48);
    ignMossMask = mossAmt;

    // Patine sombre réaliste vers l'égout (vRoofRelY == 0 à l'égout, croît vers le faîtage)
    float eavePatina = eaveBand * 0.20;
    roofCol = mix(roofCol, srgbB(vec3(0.38, 0.30, 0.23)), eavePatina);
  } else {
    // Toit-terrasse architectural propre (gravillon clair / membrane zinc, sans placage flou de voitures ou d'ombres photo)
    vec3 avgT = photoAtP(vWall.xy, 5.0);
    float lumT = clamp(dot(avgT, vec3(0.33, 0.50, 0.17)), 0.18, 0.72);
    vec3 terrace = mix(srgbB(vec3(0.54, 0.53, 0.50)), srgbB(vec3(0.70, 0.68, 0.64)), (lumT - 0.18) / 0.54);
    float grain = 0.95 + 0.10 * hashB(floor(vW.xz * 1.6));
    float seamGrid = 1.0 - 0.05 * step(0.94, max(fract(vW.x * 0.18), fract(vW.z * 0.18))) * (1.0 - smoothstep(0.15, 0.5, fwidth(vW.x * 0.18)));
    roofCol = terrace * grain * seamGrid;
  }
}

#ifdef USE_TINTS
if (isRoof && vRof.w > 0.5 && vWall.z > -2.5) {
  // Toit relevé : nuance subtile (38 %) pour conserver la richesse des tuiles canal terre cuite landaises
  float rl = clamp(dot(roofCol, vec3(0.3, 0.5, 0.2)) / 0.19, 0.78, 1.22);
  roofCol = mix(roofCol, srgbB(vRof.rgb) * rl, 0.38);
}
#endif

vec3 nrm = normalize(vObjN);
float wallSun = clamp(dot(nrm, normalize(uSunDir)), 0.0, 1.0);
// Occlusion ambiante de contact au sol + ombre nette sous avant-toit + angles de façades
float contactAO = mix(0.58, 1.0, smoothstep(-0.05, 0.42, vLocalY));
float plinthAO = mix(0.86, 1.0, smoothstep(0.0, 1.55, vLocalY));
float baseAO = contactAO * plinthAO;
float eaveTight = mix(0.56, 1.0, smoothstep(0.0, 0.22, vTopDist));
float eaveSoft = mix(0.84, 1.0, smoothstep(0.12, 0.68, vTopDist));
float eavesAO = eaveTight * eaveSoft;
float edgeDist = min(vWall.x, max(vWall.y - vWall.x, 0.0));
float cornerAO = vWall.y > 1.8 ? mix(0.91, 1.0, smoothstep(0.0, 0.40, edgeDist)) : 1.0;
float bStyle = vWall.z >= 0.0 ? floor(vWall.z + 0.0001) : 0.0;
float bSeed = vWall.z >= 0.0 ? fract(vWall.z) : 0.5;
float pk = fract(bSeed * 7.31);
vec3 plaster = bStyle > 0.5 && bStyle < 1.5
  ? srgbB(pk < 0.72 ? vec3(0.96, 0.95, 0.92) : vec3(0.92, 0.87, 0.76))
  : srgbB(pk < 0.48 ? vec3(0.96, 0.95, 0.91) : pk < 0.82 ? vec3(0.94, 0.90, 0.83) : vec3(0.91, 0.85, 0.74));
#ifdef USE_TINTS
if (vFac.w > 0.5) plaster = mix(plaster, srgbB(vFac.rgb), 0.88);
#endif
// Micro-grain de crépi à la chaux landais + léger soubassement minéral au contact du sol
vec2 pUv = vec2(vWall.x, vLocalY) + vec2(bSeed * 37.1, bSeed * 19.7);
float pMacro = noiseB(pUv * 0.72) - 0.5;
float pFineAA = 1.0 - smoothstep(0.16, 0.68, max(fwidth(vWall.x * 6.5), fwidth(vLocalY * 6.5)));
float pGrain = (noiseB(pUv * 6.5) - 0.5) * 0.65 + (noiseB(pUv * 15.0) - 0.5) * 0.35;
plaster *= 1.0 + pMacro * 0.075 + pGrain * 0.11 * pFineAA;
float dampPlinth = (1.0 - smoothstep(0.0, 0.65, vLocalY)) * 0.14;
plaster = mix(plaster, plaster * vec3(0.84, 0.82, 0.78), dampPlinth);

vec3 shadeTint = mix(vec3(0.84, 0.88, 0.95), vec3(1.04, 1.02, 0.98), wallSun);
vec3 litScale = shadeTint * baseAO * eavesAO * cornerAO;
vec3 wallCol = plaster * litScale;
if (!isRoof && vWall.z >= 0.0) {
  float aa = 1.0 - smoothstep(0.95, 2.25, max(fwidth(vWall.x), fwidth(vLocalY)));
  if (aa > 0.01) {
    float goldenGlow = 1.0 - smoothstep(0.16, 0.38, uSunDir.y);
    float fGlass = 0.0;
    vec3 fEmit = vec3(0.0);
    vec3 facCol = landesFacade(wallCol, vWall.x, vWall.y, vLocalY, vLocalY + vTopDist, bStyle, bSeed, litScale, goldenGlow, fGlass, fEmit);
    wallCol = mix(wallCol, facCol, aa);
    ignGlassMask = fGlass * aa;
    ignWinEmit = fEmit * aa * uBldgGain;
  }
}

diffuseColor.rgb = (isRoof ? roofCol : wallCol) * uBldgGain;
`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.14, ignGlassMask);
roughnessFactor = clamp(roughnessFactor + ignMossMask * 0.12, 0.08, 0.98);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += ignWinEmit;`);
  };

  depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMat.customProgramCacheKey = () => 'ign-bldg-depth-v1';
  depthMat.onBeforeCompile = sh => {
    sh.uniforms.uExag = uniforms.uExag;
    sh.uniforms.uGroundY = { value: groundY };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aGround;\nuniform float uExag, uGroundY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float landScale = 1.0 + (uExag - 1.0) * 0.04;
float bldgScale = 1.0 + (uExag - 1.0) * 0.012;
float yGround = mix(uGroundY, aGround.x * landScale, aGround.y);
transformed.y = yGround + transformed.y * bldgScale;`);
  };
  }

  const mesh = new THREE.Mesh(geo, mat);
  if (depthMat) mesh.customDepthMaterial = depthMat;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  scene.add(mesh);

  const dispose = () => {
    geo.dispose();
    mat.dispose();
    depthMat?.dispose?.();
  };

  return { mesh, dispose };
}

