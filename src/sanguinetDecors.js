// Les 50 décors de Sanguinet (public/models/sanguinet/*.glb, générés par tools/build_sanguinet_decors.py).
// Même format que les monuments : un mesh par classe de matériau.
// Textures canvas partagées de src/landmarks.js, plus le granit et les inscriptions gravées définis ici.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { landmarkMaterials, getSharedDracoLoader, newCanvas, grey, mulberry, addNoise, blotches, toTexture } from './landmarks.js';
import { INSCRIPTIONS } from './sanguinetInscriptions.js';

const DIR = '/models/sanguinet/';
const loader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());
const cache = new Map();

const standard = extra => new THREE.MeshStandardMaterial({ flatShading: true, side: THREE.DoubleSide, ...extra });

// granit gris à grain visible (période 0,8 m)
const granite = () => {
  const N = 512, col = newCanvas(N), c = col.getContext('2d'), rnd = mulberry(1920);
  c.fillStyle = grey(222); c.fillRect(0, 0, N, N);
  for (let i = 0; i < 9000; i++) {
    const t = rnd();
    c.fillStyle = grey(t < 0.4 ? 110 + rnd() * 50 : t < 0.55 ? 55 + rnd() * 40 : 238 + rnd() * 17);
    c.beginPath();
    c.ellipse(rnd() * N, rnd() * N, 0.6 + rnd() * 2.2, 0.5 + rnd() * 1.5, rnd() * 3.14, 0, 6.29);
    c.fill();
  }
  blotches(col, 26, 30, 90, true, 0.08, 1921);
  addNoise(col, 30, 1922);
  const map = toTexture(col, 0.8, true);
  return standard({ vertexColors: true, roughness: 0.72, map, bumpMap: toTexture(col, 0.8, false), bumpScale: 0.35 });
};

// lettres dorées sur fond transparent ; canvas de 780 x 940 px pour un panneau de 0,78 x 0,94 m
const inscription = ({ size, gap, lines = [], pairs, title, align = 'center' }) => {
  const W = 780, H = 940, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.textBaseline = 'middle';
  const font = px => `${px}px "Times New Roman", Georgia, serif`;
  // gravure : ombre sombre décalée puis dorure
  const ink = (text, x, y) => {
    c.fillStyle = 'rgba(45,35,15,.85)'; c.fillText(text, x - 2, y - 2);
    c.fillStyle = '#d6ac4e'; c.fillText(text, x, y);
  };
  // petites capitales : initiale de chaque mot plus grande
  const smallCaps = (text, y, px) => {
    const parts = text.split(' ').flatMap((w, i) => [
      [(i ? ' ' : '') + w[0].toUpperCase(), px * 1.22], [w.slice(1).toUpperCase(), px],
    ]);
    const total = parts.reduce((sum, [t, p]) => { c.font = font(p); return sum + c.measureText(t).width; }, 0);
    const fit = Math.min(1, (W - 40) / total);
    let x = (W - total * fit) / 2;
    for (const [t, p] of parts) {
      c.font = font(p * fit); ink(t, x, y);
      x += c.measureText(t).width;
    }
  };
  const step = size * gap;
  if (pairs) {
    c.textAlign = 'center'; c.font = font(size * 2); ink(title, W / 2, 230);
    c.font = font(size);
    pairs.forEach(([a, b], i) => {
      c.textAlign = 'left'; ink(a, 60, 370 + i * step);
      c.textAlign = 'right'; ink(b, W - 60, 370 + i * step);
    });
  } else {
    const y0 = (H - (lines.length - 1) * step) / 2;
    lines.forEach((line, i) => {
      c.textAlign = 'left';
      if (align === 'left') { c.font = font(size); ink(line, 90, y0 + i * step); }
      else smallCaps(line, y0 + i * step, line === 'Sanguinet' || line === 'Morts' ? size * 1.2 : size);
    });
  }
  const map = new THREE.CanvasTexture(cv);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return standard({ map, transparent: true, forceSinglePass: true, depthWrite: false, roughness: 0.45, metalness: 0.25 });
};

let materialCache = null;
const decorMaterials = () => {
  materialCache ||= {
    ...landmarkMaterials(),
    granite: granite(),
    ...Object.fromEntries(Object.entries(INSCRIPTIONS).map(([name, spec]) => [name, inscription(spec)])),
  };
  return materialCache;
};

export const loadSanguinetManifest = () => fetch(`${DIR}manifest.json`).then(r => {
  if (!r.ok) throw new Error(`manifest : ${r.status}`);
  return r.json();
});

// Renvoie un THREE.Group prêt à placer (copie légère : géométries et matériaux partagés).
// 1 unité = 1 m, façade vers +Z, y = 0 au sol (à la surface de l'eau pour les objets du lac).
export const loadSanguinetDecor = async id => {
  if (!cache.has(id)) {
    const pending = fetch(`${DIR}${id}.glb`)
      .then(r => {
        if (!r.ok) throw new Error(`${id} : ${r.status}`);
        return r.arrayBuffer();
      })
      .then(buf => new Promise((res, rej) => loader.parse(buf, '', res, rej)))
      .then(gltf => {
        const mats = decorMaterials();
        const group = new THREE.Group();
        group.name = id;
        const meshes = [];
        gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
        for (const o of meshes) {
          const mesh = new THREE.Mesh(o.geometry, mats[o.name] || mats.misc);
          mesh.name = o.name;
          mesh.castShadow = o.name !== 'glass' && !o.name.startsWith('text_');
          mesh.receiveShadow = true;
          o.geometry.userData.shared = true;
          group.add(mesh);
        }
        return group;
      })
      .catch(e => {
        cache.delete(id);
        throw e;
      });
    cache.set(id, pending);
  }
  return (await cache.get(id)).clone();
};
