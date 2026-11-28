import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getSharedDracoLoader } from './landmarks.js';

const mats = new Map();
const mat = color => {
  if (!mats.has(color)) mats.set(color, new T.MeshStandardMaterial({ color, roughness: .48, metalness: .18 }));
  return mats.get(color);
};
function box(g, size, pos, color) {
  const m = new T.Mesh(new T.BoxGeometry(...size), mat(color));
  m.position.set(...pos); m.castShadow = true; g.add(m); return m;
}
function rod(g, a, b, r, color) {
  const av = new T.Vector3(...a), bv = new T.Vector3(...b), d = bv.clone().sub(av);
  const m = new T.Mesh(new T.CylinderGeometry(r, r, d.length(), 8), mat(color));
  m.position.copy(av.add(bv).multiplyScalar(.5));
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  g.add(m); return m;
}

export const GARAGE_CARS = [
  { id: 'cabrio40',   label: 'Sanguinet Cabrio 40 (HD)', file: './models/car_sanguinet_cabrio.glb', len: 4.18, maxMul: 1.08, accelMul: 1.12, audio: 'sport4',   facePlusZ: false },
  { id: 'golf',       label: 'VW Golf R',             file: './models/explorer_car.glb',           len: 4.64, maxMul: 1.00, accelMul: 1.00, audio: 'sport4',   facePlusZ: true },
  { id: 'testarossa', label: 'Ferrari Testarossa 86', file: './models/car_ferrari_testarossa.glb', len: 4.48, maxMul: 1.38, accelMul: 1.34, audio: 'v12',      facePlusZ: true },
  { id: 'f308',       label: 'Ferrari 308 GTS 86',    file: './models/car_ferrari_308.glb',        len: 4.23, maxMul: 1.28, accelMul: 1.28, audio: 'v8',       facePlusZ: true },
  { id: 'aston',      label: 'Aston Martin Vanquish', file: './models/car_aston_vanquish.glb',     len: 4.72, maxMul: 1.35, accelMul: 1.30, audio: 'v12',      facePlusZ: true },
  { id: 'roadster',   label: 'Mercedes Roadster',     file: './models/explorer_roadster.glb',      len: 4.72, maxMul: 1.22, accelMul: 1.22, audio: 'v8',       facePlusZ: true },
  { id: 'w202',       label: 'Mercedes C-Class W202', file: './models/car_mercedes_w202.glb',      len: 4.49, maxMul: 1.06, accelMul: 1.02, audio: 'sport4',   facePlusZ: true },
  { id: 'r32',        label: 'VW Golf R32 Mk4',       file: './models/car_golf_r32.glb',           len: 4.15, maxMul: 1.14, accelMul: 1.16, audio: 'vr6',      facePlusZ: true },
  { id: 'van',        label: 'VW Crafter',            file: './models/explorer_van.glb',           len: 5.90, maxMul: 0.84, accelMul: 0.78, audio: 'diesel',   facePlusZ: true },
  { id: 'golfcart',   label: 'Voiturette Garia',      file: './models/car_golf_cart.glb',          len: 2.42, maxMul: 0.52, accelMul: 0.88, audio: 'electric', facePlusZ: false },
];

