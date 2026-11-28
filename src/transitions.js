// Système unifié de transitions fluides (scènes 3D, portails inter-pages, morphing shader & contrôles segmentés) :
// - Portail cinématique inter-zones (#lac-portal) avec plongée caméra 3D coordonnée et compatibilité mode autonome
// - Arrivée orbitale soyeuse et révélation en cascade de l'interface sur les 4 maquettes
// - Banque d'interpolateurs scalaires zéro-allocation pour les fondus optiques de shaders (rendu, eau, isobathes, lumière)
// - Curseur de verre glissant (GPU translate3d) sous tous les commutateurs segmentés (.seg)
// Respecte intégralement design.md (--glass-bg-strong, graisse 300, rayons 16/10/7/999 px, prefers-reduced-motion).

import * as THREE from 'three';
import { LAKE_ZONES } from './lakeZones.js';

const easeOutVelvet = t => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3.4);
const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Banque légère de transitions scalaires sans allocation par image.
 */
export function createTweenBank(reducedMotion = false) {
  const slots = new Map();

  const to = (key, fromVal, toVal, durationMs, onApply, easing = 'out') => {
    if (reducedMotion || durationMs <= 0 || Math.abs(toVal - fromVal) < 1e-5) {
      slots.delete(key);
      onApply(toVal, 1);
      return;
    }
    let s = slots.get(key);
    if (!s) {
      s = { from: 0, to: 0, elapsed: 0, ms: 1, onApply: null, easeFn: easeOutVelvet };
      slots.set(key, s);
    }
    s.from = fromVal;
    s.to = toVal;
    s.elapsed = 0;
    s.ms = durationMs;
    s.onApply = onApply;
    s.easeFn = easing === 'inout' ? easeInOutCubic : easeOutVelvet;
  };

  const color = (key, fromHexOrCol, toHexOrCol, durationMs, targetColor, easing = 'out') => {
    if (!targetColor) return;
    if (reducedMotion || durationMs <= 0) {
      slots.delete(key);
      targetColor.set(toHexOrCol);
      return;
    }
    const cA = new THREE.Color(fromHexOrCol);
    const cB = new THREE.Color(toHexOrCol);
    if (Math.abs(cA.r - cB.r) + Math.abs(cA.g - cB.g) + Math.abs(cA.b - cB.b) < 1e-4) {
      slots.delete(key);
      targetColor.copy(cB);
      return;
    }
    to(key, 0, 1, durationMs, v => {
      targetColor.copy(cA).lerp(cB, v);
    }, easing);
  };

  const cancel = key => { slots.delete(key); };

  const step = dtMs => {
    if (slots.size === 0) return false;
    const dt = Math.min(Math.max(dtMs, 0), 64);
    for (const [key, s] of slots) {
      s.elapsed += dt;
      const k = Math.min(s.elapsed / s.ms, 1);
      const e = s.easeFn(k);
      s.onApply(s.from + (s.to - s.from) * e, k);
      if (k >= 1) slots.delete(key);
    }
    return true;
  };

  return {
    to,
    color,
    cancel,
    step,
    get active() { return slots.size > 0; },
  };
}

let portalCssInjected = false;
function ensurePortalStyles() {
  if (portalCssInjected || typeof document === 'undefined') return;
  portalCssInjected = true;
  const st = document.createElement('style');
  st.id = 'lac-transitions-css';
  st.textContent = `
    #lac-portal {
      position: fixed;
      inset: 0;
      z-index: 90;
      display: grid;
      place-items: center;
      pointer-events: none;
      opacity: 0;
      background:
        radial-gradient(ellipse 64% 56% at 50% 50%, rgba(10, 25, 42, 0.78) 0%, rgba(6, 15, 26, 0.96) 74%, #060f1a 100%);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      will-change: opacity;
      transition: opacity 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #lac-portal.active {
      opacity: 1;
      pointer-events: auto;
    }
    #lac-portal-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 9px 18px;
      border-radius: 999px;
      background: var(--glass-bg-strong);
      box-shadow: var(--ring, 0 0 0 1px rgba(255, 255, 255, 0.09)), 0 20px 52px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.10);
      color: var(--text, #eef5fc);
      font-size: 13px;
      letter-spacing: 0.005em;
      transform: translate3d(0, 8px, 0) scale(0.97);
      opacity: 0;
      will-change: transform, opacity;
      transition:
        transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        opacity 0.20s ease;
    }
    #lac-portal.active #lac-portal-pill {
      transform: translate3d(0, 0, 0) scale(1);
      opacity: 1;
    }
    @keyframes lacPortalPulse {
      0%, 100% { transform: scale(1); opacity: 0.82; }
      50% { transform: scale(1.38); opacity: 1; }
    }
    #lac-portal-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent, #38bdf8);
      box-shadow: 0 0 10px rgba(56, 189, 248, 0.85);
      flex-shrink: 0;
    }
    #lac-portal.active #lac-portal-dot {
      animation: lacPortalPulse 0.85s ease-in-out infinite;
    }
    #lac-portal-sub {
      color: var(--muted, rgba(203, 219, 236, 0.85));
      font-size: 11.5px;
      padding-left: 8px;
      border-left: 1px solid rgba(255, 255, 255, 0.12);
    }
  `;
  document.head.appendChild(st);
}

