// Parseur multi-formats (GeoJSON, CSV/TSV, GPX, KML, Pack .sanguinet.json) et générateur clé-en-main pour Version 3 (Studio)

function cleanText(raw) {
  return String(raw ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickXmlTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? cleanText(m[1]) : '';
}

function pickAttr(attrs, name) {
  const m = attrs.match(new RegExp(`\\b${name}=["']([^"']+)["']`, 'i'));
  return m ? Number(m[1]) : NaN;
}

function splitCsvLine(line, sep) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function extractScalarFields(obj, skipKeys = new Set()) {
  const fields = {};
  if (!obj || typeof obj !== 'object') return fields;
  for (const [k, v] of Object.entries(obj)) {
    if (skipKeys.has(k) || v === null || v === undefined || v === '') continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      fields[k] = v;
    }
  }
  return fields;
}

function parseKmlCoords(raw) {
  return String(raw || '')
    .trim()
    .split(/\s+/)
    .map(tok => {
      const [lonS, latS, eleS] = tok.split(',');
      const lon = Number(lonS);
      const lat = Number(latS);
      const ele = Number(eleS);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
      return Number.isFinite(ele) ? [lon, lat, ele] : [lon, lat];
    })
    .filter(Boolean);
}

function parseGpx(xml, defaultColor) {
  const items = [];
  const wptRe = /<wpt\b([^>]*)>([\s\S]*?)<\/wpt>|<wpt\b([^>]*)\/>/gi;
  let m;
  while ((m = wptRe.exec(xml))) {
    const attrs = m[1] ?? m[3] ?? '';
    const body = m[2] ?? '';
    const lat = pickAttr(attrs, 'lat');
    const lon = pickAttr(attrs, 'lon');
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const name = pickXmlTag(body, 'name') || `Point GPX ${items.length + 1}`;
    const desc = pickXmlTag(body, 'desc') || pickXmlTag(body, 'cmt');
    const eleStr = pickXmlTag(body, 'ele');
    const ele = eleStr !== '' ? Number(eleStr) : NaN;
    const fields = { type: 'wpt' };
    if (desc) fields.description = desc;
    if (Number.isFinite(ele)) fields.elevation_m = ele;
    items.push({
      kind: 'Point',
      name,
      value: Number.isFinite(ele) ? ele : 1,
      color: defaultColor,
      coords: [lon, lat],
      fields,
    });
  }

  const parseLinearBlock = (re, kindLabel) => {
    while ((m = re.exec(xml))) {
      const body = m[1] || '';
      const name = pickXmlTag(body, 'name') || `${kindLabel} ${items.length + 1}`;
      const desc = pickXmlTag(body, 'desc');
      const ptRe = new RegExp(`<(?:trkpt|rtept)\\b([^>]*)>([\\s\\S]*?)<\\/(?:trkpt|rtept)>|<(?:trkpt|rtept)\\b([^>]*)\\/>`, 'gi');
      const coords = [];
      let pm;
      while ((pm = ptRe.exec(body))) {
        const attrs = pm[1] ?? pm[3] ?? '';
        const lat = pickAttr(attrs, 'lat');
        const lon = pickAttr(attrs, 'lon');
        if (Number.isFinite(lat) && Number.isFinite(lon)) coords.push([lon, lat]);
      }
      if (coords.length >= 2) {
        const fields = { type: kindLabel.toLowerCase(), points: coords.length };
        if (desc) fields.description = desc;
        items.push({
          kind: 'LineString',
          name,
          value: coords.length,
          color: defaultColor,
          coords,
          fields,
        });
      }
    }
  };
  parseLinearBlock(/<trk\b[^>]*>([\s\S]*?)<\/trk>/gi, 'Trace GPX');
  parseLinearBlock(/<rte\b[^>]*>([\s\S]*?)<\/rte>/gi, 'Itinéraire GPX');
  return items;
}

function parseKml(xml, defaultColor) {
  const items = [];
  const pmRe = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
  let m;
  while ((m = pmRe.exec(xml))) {
    const body = m[1] || '';
    const name = pickXmlTag(body, 'name') || `Entité KML ${items.length + 1}`;
    const desc = pickXmlTag(body, 'description');
    const fields = { format: 'KML' };
    if (desc) fields.description = desc;

    const polyMatch = body.match(/<Polygon\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/Polygon>/i);
    if (polyMatch) {
      const coords = parseKmlCoords(polyMatch[1]).map(([lon, lat]) => [lon, lat]);
      if (coords.length >= 3) {
        items.push({ kind: 'Polygon', name, value: coords.length, color: defaultColor, coords, fields });
        continue;
      }
    }
    const lineMatch = body.match(/<LineString\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/LineString>/i);
    if (lineMatch) {
      const coords = parseKmlCoords(lineMatch[1]).map(([lon, lat]) => [lon, lat]);
      if (coords.length >= 2) {
        items.push({ kind: 'LineString', name, value: coords.length, color: defaultColor, coords, fields });
        continue;
      }
    }
    const ptMatch = body.match(/<Point\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/Point>/i);
    if (ptMatch) {
      const coords = parseKmlCoords(ptMatch[1]);
      if (coords.length >= 1) {
        const [lon, lat, ele] = coords[0];
        if (Number.isFinite(ele)) fields.elevation_m = ele;
        items.push({
          kind: 'Point',
          name,
          value: Number.isFinite(ele) ? ele : 1,
          color: defaultColor,
          coords: [lon, lat],
          fields,
        });
      }
    }
  }
  return items;
}

