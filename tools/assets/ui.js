// Interface de assets.html (page autonome). Trois sources, de la plus simple à la plus vivante :
//  1. le rapport intégré à la page (écrit par tools/assets/scan.mjs ou par le serveur de dev) ;
//  2. page servie par le serveur de dev (http) : /__assets/rapport.json, relu toutes les 4 s ;
//  3. page ouverte en fichier : « Mise à jour en direct » → on choisit le dossier V2 et la page le rescanne elle-même.
// scan() et createCache() viennent de scanCore.js, inséré juste avant ce code.

const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat('fr-FR');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const poids = ko => ko >= 1024 ? `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(ko / 1024)} Mo` : `${nf.format(ko)} Ko`;
const TYPE_L = { modele: 'Modèles 3D', image: 'Images', donnees: 'Données', audio: 'Audio', video: 'Vidéo', police: 'Polices', page: 'Pages', doc: 'Docs', lib: 'Bibliothèques', autre: 'Autres' };
const TYPE_S = { modele: '3D', image: 'Image', donnees: 'Données', audio: 'Audio', video: 'Vidéo', police: 'Police', page: 'Page', doc: 'Doc', lib: 'Lib', autre: 'Autre' };
const ST_L = { utilise: 'Utilisé', probable: 'Probable', inutilise: 'Inutilisé', parasite: 'À supprimer', systeme: 'Système' };
const SEV = { fort: 3, moyen: 2, nettoyer: 2, faible: 1 };

let R = window.__RAPPORT__ || null;
const MODE = location.protocol.startsWith('http') ? 'serveur' : 'fichier';
let dirHandle = null; // dossier choisi (mode fichier)
const blobUrls = new Map();
const S = { statut: 'tous', page: null, type: 'tous', q: '', sort: 'ko', sel: null };
const realProblems = a => a.problemes.filter(p => p.code !== 'parasite' && p.code !== 'code_mort');

function setLive(ok, txt) {
  $('dot').classList.toggle('off', !ok);
  if (ok) { $('dot').classList.remove('pulse'); void $('dot').offsetWidth; $('dot').classList.add('pulse'); }
  $('live').textContent = txt;
}
const heure = iso => new Date(iso).toLocaleTimeString('fr-FR');
const jour = iso => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
function accept(r, source) {
  const changed = !R || r.genere !== R.genere;
  R = r; render();
  if (source === 'integre') setLive(false, `Instantané du ${jour(r.genere)}`);
  else if (changed) setLive(true, `En direct · ${source === 'dossier' ? 'dossier' : 'serveur'} · scanné à ${heure(r.genere)} (${nf.format(r.duree)} ms)`);
}

// --- 2. via le serveur de dev
async function pollServer(force = false) {
  try {
    const res = await fetch(`/__assets/rapport.json${force ? '?force=1' : ''}`, { cache: 'no-store' });
    if (!res.ok) throw new Error();
    accept(await res.json(), 'serveur');
    return true;
  } catch { return false; }
}

