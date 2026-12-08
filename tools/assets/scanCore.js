// Cœur du scanner d'assets, sans dépendance : tourne dans Node (tools/assets/scan.mjs) et dans le navigateur (assets.html).
// Toutes les lectures passent par un adaptateur `fs` :
//   list(dir)            → [{ name, dir: bool }]   (dir = chemin relatif à la racine, '' = racine)
//   stat(path)           → { size, mtime }
//   text(path)           → contenu texte
//   bytes(path, a, b)    → Uint8Array des octets [a, b)
// Les chemins sont relatifs à la racine du projet, séparés par « / ».

const TYPES = {
  modele: ['.glb', '.gltf', '.obj', '.fbx'],
  image: ['.webp', '.png', '.jpg', '.jpeg', '.avif', '.ktx2', '.hdr', '.exr', '.gif', '.svg'],
  donnees: ['.bin', '.gz', '.json', '.geojson', '.csv', '.kmz', '.kml', '.gpx', '.pmtiles', '.txt'],
  audio: ['.mp3', '.ogg', '.wav', '.m4a', '.flac'],
  video: ['.mp4', '.webm', '.mov'],
  police: ['.woff2', '.woff', '.ttf', '.otf'],
  page: ['.html', '.webmanifest'],
  doc: ['.md'],
  lib: ['.wasm', '.js'],
};
const PARASITE = /\.(tmp|log|zip|blend1?|blend@|bak|orig|psd|kra|xcf)$|^\.|~$/i;
const ASSET_EXT = /\.(webmanifest|glb|gltf|obj|fbx|webp|png|jpe?g|avif|ktx2|hdr|exr|gif|svg|bin|gz|json|geojson|csv|kmz|kml|gpx|pmtiles|mp3|ogg|wav|m4a|mp4|webm|woff2?|ttf|wasm)(\?[^'"`]*)?$/i;
const CODE_EXT = ['.js', '.mjs', '.ts', '.css', '.html'];
const CANAL = /^(albedo|diffuse|color|basecolor|base_color|normal|nrm|nrh|rough|roughness|metal|metallic|metalness|ao|orm|arm|height|disp|displacement|detail|emissive|opacity|mask|lod\d)$/i;
const SPECIFIC_DIR_MIN_DEPTH = 2;

// ---------- chemins « / » ----------
const extname = p => { const b = p.slice(p.lastIndexOf('/') + 1); const i = b.lastIndexOf('.'); return i > 0 ? b.slice(i).toLowerCase() : ''; };
const basename = p => p.slice(p.lastIndexOf('/') + 1);
const dirname = p => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); };
const norm = p => { const out = []; for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); } return out.join('/'); };
const join = (...a) => norm(a.filter(Boolean).join('/'));
const typeOf = f => { const e = extname(f); for (const [t, l] of Object.entries(TYPES)) if (l.includes(e)) return t; return 'autre'; };

// ---------- dimensions d'images ----------
const u32be = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const u16be = (b, i) => (b[i] << 8) + b[i + 1];
const u16le = (b, i) => b[i] + (b[i + 1] << 8);
const u24le = (b, i) => b[i] + (b[i + 1] << 8) + (b[i + 2] << 16);
const u32le = (b, i) => (b[i] + (b[i + 1] << 8) + (b[i + 2] << 16) + (b[i + 3] << 24)) >>> 0;
const ascii = (b, a, n) => String.fromCharCode(...b.subarray(a, a + n));
export function imageSize(b) {
  try {
    if (b.length >= 24 && u32be(b, 0) === 0x89504e47) return [u32be(b, 16), u32be(b, 20)];
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i < b.length - 9) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1], len = u16be(b, i + 2);
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [u16be(b, i + 7), u16be(b, i + 5)];
        i += 2 + len;
      }
    }
    if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
      const c = ascii(b, 12, 4);
      if (c === 'VP8 ') return [u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff];
      if (c === 'VP8L') { const v = u32le(b, 21); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
      if (c === 'VP8X') return [1 + u24le(b, 24), 1 + u24le(b, 27)];
    }
    if (b.length > 36 && ascii(b, 1, 6) === 'KTX 20') return [u32le(b, 20), u32le(b, 24)];
    if (ascii(b, 0, 3) === 'GIF') return [u16le(b, 6), u16le(b, 8)];
  } catch { /* format inattendu */ }
  return null;
}

