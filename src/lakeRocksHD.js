// Enrochements portuaires HD du Lac de Cazaux-Sanguinet (3 modèles Poliigon 4K -> GLB Draco + WebP).
// Strictement placés en pied extérieur (face au large) et aux musoirs des 2 digues portuaires :
// - Digue de la Halte du Pavillon (flanc ouest face au lac + musoir nord)
// - Digue brise-lames du Port de l'Estey (flanc extérieur face au large + musoir d'entrée)
// AUCUN rocher sur les plages de sable (Caton, Beau-Rivage, Pavillon, Estey restent 100 % sable fin landais).
import * as THREE from 'three';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { createSharedGltfLoader } from './landmarks.js';

const ROCK_FILES = [
  '/models/rocks/rock_beach_010.glb',
  '/models/rocks/rock_boulder_049.glb',
  '/models/rocks/rock_boulder_054.glb',
  '/props_v2/enrochement_berge_lac_hq.glb',
];

// Courbes exactes des 2 digues (identiques à src/sanguinetPortsProps.js)
// outerSign = +1 -> côté extérieur face au large (normal gauche = (tz, -tx) pour sens S->N)
const DIKE_RIPRAPS = [
  {
    name: 'Digue Halte du Pavillon',
    pts: [[4106, -545], [4082, -582], [4058, -624], [4036, -668], [4020, -714], [4014, -756]],
    outerOff: 4.1,
    stepM: 2.3,
    tStart: 0.10,
    tEnd: 1.00,
    musoirCount: 10,
  },
  {
    name: "Digue Port de l'Estey",
    pts: [
      [2744, -52], [2734, -66], [2725, -88], [2720, -114], [2714, -140],
      [2707, -164], [2710, -182], [2726, -198], [2748, -212], [2770, -224],
    ],
    outerOff: 2.1,
    stepM: 2.4,
    tStart: 0.08,
    tEnd: 1.00,
    musoirCount: 10,
  },
];

function simplifyRockGeometry(srcGeo, gridN = 7) {
  const posAttr = srcGeo.attributes?.position;
  if (!posAttr) return srcGeo;
  const srcTris = srcGeo.index ? srcGeo.index.count / 3 : posAttr.count / 3;
  if (srcTris <= 280) return srcGeo;

  srcGeo.computeBoundingBox();
  const bb = srcGeo.boundingBox;
  const sx = Math.max(1e-4, bb.max.x - bb.min.x);
  const sy = Math.max(1e-4, bb.max.y - bb.min.y);
  const sz = Math.max(1e-4, bb.max.z - bb.min.z);
  const uvAttr = srcGeo.attributes?.uv || null;

  const tryGrid = n => {
    const map = new Map();
    const oldToNew = new Int32Array(posAttr.count);
    const sumX = [], sumY = [], sumZ = [], sumU = [], sumV = [], cnt = [];
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
      const gx = Math.min(n - 1, Math.max(0, Math.floor(((x - bb.min.x) / sx) * n)));
      const gy = Math.min(n - 1, Math.max(0, Math.floor(((y - bb.min.y) / sy) * n)));
      const gz = Math.min(n - 1, Math.max(0, Math.floor(((z - bb.min.z) / sz) * n)));
      const key = gx + gy * 32 + gz * 1024;
      let cid = map.get(key);
      if (cid === undefined) {
        cid = sumX.length;
        map.set(key, cid);
        sumX.push(0); sumY.push(0); sumZ.push(0);
        sumU.push(0); sumV.push(0); cnt.push(0);
      }
      oldToNew[i] = cid;
      sumX[cid] += x; sumY[cid] += y; sumZ[cid] += z;
      if (uvAttr) { sumU[cid] += uvAttr.getX(i); sumV[cid] += uvAttr.getY(i); }
      cnt[cid]++;
    }

    const indices = [];
    const idxAttr = srcGeo.index;
    const triCount = idxAttr ? (idxAttr.count / 3) | 0 : (posAttr.count / 3) | 0;
    for (let t = 0; t < triCount; t++) {
      const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
      const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
      const c0 = oldToNew[i0], c1 = oldToNew[i1], c2 = oldToNew[i2];
      if (c0 !== c1 && c1 !== c2 && c2 !== c0) indices.push(c0, c1, c2);
    }
    if (indices.length < 72) return null;

    const vCount = sumX.length;
    const outPos = new Float32Array(vCount * 3);
    const outUv = uvAttr ? new Float32Array(vCount * 2) : null;
    for (let i = 0; i < vCount; i++) {
      const c = cnt[i];
      outPos[i * 3] = sumX[i] / c;
      outPos[i * 3 + 1] = sumY[i] / c;
      outPos[i * 3 + 2] = sumZ[i] / c;
      if (outUv) { outUv[i * 2] = sumU[i] / c; outUv[i * 2 + 1] = sumV[i] / c; }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    if (outUv) out.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
    out.setIndex(indices);
    out.computeVertexNormals();
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  };

  const simplified = tryGrid(gridN) || tryGrid(gridN + 3);
  if (!simplified) return srcGeo;
  srcGeo.dispose();
  return simplified;
}

