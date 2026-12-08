// Version TSL (WebGPU + repli WebGL2) des matériaux triplanaires des 92 décors procéduraux (sans UV).
import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, uniform, texture, time,
  positionGeometry, positionLocal, positionWorld, normalGeometry,
  abs, max, min, mix, clamp, dot, pow, sin, cos, smoothstep, step,
} from 'three/tsl';
import { addNoise, blotches, grey, mulberry, newCanvas, slabMaps, toTexture, woodMaps } from '../landmarks.js';
import { decorCategory } from '../decorMaterials.js';

const metalMaps = () => {
  const N = 512, col = newCanvas(N), c = col.getContext('2d'), rnd = mulberry(909);
  c.fillStyle = grey(215); c.fillRect(0, 0, N, N);
  for (let x = 0; x < N; x++) {
    c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + rnd() * 0.07})`;
    c.fillRect(x, 0, 1, N);
  }
  blotches(col, 26, 18, 70, true, 0.22, 21);
  blotches(col, 14, 14, 50, false, 0.10, 22);
  addNoise(col, 26, 23);
  return { col, period: 1.0 };
};

const fabricMaps = () => {
  const N = 256, col = newCanvas(N), c = col.getContext('2d'), rnd = mulberry(515);
  c.fillStyle = grey(228); c.fillRect(0, 0, N, N);
  for (let i = 0; i < N; i += 4) {
    c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(i, 0, 1, N); c.fillRect(0, i, N, 1);
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(i + 2, 0, 1, N);
  }
  blotches(col, 14, 24, 60, true, 0.07, 31);
  addNoise(col, 16, 32);
  return { col, period: 0.25 };
};

const foliageMaps = () => {
  const N = 512, col = newCanvas(N), c = col.getContext('2d');
  c.fillStyle = grey(210); c.fillRect(0, 0, N, N);
  blotches(col, 90, 6, 26, true, 0.30, 41);
  blotches(col, 70, 6, 22, false, 0.22, 42);
  blotches(col, 20, 40, 100, true, 0.12, 43);
  addNoise(col, 40, 44);
  return { col, period: 1.5 };
};

const rubbleMaps = () => {
  const N = 512, col = newCanvas(N), c = col.getContext('2d'), rnd = mulberry(707);
  c.fillStyle = grey(95); c.fillRect(0, 0, N, N);
  for (let k = 0; k < 120; k++) {
    const x = rnd() * N, y = rnd() * N, rx = 18 + rnd() * 40, ry = 14 + rnd() * 30, rot = rnd() * Math.PI;
    const tone = 150 + rnd() * 90;
    for (const dx of [-N, 0, N]) {
      for (const dy of [-N, 0, N]) {
        c.beginPath(); c.ellipse(x + dx, y + dy, rx, ry, rot, 0, 2 * Math.PI);
        c.fillStyle = grey(tone); c.fill();
      }
    }
  }
  blotches(col, 40, 20, 80, true, 0.14, 51);
  addNoise(col, 40, 52);
  return { col, period: 2.0 };
};

const SPEC = {
  wood: { maps: () => woodMaps(1.0, 91), gain: 1.18, strength: 0.9, roughness: 0.86, aoH: 0.75, aoAmt: 0.24, roughVar: 0.26 },
  concrete: { maps: () => slabMaps(4, 3, 111), gain: 1.15, strength: 0.9, roughness: 0.92, frontOnly: true, aoH: 0.9, aoAmt: 0.26, roughVar: 0.22 },
  rock: { maps: rubbleMaps, gain: 1.45, strength: 1.0, roughness: 0.94, frontOnly: true, aoH: 0.8, aoAmt: 0.30, roughVar: 0.30 },
  metal: { maps: metalMaps, gain: 1.1, strength: 0.75, roughness: 0.42, metalness: 0.48, frontOnly: true, aoH: 0.6, aoAmt: 0.18, roughVar: 0.28 },
  fabric: { maps: fabricMaps, gain: 1.1, strength: 0.6, roughness: 0.85, sway: 0.045, aoH: 0.5, aoAmt: 0.14, roughVar: 0.12 },
  foliage: { maps: foliageMaps, gain: 1.15, strength: 0.6, roughness: 0.88, sway: 0.065, aoH: 1.4, aoAmt: 0.28, roughVar: 0.18 },
  plastic: { roughness: 0.28, metalness: 0.05, frontOnly: true, wetBase: true },
  beacon: { roughness: 0.32, metalness: 0.35, frontOnly: true, emissivePulse: true },
};

export function createDecorNodeMaterials(base = null, { maxAniso = 8 } = {}) {
  const cache = new Map();
  const ownedTextures = [];
  const uTimeShared = uniform(0);

  const fallbackBase = base || new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const make = cat => {
    const spec = SPEC[cat];
    const m = new THREE.MeshStandardNodeMaterial({
      color: fallbackBase.color ? fallbackBase.color.clone() : new THREE.Color('#ffffff'),
      vertexColors: Boolean(fallbackBase.vertexColors ?? true),
      roughness: spec.roughness ?? fallbackBase.roughness ?? 0.85,
      metalness: spec.metalness ?? fallbackBase.metalness ?? 0.05,
      side: spec.frontOnly ? THREE.FrontSide : (fallbackBase.side ?? THREE.DoubleSide),
    });
    m.userData.shared = true;

    const swayAmp = spec.sway || 0;
    const aoH = spec.aoH || 0.7;
    const aoAmt = spec.aoAmt || 0.18;
    const roughVar = spec.roughVar || 0;

    if (spec.maps) {
      const { col, period } = spec.maps();
      const tex = toTexture(col, period, true);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = Math.min(8, maxAniso);
      tex.needsUpdate = true;
      ownedTextures.push(tex);

      const tDetail = texture(tex);
      const scaleF = float(1 / period);
      const gainF = float(spec.gain);
      const strF = float(spec.strength);
      const baseRoughF = float(m.roughness);
      const roughVarF = float(roughVar);
      const aoHF = float(aoH);
      const aoAmtF = float(aoAmt);

      const triDetailSample = Fn(() => {
        const anRaw = pow(abs(normalGeometry), vec3(4.0));
        const anSum = anRaw.x.add(anRaw.y).add(anRaw.z).add(1e-5);
        const an = anRaw.div(anSum);
        const txX = tDetail.sample(positionGeometry.zy.mul(scaleF)).rgb.mul(an.x);
        const txY = tDetail.sample(positionGeometry.xz.mul(scaleF)).rgb.mul(an.y);
        const txZ = tDetail.sample(positionGeometry.xy.mul(scaleF)).rgb.mul(an.z);
        return txX.add(txY).add(txZ);
      });

      m.colorNode = Fn(() => {
        const tx = triDetailSample();
        const contactAO = mix(float(1.0).sub(aoAmtF), float(1.04), smoothstep(0.0, aoHF, max(positionGeometry.y, 0.0)));
        return mix(vec3(1.0), tx.mul(gainF), strF).mul(contactAO);
      })();

      m.roughnessNode = Fn(() => {
        const tx = triDetailSample();
        const lum = dot(tx, vec3(0.30, 0.59, 0.11));
        return clamp(baseRoughF.add(float(0.5).sub(lum).mul(roughVarF)), 0.14, 0.98);
      })();

      if (swayAmp > 0.001) {
        const ampF = float(swayAmp);
        m.positionNode = Fn(() => {
          const p = positionLocal.toVar();
          const gy = positionGeometry.y;
          const active = step(0.35, gy);
          const ph = positionWorld.x.mul(0.17).add(positionWorld.z.mul(0.23)).add(uTimeShared.mul(1.45));
          const hFac = min(max(gy.sub(0.35), 0.0).mul(0.35), 1.6);
          const dx = sin(ph).mul(ampF).mul(hFac).mul(active);
          const dz = cos(ph.mul(0.83)).mul(ampF).mul(0.7).mul(hFac).mul(active);
          return p.add(vec3(dx, 0.0, dz));
        })();
      }
    } else if (spec.wetBase || spec.emissivePulse) {
      if (spec.wetBase) {
        m.colorNode = Fn(() => {
          const wet = float(1.0).sub(smoothstep(0.0, 0.24, max(positionGeometry.y, 0.0)));
          return vec3(mix(1.0, 0.72, wet));
        })();
      }
      if (spec.emissivePulse) {
        m.emissiveNode = Fn(() => {
          const hi = step(1.8, positionGeometry.y);
          const pulse = float(0.55).add(sin(uTimeShared.mul(2.6)).mul(0.45));
          return vec3(1.0, 0.78, 0.35).mul(pulse.mul(1.25).mul(hi));
        })();
      }
    }

    return m;
  };

  return {
    forModel(name) {
      const cat = decorCategory(name);
      if (!cat) return fallbackBase;
      if (!cache.has(cat)) cache.set(cat, make(cat));
      return cache.get(cat);
    },
    setTime(sec) {
      uTimeShared.value = sec;
    },
    dispose() {
      for (const tex of ownedTextures) tex.dispose();
      ownedTextures.length = 0;
      for (const m of cache.values()) m.dispose?.();
      cache.clear();
    },
  };
}

let sharedDecorNodes = null;
export function getSharedDecorNodeMats(maxAniso = 8) {
  if (!sharedDecorNodes) sharedDecorNodes = createDecorNodeMaterials(null, { maxAniso });
  return sharedDecorNodes;
}

export function upgradeDecorMeshesToTSL(root, stem, maxAniso = 8) {
  const cat = decorCategory(stem || '');
  if (!cat || !root) return false;
  const nodeMat = getSharedDecorNodeMats(maxAniso).forModel(stem);
  let upgraded = false;
  root.traverse(o => {
    if (!o.isMesh) return;
    const hasEmbeddedTex = Array.isArray(o.material)
      ? o.material.some(m => Boolean(m?.map))
      : Boolean(o.material?.map);
    if (hasEmbeddedTex) return;
    if (!o.userData.stdExportMat) o.userData.stdExportMat = o.material;
    o.material = nodeMat;
    upgraded = true;
  });
  return upgraded;
}

export async function withRestoredStdMaterials(root, fn) {
  const swapped = [];
  if (root) {
    root.traverse(o => {
      if (o.isMesh && o.userData?.stdExportMat) {
        swapped.push([o, o.material]);
        o.material = o.userData.stdExportMat;
      }
    });
  }
  try {
    return await fn();
  } finally {
    for (const [o, nodeMat] of swapped) o.material = nodeMat;
  }
}
