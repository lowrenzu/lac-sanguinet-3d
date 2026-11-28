// Décors 3D du lac (partie facultative « Décors 3D ») : mobilier des plages et pirogues des sites immergés,
// à partir des modèles de public/models. Placement déterministe (graine fixe) calculé sur les données du lac :
// distance signée au rivage (sd > 0 dans l'eau), profondeur et relief. Un InstancedMesh par modèle.
import * as THREE from 'three';
import { createDecorMaterials } from './decorMaterials.js';
import { createDetailedBoatFleet } from './boatModels.js';
import { createBeachNautics } from './beachNautics.js';

// Générateur pseudo-aléatoire à graine (même décor à chaque visite)
const rngFrom = seed => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// Orientation (rotation.y) pour qu'un modèle tourné vers +X (ou +Z) regarde dans la direction (vx, vz)
const yawX = (vx, vz) => Math.atan2(-vz, vx);
const yawZ = (vx, vz) => Math.atan2(vx, vz);

// Plages aménagées (centre approximatif, rayon de recherche du sable, en m). Coordonnées des repères du site.
// Note : les plages de Caton (catonProps.js) et de Beau-Rivage (beaurivageProps.js) sont aménagées fidèlement
// d'après leurs photos réelles et ne sont donc pas peuplées par le générateur générique (évite mirador/ganivelles en doublon).
const BEACHES = [
  { name: 'Plage du Pavillon', lat: 44.4859, lon: -1.0842, r: 190, seed: 23, clusters: 7 },
  { name: 'Plage de Cazaux', lat: 44.5250, lon: -1.1480, r: 260, seed: 41, clusters: 8 },
  { name: 'Plage de Navarrosse', lat: 44.4368, lon: -1.1795, r: 220, seed: 53, clusters: 6 },
];

// Pirogues : modèle par essence, choisi à la longueur la plus proche (les dimensions exactes viennent de la scène)
const PIROGUES = {
  chene: [['pirogue_n22_bronze_chene', 9.08], ['pirogue_n20_bronze_chene', 4.84], ['pirogue_n9_bronze_chene', 6.5], ['pirogue_n1_medievale_chene', 5.0]],
  pin: [['pirogue_n5_fer_pin', 8.0], ['pirogue_n7_pin', 7.3], ['pirogue_n10_courte_pin', 3.9], ['pirogue_n24_longue_pin', 9.3],
    ['pirogue_n23_pin_chevilles', 6.0], ['pirogue_galloromaine_pin_arrondie', 5.5]],
};

// Volume IGN du kiosque de Caton (BD TOPO, centre 4883,8 / -1456,7) : remplacé par le modèle poste_secours_caton.
export { isCatonKioskBuilding } from './buildingFilters.js';

