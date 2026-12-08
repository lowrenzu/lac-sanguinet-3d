// Prototype isolé (intro_lab.html) du démarrage ultra-rapide sur Internet :
// 1) Hub 3D filaire allégé (0 requête) avec les 10 zones en surbrillance cliquables
// 2) Chargement Express (~1,9 Mo grâce à ortho_wide_preview.webp 123 Ko) avec simulateur de débit Fibre/4G/4G faible
// 3) Enchaînement cinématique : filaire → vrai lac 3D → explosion/crue de remplissage (60 ips)
// 4) Streaming HD différé APRÈS la crue (remplacement live de l'ortho 123 Ko → 6,1 Mo, Sanguinet HD, Ports HD, 5 m)
import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';   // IBM Plex Sans + Geist Mono embarquées localement (design.md § Texte)
import './buttonSystem.css';
import './uiTest.js';
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { createEnvironment, PRESETS } from './environment.js';
import {
  buildSurroundGroundGeo, createGroundMaterial,
  createLakebedMaterial, createLakeWaterMaterial,
} from './lakeTerrainShaders.js';
import { gunzipIfNeeded, GZ_DATA_RE } from './maquettePerf.js';
import { LAKE_ZONES } from './lakeZones.js';
import { createIntroHub, ZONE_WEIGHTS } from './introHub.js';

const $ = id => document.getElementById(id);
const nf = (v, d = 1) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

// ---------- Simulateur de débit réseau (octets/s ; 0 = illimité local/fibre)
let simBytesPerSec = 0;
const simBtns = [...document.querySelectorAll('[data-speed]')];
const setSimSpeed = bps => {
  simBytesPerSec = bps;
  for (const b of simBtns) b.classList.toggle('active', Number(b.dataset.speed) === bps);
};
for (const b of simBtns) b.addEventListener('click', () => setSimSpeed(Number(b.dataset.speed)));

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function fetchSimulated(url, onBytes) {
  const gz = GZ_DATA_RE.test(url) && typeof DecompressionStream !== 'undefined';
  let r = gz ? await fetch(`${url}.gz`) : null;
  if (!r || !r.ok) r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const rawBuf = new Uint8Array(await r.arrayBuffer());
  const wireLen = Number(r.headers.get('content-length')) || rawBuf.length;
  // Si le serveur a déjà décompressé un .gz (Content-Encoding: gzip), estime la taille réseau réelle
  const total = (gz && rawBuf.length > 100_000 && wireLen === rawBuf.length && rawBuf[0] !== 0x1f)
    ? Math.round(rawBuf.length * 0.21)
    : wireLen;

  if (simBytesPerSec > 0) {
    // Découpe le transfert en tranches réalistes de ~64 Ko pour simuler le vrai débit Internet
    const chunk = Math.max(16384, Math.min(131072, Math.round(simBytesPerSec * 0.08)));
    let sent = 0;
    while (sent < total) {
      const n = Math.min(chunk, total - sent);
      await sleep((n / simBytesPerSec) * 1000);
      sent += n;
      if (onBytes) onBytes(n);
    }
  } else {
    if (onBytes) onBytes(total);
  }
  const bytes = await gunzipIfNeeded(rawBuf);
  return new Response(bytes);
}

const loadBitmapSim = (name, onBytes) => fetchSimulated(`/data/${name}.webp`, onBytes)
  .then(r => r.blob())
  .then(b => createImageBitmap(new Blob([b], { type: 'image/webp' })));

// ---------- Interface du Hub 3D
const hubEl = $('hub');
const hubCanvas = $('hub-canvas');
const zoneChipsEl = $('zone-chips');
const cardName = $('zc-name');
const cardMeta = $('zc-meta');
const cardWeight = $('zc-weight');
const btnLaunch = $('btn-launch');
const expBar = $('exp-fill');
const expStat = $('exp-stat');
const stageHud = $('stage-hud');
const hdToast = $('hd-toast');
const hdListEl = $('hd-list');

let activeZone = LAKE_ZONES[0];
const chipEls = new Map();

