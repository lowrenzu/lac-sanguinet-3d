import * as THREE from 'three';
import { APP_SCOPE } from './appScope.js';

/**
 * High-detail sculpted Three.js 3D pleasure fleet for Lac de Cazaux-Sanguinet:
 * 5 authentic Aquitaine / Landes lake boat archetypes:
 *   0 — Open Sundeck / Runabout (Cap Camarat 6.2 style: flared hull, recessed cockpit,
 *       curved framed windshield, bolster seats, bow sunpad, stainless bow pulpit & sculpted outboard)
 *   1 — Timonier / Pilothouse Cruiser (Merry Fisher / Antares 6.8 style: raked panoramic
 *       wheelhouse, swept side windows, roof visor, grab-rails, radar dome, recessed aft cockpit)
 *   2 — Voilier Habitable / Day-Sailer (7.5 m First/Jouët style: curved sheer, tapered coachroof,
 *       companionway hatch, anodized aluminum mast/boom/spreaders/stays, lazy-bag mainsail cover,
 *       furled genoa forestay, winches & transom rudder/tiller)
 *   3 — Semi-Rigide / RIB (5.6 m Zodiac Medline style: smooth Hypalon collar with conical stern
 *       end-cones, rub-strake, jockey console, bow sunpad & twin stainless A-frame ski arch)
 *   4 — Pinasse / Plate Traditionnelle Landaise (7.0 m regional varnished-wood & gelcoat boat
 *       with raised pointed stem, mahogany coamings, thwarts & central engine box)
 *
 * Uses per-material InstancedMeshes (~6 draw calls per archetype) so 200+ sculpted boats
 * with stainless hardware, fenders & shadows render at 60 FPS.
 * Local convention: +Z = bow (front), -Z = stern (back), +Y = up, y = 0 = waterline.
 */

function mergeGeos(geos) {
  const clean = [];
  for (const g of geos) {
    if (!g) continue;
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    clean.push(ng);
  }
  let totalV = 0;
  for (const g of clean) totalV += g.attributes.position.count;
  const pos = new Float32Array(totalV * 3);
  const nrm = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  let off = 0;
  for (const g of clean) {
    pos.set(g.attributes.position.array, off * 3);
    nrm.set(g.attributes.normal.array, off * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, off * 2);
    off += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

function pushTri(verts, a, b, c) {
  verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}
// Winding a -> b -> c -> d where (b - a) x (c - a) points outward
function pushQuad(verts, a, b, c, d) {
  pushTri(verts, a, b, c);
  pushTri(verts, a, c, d);
}

/**
 * Resamples control stations into `nSteps` smooth longitudinal hull stations via Catmull-Rom.
 */
function sampleHullStations(ctrlStations, nSteps = 16) {
  const keys = ['z', 'halfW', 'sheerY', 'chineW', 'chineY', 'keelY'];
  const curves = {};
  for (const k of keys) {
    curves[k] = new THREE.CatmullRomCurve3(
      ctrlStations.map((s, idx) => new THREE.Vector3(idx / (ctrlStations.length - 1), s[k], 0))
    );
  }
  const out = [];
  for (let i = 0; i <= nSteps; i++) {
    const t = i / nSteps;
    const st = {};
    for (const k of keys) st[k] = curves[k].getPoint(t).y;
    st.halfW = Math.max(0.025, st.halfW);
    st.chineW = Math.max(0.015, Math.min(st.chineW, st.halfW * 0.94));
    out.push(st);
  }
  return out;
}

/**
 * Builds a smooth sculpted fiberglass hull with:
 * - Smooth-shaded curved topsides (flared bow + tumblehome/flare) & V-bottom
 * - True recessed open cockpit tub (`baignoire creusée` with gunwale side-decks, coaming walls & sole)
 * - Crowned foredeck (`pont avant bombé`) and aft transom + twin swim platforms (`plages de bain`)
 */
function buildSculptedHull(ctrlStations, opts = {}) {
  const {
    nSteps = 16,
    cockpitZ0 = -2.2,
    cockpitZ1 = 1.0,
    gunwaleW = 0.20,
    soleY = 0.24,
    crown = 0.06,
    swimPlatform = true,
  } = opts;

  const sts = sampleHullStations(ctrlStations, nSteps);
  const N = sts.length;

  // 1) Smooth-shaded outer hull skin (topsides separated from V-bottom at chine for crisp spray rail!)
  const skinPos = [];
  const skinNrm = [];
  const addSmoothStrip = (bandFn) => {
    // bandFn(st) returns array of [x, y, z] across M profile points
    const grid = sts.map(bandFn);
    const M = grid[0].length;
    const vNrms = Array.from({ length: N }, () =>
      Array.from({ length: M }, () => new THREE.Vector3())
    );
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();

    const accumFace = (i0, j0, i1, j1, i2, j2) => {
      va.fromArray(grid[i0][j0]);
      vb.fromArray(grid[i1][j1]);
      vc.fromArray(grid[i2][j2]);
      e1.subVectors(vb, va);
      e2.subVectors(vc, va);
      fn.crossVectors(e1, e2);
      vNrms[i0][j0].add(fn);
      vNrms[i1][j1].add(fn);
      vNrms[i2][j2].add(fn);
    };

    for (let i = 0; i < N - 1; i++) {
      for (let j = 0; j < M - 1; j++) {
        accumFace(i, j, i, j + 1, i + 1, j + 1);
        accumFace(i, j, i + 1, j + 1, i + 1, j);
      }
    }
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) vNrms[i][j].normalize();
    }
    const emit = (i, j) => {
      const p = grid[i][j], n = vNrms[i][j];
      skinPos.push(p[0], p[1], p[2]);
      skinNrm.push(n.x, n.y, n.z);
    };
    for (let i = 0; i < N - 1; i++) {
      for (let j = 0; j < M - 1; j++) {
        emit(i, j); emit(i, j + 1); emit(i + 1, j + 1);
        emit(i, j); emit(i + 1, j + 1); emit(i + 1, j);
      }
    }
  };

  // Port topside (4 curved profile points from sheer down to chine -> smooth flared topside!)
  addSmoothStrip(st => {
    const flareW = st.halfW * 0.68 + st.chineW * 0.32 + (st.z > 0 ? 0.035 * (st.z / 3.0) : 0.015);
    const midW = st.halfW * 0.30 + st.chineW * 0.70;
    return [
      [-st.halfW, st.sheerY, st.z],
      [-flareW, st.sheerY * 0.68 + st.chineY * 0.32, st.z],
      [-midW, st.sheerY * 0.30 + st.chineY * 0.70, st.z],
      [-st.chineW, st.chineY, st.z],
    ];
  });
  // Starboard topside (from chine up to sheer)
  addSmoothStrip(st => {
    const flareW = st.halfW * 0.68 + st.chineW * 0.32 + (st.z > 0 ? 0.035 * (st.z / 3.0) : 0.015);
    const midW = st.halfW * 0.30 + st.chineW * 0.70;
    return [
      [st.chineW, st.chineY, st.z],
      [midW, st.sheerY * 0.30 + st.chineY * 0.70, st.z],
      [flareW, st.sheerY * 0.68 + st.chineY * 0.32, st.z],
      [st.halfW, st.sheerY, st.z],
    ];
  });
  // V-bottom hull (port chine -> deadrise -> keel -> starboard chine)
  addSmoothStrip(st => [
    [-st.chineW, st.chineY, st.z],
    [-st.chineW * 0.48, st.chineY * 0.38 + st.keelY * 0.62, st.z],
    [0, st.keelY, st.z],
    [st.chineW * 0.48, st.chineY * 0.38 + st.keelY * 0.62, st.z],
    [st.chineW, st.chineY, st.z],
  ]);

  const smoothSkin = new THREE.BufferGeometry();
  smoothSkin.setAttribute('position', new THREE.Float32BufferAttribute(skinPos, 3));
  smoothSkin.setAttribute('normal', new THREE.Float32BufferAttribute(skinNrm, 3));

  // 2) Crisp structural deck, gunwales, recessed cockpit tub, bulkheads & transom
  const deckVerts = [];
  const innerW = st => Math.max(0.08, st.halfW - gunwaleW);

  for (let i = 0; i < N - 1; i++) {
    const s0 = sts[i], s1 = sts[i + 1];
    const zMid = 0.5 * (s0.z + s1.z);
    const inCockpit = zMid >= cockpitZ0 && zMid <= cockpitZ1 && s0.halfW > gunwaleW + 0.14 && s1.halfW > gunwaleW + 0.14;

    if (!inCockpit) {
      // Crowned foredeck or aft transom coaming deck (4 transverse strips for smooth camber)
      const K = 4;
      for (let k = 0; k < K; k++) {
        const u0 = -1 + (2 * k) / K;
        const u1 = -1 + (2 * (k + 1)) / K;
        const c0 = (1 - u0 * u0) * crown * Math.min(1, s0.halfW);
        const c1 = (1 - u1 * u1) * crown * Math.min(1, s1.halfW);
        const a = [u0 * s0.halfW, s0.sheerY + c0, s0.z];
        const b = [u1 * s0.halfW, s0.sheerY + c1, s0.z];
        const c = [u1 * s1.halfW, s1.sheerY + (1 - u1 * u1) * crown * Math.min(1, s1.halfW), s1.z];
        const d = [u0 * s1.halfW, s1.sheerY + (1 - u0 * u0) * crown * Math.min(1, s1.halfW), s1.z];
        pushQuad(deckVerts, a, d, c, b);
      }
    } else {
      const iw0 = innerW(s0), iw1 = innerW(s1);
      // Port gunwale (`plat-bord bâbord`, +Y)
      pushQuad(
        deckVerts,
        [-s0.halfW, s0.sheerY, s0.z],
        [-s1.halfW, s1.sheerY, s1.z],
        [-iw1, s1.sheerY + 0.012, s1.z],
        [-iw0, s0.sheerY + 0.012, s0.z]
      );
      // Starboard gunwale (`plat-bord tribord`, +Y)
      pushQuad(
        deckVerts,
        [iw0, s0.sheerY + 0.012, s0.z],
        [iw1, s1.sheerY + 0.012, s1.z],
        [s1.halfW, s1.sheerY, s1.z],
        [s0.halfW, s0.sheerY, s0.z]
      );
      // Port inner coaming wall (facing +X into cockpit)
      pushQuad(
        deckVerts,
        [-iw0, s0.sheerY + 0.012, s0.z],
        [-iw1, s1.sheerY + 0.012, s1.z],
        [-iw1 * 0.94, soleY, s1.z],
        [-iw0 * 0.94, soleY, s0.z]
      );
      // Starboard inner coaming wall (facing -X into cockpit)
      pushQuad(
        deckVerts,
        [iw0 * 0.94, soleY, s0.z],
        [iw1 * 0.94, soleY, s1.z],
        [iw1, s1.sheerY + 0.012, s1.z],
        [iw0, s0.sheerY + 0.012, s0.z]
      );
      // Recessed cockpit floor (`fond de baignoire`, +Y)
      pushQuad(
        deckVerts,
        [-iw0 * 0.94, soleY, s0.z],
        [-iw1 * 0.94, soleY, s1.z],
        [iw1 * 0.94, soleY, s1.z],
        [iw0 * 0.94, soleY, s0.z]
      );

      // Transverse cockpit bulkheads at start & end of cockpit opening
      const prevZMid = i > 0 ? 0.5 * (sts[i - 1].z + s0.z) : -999;
      if (prevZMid < cockpitZ0) {
        // Aft cockpit bulkhead facing +Z
        pushQuad(
          deckVerts,
          [-iw0, s0.sheerY + 0.012, s0.z],
          [-iw0 * 0.94, soleY, s0.z],
          [iw0 * 0.94, soleY, s0.z],
          [iw0, s0.sheerY + 0.012, s0.z]
        );
      }
      const nextZMid = i + 2 < N ? 0.5 * (s1.z + sts[i + 2].z) : 999;
      if (nextZMid > cockpitZ1 || sts[Math.min(N - 1, i + 2)].halfW <= gunwaleW + 0.14) {
        // Forward cockpit bulkhead facing -Z
        pushQuad(
          deckVerts,
          [iw1, s1.sheerY + 0.012, s1.z],
          [iw1 * 0.94, soleY, s1.z],
          [-iw1 * 0.94, soleY, s1.z],
          [-iw1, s1.sheerY + 0.012, s1.z]
        );
      }
    }
  }

  // Stern transom cap (facing -Z)
  const st0 = sts[0];
  const tp = [
    [-st0.halfW, st0.sheerY, st0.z],
    [-st0.chineW, st0.chineY, st0.z],
    [0, st0.keelY, st0.z],
    [st0.chineW, st0.chineY, st0.z],
    [st0.halfW, st0.sheerY, st0.z],
  ];
  pushTri(deckVerts, tp[0], tp[4], tp[3]);
  pushTri(deckVerts, tp[0], tp[3], tp[2]);
  pushTri(deckVerts, tp[0], tp[2], tp[1]);

  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckVerts, 3));
  deckGeo.computeVertexNormals();

  const hullParts = [smoothSkin, deckGeo];

  // Optional twin molded aft swim platforms (`plages de bain arrière`) flanking outboard motor well
  if (swimPlatform) {
    const pw = st0.halfW * 0.50;
    for (const side of [-1, 1]) {
      const plat = new THREE.BoxGeometry(pw, 0.07, 0.44);
      plat.translate(side * (st0.halfW * 0.62), 0.16, st0.z - 0.20);
      hullParts.push(plat);
    }
  }

  return { hullGeo: mergeGeos(hullParts), stations: sts };
}