// --- 3. le navigateur lit lui-même le dossier (File System Access API)
const browserFs = root => {
  const dirs = new Map([['', root]]);
  const getDir = async path => {
    if (dirs.has(path)) return dirs.get(path);
    const i = path.lastIndexOf('/');
    const parent = await getDir(i < 0 ? '' : path.slice(0, i));
    const h = await parent.getDirectoryHandle(path.slice(i + 1));
    dirs.set(path, h); return h;
  };
  const getFile = async path => { const i = path.lastIndexOf('/'); return (await (await getDir(i < 0 ? '' : path.slice(0, i))).getFileHandle(path.slice(i + 1))).getFile(); };
  return {
    list: async dir => { const out = []; for await (const [name, h] of (await getDir(dir)).entries()) out.push({ name, dir: h.kind === 'directory' }); return out; },
    stat: async p => { const f = await getFile(p); return { size: f.size, mtime: f.lastModified }; },
    text: async p => (await getFile(p)).text(),
    bytes: async (p, a, b) => new Uint8Array(await (await getFile(p)).slice(a, b).arrayBuffer()),
    file: getFile,
  };
};
const fsCache = createCache();
let scanning = false;
async function scanFolder() {
  if (!dirHandle || scanning) return;
  scanning = true;
  try {
    const fs = browserFs(dirHandle);
    const r = await scan(fs, { cache: fsCache });
    if (!r.assets.some(a => a.id.startsWith('models/'))) setLive(false, "Dossier lu, mais public/models est vide : choisissez le dossier LAC_Sanguinet_V2 lui-même.");
    else accept(r, 'dossier');
  } catch (e) { setLive(false, `Lecture du dossier impossible : ${e.message || e}`); }
  finally { scanning = false; }
}
// mémorise le dossier choisi (IndexedDB) pour le reprendre à la prochaine ouverture
const idb = (mode, fn) => new Promise((ok, ko) => { const o = indexedDB.open('assets-lac-v2', 1); o.onupgradeneeded = () => o.result.createObjectStore('h'); o.onerror = () => ko(o.error); o.onsuccess = () => { const tx = o.result.transaction('h', mode); const rq = fn(tx.objectStore('h')); rq.onsuccess = () => ok(rq.result); rq.onerror = () => ko(rq.error); }; });
async function useFolder(h) {
  const st = await h.queryPermission({ mode: 'read' });
  if (st !== 'granted' && (await h.requestPermission({ mode: 'read' })) !== 'granted') return;
  dirHandle = h;
  try { await idb('readwrite', s => s.put(h, 'v2')); } catch { }
  $('folder').hidden = true; $('rescan').hidden = false;
  $('modeHint').textContent = `Dossier « ${h.name} » : la page le relit toutes les 5 secondes.`;
  await scanFolder();
}
async function load(force = false) {
  if (dirHandle) { if (force) fsCache.clear(); return scanFolder(); }
  if (MODE === 'serveur') return pollServer(force);
}
function render() {
  if (R.erreur) { $('rows').innerHTML = ''; $('missingBlock').className = 'block error'; $('missingBlock').textContent = R.erreur; return; }
  const A = R.assets;
  const by = st => A.filter(a => a.statut === st);
  const sumKo = L => L.reduce((s, a) => s + a.ko, 0);
  const amel = A.filter(a => a.statut !== 'parasite' && realProblems(a).length);
  const cards = [
    ['utilise', 'ok', by('utilise').length, 'utilisés', poids(sumKo(by('utilise')))],
    ['probable', '', by('probable').length, 'probables', 'chemin construit dans le code'],
    ['inutilise', 'idle', by('inutilise').length, 'inutilisés', `${poids(sumKo(by('inutilise')))} à trier`],
    ['ameliorer', 'warn', amel.length, 'à améliorer', `${amel.filter(a => realProblems(a).some(p => p.niveau === 'fort')).length} urgents`],
    ['manquants', R.manquants.length ? 'bad' : 'ok', R.manquants.length, 'à importer', 'cités mais absents'],
    ['a_creer', 'warn', (R.a_creer || []).length, 'à créer', 'liste tools/assets/a_creer.json'],
    ['parasite', by('parasite').length ? 'bad' : 'ok', by('parasite').length, 'à supprimer', poids(sumKo(by('parasite')))],
  ];
  $('cards').innerHTML = cards.map(([k, cls, n, l, s]) =>
    `<button class="card ${cls}" data-k="${k}" aria-pressed="${S.statut === k}"><span class="n num">${n}</span><span class="l">${l}</span><span class="s">${esc(s)}</span></button>`).join('');

  const maxKo = Math.max(1, ...R.pages.map(p => p.ko));
  $('pages').innerHTML = `<button class="pg" data-p="" aria-pressed="${!S.page}"><span class="t">Toutes les pages</span><span class="m num">${A.length} fichiers</span></button>` +
    R.pages.map(p => `<button class="pg${p.build ? '' : ' test'}" data-p="${esc(p.page)}" aria-pressed="${S.page === p.page}" title="${p.build ? 'Page publiée' : 'Page de test (hors build)'}">
      <span class="t">${esc(p.page.replace('.html', ''))}${p.build ? '' : ' · test'}</span><span class="m num">${p.assets} · ${poids(p.ko)}</span>
      <span class="bar"><i style="width:${Math.round(100 * p.ko / maxKo)}%"></i></span></button>`).join('');

  const types = [...new Set(A.map(a => a.type))].sort();
  $('types').innerHTML = ['tous', ...types].map(t => `<button class="chip" data-t="${t}" aria-pressed="${S.type === t}">${t === 'tous' ? 'Tous types' : TYPE_L[t] || t}</button>`).join(' ');

  renderRows(); renderMissing(); renderTodo(); renderDyn();
  if (S.sel) { const a = A.find(x => x.id === S.sel); if (a) renderPanel(a, false); else closePanel(); }
}

