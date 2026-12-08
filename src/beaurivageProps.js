import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createDetailedBoatFleet } from './boatModels.js';
import { applyDeckPlanks } from './deckTexture.js';
import { createStaticMerger } from './staticMerge.js';
import { getEzTreePrototypes, createTreeLodCluster } from './ezTreePrototypes.js';
import { getReedTexture } from './ezTreeTextures.js';
import { applyPoliigonPbr } from './pbrTextures.js';
import { loadDecorModels } from './decorAssets.js';

/**
 * High-realism Three.js 3D reconstruction of Port de Beaurivage (Sanguinet)
 * built directly from Google Street View 360° panorama + Z=18 IGN BD ORTHO + IGN LiDAR HD:
 * - 1 895 REAL IGN LiDAR HD trees (maritime pines, lakeside deciduous/oaks, coastal shrubs)
 * - Exact wooden pontoon / jetty on pairs of dark timber pilings + sloped approach ramp (5017,-746 -> 4989,-772)
 * - Concrete boat ramp / slipway with yellow edge markings & "5" speed-limit sign
 * - Wooden "RÉGLEMENTATION" information kiosk with pitched shingled gable roof
 * - Tall white mast/flagpole with equipment box, tapered lampposts, wooden bollards & log rails
 * - Sandy beach wooden picnic table & small slatted wooden footbridge
 * - Sheltered harbor cove reedbeds, green channel buoy & 18 moored boats (sailboat + motorboats)
 */

function makePlankTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#a59e93';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = (y / 16) % 2 === 0 ? '#b1aa9e' : '#9b9488';
    ctx.fillRect(0, y, 256, 14);
    ctx.fillStyle = '#5c554c';
    ctx.fillRect(0, y + 14, 256, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.repeat.set(1, 12);
  return tex;
}

function makeBridgeSideTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#8b8378';
  ctx.fillRect(0, 0, 256, 256);
  let s = 3191;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const rows = 8;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const v = Math.round(132 + (rnd() - 0.5) * 24);
    ctx.fillStyle = `rgb(${v + 8},${v + 2},${v - 7})`;
    ctx.fillRect(0, y, 256, rh - 3);
    for (let k = 0; k < 24; k++) {
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(62,52,44,0.16)' : 'rgba(215,208,196,0.12)';
      ctx.fillRect(rnd() * 256, y + rnd() * (rh - 5), 24 + rnd() * 64, 1.5 + rnd() * 2);
    }
    ctx.fillStyle = '#473e36';
    ctx.fillRect(0, y + rh - 3, 256, 3);
  }
  // Taches sombres d'humidité / tanins en haut de joue (photo Pont de la Gourgue)
  for (let i = 0; i < 18; i++) {
    const x = rnd() * 256;
    const w = 8 + rnd() * 22;
    const h = 18 + rnd() * 44;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(46,37,31,0.52)');
    g.addColorStop(1, 'rgba(46,37,31,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  return tex;
}

function makeSignTexture(label, bg = '#f8fafc', border = '#dc2626', fg = '#0f172a') {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = border;
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = fg;
  ctx.font = 'bold 68px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 68);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  return tex;
}

function buildReedClumpGeo() {
  const cards = [];
  // 3 softly splayed cards + 1 angled top tuft so reeds look lush from both eye-level AND overhead (no dark X-crosses)
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(1.75, 1.0);
    g.translate(0, 0.46, 0);
    g.rotateX(0.32);
    g.rotateY((k / 3) * Math.PI * 2 + 0.25);
    cards.push(g);
  }
  const cap = new THREE.PlaneGeometry(1.65, 1.65);
  cap.rotateX(-Math.PI / 2 + 0.12);
  cap.translate(0, 0.58, 0);
  cards.push(cap);
  const out = mergeGeometries(cards, false);
  for (const g of cards) g.dispose();
  return out;
}