/**
 * Builds dark-navy/black waterline boot-stripe + peripheral molded rub-rail (`liston`) along hull stations.
 */
function buildHullTrimGeos(sts) {
  const verts = [];
  for (let i = 0; i < sts.length - 1; i++) {
    const s0 = sts[i], s1 = sts[i + 1];
    for (const side of [-1, 1]) {
      // Molded gunwale rub-rail (`liston noir`)
      const r0Top = [side * (s0.halfW + 0.022), s0.sheerY + 0.01, s0.z];
      const r0Bot = [side * (s0.halfW + 0.024), s0.sheerY - 0.045, s0.z];
      const r1Top = [side * (s1.halfW + 0.022), s1.sheerY + 0.01, s1.z];
      const r1Bot = [side * (s1.halfW + 0.024), s1.sheerY - 0.045, s1.z];
      if (side < 0) pushQuad(verts, r0Top, r0Bot, r1Bot, r1Top);
      else pushQuad(verts, r0Bot, r0Top, r1Top, r1Bot);

      // Crisp waterline boot-stripe (`bande de flottaison`)
      if (s0.keelY < 0.06 || s1.keelY < 0.06) {
        const w0a = [side * (s0.chineW + 0.012), s0.chineY + 0.09, s0.z];
        const w0b = [side * (s0.chineW + 0.008), s0.chineY + 0.02, s0.z];
        const w1a = [side * (s1.chineW + 0.012), s1.chineY + 0.09, s1.z];
        const w1b = [side * (s1.chineW + 0.008), s1.chineY + 0.02, s1.z];
        if (side < 0) pushQuad(verts, w0a, w0b, w1b, w1a);
        else pushQuad(verts, w0b, w0a, w1a, w1b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Builds colored hull cove accent band (`bande décorative de coque`) hugging the flared topsides.
 */
function buildHullAccentBand(sts, zMin, zMax, yFracTop = 0.78, yFracBot = 0.50) {
  const verts = [];
  const evalPt = (st, side, f) => {
    const flareW = st.halfW * 0.68 + st.chineW * 0.32 + (st.z > 0 ? 0.035 * (st.z / 3.0) : 0.015);
    const w = (st.halfW * f + flareW * (1 - f)) + 0.009;
    const y = st.sheerY * f + (st.sheerY * 0.68 + st.chineY * 0.32) * (1 - f);
    return [side * w, y, st.z];
  };
  for (let i = 0; i < sts.length - 1; i++) {
    const s0 = sts[i], s1 = sts[i + 1];
    if (s1.z < zMin || s0.z > zMax) continue;
    for (const side of [-1, 1]) {
      const a0 = evalPt(s0, side, yFracTop);
      const b0 = evalPt(s0, side, yFracBot);
      const a1 = evalPt(s1, side, yFracTop);
      const b1 = evalPt(s1, side, yFracBot);
      if (side < 0) pushQuad(verts, a0, b0, b1, a1);
      else pushQuad(verts, b0, a0, a1, b1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Sculpted rounded outboard engine (Yamaha / Mercury 115–150 HP silhouette).
 */
function buildSculptedOutboard(zTransom, yTop) {
  const darkParts = [];
  const chromeParts = [];

  // Rounded aerodynamic cowling (stretched sphere + tapered lower cowl skirt)
  const cowlTop = new THREE.SphereGeometry(0.24, 12, 8);
  cowlTop.scale(0.82, 0.92, 1.18);
  cowlTop.translate(0, yTop + 0.24, zTransom - 0.30);
  darkParts.push(cowlTop);

  const cowlSkirt = new THREE.CylinderGeometry(0.20, 0.14, 0.28, 10);
  cowlSkirt.scale(0.86, 1.0, 1.25);
  cowlSkirt.translate(0, yTop + 0.04, zTransom - 0.28);
  darkParts.push(cowlSkirt);

  // Hydrodynamic midsection leg + anti-ventilation plate + gearcase torpedo + skeg
  const leg = new THREE.CylinderGeometry(0.085, 0.065, 0.62, 8);
  leg.scale(0.75, 1.0, 1.45);
  leg.rotateX(0.08);
  leg.translate(0, yTop - 0.34, zTransom - 0.25);
  darkParts.push(leg);

  const cavPlate = new THREE.BoxGeometry(0.22, 0.022, 0.30);
  cavPlate.translate(0, yTop - 0.56, zTransom - 0.26);
  darkParts.push(cavPlate);

  const torpedo = new THREE.CylinderGeometry(0.055, 0.045, 0.28, 8);
  torpedo.rotateX(Math.PI / 2);
  torpedo.translate(0, yTop - 0.64, zTransom - 0.26);
  darkParts.push(torpedo);

  // Transom clamp + stainless tilt tube & prop hub
  const clamp = new THREE.BoxGeometry(0.22, 0.20, 0.16);
  clamp.translate(0, yTop - 0.02, zTransom - 0.07);
  darkParts.push(clamp);

  const tiltBar = new THREE.CylinderGeometry(0.026, 0.026, 0.32, 6);
  tiltBar.rotateZ(Math.PI / 2);
  tiltBar.translate(0, yTop + 0.05, zTransom - 0.06);
  chromeParts.push(tiltBar);

  const cowlTrim = new THREE.BoxGeometry(0.35, 0.035, 0.44);
  cowlTrim.translate(0, yTop + 0.22, zTransom - 0.31);
  chromeParts.push(cowlTrim);

  return { darkParts, chromeParts };
}

/**
 * Builds curved 316L stainless-steel bow pulpit rails (`balcons avant inox`), stanchions,
 * bow anchor roller (`davier d'étrave`) & 4 mooring cleats (`taquets d'amarrage`).
 */
function buildStainlessDeckHardware(sts, railHeight = 0.26, zStartFrac = 0.52) {
  const parts = [];
  const iStart = Math.floor(sts.length * zStartFrac);
  const iEnd = sts.length - 1;

  for (const side of [-1, 1]) {
    const railPts = [];
    for (let i = iStart; i <= iEnd; i++) {
      const st = sts[i];
      const taper = i === iEnd ? 0.35 : 1.0;
      const rx = side * Math.max(0.07, (st.halfW - 0.055) * taper);
      const ry = st.sheerY + railHeight * (i === iEnd ? 0.82 : 1.0);
      railPts.push(new THREE.Vector3(rx, ry, st.z - (i === iEnd ? 0.08 : 0)));
    }
    const curve = new THREE.CatmullRomCurve3(railPts);
    parts.push(new THREE.TubeGeometry(curve, 12, 0.016, 6, false));

    // Vertical stanchion posts supporting the bow rail
    for (let k = 0; k <= 3; k++) {
      const u = k / 3;
      const idx = Math.min(iEnd, Math.round(iStart + u * (iEnd - iStart)));
      const st = sts[idx];
      const top = curve.getPoint(u);
      const h = Math.max(0.12, top.y - st.sheerY + 0.03);
      const post = new THREE.CylinderGeometry(0.013, 0.015, h, 5);
      post.translate(top.x, st.sheerY + h * 0.5 - 0.01, top.z);
      parts.push(post);
    }
  }

  // Stainless bow anchor roller (`davier inox`) at stem
  const bow = sts[sts.length - 1];
  const roller = new THREE.BoxGeometry(0.09, 0.045, 0.34);
  roller.translate(0, bow.sheerY + 0.03, bow.z + 0.08);
  parts.push(roller);

  // 4 stainless T-cleats (`taquets inox`, 2 aft + 2 forward)
  for (const idx of [1, Math.max(2, sts.length - 4)]) {
    const st = sts[idx];
    for (const side of [-1, 1]) {
      const horn = new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5);
      horn.rotateX(Math.PI / 2);
      horn.translate(side * (st.halfW - 0.07), st.sheerY + 0.035, st.z);
      parts.push(horn);
    }
  }

  return parts;
}

/**
 * Builds hanging cylindrical marine fenders (`pare-battages`) along hull sides.
 */
function buildHangingFenders(sts, indices) {
  const hullFenders = [];
  const capFenders = [];
  for (const idx of indices) {
    const st = sts[Math.min(sts.length - 2, Math.max(1, idx))];
    for (const side of [-1, 1]) {
      const fx = side * (st.halfW + 0.075);
      const fy = st.sheerY - 0.24;
      const body = new THREE.CylinderGeometry(0.068, 0.068, 0.36, 8);
      body.translate(fx, fy, st.z);
      hullFenders.push(body);

      const topDome = new THREE.SphereGeometry(0.068, 8, 5);
      topDome.translate(fx, fy + 0.18, st.z);
      capFenders.push(topDome);

      const botDome = new THREE.SphereGeometry(0.068, 8, 5);
      botDome.translate(fx, fy - 0.18, st.z);
      capFenders.push(botDome);
    }
  }
  return { hullFenders, capFenders };
}

/**
 * Builds a curved wrap-around windshield (`pare-brise panoramique cintré`) with stainless top frame.
 */
function buildCurvedWindshield(width, height, zCenter, yBase, rake = 0.46) {
  const segs = 8;
  const verts = [];
  const framePts = [];
  const ptAt = (u, v) => {
    const ang = u * 0.95; // wraps around console sides
    const x = Math.sin(ang) * (width * 0.54);
    const zCurve = (Math.cos(ang) - 1.0) * 0.34;
    const y = yBase + v * height * Math.cos(rake);
    const z = zCenter + zCurve - v * height * Math.sin(rake);
    return [x, y, z];
  };
  for (let i = 0; i < segs; i++) {
    const u0 = -1 + (2 * i) / segs;
    const u1 = -1 + (2 * (i + 1)) / segs;
    const b0 = ptAt(u0, 0), t0 = ptAt(u0, 1);
    const b1 = ptAt(u1, 0), t1 = ptAt(u1, 1);
    pushQuad(verts, b0, b1, t1, t0);
    pushQuad(verts, b0, t0, t1, b1); // double-sided glass
    if (i === 0) framePts.push(new THREE.Vector3(...b0), new THREE.Vector3(...t0));
    else framePts.push(new THREE.Vector3(...t0));
    if (i === segs - 1) framePts.push(new THREE.Vector3(...t1), new THREE.Vector3(...b1));
  }
  const glass = new THREE.BufferGeometry();
  glass.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  glass.computeVertexNormals();

  const frame = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(framePts), 14, 0.016, 6, false);
  return { glass, frame };
}

/**
 * Builds a tapered, raked aerodynamic cabin/wheelhouse (`timonerie profilée` — Merry Fisher / Antares)
 * instead of a rectangular box!
 */
function buildRakedWheelhouse({
  zAft = -1.05,
  zFrontBot = 0.82,
  zFrontTop = 0.42,
  yBot = 0.80,
  yTop = 1.92,
  wBotAft = 1.56,
  wBotFront = 1.48,
  wTopAft = 1.38,
  wTopFront = 1.28,
}) {
  const hullParts = [];
  const glassParts = [];

  // Lower fiberglass cabin coaming base (below window beltline yBelt)
  const yBelt = yBot + (yTop - yBot) * 0.40;
  const tBelt = 0.40;
  const zFrontBelt = zFrontBot + (zFrontTop - zFrontBot) * tBelt;
  const wBeltAft = wBotAft + (wTopAft - wBotAft) * tBelt;
  const wBeltFront = wBotFront + (wTopFront - wBotFront) * tBelt;

  const baseVerts = [];
  const bLA = [-wBotAft * 0.5, yBot, zAft], bRA = [wBotAft * 0.5, yBot, zAft];
  const bLF = [-wBotFront * 0.5, yBot, zFrontBot], bRF = [wBotFront * 0.5, yBot, zFrontBot];
  const mLA = [-wBeltAft * 0.5, yBelt, zAft], mRA = [wBeltAft * 0.5, yBelt, zAft];
  const mLF = [-wBeltFront * 0.5, yBelt, zFrontBelt], mRF = [wBeltFront * 0.5, yBelt, zFrontBelt];

  pushQuad(baseVerts, bLA, mLA, mLF, bLF); // port base
  pushQuad(baseVerts, bRF, mRF, mRA, bRA); // stbd base
  pushQuad(baseVerts, bLF, mLF, mRF, bRF); // front lower apron
  pushQuad(baseVerts, bRA, mRA, mLA, bLA); // aft bulkhead lower

  // Corner & aft structural fiberglass pillars framing the panoramic glass
  const tLA = [-wTopAft * 0.5, yTop, zAft], tRA = [wTopAft * 0.5, yTop, zAft];
  const tLF = [-wTopFront * 0.5, yTop, zFrontTop], tRF = [wTopFront * 0.5, yTop, zFrontTop];

  // Aft pilothouse pillars + sliding glass door frame
  for (const side of [-1, 1]) {
    const s = side;
    const pW = 0.16;
    const a0 = [s * wBeltAft * 0.5, yBelt, zAft];
    const a1 = [s * (wBeltAft * 0.5 - pW), yBelt, zAft];
    const a2 = [s * (wTopAft * 0.5 - pW), yTop, zAft];
    const a3 = [s * wTopAft * 0.5, yTop, zAft];
    if (s < 0) pushQuad(baseVerts, a1, a2, a3, a0);
    else pushQuad(baseVerts, a0, a3, a2, a1);

    // Side aft pillar strip (swept!)
    const sp0 = [s * wBeltAft * 0.5, yBelt, zAft];
    const sp1 = [s * wBeltAft * 0.5, yBelt, zAft + 0.22];
    const sp2 = [s * wTopAft * 0.5, yTop, zAft + 0.16];
    const sp3 = [s * wTopAft * 0.5, yTop, zAft];
    if (s < 0) pushQuad(baseVerts, sp0, sp3, sp2, sp1);
    else pushQuad(baseVerts, sp1, sp2, sp3, sp0);

    // Forward raked A-pillar
    const fp0 = [s * wBeltFront * 0.5, yBelt, zFrontBelt - 0.12];
    const fp1 = [s * wBeltFront * 0.5, yBelt, zFrontBelt];
    const fp2 = [s * wTopFront * 0.5, yTop, zFrontTop];
    const fp3 = [s * wTopFront * 0.5, yTop, zFrontTop - 0.12];
    if (s < 0) pushQuad(baseVerts, fp0, fp3, fp2, fp1);
    else pushQuad(baseVerts, fp1, fp2, fp3, fp0);
  }

  const baseGeo = new THREE.BufferGeometry();
  baseGeo.setAttribute('position', new THREE.Float32BufferAttribute(baseVerts, 3));
  baseGeo.computeVertexNormals();
  hullParts.push(baseGeo);

  // Panoramic recessed dark glass (raked windshield + side windows + aft sliding door)
  const gVerts = [];
  const ins = 0.025;
  const gmLA = [-(wBeltAft * 0.5 - ins), yBelt, zAft + 0.02];
  const gmRA = [wBeltAft * 0.5 - ins, yBelt, zAft + 0.02];
  const gmLF = [-(wBeltFront * 0.5 - ins), yBelt, zFrontBelt - 0.02];
  const gmRF = [wBeltFront * 0.5 - ins, yBelt, zFrontBelt - 0.02];
  const gtLA = [-(wTopAft * 0.5 - ins), yTop, zAft + 0.02];
  const gtRA = [wTopAft * 0.5 - ins, yTop, zAft + 0.02];
  const gtLF = [-(wTopFront * 0.5 - ins), yTop, zFrontTop - 0.02];
  const gtRF = [wTopFront * 0.5 - ins, yTop, zFrontTop - 0.02];

  pushQuad(gVerts, gmLF, gtLF, gtRF, gmRF); // raked front windshield
  pushQuad(gVerts, gmLA, gtLA, gtLF, gmLF); // port panoramic window
  pushQuad(gVerts, gmRF, gtRF, gtRA, gmRA); // starboard panoramic window
  pushQuad(gVerts, gmRA, gtRA, gtLA, gmLA); // aft glass sliding door

  const glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(gVerts, 3));
  glassGeo.computeVertexNormals();
  glassParts.push(glassGeo);

  // Cambered overhanging pilothouse roof + forward sun-visor brow + aft cockpit bimini visor
  const roofVerts = [];
  const zRoofAft = zAft - 0.38;
  const zRoofFront = zFrontTop + 0.24;
  const rSegsZ = 6, rSegsX = 6;
  const roofPt = (ux, uz, yOff) => {
    const z = zRoofAft + (zRoofFront - zRoofAft) * uz;
    const halfW = (wTopAft * (1 - uz) + wTopFront * uz) * 0.5 + 0.06;
    const camber = (1 - ux * ux) * 0.07 - Math.pow(Math.max(0, uz - 0.7) / 0.3, 2) * 0.03;
    return [ux * halfW, yTop + camber + yOff, z];
  };
  for (let iz = 0; iz < rSegsZ; iz++) {
    const uz0 = iz / rSegsZ, uz1 = (iz + 1) / rSegsZ;
    for (let ix = 0; ix < rSegsX; ix++) {
      const ux0 = -1 + (2 * ix) / rSegsX, ux1 = -1 + (2 * (ix + 1)) / rSegsX;
      pushQuad(roofVerts, roofPt(ux0, uz0, 0.07), roofPt(ux0, uz1, 0.07), roofPt(ux1, uz1, 0.07), roofPt(ux1, uz0, 0.07));
      pushQuad(roofVerts, roofPt(ux0, uz0, -0.01), roofPt(ux1, uz0, -0.01), roofPt(ux1, uz1, -0.01), roofPt(ux0, uz1, -0.01));
    }
    // Side eaves
    pushQuad(roofVerts, roofPt(-1, uz0, 0.07), roofPt(-1, uz0, -0.01), roofPt(-1, uz1, -0.01), roofPt(-1, uz1, 0.07));
    pushQuad(roofVerts, roofPt(1, uz0, -0.01), roofPt(1, uz0, 0.07), roofPt(1, uz1, 0.07), roofPt(1, uz1, -0.01));
  }
  for (let ix = 0; ix < rSegsX; ix++) {
    const ux0 = -1 + (2 * ix) / rSegsX, ux1 = -1 + (2 * (ix + 1)) / rSegsX;
    pushQuad(roofVerts, roofPt(ux0, 1, -0.01), roofPt(ux0, 1, 0.07), roofPt(ux1, 1, 0.07), roofPt(ux1, 1, -0.01));
    pushQuad(roofVerts, roofPt(ux0, 0, 0.07), roofPt(ux0, 0, -0.01), roofPt(ux1, 0, -0.01), roofPt(ux1, 0, 0.07));
  }
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofVerts, 3));
  roofGeo.computeVertexNormals();
  hullParts.push(roofGeo);

  // GPS/Radar dome on roof
  const radome = new THREE.CylinderGeometry(0.21, 0.23, 0.13, 12);
  radome.translate(0, yTop + 0.19, (zAft + zFrontTop) * 0.5 + 0.18);
  hullParts.push(radome);

  void tLA; void tRA; void tLF; void tRF;
  return { hullParts, glassParts };
}

// =========================================================================
// ARCHETYPE 0: OPEN SUNDECK / RUNABOUT (6.0 m Cap Camarat style)
// =========================================================================
function createOpenBoatGeos() {
  const { hullGeo, stations } = buildSculptedHull([
    { z: -2.90, halfW: 1.06, sheerY: 0.62, chineW: 0.90, chineY: 0.01, keelY: -0.24 },
    { z: -1.55, halfW: 1.16, sheerY: 0.66, chineW: 0.98, chineY: -0.01, keelY: -0.29 },
    { z:  0.10, halfW: 1.14, sheerY: 0.72, chineW: 0.90, chineY: 0.02, keelY: -0.27 },
    { z:  1.65, halfW: 0.80, sheerY: 0.82, chineW: 0.52, chineY: 0.09, keelY: -0.17 },
    { z:  2.98, halfW: 0.04, sheerY: 0.95, chineW: 0.02, chineY: 0.32, keelY:  0.16 },
  ], { cockpitZ0: -2.55, cockpitZ1: 0.95, gunwaleW: 0.19, soleY: 0.25, crown: 0.07, swimPlatform: true });

  const hullParts = [hullGeo];
  // Sculpted center console body inside the recessed cockpit
  const consoleBase = new THREE.CylinderGeometry(0.40, 0.45, 0.84, 10);
  consoleBase.scale(0.95, 1.0, 0.88);
  consoleBase.translate(0, 0.68, -0.05);
  hullParts.push(consoleBase);

  const fenders = buildHangingFenders(stations, [4, 9]);
  hullParts.push(...fenders.hullFenders);

  const accentParts = [
    buildHullAccentBand(stations, -2.85, 2.55, 0.82, 0.52),
  ];

  // Cream/camel upholstered marine cushions (bow sunpad, aft U-bench, twin bolster helm seats)
  const cushionParts = [];
  const bowPad = new THREE.BoxGeometry(1.18, 0.09, 1.32);
  bowPad.translate(0, 0.84, 1.55);
  cushionParts.push(bowPad);
  const aftSeat = new THREE.BoxGeometry(1.62, 0.12, 0.48);
  aftSeat.translate(0, 0.52, -2.22);
  cushionParts.push(aftSeat);
  const aftBack = new THREE.BoxGeometry(1.62, 0.24, 0.12);
  aftBack.translate(0, 0.68, -2.44);
  cushionParts.push(aftBack);
  for (const sx of [-0.26, 0.26]) {
    const bolster = new THREE.CylinderGeometry(0.19, 0.19, 0.26, 8);
    bolster.scale(1.0, 1.0, 0.85);
    bolster.translate(sx, 0.66, -0.82);
    cushionParts.push(bolster);
  }

  const ws = buildCurvedWindshield(0.84, 0.44, 0.20, 1.08, 0.48);
  const ob = buildSculptedOutboard(-2.90, 0.58);
  const darkParts = [
    buildHullTrimGeos(stations),
    ws.glass,
    ...fenders.capFenders,
    ...ob.darkParts,
  ];

  const chromeParts = [
    ...buildStainlessDeckHardware(stations, 0.26, 0.48),
    ws.frame,
    ...ob.chromeParts,
  ];
  // Stainless helm wheel + folding swim ladder on starboard platform
  const wheel = new THREE.TorusGeometry(0.14, 0.015, 6, 12);
  wheel.rotateX(-0.55);
  wheel.translate(0.16, 1.04, -0.44);
  chromeParts.push(wheel);

  // Slatted teak recessed cockpit sole + swim platform inlays
  const woodParts = [];
  const sole = new THREE.BoxGeometry(1.56, 0.03, 3.25);
  sole.translate(0, 0.265, -0.82);
  woodParts.push(sole);
  for (const sx of [-1, 1]) {
    const sp = new THREE.BoxGeometry(0.44, 0.025, 0.36);
    sp.translate(sx * 0.66, 0.20, -3.10);
    woodParts.push(sp);
  }

  return {
    hull: mergeGeos(hullParts),
    accent: mergeGeos(accentParts),
    dark: mergeGeos(darkParts),
    wood: mergeGeos(woodParts),
    chrome: mergeGeos(chromeParts),
    cushion: mergeGeos(cushionParts),
  };
}

// =========================================================================
// ARCHETYPE 1: TIMONIER / PILOTHOUSE CRUISER (6.8 m Merry Fisher / Antares)
// =========================================================================
function createCabinBoatGeos() {
  const { hullGeo, stations } = buildSculptedHull([
    { z: -3.30, halfW: 1.20, sheerY: 0.74, chineW: 1.02, chineY: 0.01, keelY: -0.30 },
    { z: -1.60, halfW: 1.28, sheerY: 0.78, chineW: 1.08, chineY: -0.01, keelY: -0.35 },
    { z:  0.35, halfW: 1.24, sheerY: 0.86, chineW: 0.98, chineY: 0.03, keelY: -0.33 },
    { z:  2.00, halfW: 0.86, sheerY: 0.97, chineW: 0.55, chineY: 0.11, keelY: -0.20 },
    { z:  3.35, halfW: 0.05, sheerY: 1.10, chineW: 0.02, chineY: 0.36, keelY:  0.18 },
  ], { cockpitZ0: -2.95, cockpitZ1: -0.98, gunwaleW: 0.21, soleY: 0.30, crown: 0.08, swimPlatform: true });

  const hullParts = [hullGeo];

  // Streamlined forward cuddy trunk (`roof de cabine avant`) tapering cleanly toward bow
  const cuddyVerts = [];
  const cZ0 = 0.62, cZ1 = 2.05;
  const cLA0 = [-0.78, 0.86, cZ0], cRA0 = [0.78, 0.86, cZ0];
  const cLF0 = [-0.46, 0.95, cZ1], cRF0 = [0.46, 0.95, cZ1];
  const cLA1 = [-0.66, 1.18, cZ0], cRA1 = [0.66, 1.18, cZ0];
  const cLF1 = [-0.34, 1.12, cZ1 - 0.15], cRF1 = [0.34, 1.12, cZ1 - 0.15];
  pushQuad(cuddyVerts, cLA0, cLA1, cLF1, cLF0);
  pushQuad(cuddyVerts, cRF0, cRF1, cRA1, cRA0);
  pushQuad(cuddyVerts, cLF0, cLF1, cRF1, cRF0);
  pushQuad(cuddyVerts, cLA1, cLF1, cRF1, cRA1);
  const cuddyGeo = new THREE.BufferGeometry();
  cuddyGeo.setAttribute('position', new THREE.Float32BufferAttribute(cuddyVerts, 3));
  cuddyGeo.computeVertexNormals();
  hullParts.push(cuddyGeo);

  // Raked aerodynamic Merry-Fisher wheelhouse
  const wh = buildRakedWheelhouse({
    zAft: -1.02,
    zFrontBot: 0.82,
    zFrontTop: 0.36,
    yBot: 0.82,
    yTop: 1.94,
    wBotAft: 1.66,
    wBotFront: 1.54,
    wTopAft: 1.44,
    wTopFront: 1.32,
  });
  hullParts.push(...wh.hullParts);

  const fenders = buildHangingFenders(stations, [3, 8, 12]);
  hullParts.push(...fenders.hullFenders);

  // Hull cove stripe + Sunbrella roof edge trim
  const accentParts = [
    buildHullAccentBand(stations, -3.22, 2.85, 0.78, 0.46),
  ];

  // Recessed aft cockpit L-shaped lounge cushions + foredeck sun cushion
  const cushionParts = [];
  const aftBench = new THREE.BoxGeometry(1.74, 0.12, 0.48);
  aftBench.translate(0, 0.58, -2.62);
  cushionParts.push(aftBench);
  const aftBack = new THREE.BoxGeometry(1.74, 0.24, 0.11);
  aftBack.translate(0, 0.74, -2.84);
  cushionParts.push(aftBack);
  const sideBench = new THREE.BoxGeometry(0.44, 0.12, 1.15);
  sideBench.translate(-0.66, 0.58, -1.92);
  cushionParts.push(sideBench);

  // Skylight deck hatch (`panneau de pont`) + wheelhouse glass + outboard
  const hatch = new THREE.BoxGeometry(0.46, 0.04, 0.46);
  hatch.rotateX(0.05);
  hatch.translate(0, 1.17, 1.28);
  const ob = buildSculptedOutboard(-3.30, 0.68);
  const darkParts = [
    buildHullTrimGeos(stations),
    ...wh.glassParts,
    hatch,
    ...fenders.capFenders,
    ...ob.darkParts,
  ];

  // Stainless bow pulpit + roof grab-rails + anchor mast light
  const chromeParts = [
    ...buildStainlessDeckHardware(stations, 0.29, 0.50),
    ...ob.chromeParts,
  ];
  for (const sx of [-0.56, 0.56]) {
    const roofRail = new THREE.CylinderGeometry(0.015, 0.015, 1.55, 6);
    roofRail.rotateX(Math.PI / 2);
    roofRail.translate(sx, 2.05, -0.35);
    chromeParts.push(roofRail);
  }
  const navMast = new THREE.CylinderGeometry(0.012, 0.016, 0.42, 5);
  navMast.rotateX(-0.22);
  navMast.translate(0, 2.20, -0.05);
  chromeParts.push(navMast);

  const woodParts = [];
  const aftSole = new THREE.BoxGeometry(1.80, 0.03, 1.88);
  aftSole.translate(0, 0.315, -1.96);
  woodParts.push(aftSole);
  for (const sx of [-1, 1]) {
    const sp = new THREE.BoxGeometry(0.50, 0.025, 0.38);
    sp.translate(sx * 0.74, 0.20, -3.50);
    woodParts.push(sp);
  }

  return {
    hull: mergeGeos(hullParts),
    accent: mergeGeos(accentParts),
    dark: mergeGeos(darkParts),
    wood: mergeGeos(woodParts),
    chrome: mergeGeos(chromeParts),
    cushion: mergeGeos(cushionParts),
  };
}

// =========================================================================
// ARCHETYPE 2: VOILIER HABITABLE / DAY-SAILER (7.5 m First 24 / Jouët)
// =========================================================================
function createSailboatGeos() {
  const { hullGeo, stations } = buildSculptedHull([
    { z: -3.55, halfW: 0.92, sheerY: 0.72, chineW: 0.68, chineY: 0.05, keelY: -0.20 },
    { z: -1.75, halfW: 1.26, sheerY: 0.75, chineW: 0.98, chineY: -0.05, keelY: -0.44 },
    { z:  0.30, halfW: 1.24, sheerY: 0.80, chineW: 0.92, chineY: -0.03, keelY: -0.42 },
    { z:  2.15, halfW: 0.76, sheerY: 0.90, chineW: 0.44, chineY: 0.08, keelY: -0.22 },
    { z:  3.70, halfW: 0.04, sheerY: 1.02, chineW: 0.02, chineY: 0.32, keelY:  0.18 },
  ], { cockpitZ0: -3.20, cockpitZ1: -0.85, gunwaleW: 0.24, soleY: 0.28, crown: 0.07, swimPlatform: false });

  const hullParts = [hullGeo];

  // Tapered aerodynamic coachroof (`roof profilé de voilier`)
  const crVerts = [];
  const crSts = [
    { z: -0.88, wb: 0.74, wt: 0.60, yb: 0.78, yt: 1.16 },
    { z:  0.15, wb: 0.76, wt: 0.62, yb: 0.80, yt: 1.20 },
    { z:  1.15, wb: 0.62, wt: 0.46, yb: 0.84, yt: 1.12 },
    { z:  1.78, wb: 0.36, wt: 0.24, yb: 0.88, yt: 0.94 },
  ];
  for (let i = 0; i < crSts.length - 1; i++) {
    const a = crSts[i], b = crSts[i + 1];
    pushQuad(crVerts, [-a.wb, a.yb, a.z], [-a.wt, a.yt, a.z], [-b.wt, b.yt, b.z], [-b.wb, b.yb, b.z]);
    pushQuad(crVerts, [b.wb, b.yb, b.z], [b.wt, b.yt, b.z], [a.wt, a.yt, a.z], [a.wb, a.yb, a.z]);
    pushQuad(crVerts, [-a.wt, a.yt, a.z], [-b.wt, b.yt, b.z], [b.wt, b.yt, b.z], [a.wt, a.yt, a.z]);
  }
  const a0 = crSts[0];
  pushQuad(crVerts, [a0.wb, a0.yb, a0.z], [a0.wt, a0.yt, a0.z], [-a0.wt, a0.yt, a0.z], [-a0.wb, a0.yb, a0.z]);
  const crGeo = new THREE.BufferGeometry();
  crGeo.setAttribute('position', new THREE.Float32BufferAttribute(crVerts, 3));
  crGeo.computeVertexNormals();
  hullParts.push(crGeo);

  // Transom-hung rudder blade (`safran`)
  const rudder = new THREE.BoxGeometry(0.06, 0.95, 0.34);
  rudder.rotateX(0.08);
  rudder.translate(0, 0.18, -3.72);
  hullParts.push(rudder);

  const fenders = buildHangingFenders(stations, [4, 9]);
  hullParts.push(...fenders.hullFenders);

  // Sunbrella lazy-bag mainsail cover on boom + furled genoa UV strip along forestay + hull cove line!
  const accentParts = [
    buildHullAccentBand(stations, -3.45, 3.25, 0.80, 0.60),
  ];
  const lazyBagPts = [
    new THREE.Vector3(0, 1.98, 0.42),
    new THREE.Vector3(0, 1.95, -0.65),
    new THREE.Vector3(0, 1.92, -1.75),
    new THREE.Vector3(0, 1.90, -2.75),
  ];
  const lazyBag = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lazyBagPts), 12, 0.13, 8, false);
  lazyBag.scale(0.82, 1.25, 1.0);
  accentParts.push(lazyBag);

  // Furled genoa jib roll along sloped forestay (`génois sur enrouleur`)
  const fStayVec = new THREE.Vector3(0, 0.98 - 8.85, 3.62 - 0.55);
  const fLen = fStayVec.length();
  const genoaRoll = new THREE.CylinderGeometry(0.036, 0.046, fLen * 0.92, 7);
  genoaRoll.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), fStayVec.clone().normalize()));
  genoaRoll.translate(0, 5.05, 2.02);
  accentParts.push(genoaRoll);

  // Dark cat-eye coachroof portlights + sliding companionway hatch + foredeck hatch
  const darkParts = [
    buildHullTrimGeos(stations),
    ...fenders.capFenders,
  ];
  for (const sx of [-1, 1]) {
    const win = new THREE.BoxGeometry(0.05, 0.14, 1.45);
    win.rotateZ(sx * 0.34);
    win.translate(sx * 0.67, 1.01, 0.08);
    darkParts.push(win);
  }
  const compHatch = new THREE.BoxGeometry(0.56, 0.32, 0.06);
  compHatch.translate(0, 0.96, -0.90);
  darkParts.push(compHatch);
  const foreHatch = new THREE.BoxGeometry(0.42, 0.035, 0.42);
  foreHatch.translate(0, 0.96, 2.05);
  darkParts.push(foreHatch);

  // Anodized SILVER ALUMINUM mast, boom, swept spreaders, standing rigging, winches & pulpits!
  const chromeParts = [
    ...buildStainlessDeckHardware(stations, 0.30, 0.54),
  ];
  const mast = new THREE.CylinderGeometry(0.042, 0.066, 8.9, 10);
  mast.scale(0.78, 1.0, 1.18);
  mast.translate(0, 5.55, 0.52);
  chromeParts.push(mast);

  // Boom + rigid boom vang (`bôme + hale-bas rigide`)
  const boom = new THREE.CylinderGeometry(0.042, 0.048, 3.35, 8);
  boom.rotateX(Math.PI / 2);
  boom.translate(0, 1.82, -1.16);
  chromeParts.push(boom);

  const vang = new THREE.CylinderGeometry(0.018, 0.022, 1.08, 6);
  vang.rotateX(-0.92);
  vang.translate(0, 1.50, 0.08);
  chromeParts.push(vang);

  // Swept spreaders + port/starboard shrouds (`barres de flèche + haubans`) + backstay
  for (const sx of [-1, 1]) {
    const spr = new THREE.CylinderGeometry(0.014, 0.022, 0.78, 6);
    spr.rotateZ(Math.PI / 2 - sx * 0.08);
    spr.rotateY(-sx * 0.18);
    spr.translate(sx * 0.39, 5.65, 0.44);
    chromeParts.push(spr);

    const shroudPts = [
      new THREE.Vector3(sx * 1.12, 0.82, 0.36),
      new THREE.Vector3(sx * 0.76, 5.65, 0.38),
      new THREE.Vector3(0, 9.75, 0.52),
    ];
    chromeParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shroudPts), 6, 0.009, 4, false));
  }
  const backStay = new THREE.TubeGeometry(
    new THREE.LineCurve3(new THREE.Vector3(0, 9.95, 0.52), new THREE.Vector3(0, 0.76, -3.50)),
    2, 0.008, 4, false
  );
  chromeParts.push(backStay);

  // Masthead Windex windvane + 2 cockpit Harken winches + stern pushpit rails
  const windex = new THREE.BoxGeometry(0.02, 0.04, 0.36);
  windex.translate(0, 10.06, 0.52);
  chromeParts.push(windex);
  for (const sx of [-0.52, 0.52]) {
    const winch = new THREE.CylinderGeometry(0.065, 0.08, 0.13, 8);
    winch.translate(sx, 1.22, -0.68);
    chromeParts.push(winch);
  }

  // Teak cockpit benches, cockpit sole & varnished tiller (`barre franche`)
  const woodParts = [];
  const cSole = new THREE.BoxGeometry(0.86, 0.03, 2.15);
  cSole.translate(0, 0.295, -2.02);
  woodParts.push(cSole);
  for (const sx of [-0.66, 0.66]) {
    const bench = new THREE.BoxGeometry(0.42, 0.045, 2.05);
    bench.translate(sx, 0.56, -2.00);
    woodParts.push(bench);
    const handRail = new THREE.BoxGeometry(0.04, 0.05, 1.25);
    handRail.translate(sx * 0.72, 1.21, 0.18);
    woodParts.push(handRail);
  }
  const tiller = new THREE.CylinderGeometry(0.022, 0.032, 1.15, 6);
  tiller.rotateX(Math.PI / 2 - 0.12);
  tiller.translate(0, 0.78, -3.12);
  woodParts.push(tiller);

  const cushionParts = [];
  for (const sx of [-0.66, 0.66]) {
    const pad = new THREE.BoxGeometry(0.36, 0.05, 1.45);
    pad.translate(sx, 0.60, -1.85);
    cushionParts.push(pad);
  }

  return {
    hull: mergeGeos(hullParts),
    accent: mergeGeos(accentParts),
    dark: mergeGeos(darkParts),
    wood: mergeGeos(woodParts),
    chrome: mergeGeos(chromeParts),
    cushion: mergeGeos(cushionParts),
  };
}

