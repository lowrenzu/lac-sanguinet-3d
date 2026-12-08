// Inspecteur UV pour la Bibliothèque 3D :
// - Texture damier UV calibrée procédurale (grille 8×8 A1..H8 + repères +U/+V)
// - Application non-destructive sur un modèle 3D (avec restauration des matériaux)
// - Rendu 2D de la carte UV (filaire coloré par sens normal/inversé + fond damier ou texture diffuse)
import * as THREE from 'three';
import { analyzeGeometryUVs, aggregateAssetUVStats } from './uvAnalysis.js';

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const QUAD_TINTS = [
  ['#253447', '#324861'], // haut-gauche (bleu ardoise)
  ['#243d39', '#31544e'], // haut-droite (émeraude doux)
  ['#3d3324', '#544630'], // bas-gauche (ambre sable)
  ['#372b42', '#4c3b5b'], // bas-droite (prune doux)
];

let cachedCheckerCanvas = null;
let cachedCheckerTex = null;

export function createUvCheckerCanvas(size = 512) {
  if (cachedCheckerCanvas && cachedCheckerCanvas.width === size) return cachedCheckerCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cells = 8;
  const step = size / cells;

  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const q = (row >= 4 ? 2 : 0) + (col >= 4 ? 1 : 0);
      const isAlt = (row + col) % 2 === 1;
      ctx.fillStyle = QUAD_TINTS[q][isAlt ? 1 : 0];
      ctx.fillRect(col * step, row * step, step, step);

      // Sous-grille 2×2 fine dans chaque case
      const half = step * 0.5;
      ctx.fillStyle = isAlt ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(col * step, row * step, half, half);
      ctx.fillRect(col * step + half, row * step + half, half, half);

      // Filet fin de cellule
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(col * step + 0.5, row * step + 0.5, step - 1, step - 1);

      // Étiquette A1..H8
      ctx.fillStyle = 'rgba(243,246,250,0.82)';
      ctx.font = `500 ${Math.round(step * 0.28)}px ui-monospace, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${COLS[col]}${cells - row}`, col * step + step * 0.5, row * step + step * 0.5);
    }
  }

  // Cadre UV [0..1] et flèches d'orientation +U (rouge) / +V (vert)
  ctx.strokeStyle = 'rgba(125,196,242,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, size - 3, size - 3);

  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(14, size - 14);
  ctx.lineTo(size * 0.24, size - 14);
  ctx.stroke();

  ctx.strokeStyle = '#5fd3a0';
  ctx.beginPath();
  ctx.moveTo(14, size - 14);
  ctx.lineTo(14, size * 0.76);
  ctx.stroke();

  ctx.fillStyle = '#ff8a8a';
  ctx.font = '600 13px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('+U', size * 0.25, size - 14);
  ctx.fillStyle = '#7ce2b6';
  ctx.fillText('+V', 20, size * 0.77);

  if (size === 512) cachedCheckerCanvas = canvas;
  return canvas;
}

export function getUvCheckerTexture(repeat = 1) {
  if (!cachedCheckerTex) {
    const canvas = createUvCheckerCanvas(512);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    cachedCheckerTex = tex;
  }
  cachedCheckerTex.repeat.set(repeat, repeat);
  return cachedCheckerTex;
}

function isDrawableImage(img) {
  if (!img) return false;
  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) return img.complete && img.naturalWidth > 0;
  if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) return img.width > 0;
  if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) return img.width > 0;
  return false;
}

/**
 * Inspecte tous les meshes d'un groupe 3D et retourne les stats agrégées + la première texture diffuse.
 */
export function inspectAssetUVs(root, channel = 'uv') {
  const perMesh = [];
  let firstAlbedoImage = null;
  let firstAlbedoFlipY = true;
  if (!root) return { stats: aggregateAssetUVStats([]), firstAlbedoImage: null, firstAlbedoFlipY: true };

  root.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    perMesh.push(analyzeGeometryUVs(obj.geometry, channel));
    if (!firstAlbedoImage) {
      const orig = obj.userData.__origMaterial || obj.material;
      const mats = Array.isArray(orig) ? orig : [orig];
      for (const m of mats) {
        if (isDrawableImage(m?.map?.image)) {
          firstAlbedoImage = m.map.image;
          firstAlbedoFlipY = m.map.flipY !== false;
          break;
        }
      }
    }
  });

  return {
    stats: aggregateAssetUVStats(perMesh),
    firstAlbedoImage,
    firstAlbedoFlipY,
  };
}

