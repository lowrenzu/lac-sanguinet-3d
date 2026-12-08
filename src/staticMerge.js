import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyPoliigonPbr, applyPoliigonNormalRough, downgradePhysicalMaterials } from './pbrTextures.js';

function texVisualKey(t) {
  if (!t) return '';
  const srcId = t.source?.uuid || t.uuid;
  const rx = t.repeat ? t.repeat.x.toFixed(3) : '1';
  const ry = t.repeat ? t.repeat.y.toFixed(3) : '1';
  const ox = t.offset ? t.offset.x.toFixed(3) : '0';
  const oy = t.offset ? t.offset.y.toFixed(3) : '0';
  return `${srcId}:${rx},${ry}:${ox},${oy}:${t.wrapS},${t.wrapT}:${t.channel ?? 0}:${t.colorSpace || ''}:${t.flipY ? 1 : 0}`;
}

const hasOwnCacheKey = m => Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
const hasOwnBeforeCompile = m => Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');

export function materialVisualKey(m) {
  if (m.userData?.dynamicMat) return `dyn:${m.uuid}`;
  const ownCk = hasOwnCacheKey(m) && typeof m.customProgramCacheKey === 'function';
  const ownObc = hasOwnBeforeCompile(m) && typeof m.onBeforeCompile === 'function';
  const shaderKey = ownObc
    ? (ownCk ? `sh:${m.customProgramCacheKey()}:${m.uuid}` : `sh:${m.uuid}`)
    : (ownCk ? `ck:${m.customProgramCacheKey()}` : '');
  const parts = [
    m.type,
    m.color ? m.color.getHexString() : '',
    m.emissive ? m.emissive.getHexString() : '',
    m.emissiveIntensity ?? 0,
    m.roughness ?? '',
    m.metalness ?? '',
    m.opacity ?? 1,
    m.alphaTest ?? 0,
    m.transparent ? 1 : 0,
    m.depthWrite ? 1 : 0,
    m.depthTest ? 1 : 0,
    m.side ?? 0,
    m.flatShading ? 1 : 0,
    m.vertexColors ? 1 : 0,
    m.wireframe ? 1 : 0,
    m.forceSinglePass ? 1 : 0,
    m.blending ?? 1,
    m.polygonOffset ? `${m.polygonOffsetFactor},${m.polygonOffsetUnits}` : '0',
    m.envMapIntensity ?? 1,
    m.bumpScale ?? 1,
    m.normalScale ? `${m.normalScale.x.toFixed(3)},${m.normalScale.y.toFixed(3)}` : '',
    m.clearcoat ?? '',
    m.clearcoatRoughness ?? '',
    m.ior ?? '',
    m.reflectivity ?? '',
    m.sheen ?? '',
    m.transmission ?? '',
    m.userData?.pbrKey || '',
    shaderKey,
    texVisualKey(m.map),
    texVisualKey(m.normalMap),
    texVisualKey(m.roughnessMap),
    texVisualKey(m.metalnessMap),
    texVisualKey(m.bumpMap),
    texVisualKey(m.alphaMap),
    texVisualKey(m.emissiveMap),
    texVisualKey(m.aoMap),
  ];
  return parts.join('|');
}

function isPlainStaticStd(m) {
  return Boolean(
    m &&
    m.type === 'MeshStandardMaterial' &&
    !m.transparent &&
    !m.wireframe &&
    !m.alphaTest &&
    !m.userData?.dynamicMat &&
    !hasOwnBeforeCompile(m) &&
    !hasOwnCacheKey(m) &&
    !m.alphaMap &&
    !m.emissiveMap &&
    !m.aoMap &&
    !m.metalnessMap &&
    !m.bumpMap &&
    (!m.emissive || m.emissive.getHex() === 0 || (m.emissiveIntensity ?? 1) === 0)
  );
}

function cloneMatSafe(srcMat) {
  const savedUd = srcMat.userData;
  srcMat.userData = {};
  const cloned = srcMat.clone();
  srcMat.userData = savedUd;
  return cloned;
}

