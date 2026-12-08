import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { selectActiveTiles, FULL_RADIUS, HYSTERESIS } from '../src/city/tileGrid.js';
import { isInProtectedHdZone, evaluateTreeCandidate } from '../src/city/cityRules.js';

describe('tileGrid selectActiveTiles & hysteresis', () => {
  it('activates full ring within FULL_RADIUS and keeps it until FULL_RADIUS * HYSTERESIS', () => {
    const cam0 = { x: 250, z: 250 }; // exact center of tile 0,0
    const t0 = selectActiveTiles(cam0.x, cam0.z);
    assert.equal(t0.get('0,0'), 'full');

    // Move to 1650 m away (> 1500 m, < 1500 * 1.15 = 1725 m): hysteresis keeps 'full'
    const t1 = selectActiveTiles(250 + 1650, 250, t0);
    assert.equal(t1.get('0,0'), 'full');

    // Move to 1800 m away (> 1725 m): drops from 'full' to 'lod1'
    const distExit = Math.ceil(FULL_RADIUS * HYSTERESIS) + 75;
    const t2 = selectActiveTiles(250 + distExit, 250, t1);
    assert.equal(t2.get('0,0'), 'lod1');
  });
});

describe('cityRules water, HD zones & forest candidates', () => {
  it('rejects candidates inside HD Sanguinet zones', () => {
    assert.equal(isInProtectedHdZone(4918, -340), true);
    assert.equal(evaluateTreeCandidate(4918, -340, -120, 9.5), null);
  });

  it('rejects candidates in water or sandy beach', () => {
    assert.equal(evaluateTreeCandidate(-1200, -1800, 5, 0), null);
    assert.equal(evaluateTreeCandidate(-1200, -1800, -8, 1.2), null);
  });

  it('produces trees on forested shore outside HD zones', () => {
    let accepted = 0;
    for (let dx = 0; dx < 12; dx++) {
      const cand = evaluateTreeCandidate(-1200 + dx * 25, -1800, -85, 8.0);
      if (cand) {
        accepted++;
        assert.ok(cand.species === 'pine' || cand.species === 'oak');
        assert.ok(cand.scale >= 0.78 && cand.scale <= 1.35);
      }
    }
    assert.ok(accepted > 0);
  });
});
