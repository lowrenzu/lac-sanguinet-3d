// Scène d'ouverture 3D filaire du lac de Cazaux-Sanguinet (zéro requête réseau : vraie bathymétrie embarquée
// à 75 m suréchantillonnée Catmull-Rom à 25 m avec la paléovallée de la Gourgue, isobathes gravées, grille métrique
// logarithmique, anneau azimutal discret et pré-onde hydrologique raccordée image-par-image à src/main.js).
import * as THREE from 'three';

export const GRID_MIN_X = -5300;
export const GRID_MIN_Z = -5700;
export const GRID_STEP = 75;
export const GNX = 142;
export const GNZ = 153;
export const DMAX = 22;

// Même rampe unique de profondeur que src/main.js (design.md § Profondeur — intouchée)
export const DEPTH_STOPS = [
  [0.0, '#ede0b2'], [0.7, '#b5e3cc'], [1.6, '#58c7cb'], [3.0, '#229ac2'],
  [5.5, '#126da8'], [9.0, '#0a4886'], [14.0, '#062b5f'], [22.0, '#03122c'],
];

// Vraie bathymétrie + rivage du lac (142 × 153 cellules de 75 m, encodée par plages de zéros)
const WIRE_GRID_B64 =
  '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';

let styleInjected = false;
function injectWireLoadStyles() {
  if (styleInjected) return;
  styleInjected = true;
  const st = document.createElement('style');
  st.id = 'wire-load-css';
  st.textContent = `
    html body #load {
      background: #060f1a !important;
      overflow: hidden;
      justify-content: space-between;
      align-items: center;
      padding: clamp(20px, 4vh, 44px) 16px max(22px, env(safe-area-inset-bottom));
    }
    html body #load::before {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 1;
      pointer-events: none;
      background:
        radial-gradient(ellipse 68% 54% at 50% 48%, rgba(56, 189, 248, 0.045) 0%, transparent 72%),
        radial-gradient(circle at 50% 50%, transparent 52%, rgba(3, 8, 15, 0.62) 100%);
    }
    html body #load .load-wire-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 0;
      cursor: grab;
      touch-action: none;
    }
    html body #load .load-wire-canvas:active {
      cursor: grabbing;
    }
    html body #load .load-stage-head {
      position: fixed;
      left: 50%;
      top: 12.5%;
      transform: translate(-50%, -50%);
      z-index: 2;
      width: min(92vw, 680px);
      text-align: center;
      pointer-events: none;
    }
    html body #load .lsh-kicker {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 4px 12px;
      border-radius: 999px;
      background: rgba(10, 17, 27, 0.56);
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      font-size: 11px;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: rgba(186, 230, 253, 0.86);
      margin-bottom: 10px;
    }
    html body #load .lsh-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #38bdf8;
      box-shadow: 0 0 10px rgba(56, 189, 248, 0.85);
    }
    html body #load .lsh-title {
      font-size: clamp(23px, 3.3vw, 38px);
      letter-spacing: -0.015em;
      color: #f0f6fc;
      text-shadow: 0 4px 28px rgba(0, 0, 0, 0.65);
    }
    html body #load .lsh-sub {
      margin-top: 6px;
      font-size: 12.5px;
      letter-spacing: 0.04em;
      color: rgba(203, 219, 236, 0.78);
    }
    html body #load #load-box,
    html body #load .load-hud {
      position: relative;
      z-index: 2;
      margin-top: auto;
      width: min(468px, calc(100vw - 28px));
      padding: 15px 18px 15px;
      border-radius: 16px;
      background: var(--glass-bg-strong, rgba(10, 17, 27, 0.82));
      backdrop-filter: blur(22px) saturate(155%);
      -webkit-backdrop-filter: blur(22px) saturate(155%);
      border: 1px solid transparent;
      box-shadow:
        0 0 0 1px rgba(255, 255, 255, 0.09),
        0 24px 64px rgba(0, 0, 0, 0.52),
        inset 0 1px 0 rgba(255, 255, 255, 0.08);
      transition: opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1), transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
    }
    html body #load.exiting #load-box,
    html body #load.exiting .load-hud {
      opacity: 0;
      transform: translateY(14px) scale(0.985);
    }
    html body #load .load-hud {
      width: min(360px, calc(100vw - 28px));
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
      text-align: center;
    }
    html body #load .load-hud #load-bar {
      width: 100%;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.10);
      overflow: hidden;
    }
    html body #load .load-hud #load-bar > span {
      background: linear-gradient(90deg, #38bdf8 0%, #58c7cb 60%, #fde68a 100%);
      box-shadow: 0 0 12px rgba(56, 189, 248, 0.55);
    }
    html body #load .load-hud .spinner {
      display: none;
    }
  `;
  document.head.appendChild(st);
}

// Lissage séparable [1, 2, 1] / 4 pour éliminer les escaliers de 75 m sur le SDF du rivage
function smoothField2D(src, nx, nz, passes = 2) {
  let cur = new Float32Array(src);
  const tmp = new Float32Array(nx * nz);
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < nz; j++) {
      const row = j * nx;
      for (let i = 0; i < nx; i++) {
        const l = cur[row + Math.max(0, i - 1)];
        const c = cur[row + i];
        const r = cur[row + Math.min(nx - 1, i + 1)];
        tmp[row + i] = (l + 2 * c + r) * 0.25;
      }
    }
    for (let j = 0; j < nz; j++) {
      const j0 = Math.max(0, j - 1) * nx;
      const j1 = j * nx;
      const j2 = Math.min(nz - 1, j + 1) * nx;
      for (let i = 0; i < nx; i++) {
        cur[j1 + i] = (tmp[j0 + i] + 2 * tmp[j1 + i] + tmp[j2 + i]) * 0.25;
      }
    }
  }
  return cur;
}