function isSolidMergeable(m) {
  return isPlainStaticStd(m) && !m.userData?.pbrSet && !m.map && !m.normalMap && !m.roughnessMap;
}

function isPbrBakeable(m) {
  return isPlainStaticStd(m) && m.userData?.pbrMode === 'pbr' && Boolean(m.userData?.pbrSet);
}

function isAtlasCandidate(o, m) {
  if (!isPlainStaticStd(m) || m.userData?.pbrSet || m.normalMap || m.roughnessMap) return false;
  const t = m.map;
  if (!t || !t.isCanvasTexture || t.userData?.shared) return false;
  if ((t.repeat && (t.repeat.x !== 1 || t.repeat.y !== 1)) || (t.offset && (t.offset.x !== 0 || t.offset.y !== 0))) return false;
  const img = t.image;
  const w = img?.width || 0, h = img?.height || 0;
  if (w <= 0 || h <= 0 || w > 512 || h > 512) return false;
  const uv = o.geometry?.attributes?.uv;
  if (!uv) return false;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    if (u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) return false;
  }
  return true;
}

function packCanvasAtlas(candidates) {
  if (typeof document === 'undefined' || candidates.length < 2) return null;
  const uniq = [];
  const texToIdx = new Map();
  for (const { mat } of candidates) {
    if (!texToIdx.has(mat.map)) {
      const img = mat.map.image;
      const w0 = img.width, h0 = img.height;
      const scale = Math.max(w0, h0) > 256 ? 0.5 : 1;
      const pw = Math.max(8, Math.round(w0 * scale));
      const ph = Math.max(8, Math.round(h0 * scale));
      texToIdx.set(mat.map, uniq.length);
      uniq.push({ tex: mat.map, img, pw, ph, px: 0, py: 0 });
    }
  }
  if (uniq.length < 2) return null;

  const AW = 512, AH = 512, PAD = 2;
  const sorted = [...uniq].sort((a, b) => b.ph - a.ph || b.pw - a.pw);
  let cx = PAD, cy = PAD, rowH = 0;
  for (const item of sorted) {
    if (cx + item.pw + PAD > AW) {
      cx = PAD;
      cy += rowH + PAD;
      rowH = 0;
    }
    if (cy + item.ph + PAD > AH) return null; // dépasse 1024x1024 -> garde fallback normal
    item.px = cx;
    item.py = cy;
    cx += item.pw + PAD;
    if (item.ph > rowH) rowH = item.ph;
  }
  const usedH = Math.min(AH, Math.max(64, 1 << Math.ceil(Math.log2(Math.max(64, cy + rowH + PAD)))));
  const cv = document.createElement('canvas');
  cv.width = AW;
  cv.height = usedH;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;

  const rects = new Map();
  for (const item of uniq) {
    const { tex, img, px, py, pw, ph } = item;
    // Extrusion 1 px des bords pour éviter tout saignement bilinéaire/mipmap
    ctx.drawImage(img, px - 1, py - 1, pw + 2, ph + 2);
    ctx.drawImage(img, px, py, pw, ph);
    rects.set(tex, {
      u0: px / AW,
      uw: pw / AW,
      vTop: 1 - py / usedH,
      vBot: 1 - (py + ph) / usedH,
      flipY: tex.flipY !== false,
    });
  }
  const atlasTex = new THREE.CanvasTexture(cv);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.wrapS = atlasTex.wrapT = THREE.ClampToEdgeWrapping;
  atlasTex.generateMipmaps = true;
  atlasTex.minFilter = THREE.LinearMipmapLinearFilter;
  atlasTex.magFilter = THREE.LinearFilter;
  atlasTex.anisotropy = 4;
  atlasTex.needsUpdate = true;
  return { atlasTex, rects };
}

