// Moteur d'édition Atelier par calques (pose 1 clic, pinceau de dispersion HQ, gomme de strate,
// sélection & TransformControls, historique Undo/Redo, persistance JSON et export GLB Blender).
import * as THREE from 'three';
import { HQ_ASSET_BY_ID, getCatalogForLayer, instantiateHQAsset } from './hqAssetCatalog.js';
import { UndoHistory, serializePlacedEntries, validateImportPayload } from './editorState.js';
export { UndoHistory, serializePlacedEntries, validateImportPayload };

const STORAGE_KEY = 'lac_sanguinet_strates_project_v1';

// ── Contrôleur Three.js Mode Atelier ──────────────────────────────────────────
export class LayerEditor {
  constructor({ scene, camera, renderer, controls, layerManager, world, onStatus = () => {} }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.controls = controls;
    this.layerManager = layerManager;
    this.world = world;
    this.onStatus = onStatus;

    this.enabled = false;
    this.tool = 'select'; // 'select' | 'place' | 'brush' | 'erase'
    this.activeAssetId = 'arbre_pin_b';
    this.placeYaw = 0;
    this.placeScale = 1.0;
    this.brushRadius = 14;
    this.brushDensity = 4;
    this.avoidWater = true;
    this.avoidRoads = true;

    this.history = new UndoHistory(100);
    this.placedMap = new Map(); // uid -> { uid, assetId, layerId, object, mixer }
    this.selectedUid = null;
    this.listeners = new Set();

    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._ghostRoot = null;
    this._ghostAssetId = null;
    this._ghostTicket = 0;
    this._pointerDownPos = null;
    this._isPainting = false;
    this._lastBrushPos = new THREE.Vector3(Infinity, 0, Infinity);
    this._activeBrushBatch = null;
    this._nextUid = 1;

    // Anneau au sol (pinceau / gomme / visée)
    const ringGeo = new THREE.RingGeometry(0.92, 1.0, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this._ringMat = new THREE.MeshBasicMaterial({
      color: '#7dc4f2',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    this._ringMesh = new THREE.Mesh(ringGeo, this._ringMat);
    this._ringMesh.renderOrder = 25;
    this._ringMesh.visible = false;
    this.scene.add(this._ringMesh);

    // Gizmo TransformControls chargé à la demande (évite d'alourdir le chunk three-addons au boot)
    this._transform = null;
    this._transformHelper = null;
    this._transformMode = 'translate';
    this._transformPromise = null;
    this._dragStartState = null;

    this._bindEvents();
    this._syncAssetToActiveLayer();
    this.layerManager.subscribe((_, reason) => {
      if (reason === 'active') this._syncAssetToActiveLayer();
    });
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      try { fn(snap); } catch {}
    }
  }

  getSnapshot() {
    const sel = this.selectedUid ? this.placedMap.get(this.selectedUid) : null;
    return {
      enabled: this.enabled,
      tool: this.tool,
      activeAssetId: this.activeAssetId,
      activeLayerId: this.layerManager.activeLayerId,
      placeYawDeg: Math.round(((this.placeYaw * 180) / Math.PI + 360) % 360),
      placeScale: this.placeScale,
      brushRadius: this.brushRadius,
      brushDensity: this.brushDensity,
      avoidWater: this.avoidWater,
      avoidRoads: this.avoidRoads,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
      placedCount: this.placedMap.size,
      selected: sel ? {
        uid: sel.uid,
        assetId: sel.assetId,
        layerId: sel.layerId,
        label: HQ_ASSET_BY_ID[sel.assetId]?.label || sel.assetId,
        transformMode: this._transform ? this._transform.getMode() : this._transformMode,
      } : null,
    };
  }

  setEnabled(v) {
    this.enabled = Boolean(v);
    if (!this.enabled) {
      this._hideGhost();
      this._ringMesh.visible = false;
      this.select(null);
    } else if (this.tool === 'place') {
      void this._ensureGhost();
    }
    this._emit();
  }

  setTool(tool) {
    this.tool = tool;
    if (tool !== 'select') this.select(null);
    if (this.enabled && tool === 'place') {
      void this._ensureGhost();
    } else {
      this._hideGhost();
    }
    this._ringMesh.visible = this.enabled && (tool === 'brush' || tool === 'erase');
    this._ringMat.color.set(tool === 'erase' ? '#ef7f7f' : '#7dc4f2');
    this._emit();
  }

  setTransformMode(mode) {
    if (!['translate', 'rotate', 'scale'].includes(mode)) return;
    this._transformMode = mode;
    if (this._transform) this._transform.setMode(mode);
    this._emit();
  }

  async _ensureTransformControls() {
    if (this._transform) return this._transform;
    if (!this._transformPromise) {
      this._transformPromise = import('three/addons/controls/TransformControls.js').then(({ TransformControls }) => {
        const tc = new TransformControls(this.camera, this.renderer.domElement);
        tc.setMode(this._transformMode);
        tc.setSize(0.75);
        tc.visible = false;
        tc.enabled = false;
        this._transform = tc;
        this._transformHelper = tc.getHelper();
        this.scene.add(this._transformHelper);
        tc.addEventListener('dragging-changed', ev => {
          this.controls.enabled = !ev.value;
          const entry = this.selectedUid ? this.placedMap.get(this.selectedUid) : null;
          if (!entry) return;
          if (ev.value) {
            this._dragStartState = {
              pos: entry.object.position.clone(),
              rotY: entry.object.rotation.y,
              scale: entry.object.scale.x,
            };
          } else if (this._dragStartState) {
            const before = this._dragStartState;
            const after = {
              pos: entry.object.position.clone(),
              rotY: entry.object.rotation.y,
              scale: entry.object.scale.x,
            };
            this._dragStartState = null;
            if (before.pos.distanceToSquared(after.pos) > 1e-5 || Math.abs(before.rotY - after.rotY) > 1e-4 || Math.abs(before.scale - after.scale) > 1e-4) {
              this.history.push({
                label: 'Déplacement asset',
                undo: () => {
                  entry.object.position.copy(before.pos);
                  entry.object.rotation.y = before.rotY;
                  entry.object.scale.setScalar(before.scale);
                  this._saveLocal();
                },
                redo: () => {
                  entry.object.position.copy(after.pos);
                  entry.object.rotation.y = after.rotY;
                  entry.object.scale.setScalar(after.scale);
                  this._saveLocal();
                },
              });
              this._saveLocal();
              this._emit();
            }
          }
        });
        return tc;
      });
    }
    return this._transformPromise;
  }

  setActiveAsset(assetId) {
    const spec = HQ_ASSET_BY_ID[assetId];
    if (!spec) return;
    this.activeAssetId = assetId;
    if (this.layerManager.activeLayerId !== spec.layer) {
      this.layerManager.setActiveLayer(spec.layer);
    }
    if (this.enabled && this.tool === 'place') {
      void this._ensureGhost();
    }
    this._emit();
  }

  _syncAssetToActiveLayer() {
    const list = getCatalogForLayer(this.layerManager.activeLayerId);
    if (!list.length) return;
    if (!list.some(a => a.id === this.activeAssetId)) {
      this.activeAssetId = list[0].id;
      if (this.enabled && this.tool === 'place') void this._ensureGhost();
      this._emit();
    }
  }

  setPlaceYawDeg(deg) {
    this.placeYaw = (Number(deg) || 0) * Math.PI / 180;
    if (this._ghostRoot) this._ghostRoot.rotation.y = this.placeYaw;
    this._emit();
  }

  setPlaceScale(sc) {
    this.placeScale = Math.max(0.25, Math.min(3.0, Number(sc) || 1));
    if (this._ghostRoot) {
      const base = HQ_ASSET_BY_ID[this.activeAssetId]?.defaultScale || 1;
      this._ghostRoot.scale.setScalar(base * this.placeScale);
    }
    this._emit();
  }

  setBrushRadius(r) {
    this.brushRadius = Math.max(3, Math.min(40, Number(r) || 14));
    this._ringMesh.scale.setScalar(this.brushRadius);
    this._emit();
  }

  setBrushDensity(d) {
    this.brushDensity = Math.max(1, Math.min(14, Math.round(Number(d) || 4)));
    this._emit();
  }

  setAvoidWater(v) { this.avoidWater = Boolean(v); this._emit(); }
  setAvoidRoads(v) { this.avoidRoads = Boolean(v); this._emit(); }

  async _ensureGhost() {
    const id = this.activeAssetId;
    if (!id) return;
    if (this._ghostRoot && this._ghostAssetId === id) {
      this._ghostRoot.visible = true;
      return;
    }
    const ticket = ++this._ghostTicket;
    this._hideGhost();
    try {
      const { object, spec } = await instantiateHQAsset(id);
      if (ticket !== this._ghostTicket || !this.enabled || this.tool !== 'place') return;
      object.userData.isUserPlacedRoot = false;
      object.userData.isGhost = true;
      object.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = false;
        o.receiveShadow = false;
        const m = new THREE.MeshStandardMaterial({
          color: '#7dc4f2',
          emissive: '#2c6b96',
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
        });
        o.material = m;
      });
      object.scale.setScalar((spec.defaultScale || 1) * this.placeScale);
      object.rotation.y = this.placeYaw;
      object.visible = false;
      this._ghostRoot = object;
      this._ghostAssetId = id;
      this.scene.add(object);
    } catch {}
  }

