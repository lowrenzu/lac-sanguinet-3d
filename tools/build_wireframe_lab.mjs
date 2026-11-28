// Generates the standalone, shareable 3D wireframe lake lab: test_lac_filaire.html
// - Vendor libs (Three.js + OrbitControls + Motion) in one minified <script>
// - Real 10 m bathymetry + Z17 delta + shoreline in dedicated data <script> tags
// - Clean, unminified, readable application code in <script id="lake-app">
// - Built-in Export (.bin / .json / .obj) & Import (.json / .csv / .bin)
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const { build } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')).href);
const outPath = join(root, 'test_lac_filaire.html');

// 1. Load real 10 m bathymetry + SDF + Gourgue 3 m patch + Z17 soundings from manifest
const manifest = JSON.parse(readFileSync(join(root, 'tools/zones_manifest.json'), 'utf8'));
const meta = JSON.parse(readFileSync(join(root, 'public/data/lake.json'), 'utf8'));
const bak10 = join(root, 'tools/.backup_pre_z17/depth_u16.bin');
const bakZone = join(root, 'tools/.backup_pre_z17/zone_depth_u16.bin');
// Use clean pre-Z17 base if backup exists so Avant/Après Z17 toggle stays exact
const depthRaw = new Uint16Array(readFileSync(existsSync(bak10) ? bak10 : join(root, 'public/data/depth_u16.bin')).buffer);
const sdfRaw = new Int16Array(readFileSync(join(root, 'public/data/sdf_i16.bin')).buffer);
const zoneMeta = JSON.parse(readFileSync(join(root, 'public/data/zone.json'), 'utf8'));
const zoneRaw = new Uint16Array(readFileSync(existsSync(bakZone) ? bakZone : join(root, 'public/data/zone_depth_u16.bin')).buffer);

const { nx, nz, cell, xmin, zmin, scale, lat0, lon0 } = meta;

// Build base 10 m grid (Uint16 in cm: 0 = dry/outside, >= 1 = depthCm + 1)
const gridBase = new Uint16Array(nx * nz);
let maxDepth = 0;

for (let j = 0; j < nz; j++) {
  const wz = zmin + j * cell;
  const gz = (wz - zoneMeta.zmin) / zoneMeta.cell;
  const inGz = gz >= 2 && gz < zoneMeta.nz - 3;
  for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    const sd = sdfRaw[k] / 10;
    if (sd > 0) {
      let d = depthRaw[k] / scale;
      if (inGz) {
        const wx = xmin + i * cell;
        const gx = (wx - zoneMeta.xmin) / zoneMeta.cell;
        if (gx >= 2 && gx < zoneMeta.nx - 3) {
          const i0 = gx | 0, j0 = gz | 0, u = gx - i0, v = gz - j0;
          const k00 = j0 * zoneMeta.nx + i0;
          const dB = (zoneRaw[k00] * (1 - u) + zoneRaw[k00 + 1] * u) * (1 - v)
                   + (zoneRaw[k00 + zoneMeta.nx] * (1 - u) + zoneRaw[k00 + zoneMeta.nx + 1] * u) * v;
          const dZone = dB / zoneMeta.scale;
          if (dZone > 0) d = dZone;
        }
      }
      if (d > maxDepth) maxDepth = d;
      gridBase[k] = Math.max(1, Math.round(d * 100) + 1);
    }
  }
}

// 2. Load all validated Z=17 soundings from manifest (deduped by file)
const allZ17Pts = [];
const seenFiles = new Set();
for (const z of manifest.zones) {
  if (z.z17?.status === 'done' && z.z17.soundingsFile && !seenFiles.has(z.z17.soundingsFile)) {
    seenFiles.add(z.z17.soundingsFile);
    const fp = join(root, z.z17.soundingsFile);
    if (existsSync(fp)) {
      const data = JSON.parse(readFileSync(fp, 'utf8'));
      for (const p of data.points) allZ17Pts.push(p);
    }
  }
}

const SIGMA = 50, INV_2S2 = 1 / (2 * SIGMA * SIGMA), R2_MAX = (SIGMA * 3.5) ** 2, PAD = 180;
let deltaBoxInfo = { iMin: 0, jMin: 0, dnx: 0, dnz: 0 };
let deltaBox = new Int16Array(0);

if (allZ17Pts.length > 0) {
  let minPx = Infinity, maxPx = -Infinity, minPz = Infinity, maxPz = -Infinity;
  for (const p of allZ17Pts) {
    if (p.x < minPx) minPx = p.x;
    if (p.x > maxPx) maxPx = p.x;
    if (p.z < minPz) minPz = p.z;
    if (p.z > maxPz) maxPz = p.z;
  }
  const iMin = Math.max(0, Math.floor((minPx - PAD - xmin) / cell));
  const iMax = Math.min(nx - 1, Math.ceil((maxPx + PAD - xmin) / cell));
  const jMin = Math.max(0, Math.floor((minPz - PAD - zmin) / cell));
  const jMax = Math.min(nz - 1, Math.ceil((maxPz + PAD - zmin) / cell));
  const dnx = iMax - iMin + 1, dnz = jMax - jMin + 1;
  deltaBox = new Int16Array(dnx * dnz);
  deltaBoxInfo = { iMin, jMin, dnx, dnz };

  for (let j = jMin; j <= jMax; j++) {
    const wz = zmin + j * cell;
    for (let i = iMin; i <= iMax; i++) {
      const k = j * nx + i;
      if (gridBase[k] === 0) continue;
      const wx = xmin + i * cell;
      let wSum = 0, rSum = 0;
      for (let m = 0; m < allZ17Pts.length; m++) {
        const p = allZ17Pts[m];
        const dx = wx - p.x, dz = wz - p.z;
        const r2 = dx * dx + dz * dz;
        if (r2 > R2_MAX) continue;
        const w = Math.exp(-r2 * INV_2S2);
        wSum += w;
        rSum += w * p.diff;
      }
      if (wSum > 1e-4) {
        const deltaM = rSum / (wSum + 0.12);
        const baseM = (gridBase[k] - 1) / 100;
        const newM = Math.max(0.05, baseM + deltaM);
        deltaBox[(j - jMin) * dnx + (i - iMin)] = Math.round((newM - baseM) * 100);
      }
    }
  }
}