const renderZoneCard = z => {
  const target = z || activeZone;
  const w = ZONE_WEIGHTS[target.id] || ZONE_WEIGHTS.lac;
  cardName.textContent = target.name;
  cardMeta.textContent = `${target.sub} · ${w.tag}`;
  cardWeight.textContent = `${w.express} (${w.hd})`;
  btnLaunch.textContent = target.id === 'lac'
    ? 'Lancer le Lac entier (Filaire → Crue → HD)'
    : `Ouvrir ${target.short} (${w.express})`;
};

for (const z of LAKE_ZONES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'zchip' + (z.id === 'lac' ? ' active' : '');
  b.textContent = z.short;
  b.addEventListener('pointerenter', () => { hub.setHovered(z.id); renderZoneCard(z); });
  b.addEventListener('pointerleave', () => { hub.setHovered(null); renderZoneCard(activeZone); });
  b.addEventListener('click', () => {
    activeZone = z;
    for (const [id, el] of chipEls) el.classList.toggle('active', id === z.id);
    hub.setSelected(z.id);
    renderZoneCard(z);
  });
  zoneChipsEl.appendChild(b);
  chipEls.set(z.id, b);
}

let launchStarted = false;
const hub = createIntroHub({
  canvas: hubCanvas,
  onHoverZone: z => renderZoneCard(z || activeZone),
  onSelectZone: z => {
    activeZone = z;
    for (const [id, el] of chipEls) el.classList.toggle('active', id === z.id);
    renderZoneCard(z);
    if (z.id !== 'lac') launchSelectedZone();
  },
});
renderZoneCard(activeZone);

// ---------- Préchargement Express (~1,9 Mo) dès l'ouverture du Hub
const EXPRESS_EST_BYTES = 1_900_000;
let expressGot = 0;
let expressReady = false;
let expressData = null;
const expressStartMs = performance.now();

const bumpExpress = n => {
  expressGot += n;
  const frac = Math.min(0.99, expressGot / Math.max(EXPRESS_EST_BYTES, expressGot * 1.02));
  expBar.style.transform = `scaleX(${frac.toFixed(4)})`;
  hub.setProgress(0.18 + frac * 0.80);
  expStat.textContent = `Pack Express : ${nf(expressGot / 1e6, 2)} Mo`;
};

const expressPromise = Promise.all([
  fetchSimulated('/data/lake.json', bumpExpress).then(r => r.json()),
  fetchSimulated('/data/depth_u16.bin', bumpExpress).then(r => r.arrayBuffer()),
  fetchSimulated('/data/sdf_i16.bin', bumpExpress).then(r => r.arrayBuffer()),
  fetchSimulated('/data/relief_u16.bin', bumpExpress).then(r => r.arrayBuffer()),
  fetchSimulated('/data/ortho_wide.json', bumpExpress).then(r => r.json()),
  fetchSimulated('/data/ortho_sanguinet.json', bumpExpress).then(r => r.json()),
  fetchSimulated('/data/ortho_ports.json', bumpExpress).then(r => r.json()),
  loadBitmapSim('ortho_wide_preview', bumpExpress),
]).then(res => {
  expressReady = true;
  expressData = res;
  const elapsedS = (performance.now() - expressStartMs) / 1000;
  expBar.style.transform = 'scaleX(1)';
  hub.setProgress(1);
  expStat.textContent = `Pack Express prêt · ${nf(expressGot / 1e6, 2)} Mo en ${nf(elapsedS, 1)} s`;
  btnLaunch.classList.add('ready');
  return res;
});

// ---------- Lancement selon la zone choisie
async function launchSelectedZone() {
  if (launchStarted) return;
  launchStarted = true;

  if (activeZone.id !== 'lac') {
    hub.accelerateExit(activeZone);
    btnLaunch.disabled = true;
    btnLaunch.textContent = `Ouverture de ${activeZone.short}…`;
    await sleep(420);
    window.location.href = activeZone.href;
    return;
  }

  btnLaunch.disabled = true;
  if (!expressReady) {
    btnLaunch.textContent = 'Finalisation du pack Express…';
    await expressPromise;
  }

  hub.accelerateExit(null);
  await sleep(160);
  const wireState = hub.getCameraState();
  hub.freeze();
  await startRealLakeSequence(expressData, wireState);
}

btnLaunch.addEventListener('click', launchSelectedZone);
window.addEventListener('keydown', e => {
  if (!launchStarted && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    launchSelectedZone();
  }
});

