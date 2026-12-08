// Règles pures et formatage pour le Sandbox Multi-Véhicules et les classements Arcade V2

export const VEHICLE_SPECS = [
  { id: 'drive', key: '1', label: 'Voiture', unit: 'km/h', color: '#38bdf8' },
  { id: 'boat', key: '2', label: 'Bateau', unit: 'kt', color: '#34d399' },
  { id: 'fly', key: '3', label: 'Hélicoptère', unit: 'km/h', color: '#f59e0b' },
  { id: 'cycle', key: '4', label: 'Vélo', unit: 'km/h', color: '#c084fc' },
];

export function isVehicleTerrainAllowed(kind, sdfValue) {
  const sd = Number(sdfValue);
  if (!Number.isFinite(sd)) return false;
  if (kind === 'fly') return true;
  if (kind === 'boat') return sd > 0.25;
  if (kind === 'drive' || kind === 'cycle') return sd < 0.45;
  return false;
}

export function stepHeliAltitude(curY, minY, climbAxis, dt) {
  const next = Number(curY) + Number(climbAxis) * 24 * Math.max(0, Number(dt));
  return Math.max(Number(minY), Math.min(620, next));
}

export function formatArcadeValue(boardId, val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  if (boardId === 'gta_cascades') {
    return `${Math.round(n).toLocaleString('fr-FR')} €`;
  }
  if (n >= 60) {
    const mins = Math.floor(n / 60);
    const secs = (n - mins * 60).toFixed(2).padStart(5, '0').replace('.', ',');
    return `${mins} min ${secs} s`;
  }
  return `${n.toFixed(2).replace('.', ',')} s`;
}
