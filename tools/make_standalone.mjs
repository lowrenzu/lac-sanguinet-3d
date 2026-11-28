// Fabrique une page HTML autonome du lac : un seul fichier, sans serveur, ouvrable par double-clic (file://).
//
//   npm run standalone            ->  LAC_Sanguinet_autonome.html (à la racine du projet)
//
// Contenu : la page du lac + les maquettes (Gourgue, Caton, Ports, Baie de Sanguinet), qui s'ouvrent par-dessus le lac
// avec les mêmes boutons de navigation que le site.
//
// Principe : un build Vite par page (vite.single.config.js, dossier temporaire), puis
//  - le JS et le CSS de chaque page sont insérés dans la page ;
//  - les données et orthophotos lues par fetch('/data/...') sont embarquées une seule fois en base64
//    dans des balises <script type="application/octet-stream"> de la page du lac ;
//  - un court script remplace fetch() pour servir ces données (aucune modification de src/) ;
//  - les maquettes sont stockées en base64 et ouvertes dans une <iframe srcdoc> plein écran ; les liens
//    ./index.html, ./gourgue.html, ./caton.html, ./ports.html sont interceptés ;
//  - le rendu de la page du lac est mis en pause pendant qu'une maquette est ouverte.
// Non inclus : les tuiles Google 3D (réseau + clé).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = join(root, process.argv[2] || 'LAC_Sanguinet_autonome.html');
const tmp = mkdtempSync(join(tmpdir(), 'lac-single-'));
const PAGES = ['index', 'gourgue', 'caton', 'ports', 'musee'];

// 1. un build par page
const built = {};
for (const page of PAGES) {
  const dir = join(tmp, page);
  const b = spawnSync('npx', ['vite', 'build', '--config', 'vite.single.config.js'], {
    cwd: root, env: { ...process.env, STANDALONE_OUT: dir, STANDALONE_PAGE: page }, stdio: 'inherit', shell: true,
  });
  if (b.status !== 0) { console.error(`Build Vite en échec pour ${page}.`); process.exit(1); }
  const read = f => readFileSync(join(dir, f), 'utf8');
  built[page] = { html: read(`${page}.html`), js: read('app.js'), css: read('style.css') };
}