// ---------- GLB : lecture du JSON et des en-têtes d'images seulement ----------
const utf8 = new TextDecoder();
async function inspectGlb(fs, path) {
  const head = await fs.bytes(path, 0, 20);
  if (u32le(head, 0) !== 0x46546c67) return { erreur: 'en-tête GLB invalide' };
  const jsonLen = u32le(head, 12);
  const gltf = JSON.parse(utf8.decode(await fs.bytes(path, 20, 20 + jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const acc = gltf.accessors || [];
  let tris = 0, verts = 0, prims = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const m of gltf.meshes || []) for (const p of m.primitives || []) {
    prims++;
    const pos = acc[p.attributes?.POSITION];
    if (pos) { verts += pos.count; if (pos.min && pos.max) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], pos.min[a]); max[a] = Math.max(max[a], pos.max[a]); } }
    if ((p.mode ?? 4) === 4) tris += (p.indices != null ? acc[p.indices].count : (pos?.count || 0)) / 3;
  }
  const images = [];
  for (const im of gltf.images || []) {
    const bv = gltf.bufferViews?.[im.bufferView];
    let size = null;
    if (bv) { const a = binStart + (bv.byteOffset || 0); size = imageSize(await fs.bytes(path, a, a + Math.min(bv.byteLength, 65536))); }
    images.push({ mime: im.mimeType || extname(im.uri || '').slice(1), w: size?.[0], h: size?.[1], ko: Math.round((bv?.byteLength || 0) / 1024), uri: im.uri });
  }
  const mats = gltf.materials || [];
  const pbrSuspect = mats.filter(m => {
    const p = m.pbrMetallicRoughness || {};
    const metal = p.metallicFactor ?? 1, rough = p.roughnessFactor ?? 1, name = (m.name || '').toLowerCase();
    return (metal >= 0.9 && rough >= 0.8 && !p.metallicRoughnessTexture) || (metal >= 0.8 && /plast|leather|cuir|fabric|tissu|rubber|tire|tyre|wood|bois|cloth|carpet|seat/.test(name));
  }).map(m => m.name);
  const ext = gltf.extensionsUsed || [];
  return {
    tris: Math.round(tris), verts, prims, meshes: (gltf.meshes || []).length, nodes: (gltf.nodes || []).length,
    mats: mats.length, textures: images.length, images, anims: (gltf.animations || []).length,
    compression: ext.includes('KHR_draco_mesh_compression') ? 'Draco' : ext.includes('EXT_meshopt_compression') ? 'Meshopt' : null,
    ktx2: ext.includes('KHR_texture_basisu'),
    taille: isFinite(min[0]) ? max.map((v, a) => +(v - min[a]).toFixed(2)) : null,
    pbrSuspect,
    externes: images.filter(i => i.uri && !i.uri.startsWith('data:')).map(i => i.uri)
      .concat((gltf.buffers || []).filter(b => b.uri && !b.uri.startsWith('data:')).map(b => b.uri)),
  };
}

async function walk(fs, dir, out = []) {
  let ents; try { ents = await fs.list(dir); } catch { return out; }
  for (const e of ents) {
    const p = dir ? `${dir}/${e.name}` : e.name;
    if (e.dir) { if (e.name === 'node_modules' || e.name === '.git') continue; await walk(fs, p, out); }
    else out.push(p);
  }
  return out;
}

function* literals(src) {
  const re = /'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`((?:\\.|[^`\\])*)`/g;
  let m;
  while ((m = re.exec(src))) yield { v: m[1] ?? m[2] ?? m[3], tpl: m[3] != null, at: m.index };
}
const lineIndex = src => { const idx = [0]; for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) idx.push(i + 1); return idx; };
const lineOf = (idx, pos) => { let lo = 0, hi = idx.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (idx[mid] <= pos) lo = mid; else hi = mid - 1; } return lo + 1; };

// cache entre deux scans (navigateur) : on ne relit que les fichiers modifiés
export function createCache() { return new Map(); }

