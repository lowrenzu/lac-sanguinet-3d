// Couche 04 « Herbe & Prairies » haute fidélité pour Strates 3D :
//  - Niveau 1 : Champ dynamique haute densité (createGrassFieldNear) qui tapisse en temps réel
//    la zone observée (controls.target) de brins 3D courbés animés au vent.
//  - Niveau 2 : Nappes instanciées d'herbes Blender HQ (/props_v2/sanguinet_foliage_v2.glb) :
//    Grass_Lush_Dense, Grass_Lush_Small, WhiteClover_A, DuneGrass_A et DeadGrass_A
//    avec shader de vent GPU, variations chromatiques par biome (parc, jardin, dune, lande)
//    et placement en grappes organiques (hors eau, routes, bâtiments et plages de baignade).
//  - Niveau 3 : Couverture étendue + fleurs des Landes (createSanguinetGrassLayer) visible en vue aérienne.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSanguinetGrassLayer, createGrassFieldNear } from '../sanguinetGrass.js';
import { loadPack, FOLIAGE_PACK_URL } from '../retroWorldPropsV2.js';
import { isClearSwimmingBeach } from '../shoreFoliage.js';

function isPavedCenter(wx, wz) {
  if (wx >= 4892 && wx <= 4928 && wz >= -326 && wz <= -292) return true; // Parvis Mairie
  if (wx >= 4952 && wx <= 4976 && wz >= -316 && wz <= -294) return true; // Café du Lac
  if (wx >= 5088 && wx <= 5172 && wz >= -528 && wz <= -448) return true; // Parvis Église
  if (wx >= 5025 && wx <= 5205 && wz >= -435 && wz <= -285) return true; // Cimetière
  if (wx >= 4512 && wx <= 4618 && wz >= -162 && wz <= -72) return true;  // Parking Intermarché
  return false;
}

function buildBuildingLookup(buildingsData, margin = 2.6) {
  const cell = 36;
  const grid = new Map();
  if (Array.isArray(buildingsData)) {
    for (let i = 0; i < buildingsData.length; i++) {
      const b = buildingsData[i];
      if (!b || b.length < 4) continue;
      const cx = b[0] * 0.1;
      const cz = b[1] * 0.1;
      let r = 8;
      if (Array.isArray(b[5]) && b[5].length >= 6) {
        let maxR2 = 25;
        for (let k = 0; k < b[5].length; k += 2) {
          const dx = b[5][k] * 0.1 - cx;
          const dz = b[5][k + 1] * 0.1 - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 > maxR2) maxR2 = d2;
        }
        r = Math.sqrt(maxR2);
      } else {
        r = Math.max(4, Math.hypot((b[2] || 80) * 0.05, (b[3] || 80) * 0.05));
      }
      const rad = r + margin;
      const entry = { cx, cz, r2: rad * rad };
      const gx0 = Math.floor((cx - rad) / cell);
      const gx1 = Math.floor((cx + rad) / cell);
      const gz0 = Math.floor((cz - rad) / cell);
      const gz1 = Math.floor((cz + rad) / cell);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = `${gx},${gz}`;
          let arr = grid.get(key);
          if (!arr) { arr = []; grid.set(key, arr); }
          arr.push(entry);
        }
      }
    }
  }
  return (wx, wz) => {
    const arr = grid.get(`${Math.floor(wx / cell)},${Math.floor(wz / cell)}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      const dx = wx - e.cx, dz = wz - e.cz;
      if (dx * dx + dz * dz < e.r2) return true;
    }
    return false;
  };
}

function extractPackTuft(packRoot, nodeName, targetHeight, tintRgb, widthScale = 1.45) {
  const node = packRoot.getObjectByName(nodeName);
  if (!node) return null;
  node.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  const geos = [];
  let srcMat = null;

  node.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    for (let a = o; a && a !== node; a = a.parent) {
      if (/LOD[1-9]/i.test(a.name || '')) return;
    }
    const g = o.geometry.clone();
    for (const k of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.index) {
      const idx = [];
      for (let i = 0; i < g.attributes.position.count; i++) idx.push(i);
      g.setIndex(idx);
    }
    rel.multiplyMatrices(inv, o.matrixWorld);
    g.applyMatrix4(rel);
    geos.push(g);
    if (!srcMat) srcMat = Array.isArray(o.material) ? o.material[0] : o.material;
  });

  if (!geos.length) return null;
  const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (!geo) return null;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const h = Math.max(0.05, bb.max.y - bb.min.y);
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  const scY = targetHeight / h;
  const scXZ = scY * widthScale;
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const tmpN = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const nx = (pos.getX(i) - cx) * scXZ;
    const ny = (pos.getY(i) - bb.min.y) * scY;
    const nz = (pos.getZ(i) - cz) * scXZ;
    pos.setXYZ(i, nx, ny, nz);
    // Normales orientées vers le ciel pour une prairie lumineuse et veloutée
    tmpN.set(nx * 0.22, 0.97, nz * 0.22).normalize();
    nrm.setXYZ(i, tmpN.x, tmpN.y, tmpN.z);
  }
  pos.needsUpdate = true;
  nrm.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    map: srcMat?.map || null,
    alphaTest: 0.34,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });
  mat.color.setRGB(tintRgb[0], tintRgb[1], tintRgb[2]);
  return { geo, mat };
}

function attachGrassWind(mat, uTime, amp = 0.09, key = 'strates-hq-grass-wind') {
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = shader => {
    shader.uniforms.uHqGrassTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uHqGrassTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float hMask = clamp(position.y * 1.45, 0.0, 1.0);
        float bend = hMask * hMask;
        float ph = position.x * 1.4 + position.z * 1.1;
        #ifdef USE_INSTANCING
          ph += instanceMatrix[3][0] * 0.14 + instanceMatrix[3][2] * 0.11;
        #endif
        float gust = sin(uHqGrassTime * 2.1 + ph) * 0.68 + sin(uHqGrassTime * 3.4 - ph * 1.3) * 0.32;
        transformed.x += gust * ${amp.toFixed(4)} * bend;
        transformed.z += gust * ${(amp * 0.65).toFixed(4)} * bend;`
      );
  };
  mat.needsUpdate = true;
  return mat;
}

