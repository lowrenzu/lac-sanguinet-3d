// Lames de bois des pontons, passerelles et quais (ports de Sanguinet) : texture à l'échelle réelle.
// Les coordonnées de texture des boîtes sont réécrites en mètres : une tuile = 1 m, 7 lames posées en travers du sens
// de marche (le grand côté de la boîte). La couleur du matériau est gardée : la texture ne fait que la moduler.
import * as THREE from 'three';
import { applyPoliigonNormalRough } from './pbrTextures.js';

let deckTex = null;
const makeDeckTexture = () => {
  if (deckTex) return deckTex;
  const N = 512, BOARDS = 7;
  const cv = document.createElement('canvas');
  cv.width = N; cv.height = N;
  const ctx = cv.getContext('2d');
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const bw = N / BOARDS;
  for (let b = 0; b < BOARDS; b++) {
    const x0 = Math.round(b * bw), x1 = Math.round((b + 1) * bw);
    const tone = 215 + rnd() * 40;                           // chaque lame un peu différente
    ctx.fillStyle = `rgb(${tone | 0},${(tone * 0.97) | 0},${(tone * 0.93) | 0})`;
    ctx.fillRect(x0, 0, x1 - x0, N);
    // veinage le long de la lame
    for (let k = 0; k < 14; k++) {
      const gx = x0 + 4 + rnd() * (x1 - x0 - 8);
      ctx.strokeStyle = `rgba(90,70,50,${0.06 + rnd() * 0.10})`;
      ctx.lineWidth = 0.6 + rnd() * 1.4;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      for (let y = 0; y <= N; y += 32) ctx.lineTo(gx + Math.sin(y * 0.02 + k) * (1 + rnd() * 2), y);
      ctx.stroke();
    }
    // nœud de temps en temps
    if (rnd() < 0.5) {
      ctx.fillStyle = 'rgba(80,58,40,0.35)';
      ctx.beginPath();
      ctx.ellipse(x0 + bw * (0.3 + rnd() * 0.4), rnd() * N, 2.5 + rnd() * 3, 5 + rnd() * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // vis aux deux bords de la tuile (≈ lambourdes tous les 50 cm)
    ctx.fillStyle = 'rgba(60,55,50,0.55)';
    for (const y of [N * 0.25, N * 0.75]) {
      ctx.fillRect(x0 + bw * 0.25 - 2, y - 2, 4, 4);
      ctx.fillRect(x0 + bw * 0.75 - 2, y - 2, 4, 4);
    }
    // joint sombre entre les lames
    ctx.fillStyle = 'rgba(40,34,28,0.85)';
    ctx.fillRect(x1 - 5, 0, 5, N);
  }
  deckTex = new THREE.CanvasTexture(cv);
  deckTex.colorSpace = THREE.SRGBColorSpace;
  deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
  deckTex.anisotropy = 8;
  deckTex.userData.shared = true;
  return deckTex;
};

// Coordonnées de texture en mètres pour une BoxGeometry (u le long du grand côté horizontal)
const meterUVs = geo => {
  if (geo.userData.meterUV) return;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const alongX = bb.max.x - bb.min.x >= bb.max.z - bb.min.z;
  const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const L = alongX ? x : z, W = alongX ? z : x;
    const nL = Math.abs(alongX ? nrm.getX(i) : nrm.getZ(i));
    if (Math.abs(nrm.getY(i)) > 0.5) uv.setXY(i, L, W);          // dessus / dessous
    else if (nL > 0.5) uv.setXY(i, W, y);                          // bouts
    else uv.setXY(i, L, y);                                        // grands côtés
  }
  uv.needsUpdate = true;
  geo.userData.meterUV = true;
};

// Applique les lames aux boîtes de `root` qui utilisent l'un des matériaux donnés
export const applyDeckPlanks = (root, materials) => {
  const tex = makeDeckTexture();
  const set = new Set(materials);
  for (const m of set) {
    m.map = tex;
    if (!m.userData.deckPbrApplied) {
      m.userData.deckPbrApplied = true;
      applyPoliigonNormalRough(m, 'weathered_planks', { repeat: [1, 1], normalScale: 0.55, roughness: 0.86 });
    }
    m.needsUpdate = true;
  }
  root.traverse(o => {
    if ((o.isMesh || o.isInstancedMesh) && set.has(o.material) && o.geometry.type === 'BoxGeometry') meterUVs(o.geometry);
  });
};
