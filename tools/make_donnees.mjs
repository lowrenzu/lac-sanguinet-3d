// Génère donnees.html : catalogue des données du lac (public_v2/data), style « Portail ».
// Lancé automatiquement par « npm run release » (donc à chaque mise en ligne).
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'public_v2', 'data');

const DESC = {
  'depth_u16.bin': 'Profondeur du lac (grille 16 bits)', 'depth_5m_u16.bin': 'Profondeur haute résolution, maille 5 m',
  'depth_gourgue_u16.bin': 'Profondeur de la vallée de la Gourgue', 'depth_gourgue.json': 'Métadonnées de la grille Gourgue',
  'relief_u16.bin': 'Relief des berges (16 bits)', 'sdf_i16.bin': 'Distance au rivage (champ signé)', 'sdf_5m_i16.bin': 'Distance au rivage, maille 5 m',
  'lake.json': 'Contour et métadonnées du lac', 'lake_5m.json': 'Métadonnées de la grille 5 m', 'water_level.json': 'Niveau d’eau de référence (NGF)',
  'zone.json': 'Emprise de la zone détaillée', 'zone_depth_u16.bin': 'Profondeur de la zone détaillée', 'zone_relief_u16.bin': 'Relief de la zone détaillée', 'zone_sdf_i16.bin': 'Distance au rivage, zone détaillée',
  'marine.json': 'Balisage et repères nautiques', 'admin_borders.json': 'Limites communales', 'buildings.json': 'Bâtiments (IGN BD TOPO)', 'building_tints.json': 'Teintes des bâtiments',
  'roads_cycleways.json': 'Routes et pistes cyclables (OSM)', 'sanguinet_forest_trees.json': 'Arbres de la forêt de Sanguinet', 'sanguinet_parks.json': 'Parcs et espaces verts',
  'caton_trees.json': 'Arbres de la plage de Caton', 'beaurivage_trees.json': 'Arbres du port de Beaurivage', 'lac_sanguinet.kmz': 'Lac pour Google Earth (KMZ)',
  'ortho.webp': 'Orthophoto du lac (IGN BD ORTHO)', 'ortho_4k.webp': 'Orthophoto du lac, version 4K légère', 'ortho_wide.webp': 'Orthophoto large', 'ortho_wide_4k.webp': 'Orthophoto large, 4K',
  'ortho_wide_preview.webp': 'Aperçu de l’orthophoto large', 'ortho_north.webp': 'Orthophoto nord', 'ortho_north_4k.webp': 'Orthophoto nord, 4K', 'ortho_south.webp': 'Orthophoto sud', 'ortho_south_4k.webp': 'Orthophoto sud, 4K',
  'ortho_ports.webp': 'Orthophoto des ports', 'ortho_ports_4k.webp': 'Orthophoto des ports, 4K', 'ortho_sanguinet.webp': 'Orthophoto de la baie de Sanguinet',
};
const groupOf = (f) => /\.bin$/.test(f) || /^(depth|relief|sdf|zone_)/.test(f) ? 'Bathymétrie & relief'
  : /\.webp$/.test(f) ? 'Orthophotos' : /\.kmz$/.test(f) ? 'Export' : 'Vecteurs & métadonnées';
