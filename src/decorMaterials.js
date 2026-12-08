// Matériaux des décors 3D (public/models/*.glb) : ces petits modèles n'ont ni UV ni matériaux séparés
// (une seule teinte par sommet), donc la texture est projetée en « triplanaire » dans le shader, dans l'espace du modèle,
// et se multiplie à la teinte : bois veiné, béton, enrochement, métal brossé/rouillé, tissu tissé, feuillage, plastique.
// Chaque catégorie a sa texture (générée en canvas, aucun fichier image) et son jeu rugosité/métal.
import * as THREE from 'three';
import { addNoise, blotches, grey, mulberry, newCanvas, slabMaps, toTexture, woodMaps } from './landmarks.js';

const metalMaps = () => {
  const N = 512, col = newCanvas(N), c = col.getContext('2d'), rnd = mulberry(909);
  c.fillStyle = grey(215); c.fillRect(0, 0, N, N);
  for (let x = 0; x < N; x++) {                               // stries de brossage verticales
    c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + rnd() * 0.07})`;
    c.fillRect(x, 0, 1, N);
  }
  blotches(col, 26, 18, 70, true, 0.22, 21);                  // rouille et salissures
  blotches(col, 14, 14, 50, false, 0.10, 22);
  addNoise(col, 26, 23);
  return { col, period: 1.0 };
};

const fabricMaps = () => {
  const N = 256, col = newCanvas(N), c = col.getContext('2d'), rnd = mulberry(515);
  c.fillStyle = grey(228); c.fillRect(0, 0, N, N);
  for (let i = 0; i < N; i += 4) {                            // trame et chaîne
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
  blotches(col, 90, 6, 26, true, 0.30, 41);                   // feuilles / aiguilles en grappes
  blotches(col, 70, 6, 22, false, 0.22, 42);
  blotches(col, 20, 40, 100, true, 0.12, 43);
  addNoise(col, 40, 44);
  return { col, period: 1.5 };
};

const rubbleMaps = () => {
  const N = 512, col = newCanvas(N), c = col.getContext('2d'), rnd = mulberry(707);
  c.fillStyle = grey(95); c.fillRect(0, 0, N, N);
  for (let k = 0; k < 120; k++) {                              // blocs irréguliers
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

// nom du modèle -> catégorie
const CATEGORIES = [
  ['beacon', /feu_de_port/],
  ['rock', /digue_enrochement/],
  ['concrete', /quai_beton|jetee_beton|cale_mise/],
  ['metal', /lampadaire|borne_incendie|borne_services|echelle|remorque|chandelle|rack_velos|poubelle|douche|filet_volley/],
  ['fabric', /parasol|serviette|drapeau|ballon/],
  ['plastic', /bouee|corps_mort|cordon/],
  ['foliage', /pin_maritime|chene|peuplier|ajonc|fougere|roseaux|jonc|sagittaire|lobelie|isoete|littorelle|characee|lagarosiphon|pelouse|cresson/],
  ['wood', /banc|ponton|passerelle|palissade|lisse|ganivelle|piquet|pieu|bitte|borne_bois|table_pique|transat|bain_de_soleil|cabine|poste_secours|panneau|souche|tronc|pirogue|mobil_home/],
];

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

export const decorCategory = name => {
  for (const [cat, re] of CATEGORIES) if (re.test(name)) return cat;
  return null;
};

// Renvoie { forModel(name), setTime(sec), dispose() } ; `base` est le matériau commun d'origine (repli).
export function createDecorMaterials(base) {
  const tslMod = globalThis.__LAKE_TSL__;
  if (tslMod?.createDecorNodeMaterials) {
    return tslMod.createDecorNodeMaterials(base);
  }
  const cache = new Map();
  const ownedTextures = [];
  const uTimeShared = { value: 0 };

  const make = cat => {
    const spec = SPEC[cat];
    const m = base.clone();
    m.roughness = spec.roughness ?? base.roughness;
    m.metalness = spec.metalness ?? base.metalness;
    if (spec.frontOnly) m.side = THREE.FrontSide;

    const swayAmp = spec.sway || 0;
    const aoH = spec.aoH || 0.7;
    const aoAmt = spec.aoAmt || 0.18;
    const roughVar = spec.roughVar || 0;

    if (spec.maps) {
      const { col, period } = spec.maps();
      const tex = toTexture(col, period, true);
      ownedTextures.push(tex);
      const uniforms = {
        uDetail: { value: tex },
        uScale: { value: 1 / period },
        uGain: { value: spec.gain },
        uStrength: { value: spec.strength },
        uTime: uTimeShared,
        uSway: { value: swayAmp },
        uAoH: { value: aoH },
        uAoAmt: { value: aoAmt },
        uRoughVar: { value: roughVar },
      };
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nuniform float uTime, uSway;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
vObjP = position;
if (uSway > 0.001 && position.y > 0.35) {
  vec4 wOrig = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  #ifdef USE_INSTANCING
    wOrig = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  #endif
  float ph = wOrig.x * 0.17 + wOrig.z * 0.23 + uTime * 1.45;
  float hFac = min((position.y - 0.35) * 0.35, 1.6);
  transformed.x += sin(ph) * uSway * hFac;
  transformed.z += cos(ph * 0.83) * uSway * 0.7 * hFac;
}`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nuniform sampler2D uDetail;\nuniform float uScale, uGain, uStrength, uAoH, uAoAmt, uRoughVar;')
          .replace('#include <color_fragment>', `#include <color_fragment>
float _decorDetailLum = 0.5;
{
  vec3 an = abs(normalize(cross(dFdx(vObjP), dFdy(vObjP))));
  an = pow(an, vec3(4.0)); an /= (an.x + an.y + an.z + 1e-5);
  vec3 tx = texture2D(uDetail, vObjP.zy * uScale).rgb * an.x
          + texture2D(uDetail, vObjP.xz * uScale).rgb * an.y
          + texture2D(uDetail, vObjP.xy * uScale).rgb * an.z;
  _decorDetailLum = dot(tx, vec3(0.30, 0.59, 0.11));
  float contactAO = mix(1.0 - uAoAmt, 1.04, smoothstep(0.0, uAoH, max(vObjP.y, 0.0)));
  diffuseColor.rgb *= mix(vec3(1.0), tx * uGain, uStrength) * contactAO;
}`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (0.5 - _decorDetailLum) * uRoughVar, 0.14, 0.98);`);
      };
      m.customProgramCacheKey = () => 'decor-triplanar';
    } else if (spec.wetBase || spec.emissivePulse) {
      const uniforms = { uTime: uTimeShared, uWetBase: { value: spec.wetBase ? 1 : 0 }, uBeacon: { value: spec.emissivePulse ? 1 : 0 } };
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vObjP;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nuniform float uTime, uWetBase, uBeacon;')
          .replace('#include <color_fragment>', `#include <color_fragment>
if (uWetBase > 0.5) {
  float wet = 1.0 - smoothstep(0.0, 0.24, max(vObjP.y, 0.0));
  diffuseColor.rgb *= mix(1.0, 0.72, wet);
}`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uBeacon > 0.5 && vObjP.y > 1.8) {
  float pulse = 0.55 + 0.45 * sin(uTime * 2.6);
  totalEmissiveRadiance += diffuseColor.rgb * (1.25 * pulse);
}`);
      };
      m.customProgramCacheKey = () => 'decor-plastic';
    }
    return m;
  };
  return {
    forModel(name) {
      const cat = decorCategory(name);
      if (!cat) return base;
      if (!cache.has(cat)) cache.set(cat, make(cat));
      return cache.get(cat);
    },
    setTime(sec) {
      uTimeShared.value = sec;
    },
    dispose() {
      for (const tex of ownedTextures) tex.dispose();
      ownedTextures.length = 0;
      for (const m of cache.values()) { m.map?.dispose?.(); m.dispose(); }
      cache.clear();
    },
  };
}
