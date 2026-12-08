// Audit automatique de toutes les pages de l'app (Chrome headless + CDP, aucune dépendance) :
//  - assets 3D/texture réellement chargés (GLB, KTX2, WebP/JPG/PNG, HDR) avec statut HTTP et poids
//  - erreurs console / exceptions / requêtes en échec
//  - indicateurs d'UI (polices, gras, emoji, #src, bouton Pages, menus flottants) + capture d'écran
// Usage : node tools/audit_pages.mjs [--base=http://127.0.0.1:5174] [--out=dossier] [--pages=a.html,b.html]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const BASE = arg('base', 'http://127.0.0.1:5174');
const OUT = path.resolve(arg('out', 'tools/audit_pages_out'));
const CHROME = arg('chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const DEFAULT_PAGES = [
  ['index.html', 6], ['carte.html', 40], ['visite.html', 40], ['metiers.html', 40], ['studio.html', 40],
  ['arcade.html', 6], ['jeu.html', 30], ['conduire.html', 35], ['balade.html', 20], ['musee.html', 25],
  ['guide.html', 15], ['apercu_sanguinet.html', 20], ['bibliotheque.html', 14], ['assets.html', 6], ['donnees.html', 6],
  ['intro_lab.html', 15], ['splat_lab.html', 15],
];
const only = arg('pages', '');
const PAGES = only ? DEFAULT_PAGES.filter(([p]) => only.split(',').includes(p)) : DEFAULT_PAGES;
const wait = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const port = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, [
  '--headless=new', '--force-high-performance-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
  '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`,
  `--user-data-dir=${path.join(process.env.TEMP || '.', `sanguinet-audit-${Date.now()}`)}`,
  '--window-size=1440,900', 'about:blank',
], { stdio: 'ignore', windowsHide: true });

const UI_PROBE = `(() => {
  const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const all = [...document.querySelectorAll('body *')].filter(el => el.childElementCount === 0 && (el.textContent || '').trim() && vis(el));
  const fams = {}; let bold = 0; const boldSamples = [];
  for (const el of all) {
    const s = getComputedStyle(el);
    const f = s.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    fams[f] = (fams[f] || 0) + 1;
    if (+s.fontWeight >= 600) { bold++; if (boldSamples.length < 6) boldSamples.push((el.textContent || '').trim().slice(0, 40)); }
  }
  const txt = document.body.innerText || '';
  const emoji = [...new Set(txt.match(/\\p{Extended_Pictographic}/gu) || [])].slice(0, 20);
  const fixedPanels = [...document.querySelectorAll('body *')].filter(el => { const s = getComputedStyle(el); return (s.position === 'fixed') && vis(el) && el.getBoundingClientRect().width > 120 && el.getBoundingClientRect().height > 40; })
    .map(el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : ''))).slice(0, 14);
  const src = document.getElementById('src');
  const nav = document.getElementById('site-nav-btn') || document.getElementById('site-nav-link');
  const radii = {}; for (const el of document.querySelectorAll('button, a.btn, .btn, [role=button]')) { if (!vis(el)) continue; const r = getComputedStyle(el).borderTopLeftRadius; radii[r] = (radii[r] || 0) + 1; }
  return {
    title: document.title,
    fonts: Object.entries(fams).sort((a, b) => b[1] - a[1]).slice(0, 6),
    boldCount: bold, boldSamples, emoji,
    srcVisible: !!(src && vis(src)), srcText: src ? src.textContent.trim().slice(0, 90) : null,
    navButton: nav ? { id: nav.id, cls: nav.className, parent: nav.parentElement?.id || nav.parentElement?.className || nav.parentElement?.tagName } : null,
    ptDock: !!document.getElementById('pt-dock'),
    fixedPanels, buttonRadii: Object.entries(radii).sort((a, b) => b[1] - a[1]).slice(0, 5),
    maquetteLinks: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => /(gourgue|caton|ports|sanguinet)\\.html/.test(h)),
  };
})()`;

async function cdpSession(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map(); const listeners = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
    else if (m.method) for (const l of listeners) l(m);
  };
  return {
    send: (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); }),
    on: fn => listeners.push(fn),
    close: () => ws.close(),
  };
}

