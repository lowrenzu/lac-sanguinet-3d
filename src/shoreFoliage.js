import * as THREE from 'three';
import { extendMaterialShader } from './shaderUtils.js';

/**
 * Végétation dunaire (oyats / laîches animées au vent), bois flotté et roselières
 * calibrées sur l'imagerie satellite Google Maps de la façade Sanguinet
 * (Delta de la Gourgue, Av. de Losa, Ouest Estey / Méoule, Tchin-Tchan, Sabas / Aigrettes).
 */

// Plages sableuses ouvertes & bassins portuaires vérifiés sur Google Maps satellite (aucun roseau)
export function isClearSwimmingBeach(x, z) {
  if (x >= 4880 && x <= 5105 && z >= -868 && z <= -690) return true; // Port & Plage de Beau-Rivage + Chez Madame
  const dxPav = x - 4253, dzPav = z + 630;
  if (dxPav * dxPav + dzPav * dzPav < 140 * 140) return true;        // Plage du Pavillon (~200 m sable ouvert)
  const dxSan = x - 3722, dzSan = z + 363;
  if (dxSan * dxSan + dzSan * dzSan < 56 * 56) return true;          // Anse Sandaya / Av. de Losa (~80 m)
  const dxEst = x - 2770, dzEst = z + 40;
  if (dxEst * dxEst + dzEst * dzEst < 78 * 78) return true;          // Bassin Port de l'Estey
  const dxCat = x - 4808, dzCat = z + 1508;
  if (dxCat * dxCat + dzCat * dzCat < 88 * 88) return true;          // Plage de Caton centre (~150 m)
  const dxJm = x - 3476, dzJm = z + 330;
  if (dxJm * dxJm + dzJm * dzJm < 28 * 28) return true;              // Mise à l'eau J'M Voile
  return false;
}

function makeOyatsTexture() {
  const N = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, N, N);

  let seed = 48271;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  const blades = 42;
  for (let i = 0; i < blades; i++) {
    const t = i / (blades - 1);
    const baseX = N * (0.30 + 0.40 * t + (rnd() - 0.5) * 0.08);
    const lean = (t - 0.5) * 1.50 + (rnd() - 0.5) * 0.45;
    const h = N * (0.44 + rnd() * 0.48);
    const tipX = baseX + lean * h * 0.58;
    const tipY = N - h;
    const cpX = baseX + lean * h * 0.22;
    const cpY = N - h * 0.58;
    const wBase = 7.0 + rnd() * 5.2;

    const grad = ctx.createLinearGradient(baseX, N, tipX, tipY);
    const dryTip = rnd() > 0.42;
    grad.addColorStop(0.0, '#243116');
    grad.addColorStop(0.32, '#435826');
    grad.addColorStop(0.70, dryTip ? '#8d8a46' : '#637a36');
    grad.addColorStop(1.0, dryTip ? '#d5c280' : '#9aa656');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - wBase * 0.5, N);
    ctx.quadraticCurveTo(cpX - wBase * 0.22, cpY, tipX, tipY);
    ctx.quadraticCurveTo(cpX + wBase * 0.22, cpY, baseX + wBase * 0.5, N);
    ctx.closePath();
    ctx.fill();

    // Quelques épis dorés d'oyat en haut des tiges hautes
    if (dryTip && h > N * 0.72 && rnd() < 0.32) {
      ctx.save();
      ctx.translate(tipX, tipY + 18);
      ctx.rotate(lean * 0.5);
      ctx.fillStyle = 'rgba(222, 202, 144, 0.90)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  return tex;
}

