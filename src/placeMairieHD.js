// Quartier Place de la Mairie HD & Parc du Bourg :
// 1. Commerces détaillés (Boulangerie des Lacs, Tabac-Presse, Glacier Crêperie, Agence du Lac, Maison landaise)
//    avec textures PBR Poliigon (stucco, brick_light, stone, slate, wood_shingle) et vitrines réfléchissantes.
// 2. Intégration des modèles GLB de Sanguinet (Ancienne Poste, Maison de Maître 1770, Maisons Basco-Landaises,
//    Marché des producteurs, Marché nocturne, Fontaine Sainte-Rose, parasols & rack vélos).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getSharedDracoLoader } from './landmarks.js';
import { applyPoliigonPbr } from './pbrTextures.js';
import { loadSanguinetDecor } from './sanguinetDecors.js';

function makeSignTexture(title, subtitle, {
  bg = '#0f172a',
  fg = '#f8fafc',
  accent = '#fbbf24',
  border = '#94a3b8',
} = {}) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = border;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = accent;
  ctx.fillRect(14, 14, 10, 100);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 32px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText(title, 262, 50);
  ctx.fillStyle = accent;
  ctx.font = '500 20px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 262, 90);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeAwningTexture(stripeA = '#b91c1c', stripeB = '#f8fafc') {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  const n = 8;
  const w = 256 / n;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
    ctx.fillRect(i * w, 0, w, 128);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, 108, 256, 20);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

