import * as THREE from 'three';
import { applyPoliigonPbr, applyPoliigonNormalRough } from './pbrTextures.js';
import { mountRealParkedCars, REAL_CAR_PALETTE } from './carFleetAssets.js';

/**
 * Réseau routier, urbain et paysager 3D haute fidélité (OSM + IGN) :
 * - Routes départementales (trottoirs sablés, marquages axiaux/rives), rues résidentielles à bordures béton,
 *   voies de desserte, chemins piétons stabilisés et pistes cyclables vertes (Vélodyssée)
 * - Ronds-points aménagés en 3D (bordure granit, dôme sablé, massif arbustif) et passages piétons zébrés
 * - Parkings 3D drapés sur le relief avec bordures béton, marquage des places au sol et voitures 3D instanciées
 * - Parvis civiques & cours d'école (Place du Marché, Place de la Mairie, écoles) en béton désactivé / pavés clairs
 * - Cimetière central avec mur d'enceinte crépi à chaperon de tuiles, allées de gravier, caveaux 3D et cyprès
 * - Haies taillées, clôtures bois landaises et lampadaires arqués le long des avenues principales
 */

function setupRoadTex(cv, { srgb = true, wrapS = THREE.ClampToEdgeWrapping, wrapT = THREE.RepeatWrapping, maxAniso = 8 } = {}) {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeRoadTexture(kind, maxAniso = 8) {
  const isHiRes = kind === 'main' || kind === 'local' || kind === 'service';
  const W = isHiRes ? 512 : 256;
  const H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  let seed = kind === 'main' ? 1049 : kind === 'local' ? 2081 : kind === 'cycle' ? 3119 : kind === 'service' ? 4153 : 5189;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  if (kind === 'cycle') {
    // Piste cyclable landaise (Vélodyssée) : enrobé ocre-sable chaleureux, lisse, rives blanches discrètes
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0.00, 'rgba(164, 138, 108, 0.0)');
    grad.addColorStop(0.12, 'rgba(162, 136, 106, 0.90)');
    grad.addColorStop(0.50, 'rgba(154, 128, 98, 0.96)');
    grad.addColorStop(0.88, 'rgba(162, 136, 106, 0.90)');
    grad.addColorStop(1.00, 'rgba(164, 138, 108, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 1800; i++) {
      const x = 26 + rnd() * 204, y = rnd() * H;
      ctx.fillStyle = rnd() < 0.52 ? 'rgba(255,248,234,0.08)' : 'rgba(68,52,36,0.075)';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = 'rgba(244, 240, 232, 0.52)';
    ctx.fillRect(36, 0, 3.5, H);
    ctx.fillRect(216.5, 0, 3.5, H);
  } else if (kind === 'main') {
    // Enrobé départemental landais HD : accotement sable/granit fondu + bordure granit nette + caniveau AO + bandes de roulement
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0.00, 'rgba(178, 166, 144, 0.0)');
    grad.addColorStop(0.055, 'rgba(178, 166, 144, 0.56)');
    grad.addColorStop(0.092, 'rgba(186, 178, 164, 0.94)');
    grad.addColorStop(0.128, 'rgba(168, 162, 152, 0.98)'); // bordure granit clair
    grad.addColorStop(0.140, 'rgba(42, 46, 54, 0.98)');    // ombre nette de caniveau
    grad.addColorStop(0.158, 'rgba(63, 69, 80, 0.99)');
    grad.addColorStop(0.500, 'rgba(53, 58, 67, 0.99)');
    grad.addColorStop(0.842, 'rgba(63, 69, 80, 0.99)');
    grad.addColorStop(0.860, 'rgba(42, 46, 54, 0.98)');
    grad.addColorStop(0.872, 'rgba(168, 162, 152, 0.98)');
    grad.addColorStop(0.908, 'rgba(186, 178, 164, 0.94)');
    grad.addColorStop(0.945, 'rgba(178, 166, 144, 0.56)');
    grad.addColorStop(1.00, 'rgba(178, 166, 144, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Joints transversaux des bordures granit (tous les ~32 px = ~1,25 m)
    ctx.fillStyle = 'rgba(72, 68, 62, 0.36)';
    for (let y = 0; y < H; y += 32) {
      ctx.fillRect(46, y, 22, 1.6);
      ctx.fillRect(W - 68, y, 22, 1.6);
    }

    // 4 bandes de roulement (2 traces de pneus par voie, bitume poli plus sombre)
    const trackGrad = (cx, half) => {
      const g = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
      g.addColorStop(0.0, 'rgba(58, 62, 70, 0.0)');
      g.addColorStop(0.5, 'rgba(58, 62, 70, 0.28)');
      g.addColorStop(1.0, 'rgba(58, 62, 70, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - half, 0, half * 2, H);
    };
    trackGrad(W * 0.24, 24);
    trackGrad(W * 0.39, 24);
    trackGrad(W * 0.61, 24);
    trackGrad(W * 0.76, 24);

    // Joint longitudinal bitumineux au centre de la chaussée
    ctx.fillStyle = 'rgba(52, 56, 64, 0.28)';
    ctx.fillRect(W * 0.5 - 2.5, 0, 5, H);

    // Granulats minéraux fins (chaussée + gravier sur accotements)
    for (let i = 0; i < 6400; i++) {
      const x = 18 + rnd() * (W - 36), y = rnd() * H;
      const sz = rnd() < 0.72 ? 1.5 : 2.5;
      const onShoulder = x < 50 || x > W - 50;
      ctx.fillStyle = onShoulder
        ? (rnd() < 0.5 ? 'rgba(248,238,218,0.11)' : 'rgba(92,78,58,0.11)')
        : (rnd() < 0.52 ? 'rgba(245,244,240,0.065)' : 'rgba(24,28,34,0.08)');
      ctx.fillRect(x, y, sz, sz);
    }

    // Marquages routiers thermoplastiques blanc cassé (rives + axe T1)
    ctx.fillStyle = 'rgba(232, 231, 224, 0.54)';
    ctx.fillRect(84, 0, 7.5, H);
    ctx.fillRect(W - 91.5, 0, 7.5, H);

    ctx.fillStyle = 'rgba(236, 235, 228, 0.66)';
    ctx.fillRect(W * 0.5 - 4.2, 36, 8.4, 156);
    ctx.fillRect(W * 0.5 - 4.2, 292, 8.4, 156);

    // Micro-usure de bitume sur les marquages
    for (let i = 0; i < 280; i++) {
      const y = rnd() * H;
      const mx = i % 3 === 0 ? 83 + rnd() * 10 : i % 3 === 1 ? W - 93 + rnd() * 10 : W * 0.5 - 5 + rnd() * 10;
      ctx.fillStyle = 'rgba(104, 108, 116, 0.42)';
      ctx.fillRect(mx, y, 3.2, 2.2);
    }
  } else if (kind === 'local') {
    // Rue résidentielle en enrobé gris clair patiné (bien différencié de la D652) + bordures granit douces
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0.00, 'rgba(178, 168, 150, 0.0)');
    grad.addColorStop(0.065, 'rgba(180, 170, 154, 0.54)');
    grad.addColorStop(0.100, 'rgba(168, 162, 152, 0.92)'); // bordure béton/granit
    grad.addColorStop(0.130, 'rgba(46, 50, 58, 0.97)');    // caniveau AO
    grad.addColorStop(0.150, 'rgba(64, 69, 77, 0.99)');
    grad.addColorStop(0.500, 'rgba(56, 61, 69, 0.99)');
    grad.addColorStop(0.850, 'rgba(64, 69, 77, 0.99)');
    grad.addColorStop(0.870, 'rgba(46, 50, 58, 0.97)');
    grad.addColorStop(0.900, 'rgba(168, 162, 152, 0.92)');
    grad.addColorStop(0.935, 'rgba(180, 170, 154, 0.54)');
    grad.addColorStop(1.00, 'rgba(178, 168, 150, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Joints des bordures de trottoir
    ctx.fillStyle = 'rgba(78, 74, 68, 0.30)';
    for (let y = 0; y < H; y += 36) {
      ctx.fillRect(48, y, 18, 1.5);
      ctx.fillRect(W - 66, y, 18, 1.5);
    }

    // 2 traces de pneus adoucies (chaussée résidentielle partagée)
    for (const cx of [W * 0.34, W * 0.66]) {
      const g = ctx.createLinearGradient(cx - 32, 0, cx + 32, 0);
      g.addColorStop(0.0, 'rgba(66, 70, 78, 0.0)');
      g.addColorStop(0.5, 'rgba(66, 70, 78, 0.22)');
      g.addColorStop(1.0, 'rgba(66, 70, 78, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 32, 0, 64, H);
    }

    for (let i = 0; i < 4400; i++) {
      const x = 22 + rnd() * (W - 44), y = rnd() * H;
      const sz = rnd() < 0.72 ? 1.5 : 2.3;
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(248,246,242,0.06)' : 'rgba(30,34,40,0.07)';
      ctx.fillRect(x, y, sz, sz);
    }
  } else if (kind === 'service') {
    // Allée de desserte / accès parking : enrobé net assorti aux rues et parkings (sans flou ni cailloux géants)
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0.000, 'rgba(110, 108, 104, 0.0)');
    grad.addColorStop(0.025, 'rgba(166, 162, 156, 0.65)');
    grad.addColorStop(0.030, 'rgba(176, 172, 166, 0.94)');
    grad.addColorStop(0.055, 'rgba(166, 162, 156, 0.96)');
    grad.addColorStop(0.060, 'rgba(58, 62, 68, 0.98)');
    grad.addColorStop(0.075, 'rgba(88, 92, 98, 0.99)');
    grad.addColorStop(0.500, 'rgba(78, 82, 88, 0.99)');
    grad.addColorStop(0.925, 'rgba(88, 92, 98, 0.99)');
    grad.addColorStop(0.940, 'rgba(58, 62, 68, 0.98)');
    grad.addColorStop(0.945, 'rgba(166, 162, 156, 0.96)');
    grad.addColorStop(0.970, 'rgba(176, 172, 166, 0.94)');
    grad.addColorStop(0.975, 'rgba(166, 162, 156, 0.65)');
    grad.addColorStop(1.000, 'rgba(110, 108, 104, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 3200; i++) {
      const x = 36 + rnd() * (W - 72), y = rnd() * H;
      const sz = rnd() < 0.7 ? 1.2 : 1.8;
      ctx.fillStyle = rnd() < 0.52 ? 'rgba(244,244,240,0.065)' : 'rgba(26,28,34,0.08)';
      ctx.fillRect(x, y, sz, sz);
    }
  } else {
    // Sentier pédestre & chemin forestier landais : sable compacté chaleureux à bords fondus
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0.00, 'rgba(168, 150, 118, 0.0)');
    grad.addColorStop(0.20, 'rgba(168, 150, 118, 0.56)');
    grad.addColorStop(0.50, 'rgba(176, 158, 126, 0.72)');
    grad.addColorStop(0.80, 'rgba(168, 150, 118, 0.56)');
    grad.addColorStop(1.00, 'rgba(168, 150, 118, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 1400; i++) {
      const x = 40 + rnd() * 176, y = rnd() * H;
      ctx.fillStyle = rnd() < 0.55 ? 'rgba(242,230,202,0.11)' : 'rgba(84,68,46,0.10)';
      ctx.fillRect(x, y, 2, 2);
    }
  }

  return setupRoadTex(cv, { srgb: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.RepeatWrapping, maxAniso });
}

function makeRoadPbrMaps(kind, maxAniso = 8) {
  // Cartes linéaires (THREE.NoColorSpace) roughnessMap & bumpMap coordonnées pour main/local :
  // - traces de pneus légèrement plus lisses/satinées (accrochent le soleil rasant de l'heure dorée)
  // - granulats minéraux & accotements sablés très mats
  // - relief net des bordures granit, joints et caniveaux
  const W = 512, H = 512;
  const rCv = document.createElement('canvas'); rCv.width = W; rCv.height = H;
  const rCtx = rCv.getContext('2d');
  const bCv = document.createElement('canvas'); bCv.width = W; bCv.height = H;
  const bCtx = bCv.getContext('2d');

  const isMain = kind === 'main';
  let seed = isMain ? 7309 : 8423;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // --- 1. RoughnessMap (canal G * roughness=1.0 : 246=0.96 très mat, 126=0.49 satiné) ---
  const rGrad = rCtx.createLinearGradient(0, 0, W, 0);
  rGrad.addColorStop(0.00, 'rgb(246,246,246)'); // sable accotement très mat
  rGrad.addColorStop(0.09, 'rgb(242,242,242)');
  rGrad.addColorStop(0.115, 'rgb(222,222,222)'); // bordure granit
  rGrad.addColorStop(0.138, 'rgb(238,238,238)'); // caniveau poussiéreux mat
  rGrad.addColorStop(0.165, 'rgb(218,218,218)'); // enrobé minéral brut
  rGrad.addColorStop(0.500, 'rgb(224,224,224)'); // axe central peu roulé
  rGrad.addColorStop(0.835, 'rgb(218,218,218)');
  rGrad.addColorStop(0.862, 'rgb(238,238,238)');
  rGrad.addColorStop(0.885, 'rgb(222,222,222)');
  rGrad.addColorStop(0.91, 'rgb(242,242,242)');
  rGrad.addColorStop(1.00, 'rgb(246,246,246)');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, W, H);

  // Traces de pneus polies : plus lisses (roughness ~0.48..0.56) pour reflets dorés rasants
  const tracks = isMain
    ? [[W * 0.24, 28, 122], [W * 0.39, 28, 128], [W * 0.61, 28, 128], [W * 0.76, 28, 122]]
    : [[W * 0.34, 36, 138], [W * 0.66, 36, 138]];
  for (const [cx, half, glossVal] of tracks) {
    const tg = rCtx.createLinearGradient(cx - half, 0, cx + half, 0);
    tg.addColorStop(0.0, `rgba(${glossVal},${glossVal},${glossVal},0.0)`);
    tg.addColorStop(0.5, `rgba(${glossVal},${glossVal},${glossVal},0.92)`);
    tg.addColorStop(1.0, `rgba(${glossVal},${glossVal},${glossVal},0.0)`);
    rCtx.fillStyle = tg;
    rCtx.fillRect(cx - half, 0, half * 2, H);
  }
  // Subtiles stries longitudinales de roulement
  for (let i = 0; i < 64; i++) {
    const tr = tracks[i % tracks.length];
    const x = tr[0] + (rnd() - 0.5) * tr[1] * 1.1;
    const v = tr[2] - 10 + Math.round(rnd() * 24);
    rCtx.fillStyle = `rgba(${v},${v},${v},0.28)`;
    rCtx.fillRect(x, 0, 1.5 + rnd() * 2.5, H);
  }
  // Peinture thermoplastique légèrement plus lisse que le granulat brut
  if (isMain) {
    rCtx.fillStyle = 'rgba(170,170,170,0.72)';
    rCtx.fillRect(84, 0, 7.5, H);
    rCtx.fillRect(W - 91.5, 0, 7.5, H);
    rCtx.fillRect(W * 0.5 - 4.2, 36, 8.4, 156);
    rCtx.fillRect(W * 0.5 - 4.2, 292, 8.4, 156);
  }
  // Micro-grain de rugosité d'agrégats
  for (let i = 0; i < 5600; i++) {
    const x = rnd() * W, y = rnd() * H;
    const v = rnd() < 0.5 ? 245 : 172;
    rCtx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    rCtx.fillRect(x, y, 2, 2);
  }

  // --- 2. BumpMap (hauteur linéaire : bordures granit en relief, caniveau creusé, agrégats, joint axial) ---
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, W, H);

  // Bordures granit surélevées + caniveau abaissé
  const curbL = isMain ? 48 : 50;
  const curbW = isMain ? 20 : 16;
  bCtx.fillStyle = 'rgb(220,220,220)';
  bCtx.fillRect(curbL, 0, curbW, H);
  bCtx.fillRect(W - curbL - curbW, 0, curbW, H);
  // Caniveau creusé contre la bordure
  bCtx.fillStyle = 'rgb(84,84,84)';
  bCtx.fillRect(curbL + curbW, 0, 7, H);
  bCtx.fillRect(W - curbL - curbW - 7, 0, 7, H);
  // Joints de pierre de bordure
  bCtx.fillStyle = 'rgb(64,64,64)';
  const jointStep = isMain ? 32 : 36;
  for (let y = 0; y < H; y += jointStep) {
    bCtx.fillRect(curbL, y, curbW, 2);
    bCtx.fillRect(W - curbL - curbW, y, curbW, 2);
  }
  // Légères ornières compactées dans les traces de pneus
  for (const [cx, half] of tracks) {
    const bg = bCtx.createLinearGradient(cx - half, 0, cx + half, 0);
    bg.addColorStop(0.0, 'rgba(104,104,104,0.0)');
    bg.addColorStop(0.5, 'rgba(104,104,104,0.55)');
    bg.addColorStop(1.0, 'rgba(104,104,104,0.0)');
    bCtx.fillStyle = bg;
    bCtx.fillRect(cx - half, 0, half * 2, H);
  }
  // Joint central d'enrobé + surépaisseur peinture thermoplastique
  if (isMain) {
    bCtx.fillStyle = 'rgb(76,76,76)';
    bCtx.fillRect(W * 0.5 - 2, 0, 4, H);
    bCtx.fillStyle = 'rgba(162,162,162,0.75)';
    bCtx.fillRect(84, 0, 7.5, H);
    bCtx.fillRect(W - 91.5, 0, 7.5, H);
    bCtx.fillRect(W * 0.5 - 4.2, 36, 8.4, 156);
    bCtx.fillRect(W * 0.5 - 4.2, 292, 8.4, 156);
  }
  // Relief minéral des granulats (plus gros sur accotements, plus fin dans les traces polies)
  for (let i = 0; i < 7200; i++) {
    const x = rnd() * W, y = rnd() * H;
    const onShoulder = x < curbL || x > W - curbL;
    const v = rnd() < 0.5 ? (onShoulder ? 195 : 168) : (onShoulder ? 68 : 92);
    const sz = onShoulder ? 2.4 : 1.6;
    bCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    bCtx.fillRect(x, y, sz, sz);
  }

  return {
    roughnessMap: setupRoadTex(rCv, { srgb: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.RepeatWrapping, maxAniso }),
    bumpMap: setupRoadTex(bCv, { srgb: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.RepeatWrapping, maxAniso }),
  };
}