function makeWakeTexture() {
  const W = 128, H = 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  for (let y = 0; y < H; y++) {
    const t = y / H;
    const fade = Math.pow(1 - t, 1.35) * Math.min(1, t * 7);
    const spread = 10 + t * 50, cx = W * 0.5;
    for (const dir of [-1, 1]) {
      const g = ctx.createRadialGradient(cx + dir * spread * 0.65, y, 1, cx + dir * spread * 0.65, y, 10 + t * 14);
      g.addColorStop(0, `rgba(245,252,255,${(0.72 * fade).toFixed(3)})`);
      g.addColorStop(1, 'rgba(245,252,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, y - 1, W, 3);
    }
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeCarContactShadowTexture() {
  const W = 256, H = 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Outer soft ambient occlusion skirt
  const outer = ctx.createRadialGradient(W / 2, H / 2, W * 0.12, W / 2, H / 2, W * 0.49);
  outer.addColorStop(0.0, 'rgba(2, 5, 11, 0.84)');
  outer.addColorStop(0.58, 'rgba(2, 5, 11, 0.46)');
  outer.addColorStop(1.0, 'rgba(2, 5, 11, 0.0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, W, H);

  // Deep chassis underbody core
  const padX = W * 0.17, padY = H * 0.11;
  const rw = W - padX * 2, rh = H - padY * 2;
  ctx.save();
  ctx.filter = 'blur(10px)';
  ctx.fillStyle = 'rgba(1, 3, 8, 0.94)';
  ctx.beginPath();
  ctx.roundRect(padX, padY, rw, rh, 30);
  ctx.fill();

  // 4 dense tire contact footprints
  ctx.filter = 'blur(5px)';
  ctx.fillStyle = 'rgba(0, 1, 4, 0.97)';
  const wheels = [
    [W * 0.22, H * 0.24], [W * 0.78, H * 0.24],
    [W * 0.22, H * 0.76], [W * 0.78, H * 0.76],
  ];
  for (const [wx, wy] of wheels) {
    ctx.beginPath();
    ctx.ellipse(wx, wy, 16, 25, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeSoftBlobTexture(rgbaInner, rgbaMid, rgbaOuter) {
  const N = 128;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(N / 2, N / 2, N * 0.04, N / 2, N / 2, N * 0.48);
  g.addColorStop(0, rgbaInner);
  if (rgbaOuter) {
    g.addColorStop(0.38, rgbaMid);
    g.addColorStop(1, rgbaOuter);
  } else {
    g.addColorStop(1, rgbaMid);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, N, N);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// Upgrade standard car paint & glass to true automotive MeshPhysicalMaterial (clearcoat lacquer + crisp reflections)
function upgradeToPhysical(m, overrides) {
  const pm = new T.MeshPhysicalMaterial({
    name: m.name,
    color: m.color.clone(),
    map: m.map,
    normalMap: m.normalMap,
    normalScale: m.normalScale ? m.normalScale.clone() : new T.Vector2(1, 1),
    roughnessMap: m.roughnessMap,
    metalnessMap: m.metalnessMap,
    aoMap: m.aoMap,
    aoMapIntensity: m.aoMapIntensity,
    emissive: m.emissive ? m.emissive.clone() : new T.Color(0x000000),
    emissiveMap: m.emissiveMap,
    emissiveIntensity: m.emissiveIntensity,
    roughness: m.roughness,
    metalness: m.metalness,
    transparent: m.transparent,
    opacity: m.opacity,
    side: m.side,
    ...overrides,
  });
  pm.userData = { ...m.userData };
  return pm;
}

function calibratePBR(obj) {
  const converted = new Map();
  obj.traverse(o => {
    if (!o.isMesh) return;
    const origArr = Array.isArray(o.material) ? o.material : [o.material];
    let isGlassMesh = false;

    const nextArr = origArr.map(m => {
      if (!m || !m.isMeshStandardMaterial) return m;
      const tag = `${m.name || ''} ${o.name || ''}`;
      const isGlass = /glass|window|windshield|vitr/i.test(tag) && !/redglass|orangeglass|taillight|headlight/i.test(tag);
      const isChrome = /chrome|mirror|exhaust|muffler|badge|logo/i.test(tag);
      const isRim = /rim|alloy|hub|brakedisk|disk/i.test(tag);
      const isTire = /tire|tyre|rubber/i.test(tag);
      const isInterior = /interior|seat|leather|dash|console|cabin|steer|carpet|trim_int/i.test(tag);
      const isDashGlow = /dash|screen|display|gauge|speedo|cluster|navi|console|radio|clock/i.test(tag);
      const isTailLight = /redglass|taillight|rear_light|brake_light/i.test(tag);
      const isHeadLight = /headlight|front_light|light_on/i.test(tag);
      const isBodyPaint = !isGlass && !isChrome && !isRim && !isTire && !isInterior && !isTailLight && !isHeadLight
        && (/carpaint|paint|body|chassis_paint|shell|hood|door|fender|roof|ext/i.test(tag)
            || (!m.transparent && m.opacity > 0.95 && m.roughness < 0.52 && (m.color.r + m.color.g + m.color.b) > 0.24));

      if (isGlass) isGlassMesh = true;
      if (converted.has(m)) return converted.get(m);

      let out = m;
      if (isGlass) {
        out = upgradeToPhysical(m, {
          transparent: true,
          opacity: Math.min(m.opacity < 0.92 ? m.opacity : 0.34, 0.40),
          roughness: 0.12,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.10,
          reflectivity: 0.95,
          envMapIntensity: 1.8,
          depthWrite: false,
        });
      } else if (isBodyPaint) {
        out = upgradeToPhysical(m, {
          roughness: Math.max(0.16, Math.min(m.roughness, 0.26)),
          metalness: Math.max(m.metalness, 0.56),
          clearcoat: 1.0,
          clearcoatRoughness: 0.10,
          reflectivity: 0.96,
          envMapIntensity: 1.65,
        });
        out.userData._isBodyPaint = true;
        out.userData._origColor = out.color.clone();
      } else if (isChrome) {
        out.metalness = 0.94;
        out.roughness = 0.14;
        out.envMapIntensity = 1.8;
      } else if (isRim) {
        out.metalness = 0.86;
        out.roughness = 0.20;
        out.envMapIntensity = 2.1;
      } else if (isTire) {
        out.roughness = 0.88;
        out.metalness = 0.05;
        out.envMapIntensity = 0.85;
      } else if (isTailLight) {
        out.userData._isTailLight = true;
        out.emissive = new T.Color('#e11d2a');
        out.emissiveIntensity = 1.1;
        out.roughness = 0.14;
        out.envMapIntensity = 1.8;
      } else if (isHeadLight) {
        out.userData._isHeadLight = true;
        out.emissive = new T.Color('#fff4d6');
        out.emissiveIntensity = 0.9;
        out.roughness = 0.12;
        out.envMapIntensity = 2.0;
      } else {
        if (out.metalness > 0.72) out.metalness = 0.66;
        if (out.roughness < 0.16) out.roughness = 0.22;
        out.envMapIntensity = Math.max(out.envMapIntensity || 1, 1.35);
      }

      if (isInterior && !out.map) {
        const lum = out.color.r * 0.3 + out.color.g * 0.59 + out.color.b * 0.11;
        if (lum < 0.08) out.color.setRGB(0.18, 0.15, 0.13);
      }
      if (isDashGlow) {
        out.userData._isDashGlow = true;
        out.emissive = new T.Color('#1d6f8a');
        out.emissiveIntensity = 0.65;
      }

      converted.set(m, out);
      return out;
    });

    o.material = Array.isArray(o.material) ? nextArr : nextArr[0];
    o.castShadow = !isGlassMesh;
    o.receiveShadow = true;
  });
}

const sharedLoader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());
const modelCache = new Map();

export function paintVehicleGLB(obj, hex) {
  if (!obj) return;
  obj.traverse(o => {
    if (!o.isMesh) return;
    const matsArr = Array.isArray(o.material) ? o.material : [o.material];
    const next = matsArr.map(m => {
      if (!m || !m.isMeshStandardMaterial) return m;
      const tag = `${m.name || ''} ${o.name || ''}`;
      if (/glass|window|vitr|tire|tyre|wheel|rim|rubber|chrome|lamp|light|grille|interior|seat|dash|mirror|brake|exhaust|plate|disk/i.test(tag)) return m;
      if (m.transparent || m.opacity < 0.92) return m;
      if (!m.userData._origColor) m.userData._origColor = m.color.clone();
      const isBodyHint = m.userData._isBodyPaint || /carpaint|paint|body|car|chassis|shell|hood|door|fender|roof|ext/i.test(tag) || (m.roughness < 0.55 && m.color.r + m.color.g + m.color.b > 0.22);
      if (!isBodyHint) return m;
      const cloned = m.userData._paintClone ? m : m.clone();
      cloned.userData._paintClone = true;
      cloned.userData._isBodyPaint = true;
      cloned.userData._origColor = m.userData._origColor.clone();
      if (hex) {
        cloned.color.set(hex);
        cloned.roughness = 0.20;
        cloned.metalness = 0.62;
        if ('clearcoat' in cloned) { cloned.clearcoat = 1.0; cloned.clearcoatRoughness = 0.10; }
      } else {
        cloned.color.copy(cloned.userData._origColor);
      }
      return cloned;
    });
    o.material = Array.isArray(o.material) ? next : next[0];
  });
}

function createDriverAvatar() {
  const drv = new T.Group();
  drv.name = 'DriverAvatar';
  const skinMat = new T.MeshStandardMaterial({ color: '#e4b48c', roughness: 0.62, metalness: 0.02 });
  const shirtMat = new T.MeshStandardMaterial({ color: '#06b6d4', roughness: 0.72, metalness: 0.04 });
  const collarMat = new T.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.75, metalness: 0.02 });
  const hairMat = new T.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.82, metalness: 0.05 });
  const shadesMat = new T.MeshPhysicalMaterial({
    color: '#090d14', roughness: 0.14, metalness: 0.55, clearcoat: 1.0, clearcoatRoughness: 0.12, envMapIntensity: 1.6,
  });

  // Buste + col de chemise Vice City
  const torso = new T.Mesh(new T.CapsuleGeometry(0.145, 0.24, 5, 10), shirtMat);
  torso.scale.set(1.16, 1.0, 0.72);
  torso.position.set(0, 0.22, 0);
  torso.rotation.x = -0.14;
  torso.castShadow = true;

  const collar = new T.Mesh(new T.CylinderGeometry(0.082, 0.11, 0.07, 10), collarMat);
  collar.position.set(0, 0.39, -0.02);

  // Tête inclinée légèrement + chevelure + lunettes aviateur
  const headGrp = new T.Group();
  headGrp.position.set(0, 0.51, -0.04);
  const neck = new T.Mesh(new T.CylinderGeometry(0.048, 0.056, 0.09, 8), skinMat);
  neck.position.set(0, -0.07, 0);
  const head = new T.Mesh(new T.SphereGeometry(0.105, 12, 10), skinMat);
  head.scale.set(0.92, 1.05, 0.98);
  head.castShadow = true;
  const hairTop = new T.Mesh(new T.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairTop.position.set(0, 0.014, -0.01);
  hairTop.rotation.x = -0.18;
  const hairBack = new T.Mesh(new T.BoxGeometry(0.17, 0.10, 0.10), hairMat);
  hairBack.position.set(0, 0.01, -0.055);
  const shadesL = new T.Mesh(new T.BoxGeometry(0.056, 0.034, 0.024), shadesMat);
  shadesL.position.set(-0.038, 0.015, 0.096);
  const shadesR = new T.Mesh(new T.BoxGeometry(0.056, 0.034, 0.024), shadesMat);
  shadesR.position.set(0.038, 0.015, 0.096);
  const bridge = new T.Mesh(new T.BoxGeometry(0.03, 0.01, 0.018), shadesMat);
  bridge.position.set(0, 0.022, 0.098);
  headGrp.add(neck, head, hairTop, hairBack, shadesL, shadesR, bridge);

  // Bras posés vers le volant (+Z)
  const armGeo = new T.CapsuleGeometry(0.042, 0.28, 4, 8);
  armGeo.rotateX(Math.PI * 0.5);
  const armL = new T.Mesh(armGeo, shirtMat);
  armL.position.set(-0.17, 0.31, 0.15);
  armL.rotation.set(0.18, -0.24, 0);
  const armR = new T.Mesh(armGeo, shirtMat);
  armR.position.set(0.17, 0.31, 0.15);
  armR.rotation.set(0.18, 0.24, 0);
  const handGeo = new T.SphereGeometry(0.042, 8, 6);
  const handL = new T.Mesh(handGeo, skinMat);
  handL.position.set(-0.11, 0.27, 0.31);
  const handR = new T.Mesh(handGeo, skinMat);
  handR.position.set(0.11, 0.27, 0.31);

  drv.add(torso, collar, headGrp, armL, armR, handL, handR);
  drv.userData.headGrp = headGrp;
  return drv;
}

export function loadNormalizedGLB(file, targetLen, yOffset = 0, facePlusZ = true) {
  const key = `${file}:${targetLen}:${yOffset}:${facePlusZ}`;
  if (modelCache.has(key)) return modelCache.get(key).then(src => src.clone(true));
  const p = sharedLoader.loadAsync(file).then(gltf => {
    const m = gltf.scene;
    const b0 = new T.Box3().setFromObject(m);
    const s0 = b0.getSize(new T.Vector3());
    const wrap = new T.Group();
    wrap.add(m);
    if (s0.x > s0.z) m.rotation.y = Math.PI * 0.5;
    if (!facePlusZ) m.rotation.y += Math.PI;
    wrap.updateMatrixWorld(true);
    const b1 = new T.Box3().setFromObject(wrap);
    const s1 = b1.getSize(new T.Vector3());
    const sc = targetLen / Math.max(s1.z, s1.x, 0.001);
    wrap.scale.setScalar(sc);
    wrap.updateMatrixWorld(true);
    const b2 = new T.Box3().setFromObject(wrap);
    const c2 = b2.getCenter(new T.Vector3());
    const s2 = b2.getSize(new T.Vector3());
    wrap.position.set(-c2.x, -b2.min.y + yOffset, -c2.z);
    wrap.userData.carSize = { w: s2.x, h: s2.y, l: s2.z };
    calibratePBR(wrap);
    return wrap;
  });
  modelCache.set(key, p);
  return p.then(src => src.clone(true));
}

export function vehicle(kind, color = '#e2b66b', isPlayer = false) {
  const g = new T.Group(); g.userData.wheels = [];
  const wheel = (x, y, z, r, axis = 'x') => {
    const m = new T.Mesh(new T.TorusGeometry(r, .09, 6, 16), mat('#252c30'));
    m.position.set(x, y, z); if (axis === 'x') m.rotation.y = Math.PI / 2;
    g.add(m); g.userData.wheels.push(m);
  };

  if (kind === 'drive') {
    const susp = new T.Group();
    g.add(susp);
    const fallback = new T.Group();
    box(fallback, [1.8, .55, 3.9], [0, .75, 0], color);
    box(fallback, [1.55, .7, 1.95], [0, 1.34, -.25], '#28434b');
    box(fallback, [1.7, .13, 2.15], [0, 1.75, -.25], color);
    for (const x of [-.91, .91]) for (const z of [-1.18, 1.18]) wheel(x, .43, z, .34);
    for (const x of [-.62, .62]) {
      box(fallback, [.4, .16, .08], [x, .85, 1.99], '#fff2c8');
      box(fallback, [.4, .16, .08], [x, .85, -1.99], '#d04438');
    }
    susp.add(fallback);

    if (isPlayer) {
      // Ombre de contact AO haute définition sous le châssis + 4 empreintes de pneus
      const contactShadowMat = new T.MeshBasicMaterial({
        map: makeCarContactShadowTexture(),
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const contactShadow = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI * 0.5), contactShadowMat);
      contactShadow.scale.set(2.55, 1, 5.35);
      contactShadow.position.set(0, 0.025, 0);
      contactShadow.renderOrder = 2;
      g.add(contactShadow);

      // Lumières intérieures de l'habitacle (plafonnier chaud + lueur tableau de bord cyan)
      const cabinLight = new T.PointLight('#ffd294', 2.6, 4.0, 1.4);
      cabinLight.position.set(0, 1.08, -0.08);
      cabinLight.castShadow = false;
      susp.add(cabinLight);

      const dashLight = new T.PointLight('#67e8f9', 1.25, 2.3, 1.6);
      dashLight.position.set(0.24, 0.88, 0.58);
      dashLight.castShadow = false;
      susp.add(dashLight);

      // Plafonnier lumineux + écran planche de bord
      const domeBulbMat = new T.MeshBasicMaterial({
        color: '#ffe8c2', transparent: true, opacity: 0.78, depthWrite: false,
      });
      const domeBulb = new T.Mesh(new T.SphereGeometry(0.085, 10, 8), domeBulbMat);
      domeBulb.scale.set(1.6, 0.45, 1.1);
      domeBulb.position.set(0, 1.18, -0.05);
      susp.add(domeBulb);

      const dashScreenMat = new T.MeshBasicMaterial({
        color: '#38bdf8', transparent: true, opacity: 0.72, depthWrite: false,
      });
      const dashScreen = new T.Mesh(new T.PlaneGeometry(0.42, 0.13), dashScreenMat);
      dashScreen.position.set(0.18, 0.88, 0.62);
      dashScreen.rotation.y = Math.PI;
      susp.add(dashScreen);

      // Halos optiques additifs (feux arrière / frein, phares avant, feux de recul, flammes turbo)
      const redGlowTex = makeSoftBlobTexture('rgba(255,220,210,0.95)', 'rgba(255,28,38,0.65)', 'rgba(255,0,16,0)');
      const warmGlowTex = makeSoftBlobTexture('rgba(255,252,238,0.95)', 'rgba(255,232,170,0.52)', 'rgba(255,210,120,0)');
      const revGlowTex = makeSoftBlobTexture('rgba(255,255,255,0.95)', 'rgba(210,235,255,0.45)', 'rgba(200,225,255,0)');
      const flameTex = makeSoftBlobTexture('rgba(255,250,220,0.95)', 'rgba(56,189,248,0.72)', 'rgba(249,115,22,0)');

      const tailHaloMat = new T.SpriteMaterial({
        map: redGlowTex, transparent: true, opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending,
      });
      const tailHaloL = new T.Sprite(tailHaloMat);
      const tailHaloR = new T.Sprite(tailHaloMat);
      tailHaloL.scale.set(0.75, 0.42, 1);
      tailHaloR.scale.set(0.75, 0.42, 1);
      susp.add(tailHaloL, tailHaloR);

      // Reflet rouge subtil des feux stop sur le bitume derrière la voiture
      const brakeBounceLight = new T.PointLight('#ff2233', 0, 5.2, 1.6);
      brakeBounceLight.castShadow = false;
      susp.add(brakeBounceLight);

      const headHaloMat = new T.SpriteMaterial({
        map: warmGlowTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
      });
      const headHaloL = new T.Sprite(headHaloMat);
      const headHaloR = new T.Sprite(headHaloMat);
      headHaloL.scale.set(0.92, 0.56, 1);
      headHaloR.scale.set(0.92, 0.56, 1);
      susp.add(headHaloL, headHaloR);

      const revHaloMat = new T.SpriteMaterial({
        map: revGlowTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
      });
      const revHaloL = new T.Sprite(revHaloMat);
      const revHaloR = new T.Sprite(revHaloMat);
      revHaloL.scale.set(0.42, 0.28, 1);
      revHaloR.scale.set(0.42, 0.28, 1);
      susp.add(revHaloL, revHaloR);

      // Flammes d'échappement turbo / rétrogradage
      const flameMat = new T.SpriteMaterial({
        map: flameTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
      });
      const flameL = new T.Sprite(flameMat);
      const flameR = new T.Sprite(flameMat);
      flameL.scale.set(0.32, 0.32, 1);
      flameR.scale.set(0.32, 0.32, 1);
      susp.add(flameL, flameR);

      // Faisceau doux au sol (complément des 2 SpotLight 3D)
      const beamMat = new T.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(255,244,210,0.34)', 'rgba(255,244,210,0)'),
        transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
      });
      const beamMesh = new T.Mesh(new T.PlaneGeometry(7.2, 20.0).rotateX(-Math.PI * 0.5), beamMat);
      beamMesh.position.set(0, 0.06, 11.4);
      g.add(beamMesh);

      let activeModel = null;
      let carIdx = 0;
      let paintHex = null;
      let loadToken = 0;
      let interiorLevel = 1.2;
      let lightsOn = false;
      let brakingOn = false;
      let reversingOn = false;
      let flameEnergy = 0;
      let curSize = { w: 1.95, h: 1.45, l: 4.55 };

      const syncLampVisuals = () => {
        const nightBoost = interiorLevel > 1.5 ? 1.0 : 0.65;
        tailHaloMat.opacity = brakingOn ? 0.96 : (lightsOn ? 0.52 * nightBoost : 0.22);
        const s = brakingOn ? 1.05 : (lightsOn ? 0.72 : 0.48);
        tailHaloL.scale.set(s, s * 0.56, 1);
        tailHaloR.scale.set(s, s * 0.56, 1);
        brakeBounceLight.intensity = brakingOn ? 4.2 : (lightsOn ? 1.2 * nightBoost : 0);
        headHaloMat.opacity = lightsOn ? (interiorLevel > 1.5 ? 0.88 : 0.55) : 0;
        revHaloMat.opacity = reversingOn ? 0.85 : 0;

        if (!activeModel) return;
        activeModel.traverse(o => {
          if (!o.isMesh) return;
          const matsArr = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of matsArr) {
            if (!m || !m.userData) continue;
            if (m.userData._isTailLight) m.emissiveIntensity = brakingOn ? 3.8 : (lightsOn ? 1.6 : 0.65);
            if (m.userData._isHeadLight) m.emissiveIntensity = lightsOn ? 3.6 : 0.4;
          }
        });
      };

      const applyInteriorTo = (obj, lvl) => {
        cabinLight.intensity = 2.6 * lvl;
        dashLight.intensity = 1.25 * lvl;
        domeBulbMat.opacity = T.MathUtils.clamp(0.35 + lvl * 0.35, 0.18, 0.92);
        dashScreenMat.opacity = T.MathUtils.clamp(0.3 + lvl * 0.35, 0.15, 0.9);
        contactShadowMat.opacity = lvl > 1.8 ? 0.82 : 0.95;
        if (obj) {
          obj.traverse(o => {
            if (!o.isMesh) return;
            const matsArr = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of matsArr) {
              if (m && m.userData && m.userData._isDashGlow) {
                m.emissiveIntensity = 0.4 + lvl * 0.6;
              }
            }
          });
        }
        syncLampVisuals();
      };

      const fitAccessoriesToCar = sz => {
        curSize = { w: sz?.w || 1.95, h: sz?.h || 1.45, l: sz?.l || 4.55 };
        const { w, h, l } = curSize;
        contactShadow.scale.set(w * 1.34, 1, l * 1.18);
        cabinLight.position.set(0, h * 0.70, -l * 0.03);
        domeBulb.position.set(0, h * 0.78, -l * 0.03);
        dashLight.position.set(w * 0.15, h * 0.54, l * 0.14);
        dashScreen.position.set(w * 0.12, h * 0.56, l * 0.16);

        const rearZ = -l * 0.51;
        const frontZ = l * 0.51;
        const tailY = h * 0.52;
        const headY = h * 0.46;
        tailHaloL.position.set(-w * 0.34, tailY, rearZ);
        tailHaloR.position.set(w * 0.34, tailY, rearZ);
        brakeBounceLight.position.set(0, h * 0.36, rearZ - 0.55);
        revHaloL.position.set(-w * 0.22, tailY * 0.94, rearZ);
        revHaloR.position.set(w * 0.22, tailY * 0.94, rearZ);
        headHaloL.position.set(-w * 0.34, headY, frontZ);
        headHaloR.position.set(w * 0.34, headY, frontZ);
        flameL.position.set(-w * 0.24, h * 0.19, rearZ - 0.16);
        flameR.position.set(w * 0.24, h * 0.19, rearZ - 0.16);
      };

      const OPEN_CARS = new Set(['cabrio40', 'f308', 'roadster', 'golfcart']);
      const driverAvatar = createDriverAvatar();
      driverAvatar.visible = false;
      susp.add(driverAvatar);

      const applyPaintTo = obj => paintVehicleGLB(obj, paintHex);

      const setCarModel = idx => {
        carIdx = ((idx % GARAGE_CARS.length) + GARAGE_CARS.length) % GARAGE_CARS.length;
        const spec = GARAGE_CARS[carIdx];
        const tok = ++loadToken;
        driverAvatar.visible = false;
        loadNormalizedGLB(spec.file, spec.len, 0.035, spec.facePlusZ !== false).then(model => {
          if (tok !== loadToken) return;
          if (activeModel) susp.remove(activeModel);
          activeModel = model;
          collectGlbWheels(activeModel);
          if (paintHex) applyPaintTo(activeModel);
          fitAccessoriesToCar(model.userData?.carSize);
          applyInteriorTo(activeModel, interiorLevel);
          susp.add(model);

          if (OPEN_CARS.has(spec.id)) {
            const sz = model.userData?.carSize || { w: 1.9, h: 1.35, l: 4.3 };
            let steerX = sz.w * 0.20;
            let steerZ = -sz.l * 0.04;
            let steerObj = null;
            model.traverse(o => { if (!steerObj && /steer|volant/i.test(o.name)) steerObj = o; });
            if (steerObj) {
              const sb = new T.Box3().setFromObject(steerObj);
              const sc = sb.getCenter(new T.Vector3());
              if (Math.abs(sc.x) > 0.12 && Math.abs(sc.x) < sz.w * 0.42) steerX = sc.x;
              if (Math.abs(sc.z) < sz.l * 0.35) steerZ = sc.z - 0.32;
            }
            driverAvatar.position.set(steerX, Math.max(0.48, sz.h * 0.45), steerZ);
            driverAvatar.scale.setScalar(1.06);
            driverAvatar.visible = true;
          }

          fallback.visible = false;
          for (const w of g.userData.wheels) w.visible = false;
        }).catch(() => {});
        return spec;
      };
      setCarModel(0);

      let roll = 0, pitch = 0, wheelSpin = 0;
      let glbWheels = null;
      const collectGlbWheels = rootObj => {
        const front = [], all = [];
        rootObj?.traverse(o => {
          if (/^Wheel_(FL|FR|RL|RR)$/i.test(o.name)) {
            all.push(o);
            if (/^Wheel_F/i.test(o.name)) front.push(o);
          }
        });
        glbWheels = all.length ? { front, all } : null;
      };
      g.userData.setCarModel = setCarModel;
      g.userData.setCarPaint = hex => {
        paintHex = hex || null;
        applyPaintTo(activeModel);
      };
      g.userData.getCarIndex = () => carIdx;
      g.userData.getCarSize = () => curSize;
      g.userData.setHeadlights = on => {
        lightsOn = !!on;
        beamMat.opacity = lightsOn ? 0.72 : 0;
        syncLampVisuals();
      };
      g.userData.setInteriorLighting = lvl => {
        interiorLevel = lvl;
        applyInteriorTo(activeModel, lvl);
      };
      g.userData.setBraking = on => {
        const next = !!on;
        if (next !== brakingOn) {
          brakingOn = next;
          syncLampVisuals();
        }
      };
      g.userData.setReversing = on => {
        const next = !!on;
        if (next !== reversingOn) {
          reversingOn = next;
          syncLampVisuals();
        }
      };
      g.userData.triggerExhaustPop = (strength = 1.0) => {
        flameEnergy = Math.max(flameEnergy, strength);
      };
      g.userData.updateSuspension = (dt, speed, steer, braking, boost = false) => {
        const tRoll = T.MathUtils.clamp(-steer * Math.min(1, Math.abs(speed) / 14) * 0.062, -0.082, 0.082);
        const tPitch = T.MathUtils.clamp((braking ? 0.045 : (boost && speed > 5 ? -0.032 : -Math.sign(speed) * 0.014)), -0.045, 0.055);
        const k = Math.min(1, dt * 9.5);
        roll += (tRoll - roll) * k;
        pitch += (tPitch - pitch) * k;
        susp.rotation.z = roll;
        susp.rotation.x = pitch;
        if (driverAvatar.visible) {
          driverAvatar.rotation.z = -steer * 0.14;
          driverAvatar.userData.headGrp.rotation.y = steer * 0.34;
        }

        // Rotation & braquage réel des 4 roues articulées (AnyMachine GLB Wheel_FL/FR/RL/RR)
        if (glbWheels) {
          wheelSpin += (speed / 0.355) * dt;
          for (const wObj of glbWheels.all) wObj.rotation.x = wheelSpin;
          const steerAng = steer * 0.42;
          for (const fw of glbWheels.front) fw.rotation.y = steerAng;
        }

        // Exhaust turbo flame flicker / backfire decay
        if (boost && speed > 11) {
          flameEnergy = Math.max(flameEnergy, 0.42 + Math.random() * 0.25);
        } else {
          flameEnergy = Math.max(0, flameEnergy - dt * 6.5);
        }
        flameMat.opacity = Math.min(0.95, flameEnergy);
        const fs = 0.24 + flameEnergy * 0.34;
        flameL.scale.set(fs, fs, 1);
        flameR.scale.set(fs, fs, 1);
      };
    }
  } else if (kind === 'cycle') {
    wheel(0, .4, -.75, .36); wheel(0, .4, .75, .36);
    for (const [a, b] of [[[0, .4, -.75], [0, .95, -.2]], [[0, .95, -.2], [0, .4, 0]], [[0, .4, 0], [0, .4, -.75]], [[0, .4, 0], [0, 1.05, .5]], [[0, .95, -.2], [0, 1.05, .5]], [[0, 1.05, .5], [0, .4, .75]]]) rod(g, a, b, .035, color);
    box(g, [.25, .1, .35], [0, 1.05, -.2], '#282e30'); rod(g, [-.35, 1.2, .5], [.35, 1.2, .5], .035, '#333c40');
    box(g, [.42, .55, .28], [0, 1.45, -.1], '#d9a75b'); box(g, [.3, .3, .3], [0, 1.9, .08], '#e8c6a6');
  } else if (kind === 'fly') {
    const body = new T.Mesh(new T.SphereGeometry(1, 20, 12), mat('#426971')); body.scale.set(1.5, 1.2, 2.7); body.position.y = 2; g.add(body);
    box(g, [2, 1.15, 1.3], [0, 2.2, 1.6], '#28434b'); rod(g, [0, 2, -1], [0, 2.9, -7], .24, '#dde4d7'); box(g, [.12, 1.6, 1], [0, 3.3, -6.7], '#dde4d7');
    for (const x of [-1.3, 1.3]) { rod(g, [x, .45, -2], [x, .45, 2], .09, '#39454a'); rod(g, [x, .45, 0], [x * .65, 1.5, 0], .08, '#39454a'); }
    const rotor = new T.Group(); rotor.position.y = 3.6; box(rotor, [11, .06, .2], [0, 0, 0], '#293a3d'); box(rotor, [.2, .06, 11], [0, 0, 0], '#293a3d'); g.add(rotor); g.userData.rotor = rotor;
  } else if (kind === 'boat') {
    const hullGrp = new T.Group();
    g.add(hullGrp);
    const hull = new T.Mesh(new T.SphereGeometry(1, 16, 8), mat('#f2e8d2')); hull.scale.set(1.2, .6, 2.8); hull.position.y = .2; hullGrp.add(hull);
    box(hullGrp, [1.9, .16, 4], [0, .55, 0], '#b9956c'); box(hullGrp, [1.5, .55, .2], [0, .9, .3], '#405d65'); box(hullGrp, [.6, .65, .5], [0, .5, -2.6], '#333c40');

    if (isPlayer) {
      const wakeMat = new T.MeshBasicMaterial({ map: makeWakeTexture(), transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
      const wake = new T.Mesh(new T.PlaneGeometry(5.2, 15.0).rotateX(-Math.PI * 0.5).rotateY(Math.PI), wakeMat);
      wake.position.set(0, 0.06, -9.8);
      wake.renderOrder = 3;
      g.add(wake);

      loadNormalizedGLB('./models/explorer_boat.glb', 6.8, -0.25, true).then(model => {
        for (const ch of [...hullGrp.children]) ch.visible = false;
        hullGrp.add(model);
      }).catch(() => {});

      g.userData.updateWake = (dt, speed, steer, sec) => {
        const spd = Math.abs(speed);
        const k = T.MathUtils.clamp((spd - 0.6) / 13, 0, 1);
        wakeMat.opacity = k * 0.85;
        wake.scale.set(0.75 + k * 0.8, 1, 0.45 + k * 1.25);
        wake.position.z = -2.8 - (7.5 * (0.45 + k * 1.25));
        hullGrp.rotation.x += (T.MathUtils.clamp(-speed * 0.008, -0.12, 0.04) - hullGrp.rotation.x) * Math.min(1, dt * 6);
        hullGrp.rotation.z += (-steer * Math.min(1, spd / 10) * 0.14 + Math.cos(sec * 1.8) * 0.018 - hullGrp.rotation.z) * Math.min(1, dt * 6);
      };
    }
  } else {
    box(g, [.5, .65, .3], [0, 1.13, 0], '#d4a76a');
    const head = new T.Mesh(new T.SphereGeometry(.19, 12, 8), mat('#e9c5a2')); head.position.y = 1.68; g.add(head);
    g.userData.legs = [box(g, [.19, .7, .2], [-.14, .42, 0], '#364c56'), box(g, [.19, .7, .2], [.14, .42, 0], '#364c56')];
    box(g, [.16, .62, .18], [-.35, 1.12, 0], '#d4a76a'); box(g, [.16, .62, .18], [.35, 1.12, 0], '#d4a76a');
  }
  return g;
}
