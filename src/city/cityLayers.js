// Couches végétales et urbaines générées par tuiles de 500 m (Web Worker + InstancedMesh + EZ-Tree + vent GPU + LOD frustum)
import * as THREE from 'three';
import { Tree } from 'ez-tree-core';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getBarkTexture, getLeafTexture } from '../ezTreeTextures.js';
import { selectActiveTiles, parseTileKey, tileCenter, TILE_SIZE } from './tileGrid.js';

const MAX_PINES_LOD0 = 9000;
const MAX_OAKS_LOD0 = 3500;
const MAX_PINES_LOD1 = 28000;
const MAX_OAKS_LOD1 = 9000;
const MAX_CACHE = 36;
const TILE_CHECK_INTERVAL = 0.25; // 4 Hz
const LOD0_DIST = 320;
const LOD1_MAX_DIST = 1800;

const PINE_PALETTE = [
  new THREE.Color('#7a9984'),
  new THREE.Color('#8da67d'),
  new THREE.Color('#aab87a'),
  new THREE.Color('#c2c17b'),
];
const OAK_PALETTE = [
  new THREE.Color('#7f9f72'),
  new THREE.Color('#97b373'),
  new THREE.Color('#b4bc74'),
  new THREE.Color('#bfa66f'),
];

function buildNormalizedEzTree(spec) {
  const t = new Tree();
  t.loadFromJson(spec);
  const trunkGeo = t.branchesMesh.geometry.clone();
  const crownGeo = t.leavesMesh.geometry.clone();
  t.branchesMesh.geometry.dispose();
  t.leavesMesh.geometry.dispose();
  trunkGeo.computeBoundingBox();
  crownGeo.computeBoundingBox();
  const bb = trunkGeo.boundingBox.clone().union(crownGeo.boundingBox);
  const h = Math.max(0.01, bb.max.y - bb.min.y);
  const rx = Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.z), Math.abs(bb.max.z), 0.01);
  const sxz = 1 / rx;
  const sy = 1 / h;
  const y0 = bb.min.y;
  for (const g of [trunkGeo, crownGeo]) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i) * sxz, (p.getY(i) - y0) * sy, p.getZ(i) * sxz);
    }
    p.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    if (g.boundingSphere) g.boundingSphere.radius += 0.2;
  }
  return { trunkGeo, crownGeo };
}

function addWindShader(mat, uWindTime, amp = 0.045, cacheKey = 'city-wind') {
  const tslMod = globalThis.__LAKE_TSL__;
  if (tslMod?.addCityWindTSL) {
    return tslMod.addCityWindTSL(mat, uWindTime, amp);
  }
  mat.onBeforeCompile = shader => {
    shader.uniforms.uCityWindTime = uWindTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uCityWindTime;\nvarying float vCityCrownH;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCityCrownH = clamp(position.y, 0.0, 1.0);
        float cityHeightK = smoothstep(0.28, 1.0, vCityCrownH);
        float cityPhase = position.x * 0.8 + position.z * 0.8;
        #ifdef USE_INSTANCING
          cityPhase += instanceMatrix[3][0] * 0.037 + instanceMatrix[3][2] * 0.029;
        #endif
        transformed.x += sin(uCityWindTime * 1.45 + cityPhase) * ${amp.toFixed(4)} * cityHeightK;
        transformed.z += cos(uCityWindTime * 1.12 + cityPhase * 1.3) * ${(amp * 0.65).toFixed(4)} * cityHeightK;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vCityCrownH;`)
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if ( NUM_DIR_LIGHTS > 0 )
        {
          vec3 cSunDir = directionalLights[ 0 ].direction;
          vec3 cSunCol = directionalLights[ 0 ].color;
          float cNdotL = dot( geometryNormal, cSunDir );
          float cWrap = clamp( ( cNdotL + 0.45 ) / 1.45, 0.0, 1.0 ) * ( 1.0 - clamp( cNdotL, 0.0, 1.0 ) );
          vec3 cBackDir = normalize( -cSunDir + geometryNormal * 0.35 );
          float cTrans = pow( clamp( dot( geometryViewDir, cBackDir ), 0.0, 1.0 ), 2.5 );
          float cMask = smoothstep( 0.28, 0.95, vCityCrownH );
          reflectedLight.directDiffuse += ( diffuseColor.rgb / PI ) * cSunCol * vec3( 1.20, 1.04, 0.58 ) * ( cWrap * 0.22 + cTrans * cMask * 0.48 );
        }
        #endif`
      );
  };
  mat.customProgramCacheKey = () => cacheKey;
  return mat;
}

