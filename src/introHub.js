// Hub 3D filaire allégé (0 requête réseau) : affiche le lac entier en filaire (subdiv ×2),
// met en surbrillance 3D toutes les zones accessibles (LAKE_ZONES) et permet de survoler/cliquer
// directement sur le lac pour choisir soit le Lac entier (Express), soit une zone dédiée.
import * as THREE from 'three';
import {
  getDecodedGrid, createShorelineContour,
  GRID_MIN_X, GRID_MIN_Z, GRID_STEP, GNX, GNZ, DEPTH_STOPS,
} from './loadingWireframe.js';
import { LAKE_ZONES } from './lakeZones.js';

// Poids réseau estimés pour guider le visiteur sur Internet
export const ZONE_WEIGHTS = {
  lac: { express: '1,9 Mo', hd: '+15 Mo HD après la crue', tag: 'Intro complète · Filaire → Crue → HD' },
  gourgue: { express: '2,1 Mo', hd: 'Sites archéo 3D inclus', tag: 'Maquette 3D · 4,2 × 1,7 km' },
  baie: { express: '4,8 Mo', hd: 'LiDAR 3 m + 3 ports', tag: 'Maquette 3D · 2,9 × 1,9 km' },
  caton: { express: '2,6 Mo', hd: 'Plage & kiosque photo-fidèles', tag: 'Maquette 3D · 960 × 480 m' },
  beaurivage: { express: '2,4 Mo', hd: 'Port, digue & roselières', tag: 'Maquette 3D · 680 × 420 m' },
  pavillon: { express: '2,4 Mo', hd: 'Halte, pontons & plage', tag: 'Maquette 3D · 680 × 420 m' },
  estey: { express: '2,5 Mo', hd: 'Port de l\'Estey & piquets', tag: 'Maquette 3D · 720 × 440 m' },
  navarrosse: { express: '2,6 Mo', hd: 'Écluse, port & plages', tag: 'Maquette 3D · 800 × 500 m' },
  ispe: { express: '2,5 Mo', hd: 'Port d\'Ispe & mouillages', tag: 'Maquette 3D · 800 × 500 m' },
  cazaux: { express: '2,3 Mo', hd: 'Halte nautique & plage', tag: 'Maquette 3D · 880 × 520 m' },
};

const BOX_ZONES_SORTED = LAKE_ZONES
  .filter(z => z.box)
  .toSorted((a, b) => (a.box.len * a.box.wid) - (b.box.len * b.box.wid));

function isPointInZoneBox(wx, wz, box, pad = 90) {
  const dx = wx - box.cx, dz = wz - box.cz;
  const ct = Math.cos(box.theta || 0), st = Math.sin(box.theta || 0);
  const u = dx * ct + dz * st;
  const v = -dx * st + dz * ct;
  return Math.abs(u) <= box.len * 0.5 + pad && Math.abs(v) <= box.wid * 0.5 + pad;
}