export async function scan(fs, { cache = null, exclure = ['assets.html'] } = {}) {
  const t0 = Date.now();
  const cached = async (path, st, fn) => {
    const k = `${path}|${st.size}|${st.mtime}`;
    if (cache?.has(k)) return cache.get(k);
    const v = await fn(); cache?.set(k, v); return v;
  };

  // 1. inventaire : dossier public servi (public_v2/ s'il existe — c'est lui que Vite sert et copie au build —, sinon public/) + src/assets/
  let PUB = 'public';
  try { if ((await fs.list('public_v2')).length) PUB = 'public_v2'; } catch { }
  const files = [...(await walk(fs, PUB)), ...(await walk(fs, 'src/assets'))];
  const assets = new Map();
  for (const path of files) {
    const st = await fs.stat(path);
    const zone = path.startsWith(PUB + '/') ? 'public' : 'src/assets';
    const id = zone === 'public' ? path.slice(PUB.length + 1) : path;
    const name = basename(path);
    const a = {
      id, url: zone === 'public' ? '/' + id : null, chemin: path, nom: name, dossier: dirname(id), type: typeOf(name), zone,
      ko: Math.round(st.size / 1024), modif: st.mtime, parasite: PARASITE.test(name), refs: [], pages: new Set(), certitude: null, problemes: [],
    };
    if (/^draco\//.test(id) || a.type === 'doc' || (name.endsWith('.html') && zone === 'public' && a.dossier === '')) a.lib = true;
    try {
      if (!a.parasite && a.type === 'modele' && /\.glb$/i.test(name)) a.glb = await cached(path, st, () => inspectGlb(fs, path));
      else if (!a.parasite && a.type === 'image') { const s = await cached(path, st, async () => imageSize(await fs.bytes(path, 0, 65536))); if (s) { a.w = s[0]; a.h = s[1]; } }
    } catch (e) { a.erreur = String(e?.message || e); }
    assets.set(id, a);
  }
  const byStem = new Map();
  for (const a of assets.values()) {
    if (a.parasite) continue;
    const stem = a.nom.replace(/\.[^.]+(\.gz)?$/i, '');
    if (stem.length < 4) continue;
    if (!byStem.has(stem)) byStem.set(stem, []);
    byStem.get(stem).push(a);
  }

  // 2. code : src/ et pages html à la racine
  const codeFiles = (await walk(fs, 'src')).filter(p => CODE_EXT.includes(extname(p)) && !p.startsWith('src/assets/'));
  const rootList = await fs.list('');
  const htmlPages = rootList.filter(e => !e.dir && e.name.endsWith('.html') && !exclure.includes(e.name)).map(e => e.name);
  let viteCfg = ''; try { viteCfg = await fs.text('vite.config.js'); } catch { }
  const inBuild = new Set([...viteCfg.matchAll(/['"]([\w-]+\.html)['"]/g)].map(m => m[1]));
  const publicJson = [...assets.values()].filter(a => a.zone === 'public' && a.nom.endsWith('.json') && a.ko < 4096 && !a.dossier.startsWith('data'));
  const known = new Set([...codeFiles, ...htmlPages]);

  const resolveImport = (from, spec) => {
    if (!spec.startsWith('.') && !spec.startsWith('/')) return null;
    const base = spec.startsWith('/') ? norm(spec) : join(dirname(from), spec);
    for (const c of [base, base + '.js', base + '.mjs', base + '.ts', base + '/index.js']) if (known.has(c)) return c;
    return null;
  };
  const assetKeyOf = p => assets.has(p.replace(/^public(_v2)?\//, '')) ? p.replace(/^public(_v2)?\//, '') : p;

  async function parseCode(path) {
    const src = await fs.text(path);
    const idx = lineIndex(src);
    const mod = { rel: path, imports: [], refs: [], jetons: new Set() };
    const ext = extname(path);
    const specRe = /(?:import\s+(?:[\w*{}\s,]+\s+from\s+)?|export\s+[\w*{}\s,]+\s+from\s+|import\s*\(\s*)['"]([^'"]+)['"]|new\s+URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url|<script[^>]*\ssrc=["']([^"']+)["']|@import\s+['"]([^'"]+)['"]|url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
    let m;
    while ((m = specRe.exec(src))) {
      const spec = m[1] || m[2] || m[3] || m[4] || m[5];
      if (!spec || /^(https?:|data:|#)/.test(spec) || !/^[./]/.test(spec)) continue;
      const clean = spec.split('?')[0];
      if (ASSET_EXT.test(clean) && !/\.(js|mjs|ts|css)$/.test(clean)) {
        const target = clean.startsWith('/') ? norm(clean) : join(dirname(path), clean);
        mod.refs.push({ cle: assetKeyOf(target), ligne: lineOf(idx, m.index), kind: 'direct', brut: spec });
        continue;
      }
      const r = resolveImport(path, clean);
      if (r) mod.imports.push(r);
    }
    for (const { v, tpl, at } of literals(src)) {
      if (!v || v.length > 300) continue;
      if (/^[\w.-]{2,60}$/.test(v)) mod.jetons.add(v);
      if (/^(https?:|data:|blob:|@|node_modules\/|__)/.test(v)) continue;
      const hasDyn = tpl && v.includes('${');
      let p = v.replace(/^\.?\//, '').replace(/^public(_v2)?\//, '').split('?')[0];
      if (!hasDyn && /^\.\.?\//.test(v) && ASSET_EXT.test(v.split('?')[0])) {
        const relToModule = join(dirname(path), v.split('?')[0]);
        if (assets.has(relToModule)) p = relToModule;
      }
      if (!hasDyn && ASSET_EXT.test(p) && !/\.(js|mjs|ts|css)$/i.test(p) && (p.includes('/') || ext === '.json' || /^[\w.-]+$/.test(p))) {
        mod.refs.push({ cle: p, ligne: lineOf(idx, at), kind: p.includes('/') ? 'direct' : 'fichier', brut: v });
      } else if (hasDyn) {
        const pat = p.replace(/\$\{[^}]*\}/g, '\u0000');
        if (!/[/.]/.test(pat.replace(/\u0000/g, ''))) continue;
        const dirPart = pat.includes('/') ? pat.slice(0, pat.lastIndexOf('/') + 1) : '';
        const specificDir = !dirPart.includes('\u0000') && dirPart.split('/').filter(Boolean).length >= SPECIFIC_DIR_MIN_DEPTH;
        if (!specificDir && !/\.(glb|webp|png|jpe?g|json|bin|ktx2|webmanifest)/i.test(pat)) continue;
        const rx = '^' + pat.split('\u0000').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$';
        mod.refs.push({ motif: rx, dir: dirPart, ligne: lineOf(idx, at), kind: 'motif', brut: v });
      } else if (/^\/?[\w-]+(\/[\w-]+)*\/$/.test(v) && v.length > 3) {
        mod.refs.push({ dossierRef: v.replace(/^\.?\//, '').replace(/^public(_v2)?\//, ''), ligne: lineOf(idx, at), kind: 'dossier', brut: v });
      } else if (/^[\w.-]{4,}$/.test(v) && byStem.has(v)) {
        mod.refs.push({ nom: v, ligne: lineOf(idx, at), kind: 'nom', brut: v });
      }
    }
    return mod;
  }
  const modules = new Map();
  for (const p of [...codeFiles, ...htmlPages]) {
    try { const st = await fs.stat(p); modules.set(p, await cached('code:' + p, st, () => parseCode(p))); } catch { }
  }
  const manifests = new Map();
  for (const a of publicJson) { try { const st = { size: a.ko, mtime: a.modif }; manifests.set(a.id, await cached('man:' + a.chemin, st, () => parseCode(a.chemin))); } catch { } }

  // 3. pages → modules atteignables
  const reach = page => { const seen = new Set([page]); const st = [page]; while (st.length) { const m = modules.get(st.pop()); if (!m) continue; for (const i of m.imports) if (!seen.has(i)) { seen.add(i); st.push(i); } } return seen; };
  const pageReach = new Map(htmlPages.map(p => [p, reach(p)]));
  const pagesOfModule = new Map();
  for (const [p, set] of pageReach) for (const m of set) { if (!pagesOfModule.has(m)) pagesOfModule.set(m, new Set()); pagesOfModule.get(m).add(p); }

  // 4. rattachement des références
  const RANK = { direct: 3, nom: 2, motif: 1, dossier: 1 };
  const missing = new Map(); const dynamics = [];
  const attach = (a, from, ligne, kind, pages) => {
    a.refs.push({ from, ligne, kind });
    for (const p of pages || []) a.pages.add(p);
    if (!a.certitude || RANK[kind] > RANK[a.certitude]) a.certitude = kind;
  };
  const findByKey = k => assets.get(k) || assets.get(k + '.gz') || (k.endsWith('.gz') ? assets.get(k.slice(0, -3)) : null);
  const processRefs = (mod, pages, via = null) => {
    for (const r of mod.refs) {
      const from = via ? `${via} → ${mod.rel}` : mod.rel;
      if (r.cle) {
        let a = findByKey(r.cle);
        if (!a && r.kind === 'fichier') a = (byStem.get(r.cle.replace(/\.[^.]+$/, '')) || []).find(x => x.nom === r.cle) || null;
        if (a) {
          attach(a, from, r.ligne, r.kind === 'fichier' ? 'nom' : 'direct', pages);
          if (manifests.has(a.id) && !via) processRefs(manifests.get(a.id), pages, mod.rel);
          const twin = assets.get(a.id.endsWith('.gz') ? a.id.slice(0, -3) : a.id + '.gz');
          if (twin) attach(twin, from, r.ligne, 'direct', pages);
        } else if (r.kind === 'direct' && r.cle.includes('/') && !r.cle.startsWith('src/')) {
          if (!missing.has(r.cle)) missing.set(r.cle, { ref: r.cle, type: typeOf(r.cle), refs: [], pages: new Set() });
          const mm = missing.get(r.cle); mm.refs.push({ from, ligne: r.ligne }); for (const p of pages || []) mm.pages.add(p);
        }
      } else if (r.nom) {
        for (const a of byStem.get(r.nom) || []) attach(a, from, r.ligne, 'nom', pages);
      } else if (r.motif) {
        const rx = new RegExp(r.motif, 'i'); let n = 0;
        const specific = r.dir.split('/').filter(Boolean).length >= SPECIFIC_DIR_MIN_DEPTH;
        for (const a of assets.values()) if (!a.parasite && rx.test(a.id)) { n++; if (specific) attach(a, from, r.ligne, 'motif', pages); }
        if (!/\s/.test(r.brut)) dynamics.push({ motif: r.brut, from, ligne: r.ligne, correspondances: n, compte: specific });
      } else if (r.dossierRef) {
        const d = r.dossierRef.replace(/\/$/, '');
        if (d.split('/').length >= SPECIFIC_DIR_MIN_DEPTH) for (const a of assets.values()) if (!a.parasite && a.dossier === d) attach(a, from, r.ligne, 'dossier', pages);
      }
    }
  };
  for (const [rel, mod] of modules) processRefs(mod, pagesOfModule.get(rel) || new Set());
  // noms composés : préfixe cité + suffixe cité ou canal de texture ('stone' → stone_albedo.webp ; 'eglise_x' + '_lod1')
  const composes = [...assets.values()].filter(a => !a.parasite && !a.lib && a.nom.includes('_'));
  for (const [rel, mod] of modules) {
    if (!mod.jetons.size) continue;
    const pages = pagesOfModule.get(rel) || new Set();
    for (const a of composes) {
      if (a.certitude === 'direct') continue;
      const parts = a.nom.replace(/\.[^.]+(\.gz)?$/i, '').split('_');
      for (let i = 1; i < parts.length; i++) {
        const pre = parts.slice(0, i).join('_'), suf = parts.slice(i).join('_');
        if (mod.jetons.has(pre) && (mod.jetons.has('_' + suf) || mod.jetons.has(suf) || CANAL.test(suf))) { attach(a, rel, 0, 'nom', pages); break; }
      }
    }
  }
  for (const [id, mod] of manifests) { const a = assets.get(id); if (a?.certitude) processRefs(mod, a.pages, id); }
  for (const a of assets.values()) for (const u of a.glb?.externes || []) {
    const t = assets.get(join(a.dossier, u));
    if (t && a.certitude) attach(t, a.id, 0, 'direct', a.pages);
  }

  // 5. diagnostic
  const has = id => assets.has(id);
  const fmt = n => n.toLocaleString('fr-FR');
  for (const a of assets.values()) {
    const P = (niveau, code, texte) => a.problemes.push({ niveau, code, texte });
    if (a.parasite) { P('nettoyer', 'parasite', 'Fichier temporaire ou de travail : à supprimer.'); continue; }
    if (a.erreur) P('fort', 'erreur', `Fichier illisible : ${a.erreur}`);
    const g = a.glb;
    if (g && !g.erreur) {
      if (a.ko > 8192) P('fort', 'poids', `Très lourd (${(a.ko / 1024).toFixed(1)} Mo).`);
      else if (a.ko > 3072) P('moyen', 'poids', `Lourd (${(a.ko / 1024).toFixed(1)} Mo).`);
      if (!g.compression && a.ko > 400) P('moyen', 'compression', 'Géométrie non compressée : passer en Draco ou Meshopt.');
      const stem = a.id.replace(/\.glb$/i, '');
      // Un modèle qui a sa version allégée (_lod1/_lod2) est déjà traité : le niveau 0 a le droit d'être détaillé.
      const aLod = has(stem.replace(/_lod0$/, '') + '_lod1.glb') || has(stem + '_lod2.glb');
      if (!aLod && g.tris > 300000) P('fort', 'triangles', `${fmt(g.tris)} triangles.`);
      else if (!aLod && g.tris > 150000) P('moyen', 'triangles', `${fmt(g.tris)} triangles.`);
      if (g.tris > 60000 && !(has(stem.replace(/_lod0$/, '') + '_lod1.glb') || /_lod[1-9]$/.test(stem)) && a.certitude) P('moyen', 'lod', 'Pas de version allégée (LOD) alors que le modèle dépasse 60 000 triangles.');
      if (g.mats > 30) P('moyen', 'materiaux', `${g.mats} matériaux (autant d'appels de dessin).`);
      const big = g.images.filter(i => Math.max(i.w || 0, i.h || 0) > 2048);
      if (big.length) P('moyen', 'textures', `${big.length} texture(s) au-delà de 2048 px.`);
      const raw = g.images.filter(i => /png|jpe?g/i.test(i.mime) && i.ko > 512);
      if (raw.length) P('faible', 'format', `${raw.length} texture(s) PNG/JPG lourdes : passer en WebP ou KTX2.`);
      if (g.pbrSuspect.length >= 2) P('moyen', 'pbr', `Réglages de matières suspects (métal sur plastique, cuir… ou valeurs par défaut) : ${g.pbrSuspect.slice(0, 4).join(', ')}${g.pbrSuspect.length > 4 ? '…' : ''}.`);
    }
    if (a.type === 'image' && !a.lib) {
      const base = a.id.replace(/\.[^.]+$/, '');
      const a4k = has(base + '_4k.webp');           // variante allégée servie aux appareils limités
      const aWebp = has(base + '.webp');            // le JPG/PNG n'est plus qu'une source ou un secours
      if (!a4k && Math.max(a.w || 0, a.h || 0) > 4096) P('moyen', 'dimensions', `${a.w} × ${a.h} px : au-delà de 4096 px.`);
      if (!aWebp && /\.(png|jpe?g)$/i.test(a.nom) && a.ko > 512) P('faible', 'format', 'Image PNG/JPG lourde : passer en WebP.');
      if (!a4k && !aWebp && a.ko > 4096) P('moyen', 'poids', `Image lourde (${(a.ko / 1024).toFixed(1)} Mo).`);
    }
    if (a.type === 'donnees' && a.nom.endsWith('.bin') && a.ko > 2048 && !has(a.id + '.gz')) P('faible', 'compression', 'Donnée binaire sans version .gz.');
  }

  let wish = [];
  try { wish = JSON.parse(await fs.text('tools/assets/a_creer.json')); } catch { }

  const list = [...assets.values()].map(a => {
    let statut = a.parasite ? 'parasite' : a.lib ? 'systeme' : a.certitude === 'motif' || a.certitude === 'dossier' ? 'probable' : a.certitude ? 'utilise' : 'inutilise';
    if ((statut === 'utilise' || statut === 'probable') && !a.pages.size) {
      statut = 'inutilise';
      a.problemes.push({ niveau: 'faible', code: 'code_mort', texte: `Cité seulement par du code qu'aucune page ne charge (${[...new Set(a.refs.map(r => r.from))].slice(0, 2).join(', ')}).` });
    }
    return {
      id: a.id, url: a.url, chemin: a.chemin, nom: a.nom, dossier: a.dossier, type: a.type, ko: a.ko, modif: Math.round(a.modif),
      w: a.w, h: a.h, glb: a.glb ? { ...a.glb, externes: undefined } : undefined,
      statut, certitude: a.certitude, pages: [...a.pages].sort(), refs: a.refs.slice(0, 40), nbRefs: a.refs.length, problemes: a.problemes,
    };
  }).sort((x, y) => x.id.localeCompare(y.id));
  const pages = htmlPages.map(p => {
    const used = list.filter(a => a.pages.includes(p) && a.statut !== 'parasite');
    return { page: p, build: inBuild.has(p), modules: pageReach.get(p).size - 1, assets: used.length, ko: used.reduce((s, a) => s + a.ko, 0) };
  }).sort((a, b) => (b.build - a.build) || b.ko - a.ko);
  return {
    genere: new Date().toISOString(), duree: Date.now() - t0,
    assets: list,
    manquants: [...missing.values()].map(m => ({ ...m, pages: [...m.pages].sort(), refs: m.refs.slice(0, 20) })).sort((a, b) => a.ref.localeCompare(b.ref)),
    dynamiques: dynamics, pages, a_creer: wish,
  };
}
