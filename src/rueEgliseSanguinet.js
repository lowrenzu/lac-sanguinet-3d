// Avenue de la Côte d'Argent / D652 (de la Pharmacie jusqu'au Parvis de l'Église Saint-Sauveur).
// Architecture landaise réaliste 360° calée sur les emprises IGN et le relevé Street View mars 2025 :
// - Vrais toits 4 pentes à faîtage horizontal (pas de pyramides pointues) + pignons 2 pentes + débords & gouttières zinc
// - Tuiles canal landaises patinées (terre cuite claire / ocre-rosé), crépis PBR lumineux Poliigon, volets colorés vrais
// - Ouvertures & volets sur les 4 façades (rue, jardin, pignons) + bandeaux d'étage, cheminées, vitrines & balcons
// - Jardins clos (murets + chaperons, grilles, haies taillées, allées gravillonnées, massifs fleuris, arbres de jardin)
// - Parkings aménagés (marquages blancs, bordures béton, haies, quelques véhicules stationnés) & Parvis de l'Église.
import * as THREE from 'three';
import { getLeafTexture, getBarkTexture } from './ezTreeTextures.js';
import { fillBeaurivageTree } from './foliageTreeUpgrade.js';
import { applyPoliigonPbr, getSharedCanalTileTextures, getSharedHedgeTexture } from './pbrTextures.js';
import {
  enhanceGameWallMaterial,
  enhanceGameRoofMaterial,
  enhanceGameGlassMaterial,
  enhanceGameHedgeMaterial,
  enhanceGameGroundMaterial,
  getSharedShutterTextures,
  getSharedDoorTextures,
  getSharedGroundAoMaterial,
} from './gameBuildingShaders.js';
import { createStaticMerger } from './staticMerge.js';
import { mountRealParkedCars } from './carFleetAssets.js';
export { RUE_EGLISE_CENTER, isRueEgliseBuilding } from './buildingFilters.js';

const YAW_LEFT = 0.6855;   // Façade +Z orientée SE vers la D652
const YAW_RIGHT = -2.4561; // Façade +Z orientée NW vers la D652

/** Géométrie vraie toiture 4 pentes à faîtage horizontal (UVs métriques homogènes, zéro étirement). */
function buildHippedRoofGeo(w, d, peakH) {
  const hw = w * 0.5, hd = d * 0.5;
  const ridgeAlongX = w >= d;
  const rHalf = Math.max(0.25, Math.abs(w - d) * 0.5);
  const p0 = [-hw, 0, -hd], p1 = [hw, 0, -hd], p2 = [hw, 0, hd], p3 = [-hw, 0, hd];
  const rA = ridgeAlongX ? [-rHalf, peakH, 0] : [0, peakH, -rHalf];
  const rB = ridgeAlongX ? [rHalf, peakH, 0] : [0, peakH, rHalf];

  const pos = [], uv = [];
  const tileS = 0.24; // 1 répétition ≈ 4.2 m
  const pushTri = (a, b, c) => {
    pos.push(...a, ...b, ...c);
    // Projection planaire locale selon l'axe de pente
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    const nx = e1y * e2z - e1z * e2y;
    const nz = e1x * e2y - e1y * e2x;
    const useX = Math.abs(nz) >= Math.abs(nx);
    for (const p of [a, b, c]) {
      const u = (useX ? p[0] : p[2]) * tileS;
      const v = Math.hypot(useX ? p[2] : p[0], p[1]) * tileS;
      uv.push(u, v);
    }
  };
  if (ridgeAlongX) {
    // Versant Nord (-Z)
    pushTri(p0, rA, rB); pushTri(p0, rB, p1);
    // Versant Sud (+Z)
    pushTri(p2, rB, rA); pushTri(p2, rA, p3);
    // Croupe Ouest (-X)
    pushTri(p3, rA, p0);
    // Croupe Est (+X)
    pushTri(p1, rB, p2);
  } else {
    // Versant Ouest (-X)
    pushTri(p3, p0, rA); pushTri(p3, rA, rB);
    // Versant Est (+X)
    pushTri(p1, p2, rB); pushTri(p1, rB, rA);
    // Croupe Nord (-Z)
    pushTri(p0, p1, rA);
    // Croupe Sud (+Z)
    pushTri(p2, p3, rB);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Géométrie toiture 2 pentes (pignons sur ±X) + triangles de pignon séparés. */
function buildGableRoofGeos(w, d, peakH) {
  const hw = w * 0.5, hd = d * 0.5;
  const tileS = 0.24;
  const rPos = [], rUv = [];
  const pushSlope = (a, b, c) => {
    rPos.push(...a, ...b, ...c);
    for (const p of [a, b, c]) rUv.push(p[0] * tileS, Math.hypot(p[2], p[1]) * tileS);
  };
  const p0 = [-hw, 0, -hd], p1 = [hw, 0, -hd], p2 = [hw, 0, hd], p3 = [-hw, 0, hd];
  const rL = [-hw, peakH, 0], rR = [hw, peakH, 0];
  // Versant -Z
  pushSlope(p0, rL, rR); pushSlope(p0, rR, p1);
  // Versant +Z
  pushSlope(p2, rR, rL); pushSlope(p2, rL, p3);
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
  roofGeo.computeVertexNormals();

  // Pignons triangulaires (-X et +X) en retrait de 0.32 m sous le débord
  const gw = hw - 0.34, gd = hd - 0.34;
  const gPos = [
    -gw, 0, gd,  -gw, peakH - 0.06, 0,  -gw, 0, -gd,
     gw, 0, -gd,  gw, peakH - 0.06, 0,   gw, 0, gd,
  ];
  const gUv = [0, 0, 0.5, 1, 1, 0, 0, 0, 0.5, 1, 1, 0];
  const gableGeo = new THREE.BufferGeometry();
  gableGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
  gableGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUv, 2));
  gableGeo.computeVertexNormals();
  return { roofGeo, gableGeo };
}