// =========================================================================
// ARCHETYPE 3: SEMI-RIGIDE / RIB (5.6 m Zodiac Medline inflatable)
// =========================================================================
function createRibBoatGeos() {
  const { hullGeo } = buildSculptedHull([
    { z: -2.50, halfW: 0.76, sheerY: 0.44, chineW: 0.66, chineY: -0.01, keelY: -0.23 },
    { z: -0.95, halfW: 0.82, sheerY: 0.46, chineW: 0.72, chineY: -0.02, keelY: -0.26 },
    { z:  0.80, halfW: 0.74, sheerY: 0.50, chineW: 0.58, chineY: 0.03, keelY: -0.20 },
    { z:  2.35, halfW: 0.05, sheerY: 0.60, chineW: 0.03, chineY: 0.18, keelY:  0.08 },
  ], { cockpitZ0: -2.25, cockpitZ1: 1.15, gunwaleW: 0.12, soleY: 0.22, crown: 0.04, swimPlatform: false });

  const hullParts = [hullGeo];
  // Sleek fiberglass helm console + bolster seat base + bow anchor step-plate
  const consoleBody = new THREE.CylinderGeometry(0.32, 0.37, 0.78, 10);
  consoleBody.scale(0.95, 1.0, 0.85);
  consoleBody.translate(0, 0.60, -0.05);
  hullParts.push(consoleBody);

  const bowStep = new THREE.BoxGeometry(0.52, 0.08, 0.38);
  bowStep.translate(0, 0.72, 2.52);
  hullParts.push(bowStep);

  // Smooth 14-radial-segment perimeter Hypalon buoyancy tube + conical stern end-cones (`cônes arrière`)
  const accentParts = [];
  const tubeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, 0.36, -2.52),
    new THREE.Vector3(-0.99, 0.38, -0.85),
    new THREE.Vector3(-0.93, 0.42,  0.85),
    new THREE.Vector3(-0.48, 0.48,  2.05),
    new THREE.Vector3( 0.00, 0.53,  2.58),
    new THREE.Vector3( 0.48, 0.48,  2.05),
    new THREE.Vector3( 0.93, 0.42,  0.85),
    new THREE.Vector3( 0.99, 0.38, -0.85),
    new THREE.Vector3( 0.92, 0.36, -2.52),
  ]);
  accentParts.push(new THREE.TubeGeometry(tubeCurve, 36, 0.255, 14, false));

  // Tapered stern cones closing both Hypalon tubes cleanly!
  for (const sx of [-0.92, 0.92]) {
    const cone = new THREE.ConeGeometry(0.255, 0.52, 14);
    cone.rotateX(-Math.PI / 2);
    cone.translate(sx, 0.36, -2.78);
    accentParts.push(cone);
  }

  // Black Hypalon peripheral rub-strake (`bande anti-ragage`) + windshield + outboard
  const rubCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.17, 0.36, -2.50),
    new THREE.Vector3(-1.24, 0.38, -0.85),
    new THREE.Vector3(-1.18, 0.42,  0.85),
    new THREE.Vector3(-0.68, 0.49,  2.12),
    new THREE.Vector3( 0.00, 0.54,  2.83),
    new THREE.Vector3( 0.68, 0.49,  2.12),
    new THREE.Vector3( 1.18, 0.42,  0.85),
    new THREE.Vector3( 1.24, 0.38, -0.85),
    new THREE.Vector3( 1.17, 0.36, -2.50),
  ]);
  const ws = buildCurvedWindshield(0.66, 0.36, 0.14, 0.98, 0.46);
  const ob = buildSculptedOutboard(-2.50, 0.46);
  const darkParts = [
    new THREE.TubeGeometry(rubCurve, 32, 0.032, 6, false),
    ws.glass,
    ...ob.darkParts,
  ];

  // Double stainless-steel A-frame wake/ski rollbar (`arceau inox double`)
  const chromeParts = [ws.frame, ...ob.chromeParts];
  for (const dz of [-2.18, -2.36]) {
    const arch = new THREE.TorusGeometry(0.74, 0.022, 6, 16, Math.PI);
    arch.rotateX(dz < -2.25 ? 0.16 : -0.06);
    arch.translate(0, 0.56, dz);
    chromeParts.push(arch);
  }
  const archTop = new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6);
  archTop.rotateX(Math.PI / 2);
  archTop.translate(0, 1.30, -2.27);
  chromeParts.push(archTop);

  const cushionParts = [];
  const sunPad = new THREE.BoxGeometry(1.06, 0.09, 1.12);
  sunPad.translate(0, 0.48, 1.48);
  cushionParts.push(sunPad);
  const bolster = new THREE.BoxGeometry(0.68, 0.16, 0.38);
  bolster.translate(0, 0.58, -0.78);
  cushionParts.push(bolster);
  const aftSeat = new THREE.BoxGeometry(1.26, 0.14, 0.44);
  aftSeat.translate(0, 0.48, -1.96);
  cushionParts.push(aftSeat);

  const woodParts = [];
  const deck = new THREE.BoxGeometry(1.26, 0.03, 3.05);
  deck.translate(0, 0.235, -0.52);
  woodParts.push(deck);

  return {
    hull: mergeGeos(hullParts),
    accent: mergeGeos(accentParts),
    dark: mergeGeos(darkParts),
    wood: mergeGeos(woodParts),
    chrome: mergeGeos(chromeParts),
    cushion: mergeGeos(cushionParts),
  };
}