// ---------- Scène 3D réelle : Acte I (Filaire → Vrai lac) → Actes II-III (Crue) → Acte IV (HD différé)
async function startRealLakeSequence(
  [meta, rawBuf, sdfBuf, reliefBuf, wideMeta, sangMeta, portsMeta, orthoPreviewBmp],
  wireState
) {
  const raw = new Uint16Array(rawBuf);
  const sdf = new Int16Array(sdfBuf);
  const reliefRaw = new Uint16Array(reliefBuf);
  const { nx, nz, cell, xmin, zmin, scale } = meta;
  const W = (nx - 1) * cell, D = (nz - 1) * cell;
  const EXAG = 14;
  const DRY_DELTA = -21.8;

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  document.body.insertBefore(renderer.domElement, hubEl);

  const scene = new THREE.Scene();
  const studioBg = new THREE.Color('#060f1a');
  scene.background = studioBg;
  scene.fog = new THREE.FogExp2('#060f1a', 0);

  const cam = new THREE.PerspectiveCamera(wireState.fov || 40, window.innerWidth / window.innerHeight, 10, 95000);
  const ctl = new MapControls(cam, renderer.domElement);
  Object.assign(ctl, {
    enableDamping: true, dampingFactor: 0.07, screenSpacePanning: false, zoomToCursor: true,
    maxPolarAngle: Math.PI * 0.492, minDistance: 120, maxDistance: 24000,
  });

  // Rampe profondeur officielle (design.md § Profondeur)
  const DMAX = 22;
  const DEPTH_STOPS = [
    [0.0, '#ede0b2'], [0.7, '#b5e3cc'], [1.6, '#58c7cb'], [3.0, '#229ac2'],
    [5.5, '#126da8'], [9.0, '#0a4886'], [14.0, '#062b5f'], [22.0, '#03122c'],
  ];
  const rc = document.createElement('canvas');
  rc.width = 256; rc.height = 1;
  const rx = rc.getContext('2d');
  const grd = rx.createLinearGradient(0, 0, 256, 0);
  for (const [d, c] of DEPTH_STOPS) grd.addColorStop(d / DMAX, c);
  rx.fillStyle = grd; rx.fillRect(0, 0, 256, 1);
  const rampTex = new THREE.CanvasTexture(rc);
  rampTex.colorSpace = THREE.SRGBColorSpace;

  // Texture GPU bathymétrie + SDF (10 m au démarrage → passera en 5 m en Acte IV)
  const makeGridDataTex = (rArr, sArr, gnx, gnz, gScale) => {
    const buf = new Uint16Array(gnx * gnz * 2);
    for (let k = 0; k < gnx * gnz; k++) {
      buf[2 * k] = THREE.DataUtils.toHalfFloat(rArr[k] / gScale);
      buf[2 * k + 1] = THREE.DataUtils.toHalfFloat(sArr[k] / 10);
    }
    const t = new THREE.DataTexture(buf, gnx, gnz, THREE.RGFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const dataTex = makeGridDataTex(raw, sdf, nx, nz, scale);

  // Ortho initiale = preview 123 Ko (sera remplacée live par 6,1 Mo après la crue !)
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const makeOrthoTex = bmp => {
    const t = new THREE.Texture(bmp);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, maxAniso);
    t.needsUpdate = true;
    return t;
  };
  const emptyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  emptyTex.needsUpdate = true;
  const zeroMaskTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  zeroMaskTex.needsUpdate = true;
  const neutralNoise = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  neutralNoise.wrapS = neutralNoise.wrapT = THREE.RepeatWrapping;
  neutralNoise.needsUpdate = true;
  const gourgueTex = new THREE.DataTexture(new Uint16Array([0]), 1, 1, THREE.RedFormat, THREE.HalfFloatType);
  gourgueTex.needsUpdate = true;
  const gourgueMeta = { xmin: 0, zmin: 0, nx: 2, nz: 2, cell: 1 };

  const orthoWideTex = makeOrthoTex(orthoPreviewBmp);
  const orthoSangTex = emptyTex.clone(); orthoSangTex.needsUpdate = true;
  const orthoPortsTex = emptyTex.clone(); orthoPortsTex.needsUpdate = true;
  const photoFlags = {
    uHasOrtho: { value: 0 }, uHasSang: { value: 0 }, uHasPorts: { value: 0 },
    uHasSouth: { value: 0 }, uHasNorth: { value: 0 },
  };
  const morphShared = { uMorph: { value: 0 }, uMorphRadius: { value: -950 }, uFillGlow: { value: 0 } };
  const uNVec = new THREE.Vector2(nx, nz);
  const uCellU = { value: cell };

  // Maillage bathymétrique (pas 20 m dans le lab pour compilation ultra-rapide)
  const STEP = 2;
  const segX = Math.floor((nx - 1) / STEP), segZ = Math.floor((nz - 1) / STEP);
  const geo = new THREE.PlaneGeometry(segX * cell * STEP, segZ * cell * STEP, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(xmin + segX * cell * STEP * 0.5, 0, zmin + segZ * cell * STEP * 0.5);
  const pos = geo.attributes.position;
  const smooth01 = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  const landScale = 1 + (EXAG - 1) * 0.04;
  for (let j = 0; j <= segZ; j++) {
    const sj = Math.min(nz - 1, j * STEP);
    for (let i = 0; i <= segX; i++) {
      const si = Math.min(nx - 1, i * STEP);
      const k = sj * nx + si;
      const sd = sdf[k] / 10;
      const d = raw[k] / scale;
      const rel = reliefRaw[k] / 100;
      const y = sd > 0 ? -EXAG * Math.max(d, 0.22) * smooth01(0, 32, sd) : rel * landScale * smooth01(0, 18, -sd);
      pos.setY(j * (segX + 1) + i, y);
    }
  }
  geo.computeVertexNormals();

  const { groundMat } = createGroundMaterial({
    photoFlags, morphShared, landNoise: neutralNoise,
    orthoWideTex, wideMeta,
    orthoSangTex, sangMeta,
    orthoSouthTex: emptyTex, southMeta: wideMeta,
    orthoNorthTex: emptyTex, northMeta: wideMeta,
  });
  const groundMesh = new THREE.Mesh(buildSurroundGroundGeo({ xmin, zmin, W, D }), groundMat);
  groundMesh.position.y = -0.35;
  scene.add(groundMesh);

  const { uniforms, bedMat } = createLakebedMaterial({
    photoFlags, morphShared,
    dataTex, gourgueTex, biomeTex: zeroMaskTex, maskTex: zeroMaskTex, rampTex, landNoise: neutralNoise,
    xmin, zmin, W, D, uNVec, gourgueMeta, DMAX,
    orthoTex: emptyTex, orthoWideTex, orthoSangTex, orthoPortsTex, orthoSouthTex: emptyTex, orthoNorthTex: emptyTex,
    wideMeta, sangMeta, portsMeta, southMeta: wideMeta, northMeta: wideMeta,
    exag: EXAG, uCellU, waterDelta: DRY_DELTA,
  });
  uniforms.uIntroDry.value = 1;
  const bedMesh = new THREE.Mesh(geo, bedMat);
  scene.add(bedMesh);

  const { waterU, wmat } = createLakeWaterMaterial({
    morphShared, landNoise: neutralNoise, dataTex, gourgueTex, maskTex: zeroMaskTex,
    xmin, zmin, W, D, uNVec, gourgueMeta, waterDelta: DRY_DELTA,
  });
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(xmin + W * 0.5, 0, zmin + D * 0.5),
    wmat
  );
  waterMesh.renderOrder = 1;
  waterMesh.visible = false;
  scene.add(waterMesh);

  const env = createEnvironment(scene, renderer, waterU, uniforms);
  env.setSkyAlpha(0);
  env.skyObj.visible = false;
  env.applyHour(7.4, false, true);

  await renderer.compileAsync(scene, cam).catch(() => {});

  // Raccord caméra exact depuis le Hub filaire
  const fromPos = wireState.pos.clone();
  const fromTgt = wireState.target.clone();
  const HOME = { pos: new THREE.Vector3(4600, 2950, 4200), target: new THREE.Vector3(-450, -80, -450) };
  cam.position.copy(fromPos);
  ctl.target.copy(fromTgt);
  cam.lookAt(ctl.target);
  renderer.render(scene, cam);

  // Fondu continu #hub -> vraie scène 3D
  hubEl.classList.add('done');
  hubEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' })
    .onfinish = () => { hubEl.style.display = 'none'; hub.dispose(); };

  stageHud.hidden = false;
  const setStage = txt => { $('stage-label').textContent = txt; };
  setStage('Acte I · Filaire → Vrai lac 3D');

  // Courbe de caméra en 3 actes (8,2 s)
  const INTRO_MS = 8200;
  const camPts = [
    fromPos,
    new THREE.Vector3(3400, 2300, 3300),
    new THREE.Vector3(-300, 560, -150),
    new THREE.Vector3(2600, 980, -900),
    HOME.pos,
  ];
  const tgtPts = [
    fromTgt,
    new THREE.Vector3(-2200, -60, -900),
    new THREE.Vector3(-3500, -280, -1150),
    new THREE.Vector3(-900, -40, -1050),
    HOME.target,
  ];
  const camCurve = new THREE.CatmullRomCurve3(camPts, false, 'catmullrom', 0.45);
  const tgtCurve = new THREE.CatmullRomCurve3(tgtPts, false, 'catmullrom', 0.45);

  let introActive = true;
  let introElapsed = 0;
  let hdStarted = false;

  const finishIntro = () => {
    if (!introActive) return;
    introActive = false;
    morphShared.uMorph.value = 1;
    morphShared.uMorphRadius.value = 250000;
    morphShared.uFillGlow.value = 0;
    uniforms.uExagBoost.value = 0;
    uniforms.uExag.value = EXAG;
    uniforms.uWaterDelta.value = 0;
    uniforms.uIntroDry.value = 0;
    waterU.uWaterDelta.value = 0;
    waterMesh.position.y = 0;
    waterMesh.visible = true;
    env.skyObj.visible = true;
    env.setSkyAlpha(1);
    scene.background = null;
    scene.fog.color.copy(env.fogColor);
    scene.fog.density = env.getFogDensity();
    env.applyHour(PRESETS.noon.hour, false, false);
    cam.fov = 40;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    setStage('Exploration libre · Streaming HD en cours…');
    startDeferredHD();
  };

  // Interruption douce au premier clic/molette pendant l'intro
  const interrupt = () => { if (introActive && introElapsed > 700) finishIntro(); };
  renderer.domElement.addEventListener('pointerdown', interrupt, { passive: true });
  renderer.domElement.addEventListener('wheel', interrupt, { passive: true });

  // ---------- Acte IV : Streaming HD différé APRÈS la crue (remplacement live sur le GPU)
  async function startDeferredHD() {
    if (hdStarted) return;
    hdStarted = true;
    hdToast.hidden = false;

    const tasks = [
      {
        id: 'wide', label: 'Ortho large HD (6,1 Mo)',
        run: async onB => {
          const bmp = await loadBitmapSim('ortho_wide', onB);
          orthoWideTex.image = bmp;
          orthoWideTex.needsUpdate = true;
        },
      },
      {
        id: 'sang', label: 'Sanguinet HD (3,4 Mo)',
        run: async onB => {
          const bmp = await loadBitmapSim('ortho_sanguinet', onB);
          orthoSangTex.image = bmp;
          orthoSangTex.colorSpace = THREE.SRGBColorSpace;
          orthoSangTex.anisotropy = Math.min(8, maxAniso);
          orthoSangTex.needsUpdate = true;
          photoFlags.uHasSang.value = 1;
        },
      },
      {
        id: 'ports', label: 'Ports & Caton HD (3,2 Mo)',
        run: async onB => {
          const bmp = await loadBitmapSim('ortho_ports', onB);
          orthoPortsTex.image = bmp;
          orthoPortsTex.colorSpace = THREE.SRGBColorSpace;
          orthoPortsTex.anisotropy = Math.min(8, maxAniso);
          orthoPortsTex.needsUpdate = true;
          photoFlags.uHasPorts.value = 1;
        },
      },
      {
        id: 'bathy5m', label: 'Bathymétrie fine 5 m (2,2 Mo)',
        run: async onB => {
          const [m5, db, sb] = await Promise.all([
            fetchSimulated('/data/lake_5m.json', onB).then(r => r.json()),
            fetchSimulated('/data/depth_5m_u16.bin', onB).then(r => r.arrayBuffer()),
            fetchSimulated('/data/sdf_5m_i16.bin', onB).then(r => r.arrayBuffer()),
          ]);
          const nextTex = makeGridDataTex(new Uint16Array(db), new Int16Array(sb), m5.nx, m5.nz, m5.scale);
          uniforms.uData.value = nextTex;
          waterU.uData.value = nextTex;
          uNVec.set(m5.nx, m5.nz);
          uCellU.value = m5.cell;
        },
      },
    ];

    hdListEl.textContent = '';
    const rows = tasks.map(t => {
      const li = document.createElement('li');
      li.className = 'hd-row';
      li.innerHTML = `<span class="hd-dot"></span><span class="hd-name">${t.label}</span><span class="hd-val">En attente</span>`;
      hdListEl.appendChild(li);
      return { t, li, val: li.querySelector('.hd-val') };
    });

    for (const row of rows) {
      row.li.dataset.st = 'loading';
      let got = 0;
      const t0 = performance.now();
      try {
        await row.t.run(n => {
          got += n;
          row.val.textContent = `${nf(got / 1e6, 1)} Mo`;
        });
        row.li.dataset.st = 'done';
        row.val.textContent = `OK · ${nf((performance.now() - t0) / 1000, 1)} s`;
      } catch {
        row.li.dataset.st = 'error';
        row.val.textContent = 'Erreur';
      }
    }
    setStage('Lac complet + HD chargés (0 blocage pendant l\'exploration)');
  }

  window.addEventListener('resize', () => {
    cam.aspect = window.innerWidth / window.innerHeight;
    cam.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const tmpPos = new THREE.Vector3(), tmpTgt = new THREE.Vector3();
  let lastNow = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    waterU.uTime.value = now * 0.001;

    if (introActive) {
      introElapsed += dt * 1000;
      const k = Math.min(1, introElapsed / INTRO_MS);
      const ease = k * k * (3 - 2 * k);

      camCurve.getPoint(ease, tmpPos);
      tgtCurve.getPoint(ease, tmpTgt);
      cam.position.copy(tmpPos);
      ctl.target.copy(tmpTgt);
      cam.lookAt(ctl.target);

      const up = smooth01(0.03, 0.30, k), down = smooth01(0.56, 0.92, k);
      const shownExag = EXAG + (26 - EXAG) * up + (EXAG - 26) * down * up;
      uniforms.uExag.value = shownExag;
      uniforms.uExagBoost.value = shownExag - EXAG;

      // Acte I : onde de cristallisation filaire → vrai lac
      const waveK = smooth01(0.01, 0.25, k);
      morphShared.uMorph.value = k;
      morphShared.uMorphRadius.value = -950 + waveK * (1.55 - 0.55 * waveK) * 19500 + smooth01(0.20, 0.32, k) * 195000;

      // Actes II-III : explosion & crue de remplissage de la fosse
      const fillRaw = smooth01(0.36, 0.94, k);
      const fillCurve = Math.pow(fillRaw, 0.72);
      const nextDelta = DRY_DELTA * (1 - fillCurve);
      uniforms.uWaterDelta.value = nextDelta;
      waterU.uWaterDelta.value = nextDelta;
      waterMesh.position.y = nextDelta * shownExag;
      waterMesh.visible = nextDelta > DRY_DELTA + 0.15;
      morphShared.uFillGlow.value = Math.sin(Math.PI * fillRaw) * (1 - smooth01(0.90, 0.98, k));
      uniforms.uIntroDry.value = 1 - smooth01(0.88, 1.0, k);

      // Ciel + soleil
      const skyK = smooth01(0.28, 0.62, k);
      env.skyObj.visible = skyK > 0.005;
      if (env.skyObj.visible) {
        scene.background = null;
        env.setSkyAlpha(skyK);
        scene.fog.color.copy(studioBg).lerp(env.fogColor, skyK);
        scene.fog.density = env.getFogDensity() * skyK;
      }
      env.applyHour(7.4 + (PRESETS.noon.hour - 7.4) * ease, false, true);

      if (k < 0.32) setStage('Acte I · Filaire → Vrai lac 3D (cristallisation)');
      else if (k < 0.94) setStage(`Actes II–III · Explosion & crue de remplissage (${nf(20.7 + nextDelta, 1)} m NGF)`);
      if (k >= 1) finishIntro();
    } else {
      ctl.update();
    }

    renderer.render(scene, cam);
  });
}

$('btn-replay').addEventListener('click', () => window.location.reload());
