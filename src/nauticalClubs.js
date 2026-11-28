// Capitaineries et bases nautiques landaises en bois des rives de Sanguinet (Estey, Pavillon, Caton) :
// - [27540, -50]  : Capitainerie du Port de l'Estey (bois gris-bleu côtier, terrasse et mât pavillon)
// - [42444, -5271] : Club Nautique du Pavillon (pin miel landais, volets bleu atlantique, râtelier dériveurs/planches)
// - [48573, -15030]: Base Nautique / Poste de Caton (bardage bois doré, auvent & vigie vers la plage)
import * as THREE from 'three';
import { createStaticMerger } from './staticMerge.js';

const CLUB_DEFS = [
  {
    key: [27540, -50],
    cx: 2754.0,
    cz: -5.0,
    w: 7.4,
    d: 4.6,
    h: 3.1,
    ry: 1.125, // long axe (-1.125 rad) ; façade +Z orientée ENE vers les pontons de l'Estey
    style: 'harbor',
    signTitle: 'CAPITAINERIE',
    signSub: "PORT DE L'ESTEY",
    withRack: false,
  },
  {
    key: [42444, -5271],
    cx: 4244.4,
    cz: -527.1,
    w: 5.0,
    d: 4.9,
    h: 2.9,
    ry: -1.987, // façade +Z orientée WNW vers la plage du Pavillon
    style: 'club',
    signTitle: 'CLUB NAUTIQUE',
    signSub: 'LE PAVILLON',
    withRack: true,
  },
  {
    key: [48573, -15030],
    cx: 4857.3,
    cz: -1503.0,
    w: 7.6,
    d: 7.4,
    h: 3.3,
    ry: -2.77, // façade +Z orientée SSW vers la plage de Caton
    style: 'club',
    signTitle: 'BASE NAUTIQUE',
    signSub: 'PLAGE DE CATON',
    withRack: true,
  },
];

export const isNauticalClubBuilding = b => CLUB_DEFS.some(c => b[0] === c.key[0] && b[1] === c.key[1]);