  _hideGhost() {
    if (this._ghostRoot) {
      this.scene.remove(this._ghostRoot);
      this._ghostRoot = null;
      this._ghostAssetId = null;
    }
  }

  _updatePointerNdc(ev) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _raycastGround(ev) {
    this._updatePointerNdc(ev);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(this.world.pickableGroundMeshes, false);
    if (!hits.length) return null;
    const pt = hits[0].point.clone();
    pt.y = this.world.sampleSurfaceYAt(pt.x, pt.z);
    return pt;
  }

  _raycastPlaced(ev) {
    const roots = [];
    for (const entry of this.placedMap.values()) {
      if (entry.object.visible && this.layerManager.isEffectivelyVisible(entry.layerId)) {
        roots.push(entry.object);
      }
    }
    if (!roots.length) return null;
    this._updatePointerNdc(ev);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(roots, true);
    if (!hits.length) return null;
    let cur = hits[0].object;
    while (cur && !cur.userData?.userPlacedUid) cur = cur.parent;
    return cur?.userData?.userPlacedUid || null;
  }

  select(uid) {
    this.selectedUid = uid && this.placedMap.has(uid) ? uid : null;
    const entry = this.selectedUid ? this.placedMap.get(this.selectedUid) : null;
    if (entry && !this.layerManager.getState(entry.layerId)?.locked) {
      void this._ensureTransformControls().then(tc => {
        if (this.selectedUid !== entry.uid) return;
        tc.attach(entry.object);
        tc.visible = true;
        tc.enabled = true;
      });
    } else if (this._transform) {
      this._transform.detach();
      this._transform.visible = false;
      this._transform.enabled = false;
    }
    this._emit();
  }