const cx = xmin + ((nx - 1) * cell) / 2;
const cz = zmin + ((nz - 1) * cell) / 2;
const packRing = (ring) => {
  const pts = [];
  for (let i = 0; i < ring.length; i++) pts.push(Math.round(ring[i][0] - cx), Math.round(ring[i][1] - cz));
  return pts;
};

const z17Markers = [];
for (const p of allZ17Pts) z17Markers.push(Math.round(p.x - cx), Math.round(p.z - cz), p.d);

const zonesConfig = manifest.zones.map(z => {
  const { i0, i1, j0, j1 } = z.gridBounds;
  return {
    id: z.id, name: z.name, short: z.short, color: z.color,
    z17Done: z.z17?.status === 'done',
    gridBounds: { i0, i1, j0, j1 },
    worldBounds: {
      x0: Math.round(xmin + i0 * cell - cx),
      x1: Math.round(xmin + i1 * cell - cx),
      z0: Math.round(zmin + j0 * cell - cz),
      z1: Math.round(zmin + j1 * cell - cz),
    },
  };
});

const metaPayload = {
  nx, nz, cell, xmin, zmin, scale, lat0, lon0,
  x0: xmin - cx,
  z0: zmin - cz,
  cx: Math.round(cx),
  cz: Math.round(cz),
  maxDepth: +maxDepth.toFixed(2),
  lodThresholds: manifest.lodThresholds,
  zones: zonesConfig,
  deltaBox: deltaBoxInfo,
  z17Count: allZ17Pts.length,
  z17Markers,
  outer: packRing(meta.outer),
  inner: meta.inner ? packRing(meta.inner) : [],
};

const gridGzB64 = gzipSync(Buffer.from(gridBase.buffer), { level: 9 }).toString('base64');
const deltaGzB64 = gzipSync(Buffer.from(deltaBox.buffer), { level: 9 }).toString('base64');

// 3. Bundle ONLY vendor libraries (Three.js + OrbitControls + Motion) in a clean separate script
const tmp = mkdtempSync(join(tmpdir(), 'lac-vendor-'));
const vendorEntry = join(tmp, 'vendor.js');
writeFileSync(vendorEntry, `
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { animate, animateLayout, animateView, spring, stagger, press, motionValue, springValue, mapValue } from 'motion';
window.__LIBS = { THREE, OrbitControls, Motion: { animate, animateLayout, animateView, spring, stagger, press, motionValue, springValue, mapValue } };
`, 'utf8');

await build({
  root,
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: join(tmp, 'dist'),
    emptyOutDir: true,
    minify: true,
    rollupOptions: {
      input: vendorEntry,
      output: { format: 'es', entryFileNames: 'vendor.js', codeSplitting: false },
    },
  },
});