function makeSignTex(text, bgHex, fgHex, sub = '') {
  const W = 512, H = 128;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);
  // Légère brillance vitrée diagonale / verticale type enseigne caisson rétroéclairée
  const sheen = ctx.createLinearGradient(0, 0, 0, H);
  sheen.addColorStop(0.0, 'rgba(255,255,255,0.18)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(1.0, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.font = sub ? '900 40px Inter, system-ui, sans-serif' : '900 48px Inter, system-ui, sans-serif';
  ctx.fillText(text, W / 2, sub ? H * 0.39 : H * 0.52);
  if (sub) {
    ctx.shadowBlur = 2;
    ctx.font = '700 21px Inter, system-ui, sans-serif';
    ctx.globalAlpha = 0.94;
    ctx.fillText(sub, W / 2, H * 0.78);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function createRueEgliseSanguinet(parentGroup, { sampleGroundYAt, maxAniso = 8 }) {
  const root = new THREE.Group();
  root.name = 'RueEgliseSanguinetHD';
  parentGroup.add(root);

  const owned = [];
  const reg = r => { owned.push(r); return r; };

  // Matériaux partagés calibrés (tuiles canal patinées, crépis lumineux PBR + shaders jeu vidéo, volets à persiennes, vitrines parallaxe)
  const nightUniform = { value: 0 };
  const emissiveSigns = [];
  const roofTex = getSharedCanalTileTextures({ variant: 'warm', repeat: [1, 1], maxAniso });
  const matRoof = enhanceGameRoofMaterial(reg(new THREE.MeshStandardMaterial({
    map: roofTex.map, bumpMap: roofTex.bumpMap, bumpScale: 0.13, roughness: 0.84,
  })), { key: 'rue-eglise-roof' });
  const matRidge = reg(new THREE.MeshStandardMaterial({ color: '#bf8566', roughness: 0.86 }));
  const matPlinth = reg(new THREE.MeshStandardMaterial({ color: '#c4beb3', roughness: 0.92 }));
  applyPoliigonPbr(matPlinth, 'curb', { repeat: [4, 1], maxAniso, normalScale: 0.65, tint: '#d4cec2', roughness: 0.94, trackArr: owned });
  enhanceGameWallMaterial(matPlinth, { grain: 0.16, mottle: 0.20, streaks: 0.18, underAo: 0.36, bump: 0.26, key: 'rue-plinth' });
  const matGarluche = reg(new THREE.MeshStandardMaterial({ color: '#8f6c52', roughness: 0.94 }));
  applyPoliigonPbr(matGarluche, 'stone', { repeat: [3, 1.5], maxAniso, normalScale: 0.92, tint: '#ad896c', roughness: 0.95, trackArr: owned });
  enhanceGameWallMaterial(matGarluche, { grain: 0.18, mottle: 0.22, streaks: 0.20, underAo: 0.40, bump: 0.30, key: 'rue-garluche' });

  const shutterTex = getSharedShutterTextures(maxAniso);
  const doorTex = getSharedDoorTextures(maxAniso);

  const M = {
    white:       reg(new THREE.MeshStandardMaterial({ color: '#f7f5f0', roughness: 0.88 })),
    offWhite:    reg(new THREE.MeshStandardMaterial({ color: '#efeae0', roughness: 0.89 })),
    paleYellow:  reg(new THREE.MeshStandardMaterial({ color: '#f4e8c4', roughness: 0.88 })),
    cream:       reg(new THREE.MeshStandardMaterial({ color: '#ede0c8', roughness: 0.89 })),
    sand:        reg(new THREE.MeshStandardMaterial({ color: '#e2cea8', roughness: 0.88 })),
    salmon:      reg(new THREE.MeshStandardMaterial({ color: '#df9a7f', roughness: 0.86 })),
    palePink:    reg(new THREE.MeshStandardMaterial({ color: '#f4e6e0', roughness: 0.88 })),
    woodDark:    reg(new THREE.MeshStandardMaterial({ color: '#5c3f2b', roughness: 0.84 })),
    doorWood:    reg(new THREE.MeshStandardMaterial({ map: doorTex.map, bumpMap: doorTex.bumpMap, bumpScale: 0.055, roughness: 0.66, metalness: 0.08 })),
    woodLight:   reg(new THREE.MeshStandardMaterial({ color: '#b89066', roughness: 0.84 })),
    deckWood:    reg(new THREE.MeshStandardMaterial({ color: '#c29c72', roughness: 0.86 })),
    brickRed:    reg(new THREE.MeshStandardMaterial({ color: '#b45844', roughness: 0.88 })),
    shBlue:      reg(new THREE.MeshStandardMaterial({ color: '#5a94c6', map: shutterTex.map, bumpMap: shutterTex.bumpMap, bumpScale: 0.055, roughness: 0.60 })),
    shBurgundy:  reg(new THREE.MeshStandardMaterial({ color: '#862533', map: shutterTex.map, bumpMap: shutterTex.bumpMap, bumpScale: 0.055, roughness: 0.60 })),
    shGreen:     reg(new THREE.MeshStandardMaterial({ color: '#275c40', map: shutterTex.map, bumpMap: shutterTex.bumpMap, bumpScale: 0.055, roughness: 0.58 })),
    shGray:      reg(new THREE.MeshStandardMaterial({ color: '#707b88', map: shutterTex.map, bumpMap: shutterTex.bumpMap, bumpScale: 0.055, roughness: 0.62 })),
    ironBlack:   reg(new THREE.MeshStandardMaterial({ color: '#222931', roughness: 0.42, metalness: 0.56 })),
    ironWhite:   reg(new THREE.MeshStandardMaterial({ color: '#eef1f5', roughness: 0.36, metalness: 0.34 })),
    zincGutter:  reg(new THREE.MeshStandardMaterial({ color: '#9aa4ae', roughness: 0.40, metalness: 0.68 })),
    bluePost:    reg(new THREE.MeshStandardMaterial({ color: '#7b99ad', roughness: 0.62 })),
    glass:       enhanceGameGlassMaterial(reg(new THREE.MeshStandardMaterial({ color: '#1b3145', roughness: 0.07, metalness: 0.18, envMapIntensity: 2.15 })), { variant: 'residential', nightUniform, key: 'rue-res' }).mat,
    shopGlass:   enhanceGameGlassMaterial(reg(new THREE.MeshStandardMaterial({ color: '#203b4f', roughness: 0.07, metalness: 0.18, envMapIntensity: 2.20 })), { variant: 'shopfront', nightUniform, key: 'rue-shop' }).mat,
    hedge:       enhanceGameHedgeMaterial(reg(new THREE.MeshStandardMaterial({ map: getSharedHedgeTexture({ repeat: [2, 1], maxAniso }), color: '#92b47c', roughness: 0.92 })), { key: 'rue-hedge' }),
    hedgePhot:   enhanceGameHedgeMaterial(reg(new THREE.MeshStandardMaterial({ map: getSharedHedgeTexture({ repeat: [2, 1], maxAniso }), color: '#b45a50', roughness: 0.90 })), { key: 'rue-phot' }),
    flowerBed:   enhanceGameHedgeMaterial(reg(new THREE.MeshStandardMaterial({ map: getSharedHedgeTexture({ repeat: [2, 1], maxAniso }), color: '#9e7cb8', roughness: 0.90 })), { key: 'rue-flower' }),
    posteYellow: reg(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.34, metalness: 0.15 })),
    posteBlue:   reg(new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.44, metalness: 0.22 })),
    lawn:        reg(new THREE.MeshStandardMaterial({ color: '#6c8c42', roughness: 0.96 })),
    gravel:      reg(new THREE.MeshStandardMaterial({ color: '#d8cfc0', roughness: 0.95 })),
    paving:      reg(new THREE.MeshStandardMaterial({ color: '#ddd7cb', roughness: 0.92 })),
    parkingBit:  reg(new THREE.MeshStandardMaterial({ color: '#6b7078', roughness: 0.86 })),
    roadGrey:    reg(new THREE.MeshStandardMaterial({ color: '#565b63', roughness: 0.85 })),
    cyclePath:   reg(new THREE.MeshStandardMaterial({ color: '#8a867e', roughness: 0.90 })),
    pmrBlue:     reg(new THREE.MeshStandardMaterial({ color: '#2b6cb0', roughness: 0.72 })),
    paintWhite:  reg(new THREE.MeshStandardMaterial({ color: '#f0f2f4', roughness: 0.72 })),
    stepStone:   reg(new THREE.MeshStandardMaterial({ color: '#dcd5c8', roughness: 0.86 })),
    hydrantRed:  reg(new THREE.MeshStandardMaterial({ color: '#c92626', roughness: 0.42, metalness: 0.25 })),
    carTire:     reg(new THREE.MeshStandardMaterial({ color: '#1b1e22', roughness: 0.88 })),
    carBody1:    reg(new THREE.MeshStandardMaterial({ color: '#d8dee4', roughness: 0.32, metalness: 0.45 })),
    carBody2:    reg(new THREE.MeshStandardMaterial({ color: '#2e4a6b', roughness: 0.30, metalness: 0.52 })),
    carBody3:    reg(new THREE.MeshStandardMaterial({ color: '#8f2930', roughness: 0.32, metalness: 0.48 })),
    carBody4:    reg(new THREE.MeshStandardMaterial({ color: '#586068', roughness: 0.30, metalness: 0.55 })),
  };

  // Packs PBR Poliigon neutralisés + shader micro-relief/AO GTA 6 sur façades, pierre & sols
  for (const [mat, tint] of [
    [M.white, '#f4f0e8'], [M.offWhite, '#ece6db'], [M.paleYellow, '#efe2be'],
    [M.cream, '#e8dac2'], [M.sand, '#dec8a4'], [M.salmon, '#d9987e'], [M.palePink, '#ede0d9'],
  ]) {
    applyPoliigonPbr(mat, 'stucco', { repeat: [4.5, 2.5], maxAniso, normalScale: 0.34, tint, roughness: 0.92, trackArr: owned });
    enhanceGameWallMaterial(mat, { grain: 0.12, mottle: 0.18, streaks: 0.20, underAo: 0.38, bump: 0.14, key: 'rue-stucco' });
  }
  applyPoliigonPbr(M.brickRed, 'brick', { repeat: [2.0, 2.0], maxAniso, normalScale: 0.82, tint: '#ffffff', roughness: 0.92, trackArr: owned });
  applyPoliigonPbr(M.woodDark, 'wood_shingle', { repeat: [3.0, 2.0], maxAniso, normalScale: 0.72, tint: '#805a3e', roughness: 0.88, trackArr: owned });
  applyPoliigonPbr(M.woodLight, 'wood_shingle', { repeat: [2.5, 2.0], maxAniso, normalScale: 0.65, tint: '#caa074', roughness: 0.86, trackArr: owned });
  applyPoliigonPbr(M.deckWood, 'wood_shingle', { repeat: [4.0, 2.0], maxAniso, normalScale: 0.62, tint: '#d4ae84', roughness: 0.86, trackArr: owned });
  applyPoliigonPbr(M.stepStone, 'concrete_wall', { repeat: [3.5, 1.5], maxAniso, normalScale: 0.48, tint: '#dbd4c6', roughness: 0.88, trackArr: owned });
  enhanceGameWallMaterial(M.stepStone, { grain: 0.12, mottle: 0.16, streaks: 0.14, underAo: 0.32, bump: 0.14, key: 'rue-stone' });
  applyPoliigonPbr(M.ironWhite, 'zinc', { repeat: [1.5, 1.5], maxAniso, normalScale: 0.36, tint: '#f6f8fa', roughness: 0.48, trackArr: owned });
  applyPoliigonPbr(M.zincGutter, 'steel_galva', { repeat: [4.0, 0.5], maxAniso, normalScale: 0.36, tint: '#d4dae0', roughness: 0.46, trackArr: owned });
  applyPoliigonPbr(M.lawn, 'gt:lawn_meadow', { repeat: [3.0, 3.0], maxAniso, normalScale: 0.72, tint: '#eef2e2', roughness: 0.96, trackArr: owned });
  enhanceGameGroundMaterial(M.lawn, { key: 'rue-lawn' });
  applyPoliigonPbr(M.gravel, 'gt:gravel_verge', { repeat: [3.0, 3.0], maxAniso, normalScale: 0.82, tint: '#f2e9d8', roughness: 0.96, trackArr: owned });
  enhanceGameWallMaterial(M.gravel, { grain: 0.08, mottle: 0.10, streaks: 0.0, underAo: 0.10, bump: 0.08, key: 'rue-gravel' });
  applyPoliigonPbr(M.paving, 'gt:plaza_cobble', { repeat: [3.0, 3.0], maxAniso, normalScale: 0.88, tint: '#f4eee2', roughness: 0.96, trackArr: owned });
  enhanceGameWallMaterial(M.paving, { grain: 0.07, mottle: 0.10, streaks: 0.02, underAo: 0.12, bump: 0.08, key: 'rue-paving' });
  applyPoliigonPbr(M.parkingBit, 'gt:weathered_tarmac', { repeat: [4.0, 4.0], maxAniso, normalScale: 0.72, tint: '#cfd4dc', roughness: 0.94, trackArr: owned });
  applyPoliigonPbr(M.roadGrey, 'gt:weathered_tarmac', { repeat: [4.0, 4.0], maxAniso, normalScale: 0.72, tint: '#bfc4cc', roughness: 0.94, trackArr: owned });
  applyPoliigonPbr(M.cyclePath, 'concrete_floor', { repeat: [6.0, 2.0], maxAniso, normalScale: 0.45, tint: '#b5afa4', roughness: 0.90, trackArr: owned });
  applyPoliigonPbr(M.ironBlack, 'metal_painted', { repeat: [1.5, 1.5], maxAniso, normalScale: 0.34, tint: '#2c343d', roughness: 0.50, trackArr: owned });

  const unitBox = reg(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = reg(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
  const aoPlaneGeo = reg(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const groundAoMat = getSharedGroundAoMaterial();
  const addAoPad = (g, w, d, x, z, y = 0.045) => {
    const ao = new THREE.Mesh(aoPlaneGeo, groundAoMat);
    ao.scale.set(w, 1, d);
    ao.position.set(x, y, z);
    ao.matrixAutoUpdate = false;
    ao.updateMatrix();
    g.add(ao);
    return ao;
  };
  const placed = [];
  const colliders = [];
  const addLocalCollider = (g, lx, lz, r, kind = 'pole') => {
    const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
    colliders.push({ x: g.position.x + lx * c + lz * s, z: g.position.z - lx * s + lz * c, r, kind });
  };

  const addBox = (g, w, h, d, mat, x, y, z, cast = true) => {
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    g.add(m);
    return m;
  };

  /** Vraie toiture landaise 4 pentes à faîtage horizontal + corniche pierre moulurée + gouttières & descentes EP zinc. */
  const addHippedRoof = (g, w, d, yBase, peakH = 1.65, { chimney = true } = {}) => {
    const rw = w + 0.76, rd = d + 0.76;
    // Corniche pierre moulurée + ombre d'avant-toit + sous-face débord + gouttières zinc
    addBox(g, w + 0.34, 0.16, d + 0.34, M.stepStone, 0, yBase - 0.08, 0, false);
    addBox(g, rw, 0.14, rd, M.white, 0, yBase + 0.05, 0, false);
    addBox(g, rw + 0.06, 0.10, 0.08, M.zincGutter, 0, yBase + 0.06, rd * 0.5 + 0.02, false);
    addBox(g, rw + 0.06, 0.10, 0.08, M.zincGutter, 0, yBase + 0.06, -rd * 0.5 - 0.02, false);
    // Descentes d'eaux pluviales zinc aux angles avant avec colliers
    for (const sx of [-1, 1]) {
      const dx = sx * (w * 0.5 + 0.05), dz = d * 0.5 + 0.05;
      addBox(g, 0.085, yBase, 0.085, M.zincGutter, dx, yBase * 0.5, dz);
      for (const cy of [1.2, yBase - 0.9]) {
        if (cy < yBase - 0.2) addBox(g, 0.12, 0.06, 0.12, M.ironBlack, dx, cy, dz, false);
      }
    }

    const rGeo = reg(buildHippedRoofGeo(rw, rd, peakH));
    const roof = new THREE.Mesh(rGeo, matRoof);
    roof.position.set(0, yBase + 0.11, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    // Tuiles faîtières sur l'arête supérieure
    const rLen = Math.max(0.5, Math.abs(rw - rd));
    if (rw >= rd) {
      addBox(g, rLen + 0.25, 0.16, 0.22, matRidge, 0, yBase + peakH + 0.12, 0, false);
    } else {
      addBox(g, 0.22, 0.16, rLen + 0.25, matRidge, 0, yBase + peakH + 0.12, 0, false);
    }
    if (chimney) {
      const cx = rw * 0.22, cz = -rd * 0.14;
      addBox(g, 0.62, 1.18, 0.62, M.offWhite, cx, yBase + peakH * 0.72 + 0.35, cz);
      addBox(g, 0.76, 0.12, 0.76, M.stepStone, cx, yBase + peakH * 0.72 + 0.98, cz, false);
    }
  };

  /** Détails urbains réalistes (climatiseur mural avec grille ventilateur, gaine électrique & coffret compteur). */
  const addFacadeGreebles = (g, w, d, h, { acSide = 1 } = {}) => {
    const sx = acSide * (w * 0.5 + 0.17);
    const acY = Math.min(h - 0.75, 2.85);
    const acZ = -d * 0.18;
    // Groupe climatiseur extérieur + équerres + ventilateur sombre
    addBox(g, 0.34, 0.58, 0.84, M.zincGutter, sx, acY, acZ);
    addBox(g, 0.06, 0.42, 0.44, M.ironBlack, sx + acSide * 0.16, acY, acZ - 0.12, false);
    addBox(g, 0.06, 0.42, 0.18, M.ironBlack, sx + acSide * 0.16, acY, acZ + 0.24, false);
    for (const bz of [-0.30, 0.30]) addBox(g, 0.36, 0.06, 0.06, M.ironBlack, sx - acSide * 0.02, acY - 0.32, acZ + bz, false);
    // Gaine technique verticale + coffret électrique
    const cdZ = acZ + 0.52;
    addBox(g, 0.06, acY, 0.06, M.zincGutter, sx - acSide * 0.14, acY * 0.5, cdZ, false);
    addBox(g, 0.16, 0.58, 0.42, M.stepStone, sx - acSide * 0.10, 1.35, cdZ + 0.42);
  };

  /** Vraie toiture 2 pentes avec pignons maçonnés ou bois. */
  const addGableRoof = (g, w, d, yBase, peakH = 1.85, gableMat = M.offWhite) => {
    const rw = w + 0.72, rd = d + 0.72;
    addBox(g, rw, 0.12, rd, M.white, 0, yBase + 0.04, 0, false);
    const { roofGeo, gableGeo } = buildGableRoofGeos(rw, rd, peakH);
    reg(roofGeo); reg(gableGeo);
    const roof = new THREE.Mesh(roofGeo, matRoof);
    roof.position.set(0, yBase + 0.10, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);
    const gable = new THREE.Mesh(gableGeo, gableMat);
    gable.position.set(0, yBase + 0.08, 0);
    gable.castShadow = true;
    gable.receiveShadow = true;
    g.add(gable);
    addBox(g, rw + 0.08, 0.16, 0.22, matRidge, 0, yBase + peakH + 0.11, 0, false);
  };

  /** Fenêtre / porte complète avec tableau ombragé profond, linteau, appui pierre, croisillon, volets à persiennes & marches. */
  const addOpening = (g, x, y, z, rotY, ww, wh, isDoor, shutterMat, archedTop = false) => {
    const og = new THREE.Group();
    og.position.set(x, y, z);
    og.rotation.y = rotY;
    // Tableau ombragé profond + encadrement blanc + linteau pierre saillant + clé de voûte
    addBox(og, ww + 0.08, wh + 0.06, 0.06, M.ironBlack, 0, 0, 0.01, false);
    addBox(og, ww + 0.22, wh + 0.18, 0.045, M.white, 0, 0, 0.018, false);
    addBox(og, ww + 0.32, 0.14, 0.14, M.stepStone, 0, wh * 0.5 + 0.09, 0.055, false);
    addBox(og, 0.16, 0.19, 0.16, M.stepStone, 0, wh * 0.5 + 0.09, 0.062, false);
    if (!isDoor) addBox(og, ww + 0.32, 0.10, 0.17, M.stepStone, 0, -wh * 0.5 - 0.06, 0.065, false);
    // Vitre parallaxe ou porte bois moulurée vitrée + marches d'entrée & luminaire
    addBox(og, ww, wh, 0.06, isDoor ? M.doorWood : M.glass, 0, 0, 0.028, false);
    if (isDoor) {
      addBox(og, ww + 0.42, 0.12, 0.46, M.stepStone, 0, -wh * 0.5 + 0.02, 0.22, false);
      addBox(og, ww + 0.54, 0.07, 0.68, M.stepStone, 0, -wh * 0.5 - 0.05, 0.32, false);
      addBox(og, 0.22, 0.12, 0.14, M.ironBlack, 0, wh * 0.5 + 0.26, 0.08, false);
    } else {
      addBox(og, 0.05, wh, 0.075, M.white, 0, 0, 0.036, false);
      addBox(og, ww, 0.05, 0.075, M.white, 0, 0.08, 0.036, false);
      addBox(og, ww + 0.02, 0.04, 0.075, M.white, 0, -wh * 0.5 + 0.03, 0.036, false);
    }
    if (!isDoor && shutterMat) {
      const sw = Math.min(0.48, ww * 0.45);
      for (const sgn of [-1, 1]) {
        const sx = sgn * (ww * 0.5 + sw * 0.5 + 0.06);
        addBox(og, sw, wh, 0.065, shutterMat, sx, 0, 0.055, false);
        addBox(og, sw * 0.55, 0.035, 0.072, M.ironBlack, sx - sgn * sw * 0.20,  wh * 0.35, 0.058, false);
        addBox(og, sw * 0.55, 0.035, 0.072, M.ironBlack, sx - sgn * sw * 0.20, -wh * 0.35, 0.058, false);
      }
    }
    if (archedTop) {
      addBox(og, 0.86, 0.50, 0.08, M.stepStone, 0, wh * 0.5 + 0.38, 0.03, false);
      addBox(og, 0.62, 0.32, 0.08, M.glass, 0, wh * 0.5 + 0.38, 0.045, false);
    }
    g.add(og);
  };

  /** Applique ouvertures, volets, chaînes d'angle pierre, garde-corps fer forgé & équipements techniques sur les 4 façades. */
  const addFacadeWindows = (g, w, d, floors, floorH, shutterMat, {
    hasDoor = true, archedTop = false, front = true, sides = true, back = true, floorBand = true,
  } = {}) => {
    const totalH = floors * floorH;
    if (floorBand && floors >= 2) {
      for (let fl = 1; fl < floors; fl++) {
        addBox(g, w + 0.22, 0.18, d + 0.22, M.stepStone, 0, fl * floorH, 0, false);
      }
    }
    if (floors >= 2) {
      // Chaînes d'angle en pierre de taille sur les 4 arêtes
      const qCount = Math.min(9, Math.floor((totalH - 0.5) / 0.58));
      for (let qi = 0; qi < qCount; qi++) {
        const qy = 0.62 + qi * 0.58;
        const longX = qi % 2 === 0;
        const qw = longX ? 0.44 : 0.28, qd = longX ? 0.28 : 0.44;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          addBox(g, qw, 0.24, qd, M.stepStone, sx * (w * 0.5 - qw * 0.42), qy, sz * (d * 0.5 - qd * 0.42), false);
        }
      }
    }
    // Façade principale (+Z) et façade jardin (-Z)
    const cols = Math.max(2, Math.min(7, Math.round(w / 3.0)));
    const span = Math.max(1.8, w - 2.4);
    for (let fl = 0; fl < floors; fl++) {
      const wy = fl * floorH + (fl === 0 ? 1.50 : 1.48);
      for (let c = 0; c < cols; c++) {
        const wx = cols === 1 ? 0 : -span * 0.5 + (c / (cols - 1)) * span;
        const isDoor = hasDoor && fl === 0 && c === Math.floor(cols / 2);
        const wh = isDoor ? 2.15 : 1.32;
        const ww = isDoor ? 1.12 : 1.04;
        const cy = isDoor ? 1.08 : wy;
        if (front) {
          addOpening(g, wx, cy, d * 0.5 + 0.02, 0, ww, wh, isDoor, shutterMat, archedTop && fl === floors - 1 && c === Math.floor(cols / 2));
          if (fl >= 1 && floors >= 2 && c === Math.floor(cols / 2)) {
            addBox(g, ww + 0.16, 0.06, 0.18, M.ironBlack, wx, wy - wh * 0.5 + 0.02, d * 0.5 + 0.11, false);
            addBox(g, ww + 0.16, 0.05, 0.05, M.ironBlack, wx, wy - wh * 0.5 + 0.34, d * 0.5 + 0.18, false);
          }
        }
        if (back && (c % 2 === 0 || cols <= 3)) {
          const isGardenDoor = fl === 0 && c === Math.floor(cols / 2);
          addOpening(g, wx, isGardenDoor ? 1.08 : wy, -d * 0.5 - 0.02, Math.PI, isGardenDoor ? 1.45 : 1.02, isGardenDoor ? 2.12 : 1.28, isGardenDoor, shutterMat);
        }
      }
    }
    // Pignons latéraux (-X et +X) pour zéro façade aveugle en vue aérienne ou rasante
    if (sides && d >= 6.5) {
      const sCols = Math.max(1, Math.min(3, Math.round(d / 4.2)));
      const sSpan = Math.max(1.6, d - 3.2);
      for (let fl = 0; fl < floors; fl++) {
        const wy = fl * floorH + (fl === 0 ? 1.50 : 1.48);
        for (let c = 0; c < sCols; c++) {
          const wz = sCols === 1 ? 0 : -sSpan * 0.5 + (c / (sCols - 1)) * sSpan;
          addOpening(g, -w * 0.5 - 0.02, wy, wz, -Math.PI * 0.5, 0.98, 1.26, false, shutterMat);
          addOpening(g,  w * 0.5 + 0.02, wy, wz,  Math.PI * 0.5, 0.98, 1.26, false, shutterMat);
        }
      }
      addFacadeGreebles(g, w, d, totalH, { acSide: (Math.round(w) % 2 === 0) ? 1 : -1 });
    }
  };

  /** Aménage un jardin landais réaliste autour d'une maison (pelouse, allée gravier/pavée, haies, massifs). */
  const addGardenPlot = (g, w, d, {
    frontD = 3.2, backD = 5.5, sidePad = 3.0, pathX = 0,
    fenceFront = false, fenceH = 0.85, hedgeBack = true, hedgeSides = true,
    flowers = true, pavedFront = false,
  } = {}) => {
    const plotW = w + sidePad * 2;
    const plotD = d + frontD + backD;
    const plotCZ = (frontD - backD) * 0.5;
    // Pelouse de parcelle légèrement relevée (+0.03 m)
    addBox(g, plotW, 0.06, plotD, M.lawn, 0, 0.02, plotCZ, false);
    // Allée gravillonnée ou pavée vers la porte / rue
    if (frontD > 0.6) {
      addBox(g, pavedFront ? w + 1.4 : 2.2, 0.08, frontD + 0.6, pavedFront ? M.paving : M.gravel, pathX, 0.03, d * 0.5 + frontD * 0.5, false);
    }
    // Haies taillées en fond & côtés de parcelle (+ ombre AO au pied)
    if (hedgeBack && backD > 1.0) {
      addBox(g, plotW - 0.4, 1.35, 0.85, M.hedge, 0, 0.68, -d * 0.5 - backD + 0.45);
      addAoPad(g, plotW + 0.6, 1.9, 0, -d * 0.5 - backD + 0.45, 0.052);
    }
    if (hedgeSides && sidePad > 1.2) {
      addBox(g, 0.75, 1.20, plotD - 1.2, M.hedge, -plotW * 0.5 + 0.4, 0.60, plotCZ);
      addBox(g, 0.75, 1.20, plotD - 1.2, M.hedge,  plotW * 0.5 - 0.4, 0.60, plotCZ);
      addAoPad(g, 1.85, plotD - 0.4, -plotW * 0.5 + 0.4, plotCZ, 0.052);
      addAoPad(g, 1.85, plotD - 0.4,  plotW * 0.5 - 0.4, plotCZ, 0.052);
    }
    // Muret bas + chaperon pierre + grille noire en limite de trottoir
    if (fenceFront && frontD > 1.0) {
      const fz = d * 0.5 + frontD - 0.25;
      addBox(g, plotW - 0.2, fenceH, 0.24, M.offWhite, 0, fenceH * 0.5, fz);
      addBox(g, plotW - 0.1, 0.08, 0.30, M.stepStone, 0, fenceH + 0.04, fz, false);
      addBox(g, plotW - 0.3, 0.55, 0.06, M.ironBlack, 0, fenceH + 0.34, fz, false);
      // Piliers de portail encadrant l'allée
      for (const sx of [-1.25, 1.25]) {
        addBox(g, 0.42, fenceH + 0.72, 0.42, M.stepStone, pathX + sx, (fenceH + 0.72) * 0.5, fz);
      }
    }
    // Massifs fleuris & bacs paysagers structurés côté façade (plus de blocs nus)
    if (flowers) {
      for (const [px, matF] of [[-w * 0.34, M.hedgePhot], [w * 0.34, M.flowerBed]]) {
        const pz = d * 0.5 + 0.72;
        addBox(g, 1.95, 0.28, 0.88, M.stepStone, px, 0.14, pz);
        addBox(g, 1.72, 0.42, 0.66, matF, px, 0.42, pz);
        addBox(g, 1.10, 0.24, 0.48, M.hedge, px + 0.18, 0.62, pz - 0.04);
      }
    }
  };

  /** Collecteur de vraies voitures stationnées pour animer les parkings de la rue (instancing LOD1 réel). */
  const parkedCarSpecs = [];
  const _carWorldPos = new THREE.Vector3();
  const addParkedCar = (g, x, z, rotY, bodyMat) => {
    parkedCarSpecs.push({
      g,
      lx: x,
      ly: 0.08,
      lz: z,
      lry: rotY,
      color: bodyMat?.color ? bodyMat.color.getHex() : 0xd8dee4,
    });
  };

  /** Parking public aménagé avec bitume PBR, places marquées en blanc, bordures béton, haies & voitures. */
  const addParkingBay = (wx, wz, yaw, w, d, stalls = 5, cars = [0, 2, 4]) => {
    const pg = new THREE.Group();
    pg.position.set(wx, 0, wz);
    pg.rotation.y = yaw;
    // Bitume PBR + bordures périphériques béton
    addBox(pg, w, 0.09, d, M.parkingBit, 0, 0.045, 0, false);
    addBox(pg, w + 0.35, 0.16, 0.22, M.stepStone, 0, 0.08, -d * 0.5 - 0.08, false);
    addBox(pg, 0.22, 0.16, d + 0.2, M.stepStone, -w * 0.5 - 0.08, 0.08, 0, false);
    addBox(pg, 0.22, 0.16, d + 0.2, M.stepStone,  w * 0.5 + 0.08, 0.08, 0, false);
    // Haie basse au fond du parking
    addBox(pg, w - 0.4, 0.95, 0.72, M.hedge, 0, 0.48, -d * 0.5 - 0.55);
    // Marquages blancs de places (2.5 m de large) + butées de roue
    const step = w / stalls;
    for (let i = 0; i <= stalls; i++) {
      const lx = -w * 0.5 + i * step;
      addBox(pg, 0.10, 0.02, Math.min(5.0, d * 0.62), M.paintWhite, lx, 0.10, -d * 0.5 + Math.min(2.6, d * 0.34), false);
    }
    const carMats = [M.carBody1, M.carBody2, M.carBody3, M.carBody4];
    for (const idx of cars) {
      if (idx < stalls) {
        const cx = -w * 0.5 + (idx + 0.5) * step;
        addParkedCar(pg, cx, -d * 0.5 + 2.55, (idx % 2 === 0 ? 0.03 : Math.PI - 0.03), carMats[idx % carMats.length]);
      }
    }
    root.add(pg);
    placed.push({ obj: pg, x: wx, z: wz, yOff: 0.01 });
  };

  const addShopSign = (g, w, h, x, y, z, text, bgHex, fgHex, sub = '') => {
    const tex = reg(makeSignTex(text, bgHex, fgHex, sub));
    const mat = reg(new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.12,
      roughness: 0.32,
      metalness: 0.06,
    }));
    emissiveSigns.push(mat);
    // Caisson cadre aluminium anthracite 3D + rampe lumineuse LED au-dessus
    addBox(g, w + 0.16, h + 0.16, 0.15, M.ironBlack, x, y, z - 0.02);
    addBox(g, w * 0.86, 0.055, 0.10, M.ironBlack, x, y + h * 0.5 + 0.15, z + 0.16, false);
    for (const bx of [-w * 0.30, w * 0.30]) {
      addBox(g, 0.045, 0.045, 0.22, M.ironBlack, x + bx, y + h * 0.5 + 0.12, z + 0.08, false);
    }
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, 0.10);
    m.position.set(x, y, z + 0.02);
    m.castShadow = false;
    g.add(m);
  };

  const makeBuilding = (x, z, yaw, w, d, fn) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    addAoPad(g, w + 2.4, d + 2.4, 0, 0, 0.045);
    addBox(g, w + 0.36, 0.85, d + 0.36, matPlinth, 0, -0.40, 0, false);
    addBox(g, w + 0.16, 0.52, d + 0.16, M.stepStone, 0, 0.26, 0, false);
    fn(g, w, d);
    root.add(g);
    placed.push({ obj: g, x, z, yOff: 0.02 });
    return g;
  };

  // =========================================================================
  // CÔTÉ GAUCHE (Nord-Ouest, de la Pharmacie vers l'Église Saint-Sauveur)
  // =========================================================================

  // 1. N°65 : Maison R+1 jaune pâle, volets bleu ciel, terrasse sur piliers & jardin clos
  makeBuilding(4973.3, -362.9, YAW_LEFT, 10.6, 9.6, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.7, backD: 5.0, sidePad: 2.8, pathX: 2.2, fenceFront: true, fenceH: 0.82 });
    addBox(g, w, 5.7, d, M.paleYellow, 0, 2.85, 0);
    for (const sx of [-w * 0.5, w * 0.5]) {
      addBox(g, 0.32, 5.7, 0.32, M.white, sx, 2.85,  d * 0.5, false);
      addBox(g, 0.32, 5.7, 0.32, M.white, sx, 2.85, -d * 0.5, false);
    }
    addHippedRoof(g, w, d, 5.7, 1.55);
    addFacadeWindows(g, w, d, 2, 2.80, M.shBlue);
    // Terrasse surélevée + piliers + garde-corps noir
    addBox(g, w * 0.55, 0.18, 2.0, M.white, -1.2, 2.72, d * 0.5 + 1.0);
    for (const px of [-3.6, -1.2, 1.2]) addBox(g, 0.24, 2.7, 0.24, M.white, px, 1.35, d * 0.5 + 1.88);
    addBox(g, w * 0.55, 0.85, 0.08, M.ironBlack, -1.2, 3.22, d * 0.5 + 1.95, false);
  });

  // 2. N°66 : Maison R+1 blanche, volets bordeaux, muret pierre & jardin fleuri
  makeBuilding(4994.2, -384.7, YAW_LEFT, 15.0, 10.2, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.5, backD: 5.5, sidePad: 2.8, pathX: -0.9, fenceFront: true, fenceH: 0.88 });
    addBox(g, w, 5.7, d, M.offWhite, 0, 2.85, 0);
    addHippedRoof(g, w, d, 5.7, 1.72);
    addFacadeWindows(g, w, d, 2, 2.80, M.shBurgundy);
    addBox(g, 1.8, 1.42, 0.08, M.ironBlack, -0.9, 0.78, d * 0.5 + 2.25, false);
  });

  // 3. N°103 : Maison R+1 crème, lucarne centrale + volets bleu ciel + marquise bleue
  makeBuilding(5008.6, -400.9, YAW_LEFT, 11.6, 9.6, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.3, backD: 5.0, sidePad: 2.5, fenceFront: true, fenceH: 0.76 });
    addBox(g, w, 5.7, d, M.cream, 0, 2.85, 0);
    addHippedRoof(g, w, d, 5.7, 1.68);
    addFacadeWindows(g, w, d, 2, 2.80, M.shBlue);
    // Lucarne centrale + marquise bleue
    addBox(g, 2.2, 1.32, 1.4, M.cream, 0, 6.15, d * 0.5 - 0.85);
    addBox(g, 1.0, 0.95, 0.08, M.glass, 0, 6.15, d * 0.5 - 0.13, false);
    addBox(g, 2.4, 0.14, 1.6, M.shBlue, 0, 6.84, d * 0.5 - 0.85, false);
    addBox(g, 2.4, 0.10, 1.2, M.shBlue, 0, 2.42, d * 0.5 + 0.6, false);
  });

  // 4. N°115 : Maison R+1 beige landaise, volets vert foncé & jardin arboré
  makeBuilding(5022.3, -414.2, YAW_LEFT, 11.8, 10.2, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.6, backD: 5.2, sidePad: 2.6, fenceFront: false });
    addBox(g, w, 5.6, d, M.sand, 0, 2.8, 0);
    addHippedRoof(g, w, d, 5.6, 1.62);
    addFacadeWindows(g, w, d, 2, 2.75, M.shGreen);
  });

  // 5. Avant N°151 : Maison landaise R+0 crème, volets brique & 2 cheminées
  makeBuilding(5037.3, -427.2, YAW_LEFT, 10.2, 9.0, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.8, backD: 4.8, sidePad: 2.6, fenceFront: false });
    addBox(g, w, 3.2, d, M.cream, 0, 1.6, 0);
    addHippedRoof(g, w, d, 3.2, 1.55, { chimney: false });
    addFacadeWindows(g, w, d, 1, 3.0, M.brickRed);
    for (const cx of [-2.4, 2.6]) {
      addBox(g, 0.56, 1.35, 0.56, M.brickRed, cx, 4.75, 0.3);
      addBox(g, 0.68, 0.10, 0.68, M.stepStone, cx, 5.45, 0.3, false);
    }
  });

  // 6. N°151-155 : Commerce R+1 bardage bois brun à l'étage + RDC crépi + auvent tuiles "DAMES"
  makeBuilding(5057.0, -449.1, YAW_LEFT, 12.6, 10.4, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.4, backD: 4.5, sidePad: 2.2, pavedFront: true, flowers: false });
    addBox(g, w, 3.1, d, M.cream, 0, 1.55, 0);
    addBox(g, w + 0.12, 2.85, d + 0.12, M.woodDark, 0, 4.52, 0);
    addGableRoof(g, w, d, 5.95, 1.85, M.woodDark);
    addFacadeWindows(g, w, d, 1, 3.0, null, { hasDoor: false, floorBand: false });
    for (const wx of [-3.6, 0, 3.6]) {
      addOpening(g, wx, 4.62,  d * 0.5 + 0.08, 0, 1.08, 1.02, false, null);
      addOpening(g, wx, 4.62, -d * 0.5 - 0.08, Math.PI, 1.08, 1.02, false, null);
    }
    addBox(g, w * 0.80, 0.16, 1.85, matRoof, 0, 2.95, d * 0.5 + 0.90);
    for (const px of [-w * 0.36, w * 0.36]) addBox(g, 0.14, 2.85, 0.14, M.woodDark, px, 1.42, d * 0.5 + 1.65);
    addShopSign(g, 4.6, 0.62, 0, 2.62, d * 0.5 + 1.78, 'DAMES', '#6e1b29', '#fef2f2');
  });

  // 7. N°183-199 : Maison R+1 blanche à volets vert foncé derrière parking & haie taillée
  makeBuilding(5088.2, -477.7, YAW_LEFT, 10.8, 10.0, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 3.5, backD: 4.5, sidePad: 2.4, hedgeFront: false });
    addBox(g, w, 5.9, d, M.offWhite, 0, 2.95, 0);
    addHippedRoof(g, w, d, 5.9, 1.65);
    addFacadeWindows(g, w, d, 2, 2.90, M.shGreen);
  });

  // 8. N°201 : Annexe paroissiale moderne R+0 crépi clair, bandeau vert & GRANDE CROIX BLANCHE
  makeBuilding(5098.0, -495.2, YAW_LEFT, 14.2, 5.8, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.2, backD: 3.0, sidePad: 2.0, pavedFront: true, flowers: false });
    addBox(g, w, 3.35, d, M.offWhite, 0, 1.68, 0);
    addBox(g, w + 0.7, 0.24, d + 1.1, M.offWhite, 0, 3.45, 0.35);
    addBox(g, w + 0.74, 0.12, d + 1.14, M.shGreen, 0, 3.60, 0.35, false);
    for (const wx of [-2.8, 0.2, 3.2]) {
      addBox(g, 2.2, 1.75, 0.08, M.shGreen, wx, 1.85, d * 0.5 + 0.02, false);
      addBox(g, 1.95, 1.50, 0.10, M.glass, wx, 1.85, d * 0.5 + 0.04, false);
      addOpening(g, wx, 1.85, -d * 0.5 - 0.02, Math.PI, 1.5, 1.25, false, null);
    }
    addBox(g, 0.28, 3.25, 0.28, M.white, -5.2, 1.65, d * 0.5 + 0.75);
    addBox(g, 1.95, 0.26, 0.26, M.white, -5.2, 2.45, d * 0.5 + 0.75);
  });

  // =========================================================================
  // CÔTÉ DROIT (Sud-Est, de la Pharmacie vers l'Église Saint-Sauveur)
  // (N°24 [49716,-3183] est déjà modélisé dans sanguinetCenter.js sans doublon)
  // =========================================================================

  // 10. Immeuble R+2 "HOME 40" (fidèle Street View mars 2025 : toit 2 pentes, crépi ocre-sable,
  //     4 piliers chaînages brique rouge/blanc, 2 travées de loggias à garde-corps anthracite,
  //     porche couvert à droite, bandeaux blancs sur pignon aveugle & enseignes rouges HOME 40)
  makeBuilding(4992.8, -335.6, YAW_RIGHT, 14.4, 10.6, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.2, backD: 4.2, sidePad: 1.0, pavedFront: true, flowers: false, hedgeSides: false });
    const H = 8.7;
    // Corps principal ocre-sable + pignon 2 pentes (pente douce landaise)
    addBox(g, w, H, d, M.sand, 0, H * 0.5, 0);
    addGableRoof(g, w, d, H, 1.75, M.sand);
    // Bandeaux blancs horizontaux continus (façade + pignons)
    for (const by of [2.95, 5.85]) addBox(g, w + 0.14, 0.16, d + 0.14, M.white, 0, by, 0, false);

    // 4 piliers verticaux à chaînages alternés brique rouge / pierre blanche sur la façade rue (+Z)
    const quoinXs = [-w * 0.5 + 0.22, -1.65, 1.85, w * 0.5 - 0.22];
    for (const qx of quoinXs) {
      for (let q = 0; q < 14; q++) {
        addBox(g, 0.44, 0.54, 0.20, q % 2 === 0 ? M.brickRed : M.white, qx, 0.34 + q * 0.61, d * 0.5 + 0.04, false);
      }
    }
    // Retour d'angle brique/blanc sur le pignon droit & gauche
    for (const sx of [-w * 0.5 - 0.02, w * 0.5 + 0.02]) {
      for (let q = 0; q < 14; q++) {
        addBox(g, 0.14, 0.54, 0.44, q % 2 === 0 ? M.brickRed : M.white, sx, 0.34 + q * 0.61, d * 0.5 - 0.20, false);
      }
    }

    // 2 travées de loggias profondes (gauche & centre-droit) aux étages R+1 et R+2
    for (const [bx, bw] of [[-4.15, 4.2], [0.10, 2.8]]) {
      for (const fy of [3.05, 5.95]) {
        // Fond de loggia ombragé + porte-fenêtre vitrée
        addBox(g, bw, 2.55, 0.35, M.woodDark, bx, fy + 1.32, d * 0.5 - 0.05, false);
        addBox(g, bw - 0.5, 2.15, 0.10, M.glass, bx, fy + 1.15, d * 0.5 + 0.08, false);
        // Dalle de balcon + garde-corps blanc plein en partie basse + lisses anthracite
        addBox(g, bw + 0.12, 0.16, 0.95, M.white, bx, fy + 0.06, d * 0.5 + 0.42, false);
        addBox(g, bw + 0.08, 0.52, 0.10, M.white, bx, fy + 0.38, d * 0.5 + 0.86, false);
        addBox(g, bw + 0.08, 0.07, 0.06, M.ironBlack, bx, fy + 0.98, d * 0.5 + 0.86, false);
        addBox(g, bw + 0.08, 0.05, 0.05, M.ironBlack, bx, fy + 0.78, d * 0.5 + 0.86, false);
      }
    }

    // Colonnes de fenêtres verticales étroites encadrées de blanc (entre loggias + droite)
    for (const wx of [-1.65, 3.65, 5.65]) {
      for (const wy of [4.45, 7.30]) {
        addOpening(g, wx, wy, d * 0.5 + 0.03, 0, 1.05, 1.95, false, null);
      }
    }

    // RDC : vitrines commerciales + meneaux aluminium + allège pierre + brise-soleil + enseignes HOME 40 + porche
    addBox(g, 8.6, 0.46, 0.18, M.stepStone, -2.1, 0.23, d * 0.5 + 0.07, false);
    addBox(g, 8.6, 2.15, 0.14, M.shopGlass, -2.1, 1.50, d * 0.5 + 0.05, false);
    for (const mx of [-6.35, -4.2, -2.1, 0.0, 2.15]) {
      addBox(g, 0.08, 2.55, 0.18, M.ironBlack, mx, 1.30, d * 0.5 + 0.07, false);
    }
    addBox(g, 4.4, 0.85, 0.18, M.ironBlack, -4.1, 2.25, d * 0.5 + 0.12, false); // brise-soleil lames
    addShopSign(g, 2.2, 0.78, 0.65, 2.25, d * 0.5 + 0.16, 'HOME 40', '#b91c1c', '#ffffff');
    addShopSign(g, 1.8, 0.64, -6.1, 2.22, d * 0.5 + 0.16, 'HOME 40', '#b91c1c', '#ffffff');
    // Porche couvert profond à droite (entrée parking/immeuble)
    addBox(g, 3.4, 2.75, 0.55, M.ironBlack, 4.85, 1.38, d * 0.5 - 0.18, false);
    addBox(g, 1.6, 2.45, 0.08, M.doorWood, 5.55, 1.24, d * 0.5 - 0.42, false);
    addFacadeGreebles(g, w, d, 8.6, { acSide: 1 });

    // Façade arrière (-Z) percée proprement pour la vue 360° (pignons latéraux volontairement aveugles comme en vrai)
    addFacadeWindows(g, w, d, 3, 2.85, M.shGray, { hasDoor: false, front: false, sides: false, back: true, floorBand: false });
  });

  // 11. N°66 (voisin immédiat à gauche de HOME 40 sur Street View) : bardage bois patiné, pignon central & auvent tuiles
  makeBuilding(5003.4, -347.5, YAW_RIGHT, 10.6, 9.6, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.0, backD: 4.8, sidePad: 1.4, pavedFront: true, flowers: false });
    addBox(g, w, 6.2, d, M.woodLight, 0, 3.1, 0);
    addGableRoof(g, w, d, 6.2, 1.85, M.woodLight);
    // Pignon central saillant caractéristique en bois + fronton triangulaire
    addBox(g, 3.8, 7.2, 0.65, M.woodLight, 0, 3.6, d * 0.5 + 0.28);
    addBox(g, 4.3, 0.16, 1.1, matRoof, 0, 7.25, d * 0.5 + 0.35, false);
    // Long auvent tuiles canal sur la façade RDC
    addBox(g, w + 0.6, 0.16, 1.65, matRoof, 0, 2.95, d * 0.5 + 0.80);
    for (const px of [-4.2, -1.4, 1.4, 4.2]) addBox(g, 0.12, 2.85, 0.12, M.woodDark, px, 1.42, d * 0.5 + 1.50);
    addFacadeWindows(g, w, d, 2, 2.95, null, { hasDoor: true, floorBand: false });
  });

  // 12. N°91 : Commerce R+1 crème "SALLE de JEUX", volets vert foncé, auvent tuiles & terrasse bois
  makeBuilding(5021.2, -357.1, YAW_RIGHT, 11.2, 10.2, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 3.0, backD: 5.2, sidePad: 2.5, pavedFront: true, flowers: false });
    addBox(g, w, 5.9, d, M.cream, 0, 2.95, 0);
    addHippedRoof(g, w, d, 5.9, 1.62);
    addFacadeWindows(g, w, d, 2, 2.85, M.shGreen, { hasDoor: false });
    addBox(g, w - 0.8, 2.45, 0.14, M.shopGlass, 0, 1.28, d * 0.5 + 0.06, false);
    addBox(g, w, 0.16, 2.2, matRoof, 0, 2.85, d * 0.5 + 1.05);
    for (const px of [-w * 0.44, -w * 0.15, w * 0.15, w * 0.44]) {
      addBox(g, 0.14, 2.75, 0.14, M.bluePost, px, 1.4, d * 0.5 + 2.0);
    }
    addBox(g, w + 0.4, 0.18, 2.8, M.deckWood, 0, 0.09, d * 0.5 + 1.4, false);
    addShopSign(g, 4.8, 0.56, 0, 2.55, d * 0.5 + 2.08, 'SALLE de JEUX', '#1e3a5f', '#fef08a');
  });

  // 13. N°103 : Maison bourgeoise R+1 "LA POSTE" — rendu héros GTA 6 (marquise vitrée ferronnerie, SAS double vitré, DAB, boîte jaune & jardinières)
  makeBuilding(5044.0, -374.6, YAW_RIGHT, 15.6, 11.2, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 3.2, backD: 5.5, sidePad: 2.8, pavedFront: true, flowers: false });
    addBox(g, w, 6.2, d, M.white, 0, 3.1, 0);
    addHippedRoof(g, w, d, 6.2, 1.85);
    addFacadeWindows(g, w, d, 2, 2.95, M.shGray, { hasDoor: false });

    // Lucarne architecturale en pierre & joues zinc au centre de la toiture
    addBox(g, 2.6, 1.55, 1.75, M.stepStone, 0, 6.75, d * 0.5 - 0.85);
    addBox(g, 2.75, 1.48, 1.60, M.zincGutter, 0, 6.75, d * 0.5 - 0.90, false);
    addBox(g, 3.0, 0.18, 2.1, matRoof, 0, 7.62, d * 0.5 - 0.72);
    addBox(g, 1.24, 1.02, 0.10, M.ironBlack, 0, 6.72, d * 0.5 + 0.02, false);
    addBox(g, 1.10, 0.90, 0.12, M.glass, 0, 6.72, d * 0.5 + 0.04, false);
    addBox(g, 0.05, 0.90, 0.14, M.white, 0, 6.72, d * 0.5 + 0.05, false);

    // Sas d'entrée double vitré aluminium anthracite + imposte + 2 marches béton & rampe
    const entZ = d * 0.5;
    addBox(g, 2.65, 2.55, 0.16, M.ironBlack, 0, 1.32, entZ + 0.03, false);
    addBox(g, 2.20, 2.28, 0.12, M.shopGlass, 0, 1.24, entZ + 0.08, false);
    addBox(g, 0.08, 2.28, 0.16, M.ironBlack, 0, 1.24, entZ + 0.09, false);
    addBox(g, 2.40, 0.08, 0.16, M.ironBlack, 0, 2.15, entZ + 0.09, false);
    for (const bx of [-0.14, 0.14]) addBox(g, 0.04, 0.65, 0.06, M.zincGutter, bx, 1.12, entZ + 0.16, false);
    addBox(g, 3.4, 0.12, 0.78, M.stepStone, 0, 0.08, entZ + 0.38, false);
    addBox(g, 3.9, 0.06, 1.15, M.stepStone, 0, 0.02, entZ + 0.52, false);

    // Distributeur automatique DAB à gauche de l'entrée (cadre inox + écran rétroéclairé)
    addBox(g, 1.15, 1.48, 0.12, M.zincGutter, -2.55, 1.35, entZ + 0.04, false);
    addBox(g, 0.68, 0.52, 0.14, M.shopGlass, -2.55, 1.56, entZ + 0.06, false);
    addBox(g, 0.72, 0.10, 0.24, M.ironBlack, -2.55, 1.12, entZ + 0.10, false);

    // Boîte aux lettres jaune La Poste sur potelet devant le porche à droite
    addBox(g, 0.09, 1.05, 0.09, M.ironBlack, 2.95, 0.52, entZ + 0.55);
    addBox(g, 0.42, 0.54, 0.34, M.posteYellow, 2.95, 1.24, entZ + 0.55);
    addBox(g, 0.30, 0.06, 0.05, M.posteBlue, 2.95, 1.38, entZ + 0.73, false);

    // Vraie marquise en fer forgé anthracite & panneaux vitrés + tirants obliques
    addBox(g, w * 0.74, 0.14, 2.35, M.ironBlack, 0, 2.96, entZ + 1.15);
    addBox(g, w * 0.71, 0.07, 2.15, M.shopGlass, 0, 2.99, entZ + 1.15, false);
    for (const rx of [-5.2, -2.6, 0, 2.6, 5.2]) {
      addBox(g, 0.06, 0.10, 2.30, M.ironBlack, rx, 2.94, entZ + 1.15, false);
    }
    for (const px of [-5.2, -2.0, 2.0, 5.2]) {
      addBox(g, 0.11, 2.90, 0.11, M.ironBlack, px, 1.45, entZ + 2.18);
      addBox(g, 0.22, 0.20, 0.22, M.stepStone, px, 0.10, entZ + 2.18, false);
    }
    for (const tx of [-4.6, 4.6]) {
      const tie = new THREE.Mesh(unitBox, M.ironBlack);
      tie.scale.set(0.04, 0.04, 2.35);
      tie.position.set(tx, 3.65, entZ + 1.05);
      tie.rotation.x = 0.62;
      g.add(tie);
    }

    // Terrasse pavée + 2 vraies jardinières pierre & bois avec arbustes verts/pourpres touffus
    addBox(g, w * 0.78, 0.16, 2.75, M.deckWood, 0, 0.08, entZ + 1.35, false);
    for (const plX of [-5.65, 5.65]) {
      addBox(g, 1.65, 0.36, 0.92, M.stepStone, plX, 0.24, entZ + 2.15);
      addBox(g, 1.45, 0.44, 0.72, M.hedge, plX, 0.56, entZ + 2.15);
      addBox(g, 0.92, 0.28, 0.54, M.hedgePhot, plX - 0.18, 0.76, entZ + 2.12);
    }

    // Mobilier urbain GTA 6 : 3 arceaux vélos acier brossé, corbeille de rue & armoire technique Enedis/Fibre
    for (let bi = 0; bi < 3; bi++) {
      const bx = 4.2 + bi * 0.58;
      const bz = entZ + 2.55;
      addBox(g, 0.05, 0.76, 0.05, M.zincGutter, bx, 0.38, bz - 0.26);
      addBox(g, 0.05, 0.76, 0.05, M.zincGutter, bx, 0.38, bz + 0.26);
      addBox(g, 0.05, 0.05, 0.56, M.zincGutter, bx, 0.75, bz);
    }
    const binM = new THREE.Mesh(unitCyl, M.ironBlack);
    binM.scale.set(0.42, 0.86, 0.42);
    binM.position.set(-3.4, 0.44, entZ + 2.55);
    binM.castShadow = true;
    g.add(binM);
    addBox(g, 0.82, 1.24, 0.46, M.stepStone, 7.4, 0.62, entZ + 1.8);
    addBox(g, 0.68, 0.18, 0.05, M.zincGutter, 7.4, 0.92, entZ + 2.04, false);
    addBox(g, 0.14, 0.14, 0.05, M.posteYellow, 7.62, 0.62, entZ + 2.04, false);

    // Grande enseigne caisson encadrée rétroéclairée LA POSTE
    addShopSign(g, 4.4, 0.78, 0, 3.55, entZ + 0.16, 'LA POSTE', '#facc15', '#1e3a8a', 'BUREAU DE SANGUINET · DAB 24/24');
  });

  // 14. N°116 : Maison R+2 sable chaud près du parking
  makeBuilding(5062.6, -394.5, YAW_RIGHT, 13.6, 10.8, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.6, backD: 5.0, sidePad: 2.6 });
    addBox(g, w, 7.2, d, M.sand, 0, 3.6, 0);
    addHippedRoof(g, w, d, 7.2, 1.72);
    addFacadeWindows(g, w, d, 2, 3.15, M.shGreen);
  });

  // 15. N°151-183 : Résidence R+2 "Les Lunettes d'Elodie" (blanc/saumon, colombages vert foncé)
  makeBuilding(5099.1, -436.5, YAW_RIGHT, 32.0, 13.0, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.6, backD: 5.0, sidePad: 2.2, pavedFront: true, flowers: false });
    addBox(g, w, 8.3, d, M.white, 0, 4.15, 0);
    for (const sx of [-9.5, 0.5, 10.2]) {
      addBox(g, 4.2, 8.2, 0.16, M.salmon, sx, 4.1,  d * 0.5 + 0.04, false);
      addBox(g, 4.2, 8.2, 0.16, M.salmon, sx, 4.1, -d * 0.5 - 0.04, false);
      addBox(g, 4.3, 0.14, 0.18, M.shGreen, sx, 8.0, d * 0.5 + 0.06, false);
      addBox(g, 0.14, 2.6, 0.18, M.shGreen, sx - 2.0, 6.8, d * 0.5 + 0.06, false);
      addBox(g, 0.14, 2.6, 0.18, M.shGreen, sx + 2.0, 6.8, d * 0.5 + 0.06, false);
    }
    addHippedRoof(g, w, d, 8.3, 2.05);
    addFacadeWindows(g, w, d, 3, 2.70, M.shGreen, { hasDoor: false });
    for (const fy of [3.15, 5.85]) {
      addBox(g, w - 3.0, 0.14, 0.62, M.white, 0, fy - 0.44, d * 0.5 + 0.28, false);
      addBox(g, w - 3.0, 0.84, 0.08, M.shGreen, 0, fy, d * 0.5 + 0.54, false);
    }
    addBox(g, 9.6, 2.35, 0.14, M.shopGlass, 7.5, 1.2, d * 0.5 + 0.06, false);
    addShopSign(g, 7.2, 0.72, 7.5, 2.75, d * 0.5 + 0.18, "Les Lunettes d'Elodie", '#7c5c3e', '#fffbeb', 'OPTICIENNE LUNETIÈRE');
    addBox(g, 11.0, 0.85, 0.06, M.shGreen, 7.5, 0.45, d * 0.5 + 1.35, false);
  });

  // 16. N°201+ (face à l'Église) : Maison landaise R+0 blanche/rosée à volets bordeaux & muret blanc
  makeBuilding(5134.8, -455.2, YAW_RIGHT, 13.6, 10.4, (g, w, d) => {
    addGardenPlot(g, w, d, { frontD: 2.6, backD: 5.2, sidePad: 2.8, fenceFront: true, fenceH: 0.90 });
    addBox(g, w, 3.25, d, M.palePink, 0, 1.62, 0);
    addHippedRoof(g, w, d, 3.25, 1.62);
    addFacadeWindows(g, w, d, 1, 3.0, M.shBurgundy);
  });

  // =========================================================================
  // CENTRE COMMERCIAL ROUTE DE CAZAUX ([48151, -3143] · Street View mars 2025)
  // Quietude immo · BOUCHERIE LELEU · CHEZ GUILLAUME + Parking, Totems & Ganivelle
  // =========================================================================
  const makeTotemTex = (lines, bgHex, accentHex, footer = '') => {
    const W = 256, H = 512;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, W, 14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach(([txt, color, size, yFrac, weight = '800']) => {
      ctx.fillStyle = color;
      ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
      ctx.fillText(txt, W / 2, H * yFrac);
    });
    if (footer) {
      ctx.beginPath();
      ctx.arc(W / 2, H * 0.78, 56, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 22px Inter, system-ui, sans-serif';
      ctx.fillText(footer, W / 2, H * 0.78);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  };

  makeBuilding(4815.1, -314.3, 2.281, 23.4, 12.2, (g, w, d) => {
    const H = 7.1;
    const matUpperBeige = reg(new THREE.MeshStandardMaterial({ color: '#d7cab3', roughness: 0.88 }));
    applyPoliigonPbr(matUpperBeige, 'stucco', { repeat: [4, 1.5], maxAniso, normalScale: 0.38, tint: '#dfd2bc', roughness: 0.90, trackArr: owned });
    const matSlateGable = reg(new THREE.MeshStandardMaterial({ color: '#585c62', roughness: 0.82 }));
    const matFasciaGray = reg(new THREE.MeshStandardMaterial({ color: '#cfd3d7', roughness: 0.65 }));
    const matCrimson = reg(new THREE.MeshStandardMaterial({ color: '#b51c24', roughness: 0.72 }));
    const matGanivelle = reg(new THREE.MeshStandardMaterial({ color: '#786855', roughness: 0.94 }));
    const matDumpster = reg(new THREE.MeshStandardMaterial({ color: '#2b4d34', roughness: 0.72 }));
    const matYield = reg(new THREE.MeshStandardMaterial({ color: '#d62828', roughness: 0.45 }));

    // Parvis béton surélevé devant les 4 travées commerciales
    addBox(g, w + 1.8, 0.24, 3.4, M.paving, 0, 0.12, d * 0.5 + 1.65, false);

    // Corps principal : RDC blanc cassé + étage crépi beige sable + bandeau horizontal gris-taupe
    addBox(g, w, 3.45, d, M.offWhite, 0, 1.72, 0);
    addBox(g, w, 3.65, d, matUpperBeige, 0, 5.27, 0);
    addBox(g, w + 0.18, 0.18, d + 0.18, matSlateGable, 0, 3.48, 0, false);

    // Toiture 2 pentes douce tuiles canal + bandeau de rive gris clair + pignon gris ardoise + cheminée
    addGableRoof(g, w, d, H, 1.65, matSlateGable);
    addBox(g, w + 0.82, 0.20, d + 0.82, matFasciaGray, 0, H + 0.06, 0, false);
    addBox(g, 0.52, 0.85, 0.52, M.stepStone, 7.2, H + 1.35, -1.4);

    // 5 pilastres verticaux blanc cassé divisant la façade rue (+Z) en 4 travées égales
    const bayW = w / 4;
    for (let i = 0; i <= 4; i++) {
      const px = -w * 0.5 + i * bayW;
      addBox(g, 0.42, H, 0.24, M.white, px, H * 0.5, d * 0.5 + 0.06, false);
    }

    // Étage R+1 : bandeau continu de fenêtres aluminium anthracite (4 travées sur rue + retours latéraux)
    for (let i = 0; i < 4; i++) {
      const bx = -w * 0.5 + (i + 0.5) * bayW;
      const winW = bayW - 0.65;
      addBox(g, winW, 1.38, 0.12, M.ironBlack, bx, 5.38, d * 0.5 + 0.04, false);
      addBox(g, winW - 0.14, 1.22, 0.14, M.glass, bx, 5.38, d * 0.5 + 0.06, false);
      // Meneaux verticaux fins (4 vantaux commerces, 3 vantaux entrée droite)
      const panes = i === 3 ? 3 : 4;
      for (let p = 1; p < panes; p++) {
        const mx = bx - winW * 0.5 + (p / panes) * winW;
        addBox(g, 0.06, 1.28, 0.16, M.ironBlack, mx, 5.38, d * 0.5 + 0.07, false);
      }
    }
    // Fenêtres pignon droit (+X) & façade arrière (-Z) pour rendu 360° propre
    for (const wz of [-2.4, 2.4]) addOpening(g, w * 0.5 + 0.02, 5.38, wz, Math.PI * 0.5, 2.2, 1.22, false, null);
    addFacadeWindows(g, w, d, 2, 3.35, null, { hasDoor: false, front: false, sides: false, back: true, floorBand: false });

    // RDC Travée 1 (gauche) : Quietude immo (bandeau bleu ardoise + vitrine affiches immobilières)
    const b1 = -w * 0.5 + 0.5 * bayW;
    addBox(g, bayW - 0.5, 2.55, 0.14, M.shopGlass, b1, 1.32, d * 0.5 + 0.04, false);
    addBox(g, bayW - 0.45, 0.55, 0.18, M.white, b1, 1.55, d * 0.5 + 0.02, false); // affiches vitrine
    addShopSign(g, bayW - 0.45, 0.68, b1, 2.95, d * 0.5 + 0.12, 'Quietude immo', '#2b3e52', '#e8c468', 'TRANSACTION · LOCATION · GESTION');

    // RDC Travée 2 : BOUCHERIE LELEU (bandeau noir/or + intérieur rouge carmin + enseigne drapeau rouge + 2 topiaires)
    const b2 = -w * 0.5 + 1.5 * bayW;
    addBox(g, bayW - 0.5, 2.55, 0.18, matCrimson, b2, 1.32, d * 0.5 - 0.02, false);
    addBox(g, bayW - 0.5, 2.55, 0.14, M.shopGlass, b2, 1.32, d * 0.5 + 0.05, false);
    addBox(g, 1.1, 2.35, 0.12, matCrimson, b2 + 1.65, 1.22, d * 0.5 + 0.07, false); // panneau rouge carmin droit
    addShopSign(g, bayW - 0.45, 0.68, b2, 2.95, d * 0.5 + 0.12, 'BOUCHERIE LELEU', '#141618', '#eab308', 'CHARCUTERIE · TRAITEUR · FROMAGES');
    addBox(g, 0.08, 0.58, 0.52, matCrimson, b2 + bayW * 0.46, 2.92, d * 0.5 + 0.34, false); // enseigne drapeau rouge
    for (const tx of [b2 - 1.35, b2 + 1.05]) {
      addBox(g, 0.38, 0.42, 0.38, M.ironBlack, tx, 0.44, d * 0.5 + 0.55);
      addBox(g, 0.44, 1.05, 0.44, M.hedge, tx, 1.15, d * 0.5 + 0.55);
    }

    // RDC Travée 3 : CHEZ GUILLAUME (bandeau noir mat/or + vitrine sablée basse + chevalet ardoise)
    const b3 = -w * 0.5 + 2.5 * bayW;
    addBox(g, bayW - 0.5, 2.55, 0.14, M.shopGlass, b3, 1.32, d * 0.5 + 0.04, false);
    addBox(g, bayW - 0.6, 0.88, 0.16, M.shGray, b3, 0.72, d * 0.5 + 0.06, false); // bande sablée basse
    addShopSign(g, bayW - 0.45, 0.68, b3, 2.95, d * 0.5 + 0.12, 'CHEZ GUILLAUME', '#181a1d', '#e5c068', 'Boulangerie · Viennoiserie · Pâtisserie');
    addBox(g, 0.58, 0.92, 0.12, M.ironBlack, b3 - 1.1, 0.68, d * 0.5 + 0.75);

    // RDC Travée 4 (droite) : Hall d'entrée blanc + double porte vitrée sombre + hublot lumineux
    const b4 = -w * 0.5 + 3.5 * bayW;
    addBox(g, 1.85, 2.25, 0.12, M.ironBlack, b4, 1.20, d * 0.5 + 0.04, false);
    addBox(g, 1.62, 2.05, 0.14, M.glass, b4, 1.20, d * 0.5 + 0.06, false);
    addBox(g, 0.32, 0.32, 0.12, M.white, b4, 2.65, d * 0.5 + 0.08, false);

    // PARKING SURÉLEVÉ À DROITE (+X) : enrobé gris réaliste, muret béton bas, 2 rangées de places,
    // place PMR bleue, butées de roue, clôture grillagée à poteaux métalliques & entrée raccordée à la rue
    const pX = w * 0.5 + 11.2;
    // Plateau parking enrobé gris clair/moyen (jamais noir) + bordures béton périmétriques
    addBox(g, 21.0, 0.14, 16.4, M.parkingBit, pX, 0.16, 0.6, false);
    addBox(g, 21.4, 0.46, 0.28, M.stepStone, pX, 0.24, 8.9);   // muret béton de soutènement face rue
    addBox(g, 21.4, 0.08, 0.34, M.white,     pX, 0.50, 8.9, false); // chaperon béton clair
    addBox(g, 21.4, 0.22, 0.22, M.stepStone, pX, 0.22, -7.6, false); // bordure fond parking
    addBox(g, 0.22, 0.22, 16.4, M.stepStone, w * 0.5 + 0.7, 0.22, 0.6, false);

    // Clôture métallique ajourée (poteaux + 2 lisses horizontales, pas de mur plein noir)
    for (let i = 0; i <= 8; i++) {
      addBox(g, 0.08, 1.25, 0.08, M.ironBlack, w * 0.5 + 0.9 + i * 2.58, 0.82, -7.6, false);
    }
    for (const ry of [0.55, 1.05, 1.38]) {
      addBox(g, 20.8, 0.05, 0.04, M.ironBlack, pX, ry, -7.6, false);
    }
    // Retour clôture droite (s'arrête avant l'entrée véhicules au sud-est)
    for (let j = 0; j <= 4; j++) {
      addBox(g, 0.08, 1.25, 0.08, M.ironBlack, w * 0.5 + 21.6, 0.82, -7.6 + j * 2.4, false);
    }
    for (const ry of [0.55, 1.05, 1.38]) {
      addBox(g, 0.04, 0.05, 9.8, M.ironBlack, w * 0.5 + 21.6, ry, -2.8, false);
    }
    // Panneau blanc directionnel "BOUCHERIE" fixé sur la clôture
    addShopSign(g, 1.35, 0.36, w * 0.5 + 21.68, 1.15, 1.2, 'BOUCHERIE →', '#ffffff', '#1e293b');

    // Marquages blancs de places (rangée avant 6 places + rangée fond 5 places + place PMR bleue + butées)
    for (let s = 0; s <= 6; s++) {
      const sx = w * 0.5 + 2.0 + s * 2.85;
      addBox(g, 0.11, 0.02, 5.0, M.paintWhite, sx, 0.24, 5.8, false);
      if (s < 6) addBox(g, 1.7, 0.10, 0.18, M.stepStone, sx + 1.42, 0.26, 8.15, false); // butée roue
    }
    // Place PMR bleue tout à gauche (près du hall d'entrée)
    addBox(g, 2.7, 0.025, 4.9, M.pmrBlue, w * 0.5 + 3.42, 0.24, 5.8, false);
    addBox(g, 0.75, 0.03, 0.75, M.paintWhite, w * 0.5 + 3.42, 0.25, 5.8, false);
    // Rangée arrière (fond du parking)
    for (let s = 0; s <= 5; s++) {
      const sx = w * 0.5 + 2.2 + s * 3.0;
      addBox(g, 0.11, 0.02, 4.8, M.paintWhite, sx, 0.24, -4.9, false);
    }
    // Flèche directionnelle blanche dans l'allée centrale du parking
    addBox(g, 2.4, 0.02, 0.24, M.paintWhite, pX + 2.5, 0.24, 0.5, false);
    addBox(g, 0.65, 0.02, 0.65, M.paintWhite, pX + 1.1, 0.24, 0.5, false);

    // Voitures stationnées (réparties proprement sur les 2 rangées)
    const carMats = [M.carBody4, M.carBody2, M.carBody1, M.carBody3];
    for (const [ci, cx, cz, ry] of [
      [0, w * 0.5 + 6.28, 5.85, 0.04],
      [1, w * 0.5 + 11.98, 5.85, -0.03],
      [2, w * 0.5 + 14.83, 5.85, Math.PI + 0.02],
      [3, w * 0.5 + 17.68, 5.85, 0.03],
      [2, w * 0.5 + 6.70, -4.85, Math.PI - 0.04],
      [0, w * 0.5 + 12.70, -4.85, 0.05],
    ]) {
      addParkedCar(g, cx, cz, ry, carMats[ci]);
    }

    // ROUTE D'ACCÈS LATÉRALE (à droite du parking) raccordée proprement jusqu'à la Route de Cazaux
    // Tronçon principal droit longeant le parking + traversée zébrée
    addBox(g, 6.4, 0.11, 20.5, M.roadGrey, w * 0.5 + 24.8, 0.10, 7.6, false);
    // Rampe/tablier d'entrée reliant la voie d'accès au parking
    addBox(g, 4.0, 0.12, 6.2, M.roadGrey, w * 0.5 + 21.8, 0.13, 5.2, false);
    // Prolongement courbé raccordant la sortie du passage piéton jusqu'à la Route de Cazaux (couvre le moignon OSM)
    const conn = new THREE.Group();
    conn.position.set(w * 0.5 + 23.0, 0, 22.8);
    conn.rotation.y = 0.44;
    addBox(conn, 6.6, 0.10, 14.5, M.roadGrey, 0, 0.08, 0, false);
    addBox(conn, 0.22, 0.16, 13.5, M.stepStone, -3.35, 0.10, -0.3, false);
    addBox(conn, 0.22, 0.16, 13.5, M.stepStone,  3.35, 0.10, -0.3, false);
    // Ligne pointillée blanche CÉDEZ LE PASSAGE peinte sur la chaussée au débouché sur la Route de Cazaux
    for (let dIdx = 0; dIdx < 5; dIdx++) {
      addBox(conn, 0.58, 0.025, 0.46, M.paintWhite, -2.2 + dIdx * 1.1, 0.145, 5.6, false);
    }
    g.add(conn);
    // Bordures béton du tronçon droit
    addBox(g, 0.22, 0.17, 11.2, M.stepStone, w * 0.5 + 21.65, 0.12, 13.4, false);
    addBox(g, 0.22, 0.17, 19.5, M.stepStone, w * 0.5 + 28.0, 0.12, 7.6, false);
    // Passage piéton zébré blanc traversant la voie d'accès (aligné sur la piste cyclable)
    for (let z = 0; z < 6; z++) {
      addBox(g, 0.52, 0.025, 2.5, M.paintWhite, w * 0.5 + 22.5 + z * 0.92, 0.17, 13.6, false);
    }
    // Piste cyclable / cheminement piéton enrobé clair longeant tout l'avant du site jusqu'au passage piéton
    addBox(g, 38.5, 0.10, 2.5, M.cyclePath, 11.2, 0.10, d * 0.5 + 7.5, false);
    addBox(g, 38.5, 0.15, 0.16, M.stepStone, 11.2, 0.12, d * 0.5 + 6.2, false);
    addBox(g, 38.5, 0.15, 0.16, M.stepStone, 11.2, 0.12, d * 0.5 + 8.8, false);

    // TOTEM NOIR "CHEZ GUILLAUME" + TOTEM GRIS CLAIR "AQUI-TAXI" au bord du parking
    const tBakMat = reg(new THREE.MeshStandardMaterial({
      map: reg(makeTotemTex([
        ['←', '#e5c068', 36, 0.11],
        ['BOULANGERIE', '#ffffff', 24, 0.21],
        ['VIENNOISERIE', '#ffffff', 24, 0.29],
        ['PÂTISSERIE', '#ffffff', 24, 0.37],
        ['ARTISANALE', '#ffffff', 22, 0.45],
        ['SNACKING', '#e5c068', 22, 0.53],
        ['100% Fait Maison', '#e5c068', 20, 0.61, '700'],
      ], '#181b1f', '#e5c068', 'GB')),
      roughness: 0.42,
    }));
    const totBak = new THREE.Mesh(unitBox, tBakMat);
    totBak.scale.set(1.15, 3.85, 0.26);
    totBak.position.set(w * 0.5 + 11.2, 2.05, 8.2);
    totBak.castShadow = true;
    g.add(totBak);
    addLocalCollider(g, w * 0.5 + 11.2, 8.2, 0.50, 'pole');

    const tTaxiMat = reg(new THREE.MeshStandardMaterial({
      map: reg(makeTotemTex([
        ['7j/7', '#e2e8f0', 24, 0.12],
        ['AQUI-TAXI', '#ffffff', 30, 0.22, '900'],
        ['06.80.12.45.57', '#fef08a', 22, 0.32],
        ['24h/24', '#e2e8f0', 22, 0.40],
      ], '#d6d4cc', '#2c3338')),
      roughness: 0.46,
    }));
    const totTaxi = new THREE.Mesh(unitBox, tTaxiMat);
    totTaxi.scale.set(1.10, 3.65, 0.24);
    totTaxi.position.set(w * 0.5 + 14.8, 1.95, 8.2);
    totTaxi.castShadow = true;
    g.add(totTaxi);
    addLocalCollider(g, w * 0.5 + 14.8, 8.2, 0.50, 'pole');

    // Bloc boîtes aux lettres béton + chevalet "Qualité EXCELLENCE!" + 2 conteneurs verts + barrière piétonne
    addBox(g, 1.35, 1.65, 0.52, M.stepStone, w * 0.5 + 20.6, 0.85, 9.6);
    addBox(g, 1.10, 0.95, 0.56, M.white, w * 0.5 + 20.6, 1.05, 9.6, false);
    addBox(g, 0.65, 1.10, 0.12, M.ironBlack, w * 0.5 + 19.6, 0.60, 11.6); // chevalet ardoise angle pelouse
    for (const dz of [10.4, 11.5]) addBox(g, 1.05, 1.18, 0.85, matDumpster, w * 0.5 + 22.0, 0.60, dz);
    // Barrière piétonne galvanisée + panneau sens interdit/stationnement interdit à l'extrême droite
    addBox(g, 2.6, 0.95, 0.06, M.zincGutter, w * 0.5 + 29.4, 0.55, 9.2, false);
    addBox(g, 0.42, 0.42, 0.08, matYield, w * 0.5 + 29.4, 0.65, 9.24, false);

    // AMÉNAGEMENTS PAYSAGERS AVANT : massif paillé beige (laisse la pelouse terrain naturelle respirer autour),
    // arbustes multi-troncs, ganivelle bois rustique, 2 lampadaires coniques gris clair & panneau CÉDEZ LE PASSAGE
    addBox(g, 21.5, 0.12, 2.3, M.gravel, 11.4, 0.08, d * 0.5 + 4.3, false);
    // 6 arbustes taillés multi-troncs (Lagerstroemia / lilas des Indes) devant le muret béton
    const matBranch = reg(new THREE.MeshStandardMaterial({ color: '#6b5642', roughness: 0.92 }));
    for (let k = 0; k < 6; k++) {
      const sx = 6.2 + k * 3.15, sz = d * 0.5 + 4.25;
      for (const [bx, bz, tilt] of [[-0.14, 0.06, -0.22], [0.14, -0.05, 0.22], [0, 0.12, 0.12]]) {
        const stem = new THREE.Mesh(unitCyl, matBranch);
        stem.scale.set(0.07, 1.35, 0.07);
        stem.position.set(sx + bx, 0.72, sz + bz);
        stem.rotation.z = tilt;
        stem.castShadow = true;
        g.add(stem);
      }
      // Touffe légère de jeunes pousses vert tendre au sommet
      const crown = new THREE.Mesh(unitCyl, M.hedge);
      crown.scale.set(0.95, 0.45, 0.95);
      crown.position.set(sx, 1.38, sz);
      crown.castShadow = true;
      g.add(crown);
    }
    // Îlot engazonné + clôture ganivelle bois rustique autour du lampadaire central
    addBox(g, 11.5, 0.09, 2.9, M.lawn, 7.6, 0.07, d * 0.5 + 10.4, false);
    addBox(g, 11.7, 0.15, 0.18, M.stepStone, 7.6, 0.10, d * 0.5 + 11.85, false);
    for (let i = 0; i < 18; i++) {
      addBox(g, 0.06, 0.92, 0.05, matGanivelle, 4.0 + i * 0.42, 0.52, d * 0.5 + 11.4, false);
    }
    addBox(g, 7.3, 0.04, 0.04, M.zincGutter, 7.55, 0.74, d * 0.5 + 11.4, false);
    addBox(g, 7.3, 0.04, 0.04, M.zincGutter, 7.55, 0.34, d * 0.5 + 11.4, false);
    for (const gx of [4.0, 11.2]) {
      for (let j = 0; j < 5; j++) addBox(g, 0.05, 0.92, 0.06, matGanivelle, gx, 0.52, d * 0.5 + 9.4 + j * 0.48, false);
    }
    // 2 Lampadaires coniques gris clair (central dans la ganivelle + angle droit du parking)
    for (const [lx, lz] of [[7.6, d * 0.5 + 10.4], [w * 0.5 + 18.8, d * 0.5 + 5.2]]) {
      const lp = new THREE.Mesh(unitCyl, matFasciaGray);
      lp.scale.set(0.15, 6.2, 0.15);
      lp.position.set(lx, 3.1, lz);
      lp.castShadow = true;
      g.add(lp);
      const lpHead = new THREE.Mesh(unitCyl, matFasciaGray);
      lpHead.scale.set(0.75, 0.18, 0.75);
      lpHead.position.set(lx, 6.25, lz);
      g.add(lpHead);
      addLocalCollider(g, lx, lz, 0.22, 'pole');
    }
    // Panneau triangulaire CÉDEZ LE PASSAGE au premier plan
    const yPost = new THREE.Mesh(unitCyl, M.zincGutter);
    yPost.scale.set(0.06, 2.4, 0.06);
    yPost.position.set(3.0, 1.2, d * 0.5 + 11.4);
    g.add(yPost);
    addLocalCollider(g, 3.0, d * 0.5 + 11.4, 0.20, 'pole');
    addBox(g, 0.68, 0.62, 0.06, matYield, 3.0, 2.35, d * 0.5 + 11.4, false);
    addBox(g, 0.46, 0.42, 0.07, M.white, 3.0, 2.37, d * 0.5 + 11.42, false);
    // Petite table bistro + 2 chaises devant la boulangerie CHEZ GUILLAUME
    const tbl = new THREE.Mesh(unitCyl, M.white);
    tbl.scale.set(0.72, 0.06, 0.72);
    tbl.position.set(b3 + 1.2, 0.98, d * 0.5 + 1.25);
    g.add(tbl);
    const tblLeg = new THREE.Mesh(unitCyl, M.ironBlack);
    tblLeg.scale.set(0.08, 0.74, 0.08);
    tblLeg.position.set(b3 + 1.2, 0.60, d * 0.5 + 1.25);
    g.add(tblLeg);
  });

  // =========================================================================
  // RÉSIDENCE DE VACANCES / CLOS DU MUSÉE (fidèle Street View 44.48295,-1.07387)
  // 6 pavillons R+1 crépi blanc cassé à loggias colorées (vert émeraude/jaune moutarde,
  // bleu cobalt, jaune beurre/sarcelle), poteaux bois + bracons 45°, escaliers extérieurs
  // blancs à garde-corps en X, piscine clôturée blanc + pool-house, allées gravier blanc & palmiers !
  // =========================================================================
  const CLOS_YAW = -0.286; // -16.4° (alignement exact des emprises IGN)
  const matEmerald  = reg(new THREE.MeshStandardMaterial({ color: '#1f8a52', roughness: 0.78 }));
  const matMustard  = reg(new THREE.MeshStandardMaterial({ color: '#cfa93a', roughness: 0.72 }));
  const matCobalt   = reg(new THREE.MeshStandardMaterial({ color: '#1e5aa8', roughness: 0.70 }));
  const matButter   = reg(new THREE.MeshStandardMaterial({ color: '#ecd578', roughness: 0.84 }));
  const matTeal     = reg(new THREE.MeshStandardMaterial({ color: '#267a8a', roughness: 0.72 }));
  const matMulch    = reg(new THREE.MeshStandardMaterial({ color: '#7a5842', roughness: 0.96 }));
  const matWhiteGrv = reg(new THREE.MeshStandardMaterial({ color: '#ece9e2', roughness: 0.94 }));
  const matPoolWat  = reg(new THREE.MeshStandardMaterial({ color: '#42c8e8', roughness: 0.16, metalness: 0.10 }));
  applyPoliigonPbr(matMulch, 'rammed_earth', { repeat: [4, 4], maxAniso, normalScale: 0.72, tint: '#8e6b52', roughness: 0.96, trackArr: owned });
  applyPoliigonPbr(matWhiteGrv, 'gravel', { repeat: [5, 5], maxAniso, normalScale: 0.52, tint: '#f7f5f0', roughness: 0.94, trackArr: owned });
  applyPoliigonPbr(matPoolWat, 'pool_tile', { repeat: [5, 3], maxAniso, normalScale: 0.45, tint: '#7be8ff', roughness: 0.20, trackArr: owned });

  const addClosResidence = (x, z, { wallMat, postMat, accentMat, shutterMat, h = 6.2 }) => {
    makeBuilding(x, z, CLOS_YAW, 20.6, 13.0, (g, w, d) => {
      // Corps principal crépi blanc/crème + toit 4 pentes tuiles canal patinées
      addBox(g, w, h, d, wallMat, 0, h * 0.5, 0);
      addHippedRoof(g, w + 3.8, d + 0.4, h, 1.95);
      // Panneau d'accent coloré sur l'aile (ex. mur vert émeraude ou jaune beurre Street View)
      addBox(g, 5.2, h - 0.15, d + 0.08, accentMat, -w * 0.5 + 2.6, h * 0.5, 0, false);
      // Ouvertures & volets colorés sur les 2 longues façades (+Z et -Z)
      addFacadeWindows(g, w, d, 2, h * 0.49, shutterMat, { hasDoor: true, sides: false, back: true, floorBand: false });

      // Loggias couvertes aux 2 extrémités (±X) avec poteaux bois colorés + bracons 45° + escalier extérieur blanc à garde-corps en X
      for (const sx of [-1, 1]) {
        const ex = sx * (w * 0.5 + 0.95);
        const outerX = sx * (w * 0.5 + 1.78);
        // Dalle gravier/béton RDC + dalle balcon R+1 blanche
        addBox(g, 2.0, 0.16, d - 0.5, M.white, ex, 0.08, 0, false);
        addBox(g, 2.0, 0.16, d - 0.5, M.white, ex, h * 0.5, 0, false);
        // 3 poteaux bois carrés peints + bracons diagonaux à 45° sous la toiture
        for (const pz of [-d * 0.44, 0, d * 0.44]) {
          addBox(g, 0.20, h, 0.20, postMat, outerX, h * 0.5, pz);
          // Bracons diagonaux (liens de charpente caractéristiques de la photo)
          for (const dir of [-1, 1]) {
            if ((pz < -2 && dir < 0) || (pz > 2 && dir > 0)) continue;
            const br = new THREE.Mesh(unitBox, postMat);
            br.scale.set(0.12, 0.85, 0.12);
            br.position.set(outerX, h - 0.52, pz + dir * 0.34);
            br.rotation.x = dir * 0.75;
            br.matrixAutoUpdate = false; br.updateMatrix();
            g.add(br);
          }
        }
        // Garde-corps blancs avec croisillons en X (croix de Saint-André) sur le balcon R+1
        addBox(g, 0.07, 0.08, d - 0.8, M.white, outerX, h * 0.5 + 0.98, 0, false);
        addBox(g, 0.07, 0.08, d - 0.8, M.white, outerX, h * 0.5 + 0.18, 0, false);
        for (const cz of [-d * 0.22, d * 0.22]) {
          for (const tilt of [-0.72, 0.72]) {
            const xbar = new THREE.Mesh(unitBox, M.white);
            xbar.scale.set(0.06, 0.06, 1.55);
            xbar.position.set(outerX, h * 0.5 + 0.58, cz);
            xbar.rotation.x = tilt;
            xbar.matrixAutoUpdate = false; xbar.updateMatrix();
            g.add(xbar);
          }
        }
        // Escalier extérieur droit blanc montant vers la loggia R+1 (visible au 1er plan droit sur Street View !)
        const stairLen = 4.6;
        const st = new THREE.Mesh(unitBox, M.white);
        st.scale.set(1.05, 0.22, stairLen);
        st.position.set(outerX + sx * 0.55, h * 0.26, 2.2);
        st.rotation.x = 0.62;
        st.castShadow = true;
        st.matrixAutoUpdate = false; st.updateMatrix();
        g.add(st);
        const sRail = new THREE.Mesh(unitBox, M.white);
        sRail.scale.set(0.07, 0.07, stairLen);
        sRail.position.set(outerX + sx * 1.02, h * 0.26 + 0.88, 2.2);
        sRail.rotation.x = 0.62;
        sRail.matrixAutoUpdate = false; sRail.updateMatrix();
        g.add(sRail);
        // Petit portillon bois sous l'escalier + baies vitrées loggia
        addBox(g, 0.10, 1.15, 1.4, M.woodLight, outerX + sx * 0.4, 0.58, 0.4, false);
        for (const bz of [-3.2, 3.2]) {
          addOpening(g, sx * (w * 0.5 + 0.02), 1.35, bz, sx * Math.PI * 0.5, 2.1, 2.15, false, null);
          addOpening(g, sx * (w * 0.5 + 0.02), h * 0.5 + 1.35, bz, sx * Math.PI * 0.5, 2.1, 2.05, false, null);
        }
      }
      // Cheminement périphérique en gravier blanc concassé (caractéristique de la résidence)
      addBox(g, w + 7.2, 0.06, 2.2, matWhiteGrv, 0, 0.03,  d * 0.5 + 1.3, false);
      addBox(g, w + 7.2, 0.06, 2.2, matWhiteGrv, 0, 0.03, -d * 0.5 - 1.3, false);
    });
  };

  addClosResidence(5033.0, -264.1, { wallMat: M.white,    postMat: matMustard, accentMat: matEmerald, shutterMat: matEmerald, h: 6.3 });
  addClosResidence(5039.1, -283.8, { wallMat: M.offWhite, postMat: matCobalt,  accentMat: M.white,    shutterMat: matCobalt,  h: 6.4 });
  addClosResidence(5088.8, -261.0, { wallMat: M.white,    postMat: matMustard, accentMat: matEmerald, shutterMat: M.shGreen,  h: 6.1 });
  addClosResidence(5080.9, -284.9, { wallMat: M.cream,    postMat: matCobalt,  accentMat: matButter,  shutterMat: matCobalt,  h: 6.2 });
  addClosResidence(5060.2, -229.0, { wallMat: M.white,    postMat: matButter,  accentMat: matButter,  shutterMat: matTeal,    h: 6.5 });
  addClosResidence(5096.7, -237.1, { wallMat: M.offWhite, postMat: matMustard, accentMat: matEmerald, shutterMat: matTeal,    h: 6.1 });

  // Cœur paysager de la résidence : PISCINE clôturée en blanc + POOL-HOUSE à charpente blanche + paillage écorces & palmiers
  {
    const sq = new THREE.Group();
    sq.name = 'ClosDuMuseePiscineEtJardins';
    sq.position.set(5062.0, 0, -261.5);
    sq.rotation.y = CLOS_YAW;
    // Plage piscine béton clair + bassin turquoise mosaïque + barrière blanche de sécurité
    addBox(sq, 14.5, 0.10, 12.0, M.paving, 0, 0.05, 0, false);
    addBox(sq, 9.5, 0.06, 5.4, matPoolWat, -0.8, 0.11, 0.2, false);
    addBox(sq, 10.1, 0.12, 0.32, M.white, -0.8, 0.11, -2.65, false);
    addBox(sq, 10.1, 0.12, 0.32, M.white, -0.8, 0.11,  3.05, false);
    // Clôture blanche à barreaux tout autour de la piscine
    for (const fz of [-5.8, 5.8]) addBox(sq, 14.4, 1.05, 0.08, M.white, 0, 0.58, fz, false);
    for (const fx of [-7.15, 7.15]) addBox(sq, 0.08, 1.05, 11.6, M.white, fx, 0.58, 0, false);
    // Pool-house / abri ouvert à pignon blanc apparent + toit 2 pentes tuiles (exactement comme au centre-droit Street View !)
    addBox(sq, 4.6, 2.45, 3.6, M.white, 5.2, 1.25, -2.2);
    const phRoof = buildGableRoofGeos(5.2, 4.2, 1.25);
    reg(phRoof.roofGeo); reg(phRoof.gableGeo);
    const phR = new THREE.Mesh(phRoof.roofGeo, matRoof);
    phR.position.set(5.2, 2.52, -2.2); phR.castShadow = true; phR.matrixAutoUpdate = false; phR.updateMatrix();
    const phG = new THREE.Mesh(phRoof.gableGeo, M.white);
    phG.position.set(5.2, 2.50, -2.2); phG.matrixAutoUpdate = false; phG.updateMatrix();
    sq.add(phR, phG);

    // Massifs de paillage écorces de pin + allées gravier blanc concassé reliant les bâtiments
    addBox(sq, 28.0, 0.06, 2.2, matWhiteGrv, 0, 0.03, 7.6, false);
    addBox(sq, 28.0, 0.06, 2.2, matWhiteGrv, 0, 0.03, -7.6, false);
    addBox(sq, 18.0, 0.08, 4.2, matMulch, 0, 0.04, 10.6, false);
    addBox(sq, 18.0, 0.08, 4.2, matMulch, 0, 0.04, -10.6, false);

    // Jeunes palmiers chanvre (tronc annelé + palmes en éventail) + arbustes ronds sur les massifs paillés
    const matPalmTrunk = reg(new THREE.MeshStandardMaterial({ color: '#5c4632', roughness: 0.94 }));
    const matPalmLeaf  = reg(new THREE.MeshStandardMaterial({ color: '#427236', roughness: 0.82 }));
    const addFanPalm = (px, pz, h = 1.8) => {
      const tr = new THREE.Mesh(unitCyl, matPalmTrunk);
      tr.scale.set(0.30, h, 0.30); tr.position.set(px, h * 0.5, pz);
      tr.castShadow = true; tr.matrixAutoUpdate = false; tr.updateMatrix();
      sq.add(tr);
      for (let f = 0; f < 7; f++) {
        const a = (f / 7) * Math.PI * 2;
        const fr = new THREE.Mesh(unitBox, matPalmLeaf);
        fr.scale.set(0.45, 0.08, 1.35);
        fr.position.set(px + Math.sin(a) * 0.55, h + 0.25, pz + Math.cos(a) * 0.55);
        fr.rotation.set(0.38, a, 0);
        fr.castShadow = true; fr.matrixAutoUpdate = false; fr.updateMatrix();
        sq.add(fr);
      }
    };
    for (const [px, pz, ph] of [[-5.5, 10.5, 1.9], [0.5, 10.8, 1.6], [6.2, 10.4, 2.0], [-4.5, -10.6, 1.8], [5.0, -10.5, 1.9]]) {
      addFanPalm(px, pz, ph);
    }
    for (const [sx, sz] of [[-8.2, 10.6], [-2.5, 10.5], [3.4, 10.7], [-7.5, -10.5], [0.2, -10.6], [7.8, -10.5]]) {
      const sh = new THREE.Mesh(unitCyl, M.hedge);
      sh.scale.set(1.45, 0.95, 1.45); sh.position.set(sx, 0.50, sz);
      sh.castShadow = true; sh.matrixAutoUpdate = false; sh.updateMatrix();
      sq.add(sh);
    }
    root.add(sq);
    placed.push({ obj: sq, x: 5062.0, z: -261.5, yOff: 0.02 });
  }
  // Places de stationnement longitudinales avec ligne blanche, butées béton & voitures stationnées
  addParkingBay(5062.5, -284.0, CLOS_YAW, 12.0, 6.2, 4, [0, 2, 3]);
  addParkingBay(5078.0, -242.0, CLOS_YAW, 11.0, 6.0, 4, [1, 3]);

  // =========================================================================
  // PARKINGS AMÉNAGÉS LE LONG DE L'AVENUE (marquages blancs, bordures, voitures)
  // =========================================================================
  // Parking public côté gauche devant N°183-199 (vers l'Église)
  addParkingBay(5077.5, -464.5, YAW_LEFT, 15.5, 8.6, 6, [0, 1, 3, 5]);
  // Parking côté droit entre N°116 et Les Lunettes d'Elodie
  addParkingBay(5078.0, -412.5, YAW_RIGHT, 13.5, 8.2, 5, [0, 2, 4]);

  // =========================================================================
  // PARVIS AUTHENTIQUE DE L'ÉGLISE SAINT-SAUVEUR (9 marches, mains courantes
  // blanches courbées, massifs genévriers, grand conifère, mât 3 spots, poteau incendie)
  // =========================================================================
  const parvis = new THREE.Group();
  parvis.name = 'ParvisEgliseSaintSauveur';
  parvis.position.set(5117.2, 0, -481.2);
  parvis.rotation.y = 0.467 - Math.PI * 0.5;
  root.add(parvis);
  placed.push({ obj: parvis, x: 5117.2, z: -481.2, yOff: 0.02 });

  // Parvis dallé pierre claire devant les marches
  addBox(parvis, 18.0, 0.08, 7.0, M.paving, 0, 0.04, 4.6, false);

  // Escalier monumental de 9 marches en pierre (largeur 5,4 m)
  for (let s = 0; s < 9; s++) {
    const sy = 0.08 + s * 0.14;
    const sz = 2.4 - s * 0.34;
    addBox(parvis, 5.4, 0.16, 0.38, M.stepStone, 0, sy, sz);
  }
  for (const sx of [-2.6, 2.6]) {
    for (let p = 0; p < 4; p++) {
      const m = new THREE.Mesh(unitCyl, M.ironWhite);
      m.scale.set(0.06, 0.95, 0.06);
      m.position.set(sx, 0.55 + p * 0.36, 2.3 - p * 0.95);
      parvis.add(m);
    }
    const rail = new THREE.Mesh(unitBox, M.ironWhite);
    rail.scale.set(0.06, 0.06, 3.3);
    rail.position.set(sx, 1.52, 0.9);
    rail.rotation.x = 0.36;
    parvis.add(rail);
  }
  for (const side of [-1, 1]) {
    addBox(parvis, 5.2, 0.55, 3.2, M.stepStone, side * 5.6, 0.28, 0.6);
    addBox(parvis, 4.8, 1.15, 2.8, M.hedge, side * 5.6, 1.05, 0.5);
  }
  const bin = new THREE.Mesh(unitCyl, M.stepStone);
  bin.scale.set(0.42, 0.82, 0.42);
  bin.position.set(3.2, 0.41, 2.9);
  parvis.add(bin);
  addLocalCollider(parvis, 3.2, 2.9, 0.30, 'pole');

  const hyd = new THREE.Mesh(unitCyl, M.hydrantRed);
  hyd.scale.set(0.24, 0.85, 0.24);
  hyd.position.set(-8.6, 0.42, 2.4);
  parvis.add(hyd);
  addLocalCollider(parvis, -8.6, 2.4, 0.26, 'pole');

  const mast = new THREE.Mesh(unitCyl, M.ironWhite);
  mast.scale.set(0.14, 7.6, 0.14);
  mast.position.set(7.6, 3.8, 2.8);
  mast.castShadow = true;
  parvis.add(mast);
  addLocalCollider(parvis, 7.6, 2.8, 0.22, 'pole');
  for (const sy of [5.8, 6.4, 7.0]) {
    addBox(parvis, 0.42, 0.20, 0.24, M.ironWhite, 7.38, sy, 2.8, false);
  }

  // Arbres de jardin & conifères emblématiques (cartes feuillage EZ-Tree rétroéclairées)
  const pineLeaf = getLeafTexture('pine');
  const oakLeaf = getLeafTexture('oak');
  const pineBark = getBarkTexture('pine', 'color');
  const oakBark = getBarkTexture('oak', 'color');
  const matConiferBark = reg(new THREE.MeshStandardMaterial({ map: pineBark, color: '#bfa892', roughness: 0.92 }));
  const matOakBark = reg(new THREE.MeshStandardMaterial({ map: oakBark, color: '#a89682', roughness: 0.94 }));
  const matConiferCrown = reg(new THREE.MeshStandardMaterial({
    map: pineLeaf, alphaTest: 0.35, side: THREE.DoubleSide, forceSinglePass: true,
    roughness: 0.86, color: '#42703a',
  }));
  const matGardenCrown = reg(new THREE.MeshStandardMaterial({
    map: oakLeaf, alphaTest: 0.35, side: THREE.DoubleSide, forceSinglePass: true,
    roughness: 0.86, color: '#588842',
  }));
  const cardGeo = reg(new THREE.PlaneGeometry(1, 1));

  const addPineTree = (wx, wz, trunkH, crownR, isUmbrella = false) => {
    const tg = new THREE.Group();
    tg.position.set(wx, 0, wz);
    fillBeaurivageTree(tg, isUmbrella ? 'pineTall' : 'pine', trunkH + 3.2, crownR);
    root.add(tg);
    placed.push({ obj: tg, x: wx, z: wz, yOff: -0.05 });
    colliders.push({ x: wx, z: wz, r: 0.34, kind: 'tree' });
  };

  const addGardenTree = (wx, wz, trunkH = 3.2, crownR = 2.4) => {
    const tg = new THREE.Group();
    tg.position.set(wx, 0, wz);
    fillBeaurivageTree(tg, 'oak', trunkH + crownR * 1.3, crownR * 1.15);
    root.add(tg);
    placed.push({ obj: tg, x: wx, z: wz, yOff: -0.05 });
    colliders.push({ x: wx, z: wz, r: 0.34, kind: 'tree' });
  };

  const addPalmTree = (wx, wz, h = 6.2) => {
    const tg = new THREE.Group();
    tg.position.set(wx, 0, wz);
    addAoPad(tg, 3.4, 3.4, 0, 0, 0.05);
    const lean = ((Math.abs(Math.round(wx + wz)) % 5) - 2) * 0.035;
    const segs = 4;
    for (let s = 0; s < segs; s++) {
      const y0 = (s / segs) * h;
      const sh = h / segs + 0.08;
      const tr = new THREE.Mesh(unitCyl, matConiferBark);
      const rad = 0.23 - s * 0.025;
      tr.scale.set(rad * 2, sh, rad * 2);
      tr.position.set(Math.sin(s * 0.35) * lean * 4.0, y0 + sh * 0.5, 0);
      tr.rotation.z = lean * (s * 0.4);
      tr.castShadow = true;
      tg.add(tr);
    }
    const topX = Math.sin(3 * 0.35) * lean * 4.0;
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 + (wx % 1);
      const frond = new THREE.Mesh(cardGeo, matConiferCrown);
      frond.scale.set(2.6, 1.15, 1);
      frond.position.set(topX + Math.cos(ang) * 1.18, h - 0.12 + (k % 2) * 0.25, Math.sin(ang) * 1.18);
      frond.rotation.set(0.58 + (k % 3) * 0.12, ang + Math.PI * 0.5, 0.15);
      frond.castShadow = true;
      tg.add(frond);
    }
    root.add(tg);
    placed.push({ obj: tg, x: wx, z: wz, yOff: -0.05 });
    colliders.push({ x: wx, z: wz, r: 0.28, kind: 'tree' });
  };

  // Arbres emblématiques de l'Église + arbres & palmiers côtiers des jardins privés (jamais sur chaussée)
  addPineTree(5108.5, -492.5, 9.8, 2.8, false); // Grand conifère à gauche du portail
  addPineTree(5151.0, -468.0, 8.6, 3.8, true);  // Grand pin parasol après la courbe (201+ D652)
  addGardenTree(4982.5, -376.0, 3.0, 2.2);      // Jardin entre N°65 et N°66
  addGardenTree(5015.5, -412.0, 3.2, 2.3);      // Jardin entre N°103 et N°115
  addGardenTree(5046.5, -441.5, 2.8, 2.1);      // Jardin avant DAMES
  addGardenTree(5033.0, -361.0, 3.1, 2.2);      // Jardin entre SALLE de JEUX et LA POSTE
  addGardenTree(5056.0, -381.0, 3.0, 2.3);      // Jardin entre LA POSTE et N°116
  addGardenTree(5120.5, -445.5, 3.2, 2.4);      // Jardin entre Les Lunettes d'Elodie et N°201+
  // Pins parasols & arbres d'agrément du Clos du Musée (autour de la piscine, jamais dedans)
  addPineTree(5050.5, -252.0, 7.2, 3.0, true);  // Grand pin parasol à côté de la plage piscine
  addGardenTree(5046.0, -248.0, 3.2, 2.4);
  addGardenTree(5076.0, -272.0, 3.0, 2.2);
  addGardenTree(5048.0, -274.0, 2.9, 2.1);
  addGardenTree(5082.0, -228.0, 3.1, 2.3);
  // 7 palmiers côtiers landais dans les jardins privés (silhouette Arcachon/GTA)
  for (const [px, pz, ph] of [
    [5034.5, -365.5, 6.4],
    [5054.8, -384.0, 5.8],
    [4985.0, -374.5, 6.0],
    [5012.5, -408.5, 5.6],
    [5052.5, -255.0, 6.8],
    [5043.0, -246.0, 5.4],
    [5072.0, -268.0, 6.2],
  ]) addPalmTree(px, pz, ph);

  const realParkedCars = parkedCarSpecs.length
    ? mountRealParkedCars(
        root,
        () => parkedCarSpecs.map(c => {
          c.g.updateMatrixWorld(true);
          _carWorldPos.set(c.lx, c.ly, c.lz).applyMatrix4(c.g.matrixWorld);
          return { x: _carWorldPos.x, y: _carWorldPos.y, z: _carWorldPos.z, yaw: c.g.rotation.y + c.lry, color: c.color };
        }),
        { name: 'RueEgliseParkedRealCars', allowVan: false, allowSport: true, castShadow: true }
      )
    : null;
  const merger = createStaticMerger(root, { exclude: realParkedCars ? [realParkedCars.group] : [] });
  const updateLayout = () => {
    for (const p of placed) {
      p.obj.position.y = sampleGroundYAt(p.x, p.z) + p.yOff;
    }
    root.updateMatrixWorld(true);
    realParkedCars?.refresh();
    merger.run();
  };
  updateLayout();

  const setNightGlow = (lvl = 0) => {
    const k = Math.max(0, Math.min(1, lvl));
    nightUniform.value = k;
    for (let i = 0; i < emissiveSigns.length; i++) {
      emissiveSigns[i].emissiveIntensity = 0.08 + k * 0.55;
    }
  };

  return {
    root,
    updateLayout,
    setNightGlow,
    setVisible: v => { root.visible = Boolean(v); },
    colliders,
    dispose: () => {
      realParkedCars?.dispose();
      merger.dispose();
      const seen = new Set();
      for (const r of owned) {
        if (!r || seen.has(r) || r.userData?.shared) continue;
        seen.add(r);
        if (r.isMaterial) r.userData.disposed = true;
        r.dispose?.();
      }
      root.removeFromParent();
    },
  };
}
