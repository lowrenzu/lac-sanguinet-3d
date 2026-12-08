import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { createIntroCameraPath, INTRO_CAM_END } from '../src/introCamera.js';

const INTRO_S = 9.8;
const pose = (p, t) => ({ pos: new Vector3(...p), target: new Vector3(...t) });
const VIEWS = {
  paysage: { from: pose([-8, 26853, 20], [-8, 0, -7]), wide: pose([6480, 1180, -960], [3820, 0, -1060]), home: pose([5041, 41, -668], [4960, 0, -860]) },
  portrait: { from: pose([-8, 52000, 45], [-8, 0, -7]), wide: pose([7400, 9800, -200], [-900, 0, -1100]), home: pose([5041, 63, -668], [4960, 0, -860]) },
};
const UP = new Vector3(0, 1, 0);

for (const [name, v] of Object.entries(VIEWS)) {
  test(`caméra d'ouverture (${name}) : mouvement continu, sans arrêt ni coup de fouet`, () => {
    const hero = { pos: v.home.pos.clone().add(new Vector3(1.8, -2.4, 6.8)), target: v.home.target.clone().add(new Vector3(0, 5.8, 0)) };
    const sample = createIntroCameraPath({ ...v, hero });
    const at = k => {
      const p = new Vector3(), t = new Vector3();
      sample(k, p, t);
      return { p, t, d: p.distanceTo(t), q: new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(p, t, UP)) };
    };
    assert.ok(at(0).p.distanceTo(v.from.pos) < 0.01, 'part du dessin du lac');
    assert.ok(at(1).p.distanceTo(v.home.pos) < 0.01 && at(1).t.distanceTo(v.home.target) < 0.01, 'arrive sur la vue d’accueil');
    const dk = 0.002;
    let maxRot = 0, minFlow = Infinity, log = '';
    for (let k = 0; k < INTRO_CAM_END; k += dk) {
      const a = at(k), b = at(k + dk);
      const rot = a.q.angleTo(b.q) * 57.2958 / (dk * INTRO_S);
      const flow = a.p.distanceTo(b.p) / a.d / (dk * INTRO_S);
      assert.ok(a.p.y > 30, `au-dessus du sol (k=${k.toFixed(3)}, y=${a.p.y.toFixed(1)})`);
      maxRot = Math.max(maxRot, rot);
      if (k > 0.05 && k < 0.66) minFlow = Math.min(minFlow, flow);
      if (process.env.CAM_LOG && Math.round(k / dk) % 10 === 0) log += `${k.toFixed(2)} y=${a.p.y.toFixed(0)} d=${a.d.toFixed(0)} flux=${(flow * 100).toFixed(0)}%/s rot=${rot.toFixed(1)}\n`;
    }
    if (log) console.log(log, { maxRot, minFlow });
    assert.ok(maxRot < 60, `rotation max ${maxRot.toFixed(1)}°/s`);
    assert.ok(minFlow > 0.1, `jamais à l'arrêt avant l'arrivée (${(minFlow * 100).toFixed(1)} %/s)`);
  });
}