const vendorJs = readFileSync(join(tmp, 'dist/vendor.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
rmSync(tmp, { recursive: true, force: true });

// 4. Clean, unminified, well-documented application code (easy for any human or AI to inspect & improve)
const appJs = `
// =============================================================================
// Lac de Cazaux-Sanguinet — Scène 3D Filaire & Labo Bathymétrique Autonome
// Code volontairement non minifié : modifiable directement ou par une autre IA.
// Dépendances chargées dans window.__LIBS (Three.js, OrbitControls, Motion).
// =============================================================================
const { THREE, OrbitControls, Motion } = window.__LIBS;
const { animate, animateLayout, animateView, spring, stagger, press, motionValue, springValue, mapValue } = Motion;

const META = JSON.parse(document.getElementById('lake-data').textContent);
const GRID_GZ_B64 = document.getElementById('lake-grid-gz').textContent.trim();
const DELTA_GZ_B64 = document.getElementById('lake-delta-gz').textContent.trim();

const R_EARTH = 6378137.0;
const COS_LAT = Math.cos(META.lat0 * Math.PI / 180);
const latLonToLocalXZ = (lat, lon) => [
  (lon - META.lon0) * Math.PI / 180 * R_EARTH * COS_LAT,
  -(lat - META.lat0) * Math.PI / 180 * R_EARTH,
];
const localXZToLatLon = (wx, wz) => [
  META.lat0 - (wz / R_EARTH) * 180 / Math.PI,
  META.lon0 + (wx / (R_EARTH * COS_LAT)) * 180 / Math.PI,
];

const DEPTH_STOPS = [
  [0.0, '#ede0b2'], [0.7, '#b5e3cc'], [1.6, '#58c7cb'], [3.0, '#229ac2'],
  [5.5, '#126da8'], [9.0, '#0a4886'], [14.0, '#062b5f'], [22.0, '#03122c'],
];
const stopColors = DEPTH_STOPS.map(([d, hex]) => [d, new THREE.Color(hex)]);
const tmpCol = new THREE.Color();
const glowTint = new THREE.Color('#38bdf8');

function depthToColor(d) {
  if (d <= stopColors[0][0]) return tmpCol.copy(stopColors[0][1]);
  for (let i = 1; i < stopColors.length; i++) {
    if (d <= stopColors[i][0]) {
      const t = (d - stopColors[i - 1][0]) / (stopColors[i][0] - stopColors[i - 1][0]);
      return tmpCol.copy(stopColors[i - 1][1]).lerp(stopColors[i][1], t);
    }
  }
  return tmpCol.copy(stopColors[stopColors.length - 1][1]);
}

async function gunzipBase64(b64, TypedArrayCtor) {
  if (!b64) return new TypedArrayCtor(0);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new TypedArrayCtor(await new Response(stream).arrayBuffer());
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function init() {
  const [gridBase, deltaBox] = await Promise.all([
    gunzipBase64(GRID_GZ_B64, Uint16Array),
    gunzipBase64(DELTA_GZ_B64, Int16Array),
  ]);
  const { nx, nz, cell, x0, z0, xmin, zmin, cx, cz, deltaBox: db, lodThresholds } = META;

  // Grille active enrichie (Z17 + éventuels imports utilisateur)
  const gridRefined = new Uint16Array(gridBase);
  for (let dj = 0; dj < db.dnz; dj++) {
    const j = db.jMin + dj;
    for (let di = 0; di < db.dnx; di++) {
      const deltaCm = deltaBox[dj * db.dnx + di];
      if (deltaCm !== 0) {
        const k = j * nx + (db.iMin + di);
        if (gridRefined[k] > 0) gridRefined[k] = Math.max(1, gridRefined[k] + deltaCm);
      }
    }
  }

  // Sondes actives (initialisées avec les sondes Z17 embarquées)
  const activeSoundings = [];
  for (let i = 0; i < META.z17Markers.length; i += 3) {
    const xCentered = META.z17Markers[i];
    const zCentered = META.z17Markers[i + 1];
    const d = META.z17Markers[i + 2];
    const wx = xCentered + cx;
    const wz = zCentered + cz;
    const [lat, lon] = localXZToLatLon(wx, wz);
    activeSoundings.push({ lat: +lat.toFixed(6), lon: +lon.toFixed(6), x: +wx.toFixed(1), z: +wz.toFixed(1), d });
  }

  // Expose l'état global pour inspection / scripting console ou autre IA
  window.__LAC = { META, gridBase, gridRefined, activeSoundings, latLonToLocalXZ, localXZToLatLon };

  // ---------- Scène Three.js
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x060f1a, 1);
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 5, 80000);
  const HOME_VIEW = { pos: new THREE.Vector3(1200, 5600, 9800), tgt: new THREE.Vector3(0, -180, 0) };
  camera.position.copy(HOME_VIEW.pos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 80;
  controls.maxDistance = 30000;
  controls.target.copy(HOME_VIEW.tgt);
  controls.update();

  // Contour du rivage à y = 0
  const makeShoreLine = (flatPts) => {
    if (!flatPts || flatPts.length < 4) return null;
    const pts = [];
    for (let i = 0; i < flatPts.length; i += 2) pts.push(new THREE.Vector3(flatPts[i], 0, flatPts[i + 1]));
    return new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.9 })
    );
  };
  const outerLine = makeShoreLine(META.outer);
  if (outerLine) scene.add(outerLine);
  const innerLine = makeShoreLine(META.inner);
  if (innerLine) scene.add(innerLine);

  // Limites des 12 tuiles 3 km × 3 km
  const bordersGroup = new THREE.Group();
  bordersGroup.visible = true;
  scene.add(bordersGroup);

  // Nuage de points des sondes (Z17 + importées)
  let exag = 40;
  const mMat = new THREE.PointsMaterial({ color: 0xfde047, size: 18, sizeAttenuation: true, transparent: true, opacity: 0.9 });
  let pointsObj = null;
  function rebuildSoundingPoints() {
    if (pointsObj) { scene.remove(pointsObj); pointsObj.geometry.dispose(); }
    const pos = new Float32Array(activeSoundings.length * 3);
    for (let i = 0; i < activeSoundings.length; i++) {
      const s = activeSoundings[i];
      pos[i * 3] = s.x - cx;
      pos[i * 3 + 1] = -s.d * exag + 6;
      pos[i * 3 + 2] = s.z - cz;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const wasVis = pointsObj ? pointsObj.visible : false;
    pointsObj = new THREE.Points(g, mMat);
    pointsObj.visible = wasVis;
    scene.add(pointsObj);
  }
  rebuildSoundingPoints();

  const mats = {
    1: new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, opacity: 0.62 }),
    2: new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, opacity: 0.74 }),
    5: new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, opacity: 0.86 }),
  };

  let useRefined = true;
  let lodMode = 'auto';

  function buildZoneLOD(zCfg, stride) {
    const { i0, i1, j0, j1 } = zCfg.gridBounds;
    const gnx = Math.floor((i1 - i0) / stride) + 1;
    const gnz = Math.floor((j1 - j0) / stride) + 1;
    const vertIndex = new Int32Array(gnx * gnz).fill(-1);
    const usedCells = [];
    const idxList = [];

    const srcIdx = (gi, gj) => Math.min(j0 + gj * stride, j1) * nx + Math.min(i0 + gi * stride, i1);
    const isWet = (gi, gj) => gridBase[srcIdx(gi, gj)] > 0;
    const ensureVert = (gi, gj) => {
      const gk = gj * gnx + gi;
      let vi = vertIndex[gk];
      if (vi === -1) { vi = usedCells.length; vertIndex[gk] = vi; usedCells.push(gk); }
      return vi;
    };

    for (let j = 0; j < gnz - 1; j++) {
      for (let i = 0; i < gnx - 1; i++) {
        const w00 = isWet(i, j), w10 = isWet(i + 1, j), w01 = isWet(i, j + 1), w11 = isWet(i + 1, j + 1);
        if (w00 && w10 && w01) idxList.push(ensureVert(i, j), ensureVert(i, j + 1), ensureVert(i + 1, j));
        if (w10 && w11 && w01) idxList.push(ensureVert(i + 1, j), ensureVert(i, j + 1), ensureVert(i + 1, j + 1));
      }
    }

    const vCount = usedCells.length;
    const positions = new Float32Array(vCount * 3);
    const colors = new Float32Array(vCount * 3);
    const srcKeys = new Uint32Array(vCount);

    for (let v = 0; v < vCount; v++) {
      const gk = usedCells[v];
      const gi = gk % gnx, gj = (gk / gnx) | 0;
      const si = Math.min(i0 + gi * stride, i1);
      const sj = Math.min(j0 + gj * stride, j1);
      srcKeys[v] = sj * nx + si;
      positions[v * 3] = x0 + si * cell;
      positions[v * 3 + 2] = z0 + sj * cell;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idxList), 1));
    const mesh = new THREE.Mesh(geo, mats[stride]);
    mesh.visible = false;
    return { mesh, geo, srcKeys, vCount, tris: idxList.length / 3 };
  }

  function refreshLODGeometry(lodObj) {
    const srcGrid = useRefined ? gridRefined : gridBase;
    const posArr = lodObj.geo.attributes.position.array;
    const colArr = lodObj.geo.attributes.color.array;
    for (let v = 0; v < lodObj.vCount; v++) {
      const raw = srcGrid[lodObj.srcKeys[v]];
      const d = raw > 0 ? (raw - 1) / 100 : 0;
      posArr[v * 3 + 1] = -d * exag;
      const c = depthToColor(d);
      c.lerp(glowTint, 0.28);
      colArr[v * 3] = c.r; colArr[v * 3 + 1] = c.g; colArr[v * 3 + 2] = c.b;
    }
    lodObj.geo.attributes.position.needsUpdate = true;
    lodObj.geo.attributes.color.needsUpdate = true;
    lodObj.geo.computeBoundingSphere();
  }

  const zoneObjects = META.zones.map(zCfg => {
    const group = new THREE.Group();
    scene.add(group);
    const wb = zCfg.worldBounds;
    const box3 = new THREE.Box3(new THREE.Vector3(wb.x0, -2500, wb.z0), new THREE.Vector3(wb.x1, 50, wb.z1));
    const center = new THREE.Vector3((wb.x0 + wb.x1) * 0.5, -200, (wb.z0 + wb.z1) * 0.5);

    const rectPts = [
      new THREE.Vector3(wb.x0, 12, wb.z0), new THREE.Vector3(wb.x1, 12, wb.z0),
      new THREE.Vector3(wb.x1, 12, wb.z1), new THREE.Vector3(wb.x0, 12, wb.z1),
    ];
    bordersGroup.add(new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(rectPts),
      new THREE.LineBasicMaterial({ color: zCfg.color, transparent: true, opacity: 0.45 })
    ));

    const lods = {};
    const getLOD = (stride) => {
      if (!lods[stride]) {
        const obj = buildZoneLOD(zCfg, stride);
        refreshLODGeometry(obj);
        group.add(obj.mesh);
        lods[stride] = obj;
      }
      return lods[stride];
    };
    getLOD(5);
    return { cfg: zCfg, group, box3, center, lods, getLOD };
  });

  function refreshAllLoadedGeometries() {
    for (const z of zoneObjects) {
      for (const s of Object.keys(z.lods)) refreshLODGeometry(z.lods[s]);
    }
    if (pointsObj) {
      const mp = pointsObj.geometry.attributes.position.array;
      for (let i = 0; i < activeSoundings.length; i++) mp[i * 3 + 1] = -activeSoundings[i].d * exag + 6;
      pointsObj.geometry.attributes.position.needsUpdate = true;
    }
  }

  // ---------- Fusion de nouvelles sondes importées (JSON ou CSV)
  function fuseNewSoundings(newPts) {
    if (!newPts.length) return 0;
    const SIGMA = 50, INV_2S2 = 1 / (2 * SIGMA * SIGMA), R2_MAX = (SIGMA * 3.5) ** 2, PAD = 180;
    let minPx = Infinity, maxPx = -Infinity, minPz = Infinity, maxPz = -Infinity;
    const validPts = [];
    for (const raw of newPts) {
      let wx = Number(raw.x), wz = Number(raw.z);
      if (!Number.isFinite(wx) || !Number.isFinite(wz)) {
        const lat = Number(raw.lat), lon = Number(raw.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        [wx, wz] = latLonToLocalXZ(lat, lon);
      }
      const d = Number(raw.d ?? raw.depth ?? raw.profondeur);
      if (!Number.isFinite(d) || d <= 0 || d > 35) continue;
      const li = Math.round((wx - xmin) / cell), lj = Math.round((wz - zmin) / cell);
      if (li < 0 || lj < 0 || li >= nx || lj >= nz) continue;
      const curRaw = gridRefined[lj * nx + li];
      if (curRaw === 0) continue;
      const curM = (curRaw - 1) / 100;
      validPts.push({ x: wx, z: wz, d, diff: d - curM });
      const [lat, lon] = localXZToLatLon(wx, wz);
      activeSoundings.push({ lat: +lat.toFixed(6), lon: +lon.toFixed(6), x: +wx.toFixed(1), z: +wz.toFixed(1), d: +d.toFixed(2) });
      if (wx < minPx) minPx = wx; if (wx > maxPx) maxPx = wx;
      if (wz < minPz) minPz = wz; if (wz > maxPz) maxPz = wz;
    }
    if (!validPts.length) return 0;

    const iMin = Math.max(0, Math.floor((minPx - PAD - xmin) / cell));
    const iMax = Math.min(nx - 1, Math.ceil((maxPx + PAD - xmin) / cell));
    const jMin = Math.max(0, Math.floor((minPz - PAD - zmin) / cell));
    const jMax = Math.min(nz - 1, Math.ceil((maxPz + PAD - zmin) / cell));

    for (let j = jMin; j <= jMax; j++) {
      const wz = zmin + j * cell;
      for (let i = iMin; i <= iMax; i++) {
        const k = j * nx + i;
        if (gridRefined[k] === 0) continue;
        const wx = xmin + i * cell;
        let wSum = 0, rSum = 0;
        for (let m = 0; m < validPts.length; m++) {
          const p = validPts[m];
          const dx = wx - p.x, dz = wz - p.z, r2 = dx * dx + dz * dz;
          if (r2 > R2_MAX) continue;
          const w = Math.exp(-r2 * INV_2S2);
          wSum += w; rSum += w * p.diff;
        }
        if (wSum > 1e-4) {
          const baseM = (gridRefined[k] - 1) / 100;
          const newM = Math.max(0.05, baseM + rSum / (wSum + 0.12));
          gridRefined[k] = Math.max(1, Math.round(newM * 100) + 1);
        }
      }
    }
    useRefined = true;
    z17Btn.classList.add('active');
    z17Btn.textContent = 'Z17 : ON';
    rebuildSoundingPoints();
    refreshAllLoadedGeometries();
    return validPts.length;
  }

  // ---------- Export (BIN 10 m, JSON sondes+meta, OBJ 3D)
  function exportDepthBin() {
    const out = new Uint16Array(nx * nz);
    const src = useRefined ? gridRefined : gridBase;
    for (let k = 0; k < out.length; k++) {
      out[k] = src[k] > 0 ? Math.min(65535, Math.round(((src[k] - 1) / 100) * META.scale)) : 0;
    }
    downloadBlob(new Blob([out.buffer], { type: 'application/octet-stream' }), 'depth_u16.bin');
  }

  function exportJsonData() {
    const doc = {
      meta: { nx, nz, cell, xmin, zmin, scale: META.scale, lat0: META.lat0, lon0: META.lon0 },
      zones: META.zones,
      soundings_count: activeSoundings.length,
      points: activeSoundings,
    };
    downloadBlob(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), 'lac_sanguinet_soundings.json');
  }

  function exportObj3D() {
    // Exporte le maillage 20 m (léger et propre) en Wavefront .obj
    const lines = ['# Lac de Cazaux-Sanguinet 3D (exag x' + exag + ')'];
    let vOffset = 1;
    for (const z of zoneObjects) {
      const lod = z.getLOD(2);
      const pos = lod.geo.attributes.position.array;
      const idx = lod.geo.index.array;
      lines.push('o ' + z.cfg.id);
      for (let v = 0; v < lod.vCount; v++) {
        lines.push('v ' + pos[v * 3].toFixed(1) + ' ' + pos[v * 3 + 1].toFixed(1) + ' ' + pos[v * 3 + 2].toFixed(1));
      }
      for (let t = 0; t < idx.length; t += 3) {
        lines.push('f ' + (idx[t] + vOffset) + ' ' + (idx[t + 1] + vOffset) + ' ' + (idx[t + 2] + vOffset));
      }
      vOffset += lod.vCount;
    }
    downloadBlob(new Blob([lines.join('\\n')], { type: 'text/plain' }), 'lac_sanguinet_3d.obj');
  }

  // ---------- Import (.json, .csv, .bin)
  async function handleImportFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.bin')) {
      const buf = await file.arrayBuffer();
      const u16 = new Uint16Array(buf);
      if (u16.length !== nx * nz) {
        showToast('Taille .bin invalide (' + u16.length + ' vs ' + (nx * nz) + ' attendus)');
        return;
      }
      for (let k = 0; k < u16.length; k++) {
        gridRefined[k] = u16[k] > 0 ? Math.max(1, Math.round((u16[k] / META.scale) * 100) + 1) : 0;
      }
      useRefined = true;
      z17Btn.classList.add('active');
      z17Btn.textContent = 'Z17 : ON';
      refreshAllLoadedGeometries();
      showToast('Grille .bin chargée (' + file.name + ')');
      return;
    }
    const text = await file.text();
    let pts = [];
    if (name.endsWith('.json')) {
      const parsed = JSON.parse(text);
      pts = Array.isArray(parsed) ? parsed : (parsed.points || parsed.soundings || []);
    } else {
      // CSV : en-tête lat,lon,d ou x,z,d
      const rows = text.trim().split(/\\r?\\n/);
      const hdr = rows[0].toLowerCase().split(/[;,\\t]/).map(s => s.trim());
      for (let r = 1; r < rows.length; r++) {
        const cols = rows[r].split(/[;,\\t]/).map(s => s.trim());
        const obj = {};
        hdr.forEach((h, idx) => { obj[h] = cols[idx]; });
        pts.push(obj);
      }
    }
    const n = fuseNewSoundings(pts);
    showToast(n ? ('+' + n + ' sondes fusionnées en 3D') : 'Aucune sonde valide trouvée');
  }

  // ---------- Vol caméra & Motion UI
  let flyCtrl = null;
  function flyTo(posArr, tgtArr, dur = 0.72) {
    if (flyCtrl) flyCtrl.stop();
    const p0 = camera.position.clone(), t0v = controls.target.clone();
    const p1 = new THREE.Vector3(...posArr), t1v = new THREE.Vector3(...tgtArr);
    flyCtrl = animate(0, 1, {
      duration: dur, ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => { camera.position.lerpVectors(p0, p1, v); controls.target.lerpVectors(t0v, t1v, v); },
      onComplete: () => { flyCtrl = null; },
    });
  }
  controls.addEventListener('start', () => { if (flyCtrl) { flyCtrl.stop(); flyCtrl = null; } });

  // Séquence timeline Motion à l'ouverture (canvas -> HUD -> contrôles échelonnés)
  animate([
    [renderer.domElement, { opacity: [0, 1] }, { duration: 0.55, ease: [0.22, 1, 0.36, 1] }],
    ['#hud', { opacity: [0, 1], y: [24, 0], scale: [0.96, 1] }, { duration: 0.45, at: '-0.25', ease: [0.22, 1, 0.36, 1] }],
    ['#hud > *', { opacity: [0, 1], y: [8, 0] }, { duration: 0.32, delay: stagger(0.03), at: '-0.25', ease: [0.22, 1, 0.36, 1] }],
  ]);
  press('#hud button, #export-menu button', (el) => {
    animate(el, { scale: 0.93 }, { type: spring, stiffness: 500, damping: 28 });
    return () => animate(el, { scale: 1 }, { type: spring, stiffness: 450, damping: 24 });
  });

  const toastEl = document.getElementById('toast');
  let toastT = 0;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('show'), 3200);
  }

  const slider = document.getElementById('exag');
  const valEl = document.getElementById('exag-val');
  const z17Btn = document.getElementById('z17-btn');
  const ptsBtn = document.getElementById('pts-btn');
  const bordersBtn = document.getElementById('borders-btn');
  const resetBtn = document.getElementById('reset-btn');
  const importBtn = document.getElementById('import-btn');
  const importInput = document.getElementById('import-file');
  const exportBtn = document.getElementById('export-btn');
  const exportMenu = document.getElementById('export-menu');
  const lodBtns = [...document.querySelectorAll('[data-lod]')];
  const statsEl = document.getElementById('stats');

  // Valeurs réactives Motion (motionValue + springValue + mapValue)
  const exagInputMV = motionValue(exag);
  const exagSpring = springValue(exagInputMV, { stiffness: 190, damping: 24 });
  const exagColorMV = mapValue(exagSpring, [1, 40, 100], ['#94a3b8', '#7dd3fc', '#fde047']);
  const camDistMV = motionValue(camera.position.distanceTo(controls.target));
  const shoreOpacityMV = mapValue(camDistMV, [800, 16000], [0.96, 0.52]);
  const ptSizeMV = mapValue(camDistMV, [800, 16000], [10, 26]);

  exagSpring.on('change', (v) => {
    exag = v;
    valEl.textContent = '×' + Math.round(v);
    refreshAllLoadedGeometries();
  });
  exagColorMV.on('change', (c) => { valEl.style.color = c; });
  shoreOpacityMV.on('change', (op) => {
    if (outerLine) outerLine.material.opacity = op;
    if (innerLine) innerLine.material.opacity = op;
  });
  ptSizeMV.on('change', (sz) => { mMat.size = sz; });

  slider.addEventListener('input', () => { exagInputMV.set(Number(slider.value)); });
  // Transition de vue Motion (animateView + .old() / .new() animés) pour comparer Avant / Après Z17
  z17Btn.addEventListener('click', () => {
    animateView(() => {
      useRefined = !useRefined;
      z17Btn.classList.toggle('active', useRefined);
      z17Btn.textContent = useRefined ? 'Z17 : ON' : 'Z17 : OFF';
      refreshAllLoadedGeometries();
      renderer.render(scene, camera);
    })
      .old('root', { opacity: [1, 0], filter: ['blur(0px)', 'blur(2px)'] }, { duration: 0.28, ease: [0.4, 0, 1, 1] })
      .new('root', { opacity: [0, 1], filter: ['blur(2px)', 'blur(0px)'] }, { duration: 0.34, ease: [0.22, 1, 0.36, 1] });
  });
  ptsBtn.addEventListener('click', () => {
    if (pointsObj) pointsObj.visible = !pointsObj.visible;
    ptsBtn.classList.toggle('active', Boolean(pointsObj && pointsObj.visible));
  });
  bordersBtn.addEventListener('click', () => {
    bordersGroup.visible = !bordersGroup.visible;
    bordersBtn.classList.toggle('active', bordersGroup.visible);
  });
  resetBtn.addEventListener('click', () => flyTo([HOME_VIEW.pos.x, HOME_VIEW.pos.y, HOME_VIEW.pos.z], [HOME_VIEW.tgt.x, HOME_VIEW.tgt.y, HOME_VIEW.tgt.z]));
  // Layout animations Motion (FLIP) : pastille glissante LOD + pliage fluide du HUD
  const lodSeg = document.querySelector('.seg');
  const lodPill = document.createElement('span');
  lodPill.className = 'lod-pill';
  lodBtns[0].appendChild(lodPill);

  lodBtns.forEach(btn => btn.addEventListener('click', () => {
    lodMode = btn.dataset.lod === 'auto' ? 'auto' : Number(btn.dataset.lod);
    animateLayout(lodSeg, () => {
      lodBtns.forEach(b => b.classList.toggle('active', b === btn));
      btn.appendChild(lodPill);
    }, { type: spring, stiffness: 420, damping: 30 });
  }));

  const hudEl = document.getElementById('hud');
  const foldBtn = document.getElementById('fold-btn');
  foldBtn.addEventListener('click', () => {
    animateLayout(hudEl, () => {
      const collapsed = hudEl.classList.toggle('collapsed');
      foldBtn.textContent = collapsed ? 'Contrôles ▸' : '◂';
    }, { type: spring, stiffness: 320, damping: 28 });
  });

  importBtn.addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', () => {
    if (importInput.files?.[0]) handleImportFile(importInput.files[0]);
    importInput.value = '';
  });

  exportBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    animateView(() => exportMenu.classList.toggle('open'))
      .enter('export-menu', { opacity: [0, 1], y: [10, 0], scale: [0.94, 1] }, { type: spring, stiffness: 380, damping: 28 })
      .exit('export-menu', { opacity: [1, 0], y: [0, 8], scale: [1, 0.95] }, { duration: 0.18, ease: [0.4, 0, 1, 1] });
  });
  document.addEventListener('click', () => {
    if (exportMenu.classList.contains('open')) {
      animateView(() => exportMenu.classList.remove('open'))
        .exit('export-menu', { opacity: [1, 0], y: [0, 8], scale: [1, 0.95] }, { duration: 0.18, ease: [0.4, 0, 1, 1] });
    }
  });
  document.getElementById('exp-bin').addEventListener('click', exportDepthBin);
  document.getElementById('exp-json').addEventListener('click', exportJsonData);
  document.getElementById('exp-obj').addEventListener('click', exportObj3D);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---------- Boucle LOD + Frustum Culling
  const frustum = new THREE.Frustum();
  const projMat = new THREE.Matrix4();
  const closestPt = new THREE.Vector3();
  let lastStats = 0;

  function updateZonesLOD(now) {
    camera.updateMatrixWorld();
    projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projMat);
    let drawnTris = 0, visibleZones = 0;
    for (const z of zoneObjects) {
      const inView = frustum.intersectsBox(z.box3);
      let desired = 5;
      if (lodMode === 'auto') {
        z.box3.clampPoint(camera.position, closestPt);
        const dist = Math.min(camera.position.distanceTo(closestPt) + 600, camera.position.distanceTo(z.center));
        if (inView) desired = dist < lodThresholds.hd10m ? 1 : dist < lodThresholds.md20m ? 2 : 5;
      } else {
        desired = lodMode;
      }
      const activeObj = z.getLOD(desired);
      for (const s of Object.keys(z.lods)) z.lods[s].mesh.visible = (Number(s) === desired) && inView;
      if (inView) { visibleZones++; drawnTris += activeObj.tris; }
    }
    if (now - lastStats > 120) {
      lastStats = now;
      statsEl.textContent = drawnTris.toLocaleString('fr-FR') + ' tri (' + Math.round((drawnTris / 1110578) * 100) + '%) · ' + visibleZones + '/' + zoneObjects.length + ' tuiles';
    }
  }

  function tick(now) {
    requestAnimationFrame(tick);
    controls.update();
    camDistMV.set(camera.position.distanceTo(controls.target));
    updateZonesLOD(now);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);
}

init();
`;

const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Lac de Sanguinet — 3D Filaire Autonome (Labo Données)</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #060f1a; font-family: system-ui, -apple-system, sans-serif; color: #e2e8f0; }
  canvas { display: block; width: 100%; height: 100%; }
  #hud {
    position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%);
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center;
    padding: 8px 14px; border-radius: 12px;
    background: rgba(10, 17, 27, 0.84);
    border: 1px solid rgba(125, 211, 252, 0.22);
    backdrop-filter: blur(12px);
    font-size: 13px; user-select: none; max-width: calc(100vw - 24px);
  }
  #hud label { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
  #hud input[type="range"] { width: 90px; accent-color: #38bdf8; cursor: pointer; }
  #exag-val { min-width: 34px; font-variant-numeric: tabular-nums; color: #7dd3fc; font-weight: 600; }
  .seg { display: inline-flex; position: relative; background: rgba(255,255,255,0.06); border-radius: 8px; padding: 2px; gap: 2px; }
  .seg button, .btn {
    position: relative; z-index: 1;
    background: transparent; color: #cbd5e1;
    border: 1px solid transparent; border-radius: 6px;
    padding: 4px 9px; font-size: 12px; cursor: pointer; white-space: nowrap;
  }
  .seg button.active { color: #e0f2fe; }
  .seg .lod-pill {
    position: absolute; inset: 0; z-index: -1; border-radius: 6px;
    background: rgba(56, 189, 248, 0.28); border: 1px solid rgba(56, 189, 248, 0.52);
    pointer-events: none;
  }
  .btn.active { background: rgba(56, 189, 248, 0.28); color: #e0f2fe; border-color: rgba(56, 189, 248, 0.52); }
  #hud.collapsed > :not(#fold-btn):not(#stats) { display: none; }
  .btn { background: rgba(56, 189, 248, 0.12); color: #bae6fd; border-color: rgba(56, 189, 248, 0.30); }
  .btn:hover, .seg button:hover { background: rgba(56, 189, 248, 0.30); }
  #pts-btn.active { background: rgba(250, 204, 21, 0.22); color: #fef08a; border-color: rgba(250, 204, 21, 0.55); }
  #stats { font-size: 11.5px; color: #94a3b8; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .exp-wrap { position: relative; }
  #export-menu {
    view-transition-name: export-menu;
    position: absolute; bottom: calc(100% + 10px); right: 0;
    display: none; flex-direction: column; gap: 4px; padding: 6px;
    border-radius: 10px; background: rgba(10, 17, 27, 0.94);
    border: 1px solid rgba(125, 211, 252, 0.28); backdrop-filter: blur(14px);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55); min-width: 195px;
  }
  #export-menu.open { display: flex; }
  #export-menu button { text-align: left; width: 100%; }
  #toast {
    position: fixed; top: 16px; left: 50%; transform: translate(-50%, -12px);
    padding: 8px 14px; border-radius: 10px; font-size: 12.5px;
    background: rgba(10, 17, 27, 0.92); border: 1px solid rgba(56, 189, 248, 0.45);
    color: #e0f2fe; opacity: 0; pointer-events: none; transition: opacity 0.2s, transform 0.2s;
  }
  #toast.show { opacity: 1; transform: translate(-50%, 0); }