let cachedGrid = null;
export function getDecodedGrid() {
  if (cachedGrid) return cachedGrid;
  const bin = atob(WIRE_GRID_B64);
  const raw = new Uint8Array(GNX * GNZ);
  let dst = 0;
  for (let i = 0; i < bin.length && dst < raw.length; i++) {
    const b = bin.charCodeAt(i);
    if (b === 0) {
      const count = bin.charCodeAt(++i);
      dst += count;
    } else {
      raw[dst++] = b;
    }
  }

  const depRaw = new Float32Array(GNX * GNZ);
  const sdfRaw = new Float32Array(GNX * GNZ);
  let maxDep = 0, maxX = -1900, maxZ = -300;

  const INF = 1e6;
  const dIn = new Float32Array(GNX * GNZ).fill(INF);
  const dOut = new Float32Array(GNX * GNZ).fill(INF);
  for (let k = 0; k < raw.length; k++) {
    const b = raw[k];
    if (b >= 40) {
      const d = (b - 40) * 0.1;
      depRaw[k] = d;
      dOut[k] = 0;
      if (d > maxDep) {
        maxDep = d;
        maxX = GRID_MIN_X + (k % GNX) * GRID_STEP;
        maxZ = GRID_MIN_Z + ((k / GNX) | 0) * GRID_STEP;
      }
    } else {
      dIn[k] = 0;
    }
  }
  const chamfer = dist => {
    const s1 = GRID_STEP, s2 = GRID_STEP * 1.4142;
    for (let j = 0; j < GNZ; j++) {
      for (let i = 0; i < GNX; i++) {
        const k = j * GNX + i;
        let v = dist[k];
        if (i > 0) v = Math.min(v, dist[k - 1] + s1);
        if (j > 0) {
          v = Math.min(v, dist[k - GNX] + s1);
          if (i > 0) v = Math.min(v, dist[k - GNX - 1] + s2);
          if (i < GNX - 1) v = Math.min(v, dist[k - GNX + 1] + s2);
        }
        dist[k] = v;
      }
    }
    for (let j = GNZ - 1; j >= 0; j--) {
      for (let i = GNX - 1; i >= 0; i--) {
        const k = j * GNX + i;
        let v = dist[k];
        if (i < GNX - 1) v = Math.min(v, dist[k + 1] + s1);
        if (j < GNZ - 1) {
          v = Math.min(v, dist[k + GNX] + s1);
          if (i < GNX - 1) v = Math.min(v, dist[k + GNX + 1] + s2);
          if (i > 0) v = Math.min(v, dist[k + GNX - 1] + s2);
        }
        dist[k] = v;
      }
    }
  };
  chamfer(dIn);
  chamfer(dOut);

  for (let k = 0; k < raw.length; k++) {
    const b = raw[k];
    sdfRaw[k] = b >= 40
      ? dIn[k] - GRID_STEP * 0.42
      : (b > 0 ? ((b / 39) - 1) * 58 : -(dOut[k] - GRID_STEP * 0.42));
  }

  const sdf = smoothField2D(sdfRaw, GNX, GNZ, 3);
  const dep = new Float32Array(depRaw);
  const depBlur = smoothField2D(depRaw, GNX, GNZ, 1);
  for (let k = 0; k < dep.length; k++) {
    if (depRaw[k] > 0) dep[k] = depRaw[k] * 0.72 + depBlur[k] * 0.28;
  }

  const half = new Uint16Array(GNX * GNZ * 2);
  for (let k = 0; k < raw.length; k++) {
    half[2 * k] = THREE.DataUtils.toHalfFloat(dep[k]);
    half[2 * k + 1] = THREE.DataUtils.toHalfFloat(sdf[k]);
  }

  cachedGrid = { raw, dep, sdf, half, maxX, maxZ, maxDep };
  return cachedGrid;
}

// Interpolation Catmull-Rom 2D pour un maillage 3D subdivisé aux talus parfaitement courbes
function sampleCatmull2D(arr, nx, nz, fx, fz) {
  const i1 = Math.min(Math.max(fx | 0, 0), nx - 1);
  const j1 = Math.min(Math.max(fz | 0, 0), nz - 1);
  const tx = THREE.MathUtils.clamp(fx - i1, 0, 1);
  const tz = THREE.MathUtils.clamp(fz - j1, 0, 1);
  const cr = (p0, p1, p2, p3, t) => {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  };
  const cols = [0, 0, 0, 0];
  for (let dj = -1; dj <= 2; dj++) {
    const r = Math.min(Math.max(j1 + dj, 0), nz - 1) * nx;
    const c0 = arr[r + Math.max(i1 - 1, 0)];
    const c1 = arr[r + i1];
    const c2 = arr[r + Math.min(i1 + 1, nx - 1)];
    const c3 = arr[r + Math.min(i1 + 2, nx - 1)];
    cols[dj + 1] = cr(c0, c1, c2, c3, tx);
  }
  return cr(cols[0], cols[1], cols[2], cols[3], tz);
}