  async _spawnEntry({ uid, assetId, layerId, position, rotationY, scale }, recordHistory = true) {
    const targetLayer = layerId || HQ_ASSET_BY_ID[assetId]?.layer || this.layerManager.activeLayerId;
    const st = this.layerManager.getState(targetLayer);
    if (st?.locked) {
      this.onStatus(`Le calque « ${this.layerManager.getSpec(targetLayer)?.shortLabel} » est verrouillé.`);
      return null;
    }
    if (!this.layerManager.isEffectivelyVisible(targetLayer)) {
      this.layerManager.setVisible(targetLayer, true, { animate: false });
    }
    const { object, animations } = await instantiateHQAsset(assetId);
    const finalUid = uid || `u_${this._nextUid++}_${Date.now().toString(36)}`;
    object.userData.userPlacedUid = finalUid;
    object.position.set(position[0], position[1], position[2]);
    object.rotation.y = rotationY;
    object.scale.setScalar(scale);

    let mixer = null;
    if (animations?.length) {
      mixer = new THREE.AnimationMixer(object);
      mixer.clipAction(animations[0]).play();
    }

    const entry = { uid: finalUid, assetId, layerId: targetLayer, object, mixer };
    this._attachEntry(entry);

    if (recordHistory) {
      this.history.push({
        label: `Pose ${HQ_ASSET_BY_ID[assetId]?.label || assetId}`,
        undo: () => this._detachEntry(entry),
        redo: () => this._attachEntry(entry),
      });
      this._saveLocal();
      this._emit();
    }
    return entry;
  }