function makeCityTrunkLod1(rBot = 0.11, rTop = 0.04, h = 0.80) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, 3, 1, true);
  g.translate(0, h * 0.5, 0);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function makeCityCrownLod1(tiers) {
  const cards = [];
  for (const [y, w, hCard, rx, ry] of tiers) {
    const p = new THREE.PlaneGeometry(w, hCard);
    p.rotateX(rx);
    p.rotateY(ry);
    p.translate(0, y, 0);
    cards.push(p);
  }
  const merged = mergeGeometries(cards, false);
  for (const c of cards) c.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export function createCityLayers(scene, { sdf, relief, nx, nz, cell, xmin, zmin, getExag, getWaterY, sampleSurfaceYAt }) {
  const root = new THREE.Group();
  root.name = 'CityProceduralForest';
  scene.add(root);

  const lodRoot = new THREE.Object3D();
  lodRoot.name = 'CityProceduralForestLOD';
  lodRoot.isLOD = true;
  lodRoot.autoUpdate = true;
  root.add(lodRoot);

  const uWindTime = { value: 0 };

  const pineProto = buildNormalizedEzTree({
    seed: 44166,
    type: 'deciduous',
    bark: { type: 'pine', tint: 0xd8c3b2, flatShading: false, textured: true, textureScale: { x: 1, y: 2 } },
    branch: {
      levels: 1,
      angle: { 1: 68, 2: 48, 3: 45 },
      children: { 0: 4, 1: 0, 2: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.018 },
      gnarliness: { 0: 0.04, 1: 0.07, 2: 0.06, 3: 0 },
      length: { 0: 36, 1: 12.5, 2: 6.5, 3: 1 },
      radius: { 0: 1.15, 1: 0.56, 2: 0.50, 3: 0.5 },
      sections: { 0: 4, 1: 2, 2: 2, 3: 2 },
      segments: { 0: 5, 1: 3, 2: 3, 3: 3 },
      start: { 1: 0.62, 2: 0.32, 3: 0.3 },
      taper: { 0: 0.52, 1: 0.68, 2: 0.72, 3: 0.7 },
      twist: { 0: 0.04, 1: 0.05, 2: 0, 3: 0 },
    },
    leaves: { type: 'pine', billboard: 'double', angle: 28, count: 4, start: 0.14, size: 11.4, sizeVariance: 0.35, tint: 0x99b88a, alphaTest: 0.36 },
    trellis: { enabled: false },
  });

  const oakProto = buildNormalizedEzTree({
    seed: 35729,
    type: 'deciduous',
    bark: { type: 'oak', tint: 0xcbc2b4, flatShading: false, textured: true, textureScale: { x: 1, y: 3 } },
    branch: {
      levels: 1,
      angle: { 1: 54, 2: 56, 3: 35 },
      children: { 0: 4, 1: 0, 2: 0 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: -0.008 },
      gnarliness: { 0: 0.06, 1: 0.14, 2: 0.14, 3: 0 },
      length: { 0: 26, 1: 13.0, 2: 8.0, 3: 1 },
      radius: { 0: 1.50, 1: 0.72, 2: 0.58, 3: 0.5 },
      sections: { 0: 4, 1: 2, 2: 2, 3: 2 },
      segments: { 0: 5, 1: 3, 2: 3, 3: 3 },
      start: { 1: 0.35, 2: 0.18, 3: 0.2 },
      taper: { 0: 0.62, 1: 0.58, 2: 0.65, 3: 0.7 },
      twist: { 0: -0.14, 1: 0.22, 2: 0, 3: 0 },
    },
    leaves: { type: 'oak', billboard: 'double', angle: 40, count: 4, start: 0.12, size: 11.6, sizeVariance: 0.42, tint: 0xc2b886, alphaTest: 0.40 },
    trellis: { enabled: false },
  });

  const pineTrunk1Geo = makeCityTrunkLod1(0.11, 0.04, 0.82);
  const oakTrunk1Geo = makeCityTrunkLod1(0.16, 0.05, 0.62);
  const pineCrown1Geo = makeCityCrownLod1([
    [0.72, 1.72, 1.72, -Math.PI / 2 + 0.16, 0.2],
    [0.88, 1.48, 1.48, -Math.PI / 2 - 0.14, 1.2],
    [0.78, 1.60, 0.44, 0.0, 0.3],
    [0.78, 1.60, 0.44, 0.0, 1.87],
  ]);
  const oakCrown1Geo = makeCityCrownLod1([
    [0.54, 1.68, 1.68, -Math.PI / 2 + 0.22, 0.3],
    [0.76, 1.52, 1.52, -Math.PI / 2 - 0.18, 1.4],
    [0.64, 1.68, 0.62, 0.0, 0.2],
    [0.64, 1.68, 0.62, 0.0, 1.77],
  ]);

  const pineBarkMat = new THREE.MeshStandardMaterial({
    map: getBarkTexture('pine', 'color', { x: 1, y: 2 }),
    color: '#d4b8a4',
    roughness: 0.94,
  });
  const oakBarkMat = new THREE.MeshStandardMaterial({
    map: getBarkTexture('oak', 'color', { x: 1, y: 3 }),
    color: '#bfb7aa',
    roughness: 0.95,
  });
  const pineLeafMat = addWindShader(
    new THREE.MeshStandardMaterial({
      map: getLeafTexture('pine'),
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.86,
    }),
    uWindTime,
    0.042,
    'city-pine-wind-sss'
  );
  const oakLeafMat = addWindShader(
    new THREE.MeshStandardMaterial({
      map: getLeafTexture('oak'),
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.88,
    }),
    uWindTime,
    0.034,
    'city-oak-wind-sss'
  );

  const pineTrunks = new THREE.InstancedMesh(pineProto.trunkGeo, pineBarkMat, MAX_PINES_LOD0);
  const pineCrowns = new THREE.InstancedMesh(pineProto.crownGeo, pineLeafMat, MAX_PINES_LOD0);
  const oakTrunks = new THREE.InstancedMesh(oakProto.trunkGeo, oakBarkMat, MAX_OAKS_LOD0);
  const oakCrowns = new THREE.InstancedMesh(oakProto.crownGeo, oakLeafMat, MAX_OAKS_LOD0);
  const pineTrunks1 = new THREE.InstancedMesh(pineTrunk1Geo, pineBarkMat, MAX_PINES_LOD1);
  const pineCrowns1 = new THREE.InstancedMesh(pineCrown1Geo, pineLeafMat, MAX_PINES_LOD1);
  const oakTrunks1 = new THREE.InstancedMesh(oakTrunk1Geo, oakBarkMat, MAX_OAKS_LOD1);
  const oakCrowns1 = new THREE.InstancedMesh(oakCrown1Geo, oakLeafMat, MAX_OAKS_LOD1);

  // Initialise le tampon instanceColor pour les couronnes multi-tons (même shader sur LOD0 & LOD1)
  const _initCol = new THREE.Color('#ffffff');
  pineCrowns.setColorAt(0, _initCol);
  oakCrowns.setColorAt(0, _initCol);
  pineCrowns1.setColorAt(0, _initCol);
  oakCrowns1.setColorAt(0, _initCol);

  const allMeshes = [pineTrunks, pineCrowns, oakTrunks, oakCrowns, pineTrunks1, pineCrowns1, oakTrunks1, oakCrowns1];
  for (const m of allMeshes) {
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false; // visibilité pilotée par tuiles actives + frustum
    m.castShadow = false;
    m.receiveShadow = true;
    m.raycast = () => {}; // Règle O10 : exclu des raycasts
    lodRoot.add(m);
  }

  const cache = new Map(); // LRU key -> { ring, pines, oaks, packed }
  let activeTiles = new Map();
  let pendingTiles = new Set();
  let lastCheckSec = -10;
  let dirtyPack = false;
  let forceLodRebuild = true;

  const worker = new Worker(new URL('./cityWorker.js', import.meta.url), { type: 'module' });
  const sdfCopy = new Int16Array(sdf);
  const relCopy = new Uint16Array(relief);
  worker.postMessage(
    { type: 'init', sdf: sdfCopy, relief: relCopy, nx, nz, cell, xmin, zmin },
    [sdfCopy.buffer, relCopy.buffer],
  );

  worker.onmessage = ev => {
    const msg = ev.data;
    if (msg.type !== 'tileReady') return;
    pendingTiles.delete(`${msg.key}:${msg.ring}`);
    if (cache.has(msg.key)) cache.delete(msg.key);
    cache.set(msg.key, { key: msg.key, ring: msg.ring, pines: msg.pines, oaks: msg.oaks, packed: null });
    while (cache.size > MAX_CACHE) {
      const oldestKey = cache.keys().next().value;
      cache.delete(oldestKey);
    }
    if (activeTiles.get(msg.key) === msg.ring) dirtyPack = true;
  };

  // Objets préalloués (O8 : zéro allocation dans la boucle)
  const _dummy = new THREE.Object3D();
  const _tintCol = new THREE.Color();
  let packTask = null;

  const pickTone = (palette, x, z, warmShift = 0) => {
    const h = Math.abs(Math.sin(x * 0.0173 + z * 0.0231) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(x * 0.0419 - z * 0.0137) * 29311.127) % 1;
    const idxF = h * (palette.length - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(palette.length - 1, i0 + 1);
    _tintCol.copy(palette[i0]).lerp(palette[i1], idxF - i0);
    _tintCol.multiplyScalar(0.88 + h2 * 0.22);
    if (warmShift > 0) _tintCol.r = Math.min(1.22, _tintCol.r + warmShift);
    return _tintCol;
  };

  function schedulePack() {
    const entries = [];
    for (const [k, ring] of activeTiles) {
      const data = cache.get(k);
      if (data && data.ring === ring && !data.packed) entries.push(data);
    }
    if (!entries.length) {
      packTask = null;
      forceLodRebuild = true;
      return;
    }
    packTask = { entries, eIdx: 0, pOff: 0, oOff: 0, pWrite: 0, oWrite: 0, cur: null };
  }

  function stepPackSlice() {
    if (!packTask) return;
    const t0 = performance.now();
    const ex = getExag?.() ?? 1;
    const landScale = 1 + (ex - 1) * 0.04;
    const wy = getWaterY?.() ?? 0;
    const r = packTask;

    while (r.eIdx < r.entries.length) {
      const ent = r.entries[r.eIdx];
      if (!r.cur) {
        const pMax = (ent.pines.length / 5) | 0;
        const oMax = (ent.oaks.length / 5) | 0;
        const { tx, tz } = parseTileKey(ent.key);
        const { cx, cz } = tileCenter(tx, tz);
        r.cur = {
          pMats: new Float32Array(pMax * 16),
          pCols: new Float32Array(pMax * 3),
          oMats: new Float32Array(oMax * 16),
          oCols: new Float32Array(oMax * 3),
          pCount: 0, oCount: 0,
          cx, cy: 12, cz,
          r: TILE_SIZE * 0.72,
          lodState: 'init',
        };
      }
      const c = r.cur;
      while (r.pOff + 4 < ent.pines.length) {
        const x = ent.pines[r.pOff];
        const relM = ent.pines[r.pOff + 1];
        const z = ent.pines[r.pOff + 2];
        if (!(x > 2650 && x < 5800 && z > -1950 && z < 480)) {
          const sc = ent.pines[r.pOff + 3];
          const yaw = ent.pines[r.pOff + 4];
          const y = sampleSurfaceYAt ? sampleSurfaceYAt(x, z) - 0.14 : Math.max(wy - 0.1, relM * landScale);
          _dummy.position.set(x, y, z);
          _dummy.rotation.set(0, yaw, 0);
          _dummy.scale.set(3.55 * sc, 11.8 * sc, 3.55 * sc);
          _dummy.updateMatrix();
          c.pMats.set(_dummy.matrix.elements, c.pCount * 16);
          const col = pickTone(PINE_PALETTE, x, z, 0);
          c.pCols[c.pCount * 3] = col.r;
          c.pCols[c.pCount * 3 + 1] = col.g;
          c.pCols[c.pCount * 3 + 2] = col.b;
          c.pCount++;
        }
        r.pOff += 5;
        if (performance.now() - t0 > 3.2) return;
      }
      while (r.oOff + 4 < ent.oaks.length) {
        const x = ent.oaks[r.oOff];
        const relM = ent.oaks[r.oOff + 1];
        const z = ent.oaks[r.oOff + 2];
        if (!(x > 2650 && x < 5800 && z > -1950 && z < 480)) {
          const sc = ent.oaks[r.oOff + 3];
          const yaw = ent.oaks[r.oOff + 4];
          const y = sampleSurfaceYAt ? sampleSurfaceYAt(x, z) - 0.14 : Math.max(wy - 0.1, relM * landScale);
          _dummy.position.set(x, y, z);
          _dummy.rotation.set(0, yaw, 0);
          _dummy.scale.set(4.15 * sc, 8.8 * sc, 4.15 * sc);
          _dummy.updateMatrix();
          c.oMats.set(_dummy.matrix.elements, c.oCount * 16);
          const col = pickTone(OAK_PALETTE, x, z, 0.03);
          c.oCols[c.oCount * 3] = col.r;
          c.oCols[c.oCount * 3 + 1] = col.g;
          c.oCols[c.oCount * 3 + 2] = col.b;
          c.oCount++;
        }
        r.oOff += 5;
        if (performance.now() - t0 > 3.2) return;
      }
      ent.packed = c;
      r.eIdx++;
      r.pOff = 0;
      r.oOff = 0;
      r.cur = null;
    }

    packTask = null;
    forceLodRebuild = true;
  }

  const _frustum = new THREE.Frustum();
  const _projMat = new THREE.Matrix4();
  const _sphere = new THREE.Sphere();
  const _camPos = new THREE.Vector3();
  const _fwd = new THREE.Vector3();
  let lastCamX = 1e9, lastCamY = 1e9, lastCamZ = 1e9;
  let lastFwdX = 0, lastFwdY = 0, lastFwdZ = 0;

  lodRoot.update = camera => {
    if (!camera || camera.isOrthographicCamera) return;
    _camPos.setFromMatrixPosition(camera.matrixWorld);
    _fwd.set(0, 0, -1).transformDirection(camera.matrixWorld);
    const moved = Math.hypot(_camPos.x - lastCamX, _camPos.y - lastCamY, _camPos.z - lastCamZ);
    const turned = Math.hypot(_fwd.x - lastFwdX, _fwd.y - lastFwdY, _fwd.z - lastFwdZ);
    if (!forceLodRebuild && moved < 10 && turned < 0.03) return;

    lastCamX = _camPos.x; lastCamY = _camPos.y; lastCamZ = _camPos.z;
    lastFwdX = _fwd.x; lastFwdY = _fwd.y; lastFwdZ = _fwd.z;
    _projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projMat);

    const visibleTiles = [];
    let stateChanged = forceLodRebuild;
    for (const [k, ring] of activeTiles) {
      const data = cache.get(k);
      if (!data || data.ring !== ring || !data.packed) continue;
      const pk = data.packed;
      if (pk.pCount === 0 && pk.oCount === 0) continue;
      const dist = Math.max(0, Math.hypot(pk.cx - _camPos.x, pk.cy - _camPos.y, pk.cz - _camPos.z) - pk.r * 0.5);
      let nextState;
      if (dist > LOD1_MAX_DIST) nextState = 'off';
      else {
        _sphere.center.set(pk.cx, pk.cy, pk.cz);
        _sphere.radius = pk.r;
        if (!_frustum.intersectsSphere(_sphere)) nextState = 'off';
        else nextState = dist <= LOD0_DIST ? 'lod0' : 'lod1';
      }
      if (nextState !== pk.lodState) { pk.lodState = nextState; stateChanged = true; }
      if (nextState !== 'off') visibleTiles.push(pk);
    }

    if (!stateChanged) return;
    forceLodRebuild = false;

    let p0 = 0, o0 = 0, p1 = 0, o1 = 0;
    const pT0Arr = pineTrunks.instanceMatrix.array, pC0Arr = pineCrowns.instanceMatrix.array, pC0Col = pineCrowns.instanceColor.array;
    const oT0Arr = oakTrunks.instanceMatrix.array, oC0Arr = oakCrowns.instanceMatrix.array, oC0Col = oakCrowns.instanceColor.array;
    const pT1Arr = pineTrunks1.instanceMatrix.array, pC1Arr = pineCrowns1.instanceMatrix.array, pC1Col = pineCrowns1.instanceColor.array;
    const oT1Arr = oakTrunks1.instanceMatrix.array, oC1Arr = oakCrowns1.instanceMatrix.array, oC1Col = oakCrowns1.instanceColor.array;

    for (const pk of visibleTiles) {
      if (pk.lodState === 'lod0') {
        const pn = Math.min(pk.pCount, MAX_PINES_LOD0 - p0);
        if (pn > 0) {
          pT0Arr.set(pk.pMats.subarray(0, pn * 16), p0 * 16);
          pC0Arr.set(pk.pMats.subarray(0, pn * 16), p0 * 16);
          pC0Col.set(pk.pCols.subarray(0, pn * 3), p0 * 3);
          p0 += pn;
        }
        const on = Math.min(pk.oCount, MAX_OAKS_LOD0 - o0);
        if (on > 0) {
          oT0Arr.set(pk.oMats.subarray(0, on * 16), o0 * 16);
          oC0Arr.set(pk.oMats.subarray(0, on * 16), o0 * 16);
          oC0Col.set(pk.oCols.subarray(0, on * 3), o0 * 3);
          o0 += on;
        }
      } else {
        const pn = Math.min(pk.pCount, MAX_PINES_LOD1 - p1);
        if (pn > 0) {
          pT1Arr.set(pk.pMats.subarray(0, pn * 16), p1 * 16);
          pC1Arr.set(pk.pMats.subarray(0, pn * 16), p1 * 16);
          pC1Col.set(pk.pCols.subarray(0, pn * 3), p1 * 3);
          p1 += pn;
        }
        const on = Math.min(pk.oCount, MAX_OAKS_LOD1 - o1);
        if (on > 0) {
          oT1Arr.set(pk.oMats.subarray(0, on * 16), o1 * 16);
          oC1Arr.set(pk.oMats.subarray(0, on * 16), o1 * 16);
          oC1Col.set(pk.oCols.subarray(0, on * 3), o1 * 3);
          o1 += on;
        }
      }
    }

    pineTrunks.count = pineCrowns.count = p0;
    pineTrunks.visible = pineCrowns.visible = p0 > 0;
    if (p0) { pineTrunks.instanceMatrix.needsUpdate = true; pineCrowns.instanceMatrix.needsUpdate = true; pineCrowns.instanceColor.needsUpdate = true; }

    oakTrunks.count = oakCrowns.count = o0;
    oakTrunks.visible = oakCrowns.visible = o0 > 0;
    if (o0) { oakTrunks.instanceMatrix.needsUpdate = true; oakCrowns.instanceMatrix.needsUpdate = true; oakCrowns.instanceColor.needsUpdate = true; }

    pineTrunks1.count = pineCrowns1.count = p1;
    pineTrunks1.visible = pineCrowns1.visible = p1 > 0;
    if (p1) { pineTrunks1.instanceMatrix.needsUpdate = true; pineCrowns1.instanceMatrix.needsUpdate = true; pineCrowns1.instanceColor.needsUpdate = true; }

    oakTrunks1.count = oakCrowns1.count = o1;
    oakTrunks1.visible = oakCrowns1.visible = o1 > 0;
    if (o1) { oakTrunks1.instanceMatrix.needsUpdate = true; oakCrowns1.instanceMatrix.needsUpdate = true; oakCrowns1.instanceColor.needsUpdate = true; }
  };

  function update(sec, camPos, hidden = false) {
    if (root.visible !== !hidden) root.visible = !hidden;
    if (hidden) return;
    uWindTime.value = sec;

    if (sec - lastCheckSec >= TILE_CHECK_INTERVAL) {
      lastCheckSec = sec;
      const next = selectActiveTiles(camPos.x, camPos.z, activeTiles);
      let changed = next.size !== activeTiles.size;
      if (!changed) {
        for (const [k, r] of next) {
          if (activeTiles.get(k) !== r) { changed = true; break; }
        }
      }
      if (changed) {
        activeTiles = next;
        for (const [k, ring] of activeTiles) {
          const cached = cache.get(k);
          if (!cached || cached.ring !== ring) {
            const pKey = `${k}:${ring}`;
            if (!pendingTiles.has(pKey)) {
              pendingTiles.add(pKey);
              const { tx, tz } = parseTileKey(k);
              worker.postMessage({ type: 'loadTile', key: k, tx, tz, ring });
            }
          }
        }
        dirtyPack = true;
        forceLodRebuild = true;
      }
    }

    if (dirtyPack) {
      dirtyPack = false;
      schedulePack();
    }
    stepPackSlice();
  }

  return {
    root,
    update,
    dispose() {
      worker.terminate();
      for (const m of allMeshes) m.dispose();
      pineProto.trunkGeo.dispose();
      pineProto.crownGeo.dispose();
      oakProto.trunkGeo.dispose();
      oakProto.crownGeo.dispose();
      pineTrunk1Geo.dispose();
      oakTrunk1Geo.dispose();
      pineCrown1Geo.dispose();
      oakCrown1Geo.dispose();
      pineBarkMat.dispose();
      oakBarkMat.dispose();
      pineLeafMat.dispose();
      oakLeafMat.dispose();
    },
  };
}
