// Trajectoire de caméra de l'ouverture (src/introSequence.js) : un seul mouvement continu, sans arrêt intermédiaire.
// Chaque pose est décrite autour de sa cible (distance, hauteur, cap). La distance est interpolée en logarithme : la
// descente paraît régulière de 27 km à 200 m. Interpolation cubique monotone : ni dépassement, ni à-coup entre deux poses.
import { MathUtils, Vector3 } from 'three';

export const INTRO_CAM_START = 0.01, INTRO_CAM_END = 0.992;

const toOrbit = ({ pos, target }) => {
  const d = new Vector3().subVectors(pos, target);
  const dist = d.length();
  return [Math.log(dist), Math.asin(d.y / dist), Math.atan2(d.x, d.z), target.x, target.y, target.z];
};

// Pentes de Fritsch-Carlson, nulles aux deux extrémités (départ et arrivée en douceur)
const monotoneSlopes = (ks, vs) => {
  const n = ks.length;
  const out = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const h0 = ks[i] - ks[i - 1], h1 = ks[i + 1] - ks[i];
    const s0 = (vs[i] - vs[i - 1]) / h0, s1 = (vs[i + 1] - vs[i]) / h1;
    if (s0 * s1 <= 0) continue;
    const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
    out[i] = (w0 + w1) / (w0 / s0 + w1 / s1);
  }
  return out;
};

/**
 * from : cadrage du dessin du lac (verticale) · wide : vue large de la baie pendant la crue
 * hero : cadrage bas du port, début de l'Acte IV · home : vue d'accueil. Renvoie sample(k, outPos, outTarget).
 */
export function createIntroCameraPath({ from, wide, hero, home }) {
  const F = toOrbit(from), W = toOrbit(wide), H = toOrbit(hero), E = toOrbit(home);
  // [distance, hauteur, cap, cible] : part du chemin parcourue entre les deux poses a et b
  const mix = (a, b, dist, elev, az, tgt) => a.map((v, i) => MathUtils.lerp(v, b[i], [dist, elev, az, tgt, tgt, tgt][i]));
  const keys = [
    [INTRO_CAM_START, F],
    [0.15, mix(F, W, 0.62, 0.62, 0.40, 0.34)], // plongée depuis le ciel : le relief se creuse, lac entier dans le cadre
    [0.30, mix(F, W, 0.90, 0.93, 0.88, 0.80)], // début de la crue
    [0.44, mix(W, H, 0.13, 0.10, 0.06, 0.16)], // la crue s'achève, la caméra avance toujours
    [0.58, mix(W, H, 0.66, 0.58, 0.55, 0.88)], // descente vers le port pendant que la terre apparaît
    [0.72, mix(W, H, 0.95, 0.95, 0.94, 0.985)], // ras du port, les quartiers sortent de terre
    [INTRO_CAM_END, E],
  ];
  const ks = keys.map(([k]) => k);
  const tracks = F.map((_, c) => {
    const vs = keys.map(([, o]) => o[c]);
    return { vs, ms: monotoneSlopes(ks, vs) };
  });
  const o = new Array(tracks.length);
  return (k, outPos, outTarget) => {
    const x = MathUtils.clamp(k, INTRO_CAM_START, INTRO_CAM_END);
    let i = 0;
    while (i < ks.length - 2 && x > ks[i + 1]) i++;
    const h = ks[i + 1] - ks[i], t = (x - ks[i]) / h, t2 = t * t, t3 = t2 * t;
    for (let c = 0; c < tracks.length; c++) {
      const { vs, ms } = tracks[c];
      o[c] = (2 * t3 - 3 * t2 + 1) * vs[i] + (t3 - 2 * t2 + t) * h * ms[i]
        + (3 * t2 - 2 * t3) * vs[i + 1] + (t3 - t2) * h * ms[i + 1];
    }
    const dist = Math.exp(o[0]), flat = dist * Math.cos(o[1]);
    outTarget.set(o[3], o[4], o[5]);
    outPos.set(o[3] + flat * Math.sin(o[2]), o[4] + dist * Math.sin(o[1]), o[5] + flat * Math.cos(o[2]));
  };
}