  _attachEntry(entry) {
    const grp = this.layerManager.getGroup(entry.layerId);
    if (!grp) return;
    grp.add(entry.object);
    this.placedMap.set(entry.uid, entry);
    this.layerManager.refreshStats(entry.layerId);
    this.layerManager.applyOpacityToGroup(entry.layerId);
    this.layerManager._emit('stats');
    this._saveLocal();
    this._emit();
  }

  _detachEntry(entry) {
    if (this.selectedUid === entry.uid) this.select(null);
    entry.object.parent?.remove(entry.object);
    this.placedMap.delete(entry.uid);
    this.layerManager.refreshStats(entry.layerId);
    this.layerManager._emit('stats');
    this._saveLocal();
    this._emit();
  }

  deleteSelected() {
    if (!this.selectedUid) return;
    const entry = this.placedMap.get(this.selectedUid);
    if (!entry) return;
    if (this.layerManager.getState(entry.layerId)?.locked) {
      this.onStatus('Calque verrouillé : déverrouillez-le pour supprimer.');
      return;
    }
    this._detachEntry(entry);
    this.history.push({
      label: 'Suppression asset',
      undo: () => this._attachEntry(entry),
      redo: () => this._detachEntry(entry),
    });
    this._emit();
  }

  async duplicateSelected() {
    if (!this.selectedUid) return;
    const src = this.placedMap.get(this.selectedUid);
    if (!src) return;
    const nx = src.object.position.x + 2.5;
    const nz = src.object.position.z + 2.5;
    const ny = this.world.sampleSurfaceYAt(nx, nz);
    const created = await this._spawnEntry({
      assetId: src.assetId,
      layerId: src.layerId,
      position: [nx, ny, nz],
      rotationY: src.object.rotation.y,
      scale: src.object.scale.x,
    }, true);
    if (created) this.select(created.uid);
  }

  async _stampBrushAt(center) {
    const spec = HQ_ASSET_BY_ID[this.activeAssetId];
    if (!spec) return;
    const layerId = spec.layer;
    if (this.layerManager.getState(layerId)?.locked) {
      this.onStatus(`Calque ${layerId} verrouillé.`);
      return;
    }
    const createdBatch = [];
    const baseScale = (spec.defaultScale || 1) * this.placeScale;
    for (let i = 0; i < this.brushDensity; i++) {
      const r = Math.sqrt(Math.random()) * this.brushRadius;
      const theta = Math.random() * Math.PI * 2;
      const wx = center.x + Math.cos(theta) * r;
      const wz = center.z + Math.sin(theta) * r;
      if (this.avoidWater && this.world.isWaterAt(wx, wz)) continue;
      if (this.avoidRoads && this.world.isRoadAt(wx, wz, 4.4)) continue;
      const wy = this.world.sampleSurfaceYAt(wx, wz);
      const sc = baseScale * (0.78 + Math.random() * 0.48);
      const yaw = Math.random() * Math.PI * 2;
      const entry = await this._spawnEntry({
        assetId: this.activeAssetId,
        layerId,
        position: [wx, wy, wz],
        rotationY: yaw,
        scale: sc,
      }, false);
      if (entry) createdBatch.push(entry);
    }
    if (createdBatch.length) {
      if (!this._activeBrushBatch) this._activeBrushBatch = [];
      this._activeBrushBatch.push(...createdBatch);
      this._saveLocal();
      this._emit();
    }
  }

  _eraseAt(center) {
    const activeId = this.layerManager.activeLayerId;
    if (this.layerManager.getState(activeId)?.locked) return;
    const r2 = this.brushRadius * this.brushRadius;
    const removed = [];
    for (const entry of [...this.placedMap.values()]) {
      if (entry.layerId !== activeId) continue;
      const dx = entry.object.position.x - center.x;
      const dz = entry.object.position.z - center.z;
      if (dx * dx + dz * dz <= r2) {
        this._detachEntry(entry);
        removed.push(entry);
      }
    }
    if (removed.length) {
      this.history.push({
        label: `Gomme (${removed.length})`,
        undo: () => removed.forEach(e => this._attachEntry(e)),
        redo: () => removed.forEach(e => this._detachEntry(e)),
      });
      this._emit();
    }
  }

