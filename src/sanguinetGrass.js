import * as THREE from 'three';

/**
 * Couche d'herbe 3D low-poly & fleurs des Landes (InstancedMesh, 2 draw calls au total, 0 allocation/frame).
 * - Brins d'herbe 3D sculptés en éventail (sommets colorés de la racine sombre à la pointe dorée)
 * - Touches de fleurs sauvages (ajonc jaune, bruyère rose, marguerite blanche)
 * - Évite automatiquement l'eau, les plages de sable nu, les routes et l'emprise des bâtiments.
 */

function buildLowPolyGrassTuftGeo() {
  // 7 brins d'herbe low-poly rayonnants en étoile 3D (aucune transparence / alphaTest -> 0 overdraw GPU)
  const blades = 7;
  const pos = [];
  const nrm = [];
  const col = [];
  let seed = 40461;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  const cRoot = new THREE.Color('#2d4a1e');
  const cMid = new THREE.Color('#5a8732');
  const cTip = new THREE.Color('#a4c952');

  for (let i = 0; i < blades; i++) {
    const ang = (i / blades) * Math.PI * 2 + (rnd() - 0.5) * 0.45;
    const dist = 0.04 + rnd() * 0.16;
    const bx = Math.cos(ang) * dist;
    const bz = Math.sin(ang) * dist;
    const h = 0.24 + rnd() * 0.26;
    const w = 0.055 + rnd() * 0.03;
    const lean = 0.10 + rnd() * 0.18;

    const tx = bx + Math.cos(ang) * lean;
    const tz = bz + Math.sin(ang) * lean;
    const mx = bx + Math.cos(ang) * lean * 0.35;
    const mz = bz + Math.sin(ang) * lean * 0.35;

    // Vecteur perpendiculaire à l'orientation du brin
    const px = -Math.sin(ang) * w;
    const pz = Math.cos(ang) * w;

    // 2 segments par brin (quad bas + triangle pointe) = 3 triangles par brin = 21 tris / touffe
    const v0 = [bx - px, 0, bz - pz];
    const v1 = [bx + px, 0, bz + pz];
    const v2 = [mx + px * 0.55, h * 0.55, mz + pz * 0.55];
    const v3 = [mx - px * 0.55, h * 0.55, mz - pz * 0.55];
    const v4 = [tx, h, tz];

    const pushV = (v, c, ny = 0.85) => {
      pos.push(v[0], v[1], v[2]);
      nrm.push(Math.cos(ang) * 0.35, ny, Math.sin(ang) * 0.35);
      col.push(c.r, c.g, c.b);
    };

    // Triangle 1 (base)
    pushV(v0, cRoot, 0.72);
    pushV(v1, cRoot, 0.72);
    pushV(v2, cMid, 0.88);
    // Triangle 2 (base)
    pushV(v0, cRoot, 0.72);
    pushV(v2, cMid, 0.88);
    pushV(v3, cMid, 0.88);
    // Triangle 3 (pointe)
    pushV(v3, cMid, 0.88);
    pushV(v2, cMid, 0.88);
    pushV(v4, cTip, 0.98);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

function buildLowPolyWildflowerGeo() {
  // Petit bouquet de 3 tiges + têtes florales low-poly (octaèdres aplatis)
  const pos = [];
  const nrm = [];
  const col = [];
  const cStem = new THREE.Color('#4a732a');
  const cFlower = new THREE.Color('#ffffff'); // teinté par instanceColor

  const offsets = [
    [0, 0, 0.30, 0.08],
    [-0.12, 0.08, 0.24, 0.065],
    [0.11, -0.09, 0.26, 0.07],
  ];

  for (const [ox, oz, h, r] of offsets) {
    // Tige fine (prisme triangulaire)
    const sw = 0.018;
    const sPts = [
      [ox - sw, 0, oz - sw],
      [ox + sw, 0, oz - sw],
      [ox, 0, oz + sw],
    ];
    for (let k = 0; k < 3; k++) {
      const a = sPts[k];
      const b = sPts[(k + 1) % 3];
      pos.push(a[0], 0, a[2], b[0], 0, b[2], ox, h, oz);
      nrm.push(0, 0.8, 0.6, 0, 0.8, 0.6, 0, 1, 0);
      col.push(cStem.r, cStem.g, cStem.b, cStem.r, cStem.g, cStem.b, cStem.r, cStem.g, cStem.b);
    }
    // Corolle low-poly (pyramide inversée 5 pans)
    const sides = 5;
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * Math.PI * 2;
      const a1 = ((k + 1) / sides) * Math.PI * 2;
      pos.push(
        ox, h + r * 0.55, oz,
        ox + Math.cos(a0) * r, h, oz + Math.sin(a0) * r,
        ox + Math.cos(a1) * r, h, oz + Math.sin(a1) * r
      );
      nrm.push(0, 1, 0, Math.cos(a0) * 0.5, 0.86, Math.sin(a0) * 0.5, Math.cos(a1) * 0.5, 0.86, Math.sin(a1) * 0.5);
      col.push(cFlower.r, cFlower.g, cFlower.b, cFlower.r, cFlower.g, cFlower.b, cFlower.r, cFlower.g, cFlower.b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

export function createSanguinetGrassLayer(scene, {
  bounds = { x0: 2740, x1: 5460, z0: -1950, z1: 620 },
  sampleGroundYAt,
  sampleSdfAt,
  roadPaths = [],
  buildingsData = [],
  grassCount = 6500,
  flowerCount = 1100,
} = {}) {
  const group = new THREE.Group();
  group.name = 'SanguinetLowPolyGrass';
  scene.add(group);

  // Grille spatiale fine (cellules de 4 m) pour serrer au plus près des trottoirs sans déborder sur le bitume
  const CELL = 4;
  const blocked = new Set();
  const roadEdgeAnchors = [];
  const markCell = (wx, wz, rad = 0) => {
    const cx = Math.round(wx / CELL);
    const cz = Math.round(wz / CELL);
    for (let dx = -rad; dx <= rad; dx++) {
      for (let dz = -rad; dz <= rad; dz++) {
        blocked.add(`${cx + dx},${cz + dz}`);
      }
    }
  };

  for (let i = 0; i < roadPaths.length; i++) {
    const pts = roadPaths[i];
    if (!pts || pts.length < 2) continue;
    for (let j = 0; j < pts.length - 1; j++) {
      const x0 = pts[j][0], z0 = pts[j][1];
      const x1 = pts[j + 1][0], z1 = pts[j + 1][1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.5) continue;
      const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
      const steps = Math.max(1, Math.ceil(len / 3.5));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const rx = x0 + (x1 - x0) * t;
        const rz = z0 + (z1 - z0) * t;
        markCell(rx, rz, 0);
        if (s % 2 === 0 && rx > bounds.x0 && rx < bounds.x1 && rz > bounds.z0 && rz < bounds.z1) {
          roadEdgeAnchors.push([rx, rz, -uz, ux]);
        }
      }
    }
  }

  for (let i = 0; i < buildingsData.length; i++) {
    const b = buildingsData[i];
    const cx = b[0] * 0.1;
    const cz = b[1] * 0.1;
    markCell(cx, cz, 1);
  }

  const isBlocked = (wx, wz) => blocked.has(`${Math.round(wx / CELL)},${Math.round(wz / CELL)}`);

  const windTime = { value: 0 };
  const addGrassWind = (mat, key, amp = 0.11) => {
    mat.onBeforeCompile = shader => {
      shader.uniforms.uWindTime = windTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uWindTime;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
float gPhase = instanceMatrix[3].x * 0.09 + instanceMatrix[3].z * 0.07;
float gH = clamp(position.y * 2.2, 0.0, 1.0);
float gGust = sin(uWindTime * 2.1 + gPhase) * 0.65 + sin(uWindTime * 3.8 + gPhase * 1.7) * 0.35;
transformed.x += gGust * ${amp.toFixed(3)} * gH * gH;
transformed.z += cos(uWindTime * 1.65 + gPhase * 1.3) * ${(amp * 0.65).toFixed(3)} * gH * gH;
#endif`);
    };
    mat.customProgramCacheKey = () => key;
    return mat;
  };

  const grassGeo = buildLowPolyGrassTuftGeo();
  const grassMat = addGrassWind(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  }), 'lowpoly-grass-wind', 0.12);

  const flowerGeo = buildLowPolyWildflowerGeo();
  const flowerMat = addGrassWind(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.74,
    metalness: 0.0,
    side: THREE.DoubleSide,
  }), 'lowpoly-flower-wind', 0.09);

  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  grassInst.castShadow = false;
  grassInst.receiveShadow = true;
  flowerInst.castShadow = false;
  flowerInst.receiveShadow = true;

  let seed = 73856093;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // Zones prioritaires (centre bourg, parcs, bords de lac, stade, camping) + diffusion générale
  const HOTSPOTS = [
    [4950, -305, 320], // Centre / Mairie / Café du Lac
    [4260, -320, 260], // Stade / Parc
    [4950, -720, 280], // Beau-Rivage
    [4920, -1020, 260], // Camping Les Oréades
    [4640, -1380, 280], // Caton arrière-plage
    [4210, -650, 240], // Halte du Pavillon
    [4650, -130, 340], // Avenue des Grands Lacs
  ];

  const GRASS_TINTS = [
    new THREE.Color('#8cb55c'),
    new THREE.Color('#779e4d'),
    new THREE.Color('#a4bf63'),
    new THREE.Color('#6a8f48'),
    new THREE.Color('#b8bd68'),
  ];
  const FLOWER_TINTS = [
    new THREE.Color('#facc15'), // Ajonc des Landes (jaune vif)
    new THREE.Color('#f472b6'), // Bruyère rose Vice City
    new THREE.Color('#f8fafc'), // Marguerite blanche
    new THREE.Color('#fb923c'), // Souci orangé
    new THREE.Color('#a855f7'), // Bruyère violette
  ];

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let gPlaced = 0;
  let fPlaced = 0;
  const maxAttempts = (grassCount + flowerCount) * 8;

  for (let a = 0; a < maxAttempts && (gPlaced < grassCount || fPlaced < flowerCount); a++) {
    let wx, wz;
    if (roadEdgeAnchors.length > 0 && rnd() < 0.78) {
      // 78 % le long de TOUTES les rues de Sanguinet (accotements, pelouses et jardins visibles depuis la voiture !)
      const anc = roadEdgeAnchors[(rnd() * roadEdgeAnchors.length) | 0];
      const side = rnd() > 0.5 ? 1 : -1;
      const off = 4.6 + Math.pow(rnd(), 1.35) * 16.0;
      const jitterAlong = (rnd() - 0.5) * 6.0;
      wx = anc[0] + anc[2] * side * off - anc[3] * jitterAlong;
      wz = anc[1] + anc[3] * side * off + anc[2] * jitterAlong;
    } else if (rnd() < 0.65) {
      const hs = HOTSPOTS[(rnd() * HOTSPOTS.length) | 0];
      const ang = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * hs[2];
      wx = hs[0] + Math.cos(ang) * rad;
      wz = hs[1] + Math.sin(ang) * rad;
    } else {
      wx = bounds.x0 + rnd() * (bounds.x1 - bounds.x0);
      wz = bounds.z0 + rnd() * (bounds.z1 - bounds.z0);
    }

    if (wx < bounds.x0 || wx > bounds.x1 || wz < bounds.z0 || wz > bounds.z1) continue;
    if (isBlocked(wx, wz)) continue;

    if (sampleSdfAt) {
      const sd = sampleSdfAt(wx, wz);
      // Laisser l'eau et les 16 premiers mètres de plage de sable nu
      if (sd > -16) continue;
    }

    const gy = sampleGroundYAt(wx, wz);
    if (gy < 0.25) continue;

    if (gPlaced < grassCount) {
      const sc = 1.15 + rnd() * 1.35;
      dummy.position.set(wx, gy - 0.02, wz);
      dummy.rotation.set((rnd() - 0.5) * 0.14, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.14);
      dummy.scale.set(sc, sc * (0.8 + rnd() * 0.55), sc);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gPlaced, dummy.matrix);
      cTmp.copy(GRASS_TINTS[(rnd() * GRASS_TINTS.length) | 0]).multiplyScalar(0.88 + rnd() * 0.26);
      grassInst.setColorAt(gPlaced, cTmp);
      gPlaced++;
    } else if (fPlaced < flowerCount) {
      const sc = 0.9 + rnd() * 0.75;
      dummy.position.set(wx, gy - 0.01, wz);
      dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
      dummy.scale.set(sc, sc * (0.85 + rnd() * 0.45), sc);
      dummy.updateMatrix();
      flowerInst.setMatrixAt(fPlaced, dummy.matrix);
      flowerInst.setColorAt(fPlaced, FLOWER_TINTS[(rnd() * FLOWER_TINTS.length) | 0]);
      fPlaced++;
    }
  }

  grassInst.count = gPlaced;
  flowerInst.count = fPlaced;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  flowerInst.computeBoundingSphere();
  grassInst.matrixAutoUpdate = false;
  grassInst.updateMatrix();
  flowerInst.matrixAutoUpdate = false;
  flowerInst.updateMatrix();

  group.add(grassInst, flowerInst);

  const update = elapsed => {
    windTime.value = elapsed;
  };

  const dispose = () => {
    grassGeo.dispose();
    flowerGeo.dispose();
    grassMat.dispose();
    flowerMat.dispose();
    grassInst.dispose();
    flowerInst.dispose();
  };

  return { group, update, dispose, counts: { grass: gPlaced, flowers: fPlaced } };
}
