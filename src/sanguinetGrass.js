import * as THREE from 'three';

const MIN_GRASS_Y = 0.02;

/**
 * Couche d'herbe 3D « GrassLand » & fleurs des Landes (InstancedMesh tuilé + prairie proche dynamique, 0 alloc/frame) :
 * - Touffes 3D de 7 brins courbés à 3 segments quadratiques & normales cylindriques soyeuses
 * - Vagues de vent roulantes multi-octaves synchronisées en espace monde (flottement de pointe)
 * - Translucidité rétroéclairée par le soleil + variations chromatiques macro en nappe prairie
 * - Flexion radiale interactive autour du véhicule / joueur + fondu progressif à distance
 * - Évite exactement l'eau, les plages de sable nu, les routes (distance segment), les places pavées et les bâtiments.
 */

function buildMeadowGrassTuftGeo() {
  // 7 brins courbés × 3 segments quadratiques (5 tris/brin = 35 tris/touffe, opaque sans alphaTest)
  const blades = 7;
  const segs = 3;
  const pos = [];
  const nrm = [];
  const col = [];
  const bladeT = [];
  let seed = 40461;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  const cRoot = new THREE.Color('#233c18');
  const cLow = new THREE.Color('#3d6826');
  const cMid = new THREE.Color('#5e9137');
  const cTip = new THREE.Color('#b4d15e');
  const cTmp = new THREE.Color();

  const sampleCol = t => {
    if (t < 0.35) return cTmp.copy(cRoot).lerp(cLow, t / 0.35);
    if (t < 0.72) return cTmp.copy(cLow).lerp(cMid, (t - 0.35) / 0.37);
    return cTmp.copy(cMid).lerp(cTip, (t - 0.72) / 0.28);
  };

  for (let i = 0; i < blades; i++) {
    const ang = (i / blades) * Math.PI * 2 + (rnd() - 0.5) * 0.55;
    const dist = i === 0 ? rnd() * 0.04 : 0.04 + rnd() * 0.16;
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    const perpX = -dirZ;
    const perpZ = dirX;

    const bx = dirX * dist;
    const bz = dirZ * dist;
    const h = 0.26 + rnd() * 0.26;
    const baseW = 0.032 + rnd() * 0.016;
    const lean = 0.10 + rnd() * 0.18;

    const sin34 = 0.559;
    const cos34 = 0.829;
    const pushV = (vx, vy, vz, t, edgeSign) => {
      pos.push(vx, vy, vz);
      const ny = 0.38 + t * 0.54;
      const hx = dirX * cos34 + perpX * edgeSign * sin34;
      const hz = dirZ * cos34 + perpZ * edgeSign * sin34;
      const len = Math.hypot(hx, ny, hz) || 1;
      nrm.push(hx / len, ny / len, hz / len);
      const c = sampleCol(t);
      col.push(c.r, c.g, c.b);
      bladeT.push(t);
    };

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const bend0 = t0 * t0 * lean;
      const bend1 = t1 * t1 * lean;
      const w0 = baseW * (1.0 - t0 * 0.85);
      const w1 = baseW * (1.0 - t1 * 0.85);

      const cx0 = bx + dirX * bend0;
      const cz0 = bz + dirZ * bend0;
      const cy0 = h * (t0 - 0.06 * t0 * t0);

      const cx1 = bx + dirX * bend1;
      const cz1 = bz + dirZ * bend1;
      const cy1 = h * (t1 - 0.06 * t1 * t1);

      if (s < segs - 1) {
        pushV(cx0 - perpX * w0, cy0, cz0 - perpZ * w0, t0, -1);
        pushV(cx0 + perpX * w0, cy0, cz0 + perpZ * w0, t0, 1);
        pushV(cx1 + perpX * w1, cy1, cz1 + perpZ * w1, t1, 1);

        pushV(cx0 - perpX * w0, cy0, cz0 - perpZ * w0, t0, -1);
        pushV(cx1 + perpX * w1, cy1, cz1 + perpZ * w1, t1, 1);
        pushV(cx1 - perpX * w1, cy1, cz1 - perpZ * w1, t1, -1);
      } else {
        pushV(cx0 - perpX * w0, cy0, cz0 - perpZ * w0, t0, -1);
        pushV(cx0 + perpX * w0, cy0, cz0 + perpZ * w0, t0, 1);
        pushV(cx1, cy1, cz1, 1.0, 0);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aBladeT', new THREE.Float32BufferAttribute(bladeT, 1));
  geo.computeBoundingSphere();
  return geo;
}

function buildLowPolyWildflowerGeo() {
  const pos = [];
  const nrm = [];
  const col = [];
  const bladeT = [];
  const cStem = new THREE.Color('#3f6b24');
  const cFlower = new THREE.Color('#ffffff');

  const offsets = [
    [0, 0, 0.34, 0.075],
    [-0.12, 0.08, 0.27, 0.062],
    [0.11, -0.09, 0.29, 0.066],
  ];

  for (const [ox, oz, h, r] of offsets) {
    const sw = 0.017;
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
      bladeT.push(0.0, 0.0, 0.88);
    }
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
      bladeT.push(1.0, 0.92, 0.92);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aBladeT', new THREE.Float32BufferAttribute(bladeT, 1));
  geo.computeBoundingSphere();
  return geo;
}

function buildRoadSegGrid(roadPaths, cell = 28) {
  const grid = new Map();
  if (!Array.isArray(roadPaths)) return { grid, cell };
  for (let li = 0; li < roadPaths.length; li++) {
    const pts = roadPaths[li];
    if (!Array.isArray(pts) || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz;
      const seg = { ax, az, dx, dz, l2 };
      const x0 = Math.floor(Math.min(ax, bx) / cell) - 1;
      const x1 = Math.floor(Math.max(ax, bx) / cell) + 1;
      const z0 = Math.floor(Math.min(az, bz) / cell) - 1;
      const z1 = Math.floor(Math.max(az, bz) / cell) + 1;
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = `${gx},${gz}`;
          let arr = grid.get(k);
          if (!arr) { arr = []; grid.set(k, arr); }
          arr.push(seg);
        }
      }
    }
  }
  return { grid, cell };
}