const ORDER = ['Bathymétrie & relief', 'Vecteurs & métadonnées', 'Orthophotos', 'Export'];
const fmt = (n) => n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} Mo` : n >= 1024 ? `${Math.round(n / 1024)} Ko` : `${n} o`;
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const files = readdirSync(DIR).filter(f => !f.endsWith('.gz') && statSync(join(DIR, f)).isFile()).sort();
const groups = new Map(ORDER.map(g => [g, []]));
let total = 0;
for (const f of files) {
  const size = statSync(join(DIR, f)).size; total += size;
  const gz = files.length && (() => { try { return statSync(join(DIR, f + '.gz')).size; } catch { return 0; } })();
  groups.get(groupOf(f)).push({ f, size, gz });
}
const ext = (f) => f.split('.').pop().toUpperCase();
const rows = [...groups].filter(([, l]) => l.length).map(([g, list]) => `
  <section class="grp"><h2>${g}<span>${list.length} fichier${list.length > 1 ? 's' : ''}</span></h2>
  <div class="tbl">${list.map(({ f, size, gz }) => `
    <a class="row" href="./data/${encodeURIComponent(f)}" download>
      <span class="ext">${ext(f)}</span>
      <span class="nm"><span class="t">${esc(DESC[f] || f)}</span><span class="f">${esc(f)}</span></span>
      <span class="sz">${fmt(size)}${gz ? `<small>${fmt(gz)} compressé</small>` : ''}</span>
      <span class="dl" aria-hidden="true">↓</span>
    </a>`).join('')}
  </div></section>`).join('');

const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="theme-color" content="#05080d" />
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23071019'/%3E%3Ccircle cx='16' cy='16' r='10' fill='none' stroke='%2338bdf8' stroke-width='2'/%3E%3Ccircle cx='16' cy='16' r='4' fill='%2338bdf8'/%3E%3C/svg%3E" />
<title>Données · Lac de Cazaux-Sanguinet 3D</title>
<style>
  :root { --bg:#05080d; --text:#f5f7fa; --muted:rgba(226,233,242,.62); --faint:rgba(226,233,242,.38); --line:rgba(255,255,255,.08); --line-strong:rgba(255,255,255,.16); --acc:#7dc4f2; --ease:cubic-bezier(.22,1,.36,1); }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { min-height:100vh; color:var(--text); font-family:"IBM Plex Sans Variable","IBM Plex Sans",-apple-system,"Segoe UI",system-ui,sans-serif; font-weight:300; -webkit-font-smoothing:antialiased;
    background: radial-gradient(70% 55% at 50% -10%, rgba(56,132,196,.22) 0%, transparent 70%), radial-gradient(60% 50% at 100% 100%, rgba(40,70,120,.12) 0%, transparent 70%), var(--bg); }
  .shell { width:min(1180px, 100% - 40px); margin:0 auto; padding:20px 0 80px; }
  .top { position:sticky; top:14px; z-index:5; display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:48px; padding:8px 10px 8px 14px; border-radius:12px; background:rgba(12,17,25,.66); border:1px solid var(--line); backdrop-filter:saturate(160%) blur(18px); -webkit-backdrop-filter:saturate(160%) blur(18px); }
  .top a { color:rgba(236,242,249,.86); text-decoration:none; font-size:12.5px; height:34px; display:inline-flex; align-items:center; padding:0 12px; border:1px solid var(--line-strong); border-radius:8px; background:rgba(255,255,255,.045); transition:color .25s, border-color .25s, background .25s; }
  .top a:hover { color:#fff; border-color:rgba(125,196,242,.5); background:rgba(125,196,242,.14); }
  .top-r { display:flex; align-items:center; gap:8px; }
  .top button.top-btn { color:rgba(236,242,249,.86); background:rgba(255,255,255,.045); font:inherit; font-size:12.5px; height:34px; display:inline-flex; align-items:center; gap:6px; padding:0 12px; border:1px solid var(--line-strong); border-radius:8px; cursor:pointer; transition:color .25s, border-color .25s, background .25s; }
  .top button.top-btn:hover { color:#fff; border-color:rgba(125,196,242,.5); background:rgba(125,196,242,.14); }
  .eyebrow { display:inline-flex; align-items:center; gap:10px; font-size:12px; letter-spacing:.08em; text-transform:uppercase; color:var(--muted); }
  .eyebrow::before { content:""; width:22px; height:1px; background:currentColor; opacity:.6; }
  h1 { font-size:clamp(34px,5.4vw,60px); line-height:1.04; font-weight:400; letter-spacing:-.035em; margin:14px 0 14px;
    background:linear-gradient(180deg,#fff 0%,#fff 45%,rgba(214,226,240,.72) 100%); -webkit-background-clip:text; background-clip:text; color:transparent; }
  .lead { color:var(--muted); font-size:15px; line-height:1.6; max-width:640px; }
  .facts { display:flex; gap:32px; margin:28px 0 48px; flex-wrap:wrap; }
  .facts b { display:block; font-weight:400; font-size:22px; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
  .facts span { font-size:12px; color:var(--faint); }
  .grp { margin-bottom:36px; }
  .grp h2 { display:flex; align-items:baseline; justify-content:space-between; font-size:12px; font-weight:400; letter-spacing:.08em; text-transform:uppercase; color:var(--muted); padding-bottom:10px; border-bottom:1px solid var(--line); margin-bottom:6px; }
  .grp h2 span { font-family:"Geist Mono Variable",ui-monospace,monospace; letter-spacing:0; text-transform:none; color:var(--faint); }
  .row { display:grid; grid-template-columns:56px 1fr auto 28px; align-items:center; gap:14px; padding:11px 12px; margin:0 -12px; border-radius:8px; text-decoration:none; color:var(--text); transition:background .2s, translate .35s var(--ease); }
  .row:hover { background:rgba(125,196,242,.08); translate:3px 0; }
  .ext { font-family:"Geist Mono Variable",ui-monospace,monospace; font-size:10.5px; color:var(--acc); border:1px solid rgba(125,196,242,.3); border-radius:5px; height:22px; display:grid; place-items:center; }
  .nm { display:flex; flex-direction:column; gap:2px; min-width:0; }
  .nm .t { font-size:14px; }
  .nm .f { font-family:"Geist Mono Variable",ui-monospace,monospace; font-size:11.5px; color:var(--faint); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .sz { text-align:right; font-family:"Geist Mono Variable",ui-monospace,monospace; font-size:12px; color:var(--muted); }
  .sz small { display:block; font-size:10.5px; color:var(--faint); }
  .dl { width:28px; height:28px; border-radius:8px; display:grid; place-items:center; border:1px solid var(--line); color:var(--muted); transition:background .22s, color .22s, border-color .22s; }
  .row:hover .dl { background:rgba(125,196,242,.22); color:#f5f9ff; border-color:rgba(125,196,242,.56); }
  .src { margin-top:48px; padding:20px 22px; border:1px solid var(--line); border-radius:12px; background:rgba(12,17,25,.66); backdrop-filter:blur(14px); color:var(--muted); font-size:13px; line-height:1.65; }
  .src b { color:var(--text); font-weight:400; }
  @media (max-width:640px) {
    .shell { width:calc(100% - 24px); padding:14px 0 48px; }
    .top { position:static; flex-wrap:wrap; margin-bottom:24px; padding:8px 10px; gap:8px; }
    .top a, .top button.top-btn { height:34px; font-size:12px; padding:0 10px; }
    .facts { gap:18px 24px; margin:20px 0 32px; }
    .row { grid-template-columns:44px 1fr 28px; gap:10px; padding:10px 8px; margin:0 -8px; }
    .sz { display:none; }
  }
</style>
</head>
<body>
<div class="shell">
  <div class="top"><a href="./index.html">← Portail</a><div class="top-r"><a href="./assets.html">Tableau de bord des assets</a></div></div>
  <span class="eyebrow">Lac de Cazaux-Sanguinet · Données</span>
  <h1>Les données du lac</h1>
  <p class="lead">Toutes les données utilisées par l’application 3D : bathymétrie, relief, orthophotos et couches vectorielles. Cliquez sur une ligne pour télécharger le fichier.</p>
  <div class="facts"><div><b>${files.length}</b><span>fichiers</span></div><div><b>${fmt(total)}</b><span>au total</span></div><div><b>21,6 m</b><span>profondeur maximale</span></div><div><b>20,70 m</b><span>niveau NGF</span></div></div>
  ${rows}
  <div class="src" id="src"><b>Sources et licences.</b> Bathymétrie : SHOM / HOMONIM et relevés de sondage. Relief et orthophotos : IGN (LiDAR HD, BD ORTHO, BD TOPO), licence Etalab 2.0. Routes, pistes et balisage : © contributeurs OpenStreetMap (ODbL). Les grilles <b>.bin</b> sont des tableaux 16 bits ; leurs dimensions et emprises sont dans les fichiers <b>.json</b> associés.</div>
</div>
<script type="module" src="/src/siteNav.js"></script>
</body>
</html>
`;
writeFileSync(join(ROOT, 'donnees.html'), html);
console.log(`donnees.html : ${files.length} fichiers, ${fmt(total)}`);
