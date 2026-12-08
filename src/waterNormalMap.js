import * as THREE from 'three';

// 24 harmoniques périodiques à vecteurs d'onde entiers (kx, kz) -> raccord 100 % sans couture :
// houle de fetch + clapot de vent landais + rides moyennes + rides capillaires fines.
export const WATER_NORMAL_WAVES = [
  // Houles moyennes croisées
  [ 2,  1, 0.21, 0.4], [-1,  3, 0.19, 1.7], [ 3, -2, 0.17, 2.9], [-3, -1, 0.15, 4.1],
  // Clapot de vent
  [ 5,  2, 0.135, 0.8], [-4,  5, 0.125, 2.2], [ 6, -4, 0.115, 3.6], [-6, -3, 0.105, 5.0],
  [ 2,  7, 0.095, 1.3], [-7,  2, 0.090, 4.5], [ 8,  5, 0.082, 2.6], [-5, -8, 0.078, 0.2],
  // Rides intermédiaires nerveuses
  [11,  4, 0.064, 1.9], [-9, 10, 0.060, 3.3], [13, -7, 0.055, 4.8], [-12, -9, 0.050, 0.7],
  [16,  9, 0.044, 2.4], [-15, 13, 0.040, 5.4], [19, -11, 0.036, 1.1], [-18, -14, 0.032, 3.9],
  // Rides capillaires fines (scintillement de surface sans aspect huileux)
  [23,  8, 0.026, 0.5], [-21, 17, 0.024, 2.8], [27, -15, 0.021, 4.2], [-29, -19, 0.018, 5.7],
];

/**
 * Génère le buffer RGBA d'une normal map d'eau périodique (encodage linéaire RGB = (nx, ny_up, nz) * 0.5 + 0.5).
 * Pré-calcule cos/sin en 1D par harmonique (addition d'angles) : aucune trigonométrie dans la boucle N×N (~15 ms en 512²).
 */
export function buildWaterNormalData(size = 512, { slopeScale = 0.34, trochoid = 0.34, waves = WATER_NORMAL_WAVES } = {}) {
  if (!Number.isInteger(size) || size < 4) {
    throw new RangeError(`Invalid water normal map size: ${size}`);
  }
  const data = new Uint8Array(size * size * 4);
  const TAU = Math.PI * 2;
  const invN = TAU / size;
  const wCount = waves.length;

  // Tables 1D pré-calculées : cos/sin(kx*u + ph) et cos/sin(kz*v)
  const cosU = new Float32Array(wCount * size);
  const sinU = new Float32Array(wCount * size);
  const cosV = new Float32Array(wCount * size);
  const sinV = new Float32Array(wCount * size);
  const ampKx = new Float32Array(wCount);
  const ampKz = new Float32Array(wCount);

  for (let i = 0; i < wCount; i++) {
    const [kx, kz, amp, ph] = waves[i];
    ampKx[i] = amp * kx;
    ampKz[i] = amp * kz;
    const base = i * size;
    for (let x = 0; x < size; x++) {
      const a = kx * (x * invN) + ph;
      cosU[base + x] = Math.cos(a);
      sinU[base + x] = Math.sin(a);
    }
    for (let y = 0; y < size; y++) {
      const b = kz * (y * invN);
      cosV[base + y] = Math.cos(b);
      sinV[base + y] = Math.sin(b);
    }
  }

  for (let y = 0; y < size; y++) {
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      let dhdu = 0;
      let dhdv = 0;
      for (let i = 0; i < wCount; i++) {
        const base = i * size;
        const cU = cosU[base + x], sU = sinU[base + x];
        const cV = cosV[base + y], sV = sinV[base + y];
        const cosT = cU * cV - sU * sV;
        const sinT = sU * cV + cU * sV;
        // Asymétrie trochoïdale au 1er ordre : cos(θ + a·sin θ) ≈ cos θ − a·sin²θ (crêtes nettes, creux doux)
        const c = cosT - trochoid * sinT * sinT;
        dhdu += ampKx[i] * c;
        dhdv += ampKz[i] * c;
      }
      const nx = -dhdu * slopeScale;
      const nz = -dhdv * slopeScale;
      const ny = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (rowOff + x) * 4;
      data[idx]     = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  return data;
}

let _waterNormalTex = null;

/**
 * Retourne la DataTexture 512×512 tuilable d'eau avec filtrage anisotrope (évite le floutage huileux rasant).
 */
export function getWaterNormalTexture(maxAnisotropy = 8) {
  const aniso = Math.max(1, Math.min(Number(maxAnisotropy) || 1, 16));
  if (_waterNormalTex) {
    if (aniso > _waterNormalTex.anisotropy) {
      _waterNormalTex.anisotropy = aniso;
      _waterNormalTex.needsUpdate = true;
    }
    return _waterNormalTex;
  }
  const N = 512;
  const data = buildWaterNormalData(N);
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = aniso;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  _waterNormalTex = tex;
  return tex;
}

export function disposeWaterNormalTexture() {
  if (_waterNormalTex) {
    _waterNormalTex.dispose();
    _waterNormalTex = null;
  }
}
