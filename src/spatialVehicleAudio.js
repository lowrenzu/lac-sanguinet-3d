// Spatial 3D audio for Sanguinet vehicles using Three.js AudioListener, Audio & PositionalAudio (0 KB external files).
// - Attaches AudioListener to the active camera for head-relative 3D spatialization.
// - Resumes Web Audio context on first user gesture (browser autoplay policy).
// - Pooled PositionalAudio emitters (inverse distance model) for world-space collision impacts & buoy chimes.
import * as THREE from 'three';

function buildLoopBuffer(ctx, durationSec = 1.6) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * durationSec);
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  const f0 = Math.round(48 * durationSec) / durationSec; // seamless loop integer cycles
  let brown = 0;
  let peak = 1e-4;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const ph = 2 * Math.PI * f0 * t;
    const w = Math.random() * 2 - 1;
    brown = brown * 0.965 + w * 0.035;
    const tone =
      Math.sin(ph) * 0.52 +
      Math.sin(ph * 2) * 0.28 +
      Math.sin(ph * 3) * 0.14 +
      Math.sin(ph * 0.5) * 0.22;
    const env = 0.85 + 0.15 * Math.sin(2 * Math.PI * (f0 * 0.25) * t);
    const v = (tone * 0.58 + brown * 1.45) * env;
    out[i] = v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
  }
  const k = 0.36 / peak;
  for (let i = 0; i < len; i++) out[i] *= k;
  return buf;
}

function buildImpactBuffer(ctx) {
  const sr = ctx.sampleRate;
  const dur = 0.28;
  const len = Math.floor(sr * dur);
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const w = Math.random() * 2 - 1;
    lp = lp * 0.88 + w * 0.12;
    const thud = Math.sin(2 * Math.PI * (118 * Math.exp(-t * 9.5)) * t) * Math.exp(-t * 14);
    const scrape = lp * Math.exp(-t * 11) * 0.9;
    out[i] = Math.tanh((thud * 0.85 + scrape * 0.65) * 1.6) * 0.55;
  }
  return buf;
}

function buildChimeBuffer(ctx) {
  const sr = ctx.sampleRate;
  const dur = 0.52;
  const len = Math.floor(sr * dur);
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const f1 = t < 0.14 ? 587.33 : 880.0;
    const env = Math.exp(-t * 6.5) * Math.min(1, t * 120);
    out[i] = (Math.sin(2 * Math.PI * f1 * t) * 0.65 + Math.sin(4 * Math.PI * f1 * t) * 0.2) * env * 0.42;
  }
  return buf;
}