export function createLakeRocksHD(parentGroup, {
  sampleGroundYAt,
  fetcher = url => fetchT(url, 'decor'),
  maxAniso = 8,
}) {
  const root = new THREE.Group();
  root.name = 'LakeRocksHD';
  parentGroup.add(root);

  const dikeMeta = [
    { group: new THREE.Group(), cx: 4060, cz: -650, hidden: true, buckets: Array.from({ length: ROCK_FILES.length }, () => []) },
    { group: new THREE.Group(), cx: 2730, cz: -140, hidden: true, buckets: Array.from({ length: ROCK_FILES.length }, () => []) },
  ];
  dikeMeta[0].group.name = 'LakeRocksPavillon';
  dikeMeta[1].group.name = 'LakeRocksEstey';
  dikeMeta[0].group.visible = false;
  dikeMeta[1].group.visible = false;
  root.add(dikeMeta[0].group, dikeMeta[1].group);

  let seed = 202611;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  let totalCount = 0;
  const pushRock = (dikeIdx, x, z, sBase) => {
    const kind = Math.floor(rnd() * ROCK_FILES.length);
    dikeMeta[dikeIdx].buckets[kind].push({
      x,
      z,
      sx: sBase * (0.85 + rnd() * 0.30),
      sy: sBase * (0.72 + rnd() * 0.32),
      sz: sBase * (0.85 + rnd() * 0.30),
      yaw: rnd() * Math.PI * 2,
      pitch: (rnd() - 0.5) * 0.22,
      roll: (rnd() - 0.5) * 0.22,
      tint: 0.80 + rnd() * 0.22,
    });
    totalCount++;
  };

  DIKE_RIPRAPS.forEach((dike, dikeIdx) => {
    const curve = new THREE.CatmullRomCurve3(dike.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const len = curve.getLength();
    const nSteps = Math.max(8, Math.floor((len * (dike.tEnd - dike.tStart)) / dike.stepM));
    for (let i = 0; i <= nSteps; i++) {
      const t = dike.tStart + (i / nSteps) * (dike.tEnd - dike.tStart);
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      // Normale vers le côté extérieur (ouest / large, opposé au bassin portuaire est)
      const ox = tan.z;
      const oz = -tan.x;
      const wScale = 1.0 - t * 0.22;
      const off = dike.outerOff * wScale + (rnd() - 0.5) * 0.85;
      const rx = pt.x + ox * off + (rnd() - 0.5) * 0.6;
      const rz = pt.z + oz * off + (rnd() - 0.5) * 0.6;
      pushRock(dikeIdx, rx, rz, 0.36 + rnd() * 0.30);

      // 2e rangée basse en pied de talus dans le clapot (1 bloc sur 2)
      if (i % 2 === 0) {
        const off2 = off + 0.95 + rnd() * 0.55;
        pushRock(dikeIdx, pt.x + ox * off2, pt.z + oz * off2, 0.28 + rnd() * 0.24);
      }
    }

    // Couronne d'enrochement au musoir d'extrémité de la digue
    const tip = curve.getPoint(1.0);
    for (let k = 0; k < dike.musoirCount; k++) {
      const a = (k / dike.musoirCount) * Math.PI * 2 + rnd() * 0.3;
      const r = 1.6 + rnd() * 2.1;
      pushRock(dikeIdx, tip.x + Math.cos(a) * r, tip.z + Math.sin(a) * r, 0.40 + rnd() * 0.34);
    }
  });

  let disposed = false;
  let callerVisible = true;
  const instMeshes = [];
  const ownedRes = [];
  const dummy = new THREE.Object3D();

  const updateLayout = () => {
    for (const item of instMeshes) {
      const { inst, list } = item;
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        const gy = Math.max(-0.22, sampleGroundYAt(r.x, r.z));
        dummy.position.set(r.x, gy - 0.14 * r.sy, r.z);
        dummy.rotation.set(r.pitch, r.yaw, r.roll);
        dummy.scale.set(r.sx, r.sy, r.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    }
  };

  let hookedScene = null;
  let prevSceneBeforeRender = null;
  let rocksBeforeRender = null;
  const _camPos = new THREE.Vector3();

  const attachSceneCulling = () => {
    if (hookedScene || disposed) return;
    let cur = root;
    while (cur && !cur.isScene && cur.parent) cur = cur.parent;
    if (!cur || !cur.isScene) return;
    hookedScene = cur;
    prevSceneBeforeRender = cur.onBeforeRender;
    rocksBeforeRender = function (...args) {
      if (typeof prevSceneBeforeRender === 'function') prevSceneBeforeRender.apply(this, args);
      if (disposed) return;
      const cam = args[2];
      if (!cam || !cam.isPerspectiveCamera || !callerVisible) return;
      _camPos.setFromMatrixPosition(cam.matrixWorld);
      for (const dk of dikeMeta) {
        const dist = Math.hypot(_camPos.x - dk.cx, _camPos.z - dk.cz);
        if (!dk.hidden && (_camPos.y > 420 || dist > 750)) {
          dk.hidden = true;
          dk.group.visible = false;
        } else if (dk.hidden && _camPos.y < 360 && dist < 650) {
          dk.hidden = false;
          dk.group.visible = true;
        }
      }
    };
    rocksBeforeRender._prev = prevSceneBeforeRender;
    rocksBeforeRender._setPrev = fn => { prevSceneBeforeRender = fn; };
    cur.onBeforeRender = rocksBeforeRender;
  };
  attachSceneCulling();

  const ready = (async () => {
    const loader = createSharedGltfLoader();
    await Promise.all(ROCK_FILES.map(async (url, idx) => {
      const hasAny = dikeMeta[0].buckets[idx].length || dikeMeta[1].buckets[idx].length;
      if (!hasAny) return;
      try {
        await waitUnpaused();
        const res = await fetcher(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
        const buf = await res.arrayBuffer();
        if (disposed) return;
        const gltf = await new Promise((resolve, reject) => loader.parse(buf, '', resolve, reject));
        if (disposed) return;

        let srcMesh = null;
        gltf.scene.traverse(o => { if (!srcMesh && o.isMesh) srcMesh = o; });
        if (!srcMesh) return;

        const geo = simplifyRockGeometry(srcMesh.geometry, 7);
        const mat = Array.isArray(srcMesh.material) ? srcMesh.material[0] : srcMesh.material;
        if (mat) {
          if (mat.map) { mat.map.anisotropy = Math.min(8, maxAniso); ownedRes.push(mat.map); }
          if (mat.normalMap) { mat.normalMap.anisotropy = Math.min(8, maxAniso); ownedRes.push(mat.normalMap); }
          if (mat.roughnessMap) { mat.roughnessMap.anisotropy = Math.min(8, maxAniso); ownedRes.push(mat.roughnessMap); }
          mat.roughness = Math.max(0.75, mat.roughness ?? 0.9);
          mat.metalness = 0.0;
          ownedRes.push(mat);
        }
        ownedRes.push(geo);

        const col = new THREE.Color();
        for (let dIdx = 0; dIdx < dikeMeta.length; dIdx++) {
          const list = dikeMeta[dIdx].buckets[idx];
          if (!list.length) continue;
          const inst = new THREE.InstancedMesh(geo, mat, list.length);
          inst.name = `LakeRockInst_${dIdx}_${idx}`;
          inst.castShadow = false;
          inst.receiveShadow = true;
          inst.frustumCulled = true;

          for (let i = 0; i < list.length; i++) {
            const t = list[i].tint;
            col.setRGB(t, t * 0.99, t * 0.97);
            inst.setColorAt(i, col);
          }
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

          dikeMeta[dIdx].group.add(inst);
          instMeshes.push({ inst, list });
        }
      } catch (e) {
        console.warn(`[LakeRocksHD] ${url} :`, e);
      }
    }));

    if (!disposed) {
      updateLayout();
      attachSceneCulling();
    }
  })();

  return {
    root,
    ready,
    totalCount,
    updateLayout,
    setVisible: v => {
      callerVisible = Boolean(v);
      root.visible = callerVisible;
    },
    dispose: () => {
      disposed = true;
      if (hookedScene && rocksBeforeRender) {
        if (hookedScene.onBeforeRender === rocksBeforeRender) {
          hookedScene.onBeforeRender = prevSceneBeforeRender;
        } else {
          let cur = hookedScene.onBeforeRender;
          while (cur && typeof cur === 'function') {
            if (cur._prev === rocksBeforeRender) {
              cur._prev = prevSceneBeforeRender;
              cur._setPrev?.(prevSceneBeforeRender);
              break;
            }
            cur = cur._prev;
          }
        }
      }
      for (const r of ownedRes) r?.dispose?.();
      root.removeFromParent();
    },
  };
}