// Contour simplifié du rivage (432 sommets, zéro requête réseau) + surcouche filaire 3D partagée
const WIRE_SHORE_PTS = [4991,-709,4923,-774,4996,-736,5043,-803,4976,-841,4990,-920,4992,-996,4927,-1035,4875,-1114,4861,-1207,4897,-1275,4865,-1354,4839,-1457,4793,-1523,4714,-1505,4655,-1561,4578,-1550,4500,-1558,4414,-1551,4315,-1556,4236,-1533,4155,-1542,4089,-1599,4012,-1623,3933,-1675,3852,-1697,3763,-1744,3693,-1771,3625,-1807,3569,-1756,3495,-1771,3523,-1841,3450,-1868,3365,-1938,3232,-1978,3153,-1984,3071,-2000,2987,-2024,2907,-2063,2839,-2136,2780,-2192,2713,-2234,2659,-2165,2613,-2236,2541,-2201,2610,-2388,2451,-2434,2305,-2519,2247,-2577,2153,-2644,2083,-2715,2020,-2653,1987,-2577,1972,-2480,1967,-2579,1994,-2671,2028,-2743,1921,-2743,1745,-2842,1612,-2816,1543,-2899,1441,-3118,1250,-3389,1013,-3547,833,-3659,671,-3735,567,-3816,400,-3943,318,-3967,181,-3935,114,-3874,36,-3801,-12,-3899,-50,-3985,-133,-4018,-218,-4087,-317,-4099,-395,-4120,-470,-4195,-483,-4271,-485,-4376,-559,-4435,-599,-4499,-659,-4573,-741,-4619,-844,-4669,-916,-4734,-974,-4784,-1045,-4837,-1100,-4899,-1185,-4947,-1251,-5003,-1349,-5070,-1429,-5137,-1481,-5199,-1576,-5255,-1487,-5232,-1544,-5303,-1622,-5278,-1694,-5312,-1755,-5266,-1715,-5334,-1675,-5404,-1749,-5482,-1799,-5320,-1874,-5313,-1959,-5278,-1917,-5212,-1985,-5248,-2052,-5197,-2124,-5129,-2199,-5122,-2269,-5079,-2347,-5066,-2430,-5072,-2559,-5064,-2658,-5039,-2734,-4990,-2773,-4920,-2847,-4942,-2941,-4916,-3000,-4804,-2881,-4762,-2854,-4919,-2798,-4865,-2702,-4804,-2797,-4775,-2846,-4712,-2890,-4645,-2890,-4567,-2944,-4509,-3008,-4441,-3087,-4401,-3159,-4359,-3264,-4278,-3288,-4196,-3369,-4132,-3486,-4078,-3608,-4047,-3742,-4033,-3859,-3966,-3913,-3896,-3973,-3825,-4022,-3730,-4059,-3650,-4098,-3582,-4175,-3519,-4247,-3492,-4317,-3445,-4401,-3386,-4480,-3307,-4527,-3219,-4602,-3135,-4529,-3077,-4415,-3142,-4349,-3181,-4299,-3253,-4297,-3167,-4300,-3068,-4357,-3015,-4373,-2940,-4460,-2904,-4534,-2841,-4626,-2751,-4675,-2684,-4724,-2529,-4743,-2427,-4771,-2320,-4866,-2207,-4944,-2071,-4954,-1846,-4935,-1644,-4950,-1476,-5015,-1282,-5030,-1162,-5003,-969,-4969,-761,-4956,-579,-4940,-463,-4861,-258,-4778,-73,-4734,47,-4628,305,-4619,436,-4645,533,-4638,644,-4624,737,-4664,810,-4656,886,-4649,982,-4644,1097,-4619,1222,-4683,1288,-4710,1389,-4706,1464,-4690,1554,-4676,1631,-4659,1723,-4593,1781,-4645,1839,-4680,1908,-4623,1967,-4690,1933,-4735,1859,-4714,1937,-4742,2021,-4744,2121,-4786,2188,-4794,2276,-4848,2333,-4859,2424,-4935,2433,-4858,2486,-4831,2583,-4778,2640,-4977,2529,-4900,2473,-4993,2419,-5034,2483,-4993,2560,-4982,2647,-4919,2688,-4896,2772,-4948,2827,-4918,2923,-4846,3040,-4814,3111,-4771,3193,-4741,3263,-4697,3348,-4673,3424,-4651,3496,-4642,3606,-4585,3696,-4539,3781,-4466,3868,-4397,3916,-4351,4000,-4284,4067,-4226,4164,-4057,4349,-3979,4392,-3938,4474,-3859,4537,-3795,4587,-3687,4634,-3749,4692,-3772,4617,-3846,4572,-3923,4548,-3891,4643,-3967,4592,-4060,4536,-4144,4498,-4238,4472,-4332,4500,-4375,4576,-4300,4639,-4215,4709,-4142,4733,-4078,4812,-4015,4858,-3957,4945,-3891,4996,-3846,5057,-3771,5085,-3740,5154,-3699,5233,-3619,5288,-3516,5329,-3419,5353,-3301,5373,-3199,5372,-3108,5362,-3048,5315,-3029,5237,-3037,5158,-2987,5273,-2954,5368,-2788,5425,-2674,5399,-2578,5338,-2524,5172,-2531,5333,-2627,5364,-2722,5429,-2622,5408,-2551,5358,-2429,5393,-2352,5406,-2386,5333,-2464,5352,-2392,5318,-2316,5364,-2269,5441,-2339,5291,-2232,5416,-2310,5268,-2204,5385,-2280,5245,-2174,5363,-2258,5216,-2352,5266,-2444,5285,-2317,5195,-2222,5125,-2173,5041,-2119,4947,-2122,4850,-1964,4820,-1886,4814,-1805,4786,-1935,4787,-1908,4709,-1813,4612,-1665,4619,-1779,4556,-1839,4409,-1657,4279,-1615,4175,-1563,4089,-1400,4017,-1369,3895,-1301,3814,-1241,3724,-1134,3759,-1213,3727,-1115,3535,-1078,3295,-952,3289,-876,3222,-849,3110,-732,3065,-515,2905,-452,2989,-114,2564,-47,2420,32,2398,43,2315,73,2246,122,2176,118,2096,194,2159,297,2194,226,2161,309,2100,344,2014,415,1982,349,1939,279,1896,363,1881,340,1797,397,1745,465,1701,542,1665,623,1598,730,1486,735,1360,813,1323,878,1260,924,1199,1006,1205,1133,1199,1096,1120,1155,1070,1231,1052,1240,977,1256,900,1333,954,1344,845,1420,872,1397,786,1453,734,1459,657,1533,609,1512,536,1575,493,1641,444,1718,424,1790,382,1859,334,1907,266,1976,233,2009,164,2091,97,2193,-4,2200,-89,2273,-110,2269,-192,2350,-182,2455,-181,2534,-209,2615,-219,2697,-217,2772,-233,2713,-175,2737,-45,2823,-49,2907,-3,2985,-19,3017,-87,3005,-171,3054,-232,3093,-304,3154,-351,3255,-358,3327,-329,3394,-394,3402,-473,3478,-451,3533,-385,3629,-402,3707,-461,3764,-405,3852,-450,3886,-523,3969,-465,4048,-514,4022,-674,4089,-579,4194,-608,4282,-678,4383,-715,4456,-736,4411,-799,4482,-759,4558,-736,4628,-765,4697,-727,4791,-688,4866,-735,4936,-696];