function isNearRoad(roadGrid, x, z, minDist) {
  const { grid, cell } = roadGrid;
  const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
  const minD2 = minDist * minDist;
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const arr = grid.get(`${gx + ox},${gz + oz}`);
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        const t = s.l2 > 1e-4 ? Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2)) : 0;
        const dx = x - (s.ax + s.dx * t);
        const dz = z - (s.az + s.dz * t);
        if (dx * dx + dz * dz < minD2) return true;
      }
    }
  }
  return false;
}

function distSqToSeg2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  const rx = px - (ax + dx * t);
  const rz = pz - (az + dz * t);
  return rx * rx + rz * rz;
}

function pointInFlatPoly(px, pz, verts) {
  const n = verts.length >> 1;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = verts[i * 2], zi = verts[i * 2 + 1];
    const xj = verts[j * 2], zj = verts[j * 2 + 1];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function buildBuildingClearCheck(buildingsData, margin = 1.2) {
  const cell = 32;
  const grid = new Map();
  const margin2 = margin * margin;
  const fallbackR2 = Math.pow(Math.sqrt(28) + 1.4, 2);

  if (Array.isArray(buildingsData)) {
    for (let i = 0; i < buildingsData.length; i++) {
      const b = buildingsData[i];
      const cx = b[0] * 0.1, cz = b[1] * 0.1;
      const pts = b[3];

      let entry;
      let minX, maxX, minZ, maxZ;
      if (!Array.isArray(pts) || pts.length < 6) {
        const r = Math.sqrt(fallbackR2);
        minX = cx - r;
        maxX = cx + r;
        minZ = cz - r;
        maxZ = cz + r;
        entry = { isDisk: true, cx, cz, r2: fallbackR2 };
      } else {
        const verts = new Float32Array(pts.length);
        minX = Infinity;
        maxX = -Infinity;
        minZ = Infinity;
        maxZ = -Infinity;
        for (let j = 0; j < pts.length; j += 2) {
          const wx = (b[0] + pts[j]) * 0.1;
          const wz = (b[1] + pts[j + 1]) * 0.1;
          verts[j] = wx;
          verts[j + 1] = wz;
          if (wx < minX) minX = wx;
          if (wx > maxX) maxX = wx;
          if (wz < minZ) minZ = wz;
          if (wz > maxZ) maxZ = wz;
        }
        minX -= margin;
        maxX += margin;
        minZ -= margin;
        maxZ += margin;
        entry = { isDisk: false, verts, minX, maxX, minZ, maxZ };
      }

      const gx0 = Math.floor(minX / cell);
      const gx1 = Math.floor(maxX / cell);
      const gz0 = Math.floor(minZ / cell);
      const gz1 = Math.floor(maxZ / cell);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = `${gx},${gz}`;
          let arr = grid.get(k);
          if (!arr) { arr = []; grid.set(k, arr); }
          arr.push(entry);
        }
      }
    }
  }

  return (x, z) => {
    const arr = grid.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      if (e.isDisk) {
        const dx = x - e.cx, dz = z - e.cz;
        if (dx * dx + dz * dz < e.r2) return true;
        continue;
      }
      if (x < e.minX || x > e.maxX || z < e.minZ || z > e.maxZ) continue;
      const verts = e.verts;
      if (pointInFlatPoly(x, z, verts)) return true;
      const n = verts.length >> 1;
      for (let p = 0, q = n - 1; p < n; q = p++) {
        if (distSqToSeg2D(x, z, verts[q * 2], verts[q * 2 + 1], verts[p * 2], verts[p * 2 + 1]) < margin2) {
          return true;
        }
      }
    }
    return false;
  };
}