export function createBeaurivageScenery(parentGroup, {
  treesData,
  sampleDepthAt,
  sampleRawDepthAt,
  sampleReliefAt,
  sampleSdfAt,
  evalTerrainY,
  sampleGroundYAt,
  getWaterY,
}) {
  const root = new THREE.Group();
  root.name = 'BeaurivageScenery3D';
  parentGroup.add(root);

  let seed = 444869;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // =========================================================================
  // 1. REAL IGN LiDAR HD TREES (1 895 trees around Port de Beaurivage)
  // =========================================================================
  const pinesA = [], pinesB = [], oaks = [], shrubs = [];
  for (const [x, z, h, r] of treesData) {
    const sd = sampleSdfAt(x, z);
    // Exclure tout arbre LiDAR tombant dans l'eau ou sur l'estran mouillé (corrige les houppiers flottant sur la plage ouest)
    if (sd > -3.2) continue;
    // Évite tout arbre LiDAR poussant dans la passerelle de la Gourgue ou au milieu du lit du ruisseau
    if (Math.hypot(x - 5018.55, z + 697.35) < 7.5) continue;
    const item = {
      x, z, sd,
      rawD: sampleRawDepthAt(x, z),
      relM: sampleReliefAt(x, z),
      h, r,
      tiltX: (rnd() - 0.5) * 0.05,
      tiltZ: (rnd() - 0.5) * 0.05,
      yaw: rnd() * Math.PI * 2,
      tone: rnd(),
    };
    const nearTurnaround = x >= 4990 && x <= 5090 && z >= -775 && z <= -700;
    const oakChance = nearTurnaround ? 0.68 : (sd > -28 ? 0.36 : 0.14);
    if (h < 7.0) shrubs.push(item);
    else if (h < 20.0 && rnd() < oakChance) oaks.push(item);
    else if (rnd() < 0.55) pinesA.push(item);
    else pinesB.push(item);
  }
  // Aulnes et petits chênes alignés sur la crête sud-ouest de la digue de Beau-Rivage (visibles sur ortho_ports.jpg)
  for (const [tx, tz, th, tr] of [
    [4983, -736, 8.2, 2.9], [4973, -743, 7.6, 2.7], [4962, -751, 8.4, 3.0],
    [4950, -760, 7.4, 2.6], [4938, -769, 8.0, 2.9], [4931, -776, 6.8, 2.5],
  ]) {
    oaks.push({
      x: tx, z: tz, sd: -4.0, rawD: 0, relM: sampleReliefAt(tx, tz),
      h: th, r: tr, tiltX: (rnd() - 0.5) * 0.05, tiltZ: (rnd() - 0.5) * 0.05, yaw: rnd() * Math.PI * 2, tone: rnd(),
    });
  }

  const ez = getEzTreePrototypes();
  const treeLod = createTreeLodCluster(root, {
    name: 'BeaurivageTreesLOD',
    cellSize: 220,
    shadowDist: 135,
    lod1Dist: 260,
    lod2Dist: 900,
    cullDist: 1600,
    species: [
      { proto: ez.pineA, list: pinesA, radScale: 1.28, warmBias: 0 },
      { proto: ez.pineB, list: pinesB, radScale: 1.20, warmBias: 0 },
      { proto: ez.oak, list: oaks, radScale: 1.26, warmBias: 1 },
      { proto: ez.shrub, list: shrubs, radScale: 1.05, warmBias: 1 },
    ],
  });

  // =========================================================================
  // 2. STREET VIEW LANDMARKS (exact Z=18 ortho coordinates)
  // =========================================================================
  const anchoredProps = [];
  const anchorAt = (obj, x, z, yOff = 0) => {
    obj.position.set(x, 0, z);
    root.add(obj);
    anchoredProps.push({ obj, x, z, sd: sampleSdfAt(x, z), rawD: sampleRawDepthAt(x, z), relM: sampleReliefAt(x, z), yOff });
    return obj;
  };

  const plankMat = new THREE.MeshStandardMaterial({ map: makePlankTexture(), roughness: 0.90 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#473628', roughness: 0.94 });
  const weatheredWoodMat = new THREE.MeshStandardMaterial({ color: '#7a6855', roughness: 0.92 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#b7b4ac', roughness: 0.94 });
  applyPoliigonPbr(concreteMat, 'concrete_floor', { repeat: [4, 4], normalScale: 0.65, tint: '#d4d0c7', roughness: 0.92 });
  const whiteMetalMat = new THREE.MeshStandardMaterial({ color: '#e5e9ee', roughness: 0.42, metalness: 0.35 });
  applyPoliigonPbr(whiteMetalMat, 'zinc', { repeat: [1, 2], normalScale: 0.35, tint: '#edf1f5', roughness: 0.48 });
  const lampGlowMat = new THREE.MeshStandardMaterial({ color: '#fff8e1', emissive: '#ffebb3', emissiveIntensity: 0.45, roughness: 0.25 });

  // 2A. Ponton en bois clair de Beau-Rivage (ortho_ports.jpg : 5017,-747 -> 4985,-774)
  const jettyGroup = new THREE.Group();
  const jx0 = 5017, jz0 = -747, jx1 = 4985, jz1 = -774;
  const jLen = Math.hypot(jx1 - jx0, jz1 - jz0);
  const jYaw = Math.atan2(jx1 - jx0, jz1 - jz0);
  const jettyDeckMat = new THREE.MeshStandardMaterial({ color: '#dcd4c6', roughness: 0.86 });
  applyPoliigonPbr(jettyDeckMat, 'weathered_planks', { repeat: [1, Math.max(4, Math.round(jLen / 2))], normalScale: 0.85, tint: '#dcd4c6', roughness: 0.86 });
  const bvIronMat = new THREE.MeshStandardMaterial({ color: '#262d35', roughness: 0.45, metalness: 0.72 });
  const bvInoxMat = new THREE.MeshStandardMaterial({ color: '#dde5ee', roughness: 0.22, metalness: 0.85 });
  const bvAlgaeMat = new THREE.MeshStandardMaterial({ color: '#2e442b', roughness: 0.95 });
  const bvOrangeMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.42 });
  const bvRedBeaconMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.35, roughness: 0.38 });

  const deckGeo = new THREE.BoxGeometry(1.95, 0.14, jLen);
  const deck = new THREE.Mesh(deckGeo, jettyDeckMat);
  deck.position.set(0, 0.72, jLen * 0.5);
  jettyGroup.add(deck);
  for (const sx of [-0.98, 0.98]) {
    const wale = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, jLen + 0.06), darkWoodMat);
    wale.position.set(sx, 0.71, jLen * 0.5);
    jettyGroup.add(wale);
  }
  const rampGeo = new THREE.BoxGeometry(1.95, 0.14, 4.2);
  const ramp = new THREE.Mesh(rampGeo, jettyDeckMat);
  ramp.position.set(0, 0.38, -1.9);
  ramp.rotation.x = 0.16;
  jettyGroup.add(ramp);
  const pileGeo = new THREE.CylinderGeometry(0.09, 0.11, 3.4, 7);
  const jAlgGeo = new THREE.CylinderGeometry(0.105, 0.11, 0.36, 7);
  const jBraceGeo = new THREE.BoxGeometry(1.75, 0.09, 0.09);
  const jCrossGeo = new THREE.BoxGeometry(2.05, 0.14, 0.14);
  const jCleatGeo = new THREE.BoxGeometry(0.08, 0.065, 0.22);
  for (let d = 0.8; d <= jLen - 0.4; d += 2.6) {
    for (const side of [-0.82, 0.82]) {
      const p = new THREE.Mesh(pileGeo, darkWoodMat);
      p.position.set(side, -0.82, d);
      const alg = new THREE.Mesh(jAlgGeo, bvAlgaeMat);
      alg.position.set(side, 0.02, d);
      jettyGroup.add(p, alg);
    }
    if (d <= 9.0) {
      for (const tilt of [-0.42, 0.42]) {
        const brace = new THREE.Mesh(jBraceGeo, darkWoodMat);
        brace.position.set(0, 0.18, d);
        brace.rotation.z = tilt;
        jettyGroup.add(brace);
      }
    }
    const cross = new THREE.Mesh(jCrossGeo, darkWoodMat);
    cross.position.set(0, 0.58, d);
    jettyGroup.add(cross);
    if (Math.round(d * 10) % 52 < 26) {
      for (const side of [-0.88, 0.88]) {
        const cl = new THREE.Mesh(jCleatGeo, bvIronMat);
        cl.position.set(side, 0.82, d);
        jettyGroup.add(cl);
      }
    }
  }
  // Jetty outer tip safety ladder & lifebuoy post
  const jLifePost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.5, 6), whiteMetalMat);
  jLifePost.position.set(0.75, 1.48, jLen - 0.65);
  const jLifeRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 7, 14), bvOrangeMat);
  jLifeRing.position.set(0.75, 1.96, jLen - 0.58);
  jettyGroup.add(jLifePost, jLifeRing);
  for (const sz of [-0.18, 0.18]) {
    const lRail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.25, 6), bvInoxMat);
    lRail.position.set(-1.02, 0.42, jLen - 1.35 + sz);
    jettyGroup.add(lRail);
  }
  jettyGroup.position.set(jx0, 0, jz0);
  jettyGroup.rotation.y = jYaw;
  root.add(jettyGroup);

  // 2B. Boat ramp markers: let the REAL Z=18 concrete slipway show through (no floating beige box!), add only the twin low concrete curbs + "5" sign
  const slipGroup = new THREE.Group();
  const sx0 = 5026, sz0 = -747, sx1 = 5011, sz1 = -760;
  const sLen = Math.hypot(sx1 - sx0, sz1 - sz0);
  const sYaw = Math.atan2(sx1 - sx0, sz1 - sz0);
  for (const ex of [-2.25, 2.25]) {
    const sideCurb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, sLen * 0.65), concreteMat);
    sideCurb.position.set(ex, 0.08, sLen * 0.32);
    sideCurb.rotation.x = -0.04;
    slipGroup.add(sideCurb);
  }
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), whiteMetalMat);
  signPost.position.set(-2.5, 1.1, 2.0);
  const sign5 = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.60, 0.05), new THREE.MeshStandardMaterial({ map: makeSignTexture('5'), roughness: 0.5 }));
  sign5.position.set(-2.5, 2.05, 2.0);
  slipGroup.add(signPost, sign5);
  slipGroup.position.set(sx0, 0, sz0);
  slipGroup.rotation.y = sYaw;
  root.add(slipGroup);

  // 2C. Wooden "RÉGLEMENTATION" information kiosk with pitched shingled gable roof (5030, -751)
  const kiosk = new THREE.Group();
  const kPostGeo = new THREE.BoxGeometry(0.18, 2.55, 0.18);
  for (const sx of [-1.25, 1.25]) {
    const p = new THREE.Mesh(kPostGeo, darkWoodMat);
    p.position.set(sx, 1.27, 0);
    kiosk.add(p);
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.35, 0.12), new THREE.MeshStandardMaterial({ color: '#d6ccb8', roughness: 0.85 }));
  board.position.set(0, 1.55, 0);
  kiosk.add(board);
  const roofMat = new THREE.MeshStandardMaterial({ color: '#5c5349', roughness: 0.92 });
  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.15), roofMat);
    slope.position.set(0, 2.75, side * 0.48);
    slope.rotation.x = side * 0.44;
    kiosk.add(slope);
  }
  kiosk.rotation.y = 0.65;
  anchorAt(kiosk, 5030, -751, 0);

  // 2D. Tall white/silver mast / flagpole with equipment box on left grassy verge (5018, -736)
  const mast = new THREE.Group();
  const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 11.5, 8), whiteMetalMat);
  mPole.position.y = 5.75;
  const mBox = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.35), new THREE.MeshStandardMaterial({ color: '#d7dce2', roughness: 0.5 }));
  mBox.position.set(0.18, 3.2, 0);
  const mFoot = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.65), concreteMat);
  mFoot.position.y = 0.22;
  mast.add(mPole, mBox, mFoot);
  anchorAt(mast, 5018, -736, 0);

  // 2E & 2F. Lampadaires de promenade HQ & table de pique-nique HQ désormais chargés depuis la Bibliothèque via src/lakeShorePropsHQ.js

  // 2G. Passerelle d'accès fossé (remplacée par passerelle_acces.glb) & PONT ARQUÉ EN BOIS sur La Gourgue (pont_gourgue_beaurivage.jpg)
  const makeFlatFootbridge = (w, len) => {
    const bridge = new THREE.Group();
    const bDeck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, len), plankMat);
    bDeck.position.y = 0.36;
    bridge.add(bDeck);
    for (const sx of [-w * 0.46, w * 0.46]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, len), darkWoodMat);
      rail.position.set(sx, 1.20, 0);
      bridge.add(rail);
      for (let z = -len * 0.45; z <= len * 0.46; z += 0.85) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.08), darkWoodMat);
        slat.position.set(sx, 0.78, z);
        bridge.add(slat);
      }
    }
    return bridge;
  };
  const bridgeSideMat = new THREE.MeshStandardMaterial({ map: makeBridgeSideTexture(), roughness: 0.90 });
  const makeArchedGourgueBridge = (w = 2.4, len = 15.2, archH = 1.48) => {
    const bridge = new THREE.Group();
    const segs = 18;
    const archY = z => archH * (1.0 - Math.pow(z / (len * 0.5), 2));

    // Tablier courbé continu en un seul BufferGeometry (zéro chevauchement coplanaire → zéro z-fighting !)
    const dPos = [], dUvs = [], dIdx = [];
    const hw = w * 0.5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = -len * 0.5 + t * len;
      const y = archY(z) + 0.25;
      dPos.push(-hw, y, z,  hw, y, z);
      dUvs.push(0, t * 8,  1, t * 8);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      dIdx.push(a, c, b,  b, c, d);
    }
    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dUvs, 2));
    deckGeo.setIndex(dIdx);
    deckGeo.computeVertexNormals();
    const deckMesh = new THREE.Mesh(deckGeo, plankMat);
    bridge.add(deckMesh);

    for (let i = 0; i < segs; i++) {
      const z0 = -len * 0.5 + (i / segs) * len;
      const z1 = -len * 0.5 + ((i + 1) / segs) * len;
      const zm = (z0 + z1) * 0.5;
      const y0 = archY(z0), y1 = archY(z1), ym = (y0 + y1) * 0.5;
      const segLen = Math.hypot(z1 - z0, y1 - y0);
      const pitch = -Math.atan2(y1 - y0, z1 - z0);
      for (const sx of [-w * 0.48, w * 0.48]) {
        // Joues pleines et lisses sans chevauchement (segLen exact → zéro z-fighting)
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, segLen), bridgeSideMat);
        cheek.position.set(sx, ym + 0.26, zm);
        cheek.rotation.x = pitch;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, segLen), weatheredWoodMat);
        rail.position.set(sx, ym + 1.18, zm);
        rail.rotation.x = pitch;
        const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, segLen), weatheredWoodMat);
        midRail.position.set(sx, ym + 0.90, zm);
        midRail.rotation.x = pitch;
        bridge.add(cheek, rail, midRail);
      }
      // Poteaux verticaux externes bridant les joues jusqu'à la main courante
      const extX = w * 0.51;
      for (const sx of [-extX, extX]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.32, 0.09), darkWoodMat);
        post.position.set(sx, y0 + 0.54, z0);
        bridge.add(post);
      }
    }
    // Poteaux d'extrémité & culées béton ancrées dans les berges
    for (const endS of [-1, 1]) {
      const zEnd = endS * (len * 0.5);
      for (const sx of [-w * 0.51, w * 0.51]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.32, 0.09), darkWoodMat);
        post.position.set(sx, 0.54, zEnd);
        bridge.add(post);
      }
      const abut = new THREE.Mesh(new THREE.BoxGeometry(w + 0.15, 0.72, 0.55), concreteMat);
      abut.position.set(0, -0.46, endS * (len * 0.5 + 0.18));
      bridge.add(abut);
    }
    return bridge;
  };
  const bParking = makeFlatFootbridge(2.3, 4.4);
  bParking.rotation.y = -0.35;
  anchorAt(bParking, 5058, -746, 0);

  // Source de vérité unique pour la passerelle sur La Gourgue : segment OSM cycleway [5013.3,-691.9] -> [5023.8,-702.8]
  const GOURGUE_BRIDGE = { ax: 5013.3, az: -691.9, bx: 5023.8, bz: -702.8 };
  const gbDx = GOURGUE_BRIDGE.bx - GOURGUE_BRIDGE.ax;
  const gbDz = GOURGUE_BRIDGE.bz - GOURGUE_BRIDGE.az;
  const gbMidX = (GOURGUE_BRIDGE.ax + GOURGUE_BRIDGE.bx) * 0.5;
  const gbMidZ = (GOURGUE_BRIDGE.az + GOURGUE_BRIDGE.bz) * 0.5;
  const gbLen = Math.hypot(gbDx, gbDz) + 0.2;
  const gbYaw = Math.atan2(gbDx, gbDz);

  const bCreek = makeArchedGourgueBridge(2.4, gbLen, 1.48);
  bCreek.rotation.y = gbYaw;
  anchorAt(bCreek, gbMidX, gbMidZ, 0.24);

  // Tube limnimétrique bleu sous l'arche du pont de la Gourgue + échelle blanche graduée
  const gaugeGroup = new THREE.Group();
  const gaugePipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.45 })
  );
  gaugePipe.position.y = 1.1;
  const gaugePlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 1.15, 0.03),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 })
  );
  gaugePlate.position.set(0, 1.25, 0.07);
  gaugeGroup.add(gaugePipe, gaugePlate);
  gaugeGroup.rotation.y = gbYaw;
  anchorAt(gaugeGroup, gbMidX - 0.75, gbMidZ + 0.75, -0.35);

  // 5 bornes bois GLB (borne_bois.glb) posées lors de l'hydratation Bibliothèque plus bas
  const approachBollardCoords = [[5003, -711], [5005, -713], [5007.5, -715], [5010, -717], [5012.5, -719]];

  // 2H-bis. Ruisseau de la Gourgue (passe exactement sous gbMidX/gbMidZ, prolongé jusqu'au pont D652)
  const gourgueCtrl = [
    [4958, -736, 14.5], // embouchure fondue directement dans l'eau du Port de Beaurivage
    [4972, -726, 11.4],
    [4988, -715, 9.0],
    [5004, -706, 7.6],
    [gbMidX, gbMidZ, 7.0], // passe exactement sous le centre de la passerelle bois
    [5036, -689, 7.0],
    [5060, -682, 7.2],
    [5095, -674, 7.6],
    [5132, -664, 7.8],
    [5168, -650, 7.6],
    [5200, -636, 7.4],
    [5228, -622, 7.2], // passe sous le pont de la D652
  ];
  const gCurve = new THREE.CatmullRomCurve3(gourgueCtrl.map(p => new THREE.Vector3(p[0], 0, p[1])));
  const gSegs = 110;
  const gCross = 6;
  const gVerts = [], gUvs = [], gIdx = [], gMeta = [];
  const sampleWidth = t => {
    const f = t * (gourgueCtrl.length - 1);
    const i0 = Math.min(Math.floor(f), gourgueCtrl.length - 2);
    return gourgueCtrl[i0][2] + (gourgueCtrl[i0 + 1][2] - gourgueCtrl[i0][2]) * (f - i0);
  };
  for (let i = 0; i <= gSegs; i++) {
    const v = i / gSegs;
    const pt = gCurve.getPoint(v);
    const tan = gCurve.getTangent(v).normalize();
    const nx = -tan.z, nz = tan.x;
    const halfW = sampleWidth(v) * 0.5;
    for (let j = 0; j <= gCross; j++) {
      const u = j / gCross;
      const off = (u - 0.5) * 2.0 * halfW;
      const x = pt.x + nx * off;
      const z = pt.z + nz * off;
      gVerts.push(x, 0, z);
      gUvs.push(u, v);
      gMeta.push({ x, z, u, v, sd: sampleSdfAt(x, z), rawD: sampleRawDepthAt(x, z), relM: sampleReliefAt(x, z) });
    }
  }
  const gStride = gCross + 1;
  for (let i = 0; i < gSegs; i++) {
    for (let j = 0; j < gCross; j++) {
      const a = i * gStride + j, b = a + 1, c = a + gStride, d = c + 1;
      gIdx.push(a, c, b, b, c, d);
    }
  }
  const gourgueRiverGeo = new THREE.BufferGeometry();
  gourgueRiverGeo.setAttribute('position', new THREE.Float32BufferAttribute(gVerts, 3));
  gourgueRiverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUvs, 2));
  gourgueRiverGeo.setIndex(gIdx);

  const gourgueRiverU = {
    uTime: { value: 0 },
    uSun: { value: new THREE.Vector3(0.45, 0.58, 0.68).normalize() },
    uSunCol: { value: new THREE.Color('#fff4df') },
    uSkyH: { value: new THREE.Color('#c8dce8') },
    uSkyZ: { value: new THREE.Color('#5a8fb4') },
  };
  const gourgueRiverMat = new THREE.ShaderMaterial({
    uniforms: gourgueRiverU,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vW;
      varying vec3 vOrthoViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vOrthoViewDir = projectionMatrix[3][3] > 0.5
          ? normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]))
          : vec3(0.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vW;
      varying vec3 vOrthoViewDir;
      uniform float uTime;
      uniform vec3 uSun, uSunCol, uSkyH, uSkyZ;

      vec3 srgbR(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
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
      void main() {
        // Downstream current flows from inland (v = 1) toward the lake cove (v = 0)
        vec2 flow1 = vec2(vUv.x * 6.5, vUv.y * 56.0 + uTime * 0.52);
        vec2 flow2 = vec2(vUv.x * 13.0 + 3.1, vUv.y * 96.0 + uTime * 0.85);
        float h0 = vnoise(flow1) * 0.6 + vnoise(flow2) * 0.4;
        float hx = vnoise(flow1 + vec2(0.08, 0.0)) * 0.6 + vnoise(flow2 + vec2(0.08, 0.0)) * 0.4;
        float hy = vnoise(flow1 + vec2(0.0, 0.08)) * 0.6 + vnoise(flow2 + vec2(0.0, 0.08)) * 0.4;
        vec3 N = normalize(vec3((h0 - hx) * 1.55, 1.0, (h0 - hy) * 1.55));

        vec3 V = dot(vOrthoViewDir, vOrthoViewDir) > 0.25
          ? normalize(vOrthoViewDir)
          : normalize(cameraPosition - vW);
        float cosT = max(dot(N, V), 0.0);
        float F = 0.02 + 0.98 * pow(1.0 - cosT, 4.8);

        vec3 Rv = reflect(-V, N);
        vec3 skyc = mix(uSkyH, uSkyZ, pow(clamp(Rv.y, 0.0, 1.0), 0.55));
        vec3 H = normalize(V + uSun);
        float spec = pow(max(dot(N, H), 0.0), 160.0) * 0.92;

        // Eau de rivière bleu-vert profond à reflets ciel lumineux (lisible en vue aérienne comme sur la photo satellite)
        float inland = smoothstep(0.0, 0.20, vUv.y);
        float centerMask = smoothstep(0.0, 0.32, vUv.x) * smoothstep(1.0, 0.68, vUv.x);
        vec3 coveCol    = srgbR(vec3(0.10, 0.25, 0.29));
        vec3 shallowCol = mix(coveCol, srgbR(vec3(0.09, 0.20, 0.22)), inland);
        vec3 deepCol    = mix(srgbR(vec3(0.05, 0.16, 0.22)), srgbR(vec3(0.05, 0.13, 0.18)), inland);
        vec3 bodyCol    = mix(shallowCol, deepCol, centerMask);
        bodyCol += srgbR(vec3(0.05, 0.08, 0.09)) * smoothstep(0.55, 0.92, h0);

        float reflW = clamp(F * 0.56 + 0.16, 0.0, 0.68);
        vec3 col = mix(bodyCol, skyc, reflW) + uSunCol * spec * 0.68;

        float bankAlpha = smoothstep(0.0, 0.20, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
        float endAlpha  = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        float alpha = bankAlpha * endAlpha * clamp(0.84 + F * 0.14, 0.0, 0.95);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const gourgueRiverMesh = new THREE.Mesh(gourgueRiverGeo, gourgueRiverMat);
  gourgueRiverMesh.renderOrder = 3;
  root.add(gourgueRiverMesh);

  // Pont de la D652 sur La Gourgue ([5225, -622]) : parapets béton bas parallèles à l'axe D652
  const bridgeParapetMat = new THREE.MeshStandardMaterial({ color: '#c8c4ba', roughness: 0.88 });
  for (const [bx, bz] of [[5220.5, -623.6], [5229.5, -620.4]]) {
    const par = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.95, 0.42), bridgeParapetMat);
    par.position.y = 0.48;
    const wrap = new THREE.Group();
    wrap.add(par);
    wrap.rotation.y = 1.22;
    anchorAt(wrap, bx, bz, 0.15);
  }

  // Grande haie de cyprès taillés bordant la D652 en haut de la prairie de La Gourgue (très visible sur la vue satellite)
  const d652HedgeMat = new THREE.MeshStandardMaterial({ color: '#274a22', roughness: 0.92 });
  const hAx = 5218.0, hAz = -612.0, hBx = 5192.0, hBz = -542.0;
  const hLen = Math.hypot(hBx - hAx, hBz - hAz);
  const hSeg = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, hLen), d652HedgeMat);
  hSeg.position.y = 1.35;
  const hWrap = new THREE.Group();
  hWrap.add(hSeg);
  hWrap.rotation.y = Math.atan2(hBx - hAx, hBz - hAz);
  anchorAt(hWrap, (hAx + hBx) * 0.5, (hAz + hBz) * 0.5, 0);

  // Digue entrance warning sign ("RISQUE D'AFFAISSEMENT" yellow triangle + red/white interdit from parking_beaurivage2.jpg!)
  const warnSign = new THREE.Group();
  const wPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.35, 6), whiteMetalMat);
  wPole.position.y = 1.17;
  const tri = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.62, 3), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 }));
  tri.position.set(0, 2.08, 0.04);
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.04), new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.5 }));
  plaque.position.set(0, 1.62, 0.04);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 14), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 }));
  disc.rotation.x = Math.PI / 2;
  disc.position.set(0, 1.15, 0.04);
  warnSign.add(wPole, tri, plaque, disc);
  warnSign.rotation.y = -0.5;
  anchorAt(warnSign, 5002, -736, 0);

  // Banc de parc bois HQ à [5050, -782] désormais chargé via src/lakeShorePropsHQ.js (banc_bois_parc_hq.glb)
  // 2H. Bornes bois autour de la raquette (hydratées via borne_bois.glb de la Bibliothèque)
  const bollardCoords = [
    [5014, -741], [5017, -742], [5020, -744], [5023, -745],
    [5027, -748], [5033, -753], [5036, -755], [5040, -757],
  ];

  // 2I. DIGUE DE BEAU-RIVAGE : axe exact relevé sur ortho_ports.jpg (4988,-736 -> 4928,-781), quai bois côté bassin NE (-X local),
  //     10 catways sur pieux et plateforme carrée en bois clair à l'extrémité nord-est du musoir
  const digueGroup = new THREE.Group();
  const dx0 = 4988, dz0 = -736, dx1 = 4928, dz1 = -781;
  const dLen = Math.hypot(dx1 - dx0, dz1 - dz0);
  const dYaw = Math.atan2(dx1 - dx0, dz1 - dz0);

  const catwayMat = new THREE.MeshStandardMaterial({ map: plankMat.map, color: '#d8d2c7', roughness: 0.82 });

  // Poutre de couronnement du quai sur la rive nord-est de la digue (local X = -4.2 m)
  const quayBeam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, dLen - 1.5), weatheredWoodMat);
  quayBeam.position.set(-4.2, 0.46, dLen * 0.5);
  digueGroup.add(quayBeam);

  // Plateforme carrée en platelage bois clair à l'extrémité nord-est du musoir (exactement comme sur la vue satellite)
  const tipPlanks = 12;
  const tipPlankGeo = new THREE.BoxGeometry(6.2, 0.12, 0.52);
  for (let k = 0; k < tipPlanks; k++) {
    const pk = new THREE.Mesh(tipPlankGeo, catwayMat);
    pk.position.set(-7.1, 0.56, dLen - 6.4 + k * 0.56);
    digueGroup.add(pk);
  }
  // Feu d'entrée de port rouge + échelle inox sur la plateforme du musoir
  const bvBeaconMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.55, 8), whiteMetalMat);
  bvBeaconMast.position.set(-9.4, 1.90, dLen - 0.8);
  const bvBeaconTop = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 8), bvRedBeaconMat);
  bvBeaconTop.position.set(-9.4, 3.28, dLen - 0.8);
  digueGroup.add(bvBeaconMast, bvBeaconTop);

  const dStrGeo = new THREE.BoxGeometry(0.14, 0.16, 6.8);
  const dStrPileGeo = new THREE.CylinderGeometry(0.10, 0.12, 2.4, 7);
  const dStrAlgGeo = new THREE.CylinderGeometry(0.115, 0.12, 0.34, 7);
  for (const px of [-4.3, -9.9]) {
    const stringer = new THREE.Mesh(dStrGeo, darkWoodMat);
    stringer.position.set(px, 0.44, dLen - 3.2);
    digueGroup.add(stringer);
    for (const pz of [dLen - 6.2, dLen - 3.2, dLen - 0.2]) {
      const tp = new THREE.Mesh(dStrPileGeo, darkWoodMat);
      tp.position.set(px, -0.65, pz);
      const alg = new THREE.Mesh(dStrAlgGeo, bvAlgaeMat);
      alg.position.set(px, 0.02, pz);
      digueGroup.add(tp, alg);
    }
  }

  // 10 catways sur pieux côté bassin nord-est (-X local) + bittes d'amarrage en bois & taquets fonte
  const catwayZs = [];
  const cwDeckGeo = new THREE.BoxGeometry(5.6, 0.11, 0.68);
  const cwTipGeo = new THREE.BoxGeometry(0.10, 0.18, 0.72);
  const cwBolGeo = new THREE.BoxGeometry(0.20, 0.46, 0.20);
  const cwRingGeo = new THREE.TorusGeometry(0.08, 0.016, 5, 10);
  const cwCleatGeo = new THREE.BoxGeometry(0.20, 0.06, 0.07);
  const cwPileGeo = new THREE.CylinderGeometry(0.08, 0.095, 2.4, 7);
  const cwAlgGeo = new THREE.CylinderGeometry(0.092, 0.096, 0.32, 7);
  const cwCapGeo = new THREE.ConeGeometry(0.09, 0.08, 7);
  for (let i = 0; i < 10; i++) {
    const cz = 6.2 + i * 6.3;
    catwayZs.push(cz);
    const cw = new THREE.Mesh(cwDeckGeo, catwayMat);
    cw.position.set(-4.2 - 2.8, 0.50, cz);
    const cwTip = new THREE.Mesh(cwTipGeo, darkWoodMat);
    cwTip.position.set(-4.2 - 5.62, 0.48, cz);
    const qBollard = new THREE.Mesh(cwBolGeo, darkWoodMat);
    qBollard.position.set(-4.15, 0.72, cz + 1.4);
    const qRing = new THREE.Mesh(cwRingGeo, bvIronMat);
    qRing.rotation.y = Math.PI / 2;
    qRing.position.set(-4.28, 0.80, cz + 1.4);
    digueGroup.add(cw, cwTip, qBollard, qRing);
    for (const clX of [-5.2, -9.2]) {
      const cl = new THREE.Mesh(cwCleatGeo, bvIronMat);
      cl.position.set(clX, 0.58, cz + 0.24);
      digueGroup.add(cl);
    }
    for (const px of [-4.5, -9.5]) {
      const pile = new THREE.Mesh(cwPileGeo, darkWoodMat);
      pile.position.set(px, -0.45, cz);
      const alg = new THREE.Mesh(cwAlgGeo, bvAlgaeMat);
      alg.position.set(px, 0.02, cz);
      const cap = new THREE.Mesh(cwCapGeo, bvInoxMat);
      cap.position.set(px, 0.79, cz);
      digueGroup.add(pile, alg, cap);
    }
  }

  digueGroup.position.set(dx0, 0, dz0);
  digueGroup.rotation.y = dYaw;
  root.add(digueGroup);

  // Pas de faux ruban brun 3D par-dessus l'estran : l'orthophoto Z=18 et le shader de rive portent directement le vrai sable clair
  const beachMeshes = [];
  const curbMat = new THREE.MeshStandardMaterial({ color: '#c4c0b6', roughness: 0.88 });
  const railWoodMat = new THREE.MeshStandardMaterial({ color: '#6b5642', roughness: 0.93 });

  // Lisses bois collectées pour hydratation via lisse_bois_module.glb de la Bibliothèque
  const borderNodes = [];
  const logFenceSegments = [];
  const addLogFence = (pts, _railH = 0.62, spacing = 2.5) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
    const len = curve.getLength();
    const nSeg = Math.max(2, Math.round(len / spacing));
    const samples = curve.getPoints(nSeg);
    for (let i = 0; i < samples.length - 1; i++) {
      const p = samples[i], q = samples[i + 1];
      logFenceSegments.push([
        (p.x + q.x) * 0.5,
        (p.z + q.z) * 0.5,
        Math.atan2(q.x - p.x, q.z - p.z) + Math.PI * 0.5,
        Math.hypot(q.x - p.x, q.z - p.z) / 2.5,
      ]);
    }
  };

  // Horizontal wooden log barriers along the turnaround / beach border & Allée du Lac (seen in Street View!)
  addLogFence([[5034, -756], [5043, -763], [5051, -768], [5055, -756]], 0.62, 2.5);
  addLogFence([[5058, -740], [5072, -734], [5088, -728], [5104, -724]], 0.64, 2.8);
  addLogFence([[5004, -733], [5012, -729], [5021, -726]], 0.58, 2.4);

  // Raised concrete curb (bordure béton) framing the asphalt turnaround & grassy edge
  const addCurbChain = (pts, w = 0.24, h = 0.18) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
    const samples = curve.getPoints(Math.max(4, Math.round(curve.getLength() / 2.2)));
    for (let i = 0; i < samples.length - 1; i++) {
      const p = samples[i], q = samples[i + 1];
      const segLen = Math.hypot(q.x - p.x, q.z - p.z);
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, segLen + 0.06), curbMat);
      block.position.y = h * 0.5;
      const wrap = new THREE.Group();
      wrap.add(block);
      wrap.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
      anchorAt(wrap, (p.x + q.x) * 0.5, (p.z + q.z) * 0.5, 0);
    }
  };
  addCurbChain([[5012, -741], [5021, -745], [5031, -752], [5041, -759], [5050, -757], [5054, -746], [5048, -737], [5035, -732], [5022, -733]], 0.26, 0.20);
  // Timber retaining border along the inner harbor beach edge between digue root & wooden jetty
  addCurbChain([[4994, -738], [5002, -740], [5010, -742], [5016, -745]], 0.34, 0.42);

  // White regulatory beach panel on twin metal posts (visible right of picnic table in Street View View 1!)
  const regSign = new THREE.Group();
  for (const sx of [-0.55, 0.55]) {
    const mp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.25, 6), whiteMetalMat);
    mp.position.set(sx, 1.12, 0);
    regSign.add(mp);
  }
  const rPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 0.95, 0.05),
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45 })
  );
  rPanel.position.set(0, 1.85, 0);
  regSign.add(rPanel);
  regSign.rotation.y = 0.65;
  anchorAt(regSign, 5043, -764, 0);

  // Authentic natural beach (keep clean of artificial parasols as seen in user's on-site photos!)
  void borderNodes;

  // =========================================================================
  // 3. HARBOR COVE REEDBEDS (natural muted autumn-tan reeds hugging the shallow banks, NO glowing yellow!)
  // =========================================================================
  const reedData = [];
  const reedPatches = [
    { cx: 4922, cz: -764, rx: 12, rz: 8, count: 55 },
    { cx: 4956, cz: -738, rx: 14, rz: 8, count: 55 },
    { cx: 4984, cz: -720, rx: 12, rz: 7, count: 40 },
    { cx: 4994, cz: -846, rx: 10, rz: 16, count: 55 },
  ];
  for (const patch of reedPatches) {
    let n = 0, tries = 0;
    while (n < patch.count && tries < patch.count * 12) {
      tries++;
      const a = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd());
      const x = patch.cx + Math.cos(a) * patch.rx * rad;
      const z = patch.cz + Math.sin(a) * patch.rz * rad;
      const sd = sampleSdfAt(x, z);
      if (sd < -2.0 || sd > 14.0) continue;
      reedData.push({
        x, z, sd,
        rawD: sampleRawDepthAt(x, z),
        relM: sampleReliefAt(x, z),
        h: 0.95 + rnd() * 0.70,
        s: 0.75 + rnd() * 0.55,
        yaw: rnd() * Math.PI * 2,
      });
      n++;
    }
  }
  const reedMat = new THREE.MeshStandardMaterial({
    map: getReedTexture(),
    color: '#8e815c',
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.94,
  });
  const reedInst = new THREE.InstancedMesh(buildReedClumpGeo(), reedMat, Math.max(1, reedData.length));
  import('./foliageTreeUpgrade.js').then(m => m.upgradeReedSets({ geo: reedInst.geometry, reedMats: [reedMat] })).catch(() => {});
  reedInst.count = reedData.length;
  reedInst.userData.reedbed = true;   // remplacé par le modèle « roseaux » quand les Décors 3D sont chargés (src/lakeDecor.js)
  root.add(reedInst);

  // =========================================================================
  // 4. MOORED HARBOR BOATS (instanced PBR 3D fleet: Open, Timonier, Sailboat & RIB — zero draw-call bloat!)
  // =========================================================================
  const floatingCrafts = [];
  const beaurivageBoats = [];
  const ux = (dx1 - dx0) / dLen, uz = (dz1 - dz0) / dLen;
  const nx = -uz, nz = ux; // outward NE normal into harbor water
  const boatYaw = Math.atan2(nx, nz);
  const occupiedSlips = [
    [0, 0, false], [1, 1, false], [2, 0, true], [3, 0, false], [3, 1, false],
    [4, 1, false], [5, 0, false], [6, 1, true], [7, 0, false], [8, 0, false],
  ];
  occupiedSlips.forEach(([s, sub, isSail], bIdx) => {
    const distAlong = sub === 0 ? catwayZs[s] + 2.0 : catwayZs[s + 1] - 2.0;
    const lenScale = isSail ? 0.90 : 0.78 + rnd() * 0.22;
    const widScale = isSail ? 0.90 : 0.84 + rnd() * 0.14;
    const offN = 3.85 + 2.9 * lenScale + 0.55;
    const bx = dx0 + ux * distAlong + nx * offN;
    const bz = dz0 + uz * distAlong + nz * offN;
    const bowToQuay = !isSail && (bIdx % 3 !== 1);
    beaurivageBoats.push({
      x: bx, z: bz, yaw: (bowToQuay ? boatYaw + Math.PI : boatYaw) + (rnd() - 0.5) * 0.06,
      lenScale, widScale, phase: bIdx * 0.91, hasMast: isSail,
    });
  });
  // 2 boats moored in the curved SE corner berths
  for (const [bx, bz, yaw, sail] of [[5000, -746, 2.95, true], [5006, -748, 2.82, false]]) {
    beaurivageBoats.push({ x: bx, z: bz, yaw, lenScale: 0.86, widScale: 0.88, phase: bx * 0.1, hasMast: sail });
  }
  const boatFleet = createDetailedBoatFleet(root, beaurivageBoats);
  const boatHullShadowMeshes = [];
  boatFleet.group.children.forEach((m, idx) => {
    if (!m.isMesh) return;
    const slot = idx % 6;
    if (slot === 0 || slot === 1) boatHullShadowMeshes.push(m);
    else m.castShadow = false;
  });
  let bvBoatShadowOn = true;

  // Bouées de chenal & baignade + bornes bois & lisses bois chargées depuis les GLB de la Bibliothèque
  const bvDecorMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const makeBuoy = (bx, bz, col, phase, decorKey) => {
    const buoy = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.43 });
    const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.46, 10), bMat);
    bBase.position.y = 0.22;
    buoy.add(bBase);
    buoy.userData.decorKey = decorKey;
    buoy.position.set(bx, 0, bz);
    root.add(buoy);
    floatingCrafts.push({ mesh: buoy, x: bx, z: bz, phase });
  };
  makeBuoy(4998, -786, '#15803d', 2.4, 'bouee_laterale_cone_vert');
  makeBuoy(4968, -818, '#dc2626', 1.1, 'bouee_laterale_cylindre_rouge');
  makeBuoy(4982, -804, '#eab308', 3.7, 'bouee_baignade');

  loadDecorModels().then(geos => {
    if (!root.parent) return;
    for (const [bx, bz] of [...approachBollardCoords, ...bollardCoords]) {
      if (!geos.borne_bois) break;
      const m = new THREE.Mesh(geos.borne_bois, bvDecorMat);
      m.castShadow = true;
      m.receiveShadow = true;
      anchorAt(m, bx, bz, 0);
    }
    for (const [fx, fz, fy, sx] of logFenceSegments) {
      if (!geos.lisse_bois_module) break;
      const m = new THREE.Mesh(geos.lisse_bois_module, bvDecorMat);
      m.scale.set(sx, 1, 1);
      m.castShadow = true;
      m.receiveShadow = true;
      const wrap = new THREE.Group();
      wrap.add(m);
      wrap.rotation.y = fy;
      anchorAt(wrap, fx, fz, 0);
    }
    if (geos.passerelle_acces && bParking) {
      bParking.clear();
      const m = new THREE.Mesh(geos.passerelle_acces, bvDecorMat);
      m.castShadow = true;
      m.receiveShadow = true;
      bParking.add(m);
    }
    for (const c of floatingCrafts) {
      const g = geos[c.mesh.userData?.decorKey];
      if (g) {
        c.mesh.clear();
        const m = new THREE.Mesh(g, bvDecorMat);
        m.castShadow = true;
        c.mesh.add(m);
      }
    }
    updateLayout(curDryBv);
  }).catch(() => {});

  // =========================================================================
  // 5. DYNAMIC HEIGHT SYNC + GENTLE WATER BOBBING
  // =========================================================================
  const dummy = new THREE.Object3D();

  let curDryBv = false;
  const updateLayout = (isDry = false) => {
    treeLod.sync(p => evalTerrainY(p.sd, p.rawD, p.relM));

    const wy = getWaterY();
    jettyGroup.position.y = wy;
    digueGroup.position.y = isDry ? 0 : wy;
    slipGroup.position.y = evalTerrainY(sampleSdfAt(sx0, sz0), sampleRawDepthAt(sx0, sz0), sampleReliefAt(sx0, sz0));

    for (const bm of beachMeshes) {
      const pAttr = bm.geo.attributes.position;
      for (let i = 0; i < bm.gridMeta.length; i++) {
        const g = bm.gridMeta[i];
        const baseY = evalTerrainY(g.sd, g.rawD, g.relM);
        // Sit cleanly ABOVE both terrain and waterline so the bright Caton-style sand is 100% visible!
        const surfY = isDry ? (baseY + 0.18 + Math.sin(g.t * Math.PI) * 0.25) : Math.max(baseY + 0.20, wy + g.waterRelH);
        pAttr.setY(i, surfY);
      }
      pAttr.needsUpdate = true;
      bm.geo.computeVertexNormals();
      bm.geo.computeBoundingSphere();
    }

    // Sync La Gourgue river water ribbon right onto the exact rendered groundMesh surface (including edgeCells < 26 ramp!)
    gourgueRiverMesh.visible = !isDry;
    const gAttr = gourgueRiverGeo.attributes.position;
    for (let i = 0; i < gMeta.length; i++) {
      const gm = gMeta[i];
      const baseY = sampleGroundYAt ? sampleGroundYAt(gm.x, gm.z) : evalTerrainY(gm.sd, gm.rawD, gm.relM);
      // Smoothly rises inland with the actual groundMesh while staying flush with the lake at the mouth (v = 0)
      const mouthBlend = Math.min(1.0, gm.v / 0.10);
      const y = wy * (1.0 - mouthBlend) + Math.max(baseY + 0.36, wy + 0.08) * mouthBlend;
      gAttr.setY(i, y);
    }
    gAttr.needsUpdate = true;
    gourgueRiverGeo.computeVertexNormals();
    gourgueRiverGeo.computeBoundingSphere();

    for (const item of anchoredProps) {
      const gy = sampleGroundYAt ? sampleGroundYAt(item.obj.position.x, item.obj.position.z) : evalTerrainY(item.sd, item.rawD, item.relM);
      item.obj.position.y = gy + item.yOff;
    }
    for (let i = 0; i < reedData.length; i++) {
      const r = reedData[i];
      const bedY = evalTerrainY(r.sd, r.rawD, r.relM);
      const y = isDry ? bedY : Math.max(bedY, wy - 0.45);
      dummy.position.set(r.x, y, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(r.s, r.h, r.s);
      dummy.updateMatrix();
      reedInst.setMatrixAt(i, dummy.matrix);
    }
    reedInst.instanceMatrix.needsUpdate = true;
    reedInst.computeBoundingSphere();

    curDryBv = isDry;
    boatFleet.update(0, wy, isDry);
    for (const c of floatingCrafts) {
      const d = sampleDepthAt(c.x, c.z);
      c.mesh.visible = !isDry && d > 0.12;
      c.mesh.position.y = wy;
    }
    merger.run();   // objets fixes fusionnés par matériau (les embarcations qui tanguent restent à part)
    root.traverse(o => {
      if (o.isMesh && !o.isInstancedMesh && o !== gourgueRiverMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  };

  const update = (elapsed, camPos = null) => {
    const wy = getWaterY();
    gourgueRiverU.uTime.value = elapsed;
    if (camPos) {
      const d = Math.hypot(camPos.x - 4980, camPos.z + 760);
      const wantSh = camPos.y <= 240 && (bvBoatShadowOn ? d <= 260 : d <= 220);
      if (wantSh !== bvBoatShadowOn) {
        bvBoatShadowOn = wantSh;
        for (const m of boatHullShadowMeshes) m.castShadow = wantSh;
      }
    }
    boatFleet.update(elapsed, wy, curDryBv, camPos);
    for (const c of floatingCrafts) {
      if (!c.mesh.visible) continue;
      c.mesh.position.y = wy + Math.sin(elapsed * 1.5 + c.phase) * 0.06;
      c.mesh.rotation.z = Math.sin(elapsed * 1.2 + c.phase) * 0.03;
      c.mesh.rotation.x = Math.cos(elapsed * 1.4 + c.phase) * 0.02;
    }
  };

  const setVisible = v => { root.visible = v; };

  applyDeckPlanks(root, [plankMat, catwayMat, jettyDeckMat]);       // lames de bois à l'échelle (src/deckTexture.js)
  const merger = createStaticMerger(root, { exclude: floatingCrafts.map(c => c.mesh) });
  const dispose = () => {
    merger.dispose();
    treeLod.dispose();
    boatFleet.dispose?.();
    const seenGeo = new Set(), seenMat = new Set(), seenTex = new Set();
    root.traverse(o => {
      if (o.geometry && !o.geometry.userData?.shared && !seenGeo.has(o.geometry)) {
        seenGeo.add(o.geometry);
        o.geometry.dispose();
      }
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        if (!m || m.userData?.shared || seenMat.has(m)) continue;
        seenMat.add(m);
        for (const k of ['map', 'roughnessMap', 'bumpMap', 'normalMap', 'alphaMap']) {
          if (m[k] && !m[k].userData?.shared && !seenTex.has(m[k])) {
            seenTex.add(m[k]);
            m[k].dispose();
          }
        }
        m.dispose();
      }
    });
    if (root.parent) root.parent.remove(root);
  };
  return { root, updateLayout, update, setVisible, merger, dispose };
}
