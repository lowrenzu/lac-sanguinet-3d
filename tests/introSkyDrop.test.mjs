import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { evalGroundEmergence } from '../src/introSequence.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('evalGroundEmergence keeps foundations strictly <= ground elevation (zero sky floating) and unfolds with clockwork overshoot', () => {
  const buryDepth = 2.6;
  const overshoot = 0.06;
  const pivotY = 1.8;

  const pre = evalGroundEmergence(0, buryDepth, overshoot, pivotY);
  assert.equal(pre.started, false);
  assert.ok(pre.scaleY <= 0.05, 'pre-emergence scaleY starts folded under terrain');
  // Un sommet de fondation posé sur terrain y_terr >= pivotY doit rester strictement sous y_terr à t <= 0
  const baseAtPre = pre.offsetY + pre.scaleY * pivotY;
  assert.ok(baseAtPre <= pivotY - buryDepth + 1e-6, `foundation must start buried below ground (${baseAtPre} <= ${pivotY - buryDepth})`);

  let maxScale = 0;
  for (let i = 1; i <= 40; i++) {
    const t = i / 41;
    const s = evalGroundEmergence(t, buryDepth, overshoot, pivotY);
    assert.equal(s.started, true);
    // Vérifie qu'à AUCUN instant la fondation (y_local = pivotY) ne flotte au-dessus du sol (y_world <= pivotY + 1e-6)
    const foundationWorldY = s.offsetY + s.scaleY * pivotY;
    assert.ok(
      foundationWorldY <= pivotY + 1e-5,
      `foundation must never float above terrain pivotY (${foundationWorldY} <= ${pivotY} at t=${t})`,
    );
    // Et pour un terrain intérieur plus élevé (y_terr = 5.0 m >= pivotY), la fondation ne flotte jamais non plus
    const inlandTerrainY = 5.0;
    const inlandFoundationY = s.offsetY + s.scaleY * inlandTerrainY;
    assert.ok(
      inlandFoundationY <= inlandTerrainY + 1e-5,
      `inland foundation must never float above terrain (${inlandFoundationY} <= ${inlandTerrainY} at t=${t})`,
    );
    if (s.scaleY > maxScale) maxScale = s.scaleY;
  }
  assert.ok(maxScale > 1.04, `emergence should exhibit tactile clockwork overshoot (maxScale=${maxScale})`);

  const done = evalGroundEmergence(1, buryDepth, overshoot, pivotY);
  assert.equal(done.done, true);
  assert.equal(done.offsetY, 0);
  assert.equal(done.scaleY, 1);
  assert.equal(done.flashAlpha, 0);
  assert.equal(done.ringAlpha, 0);
});

test('evalGroundEmergence : hauteur et halo continus (aucun saut à la crête)', () => {
  let prev = evalGroundEmergence(0);
  for (let i = 1; i <= 1000; i++) {
    const s = evalGroundEmergence(i / 1000);
    assert.ok(Math.abs(s.scaleY - prev.scaleY) < 0.01, `saut de hauteur à t=${i / 1000}`);
    assert.ok(Math.abs(s.ringAlpha - prev.ringAlpha) < 0.02, `saut de halo à t=${i / 1000}`);
    prev = s;
  }
});

test('index.html integrates inline 3D loader without static heavy imports and chains directly into portalInline3D', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="pt-inline-loader"'), 'index.html must include #pt-inline-loader');
  assert.ok(indexHtml.includes('id="pt-launch-3d"'), 'index.html must wire #pt-launch-3d');
  assert.ok(indexHtml.includes('portalInline3D.js'), 'index.html must dynamically launch portalInline3D.js');
  assert.ok(!/<script[^>]+src="\/src\/main\.js"/i.test(indexHtml), 'index.html must not statically load /src/main.js');
});