function isInPavedPlaza(wx, wz) {
  if (wx >= 4892 && wx <= 4928 && wz >= -326 && wz <= -292) return true; // Parvis Mairie / parking central
  if (wx >= 4952 && wx <= 4976 && wz >= -316 && wz <= -294) return true; // Terrasse dallée Café du Lac
  if (wx >= 5088 && wx <= 5172 && wz >= -528 && wz <= -448) return true; // Parvis Église Saint-Sauveur
  if (wx >= 5025 && wx <= 5205 && wz >= -435 && wz <= -285) return true; // Cimetière
  if (wx >= 4512 && wx <= 4618 && wz >= -162 && wz <= -72) return true;  // Parking Intermarché
  return false;
}

const GRASS_TINTS = [
  new THREE.Color('#9ec466'),
  new THREE.Color('#8ab556'),
  new THREE.Color('#b0cc68'),
  new THREE.Color('#7ca64e'),
  new THREE.Color('#bcc46c'),
];

const FLOWER_TINTS = [
  new THREE.Color('#facc15'),
  new THREE.Color('#f472b6'),
  new THREE.Color('#f8fafc'),
  new THREE.Color('#fb923c'),
  new THREE.Color('#a855f7'),
];

function makeGrassLandMaterials(uniformsShared, { includeFlowers = true } = {}) {
  const { windTime, uSunDir, uSunCol, uInteractor, uFadeRange } = uniformsShared;

  const applyHook = (mat, key, amp, isFlower) => {
    const uAmp = { value: amp };
    mat.onBeforeCompile = shader => {
      shader.uniforms.uWindTime = windTime;
      shader.uniforms.uWindAmp = uAmp;
      shader.uniforms.uSunDir = uSunDir;
      shader.uniforms.uSunCol = uSunCol;
      shader.uniforms.uInteractor = uInteractor;
      shader.uniforms.uFadeRange = uFadeRange;

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', /* glsl */`#include <common>
attribute float aBladeT;
uniform float uWindTime;
uniform float uWindAmp;
uniform vec4 uInteractor;
uniform vec2 uFadeRange;
varying float vBladeT;
varying float vWindGust;
varying vec2 vGrassWp;
varying vec3 vWorldPos;`)
        .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
float glGust = 0.0;
vec2 glWp = mod(position.xz, 256.0);
#ifdef USE_INSTANCING
vec3 instW = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
glWp = mod(instW.xz, 256.0);
float camDist = length(cameraPosition - instW);
float distScale = 1.0 - smoothstep(uFadeRange.x, uFadeRange.y, camDist);
transformed *= distScale;

vec2 wDir = vec2(0.82, 0.57);
float wave1 = sin(dot(glWp, wDir) * 0.19 - uWindTime * 2.15 + sin(glWp.y * 0.09) * 1.4);
float wave2 = sin(dot(glWp, vec2(-0.55, 0.84)) * 0.34 - uWindTime * 3.1 + 1.7);
glGust = wave1 * 0.65 + wave2 * 0.35;
float flutter = sin(uWindTime * 6.4 + dot(glWp, vec2(1.7, 2.3))) * 0.14;
float bend = aBladeT * aBladeT;
vec2 windDispXZ = wDir * ((glGust + 0.22 + flutter) * uWindAmp * bend);

vec2 dInt = instW.xz - uInteractor.xz;
float distI = length(dInt);
float push = (1.0 - smoothstep(0.4, uInteractor.w, distI)) * step(abs(instW.y - uInteractor.y), 3.0);
vec2 pushDir = dInt / max(distI, 1e-4);
vec2 worldDispXZ = windDispXZ + pushDir * (push * 0.42 * aBladeT);

vec3 axX = instanceMatrix[0].xyz;
vec3 axZ = instanceMatrix[2].xyz;
float invLx = 1.0 / max(dot(axX, axX), 1e-4);
float invLz = 1.0 / max(dot(axZ, axZ), 1e-4);
transformed.x += dot(worldDispXZ, axX.xz) * invLx;
transformed.z += dot(worldDispXZ, axZ.xz) * invLz;
transformed.y -= abs(glGust) * uWindAmp * 0.26 * bend;
transformed.y *= (1.0 - push * 0.50 * aBladeT);
#endif
vBladeT = aBladeT;
vWindGust = glGust;
vGrassWp = glWp;
vec4 glGpW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
glGpW = instanceMatrix * glGpW;
#endif
vWorldPos = (modelMatrix * glGpW).xyz;`);

      if (!isFlower) {
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', /* glsl */`#include <common>
uniform vec3 uSunDir;
uniform vec3 uSunCol;
varying float vBladeT;
varying float vWindGust;
varying vec2 vGrassWp;
varying vec3 vWorldPos;
float glHash21(vec2 p) {
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float glNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(glHash21(i), glHash21(i + vec2(1.0, 0.0)), f.x),
    mix(glHash21(i + vec2(0.0, 1.0)), glHash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`)
          .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
float glMacroA = glNoise2(vGrassWp * 0.055);
float glMacroB = glNoise2(vGrassWp * 0.16 + 7.4);
vec3 glTint = mix(vec3(0.84, 0.96, 0.80), vec3(1.14, 1.06, 0.82), glMacroA * 0.72 + glMacroB * 0.28);
diffuseColor.rgb *= glTint;
float gustGlow = smoothstep(0.15, 0.95, vWindGust) * vBladeT * 0.18;
diffuseColor.rgb *= (1.0 + gustGlow);`)
          .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
vec3 gViewDir = normalize(cameraPosition - vWorldPos);
float backLit = pow(max(dot(gViewDir, -normalize(uSunDir)), 0.0), 3.2);
float rimUp = smoothstep(0.25, 1.0, vBladeT);
totalEmissiveRadiance += diffuseColor.rgb * uSunCol * (backLit * 0.48 + 0.07) * rimUp * max(0.15, uSunDir.y * 1.4);`);
      } else {
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', /* glsl */`#include <common>
uniform vec3 uSunDir;
uniform vec3 uSunCol;
varying float vBladeT;
varying float vWindGust;
varying vec2 vGrassWp;
varying vec3 vWorldPos;`);
      }
    };
    mat.customProgramCacheKey = () => key;
    return mat;
  };

  const tslMod = globalThis.__LAKE_TSL__;
  if (tslMod?.createGrassNodeMaterialTSL) {
    const grassMat = tslMod.createGrassNodeMaterialTSL({ uniformsShared, windAmp: 0.22, isFlower: false });
    const flowerMat = includeFlowers
      ? tslMod.createGrassNodeMaterialTSL({ uniformsShared, windAmp: 0.14, isFlower: true })
      : null;
    return { grassMat, flowerMat };
  }

  const grassMat = applyHook(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide,
  }), 'grassland-meadow-v2', 0.22, false);

  const flowerMat = includeFlowers ? applyHook(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
  }), 'grassland-flower-v2', 0.14, true) : null;

  return { grassMat, flowerMat };
}

export function createSanguinetGrassLayer(scene, {
  bounds = { x0: 2740, x1: 5460, z0: -1950, z1: 620 },
  sampleGroundYAt,
  sampleSdfAt,
  roadPaths = [],
  buildingsData = [],
  grassCount = 6500,
  flowerCount = 850,
  fadeRange = [180, 260],
} = {}) {
  const group = new THREE.Group();
  group.name = 'SanguinetLowPolyGrass';
  scene.add(group);

  const roadGrid = buildRoadSegGrid(roadPaths, 28);
  const inBuilding = buildBuildingClearCheck(buildingsData);
  const roadEdgeAnchors = [];

  for (let i = 0; i < roadPaths.length; i++) {
    const pts = roadPaths[i];
    if (!pts || pts.length < 2) continue;
    for (let j = 0; j < pts.length - 1; j++) {
      const x0 = pts[j][0], z0 = pts[j][1];
      const x1 = pts[j + 1][0], z1 = pts[j + 1][1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 1.0) continue;
      const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
      const steps = Math.max(1, Math.ceil(len / 5.5));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const rx = x0 + (x1 - x0) * t;
        const rz = z0 + (z1 - z0) * t;
        if (rx > bounds.x0 && rx < bounds.x1 && rz > bounds.z0 && rz < bounds.z1) {
          roadEdgeAnchors.push([rx, rz, -uz, ux]);
        }
      }
    }
  }

  const windTime = { value: 0 };
  const uSunDir = { value: new THREE.Vector3(0.45, 0.65, 0.55).normalize() };
  const uSunCol = { value: new THREE.Color('#fff2d4') };
  const uInteractor = { value: new THREE.Vector4(0, -9999, 0, 2.45) };
  const uFadeRange = { value: new THREE.Vector2(fadeRange[0], fadeRange[1]) };

  const grassGeo = buildMeadowGrassTuftGeo();
  const flowerGeo = buildLowPolyWildflowerGeo();
  const { grassMat, flowerMat } = makeGrassLandMaterials({ windTime, uSunDir, uSunCol, uInteractor, uFadeRange });

  const GRID = 6;
  const spanX = Math.max(1, bounds.x1 - bounds.x0);
  const spanZ = Math.max(1, bounds.z1 - bounds.z0);
  const grassBuckets = Array.from({ length: GRID * GRID }, () => []);
  const flowerBuckets = Array.from({ length: GRID * GRID }, () => []);

  let seed = 73856093;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  const HOTSPOTS = [
    [4950, -305, 300],
    [4260, -320, 260],
    [4950, -720, 260],
    [4920, -1020, 260],
    [4640, -1380, 260],
    [4210, -650, 240],
    [4650, -130, 320],
  ];

  const isValidSpot = (wx, wz) => {
    if (wx < bounds.x0 || wx > bounds.x1 || wz < bounds.z0 || wz > bounds.z1) return false;
    if (isInPavedPlaza(wx, wz)) return false;
    if (isNearRoad(roadGrid, wx, wz, 4.4)) return false;
    if (inBuilding(wx, wz)) return false;
    if (sampleSdfAt && sampleSdfAt(wx, wz) > -14) return false;
    const gy = sampleGroundYAt(wx, wz);
    return gy >= MIN_GRASS_Y ? gy : -1;
  };

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let gPlaced = 0;
  let fPlaced = 0;
  const maxAttempts = (grassCount + flowerCount) * 4;

  for (let a = 0; a < maxAttempts && (gPlaced < grassCount || fPlaced < flowerCount); a++) {
    let cx, cz;
    if (roadEdgeAnchors.length > 0 && rnd() < 0.72) {
      const anc = roadEdgeAnchors[(rnd() * roadEdgeAnchors.length) | 0];
      const side = rnd() > 0.5 ? 1 : -1;
      const off = 5.4 + Math.pow(rnd(), 1.35) * 18.0;
      const jitterAlong = (rnd() - 0.5) * 7.0;
      cx = anc[0] + anc[2] * side * off - anc[3] * jitterAlong;
      cz = anc[1] + anc[3] * side * off + anc[2] * jitterAlong;
    } else if (rnd() < 0.70) {
      const hs = HOTSPOTS[(rnd() * HOTSPOTS.length) | 0];
      const ang = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * hs[2];
      cx = hs[0] + Math.cos(ang) * rad;
      cz = hs[1] + Math.sin(ang) * rad;
    } else {
      cx = bounds.x0 + rnd() * (bounds.x1 - bounds.x0);
      cz = bounds.z0 + rnd() * (bounds.z1 - bounds.z0);
    }

    const baseGy = isValidSpot(cx, cz);
    if (baseGy === false || baseGy < MIN_GRASS_Y) continue;

    if (gPlaced < grassCount) {
      const clusterN = Math.min(grassCount - gPlaced, 5 + ((rnd() * 4) | 0));
      const tintBase = GRASS_TINTS[(rnd() * GRASS_TINTS.length) | 0];
      for (let ci = 0; ci < clusterN; ci++) {
        const cAng = rnd() * Math.PI * 2;
        const cRad = ci === 0 ? 0 : 0.35 + rnd() * 1.25;
        const wx = cx + Math.cos(cAng) * cRad;
        const wz = cz + Math.sin(cAng) * cRad;
        const gy = ci === 0 ? baseGy : isValidSpot(wx, wz);
        if (gy === false || gy < MIN_GRASS_Y) continue;

        const tx = Math.min(GRID - 1, Math.max(0, Math.floor(((wx - bounds.x0) / spanX) * GRID)));
        const tz = Math.min(GRID - 1, Math.max(0, Math.floor(((wz - bounds.z0) / spanZ) * GRID)));
        const cellIdx = tz * GRID + tx;

        const sc = 0.72 + rnd() * 0.58;
        dummy.position.set(wx, gy - 0.02, wz);
        dummy.rotation.set((rnd() - 0.5) * 0.12, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.12);
        dummy.scale.set(sc, sc * (0.82 + rnd() * 0.50), sc);
        dummy.updateMatrix();
        cTmp.copy(tintBase).multiplyScalar(0.88 + rnd() * 0.24);
        grassBuckets[cellIdx].push({ m: dummy.matrix.toArray(), r: cTmp.r, g: cTmp.g, b: cTmp.b });
        gPlaced++;
      }
    }

    if (fPlaced < flowerCount && rnd() < 0.35) {
      const wx = cx + (rnd() - 0.5) * 1.4;
      const wz = cz + (rnd() - 0.5) * 1.4;
      const gy = isValidSpot(wx, wz);
      if (gy !== false && gy >= MIN_GRASS_Y) {
        const tx = Math.min(GRID - 1, Math.max(0, Math.floor(((wx - bounds.x0) / spanX) * GRID)));
        const tz = Math.min(GRID - 1, Math.max(0, Math.floor(((wz - bounds.z0) / spanZ) * GRID)));
        const cellIdx = tz * GRID + tx;
        const sc = 0.85 + rnd() * 0.65;
        dummy.position.set(wx, gy - 0.01, wz);
        dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
        dummy.scale.set(sc, sc * (0.85 + rnd() * 0.40), sc);
        dummy.updateMatrix();
        const fc = FLOWER_TINTS[(rnd() * FLOWER_TINTS.length) | 0];
        flowerBuckets[cellIdx].push({ m: dummy.matrix.toArray(), r: fc.r, g: fc.g, b: fc.b });
        fPlaced++;
      }
    }
  }

  const instMeshes = [];
  const tileEntries = [];
  const buildTileMeshes = (buckets, geo, mat, maxDist) => {
    const _m = new THREE.Matrix4();
    const _c = new THREE.Color();
    for (const list of buckets) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.castShadow = false;
      im.receiveShadow = true;
      im.frustumCulled = true;
      for (let i = 0; i < list.length; i++) {
        _m.fromArray(list[i].m);
        im.setMatrixAt(i, _m);
        _c.setRGB(list[i].r, list[i].g, list[i].b);
        im.setColorAt(i, _c);
      }
      im.count = list.length;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      group.add(im);
      instMeshes.push(im);
      const bs = im.boundingSphere;
      tileEntries.push({
        im,
        cx: bs ? bs.center.x : 0,
        cz: bs ? bs.center.z : 0,
        r: bs ? bs.radius : 120,
        maxDist,
      });
    }
  };
  buildTileMeshes(grassBuckets, grassGeo, grassMat, fadeRange[1] + 20);
  buildTileMeshes(flowerBuckets, flowerGeo, flowerMat, Math.min(fadeRange[1] + 10, 320));

  let disposed = false;
  let callerVisible = true;
  let cullHidden = false;
  const _camPos = new THREE.Vector3();
  let prevSceneBeforeRender = scene.onBeforeRender;
  const grassBeforeRender = function (...args) {
    if (typeof prevSceneBeforeRender === 'function') prevSceneBeforeRender.apply(this, args);
    if (disposed) return;
    const cam = args[2];
    if (!cam || !cam.isPerspectiveCamera || !callerVisible) return;
    _camPos.setFromMatrixPosition(cam.matrixWorld);
    const dx = _camPos.x < bounds.x0 ? bounds.x0 - _camPos.x : (_camPos.x > bounds.x1 ? _camPos.x - bounds.x1 : 0);
    const dz = _camPos.z < bounds.z0 ? bounds.z0 - _camPos.z : (_camPos.z > bounds.z1 ? _camPos.z - bounds.z1 : 0);
    const xzDist = Math.hypot(dx, dz);
    if (!cullHidden && (_camPos.y > 260 || xzDist > 900)) {
      cullHidden = true;
      group.visible = false;
      return;
    } else if (cullHidden && _camPos.y < 220 && xzDist < 780) {
      cullHidden = false;
      group.visible = true;
    }
    if (!cullHidden) {
      for (let i = 0; i < tileEntries.length; i++) {
        const te = tileEntries[i];
        const td = Math.max(0, Math.hypot(_camPos.x - te.cx, _camPos.z - te.cz) - te.r);
        te.im.visible = te.im.visible ? td <= te.maxDist + 40 : td <= te.maxDist;
      }
    }
  };
  grassBeforeRender._prev = prevSceneBeforeRender;
  grassBeforeRender._setPrev = fn => { prevSceneBeforeRender = fn; };
  scene.onBeforeRender = grassBeforeRender;

  const setVisible = v => {
    callerVisible = !!v;
    group.visible = callerVisible && !cullHidden;
  };

  const update = (elapsed, interactorPos = null, sunDir = null, sunColor = null) => {
    windTime.value = elapsed;
    if (interactorPos) {
      uInteractor.value.set(interactorPos.x, interactorPos.y, interactorPos.z, 2.45);
    } else {
      uInteractor.value.y = -9999;
    }
    if (sunDir) uSunDir.value.copy(sunDir).normalize();
    if (sunColor) uSunCol.value.set(sunColor);
  };

  const dispose = () => {
    disposed = true;
    if (scene.onBeforeRender === grassBeforeRender) {
      scene.onBeforeRender = prevSceneBeforeRender;
    } else {
      let cur = scene.onBeforeRender;
      while (cur && typeof cur === 'function') {
        if (cur._prev === grassBeforeRender) {
          cur._prev = prevSceneBeforeRender;
          cur._setPrev?.(prevSceneBeforeRender);
          break;
        }
        cur = cur._prev;
      }
    }
    grassGeo.dispose();
    flowerGeo.dispose();
    grassMat.dispose();
    flowerMat.dispose();
    for (const im of instMeshes) im.dispose();
  };

  return { group, update, setVisible, dispose, counts: { grass: gPlaced, flowers: fPlaced } };
}

/**
 * Champ d'herbe GrassLand haute densité centré sur le joueur / caméra (cellules recyclées en anneau glissant).
 */
export function createGrassFieldNear(scene, {
  bounds = { x0: 2740, x1: 5460, z0: -1950, z1: 620 },
  sampleGroundYAt,
  sampleSdfAt,
  roadPaths = [],
  buildingsData = [],
  radius = 55,
  cell = 16,
  density = 1.2,
  minRoadDist = 4.2,
  maxCellsPerFrame = 2,
  fadeRange = [radius * 0.7, radius],
} = {}) {
  const group = new THREE.Group();
  group.name = 'GrassLandNearField';
  scene.add(group);

  const roadGrid = buildRoadSegGrid(roadPaths, 28);
  const inBuilding = buildBuildingClearCheck(buildingsData);

  const windTime = { value: 0 };
  const uSunDir = { value: new THREE.Vector3(0.45, 0.65, 0.55).normalize() };
  const uSunCol = { value: new THREE.Color('#fff2d4') };
  const uInteractor = { value: new THREE.Vector4(0, -9999, 0, 2.45) };
  const uFadeRange = { value: new THREE.Vector2(fadeRange[0], fadeRange[1]) };

  const grassGeo = buildMeadowGrassTuftGeo();
  const { grassMat } = makeGrassLandMaterials({ windTime, uSunDir, uSunCol, uInteractor, uFadeRange }, { includeFlowers: false });

  const capacity = Math.max(32, Math.ceil(cell * cell * density * 1.25));
  const candidatesPerCell = Math.max(16, Math.round(cell * cell * density));
  const pool = [];
  const activeCells = new Map();
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  const isValidNear = (wx, wz) => {
    if (wx < bounds.x0 || wx > bounds.x1 || wz < bounds.z0 || wz > bounds.z1) return false;
    if (isInPavedPlaza(wx, wz)) return false;
    if (isNearRoad(roadGrid, wx, wz, minRoadDist)) return false;
    if (inBuilding(wx, wz)) return false;
    if (sampleSdfAt && sampleSdfAt(wx, wz) > -14) return false;
    const gy = sampleGroundYAt(wx, wz);
    return gy >= MIN_GRASS_Y ? gy : -1;
  };

  const hashCell = (gx, gz) => {
    let h = Math.imul(gx, 374761393) + Math.imul(gz, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0 || 1;
  };

  const createPoolMesh = () => {
    const im = new THREE.InstancedMesh(grassGeo, grassMat, capacity);
    im.castShadow = false;
    im.receiveShadow = true;
    im.frustumCulled = true;
    im.count = 0;
    im.visible = false;
    im.matrixAutoUpdate = false;
    im.updateMatrix();
    group.add(im);
    return im;
  };

  const populateCell = (gx, gz) => {
    const im = pool.length ? pool.pop() : createPoolMesh();
    const ox = gx * cell;
    const oz = gz * cell;
    let s = hashCell(gx, gz);
    const rnd = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    let idx = 0;
    const targetClusters = Math.max(4, Math.ceil(candidatesPerCell / 4.5));
    for (let c = 0; c < targetClusters && idx < capacity; c++) {
      const cx = ox + rnd() * cell;
      const cz = oz + rnd() * cell;
      const baseGy = isValidNear(cx, cz);
      if (baseGy === false || baseGy < MIN_GRASS_Y) continue;

      const clusterN = 3 + ((rnd() * 4) | 0);
      const tintBase = GRASS_TINTS[(rnd() * GRASS_TINTS.length) | 0];
      for (let ci = 0; ci < clusterN && idx < capacity; ci++) {
        const ang = rnd() * Math.PI * 2;
        const rad = ci === 0 ? 0 : 0.25 + rnd() * 0.65;
        const wx = cx + Math.cos(ang) * rad;
        const wz = cz + Math.sin(ang) * rad;
        const gy = ci === 0 ? baseGy : isValidNear(wx, wz);
        if (gy === false || gy < MIN_GRASS_Y) continue;

        const sc = 0.75 + rnd() * 0.55;
        dummy.position.set(wx, gy - 0.02, wz);
        dummy.rotation.set((rnd() - 0.5) * 0.10, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.10);
        dummy.scale.set(sc, sc * (0.85 + rnd() * 0.45), sc);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);

        cTmp.copy(tintBase).multiplyScalar(0.88 + rnd() * 0.24);
        im.setColorAt(idx, cTmp);
        idx++;
      }
    }

    im.count = idx;
    if (idx > 0) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingBox();
      im.computeBoundingSphere();
      im.visible = true;
    } else {
      im.visible = false;
    }
    return im;
  };

  let lastCenterGx = 1e9;
  let lastCenterGz = 1e9;
  const pendingQueue = [];

  const update = (elapsed, playerPos = null, sunDir = null, sunColor = null, centerPos = null) => {
    windTime.value = elapsed;
    if (playerPos) {
      uInteractor.value.set(playerPos.x, playerPos.y, playerPos.z, 2.45);
    } else {
      uInteractor.value.y = -9999;
    }
    if (sunDir) uSunDir.value.copy(sunDir).normalize();
    if (sunColor) uSunCol.value.set(sunColor);

    const refPos = centerPos || playerPos;
    if (!refPos) return;

    const cgx = Math.floor(refPos.x / cell);
    const cgz = Math.floor(refPos.z / cell);
    const needR = radius + cell;
    const dropR = radius + 2 * cell;
    const needR2 = needR * needR;
    const dropR2 = dropR * dropR;

    if (cgx !== lastCenterGx || cgz !== lastCenterGz || (activeCells.size === 0 && pendingQueue.length === 0)) {
      lastCenterGx = cgx;
      lastCenterGz = cgz;

      for (const [k, entry] of activeCells.entries()) {
        const ccx = (entry.gx + 0.5) * cell;
        const ccz = (entry.gz + 0.5) * cell;
        const dx = ccx - refPos.x;
        const dz = ccz - refPos.z;
        if (dx * dx + dz * dz > dropR2) {
          entry.im.count = 0;
          entry.im.visible = false;
          pool.push(entry.im);
          activeCells.delete(k);
        }
      }

      pendingQueue.length = 0;
      const span = Math.ceil(needR / cell);
      for (let gx = cgx - span; gx <= cgx + span; gx++) {
        for (let gz = cgz - span; gz <= cgz + span; gz++) {
          const k = `${gx},${gz}`;
          if (activeCells.has(k)) continue;
          const ccx = (gx + 0.5) * cell;
          const ccz = (gz + 0.5) * cell;
          if (ccx + cell * 0.5 < bounds.x0 || ccx - cell * 0.5 > bounds.x1) continue;
          if (ccz + cell * 0.5 < bounds.z0 || ccz - cell * 0.5 > bounds.z1) continue;
          const dx = ccx - refPos.x;
          const dz = ccz - refPos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 <= needR2) pendingQueue.push({ key: k, gx, gz, d2 });
        }
      }
      pendingQueue.sort((a, b) => a.d2 - b.d2);
    }

    const budget = activeCells.size === 0 ? Math.max(maxCellsPerFrame, 8) : maxCellsPerFrame;
    let built = 0;
    while (pendingQueue.length && built < budget) {
      const next = pendingQueue.shift();
      if (activeCells.has(next.key)) continue;
      const im = populateCell(next.gx, next.gz);
      activeCells.set(next.key, { gx: next.gx, gz: next.gz, im });
      built++;
    }
  };

  const getCounts = () => {
    let tufts = 0;
    let cells = 0;
    for (const entry of activeCells.values()) {
      if (entry.im.count > 0) {
        tufts += entry.im.count;
        cells++;
      }
    }
    return { cells, tufts };
  };

  const dispose = () => {
    for (const entry of activeCells.values()) entry.im.dispose();
    activeCells.clear();
    for (const im of pool) im.dispose();
    pool.length = 0;
    pendingQueue.length = 0;
    grassGeo.dispose();
    grassMat.dispose();
    group.removeFromParent();
  };

  return { group, update, dispose, getCounts };
}