function resolveZoneFromHref(href) {
  const m = /^\.?\/?(index|gourgue|caton|ports|sanguinet|musee)\.html(\?.*)?$/.exec(href || '');
  if (!m) return null;
  const page = m[1];
  const query = m[2] || '';
  if (page === 'ports') {
    const pk = new URLSearchParams(query).get('port') || 'beaurivage';
    const z = LAKE_ZONES.find(it => it.portKey === pk);
    return { page, query, zone: z || { name: 'Maquettes des Ports', sub: '6 ports en coupe', box: null } };
  }
  if (page === 'musee') {
    return { page, query, zone: { name: 'Musée du Lac · Histoire 3D', sub: '3 800 ans de submersion', box: null } };
  }
  const z = LAKE_ZONES.find(it => it.page === page) || LAKE_ZONES[0];
  return { page, query, zone: z };
}

/**
 * Installe une transition cinématique fluide lors du passage entre la vue du lac et les maquettes (et inversement).
 */
export function installPageTransitions({ reducedMotion = false, onBeforeLeave = null } = {}) {
  ensurePortalStyles();
  if (typeof window !== 'undefined') window.__lacPortalReady = true;

  let portal = document.getElementById('lac-portal');
  if (!portal) {
    portal = document.createElement('div');
    portal.id = 'lac-portal';
    portal.setAttribute('aria-hidden', 'true');
    portal.innerHTML = `
      <div id="lac-portal-pill">
        <span id="lac-portal-dot"></span>
        <span id="lac-portal-name"></span>
        <span id="lac-portal-sub"></span>
      </div>
    `;
    document.body.appendChild(portal);
  }
  const nameEl = portal.querySelector('#lac-portal-name');
  const subEl = portal.querySelector('#lac-portal-sub');

  let navigating = false;
  const resetPortal = () => {
    navigating = false;
    portal.classList.remove('active');
  };
  window.addEventListener('pageshow', resetPortal);

  // En phase bulle : laisse d'abord s'exécuter les gestionnaires locaux (ex. changement de port sur la même page)
  document.addEventListener('click', e => {
    if (e.defaultPrevented || navigating) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.hasAttribute('download') || a.target === '_blank') return;
    const rawHref = a.getAttribute('href');
    const dest = resolveZoneFromHref(rawHref);
    if (!dest) return;

    e.preventDefault();
    navigating = true;

    const standaloneGo = window.top && typeof window.top.__lacGo === 'function' ? window.top.__lacGo : null;
    if (reducedMotion) {
      if (standaloneGo) {
        resetPortal();
        standaloneGo(dest.page, dest.query);
      } else {
        window.location.href = rawHref;
      }
      return;
    }

    if (nameEl) nameEl.textContent = dest.zone.name || dest.zone.short || 'Navigation';
    if (subEl) {
      subEl.textContent = dest.zone.sub || '';
      subEl.style.display = dest.zone.sub ? '' : 'none';
    }

    if (onBeforeLeave) {
      try { onBeforeLeave(dest.zone, dest); } catch { /* ignore */ }
    }

    // Force style flush then trigger smooth iris veil
    void portal.offsetWidth;
    portal.classList.add('active');

    setTimeout(() => {
      if (standaloneGo) {
        standaloneGo(dest.page, dest.query);
        setTimeout(resetPortal, 200);
      } else {
        window.location.href = rawHref;
      }
    }, 220);
  });

  return { resetPortal };
}

/**
 * Chorégraphie d'arrivée orbitale fluide et révélation en cascade des panneaux sur les maquettes 3D.
 */