export function createSpatialVehicleAudio({
  camera,
  scene,
  enableEngine = true,
  poolSize = 4,
} = {}) {
  let listener = null;
  let engineAudio = null;
  let engineFilter = null;
  let impactBuf = null;
  let chimeBuf = null;
  let initialized = false;
  let muted = false;
  let active = false;
  let poolCursor = 0;
  const pool = [];
  const emittersGroup = new THREE.Group();
  emittersGroup.name = 'SpatialVehicleAudioPool';
  scene?.add(emittersGroup);

  const ensureInit = () => {
    if (initialized) return Boolean(listener);
    initialized = true;
    try {
      listener = camera?.children?.find(c => c.isAudioListener) || new THREE.AudioListener();
      if (camera && listener.parent !== camera) camera.add(listener);
      const ctx = listener.context;

      if (enableEngine) {
        engineAudio = new THREE.Audio(listener);
        engineAudio.setBuffer(buildLoopBuffer(ctx));
        engineAudio.setLoop(true);
        engineAudio.setVolume(0);
        engineFilter = ctx.createBiquadFilter();
        engineFilter.type = 'lowpass';
        engineFilter.frequency.value = 240;
        engineFilter.Q.value = 1.2;
        engineAudio.setFilter(engineFilter);
      }

      impactBuf = buildImpactBuffer(ctx);
      chimeBuf = buildChimeBuffer(ctx);

      for (let i = 0; i < poolSize; i++) {
        const holder = new THREE.Object3D();
        const posAudio = new THREE.PositionalAudio(listener);
        posAudio.setDistanceModel('inverse');
        posAudio.setRefDistance(6);
        posAudio.setMaxDistance(110);
        posAudio.setRolloffFactor(1.35);
        holder.add(posAudio);
        emittersGroup.add(holder);
        pool.push({ holder, posAudio });
      }
      return true;
    } catch {
      listener = null;
      return false;
    }
  };

  const unlock = () => {
    if (!ensureInit() || !listener) return;
    const ctx = listener.context;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (enableEngine && engineAudio && active && !muted && !engineAudio.isPlaying) {
      try { engineAudio.play(); } catch {}
    }
  };

  const onGesture = () => unlock();
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture, { capture: true, passive: true });

  const triggerPositional = (buf, x, y, z, vol = 0.7, rate = 1.0) => {
    if (muted || !ensureInit() || !listener || !buf || !pool.length) return;
    const ctx = listener.context;
    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
      return;
    }
    const slot = pool[poolCursor % pool.length];
    poolCursor++;
    slot.holder.position.set(x, y, z);
    slot.holder.updateMatrixWorld(true);
    const pa = slot.posAudio;
    try {
      if (pa.isPlaying) pa.stop();
      pa.setBuffer(buf);
      pa.setPlaybackRate(rate);
      pa.setVolume(THREE.MathUtils.clamp(vol, 0.05, 1.0));
      pa.play();
    } catch {}
  };

  return {
    setActive(on) {
      active = Boolean(on);
      if (!active && engineAudio) {
        try { engineAudio.setVolume(0); if (engineAudio.isPlaying) engineAudio.stop(); } catch {}
      } else if (active && !muted) {
        unlock();
      }
    },
    setMuted(m) {
      muted = Boolean(m);
      if (listener) listener.setMasterVolume(muted ? 0 : 1);
      if (muted && engineAudio?.isPlaying) {
        try { engineAudio.setVolume(0); } catch {}
      } else if (!muted && active) {
        unlock();
      }
      return muted;
    },
    getMuted: () => muted,
    update({ kind = 'drive', speed = 0, boost = false } = {}) {
      if (!enableEngine || !active || muted || !listener || !engineAudio) return;
      const ctx = listener.context;
      if (ctx.state !== 'running') return;
      if (!engineAudio.isPlaying) {
        try { engineAudio.play(); } catch { return; }
      }
      const absS = Math.abs(speed);
      let rate = 1.0, vol = 0.08, cutoff = 260;
      if (kind === 'drive') {
        const norm = Math.min(1, absS / 48);
        rate = 0.72 + norm * (boost ? 1.65 : 1.32);
        vol = 0.055 + norm * 0.16 + (boost ? 0.035 : 0);
        cutoff = 210 + norm * 640;
      } else if (kind === 'boat') {
        const norm = Math.min(1, absS / 22);
        rate = 0.62 + norm * 0.95;
        vol = 0.05 + norm * 0.15;
        cutoff = 190 + norm * 420;
      } else if (kind === 'fly') {
        const norm = Math.min(1, absS / 85);
        rate = 1.18 + norm * 0.55;
        vol = 0.10 + norm * 0.11;
        cutoff = 320 + norm * 380;
      } else {
        const norm = Math.min(1, absS / 12);
        rate = 1.35 + norm * 0.85;
        vol = norm * 0.065;
        cutoff = 480 + norm * 520;
      }
      const now = ctx.currentTime;
      engineAudio.setPlaybackRate(rate);
      engineAudio.gain.gain.setTargetAtTime(vol, now, 0.06);
      if (engineFilter) engineFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
    },
    playImpactAt(x, y, z, intensity = 0.7) {
      const rate = 0.88 + Math.random() * 0.24;
      triggerPositional(impactBuf, x, y, z, 0.25 + Math.min(0.75, intensity * 0.75), rate);
    },
    playChimeAt(x, y, z) {
      triggerPositional(chimeBuf, x, y, z, 0.65, 1.0);
    },
    dispose() {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture, { capture: true });
      try { if (engineAudio?.isPlaying) engineAudio.stop(); } catch {}
      for (const s of pool) {
        try { if (s.posAudio.isPlaying) s.posAudio.stop(); } catch {}
      }
      if (listener && camera) camera.remove(listener);
      emittersGroup.removeFromParent();
    },
  };
}