export function createShorelineContour(y = 3) {
  const pts = [];
  for (let i = 0; i < WIRE_SHORE_PTS.length; i += 2) {
    pts.push(new THREE.Vector3(WIRE_SHORE_PTS[i], y, WIRE_SHORE_PTS[i + 1]));
  }
  if (pts.length > 1) pts.push(pts[0].clone());
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.88, depthWrite: false });
  const line = new THREE.Line(geo, mat);
  return { line, geo, mat };
}

export function createCrispWireframeOverlay(geo, uniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uExag: uniforms.uExag,
      uRamp: uniforms.uRamp,
      uDMax: uniforms.uDMax,
      uExit: uniforms.uExit,
    },
    wireframe: true,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float aSink;
      uniform float uExag;
      varying float vDep;
      void main() {
        vec3 p = position;
        p.y = -aSink * uExag + 1.5;
        vDep = aSink;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uRamp;
      uniform float uDMax, uExit;
      varying float vDep;
      void main() {
        if (vDep < 0.04) discard;
        vec3 c = texture2D(uRamp, vec2(clamp(vDep / uDMax, 0.0, 1.0), 0.5)).rgb;
        c = mix(c, vec3(0.22, 0.74, 0.97), 0.36);
        gl_FragColor = vec4(c, 0.50 * (1.0 - uExit * 0.60));
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, mat };
}

export function buildSubdividedLakeGeo(subdiv = 2) {
  const { dep, sdf } = getDecodedGrid();
  const nx = (GNX - 1) * subdiv + 1;
  const nz = (GNZ - 1) * subdiv + 1;
  const step = GRID_STEP / subdiv;

  const posArr = new Float32Array(nx * nz * 3);
  const depAttr = new Float32Array(nx * nz);
  const valid = new Uint8Array(nx * nz);

  for (let j = 0; j < nz; j++) {
    const fz = j / subdiv;
    const wz = GRID_MIN_Z + j * step;
    for (let i = 0; i < nx; i++) {
      const fx = i / subdiv;
      const wx = GRID_MIN_X + i * step;
      const k = j * nx + i;
      const sd = sampleCatmull2D(sdf, GNX, GNZ, fx, fz);
      const d = Math.max(sampleCatmull2D(dep, GNX, GNZ, fx, fz), 0);
      posArr[k * 3] = wx;
      posArr[k * 3 + 1] = 0;
      posArr[k * 3 + 2] = wz;
      // Exactement la même loi d'amortissement de rive smooth(0, 32, sd) que src/main.js pour un raccord géométrique 1:1
      const t = Math.min(Math.max((sd + 6) / 48, 0), 1);
      const taper = t * t * (3 - 2 * t);
      depAttr[k] = Math.max(d, 0.22) * taper;
      if (sd > -65) valid[k] = 1;
    }
  }

  const indices = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (!(valid[a] | valid[b] | valid[c] | valid[d])) continue;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aSink', new THREE.BufferAttribute(depAttr, 1));
  geo.setIndex(indices);
  return geo;
}