function makeParkingTexture(isGravel, maxAniso = 8) {
  // Tuile répétable 16 m × 5,1 m : 2 rangées de places de 5 m + allée de 6 m
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = isGravel ? '#b2a588' : '#454b55';
  ctx.fillRect(0, 0, 512, 256);

  let s = isGravel ? 9137 : 4219;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 4200; i++) {
    const x = rnd() * 512, y = rnd() * 256;
    const sz = rnd() < 0.7 ? 1.8 : 3.0;
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(248,246,242,0.06)' : 'rgba(32,36,42,0.07)';
    ctx.fillRect(x, y, sz, sz);
  }

  if (!isGravel) {
    // Allée centrale légèrement patinée par les manœuvres
    const aisleGrad = ctx.createLinearGradient(156, 0, 356, 0);
    aisleGrad.addColorStop(0.0, 'rgba(64, 68, 76, 0.0)');
    aisleGrad.addColorStop(0.25, 'rgba(64, 68, 76, 0.16)');
    aisleGrad.addColorStop(0.75, 'rgba(64, 68, 76, 0.16)');
    aisleGrad.addColorStop(1.0, 'rgba(64, 68, 76, 0.0)');
    ctx.fillStyle = aisleGrad;
    ctx.fillRect(156, 0, 200, 256);

    // Légères auréoles de stationnement au centre des places
    for (const cy of [64, 192]) {
      for (const cx of [78, 434]) {
        const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 38);
        rg.addColorStop(0, 'rgba(46, 50, 56, 0.16)');
        rg.addColorStop(1, 'rgba(46, 50, 56, 0.0)');
        ctx.fillStyle = rg;
        ctx.fillRect(cx - 40, cy - 40, 80, 80);
      }
    }

    // Marquage blanc cassé patiné des places (moins agressif que du blanc pur)
    ctx.fillStyle = 'rgba(232, 235, 230, 0.64)';
    for (const y of [4, 132]) {
      ctx.fillRect(10, y, 140, 5);
      ctx.fillRect(362, y, 140, 5);
    }
    // T de délimitation côté allée
    ctx.fillRect(146, 0, 4.5, 24);
    ctx.fillRect(146, 118, 4.5, 32);
    ctx.fillRect(362, 0, 4.5, 24);
    ctx.fillRect(362, 118, 4.5, 32);

    // Usure subtile sur les lignes de parking
    for (let i = 0; i < 160; i++) {
      const y = rnd() < 0.5 ? 3 + rnd() * 7 : 131 + rnd() * 7;
      const x = rnd() < 0.5 ? 10 + rnd() * 140 : 362 + rnd() * 140;
      ctx.fillStyle = 'rgba(69, 75, 85, 0.45)';
      ctx.fillRect(x, y, 4, 3);
    }
  } else {
    // Rondins de bois / léger lignage de parking sablé landais
    ctx.fillStyle = 'rgba(128, 108, 78, 0.38)';
    ctx.fillRect(0, 4, 144, 5);
    ctx.fillRect(368, 4, 144, 5);
  }

  return setupRoadTex(cv, { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, maxAniso });
}

function makePlazaTexture(maxAniso = 8) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#9c9589';
  ctx.fillRect(0, 0, 256, 256);
  let s = 7717;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,252,244,0.06)' : 'rgba(65,58,48,0.06)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  ctx.strokeStyle = 'rgba(122, 114, 100, 0.36)';
  ctx.lineWidth = 2;
  for (let k = 0; k <= 256; k += 32) {
    ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, k); ctx.lineTo(256, k); ctx.stroke();
  }
  return setupRoadTex(cv, { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, maxAniso });
}

function makeCemeteryGroundTexture(maxAniso = 8) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#afa695';
  ctx.fillRect(0, 0, 128, 128);
  let s = 3191;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,255,250,0.07)' : 'rgba(85,78,66,0.08)';
    ctx.fillRect(rnd() * 128, rnd() * 128, 2, 2);
  }
  return setupRoadTex(cv, { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, maxAniso });
}

