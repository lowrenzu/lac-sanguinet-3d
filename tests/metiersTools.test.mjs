import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePolylineLengthM,
  computePolygonMetricsM,
  formatMetricDistance,
  formatMetricArea,
  dossierToGeoJSON,
  dossierToDXF,
} from '../src/hub/metiersTools.js';

test('computePolylineLengthM calcule la longueur exacte en mètres', () => {
  const len = computePolylineLengthM([[0, 0], [3, 4], [13, 4]]);
  assert.equal(len, 15);
  assert.equal(computePolylineLengthM([[10, 20]]), 0);
});

test('computePolygonMetricsM calcule aire, périmètre et centroïde exacts', () => {
  // Rectangle 100 m × 200 m -> 20 000 m² (2,00 ha), périmètre 600 m
  const m = computePolygonMetricsM([[0, 0], [100, 0], [100, 200], [0, 200]]);
  assert.equal(m.area_m2, 20000);
  assert.equal(m.perimeter_m, 600);
  assert.deepEqual(m.centroid, [50, 100]);
});

test('formatMetricDistance et formatMetricArea formatent selon le système français', () => {
  assert.equal(formatMetricDistance(42.34), '42,3 m');
  assert.equal(formatMetricDistance(412.6), '413 m');
  assert.equal(formatMetricDistance(1840), '1,84 km');
  assert.equal(formatMetricArea(3420), '3420 m²');
  assert.equal(formatMetricArea(24500), '2,45 ha');
});

test('dossierToGeoJSON exporte Point, LineString et Polygon fermé RFC 7946', () => {
  const fc = dossierToGeoJSON({
    title: 'Test Baie',
    domain: 'mairie',
    visibility: 'link',
    share_token: 'abc123',
    features: [
      { id: 'p1', kind: 'point', label: 'Bouée', coords: [[-1.08, 44.49]], ngf_m: 20.7 },
      { id: 'l1', kind: 'line', label: 'Chenal', coords: [[-1.07, 44.48], [-1.08, 44.49]], length_m: 1200 },
      { id: 'g1', kind: 'polygon', label: 'Baignade', coords: [[-1.08, 44.49], [-1.07, 44.49], [-1.07, 44.48]], area_m2: 50000 },
    ],
  });
  assert.equal(fc.type, 'FeatureCollection');
  assert.equal(fc.features.length, 3);
  assert.equal(fc.features[0].geometry.type, 'Point');
  assert.equal(fc.features[1].geometry.type, 'LineString');
  assert.equal(fc.features[2].geometry.type, 'Polygon');
  assert.deepEqual(fc.features[2].geometry.coordinates[0][0], fc.features[2].geometry.coordinates[0][3]);
});

test('dossierToDXF génère un DXF R12 valide (POINT, POLYLINE ouverte/fermée, TEXT, EOF)', () => {
  const dxf = dossierToDXF({
    title: 'Test DXF',
    features: [
      { id: 'p1', kind: 'point', label: 'Bouée Estey', coords: [[-1.08, 44.49]], ngf_m: 20.7 },
      { id: 'l1', kind: 'line', label: 'Piste cyclable', coords: [[-1.07, 44.48], [-1.08, 44.49]], length_m: 1200 },
      { id: 'g1', kind: 'polygon', label: 'Zone baignade', coords: [[-1.08, 44.49], [-1.07, 44.49], [-1.07, 44.48]], area_m2: 24500 },
    ],
  });
  assert.match(dxf, /\$ACADVER\n1\nAC1009/);
  assert.match(dxf, /0\nPOINT\n8\nSANGUINET_POINTS/);
  assert.match(dxf, /0\nPOLYLINE\n8\nSANGUINET_LIGNES\n66\n1\n70\n0/);
  assert.match(dxf, /0\nPOLYLINE\n8\nSANGUINET_ZONES\n66\n1\n70\n1/);
  assert.match(dxf, /Piste cyclable \(1,20 km\)/);
  assert.match(dxf, /Zone baignade \(2,45 ha\)/);
  assert.match(dxf, /0\nEOF\n$/);
});