function makeClapboardTex(palette) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, 256, 256);
  const rows = 14;
  const rh = 256 / rows;
  let s = palette.seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const g = ctx.createLinearGradient(0, y, 0, y + rh);
    const d = Math.round((rnd() - 0.5) * 14);
    g.addColorStop(0.0, `rgb(${palette.hi[0] + d},${palette.hi[1] + d},${palette.hi[2] + d})`);
    g.addColorStop(0.82, `rgb(${palette.mid[0] + d},${palette.mid[1] + d},${palette.mid[2] + d})`);
    g.addColorStop(1.0, `rgb(${palette.lo[0]},${palette.lo[1]},${palette.lo[2]})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 256, rh);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, y + 1, 256, 1.5);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1.5);
  return tex;
}

function makeCanalRoofTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#9f5234';
  ctx.fillRect(0, 0, 256, 256);
  let s = 8081;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const cols = 10, rows = 8;
  const cw = 256 / cols, rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = (rnd() - 0.5) * 32;
      const x = c * cw, y = r * rh;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0.0, `rgb(${Math.round(118 + t)},${Math.round(58 + t * 0.6)},${Math.round(38 + t * 0.4)})`);
      g.addColorStop(0.45, `rgb(${Math.round(172 + t)},${Math.round(92 + t * 0.6)},${Math.round(58 + t * 0.4)})`);
      g.addColorStop(1.0, `rgb(${Math.round(108 + t)},${Math.round(52 + t * 0.6)},${Math.round(34 + t * 0.4)})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh);
      ctx.fillStyle = 'rgba(24,14,10,0.28)';
      ctx.fillRect(x, y + rh - 2.5, cw, 2.5);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeSignTex(title, sub) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 160;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0f2d4a';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 62);
  ctx.fillStyle = '#bae6fd';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(sub, 256, 114);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWindowTex(isDoor = false) {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 160;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 160);
  const g = ctx.createLinearGradient(0, 10, 0, 150);
  g.addColorStop(0, '#507c9e');
  g.addColorStop(0.55, '#2b4d68');
  g.addColorStop(1, '#1a3044');
  ctx.fillStyle = g;
  ctx.fillRect(12, 12, 104, isDoor ? 136 : 108);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(61, 12, 6, isDoor ? 136 : 108);
  if (!isDoor) ctx.fillRect(12, 62, 104, 5);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNauticalClubs(parentGroup, { buildingsData = [], sampleGroundYAt }) {
  const root = new THREE.Group();
  root.name = 'NauticalClubs';
  parentGroup.add(root);

  const keySet = new Set(buildingsData.map(b => `${b[0]},${b[1]}`));
  const activeDefs = CLUB_DEFS.filter(d => keySet.has(`${d.key[0]},${d.key[1]}`));
  if (!activeDefs.length) {
    return { root, updateLayout: () => {}, setVisible: v => { root.visible = Boolean(v); }, dispose: () => {} };
  }

  const textures = [];
  const materials = [];
  const geometries = [];
  const regT = t => { textures.push(t); return t; };
  const regM = m => { materials.push(m); return m; };
  const regG = g => { geometries.push(g); return g; };

  const matHarborWood = regM(new THREE.MeshStandardMaterial({
    map: regT(makeClapboardTex({ seed: 101, base: '#5f7384', hi: [112, 134, 152], mid: [88, 108, 125], lo: [56, 72, 86] })),
    roughness: 0.86,
  }));
  const matPineWood = regM(new THREE.MeshStandardMaterial({
    map: regT(makeClapboardTex({ seed: 202, base: '#b5844c', hi: [198, 149, 92], mid: [176, 128, 74], lo: [122, 86, 48] })),
    roughness: 0.88,
  }));
  const matDeckWood = regM(new THREE.MeshStandardMaterial({ color: '#9c8364', roughness: 0.90 }));
  const matDarkTimber = regM(new THREE.MeshStandardMaterial({ color: '#56412d', roughness: 0.92 }));
  const matTrimWhite = regM(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65 }));
  const matShutterBlue = regM(new THREE.MeshStandardMaterial({ color: '#1e5f8c', roughness: 0.72 }));
  const matPlinth = regM(new THREE.MeshStandardMaterial({ color: '#949087', roughness: 0.94 }));
  const matRoof = regM(new THREE.MeshStandardMaterial({ map: regT(makeCanalRoofTex()), roughness: 0.85 }));
  const matWin = regM(new THREE.MeshStandardMaterial({ map: regT(makeWindowTex(false)), roughness: 0.25, metalness: 0.12 }));
  const matDoor = regM(new THREE.MeshStandardMaterial({ map: regT(makeWindowTex(true)), roughness: 0.28, metalness: 0.1 }));
  const matBuoy = regM(new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.45 }));
  const matMetal = regM(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.45 }));
  const matRackCyan = regM(new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.55 }));
  const matRackGold = regM(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.55 }));
  const matFlagRed = regM(new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.65, side: THREE.DoubleSide }));

  const built = [];
  for (const def of activeDefs) {
    const grp = new THREE.Group();
    grp.name = `club:${def.signSub}`;
    grp.position.set(def.cx, 0, def.cz);
    grp.rotation.y = def.ry;
    root.add(grp);

    const addBox = (bw, bh, bd, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(regG(new THREE.BoxGeometry(bw, bh, bd)), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      grp.add(m);
      return m;
    };

    const { w, d, h } = def;
    const hw = w * 0.5, hd = d * 0.5;
    const wallMat = def.style === 'harbor' ? matHarborWood : matPineWood;

    // 1. Soubassement béton enfoui (-1.2 m) + platelage terrasse avant
    addBox(w + 0.3, 1.35, d + 0.3, matPlinth, 0, -0.55, 0);
    addBox(w + 0.4, 1.25, 2.1, matPlinth, 0, -0.58, hd + 1.0);
    addBox(w + 0.36, 0.10, 2.05, matDeckWood, 0, 0.08, hd + 1.0);

    // 2. Corps du bâtiment bardé bois + poteaux d'angle blancs
    addBox(w, h, d, wallMat, 0, h * 0.5 + 0.12, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(0.16, h + 0.04, 0.16, matTrimWhite, sx * hw, h * 0.5 + 0.12, sz * hd);
      }
    }

    // 3. Pignons triangulaires (remplis) + toiture tuiles canal à 2 pans débordants + auvent terrasse
    const roofPitch = 0.34;
    const ridgeH = Math.tan(roofPitch) * hd;
    const slopeLen = hd / Math.cos(roofPitch) + 0.45;
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(regG(new THREE.BoxGeometry(w + 0.72, 0.14, slopeLen)), matRoof);
      slope.position.set(0, h + 0.14 + ridgeH * 0.5, side * (hd * 0.5 + 0.06));
      slope.rotation.x = side * roofPitch;
      slope.castShadow = true;
      slope.receiveShadow = true;
      grp.add(slope);
      // Planche de rive blanche
      addBox(w + 0.76, 0.18, 0.06, matTrimWhite, 0, h + 0.10, side * (hd + 0.40));
    }
    // Faîtière et pignons
    addBox(w + 0.76, 0.14, 0.22, matRoof, 0, h + 0.18 + ridgeH, 0);
    for (const sx of [-hw + 0.04, hw - 0.04]) {
      for (let t = 0; t < 4; t++) {
        const frac = (t + 0.5) / 4;
        const gw = (d * (1 - frac)) * 0.96;
        addBox(0.08, ridgeH / 4 + 0.04, Math.max(0.4, gw), wallMat, sx, h + 0.12 + frac * ridgeH * 0.82, 0);
      }
    }

    // Auvent avant en appentis porté par 3 poteaux bois sur la terrasse
    const porchD = 2.05;
    const porchSlope = new THREE.Mesh(regG(new THREE.BoxGeometry(w + 0.45, 0.10, porchD / Math.cos(0.18))), matRoof);
    porchSlope.position.set(0, h * 0.78, hd + porchD * 0.5);
    porchSlope.rotation.x = 0.18;
    porchSlope.castShadow = true;
    grp.add(porchSlope);
    for (const px of [-hw + 0.15, 0, hw - 0.15]) {
      addBox(0.13, h * 0.72, 0.13, matDarkTimber, px, h * 0.36 + 0.12, hd + porchD - 0.15);
    }

    // 4. Façade avant (+Z) : porte vitrée, fenêtres à volets, bouée murale, banc et panneau d'enseigne
    addBox(1.18, 2.05, 0.08, matDoor, -w * 0.22, 1.15, hd + 0.02);
    addBox(1.36, 1.18, 0.08, matWin, w * 0.22, 1.48, hd + 0.02);
    for (const sx of [-0.78, 0.78]) {
      addBox(0.34, 1.16, 0.07, matShutterBlue, w * 0.22 + sx, 1.48, hd + 0.03);
    }
    // Fenêtre arrière (-Z) & latérale (-X)
    addBox(1.32, 1.12, 0.08, matWin, 0, 1.48, -hd - 0.02);
    addBox(0.08, 1.10, 1.24, matWin, -hw - 0.02, 1.48, 0);

    // Enseigne marine sous le faîtage de l'auvent
    const signMat = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex(def.signTitle, def.signSub)), roughness: 0.48 }));
    addBox(Math.min(w - 0.4, 3.6), 0.74, 0.08, signMat, 0, h * 0.90 + 0.16, hd + porchD - 0.02);

    // Bouée couronne orange sur le mur de façade + banc bois sur la terrasse
    const ring = new THREE.Mesh(regG(new THREE.TorusGeometry(0.28, 0.07, 7, 14)), matBuoy);
    ring.position.set(-hw + 0.55, 1.55, hd + 0.09);
    grp.add(ring);
    addBox(1.65, 0.07, 0.42, matDeckWood, w * 0.24, 0.52, hd + 0.52);
    addBox(0.10, 0.40, 0.36, matDarkTimber, w * 0.24 - 0.65, 0.30, hd + 0.52);
    addBox(0.10, 0.40, 0.36, matDarkTimber, w * 0.24 + 0.65, 0.30, hd + 0.52);

    // 5. Mât pavillon devant le coin droit de la terrasse
    const pole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.04, 0.065, 6.2, 8)), matMetal);
    pole.position.set(hw + 0.35, 3.1, hd + 1.45);
    pole.castShadow = true;
    const pennant = new THREE.Mesh(regG(new THREE.BoxGeometry(0.95, 0.42, 0.03)), matFlagRed);
    pennant.position.set(hw + 0.85, 5.85, hd + 1.45);
    grp.add(pole, pennant);

    // 6. Râtelier nautique latéral (+X) avec mâts/planches/pagaies pour Pavillon et Caton
    if (def.withRack) {
      for (const rz of [-1.15, 1.15]) {
        addBox(0.95, 1.65, 0.10, matDarkTimber, hw + 0.48, 0.92, rz);
      }
      addBox(0.10, 0.10, 2.5, matDarkTimber, hw + 0.85, 0.65, 0);
      addBox(0.10, 0.10, 2.5, matDarkTimber, hw + 0.85, 1.35, 0);
      addBox(0.55, 0.10, 3.1, matRackCyan, hw + 0.52, 0.74, 0);
      addBox(0.52, 0.10, 3.0, matRackGold, hw + 0.52, 1.44, 0);
      addBox(0.06, 0.06, 3.6, matMetal, hw + 0.22, 1.72, 0);
    }

    built.push({ grp, def });
  }

  const merger = createStaticMerger(root);

  const updateLayout = () => {
    for (const { grp, def } of built) {
      const hw = def.w * 0.5, hd = def.d * 0.5;
      const samples = [
        sampleGroundYAt(def.cx, def.cz),
        sampleGroundYAt(def.cx + hw, def.cz + hd),
        sampleGroundYAt(def.cx - hw, def.cz + hd),
        sampleGroundYAt(def.cx + hw, def.cz - hd),
        sampleGroundYAt(def.cx - hw, def.cz - hd),
      ];
      grp.position.y = Math.min(...samples) + 0.05;
    }
    merger.run();
  };
  updateLayout();

  const setVisible = v => { root.visible = Boolean(v); };

  const dispose = () => {
    merger.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return { root, updateLayout, setVisible, dispose };
}
