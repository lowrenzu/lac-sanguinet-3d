/**
 * Vallée vivante de la Gourgue (woodland-chapter-cameras) :
 * - Un seul monde 3D seedé et un seul WebGLRenderer Three.js r187
 * - Champ de hauteur unifié autour du méandre de la rivière Gourgue
 * - Forêt instanciée à partir des .glb Draco existants + trouée non plantée vers la crête brumeuse
 * - 3 poses caméra (Hero méandre / Chapitre clairière / Footer canopée) pilotées par le scroll,
 *   amorties en secondes, avec snap sur deep link, pause hors viewport et pose fixe reduced-motion.
 */
import * as THREE from 'three';
import { createSharedGltfLoader } from './landmarks.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Axe sinueux de la rivière Gourgue
export function creekCenterX(z) {
  return Math.sin(z * 0.022) * 11.5 + Math.cos(z * 0.047 + 0.6) * 4.2;
}

// Champ de hauteur unifié : utilisé pour le terrain, les racines d'arbres, rochers, fougères et caméras
export function sampleValleyY(x, z) {
  const cx = creekCenterX(z);
  const d = Math.abs(x - cx);
  // Lit creusé de la Gourgue + berges sableuses + dunes boisées latérales
  const channel = -2.35 * Math.exp(-(d * d) / (8.5 * 8.5));
  const banks = Math.min(18, Math.pow(Math.max(0, d - 6.5) * 0.145, 1.55) * 2.35);
  const undul =
    Math.sin(x * 0.045 + z * 0.032) * 1.15 +
    Math.cos(x * 0.092 - z * 0.068) * 0.48;
  // Crête lointaine au fond de la vallée (derrière la trouée non plantée)
  const ridge = z < -125 ? Math.min(34, ((-125 - z) * 0.28) * (0.75 + 0.35 * Math.sin(x * 0.035 + 1.1))) : 0;
  return channel + banks + undul * THREE.MathUtils.smoothstep(d, 3.5, 16) + ridge;
}

export const CHAPTER_POSES = [
  {
    id: 'hero',
    label: 'I · Le Méandre',
    eye: new THREE.Vector3(4.2, 4.4, 52),
    target: new THREE.Vector3(-2.0, 2.2, -4),
    fov: 42,
    fogDensity: 0.0074,
  },
  {
    id: 'clairiere',
    label: 'II · La Clairière',
    eye: new THREE.Vector3(-20.5, 8.2, 10),
    target: new THREE.Vector3(7.5, 4.0, -34),
    fov: 46,
    fogDensity: 0.0086,
  },
  {
    id: 'horizon',
    label: 'III · La Canopée',
    eye: new THREE.Vector3(16.0, 26.5, -24),
    target: new THREE.Vector3(-5.0, 9.5, -148),
    fov: 50,
    fogDensity: 0.0064,
  },
];

