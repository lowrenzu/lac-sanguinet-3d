// Interrupteur unique des maquettes 3D en coupe (gourgue, caton, ports, sanguinet).
// 06/12/2026 : maquettes retirées de l'application « pour l'instant » (fichiers sources conservés).
// Pour les réactiver : passer MAQUETTES_ACTIVES à true ET remettre les 4 entrées dans vite.config.js.
export const MAQUETTES_ACTIVES = false;

export const MAQUETTE_PAGES = ['gourgue.html', 'caton.html', 'ports.html', 'sanguinet.html'];

const MAQUETTE_RE = /(?:^|\/)(gourgue|caton|ports|sanguinet)\.html(?:[?#]|$)/;

/** true si le lien pointe vers une maquette désactivée. */
export const isDisabledMaquetteHref = href => !MAQUETTES_ACTIVES && MAQUETTE_RE.test(String(href || ''));

/** Vue caméra sur une emprise de zone, au format du partage d'URL de carte.html (#v=tx,tz,px,py,pz). */
export function zoneCameraView(box) {
  const span = Math.max(box.len, box.wid);
  const d = span * 0.78;
  const h = Math.max(140, span * 0.48);
  return {
    target: [box.cx, box.cz],
    pos: [box.cx + d * 0.35, h, box.cz + d * 0.94],
  };
}

/** Lien carte.html cadré sur une emprise (remplace l'ancienne page maquette). */
export function carteZoneHref(box) {
  const v = zoneCameraView(box);
  return `./carte.html#v=${[v.target[0], v.target[1], v.pos[0], v.pos[1], v.pos[2]].map(n => Math.round(n)).join(',')}`;
}