const report = { base: BASE, date: new Date().toISOString(), pages: [] };
try {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) break; } catch {} await wait(250); }
  for (const [page, secs] of PAGES) {
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const s = await cdpSession(target.webSocketDebuggerUrl);
    const reqs = new Map(); const errors = []; const failed = [];
    s.on(m => {
      if (m.method === 'Network.responseReceived') {
        const r = m.params.response;
        reqs.set(m.params.requestId, { url: r.url, status: r.status, mime: r.mimeType, bytes: 0 });
      } else if (m.method === 'Network.loadingFinished') {
        const r = reqs.get(m.params.requestId); if (r) r.bytes = m.params.encodedDataLength;
      } else if (m.method === 'Network.loadingFailed') {
        failed.push({ id: m.params.requestId, err: m.params.errorText, canceled: m.params.canceled });
      } else if (m.method === 'Runtime.exceptionThrown') {
        errors.push(`EXC ${m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text}`.slice(0, 300));
      } else if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) {
        errors.push(`${m.params.type.toUpperCase()} ${m.params.args.map(a => a.value ?? a.description ?? '').join(' ')}`.slice(0, 300));
      } else if (m.method === 'Network.requestWillBeSent') {
        if (!reqs.has(m.params.requestId)) reqs.set(m.params.requestId, { url: m.params.request.url, status: 0, bytes: 0 });
      }
    });
    await s.send('Network.enable'); await s.send('Runtime.enable'); await s.send('Page.enable');
    await s.send('Network.setCacheDisabled', { cacheDisabled: true });
    await s.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    const t0 = Date.now();
    await s.send('Page.navigate', { url: `${BASE}/${page}` });
    await wait(secs * 1000);
    // Écran de chargement de la carte : on entre automatiquement si un bouton « Ouvrir/Explorer » est actif
    try {
      await s.send('Runtime.evaluate', { expression: `(() => { const b = [...document.querySelectorAll('button')].find(b => /^(Ouvrir|Explorer)/.test(b.textContent.trim()) && !b.disabled && b.offsetParent); if (b) { b.click(); return true; } return false; })()`, returnByValue: true });
      await wait(3500);
      const skipped = await s.send('Runtime.evaluate', { expression: `(() => { const p = document.getElementById('intro-skip-pill'); if (p) { p.click(); return true; } return false; })()`, returnByValue: true });
      if (skipped?.result?.value) await wait(2500);
    } catch {}
    let ui = null;
    try { ui = (await s.send('Runtime.evaluate', { expression: UI_PROBE, returnByValue: true })).result.value; } catch (e) { ui = { error: e.message }; }
    const shot = await s.send('Page.captureScreenshot', { format: 'png' });
    const shotFile = path.join(OUT, page.replace('.html', '.png'));
    fs.writeFileSync(shotFile, Buffer.from(shot.data, 'base64'));
    const all = [...reqs.values()];
    const failedIds = new Set(failed.filter(f => !f.canceled).map(f => f.id));
    const assets = all.filter(r => /\.(glb|gltf|ktx2|hdr|exr|webp|jpg|jpeg|png|bin)(\?|$)/i.test(r.url) && r.url.startsWith(BASE))
      .map(r => ({ path: decodeURIComponent(new URL(r.url).pathname), status: r.status, kb: Math.round(r.bytes / 102.4) / 10 }));
    const bad = all.filter(r => r.status >= 400).map(r => `${r.status} ${r.url.replace(BASE, '')}`);
    for (const [rid] of reqs) if (failedIds.has(rid)) bad.push(`FAIL ${reqs.get(rid).url.replace(BASE, '')}`);
    report.pages.push({
      page, secs: Math.round((Date.now() - t0) / 1000), screenshot: shotFile,
      glb: assets.filter(a => /\.glb$/i.test(a.path)).sort((a, b) => a.path.localeCompare(b.path)),
      textures: assets.filter(a => !/\.glb$/i.test(a.path)).length,
      textureKB: Math.round(assets.filter(a => !/\.glb$/i.test(a.path)).reduce((n, a) => n + a.kb, 0)),
      bad: [...new Set(bad)], errors: [...new Set(errors)].slice(0, 25), ui,
    });
    console.log(`${page.padEnd(24)} glb=${String(report.pages.at(-1).glb.length).padStart(3)} bad=${report.pages.at(-1).bad.length} err=${report.pages.at(-1).errors.length}`);
    s.close();
    await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
  }
} finally {
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  chrome.kill();
  console.log(`→ ${path.join(OUT, 'report.json')}`);
}