/**
 * Active ou désactive le matériau damier UV sur un modèle sans perdre ses matériaux d'origine.
 */
export function applyUvCheckerOverlay(root, enabled, { repeat = 1, wireframe = false, channel = 'uv' } = {}) {
  if (!root) return;
  const tex = enabled ? getUvCheckerTexture(repeat) : null;

  root.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    if (enabled) {
      if (!obj.userData.__origMaterial) {
        obj.userData.__origMaterial = obj.material;
      }
      const orig = obj.userData.__origMaterial;
      const firstOrig = Array.isArray(orig) ? orig[0] : orig;
      const side = firstOrig?.side ?? THREE.FrontSide;
      const hasUvAttr = Boolean(obj.geometry.attributes?.[channel]);

      let mat = obj.userData.__uvCheckerMat;
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.72,
          metalness: 0.04,
        });
        obj.userData.__uvCheckerMat = mat;
      }
      mat.map = hasUvAttr ? tex : null;
      mat.color.setHex(hasUvAttr ? 0xffffff : 0xc85555);
      mat.side = side;
      mat.wireframe = Boolean(wireframe);
      if (mat.map && 'channel' in mat.map) {
        mat.map.channel = channel === 'uv1' ? 1 : 0;
      }
      mat.needsUpdate = true;
      obj.material = mat;
    } else if (obj.userData.__origMaterial) {
      obj.material = obj.userData.__origMaterial;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && 'wireframe' in m) m.wireframe = Boolean(wireframe);
      }
    }
  });
}

/**
 * Dessine la carte UV 2D (filaire triangulaire + fond damier ou texture diffuse + cadre [0..1]).
 */
