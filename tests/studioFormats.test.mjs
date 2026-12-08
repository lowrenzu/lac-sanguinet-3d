import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseStudioData,
  collectFieldKeys,
  buildTurnkeyPack,
  encodePackToUrlParam,
  decodePackFromUrlParam,
  buildStandaloneHtmlLauncher,
} from '../src/hub/studioFormats.js';

test('parseStudioData parse CSV avec champs personnalisés et guillemets', () => {
  const csv = 'lat;lon;name;value;ph;temp_c\n44,492;-1,081;"Station Nord";3,5;7,4;21.2\n44.485;-1.095;Station Sud;8;7.2;20.8\n';
  const res = parseStudioData(csv, { defaultColor: '#34d399' });
  assert.equal(res.format, 'csv');
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].name, 'Station Nord');
  assert.equal(res.items[0].coords[0], -1.081);
  assert.equal(res.items[0].coords[1], 44.492);
  assert.deepEqual(collectFieldKeys(res.items).slice(0, 3), ['name', 'value', 'ph']);
});

test('parseStudioData parse GeoJSON Point, LineString et Polygon', () => {
  const gj = JSON.stringify({
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { name: 'Balise', sector: 'Nord' }, geometry: { type: 'Point', coordinates: [-1.08, 44.49] } },
      { type: 'Feature', properties: { name: 'Transect' }, geometry: { type: 'LineString', coordinates: [[-1.08, 44.49], [-1.09, 44.48]] } },
      { type: 'Feature', properties: { name: 'Périmètre' }, geometry: { type: 'Polygon', coordinates: [[[-1.08, 44.49], [-1.07, 44.49], [-1.07, 44.48]]] } },
    ],
  });
  const res = parseStudioData(gj);
  assert.equal(res.format, 'geojson');
  assert.deepEqual(res.items.map(i => i.kind), ['Point', 'LineString', 'Polygon']);
  assert.equal(res.items[0].fields.sector, 'Nord');
});

test('parseStudioData parse GPX (wpt + trk)', () => {
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
  <gpx version="1.1">
    <wpt lon="-1.078" lat="44.494"><name>Départ Caton</name><ele>21.4</ele><desc>Mise à l'eau</desc></wpt>
    <trk><name>Boucle Baie</name><trkseg>
      <trkpt lat="44.494" lon="-1.078"></trkpt>
      <trkpt lat="44.488" lon="-1.085"></trkpt>
      <trkpt lat="44.485" lon="-1.076"></trkpt>
    </trkseg></trk>
  </gpx>`;
  const res = parseStudioData(gpx, { defaultColor: '#38bdf8' });
  assert.equal(res.format, 'gpx');
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].kind, 'Point');
  assert.equal(res.items[0].name, 'Départ Caton');
  assert.equal(res.items[1].kind, 'LineString');
  assert.equal(res.items[1].coords.length, 3);
});

test('parseStudioData parse KML Placemark Point/LineString/Polygon', () => {
  const kml = `<?xml version="1.0" encoding="UTF-8"?>
  <kml><Document>
    <Placemark><name>Bouée A</name><description><![CDATA[<b>Zone Nord</b>]]></description><Point><coordinates>-1.082,44.491,20</coordinates></Point></Placemark>
    <Placemark><name>Zone Herbier</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-1.08,44.49,0 -1.07,44.49,0 -1.07,44.48,0 -1.08,44.49,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
  </Document></kml>`;
  const res = parseStudioData(kml);
  assert.equal(res.format, 'kml');
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].fields.description, 'Zone Nord');
  assert.equal(res.items[1].kind, 'Polygon');
});

test('encodePackToUrlParam et decodePackFromUrlParam préservent UTF-8 et métadonnées', () => {
  const pack = buildTurnkeyPack({
    title: 'Observatoire Hydro-Écologique',
    subtitle: 'Baie de Sanguinet · Été',
    accent: '#34d399',
    visibleFields: ['name', 'ph'],
    waterStyle: 'natural',
    ngf: 20.55,
    items: [{ kind: 'Point', name: 'Sonde Losa', value: 4.2, color: '#34d399', coords: [-1.078, 44.496], fields: { ph: 7.4 } }],
  });
  const encoded = encodePackToUrlParam(pack);
  const decoded = decodePackFromUrlParam(encoded);
  assert.equal(decoded.title, 'Observatoire Hydro-Écologique');
  assert.equal(decoded.ngf, 20.55);
  assert.equal(decoded.items[0].fields.ph, 7.4);

  const html = buildStandaloneHtmlLauncher(pack, 'http://127.0.0.1:5176');
  assert.match(html, /Observatoire Hydro-Écologique/);
  assert.match(html, /SANGUINET_LOAD_PACK/);
});
