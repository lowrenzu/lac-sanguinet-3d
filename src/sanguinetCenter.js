// Bâtiments-repères emblématiques du centre-bourg de Sanguinet (Lot A) :
// 1. [51295, -4867] : Église Saint-Sauveur (style néo-roman 1853, pierre blonde & alios, clocher-porche à flèche en pierre, 3 nefs, contreforts, chevet à 3 pans & parvis)
// 2. [49054, -3282] : Mairie de Sanguinet & Musée du Lac (Place de la Mairie — horloge, fronton, portique, rotonde NE, drapeaux & aile Musée)
// 3. Abords immédiats du Café du Lac :
//    - [49716, -3183] : Maison d'angle à fenêtres cintrées (gauche / NE)
//    - [49698, -2863] : Maison à double cheminée en brique (droite / S)
//    - Îlot bétonné du carrefour D652, panneau directionnel Bordeaux / Arcachon / Mairie, murets & haies du bourg
import * as THREE from 'three';
import { createStaticMerger } from './staticMerge.js';
import { getBarkTexture, getLeafTexture } from './ezTreeTextures.js';
import { loadSanguinetDecor } from './sanguinetDecors.js';
import { isSanguinetCenterBuilding } from './buildingFilters.js';
export { isSanguinetCenterBuilding };

function makeStoneAshlarTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#d9ccb2';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 10, cols = 5;
  const rh = 256 / rows, cw = 256 / cols;
  let s = 311;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const t = rnd();
      // Pierre calcaire blonde landaise nuancée avec quelques moellons légèrement plus ocres (alios doux)
      const isAlios = t < 0.18;
      const cr = isAlios ? Math.round(202 + rnd() * 14) : Math.round(220 + (t - 0.5) * 18);
      const cg = isAlios ? Math.round(182 + rnd() * 14) : Math.round(207 + (t - 0.5) * 16);
      const cb = isAlios ? Math.round(150 + rnd() * 12) : Math.round(179 + (t - 0.5) * 14);
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(c * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = 8;
  return tex;
}

function makeStoneAshlarBumpTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgb(44,44,44)';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 10, cols = 5;
  const rh = 256 / rows, cw = 256 / cols;
  let s = 311;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const v = Math.round(188 + (rnd() - 0.5) * 44);
      const x = c * cw + off + 1.5, y = r * rh + 1.5, w = cw - 3, h = rh - 3;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, w, h);
      for (let p = 0; p < 12; p++) {
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 1 + rnd() * (w - 3), y + 1 + rnd() * (h - 3), 2 + rnd() * 3, 1.5 + rnd() * 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = 8;
  return tex;
}

function makePlasterBumpTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, 256, 256);
  let s = 517;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  // Soft trowel undulations + fine lime-plaster mineral grain
  for (let i = 0; i < 160; i++) {
    const v = Math.round(110 + rnd() * 36);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.beginPath();
    ctx.arc(rnd() * 256, rnd() * 256, 8 + rnd() * 18, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 4200; i++) {
    const v = Math.round(86 + rnd() * 84);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 1.5 + rnd() * 2.2, 1.5 + rnd() * 2.2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = 8;
  return tex;
}

function makeCanalTileTex(warmth = 0) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = warmth ? '#a65031' : '#b7744c';
  ctx.fillRect(0, 0, 256, 256);
  const cols = 10, rows = 8;
  const cw = 256 / cols, rh = 256 / rows;
  let s = warmth ? 47 : 91;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = (rnd() - 0.5) * 30;
      const cr = Math.round((warmth ? 172 : 192) + t);
      const cg = Math.round((warmth ? 88 : 124) + t * 0.7);
      const cb = Math.round((warmth ? 55 : 82) + t * 0.5);
      const x = c * cw, y = r * rh;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0.0, `rgb(${cr - 30},${cg - 22},${cb - 16})`);
      g.addColorStop(0.5, `rgb(${cr + 16},${cg + 12},${cb + 10})`);
      g.addColorStop(1.0, `rgb(${cr - 34},${cg - 24},${cb - 18})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh);
      ctx.fillStyle = 'rgba(28,16,12,0.24)';
      ctx.fillRect(x, y + rh - 2.5, cw, 2.5);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2.5);
  tex.anisotropy = 8;
  return tex;
}

function makeCanalTileBumpTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  const cols = 10, rows = 8;
  const cw = 256 / cols, rh = 256 / rows;
  let s = 47;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const jitter = Math.round((rnd() - 0.5) * 16);
      const x = c * cw, y = r * rh;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0.0, 'rgb(38,38,38)');
      g.addColorStop(0.26, `rgb(${168 + jitter},${168 + jitter},${168 + jitter})`);
      g.addColorStop(0.50, `rgb(${238 + Math.min(14, jitter)},${238 + Math.min(14, jitter)},${238 + Math.min(14, jitter)})`);
      g.addColorStop(0.74, `rgb(${168 + jitter},${168 + jitter},${168 + jitter})`);
      g.addColorStop(1.0, 'rgb(34,34,34)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh);
      ctx.fillStyle = 'rgb(28,28,28)';
      ctx.fillRect(x, y + rh - 3, cw, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x, y, cw, 2);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2.5);
  tex.anisotropy = 8;
  return tex;
}

function makeBrickTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#c8baa2';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 16, cols = 6;
  const bh = 256 / rows, bw = 256 / cols;
  let s = 61;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const t = (rnd() - 0.5) * 32;
      ctx.fillStyle = `rgb(${Math.round(165 + t)},${Math.round(92 + t * 0.6)},${Math.round(60 + t * 0.4)})`;
      ctx.fillRect(c * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 2);
  tex.anisotropy = 8;
  return tex;
}

function makeBrickBumpTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgb(46,46,46)';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 16, cols = 6;
  const bh = 256 / rows, bw = 256 / cols;
  let s = 61;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const v = Math.round(195 + (rnd() - 0.5) * 38);
      const x = c * bw + off + 1.5, y = r * bh + 1.5, w = bw - 3, h = bh - 3;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, w, h);
      for (let p = 0; p < 6; p++) {
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 1 + rnd() * (w - 3), y + 1 + rnd() * (h - 3), 2, 1.5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 2);
  tex.anisotropy = 8;
  return tex;
}

function makeLampGlowTex() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 248, 224, 0.92)');
  g.addColorStop(0.22, 'rgba(255, 220, 148, 0.58)');
  g.addColorStop(0.55, 'rgba(255, 186, 92, 0.18)');
  g.addColorStop(1.0, 'rgba(255, 160, 64, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHaloCrossGeo() {
  // 3 plans croisés (0°, 60°, 120°) centrés sur le luminaire : halo volumétrique doux sous tous les angles
  const pos = [], norm = [], uv = [];
  const half = 0.5;
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3;
    const c = Math.cos(a) * half, s = Math.sin(a) * half;
    const nx = -Math.sin(a), nz = Math.cos(a);
    pos.push(
      -c, -half, -s,   c, -half, s,   c, half, s,
      -c, -half, -s,   c,  half, s,  -c, half, -s
    );
    for (let v = 0; v < 6; v++) norm.push(nx, 0, nz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function makeStainedGlassTex() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#c9bca0';
  ctx.fillRect(0, 0, 128, 256);
  const g = ctx.createLinearGradient(0, 24, 0, 242);
  g.addColorStop(0.0, '#3b82f6');
  g.addColorStop(0.35, '#6366f1');
  g.addColorStop(0.7, '#f59e0b');
  g.addColorStop(1.0, '#be123c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 68, 44, Math.PI, 0);
  ctx.lineTo(108, 242);
  ctx.lineTo(20, 242);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let y = 70; y < 235; y += 36) {
    ctx.beginPath();
    ctx.moveTo(22, y);
    ctx.lineTo(106, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(64, 24);
  ctx.lineTo(64, 242);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeFlowerbedTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  // Fond paillage terre/écorces à bord organique doux (radial alpha)
  const bg = ctx.createRadialGradient(128, 128, 42, 128, 128, 122);
  bg.addColorStop(0, 'rgba(66, 48, 34, 0.96)');
  bg.addColorStop(0.74, 'rgba(72, 54, 38, 0.88)');
  bg.addColorStop(0.92, 'rgba(62, 58, 36, 0.35)');
  bg.addColorStop(1, 'rgba(62, 58, 36, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  let s = 3917;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  // Feuillage vert dense des pensées / vivaces
  for (let i = 0; i < 420; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 104;
    const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(54, 88, 38, 0.72)' : 'rgba(74, 112, 48, 0.65)';
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rnd() * 5, 2.5 + rnd() * 3, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fines touches florales printanières (jaune doux, crème, lavande, abricot — pas de boules primaires)
  const cols = ['#e6c85c', '#f3efe0', '#8d84c9', '#df9b55', '#e9d47a', '#f7f4e8'];
  for (let i = 0; i < 240; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 96;
    const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
    ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
    ctx.beginPath();
    ctx.arc(x, y, 1.8 + rnd() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeArchedBayTex(tintBg = '#eae2d1', frame = '#f8fafc') {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 192;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = tintBg;
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = frame;
  ctx.beginPath();
  ctx.arc(64, 58, 46, Math.PI, 0);
  ctx.lineTo(110, 184);
  ctx.lineTo(18, 184);
  ctx.closePath();
  ctx.fill();
  const g = ctx.createLinearGradient(0, 20, 0, 178);
  g.addColorStop(0, '#4d7796');
  g.addColorStop(0.6, '#27445d');
  g.addColorStop(1, '#162939');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 58, 38, Math.PI, 0);
  ctx.lineTo(102, 176);
  ctx.lineTo(26, 176);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = frame;
  ctx.fillRect(61, 20, 6, 156);
  ctx.fillRect(26, 94, 76, 5);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}


function makeClockFaceTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#dfd5c2';
  ctx.fillRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fillStyle = '#fcfaf2';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#927038';
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = i % 3 === 0 ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82);
    ctx.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
    ctx.stroke();
  }
  ctx.strokeStyle = '#0f172a';
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 - 44, 128 - 30);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + 56, 128 - 48);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


function makeSignTex(title, sub = '', bg = '#1e3a5f', fg = '#f8fafc', border = '#e2e8f0') {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fg;
  ctx.font = sub ? 'bold 38px sans-serif' : 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, sub ? 48 : 64);
  if (sub) {
    ctx.fillStyle = '#bae6fd';
    ctx.font = '600 24px sans-serif';
    ctx.fillText(sub, 256, 92);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}


function makeD652SignTex() {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 244);

  // Cartouche rouge D652
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(26, 24, 116, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('D 652', 84, 49);

  // Flèches directionnelles
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'left';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('BORDEAUX  ↗', 164, 52);
  ctx.fillText('ARCACHON  ↗', 40, 116);
  ctx.fillStyle = '#0369a1';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('←  BISCARROSSE · PLAGES', 36, 174);
  ctx.fillStyle = '#334155';
  ctx.font = '600 24px sans-serif';
  ctx.fillText('MAIRIE · MUSÉE DU LAC', 40, 222);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}


function makeParkLawnTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  // Vert prairie naturel proche de l'orthophoto IGN (moins saturé)
  ctx.fillStyle = '#4e6b35';
  ctx.fillRect(0, 0, 256, 256);
  let s = 4813;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 2800; i++) {
    const t = rnd();
    ctx.fillStyle = t < 0.45 ? 'rgba(54,78,34,0.32)' : t < 0.85 ? 'rgba(92,118,56,0.28)' : 'rgba(116,136,68,0.22)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 4, 2 + rnd() * 4);
  }
  // Pâquerettes printanières discrètes (relevées sur Street View mars 2025)
  for (let i = 0; i < 55; i++) {
    const x = rnd() * 256, y = rnd() * 256;
    ctx.fillStyle = 'rgba(246, 248, 236, 0.65)';
    ctx.beginPath();
    ctx.arc(x, y, 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = 8;
  return tex;
}

function makeCurtainWallTex() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 192;
  const ctx = cv.getContext('2d');
  // Vitrage réfléchissant bleu-gris profond (Mairie de Sanguinet, Street View mars 2025)
  const g = ctx.createLinearGradient(0, 0, 0, 192);
  g.addColorStop(0, '#5a82a4');
  g.addColorStop(0.42, '#284763');
  g.addColorStop(0.75, '#182f45');
  g.addColorStop(1, '#102130');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 192);
  // Reflet nuageux diagonal discret
  ctx.fillStyle = 'rgba(215, 232, 246, 0.14)';
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.lineTo(256, 0);
  ctx.lineTo(256, 58);
  ctx.lineTo(0, 96);
  ctx.closePath();
  ctx.fill();
  // Meneaux aluminium bleu-ardoise (grille 4x3)
  ctx.fillStyle = '#29547d';
  const cols = 4, rows = 3;
  for (let c = 0; c <= cols; c++) {
    const x = Math.round((c / cols) * 250);
    ctx.fillRect(x, 0, 6, 192);
  }
  for (let r = 0; r <= rows; r++) {
    const y = Math.round((r / rows) * 186);
    ctx.fillRect(0, y, 256, 6);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}


function buildDrapedLawnGeo(ringIn, gyAt, yEdge = 0.07, domeMax = 0.24) {
  // Maillage annulaire à 4 anneaux concentriques qui épouse exactement le relief LiDAR (aucun clipping)
  // Vérifie le sens d'enroulement en XZ pour garantir une normale strictement +Y (vers le ciel)
  let signed2 = 0;
  for (let i = 0; i < ringIn.length; i++) {
    const [x0, z0] = ringIn[i], [x1, z1] = ringIn[(i + 1) % ringIn.length];
    signed2 += z0 * x1 - x0 * z1;
  }
  const ring = signed2 >= 0 ? ringIn : ringIn.toReversed();
  const n = ring.length;
  let cx = 0, cz = 0;
  for (const [x, z] of ring) { cx += x; cz += z; }
  cx /= n; cz /= n;

  const rings = 4;
  const pos = [];
  const uvs = [];
  const idx = [];

  // Sommet central (indice 0)
  pos.push(cx, gyAt(cx, cz) + yEdge + domeMax, cz);
  uvs.push(0.5, 0.5);

  for (let r = 1; r <= rings; r++) {
    const t = r / rings;
    // Profil bombé doux : plein au centre, retombe proprement sur la bordure béton
    const dome = domeMax * Math.cos(t * Math.PI * 0.5);
    for (let i = 0; i < n; i++) {
      const [rx, rz] = ring[i];
      const x = cx + (rx - cx) * t;
      const z = cz + (rz - cz) * t;
      const y = gyAt(x, z) + yEdge + dome;
      pos.push(x, y, z);
      uvs.push((x - cx) * 0.04 + 0.5, (z - cz) * 0.04 + 0.5);
    }
  }

  // Triangles autour du centre (anneau 1, normale +Y vers le ciel)
  for (let i = 0; i < n; i++) {
    const a = 1 + i;
    const b = 1 + ((i + 1) % n);
    idx.push(0, a, b);
  }
  // Quads entre anneaux successifs (normale +Y vers le ciel)
  for (let r = 1; r < rings; r++) {
    const base0 = 1 + (r - 1) * n;
    const base1 = 1 + r * n;
    for (let i = 0; i < n; i++) {
      const iNext = (i + 1) % n;
      const a0 = base0 + i, b0 = base0 + iNext;
      const a1 = base1 + i, b1 = base1 + iNext;
      idx.push(a0, a1, b1, a0, b1, b0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeGrassTuftTex() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  let s = 9127;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  // Brins d'herbe effilés et courbés (tons vert prairie / olive naturel)
  for (let i = 0; i < 42; i++) {
    const bx = 12 + rnd() * 104;
    const h = 42 + rnd() * 72;
    const lean = (rnd() - 0.5) * 34;
    const w = 2.4 + rnd() * 2.8;
    const g = ctx.createLinearGradient(bx, 128, bx + lean, 128 - h);
    const shade = rnd();
    g.addColorStop(0, shade < 0.5 ? '#2d471d' : '#385424');
    g.addColorStop(0.55, shade < 0.5 ? '#4e7232' : '#5e833b');
    g.addColorStop(1, shade < 0.7 ? '#769a4a' : '#8cab56');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.5, 128);
    ctx.quadraticCurveTo(bx + lean * 0.45, 128 - h * 0.55, bx + lean, 128 - h);
    ctx.quadraticCurveTo(bx + lean * 0.45 + w * 0.45, 128 - h * 0.55, bx + w * 0.5, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Quelques pâquerettes blanches discrètes à mi-hauteur
  for (let i = 0; i < 5; i++) {
    const fx = 22 + rnd() * 84, fy = 52 + rnd() * 44;
    ctx.fillStyle = '#f8faf4';
    ctx.beginPath();
    ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


function makeRoundaboutArrowTex() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(96, 64);
  ctx.lineTo(66, 36);
  ctx.lineTo(66, 52);
  ctx.lineTo(32, 52);
  ctx.lineTo(32, 76);
  ctx.lineTo(66, 76);
  ctx.lineTo(66, 92);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


function buildHippedRoofOverRect(lenX, lenZ, eaveY, ridgeY, overhang = 0.35) {
  const hx = lenX * 0.5 + overhang;
  const hz = lenZ * 0.5 + overhang;
  const ridgeHalf = Math.max(0.2, Math.abs(hx - hz) * 0.85);
  const longX = hx >= hz;
  const rA = longX ? [-ridgeHalf, 0] : [0, -ridgeHalf];
  const rB = longX ? [ridgeHalf, 0] : [0, ridgeHalf];
  const rim = longX
    ? [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]
    : [[-hx, -hz], [-hx, hz], [hx, hz], [hx, -hz]];
  const mapIdx = i => (i === 0 || i === 3 ? 0 : 1);

  const pos = [], norm = [], uv = [];
  const pA3 = new THREE.Vector3(), pB3 = new THREE.Vector3(), pC3 = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), nrm = new THREE.Vector3(), perp = new THREE.Vector3();
  const pushTri = (a, b, c, dir) => {
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    nrm.crossVectors(ab, ac);
    let q0 = a, q1 = b, q2 = c;
    if (nrm.y < 0) { q1 = c; q2 = b; nrm.negate(); }
    nrm.normalize();
    perp.set(-dir.z, 0, dir.x);
    for (const p of [q0, q1, q2]) {
      pos.push(p.x, p.y, p.z);
      norm.push(nrm.x, nrm.y, nrm.z);
      uv.push((p.x * dir.x + p.z * dir.z) * 0.35, (p.x * perp.x + p.z * perp.z) * 0.35);
    }
  };
  const rA3 = new THREE.Vector3(rA[0], ridgeY, rA[1]);
  const rB3 = new THREE.Vector3(rB[0], ridgeY, rB[1]);
  const rPts = [rA3, rB3];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pA3.set(rim[i][0], eaveY, rim[i][1]);
    pB3.set(rim[j][0], eaveY, rim[j][1]);
    const dir = new THREE.Vector3().subVectors(pB3, pA3).setY(0).normalize();
    const ri = mapIdx(i), rj = mapIdx(j);
    if (ri === rj) pushTri(pA3, pB3, rPts[ri], dir);
    else {
      pushTri(pA3, pB3, rPts[rj], dir);
      pushTri(pA3, rPts[rj], rPts[ri], dir);
    }
  }
  // Plafond soffite inférieur horizontal fermé (normale -Y : évite tout avant-toit creux vu de la rue)
  const pushSoffitTri = (a, b, c) => {
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    nrm.crossVectors(ab, ac);
    let q0 = a, q1 = b, q2 = c;
    if (nrm.y > 0) { q1 = c; q2 = b; }
    for (const p of [q0, q1, q2]) {
      pos.push(p.x, p.y, p.z);
      norm.push(0, -1, 0);
      uv.push(p.x * 0.2, p.z * 0.2);
    }
  };
  const s0 = new THREE.Vector3(rim[0][0], eaveY, rim[0][1]);
  const s1 = new THREE.Vector3(rim[1][0], eaveY, rim[1][1]);
  const s2 = new THREE.Vector3(rim[2][0], eaveY, rim[2][1]);
  const s3 = new THREE.Vector3(rim[3][0], eaveY, rim[3][1]);
  pushSoffitTri(s0, s1, s2);
  pushSoffitTri(s0, s2, s3);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export function createSanguinetCenter(parentGroup, { buildingsData = [], sampleGroundYAt }) {
  const root = new THREE.Group();
  root.name = 'SanguinetCenter';
  parentGroup.add(root);

  const byKey = new Map();
  for (const b of buildingsData) {
    if (isSanguinetCenterBuilding(b)) byKey.set(`${b[0]},${b[1]}`, b);
  }
  if (!byKey.size) {
    return { root, updateLayout: () => {}, setVisible: v => { root.visible = Boolean(v); }, dispose: () => {} };
  }

  const textures = [];
  const materials = [];
  const geometries = [];
  const regT = t => { textures.push(t); return t; };
  const regM = m => { materials.push(m); return m; };
  const regG = g => { geometries.push(g); return g; };

  const texStoneBump = regT(makeStoneAshlarBumpTex());
  const texPlasterBump = regT(makePlasterBumpTex());
  const texCanalBump = regT(makeCanalTileBumpTex());
  const texBrickBump = regT(makeBrickBumpTex());

  const matStone = regM(new THREE.MeshStandardMaterial({ map: regT(makeStoneAshlarTex()), bumpMap: texStoneBump, bumpScale: 0.055, roughness: 0.88 }));
  const matStoneTrim = regM(new THREE.MeshStandardMaterial({ color: '#e5dac1', bumpMap: texStoneBump, bumpScale: 0.028, roughness: 0.84 }));
  const matPlaster = regM(new THREE.MeshStandardMaterial({ color: '#ebe3d3', bumpMap: texPlasterBump, bumpScale: 0.032, roughness: 0.86 }));
  const matRoofChurch = regM(new THREE.MeshStandardMaterial({ map: regT(makeCanalTileTex(0)), bumpMap: texCanalBump, bumpScale: 0.075, roughness: 0.80 }));
  const matRoofTown = regM(new THREE.MeshStandardMaterial({ map: regT(makeCanalTileTex(1)), bumpMap: texCanalBump, bumpScale: 0.075, roughness: 0.78 }));
  const matBrick = regM(new THREE.MeshStandardMaterial({ map: regT(makeBrickTex()), bumpMap: texBrickBump, bumpScale: 0.052, roughness: 0.88 }));
  const matStained = regM(new THREE.MeshStandardMaterial({ map: regT(makeStainedGlassTex()), roughness: 0.32 }));
  const matOakDoor = regM(new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.84 }));
  const matLouvre = regM(new THREE.MeshStandardMaterial({ color: '#3b2d22', roughness: 0.90 }));
  const matGlass = regM(new THREE.MeshStandardMaterial({ color: '#1d3448', roughness: 0.16, metalness: 0.35 }));
  const matShutterBlue = regM(new THREE.MeshStandardMaterial({ color: '#456178', roughness: 0.72 }));
  const matShutterRed = regM(new THREE.MeshStandardMaterial({ color: '#7d2822', roughness: 0.72 }));
  const matPaving = regM(new THREE.MeshStandardMaterial({ color: '#c4bfb3', roughness: 0.92 }));
  const matConcrete = regM(new THREE.MeshStandardMaterial({ color: '#b5b8bc', roughness: 0.88 }));
  const matSteel = regM(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.65 }));
  const matDarkIron = regM(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.65 }));
  const matGold = regM(new THREE.MeshStandardMaterial({ color: '#d4a137', roughness: 0.32, metalness: 0.72 }));
  const matHedge = regM(new THREE.MeshStandardMaterial({ color: '#335c2a', roughness: 0.92 }));
  const matWood = regM(new THREE.MeshStandardMaterial({ color: '#7a583b', roughness: 0.85 }));
  const matArchedBay = regM(new THREE.MeshStandardMaterial({ map: regT(makeArchedBayTex()), roughness: 0.32 }));
  const matClock = regM(new THREE.MeshStandardMaterial({ map: regT(makeClockFaceTex()), roughness: 0.50 }));
  const matSignMairie = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex('MAIRIE DE SANGUINET', 'HÔTEL DE VILLE')), roughness: 0.55 }));
  const matSignMusee = regM(new THREE.MeshStandardMaterial({ map: regT(makeSignTex('MUSÉE DU LAC', 'ARCHÉOLOGIE SUBAQUATIQUE', '#0f304d')), roughness: 0.55 }));
  const matSignD652 = regM(new THREE.MeshStandardMaterial({ map: regT(makeD652SignTex()), roughness: 0.48 }));
  const matFlagFR1 = regM(new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.7, side: THREE.DoubleSide }));
  const matFlagFR2 = regM(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7, side: THREE.DoubleSide }));
  const matFlagFR3 = regM(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7, side: THREE.DoubleSide }));

  const addBox = (parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(regG(new THREE.BoxGeometry(w, h, d)), mat);
    m.rotation.order = 'YXZ';
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const anchoredGroups = [];

  // Helper : mur + bandeau à partir d'un polygone [A, B]
  const addPolyWall = (parent, ax, az, bx, bz, mat, skirtY, eaveH, thickness = 0.28) => {
    const dx = bx - ax, dz = bz - az;
    const L = Math.hypot(dx, dz);
    if (L < 0.05) return null;
    const nx = -dz / L, nz = dx / L;
    const tx = dx / L, tz = dz / L;
    const ry = Math.atan2(nx, nz);
    const totalH = eaveH - skirtY;
    const mx = (ax + bx) * 0.5 - nx * (thickness * 0.5);
    const mz = (az + bz) * 0.5 - nz * (thickness * 0.5);
    addBox(parent, L + 0.06, totalH, thickness, mat, mx, skirtY + totalH * 0.5, mz, 0, ry, 0);
    return { ax, az, bx, bz, L, nx, nz, tx, tz, ry };
  };

  const placeOnWall = (parent, w, h, d, mat, wall, u, y, out = 0.03) => {
    const px = wall.ax + wall.tx * u + wall.nx * out;
    const pz = wall.az + wall.tz * u + wall.nz * out;
    return addBox(parent, w, h, d, mat, px, y, pz, 0, wall.ry, 0);
  };

  const addCornerQuoins = (parent, wall, u, hMax) => {
    const step = 0.42;
    for (let k = 0; k * step < hMax; k++) {
      placeOnWall(parent, k % 2 === 0 ? 0.40 : 0.28, step - 0.04, 0.08, matStoneTrim, wall, u, k * step + step * 0.5, 0.03);
    }
  };

  // =========================================================================
  // 1. ÉGLISE SAINT-SAUVEUR ([51295, -4867]) — Néoroman landais en pierre + alios + flèche en pierre
  // =========================================================================
  if (byKey.has('51295,-4867')) {
    const g = new THREE.Group();
    g.name = 'eglise-saint-sauveur';
    const ex = 5129.5, ez = -486.7;
    g.position.set(ex, 0, ez);
    g.rotation.y = 0.467; // -X vers le parvis WSW, +X vers le chevet ENE
    root.add(g);

    const SK = -1.2;
    // Parvis dallé devant le clocher-porche (-X)
    addBox(g, 8.6, 0.22, 16.5, matPaving, -19.2, -0.02, 0);
    for (let s = 0; s < 3; s++) {
      addBox(g, 1.4 - s * 0.35, 0.16, 4.4 - s * 0.3, matStoneTrim, -16.2 + s * 0.3, 0.08 + s * 0.14, 0);
    }
    for (const bz of [-6.8, -3.4, 3.4, 6.8]) {
      const b = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.16, 0.18, 0.72, 8)), matStoneTrim);
      b.position.set(-22.8, 0.38, bz);
      g.add(b);
    }
    for (const bz of [-5.2, 5.2]) {
      addBox(g, 1.8, 0.48, 0.52, matWood, -19.8, 0.32, bz);
    }

    // Clocher-porche carré (-16.0 .. -10.6 m en X, 5.4 x 5.4 m, montant à 17.5 m)
    addBox(g, 5.4, 17.5 - SK, 5.4, matStone, -13.3, SK + (17.5 - SK) * 0.5, 0);
    for (const yBand of [5.8, 11.4, 17.2]) {
      addBox(g, 5.75, 0.34, 5.75, matStoneTrim, -13.3, yBand, 0);
    }
    // Contreforts d'angle du clocher
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(g, 0.72, 11.4 - SK, 0.72, matStone, -13.3 + sx * 2.68, SK + (11.4 - SK) * 0.5, sz * 2.68);
        addBox(g, 0.42, 1.15, 0.42, matStoneTrim, -13.3 + sx * 2.35, 18.0, sz * 2.35); // 4 clochetons d'angle
      }
    }
    // Portail néo-roman en façade ouest (-X = -16.0) + oculus + abat-son sur les 4 faces
    addBox(g, 0.36, 4.4, 3.3, matStoneTrim, -16.08, 2.3, 0);
    addBox(g, 0.22, 3.3, 2.1, matOakDoor, -16.16, 1.85, 0);
    const oculus = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.95, 0.95, 0.24, 14)), matStained);
    oculus.rotation.z = Math.PI / 2;
    oculus.position.set(-16.05, 8.4, 0);
    g.add(oculus);

    // Ouvertures jumelées du beffroi (4 faces)
    for (const zf of [-2.72, 2.72]) {
      for (const ox of [-14.25, -12.35]) addBox(g, 1.15, 3.4, 0.16, matLouvre, ox, 14.2, zf);
    }
    for (const xf of [-16.02, -10.58]) {
      for (const oz of [-0.95, 0.95]) addBox(g, 0.16, 3.4, 1.15, matLouvre, xf, 14.2, oz);
    }

    // Flèche octogonale en PIERRE (17.5 -> 29.3 m) + croix de fer & coq doré
    const spire = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.20, 2.42, 11.8, 8)), matStoneTrim);
    spire.position.set(-13.3, 17.4 + 5.9, 0);
    spire.rotation.y = Math.PI / 8;
    spire.castShadow = true;
    g.add(spire);
    addBox(g, 0.10, 1.75, 0.10, matDarkIron, -13.3, 29.9, 0);
    addBox(g, 0.10, 0.10, 0.92, matDarkIron, -13.3, 30.2, 0);
    addBox(g, 0.38, 0.28, 0.06, matGold, -13.3, 30.85, 0);

    // Nef centrale (-10.8 .. +10.2 m, largeur 8.4 m, mur 10.4 m) & toiture 2 pans
    addBox(g, 21.0, 10.4 - SK, 8.4, matStone, -0.3, SK + (10.4 - SK) * 0.5, 0);
    const naveSlopeLen = 4.65;
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(regG(new THREE.BoxGeometry(21.6, 0.24, naveSlopeLen)), matRoofChurch);
      slope.position.set(-0.3, 11.95, side * 2.25);
      slope.rotation.x = side * 0.64;
      slope.castShadow = true;
      slope.receiveShadow = true;
      g.add(slope);
    }
    addBox(g, 21.6, 0.28, 0.42, matStoneTrim, -0.3, 13.45, 0);

    // Bas-côtés nord & sud (-10.8 .. +10.2 m, largeur 4.4 m chaque côté, mur 6.2 m) + contreforts + vitraux
    for (const side of [-1, 1]) {
      addBox(g, 21.0, 6.2 - SK, 4.3, matStone, -0.3, SK + (6.2 - SK) * 0.5, side * 6.35);
      const lean = new THREE.Mesh(regG(new THREE.BoxGeometry(21.4, 0.20, 4.85)), matRoofChurch);
      lean.position.set(-0.3, 6.85, side * 6.35);
      lean.rotation.x = side * 0.34;
      lean.castShadow = true;
      g.add(lean);

      for (let bIdx = 0; bIdx < 5; bIdx++) {
        const bx = -9.6 + bIdx * 4.65;
        addBox(g, 0.72, 6.0 - SK, 0.78, matStone, bx, SK + (6.0 - SK) * 0.5, side * 8.65);
        addBox(g, 0.76, 0.35, 0.85, matStoneTrim, bx, 6.1, side * 8.65);
        if (bIdx < 4) {
          addBox(g, 1.15, 2.55, 0.14, matStained, bx + 2.32, 3.65, side * 8.52);
          addBox(g, 0.95, 1.65, 0.14, matStained, bx + 2.32, 8.85, side * 4.22);
        }
      }
    }
    // Croisillons / travée élargie est (x = +5.2 .. +9.2)
    addBox(g, 4.2, 8.6 - SK, 18.2, matStone, 7.2, SK + (8.6 - SK) * 0.5, 0);
    for (const side of [-1, 1]) {
      const trSlope = new THREE.Mesh(regG(new THREE.BoxGeometry(2.8, 0.22, 18.6)), matRoofChurch);
      trSlope.position.set(7.2 + side * 1.15, 9.45, 0);
      trSlope.rotation.z = -side * 0.56;
      g.add(trSlope);
    }

    // Chevet / abside à pans (+10.2 .. +16.4 m) + sacristie annexe
    const apse = new THREE.Mesh(regG(new THREE.CylinderGeometry(4.1, 4.25, 9.6 - SK, 6)), matStone);
    apse.position.set(12.6, SK + (9.6 - SK) * 0.5, 0);
    apse.castShadow = true;
    const apseRoof = new THREE.Mesh(regG(new THREE.ConeGeometry(4.6, 3.6, 6)), matRoofChurch);
    apseRoof.position.set(12.6, 11.4, 0);
    g.add(apse, apseRoof);
    for (const aAng of [-0.75, 0, 0.75]) {
      const rx = 12.6 + Math.cos(aAng) * 4.2;
      const rz = Math.sin(aAng) * 4.2;
      addBox(g, 0.18, 2.8, 1.05, matStained, rx, 4.8, rz, 0, -aAng, 0);
    }
    addBox(g, 4.2, 4.0 - SK, 4.8, matStone, 11.5, SK + (4.0 - SK) * 0.5, 6.2);
    addBox(g, 4.6, 0.55, 5.2, matRoofChurch, 11.5, 4.25, 6.2);

    // Bordure muret/haie sud du parvis de l'église (local)
    addBox(g, 0.28, 1.25, 11.5, matPlaster, -16.5, 0.22, -13.5, 0, -0.35, 0);
    addBox(g, 0.34, 0.10, 11.6, matStoneTrim, -16.5, 0.88, -13.5, 0, -0.35, 0);
    addBox(g, 0.72, 1.25, 11.2, matHedge, -16.5, 0.62, -13.5, 0, -0.35, 0);

    anchoredGroups.push({ g, pts: [[ex, ez], [ex - 15, ez + 7], [ex + 15, ez - 7], [ex, ez + 9], [ex, ez - 9]] });
  }

  // =========================================================================
  // 2. MAIRIE DE SANGUINET & MUSÉE DU LAC ([49054, -3282])
  // =========================================================================
  if (byKey.has('49054,-3282')) {
    const b = byKey.get('49054,-3282');
    const mx = b[0] * 0.1, mz = b[1] * 0.1;
    const pts = [];
    for (let i = 0; i < b[3].length; i += 2) pts.push([b[3][i] * 0.1, b[3][i + 1] * 0.1]);

    const g = new THREE.Group();
    g.name = 'mairie-musee-sanguinet';
    g.position.set(mx, 0, mz);
    root.add(g);

    const SK = -1.2, H_WALL = 7.4;
    // Extrusion exacte de l'emprise 40 sommets de l'Hôtel de Ville + Musée du Lac
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
    shape.closePath();

    const bodyGeo = regG(new THREE.ExtrudeGeometry(shape, { depth: H_WALL - SK, bevelEnabled: false }));
    bodyGeo.rotateX(-Math.PI / 2);
    bodyGeo.translate(0, SK, 0);
    const bodyMesh = new THREE.Mesh(bodyGeo, matPlaster);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    g.add(bodyMesh);

    // Corniche pierre sombre + acrotère tuile (évite tout toit plat pâle sur les décrochés)
    const capGeo = regG(new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false }));
    capGeo.rotateX(-Math.PI / 2);
    capGeo.translate(0, H_WALL, 0);
    g.add(new THREE.Mesh(capGeo, matRoofTown));

    // Toitures en croupe sur l'aile principale Mairie & aile Ouest Musée + rotonde NE
    const mainRoof = regG(buildHippedRoofOverRect(34.0, 15.0, H_WALL + 0.14, 10.2, 0.55));
    const mainRoofMesh = new THREE.Mesh(mainRoof, matRoofTown);
    mainRoofMesh.position.set(-4.0, 0, 5.0);
    mainRoofMesh.rotation.y = 0.78;
    mainRoofMesh.castShadow = true;
    g.add(mainRoofMesh);

    const museeRoof = regG(buildHippedRoofOverRect(19.0, 13.0, H_WALL + 0.14, 9.7, 0.5));
    const museeRoofMesh = new THREE.Mesh(museeRoof, matRoofTown);
    museeRoofMesh.position.set(-22.5, 0, 5.5);
    museeRoofMesh.rotation.y = -0.68;
    museeRoofMesh.castShadow = true;
    g.add(museeRoofMesh);

    const rotundaRoof = new THREE.Mesh(regG(new THREE.ConeGeometry(5.6, 2.8, 16)), matRoofTown);
    rotundaRoof.position.set(9.0, H_WALL + 1.55, -7.8);
    rotundaRoof.castShadow = true;
    g.add(rotundaRoof);

    // Muret / haie côté nord Mairie (ancré dans le groupe Mairie)
    addBox(g, 0.28, 1.25, 11.5, matPlaster, -12.0, 0.22, -9.5, 0, 0.72, 0);
    addBox(g, 0.34, 0.10, 11.6, matStoneTrim, -12.0, 0.88, -9.5, 0, 0.72, 0);
    addBox(g, 0.72, 1.25, 11.2, matHedge, -12.0, 0.62, -9.5, 0, 0.72, 0);

    // Façade d'honneur Place de la Mairie : mur e22 = (8.5, -6.4) -> (-4.4, +8.8) en local
    // Normale vers SE (Place de la Mairie / Café du Lac)
    const fax = 8.5, faz = -6.4, fbx = -4.4, fbz = 8.8;
    const fdx = fbx - fax, fdz = fbz - faz;
    const fL = Math.hypot(fdx, fdz);
    const ftx = fdx / fL, ftz = fdz / fL;
    const fnx = ftz, fnz = -ftx; // vers SE (+X, +Z)
    const fry = Math.atan2(fnx, fnz);
    const fMidX = (fax + fbx) * 0.5, fMidZ = (faz + fbz) * 0.5;

    // Fronton central horloge + enseigne MAIRIE DE SANGUINET (dégagé en avant de la toiture)
    addBox(g, 5.2, 3.6, 1.35, matPlaster, fMidX + fnx * 0.72, H_WALL + 1.25, fMidZ + fnz * 0.72, 0, fry, 0);
    addBox(g, 5.6, 0.35, 1.55, matStoneTrim, fMidX + fnx * 0.75, H_WALL + 3.10, fMidZ + fnz * 0.75, 0, fry, 0);
    addBox(g, 1.55, 1.55, 0.14, matClock, fMidX + fnx * 1.45, H_WALL + 1.65, fMidZ + fnz * 1.45, 0, fry, 0);
    addBox(g, 4.4, 0.95, 0.12, matSignMairie, fMidX + fnx * 1.45, H_WALL - 0.45, fMidZ + fnz * 1.45, 0, fry, 0);

    // Baies cintrées RDC & fenêtres à volets gris-bleu R+1 sur la façade Place de la Mairie
    for (let k = -2; k <= 2; k++) {
      const px = fMidX + ftx * (k * 3.4) + fnx * 0.14;
      const pz = fMidZ + ftz * (k * 3.4) + fnz * 0.14;
      addBox(g, 1.65, 2.55, 0.14, matArchedBay, px, 1.45, pz, 0, fry, 0);
      addBox(g, 1.32, 1.85, 0.12, matGlass, px, 4.95, pz, 0, fry, 0);
      for (const sv of [-0.95, 0.95]) {
        addBox(g, 0.42, 1.82, 0.10, matShutterBlue, px + ftx * sv, 4.95, pz + ftz * sv, 0, fry, 0);
      }
    }

    // Parvis dallé + 3 mâts de drapeaux (France) devant la Mairie
    addBox(g, fL + 2.0, 0.20, 4.8, matPaving, fMidX + fnx * 2.5, 0.04, fMidZ + fnz * 2.5, 0, fry, 0);
    for (const off of [-2.4, 0, 2.4]) {
      const px = fMidX + ftx * off + fnx * 4.4;
      const pz = fMidZ + ftz * off + fnz * 4.4;
      const pole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.05, 0.07, 6.4, 7)), matSteel);
      pole.position.set(px, 3.2, pz);
      g.add(pole);
      addBox(g, 0.36, 0.56, 0.04, matFlagFR1, px + ftx * 0.25, 6.0, pz + ftz * 0.25, 0, fry, 0);
      addBox(g, 0.36, 0.56, 0.04, matFlagFR2, px + ftx * 0.61, 6.0, pz + ftz * 0.61, 0, fry, 0);
      addBox(g, 0.36, 0.56, 0.04, matFlagFR3, px + ftx * 0.97, 6.0, pz + ftz * 0.97, 0, fry, 0);
    }

    // Façades de l'aile Musée du Lac côté SE/S (segments exacts e23, e24, e28 en coordonnées locales de 3745)
    for (const [pA, pB, withSign] of [
      [[-4.4, 8.8], [5.3, 17.1], false],    // e23 (cour ENE)
      [[5.3, 17.1], [-0.1, 23.5], true],    // e24 (pignon SE face parking & Café du Lac)
      [[-5.0, 27.9], [-16.2, 28.9], false], // e28 (façade Sud face parking)
    ]) {
      const dx = pB[0] - pA[0], dz = pB[1] - pA[1];
      const L = Math.hypot(dx, dz);
      const tx = dx / L, tz = dz / L;
      const nx = tz, nz = -tx; // aire positive de 3745 => normale sortante = (+tz, -tx)
      const ry = Math.atan2(nx, nz);
      const mxW = (pA[0] + pB[0]) * 0.5, mzW = (pA[1] + pB[1]) * 0.5;
      for (const f of [0.30, 0.70]) {
        const bx = pA[0] + tx * (L * f) + nx * 0.14;
        const bz = pA[1] + tz * (L * f) + nz * 0.14;
        addBox(g, 1.35, 2.25, 0.12, matArchedBay, bx, 1.45, bz, 0, ry, 0);
        addBox(g, 1.15, 1.65, 0.10, matGlass, bx, 4.95, bz, 0, ry, 0);
      }
      if (withSign) {
        addBox(g, 4.4, 0.96, 0.12, matSignMusee, mxW + nx * 0.22, 3.65, mzW + nz * 0.22, 0, ry, 0);
      }
    }

    // Façade Sud/SO face au rond-point (e28) : grande baie cintrée encadrée de 2 œils-de-bœuf circulaires
    const swAx = -16.2, swAz = 28.9, swBx = -5.0, swBz = 27.9;
    const swDx = swBx - swAx, swDz = swBz - swAz, swL = Math.hypot(swDx, swDz);
    const swTx = swDx / swL, swTz = swDz / swL, swNx = -swTz, swNz = swTx;
    const swRy = Math.atan2(swNx, swNz);
    const swMx = (swAx + swBx) * 0.5, swMz = (swAz + swBz) * 0.5;
    addBox(g, 2.75, 2.85, 0.16, matArchedBay, swMx + swNx * 0.16, 1.55, swMz + swNz * 0.16, 0, swRy, 0);
    for (const oOff of [-3.1, 3.1]) {
      const ox = swMx + swTx * oOff + swNx * 0.18;
      const oz = swMz + swTz * oOff + swNz * 0.18;
      const ring = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.68, 0.68, 0.14, 16)), matStoneTrim);
      ring.rotation.set(Math.PI / 2, 0, -swRy);
      ring.position.set(ox, 2.05, oz);
      const pane = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.54, 0.54, 0.17, 16)), matGlass);
      pane.rotation.set(Math.PI / 2, 0, -swRy);
      pane.position.set(ox, 2.05, oz);
      g.add(ring, pane);
    }

    // =========================================================================
    // FAÇADE D'ENTRÉE PRINCIPALE SO DE LA MAIRIE (e30 + e31 + e32 + e29 · Street View 44.4835°N, 1.0766°O)
    // =========================================================================
    {
      const matCurtain = regM(new THREE.MeshStandardMaterial({ map: regT(makeCurtainWallTex()), roughness: 0.22, metalness: 0.35 }));
      const matCanopyGlass = regM(new THREE.MeshStandardMaterial({ color: '#7db5d8', roughness: 0.16, metalness: 0.25, transparent: true, opacity: 0.72 }));
      const matBlueFrame = regM(new THREE.MeshStandardMaterial({ color: '#2b5a87', roughness: 0.45, metalness: 0.30 }));
      const matSignLintel = regM(new THREE.MeshStandardMaterial({
        map: regT(makeSignTex('LIBERTÉ · ÉGALITÉ · FRATERNITÉ', '', '#244b73', '#f8fafc', '#93c5fd')),
        roughness: 0.45,
      }));
      const matSignMairieWall = regM(new THREE.MeshStandardMaterial({
        map: regT(makeSignTex('MAIRIE', '', '#dfd7c6', '#1e293b', '#dfd7c6')),
        roughness: 0.78,
      }));
      const matWhiteBench = regM(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.52, metalness: 0.18 }));
      const matFlagEU = regM(new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.75 }));
      const matFlagGold = regM(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.75 }));
      const matPhotinia = regM(new THREE.MeshStandardMaterial({ color: '#5c2824', roughness: 0.90 }));

      // e30 = [-16.7, 23.7] -> [-27.3, 14.5], L = 14.0 m, normale sortante vers SO (-0.66, +0.76)
      const eAx = -16.7, eAz = 23.7, eBx = -27.3, eBz = 14.5;
      const eDx = eBx - eAx, eDz = eBz - eAz, eL = Math.hypot(eDx, eDz);
      const eTx = eDx / eL, eTz = eDz / eL; // tangente de droite (SE) vers gauche (NO)
      const eNx = eTz, eNz = -eTx;          // normale sortante vers SO (-0.66, +0.76)
      const eRy = Math.atan2(eNx, eNz);
      const eMx = (eAx + eBx) * 0.5, eMz = (eAz + eBz) * 0.5;

      // 3 grandes baies cintrées d'entrée (porte centrale vitrée bleu + 2 arches latérales)
      for (const uOff of [-2.45, 0, 2.45]) {
        const bx = eMx + eTx * uOff + eNx * 0.16;
        const bz = eMz + eTz * uOff + eNz * 0.16;
        addBox(g, 2.10, 3.15, 0.16, matArchedBay, bx, 1.65, bz, 0, eRy, 0);
      }
      // 2 ailes vitrées à meneaux bleu-ardoise encadrant l'entrée (gauche & droite)
      for (const uOff of [-5.4, 5.4]) {
        const bx = eMx + eTx * uOff + eNx * 0.18;
        const bz = eMz + eTz * uOff + eNz * 0.18;
        addBox(g, 3.35, 3.85, 0.18, matCurtain, bx, 2.05, bz, 0, eRy, 0);
        // Pilier crème d'encadrement
        addBox(g, 0.36, 4.10, 0.34, matPlaster, eMx + eTx * (uOff + Math.sign(uOff) * 1.65) + eNx * 0.22, 2.08, eMz + eTz * (uOff + Math.sign(uOff) * 1.65) + eNz * 0.22, 0, eRy, 0);
      }

      // Bandeau bleu "LIBERTÉ ÉGALITÉ FRATERNITÉ" + verrière triangulaire d'entrée
      addBox(g, 3.85, 0.56, 0.16, matSignLintel, eMx + eNx * 0.55, 3.82, eMz + eNz * 0.55, 0, eRy, 0);
      // Auvent verrière triangulaire (2 pans inclinés bleutés + cadre métallique)
      for (const side of [-1, 1]) {
        const px = eMx + eTx * (side * 1.15) + eNx * 1.15;
        const pz = eMz + eTz * (side * 1.15) + eNz * 1.15;
        const pane = new THREE.Mesh(regG(new THREE.BoxGeometry(2.45, 0.08, 2.35)), matCanopyGlass);
        pane.position.set(px, 4.45, pz);
        pane.rotation.order = 'YXZ';
        pane.rotation.set(0, eRy, side * 0.34);
        g.add(pane);
      }
      // Avant-toit débordant sur toute la façade SO (sous-face claire)
      addBox(g, eL + 1.2, 0.22, 1.35, matStoneTrim, eMx + eNx * 0.58, 4.25, eMz + eNz * 0.58, 0, eRy, 0);

      // Retours obliques e31 (gauche : œil-de-bœuf) & e29 (droite : œil-de-bœuf) + aile gauche e32 (baie cintrée)
      for (const [pA, pB, mode] of [
        [[-27.3, 14.5], [-32.7, 15.0], 'oeil'],
        [[-16.2, 28.9], [-16.7, 23.7], 'oeil'],
        [[-32.7, 15.0], [-33.7, 3.8], 'arch'],
      ]) {
        const dx = pB[0] - pA[0], dz = pB[1] - pA[1], L = Math.hypot(dx, dz);
        const nx = dz / L, nz = -dx / L;
        const ry = Math.atan2(nx, nz);
        const wx = (pA[0] + pB[0]) * 0.5 + nx * 0.18;
        const wz = (pA[1] + pB[1]) * 0.5 + nz * 0.18;
        if (mode === 'oeil') {
          const ring = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.76, 0.76, 0.14, 16)), matStoneTrim);
          ring.rotation.set(Math.PI / 2, 0, -ry);
          ring.position.set(wx, 2.35, wz);
          const pane = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.60, 0.60, 0.17, 16)), matGlass);
          pane.rotation.set(Math.PI / 2, 0, -ry);
          pane.position.set(wx, 2.35, wz);
          g.add(ring, pane);
        } else {
          addBox(g, 2.35, 3.05, 0.16, matArchedBay, wx, 1.65, wz, 0, ry, 0);
        }
      }

      // Parvis dallé principal SO devant l'entrée + murets bas crème + "MAIRIE" + 2 bancs blancs + 3 mâts drapeaux
      addBox(g, 11.4, 0.22, 8.6, matPaving, eMx + eNx * 4.5, 0.08, eMz + eNz * 4.5, 0, eRy, 0);
      // Murets bas en escalier encadrant le parvis (droite avec inscription "MAIRIE", gauche symétrique)
      for (const side of [-1, 1]) {
        const wx = eMx + eTx * (side * 3.85) + eNx * 3.2;
        const wz = eMz + eTz * (side * 3.85) + eNz * 3.2;
        addBox(g, 2.8, 0.72, 0.36, matStoneTrim, wx, 0.42, wz, 0, eRy, 0);
        if (side === -1) {
          addBox(g, 2.15, 0.56, 0.06, matSignMairieWall, wx + eNx * 0.21, 0.44, wz + eNz * 0.21, 0, eRy, 0);
        }
        // Banc blanc décoratif de chaque côté du parvis
        const bnx = eMx + eTx * (side * 4.2) + eNx * 6.5;
        const bnz = eMz + eTz * (side * 4.2) + eNz * 6.5;
        addBox(g, 2.25, 0.10, 0.52, matWhiteBench, bnx, 0.54, bnz, 0, eRy, 0);
        addBox(g, 2.25, 0.44, 0.08, matWhiteBench, bnx - eNx * 0.22, 0.84, bnz - eNz * 0.22, 0, eRy, 0);
      }
      // 3 mâts de drapeaux (UE à gauche, Sanguinet/Aquitaine + France à droite · Street View mars 2025)
      for (const [uOff, kind] of [[2.8, 'eu'], [-2.4, 'aq'], [-3.4, 'fr']]) {
        const fx = eMx + eTx * uOff + eNx * 2.4;
        const fz = eMz + eTz * uOff + eNz * 2.4;
        const pole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.045, 0.065, 7.6, 7)), matSteel);
        pole.position.set(fx, 3.8, fz);
        g.add(pole);
        if (kind === 'fr') {
          addBox(g, 0.34, 0.72, 0.04, matFlagFR1, fx + eTx * 0.24, 7.1, fz + eTz * 0.24, 0, eRy, 0);
          addBox(g, 0.34, 0.72, 0.04, matFlagFR2, fx + eTx * 0.58, 7.1, fz + eTz * 0.58, 0, eRy, 0);
          addBox(g, 0.34, 0.72, 0.04, matFlagFR3, fx + eTx * 0.92, 7.1, fz + eTz * 0.92, 0, eRy, 0);
        } else if (kind === 'eu') {
          addBox(g, 1.02, 0.72, 0.04, matFlagEU, fx + eTx * 0.58, 7.1, fz + eTz * 0.58, 0, eRy, 0);
        } else {
          addBox(g, 0.50, 0.72, 0.04, matFlagGold, fx + eTx * 0.32, 7.1, fz + eTz * 0.32, 0, eRy, 0);
          addBox(g, 0.50, 0.72, 0.04, matBlueFrame, fx + eTx * 0.82, 7.1, fz + eTz * 0.82, 0, eRy, 0);
        }
      }
      // Massifs d'arbustes (photinias pourpres, lauriers & yuccas) au pied des baies vitrées SO
      for (const [uOff, nOff, r, isRed] of [
        [-6.0, 1.5, 1.15, true], [-4.5, 1.2, 0.85, false], [4.6, 1.2, 0.95, true],
        [6.1, 1.5, 1.05, false], [-2.8, 1.3, 0.65, false], [2.8, 1.3, 0.65, false],
      ]) {
        const sx = eMx + eTx * uOff + eNx * nOff;
        const sz = eMz + eTz * uOff + eNz * nOff;
        const shrub = new THREE.Mesh(regG(new THREE.SphereGeometry(r, 9, 7)), isRed ? matPhotinia : matHedge);
        shrub.scale.y = 0.78;
        shrub.position.set(sx, r * 0.65, sz);
        shrub.castShadow = true;
        g.add(shrub);
      }
    }

    anchoredGroups.push({ g, pts: [[mx, mz], [mx + 14, mz - 12], [mx - 14, mz + 12], [mx + 8, mz + 16]] });
  }

  // =========================================================================
  // 3. ABORDS DU CAFÉ DU LAC : Maison gauche [49716,-3183], Maison droite [49698,-2863], Carrefour D652 & Haies
  // =========================================================================
  // 3A. Maison d'angle à fenêtres cintrées à gauche du Café du Lac (4237)
  if (byKey.has('49716,-3183')) {
    const b = byKey.get('49716,-3183');
    const hx = b[0] * 0.1, hz = b[1] * 0.1;
    const pts = [];
    for (let i = 0; i < b[3].length; i += 2) pts.push([b[3][i] * 0.1, b[3][i + 1] * 0.1]);

    const g = new THREE.Group();
    g.name = 'maison-gauche-cafe';
    g.position.set(hx, 0, hz);
    root.add(g);

    const SK = -1.2, EH = 6.6;
    const walls = [];
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      walls.push(addPolyWall(g, p0[0], p0[1], p1[0], p1[1], matPlaster, SK, EH, 0.30));
    }
    // Façades rue (e2 = NW, e3 = SW vers le Café du Lac et le carrefour) : fenêtres cintrées RDC + volets rouges R+1
    for (const wIdx of [2, 3]) {
      const w = walls[wIdx];
      if (!w) continue;
      addCornerQuoins(g, w, 0.25, EH - 0.3);
      addCornerQuoins(g, w, w.L - 0.25, EH - 0.3);
      for (const f of [0.25, 0.52, 0.78]) {
        const u = w.L * f;
        placeOnWall(g, 1.45, 2.35, 0.12, matArchedBay, w, u, 1.45, 0.04);
        placeOnWall(g, 1.05, 1.55, 0.10, matGlass, w, u, 4.75, 0.04);
        for (const sv of [-0.75, 0.75]) {
          placeOnWall(g, 0.36, 1.52, 0.08, matShutterRed, w, u + sv, 4.75, 0.04);
        }
      }
      placeOnWall(g, w.L + 0.2, 0.24, 0.34, matStoneTrim, w, w.L * 0.5, EH - 0.05, 0.05);
    }
    const roof = new THREE.Mesh(regG(buildHippedRoofOverRect(12.2, 10.0, EH + 0.05, EH + 2.3, 0.45)), matRoofTown);
    roof.rotation.y = 0.81;
    roof.castShadow = true;
    g.add(roof);
    addBox(g, 0.65, 1.35, 0.65, matBrick, 1.8, EH + 2.1, -1.2);

    anchoredGroups.push({ g, pts: [[hx, hz], ...pts.map(([x, z]) => [hx + x, hz + z])] });
  }

  // 3D. PHARMACIE DE SANGUINET ([49453, -3396] · Street View mars 2025 44.4837°N, 1.0757°O)
  if (byKey.has('49453,-3396')) {
    const b = byKey.get('49453,-3396');
    const px = b[0] * 0.1, pz = b[1] * 0.1;
    const pts = [];
    for (let i = 0; i < b[3].length; i += 2) pts.push([b[3][i] * 0.1, b[3][i + 1] * 0.1]);

    const g = new THREE.Group();
    g.name = 'pharmacie-sanguinet';
    g.position.set(px, 0, pz);
    root.add(g);

    const matPharmCream = regM(new THREE.MeshStandardMaterial({ color: '#ece3d0', bumpMap: texPlasterBump, bumpScale: 0.030, roughness: 0.86 }));
    const matPharmSoffit = regM(new THREE.MeshStandardMaterial({ color: '#d7ccb8', bumpMap: texPlasterBump, bumpScale: 0.020, roughness: 0.88 }));
    const matGenoise = regM(new THREE.MeshStandardMaterial({ color: '#b86d4a', bumpMap: texBrickBump, bumpScale: 0.042, roughness: 0.84 }));
    const matZincGutter = regM(new THREE.MeshStandardMaterial({ color: '#525d68', roughness: 0.44, metalness: 0.55 }));
    const matPharmGreen = regM(new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.45 }));
    const matPharmCross = regM(new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 0.85, roughness: 0.25 }));
    const matShutterGreen = regM(new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.78 }));
    const matBrickPaver = regM(new THREE.MeshStandardMaterial({ color: '#9c6352', roughness: 0.92 }));
    const matPlanterCream = regM(new THREE.MeshStandardMaterial({ color: '#e5dfd2', roughness: 0.78 }));
    const matPlanterGrey = regM(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.78 }));
    const matBinGreen = regM(new THREE.MeshStandardMaterial({ color: '#1e5e36', roughness: 0.72 }));
    const matSignPharm = regM(new THREE.MeshStandardMaterial({
      map: regT(makeSignTex('PHARMACIE', 'PARAPHARMACIE · MATÉRIEL MÉDICAL', '#15803d', '#ffffff', '#dcfce7')),
      roughness: 0.40,
    }));

    const SK = -1.2, EH = 6.2;
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
    shape.closePath();

    const bodyGeo = regG(new THREE.ExtrudeGeometry(shape, { depth: EH - SK, bevelEnabled: false }));
    bodyGeo.rotateX(-Math.PI / 2);
    bodyGeo.translate(0, SK, 0);
    const bodyMesh = new THREE.Mesh(bodyGeo, matPharmCream);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    g.add(bodyMesh);

    // Couronnement continu en haut des murs (scelle tout angle/décroché sous le débord de toiture)
    const wallCapGeo = regG(new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.14, bevelSegments: 1 }));
    wallCapGeo.rotateX(-Math.PI / 2);
    wallCapGeo.translate(0, EH - 0.30, 0);
    const wallCapMesh = new THREE.Mesh(wallCapGeo, matStoneTrim);
    wallCapMesh.castShadow = true;
    wallCapMesh.receiveShadow = true;
    g.add(wallCapMesh);

    // Toiture en croupe terre cuite débordante + avant-toit solide (soffite, bandeau de rive épais, gouttière zinc & génoise double rang)
    const roofLenX = 17.2, roofLenZ = 14.5, roofOvh = 0.55;
    const eaveW = roofLenX + roofOvh * 2;
    const eaveD = roofLenZ + roofOvh * 2;
    const roofGroup = new THREE.Group();
    roofGroup.position.set(0.2, 0, -2.5);
    roofGroup.rotation.y = 0.52;
    g.add(roofGroup);

    const roof = new THREE.Mesh(regG(buildHippedRoofOverRect(roofLenX, roofLenZ, EH - 0.02, EH + 2.45, roofOvh)), matRoofTown);
    roof.castShadow = true;
    roof.receiveShadow = true;
    roofGroup.add(roof);

    // Soffite / sous-face pleine scellant tout l'avant-toit (vu du niveau rue en caméra basse)
    addBox(roofGroup, eaveW - 0.14, 0.14, eaveD - 0.14, matPharmSoffit, 0, EH - 0.10, 0);

    // Bandeau de rive (fascia) épais périphérique (26 cm de haut) + gouttière zinc sur les 4 rives
    const fasciaH = 0.26, fasciaT = 0.16, fasciaY = EH - 0.04;
    addBox(roofGroup, eaveW + 0.08, fasciaH, fasciaT, matStoneTrim, 0, fasciaY, eaveD * 0.5 - fasciaT * 0.45);
    addBox(roofGroup, eaveW + 0.08, fasciaH, fasciaT, matStoneTrim, 0, fasciaY, -eaveD * 0.5 + fasciaT * 0.45);
    addBox(roofGroup, fasciaT, fasciaH, eaveD + 0.08, matStoneTrim, eaveW * 0.5 - fasciaT * 0.45, fasciaY, 0);
    addBox(roofGroup, fasciaT, fasciaH, eaveD + 0.08, matStoneTrim, -eaveW * 0.5 + fasciaT * 0.45, fasciaY, 0);

    const gutW = 0.10, gutH = 0.09, gutY = EH - 0.06;
    addBox(roofGroup, eaveW + 0.20, gutH, gutW, matZincGutter, 0, gutY, eaveD * 0.5 + gutW * 0.45);
    addBox(roofGroup, eaveW + 0.20, gutH, gutW, matZincGutter, 0, gutY, -eaveD * 0.5 - gutW * 0.45);
    addBox(roofGroup, gutW, gutH, eaveD + 0.20, matZincGutter, eaveW * 0.5 + gutW * 0.45, gutY, 0);
    addBox(roofGroup, gutW, gutH, eaveD + 0.20, matZincGutter, -eaveW * 0.5 - gutW * 0.45, gutY, 0);

    // Génoise landaise à double rang en encorbellement sous le soffite (transition terre cuite + pierre)
    addBox(roofGroup, eaveW - 0.44, 0.14, eaveD - 0.44, matGenoise, 0, EH - 0.22, 0);
    addBox(roofGroup, eaveW - 0.78, 0.14, eaveD - 0.78, matStoneTrim, 0, EH - 0.35, 0);

    const ant = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.025, 0.035, 3.6, 5)), matSteel);
    ant.position.set(0.5, EH + 4.1, -1.5);
    g.add(ant);

    // Façade principale Sud-Est (e0 : [7, 1.2] -> [-0.4, 5.4], normale [+0.49, +0.87]) : enseigne verte, vitrines, croix lumineuse & balcon R+1
    const e0Ax = 7.0, e0Az = 1.2, e0Bx = -0.4, e0Bz = 5.4;
    const e0Dx = e0Bx - e0Ax, e0Dz = e0Bz - e0Az, e0L = Math.hypot(e0Dx, e0Dz);
    const e0Tx = e0Dx / e0L, e0Tz = e0Dz / e0L;
    const e0Nx = e0Tz, e0Nz = -e0Tx;
    const e0Ry = Math.atan2(e0Nx, e0Nz);
    const e0Mx = (e0Ax + e0Bx) * 0.5, e0Mz = (e0Az + e0Bz) * 0.5;

    // Bandeau vert continu "PHARMACIE" + vitrine d'entrée blanche + croix verte lumineuse au-dessus
    addBox(g, e0L + 1.2, 0.72, 0.22, matSignPharm, e0Mx + e0Nx * 0.16, 3.18, e0Mz + e0Nz * 0.16, 0, e0Ry, 0);
    addBox(g, e0L * 0.82, 2.55, 0.16, matGlass, e0Mx + e0Nx * 0.14, 1.42, e0Mz + e0Nz * 0.14, 0, e0Ry, 0);
    // Croix lumineuse de pharmacie au-dessus du bandeau
    const crX = e0Mx + e0Nx * 0.32, crZ = e0Mz + e0Nz * 0.32;
    addBox(g, 0.76, 0.24, 0.14, matPharmCross, crX, 3.92, crZ, 0, e0Ry, 0);
    addBox(g, 0.24, 0.76, 0.14, matPharmCross, crX, 3.92, crZ, 0, e0Ry, 0);
    // Balcon R+1 + garde-corps fer forgé + volets vert sapin
    addBox(g, 5.4, 0.16, 1.05, matStoneTrim, e0Mx + e0Nx * 0.52, 3.65, e0Mz + e0Nz * 0.52, 0, e0Ry, 0);
    addBox(g, 5.4, 0.06, 0.06, matDarkIron, e0Mx + e0Nx * 1.0, 4.45, e0Mz + e0Nz * 1.0, 0, e0Ry, 0);
    for (const uOff of [-1.8, 0, 1.8]) {
      const wx = e0Mx + e0Tx * uOff + e0Nx * 0.14, wz = e0Mz + e0Tz * uOff + e0Nz * 0.14;
      addBox(g, 1.15, 1.65, 0.10, matGlass, wx, 4.78, wz, 0, e0Ry, 0);
      addBox(g, 0.42, 1.62, 0.08, matShutterGreen, wx + e0Tx * 0.76, 4.78, wz + e0Tz * 0.76, 0, e0Ry, 0);
    }

    // Aile gauche (e12 : [-2.8, 4.9] -> [-10.5, -8.2]) : bandeau vert "PARAPHARMACIE" + vitrines
    const e12Ax = -2.8, e12Az = 4.9, e12Bx = -10.5, e12Bz = -8.2;
    const e12Dx = e12Bx - e12Ax, e12Dz = e12Bz - e12Az, e12L = Math.hypot(e12Dx, e12Dz);
    const e12Nx = e12Dz / e12L, e12Nz = -e12Dx / e12L;
    const e12Ry = Math.atan2(e12Nx, e12Nz);
    const e12Mx = (e12Ax + e12Bx) * 0.5, e12Mz = (e12Az + e12Bz) * 0.5;
    addBox(g, e12L * 0.72, 0.62, 0.18, matPharmGreen, e12Mx + e12Nx * 0.16, 3.05, e12Mz + e12Nz * 0.16, 0, e12Ry, 0);
    addBox(g, e12L * 0.55, 2.35, 0.14, matGlass, e12Mx + e12Nx * 0.14, 1.35, e12Mz + e12Nz * 0.14, 0, e12Ry, 0);

    // Parvis pavé brique rouge à droite + 4 grandes jardinières coniques + garde-corps croix de Saint-André + croix sur mât + 3 conteneurs verts
    addBox(g, 11.5, 0.12, 8.8, matBrickPaver, 10.5, 0.06, 2.5, 0, 0.48, 0);
    for (const [jx, jz, isGrey] of [[9.2, 6.2, false], [0.8, 7.6, true], [-3.2, 6.4, false], [-6.8, 2.8, true]]) {
      const pot = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.55, 0.36, 0.92, 10)), isGrey ? matPlanterGrey : matPlanterCream);
      pot.position.set(jx, 0.46, jz);
      pot.castShadow = true;
      const topB = new THREE.Mesh(regG(new THREE.SphereGeometry(0.52, 8, 6)), matHedge);
      topB.scale.y = 0.75;
      topB.position.set(jx, 1.08, jz);
      g.add(pot, topB);
    }
    // 3 conteneurs verts alignés contre la clôture Est + croix verte sur mât en bord de rue
    for (let bIdx = 0; bIdx < 3; bIdx++) {
      addBox(g, 1.15, 1.15, 0.85, matBinGreen, 14.2 + bIdx * 1.65, 0.62, 0.6 - bIdx * 0.45, 0, 0.25, 0);
    }
    const cPole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.05, 0.06, 3.8, 7)), matSteel);
    cPole.position.set(17.5, 1.9, 1.2);
    g.add(cPole);
    addBox(g, 0.92, 0.28, 0.16, matPharmCross, 17.5, 3.85, 1.2, 0, 0.45, 0);
    addBox(g, 0.28, 0.92, 0.16, matPharmCross, 17.5, 3.85, 1.2, 0, 0.45, 0);

    // Garde-corps piétons à croix de Saint-André devant la Pharmacie (Street View mars 2025)
    for (let k = 0; k < 5; k++) {
      const gx = -4.2 + k * 2.2, gz = 7.4 + (k < 2 ? -0.4 * (2 - k) : -0.35 * (k - 2));
      addBox(g, 2.05, 0.05, 0.05, matDarkIron, gx, 0.95, gz, 0, 0.35, 0);
      addBox(g, 2.05, 0.04, 0.04, matDarkIron, gx, 0.22, gz, 0, 0.35, 0);
      addBox(g, 0.06, 1.0, 0.06, matDarkIron, gx - 1.0, 0.50, gz, 0, 0.35, 0);
      addBox(g, 1.95, 0.03, 0.03, matDarkIron, gx, 0.58, gz, 0, 0.35, 0.32);
      addBox(g, 1.95, 0.03, 0.03, matDarkIron, gx, 0.58, gz, 0, 0.35, -0.32);
    }

    anchoredGroups.push({ g, pts: [[px, pz], [px + 7, pz + 1.2], [px - 10, pz - 8], [px + 10, pz + 4]] });
  }

  // (3E. Résidence R+2 [49952, -3378] "HOME 40" est désormais modélisée en HD 360° dans rueEgliseSanguinet.js)

  // 3B. Maison à double cheminée en brique à droite du Café du Lac (4239)
  if (byKey.has('49698,-2863')) {
    const b = byKey.get('49698,-2863');
    const hx = b[0] * 0.1, hz = b[1] * 0.1;
    const pts = [];
    for (let i = 0; i < b[3].length; i += 2) pts.push([b[3][i] * 0.1, b[3][i + 1] * 0.1]);

    const g = new THREE.Group();
    g.name = 'maison-double-cheminee';
    g.position.set(hx, 0, hz);
    root.add(g);

    const SK = -1.2, EH = 7.5;
    const walls = [];
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      walls.push(addPolyWall(g, p0[0], p0[1], p1[0], p1[1], matPlaster, SK, EH, 0.30));
    }
    // Façades visibles (e0 = WSW sur D652, e3 = NNW vers le Café du Lac)
    for (const wIdx of [0, 3]) {
      const w = walls[wIdx];
      if (!w) continue;
      addCornerQuoins(g, w, 0.25, EH - 0.3);
      addCornerQuoins(g, w, w.L - 0.25, EH - 0.3);
      for (const f of [0.30, 0.70]) {
        const u = w.L * f;
        for (const fy of [1.75, 4.95]) {
          placeOnWall(g, 1.05, 1.65, 0.10, matGlass, w, u, fy, 0.04);
          for (const sv of [-0.76, 0.76]) {
            placeOnWall(g, 0.36, 1.62, 0.08, matShutterRed, w, u + sv, fy, 0.04);
          }
        }
      }
      placeOnWall(g, w.L + 0.2, 0.24, 0.34, matStoneTrim, w, w.L * 0.5, EH - 0.05, 0.05);
    }
    const roof = new THREE.Mesh(regG(buildHippedRoofOverRect(10.3, 8.2, EH + 0.05, EH + 2.35, 0.45)), matRoofTown);
    roof.rotation.y = 0.68;
    roof.castShadow = true;
    g.add(roof);

    // Double cheminée en brique emblématique (photo Street View) le long du faîtage
    for (const s of [-2.4, 2.4]) {
      const chx = Math.cos(0.68) * s, chz = -Math.sin(0.68) * s;
      addBox(g, 0.78, 1.85, 0.78, matBrick, chx, EH + 2.35, chz, 0, 0.68, 0);
      addBox(g, 0.90, 0.16, 0.90, matStoneTrim, chx, EH + 3.28, chz, 0, 0.68, 0);
      for (const pz of [-0.18, 0.18]) {
        const pot = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.11, 0.13, 0.32, 8)), matRoofTown);
        pot.position.set(chx - Math.sin(0.68) * pz, EH + 3.50, chz + Math.cos(0.68) * pz);
        g.add(pot);
      }
    }

    anchoredGroups.push({ g, pts: [[hx, hz], ...pts.map(([x, z]) => [hx + x, hz + z])] });
  }


  // 3C. Îlot du carrefour D652, panneau directionnel & murets/haies du centre-bourg (si Café ou Mairie présents)
  if (byKey.has('49716,-3183') || byKey.has('49054,-3282')) {
    const fg = new THREE.Group();
    fg.name = 'carrefour-d652-et-murets';
    root.add(fg);

    // Îlot bétonné triangulaire au centre du carrefour Place de la Mairie / D652 (base large au Nord, pointe au Sud)
    const ix = 4948.8, iz = -318.2;
    const islShape = new THREE.Shape();
    islShape.moveTo(-4.8, 4.0);
    islShape.lineTo(5.2, 4.0);
    islShape.lineTo(0.2, -6.2);
    islShape.closePath();
    const islGeo = regG(new THREE.ExtrudeGeometry(islShape, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.06, bevelSegments: 1 }));
    islGeo.rotateX(-Math.PI / 2);
    islGeo.translate(0, -0.26, 0);
    const islMesh = new THREE.Mesh(islGeo, matConcrete);
    islMesh.position.set(ix, 0, iz);
    islMesh.receiveShadow = true;
    fg.add(islMesh);

    // Deux balises blanches/bleues de contournement + mât & panneau directionnel D652 Bordeaux / Arcachon
    for (const [bx, bz] of [[ix - 2.8, iz - 2.6], [ix + 3.0, iz - 2.4]]) {
      const bol = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.11, 0.13, 0.85, 8)), matSteel);
      bol.position.set(bx, 0.52, bz);
      const band = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.118, 0.118, 0.24, 8)), matShutterBlue);
      band.position.set(bx, 0.72, bz);
      fg.add(bol, band);
    }
    // (Panneau directionnel D652 remplacé par le modèle HD panneau_direction_d652.glb dans src/sanguinetAssetsHD.js)

    // Muret pierre & haie jardin 4239 côté D652
    addBox(fg, 0.28, 1.25, 8.8, matPlaster, 4978.2, 0.22, -284.5, 0, 0.80, 0);
    addBox(fg, 0.34, 0.10, 8.9, matStoneTrim, 4978.2, 0.88, -284.5, 0, 0.80, 0);
    addBox(fg, 0.75, 1.25, 8.6, matHedge, 4978.2, 0.62, -284.5, 0, 0.80, 0);

    anchoredGroups.push({ g: fg, pts: [[ix, iz], [4978, -284.5]] });
  }

  // =========================================================================
  // 4. ROND-POINT & PARC DE LA MAIRIE (relevé Street View mars 2025 + géométrie exacte OSM roads_cycleways)
  // =========================================================================
  if (byKey.has('49054,-3282') || byKey.has('49318,-2955')) {
    const pg = new THREE.Group();
    pg.name = 'rond-point-et-parc-mairie';
    root.add(pg);

    // Matériaux naturels : pelouse semi-transparente (préserve les allées & ombres IGN), herbe 3D alpha-cutout, vraies textures photo EZ-Tree
    const matLawn = regM(new THREE.MeshStandardMaterial({
      map: regT(makeParkLawnTex()),
      roughness: 0.96,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }));
    const matGrassTuft = regM(new THREE.MeshStandardMaterial({
      map: regT(makeGrassTuftTex()),
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.94,
    }));
    const matCurb = regM(new THREE.MeshStandardMaterial({ color: '#c8c6be', roughness: 0.88 }));
    const matSlate = regM(new THREE.MeshStandardMaterial({ color: '#39404a', roughness: 0.72, metalness: 0.12 }));
    const matMemorial = regM(new THREE.MeshStandardMaterial({ color: '#d5d2c8', roughness: 0.84 }));
    const matPineTrunk = regM(new THREE.MeshStandardMaterial({
      map: getBarkTexture('pine', 'color', { x: 2, y: 0.45 }),
      color: '#d8c4b0',
      roughness: 0.94,
    }));
    const matOakTrunk = regM(new THREE.MeshStandardMaterial({
      map: getBarkTexture('oak', 'color', { x: 2, y: 0.5 }),
      color: '#cfc4b4',
      roughness: 0.95,
    }));
    const matPineLeaf = regM(new THREE.MeshStandardMaterial({
      map: getLeafTexture('pine'),
      color: '#9db58d',
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.92,
    }));
    const matOakLeaf = regM(new THREE.MeshStandardMaterial({
      map: getLeafTexture('oak'),
      color: '#9bb384',
      alphaTest: 0.40,
      side: THREE.DoubleSide,
      roughness: 0.90,
    }));
    const matBambooStem = regM(new THREE.MeshStandardMaterial({ color: '#8f9c54', roughness: 0.80 }));
    const matBambooLeaf = regM(new THREE.MeshStandardMaterial({
      map: getLeafTexture('oak'),
      color: '#b8cf88',
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.88,
    }));
    const matShrubRed = regM(new THREE.MeshStandardMaterial({
      map: getLeafTexture('oak'),
      color: '#8f473c',
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.90,
    }));
    const matFlax = regM(new THREE.MeshStandardMaterial({ color: '#6b7d45', roughness: 0.84 }));
    const matMulch = regM(new THREE.MeshStandardMaterial({ color: '#5c402c', roughness: 0.96 }));
    const matLampCream = regM(new THREE.MeshStandardMaterial({ color: '#e8e2d2', roughness: 0.55, metalness: 0.20 }));
    const matLampOchre = regM(new THREE.MeshStandardMaterial({ color: '#c89b54', roughness: 0.58, metalness: 0.22 }));
    const matGlobe = regM(new THREE.MeshStandardMaterial({
      color: '#fff9e6',
      emissive: '#ffcf7d',
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.05,
    }));
    const matLampHalo = regM(new THREE.MeshBasicMaterial({
      map: regT(makeLampGlowTex()),
      color: '#ffd58a',
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    }));
    const haloGeo = regG(buildHaloCrossGeo());
    const addLampHalo = (x, y, z, size = 1.2) => {
      const h = new THREE.Mesh(haloGeo, matLampHalo);
      h.position.set(x, y, z);
      h.scale.setScalar(size);
      pg.add(h);
    };
    const matArrowBlue = regM(new THREE.MeshStandardMaterial({ map: regT(makeRoundaboutArrowTex()), roughness: 0.45 }));
    const matFlwYellow = regM(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.85 }));
    const matFlwOrange = regM(new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.85 }));
    const matFlwViolet = regM(new THREE.MeshStandardMaterial({ color: '#6366f1', roughness: 0.85 }));
    const matFlwWhite = regM(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 }));

    const gyAt = (x, z) => sampleGroundYAt(x, z);

    // Helpers végétation réaliste (touffes d'herbe 3D croisées, houppiers à cartes feuillage photo, yuccas)
    const addGrassTuft = (x, z, w, h, yaw) => {
      const y = gyAt(x, z) + h * 0.46;
      const gPlane = regG(new THREE.PlaneGeometry(w, h));
      for (let k = 0; k < 3; k++) {
        const m = new THREE.Mesh(gPlane, matGrassTuft);
        m.position.set(x, y, z);
        m.rotation.y = yaw + (k * Math.PI) / 3;
        pg.add(m);
      }
    };

    const addFoliageCluster = (mat, cx, cy, cz, rx, ry, rz, nCards, cardSize, seed) => {
      let s = seed;
      const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
      for (let i = 0; i < nCards; i++) {
        const u = rnd() * Math.PI * 2;
        const v = (rnd() - 0.5) * Math.PI * 0.82;
        const rad = 0.25 + Math.pow(rnd(), 0.65) * 0.78;
        const px = cx + Math.cos(u) * Math.cos(v) * rx * rad;
        const py = cy + Math.sin(v) * ry * rad;
        const pz = cz + Math.sin(u) * Math.cos(v) * rz * rad;
        const sz = cardSize * (0.78 + rnd() * 0.48);
        const card = new THREE.Mesh(regG(new THREE.PlaneGeometry(sz, sz)), mat);
        card.position.set(px, py, pz);
        card.rotation.set((rnd() - 0.5) * 1.15, rnd() * Math.PI * 2, (rnd() - 0.5) * 1.15);
        card.castShadow = true;
        card.receiveShadow = true;
        pg.add(card);
      }
    };

    const addYucca = (x, z, h = 2.0) => {
      const y = gyAt(x, z);
      const tr = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.10, 0.14, h * 0.72, 7)), matPineTrunk);
      tr.position.set(x, y + h * 0.36, z);
      tr.castShadow = true;
      pg.add(tr);
      for (let k = 0; k < 14; k++) {
        const ang = (k / 14) * Math.PI * 2;
        const pitch = 0.35 + (k % 3) * 0.32;
        addBox(pg, 0.10, 0.92, 0.03, matFlax, x + Math.cos(ang) * 0.28, y + h * 0.72 + Math.cos(pitch) * 0.22, z + Math.sin(ang) * 0.28, pitch, -ang + Math.PI * 0.5, 0);
      }
    };

    // 4A. 5 îlots de pelouse découpés exactement entre les vraies allées OSM (foot) + touffes d'herbe 3D en relief
    const lawnIslands = [
      // Îlot 1 : Pelouse devant Mairie gauche (entre parvis SO, passage piéton et accès service)
      [[4865.5, -298.0], [4868.5, -295.5], [4873.5, -301.0], [4872.5, -310.0], [4866.5, -311.0]],
      // Îlot 2 : Pelouse Parc Ouest (entre Av. des Grands Lacs, allée diagonale 1 et allée N-S 2)
      [[4879.5, -287.5], [4897.5, -267.5], [4909.5, -256.5], [4911.0, -263.0], [4906.5, -278.5], [4894.0, -289.0], [4884.0, -296.5]],
      // Îlot 3 : Cœur du parc (triangle Bambous entre allées 1, 2 et liaison sud 4)
      [[4914.8, -262.0], [4926.5, -261.2], [4922.0, -268.0], [4918.0, -274.5], [4910.2, -277.8], [4912.5, -269.5]],
      // Îlot 4 : Pelouse Nord-Est (Chêne & abords Kiosque, entre allées 1, 2 et 3)
      [[4910.5, -282.5], [4921.5, -276.0], [4935.0, -287.0], [4927.0, -297.0], [4917.0, -302.5], [4909.5, -293.0]],
      // Îlot 5 : Grande pelouse Est / Sud-Est (Monument aux Morts, Pin Parasol, Mât 3 globes — entre allées 1, 3 et courbe du rond-point)
      [[4926.0, -262.5], [4935.5, -256.0], [4944.0, -247.5], [4951.5, -236.0], [4958.5, -242.0], [4962.5, -252.5], [4961.0, -266.0], [4955.0, -283.5], [4944.0, -280.5], [4936.5, -286.0]],
    ];
    let grassSeed = 7331;
    const gRnd = () => ((grassSeed = (grassSeed * 16807) % 2147483647) - 1) / 2147483646;
    const ptInPoly = (x, z, poly) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i], [xj, zj] = poly[j];
        if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)) inside = !inside;
      }
      return inside;
    };
    for (const isl of lawnIslands) {
      const geo = regG(buildDrapedLawnGeo(isl, gyAt, 0.04, 0.14));
      const mesh = new THREE.Mesh(geo, matLawn);
      mesh.receiveShadow = true;
      pg.add(mesh);

      // Touffes d'herbe 3D naturelles à l'intérieur strict de chaque îlot (jamais sur les allées !)
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of isl) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      const areaApprox = (maxX - minX) * (maxZ - minZ);
      const count = Math.min(48, Math.max(12, Math.round(areaApprox / 26)));
      let placed = 0, tries = 0;
      while (placed < count && tries < count * 5) {
        tries++;
        const tx = minX + gRnd() * (maxX - minX);
        const tz = minZ + gRnd() * (maxZ - minZ);
        if (!ptInPoly(tx, tz, isl)) continue;
        addGrassTuft(tx, tz, 0.65 + gRnd() * 0.45, 0.28 + gRnd() * 0.20, gRnd() * Math.PI);
        placed++;
      }
    }

    // Bordure béton chanfreinée calée au bord exact de la chaussée du giratoire (retrait 3.7 m de l'axe OSM main)
    const curbArc = [
      [4878.8, -287.2], [4893.5, -271.5], [4909.5, -253.8], [4918.5, -243.0],
      [4925.5, -235.5], [4932.5, -230.8], [4939.8, -230.2], [4948.2, -232.8],
      [4955.8, -238.5], [4961.5, -246.8], [4964.2, -257.5], [4961.0, -271.0],
      [4954.8, -285.0], [4947.5, -296.5],
    ];
    for (let i = 0; i < curbArc.length - 1; i++) {
      const [ax, az] = curbArc[i], [bx, bz] = curbArc[i + 1];
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      const ry = Math.atan2(dx, dz);
      const mxC = (ax + bx) * 0.5, mzC = (az + bz) * 0.5;
      addBox(pg, 0.26, 0.20, L + 0.14, matCurb, mxC, gyAt(mxC, mzC) + 0.10, mzC, 0, ry, 0);
    }

    // 4B. Îlot séparateur béton triangulaire SE (position OSM exacte entre les 2 branches du giratoire) + panneau flèche bleue
    const sepPts = [[4897.8, -254.0], [4907.2, -243.8], [4913.8, -242.5]];
    const sepCx = 4906.3, sepCz = -246.8;
    const sepShape = new THREE.Shape();
    sepPts.forEach(([x, z], i) => {
      const lx = x - sepCx, ly = -(z - sepCz);
      if (i === 0) sepShape.moveTo(lx, ly);
      else sepShape.lineTo(lx, ly);
    });
    sepShape.closePath();
    const sepGeo = regG(new THREE.ExtrudeGeometry(sepShape, {
      depth: 0.18, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.08, bevelSegments: 1,
    }));
    sepGeo.rotateX(-Math.PI / 2);
    const sepMesh = new THREE.Mesh(sepGeo, matConcrete);
    sepMesh.position.set(sepCx, gyAt(sepCx, sepCz) + 0.02, sepCz);
    sepMesh.receiveShadow = true;
    pg.add(sepMesh);

    const signX = 4933.0, signZ = -231.5, signY = gyAt(signX, signZ);
    const signPole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.04, 0.045, 2.0, 8)), matSteel);
    signPole.position.set(signX, signY + 1.0, signZ);
    const signDisc = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 16)), matArrowBlue);
    signDisc.rotation.set(Math.PI / 2, 0, -0.85);
    signDisc.position.set(signX, signY + 1.82, signZ);
    pg.add(signPole, signDisc);

    // 4C. Garde-corps piétons gris anthracite à croix de Saint-André (bande exacte entre chaussée main et piste cycle)
    const railPts = [[4874.2, -284.8], [4882.8, -275.4], [4891.6, -265.8]];
    for (let i = 0; i < railPts.length - 1; i++) {
      const [ax, az] = railPts[i], [bx, bz] = railPts[i + 1];
      const segL = Math.hypot(bx - ax, bz - az);
      const nPanels = Math.max(2, Math.round(segL / 2.2));
      const ry = Math.atan2(bx - ax, bz - az);
      for (let p = 0; p < nPanels; p++) {
        const t0 = p / nPanels, t1 = (p + 1) / nPanels, tm = (t0 + t1) * 0.5;
        const px = ax + (bx - ax) * tm, pz = az + (bz - az) * tm;
        const py = gyAt(px, pz);
        const wP = segL / nPanels - 0.14;
        addBox(pg, 0.05, 0.05, wP, matDarkIron, px, py + 0.96, pz, 0, ry, 0);
        addBox(pg, 0.04, 0.04, wP, matDarkIron, px, py + 0.24, pz, 0, ry, 0);
        const postX = ax + (bx - ax) * t0, postZ = az + (bz - az) * t0;
        addBox(pg, 0.06, 1.02, 0.06, matDarkIron, postX, gyAt(postX, postZ) + 0.51, postZ, 0, ry, 0);
        addBox(pg, 0.03, 0.035, wP * 0.92, matDarkIron, px, py + 0.60, pz, 0.34, ry, 0);
        addBox(pg, 0.03, 0.035, wP * 0.92, matDarkIron, px, py + 0.60, pz, -0.34, ry, 0);
      }
    }

    // 4D. Kiosque / pavillon octogonal crème à toit pyramidal ardoise ([4931.8, -295.5], remplace 49318,-2955)
    {
      const kx = 4931.8, kz = -295.5, ky = gyAt(kx, kz);
      const kBase = new THREE.Mesh(regG(new THREE.CylinderGeometry(2.85, 2.95, 0.36, 8)), matStoneTrim);
      kBase.position.set(kx, ky + 0.14, kz);
      kBase.receiveShadow = true;
      const kBody = new THREE.Mesh(regG(new THREE.CylinderGeometry(2.55, 2.60, 2.75, 8)), matPlaster);
      kBody.position.set(kx, ky + 1.65, kz);
      kBody.castShadow = true;
      kBody.receiveShadow = true;
      const kCornice = new THREE.Mesh(regG(new THREE.CylinderGeometry(2.82, 2.70, 0.20, 8)), matStoneTrim);
      kCornice.position.set(kx, ky + 3.08, kz);
      const kRoof = new THREE.Mesh(regG(new THREE.ConeGeometry(3.15, 2.25, 8)), matSlate);
      kRoof.position.set(kx, ky + 4.28, kz);
      kRoof.castShadow = true;
      const kFinial = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.03, 0.07, 0.55, 8)), matDarkIron);
      kFinial.position.set(kx, ky + 5.62, kz);
      pg.add(kBase, kBody, kCornice, kRoof, kFinial);
      for (let f = 0; f < 4; f++) {
        const ang = (f * Math.PI) * 0.5 + Math.PI * 0.25;
        const ox = kx + Math.sin(ang) * 2.48;
        const oz = kz + Math.cos(ang) * 2.48;
        addBox(pg, 1.05, 2.05, 0.14, f === 0 ? matOakDoor : matArchedBay, ox, ky + 1.38, oz, 0, ang, 0);
      }
    }

    // 4E. Monument aux Morts (modèle 3D détaillé public/models/sanguinet/monument_aux_morts.glb, îlot pelouse Est)
    {
      const mxM = 4943.5, mzM = -269.5;
      loadSanguinetDecor('monument_aux_morts').then(m => {
        m.position.set(mxM, gyAt(mxM, mzM) + 0.08, mzM);
        m.rotation.y = -1.22; // orientation de l'ancienne plaque vers le parc / Mairie
        pg.add(m);
      }).catch(e => console.warn('[monument aux morts]', e));
    }

    // 4F. Pin parasol monumental texturé EZ-Tree ([4950.5, -248.5], angle SE du rond-point)
    {
      const px = 4950.5, pz = -248.5, py = gyAt(px, pz);
      const trLow = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.46, 0.66, 3.2, 10)), matPineTrunk);
      trLow.position.set(px, py + 1.55, pz);
      trLow.rotation.z = -0.10;
      trLow.castShadow = true;
      const trUp = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.34, 0.46, 2.8, 10)), matPineTrunk);
      trUp.position.set(px + 0.28, py + 4.35, pz - 0.08);
      trUp.rotation.z = -0.05;
      trUp.castShadow = true;
      pg.add(trLow, trUp);
      // 5 grosses charpentières divergentes en éventail
      for (const [dx, dz, rx, rz] of [
        [-2.0, 1.0, 0.36, 0.62], [2.1, -0.6, -0.24, -0.64], [0.2, -2.0, -0.62, 0.10],
        [-1.2, -1.5, -0.45, 0.42], [1.4, 1.5, 0.48, -0.44],
      ]) {
        const br = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.15, 0.26, 3.8, 7)), matPineTrunk);
        br.position.set(px + 0.28 + dx * 0.68, py + 6.2, pz + dz * 0.68);
        br.rotation.set(rx, 0, rz);
        br.castShadow = true;
        pg.add(br);
      }
      // Large couronne aplatie en parasol (46 cartes photo pine_leaf.webp)
      addFoliageCluster(matPineLeaf, px + 0.35, py + 8.1, pz, 6.2, 2.1, 5.8, 46, 3.8, 4129);
    }

    // 4G. Bosquet de bambous + Phormium ([4917.5, -267.5], centre îlot 3) & 2 grands chênes texturés EZ-Tree
    {
      const bx0 = 4917.5, bz0 = -267.5, by0 = gyAt(bx0, bz0);
      const mulch = new THREE.Mesh(regG(new THREE.CylinderGeometry(3.8, 4.0, 0.12, 14)), matMulch);
      mulch.scale.set(1.22, 1, 0.78);
      mulch.position.set(bx0, by0 + 0.10, bz0);
      pg.add(mulch);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996, r = 0.5 + (i % 5) * 0.68;
        const sx = bx0 + Math.cos(a) * r * 1.15, sz = bz0 + Math.sin(a) * r * 0.72;
        const h = 3.2 + (i % 4) * 0.68;
        const cane = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.032, 0.048, h, 5)), matBambooStem);
        cane.position.set(sx, by0 + h * 0.5 + 0.08, sz);
        cane.rotation.set(((i % 3) - 1) * 0.09, 0, (((i + 1) % 3) - 1) * 0.09);
        pg.add(cane);
      }
      // Feuillage plumeux alpha-cutout des bambous (zéro sphère !)
      addFoliageCluster(matBambooLeaf, bx0, by0 + 3.8, bz0, 3.8, 1.5, 2.8, 28, 2.1, 5519);

      // Touffe de Phormium au pied sud des bambous
      const fx = bx0 + 1.4, fz = bz0 + 2.4, fy = gyAt(fx, fz);
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        addBox(pg, 0.13, 1.48, 0.04, matFlax, fx + Math.cos(ang) * 0.42, fy + 0.76, fz + Math.sin(ang) * 0.42, 0.42, -ang + Math.PI * 0.5, 0);
      }

      // 2 Grands chênes texturés EZ-Tree : îlot 4 ([4922.5, -285.5]) + îlot 5 Est ([4953.0, -267.5])
      for (const [ox, oz, scale, seed] of [[4922.5, -285.5, 1.0, 6211], [4953.0, -267.5, 1.12, 6847]]) {
        const oy = gyAt(ox, oz);
        const oTrunk = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.32 * scale, 0.50 * scale, 4.4 * scale, 9)), matOakTrunk);
        oTrunk.position.set(ox, oy + 2.15 * scale, oz);
        oTrunk.castShadow = true;
        pg.add(oTrunk);
        for (const [dx, dz, rx, rz] of [[-1.3, 0.9, 0.38, 0.52], [1.4, -0.8, -0.34, -0.54], [0.5, 1.3, 0.50, -0.22], [-0.8, -1.2, -0.46, 0.34]]) {
          const br = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.12 * scale, 0.22 * scale, 3.0 * scale, 6)), matOakTrunk);
          br.position.set(ox + dx * 0.65 * scale, oy + 4.6 * scale, oz + dz * 0.65 * scale);
          br.rotation.set(rx, 0, rz);
          br.castShadow = true;
          pg.add(br);
        }
        addFoliageCluster(matOakLeaf, ox, oy + 6.4 * scale, oz, 4.8 * scale, 3.0 * scale, 4.6 * scale, 40, 3.4 * scale, seed);
      }
    }

    // 4H. Massifs fleuris printaniers naturels (texture botanique fondue + légères touffes d'herbe, zéro sphère plastique)
    {
      const matFlowerbed = regM(new THREE.MeshStandardMaterial({
        map: regT(makeFlowerbedTex()),
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.94,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }));
      const bedPts = [
        // 2 grands massifs ovales devant le parvis SO de la Mairie
        [4869.5, -303.5, 2.35], [4882.5, -292.5, 2.15],
        // 3 massifs discrets le long de l'allée côté Mairie
        [4894.5, -295.2, 1.65], [4903.5, -297.2, 1.55], [4913.0, -306.5, 1.50],
      ];
      bedPts.forEach(([fx, fz, rad], idx) => {
        const fy = gyAt(fx, fz);
        const bedGeo = regG(new THREE.CircleGeometry(rad, 20));
        bedGeo.rotateX(-Math.PI / 2);
        const bed = new THREE.Mesh(bedGeo, matFlowerbed);
        bed.scale.set(1.25, 1, 0.78);
        bed.rotation.y = idx * 0.45 + 0.3;
        bed.position.set(fx, fy + 0.09, fz);
        bed.receiveShadow = true;
        pg.add(bed);
        // 3 petites touffes végétales en relief sur le massif
        for (let k = 0; k < 3; k++) {
          const a = k * 2.1 + idx;
          addGrassTuft(fx + Math.cos(a) * rad * 0.45, fz + Math.sin(a) * rad * 0.30, 0.55, 0.24, a);
        }
      });

      addFoliageCluster(matOakLeaf, 4915.2, gyAt(4915.2, -303.0) + 0.75, -303.0, 0.95, 0.70, 0.95, 10, 0.95, 8331);
    }

    // 4I. Bancs bois/métal, corbeilles, candélabres crème à coupole & mât 3 globes SE (calés au ras des allées OSM)
    const addParkBench = (x, z, ry) => {
      const y = gyAt(x, z) + 0.06;
      addBox(pg, 1.95, 0.08, 0.48, matWood, x, y + 0.46, z, 0, ry, 0);
      addBox(pg, 1.95, 0.40, 0.07, matWood, x - Math.sin(ry) * 0.22, y + 0.74, z - Math.cos(ry) * 0.22, -0.18, ry, 0);
      for (const s of [-0.78, 0.78]) {
        const lx = x + Math.cos(ry) * s, lz = z - Math.sin(ry) * s;
        addBox(pg, 0.07, 0.64, 0.50, matDarkIron, lx, y + 0.34, lz, 0, ry, 0);
      }
    };
    addParkBench(4896.5, -287.5, -0.68);
    addParkBench(4909.5, -274.5, 1.32);
    addParkBench(4928.5, -290.5, -0.76);

    for (const [bx, bz] of [[4905.5, -282.5], [4935.0, -285.0]]) {
      const bin = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.22, 0.20, 0.86, 9)), matDarkIron);
      bin.position.set(bx, gyAt(bx, bz) + 0.48, bz);
      bin.castShadow = true;
      pg.add(bin);
    }

    for (const [lx, lz] of [[4886.0, -290.5], [4906.5, -264.5], [4923.5, -298.5], [4955.5, -263.5]]) {
      const ly = gyAt(lx, lz);
      const pole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.055, 0.09, 4.6, 8)), matLampCream);
      pole.position.set(lx, ly + 2.35, lz);
      pole.castShadow = true;
      const saucer = new THREE.Mesh(regG(new THREE.ConeGeometry(0.42, 0.22, 12)), matLampCream);
      saucer.position.set(lx, ly + 4.74, lz);
      const bulb = new THREE.Mesh(regG(new THREE.SphereGeometry(0.14, 8, 6)), matGlobe);
      bulb.position.set(lx, ly + 4.56, lz);
      pg.add(pole, saucer, bulb);
      addLampHalo(lx, ly + 4.56, lz, 1.15);
    }

    // Grand mât signature crème & ocre à 3 globes blancs étagés (pelouse SE · [4938.5, -242.5])
    {
      const gx = 4938.5, gz = -242.5, gy = gyAt(gx, gz);
      const baseM = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.085, 0.12, 2.2, 10)), matLampOchre);
      baseM.position.set(gx, gy + 1.15, gz);
      const topM = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.045, 0.085, 4.8, 10)), matLampCream);
      topM.position.set(gx, gy + 4.65, gz);
      topM.castShadow = true;
      pg.add(baseM, topM);
      for (const [dy, dx, dz] of [[5.2, -0.34, 0.10], [5.85, 0.34, -0.10], [6.45, -0.18, -0.26]]) {
        const gBall = new THREE.Mesh(regG(new THREE.SphereGeometry(0.22, 10, 8)), matGlobe);
        gBall.position.set(gx + dx, gy + dy, gz + dz);
        pg.add(gBall);
        addLampHalo(gx + dx, gy + dy, gz + dz, 1.45);
      }
    }

    // =========================================================================
    // 5. AVENUE DES GRANDS LACS & PLACE DU MARCHÉ (rue commerçante entre Café du Lac et Église Saint-Sauveur)
    // =========================================================================
    {
      const streetPts = [
        [4962.1, -326.3], [4973.7, -338.6], [4986.4, -352.0], [4996.9, -360.3],
        [5015.1, -378.4], [5036.0, -399.7], [5055.3, -419.3], [5076.4, -440.1],
        [5087.7, -448.2], [5098.5, -454.1], [5116.4, -461.7], [5133.5, -468.0],
        [5142.0, -471.7], [5150.1, -476.9], [5158.3, -482.8], [5165.1, -489.1],
      ];
      const matAwningBurgundy = regM(new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.84, side: THREE.DoubleSide }));
      const matAwningCream = regM(new THREE.MeshStandardMaterial({ color: '#f3ece0', roughness: 0.84, side: THREE.DoubleSide }));
      const matCarSilver = regM(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.36, metalness: 0.35 }));
      const matCarSlate = regM(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.36, metalness: 0.35 }));
      const matCarBlue = regM(new THREE.MeshStandardMaterial({ color: '#1e40af', roughness: 0.36, metalness: 0.35 }));

      // Bordures béton bilatérales + candélabres alternés + potelets piétons & jardinières fleuries
      let accum = 0;
      let lampIdx = 0;
      for (let i = 0; i < streetPts.length - 1; i++) {
        const [ax, az] = streetPts[i], [bx, bz] = streetPts[i + 1];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
        if (L < 0.5) continue;
        const tx = dx / L, tz = dz / L;
        const nx = -tz, nz = tx; // normale latérale
        const ry = Math.atan2(dx, dz);
        const mxS = (ax + bx) * 0.5, mzS = (az + bz) * 0.5;

        // Bordures béton gauche & droite à ±4.65 m de l'axe
        for (const side of [-1, 1]) {
          const cx = mxS + nx * side * 4.65;
          const cz = mzS + nz * side * 4.65;
          addBox(pg, 0.24, 0.18, L + 0.14, matCurb, cx, gyAt(cx, cz) + 0.09, cz, 0, ry, 0);
        }

        // Candélabres de centre-bourg alternés tous les ~22 m + bacs fleuris
        accum += L;
        if (accum >= 22) {
          accum -= 22;
          const side = (lampIdx % 2 === 0) ? 1 : -1;
          const lx = mxS + nx * side * 5.25;
          const lz = mzS + nz * side * 5.25;
          const ly = gyAt(lx, lz);
          const pole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.055, 0.085, 5.2, 8)), matDarkIron);
          pole.position.set(lx, ly + 2.6, lz);
          pole.castShadow = true;
          const arm = new THREE.Mesh(regG(new THREE.BoxGeometry(0.95, 0.06, 0.06)), matDarkIron);
          arm.position.set(lx - nx * side * 0.42, ly + 5.15, lz - nz * side * 0.42);
          arm.rotation.y = ry + Math.PI * 0.5;
          const head = new THREE.Mesh(regG(new THREE.SphereGeometry(0.18, 8, 6)), matGlobe);
          const hxL = lx - nx * side * 0.85, hyL = ly + 5.08, hzL = lz - nz * side * 0.85;
          head.position.set(hxL, hyL, hzL);
          pg.add(pole, arm, head);
          addLampHalo(hxL, hyL, hzL, 1.25);

          // Bac à fleurs bois + verdure au pied d'un candélabre sur deux
          if (lampIdx % 2 === 0) {
            const px = lx + tx * 1.4, pz = lz + tz * 1.4, py = gyAt(px, pz);
            addBox(pg, 0.78, 0.52, 0.78, matWood, px, py + 0.28, pz, 0, ry, 0);
            addFoliageCluster(matOakLeaf, px, py + 0.75, pz, 0.55, 0.35, 0.55, 5, 0.55, 7100 + lampIdx);
          }
          lampIdx++;
        }
      }

      // Potelets piétons anthracite autour des passages piétons devant l'Église & Place du Marché
      for (const [bx, bz] of [
        [5082.5, -451.0], [5085.0, -452.5], [5087.5, -454.0],
        [5112.0, -466.0], [5114.8, -467.2], [5117.5, -468.2],
        [5030.5, -402.0], [5033.0, -404.2], [5035.5, -406.5],
      ]) {
        const b = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.055, 0.065, 0.92, 6)), matDarkIron);
        b.position.set(bx, gyAt(bx, bz) + 0.46, bz);
        pg.add(b);
      }

      // Terrasses de commerces & parasols (Place du Marché / face à l'Église Saint-Sauveur)
      for (const [tx, tz, isRed] of [
        [5088.5, -459.5, true], [5094.0, -462.0, false], [5100.5, -464.5, true],
        [5066.5, -445.5, false], [5072.0, -449.0, true],
      ]) {
        const ty = gyAt(tx, tz);
        addBox(pg, 1.05, 0.72, 1.05, matWood, tx, ty + 0.38, tz, 0, 0.42, 0);
        const pPole = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.03, 0.035, 2.3, 6)), matDarkIron);
        pPole.position.set(tx, ty + 1.15, tz);
        const pTop = new THREE.Mesh(regG(new THREE.ConeGeometry(1.45, 0.44, 8)), isRed ? matAwningBurgundy : matAwningCream);
        pTop.position.set(tx, ty + 2.30, tz);
        pTop.castShadow = true;
        pg.add(pPole, pTop);
      }

      // Bancs sur le parvis de l'Église & Place du Marché
      addParkBench(5106.5, -465.5, -1.20);
      addParkBench(5123.5, -472.5, -1.18);
      addParkBench(5052.0, -424.5, -0.78);

      // Arbres d'alignement / platanes texturés EZ-Tree sur les placettes & parkings de la rue
      for (const [ox, oz, sc, sd] of [
        [5078.0, -431.5, 0.85, 7401], [5097.5, -438.5, 0.88, 7402],
        [5114.5, -451.5, 0.82, 7403], [5046.0, -426.0, 0.86, 7404],
        [5022.0, -396.5, 0.84, 7405], [4998.0, -372.5, 0.88, 7406],
        [5010.5, -363.0, 0.82, 7407], [5144.5, -462.5, 0.90, 7408],
      ]) {
        const oy = gyAt(ox, oz);
        const oTr = new THREE.Mesh(regG(new THREE.CylinderGeometry(0.24 * sc, 0.38 * sc, 3.8 * sc, 8)), matOakTrunk);
        oTr.position.set(ox, oy + 1.9 * sc, oz);
        oTr.castShadow = true;
        pg.add(oTr);
        addFoliageCluster(matOakLeaf, ox, oy + 5.2 * sc, oz, 3.8 * sc, 2.5 * sc, 3.6 * sc, 28, 2.9 * sc, sd);
      }

      // Voitures garées détaillées (carrosserie, capot, pavillon, 4 roues, optiques & ombre de contact)
      const carMats = [matCarSilver, matCarSlate, matCarBlue, matCarSilver, matCarSlate, matCarBlue];
      const matTireParked = regM(new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.92 }));
      const matHeadParked = regM(new THREE.MeshStandardMaterial({ color: '#fff4d6', emissive: '#ffdf9c', emissiveIntensity: 0.35, roughness: 0.2 }));
      const matTailParked = regM(new THREE.MeshStandardMaterial({ color: '#c81d25', emissive: '#e11d2a', emissiveIntensity: 0.35, roughness: 0.25 }));
      const matShadowParked = regM(new THREE.MeshBasicMaterial({ color: '#05080f', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      const parkedWheelGeo = regG(new THREE.CylinderGeometry(0.30, 0.30, 0.20, 8));
      parkedWheelGeo.rotateZ(Math.PI / 2);
      const parked = [
        [5096.0, -445.5, 0.42], [5098.8, -446.8, 0.42], [5101.6, -448.1, 0.42],
        [5068.5, -453.5, -0.78], [5070.8, -455.8, -0.78], [5073.2, -458.0, -0.78],
      ];
      parked.forEach(([cx, cz, ry], idx) => {
        const cy = gyAt(cx, cz);
        const cg = new THREE.Group();
        cg.position.set(cx, cy, cz);
        cg.rotation.y = ry;
        const sh = new THREE.Mesh(regG(new THREE.PlaneGeometry(2.1, 4.35).rotateX(-Math.PI / 2)), matShadowParked);
        sh.position.y = 0.04;
        cg.add(sh);
        addBox(cg, 1.78, 0.62, 4.10, carMats[idx], 0, 0.58, 0);
        addBox(cg, 1.66, 0.18, 1.32, carMats[idx], 0, 0.88, 1.12);
        addBox(cg, 1.50, 0.52, 1.98, matGlass, 0, 1.12, -0.18);
        addBox(cg, 1.44, 0.08, 1.50, carMats[idx], 0, 1.40, -0.22);
        for (const [wx, wz] of [[-0.86, 1.24], [0.86, 1.24], [-0.86, -1.24], [0.86, -1.24]]) {
          const w = new THREE.Mesh(parkedWheelGeo, matTireParked);
          w.position.set(wx, 0.30, wz);
          cg.add(w);
        }
        for (const sx of [-0.62, 0.62]) {
          addBox(cg, 0.32, 0.14, 0.06, matHeadParked, sx, 0.62, 2.06);
          addBox(cg, 0.32, 0.14, 0.06, matTailParked, sx, 0.64, -2.06);
        }
        pg.add(cg);
      });
    }
  }

  const swappable = ['eglise-saint-sauveur', 'mairie-musee-sanguinet', 'pharmacie-sanguinet']
    .map(n => root.getObjectByName(n)).filter(Boolean);
  const merger = createStaticMerger(root, { exclude: swappable });
  const swapMergers = swappable.map(g => createStaticMerger(g));

  const updateLayout = () => {
    for (const item of anchoredGroups) {
      const ys = item.pts.map(([px, pz]) => sampleGroundYAt(px, pz));
      item.g.position.y = Math.min(...ys) + 0.04;
    }
    merger.run();
    swapMergers.forEach(m => m.run());
  };
  updateLayout();

  const setVisible = v => { root.visible = Boolean(v); };

  const dispose = () => {
    merger.dispose();
    swapMergers.forEach(m => m.dispose());
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return { root, updateLayout, setVisible, dispose };
}