function normalizeGeoForMerge(srcGeo, matWorld, { bakeColor = null, stripUv = false, uvScale = null, atlasRect = null, keepUv = true } = {}) {
  let g = srcGeo.clone();
  if (g.index) {
    const ni = g.toNonIndexed();
    g.dispose();
    g = ni;
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (stripUv && g.attributes.uv) g.deleteAttribute('uv');
  for (const name of Object.keys(g.attributes)) {
    const attr = g.attributes[name];
    if (attr.isInterleavedBufferAttribute || !(attr.array instanceof Float32Array) || attr.normalized) {
      const itemSize = attr.itemSize;
      const count = attr.count;
      const arr = new Float32Array(count * itemSize);
      for (let i = 0; i < count; i++) {
        arr[i * itemSize] = attr.getX(i);
        if (itemSize > 1) arr[i * itemSize + 1] = attr.getY(i);
        if (itemSize > 2) arr[i * itemSize + 2] = attr.getZ(i);
        if (itemSize > 3) arr[i * itemSize + 3] = attr.getW(i);
      }
      g.setAttribute(name, new THREE.BufferAttribute(arr, itemSize));
    }
  }
  const count = g.attributes.position.count;
  if (keepUv && !stripUv && !g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (uvScale && g.attributes.uv) {
    const uv = g.attributes.uv;
    const sx = uvScale[0], sy = uvScale[1];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
    uv.needsUpdate = true;
  }
  if (atlasRect && g.attributes.uv) {
    const uv = g.attributes.uv;
    const { u0, uw, vTop, vBot, flipY } = atlasRect;
    const vh = vTop - vBot;
    for (let i = 0; i < uv.count; i++) {
      const u = Math.min(1, Math.max(0, uv.getX(i)));
      const v = Math.min(1, Math.max(0, uv.getY(i)));
      uv.setXY(i, u0 + u * uw, flipY ? (vBot + v * vh) : (vTop - v * vh));
    }
    uv.needsUpdate = true;
  }
  if (bakeColor) {
    const cr = bakeColor.r, cg = bakeColor.g, cb = bakeColor.b;
    const existing = g.attributes.color;
    const arr = new Float32Array(count * 3);
    if (existing) {
      for (let i = 0; i < count; i++) {
        arr[i * 3] = existing.getX(i) * cr;
        arr[i * 3 + 1] = existing.getY(i) * cg;
        arr[i * 3 + 2] = existing.getZ(i) * cb;
      }
    } else {
      for (let i = 0; i < count; i++) {
        arr[i * 3] = cr;
        arr[i * 3 + 1] = cg;
        arr[i * 3 + 2] = cb;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  g.applyMatrix4(matWorld);
  return g;
}

export function createStaticMerger(root, { exclude = [] } = {}) {
  const excluded = new Set(exclude);
  let merged = [];
  let detached = [];
  let createdResources = [];
  let disposedOrigMats = [];

  const underExcluded = o => {
    for (let p = o; p && p !== root; p = p.parent) if (excluded.has(p) || p.isLOD) return true;
    return false;
  };
  const shown = o => {
    for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false;
    return true;
  };

  const restore = () => {
    for (const m of merged) { root.remove(m); m.geometry.dispose(); }
    for (const res of createdResources) res.dispose();
    for (const m of disposedOrigMats) {
      if (m.userData) m.userData.disposed = false;
      if (m.userData?.pbrSet) {
        const opts = m.userData.pbrOpts || {};
        if (m.userData.pbrMode === 'pbr') applyPoliigonPbr(m, m.userData.pbrSet, { ...opts, repeat: m.userData.pbrRepeat || [1, 1] });
        else if (m.userData.pbrMode === 'nr') applyPoliigonNormalRough(m, m.userData.pbrSet, { ...opts, repeat: m.userData.pbrRepeat || [1, 1] });
      }
    }
    for (const [o, parent] of detached) {
      o.visible = true;
      if (o.material?.map?.isCanvasTexture) o.material.map.needsUpdate = true;
      if (parent && o.parent !== parent) parent.add(o);
    }
    merged = [];
    detached = [];
    createdResources = [];
    disposedOrigMats = [];
  };

  const run = () => {
    restore();
    downgradePhysicalMaterials(root);
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();

    const rawList = [];
    root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
      const m = o.material;
      if (!m || Array.isArray(m) || m.isShaderMaterial || m.transparent || o.renderOrder !== 0) return;
      if (underExcluded(o) || !shown(o)) return;
      const g = o.geometry;
      if (!g || !g.attributes.position || g.morphAttributes.position) return;
      if (isPlainStaticStd(m) || (m.type === 'MeshStandardMaterial' && !m.transparent && !m.alphaTest && !m.userData?.dynamicMat && !hasOwnBeforeCompile(m) && !hasOwnCacheKey(m))) {
    if (!o.receiveShadow) o.receiveShadow = true;
  }
      rawList.push(o);
    });

    const atlasCandidates = [];
    for (const o of rawList) {
      if (isAtlasCandidate(o, o.material)) atlasCandidates.push({ obj: o, mat: o.material });
    }
    const atlas = packCanvasAtlas(atlasCandidates);
    const atlasSet = new Set(atlas ? atlasCandidates.map(c => c.obj) : []);
    if (atlas) createdResources.push(atlas.atlasTex);

    const groups = new Map();
    for (const o of rawList) {
      const m = o.material;
      const g = o.geometry;
      const shKey = `${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
      if (atlasSet.has(o)) {
        const key = `atlas:${m.side ?? 0}:${m.flatShading ? 1 : 0}:${shKey}`;
        (groups.get(key) || groups.set(key, { mode: 'atlas', items: [] }).get(key)).items.push(o);
      } else if (isSolidMergeable(m)) {
        const rBin = (Math.round((m.roughness ?? 1) * 5) / 5).toFixed(1);
        const mBin = (Math.round((m.metalness ?? 0) * 4) / 4).toFixed(2);
        const key = `solid:${rBin}:${mBin}:${m.side ?? 0}:${m.flatShading ? 1 : 0}:${shKey}`;
        (groups.get(key) || groups.set(key, { mode: 'solid', rBin: +rBin, mBin: +mBin, items: [] }).get(key)).items.push(o);
      } else if (isPbrBakeable(m)) {
        const rBin = (Math.round((m.roughness ?? 1) * 5) / 5).toFixed(1);
        const key = `pbr:${m.userData.pbrSet}:${rBin}:${m.side ?? 0}:${m.flatShading ? 1 : 0}:${shKey}`;
        (groups.get(key) || groups.set(key, { mode: 'pbr', rBin: +rBin, items: [] }).get(key)).items.push(o);
      } else {
        const attrNames = Object.keys(g.attributes);
        if (!attrNames.includes('normal')) attrNames.push('normal');
        const sig = attrNames.sort().join(',');
        const key = `exact:${materialVisualKey(m)}#${sig}#${shKey}`;
        (groups.get(key) || groups.set(key, { mode: 'exact', items: [] }).get(key)).items.push(o);
      }
    }

    const tmp = new THREE.Matrix4();
    const replacedCanvasTexs = new Set();
    for (const bucket of groups.values()) {
      const list = bucket.items;
      if (list.length < 2) continue;

      let geos;
      let mergedMat = list[0].material;
      if (bucket.mode === 'solid') {
        geos = list.map(o => normalizeGeoForMerge(o.geometry, tmp.multiplyMatrices(inv, o.matrixWorld), {
          bakeColor: o.material.color,
          stripUv: true,
          keepUv: false,
        }));
        mergedMat = cloneMatSafe(list[0].material);
        mergedMat.color.setHex(0xffffff);
        mergedMat.vertexColors = true;
        mergedMat.roughness = bucket.rBin;
        mergedMat.metalness = bucket.mBin;
        mergedMat.envMapIntensity = 1;
        createdResources.push(mergedMat);
      } else if (bucket.mode === 'pbr') {
        geos = list.map(o => normalizeGeoForMerge(o.geometry, tmp.multiplyMatrices(inv, o.matrixWorld), {
          bakeColor: o.material.color,
          uvScale: o.material.userData?.pbrRepeat || [1, 1],
          keepUv: true,
        }));
        const srcMat = list[0].material;
        const pbrSet = srcMat.userData.pbrSet;
        const pbrOpts = srcMat.userData.pbrOpts || {};
        mergedMat = cloneMatSafe(srcMat);
        mergedMat.color.setHex(0xffffff);
        mergedMat.vertexColors = true;
        mergedMat.roughness = bucket.rBin;
        mergedMat.userData = { pbrSet, pbrMode: 'pbr', pbrRepeat: [1, 1], pbrOpts, pbrBaked: true, disposed: false, pbrKey: `baked:pbr:${pbrSet}` };
        applyPoliigonPbr(mergedMat, pbrSet, { ...pbrOpts, repeat: [1, 1], tint: null });
        createdResources.push(mergedMat);
      } else if (bucket.mode === 'atlas') {
        geos = list.map(o => {
          if (o.material.map && !o.material.map.userData?.shared) replacedCanvasTexs.add(o.material.map);
          return normalizeGeoForMerge(o.geometry, tmp.multiplyMatrices(inv, o.matrixWorld), {
            bakeColor: o.material.color,
            atlasRect: atlas.rects.get(o.material.map),
            keepUv: true,
          });
        });
        mergedMat = new THREE.MeshStandardMaterial({
          map: atlas.atlasTex,
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.52,
          metalness: 0.04,
          side: list[0].material.side ?? THREE.FrontSide,
          flatShading: Boolean(list[0].material.flatShading),
        });
        createdResources.push(mergedMat);
      } else {
        geos = list.map(o => normalizeGeoForMerge(o.geometry, tmp.multiplyMatrices(inv, o.matrixWorld)));
      }

      // Harmonise les attributs pour que mergeGeometries ne rejette jamais un lot pour un tangent/uv1 orphelin
      const commonAttrs = new Set(Object.keys(geos[0].attributes));
      for (let i = 1; i < geos.length; i++) {
        for (const k of [...commonAttrs]) {
          if (!geos[i].attributes[k]) commonAttrs.delete(k);
        }
      }
      for (const g of geos) {
        for (const k of Object.keys(g.attributes)) {
          if (!commonAttrs.has(k)) g.deleteAttribute(k);
        }
      }

      const geo = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, mergedMat);
      mesh.name = 'fusion-statique';
      mesh.castShadow = list[0].castShadow;
      mesh.receiveShadow = list[0].receiveShadow;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      root.add(mesh);
      merged.push(mesh);
      for (const o of list) {
        const parent = o.parent;
        o.visible = false;
        if (parent) parent.remove(o);
        detached.push([o, parent]);
      }
    }

    if (detached.length > 0) {
      const remainingGeos = new Set();
      const remainingMats = new Set();
      const remainingTexs = new Set();
      root.traverse(o => {
        if (!o.isMesh) return;
        if (o.geometry) remainingGeos.add(o.geometry);
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (!m) continue;
          remainingMats.add(m);
          if (m.map) remainingTexs.add(m.map);
        }
      });
      const disposedGeos = new Set();
      for (const [o] of detached) {
        const g = o.geometry;
        if (g && !g.userData?.shared && !remainingGeos.has(g) && !disposedGeos.has(g)) {
          disposedGeos.add(g);
          g.dispose();
        }
        const m = o.material;
        if (m && !m.userData?.shared && !remainingMats.has(m) && !m.userData?.disposed) {
          m.userData.disposed = true;
          disposedOrigMats.push(m);
        }
      }
      for (const t of replacedCanvasTexs) {
        if (!remainingTexs.has(t)) t.dispose();
      }
    }

    return { groups: merged.length, objects: detached.length };
  };

  const dispose = () => {
    restore();
  };

  return { run, dispose };
}