function makeCrosswalkTexture(maxAniso = 8) {
  // Passages piétons HD (512×256) : bandes thermoplastiques usées réalistement dans les couloirs de roues + roughnessMap linéaire
  const W = 512, H = 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const rCv = document.createElement('canvas'); rCv.width = W; rCv.height = H;
  const rCtx = rCv.getContext('2d');

  ctx.clearRect(0, 0, W, H);
  rCtx.fillStyle = 'rgb(218,218,218)';
  rCtx.fillRect(0, 0, W, H);

  for (let x = 28; x < W - 28; x += 86) {
    // Bandes blanc cassé à léger dégradé interne
    const g = ctx.createLinearGradient(x, 22, x, H - 22);
    g.addColorStop(0.0, 'rgba(226, 226, 218, 0.72)');
    g.addColorStop(0.5, 'rgba(238, 238, 231, 0.82)');
    g.addColorStop(1.0, 'rgba(226, 226, 218, 0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 22, 48, H - 44);
    // Peinture thermoplastique un peu plus lisse que le bitume
    rCtx.fillStyle = 'rgb(166,166,166)';
    rCtx.fillRect(x, 22, 48, H - 44);
  }

  let s = 6131;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  // Abrasion ciblée dans les 2 couloirs de pneus (U ~ 25% et 75% de la traversée)
  ctx.globalCompositeOperation = 'destination-out';
  for (const wx of [W * 0.23, W * 0.37, W * 0.63, W * 0.77]) {
    const wg = ctx.createLinearGradient(wx - 28, 0, wx + 28, 0);
    wg.addColorStop(0.0, 'rgba(0,0,0,0.0)');
    wg.addColorStop(0.5, 'rgba(0,0,0,0.32)');
    wg.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    ctx.fillStyle = wg;
    ctx.fillRect(wx - 28, 20, 56, H - 40);
  }
  for (let i = 0; i < 820; i++) {
    const rx = 20 + rnd() * (W - 40), ry = 20 + rnd() * (H - 40);
    const w = 2 + rnd() * 5, h = 2 + rnd() * 4;
    ctx.fillStyle = `rgba(0,0,0,${0.12 + rnd() * 0.28})`;
    ctx.fillRect(rx, ry, w, h);
    rCtx.fillStyle = 'rgba(226,226,226,0.45)';
    rCtx.fillRect(rx, ry, w, h);
  }
  ctx.globalCompositeOperation = 'source-over';
  // Traces de gomme subtiles traversant les bandes
  ctx.fillStyle = 'rgba(42, 46, 52, 0.14)';
  for (const wx of [W * 0.23, W * 0.37, W * 0.63, W * 0.77]) {
    ctx.fillRect(wx - 10, 26, 20, H - 52);
  }

  return {
    map: setupRoadTex(cv, { srgb: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, maxAniso }),
    roughnessMap: setupRoadTex(rCv, { srgb: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, maxAniso }),
  };
}

function densifyPolyline(pts, maxStep = 6.0) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d < 0.3) continue;
    const n = Math.max(1, Math.ceil(d / maxStep));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function detectRoadJunctions(data, clipFilter = null) {
  const specs = [
    { key: 'main',    halfW: 3.9 },
    { key: 'local',   halfW: 2.9 },
    { key: 'service', halfW: 2.1 },
  ];
  // 1. Hache chaque sommet sur une grille 1.8 m en stockant la direction locale de chaque branche
  const cellSize = 1.8;
  const cells = new Map();
  const segs = [];
  const endpoints = [];
  let lineUid = 0;

  for (const sp of specs) {
    const lines = Array.isArray(data?.[sp.key]) ? data[sp.key] : [];
    for (let li = 0; li < lines.length; li++) {
      const pts = lines[li];
      if (!pts || pts.length < 2) continue;
      const uid = lineUid++;
      for (let k = 0; k < pts.length; k++) {
        const [x, z] = pts[k];
        if (clipFilter && !clipFilter(x, z)) continue;
        const pPrev = pts[Math.max(0, k - 1)];
        const pNext = pts[Math.min(pts.length - 1, k + 1)];
        let dx = pNext[0] - pPrev[0], dz = pNext[1] - pPrev[1];
        const dl = Math.hypot(dx, dz) || 1;
        dx /= dl; dz /= dl;

        const cx = Math.round(x / cellSize), cz = Math.round(z / cellSize);
        const key = `${cx},${cz}`;
        let entry = cells.get(key);
        if (!entry) { entry = { x, z, maxW: sp.halfW, uids: new Set(), dirs: [] }; cells.set(key, entry); }
        if (!entry.uids.has(uid)) {
          entry.uids.add(uid);
          entry.dirs.push([dx, dz]);
        }
        if (sp.halfW > entry.maxW) entry.maxW = sp.halfW;
        if (k === 0 || k === pts.length - 1) endpoints.push({ x, z, halfW: sp.halfW, uid, dx, dz });
        if (k < pts.length - 1) {
          const b = pts[k + 1];
          segs.push({ ax: x, az: z, bx: b[0], bz: b[1], halfW: sp.halfW, uid });
        }
      }
    }
  }

  // Ne garde que les VRAIS carrefours (>= 3 branches OU 2 branches formant un angle > 38° — ignore les simples raccords OSM en ligne droite !)
  const rawNodes = [];
  for (const e of cells.values()) {
    if (e.uids.size < 2) continue;
    let isRealJunction = e.uids.size >= 3;
    if (!isRealJunction && e.dirs.length >= 2) {
      const d0 = e.dirs[0], d1 = e.dirs[1];
      const absDot = Math.abs(d0[0] * d1[0] + d0[1] * d1[1]);
      if (absDot < 0.78) isRealJunction = true; // > ~38°
    }
    if (isRealJunction) rawNodes.push({ x: e.x, z: e.z, r: e.maxW * 0.82 });
  }

  // 2. Détecte les jonctions en T où une extrémité arrive perpendiculairement/en biais sur un segment d'une autre route
  const segBucketSize = 32;
  const segGrid = new Map();
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const x0 = Math.floor(Math.min(s.ax, s.bx) / segBucketSize);
    const x1 = Math.floor(Math.max(s.ax, s.bx) / segBucketSize);
    const z0 = Math.floor(Math.min(s.az, s.bz) / segBucketSize);
    const z1 = Math.floor(Math.max(s.az, s.bz) / segBucketSize);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const k = `${gx},${gz}`;
        let arr = segGrid.get(k);
        if (!arr) { arr = []; segGrid.set(k, arr); }
        arr.push(s);
      }
    }
  }
  for (let i = 0; i < endpoints.length; i++) {
    const ep = endpoints[i];
    const gx = Math.floor(ep.x / segBucketSize), gz = Math.floor(ep.z / segBucketSize);
    let bestD = 4.2, bestX = ep.x, bestZ = ep.z, bestW = ep.halfW;
    let found = false;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const arr = segGrid.get(`${gx + dx},${gz + dz}`);
        if (!arr) continue;
        for (let j = 0; j < arr.length; j++) {
          const s = arr[j];
          if (s.uid === ep.uid) continue;
          const sdx = s.bx - s.ax, sdz = s.bz - s.az;
          const l2 = sdx * sdx + sdz * sdz;
          const sl = Math.sqrt(l2) || 1;
          const absDot = Math.abs(ep.dx * (sdx / sl) + ep.dz * (sdz / sl));
          if (absDot > 0.91) continue; // Ignore les simples prolongements colinéaires !
          const t = l2 > 1e-4 ? Math.max(0, Math.min(1, ((ep.x - s.ax) * sdx + (ep.z - s.az) * sdz) / l2)) : 0;
          const px = s.ax + sdx * t, pz = s.az + sdz * t;
          const d = Math.hypot(ep.x - px, ep.z - pz);
          if (d < bestD) {
            bestD = d; bestX = px; bestZ = pz; bestW = Math.max(ep.halfW, s.halfW); found = true;
          }
        }
      }
    }
    if (found) rawNodes.push({ x: bestX, z: bestZ, r: bestW * 0.96 });
  }

  // 3. Fusionne les nœuds très proches (< 4.2 m) en un seul tablier de carrefour propre
  const merged = [];
  for (const n of rawNodes) {
    let hit = null;
    for (let i = 0; i < merged.length; i++) {
      const m = merged[i];
      if (Math.hypot(n.x - m.x, n.z - m.z) < 4.2) { hit = m; break; }
    }
    if (hit) {
      hit.x = (hit.x + n.x) * 0.5;
      hit.z = (hit.z + n.z) * 0.5;
      if (n.r > hit.r) hit.r = n.r;
    } else {
      merged.push({ ...n });
    }
  }
  return merged;
}

function makeRadialFeatherAlphaTex() {
  const N = 128;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  // Fondu radial doux pour combler les angles de carrefour sans jamais créer de disque opaque
  const g = ctx.createRadialGradient(N / 2, N / 2, N * 0.10, N / 2, N / 2, N * 0.48);
  g.addColorStop(0.00, 'rgba(215,215,215,1.0)');
  g.addColorStop(0.45, 'rgba(185,185,185,1.0)');
  g.addColorStop(0.76, 'rgba(90,90,90,1.0)');
  g.addColorStop(1.00, 'rgba(0,0,0,1.0)');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, N, N);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, N, N);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.channel = 1; // Lit uv1 (coordonnées locales [0..1] du disque) tandis que normal/rough lisent uv (mètres monde)
  return t;
}

function buildJunctionApronsGeo(nodes) {
  if (!nodes.length) return null;
  const verts = [], uvs = [], uv1s = [], indices = [], xzMeta = [];
  const segs = 16;
  let vBase = 0;
  for (const n of nodes) {
    const cIdx = vBase++;
    verts.push(n.x, 0, n.z);
    uvs.push(n.x / 3.0, n.z / 3.0);
    uv1s.push(0.5, 0.5);
    xzMeta.push([n.x, n.z]);
    for (let k = 0; k <= segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const px = n.x + ca * n.r, pz = n.z + sa * n.r;
      verts.push(px, 0, pz);
      uvs.push(px / 3.0, pz / 3.0);
      uv1s.push(0.5 + ca * 0.5, 0.5 + sa * 0.5);
      xzMeta.push([px, pz]);
    }
    for (let k = 0; k < segs; k++) {
      // Winding CCW orienté +Y vers le ciel
      indices.push(cIdx, cIdx + 2 + k, cIdx + 1 + k);
    }
    vBase += segs + 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1s, 2));
  geo.setIndex(indices);
  return { geo, xzMeta };
}

