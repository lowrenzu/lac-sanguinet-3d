// Logique pure d'historique Undo/Redo et de sérialisation JSON du mode Atelier
// (sans dépendance Three.js / DOM pour les tests unitaires Node).

export class UndoHistory {
  constructor(limit = 80) {
    this.limit = limit;
    this.past = [];
    this.future = [];
  }

  push(command) {
    this.past.push(command);
    if (this.past.length > this.limit) this.past.shift();
    this.future.length = 0;
  }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  undo() {
    const cmd = this.past.pop();
    if (!cmd) return null;
    cmd.undo?.();
    this.future.push(cmd);
    return cmd;
  }

  redo() {
    const cmd = this.future.pop();
    if (!cmd) return null;
    cmd.redo?.();
    this.past.push(cmd);
    return cmd;
  }

  clear() {
    this.past.length = 0;
    this.future.length = 0;
  }
}

export function serializePlacedEntries(entries) {
  return {
    schema: 'lac-sanguinet-strates-v1',
    exportedAt: new Date().toISOString(),
    items: entries.map(e => ({
      uid: e.uid,
      assetId: e.assetId,
      layerId: e.layerId,
      position: [
        Number(e.position[0].toFixed(3)),
        Number(e.position[1].toFixed(3)),
        Number(e.position[2].toFixed(3)),
      ],
      rotationY: Number(e.rotationY.toFixed(4)),
      scale: Number(e.scale.toFixed(4)),
    })),
  };
}

export function validateImportPayload(payload) {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.items)) {
    throw new Error('Format JSON invalide : liste "items" introuvable.');
  }
  const clean = [];
  for (const raw of payload.items) {
    if (!raw || typeof raw.assetId !== 'string' || typeof raw.layerId !== 'string') continue;
    if (!Array.isArray(raw.position) || raw.position.length < 3) continue;
    const [x, y, z] = raw.position.map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    clean.push({
      uid: typeof raw.uid === 'string' && raw.uid ? raw.uid : `imp_${clean.length}_${Date.now()}`,
      assetId: raw.assetId,
      layerId: raw.layerId,
      position: [x, y, z],
      rotationY: Number.isFinite(Number(raw.rotationY)) ? Number(raw.rotationY) : 0,
      scale: Number.isFinite(Number(raw.scale)) && Number(raw.scale) > 0.05 ? Number(raw.scale) : 1,
    });
  }
  return {
    layerState: payload.layerState || null,
    items: clean,
  };
}