function filtered() {
  const q = S.q.trim().toLowerCase();
  let L = R.assets.filter(a => {
    if (S.statut === 'ameliorer') { if (a.statut === 'parasite' || !realProblems(a).length) return false; }
    else if (['utilise', 'probable', 'inutilise', 'parasite'].includes(S.statut)) { if (a.statut !== S.statut) return false; }
    else if (a.statut === 'systeme' && S.type === 'tous' && !q) return false;
    if (S.page && !a.pages.includes(S.page)) return false;
    if (S.type !== 'tous' && a.type !== S.type) return false;
    if (q && !(`${a.id} ${a.pages.join(' ')} ${a.statut}`.toLowerCase().includes(q))) return false;
    return true;
  });
  const sev = a => realProblems(a).reduce((s, p) => s + (SEV[p.niveau] || 1), 0);
  const k = {
    ko: (a, b) => b.ko - a.ko, tris: (a, b) => (b.glb?.tris || 0) - (a.glb?.tris || 0), pb: (a, b) => sev(b) - sev(a) || b.ko - a.ko,
    nom: (a, b) => a.id.localeCompare(b.id), modif: (a, b) => b.modif - a.modif,
  }[S.sort];
  return L.sort(k);
}

function srcOf(a) {
  if (MODE === 'serveur') return a.url || `/${a.chemin}`;
  if (dirHandle) return blobUrls.get(a.chemin) || null;
  return `./${a.chemin}`;
}
async function blobOf(a) {
  if (!dirHandle) return null;
  if (!blobUrls.has(a.chemin)) blobUrls.set(a.chemin, URL.createObjectURL(await browserFs(dirHandle).file(a.chemin)));
  return blobUrls.get(a.chemin);
}
function thumbOf(a) {
  if (a.type === 'image' && a.ko > 1536) return `<span class="thumb">Image</span>`; // pas de miniature pour les orthophotos de plusieurs Mo
  if (a.type === 'image' && !/\.(ktx2|hdr|exr)$/i.test(a.nom)) {
    const u = srcOf(a);
    return u ? `<span class="thumb" style="background-image:url('${encodeURI(u)}')"></span>` : `<span class="thumb" data-blob="${esc(a.chemin)}">Image</span>`;
  }
  return `<span class="thumb">${TYPE_S[a.type] || ''}</span>`;
}
function details(a) {
  if (a.glb) return `${nf.format(a.glb.tris)} tri · ${a.glb.mats} mat${a.glb.textures ? ` · ${a.glb.textures} tex` : ''}`;
  if (a.w) return `${a.w} × ${a.h} px`;
  return '';
}

function fillBlobThumbs() {
  for (const el of [...$('rows').querySelectorAll('[data-blob]')].slice(0, 80)) {
    const a = R.assets.find(x => x.chemin === el.dataset.blob); if (!a || a.ko > 1536) continue;
    blobOf(a).then(u => { if (u) { el.style.backgroundImage = `url('${u}')`; el.textContent = ''; } }).catch(() => { });
  }
}
function renderRows() {
  const L = filtered();
  $('count').textContent = `${L.length} fichier${L.length > 1 ? 's' : ''}`;
  $('empty').hidden = L.length > 0;
  $('rows').innerHTML = L.slice(0, 600).map(a => {
    const pb = realProblems(a); const fort = pb.some(p => p.niveau === 'fort');
    const pgs = a.pages.filter(p => p !== 'test_webgpu.html' && !p.startsWith('apercu_'));
    return `<tr data-id="${esc(a.id)}" aria-selected="${S.sel === a.id}" tabindex="0">
      <td>${thumbOf(a)}</td>
      <td><span class="name">${esc(a.nom)}</span><span class="dir">${esc(a.dossier || '/')}</span></td>
      <td class="col-type">${TYPE_S[a.type] || a.type}</td>
      <td class="r num">${poids(a.ko)}</td>
      <td class="col-det num">${details(a)}</td>
      <td class="col-pages"><span class="pagechips">${pgs.slice(0, 3).map(p => `<span class="pc">${esc(p.replace('.html', ''))}</span>`).join('')}${pgs.length > 3 ? `<span class="pc">+${pgs.length - 3}</span>` : ''}</span></td>
      <td><span class="pill st-${a.statut}">${ST_L[a.statut] || a.statut}</span></td>
      <td>${pb.length ? `<span class="warns${fort ? ' fort' : ''}">${pb.length} point${pb.length > 1 ? 's' : ''}</span>` : ''}</td>
    </tr>`;
  }).join('');
  if (dirHandle) fillBlobThumbs();
}