</style>
</head>
<body>
<div id="toast"></div>
<input id="import-file" type="file" accept=".json,.csv,.bin" hidden>
<div id="hud">
  <button id="fold-btn" class="btn" type="button" title="Plier / déplier les contrôles">◂</button>
  <label>Relief <input id="exag" type="range" min="1" max="100" value="40"><span id="exag-val">×40</span></label>
  <div class="seg" title="Résolution du maillage">
    <button type="button" data-lod="auto" class="active">LOD Auto</button>
    <button type="button" data-lod="1">10 m</button>
    <button type="button" data-lod="2">20 m</button>
    <button type="button" data-lod="5">50 m</button>
  </div>
  <button id="z17-btn" class="btn active" type="button" title="Basculer Avant / Après Z17">Z17 : ON</button>
  <button id="pts-btn" class="btn" type="button" title="Afficher les sondes">Points</button>
  <button id="borders-btn" class="btn active" type="button" title="Limites des 12 tuiles">Zones</button>
  <button id="import-btn" class="btn" type="button" title="Importer sondes (.json/.csv) ou grille (.bin)">Importer</button>
  <div class="exp-wrap">
    <button id="export-btn" class="btn" type="button" title="Exporter les données ou le maillage 3D">Exporter ▾</button>
    <div id="export-menu">
      <button id="exp-bin" class="btn" type="button">Grille 10 m (depth_u16.bin)</button>
      <button id="exp-json" class="btn" type="button">Métadonnées + Sondes (.json)</button>
      <button id="exp-obj" class="btn" type="button">Maillage 3D (.obj)</button>
    </div>
  </div>
  <button id="reset-btn" class="btn" type="button">Réinitialiser</button>
  <span id="stats">…</span>
</div>

<!-- 1. Données bathymétriques réelles embarquées -->
<script id="lake-data" type="application/json">${JSON.stringify(metaPayload)}</script>
<script id="lake-grid-gz" type="application/octet-stream">${gridGzB64}</script>
<script id="lake-delta-gz" type="application/octet-stream">${deltaGzB64}</script>

<!-- 2. Librairies (Three.js + OrbitControls + Motion) -->
<script id="vendor-libs" type="module">${vendorJs}</script>

<!-- 3. Code lisible de la scène 3D filaire et de la fusion des données -->
<script id="lake-app" type="module">${appJs}</script>
</body>
</html>`;

writeFileSync(outPath, html, 'utf8');
console.log(`OK -> ${outPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} Ko)`);
