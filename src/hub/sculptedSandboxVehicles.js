// Modèles 3D PBR haute définition pour le Sandbox Multi-Véhicules :
// 1. Hélicoptère Airbus H125 Écureuil panoramique (fuselage lissé Catmull-Rom, verrière cockpit + pilote, Fenestron + disque rotor)
// 2. Vélo Gravel / VTT des Landes + cycliste articulé (roues 29" à rayons + freins à disque, cadre hydroformé, pédalage dynamique)
import * as T from 'three';

function buildLoftedHull(stations, radialSegs = 28, material = null) {
  const curves = {
    z: new T.CatmullRomCurve3(stations.map((s, i) => new T.Vector3(i / (stations.length - 1), s.z, 0))),
    cy: new T.CatmullRomCurve3(stations.map((s, i) => new T.Vector3(i / (stations.length - 1), s.cy, 0))),
    rx: new T.CatmullRomCurve3(stations.map((s, i) => new T.Vector3(i / (stations.length - 1), s.rx, 0))),
    ryTop: new T.CatmullRomCurve3(stations.map((s, i) => new T.Vector3(i / (stations.length - 1), s.ryTop, 0))),
    ryBot: new T.CatmullRomCurve3(stations.map((s, i) => new T.Vector3(i / (stations.length - 1), s.ryBot, 0))),
  };
  const nLong = 28;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= nLong; i++) {
    const u = i / nLong;
    const z = curves.z.getPoint(u).y;
    const cy = curves.cy.getPoint(u).y;
    const rx = Math.max(0.015, curves.rx.getPoint(u).y);
    const ryTop = Math.max(0.015, curves.ryTop.getPoint(u).y);
    const ryBot = Math.max(0.015, curves.ryBot.getPoint(u).y);
    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const th = v * Math.PI * 2;
      const sx = Math.sin(th);
      const sy = Math.cos(th);
      const ry = sy >= 0 ? ryTop : ryBot;
      // Légère forme ovoïde plus flatteuse en cabine
      const x = sx * rx * (1 - 0.06 * sy);
      const y = cy + sy * ry;
      pos.push(x, y, z);
      uvs.push(u, v);
    }
  }
  const stride = radialSegs + 1;
  for (let i = 0; i < nLong; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      idx.push(a, d, b, b, d, c);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

let sharedRotorBlurTex = null;
function makeRotorBlurTex() {
  if (sharedRotorBlurTex) return sharedRotorBlurTex;
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const cx = N / 2;
  const grad = ctx.createRadialGradient(cx, cx, N * 0.08, cx, cx, N * 0.49);
  grad.addColorStop(0.0, 'rgba(226, 242, 255, 0.0)');
  grad.addColorStop(0.28, 'rgba(200, 224, 244, 0.10)');
  grad.addColorStop(0.86, 'rgba(220, 236, 250, 0.16)');
  grad.addColorStop(0.95, 'rgba(250, 204, 21, 0.30)');
  grad.addColorStop(1.0, 'rgba(250, 204, 21, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cx, N * 0.49, 0, Math.PI * 2);
  ctx.fill();
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.userData.shared = true;
  sharedRotorBlurTex = tex;
  return tex;
}

function tubeSegment(points, radius, mat, segs = 14) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  const m = new T.Mesh(new T.TubeGeometry(curve, segs, radius, 8, false), mat);
  m.castShadow = true;
  return m;
}

export function createSculptedHelicopter(pilotFactory = null) {
  const g = new T.Group();
  const bodyRoot = new T.Group();
  g.add(bodyRoot);

  const navyPaint = new T.MeshStandardMaterial({
    color: '#1e3a8a',
    metalness: 0.48,
    roughness: 0.22,
    envMapIntensity: 1.5,
  });
  const whitePaint = new T.MeshStandardMaterial({
    color: '#f4f7fb',
    metalness: 0.12,
    roughness: 0.20,
    envMapIntensity: 1.4,
  });
  const accentCyan = new T.MeshStandardMaterial({
    color: '#1d4ed8',
    emissive: '#1e40af',
    emissiveIntensity: 0.15,
    roughness: 0.26,
    metalness: 0.45,
  });
  const darkMetal = new T.MeshStandardMaterial({
    color: '#24303f',
    metalness: 0.68,
    roughness: 0.34,
  });
  const titanium = new T.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.85,
    roughness: 0.22,
  });
  const glassMat = new T.MeshStandardMaterial({
    color: '#8cc7e8',
    metalness: 0.12,
    roughness: 0.08,
    transparent: true,
    opacity: 0.44,
    side: T.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.6,
  });
  const seatMat = new T.MeshStandardMaterial({ color: '#1b222c', roughness: 0.78, metalness: 0.08 });

  // 1. Coque inférieure + poutre de queue effilée (sans la bulle cockpit supérieure pour voir l'intérieur)
  const lowerHull = buildLoftedHull([
    { z: 3.15,  cy: 0.94, rx: 0.12, ryTop: 0.08, ryBot: 0.10 },
    { z: 2.75,  cy: 1.02, rx: 0.58, ryTop: 0.22, ryBot: 0.28 },
    { z: 2.05,  cy: 1.10, rx: 0.94, ryTop: 0.24, ryBot: 0.42 },
    { z: 1.05,  cy: 1.24, rx: 1.04, ryTop: 0.34, ryBot: 0.52 },
    { z: 0.10,  cy: 1.48, rx: 0.98, ryTop: 0.68, ryBot: 0.68 },
    { z: -0.95, cy: 1.56, rx: 0.74, ryTop: 0.60, ryBot: 0.58 },
    { z: -2.05, cy: 1.66, rx: 0.34, ryTop: 0.32, ryBot: 0.32 },
    { z: -4.20, cy: 1.78, rx: 0.18, ryTop: 0.20, ryBot: 0.20 },
    { z: -6.10, cy: 1.88, rx: 0.11, ryTop: 0.15, ryBot: 0.14 },
  ], 28, whitePaint);
  bodyRoot.add(lowerHull);

  // Bande côtière bleu roi & gris titane courant sur les flancs
  const stripeGeo = new T.BoxGeometry(1.94, 0.20, 2.55);
  const stripe = new T.Mesh(stripeGeo, navyPaint);
  stripe.position.set(0, 1.02, 0.95);
  const tailStripe = new T.Mesh(new T.BoxGeometry(0.38, 0.09, 3.85), accentCyan);
  tailStripe.position.set(0, 1.74, -3.55);
  tailStripe.rotation.x = 0.055;
  bodyRoot.add(stripe, tailStripe);

  // 2. Verrière bulle panoramique teintée + arceaux de cockpit
  const canopy = buildLoftedHull([
    { z: 3.05,  cy: 1.00, rx: 0.20, ryTop: 0.18, ryBot: 0.06 },
    { z: 2.55,  cy: 1.18, rx: 0.66, ryTop: 0.48, ryBot: 0.14 },
    { z: 1.75,  cy: 1.38, rx: 0.96, ryTop: 0.72, ryBot: 0.20 },
    { z: 0.85,  cy: 1.52, rx: 0.98, ryTop: 0.72, ryBot: 0.22 },
    { z: 0.15,  cy: 1.58, rx: 0.92, ryTop: 0.64, ryBot: 0.20 },
  ], 24, glassMat);
  bodyRoot.add(canopy);

  for (const sx of [-0.52, 0.52]) {
    bodyRoot.add(tubeSegment([[sx, 1.14, 2.38], [sx * 1.15, 1.82, 1.62], [sx * 1.05, 2.16, 0.45]], 0.032, darkMetal, 10));
  }

  // 3. Intérieur cockpit (plancher, 2 sièges, console avionique Garmin + pilote)
  const floor = new T.Mesh(new T.BoxGeometry(1.55, 0.08, 1.95), darkMetal);
  floor.position.set(0, 0.98, 1.48);
  bodyRoot.add(floor);
  const seatGeo = new T.BoxGeometry(0.44, 0.66, 0.44);
  for (const sx of [-0.36, 0.36]) {
    const seat = new T.Mesh(seatGeo, seatMat);
    seat.position.set(sx, 1.36, 1.18);
    seat.rotation.x = -0.14;
    bodyRoot.add(seat);
  }
  const consoleBox = new T.Mesh(new T.BoxGeometry(0.38, 0.48, 0.48), darkMetal);
  consoleBox.position.set(0, 1.24, 2.02);
  const avionics = new T.Mesh(
    new T.PlaneGeometry(0.28, 0.18),
    new T.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  avionics.position.set(0, 1.34, 1.77);
  avionics.rotation.y = Math.PI;
  bodyRoot.add(consoleBox, avionics);

  let pilotAvatar = null;
  if (typeof pilotFactory === 'function') {
    pilotAvatar = pilotFactory();
    pilotAvatar.position.set(-0.34, 1.22, 1.32);
    pilotAvatar.scale.setScalar(0.95);
    bodyRoot.add(pilotAvatar);
  }

  // 4. Capot turbine Arriel sur le toit + 2 entrées d'air + tuyère d'échappement
  const cowling = buildLoftedHull([
    { z: 0.72,  cy: 2.02, rx: 0.24, ryTop: 0.18, ryBot: 0.10 },
    { z: 0.15,  cy: 2.08, rx: 0.56, ryTop: 0.38, ryBot: 0.18 },
    { z: -0.95, cy: 2.04, rx: 0.52, ryTop: 0.34, ryBot: 0.18 },
    { z: -1.75, cy: 1.92, rx: 0.28, ryTop: 0.22, ryBot: 0.14 },
  ], 20, whitePaint);
  bodyRoot.add(cowling);

  const intakeGeo = new T.CylinderGeometry(0.13, 0.14, 0.42, 12).rotateX(Math.PI * 0.5);
  for (const sx of [-0.32, 0.32]) {
    const intake = new T.Mesh(intakeGeo, darkMetal);
    intake.position.set(sx, 2.12, 0.22);
    bodyRoot.add(intake);
  }
  const exhaust = new T.Mesh(new T.CylinderGeometry(0.14, 0.18, 0.62, 14).rotateX(Math.PI * 0.45), titanium);
  exhaust.position.set(0, 2.04, -1.78);
  bodyRoot.add(exhaust);

  // 5. Dérive en flèche + stabilisateur horizontal + Fenestron caréné
  const finShape = new T.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(-1.15, 0.05);
  finShape.lineTo(-1.55, 1.32);
  finShape.lineTo(-0.88, 1.36);
  finShape.lineTo(-0.18, 0.34);
  finShape.closePath();
  const finGeo = new T.ExtrudeGeometry(finShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  finGeo.rotateY(Math.PI * 0.5);
  finGeo.translate(-0.06, 1.82, -5.28);
  const fin = new T.Mesh(finGeo, navyPaint);
  fin.castShadow = true;
  bodyRoot.add(fin);

  const stab = new T.Mesh(new T.BoxGeometry(2.05, 0.055, 0.42), whitePaint);
  stab.position.set(0, 1.88, -5.05);
  stab.castShadow = true;
  bodyRoot.add(stab);

  const shroud = new T.Mesh(new T.TorusGeometry(0.46, 0.085, 12, 24).rotateY(Math.PI * 0.5), whitePaint);
  shroud.position.set(0, 2.28, -5.92);
  bodyRoot.add(shroud);

  const tailRotor = new T.Group();
  tailRotor.position.set(0.06, 2.28, -5.92);
  const tBladeGeo = new T.BoxGeometry(0.025, 0.76, 0.08);
  for (let i = 0; i < 4; i++) {
    const b = new T.Mesh(tBladeGeo, darkMetal);
    b.rotation.x = (i / 4) * Math.PI;
    tailRotor.add(b);
  }
  bodyRoot.add(tailRotor);

  // 6. Patins d'atterrissage tubulaires + marchepieds
  const stepGeo = new T.BoxGeometry(0.14, 0.03, 1.35);
  for (const sx of [-1.06, 1.06]) {
    bodyRoot.add(tubeSegment([[sx, 0.24, 2.38], [sx, 0.06, 1.92], [sx, 0.06, -1.65], [sx, 0.14, -1.95]], 0.048, darkMetal, 16));
    bodyRoot.add(tubeSegment([[sx, 0.06, 1.25], [sx * 0.72, 0.86, 1.25]], 0.042, titanium, 8));
    bodyRoot.add(tubeSegment([[sx, 0.06, -0.65], [sx * 0.68, 1.05, -0.65]], 0.042, titanium, 8));
    const step = new T.Mesh(stepGeo, titanium);
    step.position.set(sx * 0.94, 0.36, 1.05);
    bodyRoot.add(step);
  }

  // 7. Mât & Rotor principal tri-pales profilées + disque de flou rotatif
  const mast = new T.Mesh(new T.CylinderGeometry(0.095, 0.125, 0.58, 14), titanium);
  mast.position.set(0, 2.52, -0.20);
  bodyRoot.add(mast);

  const rotor = new T.Group();
  rotor.position.set(0, 2.78, -0.20);
  const hub = new T.Mesh(new T.CylinderGeometry(0.24, 0.24, 0.16, 16), darkMetal);
  rotor.add(hub);

  const bladeGroup = new T.Group();
  const bladeGeo = new T.BoxGeometry(4.85, 0.032, 0.28);
  const tipGeo = new T.BoxGeometry(0.38, 0.036, 0.29);
  const tipMat = new T.MeshBasicMaterial({ color: '#facc15' });
  for (let i = 0; i < 3; i++) {
    const arm = new T.Group();
    arm.rotation.y = (i / 3) * Math.PI * 2;
    const blade = new T.Mesh(bladeGeo, darkMetal);
    blade.position.x = 2.52;
    blade.castShadow = true;
    const tip = new T.Mesh(tipGeo, tipMat);
    tip.position.x = 4.78;
    arm.add(blade, tip);
    bladeGroup.add(arm);
  }
  rotor.add(bladeGroup);

  const blurMat = new T.MeshBasicMaterial({
    map: makeRotorBlurTex(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const blurDisk = new T.Mesh(new T.CircleGeometry(5.0, 36).rotateX(-Math.PI * 0.5), blurMat);
  blurDisk.position.y = 0.01;
  rotor.add(blurDisk);
  bodyRoot.add(rotor);

  // 8. Feux de navigation aéronautiques & strobe anti-collision
  const navGeo = new T.SphereGeometry(0.06, 8, 6);
  const navRed = new T.Mesh(navGeo, new T.MeshBasicMaterial({ color: '#ef4444' }));
  navRed.position.set(-1.02, 1.15, 0.42);
  const navGreen = new T.Mesh(navGeo, new T.MeshBasicMaterial({ color: '#22c55e' }));
  navGreen.position.set(1.02, 1.15, 0.42);
  const strobeMat = new T.MeshBasicMaterial({ color: '#ff3b30' });
  const strobe = new T.Mesh(new T.SphereGeometry(0.075, 8, 6), strobeMat);
  strobe.position.set(0, 3.16, -6.10);
  bodyRoot.add(navRed, navGreen, strobe);

  g.userData.rotor = rotor;
  g.userData.tailRotor = tailRotor;
  let roll = 0, pitch = 0;

  g.userData.updateHeli = (dt, speed = 0, steer = 0, climb = 0, sec = 0) => {
    const rpm = 26 + Math.min(12, Math.abs(speed) * 0.25 + Math.abs(climb) * 4);
    rotor.rotation.y += dt * rpm;
    tailRotor.rotation.x += dt * rpm * 1.9;
    blurMat.opacity = 0.56 + Math.sin(sec * 22) * 0.08;
    strobeMat.color.setHex(((sec * 1.6) % 1) < 0.14 ? 0xffffff : 0xdc2626);

    // Assiette aérodynamique réaliste : piqué en avant à l'accélération, roulis en virage
    const targetPitch = T.MathUtils.clamp(speed * 0.0055, -0.24, 0.22);
    const targetRoll = T.MathUtils.clamp(-steer * (0.28 + Math.min(0.18, Math.abs(speed) * 0.004)), -0.42, 0.42);
    const k = Math.min(1, dt * 6.5);
    pitch += (targetPitch - pitch) * k;
    roll += (targetRoll - roll) * k;
    bodyRoot.rotation.set(pitch, 0, roll, 'YXZ');
    bodyRoot.position.y = Math.sin(sec * 3.1) * 0.04;
    if (pilotAvatar?.userData?.headGrp) {
      pilotAvatar.userData.headGrp.rotation.y = steer * 0.35;
    }
  };

  return g;
}

export function createSculptedBicycle(color = '#475569') {
  const g = new T.Group();
  const leanRoot = new T.Group();
  g.add(leanRoot);

  const frameMat = new T.MeshStandardMaterial({
    color: color || '#475569',
    metalness: 0.62,
    roughness: 0.24,
    envMapIntensity: 1.5,
  });
  const carbonMat = new T.MeshStandardMaterial({ color: '#1a2029', metalness: 0.45, roughness: 0.48 });
  const alloyMat = new T.MeshStandardMaterial({ color: '#b4c0ce', metalness: 0.88, roughness: 0.24 });
  const tireMat = new T.MeshStandardMaterial({ color: '#16191e', roughness: 0.85, metalness: 0.05 });

  // 1. Roues 29" détaillées avec jante, pneu, disque et 16 rayons
  const wheels = [];
  const wheelY = 0.37;
  const tireGeo = new T.TorusGeometry(0.34, 0.036, 10, 28).rotateY(Math.PI * 0.5);
  const rimGeo = new T.TorusGeometry(0.305, 0.016, 8, 28).rotateY(Math.PI * 0.5);
  const hubGeo = new T.CylinderGeometry(0.032, 0.032, 0.11, 12).rotateZ(Math.PI * 0.5);
  const rotorDiscGeo = new T.CylinderGeometry(0.11, 0.11, 0.008, 16).rotateZ(Math.PI * 0.5);
  const spokeGeo = new T.CylinderGeometry(0.0035, 0.0035, 0.60, 5);
  for (const wz of [-0.58, 0.58]) {
    const wGrp = new T.Group();
    wGrp.position.set(0, wheelY, wz);
    const tire = new T.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new T.Mesh(rimGeo, carbonMat);
    const hub = new T.Mesh(hubGeo, alloyMat);
    const rotorDisc = new T.Mesh(rotorDiscGeo, alloyMat);
    rotorDisc.position.x = 0.042;
    wGrp.add(tire, rim, hub, rotorDisc);

    for (let i = 0; i < 8; i++) {
      const sp = new T.Mesh(spokeGeo, alloyMat);
      sp.rotation.x = (i / 8) * Math.PI;
      wGrp.add(sp);
    }
    leanRoot.add(wGrp);
    wheels.push(wGrp);
  }

  // 2. Cadre diamant hydroformé + fourche + cintre + selle
  const bb = [0, 0.33, -0.06];
  const seatTop = [0, 0.94, -0.24];
  const headTop = [0, 0.92, 0.36];
  const headBot = [0, 0.74, 0.42];
  const rearAx = [0, wheelY, -0.58];
  const frontAx = [0, wheelY, 0.58];

  leanRoot.add(
    tubeSegment([bb, headBot], 0.026, frameMat, 8),
    tubeSegment([seatTop, headTop], 0.022, frameMat, 8),
    tubeSegment([bb, seatTop], 0.022, frameMat, 8),
    tubeSegment([headTop, headBot], 0.028, frameMat, 6),
    tubeSegment([bb, [0.05, wheelY, -0.58]], 0.016, frameMat, 6),
    tubeSegment([bb, [-0.05, wheelY, -0.58]], 0.016, frameMat, 6),
    tubeSegment([seatTop, [0.04, wheelY, -0.58]], 0.014, frameMat, 6),
    tubeSegment([seatTop, [-0.04, wheelY, -0.58]], 0.014, frameMat, 6),
    tubeSegment([headBot, [0.048, frontAx[1], frontAx[2]]], 0.018, carbonMat, 6),
    tubeSegment([headBot, [-0.048, frontAx[1], frontAx[2]]], 0.018, carbonMat, 6),
  );

  // Potence, cintre & selle
  leanRoot.add(tubeSegment([headTop, [0, 1.04, 0.39], [0, 1.04, 0.45]], 0.016, carbonMat, 6));
  const bar = tubeSegment([[-0.30, 1.03, 0.44], [-0.12, 1.04, 0.46], [0.12, 1.04, 0.46], [0.30, 1.03, 0.44]], 0.014, carbonMat, 8);
  leanRoot.add(bar);

  const saddle = new T.Mesh(new T.BoxGeometry(0.14, 0.045, 0.28), carbonMat);
  saddle.position.set(0, 1.02, -0.27);
  leanRoot.add(tubeSegment([seatTop, [0, 1.00, -0.26]], 0.015, alloyMat, 4), saddle);

  // Phare avant LED & feu rouge arrière
  const headLed = new T.Mesh(new T.SphereGeometry(0.028, 8, 6), new T.MeshBasicMaterial({ color: '#e0f2fe' }));
  headLed.position.set(0, 1.03, 0.49);
  const tailLed = new T.Mesh(new T.BoxGeometry(0.032, 0.024, 0.02), new T.MeshBasicMaterial({ color: '#ef4444' }));
  tailLed.position.set(0, 0.97, -0.34);
  leanRoot.add(headLed, tailLed);

  // 3. Pédalier & Cycliste 3D articulé
  const crank = new T.Group();
  crank.position.set(...bb);
  const chainring = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.014, 16).rotateZ(Math.PI * 0.5), alloyMat);
  crank.add(chainring);
  leanRoot.add(crank);

  const jerseyMat = new T.MeshStandardMaterial({ color: '#3f5248', roughness: 0.72, metalness: 0.04 });
  const shortMat = new T.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78 });
  const skinMat = new T.MeshStandardMaterial({ color: '#e2b997', roughness: 0.60 });
  const helmetMat = new T.MeshStandardMaterial({ color: '#334155', roughness: 0.24, metalness: 0.2, envMapIntensity: 1.3 });

  const rider = new T.Group();
  const torso = new T.Mesh(new T.CapsuleGeometry(0.115, 0.30, 8, 14), jerseyMat);
  torso.position.set(0, 1.24, -0.06);
  torso.rotation.x = 0.62;
  torso.scale.set(1.22, 1.0, 0.72);
  torso.castShadow = true;
  const shoulders = new T.Mesh(new T.CapsuleGeometry(0.085, 0.24, 5, 8).rotateZ(Math.PI * 0.5), jerseyMat);
  shoulders.position.set(0, 1.38, 0.06);
  shoulders.castShadow = true;
  rider.add(torso, shoulders);

  const headGrp = new T.Group();
  headGrp.position.set(0, 1.54, 0.12);
  const head = new T.Mesh(new T.SphereGeometry(0.10, 12, 10), skinMat);
  const helmet = new T.Mesh(new T.SphereGeometry(0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), helmetMat);
  helmet.position.set(0, 0.015, -0.01);
  helmet.scale.set(0.95, 0.88, 1.24);
  const visor = new T.Mesh(new T.BoxGeometry(0.16, 0.018, 0.08), helmetMat);
  visor.position.set(0, 0.04, 0.085);
  const glasses = new T.Mesh(new T.BoxGeometry(0.145, 0.032, 0.055), new T.MeshStandardMaterial({ color: '#0f172a', metalness: 0.85, roughness: 0.12 }));
  glasses.position.set(0, -0.01, 0.088);
  headGrp.add(head, helmet, visor, glasses);
  rider.add(headGrp);

  for (const sx of [-0.16, 0.16]) {
    rider.add(tubeSegment([[sx, 1.37, 0.06], [sx * 1.35, 1.18, 0.24], [sx * 1.55, 1.04, 0.44]], 0.036, jerseyMat, 6));
  }

  const legPivots = [];
  const thighGeo = new T.CapsuleGeometry(0.052, 0.28, 5, 8);
  const calfGeo = new T.CapsuleGeometry(0.040, 0.28, 5, 8);
  const shoeGeo = new T.BoxGeometry(0.08, 0.06, 0.19);
  for (const sx of [-0.10, 0.10]) {
    const legGrp = new T.Group();
    legGrp.position.set(sx, 1.06, -0.22);
    const thigh = new T.Mesh(thighGeo, shortMat);
    thigh.position.set(0, -0.17, 0.10);
    thigh.rotation.x = -0.52;
    const calf = new T.Mesh(calfGeo, skinMat);
    calf.position.set(0, -0.44, 0.14);
    calf.rotation.x = 0.22;
    const shoe = new T.Mesh(shoeGeo, carbonMat);
    shoe.position.set(0, -0.62, 0.16);
    legGrp.add(thigh, calf, shoe);
    rider.add(legGrp);
    legPivots.push(legGrp);
  }
  leanRoot.add(rider);

  g.userData.wheels = wheels;
  let pedalPhase = 0;
  let leanAngle = 0;

  g.userData.updateCycle = (dt, speed = 0, steer = 0) => {
    for (const w of wheels) w.rotation.x += (speed / wheelY) * dt;
    pedalPhase += (speed * 1.55) * dt;
    crank.rotation.x = pedalPhase;
    legPivots[0].rotation.x = Math.sin(pedalPhase) * 0.34;
    legPivots[1].rotation.x = Math.sin(pedalPhase + Math.PI) * 0.34;

    const targetLean = T.MathUtils.clamp(-steer * Math.min(1, Math.abs(speed) / 8) * 0.32, -0.35, 0.35);
    leanAngle += (targetLean - leanAngle) * Math.min(1, dt * 8);
    leanRoot.rotation.z = leanAngle;
    headGrp.rotation.y = steer * 0.28;
  };

  return g;
}
