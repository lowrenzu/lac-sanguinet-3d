// Pipeline unifié Three.js Textures (threejs-textures) :
// - Normalisation stricte colorSpace (SRGBColorSpace vs NoColorSpace), mipmaps, filtrage et anisotropie
// - Ré-échantillonnage planaire en coordonnées monde + suppression des couleurs sommet en escalier (3 m × 3 m)
// - Matériaux sol PBR KTX2 Basis Universal (lawn_meadow / beach_sand) avec anti-tiling dual-échelle et macro-variation continue
// - Libération déterministe VRAM GPU (dispose)
import * as THREE from 'three';
import { loadTextureAdaptive } from './ktx2Loader.js';
import { extendMaterialShader } from './shaderUtils.js';

const MAT_TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap'];

/**
 * Configure de manière cohérente les paramètres GPU d'une Texture Three.js (colorSpace, mipmaps, filtres, anisotropie).
 */
export function configureTexture(tex, {
  srgb = true,
  anisotropy = 8,
  wrapS = THREE.RepeatWrapping,
  wrapT = THREE.RepeatWrapping,
  repeat = null,
  mipmaps = true,
  flipY = null,
} = {}) {
  if (!tex) return tex;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  const isCompressed = Boolean(tex.isCompressedTexture);
  tex.generateMipmaps = Boolean(mipmaps) && !isCompressed;
  const canUseMipmaps = Boolean(mipmaps) && (!isCompressed || (Array.isArray(tex.mipmaps) && tex.mipmaps.length > 1));
  tex.minFilter = canUseMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  if (Number.isFinite(anisotropy) && anisotropy > 0) tex.anisotropy = anisotropy;
  if (repeat && typeof tex.repeat?.set === 'function') {
    tex.repeat.set(repeat[0] ?? 1, repeat[1] ?? 1);
  }
  if (typeof flipY === 'boolean') tex.flipY = flipY;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Projette des coordonnées UV planaires propres en mètres monde et supprime l'attribut COLOR_0 en aplats carrés.
 */
export function projectPlanarWorldUVs(geo, worldMatrix = null, {
  offsetX = 0,
  offsetZ = 0,
  tileMeters = 6.0,
  stripVertexColors = true,
} = {}) {
  const pos = geo?.attributes?.position;
  if (!pos) return geo;
  const scale = 1 / Math.max(0.05, Number(tileMeters) || 6.0);
  const uvArr = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (worldMatrix) v.applyMatrix4(worldMatrix);
    uvArr[i * 2] = (offsetX + v.x) * scale;
    uvArr[i * 2 + 1] = (offsetZ + v.z) * scale;
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  if (stripVertexColors && geo.attributes.color) {
    geo.deleteAttribute('color');
  }
  return geo;
}

/**
 * Libère toutes les textures non partagées d'un matériau Three.js avant sa destruction.
 */
export function disposeMaterialTextures(mat) {
  if (!mat) return;
  for (const key of MAT_TEX_SLOTS) {
    const t = mat[key];
    if (t && !t.userData?.shared) {
      t.dispose?.();
    }
  }
}

/**
 * Crée un matériau sol PBR KTX2 (avec repli WebP) continu en espace monde et sans répétition ni carrés 3 m × 3 m.
 */
export async function createWorldPbrGroundMaterial({
  set = 'lawn_meadow',
  maxAniso = 8,
  tileMeters = 6.5,
  color = '#c8d89e',
  roughness = 0.94,
  normalScale = 0.65,
  macroTintA = [0.90, 0.95, 0.86],
  macroTintB = [1.14, 1.12, 0.96],
  polygonOffsetFactor = -1,
} = {}) {
  const base = `/textures_v2/ground_tiles/${set}`;
  const aniso = Math.max(1, maxAniso);
  const [albedo, normal, rough] = await Promise.all([
    loadTextureAdaptive(`${base}_albedo.webp`, { srgb: true, anisotropy: aniso }),
    loadTextureAdaptive(`${base}_normal.webp`, { srgb: false, anisotropy: aniso }),
    loadTextureAdaptive(`${base}_rough.webp`, { srgb: false, anisotropy: aniso }),
  ]);

  configureTexture(albedo, { srgb: true, anisotropy: aniso });
  configureTexture(normal, { srgb: false, anisotropy: aniso });
  configureTexture(rough, { srgb: false, anisotropy: aniso });
  albedo.userData = { ...(albedo.userData || {}), shared: true };
  normal.userData = { ...(normal.userData || {}), shared: true };
  rough.userData = { ...(rough.userData || {}), shared: true };

  const mat = new THREE.MeshStandardMaterial({
    name: `world-pbr-ground-${set}`,
    color,
    map: albedo,
    normalMap: normal,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: rough,
    roughness,
    metalness: 0,
    vertexColors: false,
    envMapIntensity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor,
    polygonOffsetUnits: polygonOffsetFactor,
  });
  mat.userData.shared = true;
  mat.userData.disposeGroundTextures = () => {
    albedo?.dispose?.();
    normal?.dispose?.();
    rough?.dispose?.();
  };

  const tslMod = globalThis.__LAKE_TSL__;
  if (tslMod?.createWorldPbrGroundMaterialTSL) {
    return tslMod.createWorldPbrGroundMaterialTSL(mat, { tileMeters, macroTintA, macroTintB });
  }
  const uniforms = {
    uTileM: { value: Math.max(1.0, tileMeters) },
    uMacroA: { value: new THREE.Vector3(macroTintA[0], macroTintA[1], macroTintA[2]) },
    uMacroB: { value: new THREE.Vector3(macroTintB[0], macroTintB[1], macroTintB[2]) },
  };
  extendMaterialShader(mat, `world-pbr-ground-${set}`, sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundW;\nuniform float uTileM;\nuniform vec3 uMacroA, uMacroB;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          mat2 gRot = mat2(0.8, -0.6, 0.6, 0.8);
          vec2 uvA = vGroundW.xz / uTileM;
          vec2 uvB = (gRot * vGroundW.xz) / (uTileM * 2.65) + vec2(0.37, 0.19);
          float blendW = 0.5 + 0.35 * sin(vGroundW.x * 0.095 + vGroundW.z * 0.068) * cos(vGroundW.z * 0.082 - vGroundW.x * 0.044);
          vec4 texA = texture2D(map, uvA);
          vec4 texB = texture2D(map, uvB);
          vec3 colW = mix(texA.rgb, texB.rgb, clamp(blendW, 0.15, 0.85));
          float macro = 0.5 + 0.5 * (0.62 * sin(vGroundW.x * 0.042 + sin(vGroundW.z * 0.029) * 1.4) + 0.38 * cos(vGroundW.z * 0.051 - vGroundW.x * 0.024));
          colW *= mix(uMacroA, uMacroB, smoothstep(0.18, 0.82, macro));
          diffuseColor *= vec4(colW, 1.0);
        #endif`
      );
  });
  return mat;
}