export function createLakeDecor(scene, ctx) {
  const { models, toXZ, sampleSdfAt, sampleGroundYAt, sampleRawDepthAt, getWaterY } = ctx;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true, side: THREE.DoubleSide,
  });
  const dm = createDecorMaterials(mat);          // textures par catégorie (bois, béton, métal, tissu…)
  const root = new THREE.Group();
  root.name = 'decor-lac';
  scene.add(root);

  // ---------- Grilles spatiales rapides (O(1)) pour éviter tout chevauchement avec les bâtiments IGN et les routes
  const CELL = 32;
  const bldgGrid = new Map();
  if (Array.isArray(ctx.buildings)) {
    for (const b of ctx.buildings) {
      const bx = b[0] * 0.1, bz = b[1] * 0.1;
      let r = 8;
      if (Array.isArray(b[3])) {
        let r2 = 0;
        for (let i = 0; i < b[3].length; i += 2) {
          const dx = b[3][i] * 0.1, dz = b[3][i + 1] * 0.1;
          const d2 = dx * dx + dz * dz;
          if (d2 > r2) r2 = d2;
        }
        r = Math.max(4, Math.sqrt(r2));
      }
      const ci = Math.floor(bx / CELL), cj = Math.floor(bz / CELL);
      const k = `${ci},${cj}`;
      (bldgGrid.get(k) || bldgGrid.set(k, []).get(k)).push({ x: bx, z: bz, r });
    }
  }
  const nearBuilding = (x, z, pad = 5) => {
    if (!bldgGrid.size) return false;
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const list = bldgGrid.get(`${ci + di},${cj + dj}`);
        if (!list) continue;
        for (const b of list) {
          if (Math.hypot(x - b.x, z - b.z) < b.r + pad) return true;
        }
      }
    }
    return false;
  };

  const roadGrid = new Map();
  if (ctx.roads) {
    for (const groupKey of ['main', 'local', 'cycle', 'service']) {
      for (const pl of (ctx.roads[groupKey] || [])) {
        if (!Array.isArray(pl) || pl.length < 2) continue;
        for (let i = 0; i < pl.length - 1; i++) {
          const [x0, z0] = pl[i], [x1, z1] = pl[i + 1];
          const L = Math.hypot(x1 - x0, z1 - z0);
          const steps = Math.max(1, Math.ceil(L / 6));
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const rx = x0 + (x1 - x0) * t, rz = z0 + (z1 - z0) * t;
            const k = `${Math.floor(rx / CELL)},${Math.floor(rz / CELL)}`;
            (roadGrid.get(k) || roadGrid.set(k, []).get(k)).push([rx, rz]);
          }
        }
      }
    }
  }
  const nearRoad = (x, z, pad = 4.5) => {
    if (!roadGrid.size) return false;
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const list = roadGrid.get(`${ci + di},${cj + dj}`);
        if (!list) continue;
        for (const [rx, rz] of list) {
          if (Math.hypot(x - rx, z - rz) < pad) return true;
        }
      }
    }
    return false;
  };

  // ---------- inventaire des placements : nom du modèle → [{ x, z, yaw, s, y0, water }]
  const placements = {};
  // Maquettes (src/ports.js) : seuls les objets du bloc affiché sont gardés
  const keep = ctx.clip || (() => true);
  const add = (name, x, z, o = {}) => {
    if (!models[name] || !keep(x, z)) return;
    (placements[name] ||= []).push({ x, z, yaw: o.yaw || 0, s: o.s || 1, y0: o.y0 || 0, water: Boolean(o.water) });
  };
  // Monuments texturés (src/landmarks.js) : un groupe par monument, posé à la hauteur du sol dans layout()
  const landmarkSpots = [];
  const addLandmark = (name, x, z, o = {}) => {
    const proto = ctx.landmarks && ctx.landmarks[name];
    if (!proto || !keep(x, z)) return false;
    const obj = proto.clone();
    obj.name = `monument:${name}`;
    root.add(obj);
    landmarkSpots.push({ obj, x, z, yaw: o.yaw || 0, y0: o.y0 || 0, ground: o.ground || null });
    return true;
  };
  const sdGrad = (x, z) => {                       // direction vers l'eau (sd croissant)
    const h = 4;
    const gx = sampleSdfAt(x + h, z) - sampleSdfAt(x - h, z);
    const gz = sampleSdfAt(x, z + h) - sampleSdfAt(x, z - h);
    const n = Math.hypot(gx, gz) || 1;
    return [gx / n, gz / n];
  };

  // ---------- plages : grappes parasol + transats + serviettes près de l'eau, équipements en haut de plage
  const PARASOLS = ['parasol_ouvert_rouge', 'parasol_ouvert_bleu', 'parasol_ouvert_ocre'];
  const TOWELS = ['serviette_plage_a', 'serviette_plage_b', 'serviette_plage_c'];
  for (const b of BEACHES) {
    const rnd = rngFrom(b.seed);
    const [cx, cz] = toXZ(b.lat, b.lon);
    const sand = [], back = [];
    for (let x = cx - b.r; x <= cx + b.r; x += 3) {
      for (let z = cz - b.r; z <= cz + b.r; z += 3) {
        if (Math.hypot(x - cx, z - cz) > b.r) continue;
        const sd = sampleSdfAt(x, z);
        if (sd > -12 && sd < -3.5) sand.push([x, z, sd]);
        else if (sd > -30 && sd < -18) back.push([x, z, sd]);
      }
    }
    if (sand.length < 20) continue;
    // ancres de grappes espacées d'au moins 26 m
    const anchors = [];
    for (let k = 0; k < sand.length * 2 && anchors.length < b.clusters; k++) {
      const p = sand[(rnd() * sand.length) | 0];
      if (anchors.every(a => Math.hypot(a[0] - p[0], a[1] - p[1]) > 26)) anchors.push(p);
    }
    for (const [ax, az] of anchors) {
      const [wx, wz] = sdGrad(ax, az);
      const tx = -wz, tz = wx;                      // le long du rivage
      add(PARASOLS[(rnd() * 3) | 0], ax, az, { yaw: rnd() * 6.28 });
      for (let k = 0; k < 2; k++) {
        const off = (k ? 1.1 : -1.1) + (rnd() - 0.5) * 0.4;
        const px = ax + tx * off + wx * 0.6, pz = az + tz * off + wz * 0.6;
        add(rnd() < 0.6 ? 'transat' : 'bain_de_soleil', px, pz, { yaw: yawX(wx, wz) + (rnd() - 0.5) * 0.4 });
      }
      if (rnd() < 0.8) {
        const off = (rnd() - 0.5) * 6;
        add(TOWELS[(rnd() * 3) | 0], ax + tx * off + wx * 3.2, az + tz * off + wz * 3.2,
          { yaw: yawX(wx, wz) + (rnd() - 0.5) * 0.6, y0: 0.02 });
      }
      if (rnd() < 0.25) add('ballon_plage', ax + wx * 5 + (rnd() - 0.5) * 3, az + wz * 5 + (rnd() - 0.5) * 3);
    }
    // équipements uniques par plage : poste de secours, douche, drapeau, filet de volley
    const pick = (list, f) => list.reduce((best, p) => (!best || f(p) < f(best) ? p : best), null);
    const [cx0, cz0] = anchors[0] || sand[0];
    const near = (p, x, z) => Math.hypot(p[0] - x, p[1] - z);
    const post = pick(sand, p => Math.abs(p[2] + 10) * 4 + near(p, cx, cz) * 0.2);
    if (post) { const [wx, wz] = sdGrad(post[0], post[1]); add('poste_secours', post[0], post[1], { yaw: yawX(wx, wz) }); }
    const shower = pick(sand, p => Math.abs(p[2] + 11) * 4 + Math.abs(near(p, post[0], post[1]) - 14));
    if (shower) add('douche_plage', shower[0], shower[1], { yaw: rnd() * 6.28 });
    const flag = pick(sand, p => Math.abs(p[2] + 4) * 4 + near(p, cx0, cz0) * 0.15);
    if (flag) add('drapeau_baignade_vert', flag[0], flag[1], { yaw: rnd() * 6.28 });
    const net = pick(sand, p => Math.abs(p[2] + 9) * 3 + Math.abs(near(p, post[0], post[1]) - 45));
    if (net) { const [wx, wz] = sdGrad(net[0], net[1]); add('filet_volley_lod0', net[0], net[1], { yaw: yawX(-wz, wx) }); }
    // haut de plage : tables, bancs face au lac, poubelles
    const used = [];
    const spaced = (p, d) => used.every(u => Math.hypot(u[0] - p[0], u[1] - p[1]) > d);
    for (let k = 0; k < back.length * 2 && used.length < 7; k++) {
      const p = back[(rnd() * back.length) | 0];
      if (!spaced(p, 18)) continue;
      used.push(p);
      const [wx, wz] = sdGrad(p[0], p[1]);
      const kind = used.length % 3;
      if (kind === 1) add('table_pique_nique', p[0], p[1], { yaw: yawX(-wz, wx) });
      else if (kind === 2) add('banc', p[0], p[1], { yaw: yawZ(wx, wz) });
      else add('poubelle', p[0], p[1], { yaw: rnd() * 6.28 });
    }

    // Cabines de changement, caillebotis de dune, ganivelles et bouées kite (Lot B)
    if (post) {
      const [wxP, wzP] = sdGrad(post[0], post[1]);
      const txP = -wzP, tzP = wxP;
      for (const side of [-1, 1]) {
        const cxCab = post[0] + txP * side * 6.5 - wxP * 3.2;
        const czCab = post[1] + tzP * side * 6.5 - wzP * 3.2;
        if (sampleSdfAt(cxCab, czCab) < -8 && !nearBuilding(cxCab, czCab, 5) && !nearRoad(cxCab, czCab, 4)) {
          add('cabine_changement', cxCab, czCab, { yaw: yawX(wxP, wzP) });
        }
      }
      // Passerelle caillebotis de dune perpendiculaire au rivage
      const bwCx = post[0] + txP * 11 - wxP * 4;
      const bwCz = post[1] + tzP * 11 - wzP * 4;
      const [bwWx, bwWz] = sdGrad(bwCx, bwCz);
      for (let m = -2; m <= 2; m++) {
        const px = bwCx + bwWx * (m * 2.0), pz = bwCz + bwWz * (m * 2.0);
        if (sampleSdfAt(px, pz) < -2.5 && !nearBuilding(px, pz, 4) && !nearRoad(px, pz, 4)) {
          add('passerelle_dune_module', px, pz, { yaw: yawX(bwWx, bwWz), y0: 0.02 });
        }
      }
      // Ganivelles en châtaignier en haut de plage de part et d'autre de l'accès caillebotis
      const ganStart = [bwCx - bwWx * 5.2, bwCz - bwWz * 5.2];
      for (const dir of [-1, 1]) {
        let gx = ganStart[0], gz = ganStart[1];
        for (let stepIdx = 0; stepIdx < 7; stepIdx++) {
          const [gwx, gwz] = sdGrad(gx, gz);
          const gtx = -gwz * dir, gtz = gwx * dir;
          gx += gtx * 3.05;
          gz += gtz * 3.05;
          // Recale doucement sur l'isodistance sd ≈ -16 m
          const sdCur = sampleSdfAt(gx, gz);
          gx += gwx * (-16 - sdCur) * 0.45;
          gz += gwz * (-16 - sdCur) * 0.45;
          if (stepIdx < 1) continue; // ouverture de ~5 m face à la passerelle
          if (sampleSdfAt(gx, gz) < -10 && !nearBuilding(gx, gz, 5) && !nearRoad(gx, gz, 4.5)) {
            add('ganivelle_module', gx, gz, { yaw: yawX(gtx, gtz) });
          }
        }
      }
    }

    // Chenal de bouées kite / glisse sur les plages principales
    if (b.name === 'Plage du Pavillon' || b.name === 'Plage de Caton' || b.name === 'Plage de Cazaux') {
      const refPt = flag || post || [cx0, cz0];
      const [kwx, kwz] = sdGrad(refPt[0], refPt[1]);
      const ktx = -kwz, ktz = kwx;
      for (let k = 0; k < 4; k++) {
        const distOff = 32 + k * 17;
        const latOff = (k % 2 === 0 ? 1 : -1) * 9 + 18;
        const bx = refPt[0] + kwx * distOff + ktx * latOff;
        const bz = refPt[1] + kwz * distOff + ktz * latOff;
        if (sampleSdfAt(bx, bz) > 12 && sampleRawDepthAt(bx, bz) > 0.6) {
          add('bouee_kite', bx, bz, { yaw: rnd() * 6.28, water: true });
        }
      }
    }

    // Pins maritimes et chênes sculptés (.glb LOD0/LOD1) en lisière arrière de plage
    const treeCands = [];
    const rTree = b.r + 35;
    for (let x = cx - rTree; x <= cx + rTree; x += 6) {
      for (let z = cz - rTree; z <= cz + rTree; z += 6) {
        if (Math.hypot(x - cx, z - cz) > rTree) continue;
        const sd = sampleSdfAt(x, z);
        if (sd <= -24 && sd >= -48 && !nearBuilding(x, z, 8) && !nearRoad(x, z, 6)) {
          treeCands.push([x, z]);
        }
      }
    }
    const beachTrees = [];
    const TREE_NAMES = ['pin_maritime_a', 'pin_maritime_b', 'pin_maritime_c', 'chene'];
    for (let k = 0; k < treeCands.length * 2 && beachTrees.length < 12; k++) {
      const p = treeCands[(rnd() * treeCands.length) | 0];
      if (!p) break;
      if (beachTrees.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < 16)) continue;
      if (used.some(u => Math.hypot(u[0] - p[0], u[1] - p[1]) < 9)) continue;
      beachTrees.push(p);
      const tName = rnd() < 0.22 ? 'chene' : TREE_NAMES[(rnd() * 3) | 0];
      const opts = { yaw: rnd() * 6.28, s: 0.85 + rnd() * 0.33 };
      add(`${tName}_lod0`, p[0], p[1], opts);
      add(`${tName}_lod1`, p[0], p[1], opts);
    }
  }

  // ---------- promenade de l'avenue de Losa (Pavillon → Beau Rivage), d'après Street View (mars 2025) :
  // peupliers et lisse de bois côté lac, bornes de bois et lampadaires côté terre, poteaux d'incendie espacés.
  // Tracé repris de roads_cycleways.json : routes qui longent le rivage (à 6–40 m) dans ce secteur.
  const promTrees = [];
  const lakeside = (ctx.roads ? [...(ctx.roads.main || []), ...(ctx.roads.local || [])] : []).filter(pl => {
    if (!Array.isArray(pl) || pl.length < 2) return false;
    const inArea = pl.some(([x, z]) => x > 3900 && x < 5100 && z > -800 && z < -400);
    const near = pl.filter(([x, z]) => { const s = sampleSdfAt(x, z); return s > -40 && s < -6; }).length;
    return inArea && near / pl.length > 0.6;
  });
  for (const pl of lakeside) {
    const rnd = rngFrom(pl.length * 7919);
    let acc = 0, nextTree = 4, nextLamp = 12, nextRail = 0, nextPost = 1.5, nextHyd = 60;
    for (let i = 0; i < pl.length - 1; i++) {
      const [x0, z0] = pl[i], [x1, z1] = pl[i + 1];
      const segL = Math.hypot(x1 - x0, z1 - z0);
      if (segL < 0.01) continue;
      const tx = (x1 - x0) / segL, tz = (z1 - z0) / segL;
      for (let d = 0; d < segL; d += 0.5) {
        const pos = acc + d, x = x0 + tx * d, z = z0 + tz * d;
        // côté lac = sens où sd augmente
        let nx = -tz, nz = tx;
        if (sampleSdfAt(x + nx * 6, z + nz * 6) < sampleSdfAt(x - nx * 6, z - nz * 6)) { nx = -nx; nz = -nz; }
        const along = yawX(tx, tz);
        if (pos >= nextTree) {
          const px = x + nx * 8 + (rnd() - 0.5), pz = z + nz * 8 + (rnd() - 0.5);
          if (sampleSdfAt(px, pz) < -3) {
            const o = { yaw: rnd() * 6.28, s: 0.85 + rnd() * 0.3 };   // mêmes valeurs pour les deux niveaux de détail
            add('peuplier_ete_lod0', px, pz, o);
            add('peuplier_ete_lod1', px, pz, o);
            promTrees.push([px, pz]);
          }
          nextTree += 8.5 + rnd() * 2;
        }
        if (pos >= nextRail) {
          const px = x + nx * 4, pz = z + nz * 4;
          const sdR = sampleSdfAt(px, pz);
          if (sdR < -2) {
            const dbl = sdR > -18 && sdR < -6 && Math.floor(pos / 10) % 2 === 0;
            add(dbl ? 'lisse_bois_double_module' : 'lisse_bois_module', px, pz, { yaw: along });
          }
          nextRail += (Math.floor(pos / 40) % 6 === 5) ? 6 : 2.5;        // une ouverture vers la plage tous les ~240 m
        }
        if (pos >= nextPost) { add('borne_bois', x - nx * 3.4, z - nz * 3.4, { yaw: rnd() * 6.28 }); nextPost += 3; }
        if (pos >= nextLamp) { add('lampadaire_promenade', x - nx * 4.6, z - nz * 4.6, { yaw: yawX(nx, nz) }); nextLamp += 32; }
        if (pos >= nextHyd) { add('borne_incendie', x - nx * 5.6, z - nz * 5.6, { yaw: yawX(nx, nz) }); nextHyd += 160; }
      }
      acc += segL;
    }
  }

  // ---------- Campings boisés du bord du lac : mobil-homes, palissades & pins d'ombrage (Lot B)
  const CAMPGROUNDS = [
    { name: 'Camping Sanguinet Plage', lat: 44.48314, lon: -1.08932, r: 95, angle: -0.45, target: 18, seed: 301 },
    { name: 'Camping Lou Broustaricq', lat: 44.4810, lon: -1.0935, r: 85, angle: -0.25, target: 14, seed: 307 },
    { name: 'Camping Navarrosse Plage', lat: 44.4310, lon: -1.1714, r: 110, angle: 0.35, target: 22, seed: 313 },
    { name: 'Camping Maguide Ispe', lat: 44.4480, lon: -1.1500, r: 90, angle: 0.15, target: 14, seed: 317 },
  ];
  for (const camp of CAMPGROUNDS) {
    const rnd = rngFrom(camp.seed);
    const [ccx, ccz] = toXZ(camp.lat, camp.lon);
    const ca = Math.cos(camp.angle), sa = Math.sin(camp.angle);
    const placedMobiles = [];
    for (let u = -camp.r + 10; u <= camp.r - 10 && placedMobiles.length < camp.target; u += 14) {
      for (let v = -camp.r + 10; v <= camp.r - 10 && placedMobiles.length < camp.target; v += 11) {
        if (Math.hypot(u, v) > camp.r - 8) continue;
        const jx = (rnd() - 0.5) * 1.2, jz = (rnd() - 0.5) * 1.2;
        const mx = ccx + u * ca - v * sa + jx;
        const mz = ccz + u * sa + v * ca + jz;
        if (!keep(mx, mz) || sampleSdfAt(mx, mz) >= -18) continue;
        if (nearBuilding(mx, mz, 11) || nearRoad(mx, mz, 8)) continue;
        const yawM = -camp.angle + (rnd() - 0.5) * 0.08 + (rnd() < 0.25 ? Math.PI : 0);
        add('mobil_home', mx, mz, { yaw: yawM });
        placedMobiles.push([mx, mz]);
        if (placedMobiles.length % 3 === 1) {
          const sx = mx + ca * 5.3, sz = mz + sa * 5.3;
          if (!nearRoad(sx, sz, 6) && !nearBuilding(sx, sz, 6)) {
            add('palissade_bois_module', sx, sz, { yaw: -camp.angle + Math.PI * 0.5 });
          }
        }
      }
    }
    // Quelques pins / chênes d'ombrage entre les allées, à bonne distance des mobil-homes
    let shadeCount = 0;
    for (let k = 0; k < 40 && shadeCount < 6; k++) {
      const a = rnd() * 6.283, d = 14 + rnd() * (camp.r - 18);
      const tx = ccx + Math.cos(a) * d, tz = ccz + Math.sin(a) * d;
      if (!keep(tx, tz) || sampleSdfAt(tx, tz) >= -18) continue;
      if (nearBuilding(tx, tz, 9) || nearRoad(tx, tz, 7)) continue;
      if (placedMobiles.some(([mx, mz]) => Math.hypot(tx - mx, tz - mz) < 11)) continue;
      const tName = rnd() < 0.3 ? 'chene' : 'pin_maritime_b';
      const opts = { yaw: rnd() * 6.283, s: 0.88 + rnd() * 0.25 };
      add(`${tName}_lod0`, tx, tz, opts);
      add(`${tName}_lod1`, tx, tz, opts);
      shadeCount++;
    }
  }

  // ---------- roselières observées : marais au sud-ouest de la digue de Beau-Rivage (photos du 24/11/2026,
  // Photosdulac/beau_rivage), contour relevé sur la photo IGN. Roseaux debout dans l'eau peu profonde.
  const REEDBEDS = [
    { seed: 911, step: 2.4, poly: [[4880, -770], [4930, -780], [4977, -747], [4993, -723], [4970, -707],
      [4920, -703], [4887, -723], [4870, -747]] },
  ];
  const inPoly = (x, z, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i], [xj, zj] = poly[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  };
  for (const rb of REEDBEDS) {
    const rnd = rngFrom(rb.seed);
    const xs = rb.poly.map(p => p[0]), zs = rb.poly.map(p => p[1]);
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += rb.step) {
      for (let z = Math.min(...zs); z <= Math.max(...zs); z += rb.step) {
        const px = x + (rnd() - 0.5) * rb.step, pz = z + (rnd() - 0.5) * rb.step;
        if (!inPoly(px, pz, rb.poly)) continue;
        const sd = sampleSdfAt(px, pz);
        // en bordure seulement (photos : frange le long des rives, eau libre au milieu du marais)
        if (sd < 0.3 || sd > 3.5 || sampleRawDepthAt(px, pz) > 1.6) continue;
        add('roseaux', px, pz, { yaw: rnd() * 6.283, s: 1.1 + rnd() * 0.7, y0: -0.35, water: true });
      }
    }
  }

  // ---------- ports et balisage réels d'OpenStreetMap (public/data/marine.json, tools/fetch_marine.py) :
  // pontons fixes ou flottants, digues, cales, bouées (zone de tir et interdictions, latérales, baignade).
  // L'Estey, Beau Rivage et le Pavillon ont déjà leurs pontons modélisés (src/*Props.js) : on n'y ajoute rien.
  const PORT_BOXES = [[2700, 3050, -225, 55], [4895, 5065, -830, -700], [4040, 4360, -840, -500]];
  const inPortBox = (x, z) => PORT_BOXES.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
  const walk = (pts, step, fn) => {                // un point tous les `step` m le long de la ligne (centre de module)
    let carry = step / 2;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const L = Math.hypot(x1 - x0, z1 - z0);
      if (L < 0.01) continue;
      const tx = (x1 - x0) / L, tz = (z1 - z0) / L;
      let d = carry;
      for (; d <= L; d += step) fn(x0 + tx * d, z0 + tz * d, tx, tz);
      carry = d - L;
    }
  };
  const addSlip = (x, z, dx, dz) => {              // la ligne d'eau de la cale (x local ≈ −4,7) sur le rivage
    add('cale_mise_a_l_eau', x + dx * 4.7, z + dz * 4.7, { yaw: yawX(dx, dz), water: true });
    // Remorques de mise à l'eau & chandelles sur le terre-plein en haut de cale (Claude outputs)
    const tx = -dz, tz = dx;
    const bx = x - dx * 12.5, bz = z - dz * 12.5;
    if (sampleSdfAt(bx, bz) < -5) {
      add('remorque_bateau', bx + tx * 3.6, bz + tz * 3.6, { yaw: yawX(-dx, -dz) + 0.12 });
      add('chandelle_calage', bx - tx * 3.8, bz - tz * 3.8, { yaw: yawX(dx, dz) });
    }
  };
  const decorBoats = [];
  const marine = ctx.marine || { lines: [], points: [] };
  let bwIdx = 0;
  for (const l of marine.lines) {
    const t = l.tags || {};
    if (l.pts.every(([x, z]) => inPortBox(x, z))) continue;
    if (t.man_made === 'pier') {
      const fl = t.floating === 'yes';
      const mooring = fl || t.mooring === 'yes';
      const base = fl ? 'ponton_flottant_module' : 'ponton_fixe_module';
      let segCount = 0;
      let firstPt = null, lastPt = null, lastDir = [1, 0];
      walk(l.pts, fl ? 5 : 4, (x, z, tx, tz) => {
        if (sampleSdfAt(x, z) < -1 || inPortBox(x, z)) return;
        if (!firstPt) firstPt = [x, z, tx, tz];
        lastPt = [x, z];
        lastDir = [tx, tz];
        const yaw = yawX(tx, tz);
        add(`${base}_lod0`, x, z, { yaw, water: true });
        add(`${base}_lod1`, x, z, { yaw, water: true });

        const nx = -tz, nz = tx;
        // Équipements de port issus de Claude outputs (bornes eau/élec, bittes bois, doigts d'amarrage & piquets)
        if (segCount > 0 && segCount % 4 === 2) {
          add('borne_services_ponton', x + nx * 0.65, z + nz * 0.65, { yaw, y0: fl ? 0.30 : 0.55, water: true });
        }
        if (!fl && mooring && segCount % 2 === 1) {
          add('bitte_quai_bois', x - nx * 0.72, z - nz * 0.72, { yaw: yaw + Math.PI * 0.5, y0: 0.55, water: true });
        }
        if (fl && segCount > 0 && segCount % 2 === 0) {
          for (const side of [-1, 1]) {
            const fx = x + nx * side * 2.85, fz = z + nz * side * 2.85;
            if (sampleSdfAt(fx, fz) > 2.5 && sampleRawDepthAt(fx, fz) > 0.55) {
              add('ponton_flottant_doigt', fx, fz, { yaw: yawX(nx * side, nz * side), water: true });
              add('pieu_amarrage', x + nx * side * 5.6 + tx * 2.2, z + nz * side * 5.6 + tz * 2.2, { yaw: segCount * 1.1, water: true });
              // Flotte 3D amarrée sur les pontons de Cazaux, Maguide, Ispe & Navarrosse (vue principale du lac)
              if (!ctx.clip && (segCount + (side > 0 ? 1 : 0)) % 3 !== 0) {
                const bx = x + nx * side * 3.85 + tx * 2.25;
                const bz = z + nz * side * 3.85 + tz * 2.25;
                if (sampleRawDepthAt(bx, bz) > 0.65) {
                  decorBoats.push({
                    x: bx, z: bz,
                    yaw: Math.atan2(-nx * side, -nz * side) + ((segCount % 3) - 1) * 0.03,
                    lenScale: 0.86 + (segCount % 4) * 0.05,
                    widScale: 0.90 + (segCount % 3) * 0.04,
                    phase: (bx + bz) * 0.11,
                    hasMast: (segCount + (side > 0 ? 2 : 0)) % 7 === 0,
                  });
                }
              }
            }
          }
        } else if (!fl && mooring && !ctx.clip && segCount > 0 && segCount % 2 === 0) {
          const side = segCount % 4 === 0 ? 1 : -1;
          const bx = x + nx * side * 2.6, bz = z + nz * side * 2.6;
          if (sampleSdfAt(bx, bz) > 3.5 && sampleRawDepthAt(bx, bz) > 0.65) {
            add('pieu_amarrage', x + nx * side * 4.2, z + nz * side * 4.2, { yaw: segCount * 0.9, water: true });
            decorBoats.push({
              x: bx, z: bz,
              yaw: yawZ(tx, tz) + (side > 0 ? 0 : Math.PI),
              lenScale: 0.84 + (segCount % 3) * 0.06,
              widScale: 0.90,
              phase: (bx + bz) * 0.13,
              hasMast: segCount % 8 === 0,
            });
          }
        }
        segCount++;
      });
      // Passerelle d'accès alu côté rive + échelle inox & bouée de sauvetage en bout de ponton
      if (fl && firstPt && segCount >= 3) {
        const [fx, fz, tx, tz] = firstPt;
        add('passerelle_acces', fx - tx * 6.5, fz - tz * 6.5, { yaw: yawX(tx, tz), water: true });
      }
      if (lastPt && segCount >= 2) {
        const [lx, lz] = lastPt;
        const [tx, tz] = lastDir;
        const yDeck = fl ? 0.30 : 0.55;
        add('echelle_ponton', lx + tx * 1.8, lz + tz * 1.8, { yaw: yawX(tx, tz), y0: fl ? 0.0 : 0.22, water: true });
        if (segCount >= 5) {
          add('bouee_sauvetage_support', lx + tx * 1.2, lz + tz * 1.2, { yaw: yawZ(-tx, -tz), y0: yDeck, water: true });
        }
      }
    } else if (t.man_made === 'breakwater') {
      let k = 0;
      let endPt = null;
      walk(l.pts, 4, (x, z, tx, tz) => {
        if (sampleSdfAt(x, z) < -6) return;
        const v = k++ % 2 ? 'b' : 'a';
        add(`digue_enrochement_${v}_lod0`, x, z, { yaw: yawX(tx, tz), water: true });
        add(`digue_enrochement_${v}_lod1`, x, z, { yaw: yawX(tx, tz), water: true });
        endPt = [x, z];
      });
      if (endPt && k >= 4) {
        add(bwIdx++ % 2 === 0 ? 'feu_de_port_rouge' : 'feu_de_port_vert', endPt[0], endPt[1], { y0: 0.85, water: true });
      }
    } else if (t.leisure === 'slipway') {
      // point où la ligne franchit le rivage, orienté vers l'eau
      for (let i = 0; i < l.pts.length - 1; i++) {
        const [x0, z0] = l.pts[i], [x1, z1] = l.pts[i + 1];
        const s0 = sampleSdfAt(x0, z0), s1 = sampleSdfAt(x1, z1);
        if ((s0 <= 0) === (s1 <= 0) && i < l.pts.length - 2) continue;
        const f = s1 !== s0 ? Math.min(Math.max(-s0 / (s1 - s0), 0), 1) : 0.5;
        const L = Math.hypot(x1 - x0, z1 - z0) || 1;
        const sg = s1 >= s0 ? 1 : -1;
        if (!inPortBox(x0, z0)) addSlip(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, sg * (x1 - x0) / L, sg * (z1 - z0) / L);
        break;
      }
    }
  }

  // ---------- Équipements portuaires & côtiers (Claude outputs) sur Estey, Pavillon, Beaurivage, Caton & Navarrosse
  // 1) Port de l'Estey : quai béton de rive, remorques, chandelles, râteliers vélos, panneau, bouées & ponton pêche
  for (const [qx, qz, qy] of [[2779, -46.2, -0.05], [2810, -40.8, -0.14], [2838, -36.8, -0.14], [2866, -28.8, -0.26]]) {
    add('quai_beton_module', qx, qz, { yaw: qy + Math.PI, water: true });
  }
  add('remorque_bateau', 2913, -7, { yaw: 1.45 });
  add('remorque_bateau', 2917, -5, { yaw: 1.52 });
  add('chandelle_calage', 2921, -8, { yaw: 0.4 });
  add('chandelle_calage', 2923, -6, { yaw: -0.3 });
  add('panneau_information', 2895, -13, { yaw: 2.85 });
  add('rack_velos', 2886, -18, { yaw: -0.25 });
  add('rack_velos', 2768, -41, { yaw: 0.12 });
  add('bouee_sauvetage_support', 2902, -16, { yaw: 3.0 });
  add('ponton_peche', 2916, -42, { yaw: yawX(0.92, -0.38), water: true });
  for (const [mx, mz] of [[2952, -124], [2972, -82], [2986, -108]]) {
    add('corps_mort_bouee', mx, mz, { yaw: mx * 0.7, water: true });
  }

  // 2) Halte & Plage du Pavillon : panneau info, râteliers vélos, cordon de bouées de baignade & bouée secours
  add('panneau_information', 4116, -534, { yaw: 2.45 });
  add('rack_velos', 4126, -538, { yaw: -0.52 });
  add('rack_velos', 4274, -686, { yaw: -0.78 });
  add('bouee_sauvetage_support', 4108, -544, { yaw: 2.3 });
  walk([[4158, -618], [4236, -678]], 10, (x, z, tx, tz) => {
    if (sampleSdfAt(x, z) > 4) add('cordon_bouees_module', x, z, { yaw: yawX(tx, tz), water: true });
  });

  // 3) Port & Plage de Beaurivage : remorque près du terre-plein, râtelier vélos, ponton pêche & cordon de baignade
  add('rack_velos', 5032, -733, { yaw: 0.42 });
  add('remorque_bateau', 5046, -743, { yaw: -2.35 });
  add('bouee_sauvetage_support', 5016, -745, { yaw: 2.4 });
  add('ponton_peche', 5003, -722, { yaw: yawX(-0.78, -0.62), water: true });
  walk([[4952, -816], [4992, -844]], 10, (x, z, tx, tz) => {
    if (sampleSdfAt(x, z) > 4) add('cordon_bouees_module', x, z, { yaw: yawX(tx, tz), water: true });
  });

  // 4) Plage de Caton : poste de secours / sanitaires / boîte à livres octogonal (tools/build_poste_secours_caton.py),
  //    corps-morts au large & balisage. Côté lac = entre les faces 5 et 6 du modèle (angle local 247,5°, d'après les photos).
  //    Le panneau d'info, les 2 râteliers vélos en bois, poubelles, ganivelles et chemins PMR sont placés dans src/catonProps.js.
  {
    const [lx, lz] = sdGrad(4883.8, -1456.7);
    addLandmark('poste_secours_caton', 4883.8, -1456.7, { yaw: Math.atan2(lx, lz) - 1.375 * Math.PI, y0: -0.05 });
  }
  for (const [mx, mz] of [[4723, -1361], [4541, -1307], [4788, -1438], [4652, -1413]]) {
    add('corps_mort_bouee', mx, mz, { yaw: mx * 0.5, water: true });
  }

  // Église Saint-Sauveur de Sanguinet (tools/build_eglise_saint_sauveur.py) : même position et même axe que la version
  // procédurale de src/sanguinetCenter.js, qui est masquée quand ce modèle est chargé.
  addLandmark('eglise_saint_sauveur', 5129.5, -486.7, { yaw: 0.467 });
  // Mairie de Sanguinet (tools/build_mairie_sanguinet.py) : posée sur le point le plus haut de son emprise
  addLandmark('mairie_sanguinet', 4905.4, -328.2, {
    yaw: 0, y0: 0.02,
    ground: [[4880.2, -299.3], [4873.0, -305.5], [4879.7, -305.7], [4882.6, -309.1], [4913.9, -334.6],
      [4905.3, -304.7], [4889.2, -299.3], [4871.7, -324.4], [4880.8, -336.5], [4904.1, -350.8]],
  });

  // 5) Aire de carénage & port de Navarrosse : remorques, chandelles, bittes bois & feux d'entrée
  for (let k = 0; k < 4; k++) {
    const rx = -2348 + k * 4.2, rz = 5398 + k * 2.4;
    if (sampleSdfAt(rx, rz) < -4) add('remorque_bateau', rx, rz, { yaw: 0.95 + (k % 2) * 0.08 });
  }
  add('chandelle_calage', -2332, 5406, { yaw: 0.3 });
  add('chandelle_calage', -2329, 5408, { yaw: -0.5 });
  add('feu_de_port_rouge', -2959, 4936, { water: true });
  add('feu_de_port_vert', -2986, 4934, { water: true });

  const decorBoatFleet = createDetailedBoatFleet(root, decorBoats);
  // Évite tout chevauchement entre les embarcations légères de plage et le mobilier/passerelles/pontons
  const beachObstacles = [];
  const OBS_RAD = {
    poste_secours: 4.5, filet_volley_lod0: 5.5, cabine_changement: 3.5, passerelle_dune_module: 3.5,
    passerelle_acces: 5.5, cale_mise_a_l_eau: 7.0, quai_beton_module: 5.0, douche_plage: 3.0,
    parasol_ouvert_rouge: 3.2, parasol_ouvert_bleu: 3.2, parasol_ouvert_ocre: 3.2,
    transat: 2.2, bain_de_soleil: 2.2, drapeau_baignade_vert: 2.5, bouee_sauvetage_support: 2.5,
    rack_velos: 3.0, panneau_information: 3.0,
  };
  for (const [mName, mList] of Object.entries(placements)) {
    const r = OBS_RAD[mName];
    if (!r) continue;
    for (const p of mList) beachObstacles.push([p.x, p.z, r]);
  }
  // Parasols procéduraux du Pavillon (src/sanguinetPortsProps.js)
  for (const [ux, uz] of [
    [4142, -572], [4162, -582], [4180, -594], [4198, -608], [4216, -624], [4062, -532], [4044, -512],
  ]) beachObstacles.push([ux, uz, 3.2]);
  beachObstacles.push([4883.8, -1456.7, 7.0]);   // poste de secours de Caton
  beachObstacles.push([4866.5, -1477.8, 5.0]);   // râteliers vélos bois de Caton
  beachObstacles.push([4883.0, -1439.0, 3.5]);   // panneau d'information de Caton
  const beachNautics = createBeachNautics(root, {
    toXZ, sampleSdfAt, sampleGroundYAt, sampleRawDepthAt, getWaterY,
    clip: keep, nearBuilding, nearRoad, obstacles: beachObstacles, sdGrad,
  });
  const buoyModel = t => {
    const ty = t['seamark:type'];
    const shape = t[`seamark:${ty}:shape`], col = t[`seamark:${ty}:colour`];
    if (ty === 'buoy_special_purpose') return shape === 'conical' ? 'bouee_ba120' : 'bouee_baignade';
    if (ty === 'buoy_lateral') {
      if (shape === 'can') return col === 'red' ? 'bouee_laterale_cylindre_rouge' : 'bouee_laterale_cylindre_jaune';
      return col === 'green' ? 'bouee_laterale_cone_vert' : 'bouee_laterale_cone_jaune';
    }
    return null;
  };
  for (const p of marine.points) {
    const t = p.tags || {};
    const [x, z] = p.pt;
    if (inPortBox(x, z)) continue;
    if (t.leisure === 'slipway') { const [dx, dz] = sdGrad(x, z); addSlip(x, z, dx, dz); continue; }
    const name = buoyModel(t);
    if (name && sampleSdfAt(x, z) > -2) add(name, x, z, { yaw: (x * 13.7 + z * 7.1) % 6.283, water: true });
  }

  const reedTint = new THREE.Color();
  const tintReeds = (im, n, seed) => {
    const rnd = rngFrom(seed);
    for (let k = 0; k < n; k++) {
      const t = rnd();
      reedTint.setRGB(0.96, 0.62 + t * 0.22, 0.40 + t * 0.24);
      im.setColorAt(k, reedTint);
    }
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  };

  // ---------- instanciation et mise en hauteur (rappelée quand l'exagération ou le niveau d'eau changent)
  // Seuls les grands volumes (arbres, cabines, mobil-homes, pavillons, parasols, pontons) projettent une ombre :
  // économise ~75 appels InstancedMesh par passe d'ombre (micro-flore, serviettes, bouées, galets, mobilier bas).
  const shadowCastModels = new Set([
    'pin_maritime_a_lod0', 'pin_maritime_b_lod0', 'pin_maritime_c_lod0',
    'pin_maritime_a_lod1', 'pin_maritime_b_lod1', 'pin_maritime_c_lod1',
    'chene_lod0', 'chene_lod1',
    'mobil_home', 'cabine_changement', 'poste_secours',
    'palissade_bois_module', 'remorque_bateau', 'filet_volley_lod0', 'ponton_peche',
    'parasol_ouvert_rouge', 'parasol_ouvert_bleu', 'parasol_ouvert_ocre',
  ]);
  const sets = [];
  // Variation organique par instance (évite l'aspect « copié-collé » sur arbres, enrochements et bois)
  const tintOrganic = (im, count, seed, hueSpan, lumMin, lumMax) => {
    const rnd = rngFrom(seed);
    const col = new THREE.Color();
    for (let k = 0; k < count; k++) {
      const lum = lumMin + rnd() * (lumMax - lumMin);
      const warm = (rnd() - 0.5) * hueSpan;
      col.setRGB(
        THREE.MathUtils.clamp(lum + warm, 0.65, 1.18),
        THREE.MathUtils.clamp(lum + warm * 0.35, 0.65, 1.18),
        THREE.MathUtils.clamp(lum - warm * 0.8, 0.65, 1.18)
      );
      im.setColorAt(k, col);
    }
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  };

  for (const [name, list] of Object.entries(placements)) {
    const im = new THREE.InstancedMesh(models[name], dm.forModel(name), list.length);
    im.name = `décor:${name}`;
    im.castShadow = shadowCastModels.has(name);
    im.receiveShadow = true;
    root.add(im);
    sets.push({ im, list });
    // roseaux : teintes d'automne variées, de la paille au roux (photos de Beau-Rivage, novembre)
    if (name === 'roseaux') tintReeds(im, list.length, 4242);
    else if (/^(pin_maritime|chene|peuplier)/.test(name)) tintOrganic(im, list.length, 1301 + list.length, 0.10, 0.84, 1.12);
    else if (/digue_enrochement/.test(name)) tintOrganic(im, list.length, 2107 + list.length, 0.08, 0.80, 1.14);
    else if (/^(ganivelle|lisse|ponton|passerelle|banc|table_pique|cabine)/.test(name)) tintOrganic(im, list.length, 3309 + list.length, 0.06, 0.88, 1.08);
  }
  // Si le poste de secours GLB de Caton est présent, masquer sa version procédurale (pavillon) pour éviter tout doublon
  const swappedProps = [];
  if (landmarkSpots.some(l => l.obj.name === 'monument:poste_secours_caton')) {
    scene.traverse(o => {
      if (o.userData && o.userData.catonPavilion && !o.userData.decorSwapped) {
        o.visible = false;
        o.userData.decorSwapped = true;
        swappedProps.push(o);
      }
    });
  }
  for (const [model, group] of [['eglise_saint_sauveur', 'eglise-saint-sauveur'],
    ['mairie_sanguinet', 'mairie-musee-sanguinet']]) {
    if (!landmarkSpots.some(l => l.obj.name === `monument:${model}`)) continue;
    scene.traverse(o => {
      if (o.name === group && !o.userData.decorSwapped) {
        o.visible = false;
        o.userData.decorSwapped = true;
        swappedProps.push(o);
      }
    });
  }
  const dummy = new THREE.Object3D();
  const layout = () => {
    const wy = getWaterY();
    decorBoatFleet.update(0, wy, false);
    beachNautics.updateLayout();
    const surfaceY = ctx.sampleSurfaceYAt || sampleGroundYAt;
    for (const l of landmarkSpots) {
      const y = l.ground ? Math.max(...l.ground.map(([x, z]) => surfaceY(x, z))) : sampleGroundYAt(l.x, l.z);
      l.obj.position.set(l.x, y + l.y0, l.z);
      l.obj.rotation.y = l.yaw;
    }
    for (const { im, list } of sets) {
      list.forEach((p, k) => {
        dummy.position.set(p.x, (p.water ? wy : sampleGroundYAt(p.x, p.z)) + p.y0, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        im.setMatrixAt(k, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
    }
  };
  layout();

  // ---------- pirogues : remplace les coques simplifiées (makePirogue) par les modèles détaillés, mêmes dimensions
  const upgradePirogues = () => {
    let n = 0;
    scene.traverse(o => {
      const d = o.userData && o.userData.pirogue;
      if (!d || d.upgraded) return;
      const species = d.species || (d.oak ? 'chene' : 'pin');
      const hintGeo = d.modelHint ? models[`${d.modelHint}_lod0`] : null;
      const [fallbackName] = PIROGUES[species].reduce((a, b) => (Math.abs(b[1] - d.length) < Math.abs(a[1] - d.length) ? b : a));
      const name = hintGeo ? d.modelHint : fallbackName;
      const geo = hintGeo || models[`${fallbackName}_lod0`];
      if (!geo) return;
      const bb = geo.boundingBox;
      const L0 = bb.max.x - bb.min.x, B0 = bb.max.z - bb.min.z;
      const sx = d.length / L0, sz = d.width / B0;
      const mesh = new THREE.Mesh(geo, dm.forModel(name));
      mesh.scale.set(sx, Math.min(1.4, Math.max(0.7, Math.sqrt(sx * sz))), sz);
      mesh.name = `pirogue:${name}`;
      o.clear();
      o.add(mesh);
      d.upgraded = true;
      n++;
    });
    return n;
  };

  // ---------- vie du lac : végétation immergée et roseaux, construits par carrés de 160 m autour de la caméra
  // Espèces et profondeurs d'après le jeu « végétation immergée » (LISEZ-MOI) : isoétides sur les rives sableuses peu
  // profondes, joncs en bordure, characées en zone de transition, lagarosiphon (invasive) en herbiers plus profonds.
  const lifeRoot = new THREE.Group();
  lifeRoot.name = 'vie-du-lac';
  root.add(lifeRoot);
  // Au-dessus de 80 m, les plantes ne se lisent plus et ressemblaient à des saletés sur l'eau (audit du 24/11) : masquées
  // Dans une maquette, la caméra regarde le bloc de plus haut : ctx.lifeMaxCamH relève ce plafond
  const CH = 160, RADIUS = 230, MAX_CAM_H = ctx.lifeMaxCamH || 80, LOD_NEAR = 75;
  const hash2 = (x, z) => {
    const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vnoise = (x, z, f) => {                     // bruit de valeur lissé (taches naturelles)
    const X = x * f, Z = z * f, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j;
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
    return (a + (b - a) * su) * (1 - sv) + (c + (d - c) * su) * sv;
  };
  const beachXZ = BEACHES.map(b => toXZ(b.lat, b.lon));
  const nearBeach = (x, z) => beachXZ.some(([bx, bz], k) => Math.hypot(x - bx, z - bz) < BEACHES[k].r + 40);
  // [modèle (ou variantes), modèle lod1, pas de grille (m), profondeur min/max, test supplémentaire, échelle min/max]
  const SPECIES = [
    { names: ['pelouse_isoetides_patch_a', 'pelouse_isoetides_patch_b', 'pelouse_isoetides_patch_c'], step: 8,
      d: [0.35, 1.8], ok: (x, z) => vnoise(x, z, 1 / 55) > 0.46, s: [1.5, 2.3] },
    { names: ['jonc_bulbeux'], step: 9, d: [0.2, 1.0], ok: (x, z) => hash2(x * 0.3, z * 0.7) < 0.3, s: [1.2, 1.8] },
    { names: ['characee_touffe_lod0'], lod1: 'characee_touffe_lod1', step: 7, d: [1.4, 4.2],
      ok: (x, z) => vnoise(x + 900, z, 1 / 70) > 0.52, s: [1.4, 2.4] },
    { names: ['lagarosiphon_touffe_lod0'], lod1: 'lagarosiphon_touffe_lod1', step: 7, d: [2.0, 5.5],
      ok: (x, z) => vnoise(x, z + 1700, 1 / 90) > 0.58, s: [1.1, 1.9] },
    { names: ['roseaux'], step: 3.5, d: [0, 0.9], sd: [0.5, 4], ok: (x, z) => vnoise(x + 300, z + 300, 1 / 120) > 0.6 && !nearBeach(x, z), s: [0.9, 1.4] },
    // Flore rare littorale peu profonde (Lot B)
    { names: ['lobelie_dortmann_fleurie'], step: 9, d: [0.18, 0.85], sd: [1.5, 25], ok: (x, z) => vnoise(x + 410, z, 1 / 48) > 0.56, s: [1.4, 2.2] },
    { names: ['isoete_de_bory'], step: 9, d: [0.25, 1.1], sd: [2.0, 28], ok: (x, z) => vnoise(x, z + 520, 1 / 50) > 0.54, s: [1.3, 2.0] },
    { names: ['littorelle_uniflore'], step: 8, d: [0.10, 0.55], sd: [1.2, 18], ok: (x, z) => vnoise(x + 710, z + 190, 1 / 42) > 0.58, s: [1.6, 2.4] },
    { names: ['faux_cresson_de_thore'], step: 10, d: [0.08, 0.45], sd: [1.2, 16], ok: (x, z) => vnoise(x - 320, z + 810, 1 / 45) > 0.60, s: [1.3, 1.9] },
    { names: ['sagittaire_graminee_exotique'], step: 11, d: [0.20, 0.90], sd: [2.0, 26], ok: (x, z) => vnoise(x + 1150, z - 410, 1 / 60) > 0.62, s: [1.2, 1.8] },
    // Sous-bois landais & dunes hors plages, routes et bâtiments (Lot B)
    { names: ['fougere_aigle'], land: true, step: 7, sd: [-110, -14],
      ok: (x, z) => vnoise(x + 210, z - 180, 1 / 42) > 0.48, s: [0.85, 1.35] },
    { names: ['ajonc_bruyere'], land: true, step: 8, sd: [-65, -10],
      ok: (x, z) => vnoise(x - 450, z + 390, 1 / 38) > 0.54, s: [0.80, 1.25] },
    { names: ['souche'], land: true, step: 16, sd: [-110, -18],
      ok: (x, z) => hash2(x * 0.21, z * 0.37) < 0.08, s: [0.75, 1.15] },
    { names: ['tronc_couche'], land: true, step: 20, sd: [-110, -22],
      ok: (x, z) => hash2(x * 0.17 + 4.3, z * 0.29) < 0.05, s: [0.80, 1.15] },
  ];
  const chunks = new Map();
  const buildChunk = (ci, cj) => {
    const rnd = rngFrom(ci * 73856093 ^ cj * 19349663);
    const x0 = ci * CH, z0 = cj * CH;
    const byName = {};
    for (const sp of SPECIES) {
      for (let x = x0; x < x0 + CH; x += sp.step) {
        for (let z = z0; z < z0 + CH; z += sp.step) {
          const px = x + rnd() * sp.step, pz = z + rnd() * sp.step;
          if (!keep(px, pz)) continue;
          const sd = sampleSdfAt(px, pz);
          if (sp.land) {
            if (sd < sp.sd[0] || sd > sp.sd[1]) continue;
            if (nearBeach(px, pz) || nearBuilding(px, pz, 6) || nearRoad(px, pz, 5)) continue;
          } else {
            if (sd <= (sp.sd ? sp.sd[0] : 2) || (sp.sd && sd > sp.sd[1])) continue;
            const dep = sampleRawDepthAt(px, pz);
            if (dep < sp.d[0] || dep > sp.d[1]) continue;
          }
          if (!sp.ok(px, pz)) continue;
          const name = sp.names[(rnd() * sp.names.length) | 0];
          if (!models[name]) continue;
          (byName[name] ||= { sp, list: [] }).list.push({ x: px, z: pz, yaw: rnd() * 6.283, s: sp.s[0] + rnd() * (sp.s[1] - sp.s[0]), y0: 0 });
        }
      }
    }
    const sets = [];
    for (const [name, { sp, list }] of Object.entries(byName)) {
      const near = new THREE.InstancedMesh(models[name], dm.forModel(name), list.length);
      lifeRoot.add(near);
      const far = sp.lod1 && models[sp.lod1] ? new THREE.InstancedMesh(models[sp.lod1], dm.forModel(sp.lod1), list.length) : null;
      if (far) lifeRoot.add(far);
      sets.push({ near, far, list });
    }
    const ch = { ci, cj, cx: x0 + CH / 2, cz: z0 + CH / 2, sets, dirty: true };
    chunks.set(`${ci},${cj}`, ch);
    return ch;
  };
  const layoutChunk = ch => {
    for (const { near, far, list } of ch.sets) {
      list.forEach((p, k) => {
        dummy.position.set(p.x, sampleGroundYAt(p.x, p.z) + p.y0, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        near.setMatrixAt(k, dummy.matrix);
        if (far) far.setMatrixAt(k, dummy.matrix);
      });
      for (const im of [near, far]) {
        if (!im) continue;
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
      }
    }
    ch.dirty = false;
  };
  const disposeChunk = ch => {
    for (const { near, far } of ch.sets) for (const im of [near, far]) if (im) { lifeRoot.remove(im); im.dispose(); }
    chunks.delete(`${ch.ci},${ch.cj}`);
  };
  let lastX = Infinity, lastZ = Infinity, lastH = Infinity;
  // Peupliers : modèle détaillé (5,5 k triangles) près de la caméra, modèle léger au-delà
  const popNear = sets.find(s => s.im.name === 'décor:peuplier_ete_lod0');
  const popFar = sets.find(s => s.im.name === 'décor:peuplier_ete_lod1');
  // Pins maritimes & chênes sculptés : modèle détaillé sous 220 m d'altitude, modèle léger au-delà
  const treePairs = sets
    .filter(s => /décor:(pin_maritime|chene).*_lod0$/.test(s.im.name))
    .map(s => [s, sets.find(o => o.im.name === s.im.name.replace(/_lod0$/, '_lod1'))])
    .filter(([, far]) => far);
  // Pontons et digues : modèle détaillé sous 500 m d'altitude de caméra, modèle léger au-dessus
  const heightPairs = sets
    .filter(s => /_lod0$/.test(s.im.name) && !/peuplier|pin_maritime|chene/.test(s.im.name))
    .map(s => [s, sets.find(o => o.im.name === s.im.name.replace(/_lod0$/, '_lod1'))])
    .filter(([, far]) => far);
  // Micro-flore & petit mobilier (< 2,5 m, sub-pixel au-delà de 900 m d'altitude) : masqués en vue éloignée
  const microModels = new Set([
    'ajonc_bruyere', 'fougere_aigle', 'isoete_de_bory', 'jonc_bulbeux', 'littorelle_uniflore',
    'lobelie_dortmann_fleurie', 'faux_cresson_de_thore', 'sagittaire_graminee_exotique',
    'characee_touffe_lod0', 'characee_touffe_lod1', 'lagarosiphon_touffe_lod0', 'lagarosiphon_touffe_lod1',
    'pelouse_isoetides_patch_a', 'pelouse_isoetides_patch_b', 'pelouse_isoetides_patch_c',
    'souche', 'tronc_couche',
    'bain_de_soleil', 'ballon_plage', 'banc', 'bitte_quai_bois', 'borne_bois', 'borne_incendie',
    'borne_services_ponton', 'bouee_ba120', 'bouee_baignade', 'bouee_kite',
    'bouee_laterale_cone_jaune', 'bouee_laterale_cone_vert', 'bouee_laterale_cylindre_jaune',
    'bouee_laterale_cylindre_rouge', 'bouee_sauvetage_support', 'chandelle_calage',
    'cordon_bouees_module', 'corps_mort_bouee', 'douche_plage', 'drapeau_baignade_vert',
    'echelle_ponton', 'feu_de_port_rouge', 'feu_de_port_vert', 'ganivelle_module',
    'lampadaire_promenade', 'lisse_bois_double_module', 'lisse_bois_module',
    'panneau_information', 'pieu_amarrage', 'piquet_bois_a', 'piquet_bois_b',
    'poubelle', 'rack_velos', 'serviette_plage_a', 'serviette_plage_b', 'serviette_plage_c',
    'table_pique_nique', 'transat',
  ]);
  const microSets = sets.filter(s => microModels.has(s.im.name.slice(6)));
  let showMicro = true;
  let showNautics = true;
  const update = (camPos, elapsed = 0) => {
    if (!root.visible) return;
    dm.setTime(elapsed);
    const wy = getWaterY();
    decorBoatFleet.update(elapsed, wy, false, camPos);
    const nextMicro = showMicro ? camPos.y < 920 : camPos.y < 820;
    if (nextMicro !== showMicro) {
      showMicro = nextMicro;
      for (const s of microSets) s.im.visible = showMicro;
    }
    const nextNautics = showNautics ? camPos.y < 980 : camPos.y < 880;
    if (nextNautics !== showNautics) {
      showNautics = nextNautics;
      beachNautics.root.visible = showNautics;
    }
    if (showNautics) beachNautics.update(elapsed, wy);
    const lowCam = camPos.y < 500;
    for (const [near, far] of heightPairs) { near.im.visible = lowCam; far.im.visible = !lowCam; }
    const closeTrees = camPos.y < 220;
    for (const [near, far] of treePairs) { near.im.visible = closeTrees; far.im.visible = !closeTrees; }
    if (popNear && popFar) {
      let dmin = Infinity;
      for (let k = 0; k < promTrees.length; k += 4) dmin = Math.min(dmin, Math.hypot(promTrees[k][0] - camPos.x, promTrees[k][1] - camPos.z));
      const close = dmin < 260 && camPos.y < 220;
      popNear.im.visible = close;
      popFar.im.visible = !close;
    }
    const high = camPos.y > MAX_CAM_H;
    lifeRoot.visible = !high;
    if (high) return;
    const moved = Math.hypot(camPos.x - lastX, camPos.z - lastZ) > 12 || Math.abs(camPos.y - lastH) > 15;
    if (moved) {
      lastX = camPos.x; lastZ = camPos.z; lastH = camPos.y;
      const i0 = Math.floor((camPos.x - RADIUS) / CH), i1 = Math.floor((camPos.x + RADIUS) / CH);
      const j0 = Math.floor((camPos.z - RADIUS) / CH), j1 = Math.floor((camPos.z + RADIUS) / CH);
      let built = 0;
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const cx = i * CH + CH / 2, cz = j * CH + CH / 2;
          if (Math.hypot(cx - camPos.x, cz - camPos.z) > RADIUS + CH * 0.7) continue;
          if (!chunks.has(`${i},${j}`) && built < 2) { buildChunk(i, j); built++; }   // 2 carrés par image au plus
        }
      }
      if (built) lastX = Infinity;                   // il en reste peut-être : recommencer à l'image suivante
    }
    for (const ch of chunks.values()) {
      const dist = Math.hypot(ch.cx - camPos.x, ch.cz - camPos.z);
      if (dist > RADIUS * 2.2) { disposeChunk(ch); continue; }
      const on = dist < RADIUS + CH * 0.7;
      if (on && ch.dirty) layoutChunk(ch);
      const nearLod = dist < LOD_NEAR + CH * 0.7 && camPos.y < 120;
      for (const { near, far } of ch.sets) {
        near.visible = on && (!far || nearLod);
        if (far) far.visible = on && !nearLod;
      }
    }
  };
  const relayoutLife = () => { for (const ch of chunks.values()) ch.dirty = true; };

  // ---------- roselières de Caton et Beau Rivage : les cartes croisées d'origine (taches brunes vues d'en haut) sont
  // remplacées par le modèle « roseaux », aux mêmes emplacements. Les scènes d'origine gardent le placement
  // (userData.reedbed) ; on recopie leurs matrices à chaque mise en page.
  const reedSwaps = [];
  const upgradeReeds = () => {
    const geo = models.roseaux;
    if (!geo) return 0;
    const hr = geo.boundingBox.max.y - geo.boundingBox.min.y;
    scene.traverse(o => {
      if (!o.isInstancedMesh || !o.userData.reedbed || o.userData.reedSwapped) return;
      o.geometry.computeBoundingBox();
      const h0 = o.geometry.boundingBox.max.y - o.geometry.boundingBox.min.y;
      const im = new THREE.InstancedMesh(geo, dm.forModel('roseaux'), o.count);
      im.name = 'roselière (roseaux)';
      tintReeds(im, o.count, 77 + reedSwaps.length);
      o.parent.add(im);
      o.visible = false;
      o.userData.reedSwapped = true;
      reedSwaps.push({ src: o, im, k: new THREE.Matrix4().makeScale(h0 / hr, h0 / hr, h0 / hr) });
    });
    syncReeds();
    return reedSwaps.length;
  };
  const tmpM = new THREE.Matrix4();
  const syncReeds = () => {
    for (const { src, im, k } of reedSwaps) {
      for (let i = 0; i < src.count; i++) {
        src.getMatrixAt(i, tmpM);
        im.setMatrixAt(i, tmpM.multiply(k));
      }
      im.count = src.count;
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
    }
  };

  const dispose = () => {
    decorBoatFleet.dispose?.();
    beachNautics.dispose?.();
    for (const ch of [...chunks.values()]) disposeChunk(ch);
    for (const { src, im } of reedSwaps) {
      src.visible = true;
      delete src.userData.reedSwapped;
      if (im.parent) im.parent.remove(im);
      im.dispose?.();
    }
    for (const o of swappedProps) {
      o.visible = true;
      delete o.userData.decorSwapped;
    }
    for (const { im } of sets) im.dispose?.();
    dm.dispose();
    mat.dispose();
    if (root.parent) root.parent.remove(root);
  };

  return {
    root,
    count: () => sets.reduce((s, x) => s + x.list.length, 0) + beachNautics.count(),
    updateLayout: () => { layout(); relayoutLife(); syncReeds(); },
    update,
    // Masquer les décors rend aussi les roselières et le pavillon d'origine
    setVisible: v => {
      root.visible = v;
      for (const { src, im } of reedSwaps) { src.visible = !v; im.visible = v; }
      for (const o of swappedProps) o.visible = !v;
    },
    upgradePirogues,
    upgradeReeds,
    dispose,
  };
}