// 2. fichiers de données demandés par l'ensemble des pages
const names = new Set();
const orthoNames = new Set(['ortho', 'ortho_wide', 'ortho_sanguinet', 'ortho_ports', 'ortho_south', 'ortho_north']);
for (const { js } of Object.values(built)) {
  for (const m of js.matchAll(/\/data\/([A-Za-z0-9_.\-]+)/g)) names.add(m[1]);
  for (const m of js.matchAll(/['"`](ortho(?:_[a-z]+)?)['"`]/g)) orthoNames.add(m[1]);
}
for (const o of orthoNames) if (existsSync(join(root, 'public', 'data', `${o}.webp`))) names.add(`${o}.webp`);
// Décors 3D : uniquement les modèles effectivement utilisés (src/decorAssets.js)
const decorAssetsSrc = readFileSync(join(root, 'src', 'decorAssets.js'), 'utf8');
const usedMatch = decorAssetsSrc.match(/USED_DECOR_MODELS\s*=\s*\[([\s\S]*?)\]/);
const modelNames = usedMatch
  ? [...usedMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1])
  : (existsSync(join(root, 'public', 'models', 'index.json')) ? JSON.parse(readFileSync(join(root, 'public', 'models', 'index.json'), 'utf8')) : []);
const mime = n => (n.endsWith('.json') ? 'application/json' : n.endsWith('.webp') ? 'image/webp' : n.endsWith('.glb') ? 'model/gltf-binary' : 'application/octet-stream');
const gzWanted = n => /\.bin$|(buildings|sanguinet_forest_trees|roads_cycleways|marine|sanguinet_ports_trees|beaurivage_trees|caton_trees|sanguinet_parks|admin_borders|lake|zone)\.json$/.test(n); // même règle que fetchT() dans dataLoader.js

const tags = [];
let total = 0;
const missing = [];
for (const n of [...names].sort()) {
  const p = join(root, 'public', 'data', n);
  let key = `/data/${n}`;
  let file = p;
  if (gzWanted(n) && existsSync(`${p}.gz`)) { file = `${p}.gz`; key += '.gz'; }
  if (!existsSync(file)) { missing.push(n); continue; }
  const buf = readFileSync(file);
  total += buf.length;
  tags.push(`<script type="application/octet-stream" data-k="${key}" data-n="${buf.length}" data-t="${mime(n)}">${buf.toString('base64')}</script>`);
}
const extraModels = [
  'eglise_saint_sauveur.glb',
  'eglise_saint_sauveur_lod1.glb',
  'eglise_saint_sauveur_lod2.glb',
  'mairie_sanguinet.glb',
  'mairie_sanguinet_lod1.glb',
  'mairie_sanguinet_lod2.glb',
  'rue_grands_lacs.glb',
  'rue_grands_lacs_lod1.glb',
  'rue_grands_lacs_lod2.glb',
  'le_sherlock.glb',
  'pharmacie_sanguinet.glb',
  'credit_agricole_sanguinet.glb',
  'poste_secours_caton.glb',
  'sanguinet/monument_aux_morts.glb',
];
for (const n of ['index.json', ...modelNames.map(m => `${m}.glb`), ...extraModels]) {
  const p = join(root, 'public', 'models', n);
  if (!existsSync(p)) continue;
  const buf = readFileSync(p);
  total += buf.length;
  tags.push(`<script type="application/octet-stream" data-k="/models/${n}" data-n="${buf.length}" data-t="${mime(n)}">${buf.toString('base64')}</script>`);
}
console.log(`Données embarquées : ${tags.length} fichiers, ${(total / 1e6).toFixed(1)} Mo` + (missing.length ? ` (absents : ${missing.join(', ')})` : ''));

// 3. scripts de substitution
// Page du lac (hôte) : sert les données, met le rendu en pause, ouvre les maquettes.
const hostShim = `<script>(()=>{const f0=window.fetch.bind(window);let ix=null;
const index=()=>{if(!ix){ix=new Map();document.querySelectorAll('script[data-k]').forEach(s=>ix.set(s.dataset.k,s));}return ix;};
window.__lacFetch=k=>{const s=index().get(k);
if(!s)return null;
return f0('data:'+s.dataset.t+';base64,'+s.textContent.trim()).then(r=>new Response(r.body,{status:200,headers:{'Content-Length':s.dataset.n,'Content-Type':s.dataset.t}}));};
window.fetch=(u,o)=>{let k=typeof u==='string'?u:(u&&u.url)||'';k=k.replace(/^\\.\\//,'/');
return window.__lacFetch(k)||(/^\\/(data|models)\\//.test(k)?Promise.resolve(new Response(null,{status:404})):f0(u,o));};
let paused=false;const q=[];const raf=window.requestAnimationFrame.bind(window);
window.requestAnimationFrame=cb=>raf(t=>paused?q.push(cb):cb(t));
const pause=()=>{paused=true;},resume=()=>{paused=false;q.splice(0).forEach(cb=>raf(cb));};
const dec=b64=>new TextDecoder().decode(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)));
let ov=null,fr=null,ovT=0;
window.__lacGo=(name,q='')=>{
window.__lacQuery=q;
if(!ov){ov=document.createElement('div');ov.style.cssText='position:fixed;inset:0;z-index:99999;background:#060f1a;display:none;opacity:1;transition:opacity .22s ease';
fr=document.createElement('iframe');fr.style.cssText='width:100%;height:100%;border:0';ov.appendChild(fr);document.body.appendChild(ov);}
clearTimeout(ovT);
if(name==='index'){resume();ov.style.opacity='0';ovT=setTimeout(()=>{ov.style.display='none';fr.srcdoc='';},230);return;}
const t=document.querySelector('script[data-page="'+name+'"]');if(!t)return;
let h=dec(t.textContent.trim());
const appCss=document.querySelector('style[data-app-css]');
if(appCss&&h.includes('__APP_CSS__'))h=h.replace('__APP_CSS__',()=>appCss.textContent);
if(t.dataset.share){const sc=document.querySelector('script[data-share="'+t.dataset.share+'-css"]'),sj=document.querySelector('script[data-share="'+t.dataset.share+'-js"]');
if(sc)h=h.replace('__SHARED_CSS__',()=>dec(sc.textContent.trim()));
if(sj)h=h.replace('__SHARED_JS__',()=>dec(sj.textContent.trim()));}
pause();fr.srcdoc=h;ov.style.display='block';ov.style.opacity='1';};
})();</script>`;
// Maquettes (iframe) : données et navigation servies par la page du lac.
const subShim = `<script>(()=>{const T=window.top,f0=window.fetch.bind(window);
window.fetch=(u,o)=>{let k=typeof u==='string'?u:(u&&u.url)||'';k=k.replace(/^\\.\\//,'/');
return T.__lacFetch(k)||(/^\\/(data|models)\\//.test(k)?Promise.resolve(new Response(null,{status:404})):f0(u,o));};
const rs=history.replaceState.bind(history);history.replaceState=(...a)=>{try{rs(...a);}catch(e){}};
})();</script>`;
// Navigation de secours avant le montage de installPageTransitions (laisse passer e.defaultPrevented et le portail fluide)
const navShim = `<script>document.addEventListener('click',e=>{if(e.defaultPrevented||window.__lacPortalReady)return;const a=e.target.closest&&e.target.closest('a[href]');if(!a)return;
const m=/^\\.\\/?(index|gourgue|caton|ports|sanguinet|musee)\\.html(\\?.*)?$/.exec(a.getAttribute('href'));if(!m)return;
e.preventDefault();window.top.__lacGo(m[1],m[2]||'');});</script>`;

// 4. assemblage (CSS commun 198 Ko mutualisé depuis <style data-app-css> de la page hôte : −800 Ko base64)
const scriptRe = /<script type="module"[^>]*src="\.\/app\.js"[^>]*><\/script>/;
const linkRe = /<link rel="stylesheet"[^>]*href="\.\/style\.css"[^>]*>/;
const hostCss = built.index.css;
const assemble = (page, head, tail) => {
  let { html, js, css } = built[page];
  if (!scriptRe.test(html) || !linkRe.test(html)) { console.error(`Balises script/link introuvables (${page}).`); process.exit(1); }
  const inlineJs = js.replace(/<\/script/gi, '<\\/script');
  const styleTag = page === 'index'
    ? `<style data-app-css>${css}</style>`
    : (css === hostCss ? `<style>__APP_CSS__</style>` : `<style>${css}</style>`);
  html = html.replace(linkRe, () => `${head}${styleTag}`);
  return html.replace(scriptRe, () => `${tail}<script type="module">${inlineJs}</script>`);
};

// maquettes : stockées en base64 dans la page du lac (ports et sanguinet partagent un seul bundle JS : −1,7 Mo)
const portsSameCss = built.ports.css === hostCss;
const portsJsB64 = Buffer.from(built.ports.js.replace(/<\/script/gi, '<\\/script'), 'utf8').toString('base64');
const sharedPortsTags = [
  ...(portsSameCss ? [] : [`<script type="application/octet-stream" data-share="ports-css">${Buffer.from(built.ports.css, 'utf8').toString('base64')}</script>`]),
  `<script type="application/octet-stream" data-share="ports-js">${portsJsB64}</script>`,
];
const portsStylePlaceholder = portsSameCss ? '__APP_CSS__' : '__SHARED_CSS__';
const portsShell = built.ports.html
  .replace(linkRe, () => `${subShim}${navShim}<style>${portsStylePlaceholder}</style>`)
  .replace(scriptRe, () => `<script type="module">__SHARED_JS__</script>`);
const sangHtmlRaw = readFileSync(join(root, 'sanguinet.html'), 'utf8');
const sangShell = sangHtmlRaw
  .replace('</head>', () => `${subShim}${navShim}<style>${portsStylePlaceholder}</style>\n</head>`)
  .replace(/<script type="module"[^>]*src="\/src\/ports\.js"[^>]*><\/script>/, () => `<script type="module">__SHARED_JS__</script>`);
const subPages = [
  ...sharedPortsTags,
  ...['gourgue', 'caton', 'musee'].map(p => {
    const html = assemble(p, `${subShim}${navShim}`, '');
    return `<script type="application/octet-stream" data-page="${p}">${Buffer.from(html, 'utf8').toString('base64')}</script>`;
  }),
  `<script type="application/octet-stream" data-page="ports" data-share="ports">${Buffer.from(portsShell, 'utf8').toString('base64')}</script>`,
  `<script type="application/octet-stream" data-page="sanguinet" data-share="ports">${Buffer.from(sangShell, 'utf8').toString('base64')}</script>`,
];

// page du lac
let host = assemble('index', `${hostShim}${navShim}`, `${tags.join('\n')}\n${subPages.join('\n')}\n`);
const kmz = join(root, 'public', 'data', 'lac_sanguinet.kmz');
if (existsSync(kmz)) {
  host = host.replace('href="./data/lac_sanguinet.kmz"', `href="data:application/vnd.google-earth.kmz;base64,${readFileSync(kmz).toString('base64')}"`);
}

writeFileSync(out, host);
console.log(`OK : ${out} (${(statSync(out).size / 1e6).toFixed(1)} Mo)`);