export function createStratesGrassHQ(parentGroup, {
  sampleGroundYAt,
  sampleSdfAt,
  isRoadAt,
  roadPaths = [],
  buildingsData = [],
  parksData = [],
  isMobile = false,
  onReady = null,
}) {
  const root = new THREE.Group();
  root.name = 'StratesGrassHQ';
  parentGroup.add(root);

  const uWindTime = { value: 0 };
  let densityMode = 'riche'; // 'normale' | 'riche' | 'luxuriante'

  // ── Niveau 1 : Tapis dynamique haute densité autour du point observé ─────────
  const nearField = createGrassFieldNear(root, {
    bounds: { x0: 2740, x1: 5520, z0: -1960, z1: 660 },
    sampleGroundYAt,
    sampleSdfAt,
    roadPaths,
    buildingsData,
    radius: isMobile ? 64 : 118,
    cell: 18,
    density: isMobile ? 0.38 : 0.92,
    minRoadDist: 4.3,
    maxCellsPerFrame: 5,
    fadeRange: isMobile ? [220, 340] : [360, 560],
  });

  // ── Niveau 3 : Couverture large + fleurs sauvages des Landes ─────────────────
  const wideGrass = createSanguinetGrassLayer(root, {
    bounds: { x0: 2740, x1: 5520, z0: -1960, z1: 660 },
    sampleGroundYAt,
    sampleSdfAt,
    roadPaths,
    buildingsData,
    grassCount: isMobile ? 4500 : 18000,
    flowerCount: isMobile ? 250 : 900,
    fadeRange: isMobile ? [280, 440] : [450, 720],
  });

  // ── Niveau 2 : Nappes instanciées Blender HQ (sanguinet_foliage_v2.glb) ──────
  const hqInstMeshes = [];
  const inBuilding = buildBuildingLookup(buildingsData, 2.5);
  const parkPolys = (Array.isArray(parksData) ? parksData : []).filter(p => p?.kind === 'park' && p.pts?.length >= 3);

  const buildHqTufts = async () => {
    const [pack, phPack, landesPack] = await Promise.all([
      loadPack(FOLIAGE_PACK_URL),
      loadPack('/props_v2/herbes_prairie_4k_hq.glb').catch(() => null),
      loadPack('/props_v2/herbes_landes_hq.glb').catch(() => null),
    ]);
    // NB : les textures du pack foliage_v2 sont sombres et se multiplient par instanceColor :
    // on booste mat.color en linéaire (> 2.5) et on garde une palette pastel lumineuse pour un vert prairie solaire.
    // Les packs Poly Haven 4K & herbes_landes_hq sont déjà calibrés en PBR (teinte proche de 1.15).
    const specs = [
      {
        id: 'lush_dense',
        packRoot: pack,
        node: 'Grass_Lush_Dense',
        targetH: 0.72,
        widthScale: 1.55,
        tint: [1.35, 1.58, 1.02],
        count: isMobile ? 1200 : 4800,
        zone: 'meadow',
        palette: ['#8fb562', '#7da656', '#9cc06a', '#70984c'],
        scaleRange: [0.85, 1.55],
      },
      {
        id: 'lush_small',
        packRoot: pack,
        node: 'Grass_Lush_Small',
        targetH: 0.58,
        widthScale: 1.50,
        tint: [1.30, 1.52, 0.98],
        count: isMobile ? 1000 : 4000,
        zone: 'meadow',
        palette: ['#86ae5a', '#98bc66', '#769e50', '#a0c26e'],
        scaleRange: [0.85, 1.50],
      },
      {
        id: 'ph_tall_green',
        packRoot: phPack,
        node: 'PH_Grass_Tall_A',
        targetH: 0.74,
        widthScale: 1.35,
        tint: [0.92, 1.00, 0.82],
        count: isMobile ? 700 : 3000,
        zone: 'meadow',
        palette: ['#b0cc84', '#9ec076', '#8fb46a'],
        scaleRange: [0.85, 1.45],
      },
      {
        id: 'white_clover',
        packRoot: pack,
        node: 'WhiteClover_A',
        targetH: 0.42,
        widthScale: 1.45,
        tint: [1.12, 1.24, 0.96],
        count: isMobile ? 320 : 1100,
        zone: 'parks',
        palette: ['#c2d4a2', '#cedcb4', '#b4c896'],
        scaleRange: [0.85, 1.40],
      },
      {
        id: 'senacio_wildflower',
        packRoot: landesPack,
        node: 'Senacio_A',
        targetH: 0.52,
        widthScale: 1.25,
        tint: [0.92, 0.96, 0.82],
        count: isMobile ? 260 : 850,
        zone: 'parks',
        palette: ['#d8dc9e', '#cbd294', '#bcc88c'],
        scaleRange: [0.80, 1.35],
      },
      {
        id: 'dune_grass',
        packRoot: pack,
        node: 'DuneGrass_A',
        targetH: 1.05,
        widthScale: 1.35,
        tint: [1.15, 1.12, 0.94],
        count: isMobile ? 550 : 2000,
        zone: 'dune',
        palette: ['#d4c88c', '#c6ba7e', '#b2c07a', '#dfd29a'],
        scaleRange: [0.85, 1.50],
      },
      {
        id: 'ph_dry_dune',
        packRoot: phPack,
        node: 'PH_DryGrass_Tall_A',
        targetH: 0.85,
        widthScale: 1.35,
        tint: [0.98, 0.95, 0.88],
        count: isMobile ? 450 : 1800,
        zone: 'dune',
        palette: ['#e4d8ba', '#d8cab0', '#d0c0a2'],
        scaleRange: [0.85, 1.45],
      },
      {
        id: 'dead_grass',
        packRoot: pack,
        node: 'DeadGrass_A',
        targetH: 0.86,
        widthScale: 1.45,
        tint: [1.45, 1.36, 1.08],
        count: isMobile ? 500 : 1800,
        zone: 'heath',
        palette: ['#d2be84', '#c2ae74', '#b4bc78', '#dac890'],
        scaleRange: [0.85, 1.45],
      },
      {
        id: 'sedge_golden',
        packRoot: landesPack,
        node: 'Sedge_Dry_Clump_A',
        targetH: 0.88,
        widthScale: 1.40,
        tint: [0.96, 0.94, 0.86],
        count: isMobile ? 400 : 1500,
        zone: 'heath',
        palette: ['#dfd4b6', '#d2c6a6', '#d8ccb0'],
        scaleRange: [0.85, 1.40],
      },
    ];

    // Points focaux naturels (Bourg, Parc Mairie, Église, Beaurivage, Pavillon, Caton, Grands Lacs)
    const anchors = [
      { x: 4915, z: -295, r: 190 }, // Parc de la Mairie & cœur bourg
      { x: 5110, z: -470, r: 220 }, // Abords Église & descente lac
      { x: 4860, z: -135, r: 240 }, // Place du Marché & Av. des Grands Lacs
      { x: 4580, z: -120, r: 260 }, // Quartier Ouest / Intermarché
      { x: 4240, z: -690, r: 280 }, // Quartier Pavillon & berges
      { x: 4920, z: -760, r: 210 }, // Abords Port de Beaurivage
      { x: 4820, z: -1430, r: 260 }, // Plage de Caton & lisières
    ];
    for (const pk of parkPolys) {
      let sx = 0, sz = 0;
      for (const p of pk.pts) { sx += p[0]; sz += p[1]; }
      anchors.push({ x: sx / pk.pts.length, z: sz / pk.pts.length, r: 95 });
    }

    let seed = 88421;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();

    for (const sp of specs) {
      if (!sp.packRoot) continue;
      const extracted = extractPackTuft(sp.packRoot, sp.node, sp.targetH, sp.tint, sp.widthScale || 1.45);
      if (!extracted) continue;
      attachGrassWind(extracted.mat, uWindTime, sp.zone === 'dune' ? 0.13 : 0.085, `strates-hq-${sp.id}`);

      const mats = [];
      const cols = [];
      const pal = sp.palette.map(h => new THREE.Color(h));
      let placed = 0;
      const maxAttempts = sp.count * 7;

      for (let a = 0; a < maxAttempts && placed < sp.count; a++) {
        let cx, cz;
        if (sp.zone === 'dune') {
          // Bande littorale Sanguinet (Caton -> Beaurivage -> Pavillon -> Estey)
          const t = rnd();
          if (t < 0.36) {
            cx = 4680 + rnd() * 440; cz = -1680 + rnd() * 420; // Caton
          } else if (t < 0.72) {
            cx = 3900 + rnd() * 1160; cz = -920 + rnd() * 460; // Pavillon / Beaurivage
          } else {
            cx = 2760 + rnd() * 1200; cz = -460 + rnd() * 520; // Estey / Losa
          }
        } else if (rnd() < 0.78) {
          const anc = anchors[(rnd() * anchors.length) | 0];
          const rr = Math.sqrt(rnd()) * anc.r;
          const th = rnd() * Math.PI * 2;
          cx = anc.x + Math.cos(th) * rr;
          cz = anc.z + Math.sin(th) * rr;
        } else {
          cx = 3650 + rnd() * 1820;
          cz = -1650 + rnd() * 2050;
        }

        const clusterSize = Math.min(sp.count - placed, sp.zone === 'dune' ? 4 + ((rnd() * 4) | 0) : 3 + ((rnd() * 5) | 0));
        for (let c = 0; c < clusterSize; c++) {
          const offR = Math.sqrt(rnd()) * (sp.zone === 'dune' ? 4.8 : 6.2);
          const offA = rnd() * Math.PI * 2;
          const wx = cx + Math.cos(offA) * offR;
          const wz = cz + Math.sin(offA) * offR;

          if (isPavedCenter(wx, wz)) continue;
          const sd = sampleSdfAt(wx, wz);
          if (sp.zone === 'dune') {
            if (sd > -3.5 || sd < -48) continue;
            if (isClearSwimmingBeach(wx, wz)) continue;
          } else {
            if (sd > -12) continue;
          }
          if (isRoadAt(wx, wz, 4.4)) continue;
          if (inBuilding(wx, wz)) continue;

          const gy = sampleGroundYAt(wx, wz);
          if (gy < 0.05) continue;

          const sc = sp.scaleRange[0] + rnd() * (sp.scaleRange[1] - sp.scaleRange[0]);
          dummy.position.set(wx, gy - 0.03, wz);
          dummy.rotation.set((rnd() - 0.5) * 0.14, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.14);
          dummy.scale.set(sc, sc * (0.86 + rnd() * 0.34), sc);
          dummy.updateMatrix();
          mats.push(dummy.matrix.clone());

          cTmp.copy(pal[(rnd() * pal.length) | 0]);
          const lum = 0.88 + rnd() * 0.26;
          cTmp.multiplyScalar(lum);
          cols.push(cTmp.r, cTmp.g, cTmp.b);
          placed++;
        }
      }

      if (!placed) continue;
      const im = new THREE.InstancedMesh(extracted.geo, extracted.mat, placed);
      im.name = `StratesHQGrass_${sp.id}`;
      im.castShadow = false;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.raycast = () => {};
      for (let i = 0; i < placed; i++) {
        im.setMatrixAt(i, mats[i]);
        cTmp.setRGB(cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2]);
        im.setColorAt(i, cTmp);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.userData.maxCount = placed;
      root.add(im);
      hqInstMeshes.push(im);
    }

    applyDensityMode(densityMode);
    onReady?.();
  };

  const applyDensityMode = mode => {
    densityMode = mode;
    const factor = mode === 'normale' ? 0.45 : mode === 'luxuriante' ? 1.0 : 0.78;
    for (const im of hqInstMeshes) {
      const maxC = im.userData.maxCount || im.count;
      im.count = Math.max(1, Math.round(maxC * factor));
    }
  };

  const ready = buildHqTufts().catch(() => {});

  return {
    root,
    ready,
    getDensityMode: () => densityMode,
    setDensityMode: applyDensityMode,
    update(elapsed, focusPos = null, sunDir = null, sunCol = null) {
      uWindTime.value = elapsed;
      wideGrass.update?.(elapsed, null, sunDir, sunCol);
      nearField.update?.(elapsed, null, sunDir, sunCol, focusPos);
    },
  };
}
