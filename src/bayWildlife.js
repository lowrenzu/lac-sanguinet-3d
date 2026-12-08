import * as THREE from 'three';
import { APP_SCOPE } from './appScope.js';

/**
 * Vie côtière animée sur la Baie de Sanguinet (threejs-animation) :
 * - 12 goélands landais planant en cercles thermiques au-dessus de Caton, Beau-Rivage et du Pavillon
 * - Battements d'ailes pilotés par THREE.AnimationMixer + AnimationClip + QuaternionKeyframeTrack
 * - Zéro allocation dans la boucle de rendu, masquage automatique au-dessus de 950 m d'altitude
 */

export function createBayWildlife(parentGroup) {
  const root = new THREE.Group();
  root.name = 'BayWildlifeSeagulls';
  root.visible = Boolean(APP_SCOPE.birds);
  parentGroup?.add?.(root);
  if (!APP_SCOPE.birds) {
    return { root, update() {}, dispose() { root.removeFromParent(); } };
  }

  const bodyGeo = new THREE.ConeGeometry(0.18, 1.05, 5);
  bodyGeo.rotateX(Math.PI * 0.5);
  const wingGeo = new THREE.BufferGeometry();
  // Aile profilée en deux segments (emplanture à x=0, pointe à x=0.92)
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0.0, 0.0,  0.18,   0.46, 0.04,  0.14,   0.0, 0.0, -0.14,
    0.46, 0.04, 0.14,  0.46, 0.04, -0.10,   0.0, 0.0, -0.14,
    0.46, 0.04, 0.14,  0.96, -0.03, -0.06,  0.46, 0.04, -0.10,
  ], 3));
  wingGeo.computeVertexNormals();

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#f4f7fa', roughness: 0.72, metalness: 0.02 });
  const wingMat = new THREE.MeshStandardMaterial({ color: '#dde5ee', roughness: 0.76, side: THREE.DoubleSide });

  // Clip d'animation partagé : battement d'aile naturel suivi d'une courte phase de vol plané
  const qUpL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.42);
  const qDnL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.34);
  const qGlL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.10);
  const qUpR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.42);
  const qDnR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.34);
  const qGlR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.10);

  const times = [0.0, 0.24, 0.48, 0.72, 0.96, 1.75, 2.4];
  const packQ = qs => qs.flatMap(q => [q.x, q.y, q.z, q.w]);
  const flapClip = new THREE.AnimationClip('seagull-soar', 2.4, [
    new THREE.QuaternionKeyframeTrack('wingL.quaternion', times, packQ([qGlL, qUpL, qDnL, qUpL, qGlL, qGlL, qGlL])),
    new THREE.QuaternionKeyframeTrack('wingR.quaternion', times, packQ([qGlR, qUpR, qDnR, qUpR, qGlR, qGlR, qGlR])),
  ]);

  // 3 vols thermiques : Plage de Caton, Port de Beau-Rivage, Halte du Pavillon
  const SPECS = [
    { cx: 4620, cz: -1380, r: 95,  y: 26, spd: 0.19, ph: 0.0, sc: 1.15 },
    { cx: 4620, cz: -1380, r: 120, y: 34, spd: 0.16, ph: 2.1, sc: 1.05 },
    { cx: 4620, cz: -1380, r: 80,  y: 21, spd: 0.22, ph: 4.3, sc: 1.00 },
    { cx: 4860, cz: -760,  r: 110, y: 28, spd: 0.17, ph: 0.8, sc: 1.12 },
    { cx: 4860, cz: -760,  r: 145, y: 39, spd: 0.14, ph: 2.9, sc: 1.08 },
    { cx: 4860, cz: -760,  r: 88,  y: 23, spd: 0.21, ph: 5.1, sc: 0.96 },
    { cx: 4240, cz: -740,  r: 130, y: 31, spd: 0.16, ph: 1.4, sc: 1.10 },
    { cx: 4240, cz: -740,  r: 95,  y: 24, spd: 0.20, ph: 3.7, sc: 1.02 },
    { cx: 4480, cz: -1060, r: 165, y: 44, spd: 0.13, ph: 0.5, sc: 1.20 },
    { cx: 4480, cz: -1060, r: 140, y: 36, spd: 0.15, ph: 3.3, sc: 1.08 },
    { cx: 4920, cz: -340,  r: 105, y: 38, spd: 0.17, ph: 2.0, sc: 1.05 },
    { cx: 3100, cz: -260,  r: 115, y: 29, spd: 0.18, ph: 4.6, sc: 1.04 },
  ];

  const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, SPECS.length);
  const wingLInst = new THREE.InstancedMesh(wingGeo, wingMat, SPECS.length);
  const wingRInst = new THREE.InstancedMesh(wingGeo, wingMat, SPECS.length);
  bodyInst.frustumCulled = false;
  wingLInst.frustumCulled = false;
  wingRInst.frustumCulled = false;
  root.add(bodyInst, wingLInst, wingRInst);

  const birds = [];
  const mixers = [];
  for (let i = 0; i < SPECS.length; i++) {
    const sp = SPECS[i];
    const g = new THREE.Group();
    g.scale.setScalar(sp.sc);
    const wingL = new THREE.Object3D();
    wingL.name = 'wingL';
    wingL.scale.x = -1;
    const wingR = new THREE.Object3D();
    wingR.name = 'wingR';
    g.add(wingL, wingR);

    const mixer = new THREE.AnimationMixer(g);
    const action = mixer.clipAction(flapClip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.timeScale = 0.85 + (i % 4) * 0.12;
    action.time = (i * 0.43) % 2.4;
    action.play();
    mixers.push(mixer);
    birds.push({ g, wingL, wingR, sp });
  }

  let visible = true;
  const update = (dtSec, sec, camPos, lakeOnly = false) => {
    const want = !lakeOnly && camPos.y < 950 && Math.hypot(camPos.x - 4550, camPos.z + 900) < 2800;
    if (want !== visible) {
      visible = want;
      root.visible = want;
    }
    if (!want) return;
    for (let i = 0; i < birds.length; i++) {
      const { g, wingL, wingR, sp } = birds[i];
      const ang = sec * sp.spd + sp.ph;
      g.position.set(
        sp.cx + Math.cos(ang) * sp.r,
        sp.y + Math.sin(ang * 2.0 + sp.ph) * 2.4,
        sp.cz + Math.sin(ang) * sp.r
      );
      // Tangente au cercle + légère inclinaison en virage
      g.rotation.set(0, -ang, 0.22);
      mixers[i].update(dtSec);
      g.updateMatrixWorld(true);
      bodyInst.setMatrixAt(i, g.matrixWorld);
      wingLInst.setMatrixAt(i, wingL.matrixWorld);
      wingRInst.setMatrixAt(i, wingR.matrixWorld);
    }
    bodyInst.instanceMatrix.needsUpdate = true;
    wingLInst.instanceMatrix.needsUpdate = true;
    wingRInst.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    for (const m of mixers) m.stopAllAction();
    bodyGeo.dispose();
    wingGeo.dispose();
    bodyMat.dispose();
    wingMat.dispose();
    root.removeFromParent();
  };

  return { root, update, dispose };
}