function makeDriftwoodTexture() {
  const N = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#b4aa9a';
  ctx.fillRect(0, 0, N, N);
  let seed = 9187;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 95; i++) {
    const x = rnd() * N;
    const w = 1 + rnd() * 2.5;
    const shade = 140 + Math.round(rnd() * 65);
    ctx.fillStyle = `rgba(${shade}, ${shade - 8}, ${shade - 20}, 0.42)`;
    ctx.fillRect(x, 0, w, N);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildTuftGeometry() {
  // 3 plans croisés à 60° (étoile 3D) : volume convaincant sous tous les angles, 6 triangles par touffe
  const w = 0.78, h = 0.62;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let p = 0; p < 3; p++) {
    const a = (p * Math.PI) / 3;
    const dx = Math.cos(a) * w * 0.5;
    const dz = Math.sin(a) * w * 0.5;
    const base = p * 4;
    positions.push(
      -dx, 0, -dz,
       dx, 0,  dz,
       dx, h,  dz,
      -dx, h, -dz,
    );
    // Normales inclinées vers le haut pour un éclairage solaire homogène sans faces noires
    normals.push(
      0, 0.92, 0.39,
      0, 0.92, 0.39,
      0, 0.98, 0.20,
      0, 0.98, 0.20,
    );
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildDriftwoodGeometry() {
  const geo = new THREE.CylinderGeometry(0.085, 0.145, 2.8, 7, 4);
  geo.rotateZ(Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // Légère courbure organique de tronc flotté
    const bend = Math.sin(x * 1.05) * 0.11;
    pos.setZ(i, pos.getZ(i) + bend);
    pos.setY(i, pos.getY(i) + Math.abs(bend) * 0.25);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createShoreFoliage(scene, { sampleSdfAt, sampleGroundYAt }) {
  const group = new THREE.Group();
  group.name = 'ShoreFoliage';
  scene.add(group);

  const windUniform = { value: 0 };

  // Zones des 4 grandes plages sableuses du lac (emprises réelles)
  const BEACH_ZONES = [
    { name: 'Caton',       x0: 4540, x1: 4940, z0: -1580, z1: -1200, target: 1350, logs: 20 },
    { name: 'Beaurivage',  x0: 4880, x1: 5055, z0: -1120, z1: -932,  target: 420,  logs: 8 },
    { name: 'Pavillon',    x0: 4030, x1: 4470, z0: -810,  z1: -530,  target: 750,  logs: 12 },
    { name: 'Estey',       x0: 2790, x1: 3260, z0: -310,  z1: 20,    target: 550,  logs: 10 },
  ];

  let seed = 13379;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // ---------- 1. Touffes d'oyats & herbes dunaires ----------
  const tuftTransforms = [];
  const tuftColors = [];
  const tmpCol = new THREE.Color();

  for (const bz of BEACH_ZONES) {
    let placed = 0;
    const maxTries = bz.target * 14;
    for (let t = 0; t < maxTries && placed < bz.target; t++) {
      const wx = bz.x0 + rnd() * (bz.x1 - bz.x0);
      const wz = bz.z0 + rnd() * (bz.z1 - bz.z0);
      const sd = sampleSdfAt(wx, wz);
      // sd < 0 = sur la terre ferme ; bande dunaire naturelle de 6 m à 38 m du bord de l'eau
      if (sd > -6.0 || sd < -38.0) continue;
      const distShore = -sd;
      // Gradient organique : dense près de la lisière forestière (20..36 m), clairsemé sur le sable ouvert (6..18 m)
      const density = distShore < 15
        ? ((distShore - 6) / 9) * 0.34
        : 0.35 + ((distShore - 15) / 23) * 0.65;
      // Regroupement en taches naturelles
      const clump = Math.sin(wx * 0.17 + wz * 0.13) * Math.cos(wx * 0.09 - wz * 0.21) * 0.5 + 0.5;
      if (rnd() > density * (0.45 + 0.85 * clump)) continue;

      const y = sampleGroundYAt(wx, wz);
      if (y < 0.25 || y > 16) continue;

      const sc = (0.68 + rnd() * 0.88) * (distShore < 14 ? 0.78 : 1.0);
      tuftTransforms.push({ x: wx, y: y - 0.03, z: wz, ry: rnd() * Math.PI * 2, sx: sc, sy: sc * (0.85 + rnd() * 0.45) });

      // Variation naturelle olive / paille dorée
      tmpCol.setHSL(0.19 + rnd() * 0.06, 0.28 + rnd() * 0.16, 0.44 + rnd() * 0.16);
      tuftColors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      placed++;
    }
  }

  const tuftGeo = buildTuftGeometry();
  const tuftTex = makeOyatsTexture();
  const tuftMat = new THREE.MeshStandardMaterial({
    map: tuftTex,
    alphaTest: 0.34,
    roughness: 0.88,
    metalness: 0.0,
    emissive: new THREE.Color('#202b14'),
    emissiveIntensity: 0.10,
    side: THREE.DoubleSide,
  });
  extendMaterialShader(tuftMat, 'shore-oyats-sss', shader => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uWindTime;\nvarying float vBladeH;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBladeH = clamp(uv.y, 0.0, 1.0);
        vec4 instW = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = position.y * position.y * 0.32;
        float gust = sin(uWindTime * 1.85 + instW.x * 0.24 + instW.z * 0.19)
                   + 0.45 * sin(uWindTime * 3.1 + instW.x * 0.55 - instW.z * 0.42);
        transformed.x += gust * sway;
        transformed.z += gust * sway * 0.55;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vBladeH;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if ( NUM_DIR_LIGHTS > 0 )
{
  vec3 gSunDir = directionalLights[ 0 ].direction;
  vec3 gSunCol = directionalLights[ 0 ].color;
  vec3 gBackDir = normalize( -gSunDir + geometryNormal * 0.35 );
  float gTrans = pow( clamp( dot( geometryViewDir, gBackDir ), 0.0, 1.0 ), 2.4 );
  float gWrap = clamp( ( dot( geometryNormal, gSunDir ) + 0.40 ) / 1.40, 0.0, 1.0 );
  reflectedLight.directDiffuse += ( diffuseColor.rgb / PI ) * gSunCol * vec3( 1.24, 1.10, 0.62 ) * ( gWrap * 0.16 + gTrans * vBladeH * 0.54 );
}
#endif`);
  });

  const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftTransforms.length);
  tuftMesh.receiveShadow = true;
  tuftMesh.castShadow = false;
  tuftMesh.matrixAutoUpdate = false;
  tuftMesh.updateMatrix();

  const dummy = new THREE.Object3D();
  for (let i = 0; i < tuftTransforms.length; i++) {
    const tf = tuftTransforms[i];
    dummy.position.set(tf.x, tf.y, tf.z);
    dummy.rotation.set(0, tf.ry, 0);
    dummy.scale.set(tf.sx, tf.sy, tf.sx);
    dummy.updateMatrix();
    tuftMesh.setMatrixAt(i, dummy.matrix);
    tmpCol.setRGB(tuftColors[i * 3], tuftColors[i * 3 + 1], tuftColors[i * 3 + 2]);
    tuftMesh.setColorAt(i, tmpCol);
  }
  tuftMesh.instanceMatrix.needsUpdate = true;
  if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
  tuftMesh.computeBoundingSphere();
  group.add(tuftMesh);

  // ---------- 2. Bois flotté blanchi par le soleil le long des plages ----------
  const logTransforms = [];
  for (const bz of BEACH_ZONES) {
    let placed = 0;
    for (let t = 0; t < bz.logs * 40 && placed < bz.logs; t++) {
      const wx = bz.x0 + rnd() * (bz.x1 - bz.x0);
      const wz = bz.z0 + rnd() * (bz.z1 - bz.z0);
      const sd = sampleSdfAt(wx, wz);
      if (sd > -3.8 || sd < -14.5) continue;
      const y = sampleGroundYAt(wx, wz);
      if (y < 0.15 || y > 4.5) continue;
      logTransforms.push({
        x: wx, y: y + 0.04, z: wz,
        ry: rnd() * Math.PI * 2,
        sx: 0.65 + rnd() * 0.95,
        sy: 0.65 + rnd() * 0.65,
      });
      placed++;
    }
  }

  const logGeo = buildDriftwoodGeometry();
  const logTex = makeDriftwoodTexture();
  const logMat = new THREE.MeshStandardMaterial({
    map: logTex,
    roughness: 0.94,
    metalness: 0.02,
  });
  const logMesh = new THREE.InstancedMesh(logGeo, logMat, logTransforms.length);
  logMesh.castShadow = true;
  logMesh.receiveShadow = true;
  logMesh.matrixAutoUpdate = false;
  logMesh.updateMatrix();

  for (let i = 0; i < logTransforms.length; i++) {
    const lf = logTransforms[i];
    dummy.position.set(lf.x, lf.y, lf.z);
    dummy.rotation.set((rnd() - 0.5) * 0.14, lf.ry, (rnd() - 0.5) * 0.12);
    dummy.scale.set(lf.sx, lf.sy, lf.sy);
    dummy.updateMatrix();
    logMesh.setMatrixAt(i, dummy.matrix);
  }
  logMesh.instanceMatrix.needsUpdate = true;
  logMesh.computeBoundingSphere();
  group.add(logMesh);

  const ownedPackGeos = [];
  const ownedPackMats = [];
  const packMeshes = [];
  const sectorGroups = []; // { obj, cx, cz, maxDist }
  const detailMeshes = [];
  let disposed = false;

  // Amélioration asynchrone : laîches (oyats) + roselières calibrées Google Maps satellite + carex & rochers
  import('./foliageTreeUpgrade.js').then(m => m.getPackLakeshoreAssets()).then(lake => {
    if (disposed || !lake) return;
    if (lake.deadGrass) {
      const dg = lake.deadGrass.geo.clone();
      dg.computeBoundingBox();
      const dh = Math.max(0.01, dg.boundingBox.max.y - dg.boundingBox.min.y);
      const s = 0.62 / dh;
      dg.scale(s, s, s);
      dg.computeBoundingBox();
      dg.computeBoundingSphere();
      ownedPackGeos.push(dg);
      tuftMesh.geometry = dg;
      tuftMat.map = lake.deadGrass.mat.map || tuftMat.map;
      if (lake.deadGrass.mat.normalMap) tuftMat.normalMap = lake.deadGrass.mat.normalMap;
      tuftMat.alphaTest = 0.42;
      tuftMat.color.setRGB(1.45, 1.38, 1.15);
      tuftMat.needsUpdate = true;
    }

    // 4 secteurs régionaux calibrés sur Google Maps satellite (frustum + distance culling par secteur)
    const SATELLITE_SECTORS = [
      {
        id: 'gourgue_losa', cx: 3850, cz: -460, maxDist: 1750,
        subs: [
          { x0: 4385, x1: 4840, z0: -775, z1: -635, maxSd: 28, cattails: 185, dead: 95 },  // Delta Gourgue -> Est Pavillon
          { x0: 2880, x1: 3940, z0: -535, z1: -140, maxSd: 34, cattails: 245, dead: 120 }, // Av. de Losa (La Pigne -> J'M Voile -> flancs Sandaya)
        ],
      },
      {
        id: 'estey_meoule', cx: 2150, cz: 320, maxDist: 1750,
        subs: [
          { x0: 2260, x1: 2745, z0: -225, z1: 65,   maxSd: 42, cattails: 165, dead: 80 },  // Ouest Port de l'Estey / Ruisseau Labeillera
          { x0: 1580, x1: 2100, z0: 240,  z1: 1080, maxSd: 46, cattails: 175, dead: 85 },  // Pointe de Méoule & anses SO
        ],
      },
      {
        id: 'tchin_tchan', cx: 4950, cz: -1080, maxDist: 1500,
        subs: [
          { x0: 4860, x1: 5055, z0: -1300, z1: -865, maxSd: 18, cattails: 125, dead: 65 }, // Chemin de Tchin-Tchan (Beau-Rivage -> Caton SE)
        ],
      },
      {
        id: 'sabas_aigrettes', cx: 3600, cz: -1900, maxDist: 1850,
        subs: [
          { x0: 2700, x1: 4480, z0: -2320, z1: -1520, maxSd: 36, cattails: 235, dead: 115 }, // Sabas -> Aigrettes -> limite Gironde
        ],
      },
    ];

    const sharedCattailMat = lake.cattail ? lake.cattail.mat.clone() : null;
    const sharedDeadMat = lake.deadGrass ? lake.deadGrass.mat.clone() : null;
    if (sharedCattailMat) ownedPackMats.push(sharedCattailMat);
    if (sharedDeadMat) ownedPackMats.push(sharedDeadMat);

    const buildInstanced = (parent, geo, mat, pts, tintVar) => {
      if (!geo || !mat || !pts.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, pts.length);
      im.castShadow = false;
      im.receiveShadow = true;
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      const c = new THREE.Color();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.ry, 0);
        dummy.scale.set(p.sx ?? p.sc, p.sy ?? p.sc, p.sx ?? p.sc);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        if (tintVar) {
          const v = 0.88 + rnd() * 0.22;
          c.setRGB(v, v * (0.97 + rnd() * 0.05), v * 0.94);
          im.setColorAt(i, c);
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      parent.add(im);
      packMeshes.push(im);
      return im;
    };

    const sampleSectorReeds = (subs, kind) => {
      const pts = [];
      for (const sub of subs) {
        const target = kind === 'cattail' ? sub.cattails : sub.dead;
        let placed = 0, tries = 0;
        const maxTries = target * 36;
        while (placed < target && tries < maxTries) {
          tries++;
          const wx = sub.x0 + rnd() * (sub.x1 - sub.x0);
          const wz = sub.z0 + rnd() * (sub.z1 - sub.z0);
          if (isClearSwimmingBeach(wx, wz)) continue;
          const sd = sampleSdfAt(wx, wz);
          const minSd = kind === 'cattail' ? -2.2 : -5.5;
          const maxSd = kind === 'cattail' ? sub.maxSd : Math.min(sub.maxSd * 0.65, 16);
          if (sd < minSd || sd > maxSd) continue;
          // Regroupement organique en bancs de roseaux (comme sur la vue satellite)
          const clump = Math.sin(wx * 0.052 + wz * 0.041) * Math.cos(wx * 0.037 - wz * 0.059) * 0.5 + 0.5;
          if (clump < 0.26 && rnd() > 0.22) continue;
          const y = sampleGroundYAt(wx, wz);
          if (y < -0.52 || y > (kind === 'cattail' ? 0.55 : 0.95)) continue;
          const baseY = sd > 0 ? Math.max(y, -0.45) - 0.05 : y - 0.04;
          const sc = kind === 'cattail' ? (0.76 + rnd() * 0.58) : (0.82 + rnd() * 0.62);
          pts.push({ x: wx, y: baseY, z: wz, ry: rnd() * Math.PI * 2, sx: sc * (0.90 + rnd() * 0.22), sy: sc });
          placed++;
        }
      }
      return pts;
    };

    for (const sec of SATELLITE_SECTORS) {
      const sg = new THREE.Group();
      sg.name = `ReedSector_${sec.id}`;
      sg.matrixAutoUpdate = false;
      sg.updateMatrix();
      const catPts = sampleSectorReeds(sec.subs, 'cattail');
      const deadPts = sampleSectorReeds(sec.subs, 'dead');
      buildInstanced(sg, lake.cattail?.geo, sharedCattailMat, catPts, true);
      buildInstanced(sg, lake.deadGrass?.geo, sharedDeadMat, deadPts, true);
      if (sg.children.length) {
        group.add(sg);
        sectorGroups.push({ obj: sg, cx: sec.cx, cz: sec.cz, maxDist2: sec.maxDist * sec.maxDist });
      }
    }

    const SHORE_ZONES = [
      ...BEACH_ZONES,
      { name: 'AvLac', x0: 4980, x1: 5400, z0: -920, z1: -480, target: 0, logs: 0 },
    ];
    const placeDetail = (asset, count, opts) => {
      if (!asset || count <= 0) return;
      const pts = [];
      let tries = 0;
      const maxTries = count * 30;
      while (pts.length < count && tries < maxTries) {
        tries++;
        const bz = SHORE_ZONES[(rnd() * SHORE_ZONES.length) | 0];
        const wx = bz.x0 + rnd() * (bz.x1 - bz.x0);
        const wz = bz.z0 + rnd() * (bz.z1 - bz.z0);
        if (isClearSwimmingBeach(wx, wz)) continue;
        const sd = sampleSdfAt(wx, wz);
        if (sd < opts.sdMin || sd > opts.sdMax) continue;
        const y = sampleGroundYAt(wx, wz);
        if (y < opts.yMin || y > opts.yMax) continue;
        pts.push({ x: wx, y: y + (opts.yOff || 0), z: wz, ry: rnd() * Math.PI * 2, sc: opts.scMin + rnd() * opts.scSpan });
      }
      if (!pts.length) return;
      const mat = asset.mat.clone();
      ownedPackMats.push(mat);
      const im = buildInstanced(group, asset.geo, mat, pts, opts.tintVar);
      if (im) detailMeshes.push(im);
    };

    placeDetail(lake.duneGrass, 160, { sdMin: -18.0, sdMax: -4.5, yMin: 0.30, yMax: 8.0, yOff: -0.03, scMin: 0.75, scSpan: 0.50, tintVar: true });
    placeDetail(lake.shoreRockA, 45, { sdMin: -5.5, sdMax: 0.4, yMin: -0.10, yMax: 1.2, yOff: -0.07, scMin: 0.65, scSpan: 0.80 });
    placeDetail(lake.shoreRockB, 40, { sdMin: -6.0, sdMax: 0.5, yMin: -0.10, yMax: 1.2, yOff: -0.07, scMin: 0.65, scSpan: 0.85 });
  }).catch(() => {});

  let enabled = true;
  return {
    group,
    setVisible(v) {
      enabled = Boolean(v);
      group.visible = enabled;
    },
    update(sec, camPos) {
      if (!enabled) return;
      // Masqué au-delà de 380 m d'altitude pour garder un coût nul en vue panoramique
      const show = camPos.y < 380;
      if (group.visible !== show) group.visible = show;
      if (!show) return;
      windUniform.value = sec;
      const showDetail = camPos.y < 220;
      for (let i = 0; i < detailMeshes.length; i++) detailMeshes[i].visible = showDetail;
      for (let i = 0; i < sectorGroups.length; i++) {
        const s = sectorGroups[i];
        const dx = camPos.x - s.cx, dz = camPos.z - s.cz;
        s.obj.visible = (dx * dx + dz * dz) < s.maxDist2;
      }
    },
    dispose() {
      disposed = true;
      for (const im of packMeshes) { im.dispose?.(); im.removeFromParent(); }
      for (const s of sectorGroups) s.obj.removeFromParent();
      for (const g of ownedPackGeos) g.dispose?.();
      for (const m of ownedPackMats) m.dispose?.();
      tuftGeo.dispose();
      tuftTex.dispose();
      tuftMat.dispose();
      logGeo.dispose();
      logTex.dispose();
      logMat.dispose();
    },
  };
}
