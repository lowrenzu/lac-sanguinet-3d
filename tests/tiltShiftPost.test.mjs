import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAdaptiveTiltShift } from '../src/tiltShiftPost.js';

test('computeAdaptiveTiltShift disables cleanly in walk mode, wireframe intro, or intensity 0', () => {
  assert.equal(computeAdaptiveTiltShift({ camY: 45, walking: true }).strength, 0);
  assert.equal(computeAdaptiveTiltShift({ camY: 45, introActive: true, introReveal: false }).strength, 0);
  assert.equal(computeAdaptiveTiltShift({ camY: 45, userIntensity: 0 }).strength, 0);
  assert.equal(computeAdaptiveTiltShift({ camY: 10 }).strength, 0);
});

test('computeAdaptiveTiltShift activates at aerial/diorama altitudes and eases at high orbit', () => {
  const hero = computeAdaptiveTiltShift({ camY: 41, camDist: 210, pitchRad: 0.20, userIntensity: 1.0 });
  assert.ok(hero.strength > 0.9, `expected strong diorama strength at Beaurivage hero view, got ${hero.strength}`);
  assert.ok(hero.focusY < 0.44, `expected lower focus band for oblique horizon view, got ${hero.focusY}`);
  assert.ok(hero.maxBlurPx >= 4.5 && hero.maxBlurPx <= 7.0);

  const high = computeAdaptiveTiltShift({ camY: 3400, camDist: 4200, pitchRad: 0.85, userIntensity: 1.0 });
  assert.ok(high.strength < hero.strength, `expected high orbit strength (${high.strength}) < hero (${hero.strength})`);
  assert.ok(high.focusY > hero.focusY, `expected centered focus band for steep view (${high.focusY})`);
});

test('computeAdaptiveTiltShift blooms gently during final intro glide', () => {
  const reveal = computeAdaptiveTiltShift({ camY: 120, camDist: 400, introActive: true, introReveal: true });
  assert.ok(reveal.strength > 0.5 && reveal.strength < 0.8, `expected gentle reveal strength, got ${reveal.strength}`);
});
