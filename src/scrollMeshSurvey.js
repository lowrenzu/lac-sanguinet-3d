/**
 * Scan topologique filaire réversible au scroll (scroll-mesh-survey) :
 * - Modèle solide PBR parfaitement lisible au repos
 * - Maillage filaire (WireframeGeometry) créé depuis la MÊME géométrie sous le MÊME parent transformé
 * - Bande de front d'onde alpha-blendée autour de uFront (axe normalisé), avec retombée douce au repos
 * - Pilotage bidirectionnel scroll + curseur range accessible + figure SVG compagnon synchronisée
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getSharedDracoLoader } from './landmarks.js';

export const SURVEY_SPECIMENS = [
  {
    id: 'pirogue',
    label: 'Pirogue Âge du Bronze',
    latin: 'Quercus robur · Site de Put-Blanc (CRESS)',
    fig: 'FIG. 01 — PIROGUE N°20 · 6,40 M',
    url: '/models/pirogue_n20_bronze_chene_lod0.glb',
    axis: new THREE.Vector3(1, 0.18, 0).normalize(),
    bandWidth: 0.16,
    fallbackColor: '#6f4e32',
    pitch: 0.22,
  },
  {
    id: 'pin',
    label: 'Pin maritime',
    latin: 'Pinus pinaster · Forêt dunaire de Sanguinet',
    fig: 'FIG. 02 — PINUS PINASTER · H. 18 M',
    url: '/models/pin_maritime_a_lod0.glb',
    axis: new THREE.Vector3(0.15, 1, 0).normalize(),
    bandWidth: 0.18,
    fallbackColor: '#3f5a3e',
    pitch: 0.05,
  },
  {
    id: 'rocher',
    label: 'Bloc d’alios & grès',
    latin: 'Garluche & grès littoral · Rive sud',
    fig: 'FIG. 03 — GARLUCHE · RELEVÉ 3D',
    url: '/models/rocks/rock_boulder_049.glb',
    axis: new THREE.Vector3(0.75, 0.66, 0).normalize(),
    bandWidth: 0.20,
    fallbackColor: '#7a6f5e',
    pitch: 0.12,
  },
];

function createSurveyWireMaterial(minProj, maxProj, axis, bandWidth) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: {
      uFront: { value: 0.5 },
      uMinProj: { value: minProj },
      uMaxProj: { value: maxProj },
      uAxis: { value: axis.clone() },
      uBand: { value: bandWidth },
      uActivity: { value: 0.35 },
      uColorCore: { value: new THREE.Color('#225c4c') },
      uColorCrest: { value: new THREE.Color('#d4a853') },
    },
    vertexShader: `
      uniform vec3 uAxis;
      varying float vProj;
      void main() {
        vProj = dot(position, uAxis);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uFront, uMinProj, uMaxProj, uBand, uActivity;
      uniform vec3 uColorCore, uColorCrest;
      varying float vProj;
      void main() {
        float t = clamp((vProj - uMinProj) / max(uMaxProj - uMinProj, 1e-4), 0.0, 1.0);
        float d = abs(t - uFront);
        float band = 1.0 - smoothstep(0.0, uBand, d);
        float crest = 1.0 - smoothstep(0.0, uBand * 0.28, d);
        float alpha = band * (0.28 + 0.68 * uActivity);
        if (alpha < 0.02) discard;
        vec3 col = mix(uColorCore, uColorCrest, crest);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createScrollMeshSurvey({ canvas, container, reducedMotion = false, onSpecimenChange }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  camera.position.set(0, 1.1, 5.2);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.minPolarAngle = Math.PI * 0.25;
  controls.maxPolarAngle = Math.PI * 0.72;

  scene.add(new THREE.HemisphereLight('#f5f2e6', '#334036', 1.35));
  const key = new THREE.DirectionalLight('#fff4dc', 2.2);
  key.position.set(4.5, 6.0, 5.0);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#7ec5d4', 1.1);
  rim.position.set(-5.0, 2.5, -4.0);
  scene.add(rim);

  const specimenPivot = new THREE.Group();
  scene.add(specimenPivot);

  const loader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());
  const cache = new Map();
  let activeWireMats = [];
  let activeSpecimen = SURVEY_SPECIMENS[0];
  let frontTarget = 0.42;
  let frontCurrent = 0.42;
  let activity = reducedMotion ? 0.15 : 0.45;
  let paused = false;
  let isVisible = true;

  const resize = () => {
    const r = container.getBoundingClientRect();
    const w = Math.max(220, Math.round(r.width));
    const h = Math.max(240, Math.round(r.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  resize();
  new ResizeObserver(resize).observe(container);

  async function buildSpecimenGroup(spec) {
    if (cache.has(spec.id)) return cache.get(spec.id);
    const gltf = await loader.loadAsync(spec.url);
    const wrap = new THREE.Group();
    const wireMats = [];

    // Normaliser l'échelle et le centrage dans un repère commun
    const box0 = new THREE.Box3().setFromObject(gltf.scene);
    const size = box0.getSize(new THREE.Vector3());
    const center = box0.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const normScale = 3.1 / maxDim;

    gltf.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const geo = o.geometry.clone();
      geo.translate(-center.x, -center.y, -center.z);
      geo.scale(normScale, normScale, normScale);
      geo.computeVertexNormals();

      // Mesurer les extrêmes le long de l'axe de scan dans ce même repère
      const pos = geo.attributes.position;
      let minP = Infinity;
      let maxP = -Infinity;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const p = v.dot(spec.axis);
        if (p < minP) minP = p;
        if (p > maxP) maxP = p;
      }

      // Passe 1 : surface solide ombrée lisible au repos
      const srcMat = Array.isArray(o.material) ? o.material[0] : o.material;
      const hasMap = Boolean(srcMat?.map);
      const solidMat = hasMap
        ? srcMat
        : new THREE.MeshStandardMaterial({
            vertexColors: Boolean(geo.attributes.color),
            color: geo.attributes.color ? '#ffffff' : spec.fallbackColor,
            roughness: 0.78,
            metalness: 0.06,
          });
      const solidMesh = new THREE.Mesh(geo, solidMat);

      // Passe 2 : maillage filaire issu de la MÊME géométrie, sous le MÊME parent transformé
      const wireGeo = new THREE.WireframeGeometry(geo);
      const wireMat = createSurveyWireMaterial(minP, maxP, spec.axis, spec.bandWidth);
      const wireLines = new THREE.LineSegments(wireGeo, wireMat);
      wireLines.renderOrder = 2;

      const pair = new THREE.Group();
      pair.add(solidMesh, wireLines);
      wrap.add(pair);
      wireMats.push(wireMat);
    });

    wrap.rotation.x = spec.pitch;
    const entry = { group: wrap, wireMats };
    cache.set(spec.id, entry);
    return entry;
  }

  async function selectSpecimen(id) {
    const spec = SURVEY_SPECIMENS.find(s => s.id === id) || SURVEY_SPECIMENS[0];
    activeSpecimen = spec;
    const entry = await buildSpecimenGroup(spec);
    specimenPivot.clear();
    specimenPivot.add(entry.group);
    activeWireMats = entry.wireMats;
    for (const m of activeWireMats) {
      m.uniforms.uFront.value = frontCurrent;
      m.uniforms.uActivity.value = activity;
    }
    onSpecimenChange?.(spec);
  }

  selectSpecimen(SURVEY_SPECIMENS[0].id).catch(err => console.warn('[ScrollMeshSurvey]', err));

  function setProgress(p, boostActivity = true) {
    const next = THREE.MathUtils.clamp(p, 0, 1);
    if (Math.abs(next - frontTarget) > 0.001 && boostActivity) {
      activity = 1.0;
    }
    frontTarget = next;
    if (reducedMotion) {
      frontCurrent = next;
    }
  }

  let lastT = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    if (!isVisible) return;

    // Retombée douce de l'intensité filaire lorsque le scroll s'arrête
    const baseRest = reducedMotion ? 0.12 : 0.24;
    activity += (baseRest - activity) * (1 - Math.exp(-dt * 2.2));
    frontCurrent += (frontTarget - frontCurrent) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 11));

    for (const m of activeWireMats) {
      m.uniforms.uFront.value = frontCurrent;
      m.uniforms.uActivity.value = activity;
    }

    if (!paused && !reducedMotion) {
      specimenPivot.rotation.y += dt * 0.22;
    }
    controls.update();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);

  const io = new IntersectionObserver(entries => {
    isVisible = entries[0]?.isIntersecting ?? true;
  }, { rootMargin: '120px' });
  io.observe(container);

  return {
    selectSpecimen,
    setProgress,
    setPaused: (v) => { paused = Boolean(v); },
  };
}