export function renderUvLayoutCanvas(canvas, root, {
  channel = 'uv',
  backdrop = 'checker', // 'checker' | 'texture' | 'dark'
  fitMode = 'unit',     // 'unit' ([0..1]) | 'auto' (englobant complet)
  albedoImage = null,
  albedoFlipY = true,
  stats = null,
} = {}) {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssSize = canvas.clientWidth || 184;
  const px = Math.max(160, Math.round(cssSize * dpr));
  if (canvas.width !== px || canvas.height !== px) {
    canvas.width = px;
    canvas.height = px;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, px, px);

  // Fond sombre studio
  ctx.fillStyle = '#090e16';
  ctx.fillRect(0, 0, px, px);

  const pad = Math.round(px * 0.06);
  const plot = px - pad * 2;

  // Déterminer la fenêtre UV affichée
  let minU = 0, maxU = 1, minV = 0, maxV = 1;
  if (fitMode === 'auto' && stats && stats.hasChannel) {
    const u0 = Math.min(0, stats.minU);
    const u1 = Math.max(1, stats.maxU);
    const v0 = Math.min(0, stats.minV);
    const v1 = Math.max(1, stats.maxV);
    const span = Math.max(1, u1 - u0, v1 - v0);
    minU = u0;
    maxU = u0 + span;
    minV = v0;
    maxV = v0 + span;
  }

  const mapU = u => pad + ((u - minU) / (maxU - minU)) * plot;
  const mapV = v => pad + (1 - (v - minV) / (maxV - minV)) * plot;

  // Dessiner l'arrière-plan dans le carré [0..1]
  const x0 = mapU(0), x1 = mapU(1);
  const y0 = mapV(1), y1 = mapV(0);
  const uw = x1 - x0, uh = y1 - y0;

  if (backdrop === 'texture' && albedoImage) {
    ctx.save();
    ctx.globalAlpha = 0.72;
    try {
      if (!albedoFlipY) {
        ctx.translate(x0, y0 + uh);
        ctx.scale(1, -1);
        ctx.drawImage(albedoImage, 0, 0, uw, uh);
      } else {
        ctx.drawImage(albedoImage, x0, y0, uw, uh);
      }
    } catch {}
    ctx.restore();
  } else if (backdrop === 'checker') {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.drawImage(createUvCheckerCanvas(512), x0, y0, uw, uh);
    ctx.restore();
  }

  // Grille fine si on zoome au-delà de [0..1]
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = Math.max(1, dpr * 0.6);
  for (let i = Math.ceil(minU); i <= Math.floor(maxU); i++) {
    const gx = mapU(i);
    ctx.beginPath(); ctx.moveTo(gx, pad); ctx.lineTo(gx, pad + plot); ctx.stroke();
  }
  for (let j = Math.ceil(minV); j <= Math.floor(maxV); j++) {
    const gy = mapV(j);
    ctx.beginPath(); ctx.moveTo(pad, gy); ctx.lineTo(pad + plot, gy); ctx.stroke();
  }

  // Dessiner le filaire UV des triangles (échantillonnage intelligent si > 25 000 tris pour garder 60 fps)
  if (root) {
    let totalTris = 0;
    root.traverse(o => {
      if (!o.isMesh || !o.geometry?.attributes?.[channel]) return;
      const idx = o.geometry.index;
      totalTris += idx ? Math.floor(idx.count / 3) : Math.floor(o.geometry.attributes[channel].count / 3);
    });
    const stride = Math.max(1, Math.ceil(totalTris / 22000));

    ctx.lineWidth = Math.max(0.75, dpr * 0.55);
    const normalPath = new Path2D();
    const flippedPath = new Path2D();

    root.traverse(o => {
      if (!o.isMesh || !o.geometry?.attributes?.[channel]) return;
      const uvAttr = o.geometry.attributes[channel];
      const uvArr = uvAttr.array;
      const idx = o.geometry.index?.array;
      const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(uvAttr.count / 3);

      for (let t = 0; t < triCount; t += stride) {
        const i0 = idx ? idx[t * 3] : t * 3;
        const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
        const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
        const u0 = uvArr[i0 * 2], v0 = uvArr[i0 * 2 + 1];
        const u1 = uvArr[i1 * 2], v1 = uvArr[i1 * 2 + 1];
        const u2 = uvArr[i2 * 2], v2 = uvArr[i2 * 2 + 1];
        if (!Number.isFinite(u0) || !Number.isFinite(u1) || !Number.isFinite(u2)) continue;

        const signed = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
        const target = signed < -1e-9 ? flippedPath : normalPath;
        const ax = mapU(u0), ay = mapV(v0);
        const bx = mapU(u1), by = mapV(v1);
        const cx = mapU(u2), cy = mapV(v2);
        target.moveTo(ax, ay);
        target.lineTo(bx, by);
        target.lineTo(cx, cy);
        target.closePath();
      }
    });

    ctx.strokeStyle = 'rgba(136, 212, 255, 0.72)';
    ctx.stroke(normalPath);
    ctx.strokeStyle = 'rgba(244, 179, 98, 0.80)';
    ctx.stroke(flippedPath);
  }

  // Cadre [0..1] principal mis en valeur
  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = Math.max(1.2, dpr);
  ctx.strokeRect(x0, y0, uw, uh);

  // Étiquettes 0,0 et 1,1
  ctx.fillStyle = 'rgba(226,233,242,0.72)';
  ctx.font = `${Math.round(9.5 * dpr)}px ui-monospace, Consolas, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('0,1', x0 + 3 * dpr, y0 + 2 * dpr);
  ctx.textBaseline = 'bottom';
  ctx.fillText('0,0', x0 + 3 * dpr, y1 - 2 * dpr);
  ctx.textAlign = 'right';
  ctx.fillText('1,0', x1 - 3 * dpr, y1 - 2 * dpr);

  if (stats && !stats.hasChannel) {
    ctx.fillStyle = 'rgba(240, 118, 118, 0.9)';
    ctx.font = `${Math.round(11 * dpr)}px "IBM Plex Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Aucun canal ${channel.toUpperCase()}`, px * 0.5, px * 0.5);
  }
}