export const WIRE_LAKE_FRAGMENT_GLSL = `
  varying vec3 vW;
  uniform sampler2D uData, uRamp;
  uniform vec2 uOrigin, uSize, uN;
  uniform float uExag, uTime, uProgress, uExit, uDMax;
  uniform vec2 uFocusCenter, uFocusHalf, uFocusRot;
  uniform float uFocusMode;

  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  vec2 sampleCubicRG(vec2 wxz) {
    vec2 g = clamp((wxz - uOrigin) / uSize, 0.0, 1.0);
    vec2 tc = g * (uN - 1.0);
    vec2 p = floor(tc);
    vec2 f = tc - p;
    vec2 f2 = f * f, f3 = f2 * f, omf = 1.0 - f;
    vec2 w0 = (omf * omf * omf) / 6.0;
    vec2 w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
    vec2 w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0;
    vec2 w3 = f3 / 6.0;
    vec2 g0 = w0 + w1, g1 = w2 + w3;
    vec2 t0 = (p - 0.5 + w1 / g0) / uN;
    vec2 t1 = (p + 1.5 + w3 / g1) / uN;
    vec2 r00 = texture2D(uData, vec2(t0.x, t0.y)).rg;
    vec2 r10 = texture2D(uData, vec2(t1.x, t0.y)).rg;
    vec2 r01 = texture2D(uData, vec2(t0.x, t1.y)).rg;
    vec2 r11 = texture2D(uData, vec2(t1.x, t1.y)).rg;
    return (r00 * g0.x + r10 * g1.x) * g0.y + (r01 * g0.x + r11 * g1.x) * g1.y;
  }

  float wireGrid(vec2 p, float stepM, float halfPx) {
    vec2 coord = p / stepM;
    vec2 fw = max(fwidth(coord), vec2(1e-5));
    vec2 grid = abs(fract(coord - 0.5) - 0.5) / fw;
    float d = min(grid.x, grid.y);
    float lodFade = 1.0 - smoothstep(0.28, 0.72, max(fw.x, fw.y));
    return (1.0 - smoothstep(max(halfPx - 0.50, 0.0), halfPx + 0.55, d)) * lodFade;
  }

  float isoline(float v, float period, float halfWidthPx) {
    float w = max(fwidth(v) / period, 1e-6);
    float distPx = abs(fract(v / period + 0.5) - 0.5) / w;
    return 1.0 - smoothstep(max(halfWidthPx - 0.52, 0.0), halfWidthPx + 0.55, distPx);
  }

  void main() {
    vec2 ds = sampleCubicRG(vW.xz);
    float dep = max(ds.r, 0.0);
    float sd = ds.g;

    float edgeAlpha = smoothstep(-4.0, 38.0, sd) * smoothstep(0.02, 0.70, dep);
    if (edgeAlpha < 0.01) discard;

    // Normales multi-échelles (fines 55 m pour le chenal de la Gourgue + larges 220 m pour le grand tombant ouest)
    float stF = 55.0, stB = 220.0;
    float dRf = max(sampleCubicRG(vW.xz + vec2(stF, 0.0)).r, 0.0);
    float dLf = max(sampleCubicRG(vW.xz - vec2(stF, 0.0)).r, 0.0);
    float dDf = max(sampleCubicRG(vW.xz + vec2(0.0, stF)).r, 0.0);
    float dUf = max(sampleCubicRG(vW.xz - vec2(0.0, stF)).r, 0.0);
    float dRb = max(sampleCubicRG(vW.xz + vec2(stB, 0.0)).r, 0.0);
    float dLb = max(sampleCubicRG(vW.xz - vec2(stB, 0.0)).r, 0.0);
    float dDb = max(sampleCubicRG(vW.xz + vec2(0.0, stB)).r, 0.0);
    float dUb = max(sampleCubicRG(vW.xz - vec2(0.0, stB)).r, 0.0);

    float shEx = max(uExag * 2.15, 30.0);
    float ddx = ((dRf - dLf) * shEx / (2.0 * stF)) * 0.65 + ((dRb - dLb) * shEx * 1.65 / (2.0 * stB)) * 0.65;
    float ddz = ((dDf - dUf) * shEx / (2.0 * stF)) * 0.65 + ((dDb - dUb) * shEx * 1.65 / (2.0 * stB)) * 0.65;
    vec3 bedN = normalize(vec3(ddx, 1.0, ddz));

    float lapFine = (dRf + dLf + dDf + dUf - 4.0 * dep) * 1.45;
    float lapBroad = (dRb + dLb + dDb + dUb - 4.0 * dep) * 0.55;
    float lapCurv = clamp(lapFine + lapBroad, -1.0, 1.0);

    float sunAz = -2.25 + sin(uTime * 0.30) * 0.16;
    vec3 sunDir = normalize(vec3(cos(sunAz) * 0.80, 0.58, sin(sunAz) * 0.80));
    vec3 cartoDir = normalize(vec3(-0.62, 0.56, -0.55));
    float hill = mix(clamp(dot(bedN, sunDir), 0.15, 1.08), clamp(dot(bedN, cartoDir), 0.12, 1.08), 0.48);
    float slope = clamp(1.0 - bedN.y, 0.0, 1.0);
    float slopeShade = 1.0 - 0.40 * pow(slope, 0.65);
    float ridgeLift = 1.0 + max(lapCurv, 0.0) * 0.22 - max(-lapCurv, 0.0) * 0.28;
    float basinAO = mix(1.0, 0.72, smoothstep(1.5, 19.0, dep));

    // Teinte bathymétrique bleu/cyan dérivée de DEPTH_STOPS (même palette que le filaire 3D de test)
    vec3 wireRamp = texture2D(uRamp, vec2(clamp(dep / uDMax, 0.0, 1.0), 0.5)).rgb;
    vec3 cyanTint = srgb(vec3(0.22, 0.74, 0.97));
    vec3 wc = mix(wireRamp, cyanTint, 0.24) * (0.28 + 0.56 * hill) * slopeShade * ridgeLift * basinAO;

    // Isobathes fines gravées (0,5 m / 1 m / 5 m)
    float fwDep = fwidth(dep);
    float iso1 = 0.0, iso5 = 0.0;
    if (dep > 0.20) {
      float fadeMin = smoothstep(0.25, 0.65, dep) * (1.0 - smoothstep(0.45, 1.50, fwDep));
      float fadeMaj = smoothstep(0.25, 0.65, dep) * (1.0 - smoothstep(1.40, 3.20, fwDep));
      float fadeSub = smoothstep(0.20, 0.45, dep) * (1.0 - smoothstep(2.8, 4.2, dep)) * (1.0 - smoothstep(0.25, 0.90, fwDep));
      iso1 = fadeMin * isoline(dep, 1.0, 0.46);
      iso5 = fadeMaj * isoline(dep, 5.0, 0.64);
      wc = mix(wc, cyanTint * 0.75, fadeSub * isoline(dep, 0.5, 0.36) * 0.16);
      wc = mix(wc, mix(wireRamp, cyanTint, 0.45), iso1 * 0.34);
      wc = mix(wc, mix(cyanTint, vec3(0.82, 0.95, 1.0), 0.35), iso5 * 0.52);
    }

    // Grille métrique logarithmique teintée par DEPTH_STOPS
    float mpp = max(length(fwidth(vW.xz)), 1e-3);
    float wLog = log(mpp * 9.0) / log(10.0);
    float wLvl = floor(wLog), wFade = wLog - wLvl;
    float wStep = pow(10.0, wLvl);
    float wFine = wireGrid(vW.xz, wStep, 0.14) * (1.0 - smoothstep(0.10, 1.0, wFade));
    float wMajor = wireGrid(vW.xz, wStep * 10.0, 0.30);
    float wireAmt = clamp(max(wFine * 0.32, wMajor * 0.58), 0.0, 1.0);

    vec3 wireCol = mix(mix(wireRamp, cyanTint, 0.35), vec3(0.86, 0.96, 1.0), mix(0.10, 0.28, wMajor));

    // Onde d'éveil hydrologique pendant le chargement : part de la vallée de la Gourgue et de la fosse de 21 m
    float n1 = vnoise(vW.xz / 1400.0);
    float hDist = length(vW.xz - vec2(3950.0, -880.0)) * 0.72 + (22.0 - dep) * 95.0 + (n1 - 0.5) * 420.0;
    float progFront = mix(600.0, 11800.0, clamp(uProgress, 0.0, 1.0));
    float filled = clamp(max(1.0 - smoothstep(progFront - 1100.0, progFront + 950.0, hDist), smoothstep(0.96, 1.0, uProgress)), 0.0, 1.0);
    float scanCrest = exp(-abs(hDist - progFront) / 520.0) * (1.0 - smoothstep(0.97, 1.0, uProgress));

    vec3 col = mix(wc * 0.72, wireCol, wireAmt * (0.64 + 0.30 * filled));
    col *= 0.48 + 0.52 * filled;
    col += mix(cyanTint, vec3(0.85, 0.96, 1.0), 0.40) * scanCrest * (0.10 + 0.58 * max(wireAmt, max(iso1 * 0.5, iso5 * 0.85)));

    // Amorçage lumineux de la source de remplissage (Gourgue / fosse) juste avant la dissolution vers le vrai lac
    if (uExit > 0.001) {
      float preSeed = exp(-max(hDist - 1650.0, 0.0) / 1350.0) * uExit;
      col += vec3(1.0, 0.85, 0.48) * preSeed * (0.06 + 0.62 * max(wireAmt, iso5));
    }

    // Mise en lumière d'une zone sélectionnée / survolée (carte 3D des zones en haut à droite)
    if (uFocusMode > 0.5) {
      vec2 d = vW.xz - uFocusCenter;
      vec2 uvLoc = vec2(d.x * uFocusRot.x + d.y * uFocusRot.y, -d.x * uFocusRot.y + d.y * uFocusRot.x);
      vec2 edge = uFocusHalf - abs(uvLoc);
      float inBox = smoothstep(-90.0, 80.0, min(edge.x, edge.y));
      vec3 zCol = uFocusMode > 1.5 ? vec3(1.0, 0.82, 0.36) : vec3(0.32, 0.78, 0.98);
      col = mix(col * 0.74, col * 1.24 + zCol * (0.14 + 0.38 * wireAmt), inBox);
    }

    float rimGlow = (1.0 - smoothstep(0.04, 0.46, edgeAlpha)) * 0.16;
    col += wireRamp * rimGlow;
    if (!gl_FrontFacing) col = col * 1.30 + vec3(0.015, 0.04, 0.08);

    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    float alpha = clamp(edgeAlpha * (0.44 + 0.48 * filled + 0.42 * wireAmt), 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function mountLoadingWireframe({ focusBox = null } = {}) {
  const loadEl = document.getElementById('load');
  const noop = { setProgress() {}, accelerateExit() {}, freeze() {}, dispose() {} };
  if (!loadEl) return noop;

  injectWireLoadStyles();

  // En-tête scénographique en haut de l'écran de chargement (sur les 5 pages)
  if (!loadEl.querySelector('.load-stage-head')) {
    const stageHead = document.createElement('div');
    stageHead.className = 'load-stage-head';
    stageHead.setAttribute('aria-hidden', 'true');
    const subTxt = focusBox
      ? 'Relevés bathymétriques & LiDAR HD en 3D'
      : 'Vallée engloutie de la Gourgue · Bathymétrie & archéologie en 3D';
    stageHead.innerHTML = `
      <div class="lsh-kicker"><span class="lsh-dot"></span>Modèle bathymétrique 3D</div>
      <div class="lsh-title">Lac de Cazaux-Sanguinet</div>
      <div class="lsh-sub">${subTxt}</div>
    `;
    loadEl.insertBefore(stageHead, loadEl.firstChild);
  }

  if (!loadEl.querySelector('#load-box') && !loadEl.querySelector('.load-hud')) {
    const hud = document.createElement('div');
    hud.className = 'load-hud';
    const toMove = [...loadEl.childNodes].filter(n => !(n.nodeType === 1 && n.classList.contains('load-stage-head')));
    for (const n of toMove) hud.appendChild(n);
    loadEl.appendChild(hud);
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'load-wire-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  loadEl.insertBefore(canvas, loadEl.firstChild);

  const reducedMotion = new URLSearchParams(location.search).get('reduced') === '1'
    || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motionCtrls = [];
  const runWaapi = (el, keyframes, opts) => {
    if (!el || typeof el.animate !== 'function') return;
    try {
      const a = el.animate(keyframes, opts);
      motionCtrls.push({ stop() { a.cancel(); } });
    } catch {}
  };
  if (!reducedMotion) {
    const kicker = loadEl.querySelector('.lsh-kicker');
    const title = loadEl.querySelector('.lsh-title');
    const sub = loadEl.querySelector('.lsh-sub');
    const hudBox = loadEl.querySelector('#load-box, .load-hud');
    const easeOutExpo = 'cubic-bezier(0.22, 1, 0.36, 1)';
    let curEnd = 0;
    if (kicker) {
      runWaapi(kicker, [{ opacity: 0, transform: 'translateY(-12px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 420, delay: 0, easing: easeOutExpo, fill: 'both' });
      curEnd = 420;
    }
    if (title) {
      const d = Math.max(0, curEnd - 240);
      runWaapi(title, [{ opacity: 0, transform: 'translateY(-16px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 520, delay: d, easing: easeOutExpo, fill: 'both' });
      curEnd = d + 520;
    }
    if (sub) {
      const d = Math.max(0, curEnd - 280);
      runWaapi(sub, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 420, delay: d, easing: easeOutExpo, fill: 'both' });
      curEnd = d + 420;
    }
    if (hudBox) {
      const d = Math.max(0, curEnd - 220);
      runWaapi(hudBox, [{ opacity: 0, transform: 'translateY(24px) scale(0.96)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }], { duration: 480, delay: d, easing: easeOutExpo, fill: 'both' });
    }
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    canvas.remove();
    return noop;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor('#060f1a', 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, 1, 20, 60000);

  const { half, maxX, maxZ, maxDep } = getDecodedGrid();
  const W = (GNX - 1) * GRID_STEP;
  const D = (GNZ - 1) * GRID_STEP;

  const dataTex = new THREE.DataTexture(half, GNX, GNZ, THREE.RGFormat, THREE.HalfFloatType);
  dataTex.minFilter = dataTex.magFilter = THREE.LinearFilter;
  dataTex.needsUpdate = true;

  const rc = document.createElement('canvas');
  rc.width = 256; rc.height = 1;
  const rx = rc.getContext('2d');
  const grd = rx.createLinearGradient(0, 0, 256, 0);
  for (const [d, c] of DEPTH_STOPS) grd.addColorStop(d / DMAX, c);
  rx.fillStyle = grd;
  rx.fillRect(0, 0, 256, 1);
  const rampTex = new THREE.CanvasTexture(rc);
  rampTex.colorSpace = THREE.SRGBColorSpace;

  // Subdivision ×3 (pas de 25 m) : parois de la Gourgue et de la fosse centrale parfaitement fluides
  const geo = buildSubdividedLakeGeo(3);

  // Aligne l'exagération finale sur celle de la scène principale (#exag = 14) pour zéro recalcul des 1,32 M sommets et zéro décalage au fondu
  const exagInput = document.getElementById('exag');
  const TARGET_EXAG = exagInput ? (+exagInput.value || 14) : 22;
  const uniforms = {
    uData: { value: dataTex },
    uRamp: { value: rampTex },
    uOrigin: { value: new THREE.Vector2(GRID_MIN_X, GRID_MIN_Z) },
    uSize: { value: new THREE.Vector2(W, D) },
    uN: { value: new THREE.Vector2(GNX, GNZ) },
    uExag: { value: reducedMotion ? TARGET_EXAG : 2.0 },
    uTime: { value: 0 },
    uProgress: { value: reducedMotion ? 1 : 0.08 },
    uExit: { value: 0 },
    uDMax: { value: DMAX },
    uFocusCenter: { value: new THREE.Vector2(focusBox ? focusBox.cx : 0, focusBox ? focusBox.cz : 0) },
    uFocusHalf: { value: new THREE.Vector2(focusBox ? focusBox.len * 0.5 : 0, focusBox ? focusBox.wid * 0.5 : 0) },
    uFocusRot: { value: new THREE.Vector2(Math.cos(focusBox?.theta || 0), Math.sin(focusBox?.theta || 0)) },
    uFocusMode: { value: focusBox ? 1 : 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float aSink;
      uniform float uExag;
      varying vec3 vW;
      void main() {
        vec3 p = position;
        p.y = -aSink * uExag;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: WIRE_LAKE_FRAGMENT_GLSL,
  });

  const lakeMesh = new THREE.Mesh(geo, mat);
  scene.add(lakeMesh);

  // Surcouche filaire 3D triangulée (pas 37,5 m, même teinte bleu/cyan que test_lac_filaire.html)
  const wireGeo = buildSubdividedLakeGeo(2);
  const wireMat = new THREE.ShaderMaterial({
    uniforms: {
      uExag: uniforms.uExag,
      uRamp: uniforms.uRamp,
      uDMax: uniforms.uDMax,
      uExit: uniforms.uExit,
    },
    wireframe: true,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float aSink;
      uniform float uExag;
      varying float vDep;
      void main() {
        vec3 p = position;
        p.y = -aSink * uExag + 1.5;
        vDep = aSink;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uRamp;
      uniform float uDMax, uExit;
      varying float vDep;
      void main() {
        if (vDep < 0.04) discard;
        vec3 c = texture2D(uRamp, vec2(clamp(vDep / uDMax, 0.0, 1.0), 0.5)).rgb;
        c = mix(c, vec3(0.22, 0.74, 0.97), 0.34);
        gl_FragColor = vec4(c, 0.42 * (1.0 - uExit * 0.55));
      }
    `,
  });
  const wireMesh = new THREE.Mesh(wireGeo, wireMat);
  scene.add(wireMesh);
  const extraDisposables = [wireGeo, wireMat];
  const ringPts = [];
  const RING_R = 6350;
  for (let i = 0; i < 144; i++) {
    const a0 = (i / 144) * Math.PI * 2;
    const a1 = ((i + 0.62) / 144) * Math.PI * 2;
    ringPts.push(
      Math.cos(a0) * RING_R - 120, 4, Math.sin(a0) * RING_R - 180,
      Math.cos(a1) * RING_R - 120, 4, Math.sin(a1) * RING_R - 180
    );
  }
  const ringGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ringPts, 3));
  const ringMat = new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.13, depthWrite: false });
  scene.add(new THREE.LineSegments(ringGeo, ringMat));
  extraDisposables.push(ringGeo, ringMat);

  // Tige verticale de sondage sur la fosse maximale (-21 m)
  const plumbGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
    maxX, 16, maxZ,
    maxX, -maxDep * TARGET_EXAG, maxZ,
  ], 3));
  const plumbMat = new THREE.LineBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.34, depthWrite: false });
  const plumbLine = new THREE.Line(plumbGeo, plumbMat);
  scene.add(plumbLine);
  extraDisposables.push(plumbGeo, plumbMat);

  let focusMat = null;
  if (focusBox) {
    const { cx, cz, len, wid, theta = 0 } = focusBox;
    const ct = Math.cos(theta), st = Math.sin(theta);
    const hw = len * 0.5, hd = wid * 0.5;
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [-hw, -hd]].map(([u, v]) => [
      cx + u * ct - v * st,
      cz + u * st + v * ct,
    ]);
    const pts = [];
    for (const [x, z] of corners) pts.push(x, 18, z);
    const fGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    focusMat = new THREE.LineBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.85 });
    scene.add(new THREE.Line(fGeo, focusMat));
    extraDisposables.push(fGeo, focusMat);
  }

  let userYaw = 0, userPitch = 0, targetYaw = 0, targetPitch = 0;
  let dragging = false, lastX = 0, lastY = 0;
  const onDown = e => {
    if (e.target !== canvas) return;
    dragging = true; lastX = e.clientX; lastY = e.clientY;
  };
  const onMove = e => {
    if (dragging) {
      targetYaw -= (e.clientX - lastX) * 0.0042;
      targetPitch = THREE.MathUtils.clamp(targetPitch + (e.clientY - lastY) * 0.0028, -0.20, 0.26);
      lastX = e.clientX; lastY = e.clientY;
    } else if (!reducedMotion) {
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      targetYaw = nx * 0.10;
      targetPitch = ny * 0.055;
    }
  };
  const onUp = () => { dragging = false; };
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });

  let effectiveAspect = 1.6;
  let offsetX = 0, offsetY = 0;
  const updateViewport = () => {
    const w = Math.max(window.innerWidth, 1);
    const h = Math.max(window.innerHeight, 1);
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();

    // Console centrée en bas : le lac 3D reste majestueusement centré horizontalement (offsetX = 0)
    effectiveAspect = w / h;
    offsetX = 0;
    offsetY = h < 720 ? 34 : 22;
    cam.setViewOffset(w, h, offsetX, offsetY, w, h);
  };
  updateViewport();
  window.addEventListener('resize', updateViewport);

  let targetProg = reducedMotion ? 1 : 0.08;
  let dispProg = targetProg;
  let exitStart = 0;
  let frozen = false;
  let disposed = false;
  let rafId = 0;
  let lastSec = 0;
  let prevAz = 0.08;
  let curVelAz = 0;
  const t0 = performance.now();
  const target = new THREE.Vector3(-80, -120, -120);

  const renderFrame = now => {
    if (disposed || frozen) return;
    rafId = requestAnimationFrame(renderFrame);
    const sec = (now - t0) / 1000;
    const dt = Math.max(sec - lastSec, 1 / 120);
    lastSec = sec;

    dispProg += (targetProg - dispProg) * 0.085;
    uniforms.uTime.value = reducedMotion ? 1.4 : sec;
    uniforms.uProgress.value = dispProg;
    const exitK = exitStart ? Math.min((now - exitStart) / 240, 1) : 0;
    const exitSmooth = exitK * exitK * (3 - 2 * exitK);
    uniforms.uExit.value = exitSmooth;

    const introK = reducedMotion ? 1 : Math.min(sec / 1.15, 1);
    const introEase = 1 - Math.pow(1 - introK, 3);
    const breath = reducedMotion ? 0 : Math.sin(sec * 0.78) * 0.7 * (1 - exitSmooth);
    const startPeak = TARGET_EXAG * 1.35;
    const settleExag = startPeak + (TARGET_EXAG - startPeak) * Math.min(1, dispProg * 0.65 + exitSmooth);
    const rawExag = 2.0 + (settleExag - 2.0) * introEase + breath;
    const exag = rawExag + (TARGET_EXAG - rawExag) * exitSmooth;
    uniforms.uExag.value = exag;

    plumbLine.scale.y = exag / TARGET_EXAG;
    ringMat.opacity = 0.13 * (1 - exitSmooth) * introEase;
    plumbMat.opacity = 0.34 * (1 - exitSmooth) * introEase;
    if (focusMat) focusMat.opacity = 0.85 - 0.51 * exitSmooth;

    userYaw += (targetYaw - userYaw) * 0.065;
    userPitch += (targetPitch - userPitch) * 0.065;

    const aspectFit = Math.max(1, 1.42 / Math.max(effectiveAspect, 0.48));
    const baseRadius = 14200 * aspectFit;
    const radius = baseRadius * (1.07 - 0.07 * introEase) * (1 - 0.06 * exitSmooth);
    const orbitAz = reducedMotion ? 0.10 : 0.08 + Math.sin(sec * 0.30) * 0.18 + exitSmooth * 0.14 + userYaw;
    const elev = THREE.MathUtils.clamp(0.47 + (reducedMotion ? 0 : Math.sin(sec * 0.42) * 0.032) + userPitch, 0.24, 1.15);

    curVelAz = THREE.MathUtils.clamp((orbitAz - prevAz) / dt, -0.45, 0.45);
    prevAz = orbitAz;

    cam.position.set(
      target.x + Math.sin(orbitAz) * Math.cos(elev) * radius,
      target.y + Math.sin(elev) * radius,
      target.z + Math.cos(orbitAz) * Math.cos(elev) * radius
    );
    cam.lookAt(target);

    renderer.render(scene, cam);
  };
  rafId = requestAnimationFrame(renderFrame);

  const freeze = () => {
    if (frozen || disposed) return;
    // Rend une dernière image sans l'anneau d'échafaudage et à l'exagération cible exacte pour éviter tout ré-upload VBO
    uniforms.uExag.value = TARGET_EXAG;
    plumbLine.scale.y = 1;
    ringMat.opacity = 0;
    plumbMat.opacity = 0;
    renderer.render(scene, cam);
    frozen = true;
    cancelAnimationFrame(rafId);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const c of motionCtrls) { try { c.stop(); } catch {} }
    cancelAnimationFrame(rafId);
    obs.disconnect();
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('resize', updateViewport);
    geo.dispose();
    mat.dispose();
    dataTex.dispose();
    rampTex.dispose();
    for (const d of extraDisposables) d.dispose();
    renderer.dispose();
    canvas.width = canvas.height = 1;
    canvas.remove();
  };

  const obs = new MutationObserver(() => {
    if (!document.body.contains(loadEl)) dispose();
  });
  obs.observe(document.body, { childList: true });

  return {
    setProgress(v) {
      targetProg = Math.max(targetProg, THREE.MathUtils.clamp(v, 0, 1));
    },
    accelerateExit() {
      if (!exitStart) {
        exitStart = performance.now();
        if (!reducedMotion) {
          const hudBox = loadEl.querySelector('#load-box, .load-hud');
          const sub = loadEl.querySelector('.lsh-sub');
          const title = loadEl.querySelector('.lsh-title');
          const kicker = loadEl.querySelector('.lsh-kicker');
          const easeIn = 'cubic-bezier(0.4, 0, 1, 1)';
          let prevStart = 0, prevEnd = 0;
          if (hudBox) {
            runWaapi(hudBox, [{ opacity: 1, transform: 'translateY(0) scale(1)' }, { opacity: 0, transform: 'translateY(18px) scale(0.97)' }], { duration: 240, delay: 0, easing: easeIn, fill: 'forwards' });
            prevStart = 0; prevEnd = 240;
          }
          if (sub) {
            runWaapi(sub, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 180, delay: prevStart, easing: 'ease', fill: 'forwards' });
            prevEnd = prevStart + 180;
          }
          if (title) {
            const d = Math.max(0, prevEnd - 120);
            runWaapi(title, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 220, delay: d, easing: easeIn, fill: 'forwards' });
            prevEnd = d + 220;
          }
          if (kicker) {
            const d = Math.max(0, prevEnd - 140);
            runWaapi(kicker, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-10px)' }], { duration: 180, delay: d, easing: 'ease', fill: 'forwards' });
          }
        }
      }
      loadEl.classList.add('exiting');
      targetProg = 1;
    },
    freeze,
    getCameraState() {
      return {
        pos: cam.position.clone(),
        target: target.clone(),
        fov: cam.fov,
        exag: uniforms.uExag.value,
        offsetX,
        offsetY,
        velAz: curVelAz,
      };
    },
    dispose,
  };
}
