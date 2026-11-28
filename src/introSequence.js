// Séquence d'ouverture cinématique (extraite de src/main.js), un seul plan-séquence de 7 s en 3 actes continus :
// Acte I   « Mise en place » (0 → 2,1 s) : la caméra part à la verticale, sur le dessin de l'écran de chargement,
//          et descend ; l'onde transforme la maquette bleue en relief réel, lac vide, exagération jusqu'à ×32.
// Acte II  « La crue » (2,0 → 4,8 s) : rase-mottes cap à l'ouest vers la fosse ; l'eau monte depuis la fosse et le
//          talweg de la Gourgue jusqu'à la cote du curseur.
// Acte III « Le décor » (4,5 → 7 s) : bâtiments, routes et décors s'élèvent, le relief revient au curseur et la
//          caméra se pose sur la vue d'accueil.
// Tout geste (clic, molette, touche) coupe la caméra et révèle l'interface ; la lumière finit seule (design.md).
import * as THREE from 'three';
import { animate, cubicBezier, easeInOut, easeOut } from 'motion';

const INTRO_MS = 6400;         // 6,4 s rythmés : 1) travelling dynamique (0→2,95s) · 2) crue sur vue posée (2,95→4,85s) · 3) éclosion du décor (4,75→6,4s)
const INTRO_HOUR_FROM = 7.2;   // aube rasante dorée qui sculpte la cuvette et les talus
const EXAG_PEAK = 28;          // relief accentué pendant le survol 3D filaire et la crue
const DRY_DELTA = -21.8;       // cuvette entièrement vide : sous le point le plus profond de la fosse (21,67 m)
export const REVEAL = [
  ['ui', 20, 10], ['top-tools', 90, 10], ['zone-map-card', 140, 10],
  ['pois', 190, 0], ['bottom-bar', 240, 10], ['sonar-box', 290, 10],
];

const clamp01 = (a, b, x) => Math.min(Math.max((x - a) / (b - a), 0), 1);
const smooth01 = (a, b, x) => easeInOut(clamp01(a, b, x));
const easeCam = cubicBezier(0.22, 0.04, 0.16, 1);   // départ vif, plongée dynamique, atterrissage velouté sur HOME
const easeLand = cubicBezier(0.16, 1, 0.3, 1);
const easeFill = cubicBezier(0.28, 0.08, 0.22, 1);  // montée franche depuis la fosse, décélération douce sur les plages
const easeRise = cubicBezier(0.16, 1, 0.3, 1);      // éclosion nerveuse et nette du relief et des décors