// ---------- panneau de détail + aperçu 3D ----------
let viewer = null;
async function getViewer() {
  if (viewer) return viewer;
  const T = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new T.HemisphereLight('#dfeefe', '#1c2430', 0.8));
  const sun = new T.DirectionalLight('#ffffff', 1.8); sun.position.set(5, 8, 6); scene.add(sun);
  const cam = new T.PerspectiveCamera(35, 4 / 3, 0.01, 5000);
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 1.4;
  const draco = new DRACOLoader().setDecoderPath(MODE === 'serveur' ? '/draco/' : 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  renderer.setAnimationLoop(() => { if (!renderer.domElement.isConnected) return; controls.update(); renderer.render(scene, cam); });
  viewer = { T, renderer, scene, cam, controls, loader, current: null, token: 0 };
  return viewer;
}
let ro = null;
function attach(v, box) {
  box.prepend(v.renderer.domElement);
  const fit = () => { const r = box.getBoundingClientRect(); if (r.width < 2) return; v.renderer.setSize(r.width, r.height, false); v.cam.aspect = r.width / r.height; v.cam.updateProjectionMatrix(); };
  ro?.disconnect(); ro = new ResizeObserver(fit); ro.observe(box); fit();
}
async function show3d(box, url) {
  let v;
  try { v = await getViewer(); } catch { box.innerHTML = '<div class="msg">Aperçu 3D indisponible : three.js n\'a pas pu être chargé (connexion Internet requise).</div>'; return; }
  if (v.url === url && v.current) { attach(v, box); return; }
  const tok = ++v.token;
  v.url = url;
  box.innerHTML = '<div class="msg">Chargement…</div>';
  attach(v, box);
  if (v.current) { v.scene.remove(v.current); v.current = null; }
  try {
    const g = await v.loader.loadAsync(url);
    if (tok !== v.token) return;
    const o = g.scene; v.scene.add(o); v.current = o;
    const b = new v.T.Box3().setFromObject(o); const c = b.getCenter(new v.T.Vector3()); const s = b.getSize(new v.T.Vector3()).length() || 1;
    v.controls.target.copy(c); v.cam.position.copy(c).add(new v.T.Vector3(s * .55, s * .35, s * .65)); v.cam.near = s / 500; v.cam.far = s * 50; v.cam.updateProjectionMatrix();
    box.querySelector('.msg')?.remove();
  } catch (e) {
    if (tok === v.token && !navigator.onLine) { box.querySelector('.msg').textContent = 'Aperçu 3D indisponible hors ligne (three.js vient d\'Internet).'; return; } if (tok === v.token) box.querySelector('.msg').textContent = /Unexpected token '<'|not valid JSON/.test(String(e.message)) ? "Aperçu impossible : le serveur de dev renvoie une page à la place de ce fichier, l'app ne peut donc pas le charger non plus." : `Aperçu impossible : ${e.message || e}`; }
}