export function playMaquetteArrival({
  camera,
  controls,
  homePos,
  homeTarget,
  revealIds = ['ui', 'top-tools', 'zone-map-card', 'pois', 'hud-bottom'],
  reducedMotion = false,
}) {
  if (reducedMotion) {
    const prevDamp = controls.enableDamping;
    controls.enableDamping = false;
    camera.position.copy(homePos);
    controls.target.copy(homeTarget);
    controls.update();
    controls.enableDamping = prevDamp;
    return { step: () => false, get active() { return false; } };
  }

  // Cascade vive et fluide des panneaux de l'interface (Web Animations API)
  revealIds.forEach((id, idx) => {
    const el = document.getElementById(id);
    if (!el) return;
    const dy = id === 'pois' ? 0 : 10;
    el.animate(
      [
        { opacity: 0, transform: dy ? `translate3d(0, ${dy}px, 0)` : 'none' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 460, delay: 30 + idx * 55, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }
    );
  });

  const endOff = homePos.clone().sub(homeTarget);
  const sphEnd = new THREE.Spherical().setFromVector3(endOff);
  sphEnd.makeSafe();
  const sphCur = new THREE.Spherical();
  const r0 = sphEnd.radius * 1.22;
  const phi0 = THREE.MathUtils.clamp(sphEnd.phi * 0.86, 0.12, Math.PI * 0.48);
  const th0 = sphEnd.theta - 0.20;
  const startTarget = homeTarget.clone().add(new THREE.Vector3(0, -14, 0));
  const curTgt = new THREE.Vector3();

  let active = true;
  let elapsed = 0;
  const DURATION = 900;

  const applyFrame = k => {
    const e = 1 - Math.pow(1 - k, 3.6);
    const eArc = 0.5 - 0.5 * Math.cos(Math.PI * k);
    sphCur.set(
      r0 + (sphEnd.radius - r0) * e,
      phi0 + (sphEnd.phi - phi0) * (0.3 * eArc + 0.7 * e),
      th0 + (sphEnd.theta - th0) * (0.35 * eArc + 0.65 * e)
    );
    curTgt.lerpVectors(startTarget, homeTarget, e);
    const prevDamp = controls.enableDamping;
    controls.enableDamping = false;
    controls.target.copy(curTgt);
    camera.position.setFromSpherical(sphCur).add(curTgt);
    controls.update();
    controls.enableDamping = prevDamp;
  };
  applyFrame(0);

  const cancel = () => { active = false; };
  controls.addEventListener('start', cancel);
  if (controls.domElement) {
    controls.domElement.addEventListener('pointerdown', cancel, { passive: true, once: true });
    controls.domElement.addEventListener('wheel', cancel, { passive: true, once: true });
  }
  window.addEventListener('keydown', cancel, { passive: true, once: true });

  return {
    step(dtMs) {
      if (!active) return false;
      elapsed += Math.min(Math.max(dtMs, 0), 60);
      const k = Math.min(elapsed / DURATION, 1);
      applyFrame(k);
      if (k >= 1) active = false;
      return true;
    },
    cancel,
    get active() { return active; },
  };
}

/**
 * Ajoute une pastille de verre glissante animée sur GPU sous chaque groupe de boutons segmentés (.seg).
 */
export function initSlidingSegmentedControls() {
  if (typeof document === 'undefined') return;
  const segs = document.querySelectorAll('.seg');
  const syncFns = [];

  segs.forEach(seg => {
    if (seg.querySelector(':scope > .seg-glider')) return;
    const glider = document.createElement('span');
    glider.className = 'seg-glider';
    glider.setAttribute('aria-hidden', 'true');
    seg.insertBefore(glider, seg.firstChild);

    let ready = false;
    const sync = () => {
      const activeBtn = seg.querySelector(':scope > button.active, :scope > .pill.active');
      if (!activeBtn || !seg.offsetWidth || !activeBtn.offsetWidth) {
        glider.style.opacity = '0';
        ready = false;
        return;
      }
      const x = activeBtn.offsetLeft;
      const y = activeBtn.offsetTop;
      const w = activeBtn.offsetWidth;
      const h = activeBtn.offsetHeight;
      const isAmber = activeBtn.matches('[data-restit="strict"], [data-restit="domaine"], [data-amode="strict"], [data-amode="domaine"]');
      glider.classList.toggle('is-amber', isAmber);
      if (!ready) {
        glider.style.transition = 'none';
        glider.style.width = `${w}px`;
        glider.style.height = `${h}px`;
        glider.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        glider.style.opacity = '1';
        void glider.offsetWidth;
        glider.style.transition = '';
        ready = true;
      } else {
        glider.style.width = `${w}px`;
        glider.style.height = `${h}px`;
        glider.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        glider.style.opacity = '1';
      }
    };

    syncFns.push(sync);
    requestAnimationFrame(sync);

    const mo = new MutationObserver(() => requestAnimationFrame(sync));
    mo.observe(seg, { subtree: true, attributes: true, attributeFilter: ['class'] });
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(sync);
      ro.observe(seg);
    }
  });

  window.addEventListener('resize', () => { for (const fn of syncFns) fn(); }, { passive: true });
}