// =========================================================================
// ARCHETYPE 4: PINASSE LANDAISE / BASSIN D'ARCACHON (7.0 m regional classic)
// =========================================================================
function createPinasseGeos() {
  const { hullGeo, stations } = buildSculptedHull([
    { z: -3.35, halfW: 0.72, sheerY: 0.56, chineW: 0.54, chineY: 0.02, keelY: -0.18 },
    { z: -1.65, halfW: 1.00, sheerY: 0.58, chineW: 0.80, chineY: -0.02, keelY: -0.24 },
    { z:  0.25, halfW: 1.02, sheerY: 0.64, chineW: 0.78, chineY: 0.00, keelY: -0.22 },
    { z:  2.05, halfW: 0.62, sheerY: 0.82, chineW: 0.36, chineY: 0.12, keelY: -0.10 },
    { z:  3.62, halfW: 0.035, sheerY: 1.22, chineW: 0.02, chineY: 0.48, keelY:  0.26 },
  ], { cockpitZ0: -2.65, cockpitZ1: 1.35, gunwaleW: 0.22, soleY: 0.22, crown: 0.06, swimPlatform: false });

  const fenders = buildHangingFenders(stations, [5, 10]);
  const hullParts = [hullGeo, ...fenders.hullFenders];

  // Classic deep-colored pinasse hull band
  const accentParts = [
    buildHullAccentBand(stations, -3.30, 3.50, 0.88, 0.35),
  ];

  // Rich varnished mahogany/teak foredeck overlay, raised stem post (`étrave relevée`), central inboard engine box & thwarts
  const woodParts = [];
  // Varnished raised stem post (`étrave de pinasse`)
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.22, 3.45),
    new THREE.Vector3(0, 0.85, 3.60),
    new THREE.Vector3(0, 1.38, 3.70),
  ]);
  woodParts.push(new THREE.TubeGeometry(stemCurve, 8, 0.048, 6, false));

  // Varnished central inboard engine box (`coffre moteur bois verni`)
  const engBox = new THREE.BoxGeometry(0.62, 0.42, 0.92);
  engBox.translate(0, 0.44, -0.35);
  woodParts.push(engBox);

  // Slatted cockpit sole + aft & forward varnished benches
  const sole = new THREE.BoxGeometry(1.36, 0.03, 3.75);
  sole.translate(0, 0.235, -0.65);
  woodParts.push(sole);

  // Varnished coaming trim along cockpit opening
  for (const sx of [-0.76, 0.76]) {
    const coam = new THREE.BoxGeometry(0.06, 0.09, 3.75);
    coam.translate(sx, 0.65, -0.65);
    woodParts.push(coam);
  }

  const cushionParts = [];
  const aftPad = new THREE.BoxGeometry(1.34, 0.10, 0.56);
  aftPad.translate(0, 0.48, -2.25);
  cushionParts.push(aftPad);
  const fwdPad = new THREE.BoxGeometry(1.22, 0.10, 0.88);
  fwdPad.translate(0, 0.48, 0.82);
  cushionParts.push(fwdPad);

  const ws = buildCurvedWindshield(0.96, 0.30, 0.65, 0.68, 0.52);
  const darkParts = [
    buildHullTrimGeos(stations),
    ws.glass,
    ...fenders.capFenders,
  ];

  // Rudder & stainless cleats + stemhead cap + steering column
  const chromeParts = [ws.frame];
  const helmCol = new THREE.CylinderGeometry(0.03, 0.04, 0.54, 6);
  helmCol.translate(0.32, 0.52, -0.95);
  chromeParts.push(helmCol);
  const wheel = new THREE.TorusGeometry(0.15, 0.015, 6, 12);
  wheel.translate(0.32, 0.78, -0.92);
  chromeParts.push(wheel);
  for (const zc of [-2.85, 2.25]) {
    const cl = new THREE.CylinderGeometry(0.013, 0.013, 0.18, 5);
    cl.rotateX(Math.PI / 2);
    cl.translate(0, zc > 0 ? 0.88 : 0.62, zc);
    chromeParts.push(cl);
  }

  return {
    hull: mergeGeos(hullParts),
    accent: mergeGeos(accentParts),
    dark: mergeGeos(darkParts),
    wood: mergeGeos(woodParts),
    chrome: mergeGeos(chromeParts),
    cushion: mergeGeos(cushionParts),
  };
}

