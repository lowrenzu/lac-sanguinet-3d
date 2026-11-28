// Enrochements portuaires HD du Lac de Cazaux-Sanguinet (3 modèles Poliigon 4K -> GLB Draco + WebP).
// Strictement placés en pied extérieur (face au large) et aux musoirs des 2 digues portuaires :
// - Digue de la Halte du Pavillon (flanc ouest face au lac + musoir nord)
// - Digue brise-lames du Port de l'Estey (flanc extérieur face au large + musoir d'entrée)
// AUCUN rocher sur les plages de sable (Caton, Beau-Rivage, Pavillon, Estey restent 100 % sable fin landais).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { getSharedDracoLoader } from './landmarks.js';

const ROCK_FILES = [
  '/models/rocks/rock_beach_010.glb',
  '/models/rocks/rock_boulder_049.glb',
  '/models/rocks/rock_boulder_054.glb',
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

export function createLakeRocksHD(parentGroup, {
  sampleGroundYAt,
  fetcher = url => fetchT(url, 'decor'),
  maxAniso = 8,
}) {
  const root = new THREE.Group();
  root.name = 'LakeRocksHD';
  parentGroup.add(root);

  let seed = 202611;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  const buckets = [[], [], []];
  const pushRock = (x, z, sBase) => {
    const kind = Math.floor(rnd() * 3);
    buckets[kind].push({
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
  };

  for (const dike of DIKE_RIPRAPS) {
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
      pushRock(rx, rz, 0.36 + rnd() * 0.30);

      // 2e rangée basse en pied de talus dans le clapot (1 bloc sur 2)
      if (i % 2 === 0) {
        const off2 = off + 0.95 + rnd() * 0.55;
        pushRock(pt.x + ox * off2, pt.z + oz * off2, 0.28 + rnd() * 0.24);
      }
    }

    // Couronne d'enrochement au musoir d'extrémité de la digue
    const tip = curve.getPoint(1.0);
    for (let k = 0; k < dike.musoirCount; k++) {
      const a = (k / dike.musoirCount) * Math.PI * 2 + rnd() * 0.3;
      const r = 1.6 + rnd() * 2.1;
      pushRock(tip.x + Math.cos(a) * r, tip.z + Math.sin(a) * r, 0.40 + rnd() * 0.34);
    }
  }

  let disposed = false;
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

  const ready = (async () => {
    const loader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());
    await Promise.all(ROCK_FILES.map(async (url, idx) => {
      const list = buckets[idx];
      if (!list.length) return;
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

        const geo = srcMesh.geometry;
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

        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        inst.name = `LakeRockInst_${idx}`;
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.frustumCulled = false;

        const col = new THREE.Color();
        for (let i = 0; i < list.length; i++) {
          const t = list[i].tint;
          col.setRGB(t, t * 0.99, t * 0.97);
          inst.setColorAt(i, col);
        }
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

        root.add(inst);
        instMeshes.push({ inst, list });
      } catch (e) {
        console.warn(`[LakeRocksHD] ${url} :`, e);
      }
    }));

    if (!disposed) updateLayout();
  })();

  return {
    root,
    ready,
    totalCount: buckets[0].length + buckets[1].length + buckets[2].length,
    updateLayout,
    setVisible: v => { root.visible = Boolean(v); },
    dispose: () => {
      disposed = true;
      for (const r of ownedRes) r?.dispose?.();
      root.removeFromParent();
    },
  };
}
