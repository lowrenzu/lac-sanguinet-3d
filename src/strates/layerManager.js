// Gestionnaire central réactif des 10 calques / strates 3D.
// Sans dépendance DOM : pilote visibilité, Solo, verrouillage, opacité, séquenceur 0..10,
// vue éclatée verticale (explodeY), chargement paresseux et statistiques par strate.
import { STRATE_LAYERS, STRATE_PRESETS } from './layerDefinitions.js';

export class LayerManager {
  constructor(layersSpec = STRATE_LAYERS) {
    this.specs = layersSpec.map(spec => ({ ...spec }));
    this.order = this.specs.map(s => s.id);
    this.states = new Map();
    this.groups = new Map();
    this.loaders = new Map();
    this.listeners = new Set();

    this.soloId = null;
    this.activeLayerId = 'arbres';
    this.explodeMeters = 0; // 0 .. 45 m par unité d'explodeStep
    this.sequenceStep = this.specs.length; // 0 .. 10
    this.isPlayingSequence = false;
    this._seqTimer = 0;
    this._seqInterval = 1.35; // secondes par strate en lecture auto

    for (const spec of this.specs) {
      this.states.set(spec.id, {
        id: spec.id,
        visible: spec.defaultVisible !== false,
        locked: !spec.editable,
        opacity: 1,
        status: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
        errorMessage: null,
        stats: { meshes: 0, instances: 0, triangles: 0, userObjects: 0 },
        currentY: 0,
        targetY: 0,
        revealProgress: 1, // 0 -> 1 animation d'apparition douce
      });
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _emit(reason = 'change', payload = null) {
    const snapshot = this.getSnapshot();
    for (const fn of this.listeners) {
      try { fn(snapshot, reason, payload); } catch {}
    }
  }

  getSpec(id) {
    return this.specs.find(s => s.id === id) || null;
  }

  getState(id) {
    return this.states.get(id) || null;
  }

  isEffectivelyVisible(id) {
    const st = this.states.get(id);
    if (!st) return false;
    if (this.soloId) return id === this.soloId;
    return st.visible;
  }

  bindGroup(id, group) {
    if (!this.states.has(id)) throw new Error(`Strate inconnue : ${id}`);
    this.groups.set(id, group);
    this._syncGroupVisibility(id, false);
    this._syncExplodeTargets();
    this.refreshStats(id);
    return group;
  }

  getGroup(id) {
    return this.groups.get(id) || null;
  }

  registerLoader(id, loaderFn) {
    if (!this.states.has(id)) throw new Error(`Strate inconnue : ${id}`);
    this.loaders.set(id, loaderFn);
  }

  async ensureLoaded(id) {
    const st = this.states.get(id);
    if (!st) return false;
    if (st.status === 'ready') return true;
    const loader = this.loaders.get(id);
    if (!loader) {
      st.status = 'ready';
      this._emit('status', { id, status: 'ready' });
      return true;
    }
    if (st._promise) return st._promise;

    st.status = 'loading';
    st.errorMessage = null;
    this._emit('status', { id, status: 'loading' });

    st._promise = Promise.resolve()
      .then(() => loader(this.groups.get(id)))
      .then(() => {
        st.status = 'ready';
        st._promise = null;
        this._syncGroupVisibility(id, false);
        this.applyOpacityToGroup(id);
        this.refreshStats(id);
        this._emit('status', { id, status: 'ready' });
        return true;
      })
      .catch(err => {
        st.status = 'error';
        st.errorMessage = err?.message || String(err);
        st._promise = null;
        this._emit('status', { id, status: 'error', error: st.errorMessage });
        return false;
      });
    return st._promise;
  }

  setVisible(id, visible, { animate = true } = {}) {
    const st = this.states.get(id);
    if (!st) return;
    if (this.soloId && this.soloId !== id && visible) {
      this.soloId = null;
    }
    const wasEffective = this.isEffectivelyVisible(id);
    st.visible = Boolean(visible);
    const nowEffective = this.isEffectivelyVisible(id);
    this._syncAllVisibility(animate && !wasEffective && nowEffective ? id : null);
    this._syncSequenceStepFromVisibility();
    if (nowEffective && st.status === 'idle') {
      void this.ensureLoaded(id);
    }
    this._emit('visibility', { id, visible: st.visible });
  }

  toggleVisible(id) {
    const st = this.states.get(id);
    if (!st) return;
    if (this.soloId === id) {
      this.clearSolo();
      return;
    }
    this.setVisible(id, !st.visible);
  }

  toggleSolo(id) {
    if (!this.states.has(id)) return;
    this.soloId = this.soloId === id ? null : id;
    this._syncAllVisibility(this.soloId);
    if (this.soloId) {
      const st = this.states.get(this.soloId);
      if (st?.status === 'idle') void this.ensureLoaded(this.soloId);
    }
    this._emit('solo', { soloId: this.soloId });
  }

  clearSolo() {
    if (!this.soloId) return;
    this.soloId = null;
    this._syncAllVisibility(null);
    this._emit('solo', { soloId: null });
  }

  setLocked(id, locked) {
    const st = this.states.get(id);
    if (!st) return;
    st.locked = Boolean(locked);
    this._emit('lock', { id, locked: st.locked });
  }

  toggleLocked(id) {
    const st = this.states.get(id);
    if (!st) return;
    this.setLocked(id, !st.locked);
  }

  setActiveLayer(id) {
    if (!this.states.has(id)) return;
    this.activeLayerId = id;
    this._emit('active', { id });
  }

  setOpacity(id, opacity) {
    const st = this.states.get(id);
    if (!st) return;
    st.opacity = Math.max(0.05, Math.min(1, Number(opacity) || 1));
    this.applyOpacityToGroup(id);
    this._emit('opacity', { id, opacity: st.opacity });
  }

  applyOpacityToGroup(id) {
    const st = this.states.get(id);
    const group = this.groups.get(id);
    if (!st || !group || typeof group.traverse !== 'function') return;
    const op = st.opacity;
    const isDimmed = op < 0.995;
    group.traverse(obj => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || typeof m !== 'object') continue;
        if (m.userData && !m.userData._stratesOrigOpSaved) {
          m.userData._stratesOrigOpSaved = true;
          m.userData._stratesOrigTransparent = Boolean(m.transparent);
          m.userData._stratesOrigOpacity = typeof m.opacity === 'number' ? m.opacity : 1;
          m.userData._stratesOrigDepthWrite = m.depthWrite !== false;
        }
        if (m.userData?._stratesOrigOpSaved) {
          const baseOp = m.userData._stratesOrigOpacity;
          const baseTransp = m.userData._stratesOrigTransparent;
          if (isDimmed) {
            m.transparent = true;
            m.opacity = baseOp * op;
            m.depthWrite = op > 0.65 ? m.userData._stratesOrigDepthWrite : false;
          } else {
            m.transparent = baseTransp;
            m.opacity = baseOp;
            m.depthWrite = m.userData._stratesOrigDepthWrite;
          }
          m.needsUpdate = true;
        }
      }
    });
  }

  setExplode(meters) {
    this.explodeMeters = Math.max(0, Math.min(45, Number(meters) || 0));
    this._syncExplodeTargets();
    this._emit('explode', { explodeMeters: this.explodeMeters });
  }

  _syncExplodeTargets() {
    for (const spec of this.specs) {
      const st = this.states.get(spec.id);
      if (!st) continue;
      st.targetY = spec.explodeStep * this.explodeMeters;
    }
  }

  setStep(stepCount, { animate = true } = {}) {
    const clamped = Math.max(0, Math.min(this.specs.length, Math.round(Number(stepCount) || 0)));
    this.soloId = null;
    this.sequenceStep = clamped;
    for (let i = 0; i < this.specs.length; i++) {
      const spec = this.specs[i];
      const st = this.states.get(spec.id);
      const shouldShow = i < clamped;
      const wasVisible = st.visible;
      st.visible = shouldShow;
      if (shouldShow && !wasVisible && animate) {
        st.revealProgress = 0;
      } else if (shouldShow && !animate) {
        st.revealProgress = 1;
      }
      this._syncGroupVisibility(spec.id, false);
      if (shouldShow && st.status === 'idle') {
        void this.ensureLoaded(spec.id);
      }
    }
    this._emit('step', { step: clamped });
  }

  setPlayingSequence(playing) {
    const next = Boolean(playing);
    if (next && this.sequenceStep >= this.specs.length) {
      this.setStep(1, { animate: true });
    }
    this.isPlayingSequence = next;
    this._seqTimer = 0;
    this._emit('play', { isPlayingSequence: this.isPlayingSequence });
  }

  togglePlaySequence() {
    this.setPlayingSequence(!this.isPlayingSequence);
  }

  applyPreset(presetId) {
    const preset = STRATE_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    this.soloId = null;
    this.isPlayingSequence = false;
    const visSet = new Set(preset.visible);
    for (const spec of this.specs) {
      const st = this.states.get(spec.id);
      const nextVis = visSet.has(spec.id);
      if (nextVis && !st.visible) st.revealProgress = 0;
      st.visible = nextVis;
      this._syncGroupVisibility(spec.id, false);
      if (nextVis && st.status === 'idle') void this.ensureLoaded(spec.id);
    }
    this.setExplode(preset.explode || 0);
    this._syncSequenceStepFromVisibility();
    this._emit('preset', { presetId });
  }

  _syncSequenceStepFromVisibility() {
    // Si la visibilité correspond exactement à un préfixe 1..k, refléter k dans sequenceStep
    let prefix = 0;
    for (let i = 0; i < this.specs.length; i++) {
      const vis = this.states.get(this.specs[i].id).visible;
      if (vis && prefix === i) prefix = i + 1;
      else if (vis && prefix !== i) return; // sélection libre non contiguë
    }
    this.sequenceStep = prefix;
  }

  _syncAllVisibility(animateId = null) {
    for (const id of this.order) {
      this._syncGroupVisibility(id, id === animateId);
    }
  }

  _syncGroupVisibility(id, triggerReveal = false) {
    const st = this.states.get(id);
    const group = this.groups.get(id);
    if (!st) return;
    const eff = this.isEffectivelyVisible(id);
    if (triggerReveal && eff) st.revealProgress = 0;
    if (group) {
      group.visible = eff;
    }
  }

  refreshStats(id) {
    const st = this.states.get(id);
    const group = this.groups.get(id);
    if (!st || !group || typeof group.traverse !== 'function') return st?.stats || null;
    let meshes = 0;
    let instances = 0;
    let triangles = 0;
    let userObjects = 0;
    group.traverse(obj => {
      if (obj.userData?.isUserPlacedRoot) userObjects++;
      if (!obj.isMesh || !obj.geometry) return;
      meshes++;
      const count = obj.isInstancedMesh ? Math.max(0, obj.count || 0) : 1;
      instances += count;
      const idx = obj.geometry.index;
      const pos = obj.geometry.attributes?.position;
      const baseTris = idx ? Math.floor(idx.count / 3) : pos ? Math.floor(pos.count / 3) : 0;
      triangles += baseTris * count;
    });
    st.stats = { meshes, instances, triangles, userObjects };
    return st.stats;
  }

  refreshAllStats() {
    for (const id of this.order) this.refreshStats(id);
    this._emit('stats');
  }

  tick(dt) {
    const stepDt = Math.min(0.1, Math.max(0, dt || 0));
    let anyMoved = false;

    if (this.isPlayingSequence) {
      this._seqTimer += stepDt;
      if (this._seqTimer >= this._seqInterval) {
        this._seqTimer = 0;
        if (this.sequenceStep < this.specs.length) {
          this.setStep(this.sequenceStep + 1, { animate: true });
        } else {
          this.isPlayingSequence = false;
          this._emit('play', { isPlayingSequence: false });
        }
      }
    }

    const damp = 1 - Math.exp(-8.5 * stepDt);
    for (const spec of this.specs) {
      const st = this.states.get(spec.id);
      const group = this.groups.get(spec.id);
      if (!st) continue;

      if (st.revealProgress < 1) {
        st.revealProgress = Math.min(1, st.revealProgress + stepDt * 2.6);
        anyMoved = true;
      }

      const easeOut = 1 - Math.pow(1 - st.revealProgress, 3);
      const revealLift = spec.id === 'sol' || spec.id === 'eau' ? 0 : (1 - easeOut) * 14;
      const desiredY = st.targetY + revealLift;

      if (Math.abs(desiredY - st.currentY) > 0.004) {
        st.currentY += (desiredY - st.currentY) * damp;
        anyMoved = true;
      } else {
        st.currentY = desiredY;
      }

      if (group?.position) {
        group.position.y = st.currentY;
      }
    }

    return anyMoved || this.isPlayingSequence;
  }

  getSnapshot() {
    let totalInstances = 0;
    let totalTriangles = 0;
    let totalUserObjects = 0;
    let visibleCount = 0;

    const layers = this.specs.map(spec => {
      const st = this.states.get(spec.id);
      const effectiveVisible = this.isEffectivelyVisible(spec.id);
      if (effectiveVisible) {
        visibleCount++;
        totalInstances += st.stats.instances;
        totalTriangles += st.stats.triangles;
      }
      totalUserObjects += st.stats.userObjects;
      return {
        ...spec,
        visible: st.visible,
        effectiveVisible,
        locked: st.locked,
        opacity: st.opacity,
        status: st.status,
        errorMessage: st.errorMessage,
        stats: { ...st.stats },
        currentY: st.currentY,
      };
    });

    return {
      layers,
      soloId: this.soloId,
      activeLayerId: this.activeLayerId,
      explodeMeters: this.explodeMeters,
      sequenceStep: this.sequenceStep,
      isPlayingSequence: this.isPlayingSequence,
      totals: {
        visibleCount,
        totalCount: this.specs.length,
        instances: totalInstances,
        triangles: totalTriangles,
        userObjects: totalUserObjects,
      },
    };
  }

  serializeState() {
    return {
      soloId: this.soloId,
      activeLayerId: this.activeLayerId,
      explodeMeters: this.explodeMeters,
      sequenceStep: this.sequenceStep,
      layers: Object.fromEntries(
        this.order.map(id => {
          const st = this.states.get(id);
          return [id, { visible: st.visible, locked: st.locked, opacity: st.opacity }];
        })
      ),
    };
  }

  restoreState(saved) {
    if (!saved || typeof saved !== 'object') return;
    this.soloId = saved.soloId && this.states.has(saved.soloId) ? saved.soloId : null;
    if (saved.activeLayerId && this.states.has(saved.activeLayerId)) {
      this.activeLayerId = saved.activeLayerId;
    }
    if (saved.layers && typeof saved.layers === 'object') {
      for (const id of this.order) {
        const entry = saved.layers[id];
        const st = this.states.get(id);
        if (!entry || !st) continue;
        if (typeof entry.visible === 'boolean') st.visible = entry.visible;
        if (typeof entry.locked === 'boolean') st.locked = entry.locked;
        if (typeof entry.opacity === 'number') st.opacity = Math.max(0.05, Math.min(1, entry.opacity));
        this._syncGroupVisibility(id, false);
        this.applyOpacityToGroup(id);
      }
    }
    if (typeof saved.explodeMeters === 'number') {
      this.setExplode(saved.explodeMeters);
    }
    this._syncSequenceStepFromVisibility();
    this._emit('restore');
  }
}
