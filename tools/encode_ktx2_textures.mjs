#!/usr/bin/env node
/**
 * Encodeur KTX2 / Basis Universal hors-ligne pour les textures PBR, toitures, voirie et sols.
 *
 * - Albedo / couleur (_albedo, _diff, _color) : ETC1S + sRGB + mipmaps (8× moins de VRAM : BC1 / ETC2)
 * - Normal / roughness / detail / NRH         : UASTC + Zstandard + linéaire + mipmaps (4× moins de VRAM : BC7 / ASTC)
 * - Pré-retournement flipY=true pour correspondre exactement à TextureLoader (V=0 en bas)
 * - Conserve tous les .webp d'origine (repli garanti) et génère src/ktx2Manifest.js (zéro 404 réseau)
 *
 * Usage :
 *   node tools/encode_ktx2_textures.mjs          # incrémental (skip si .ktx2 >= .webp)
 *   node tools/encode_ktx2_textures.mjs --force  # ré-encode tout
 */
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { KTX2Encoder } from '@babylonjs/ktx2encoder';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = join(ROOT, 'public_v2');
const MANIFEST_PATH = join(ROOT, 'src', 'ktx2Manifest.js');
const FORCE = process.argv.includes('--force');

const TARGET_DIRS = [
  'textures/pbr',
  'textures/rue',
  'textures_v2/ground_tiles',
];

function initLocalEncoder() {
  const wasmDir = join(ROOT, 'node_modules', '@babylonjs', 'ktx2encoder', 'wasm');
  const jsPath = join(wasmDir, 'basis_encoder.js');
  const wasmPath = join(wasmDir, 'basis_encoder.wasm');
  const source = readFileSync(jsPath, 'utf8');
  const nodeRequire = createRequire(jsPath);
  const factory = Function('require', '__dirname', '__filename', `${source}\nreturn BASIS;`)(
    nodeRequire,
    wasmDir,
    jsPath,
  );
  const wasmBuf = readFileSync(wasmPath);
  KTX2Encoder.JSModule = factory;
  KTX2Encoder.WasmBinary = wasmBuf.buffer.slice(wasmBuf.byteOffset, wasmBuf.byteOffset + wasmBuf.byteLength);
  return new KTX2Encoder();
}

function classifyTexture(relPublicPath) {
  const lower = relPublicPath.toLowerCase();
  const isColor = /_(?:albedo|diff|color)\.webp$/.test(lower);
  const isHeroRoof = /(?:clay_roof_tiles|textures\/rue\/roof_)/.test(lower);
  const maxDim = isHeroRoof ? 1024 : 512;
  return {
    usage: isColor ? 'color' : 'data',
    maxDim,
  };
}

function fitMultipleOf4(w, h, maxDim) {
  let tw = w;
  let th = h;
  const peak = Math.max(tw, th);
  if (peak > maxDim) {
    const scale = maxDim / peak;
    tw = Math.round(tw * scale);
    th = Math.round(th * scale);
  }
  // Arrondi au multiple de 4 (requis par Basis ETC1S/UASTC)
  tw = Math.max(4, Math.round(tw / 4) * 4);
  th = Math.max(4, Math.round(th / 4) * 4);
  return [tw, th];
}

function estimateRgbaVramBytes(w, h) {
  // RGBA8 + chaîne complète de mipmaps (~1.333×)
  return Math.round(w * h * 4 * (4 / 3));
}

function estimateGpuCompressedVramBytes(w, h, usage) {
  // ETC1S → BC1/ETC2 (~0.5 octet/pixel) ; UASTC → BC7/ASTC (~1 octet/pixel), avec mipmaps (~1.333×)
  const bppBytes = usage === 'color' ? 0.5 : 1.0;
  return Math.round(w * h * bppBytes * (4 / 3));
}

async function main() {
  const t0 = performance.now();
  const encoder = initLocalEncoder();
  const manifestUrls = [];

  let encodedCount = 0;
  let skippedCount = 0;
  let totalWebpBytes = 0;
  let totalKtx2Bytes = 0;
  let totalUncompVram = 0;
  let totalCompVram = 0;

  for (const subDir of TARGET_DIRS) {
    const absDir = join(PUBLIC_DIR, subDir);
    if (!existsSync(absDir)) continue;
    const files = readdirSync(absDir)
      .filter(f => f.toLowerCase().endsWith('.webp'))
      .sort();

    for (const file of files) {
      const srcPath = join(absDir, file);
      const dstPath = srcPath.replace(/\.webp$/i, '.ktx2');
      const publicUrl = '/' + relative(PUBLIC_DIR, srcPath).replace(/\\/g, '/');
      const { usage, maxDim } = classifyTexture(publicUrl);

      const srcStat = statSync(srcPath);
      totalWebpBytes += srcStat.size;

      const meta = await sharp(srcPath).metadata();
      const [tw, th] = fitMultipleOf4(meta.width, meta.height, maxDim);
      totalUncompVram += estimateRgbaVramBytes(tw, th);
      totalCompVram += estimateGpuCompressedVramBytes(tw, th, usage);

      const needsEncode = FORCE || !existsSync(dstPath) || statSync(dstPath).mtimeMs < srcStat.mtimeMs;
      if (needsEncode) {
        const { data, info } = await sharp(srcPath)
          .resize(tw, th, { fit: 'fill', kernel: sharp.kernel.lanczos3 })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });

        const rgba = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        const encoded = await encoder.encode(rgba, info.width, info.height, {
          usage,
          generateMipmaps: true,
          flipY: true,
          ...(usage === 'color'
            ? { etc1sQualityLevel: 192, etc1sCompressionLevel: 3 }
            : { uastcQualityLevel: 2, zstandard: true }),
        });
        writeFileSync(dstPath, encoded);
        encodedCount++;
      } else {
        skippedCount++;
      }

      totalKtx2Bytes += statSync(dstPath).size;
      manifestUrls.push(publicUrl);
    }
  }

  manifestUrls.sort();
  const manifestSrc = [
    '// Fichier généré automatiquement par tools/encode_ktx2_textures.mjs — ne pas éditer à la main.',
    '// Liste exhaustive des textures WebP disposant d’un équivalent .ktx2 (Basis Universal) à côté.',
    'export const KTX2_AVAILABLE_URLS = new Set([',
    ...manifestUrls.map(u => `  ${JSON.stringify(u)},`),
    ']);',
    '',
  ].join('\n');
  writeFileSync(MANIFEST_PATH, manifestSrc, 'utf8');

  const dtSec = ((performance.now() - t0) / 1000).toFixed(1);
  const mb = b => (b / (1024 * 1024)).toFixed(2);
  const vramRatio = totalCompVram > 0 ? (totalUncompVram / totalCompVram).toFixed(1) : '1.0';
  console.log(
    `[ktx2] ${manifestUrls.length} textures (${encodedCount} encodées, ${skippedCount} à jour) en ${dtSec}s\n` +
    `       Disque : WebP ${mb(totalWebpBytes)} Mo -> KTX2 ${mb(totalKtx2Bytes)} Mo\n` +
    `       VRAM GPU estimée : ${mb(totalUncompVram)} Mo (RGBA8) -> ${mb(totalCompVram)} Mo (BC1/BC7) [${vramRatio}x moins]\n` +
    `       Manifeste écrit : src/ktx2Manifest.js`,
  );
}

main().catch(err => {
  console.error('[ktx2] Échec encodage:', err);
  process.exit(1);
});