export function parseStudioData(rawText, { defaultColor = '#f59e0b' } = {}) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return { format: 'empty', items: [], packMeta: null };

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const json = JSON.parse(trimmed);
    if (json && typeof json === 'object' && json.sanguinetPack) {
      return {
        format: 'pack',
        items: Array.isArray(json.items) ? json.items : [],
        packMeta: {
          title: json.title || 'Carte personnalisée Sanguinet',
          subtitle: json.subtitle || '',
          accent: json.accent || defaultColor,
          visibleFields: Array.isArray(json.visibleFields) ? json.visibleFields : null,
          waterStyle: json.waterStyle || 'hybrid',
          ngf: Number.isFinite(+json.ngf) ? +json.ngf : 20.70,
          pluginCode: typeof json.pluginCode === 'string' ? json.pluginCode : '',
        },
      };
    }
    if (Array.isArray(json)) {
      const skip = new Set(['lat', 'latitude', 'lon', 'lng', 'longitude', 'color']);
      const items = json
        .filter(r => Number.isFinite(+(r.lat ?? r.latitude)) && Number.isFinite(+(r.lon ?? r.lng ?? r.longitude)))
        .map((r, i) => ({
          kind: 'Point',
          name: String(r.name || r.nom || r.label || `Point ${i + 1}`),
          value: Number.isFinite(+r.value) ? +r.value : 1,
          color: r.color || defaultColor,
          coords: [+(r.lon ?? r.lng ?? r.longitude), +(r.lat ?? r.latitude)],
          fields: extractScalarFields(r, skip),
        }));
      return { format: 'json', items, packMeta: null };
    }
    const feats = json.type === 'FeatureCollection' ? json.features : json.type === 'Feature' ? [json] : [];
    const skip = new Set(['color']);
    const items = feats.flatMap((f, i) => {
      const p = f.properties || {};
      const name = String(p.name || p.nom || p.label || p.title || `Entité ${i + 1}`);
      const value = Number.isFinite(+p.value) ? +p.value : 1;
      const color = p.color || defaultColor;
      const fields = extractScalarFields(p, skip);
      const g = f.geometry;
      if (!g) return [];
      if (g.type === 'Point' && Array.isArray(g.coordinates)) {
        return [{ kind: 'Point', name, value, color, coords: [g.coordinates[0], g.coordinates[1]], fields }];
      }
      if (g.type === 'MultiPoint' && Array.isArray(g.coordinates)) {
        return g.coordinates.map((c, j) => ({ kind: 'Point', name: `${name} (${j + 1})`, value, color, coords: [c[0], c[1]], fields }));
      }
      if (g.type === 'LineString' && Array.isArray(g.coordinates)) {
        return [{ kind: 'LineString', name, value, color, coords: g.coordinates, fields }];
      }
      if (g.type === 'MultiLineString' && Array.isArray(g.coordinates)) {
        return g.coordinates.map((line, j) => ({ kind: 'LineString', name: `${name} (${j + 1})`, value, color, coords: line, fields }));
      }
      if (g.type === 'Polygon' && Array.isArray(g.coordinates?.[0])) {
        return [{ kind: 'Polygon', name, value, color, coords: g.coordinates[0], fields }];
      }
      return [];
    });
    return { format: 'geojson', items, packMeta: null };
  }

  if (/^<(?:\?xml|gpx|kml)/i.test(trimmed) || /<(?:gpx|kml)\b/i.test(trimmed)) {
    if (/<gpx\b/i.test(trimmed) || /<(?:wpt|trk|rte)\b/i.test(trimmed)) {
      return { format: 'gpx', items: parseGpx(trimmed, defaultColor), packMeta: null };
    }
    return { format: 'kml', items: parseKml(trimmed, defaultColor), packMeta: null };
  }

  const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return { format: 'csv', items: [], packMeta: null };
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const hdrRaw = splitCsvLine(lines[0], sep);
  const hdr = hdrRaw.map(s => s.toLowerCase());
  const iLat = hdr.findIndex(h => ['lat', 'latitude', 'y'].includes(h));
  const iLon = hdr.findIndex(h => ['lon', 'lng', 'longitude', 'x'].includes(h));
  if (iLat < 0 || iLon < 0) {
    throw new Error('Format CSV invalide : colonnes lat et lon requises (ou utilisez GeoJSON, GPX, KML).');
  }
  const iName = hdr.findIndex(h => ['name', 'nom', 'label', 'title', 'titre'].includes(h));
  const iVal = hdr.findIndex(h => ['value', 'valeur', 'depth', 'profondeur', 'val'].includes(h));
  const iCol = hdr.findIndex(h => ['color', 'couleur'].includes(h));

  const items = lines.slice(1).map((line, idx) => {
    const cols = splitCsvLine(line, sep);
    const lat = Number(String(cols[iLat] ?? '').replace(',', '.'));
    const lon = Number(String(cols[iLon] ?? '').replace(',', '.'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const fields = {};
    hdrRaw.forEach((colName, cIdx) => {
      if (cIdx === iLat || cIdx === iLon || cIdx === iCol) return;
      const val = cols[cIdx];
      if (val !== undefined && val !== '') fields[colName] = val;
    });
    const numVal = iVal >= 0 ? Number(String(cols[iVal] ?? '').replace(',', '.')) : NaN;
    return {
      kind: 'Point',
      name: (iName >= 0 && cols[iName]) || `Ligne ${idx + 1}`,
      value: Number.isFinite(numVal) ? numVal : 1,
      color: (iCol >= 0 && cols[iCol]) || defaultColor,
      coords: [lon, lat],
      fields,
    };
  }).filter(Boolean);

  return { format: 'csv', items, packMeta: null };
}

export function collectFieldKeys(items) {
  const seen = new Set();
  for (const it of items || []) {
    if (!it?.fields || typeof it.fields !== 'object') continue;
    for (const k of Object.keys(it.fields)) seen.add(k);
  }
  return [...seen];
}

export function buildTurnkeyPack({
  title = 'Carte personnalisée Sanguinet 3D',
  subtitle = '',
  accent = '#f59e0b',
  visibleFields = null,
  waterStyle = 'hybrid',
  ngf = 20.70,
  items = [],
  pluginCode = '',
} = {}) {
  return {
    sanguinetPack: '2.0',
    exportedAt: new Date().toISOString(),
    title: String(title || 'Carte personnalisée Sanguinet 3D').trim(),
    subtitle: String(subtitle || '').trim(),
    accent: accent || '#f59e0b',
    visibleFields: Array.isArray(visibleFields) ? visibleFields : collectFieldKeys(items),
    waterStyle: waterStyle || 'hybrid',
    ngf: Number.isFinite(+ngf) ? Number((+ngf).toFixed(2)) : 20.70,
    items: Array.isArray(items) ? items : [],
    pluginCode: String(pluginCode || ''),
  };
}

export function encodePackToUrlParam(pack) {
  const json = JSON.stringify(pack);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePackFromUrlParam(param) {
  if (!param) return null;
  const b64 = String(param).replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64 + '==='.slice((b64.length + 3) % 4);
  const bin = atob(pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const json = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json);
  return parsed?.sanguinetPack ? parsed : null;
}

const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function buildStandaloneHtmlLauncher(pack, appOrigin = 'http://127.0.0.1:5176') {
  const safePackJson = JSON.stringify(pack).replace(/<\/script/gi, '<\\/script');
  const baseUrl = String(appOrigin || 'http://127.0.0.1:5176').replace(/\/$/, '');
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(pack?.title || 'Carte Sanguinet 3D')}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #071019; color: #eef5fc; font-family: "IBM Plex Sans", system-ui, sans-serif; font-weight: 300; }
    header { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 10; display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-radius: 6px; background: rgba(10, 17, 27, 0.82); backdrop-filter: blur(16px); border: 1px solid rgba(255, 255, 255, 0.14); font-size: 13px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: ${escHtml(pack?.accent || '#f59e0b')}; }
    .sub { color: rgba(203, 219, 236, 0.78); font-size: 11.5px; }
    iframe { width: 100%; height: 100%; border: 0; display: block; }
  </style>
</head>
<body>
  <header>
    <span class="dot"></span>
    <span>${escHtml(pack?.title || 'Carte personnalisée Sanguinet 3D')}</span>
    ${pack?.subtitle ? `<span class="sub">· ${escHtml(pack.subtitle)}</span>` : ''}
  </header>
  <iframe id="map-frame" src="${escHtml(baseUrl)}/studio.html?embed=1" title="${escHtml(pack?.title || 'Carte Sanguinet 3D')}"></iframe>
  <script>
    const PACK = ${safePackJson};
    const frame = document.getElementById('map-frame');
    const pushPack = () => frame.contentWindow?.postMessage({ type: 'SANGUINET_LOAD_PACK', pack: PACK }, '*');
    window.addEventListener('message', e => {
      if (e.data && e.data.type === 'SANGUINET_READY') pushPack();
    });
    frame.addEventListener('load', () => setTimeout(pushPack, 900));
  </script>
</body>
</html>
`;
}