  undo() {
    if (!this.history.canUndo) return;
    this.history.undo();
    this._emit();
  }

  redo() {
    if (!this.history.canRedo) return;
    this.history.redo();
    this._emit();
  }

  clearAllUserPlaced() {
    const all = [...this.placedMap.values()];
    if (!all.length) return;
    for (const e of all) this._detachEntry(e);
    this.history.push({
      label: `Vider (${all.length})`,
      undo: () => all.forEach(e => this._attachEntry(e)),
      redo: () => all.forEach(e => this._detachEntry(e)),
    });
    this._emit();
  }

  exportProjectJson() {
    const entries = [...this.placedMap.values()].map(e => ({
      uid: e.uid,
      assetId: e.assetId,
      layerId: e.layerId,
      position: [e.object.position.x, e.object.position.y, e.object.position.z],
      rotationY: e.object.rotation.y,
      scale: e.object.scale.x,
    }));
    const payload = serializePlacedEntries(entries);
    payload.layerState = this.layerManager.serializeState();
    return payload;
  }

  async importProjectJson(payload) {
    const parsed = validateImportPayload(payload);
    for (const e of [...this.placedMap.values()]) this._detachEntry(e);
    this.history.clear();
    if (parsed.layerState) this.layerManager.restoreState(parsed.layerState);
    let loaded = 0;
    for (const item of parsed.items) {
      if (!HQ_ASSET_BY_ID[item.assetId]) continue;
      await this._spawnEntry(item, false);
      loaded++;
    }
    this._saveLocal();
    this._emit();
    this.onStatus(`Projet importé (${loaded} assets HQ).`);
    return loaded;
  }