function createSkyDome() {
  const geo = new THREE.SphereGeometry(360, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#0c2229') },
      uMid: { value: new THREE.Color('#274746') },
      uHorizon: { value: new THREE.Color('#b6a57c') },
      uSunDir: { value: new THREE.Vector3(-0.32, 0.24, -0.91).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop, uMid, uHorizon, uSunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
        col = mix(col, uTop, smoothstep(0.20, 0.72, h));
        float sun = pow(max(dot(normalize(vDir), uSunDir), 0.0), 18.0);
        col += vec3(1.0, 0.84, 0.56) * sun * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function createValleyTerrain() {
  const W = 280;
  const D = 320;
  const segX = 120;
  const segZ = 140;
  const geo = new THREE.PlaneGeometry(W, D, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -52);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBed = new THREE.Color('#132420');
  const cSand = new THREE.Color('#b7a47d');
  const cMoss = new THREE.Color('#2c4432');
  const cRidge = new THREE.Color('#243933');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleValleyY(x, z);
    pos.setY(i, y);

    if (y < -0.55) {
      tmp.copy(cBed);
    } else if (y < 0.75) {
      tmp.lerpColors(cBed, cSand, THREE.MathUtils.smoothstep(y, -0.55, 0.75));
    } else if (z < -125) {
      tmp.lerpColors(cMoss, cRidge, THREE.MathUtils.smoothstep(-z, 125, 190));
    } else {
      tmp.lerpColors(cSand, cMoss, THREE.MathUtils.smoothstep(y, 0.65, 3.6));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function createCreekWater() {
  const geo = new THREE.PlaneGeometry(58, 290, 56, 130);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.32, -45);
  const pos = geo.attributes.position;
  const depthAttr = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const x = pos.getX(i) + creekCenterX(z);
    pos.setX(i, x);
    const groundY = sampleValleyY(x, z);
    depthAttr[i] = Math.max(0, -0.32 - groundY);
  }
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depthAttr, 1));
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.32, 0.24, -0.91).normalize() },
      uFogColor: { value: new THREE.Color('#1c3330') },
      uFogDensity: { value: 0.0074 },
    },
    vertexShader: `
      attribute float aDepth;
      varying float vDepth;
      varying vec3 vWorldPos;
      void main() {
        vDepth = aDepth;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime, uFogDensity;
      uniform vec3 uSunDir, uFogColor;
      varying float vDepth;
      varying vec3 vWorldPos;
      void main() {
        if (vDepth <= 0.01) discard;
        vec3 V = normalize(cameraPosition - vWorldPos);
        float r1 = sin(vWorldPos.z * 0.85 - uTime * 1.15 + vWorldPos.x * 0.45);
        float r2 = cos(vWorldPos.x * 1.35 + uTime * 0.78 - vWorldPos.z * 0.55);
        vec3 N = normalize(vec3((r1 + r2) * 0.032, 1.0, (r1 - r2) * 0.028));
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        vec3 shallow = vec3(0.16, 0.36, 0.35);
        vec3 deep = vec3(0.05, 0.14, 0.17);
        vec3 skyRefl = vec3(0.58, 0.65, 0.58);
        vec3 col = mix(shallow, deep, smoothstep(0.15, 1.85, vDepth));
        col = mix(col, skyRefl, clamp(fresnel * 0.72, 0.0, 0.78));
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        col += vec3(1.0, 0.88, 0.64) * spec * 0.72;
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        float shoreAlpha = smoothstep(0.01, 0.24, vDepth);
        gl_FragColor = vec4(col, shoreAlpha * 0.90);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), mat };
}

export function createWoodlandValley({ canvas, reducedMotion = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2('#1c3330', CHAPTER_POSES[0].fogDensity);
  scene.fog = fog;
  scene.add(createSkyDome());

  const hemi = new THREE.HemisphereLight('#d6e6db', '#1d2b22', 1.05);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffe4b5', 2.4);
  sun.position.set(-48, 38, -110);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 260;
  sun.shadow.camera.left = -85;
  sun.shadow.camera.right = 85;
  sun.shadow.camera.top = 75;
  sun.shadow.camera.bottom = -75;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.4, 520);
  camera.position.copy(CHAPTER_POSES[0].eye);
  const currentTarget = CHAPTER_POSES[0].target.clone();
  camera.lookAt(currentTarget);

  scene.add(createValleyTerrain());
  const water = createCreekWater();
  scene.add(water.mesh);

  // Peuplement instancié à partir des vrais modèles Draco optimisés
  const loader = createSharedGltfLoader();
  const loadGeo = async (url) => {
    const gltf = await loader.loadAsync(url);
    let found = null;
    gltf.scene.traverse(o => { if (!found && o.isMesh) found = o; });
    if (!found) return null;
    const g = found.geometry.clone();
    g.computeBoundingBox();
    return { geo: g, mat: found.material };
  };

  const rnd = mulberry32(20261128);
  const dummy = new THREE.Object3D();

  const populateForest = async () => {
    const { getPackLakeshoreAssets } = await import('./foliageTreeUpgrade.js');
    const [pinA, pinB, pinC, chene, rock, fougere, roseaux, packLake] = await Promise.all([
      loadGeo('/models/pin_maritime_a_lod0.glb'),
      loadGeo('/models/pin_maritime_b_lod0.glb'),
      loadGeo('/models/pin_maritime_c_lod0.glb'),
      loadGeo('/models/chene_lod0.glb'),
      loadGeo('/models/rocks/rock_boulder_049.glb'),
      loadGeo('/models/fougere_aigle.glb'),
      loadGeo('/models/roseaux.glb'),
      getPackLakeshoreAssets().catch(() => null),
    ]);

    const placeGroup = (asset, spots, useVertexMat = true) => {
      if (!asset || !spots.length) return;
      const mat = useVertexMat
        ? new THREE.MeshStandardMaterial({
            vertexColors: Boolean(asset.geo.attributes.color),
            color: asset.geo.attributes.color ? '#ffffff' : '#3a543c',
            roughness: 0.88,
            metalness: 0.02,
          })
        : asset.mat;
      const inst = new THREE.InstancedMesh(asset.geo, mat, spots.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      const minY = asset.geo.boundingBox ? asset.geo.boundingBox.min.y : 0;
      spots.forEach((s, i) => {
        dummy.position.set(s.x, s.y - minY * s.sy - 0.12, s.z);
        dummy.rotation.set(s.rx || 0, s.ry || 0, s.rz || 0);
        dummy.scale.set(s.sx, s.sy, s.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      scene.add(inst);
    };

    const pinSpots = [[], [], []];
    const oakSpots = [];
    const fernSpots = [];
    const reedSpots = [];
    const rockSpots = [];

    // 260 arbres : berges + forêt, en préservant une trouée non plantée entre z = -98 et -132 pour le brouillard
    for (let i = 0; i < 290; i++) {
      const z = 58 - rnd() * 215;
      if (z < -96 && z > -132) continue; // trouée atmosphérique avant la crête lointaine
      const cx = creekCenterX(z);
      const side = rnd() < 0.5 ? -1 : 1;
      const dist = 7.8 + Math.pow(rnd(), 0.72) * 86;
      const x = cx + side * dist;
      // Garder la ligne de vue de la clairière (Pose 2) dégagée
      if (z > -24 && z < 16 && x > -24 && x < 2) continue;
      const y = sampleValleyY(x, z);
      const s = 0.78 + rnd() * 0.72;
      const spot = {
        x, y, z,
        sx: s * (0.9 + rnd() * 0.25),
        sy: s * (0.88 + rnd() * 0.34),
        sz: s * (0.9 + rnd() * 0.25),
        rx: (rnd() - 0.5) * 0.06,
        ry: rnd() * Math.PI * 2,
        rz: (rnd() - 0.5) * 0.06,
      };
      if (dist < 18 && rnd() < 0.28) oakSpots.push(spot);
      else pinSpots[i % 3].push(spot);
    }

    // Fougères & roseaux au ras des berges
    for (let i = 0; i < 140; i++) {
      const z = 54 - rnd() * 140;
      const cx = creekCenterX(z);
      const side = rnd() < 0.5 ? -1 : 1;
      const d = 5.2 + rnd() * 14;
      const x = cx + side * d;
      const y = sampleValleyY(x, z);
      if (y < -0.45) continue;
      const s = 0.7 + rnd() * 0.75;
      if (y < 0.6) reedSpots.push({ x, y, z, sx: s, sy: s * 1.1, sz: s, ry: rnd() * Math.PI * 2 });
      else fernSpots.push({ x, y, z, sx: s, sy: s, sz: s, ry: rnd() * Math.PI * 2 });
    }

    // Rochers de berge
    for (let i = 0; i < 28; i++) {
      const z = 48 - rnd() * 115;
      const cx = creekCenterX(z);
      const x = cx + (rnd() < 0.5 ? -1 : 1) * (5.5 + rnd() * 6.5);
      const y = sampleValleyY(x, z);
      const s = 0.55 + rnd() * 0.95;
      rockSpots.push({ x, y, z, sx: s, sy: s * 0.78, sz: s * 0.92, ry: rnd() * Math.PI * 2 });
    }

    placeGroup(pinA, pinSpots[0]);
    placeGroup(pinB, pinSpots[1]);
    placeGroup(pinC, pinSpots[2]);
    placeGroup(chene, oakSpots);
    if (packLake?.fern) placeGroup(packLake.fern, fernSpots, false);
    else placeGroup(fougere, fernSpots);
    if (packLake?.cattail) placeGroup(packLake.cattail, reedSpots, false);
    else placeGroup(roseaux, reedSpots);
    placeGroup(rock, rockSpots, false);
  };
  populateForest().catch(err => console.warn('[WoodlandValley]', err));

  // Chorégraphie caméra par chapitres (0..2)
  const desiredEye = CHAPTER_POSES[0].eye.clone();
  const desiredTarget = CHAPTER_POSES[0].target.clone();
  let desiredFov = CHAPTER_POSES[0].fov;
  let desiredFog = CHAPTER_POSES[0].fogDensity;
  let paused = false;
  let visible = true;
  let elapsed = 0;

  function setChapterProgress(p, snap = false) {
    const clamped = THREE.MathUtils.clamp(p, 0, CHAPTER_POSES.length - 1);
    const i0 = Math.floor(clamped);
    const i1 = Math.min(CHAPTER_POSES.length - 1, i0 + 1);
    const frac = clamped - i0;
    const ease = frac * frac * (3 - 2 * frac);
    const a = CHAPTER_POSES[i0];
    const b = CHAPTER_POSES[i1];
    desiredEye.lerpVectors(a.eye, b.eye, ease);
    desiredTarget.lerpVectors(a.target, b.target, ease);
    desiredFov = THREE.MathUtils.lerp(a.fov, b.fov, ease);
    desiredFog = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, ease);
    if (snap || reducedMotion) {
      camera.position.copy(desiredEye);
      currentTarget.copy(desiredTarget);
      camera.fov = desiredFov;
      camera.updateProjectionMatrix();
      fog.density = desiredFog;
      water.mat.uniforms.uFogDensity.value = desiredFog;
      camera.lookAt(currentTarget);
      renderer.render(scene, camera);
    }
  }

  let lastT = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    if (!visible) return;

    if (!paused && !reducedMotion) {
      elapsed += dt;
      water.mat.uniforms.uTime.value = elapsed;
    }

    const alpha = reducedMotion ? 1 : 1 - Math.exp(-dt / 0.34);
    camera.position.lerp(desiredEye, alpha);
    currentTarget.lerp(desiredTarget, alpha);
    if (Math.abs(camera.fov - desiredFov) > 0.02) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov, alpha);
      camera.updateProjectionMatrix();
    }
    fog.density = THREE.MathUtils.lerp(fog.density, desiredFog, alpha);
    water.mat.uniforms.uFogDensity.value = fog.density;
    camera.lookAt(currentTarget);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  return {
    setChapterProgress,
    setPaused: (v) => { paused = Boolean(v); },
    setVisible: (v) => { visible = Boolean(v); },
  };
}