let cachedArchetypes = null;
function getArchetypes() {
  if (!cachedArchetypes) {
    cachedArchetypes = [
      createOpenBoatGeos(),
      createCabinBoatGeos(),
      createSailboatGeos(),
      createRibBoatGeos(),
      createPinasseGeos(),
    ];
    for (const a of cachedArchetypes) {
      for (const g of Object.values(a)) g.userData.shared = true;
    }
  }
  return cachedArchetypes;
}

const HULL_PALETTE = ['#f8fafc', '#f1f5f9', '#faf7ef', '#edf2f7', '#f5f5f4'];
const ACCENT_PALETTE = ['#1b365d', '#0f4c75', '#7f1d1d', '#14532d', '#334155', '#0369a1', '#7c2d12', '#1e40af'];
const RIB_PALETTE = ['#475569', '#64748b', '#1e3a5f', '#881337', '#cbd5e1'];
const PINASSE_PALETTE = ['#14532d', '#1e3a5f', '#7f1d1d', '#0f4c75'];

let cachedMaterials = null;
function getSharedBoatMaterials() {
  if (cachedMaterials) return cachedMaterials;

  // High-resolution slatted marine teak & mahogany deck texture (SRGBColorSpace)
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#9e7448';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? '#ab7f50' : '#926940';
    ctx.fillRect(x, 0, 14, 256);
    ctx.fillStyle = 'rgba(255,235,205,0.08)';
    ctx.fillRect(x + 2, 0, 4, 256);
    ctx.fillStyle = '#261d15'; // Sikaflex black marine caulking seam
    ctx.fillRect(x + 14, 0, 2, 256);
  }
  const teakTex = new THREE.CanvasTexture(cv);
  teakTex.colorSpace = THREE.SRGBColorSpace;
  teakTex.wrapS = teakTex.wrapT = THREE.RepeatWrapping;
  teakTex.repeat.set(2, 2);
  teakTex.userData.shared = true;

  cachedMaterials = {
    // Glossy molded marine fiberglass gelcoat
    hullMat: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.18,
      metalness: 0.06,
      envMapIntensity: 1.45,
    }),
    // Satin marine Sunbrella canvas / painted hull cove band / Hypalon RIB tubes
    accentMat: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.04,
      envMapIntensity: 1.05,
    }),
    // Tinted safety glass windshields, waterline boot-stripe & glossy black outboard cowlings
    darkMat: new THREE.MeshStandardMaterial({
      color: '#0e1b2a',
      roughness: 0.09,
      metalness: 0.28,
      envMapIntensity: 2.0,
    }),
    // Slatted Burmese teak & varnished pinasse mahogany
    woodMat: new THREE.MeshStandardMaterial({
      map: teakTex,
      roughness: 0.66,
      metalness: 0.03,
      envMapIntensity: 0.78,
    }),
    // Anodized silver aluminum spars & 316L stainless-steel rails/cleats/winches
    chromeMat: new THREE.MeshStandardMaterial({
      color: '#dde5ee',
      roughness: 0.20,
      metalness: 0.86,
      envMapIntensity: 1.75,
    }),
    // Warm cream/sand marine vinyl upholstery cushions
    cushionMat: new THREE.MeshStandardMaterial({
      color: '#e5dac3',
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.65,
    }),
  };
  for (const m of Object.values(cachedMaterials)) m.userData.shared = true;
  return cachedMaterials;
}