  _saveLocal() {
    try {
      const payload = this.exportProjectJson();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }

  async restoreLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return 0;
      const parsed = JSON.parse(raw);
      if (!parsed?.items?.length) return 0;
      return await this.importProjectJson(parsed);
    } catch {
      return 0;
    }
  }

  async exportUserGlb() {
    if (!this.placedMap.size) {
      this.onStatus('Posez au moins un asset HQ avant d’exporter en GLB.');
      return;
    }
    this.onStatus('Export GLB structuré par calques en cours…');
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const exportRoot = new THREE.Group();
    exportRoot.name = 'Sanguinet_Strates_UserExport';
    const byLayer = new Map();
    for (const entry of this.placedMap.values()) {
      let col = byLayer.get(entry.layerId);
      if (!col) {
        const spec = this.layerManager.getSpec(entry.layerId);
        col = new THREE.Group();
        col.name = `Strate_${spec?.code || '00'}_${entry.layerId}`;
        byLayer.set(entry.layerId, col);
        exportRoot.add(col);
      }
      col.add(entry.object.clone(true));
    }
    const exporter = new GLTFExporter();
    const glbBuffer = await exporter.parseAsync(exportRoot, { binary: true });
    const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sanguinet_strates_${new Date().toISOString().slice(0, 10)}.glb`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    this.onStatus(`Export GLB terminé (${this.placedMap.size} objets répartis sur ${byLayer.size} calques).`);
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointermove', ev => {
      if (!this.enabled) return;
      const pt = this._raycastGround(ev);
      if (!pt) {
        if (this._ghostRoot) this._ghostRoot.visible = false;
        this._ringMesh.visible = false;
        return;
      }
      const layerState = this.layerManager.getState(this.layerManager.activeLayerId);
      const liftY = layerState ? layerState.currentY : 0;

      if (this.tool === 'place' && this._ghostRoot) {
        this._ghostRoot.visible = true;
        this._ghostRoot.position.set(pt.x, pt.y + liftY, pt.z);
        this._ringMesh.visible = true;
        this._ringMesh.scale.setScalar(1.6);
        this._ringMesh.position.set(pt.x, pt.y + liftY + 0.14, pt.z);
      } else if (this.tool === 'brush' || this.tool === 'erase') {
        this._ringMesh.visible = true;
        this._ringMesh.scale.setScalar(this.brushRadius);
        this._ringMesh.position.set(pt.x, pt.y + liftY + 0.18, pt.z);
        if (this._isPainting && pt.distanceTo(this._lastBrushPos) >= Math.max(3.5, this.brushRadius * 0.55)) {
          this._lastBrushPos.copy(pt);
          if (this.tool === 'brush') void this._stampBrushAt(pt);
          else this._eraseAt(pt);
        }
      }
    });

    dom.addEventListener('pointerdown', ev => {
      if (!this.enabled || ev.button !== 0 || this._transform?.dragging) return;
      this._pointerDownPos = { x: ev.clientX, y: ev.clientY };
      if ((this.tool === 'brush' || this.tool === 'erase') && ev.shiftKey) {
        const pt = this._raycastGround(ev);
        if (pt) {
          this._isPainting = true;
          this.controls.enabled = false;
          this._lastBrushPos.copy(pt);
          this._activeBrushBatch = [];
          if (this.tool === 'brush') void this._stampBrushAt(pt);
          else this._eraseAt(pt);
        }
      }
    });

    addEventListener('pointerup', ev => {
      if (this._isPainting) {
        this._isPainting = false;
        this.controls.enabled = true;
        if (this._activeBrushBatch?.length) {
          const batch = this._activeBrushBatch;
          this.history.push({
            label: `Pinceau (${batch.length})`,
            undo: () => batch.forEach(e => this._detachEntry(e)),
            redo: () => batch.forEach(e => this._attachEntry(e)),
          });
          this._emit();
        }
        this._activeBrushBatch = null;
        this._pointerDownPos = null;
        return;
      }
      if (!this.enabled || !this._pointerDownPos || ev.button !== 0 || this._transform?.dragging) {
        this._pointerDownPos = null;
        return;
      }
      const dist = Math.hypot(ev.clientX - this._pointerDownPos.x, ev.clientY - this._pointerDownPos.y);
      this._pointerDownPos = null;
      if (dist > 6) return; // c'était un drag caméra

      if (this.tool === 'select') {
        const hitUid = this._raycastPlaced(ev);
        this.select(hitUid);
      } else if (this.tool === 'place') {
        const pt = this._raycastGround(ev);
        if (!pt) return;
        const spec = HQ_ASSET_BY_ID[this.activeAssetId];
        if (!spec) return;
        const sc = (spec.defaultScale || 1) * this.placeScale;
        void this._spawnEntry({
          assetId: this.activeAssetId,
          layerId: spec.layer,
          position: [pt.x, pt.y, pt.z],
          rotationY: this.placeYaw,
          scale: sc,
        }, true);
      } else if (this.tool === 'brush') {
        const pt = this._raycastGround(ev);
        if (pt) {
          this._activeBrushBatch = [];
          void this._stampBrushAt(pt).then(() => {
            if (this._activeBrushBatch?.length) {
              const batch = this._activeBrushBatch;
              this.history.push({
                label: `Pinceau (${batch.length})`,
                undo: () => batch.forEach(e => this._detachEntry(e)),
                redo: () => batch.forEach(e => this._attachEntry(e)),
              });
              this._activeBrushBatch = null;
              this._emit();
            }
          });
        }
      } else if (this.tool === 'erase') {
        const pt = this._raycastGround(ev);
        if (pt) this._eraseAt(pt);
      }
    });

    addEventListener('keydown', ev => {
      if (ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
      const k = ev.key.toLowerCase();
      if ((ev.ctrlKey || ev.metaKey) && k === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) this.redo(); else this.undo();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && k === 'y') {
        ev.preventDefault();
        this.redo();
        return;
      }
      if (!this.enabled) return;
      if (k === 'r') {
        this.setPlaceYawDeg(((this.placeYaw * 180) / Math.PI) + (ev.shiftKey ? -15 : 15));
      } else if (k === '[') {
        this.setPlaceScale(this.placeScale - 0.1);
      } else if (k === ']') {
        this.setPlaceScale(this.placeScale + 0.1);
      } else if (k === 'delete' || k === 'backspace') {
        if (this.selectedUid) { ev.preventDefault(); this.deleteSelected(); }
      } else if (k === 'd' && this.selectedUid) {
        ev.preventDefault();
        void this.duplicateSelected();
      } else if (k === 'escape') {
        this.select(null);
      }
    });
  }

  update(dt) {
    for (const entry of this.placedMap.values()) {
      if (entry.mixer && entry.object.visible) {
        entry.mixer.update(dt);
      }
    }
  }
}