export function createIntroHub({ canvas, onHoverZone, onSelectZone }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setClearColor('#060f1a', 1);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, 1, 20, 60000);
  const target = new THREE.Vector3(200, -140, -150);

  // Lac 3D low-poly ultra-léger pendant le chargement (~2 000 triangles seulement, pas de 225 m -> < 0,1 ms/image)
  const { dep, sdf } = getDecodedGrid();
  const stopCols = DEPTH_STOPS.map(([d, hex]) => [d, new THREE.Color(hex)]);
  const tmpC = new THREE.Color(), tintC = new THREE.Color('#38bdf8');
  const depthCol = d => {
    if (d <= stopCols[0][0]) return tmpC.copy(stopCols[0][1]);
    for (let i = 1; i < stopCols.length; i++) {
      if (d <= stopCols[i][0]) {
        const t = (d - stopCols[i - 1][0]) / (stopCols[i][0] - stopCols[i - 1][0]);
        return tmpC.copy(stopCols[i - 1][1]).lerp(stopCols[i][1], t);
      }
    }
    return tmpC.copy(stopCols[stopCols.length - 1][1]);
  };

  const LP_STEP = 3; // 1 point sur 3 (225 m) -> ~1 100 sommets, ~2 000 triangles low-poly
  const lnx = Math.floor((GNX - 1) / LP_STEP) + 1;
  const lnz = Math.floor((GNZ - 1) / LP_STEP) + 1;
  const vIdx = new Int32Array(lnx * lnz).fill(-1);
  const used = [];
  const idx = [];
  const srcK = (li, lj) => Math.min(lj * LP_STEP, GNZ - 1) * GNX + Math.min(li * LP_STEP, GNX - 1);
  const isWet = (li, lj) => { const k = srcK(li, lj); return sdf[k] > -45 && dep[k] > 0.02; };
  const getV = (li, lj) => {
    const lk = lj * lnx + li;
    if (vIdx[lk] === -1) { vIdx[lk] = used.length; used.push(srcK(li, lj)); }
    return vIdx[lk];
  };
  for (let j = 0; j < lnz - 1; j++) {
    for (let i = 0; i < lnx - 1; i++) {
      const w00 = isWet(i, j), w10 = isWet(i + 1, j), w01 = isWet(i, j + 1), w11 = isWet(i + 1, j + 1);
      if (w00 && w10 && w01) idx.push(getV(i, j), getV(i, j + 1), getV(i + 1, j));
      if (w10 && w11 && w01) idx.push(getV(i + 1, j), getV(i, j + 1), getV(i + 1, j + 1));
    }
  }
  const posArr = new Float32Array(used.length * 3);
  const colArr = new Float32Array(used.length * 3);
  for (let v = 0; v < used.length; v++) {
    const k = used[v], i = k % GNX, j = (k / GNX) | 0;
    const d = dep[k];
    posArr[v * 3] = GRID_MIN_X + i * GRID_STEP;
    posArr[v * 3 + 1] = -d; // mis à l'échelle par lakeMesh.scale.y = exag (zéro upload VBO !)
    posArr[v * 3 + 2] = GRID_MIN_Z + j * GRID_STEP;
    const c = depthCol(d).lerp(tintC, 0.30);
    colArr[v * 3] = c.r; colArr[v * 3 + 1] = c.g; colArr[v * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  geo.setIndex(idx);

  const TARGET_EXAG = 14;
  const uniforms = {
    uExag: { value: 2.0 },
    uTime: { value: 0 },
    uProgress: { value: 0.16 },
    uExit: { value: 0 },
    uFocusCenter: { value: new THREE.Vector2(0, 0) },
    uFocusHalf: { value: new THREE.Vector2(0, 0) },
    uFocusRot: { value: new THREE.Vector2(1, 0) },
    uFocusMode: { value: 0 },
  };
  const lakeRig = new THREE.Group();
  lakeRig.name = 'lakeRig';
  scene.add(lakeRig);

  const lakeMat = new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, opacity: 0.82 });
  const lakeMesh = new THREE.Mesh(geo, lakeMat);
  lakeMesh.name = 'lakeMesh';
  lakeMesh.scale.y = 0.5;
  lakeRig.add(lakeMesh);

  // Nœuds bathymétriques lumineux (effet scan LiDAR ultra-léger : même BufferGeometry, 0 coût géométrique)
  const nodesMat = new THREE.PointsMaterial({
    color: '#7dd3fc', size: 42, sizeAttenuation: true, transparent: true, opacity: 0.42, depthWrite: false,
  });
  const nodesPts = new THREE.Points(geo, nodesMat);
  nodesPts.name = 'lakeNodes';
  nodesPts.scale.y = 0.5;
  lakeRig.add(nodesPts);

  const { line: shoreLine, geo: shoreGeo, mat: shoreMat } = createShorelineContour(3);
  shoreLine.name = 'shoreLine';
  lakeRig.add(shoreLine);

  // Système natif three.js r187 (AnimationMixer + AnimationClip + KeyframeTrack + Timer)
  const mixer = new THREE.AnimationMixer(lakeRig);
  const timer = new THREE.Timer();
  timer.connect(document);

  // Clip 1 : déploiement initial du relief 3D (LoopOnce, InterpolateSmooth)
  const riseTrack = new THREE.NumberKeyframeTrack(
    'lakeMesh.scale[y]',
    [0, 0.35, 1.15],
    [0.5, TARGET_EXAG * 1.14, TARGET_EXAG],
    THREE.InterpolateSmooth
  );
  const nodesRiseTrack = new THREE.NumberKeyframeTrack(
    'lakeNodes.scale[y]',
    [0, 0.35, 1.15],
    [0.5, TARGET_EXAG * 1.14, TARGET_EXAG],
    THREE.InterpolateSmooth
  );
  const riseClip = new THREE.AnimationClip('LakeRise', 1.15, [riseTrack, nodesRiseTrack]);
  const riseAction = mixer.clipAction(riseClip);
  riseAction.setLoop(THREE.LoopOnce, 1);
  riseAction.clampWhenFinished = true;
  riseAction.play();

  // Clip 2 : respiration verticale douce (le lac reste fixe en rotation -> raccord 1:1 sans saut avec introSequence.js)
  const breathTrack = new THREE.NumberKeyframeTrack(
    'lakeRig.position[y]',
    [0, 3, 6],
    [0, 32, 0],
    THREE.InterpolateSmooth
  );
  const breathClip = new THREE.AnimationClip('LakeBreath', 6, [breathTrack]);
  const breathAction = mixer.clipAction(breathClip);
  breathAction.setLoop(THREE.LoopRepeat, Infinity).play();

  const disposables = [nodesMat, shoreGeo, shoreMat];
  const dataTex = { dispose() {} };
  const rampTex = { dispose() {} };
  const zoneGroup = new THREE.Group();
  const zoneVisuals = new Map();
  const ringMat = { opacity: 0 };

  // ---------- Interactions : orbite + raycast sur les zones 3D
  const raycaster = new THREE.Raycaster();
  const hitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPt = new THREE.Vector3();
  const ndc = new THREE.Vector2();

  let hoveredId = null;
  let selectedId = 'lac';
  let userYaw = 0, userPitch = 0, targetYaw = 0, targetPitch = 0;
  let dragging = false, moved = false, downX = 0, downY = 0;
  let targetProg = 0.22, dispProg = 0.16;
  let exitStart = 0, zoomZone = null, frozen = false, disposed = false;
  let offsetX = 0, offsetY = 0, effectiveAspect = 1.6;
  let prevAz = 0.08, curVelAz = 0.05;
  const startMs = performance.now();

  const updateViewport = () => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    effectiveAspect = w / h;
    offsetX = 0;
    offsetY = h * 0.04;
    cam.setViewOffset(w, h, offsetX, offsetY, w, h);
    cam.updateProjectionMatrix();
  };
  updateViewport();
  window.addEventListener('resize', updateViewport);

  const pickZoneAt = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, cam);
    if (!raycaster.ray.intersectPlane(hitPlane, hitPt)) return null;
    for (const z of BOX_ZONES_SORTED) {
      if (isPointInZoneBox(hitPt.x, hitPt.z, z.box, 95)) return z;
    }
    return null;
  };

  const setHovered = id => {
    if (hoveredId === id) return;
    hoveredId = id;
    canvas.style.cursor = dragging ? 'grabbing' : (id ? 'pointer' : 'grab');
    const z = LAKE_ZONES.find(item => item.id === id) || null;
    if (z && z.box) {
      uniforms.uFocusCenter.value.set(z.box.cx, z.box.cz);
      uniforms.uFocusHalf.value.set(z.box.len * 0.5, z.box.wid * 0.5);
      uniforms.uFocusRot.value.set(Math.cos(z.box.theta || 0), Math.sin(z.box.theta || 0));
      uniforms.uFocusMode.value = 1;
    } else {
      uniforms.uFocusMode.value = 0;
    }
    if (onHoverZone) onHoverZone(z);
  };

  const onDown = e => {
    if (e.button !== 0 || exitStart) return;
    dragging = true;
    moved = false;
    downX = e.clientX;
    downY = e.clientY;
    canvas.style.cursor = 'grabbing';
  };
  const onMove = e => {
    if (exitStart) return;
    if (dragging) {
      const dx = e.clientX - downX, dy = e.clientY - downY;
      if (Math.hypot(dx, dy) > 4) moved = true;
      downX = e.clientX;
      downY = e.clientY;
      targetYaw -= dx * 0.0042;
      targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.0032, -0.22, 0.45);
      return;
    }
    const z = pickZoneAt(e.clientX, e.clientY);
    setHovered(z ? z.id : null);
  };
  const onUp = e => {
    if (!dragging) return;
    dragging = false;
    canvas.style.cursor = hoveredId ? 'pointer' : 'grab';
    if (!moved && !exitStart) {
      const z = pickZoneAt(e.clientX, e.clientY);
      if (z) {
        selectedId = z.id;
        if (onSelectZone) onSelectZone(z);
      }
    }
  };

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  const renderFrame = now => {
    if (frozen || disposed) return;
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.033);
    const sec = (now - startMs) / 1000;

    // Évaluation native three.js des clips (LakeRise + LakeIdleOrbit + LakeBreath)
    mixer.update(dt);

    dispProg += (targetProg - dispProg) * 0.10;
    const exitT = exitStart ? Math.min(1, (now - exitStart) / 420) : 0;
    const exitSmooth = exitT * exitT * (3 - 2 * exitT);
    const introEase = 1 - Math.pow(1 - Math.min(1, sec / 1.1), 3);

    uniforms.uTime.value = sec;
    uniforms.uProgress.value = dispProg;
    uniforms.uExit.value = exitSmooth;
    uniforms.uExag.value = lakeMesh.scale.y;
    lakeMat.opacity = (0.58 + 0.28 * dispProg) * (1 - exitSmooth * 0.72);
    nodesMat.opacity = (0.30 + 0.22 * (0.5 + 0.5 * Math.sin(sec * 2.2))) * introEase * (1 - exitSmooth);
    shoreMat.opacity = (0.78 + 0.14 * Math.sin(sec * 1.8)) * introEase * (1 - exitSmooth);

    userYaw += (targetYaw - userYaw) * 0.08;
    userPitch += (targetPitch - userPitch) * 0.08;

    const aspectFit = Math.max(1, 1.38 / Math.max(effectiveAspect, 0.5));
    const baseRadius = 13400 * aspectFit;
    let radius = baseRadius * (1.06 - 0.06 * introEase) * (1 - 0.08 * exitSmooth);
    // Orbite caméra douce et continue : getCameraState() transmet exactement cet angle + élan à introSequence.js (zéro saut)
    const orbitAz = 0.08 + Math.sin(sec * 0.28) * 0.18 + exitSmooth * 0.14 + userYaw;
    const elev = THREE.MathUtils.clamp(0.47 + Math.sin(sec * 0.34) * 0.022 + userPitch, 0.25, 1.15);

    if (zoomZone && zoomZone.box) {
      target.lerp(new THREE.Vector3(zoomZone.box.cx, 0, zoomZone.box.cz), 0.10);
      radius *= (1 - 0.55 * exitSmooth);
    }

    curVelAz = THREE.MathUtils.clamp((orbitAz - prevAz) / Math.max(dt, 0.001), -0.45, 0.45);
    prevAz = orbitAz;

    cam.position.set(
      target.x + Math.sin(orbitAz) * Math.cos(elev) * radius,
      target.y + Math.sin(elev) * radius,
      target.z + Math.cos(orbitAz) * Math.cos(elev) * radius
    );
    cam.lookAt(target);
    renderer.render(scene, cam);
  };
  renderer.setAnimationLoop(renderFrame);

  return {
    setHovered,
    setSelected(id) { selectedId = id; },
    setProgress(v) { targetProg = Math.max(targetProg, THREE.MathUtils.clamp(v, 0, 1)); },
    accelerateExit(zone = null) {
      zoomZone = zone;
      if (!exitStart) exitStart = performance.now();
      targetProg = 1;
    },
    getCameraState() {
      return {
        pos: cam.position.clone(),
        target: target.clone(),
        fov: cam.fov,
        exag: uniforms.uExag.value,
        offsetX,
        offsetY,
        velAz: curVelAz,
      };
    },
    freeze() {
      if (frozen || disposed) return;
      mixer.stopAllAction();
      lakeRig.rotation.y = 0;
      lakeRig.position.y = 0;
      uniforms.uExag.value = TARGET_EXAG;
      lakeMesh.scale.y = TARGET_EXAG;
      nodesPts.visible = false;
      shoreLine.visible = false;
      renderer.render(scene, cam);
      frozen = true;
      renderer.setAnimationLoop(null);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      mixer.stopAllAction();
      mixer.uncacheRoot(lakeRig);
      renderer.setAnimationLoop(null);
      timer.dispose();
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', updateViewport);
      geo.dispose();
      lakeMat.dispose();
      dataTex.dispose();
      rampTex.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