export function createPlaceMairieHD(scene, {
  sampleGroundYAt,
  fetcher = url => fetch(url),
  maxAniso = 8,
  nightLights = false,
} = {}) {
  const root = new THREE.Group();
  root.name = 'PlaceMairieHD';
  scene.add(root);

  const owned = [];
  const track = r => { if (r) owned.push(r); return r; };
  const placements = [];
  const emissives = [];
  const pointLights = [];
  let disposed = false;
  let nightLevel = 0;

  // Matériaux partagés
  const glassMat = track(new THREE.MeshPhysicalMaterial({
    color: '#1b3146',
    emissive: new THREE.Color('#ffd38a'),
    emissiveIntensity: 0.16,
    roughness: 0.12,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.10,
    reflectivity: 0.96,
    envMapIntensity: 1.6,
  }));
  emissives.push({ mat: glassMat, col: new THREE.Color('#ffd38a'), base: 0.14, boost: 1.45 });

  const frameMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.45 }));
  const shutterBlueMat = track(new THREE.MeshStandardMaterial({ color: '#2b5876', roughness: 0.65, metalness: 0.06 }));
  const shutterPineMat = track(new THREE.MeshStandardMaterial({ color: '#274e3b', roughness: 0.65, metalness: 0.06 }));
  const stonePlinthMat = track(new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.86, metalness: 0.02 }));
  applyPoliigonPbr(stonePlinthMat, 'stone', { repeat: [4, 2], maxAniso, normalScale: 0.5, tint: '#cbd5e1', trackArr: owned });

  const makeWallMat = (pbrSet, tint, repeat = [3, 2]) => {
    const m = track(new THREE.MeshStandardMaterial({
      color: tint,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.25,
    }));
    applyPoliigonPbr(m, pbrSet, { repeat, maxAniso, normalScale: 0.55, tint, roughness: 0.9, trackArr: owned });
    return m;
  };
  const makeRoofMat = (pbrSet, tint, repeat = [3, 2]) => {
    const m = track(new THREE.MeshStandardMaterial({
      color: tint,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.35,
    }));
    applyPoliigonPbr(m, pbrSet, { repeat, maxAniso, normalScale: 0.65, tint, roughness: 0.8, trackArr: owned });
    return m;
  };

  const wallCreamMat = makeWallMat('stucco', '#f3ead8');
  const wallBrickMat = makeWallMat('brick_light', '#ebd8c4');
  const wallStoneMat = makeWallMat('stone', '#e5ded1');
  const roofTileMat = makeWallMat('wood_shingle', '#a85d40', [4, 2]);
  const roofSlateMat = makeRoofMat('slate', '#475569', [4, 2]);

  function buildShopHouse({
    x, z, yaw, w, d, h, wallMat, roofMat, shutterMat,
    signTitle, signSub, signColors, awningColors, hasBalcony = true,
  }) {
    const grp = new THREE.Group();
    grp.position.set(x, sampleGroundYAt(x, z), z);
    grp.rotation.y = yaw;

    // Soubassement pierre + corps principal
    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.18, 0.55, d + 0.18)), stonePlinthMat);
    plinth.position.y = 0.275;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    grp.add(plinth);

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), wallMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    // Toit à deux pentes (extrusion simple en prisme trapézoïdal)
    const roofH = Math.max(1.4, w * 0.22);
    const rShape = new THREE.Shape();
    const hw = w * 0.5 + 0.32;
    rShape.moveTo(-hw, 0);
    rShape.lineTo(hw, 0);
    rShape.lineTo(hw * 0.72, roofH);
    rShape.lineTo(-hw * 0.72, roofH);
    rShape.closePath();
    const roofGeo = track(new THREE.ExtrudeGeometry(rShape, {
      depth: d + 0.6,
      bevelEnabled: false,
    }));
    roofGeo.translate(0, 0, -(d + 0.6) * 0.5);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = h - 0.04;
    roof.castShadow = true;
    roof.receiveShadow = true;
    grp.add(roof);

    // Cheminée brique
    const chim = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 1.1, 0.65)), wallBrickMat);
    chim.position.set(w * 0.26, h + roofH * 0.85, -d * 0.18);
    chim.castShadow = true;
    grp.add(chim);

    // Vitrine rez-de-chaussée réfléchissante (+Z = façade rue)
    const fz = d * 0.5;
    const vitW = Math.min(w * 0.74, 6.2);
    const shopFrame = new THREE.Mesh(track(new THREE.BoxGeometry(vitW + 0.36, 2.55, 0.18)), frameMat);
    shopFrame.position.set(0, 1.45, fz + 0.03);
    grp.add(shopFrame);
    const shopGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(vitW, 2.15)), glassMat);
    shopGlass.position.set(0, 1.48, fz + 0.13);
    grp.add(shopGlass);

    // Enseigne lumineuse
    if (signTitle) {
      const sTex = track(makeSignTexture(signTitle, signSub || '', signColors));
      const sMat = track(new THREE.MeshStandardMaterial({
        map: sTex,
        emissiveMap: sTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.25,
        roughness: 0.35,
      }));
      emissives.push({ mat: sMat, col: new THREE.Color('#fff7ed'), base: 0.22, boost: 1.05 });
      const signMesh = new THREE.Mesh(track(new THREE.BoxGeometry(Math.min(vitW + 0.2, 5.4), 0.72, 0.14)), sMat);
      signMesh.position.set(0, 3.12, fz + 0.11);
      grp.add(signMesh);
    }

    // Store banne rayé
    if (awningColors) {
      const aTex = track(makeAwningTexture(awningColors[0], awningColors[1]));
      const aMat = track(new THREE.MeshStandardMaterial({ map: aTex, roughness: 0.72, side: THREE.DoubleSide }));
      const awning = new THREE.Mesh(track(new THREE.BoxGeometry(vitW + 0.2, 0.1, 1.35)), aMat);
      awning.position.set(0, 2.66, fz + 0.65);
      awning.rotation.x = 0.24;
      awning.castShadow = true;
      grp.add(awning);
    }

    // Fenêtres d'étage + volets + balcon éventuel
    const winCount = w >= 10 ? 3 : 2;
    const winSpan = (w - 2.4) / Math.max(1, winCount - 1);
    if (h >= 5.0) {
      for (let wi = 0; wi < winCount; wi++) {
        const wx = winCount === 1 ? 0 : -((w - 2.4) * 0.5) + wi * winSpan;
        const wy = h - 1.45;
        const winG = new THREE.Mesh(track(new THREE.PlaneGeometry(1.05, 1.38)), glassMat);
        winG.position.set(wx, wy, fz + 0.04);
        grp.add(winG);
        const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(1.24, 0.16, 0.12)), stonePlinthMat);
        lintel.position.set(wx, wy + 0.75, fz + 0.05);
        grp.add(lintel);
        for (const s of [-1, 1]) {
          const sh = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 1.38, 0.06)), shutterMat);
          sh.position.set(wx + s * 0.78, wy, fz + 0.05);
          grp.add(sh);
        }
        if (hasBalcony && wi === Math.floor(winCount / 2)) {
          const bal = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.1, 0.68)), frameMat);
          bal.position.set(wx, wy - 0.76, fz + 0.34);
          const rail = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.52, 0.05)), frameMat);
          rail.position.set(wx, wy - 0.45, fz + 0.66);
          grp.add(bal, rail);
        }
      }
    }

    if (nightLights) {
      const pl = new THREE.PointLight('#ffd699', 0, 14, 1.7);
      pl.position.set(0, 2.3, fz + 1.8);
      pl.castShadow = false;
      grp.add(pl);
      pointLights.push({ light: pl, maxI: 3.4 });
    }

    root.add(grp);
    placements.push({ obj: grp, x, z, yOff: 0 });
    return grp;
  }

  // 1. Boulangerie des Lacs (4953.30, -391.20)
  buildShopHouse({
    x: 4953.30, z: -391.20, yaw: -1.04,
    w: 9.4, d: 8.2, h: 5.4,
    wallMat: wallCreamMat, roofMat: roofSlateMat, shutterMat: shutterBlueMat,
    signTitle: 'BOULANGERIE', signSub: 'Pains & Pâtisseries · Sanguinet',
    signColors: { bg: '#2c1810', fg: '#fef3c7', accent: '#f59e0b', border: '#d97706' },
    awningColors: ['#92400e', '#fef3c7'],
  });

  // 2. Tabac-Presse Loto (4950.70, -395.60)
  buildShopHouse({
    x: 4950.70, z: -395.60, yaw: -1.04,
    w: 8.2, d: 8.0, h: 5.2,
    wallMat: wallBrickMat, roofMat: roofTileMat, shutterMat: shutterPineMat,
    signTitle: 'TABAC · PRESSE', signSub: 'Carotte · Jeux · Souvenirs',
    signColors: { bg: '#1e293b', fg: '#ffffff', accent: '#ef4444', border: '#f87171' },
    awningColors: ['#b91c1c', '#f8fafc'],
    hasBalcony: false,
  });

  // 3. Glacier · Crêperie du Bourg (4978.90, -275.80)
  buildShopHouse({
    x: 4978.90, z: -275.80, yaw: -0.92,
    w: 11.4, d: 9.2, h: 6.1,
    wallMat: wallCreamMat, roofMat: roofTileMat, shutterMat: shutterBlueMat,
    signTitle: 'GLACIER · CRÊPERIE', signSub: 'Artisanal · Place de la Mairie',
    signColors: { bg: '#0c233c', fg: '#f0f9ff', accent: '#38bdf8', border: '#7dd3fc' },
    awningColors: ['#0284c7', '#f0f9ff'],
  });

  // 4. Agence du Lac & Résidence (4985.50, -307.50) + Maison Landaise attenante (4990.40, -301.70)
  buildShopHouse({
    x: 4985.50, z: -307.50, yaw: -0.92,
    w: 11.8, d: 9.0, h: 5.4,
    wallMat: wallStoneMat, roofMat: roofSlateMat, shutterMat: shutterPineMat,
    signTitle: 'AGENCE DU LAC', signSub: 'Immobilier des Grands Lacs',
    signColors: { bg: '#0f172a', fg: '#f8fafc', accent: '#10b981', border: '#34d399' },
    awningColors: ['#065f46', '#ecfdf5'],
  });
  buildShopHouse({
    x: 4990.40, z: -301.70, yaw: -2.48,
    w: 9.8, d: 8.6, h: 4.8,
    wallMat: wallBrickMat, roofMat: roofTileMat, shutterMat: shutterBlueMat,
    hasBalcony: false,
  });

  // 5. Intégration des modèles GLB patrimoine / marché / terrasses déjà dans public/models/
  const SANGUINET_GLB_PLACEMENTS = [
    // Ancienne Poste / Annexe Mairie sur 4965.00, -402.50
    { id: 'poste_ancienne_mairie', x: 4965.0, z: -402.5, yaw: -1.04, targetMax: 16.0 },
    // Demeures patrimoniales à l'est du bourg
    { id: 'maison_maitre_1770', x: 4998.7, z: -283.9, yaw: -0.94, targetMax: 13.5 },
    { id: 'maison_basco_landaise_lillot_a', x: 5001.6, z: -275.7, yaw: 1.95, targetMax: 10.5 },
    { id: 'maison_basco_landaise_lillot_b', x: 4986.1, z: -257.4, yaw: -2.61, targetMax: 10.5 },
    // Marché de Sanguinet sur la pelouse/placette du Parc de la Mairie (24–30 m hors chaussée)
    { id: 'etal_marche_producteur', x: 4918.0, z: -282.0, yaw: 0.42 },
    { id: 'etal_marche_producteur', x: 4924.0, z: -279.0, yaw: 0.42 },
    { id: 'etal_marche_producteur', x: 4930.0, z: -276.0, yaw: 0.42 },
    { id: 'etal_marche_nocturne', x: 4921.0, z: -272.0, yaw: -2.72 },
    { id: 'etal_marche_nocturne', x: 4927.0, z: -269.0, yaw: -2.72 },
    { id: 'fontaine_sainte_rose', x: 4923.5, z: -286.5, yaw: 0.42 },
  ];

  const PROP_GLBS = [
    { file: '/models/parasol_ouvert_bleu.glb', x: 4956.5, z: -298.0, yaw: 0.2 },
    { file: '/models/parasol_ouvert_ocre.glb', x: 4959.0, z: -300.0, yaw: 1.1 },
    { file: '/models/parasol_ouvert_rouge.glb', x: 4961.5, z: -302.0, yaw: 2.0 },
    { file: '/models/rack_velos.glb', x: 4922.0, z: -324.0, yaw: 0.52 },
  ];

  const upgradeDecorGlass = grp => {
    grp.traverse(o => {
      if (!o.isMesh) return;
      if (o.name === 'glass' || /glass|vitr/i.test(o.material?.name || '')) {
        o.material = glassMat;
      }
    });
  };

  const loader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());

  const ready = (async () => {
    // Charge chaque décor Sanguinet
    await Promise.all(SANGUINET_GLB_PLACEMENTS.map(async item => {
      try {
        const src = await loadSanguinetDecor(item.id);
        if (!src || disposed) return;
        const obj = src.clone(true);
        upgradeDecorGlass(obj);
        if (item.targetMax) {
          const box = new THREE.Box3().setFromObject(obj);
          const sz = box.getSize(new THREE.Vector3());
          const curMax = Math.max(sz.x, sz.z, 0.001);
          const sc = item.targetMax / curMax;
          if (sc < 0.88 || sc > 1.25) obj.scale.setScalar(sc);
        }
        const gy = sampleGroundYAt(item.x, item.z);
        obj.position.set(item.x, gy + 0.02, item.z);
        obj.rotation.y = item.yaw || 0;
        root.add(obj);
        placements.push({ obj, x: item.x, z: item.z, yOff: 0.02 });
      } catch (e) {
        console.warn('[PlaceMairieHD decor]', item.id, e);
      }
    }));

    // Parasols & rack vélos
    await Promise.all(PROP_GLBS.map(async p => {
      try {
        const res = await fetcher(p.file);
        if (!res.ok) return;
        const buf = await res.arrayBuffer();
        if (disposed) return;
        const gltf = await new Promise((resolve, reject) => loader.parse(buf, '', resolve, reject));
        if (disposed) return;
        const model = gltf.scene;
        model.traverse(o => {
          if (!o.isMesh) return;
          o.castShadow = true;
          o.receiveShadow = true;
          owned.push(o.geometry, o.material);
        });
        const gy = sampleGroundYAt(p.x, p.z);
        model.position.set(p.x, gy + 0.02, p.z);
        model.rotation.y = p.yaw || 0;
        root.add(model);
        placements.push({ obj: model, x: p.x, z: p.z, yOff: 0.02 });
      } catch (e) {
        console.warn('[PlaceMairieHD prop]', p.file, e);
      }
    }));
  })();

  const updateLayout = () => {
    for (const p of placements) {
      p.obj.position.y = sampleGroundYAt(p.x, p.z) + (p.yOff || 0);
    }
  };

  const setNightGlow = lvl => {
    nightLevel = Math.max(0, Math.min(1, lvl));
    for (const e of emissives) {
      e.mat.emissive.copy(e.col);
      e.mat.emissiveIntensity = e.base + nightLevel * e.boost;
    }
    for (const nl of pointLights) {
      nl.light.intensity = nightLevel * nl.maxI;
    }
  };
  setNightGlow(nightLevel);

  const dispose = () => {
    disposed = true;
    for (const nl of pointLights) nl.light.dispose();
    const seen = new Set();
    for (const r of owned) {
      if (!r || seen.has(r)) continue;
      seen.add(r);
      r.dispose?.();
    }
    root.removeFromParent();
  };

  return { root, ready, updateLayout, setNightGlow, dispose };
}