function buildRibbonLayer(polylines, width, vScale, clipFilter = null, junctionNodes = null) {
  const halfW = width * 0.5;
  const verts = [];
  const uvs = [];
  const indices = [];
  const xzMeta = [];
  let vBase = 0;

  const isNearJunction = (x, z) => {
    if (!junctionNodes || !junctionNodes.length) return false;
    for (let i = 0; i < junctionNodes.length; i++) {
      const j = junctionNodes[i];
      const dx = x - j.x, dz = z - j.z;
      if (dx * dx + dz * dz < (j.r + 1.5) * (j.r + 1.5)) return true;
    }
    return false;
  };

  // Demi-disque d'extrémité doux en enrobé pur (uniquement sur les vraies impasses hors carrefour)
  const pushRoundCap = (cx, cz, nx, nz, dirSign, vCoord) => {
    const segs = 10;
    const capR = halfW * 0.80;
    const cIdx = vBase++;
    verts.push(cx, 0, cz);
    uvs.push(0.36, vCoord);
    xzMeta.push([cx, cz]);
    const tx = nz * dirSign, tz = -nx * dirSign; // vecteur tangent sortant
    const baseAng = Math.atan2(nz, nx);
    const dirCheck = Math.cos(baseAng + Math.PI * 0.5) * tx + Math.sin(baseAng + Math.PI * 0.5) * tz;
    const stepSign = dirCheck >= 0 ? 1 : -1;
    for (let k = 0; k <= segs; k++) {
      const a = baseAng + stepSign * (k / segs) * Math.PI;
      const px = cx + Math.cos(a) * capR, pz = cz + Math.sin(a) * capR;
      verts.push(px, 0, pz);
      uvs.push(0.36, vCoord);
      xzMeta.push([px, pz]);
    }
    for (let k = 0; k < segs; k++) {
      const i1 = cIdx + 1 + k, i2 = cIdx + 2 + k;
      if (stepSign > 0) indices.push(cIdx, i2, i1);
      else indices.push(cIdx, i1, i2);
    }
    vBase += segs + 1;
  };

  for (const rawPts of polylines) {
    if (!rawPts || rawPts.length < 2) continue;
    const isClosedLoop = Math.hypot(rawPts[0][0] - rawPts[rawPts.length - 1][0], rawPts[0][1] - rawPts[rawPts.length - 1][1]) < 0.8;
    const dense = densifyPolyline(rawPts, 5.5);
    const runs = [];
    if (clipFilter) {
      let cur = [];
      for (const pt of dense) {
        if (clipFilter(pt[0], pt[1])) cur.push(pt);
        else { if (cur.length >= 2) runs.push(cur); cur = []; }
      }
      if (cur.length >= 2) runs.push(cur);
    } else if (dense.length >= 2) {
      runs.push(dense);
    }

    for (const pts of runs) {
      const cumD = [0];
      for (let i = 1; i < pts.length; i++) {
        cumD.push(cumD[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      }
      let startNx = 0, startNz = 1, endNx = 0, endNz = 1;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const d = cumD[i];
        let nx = 0, nz = 1, miter = 1.0;
        if (i === 0 || i === pts.length - 1) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const tx = next[0] - prev[0], tz = next[1] - prev[1];
          const tl = Math.hypot(tx, tz) || 1;
          nx = -tz / tl; nz = tx / tl;
        } else {
          // Vrai miter borné pour éviter tout pincement dans les virages serrés
          const p0 = pts[i - 1], p2 = pts[i + 1];
          const dx1 = p[0] - p0[0], dz1 = p[1] - p0[1], l1 = Math.hypot(dx1, dz1) || 1;
          const dx2 = p2[0] - p[0], dz2 = p2[1] - p[1], l2 = Math.hypot(dx2, dz2) || 1;
          const n1x = -dz1 / l1, n1z = dx1 / l1;
          const n2x = -dz2 / l2, n2z = dx2 / l2;
          const mx = n1x + n2x, mz = n1z + n2z;
          const ml = Math.hypot(mx, mz);
          if (ml > 1e-4) {
            nx = mx / ml; nz = mz / ml;
            const dot = nx * n1x + nz * n1z;
            miter = Math.min(1.42, 1.0 / Math.max(0.50, dot));
          } else {
            nx = n1x; nz = n1z;
          }
        }
        if (i === 0) { startNx = nx; startNz = nz; }
        if (i === pts.length - 1) { endNx = nx; endNz = nz; }

        const effHalfW = halfW * miter;
        const lx = p[0] - nx * effHalfW, lz = p[1] - nz * effHalfW;
        const rx = p[0] + nx * effHalfW, rz = p[1] + nz * effHalfW;
        verts.push(lx, 0, lz, rx, 0, rz);
        uvs.push(0, d / vScale, 1, d / vScale);
        // Stocke l'axe central [cx, cz] sur les paires gauche/droite pour le nivellement transversal (geo-flatten)
        xzMeta.push([lx, lz, p[0], p[1]], [rx, rz, p[0], p[1]]);

        if (i < pts.length - 1) {
          // Ordre (a, b, c) et (b, dIdx, c) : normale orientée +Y vers le ciel !
          const a = vBase + i * 2, b = a + 1, c = a + 2, dIdx = a + 3;
          indices.push(a, b, c, b, dIdx, c);
        }
      }
      vBase += pts.length * 2;

      if (!isClosedLoop) {
        if (!isNearJunction(pts[0][0], pts[0][1])) {
          pushRoundCap(pts[0][0], pts[0][1], startNx, startNz, -1, 0);
        }
        const last = pts[pts.length - 1];
        if (!isNearJunction(last[0], last[1])) {
          pushRoundCap(last[0], last[1], endNx, endNz, 1, cumD[pts.length - 1] / vScale);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return { geo, xzMeta };
}

// Orientation principale d'un polygone (longueur pondérée modulo 90°)
function dominantPolyFrame(pts) {
  let bestLen = -1, bestAng = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L > bestLen) { bestLen = L; bestAng = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  }
  const c = Math.cos(bestAng), sn = Math.sin(bestAng);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of pts) {
    const u = x * c + z * sn, v = -x * sn + z * c;
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  return { c, sn, u0, u1, v0, v1 };
}

function pointInPoly(x, z, pts) {
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) ins = !ins;
  }
  return ins;
}

function distToPolyEdges(x, z, pts) {
  let minD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz;
    const t = l2 > 1e-4 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
    const d = Math.hypot(x - (a[0] + t * dx), z - (a[1] + t * dz));
    if (d < minD) minD = d;
  }
  return minD;
}

// Découpe Sutherland-Hodgman d'un polygone contre un rectangle [x0, x1] × [z0, z1] pour épouser parfaitement le relief
function clipPolyToRect(poly, x0, x1, z0, z1) {
  let pts = poly;
  const clipEdge = (insideFn, interFn) => {
    const out = [];
    const n = pts.length;
    if (!n) return out;
    for (let i = 0; i < n; i++) {
      const cur = pts[i], prev = pts[(i + n - 1) % n];
      const curIn = insideFn(cur), prevIn = insideFn(prev);
      if (curIn) {
        if (!prevIn) out.push(interFn(prev, cur));
        out.push(cur);
      } else if (prevIn) {
        out.push(interFn(prev, cur));
      }
    }
    return out;
  };
  pts = clipEdge(p => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]);
  pts = clipEdge(p => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]);
  pts = clipEdge(p => p[1] >= z0, (a, b) => [a[0] + (b[0] - a[0]) * (z0 - a[1]) / (b[1] - a[1]), z0]);
  pts = clipEdge(p => p[1] <= z1, (a, b) => [a[0] + (b[0] - a[0]) * (z1 - a[1]) / (b[1] - a[1]), z1]);
  return pts;
}

// Maillage surfacique drapé sur le relief (découpé tous les `cellStep` m pour zéro flottement ou enfouissement)
function buildDrapedPolygons(polys, uvScaleU, uvScaleV, cellStep = 9.0, clipFilter = null) {
  const verts = [];
  const uvs = [];
  const xzMeta = [];

  for (const item of polys) {
    const pts = item.pts || item;
    if (!pts || pts.length < 3) continue;
    if (clipFilter && !pts.every(p => clipFilter(p[0], p[1]))) continue;

    // Assurer le sens trigonométrique pour une triangulation propre
    let sArea = 0;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
      sArea += p1[0] * p2[1] - p2[0] * p1[1];
    }
    const cleanPts = sArea < 0 ? pts.toReversed() : pts;
    const fr = dominantPolyFrame(cleanPts);

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of cleanPts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }

    const nx = Math.max(1, Math.ceil((maxX - minX) / cellStep));
    const nz = Math.max(1, Math.ceil((maxZ - minZ) / cellStep));
    const dx = (maxX - minX) / nx, dz = (maxZ - minZ) / nz;

    for (let gz = 0; gz < nz; gz++) {
      const z0 = minZ + gz * dz, z1 = z0 + dz;
      for (let gx = 0; gx < nx; gx++) {
        const x0 = minX + gx * dx, x1 = x0 + dx;
        const sub = clipPolyToRect(cleanPts, x0, x1, z0, z1);
        if (sub.length < 3) continue;
        // Fan triangulation du sous-polygone convexe (si le polygone initial a une concavité dans la maille, ShapeUtils gère tout)
        const v2 = sub.map(p => new THREE.Vector2(p[0], p[1]));
        let sa = 0;
        for (let k = 0; k < v2.length; k++) {
          const a = v2[k], b = v2[(k + 1) % v2.length];
          sa += a.x * b.y - b.x * a.y;
        }
        if (Math.abs(sa) < 1e-3) continue;
        if (sa < 0) v2.reverse();
        const tris = v2.length <= 4
          ? (v2.length === 3 ? [[0, 1, 2]] : [[0, 1, 2], [0, 2, 3]])
          : THREE.ShapeUtils.triangulateShape(v2, []);
        for (const [ia, ib, ic] of tris) {
          // Ordre (ia, ic, ib) pour normale +Y vers le haut dans (x, y, z)
          for (const idx of [ia, ic, ib]) {
            const px = v2[idx].x, pz = v2[idx].y;
            const u = (px * fr.c + pz * fr.sn - fr.u0) / uvScaleU;
            const v = (-px * fr.sn + pz * fr.c - fr.v0) / uvScaleV;
            verts.push(px, 0, pz);
            uvs.push(u, v);
            xzMeta.push([px, pz, 0]);
          }
        }
      }
    }
  }

  if (!xzMeta.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return { geo, xzMeta };
}

// Extrusion 3D de murs bas / bordures béton / haies le long de polylignes (suit le relief sommet par sommet)
function buildExtrudedStrip(polylines, width, height, clipFilter = null) {
  const hw = width * 0.5;
  const verts = [];
  const xzMeta = []; // [x, z, localY]

  const pushQuad = (ax, az, ay, bx, bz, by, cx, cz, cy, dx, dz, dy) => {
    verts.push(ax, 0, az, bx, 0, bz, cx, 0, cz, ax, 0, az, cx, 0, cz, dx, 0, dz);
    xzMeta.push([ax, az, ay], [bx, bz, by], [cx, cz, cy], [ax, az, ay], [cx, cz, cy], [dx, dz, dy]);
  };

  for (const raw of polylines) {
    const pts = densifyPolyline(raw, 6.0);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (clipFilter && (!clipFilter(a[0], a[1]) || !clipFilter(b[0], b[1]))) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const L = Math.hypot(dx, dz);
      if (L < 0.25) continue;
      const nx = -dz / L * hw, nz = dx / L * hw;
      const alx = a[0] - nx, alz = a[1] - nz, arx = a[0] + nx, arz = a[1] + nz;
      const blx = b[0] - nx, blz = b[1] - nz, brx = b[0] + nx, brz = b[1] + nz;
      const y0 = -0.18, y1 = height;
      // Dessus (+Y)
      pushQuad(alx, alz, y1, blx, blz, y1, brx, brz, y1, arx, arz, y1);
      // Côté gauche
      pushQuad(alx, alz, y0, alx, alz, y1, blx, blz, y1, blx, blz, y0);
      // Côté droit
      pushQuad(brx, brz, y0, brx, brz, y1, arx, arz, y1, arx, arz, y0);
    }
  }

  if (!xzMeta.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return { geo, xzMeta };
}

