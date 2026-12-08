import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdaptiveLakeBloom,
  shouldBypassPostComposer,
  stepGtaoAutoGuard,
} from '../src/lakePostComposer.js';

test('computeAdaptiveLakeBloom module le bloom selon heure solaire et phase intro', () => {
  const off = computeAdaptiveLakeBloom({ hour: 19.6, userBloom: 0 });
  assert.equal(off.enabled, false);
  assert.equal(off.strength, 0);

  const wireIntro = computeAdaptiveLakeBloom({ hour: 19.6, userBloom: 1.0, introActive: true, introReveal: false });
  assert.equal(wireIntro.enabled, false);
  assert.equal(wireIntro.strength, 0);

  const noon = computeAdaptiveLakeBloom({ hour: 13.0, userBloom: 1.0 });
  const sunset = computeAdaptiveLakeBloom({ hour: 19.5, userBloom: 1.0 });
  const night = computeAdaptiveLakeBloom({ hour: 22.5, userBloom: 1.0 });

  assert.equal(noon.enabled, true);
  assert.ok(sunset.strength > noon.strength, `sunset (${sunset.strength}) > noon (${noon.strength})`);
  assert.ok(night.strength > sunset.strength, `night (${night.strength}) > sunset (${sunset.strength})`);
  assert.ok(sunset.threshold < noon.threshold, 'seuil golden hour plus bas qu’à midi');
  assert.ok(night.threshold < sunset.threshold, 'seuil nuit plus bas pour les lampadaires');
});

test('shouldBypassPostComposer court-circuite WebXR, post=0 et passes toutes nulles', () => {
  assert.equal(shouldBypassPostComposer({ xrPresenting: true, tiltStrength: 1, bloomStrength: 0.2, gtaoActive: true }), true);
  assert.equal(shouldBypassPostComposer({ postEnabled: false, tiltStrength: 1, bloomStrength: 0.2, gtaoActive: true }), true);
  assert.equal(shouldBypassPostComposer({ postEnabled: true, tiltStrength: 0, bloomStrength: 0, gtaoActive: false }), true);
  assert.equal(shouldBypassPostComposer({ postEnabled: true, tiltStrength: 0, bloomStrength: 0.12, gtaoActive: false }), false);
  assert.equal(shouldBypassPostComposer({ postEnabled: true, tiltStrength: 0, bloomStrength: 0, gtaoActive: true }), false);
});

test('stepGtaoAutoGuard coupe sur Ortho/GPU intégré et applique hystérésis FPS', () => {
  const s = {};
  assert.equal(stepGtaoAutoGuard(16, s, { integrated: true, userGtao: true }), false);
  assert.equal(stepGtaoAutoGuard(16, s, { isMobile: true, userGtao: true }), false);
  assert.equal(stepGtaoAutoGuard(16, s, { isOrtho: true, userGtao: true }), false);
  assert.equal(stepGtaoAutoGuard(16, s, { userGtao: false }), false);
  assert.equal(stepGtaoAutoGuard(16, s, { userGtao: true }), true);

  // Dégradation après trames lentes soutenues (> 25.5 ms)
  for (let i = 0; i < 65; i++) {
    stepGtaoAutoGuard(34, s, { userGtao: true });
  }
  assert.equal(s.degraded, true);
  assert.equal(stepGtaoAutoGuard(20, s, { userGtao: true }), false, 'reste coupé à 50 FPS (hystérésis)');

  // Réactivation uniquement après retour durable à >= 60 FPS (< 16.5 ms)
  for (let i = 0; i < 120; i++) {
    stepGtaoAutoGuard(13.5, s, { userGtao: true });
  }
  assert.equal(s.degraded, false);
  assert.equal(stepGtaoAutoGuard(14, s, { userGtao: true }), true);
});