function renderPanel(a, withPreview = true) {
  S.sel = a.id;
  $('layout').classList.add('open');
  const g = a.glb;
  const pb = a.problemes;
  const url = srcOf(a);
  $('panel').innerHTML = `<button class="close" id="pclose" aria-label="Fermer">×</button>
    <h2>${esc(a.nom)}</h2><div class="dir">${esc(a.dossier || '/')}</div>
    <p><span class="pill st-${a.statut}">${ST_L[a.statut]}</span>${a.certitude ? ` <span class="dir" style="display:inline">· trouvé par ${{ direct: 'chemin direct', nom: 'nom cité dans le code', manifeste: 'manifeste', motif: 'chemin construit (motif)', dossier: 'dossier cité' }[a.certitude] || a.certitude}</span>` : ''}</p>
    <div class="viewer" id="pview">${a.type === 'image' && !/\.(ktx2|hdr|exr)$/i.test(a.nom) ? (url ? `<img src="${encodeURI(url)}" alt="" />` : '<div class="msg">Chargement…</div>') : a.type === 'modele' && /\.glb$/i.test(a.nom) && a.statut !== 'parasite' ? '' : `<div class="msg">${TYPE_S[a.type] || ''} · pas d'aperçu</div>`}</div>
    ${pb.length ? `<h3>À revoir</h3><ul class="prob">${pb.map(p => `<li class="${p.niveau}">${esc(p.texte)}</li>`).join('')}</ul>` : ''}
    <h3>Fiche</h3><dl>
      <dt>Poids</dt><dd class="num">${poids(a.ko)}</dd>
      ${a.w ? `<dt>Dimensions</dt><dd class="num">${a.w} × ${a.h} px</dd>` : ''}
      ${g ? `<dt>Triangles</dt><dd class="num">${nf.format(g.tris)}</dd><dt>Sommets</dt><dd class="num">${nf.format(g.verts)}</dd>
      <dt>Matériaux</dt><dd class="num">${g.mats}</dd><dt>Primitives</dt><dd class="num">${g.prims}</dd>
      <dt>Textures</dt><dd class="num">${g.textures}${g.images.length ? ` (max ${Math.max(...g.images.map(i => Math.max(i.w || 0, i.h || 0)))} px)` : ''}</dd>
      <dt>Compression</dt><dd>${g.compression || 'aucune'}</dd>${g.taille ? `<dt>Taille (unités)</dt><dd class="num">${g.taille.join(' × ')}</dd>` : ''}
      ${g.anims ? `<dt>Animations</dt><dd class="num">${g.anims}</dd>` : ''}` : ''}
      <dt>Modifié</dt><dd class="num">${new Date(a.modif).toLocaleString('fr-FR')}</dd>
    </dl>
    <h3>Pages qui le chargent</h3>${a.pages.length ? `<div class="pagechips">${a.pages.map(p => `<span class="pc">${esc(p)}</span>`).join('')}</div>` : '<p class="dir">Aucune.</p>'}
    <h3>Cité dans (${a.nbRefs})</h3>${a.refs.length ? `<ul class="refs">${a.refs.map(r => `<li><code>${esc(r.from)}${r.ligne ? `:${r.ligne}` : ''}</code></li>`).join('')}</ul>` : '<p class="dir">Nulle part dans le code.</p>'}`;
  $('pclose').onclick = closePanel;
  for (const tr of $('rows').children) tr.setAttribute('aria-selected', String(tr.dataset.id === a.id));
  const glb = a.type === 'modele' && /\.glb$/i.test(a.nom) && a.statut !== 'parasite';
  if (glb && MODE === 'fichier' && !dirHandle) $('pview').innerHTML = '<div class="msg">Pour voir le modèle en 3D, activez « Mise à jour en direct » (choix du dossier V2) ou ouvrez la page avec le serveur de dev.</div>';
  else if (glb) (dirHandle ? blobOf(a) : Promise.resolve(url)).then(u => { if (S.sel === a.id && u) show3d($('pview'), u); });
  else if (a.type === 'image' && !url && dirHandle) blobOf(a).then(u => { if (S.sel === a.id) $('pview').innerHTML = `<img src="${u}" alt="" />`; });
}
function closePanel() { S.sel = null; $('layout').classList.remove('open'); $('panel').innerHTML = ''; for (const tr of $('rows').children) tr.setAttribute('aria-selected', 'false'); }

function renderMissing() {
  const M = R.manquants;
  $('missingBlock').className = 'block';
  $('missingBlock').innerHTML = `<h2>À importer <span class="num" style="color:var(--muted)">${M.length}</span></h2>
    <p class="hint">Fichiers que le code demande mais qui n'existent pas dans le projet.</p>
    ${M.length ? `<ul class="refs">${M.map(m => `<li><code>${esc(m.ref)}</code> — demandé par ${m.refs.slice(0, 3).map(r => `<code>${esc(r.from)}:${r.ligne}</code>`).join(', ')}${m.pages.length ? ` · pages : ${m.pages.map(esc).join(', ')}` : ''}</li>`).join('')}</ul>` : '<p class="dir">Rien ne manque : tout ce que le code demande existe.</p>'}`;
}
function renderTodo() {
  const W = R.a_creer || [];
  $('todoBlock').innerHTML = `<h2>À créer <span class="num" style="color:var(--muted)">${W.length}</span></h2>
    <p class="hint">Liste tenue dans <code>tools/assets/a_creer.json</code> (nom, type, pages, pourquoi, priorite, statut). Elle se met à jour ici dès que le fichier change.</p>
    <div class="todo">${W.map(w => `<article><h3>${esc(w.nom)}</h3><p>${esc(w.pourquoi || '')}</p>
      <div class="pagechips"><span class="pc prio-${esc(w.priorite || 'basse')}">priorité ${esc(w.priorite || '—')}</span><span class="pc">${esc(w.statut || '')}</span>${(w.pages || []).map(p => `<span class="pc">${esc(p)}</span>`).join('')}</div></article>`).join('')}</div>`;
}
function renderDyn() {
  const D = R.dynamiques || [];
  $('dyn').innerHTML = `<p class="hint">Chemins fabriqués à l'exécution. Ceux d'un dossier précis comptent comme « probables » ; les autres ne servent qu'à repérer les noms cités.</p>
    <ul class="refs">${D.map(d => `<li><code>${esc(d.motif)}</code> — <code>${esc(d.from)}:${d.ligne}</code> · ${d.correspondances} fichier(s)${d.compte ? ' · compté' : ''}</li>`).join('')}</ul>`;
}

// ---------- interactions ----------
$('cards').addEventListener('click', e => {
  const b = e.target.closest('.card'); if (!b) return;
  const k = b.dataset.k;
  if (k === 'manquants') return $('missingBlock').scrollIntoView({ behavior: 'smooth' });
  if (k === 'a_creer') return $('todoBlock').scrollIntoView({ behavior: 'smooth' });
  S.statut = S.statut === k ? 'tous' : k; render();
});
$('pages').addEventListener('click', e => { const b = e.target.closest('.pg'); if (!b) return; S.page = b.dataset.p || null; render(); });
$('types').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; S.type = b.dataset.t; render(); });
$('q').addEventListener('input', e => { S.q = e.target.value; renderRows(); });
$('sort').addEventListener('change', e => { S.sort = e.target.value; renderRows(); });
const pick = tr => { const a = R.assets.find(x => x.id === tr.dataset.id); if (a) renderPanel(a); };
$('rows').addEventListener('click', e => { const tr = e.target.closest('tr'); if (tr) pick(tr); });
$('rows').addEventListener('keydown', e => { if (e.key === 'Enter') { const tr = e.target.closest('tr'); if (tr) pick(tr); } });
$('rescan').addEventListener('click', () => load(true));
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });
let stored = null; // dossier mémorisé d'une visite précédente
$('folder').addEventListener('click', async () => {
  if (stored) { try { await useFolder(stored); } catch { } return; }
  if (!('showDirectoryPicker' in window)) { setLive(false, 'Ce navigateur ne sait pas lire un dossier : utilisez Chrome ou Edge.'); return; }
  try { await useFolder(await showDirectoryPicker({ id: 'lac-v2', mode: 'read' })); } catch { }
});

// démarrage
if (R) accept(R, 'integre'); else setLive(false, 'Aucun rapport intégré : lancez npm run assets.');
if (MODE === 'serveur') {
  $('rescan').hidden = false;
  $('modeHint').textContent = 'Servie par le serveur de dev : relue toutes les 4 secondes.';
  pollServer(); setInterval(pollServer, 4000);
} else {
  $('folder').hidden = false;
  $('modeHint').textContent = "Ouverte en fichier : cliquez « Mise à jour en direct » et choisissez le dossier LAC_Sanguinet_V2 pour que la page se tienne à jour seule.";
  idb('readonly', st => st.get('v2')).then(async h => {
    if (!h) return;
    if (await h.queryPermission({ mode: 'read' }) === 'granted') useFolder(h);
    else { stored = h; $('folder').textContent = `Reprendre « ${h.name} »`; }
  }).catch(() => { });
  setInterval(scanFolder, 5000);
}