export function createIntroController({
  $, cam, ctl, renderer, scene, env, studioBg, HOME, INTRO_FROM,
  uniforms, waterU, water, morphShared, geo, ignBuildings, roadsLayer, riseRoots, archeo,
  getLakeDecor, getExag, setExag, getCurNgf, setCurNgf, getWaterDelta, setWaterDelta,
  getWaterY, isLakeOnly, applyExag, setTerrainDetail, syncArcheoExag, syncSceneryVisibility,
  syncLakeOnly, setLoaderPaused, updateViewShiftWant, getViewShiftWant, setViewShift, getLoadEl,
  willAutoStartTour, onIntroDone,
}) {
  const DEFAULT_FOV = cam.fov;
  const titleEl = $('intro-title');
  let intro = null, sunAnim = null, titleAnim = null;
  let morphRoadsShown = null, morphDecorShown = null;
  let lastCamFov = -1, lastOffX = 1e9, lastOffY = 1e9;
  const tmpPos = new THREE.Vector3(), tmpTgt = new THREE.Vector3();
  const fs0 = { r: 0, g: 0, b: 0 }, fs1 = { r: 0, g: 0, b: 0 };

  // Pastille discrète « Passer l'intro » pendant le survol (disparaît automatiquement dès la fin ou au clic)
  let skipPill = document.getElementById('intro-skip-pill');
  if (!skipPill) {
    skipPill = document.createElement('button');
    skipPill.id = 'intro-skip-pill';
    skipPill.type = 'button';
    skipPill.textContent = 'Passer l’intro · Échap';
    skipPill.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:25;padding:7px 14px;border-radius:999px;border:1px solid rgba(186,230,253,0.28);background:rgba(6,15,26,0.68);backdrop-filter:blur(10px);color:rgba(224,242,254,0.88);font:500 11.5px/1 Inter,system-ui,sans-serif;letter-spacing:0.04em;cursor:pointer;opacity:0;pointer-events:none;transition:opacity 0.28s ease;';
    document.body.appendChild(skipPill);
  }
  const setSkipVisible = show => {
    if (!skipPill) return;
    skipPill.style.opacity = show ? '1' : '0';
    skipPill.style.pointerEvents = show ? 'auto' : 'none';
  };

  const setPropsForMorph = (showLand, showRoads, riseScale = 1) => {
    const on = showLand && !isLakeOnly();
    const bldgVis = on && $('bldg').checked;
    if (ignBuildings.mesh.visible !== bldgVis) ignBuildings.mesh.visible = bldgVis;
    const wantRoads = Boolean(showRoads && !isLakeOnly() && (!$('roads') || $('roads').checked));
    if (morphRoadsShown !== wantRoads) {
      morphRoadsShown = wantRoads;
      roadsLayer.setVisible(wantRoads);
    }
    const lakeDecor = getLakeDecor();
    const wantDecor = Boolean(showRoads && !isLakeOnly() && (!$('decor') || $('decor').checked));
    if (lakeDecor && morphDecorShown !== wantDecor) {
      morphDecorShown = wantDecor;
      lakeDecor.setVisible(wantDecor);
    }
    const sy = THREE.MathUtils.clamp(riseScale, 0.015, 1);
    for (const r of riseRoots) r.scale.y = sy;
  };

  // Exagération affichée = exagération du curseur (sommets CPU) + supplément GPU (uExagBoost)
  const setShownExag = (shown, base) => {
    uniforms.uExag.value = shown;
    uniforms.uExagBoost.value = shown - base;
  };

  const startIntro = (wireState = null) => {
    // État de la maquette filaire inutilisable (fenêtre de taille nulle au chargement, valeurs non finies) : départ par défaut
    const okVec = v => v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
    if (wireState && (!okVec(wireState.pos) || !okVec(wireState.target) || wireState.pos.distanceTo(wireState.target) < 800)) wireState = null;
    const fromPos = wireState?.pos ? wireState.pos.clone() : INTRO_FROM.pos.clone();
    const fromTgt = wireState?.target ? wireState.target.clone() : INTRO_FROM.target.clone();
    const goalExag = +$('exag').value;
    // Démarre à plat (×1,0) en raccord exact avec le lac 2D vertical, puis se creuse en volume 3D filaire !
    const startExag = wireState?.exag ? THREE.MathUtils.clamp(wireState.exag, 1, 36) : 1.0;

    // Les sommets restent à l'exagération du curseur pendant toute la séquence ; le relief animé passe par le GPU
    if (Math.abs(getExag() - goalExag) > 0.02) {
      setExag(goalExag);
      applyExag(true);
    }

    const uiPanelW = innerWidth >= 640 && !$('ui').classList.contains('collapsed') ? ($('ui').offsetWidth + 14) * 0.5 : 0;
    const portrait = innerHeight > innerWidth * 1.05;

    // Un seul grand arc continu (CatmullRomCurve3 centripète : zéro demi-tour, zéro à-coup de tangente)
    const camCurve = new THREE.CatmullRomCurve3(
      portrait
        ? [
            fromPos.clone(),
            new THREE.Vector3(1200, 10200, 5800),
            new THREE.Vector3(3600, 7600, 3200),
            new THREE.Vector3(5800, 8600, 1200),
            HOME.pos.clone(),
          ]
        : [
            fromPos.clone(),
            new THREE.Vector3(1400, 7400, 6200),    // bascule ample vers une vue 3/4 3D filaire
            new THREE.Vector3(3400, 2600, 2600),    // descente continue sur le canyon de la Gourgue
            new THREE.Vector3(5200, 1450, 450),     // virage panoramique au-dessus de la baie qui se remplit
            HOME.pos.clone(),
          ],
      false,
      'centripetal'
    );
    const tgtCurve = new THREE.CatmullRomCurve3(
      portrait
        ? [
            fromTgt.clone(),
            new THREE.Vector3(-400, -80, -500),
            new THREE.Vector3(-700, -100, -850),
            HOME.target.clone(),
          ]
        : [
            fromTgt.clone(),
            new THREE.Vector3(700, -120, -450),
            new THREE.Vector3(2100, -180, -880),
            new THREE.Vector3(3200, -60, -1020),
            HOME.target.clone(),
          ],
      false,
      'centripetal'
    );

    intro = {
      elapsed: 0,
      camPath: (u, out) => camCurve.getPoint(u, out),
      tgtPath: (u, out) => tgtCurve.getPoint(u, out),
      fov0: wireState?.fov || 40,
      fov1: DEFAULT_FOV,
      offX0: wireState?.offsetX || 0,
      offY0: wireState?.offsetY || 0,
      offX1: -uiPanelW,
      exag0: startExag,
      exag1: goalExag,
      exagPeak: Math.max(goalExag, EXAG_PEAK),
      goalNgf: getCurNgf(),
      goalDelta: getWaterDelta(),
      bootSceneryExag: getExag(),
      bootSceneryDelta: getWaterDelta(),
    };

    ctl.target.copy(fromTgt);
    cam.position.copy(fromPos);
    cam.lookAt(ctl.target);
    cam.fov = intro.fov0;
    if (Math.abs(intro.offX0) > 0.5 || Math.abs(intro.offY0) > 0.5) {
      cam.setViewOffset(innerWidth, innerHeight, intro.offX0, intro.offY0, innerWidth, innerHeight);
    } else {
      cam.clearViewOffset();
    }
    cam.updateProjectionMatrix();
    setShownExag(intro.exag0, goalExag);

    // Démarre cuvette sèche sous l'état 100 % filaire non éclairé (#060f1a exact, zéro couture)
    setWaterDelta(DRY_DELTA);
    uniforms.uWaterDelta.value = DRY_DELTA;
    waterU.uWaterDelta.value = DRY_DELTA;
    water.position.y = DRY_DELTA * intro.exag0;
    water.visible = false;
    uniforms.uIntroDry.value = 1;

    setLoaderPaused(true);
    morphRoadsShown = null;
    morphDecorShown = null;
    renderer.shadowMap.needsUpdate = false;
    setTerrainDetail(true, true);

    morphShared.uMorph.value = 0;
    morphShared.uMorphRadius.value = -950;
    morphShared.uFillGlow.value = 0;
    env.skyObj.visible = false;
    env.setSkyAlpha(0);
    scene.background = studioBg;
    scene.fog.color.copy(studioBg);
    scene.fog.density = 0;
    setPropsForMorph(false, false, 0.02);

    sunAnim = { elapsed: 0, from: INTRO_HOUR_FROM, to: +$('hour').value };
    env.applyHour(INTRO_HOUR_FROM, true, true);
    env.setSkyAlpha(0);
    scene.fog.color.copy(studioBg);
    scene.fog.density = 0;

    if (titleEl) {
      if (titleAnim) titleAnim.cancel();
      titleEl.style.transition = '';
      titleEl.style.opacity = '';
      titleAnim = titleEl.animate([
        { opacity: 1, transform: 'translate(-50%, -50%)', offset: 0 },
        { opacity: 1, transform: 'translate(-50%, -50%)', offset: 0.48, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
        { opacity: 0, transform: 'translate(-50%, calc(-50% - 12px))', offset: 1 },
      ], { duration: 2100, delay: 0, fill: 'both' });
    }
    lastCamFov = -1; lastOffX = 1e9; lastOffY = 1e9;
    setSkipVisible(true);
  };

  const endIntro = () => {
    if (!intro) return;
    const { exag1: finalExag, goalNgf, goalDelta, elapsed, bootSceneryExag, bootSceneryDelta } = intro;
    const skippedEarly = elapsed < INTRO_MS * 0.96;
    intro = null;
    cam.fov = DEFAULT_FOV;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    if (skippedEarly) {
      ctl.target.copy(HOME.target);
      cam.position.copy(HOME.pos);
    } else if (ctl.target.y < 0) {
      ctl.target.y = 0;
    }
    ctl.update();

    // Fin du relief GPU : tout revient à l'exagération du curseur, portée par les sommets
    uniforms.uExagBoost.value = 0;
    uniforms.uIntroDry.value = 0;
    if (Math.abs(getExag() - finalExag) > 0.02) {
      setExag(finalExag);
      applyExag(true);
    }
    uniforms.uExag.value = finalExag;
    $('exv').textContent = '×' + Math.round(finalExag);
    if (Math.abs(finalExag - bootSceneryExag) > 0.02) {
      setTimeout(() => {
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
      }, 260);
    }
    setCurNgf(goalNgf);
    setWaterDelta(goalDelta);
    uniforms.uWaterDelta.value = goalDelta;
    waterU.uWaterDelta.value = goalDelta;
    water.position.y = getWaterY();
    const dryNow = Boolean($('drylake') && $('drylake').checked);
    waterU.uFade.value = dryNow ? 0 : 1;
    water.visible = !dryNow;

    morphShared.uMorph.value = 1;
    morphShared.uMorphRadius.value = 200000;
    morphShared.uFillGlow.value = 0;
    if (skippedEarly || sunAnim) {
      sunAnim = null;
      env.applyHour(+$('hour').value, false, true);
    }
    env.setSkyAlpha(isLakeOnly() ? 0 : 1);
    env.skyObj.visible = !isLakeOnly();
    scene.background = isLakeOnly() ? studioBg : null;
    const deferToTour = !skippedEarly && Boolean(willAutoStartTour?.());
    morphRoadsShown = null;
    morphDecorShown = null;
    if (deferToTour) {
      // Avant la présentation : aucun bâtiment 3D, route ni décor 3D n'apparaît prématurément
      setPropsForMorph(false, false, 0.02);
    } else {
      setPropsForMorph(true, true, 1);
      if (Math.abs(finalExag - bootSceneryExag) > 0.02 || Math.abs(goalDelta - bootSceneryDelta) > 0.01) {
        syncArcheoExag();
      } else {
        archeo.updateExag(getExag(), getWaterY(), dryNow);
        syncSceneryVisibility(Boolean(getLakeDecor() || !skippedEarly));
      }
      syncLakeOnly();
    }
    setTerrainDetail(false, false, false);
    // Déporte la passe d'ombre 2048² à la frame suivante pour une révélation du HUD à 60 FPS sans micro-gel
    requestAnimationFrame(() => env.updateShadowFocus(cam.position, ctl.target, true));
    setTimeout(() => setLoaderPaused(false), 260);
    setTimeout(() => { const loadEl = getLoadEl(); if (loadEl && loadEl.isConnected) loadEl.remove(); }, 400);
    setSkipVisible(false);

    document.body.classList.remove('intro');
    updateViewShiftWant();
    const want = getViewShiftWant();
    setViewShift(want);
    if (want > 0.25) cam.setViewOffset(innerWidth, innerHeight, -want, 0, innerWidth, innerHeight);
    else cam.clearViewOffset();
    renderer.render(scene, cam);
    if (!deferToTour) {
      // Révélation chorégraphiée du HUD via Motion Timeline Sequence
      const revealSeq = [];
      for (const [id, delay, dy] of REVEAL) {
        const el = $(id);
        if (el) {
          revealSeq.push([
            el,
            { opacity: [0, 1], y: [dy, 0] },
            { duration: 0.42, at: delay / 1000, ease: [0.16, 1, 0.3, 1] },
          ]);
        }
      }
      if (revealSeq.length) animate(revealSeq);
    }
    if (titleEl) {
      if (titleAnim) { titleAnim.cancel(); titleAnim = null; }
      titleEl.style.opacity = '0';
    }
    onIntroDone?.({ skippedEarly, deferToTour });
  };

  const cancelSun = () => { sunAnim = null; };
  skipPill?.addEventListener('click', endIntro);
  renderer.domElement.addEventListener('wheel', endIntro, { passive: true });
  addEventListener('keydown', e => { if (intro && !e.repeat) endIntro(); });

  const stepIntro = dt => {
    // Pas borné à 50 ms par image (design.md) : aucun saut après un à-coup
    intro.elapsed += Math.min(dt, 50);
    // Outil de réglage : window.__introFreeze = 0..1 fige la séquence à cette fraction (captures comparables)
    if (typeof window.__introFreeze === 'number') intro.elapsed = window.__introFreeze * INTRO_MS;
    const k = Math.min(Math.max(intro.elapsed / INTRO_MS, 0), 1);

    // ---- Phase 1 (0.00 -> 0.46) : travelling caméra dynamique qui plonge puis se pose sur HOME
    const kc = easeCam(clamp01(0.02, 0.46, k));
    intro.camPath(kc, tmpPos);
    intro.tgtPath(kc, tmpTgt);
    ctl.target.copy(tmpTgt);
    cam.position.copy(tmpPos);
    cam.lookAt(ctl.target);

    // Respiration de focale vive pendant la plongée (+5,5°) : ne recalcule la matrice de projection que si nécessaire
    const fovK = smooth01(0.04, 0.46, k);
    const nextFov = intro.fov0 + (intro.fov1 - intro.fov0) * fovK + 5.5 * Math.sin(Math.PI * smooth01(0.08, 0.45, k));
    const offDecay = 1 - smooth01(0.0, 0.24, k);
    const landShiftK = smooth01(0.32, 0.48, k);
    const curOffX = intro.offX0 * offDecay + intro.offX1 * landShiftK;
    const curOffY = intro.offY0 * offDecay;
    if (Math.abs(nextFov - lastCamFov) > 0.015 || Math.abs(curOffX - lastOffX) > 0.2 || Math.abs(curOffY - lastOffY) > 0.2) {
      lastCamFov = nextFov; lastOffX = curOffX; lastOffY = curOffY;
      cam.fov = nextFov;
      if (Math.abs(curOffX) > 0.25 || Math.abs(curOffY) > 0.25) {
        cam.setViewOffset(innerWidth, innerHeight, curOffX, curOffY, innerWidth, innerHeight);
      } else {
        cam.clearViewOffset();
      }
      cam.updateProjectionMatrix();
    }

    // Relief : jaillit vite en 3D filaire dès le début du travelling (0.02 -> 0.19), puis redescend avec la crue (0.58 -> 0.84)
    const up = easeRise(clamp01(0.02, 0.19, k));
    const down = smooth01(0.58, 0.84, k);
    const shownExag = intro.exag0 + (intro.exagPeak - intro.exag0) * up + (intro.exag1 - intro.exagPeak) * down * up;
    setShownExag(shownExag, intro.exag1);

    // Onde lumineuse cyan->or vive (0.22 -> 0.42) qui cristallise le filaire juste avant l'atterrissage sur HOME
    const waveK = clamp01(0.22, 0.42, k);
    morphShared.uMorph.value = clamp01(0.20, 0.45, k);
    morphShared.uMorphRadius.value = waveK <= 0.001
      ? -950
      : -950 + waveK * (1.55 - 0.55 * waveK) * 19500 + smooth01(0.37, 0.45, k) * 195000;

    // ---- Phase 2 (0.46 -> 0.76, ~2,5 s, caméra posée sur HOME) : montée vive puis douce des eaux depuis −21,8 m
    const fillRaw = clamp01(0.46, 0.76, k);
    const fillCurve = easeFill(fillRaw);
    const nextDelta = DRY_DELTA * (1 - fillCurve) + intro.goalDelta * fillCurve;
    setWaterDelta(nextDelta);
    uniforms.uWaterDelta.value = nextDelta;
    waterU.uWaterDelta.value = nextDelta;
    water.position.y = nextDelta >= 0 ? nextDelta * (1 + (shownExag - 1) * 0.04) : nextDelta * shownExag;
    waterU.uFade.value = 1;
    water.visible = !($('drylake') && $('drylake').checked) && nextDelta > DRY_DELTA + 0.12;
    morphShared.uFillGlow.value = Math.sin(Math.PI * fillRaw) * 1.75 * (1 - smooth01(0.71, 0.81, k));
    uniforms.uIntroDry.value = 1 - smooth01(0.68, 0.80, k);

    // ---- Phase 3 (0.74 -> 1.00, ~2,2 s) : éclosion du décor uniquement hors 1re visite (sinon révélé dans la présentation)
    if (k > 0.74 && !willAutoStartTour?.()) {
      const riseT = clamp01(0.74, 0.96, k);
      setPropsForMorph(true, riseT > 0.18, easeRise(riseT));
    }

    // ---- Ciel et atmosphère : s'ouvrent franchement dès que la crue démarre sur la vue posée (0.48 -> 0.72)
    if (!isLakeOnly()) {
      const skyK = smooth01(0.48, 0.72, k);
      const showSky = skyK > 0.002;
      if (env.skyObj.visible !== showSky) {
        env.skyObj.visible = showSky;
        scene.background = showSky ? null : studioBg;
      }
      if (showSky) env.setSkyAlpha(skyK);
      const outCS = renderer.outputColorSpace || THREE.SRGBColorSpace;
      studioBg.getRGB(fs0, outCS);
      env.fogColor.getRGB(fs1, outCS);
      scene.fog.color.setRGB(
        fs0.r + (fs1.r - fs0.r) * skyK,
        fs0.g + (fs1.g - fs0.g) * skyK,
        fs0.b + (fs1.b - fs0.b) * skyK,
        outCS
      );
      scene.fog.density = env.getFogDensity() * skyK;
    }

    if (k >= 1) endIntro();
  };

  let sunThrottle = 0;
  const stepSun = dt => {
    sunAnim.elapsed += Math.min(dt, 50);
    sunThrottle += dt;
    const k = Math.min(Math.max(sunAnim.elapsed / INTRO_MS, 0), 1);
    if (k < 1 && sunThrottle < 45) return; // limite applyHour à ~22 Hz pendant l'intro (zéro saccade CPU)
    sunThrottle = 0;
    env.applyHour(sunAnim.from + (sunAnim.to - sunAnim.from) * easeLand(k), k < 1, Boolean(intro));
    if (k >= 1) sunAnim = null;
  };

  return {
    startIntro,
    endIntro,
    stepIntro,
    stepSun,
    cancelSun,
    isActive: () => Boolean(intro),
    hasSunAnim: () => Boolean(sunAnim),
  };
}
