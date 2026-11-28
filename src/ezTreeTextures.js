// Chargeur ultra-léger des textures EZ-Tree (uniquement pin maritime & chêne en WebP 512 px ≈ 90 Ko,
// au lieu des 4 Mo de textures 1K PNG/JPG de toutes les essences embarquées dans build/ez-tree.es.js).
import * as THREE from 'three';
import pineBarkUrl from './assets/eztree/pine_bark.webp';
import oakBarkUrl from './assets/eztree/oak_bark.webp';
import pineLeafUrl from './assets/eztree/pine_leaf.webp';
import oakLeafUrl from './assets/eztree/oak_leaf.webp';

const loader = new THREE.TextureLoader();
const cache = new Map();

const loadTex = (url, srgb = true, repeat = false) => {
  const key = `${url}|${srgb}|${repeat}`;
  if (cache.has(key)) return cache.get(key);
  const t = loader.load(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set(key, t);
  return t;
};

export function getBarkTexture(barkType, fileType, scale = { x: 1, y: 1 }) {
  if (fileType !== 'color') return null;
  const url = barkType === 'pine' ? pineBarkUrl : oakBarkUrl;
  const t = loadTex(url, true, true);
  t.repeat.set(scale.x || 1, 1 / (scale.y || 1));
  return t;
}

export function getLeafTexture(leafType) {
  const url = leafType === 'pine' ? pineLeafUrl : oakLeafUrl;
  return loadTex(url, true, false);
}