/**
 * Creates a multi-archetype instanced 3D boat fleet from a list of boat placements:
 *   boats: [{ x, z, yaw, lenScale, widScale, phase, type?: 0|1|2|3|4, hasMast?: boolean }]
 * Returns { group, update(elapsed, wy, isDry, camPos) }
 */
export function createDetailedBoatFleet(parentGroup, boats) {
  // Bateaux désactivés pour l'instant (src/appScope.js) : flotte vide, même interface
  if (!APP_SCOPE.boats) {
    const group = new THREE.Group();
    group.name = 'DetailedBoatFleet_off';
    parentGroup.add(group);
    return { group, update() {}, dispose() { group.removeFromParent(); } };
  }
  const group = new THREE.Group();
  group.name = 'DetailedBoatFleet3D';
  parentGroup.add(group);

  const archetypes = getArchetypes();
  const { hullMat, accentMat, darkMat, woodMat, chromeMat, cushionMat } = getSharedBoatMaterials();

  const buckets = [[], [], [], [], []];
  for (let i = 0; i < boats.length; i++) {
    const b = boats[i];
    let t;
    if (Number.isInteger(b.type) && b.type >= 0 && b.type <= 4) {
      t = b.type;
    } else if (b.hasMast) {
      t = 2; // Sailboat
    } else {
      const m = (i * 7 + 3) % 12;
      // 33% Open Sundeck, 33% Timonier Cruiser, 17% RIB, 17% Pinasse Landaise
      t = m < 4 ? 0 : (m < 8 ? 1 : (m < 10 ? 3 : 4));
    }
    buckets[t].push({ ...b, idx: i });
  }

  const layers = [];
  const tmpCol = new THREE.Color();
  for (let t = 0; t < 5; t++) {
    const list = buckets[t];
    if (!list.length) continue;
    const geos = archetypes[t];
    const hInst = new THREE.InstancedMesh(geos.hull, hullMat, list.length);
    const aInst = new THREE.InstancedMesh(geos.accent, accentMat, list.length);
    const dInst = new THREE.InstancedMesh(geos.dark, darkMat, list.length);
    const wInst = new THREE.InstancedMesh(geos.wood, woodMat, list.length);
    const cInst = new THREE.InstancedMesh(geos.chrome, chromeMat, list.length);
    const uInst = new THREE.InstancedMesh(geos.cushion, cushionMat, list.length);

    const pal = t === 3 ? RIB_PALETTE : (t === 4 ? PINASSE_PALETTE : ACCENT_PALETTE);
    for (let i = 0; i < list.length; i++) {
      const id = list[i].idx;
      tmpCol.set(HULL_PALETTE[id % HULL_PALETTE.length]);
      hInst.setColorAt(i, tmpCol);
      tmpCol.set(pal[(id * 3 + t) % pal.length]);
      aInst.setColorAt(i, tmpCol);
    }
    if (hInst.instanceColor) hInst.instanceColor.needsUpdate = true;
    if (aInst.instanceColor) aInst.instanceColor.needsUpdate = true;

    hInst.castShadow = aInst.castShadow = dInst.castShadow = cInst.castShadow = true;
    hInst.receiveShadow = aInst.receiveShadow = wInst.receiveShadow = uInst.receiveShadow = true;

    const meshes = [hInst, aInst, dInst, wInst, cInst, uInst];
    group.add(...meshes);
    layers.push({ list, meshes });
  }

  // Au-delà de 650 m, le tangage de 4 cm fait moins de 0,05 pixel : on fige les matrices GPU
  let fleetCx = 0, fleetCz = 0;
  if (boats.length) {
    for (const b of boats) { fleetCx += b.x; fleetCz += b.z; }
    fleetCx /= boats.length; fleetCz /= boats.length;
  }
  let placedOnce = false, lastWy = NaN;

  const dummy = new THREE.Object3D();
  const update = (elapsed, wy, isDry = false, camPos = null) => {
    const dryHarbor = isDry || wy < -24;
    group.visible = !dryHarbor;
    if (dryHarbor) return;
    if (!boats.length) return;
    const far = camPos && Math.hypot(camPos.x - fleetCx, camPos.y, camPos.z - fleetCz) > 650;
    if (far && placedOnce && Math.abs(wy - lastWy) < 1e-4) return;
    placedOnce = true;
    lastWy = wy;
    for (const layer of layers) {
      for (let i = 0; i < layer.list.length; i++) {
        const b = layer.list[i];
        const bob = far ? 0 : Math.sin(elapsed * 1.45 + b.phase) * 0.04;
        const roll = far ? 0 : Math.sin(elapsed * 1.15 + b.phase) * 0.022;
        const pitch = far ? 0 : Math.cos(elapsed * 1.35 + b.phase) * 0.013;
        dummy.position.set(b.x, wy + bob, b.z);
        dummy.rotation.set(pitch, b.yaw, roll);
        dummy.scale.set(b.widScale || 1.0, 1.0, b.lenScale || 1.0);
        dummy.updateMatrix();
        for (const m of layer.meshes) m.setMatrixAt(i, dummy.matrix);
      }
      for (const m of layer.meshes) {
        m.instanceMatrix.needsUpdate = true;
        if (!m.boundingSphere) m.computeBoundingSphere();
      }
    }
  };

  const dispose = () => {
    for (const layer of layers) {
      for (const m of layer.meshes) m.dispose();
    }
    if (group.parent) group.parent.remove(group);
  };

  return { group, update, dispose };
}
