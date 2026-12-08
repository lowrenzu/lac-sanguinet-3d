// Chargeur KTX2 / Basis Universal partagé (singleton) avec repli automatique WebP/JPG.
// Bonnes pratiques threejs-asset-pipeline & threejs-performance :
// - UNE seule instance KTX2Loader par application, detectSupport(renderer) appelé UNE fois
// - Résolution pilotée par manifeste (src/ktx2Manifest.js) → zéro requête HTTP 404
// - Repli transparent vers TextureLoader (WebP/JPG) si GPU sans format compressé ou erreur transcodeur
// - Pré-mipmappé & compressé VRAM (BC1/ETC2 pour albedo, BC7/ASTC pour normal/rough/detail/NRH)
import * as THREE from 'three';
import { KTX2_AVAILABLE_URLS } from './ktx2Manifest.js';

const defaultTexLoader = new THREE.TextureLoader();

let sharedKtx2Loader = null;
let ktx2InitPromise = null;
let hardwareCompressionSupported = false;

const stats = {
  enabled: false,
  transcodedCount: 0,
  fallbackCount: 0,
  failedKtx2Count: 0,
  formats: '',
};

/**
 * Résout l'URL `.ktx2` correspondante si la texture figure dans le manifeste généré.
 * Retourne `null` si aucun `.ktx2` n'existe (évite toute requête 404 réseau).
 */
export function resolveKtx2Url(url, availableSet = KTX2_AVAILABLE_URLS) {
  if (typeof url !== 'string' || !url) return null;
  if (/\.ktx2(?:[?#].*)?$/i.test(url)) return url;
  const [clean, suffix = ''] = url.split(/(?=[?#])/);
  const webpKey = /\.(?:jpg|jpeg|png)$/i.test(clean)
    ? clean.replace(/\.(?:jpg|jpeg|png)$/i, '.webp')
    : clean;
  if (!availableSet || !availableSet.has(webpKey)) return null;
  return webpKey.replace(/\.webp$/i, '.ktx2') + suffix;
}

/**
 * Vérifie si le GPU supporte au moins un format de texture compressé matériel.
 * Sans support matériel, le transcodage KTX2 vers RGBA8 ne fait gagner aucune VRAM : on reste en WebP.
 */
export function hasHardwareCompressedTextureSupport(workerConfig) {
  if (!workerConfig || typeof workerConfig !== 'object') return false;
  return Boolean(
    workerConfig.astcSupported
    || workerConfig.bptcSupported
    || workerConfig.dxtSupported
    || workerConfig.etc2Supported
    || workerConfig.etc1Supported
    || workerConfig.pvrtcSupported,
  );
}

/**
 * Initialise le singleton KTX2Loader en asynchrone (import dynamique pour garder le bundle initial léger).
 * À appeler UNE fois juste après la création du renderer.
 */
export function initKTX2Loader(renderer, { transcoderPath = '/basis/', workerLimit = 2 } = {}) {
  if (sharedKtx2Loader) return Promise.resolve(sharedKtx2Loader);
  if (ktx2InitPromise) return ktx2InitPromise;
  if (!renderer) return Promise.resolve(null);
  // Diagnostic A/B : ?ktx2=0 désactive complètement le KTX2 (retour aux WebP d'origine)
  if (typeof location !== 'undefined' && /[?&]ktx2=0\b/.test(location.search)) return Promise.resolve(null);

  ktx2InitPromise = import('three/addons/loaders/KTX2Loader.js').then(({ KTX2Loader }) => {
    if (sharedKtx2Loader) return sharedKtx2Loader;
    const loader = new KTX2Loader();
    loader.setTranscoderPath(transcoderPath);
    loader.setWorkerLimit(workerLimit);
    loader.detectSupport(renderer);

    const cfg = loader.workerConfig || {};
    hardwareCompressionSupported = hasHardwareCompressedTextureSupport(cfg);
    stats.enabled = hardwareCompressionSupported;
    stats.formats = [
      cfg.astcSupported && 'ASTC',
      cfg.bptcSupported && 'BC7',
      cfg.dxtSupported && 'BC1/3',
      cfg.etc2Supported && 'ETC2',
      cfg.etc1Supported && 'ETC1',
      cfg.pvrtcSupported && 'PVRTC',
    ].filter(Boolean).join('/') || 'none';

    sharedKtx2Loader = loader;
    return sharedKtx2Loader;
  }).catch(() => {
    hardwareCompressionSupported = false;
    stats.enabled = false;
    return null;
  });

  return ktx2InitPromise;
}

export function getSharedKTX2Loader() {
  return sharedKtx2Loader;
}

export function isKtx2Ready() {
  return Boolean(sharedKtx2Loader && hardwareCompressionSupported);
}

export function getKtx2Stats() {
  return { ...stats };
}

function applyTextureParams(tex, {
  srgb = false,
  wrapS = THREE.RepeatWrapping,
  wrapT = THREE.RepeatWrapping,
  repeat = null,
  anisotropy = 8,
  isCompressed = false,
}) {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  if (Array.isArray(repeat) && repeat.length >= 2) {
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = anisotropy;
  if (isCompressed) {
    // KTX2 embarque déjà sa chaîne complète de mipmaps : pas de régénération GPU ni de flipY
    tex.generateMipmaps = false;
    tex.minFilter = tex.mipmaps && tex.mipmaps.length > 1
      ? THREE.LinearMipmapLinearFilter
      : THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
  } else {
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Charge une texture en KTX2 (compressée VRAM GPU) si disponible dans le manifeste et supportée,
 * avec repli transparent vers WebP/JPG via TextureLoader.
 */
export async function loadTextureAdaptive(url, {
  srgb = false,
  wrapS = THREE.RepeatWrapping,
  wrapT = THREE.RepeatWrapping,
  repeat = null,
  anisotropy = 8,
  fallbackUrl = null,
  loader = defaultTexLoader,
  preferKtx2 = true,
  availableSet = KTX2_AVAILABLE_URLS,
  ktx2Loader,
  ktx2Enabled,
} = {}) {
  let activeKtx2 = ktx2Loader;
  let activeEnabled = ktx2Enabled;
  if (activeKtx2 === undefined) {
    if (!sharedKtx2Loader && ktx2InitPromise) await ktx2InitPromise;
    activeKtx2 = sharedKtx2Loader;
    activeEnabled = activeEnabled ?? hardwareCompressionSupported;
  }
  const ktx2Url = (preferKtx2 && activeKtx2 && activeEnabled)
    ? resolveKtx2Url(url, availableSet)
    : null;

  if (ktx2Url) {
    try {
      const tex = await activeKtx2.loadAsync(ktx2Url);
      stats.transcodedCount++;
      return applyTextureParams(tex, { srgb, wrapS, wrapT, repeat, anisotropy, isCompressed: true });
    } catch {
      stats.failedKtx2Count++;
    }
  }

  let tex;
  try {
    tex = await loader.loadAsync(url);
  } catch (err) {
    if (fallbackUrl && fallbackUrl !== url) {
      tex = await loader.loadAsync(fallbackUrl);
    } else {
      throw err;
    }
  }
  stats.fallbackCount++;
  return applyTextureParams(tex, { srgb, wrapS, wrapT, repeat, anisotropy, isCompressed: false });
}

export function disposeKTX2Loader() {
  if (sharedKtx2Loader) {
    sharedKtx2Loader.dispose();
    sharedKtx2Loader = null;
  }
  ktx2InitPromise = null;
  hardwareCompressionSupported = false;
  stats.enabled = false;
  stats.formats = '';
}