/**
 * Matériau sol continu dédié au Port de Beaurivage (fusionne `grass` + `sable` de port_beaurivage_port.glb) :
 * supprime 100 % des dents d'escalier 1 m / 3 m entre l'herbe et le sable sur la digue et l'embouchure de la Gourgue,
 * et aligne exactement la largeur et la teinte de la digue herbeuse sur l'animation d'eau du lac.
 */
export async function createBeaurivageGroundMaterial({ maxAniso = 8 } = {}) {
  const aniso = Math.max(1, maxAniso);
  const [grassAlb, grassNrm, grassRgh, sandAlb] = await Promise.all([
    loadTextureAdaptive('/textures_v2/ground_tiles/lawn_meadow_albedo.webp', { srgb: true, anisotropy: aniso }),
    loadTextureAdaptive('/textures_v2/ground_tiles/lawn_meadow_normal.webp', { srgb: false, anisotropy: aniso }),
    loadTextureAdaptive('/textures_v2/ground_tiles/lawn_meadow_rough.webp', { srgb: false, anisotropy: aniso }),
    loadTextureAdaptive('/textures_v2/ground_tiles/beach_sand_albedo.webp', { srgb: true, anisotropy: aniso }),
  ]);
  configureTexture(grassAlb, { srgb: true, anisotropy: aniso });
  configureTexture(grassNrm, { srgb: false, anisotropy: aniso });
  configureTexture(grassRgh, { srgb: false, anisotropy: aniso });
  configureTexture(sandAlb, { srgb: true, anisotropy: aniso });
  for (const t of [grassAlb, grassNrm, grassRgh, sandAlb]) {
    t.userData = { ...(t.userData || {}), shared: true };
  }

  const mat = new THREE.MeshStandardMaterial({
    name: 'world-pbr-beaurivage-ground',
    color: '#ffffff',
    map: grassAlb,
    normalMap: grassNrm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: grassRgh,
    roughness: 0.94,
    metalness: 0,
    vertexColors: false,
    envMapIntensity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  mat.userData.shared = true;
  mat.userData.disposeGroundTextures = () => {
    grassAlb?.dispose?.();
    grassNrm?.dispose?.();
    grassRgh?.dispose?.();
    sandAlb?.dispose?.();
  };

  const tslMod = globalThis.__LAKE_TSL__;
  if (tslMod?.createBeaurivageGroundMaterialTSL) {
    return tslMod.createBeaurivageGroundMaterialTSL(mat, { sandAlb });
  }
  const uniforms = {
    uSandMap: { value: sandAlb },
  };
  extendMaterialShader(mat, 'world-pbr-beaurivage-ground-v2', sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundW;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          mat2 gRot = mat2(0.8, -0.6, 0.6, 0.8);
          vec2 pW = vGroundW.xz;
          float blendW = 0.5 + 0.35 * sin(pW.x * 0.095 + pW.y * 0.068) * cos(pW.y * 0.082 - pW.x * 0.044);
          vec3 gA = texture2D(map, pW / 6.0).rgb;
          vec3 gB = texture2D(map, (gRot * pW) / 15.9 + vec2(0.37, 0.19)).rgb;
          vec3 grassCol = mix(gA, gB, clamp(blendW, 0.15, 0.85));
          float macro = 0.5 + 0.5 * (0.62 * sin(pW.x * 0.042 + sin(pW.y * 0.029) * 1.4) + 0.38 * cos(pW.y * 0.051 - pW.x * 0.024));
          grassCol *= mix(vec3(0.88, 0.94, 0.84), vec3(1.16, 1.13, 0.96), smoothstep(0.18, 0.82, macro)) * vec3(0.634, 0.751, 0.369);

          vec2 dRel = pW - vec2(4940.0, -786.0);
          float tDk = dot(dRel, vec2(0.75156, 0.65967));
          float sDk = dot(dRel, vec2(-0.65967, 0.75156));
          float tBackHead = -0.12 + (sDk + 0.17) * 0.339;
          float tFrontHead = -8.76 - (sDk + 0.17) * 0.169;
          float sOuterHead = -5.56 + (-1.95 - tDk) * 0.168;
          if (sDk < -0.17 && sDk > -14.0 && tDk > -13.5 && tDk < 47.0 && (tDk > tBackHead || tDk < tFrontHead || sDk < sOuterHead)) discard;
          if (sDk >= -0.17 && sDk < 4.2 && tDk < -9.22 && tDk > -13.5) discard;
          if (pW.x > 5007.4 - max(0.0, pW.y + 738.0) * 0.28) discard;
          float inLakeDike = 1.0 - smoothstep(41.0, 47.5, tDk);
          float wetSlope = (1.0 - smoothstep(-0.10, 0.42, vGroundW.y)) * inLakeDike * smoothstep(2.2, 6.2, sDk);
          grassCol *= mix(vec3(1.0), vec3(0.52, 0.58, 0.42), wetSlope);
          diffuseColor *= vec4(grassCol, 1.0);
        #endif`
      );
  });
  return mat;
}
