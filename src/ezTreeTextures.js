// Chargeur ultra-léger des textures EZ-Tree (uniquement pin maritime & chêne en WebP 512 px ≈ 90 Ko,
// au lieu des 4 Mo de textures 1K PNG/JPG de toutes les essences embarquées dans build/ez-tree.es.js).
import * as THREE from 'three';
import pineBarkUrl from './assets/eztree/pine_bark.webp';
import oakBarkUrl from './assets/eztree/oak_bark.webp';
import pineLeafUrl from './assets/eztree/pine_leaf.webp';
import oakLeafUrl from './assets/eztree/oak_leaf.webp';

const loader = new THREE.TextureLoader();
const baseCache = new Map();
const variantCache = new Map();

const loadBase = (url, srgb = true, repeat = false) => {
  const key = `${url}|${srgb}|${repeat}`;
  if (baseCache.has(key)) return baseCache.get(key);
  const t = loader.load(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData = { ...t.userData, shared: true };
  baseCache.set(key, t);
  return t;
};

export function getBarkTexture(barkType, fileType, scale = { x: 1, y: 1 }) {
  if (fileType !== 'color') return null;
  const url = barkType === 'pine' ? pineBarkUrl : oakBarkUrl;
  const rx = scale?.x || 1;
  const ry = 1 / (scale?.y || 1);
  const vKey = `${url}|${rx.toFixed(4)}|${ry.toFixed(4)}`;
  if (variantCache.has(vKey)) return variantCache.get(vKey);
  const base = loadBase(url, true, true);
  let t;
  if (!base.userData._repeatLocked) {
    base.repeat.set(rx, ry);
    base.userData._repeatLocked = true;
    t = base;
  } else {
    t = base.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    t.userData = { ...t.userData, shared: true };
  }
  variantCache.set(vKey, t);
  return t;
}

export function getLeafTexture(leafType) {
  const url = leafType === 'pine' ? pineLeafUrl : oakLeafUrl;
  return loadBase(url, true, false);
}

let cachedReedTex = null;
export function getReedTexture() {
  if (cachedReedTex) return cachedReedTex;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);
  let s = 777;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  // Lower olive-green sedge blades
  for (let i = 0; i < 28; i++) {
    const bx = 20 + rnd() * 216;
    const topX = bx + (rnd() - 0.5) * 85;
    const topY = 270 + rnd() * 140;
    ctx.strokeStyle = rnd() < 0.55 ? '#566d32' : '#73823d';
    ctx.lineWidth = 2.4 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(bx, 512);
    ctx.quadraticCurveTo((bx + topX) * 0.5, (512 + topY) * 0.5, topX, topY);
    ctx.stroke();
  }
  // Tall golden-straw Phragmites reed stalks + feathery beige plumes
  for (let i = 0; i < 48; i++) {
    const bx = 22 + rnd() * 212;
    const topX = bx + (rnd() - 0.5) * 60;
    const topY = 18 + rnd() * 145;
    const sh = rnd();
    ctx.strokeStyle = sh < 0.30 ? '#8c7a4e' : sh < 0.68 ? '#b39c68' : '#c6b17f';
    ctx.lineWidth = 2.0 + rnd() * 2.1;
    ctx.beginPath();
    ctx.moveTo(bx, 512);
    ctx.quadraticCurveTo((bx + topX) * 0.5 + (rnd() - 0.5) * 18, (512 + topY) * 0.5, topX, topY);
    ctx.stroke();
    if (rnd() < 0.72) {
      ctx.fillStyle = rnd() < 0.5 ? '#d4c398' : '#c0ab7c';
      ctx.beginPath();
      ctx.ellipse(topX, topY + 14, 5 + rnd() * 4.5, 19 + rnd() * 14, (topX - bx) * 0.004, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  cachedReedTex = tex;
  return tex;
}

let cachedBeachGrassTex = null;
export function getBeachGrassTexture() {
  if (cachedBeachGrassTex) return cachedBeachGrassTex;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  let s = 31415;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 44; i++) {
    const bx = 42 + rnd() * 172;
    const topX = bx + (rnd() - 0.5) * 120;
    const topY = 48 + rnd() * 125;
    const sh = rnd();
    ctx.strokeStyle = sh < 0.45 ? '#526b30' : sh < 0.78 ? '#72823c' : '#9c8b52';
    ctx.lineWidth = 2.4 + rnd() * 2.0;
    ctx.beginPath();
    ctx.moveTo(bx, 256);
    ctx.quadraticCurveTo((bx + topX) * 0.5, 190, topX, topY);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  cachedBeachGrassTex = tex;
  return tex;
}
