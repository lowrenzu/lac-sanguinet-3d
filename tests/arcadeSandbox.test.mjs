import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VEHICLE_SPECS,
  isVehicleTerrainAllowed,
  stepHeliAltitude,
  formatArcadeValue,
} from '../src/hub/sandboxRules.js';

test('VEHICLE_SPECS couvre les 4 véhicules du sandbox', () => {
  assert.deepEqual(VEHICLE_SPECS.map(v => v.id), ['drive', 'boat', 'fly', 'cycle']);
});

test('isVehicleTerrainAllowed applique les contraintes eau/terre/air', () => {
  assert.equal(isVehicleTerrainAllowed('boat', 3.5), true);
  assert.equal(isVehicleTerrainAllowed('boat', -2.0), false);
  assert.equal(isVehicleTerrainAllowed('drive', -5.0), true);
  assert.equal(isVehicleTerrainAllowed('drive', 4.0), false);
  assert.equal(isVehicleTerrainAllowed('cycle', -1.2), true);
  assert.equal(isVehicleTerrainAllowed('fly', 18.0), true);
  assert.equal(isVehicleTerrainAllowed('fly', -12.0), true);
});

test('stepHeliAltitude borne l’altitude entre le plancher et 620 m', () => {
  assert.equal(stepHeliAltitude(10, 8, -1, 1), 8);
  assert.equal(stepHeliAltitude(615, 8, 1, 1), 620);
  assert.equal(stepHeliAltitude(40, 8, 1, 0.5), 52);
});

test('formatArcadeValue formate chronos et montants GTA', () => {
  assert.equal(formatArcadeValue('tour_mairie', 44.8), '44,80 s');
  assert.equal(formatArcadeValue('grand_tour', 118.4), '1 min 58,40 s');
  assert.equal(formatArcadeValue('gta_cascades', 1850), '1\u202f850 €'.replace('\u202f', Math.round(1850).toLocaleString('fr-FR').includes('\u202f') ? '\u202f' : ' '));
});
