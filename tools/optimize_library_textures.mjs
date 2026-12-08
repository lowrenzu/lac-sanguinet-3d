#!/usr/bin/env node
/**
 * Passe chirurgicale d'optimisation des textures & matériaux GLB (sans retoucher la géométrie Draco) :
 *  1. Convertit les derniers JPEG embarqués en WebP (100 % WebP)
 *  2. Normalise les dimensions NPOT (ex. 384×384, 248×256) vers la puissance de 2 stricte (128/256/512/1024)
 *  3. Déduplique les images strictement identiques (même empreinte SHA-256) au sein d'un même GLB
 *  4. Corrige alphaMode="BLEND" -> "OPAQUE" sur les matériaux opaques non vitrés (ex. brake/Disk/grille/interior)
 *  5. Sauvegarde automatique des fichiers modifiés dans tools/_sauvegardes/tex_opt/ avant écriture
 *
 * Usage : node tools/optimize_library_textures.mjs
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public_v2');
const BACKUP_DIR = path.join(ROOT, 'tools', '_sauvegardes', 'tex_opt');

function isPot(n) {
  return n > 0 && (n & (n - 1)) === 0;
}

function nearestPot(n, maxDim = 1024, minDim = 64) {
  const clamped = Math.min(maxDim, Math.max(minDim, n));
  if (isPot(clamped)) return clamped;
  const lo = 1 << Math.floor(Math.log2(clamped));
  const hi = lo << 1;
  // Préférer lo si clamped <= 1.35 * lo (ex. 384 -> 256 pour alléger la VRAM, 223 -> 256)
  if (hi <= maxDim && clamped > lo * 1.45) return hi;
  return Math.max(minDim, lo);
}

function pad4(buf, fill = 0x00) {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, fill)]);
}

function parseGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('Not a GLB');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  const binHeaderOff = 20 + jsonLen;
  let bin = Buffer.alloc(0);
  if (buf.length >= binHeaderOff + 8) {
    const binLen = buf.readUInt32LE(binHeaderOff);
    bin = buf.slice(binHeaderOff + 8, binHeaderOff + 8 + binLen);
  }
  return { gltf, bin };
}

function buildGlb(gltf, bin) {
  const jsonBuf = pad4(Buffer.from(JSON.stringify(gltf), 'utf8'), 0x20);
  const binBuf = pad4(bin, 0x00);
  const totalLen = 12 + 8 + jsonBuf.length + (binBuf.length ? 8 + binBuf.length : 0);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonChunkHdr = Buffer.alloc(8);
  jsonChunkHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonChunkHdr.writeUInt32LE(0x4e4f534a, 4);

  if (!binBuf.length) return Buffer.concat([header, jsonChunkHdr, jsonBuf]);

  const binChunkHdr = Buffer.alloc(8);
  binChunkHdr.writeUInt32LE(binBuf.length, 0);
  binChunkHdr.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonChunkHdr, jsonBuf, binChunkHdr, binBuf]);
}

const KEEP_BLEND_MAT_RE = /glass|vitre|vitrage|window|windshield|glaze|lens|water|eau|plage|ice|clear|transp|light_cover|lampe|lantern|flame|fire|ember|smoke|shadow|decal|sign|banner|logo/i;
const FOLIAGE_MAT_RE = /leaf|leaves|needle|foliage|branch|twig|bush|grass|clover|cattail|fern|tree|pine|oak|birch|spruce|fir|shrub|hedge/i;

async function classifyBlendMaterial(mat, gltf, imgAlphaMap) {
  if (mat.alphaMode !== 'BLEND') return null;
  const name = mat.name || '';
  if (KEEP_BLEND_MAT_RE.test(name)) return null;
  const bc = mat.pbrMetallicRoughness?.baseColorFactor;
  if (Array.isArray(bc) && bc.length === 4 && bc[3] < 0.95) return null;

  const texIdx = mat.pbrMetallicRoughness?.baseColorTexture?.index;
  const imgIdx = texIdx != null
    ? (gltf.textures?.[texIdx]?.extensions?.EXT_texture_webp?.source ?? gltf.textures?.[texIdx]?.source)
    : null;
  const hasRealAlpha = imgIdx != null ? Boolean(imgAlphaMap.get(imgIdx)) : false;

  if (hasRealAlpha) {
    // Si l'image a une vraie transparence (feuillage/découpe), passer BLEND -> MASK (depthWrite + zéro glitch)
    if (FOLIAGE_MAT_RE.test(name)) return 'MASK';
    return null;
  }
  // Aucune transparence dans la texture ni dans baseColorFactor -> BLEND inutile -> OPAQUE !
  return 'OPAQUE';
}

async function optimizeGlbFile(absPath, relUrl) {
  const origBuf = fs.readFileSync(absPath);
  const { gltf, bin } = parseGlb(origBuf);
  const imgs = gltf.images || [];
  const bvs = gltf.bufferViews || [];
  const mats = gltf.materials || [];

  let changed = false;
  const stats = { jpegFixed: 0, npotFixed: 0, dupsRemoved: 0, blendToOpaque: 0, blendToMask: 0, savedKB: 0 };

  // 1. Inspecter les pixels réels des images embarquées (alpha réel, JPEG->WebP, NPOT->POT, SHA-256)
  const imgAlphaMap = new Map();
  const processedImgBufs = new Array(imgs.length).fill(null);
  let anyImageChanged = false;

  if (imgs.length > 0 && bvs.length > 0) {
    for (let i = 0; i < imgs.length; i++) {
      const im = imgs[i];
      if (im.bufferView == null) continue;
      const bv = bvs[im.bufferView];
      const raw = bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
      let outBuf = raw;
      let outMime = im.mimeType || 'image/webp';

      try {
        const sh = sharp(raw);
        const meta = await sh.metadata();
        const w = meta.width || 0;
        const h = meta.height || 0;
        if (meta.hasAlpha) {
          const st = await sharp(raw).stats();
          const alphaCh = st.channels?.[3];
          if (alphaCh && alphaCh.min < 245) imgAlphaMap.set(i, true);
        }
        const needWebp = outMime !== 'image/webp';
        const nw = w > 0 ? nearestPot(w, 1024, 64) : w;
        const nh = h > 0 ? nearestPot(h, 1024, 64) : h;
        const needResize = w > 0 && h > 0 && (nw !== w || nh !== h);

        if (needWebp || needResize) {
          let pipe = sharp(raw);
          if (needResize) {
            pipe = pipe.resize(nw, nh, { fit: 'fill', kernel: 'lanczos3' });
            stats.npotFixed++;
          }
          if (needWebp) stats.jpegFixed++;
          outBuf = await pipe.webp({ quality: 76, alphaQuality: 88 }).toBuffer();
          outMime = 'image/webp';
          anyImageChanged = true;
        }
      } catch {
        // Garder l'image brute si format exotique
      }

      processedImgBufs[i] = { buf: outBuf, mime: outMime, origBv: im.bufferView };
    }
  }

  // 2. Corriger les matériaux alphaMode="BLEND" selon la transparence réelle des pixels
  for (const m of mats) {
    const action = await classifyBlendMaterial(m, gltf, imgAlphaMap);
    if (action === 'OPAQUE') {
      delete m.alphaMode;
      changed = true;
      stats.blendToOpaque++;
    } else if (action === 'MASK') {
      m.alphaMode = 'MASK';
      m.alphaCutoff = 0.42;
      m.doubleSided = true;
      changed = true;
      stats.blendToMask++;
    }
  }

  // 3. Déduplication SHA-256 et reconstruction BIN si au moins une image a changé
  if (imgs.length > 0 && bvs.length > 0) {
    const imgBvSet = new Set(imgs.map(im => im.bufferView).filter(x => x != null));

    // Vérifier les doublons par SHA-256
    const hashToNewIdx = new Map();
    const oldToNewIdx = new Map();
    const uniqueImgs = [];
    for (let i = 0; i < imgs.length; i++) {
      const entry = processedImgBufs[i];
      if (!entry) {
        oldToNewIdx.set(i, uniqueImgs.length);
        uniqueImgs.push({ orig: imgs[i], entry: null });
        continue;
      }
      const hash = crypto.createHash('sha256').update(entry.buf).digest('hex');
      if (hashToNewIdx.has(hash)) {
        oldToNewIdx.set(i, hashToNewIdx.get(hash));
        stats.dupsRemoved++;
        anyImageChanged = true;
      } else {
        const ni = uniqueImgs.length;
        hashToNewIdx.set(hash, ni);
        oldToNewIdx.set(i, ni);
        uniqueImgs.push({ orig: imgs[i], entry });
      }
    }

    if (anyImageChanged) {
      changed = true;
      // Reconstruire le buffer BIN en gardant tous les bufferViews non-image à l'identique
      const newChunks = [];
      let cursor = 0;
      const newBvs = [];
      const oldBvRemap = new Map();

      for (let bi = 0; bi < bvs.length; bi++) {
        if (imgBvSet.has(bi)) continue;
        const bv = bvs[bi];
        const slice = bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
        const padded = pad4(slice, 0x00);
        oldBvRemap.set(bi, newBvs.length);
        newBvs.push({ ...bv, byteOffset: cursor, byteLength: slice.length });
        newChunks.push(padded);
        cursor += padded.length;
      }

      // Mettre à jour toutes les références de bufferView hors images (accessors, draco, sparse)
      for (const acc of gltf.accessors || []) {
        if (acc.bufferView != null && oldBvRemap.has(acc.bufferView)) {
          acc.bufferView = oldBvRemap.get(acc.bufferView);
        }
        if (acc.sparse?.indices?.bufferView != null && oldBvRemap.has(acc.sparse.indices.bufferView)) {
          acc.sparse.indices.bufferView = oldBvRemap.get(acc.sparse.indices.bufferView);
        }
        if (acc.sparse?.values?.bufferView != null && oldBvRemap.has(acc.sparse.values.bufferView)) {
          acc.sparse.values.bufferView = oldBvRemap.get(acc.sparse.values.bufferView);
        }
      }
      for (const mesh of gltf.meshes || []) {
        for (const prim of mesh.primitives || []) {
          const dracoExt = prim.extensions?.KHR_draco_mesh_compression;
          if (dracoExt?.bufferView != null && oldBvRemap.has(dracoExt.bufferView)) {
            dracoExt.bufferView = oldBvRemap.get(dracoExt.bufferView);
          }
        }
      }

      // Ajouter les bufferViews des images uniques optimisées
      const newImages = [];
      for (const u of uniqueImgs) {
        if (!u.entry) {
          newImages.push(u.orig);
          continue;
        }
        const bvIdx = newBvs.length;
        const padded = pad4(u.entry.buf, 0x00);
        newBvs.push({ buffer: 0, byteOffset: cursor, byteLength: u.entry.buf.length });
        newChunks.push(padded);
        cursor += padded.length;
        newImages.push({
          ...(u.orig.name ? { name: u.orig.name } : {}),
          mimeType: u.entry.mime,
          bufferView: bvIdx,
        });
      }

      // Remapper gltf.textures (source + EXT_texture_webp.source)
      for (const tex of gltf.textures || []) {
        if (tex.source != null && oldToNewIdx.has(tex.source)) {
          tex.source = oldToNewIdx.get(tex.source);
        }
        if (tex.extensions?.EXT_texture_webp?.source != null && oldToNewIdx.has(tex.extensions.EXT_texture_webp.source)) {
          tex.extensions.EXT_texture_webp.source = oldToNewIdx.get(tex.extensions.EXT_texture_webp.source);
        }
        // Si converti en WebP, déclarer EXT_texture_webp sur la texture
        const srcIdx = tex.extensions?.EXT_texture_webp?.source ?? tex.source;
        if (srcIdx != null && newImages[srcIdx]?.mimeType === 'image/webp') {
          tex.extensions = tex.extensions || {};
          tex.extensions.EXT_texture_webp = { source: srcIdx };
        }
      }

      gltf.images = newImages;
      gltf.bufferViews = newBvs;
      if (newImages.some(im => im.mimeType === 'image/webp')) {
        gltf.extensionsUsed = gltf.extensionsUsed || [];
        if (!gltf.extensionsUsed.includes('EXT_texture_webp')) {
          gltf.extensionsUsed.push('EXT_texture_webp');
        }
      }
      const newBin = Buffer.concat(newChunks);
      if (gltf.buffers?.[0]) gltf.buffers[0].byteLength = newBin.length;

      const outGlb = buildGlb(gltf, newBin);
      // Sauvegarder l'original si pas encore sauvegardé
      const bkpPath = path.join(BACKUP_DIR, relUrl.replace(/^\//, ''));
      if (!fs.existsSync(bkpPath)) {
        fs.mkdirSync(path.dirname(bkpPath), { recursive: true });
        fs.writeFileSync(bkpPath, origBuf);
      }
      fs.writeFileSync(absPath, outGlb);
      stats.savedKB = (origBuf.length - outGlb.length) / 1024;
      return { changed: true, stats };
    }
  }

  if (changed) {
    const outGlb = buildGlb(gltf, bin);
    const bkpPath = path.join(BACKUP_DIR, relUrl.replace(/^\//, ''));
    if (!fs.existsSync(bkpPath)) {
      fs.mkdirSync(path.dirname(bkpPath), { recursive: true });
      fs.writeFileSync(bkpPath, origBuf);
    }
    fs.writeFileSync(absPath, outGlb);
    stats.savedKB = (origBuf.length - outGlb.length) / 1024;
    return { changed: true, stats };
  }
  return { changed: false, stats };
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'sanguinet_library_manifest.json'), 'utf8'));
  const urls = new Set();
  for (const it of manifest.items) {
    if (it.url) urls.add(it.url);
    if (it.packUrl) urls.add(it.packUrl);
    for (const l of Object.values(it.lods || {})) if (l?.url) urls.add(l.url);
  }

  let touched = 0;
  const totals = { jpegFixed: 0, npotFixed: 0, dupsRemoved: 0, blendToOpaque: 0, blendToMask: 0, savedKB: 0 };

  for (const u of [...urls].sort()) {
    const abs = path.join(PUB, u.replace(/^\//, ''));
    if (!fs.existsSync(abs)) continue;
    const res = await optimizeGlbFile(abs, u);
    if (res.changed) {
      touched++;
      for (const k of Object.keys(totals)) totals[k] += res.stats[k];
      console.log(`  [OPT] ${u} -> jpeg:${res.stats.jpegFixed} npot:${res.stats.npotFixed} dups:${res.stats.dupsRemoved} opaque:${res.stats.blendToOpaque} mask:${res.stats.blendToMask} (${res.stats.savedKB >= 0 ? '-' : '+'}${Math.abs(res.stats.savedKB).toFixed(1)} KB)`);
    }
  }
  console.log(`\n[TEX_OPT] Terminé : ${touched} GLB optimisés | JPEG->WebP: ${totals.jpegFixed} | NPOT->POT: ${totals.npotFixed} | Doublons purgés: ${totals.dupsRemoved} | BLEND->OPAQUE: ${totals.blendToOpaque} | BLEND->MASK: ${totals.blendToMask} | Économie disque: ${totals.savedKB.toFixed(1)} KB`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