function mergeBoxParts(parts) {
  let total = 0;
  const nonIdx = parts.map(g => { const ni = g.index ? g.toNonIndexed() : g; total += ni.attributes.position.count; return ni; });
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  let off = 0;
  for (const g of nonIdx) {
    pos.set(g.attributes.position.array, off * 3);
    nrm.set(g.attributes.normal.array, off * 3);
    off += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return out;
}

function createStreetlampGeometries() {
  // Lampadaire arqué contemporain de Sanguinet (mât conique + crosse courbée + tête LED)
  const mast = new THREE.CylinderGeometry(0.055, 0.11, 5.8, 7);
  mast.translate(0, 2.9, 0);
  const arm = new THREE.CylinderGeometry(0.04, 0.055, 1.65, 6);
  arm.rotateZ(-Math.PI * 0.34);
  arm.translate(0.68, 6.12, 0);
  const poleGeo = mergeBoxParts([mast, arm]);

  const head = new THREE.BoxGeometry(0.56, 0.11, 0.28);
  head.translate(1.36, 6.45, 0);
  const headGeo = mergeBoxParts([head]);
  return { poleGeo, headGeo };
}

function createBollardGeometry() {
  // Potelet urbain métal anthracite à gorge et tête sphérique (hauteur 0,92 m)
  const base = new THREE.CylinderGeometry(0.068, 0.075, 0.08, 8);
  base.translate(0, 0.04, 0);
  const shaft = new THREE.CylinderGeometry(0.046, 0.050, 0.78, 8);
  shaft.translate(0, 0.45, 0);
  const collar = new THREE.CylinderGeometry(0.056, 0.056, 0.045, 8);
  collar.translate(0, 0.78, 0);
  const cap = new THREE.SphereGeometry(0.054, 8, 6);
  cap.translate(0, 0.87, 0);
  return mergeBoxParts([base, shaft, collar, cap]);
}

function makeFrenchSignAtlas(maxAniso = 8) {
  // Atlas 512×256 : bande basse [y=196..256] (v=0..0.23) = acier galvanisé du mât,
  // bande haute [y=0..192] (v=0.25..1.0) = 3 panneaux français (0: 30, 1: Passage piéton, 2: Cédez le passage)
  const W = 512, H = 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Acier galvanisé brossé (bas du canvas -> uv.y ∈ [0, 0.23])
  const mg = ctx.createLinearGradient(0, 196, 0, 256);
  mg.addColorStop(0, '#c6cdd4');
  mg.addColorStop(0.5, '#aeb6bf');
  mg.addColorStop(1, '#8d96a0');
  ctx.fillStyle = mg;
  ctx.fillRect(0, 196, W, 60);

  const cellW = W / 3;
  // Panneau 0 : Limitation 30 (disque blanc cerclé rouge)
  {
    const cx = cellW * 0.5, cy = 96, r = 74;
    ctx.fillStyle = '#f5f4ee';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 17;
    ctx.strokeStyle = '#c82626';
    ctx.beginPath(); ctx.arc(cx, cy, r - 9, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#181c22';
    ctx.font = 'bold 68px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('30', cx, cy + 4);
  }
  // Panneau 1 : Passage piéton C20a (carré bleu + triangle blanc + piéton)
  {
    const cx = cellW * 1.5, cy = 96, s = 72;
    ctx.fillStyle = '#15549c';
    ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
    ctx.strokeStyle = '#f4f6f8';
    ctx.lineWidth = 6;
    ctx.strokeRect(cx - s + 5, cy - s + 5, s * 2 - 10, s * 2 - 10);
    ctx.fillStyle = '#f5f6f8';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 52);
    ctx.lineTo(cx + 56, cy + 52);
    ctx.lineTo(cx - 56, cy + 52);
    ctx.closePath();
    ctx.fill();
    // Bandes zébrées + silhouette piéton
    ctx.fillStyle = '#1b2430';
    for (let k = -26; k <= 26; k += 13) ctx.fillRect(cx + k - 3.5, cy + 36, 7, 10);
    ctx.beginPath(); ctx.arc(cx - 2, cy - 16, 8, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.strokeStyle = '#1b2430';
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy - 6); ctx.lineTo(cx - 4, cy + 16);
    ctx.moveTo(cx - 4, cy + 16); ctx.lineTo(cx - 16, cy + 34);
    ctx.moveTo(cx - 4, cy + 16); ctx.lineTo(cx + 12, cy + 33);
    ctx.moveTo(cx - 16, cy + 6); ctx.lineTo(cx + 12, cy + 2);
    ctx.stroke();
  }
  // Panneau 2 : Cédez le passage AB3a (triangle inversé blanc bordé rouge)
  {
    const cx = cellW * 2.5, cy = 96;
    ctx.fillStyle = '#f5f4ee';
    ctx.strokeStyle = '#c82626';
    ctx.lineWidth = 18;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 68, cy - 58);
    ctx.lineTo(cx + 68, cy - 58);
    ctx.lineTo(cx, cy + 68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  return setupRoadTex(cv, { srgb: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, maxAniso });
}

function createFrenchSignGeometry() {
  // 1 géométrie fusionnée (mât galvanisé + plaque de panneau UV) pour 1 seul draw call
  const post = new THREE.CylinderGeometry(0.032, 0.036, 2.38, 6);
  post.translate(0, 1.19, 0);
  const pUv = post.attributes.uv;
  for (let i = 0; i < pUv.count; i++) pUv.setXY(i, 0.15, 0.08);

  const plate = new THREE.PlaneGeometry(0.64, 0.64);
  plate.translate(0, 2.26, 0.042);
  const sUv = plate.attributes.uv;
  for (let i = 0; i < sUv.count; i++) {
    const u = sUv.getX(i), v = sUv.getY(i);
    // Cellule 0 [u=0.008..0.325], bande haute [v=0.26..0.99] ; shader décale u selon aSignIdx (0/1/2)
    sUv.setXY(i, 0.008 + u * 0.317, 0.26 + v * 0.73);
  }

  const parts = [post, plate].map(g => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const g of parts) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let off = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, off * 3);
    nrm.set(g.attributes.normal.array, off * 3);
    uv.set(g.attributes.uv.array, off * 2);
    off += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

function createParkBenchGeometry() {
  // Banc public landais (piètement fonte sombre + lames chêne huilé) avec couleurs par sommet -> 1 draw call
  const specs = [];
  const iron = new THREE.Color('#272d34');
  const wood = new THREE.Color('#8e6039');
  const woodLight = new THREE.Color('#9c6d44');

  // Pieds + accoudoirs fonte
  for (const sx of [-0.66, 0.66]) {
    const legF = new THREE.BoxGeometry(0.06, 0.44, 0.06); legF.translate(sx, 0.22, 0.20); specs.push([legF, iron]);
    const legB = new THREE.BoxGeometry(0.06, 0.84, 0.06); legB.translate(sx, 0.42, -0.22); specs.push([legB, iron]);
    const bar = new THREE.BoxGeometry(0.06, 0.05, 0.48); bar.translate(sx, 0.42, -0.01); specs.push([bar, iron]);
    const arm = new THREE.BoxGeometry(0.055, 0.045, 0.44); arm.translate(sx, 0.61, 0.0); specs.push([arm, iron]);
  }
  // 3 lames d'assise en bois
  for (const [sz, col] of [[0.18, wood], [0.02, woodLight], [-0.14, wood]]) {
    const slat = new THREE.BoxGeometry(1.66, 0.045, 0.13);
    slat.translate(0, 0.45, sz);
    specs.push([slat, col]);
  }
  // 2 lames de dossier légèrement inclinées
  for (const [sy, sz, col] of [[0.66, -0.23, woodLight], [0.80, -0.25, wood]]) {
    const back = new THREE.BoxGeometry(1.66, 0.11, 0.04);
    back.rotateX(-0.14);
    back.translate(0, sy, sz);
    specs.push([back, col]);
  }

  let total = 0;
  const nonIdx = specs.map(([g, c]) => {
    const ni = g.index ? g.toNonIndexed() : g;
    total += ni.attributes.position.count;
    return [ni, c];
  });
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const cols = new Float32Array(total * 3);
  let off = 0;
  for (const [g, c] of nonIdx) {
    const cnt = g.attributes.position.count;
    pos.set(g.attributes.position.array, off * 3);
    nrm.set(g.attributes.normal.array, off * 3);
    for (let i = 0; i < cnt; i++) {
      cols[(off + i) * 3] = c.r;
      cols[(off + i) * 3 + 1] = c.g;
      cols[(off + i) * 3 + 2] = c.b;
    }
    off += cnt;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return out;
}

export function createRoadsAndCycleways(parentGroup, { data, sampleGroundYAt, clipFilter = null, parkingClipFilter = null, maxAniso = 4, asphalt = null }) {
  const polyClip = parkingClipFilter
    ? ((x, z) => (!clipFilter || clipFilter(x, z)) && parkingClipFilter(x, z))
    : clipFilter;
  const group = new THREE.Group();
  group.name = 'RoadsAndUrbanRealism3D';
  parentGroup.add(group);

  const dynamicSurfaces = []; // { geo, xzMeta, yOff }
  const instancedItems = [];  // { meshes: [{ inst, yOff }], list: [{ x, z, yaw, sx, sy, sz }] }
  const materials = [];
  const geometries = [];
  const ownedTextures = [];
  const trackTex = t => { if (t) ownedTextures.push(t); return t; };
  let disposed = false;

  const regMesh = (geo, mat, yOff, order = 1) => {
    geometries.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = order;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    group.add(m);
    return m;
  };

  // 1. Parvis civiques, places publiques & cours d'école (Place du Marché, Mairie, écoles)
  const plazas = Array.isArray(data?.plazas) ? data.plazas : [];
  if (plazas.length) {
    const built = buildDrapedPolygons(plazas, 12.0, 12.0, 8.5, polyClip);
    if (built) {
      const mat = new THREE.MeshStandardMaterial({
        map: trackTex(makePlazaTexture(maxAniso)),
        roughness: 0.90,
        metalness: 0.01,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      applyPoliigonPbr(mat, 'sidewalk', {
        repeat: [2.2, 2.2],
        maxAniso,
        normalScale: 0.65,
        tint: '#ebe4d8',
        roughness: 0.96,
        trackArr: ownedTextures,
      });
      materials.push(mat);
      regMesh(built.geo, mat, 0.13, 1);
      dynamicSurfaces.push({ geo: built.geo, xzMeta: built.xzMeta, yOff: 0.13 });
    }
  }

  // 2. Cimetières (sol gravillonné clair + mur d'enceinte en crépi + caveaux de granit + cyprès)
  const cemeteries = Array.isArray(data?.cemeteries) ? data.cemeteries : [];
  const tombPlacements = [];
  if (cemeteries.length) {
    const builtCem = buildDrapedPolygons(cemeteries, 10.0, 10.0, 8.5, clipFilter);
    if (builtCem) {
      const mat = new THREE.MeshStandardMaterial({
        map: trackTex(makeCemeteryGroundTexture(maxAniso)),
        roughness: 0.94,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      applyPoliigonPbr(mat, 'gravel', { repeat: [4, 4], maxAniso, normalScale: 0.80, tint: '#dcd3c0', roughness: 0.96, trackArr: ownedTextures });
      materials.push(mat);
      regMesh(builtCem.geo, mat, 0.14, 1);
      dynamicSurfaces.push({ geo: builtCem.geo, xzMeta: builtCem.xzMeta, yOff: 0.14 });
    }
    const wallLoops = cemeteries.map(c => [...c.pts, c.pts[0]]);
    const cemWalls = buildExtrudedStrip(wallLoops, 0.36, 1.85, clipFilter);
    if (cemWalls) {
      const wallMat = new THREE.MeshStandardMaterial({ color: '#e8e0cf', roughness: 0.88 });
      materials.push(wallMat);
      const wm = regMesh(cemWalls.geo, wallMat, 0.14, 2);
      wm.castShadow = true;
      dynamicSurfaces.push({ geo: cemWalls.geo, xzMeta: cemWalls.xzMeta, yOff: 0.14 });
    }
    for (const cm of cemeteries) {
      const pts = cm.pts;
      const fr = dominantPolyFrame(pts);
      const yaw = -Math.atan2(fr.sn, fr.c);
      for (let u = fr.u0 + 4.5; u <= fr.u1 - 4.5; u += 4.4) {
        // Laisser une allée centrale libre
        if (Math.abs(u - 0.5 * (fr.u0 + fr.u1)) < 2.6) continue;
        for (let v = fr.v0 + 4.0; v <= fr.v1 - 4.0; v += 2.6) {
          if (Math.abs(v - 0.5 * (fr.v0 + fr.v1)) < 2.2) continue;
          const x = u * fr.c - v * fr.sn, z = u * fr.sn + v * fr.c;
          if (clipFilter && !clipFilter(x, z)) continue;
          if (!pointInPoly(x, z, pts) || distToPolyEdges(x, z, pts) < 2.8) continue;
          const hsh = Math.abs(Math.sin(x * 12.7 + z * 31.3));
          if (hsh < 0.84) tombPlacements.push({ x, z, yaw, sx: 1, sy: 0.85 + hsh * 0.4, sz: 1, tone: hsh });
        }
      }
    }
  }
  if (tombPlacements.length) {
    const slab = new THREE.BoxGeometry(1.18, 0.36, 2.15); slab.translate(0, 0.18, 0);
    const stele = new THREE.BoxGeometry(0.92, 0.82, 0.18); stele.translate(0, 0.68, -0.88);
    const tombGeo = mergeBoxParts([slab, stele]);
    geometries.push(tombGeo);
    const tombMat = new THREE.MeshStandardMaterial({ roughness: 0.68, metalness: 0.05 });
    materials.push(tombMat);
    const tInst = new THREE.InstancedMesh(tombGeo, tombMat, tombPlacements.length);
    tInst.castShadow = true;
    tInst.receiveShadow = true;
    tInst.matrixAutoUpdate = false;
    tInst.updateMatrix();
    const col = new THREE.Color();
    for (let i = 0; i < tombPlacements.length; i++) {
      const t = tombPlacements[i].tone;
      if (t < 0.30) col.set('#c8c3ba');
      else if (t < 0.60) col.set('#8f8d8a');
      else if (t < 0.80) col.set('#b99e8c');
      else col.set('#5a5d62');
      tInst.setColorAt(i, col);
    }
    if (tInst.instanceColor) tInst.instanceColor.needsUpdate = true;
    group.add(tInst);
    instancedItems.push({ meshes: [{ inst: tInst, yOff: 0.14 }], list: tombPlacements });
  }

  // 3. Parkings 3D (enrobé marqué de places blanches / stabilisé sablé + bordures béton + voitures 3D instanciées)
  const parkings = Array.isArray(data?.parkings) ? data.parkings : [];
  const pavedParkings = parkings.filter(p => !p.s);
  const gravelParkings = parkings.filter(p => p.s);
  for (const [list, isGrav, factor] of [[pavedParkings, false, -2], [gravelParkings, true, -2]]) {
    if (!list.length) continue;
    const built = buildDrapedPolygons(list, 16.0, 5.1, 8.5, polyClip);
    if (!built) continue;
    const mat = new THREE.MeshStandardMaterial({
      map: trackTex(makeParkingTexture(isGrav, maxAniso)),
      roughness: isGrav ? 0.94 : 0.84,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: factor,
      polygonOffsetUnits: factor,
    });
    if (!isGrav) asphalt?.apply(mat, { width: 16.0, vScale: 5.1, strength: 0.75, relief: 0.45 });
    else applyPoliigonPbr(mat, 'gravel', { repeat: [3.2, 3.2], maxAniso, normalScale: 0.82, tint: '#d4cbb8', roughness: 0.96, trackArr: ownedTextures });
    materials.push(mat);
    regMesh(built.geo, mat, 0.16, 2);
    dynamicSurfaces.push({ geo: built.geo, xzMeta: built.xzMeta, yOff: 0.16 });
  }
  if (pavedParkings.length) {
    const curbLoops = pavedParkings.map(p => [...p.pts, p.pts[0]]);
    const curbs = buildExtrudedStrip(curbLoops, 0.22, 0.15, polyClip);
    if (curbs) {
      const curbMat = new THREE.MeshStandardMaterial({ color: '#7a766e', roughness: 0.90 });
      materials.push(curbMat);
      regMesh(curbs.geo, curbMat, 0.16, 2);
      dynamicSurfaces.push({ geo: curbs.geo, xzMeta: curbs.xzMeta, yOff: 0.16 });
    }
  }

  // Exclut les parkings custom modélisés dans sanguinetVilleHD.js (dalle surélevée + places déjà peuplées)
  const _cosInter = Math.cos(0.59), _sinInter = Math.sin(0.59);
  const _cosGarage = Math.cos(0.72), _sinGarage = Math.sin(0.72);
  const _cosKiosque = Math.cos(-0.98), _sinKiosque = Math.sin(-0.98);
  const isInsideCustomHdParking = (x, z) => {
    {
      const dx = x - 4568.3, dz = z - (-101.7);
      const lx = dx * _cosInter - dz * _sinInter;
      const lz = dx * _sinInter + dz * _cosInter;
      if (Math.abs(lx) < 35 && lz > -24 && lz < 54) return true;
    }
    {
      const dx = x - 4680.8, dz = z - (-64.1);
      const lx = dx * _cosGarage - dz * _sinGarage;
      const lz = dx * _sinGarage + dz * _cosGarage;
      if (Math.abs(lx) < 18 && Math.abs(lz) < 15) return true;
    }
    {
      const dx = x - 4531.2, dz = z - (-137.2);
      const lx = dx * _cosKiosque - dz * _sinKiosque;
      const lz = dx * _sinKiosque + dz * _cosKiosque;
      if (Math.abs(lx) < 9 && Math.abs(lz) < 9) return true;
    }
    return false;
  };

  // Placement déterministe de vraies voitures 3D garées dans les travées des parkings
  const carPlacements = [];
  for (let pIdx = 0; pIdx < parkings.length; pIdx++) {
    const pts = parkings[pIdx].pts;
    const fr = dominantPolyFrame(pts);
    // Le motif de texture de 16 m selon U place les places à uOff mod 16 dans [0.5..4.5] (centre 2.6) et [11.5..15.5] (centre 13.4)
    const baseYaw = -Math.atan2(fr.sn, fr.c);
    for (let uRel = 2.6; uRel < (fr.u1 - fr.u0) - 2.0; uRel += 16.0) {
      for (const bayOff of [0.0, 10.8]) {
        const u = fr.u0 + uRel + bayOff;
        if (u > fr.u1 - 2.2) continue;
        for (let v = fr.v0 + 2.0; v <= fr.v1 - 2.0; v += 2.70) {
          const h = Math.abs(Math.sin(u * 17.3 + v * 41.9 + pIdx * 7.1));
          if (h > 0.38) continue; // ~38 % de taux d'occupation réaliste
          const x = u * fr.c - v * fr.sn, z = u * fr.sn + v * fr.c;
          if (polyClip && !polyClip(x, z)) continue;
          if (isInsideCustomHdParking(x, z)) continue;
          if (!pointInPoly(x, z, pts) || distToPolyEdges(x, z, pts) < 2.3) continue;
          let tooClose = false;
          for (let k = carPlacements.length - 1; k >= 0; k--) {
            const prev = carPlacements[k];
            if (Math.hypot(x - prev.x, z - prev.z) < 2.65) { tooClose = true; break; }
          }
          if (tooClose) continue;
          const flip = h < 0.19 ? 0 : Math.PI;
          const scaleVar = 0.96 + (h * 13.7 % 1) * 0.07;
          carPlacements.push({
            x, z,
            yaw: baseYaw + Math.PI * 0.5 + flip + ((h * 53.1 % 1) - 0.5) * 0.05,
            scale: scaleVar,
            color: REAL_CAR_PALETTE[Math.floor((h * 97.3) % REAL_CAR_PALETTE.length)],
          });
          if (carPlacements.length >= 520) break;
        }
        if (carPlacements.length >= 520) break;
      }
      if (carPlacements.length >= 520) break;
    }
    if (carPlacements.length >= 520) break;
  }
  const microMeshes = [];
  let microNear = true;
  const realParkingCars = carPlacements.length
    ? mountRealParkedCars(
        group,
        () => carPlacements.map(p => ({ ...p, y: sampleGroundYAt(p.x, p.z) + 0.16 })),
        {
          name: 'RoadsParkingRealCars',
          allowVan: false,
          allowSport: true,
          castShadow: true,
          onMounted: () => { realParkingCars.setVisible(microNear); },
        }
      )
    : null;
  if (realParkingCars) {
    instancedItems.push({ list: carPlacements, meshes: [] });
  }

  // 4. Rubans routiers, allées de desserte, chemins piétons et pistes cyclables + tabliers de carrefour sans couture
  const junctionNodes = detectRoadJunctions(data, clipFilter);
  const specs = [
    { key: 'service', width: 4.2, vScale: 7,  yOff: 0.17, pOff: -2, order: 3 },
    { key: 'foot',    width: 1.75, vScale: 6, yOff: 0.18, pOff: -3, order: 4 },
    { key: 'local',   width: 5.8, vScale: 16, yOff: 0.20, pOff: -4, order: 5 },
    { key: 'main',    width: 7.8, vScale: 20, yOff: 0.23, pOff: -5, order: 6 },
    { key: 'cycle',   width: 3.2, vScale: 14, yOff: 0.25, pOff: -6, order: 7 },
  ];

  const ribbonLayers = [];
  for (const sp of specs) {
    const lines = Array.isArray(data?.[sp.key]) ? data[sp.key] : [];
    if (!lines.length) continue;
    const useJunc = sp.key === 'main' || sp.key === 'local' || sp.key === 'service';
    const { geo, xzMeta } = buildRibbonLayer(lines, sp.width, sp.vScale, clipFilter, useJunc ? junctionNodes : null);
    if (!xzMeta.length) { geo.dispose(); continue; }
    geometries.push(geo);
    const hasPbrRoad = sp.key === 'main' || sp.key === 'local';
    const pbrMaps = hasPbrRoad ? makeRoadPbrMaps(sp.key, maxAniso) : null;
    if (pbrMaps) {
      trackTex(pbrMaps.roughnessMap);
      if (asphalt) pbrMaps.bumpMap.dispose();
      else trackTex(pbrMaps.bumpMap);
    }
    const mat = new THREE.MeshStandardMaterial({
      map: trackTex(makeRoadTexture(sp.key, maxAniso)),
      roughnessMap: pbrMaps ? pbrMaps.roughnessMap : null,
      bumpMap: (pbrMaps && !asphalt) ? pbrMaps.bumpMap : null,
      bumpScale: (!asphalt && sp.key === 'main') ? 0.062 : (!asphalt && sp.key === 'local') ? 0.048 : 0,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.03,
      roughness: hasPbrRoad ? 1.0 : 0.92,
      metalness: (hasPbrRoad || sp.key === 'service') ? 0.04 : 0.02,
      polygonOffset: true,
      polygonOffsetFactor: sp.pOff,
      polygonOffsetUnits: sp.pOff,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    if (sp.key === 'main' || sp.key === 'local' || sp.key === 'service') {
      const strength = sp.key === 'main' ? 0.95 : (sp.key === 'local' ? 0.72 : 0.55);
      const relief = sp.key === 'main' ? 0.68 : (sp.key === 'local' ? 0.50 : 0.35);
      const applyPromise = asphalt?.apply(mat, { ...sp, strength, relief });
      if (pbrMaps && applyPromise && typeof applyPromise.then === 'function') {
        applyPromise.then(() => {
          if (disposed) return;
          // Préserver la roughnessMap à traces de pneus brillantes vs accotements mats sans double-compiler USE_BUMPMAP
          mat.roughnessMap = pbrMaps.roughnessMap;
          mat.roughness = 1.0;
          mat.bumpMap = null;
          mat.needsUpdate = true;
        });
      }
    }
    materials.push(mat);
    regMesh(geo, mat, sp.yOff, sp.order);
    ribbonLayers.push({ key: sp.key, mat, geo, xzMeta, yOff: sp.yOff });
  }

  // 4b. Tabliers d'enrobé PBR SOUS les voies principales (comble les angles de carrefour sans JAMAIS effacer les marquages ni noircir)
  const juncBuilt = buildJunctionApronsGeo(junctionNodes);
  if (juncBuilt) {
    const featherAlpha = trackTex(makeRadialFeatherAlphaTex());
    const juncMat = new THREE.MeshStandardMaterial({
      color: '#525761',
      alphaMap: featherAlpha,
      transparent: true,
      depthWrite: false,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    applyPoliigonNormalRough(juncMat, 'asphalt', {
      repeat: [1, 1],
      maxAniso,
      normalScale: 0.45,
      roughness: 0.94,
      trackArr: ownedTextures,
    });

    materials.push(juncMat);
    regMesh(juncBuilt.geo, juncMat, 0.214, 5);
    dynamicSurfaces.push({ geo: juncBuilt.geo, xzMeta: juncBuilt.xzMeta, yOff: 0.214 });
  }

  // 5. Ronds-points aménagés en 3D (couronne d'enrobé circulaire parfaite + bordure granit + dôme sablé + arbustes)
  const roundabouts = Array.isArray(data?.roundabouts) ? data.roundabouts : [];
  if (roundabouts.length) {
    const rVerts = [], rCols = [], rMeta = [];
    const cAsphalt = new THREE.Color('#3b3f47'), cCurb = new THREE.Color('#c2bdb2'), cSand = new THREE.Color('#c9b692'), cShrub = new THREE.Color('#42643a');
    for (const [rx, rz, rawR] of roundabouts) {
      if (clipFilter && !clipFilter(rx, rz)) continue;
      const rIn = Math.max(2.0, rawR - 3.3);
      const rOut = rawR + 3.4;
      const segs = 28;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const ringQuad = (rA, yA, rB, yB, col) => {
          const p1 = [rx + c0 * rA, rz + s0 * rA, yA], p2 = [rx + c1 * rA, rz + s1 * rA, yA];
          const p3 = [rx + c1 * rB, rz + s1 * rB, yB], p4 = [rx + c0 * rB, rz + s0 * rB, yB];
          for (const p of [p1, p3, p2, p1, p4, p3]) {
            rVerts.push(p[0], 0, p[1]);
            rCols.push(col.r, col.g, col.b);
            rMeta.push([p[0], p[1], p[2]]);
          }
        };
        // Couronne circulaire d'enrobé sans aucun jour polygonal
        ringQuad(rOut, 0.0, rIn, 0.02, cAsphalt);
        // Bordure franchissable biseautée en granit clair
        ringQuad(rIn, 0.03, rIn * 0.86, 0.28, cCurb);
        // Anneau de gravier blond
        ringQuad(rIn * 0.86, 0.28, rIn * 0.48, 0.44, cSand);
        // Dôme végétal central
        const pC = [rx, rz, 0.74], pA = [rx + c0 * rIn * 0.48, rz + s0 * rIn * 0.48, 0.44], pB = [rx + c1 * rIn * 0.48, rz + s1 * rIn * 0.48, 0.44];
        for (const p of [pA, pC, pB]) {
          rVerts.push(p[0], 0, p[1]);
          rCols.push(cShrub.r, cShrub.g, cShrub.b);
          rMeta.push([p[0], p[1], p[2]]);
        }
      }
    }
    if (rMeta.length) {
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
      rGeo.setAttribute('color', new THREE.Float32BufferAttribute(rCols, 3));
      const rMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
      materials.push(rMat);
      const rm = regMesh(rGeo, rMat, 0.22, 7);
      rm.castShadow = true;
      dynamicSurfaces.push({ geo: rGeo, xzMeta: rMeta, yOff: 0.22 });
    }
  }

  // 6. Passages piétons zébrés (93 traversées OSM + approches de ronds-points)
  const crosswalks = Array.isArray(data?.crosswalks) ? data.crosswalks : [];
  if (crosswalks.length) {
    const cwVerts = [], cwUvs = [], cwMeta = [];
    for (const [cx, cz, ang, w] of crosswalks) {
      if (clipFilter && !clipFilter(cx, cz)) continue;
      const c = Math.cos(ang), sn = Math.sin(ang);
      const nx = -sn, nz = c;
      const hl = 1.65, hw = (w || 5.8) * 0.46; // hl = le long de la chaussée, hw = largeur traversée
      const P = (u, v) => [cx + c * u + nx * v, cz + sn * u + nz * v];
      const p0 = P(-hl, -hw), p1 = P(hl, -hw), p2 = P(hl, hw), p3 = P(-hl, hw);
      for (const [p, uv] of [[p0, [0, 0]], [p2, [1, 1]], [p1, [0, 1]], [p0, [0, 0]], [p3, [1, 0]], [p2, [1, 1]]]) {
        cwVerts.push(p[0], 0, p[1]);
        cwUvs.push(uv[0], uv[1]);
        cwMeta.push([p[0], p[1], 0]);
      }
    }
    if (cwMeta.length) {
      const cwGeo = new THREE.BufferGeometry();
      cwGeo.setAttribute('position', new THREE.Float32BufferAttribute(cwVerts, 3));
      cwGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cwUvs, 2));
      const cwTex = makeCrosswalkTexture(maxAniso);
      trackTex(cwTex.map);
      trackTex(cwTex.roughnessMap);
      const cwMat = new THREE.MeshStandardMaterial({
        map: cwTex.map,
        roughnessMap: cwTex.roughnessMap,
        transparent: true,
        depthWrite: false,
        roughness: 1.0,
        metalness: 0.03,
        polygonOffset: true,
        polygonOffsetFactor: -7,
        polygonOffsetUnits: -7,
      });
      materials.push(cwMat);
      const cwMesh = regMesh(cwGeo, cwMat, 0.26, 8);
      microMeshes.push(cwMesh);
      dynamicSurfaces.push({ geo: cwGeo, xzMeta: cwMeta, yOff: 0.26 });
    }
  }

  // 7. Haies vives & clôtures/murets OSM
  const hedges = Array.isArray(data?.hedges) ? data.hedges : [];
  const greenHedges = hedges.filter(h => h.t === 0).map(h => h.pts);
  const fencesWalls = hedges.filter(h => h.t !== 0).map(h => h.pts);
  if (greenHedges.length) {
    const hg = buildExtrudedStrip(greenHedges, 0.85, 1.35, clipFilter);
    if (hg) {
      const hMat = new THREE.MeshStandardMaterial({ color: '#395a32', roughness: 0.92 });
      materials.push(hMat);
      const hm = regMesh(hg.geo, hMat, 0.12, 3);
      hm.castShadow = true;
      microMeshes.push(hm);
      dynamicSurfaces.push({ geo: hg.geo, xzMeta: hg.xzMeta, yOff: 0.12 });
    }
  }
  if (fencesWalls.length) {
    const fg = buildExtrudedStrip(fencesWalls, 0.26, 1.45, clipFilter);
    if (fg) {
      const fMat = new THREE.MeshStandardMaterial({ color: '#8a6d4f', roughness: 0.90 });
      materials.push(fMat);
      const fm = regMesh(fg.geo, fMat, 0.12, 3);
      fm.castShadow = true;
      microMeshes.push(fm);
      dynamicSurfaces.push({ geo: fg.geo, xzMeta: fg.xzMeta, yOff: 0.12 });
    }
  }

  // 8. Lampadaires arqués contemporains le long des avenues principales des bourgs (Sanguinet, Cazaux, Navarrosse)
  const crossCell = 24;
  const crossGrid = new Map();
  const addCrossSeg = (ax, az, bx, bz, hw, lineId) => {
    const seg = { ax, az, bx, bz, hw, lineId };
    const x0 = Math.floor((Math.min(ax, bx) - 6) / crossCell);
    const x1 = Math.floor((Math.max(ax, bx) + 6) / crossCell);
    const z0 = Math.floor((Math.min(az, bz) - 6) / crossCell);
    const z1 = Math.floor((Math.max(az, bz) + 6) / crossCell);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const k = (gx << 16) ^ (gz & 0xffff);
        let b = crossGrid.get(k);
        if (!b) { b = []; crossGrid.set(k, b); }
        b.push(seg);
      }
    }
  };
  const indexCrossLines = (list, hw, pfx) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const pts = list[i];
      if (!pts || pts.length < 2) continue;
      for (let j = 0; j < pts.length - 1; j++) {
        addCrossSeg(pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1], hw, `${pfx}_${i}`);
      }
    }
  };
  indexCrossLines(data?.main, 3.55, 'm');
  indexCrossLines(data?.local, 2.65, 'l');
  const hitsCrossRoad = (px, pz, myId, extra = 0.35) => {
    const b = crossGrid.get((Math.floor(px / crossCell) << 16) ^ (Math.floor(pz / crossCell) & 0xffff));
    if (!b) return false;
    for (let i = 0; i < b.length; i++) {
      const s = b[i];
      if (s.lineId === myId) continue;
      const dx = s.bx - s.ax, dz = s.bz - s.az;
      const l2 = dx * dx + dz * dz;
      let t = l2 > 1e-6 ? ((px - s.ax) * dx + (pz - s.az) * dz) / l2 : 0;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const rx = px - (s.ax + dx * t), rz = pz - (s.az + dz * t);
      const r = s.hw + extra;
      if (rx * rx + rz * rz < r * r) return true;
    }
    return false;
  };

  const lampPlacements = [];
  const mainLines = Array.isArray(data?.main) ? data.main : [];
  for (let lIdx = 0; lIdx < mainLines.length; lIdx++) {
    const pts = mainLines[lIdx];
    const myId = `m_${lIdx}`;
    let acc = 12.0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      // Uniquement dans les traversées d'agglomération (Sanguinet x > 3200, Cazaux z < -4200, Navarrosse z > 3600)
      const inTown = (a[0] > 3250 && a[1] > -1800 && a[1] < 900) || a[1] < -4200 || a[1] > 3700;
      if (!inTown) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const segLen = Math.hypot(dx, dz);
      if (segLen < 1.0) continue;
      const ux = dx / segLen, uz = dz / segLen;
      const nx = -uz, nz = ux;
      while (acc < segLen) {
        const side = ((lampPlacements.length % 2) === 0) ? 1 : -1;
        const lx = a[0] + ux * acc + nx * side * 4.5;
        const lz = a[1] + uz * acc + nz * side * 4.5;
        if ((!clipFilter || clipFilter(lx, lz)) && !hitsCrossRoad(lx, lz, myId, 0.35)) {
          // Orienter la crosse vers l'axe de la chaussée (-side * normale)
          const toRoadYaw = Math.atan2(-(nz * side), -(nx * side));
          lampPlacements.push({ x: lx, z: lz, yaw: toRoadYaw, sx: 1, sy: 1, sz: 1 });
        }
        acc += 34.0;
        if (lampPlacements.length >= 360) break;
      }
      acc -= segLen;
      if (lampPlacements.length >= 360) break;
    }
    if (lampPlacements.length >= 360) break;
  }
  if (lampPlacements.length) {
    const { poleGeo, headGeo } = createStreetlampGeometries();
    geometries.push(poleGeo, headGeo);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#bfc6ce', roughness: 0.42, metalness: 0.55 });
    const headMat = new THREE.MeshStandardMaterial({
      color: '#fff4dc',
      emissive: '#ffcf86',
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    materials.push(poleMat, headMat);
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampPlacements.length);
    const headInst = new THREE.InstancedMesh(headGeo, headMat, lampPlacements.length);
    poleInst.castShadow = true;
    poleInst.matrixAutoUpdate = false;
    poleInst.updateMatrix();
    headInst.matrixAutoUpdate = false;
    headInst.updateMatrix();
    group.add(poleInst, headInst);
    microMeshes.push(poleInst, headInst);
    instancedItems.push({ meshes: [{ inst: poleInst, yOff: 0.15 }, { inst: headInst, yOff: 0.15 }], list: lampPlacements });
  }

  // 9. Micro-détails urbains instanciés du centre-bourg de Sanguinet (Place de la Mairie & Avenue des Grands Lacs)
  //    Strictement <= 3 draw calls : potelets anthracite + panneaux français (30 / piéton / cédez) + bancs bois/fonte
  const inCenter = (x, z) => x >= 4600 && x <= 5150 && z >= -520 && z <= 50;
  const bollardPlacements = [];
  const signPlacements = [];
  const benchPlacements = [];

  for (let lIdx = 0; lIdx < mainLines.length; lIdx++) {
    const pts = mainLines[lIdx];
    const myId = `m_${lIdx}`;
    let accBol = 6.0;
    let accSign = 18.0;
    let accBench = 14.0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (!inCenter(a[0], a[1]) && !inCenter(b[0], b[1])) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const segLen = Math.hypot(dx, dz);
      if (segLen < 1.5) continue;
      const ux = dx / segLen, uz = dz / segLen;
      const nx = -uz, nz = ux;

      // Groupes de 3 potelets espacés de 2,2 m en bordure de trottoir
      while (accBol < segLen && bollardPlacements.length < 210) {
        const side = (bollardPlacements.length % 6) < 3 ? 1 : -1;
        for (let k = 0; k < 3 && bollardPlacements.length < 210; k++) {
          const dAlong = accBol + k * 2.2;
          if (dAlong > segLen) break;
          const bx = a[0] + ux * dAlong + nx * side * 4.25;
          const bz = a[1] + uz * dAlong + nz * side * 4.25;
          if (inCenter(bx, bz) && (!clipFilter || clipFilter(bx, bz)) && !hitsCrossRoad(bx, bz, myId, 0.35)) {
            bollardPlacements.push({ x: bx, z: bz, yaw: 0, sx: 1, sy: 1, sz: 1 });
          }
        }
        accBol += 22.0;
      }
      accBol -= segLen;

      // Panneaux français le long de l'avenue (Zone 30 & Cédez le passage)
      while (accSign < segLen && signPlacements.length < 44) {
        const side = (signPlacements.length % 2 === 0) ? 1 : -1;
        const sx = a[0] + ux * accSign + nx * side * 4.45;
        const sz = a[1] + uz * accSign + nz * side * 4.45;
        if (inCenter(sx, sz) && (!clipFilter || clipFilter(sx, sz)) && !hitsCrossRoad(sx, sz, myId, 0.35)) {
          // Face orientée vers la circulation arrivant sur cette voie
          const faceDir = side > 0 ? -1 : 1;
          const yaw = Math.atan2(ux * faceDir, uz * faceDir);
          const signIdx = (signPlacements.length % 3 === 2) ? 2 : 0;
          signPlacements.push({ x: sx, z: sz, yaw, sx: 1, sy: 1, sz: 1, signIdx });
        }
        accSign += 46.0;
      }
      accSign -= segLen;

      // Bancs publics bois & fonte sur les trottoirs du centre-bourg
      while (accBench < segLen && benchPlacements.length < 32) {
        const side = (benchPlacements.length % 2 === 0) ? -1 : 1;
        const bx = a[0] + ux * accBench + nx * side * 5.05;
        const bz = a[1] + uz * accBench + nz * side * 5.05;
        if (inCenter(bx, bz) && (!clipFilter || clipFilter(bx, bz)) && !hitsCrossRoad(bx, bz, myId, 0.35)) {
          // Dossier côté façade, assise tournée vers la chaussée (-side * normale)
          const yaw = Math.atan2(-(nx * side), -(nz * side));
          benchPlacements.push({ x: bx, z: bz, yaw, sx: 1, sy: 1, sz: 1 });
        }
        accBench += 44.0;
      }
      accBench -= segLen;
    }
  }

  // Panneaux « Passage piéton » (idx 1) aux traversées piétonnes du centre-bourg
  for (const [cx, cz, ang, w] of crosswalks) {
    if (signPlacements.length >= 68) break;
    if (!inCenter(cx, cz) || (clipFilter && !clipFilter(cx, cz))) continue;
    const c = Math.cos(ang), sn = Math.sin(ang);
    const nx = -sn, nz = c;
    const off = (w || 5.8) * 0.5 + 0.95;
    const sx = cx + nx * off - c * 1.4;
    const sz = cz + nz * off - sn * 1.4;
    if (inCenter(sx, sz) && (!clipFilter || clipFilter(sx, sz))) {
      signPlacements.push({ x: sx, z: sz, yaw: Math.atan2(-c, -sn), sx: 1, sy: 1, sz: 1, signIdx: 1 });
    }
  }

  // Bancs supplémentaires autour des places publiques du centre (Place de la Mairie / Place du Marché)
  for (const pl of plazas) {
    const pts = pl.pts || pl;
    if (!pts || pts.length < 3 || benchPlacements.length >= 46) continue;
    for (let i = 0; i < pts.length && benchPlacements.length < 46; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 14) continue;
      const mx = (a[0] + b[0]) * 0.5, mz = (a[1] + b[1]) * 0.5;
      if (!inCenter(mx, mz) || (clipFilter && !clipFilter(mx, mz))) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      const ix = mx - uz * 2.2, iz = mz + ux * 2.2;
      if (pointInPoly(ix, iz, pts)) {
        benchPlacements.push({ x: ix, z: iz, yaw: Math.atan2(-uz, ux), sx: 1, sy: 1, sz: 1 });
      }
    }
  }

  // Draw call 1/3 : Potelets métal anthracite
  if (bollardPlacements.length) {
    const bolGeo = createBollardGeometry();
    geometries.push(bolGeo);
    const bolMat = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.36, metalness: 0.68 });
    applyPoliigonPbr(bolMat, 'zinc', { repeat: [1, 2], maxAniso, normalScale: 0.45, tint: '#464d58', roughness: 0.55, trackArr: ownedTextures });
    materials.push(bolMat);
    const bolInst = new THREE.InstancedMesh(bolGeo, bolMat, bollardPlacements.length);
    bolInst.castShadow = true;
    bolInst.receiveShadow = true;
    bolInst.matrixAutoUpdate = false;
    bolInst.updateMatrix();
    group.add(bolInst);
    microMeshes.push(bolInst);
    instancedItems.push({ meshes: [{ inst: bolInst, yOff: 0.14 }], list: bollardPlacements });
  }

  // Draw call 2/3 : Panneaux routiers français (atlas 3 panneaux via aSignIdx)
  if (signPlacements.length) {
    const signGeo = createFrenchSignGeometry();
    const idxArr = new Float32Array(signPlacements.length);
    for (let i = 0; i < signPlacements.length; i++) idxArr[i] = signPlacements[i].signIdx;
    signGeo.setAttribute('aSignIdx', new THREE.InstancedBufferAttribute(idxArr, 1));
    geometries.push(signGeo);
    const atlasTex = trackTex(makeFrenchSignAtlas(maxAniso));
    const tslMod = globalThis.__LAKE_TSL__;
    const signMat = tslMod?.createRoadSignMaterialTSL
      ? tslMod.createRoadSignMaterialTSL(atlasTex)
      : new THREE.MeshStandardMaterial({
        map: atlasTex,
        alphaTest: 0.45,
        roughness: 0.42,
        metalness: 0.18,
        side: THREE.DoubleSide,
      });
    if (!tslMod?.createRoadSignMaterialTSL) {
      signMat.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\nattribute float aSignIdx;`)
          .replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_MAP
  vMapUv.x += step(0.24, uv.y) * aSignIdx * 0.3333333;
#endif`);
      };
      signMat.customProgramCacheKey = () => 'french-road-signs-atlas';
    }
    materials.push(signMat);
    const signInst = new THREE.InstancedMesh(signGeo, signMat, signPlacements.length);
    signInst.castShadow = false;
    signInst.receiveShadow = true;
    signInst.matrixAutoUpdate = false;
    signInst.updateMatrix();
    group.add(signInst);
    microMeshes.push(signInst);
    instancedItems.push({ meshes: [{ inst: signInst, yOff: 0.14 }], list: signPlacements });
  }

  // Draw call 3/3 : Bancs publics bois & fonte
  if (benchPlacements.length) {
    const benchGeo = createParkBenchGeometry();
    geometries.push(benchGeo);
    const benchMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.14 });
    materials.push(benchMat);
    const benchInst = new THREE.InstancedMesh(benchGeo, benchMat, benchPlacements.length);
    benchInst.castShadow = true;
    benchInst.receiveShadow = true;
    benchInst.matrixAutoUpdate = false;
    benchInst.updateMatrix();
    group.add(benchInst);
    microMeshes.push(benchInst);
    instancedItems.push({ meshes: [{ inst: benchInst, yOff: 0.14 }], list: benchPlacements });
  }

  let minLx = Infinity, maxLx = -Infinity, minLz = Infinity, maxLz = -Infinity;
  const noteBounds = (x, z) => {
    if (x < minLx) minLx = x;
    if (x > maxLx) maxLx = x;
    if (z < minLz) minLz = z;
    if (z > maxLz) maxLz = z;
  };
  for (const rl of ribbonLayers) {
    for (let i = 0; i < rl.xzMeta.length; i += 8) noteBounds(rl.xzMeta[i][0], rl.xzMeta[i][1]);
  }
  for (const grp of instancedItems) {
    for (let i = 0; i < grp.list.length; i += 4) noteBounds(grp.list[i].x, grp.list[i].z);
  }
  const hasLodBounds = Number.isFinite(minLx);
  const lodCx = hasLodBounds ? (minLx + maxLx) * 0.5 : 0;
  const lodCz = hasLodBounds ? (minLz + maxLz) * 0.5 : 0;
  const lodRad = hasLodBounds ? Math.hypot(maxLx - minLx, maxLz - minLz) * 0.5 : 4000;

  const updateLod = camPos => {
    const d3 = Math.hypot(camPos.x - lodCx, camPos.y, camPos.z - lodCz);
    const wantNear = camPos.y < 850 && d3 < lodRad + 1150;
    if (wantNear === microNear) return;
    microNear = wantNear;
    for (const m of microMeshes) m.visible = wantNear;
    realParkingCars?.setVisible(wantNear);
  };

  const dummy = new THREE.Object3D();
  const updateLayout = () => {
    for (const rl of ribbonLayers) {
      const pos = rl.geo.attributes.position;
      const meta = rl.xzMeta;
      for (let i = 0; i < meta.length; i++) {
        const m = meta[i];
        // Nivellement transversal type geo-flatten sur les paires (gauche, droite) partageant le même axe central
        if (m.length === 4 && i + 1 < meta.length && meta[i + 1].length === 4 && meta[i + 1][2] === m[2] && meta[i + 1][3] === m[3]) {
          const mr = meta[i + 1];
          const yL = sampleGroundYAt(m[0], m[1]);
          const yR = sampleGroundYAt(mr[0], mr[1]);
          const yC = sampleGroundYAt(m[2], m[3]);
          const yDeck = Math.max(yC, 0.5 * (yL + yR));
          pos.setY(i, yDeck * 0.72 + yL * 0.28 + rl.yOff);
          pos.setY(i + 1, yDeck * 0.72 + yR * 0.28 + rl.yOff);
          i++;
        } else {
          pos.setY(i, sampleGroundYAt(m[0], m[1]) + rl.yOff);
        }
      }
      pos.needsUpdate = true;
      rl.geo.computeVertexNormals();
      rl.geo.computeBoundingSphere();
    }
    for (const ds of dynamicSurfaces) {
      const pos = ds.geo.attributes.position;
      for (let i = 0; i < ds.xzMeta.length; i++) {
        const [x, z, localY] = ds.xzMeta[i];
        pos.setY(i, sampleGroundYAt(x, z) + ds.yOff + (localY || 0));
      }
      pos.needsUpdate = true;
      ds.geo.computeVertexNormals();
      ds.geo.computeBoundingSphere();
    }
    for (const grp of instancedItems) {
      for (let i = 0; i < grp.list.length; i++) {
        const it = grp.list[i];
        const gy = sampleGroundYAt(it.x, it.z);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.set(it.sx, it.sy, it.sz);
        for (const m of grp.meshes) {
          dummy.position.set(it.x, gy + m.yOff, it.z);
          dummy.updateMatrix();
          m.inst.setMatrixAt(i, dummy.matrix);
        }
      }
      for (const m of grp.meshes) {
        m.inst.instanceMatrix.needsUpdate = true;
        m.inst.computeBoundingSphere();
      }
    }
    realParkingCars?.refresh();
  };

  // Adaptation douce de l'opacité des rubans 2D quand la photo aérienne IGN est active (routes nettes et opaques
  // au cœur, bords minéraux fondus dans l'ortho pour éviter l'effet fantôme aux intersections)
  const setPhotoLand = photoAmt => {
    const k = Math.max(0, Math.min(1, photoAmt));
    for (const rl of ribbonLayers) {
      const base = rl.key === 'foot' ? 0.72 : rl.key === 'cycle' ? 0.88 : rl.key === 'service' ? 0.90 : rl.key === 'local' ? 0.95 : 0.97;
      rl.mat.opacity = 1.0 * (1 - k) + base * k;
    }
  };

  const setVisible = v => { group.visible = Boolean(v); };

  const dispose = () => {
    disposed = true;
    realParkingCars?.dispose();
    for (const m of materials) if (m) m.userData.disposed = true;
    for (const g of geometries) if (g && !g.userData?.shared) g.dispose();
    for (const t of ownedTextures) if (t && !t.userData?.shared) t.dispose();
    for (const m of materials) if (m && !m.userData?.shared) m.dispose();
  };

  const colliders = [];
  for (let i = 0; i < lampPlacements.length; i++) {
    const p = lampPlacements[i];
    colliders.push({ x: p.x, z: p.z, r: 0.22, kind: 'pole' });
  }
  for (let i = 0; i < bollardPlacements.length; i++) {
    const p = bollardPlacements[i];
    colliders.push({ x: p.x, z: p.z, r: 0.16, kind: 'pole' });
  }
  for (let i = 0; i < signPlacements.length; i++) {
    const p = signPlacements[i];
    colliders.push({ x: p.x, z: p.z, r: 0.18, kind: 'pole' });
  }
  for (let i = 0; i < benchPlacements.length; i++) {
    const p = benchPlacements[i];
    colliders.push({ x: p.x, z: p.z, r: 0.65, kind: 'furniture' });
  }

  for (const t of ownedTextures) {
    t.anisotropy = maxAniso;
  }
  return { group, updateLayout, updateLod, setPhotoLand, setVisible, dispose, colliders };
}
