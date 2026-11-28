// GTA 6 Sanguinet · Mode Fun & Cascades :
// - 5 tremplins néon Vice City (sauts 3D avec physique aérienne, noms de cascades & primes €)
// - Indice de recherche ★ à ★★★★★ "Gendarmerie des Landes" (collision, excès de vitesse, drift)
// - Radio Sanguinet FM (3 stations parodiques avec flashs info hilarants)

import * as THREE from 'three';

const STUNT_RAMPS = [
  { name: '🌴 CASCADE GRANDS LACS', x: 4720, z: -165, yaw: Math.PI * 0.5, len: 10.5, w: 4.8, h: 2.35, reward: 250 },
  { name: '🥐 VOL DE LA CHOCOLATINE', x: 4915, z: -295, yaw: 1.4, len: 9.5, w: 4.5, h: 2.1, reward: 220 },
  { name: '⛪ ENVOL SAINT-SAUVEUR', x: 5058, z: -422, yaw: 2.35, len: 10.0, w: 4.6, h: 2.25, reward: 280 },
  { name: '🍕 SAUT SUPER EXPRESS', x: 4602, z: -118, yaw: -1.35, len: 10.5, w: 4.8, h: 2.4, reward: 260 },
];

const WANTED_TITLES = [
  '',
  '⭐ Garde Champêtre : « Eh oh, doucement sur les gravillons ! »',
  '⭐⭐ Brigade VTT de Caton lancée à vos trousses !',
  '⭐⭐⭐ Kangoo de la Gendarmerie en poursuite !',
  '⭐⭐⭐⭐ Hélico des Plages + Surfeurs d’élite déployés !',
  '⭐⭐⭐⭐⭐ ALERTE ROUGE LANDAISE · TOUT SANGUINET VOUS CHERCHE !',
];

const RADIO_STATIONS = [
  {
    id: 'off',
    label: '📻 Radio OFF (N)',
    lines: [],
  },
  {
    id: 'pinede',
    label: '📻 Pinède FM 104.2',
    lines: [
      '📻 Pinède FM : Bouchon Av. des Grands Lacs, un touriste cherche une "pain au chocolat".',
      '📻 Pinède FM : Météo Sanguinet : 29 °C, vent de pin maritime et pluie de tongs.',
      '📻 Pinède FM : Un écureuil a été flashé à 92 km/h devant la Mairie.',
      '📻 Pinède FM : Rappel : le lac est interdit aux Ferrari, même avec des brassards.',
    ],
  },
  {
    id: 'vice',
    label: '📻 Vice Sanguinet 88.6',
    lines: [
      '📻 Vice 88.6 : Bienvenue à Sanguinet Beach, la Miami des Landes !',
      '📻 Vice 88.6 : Spécial GTA VI : si tu vois 5 étoiles, file au Garage repeindre ta caisse !',
      '📻 Vice 88.6 : Les palmiers ont poussé pendant la nuit… ah non, ce sont des pins.',
      '📻 Vice 88.6 : Dédicace à tous ceux qui driftent devant le Café du Lac.',
    ],
  },
  {
    id: 'magret',
    label: '📻 Radio Magret 99.9',
    lines: [
      '📻 Radio Magret : Promo Intermarché : 2 magrets achetés, 1 bouée flamant rose offerte !',
      '📻 Radio Magret : Le Kiosque à Pizzas recrute un livreur qui n’a pas peur des ronds-points.',
      '📻 Radio Magret : Tournoi de pétanque nocturne à Caton, boules lumineuses obligatoires.',
      '📻 Radio Magret : Alerte canicule, hydratez-vous au Café du Lac !',
    ],
  },
];

export function createGtaFunMode(scene, { sampleGroundYAt, onCash, onToast }) {
  const group = new THREE.Group();
  group.name = 'GtaFunMode';
  scene.add(group);

  // Matériaux partagés pour les tremplins néon GTA
  const rampBodyMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.65,
    metalness: 0.25,
  });
  const rampNeonMat = new THREE.MeshStandardMaterial({
    color: '#f472b6',
    emissive: '#ec4899',
    emissiveIntensity: 1.65,
    roughness: 0.25,
  });
  const rampChevronMat = new THREE.MeshStandardMaterial({
    color: '#fb923c',
    emissive: '#f97316',
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });

  const ramps = [];
  for (let i = 0; i < STUNT_RAMPS.length; i++) {
    const r = STUNT_RAMPS[i];
    const gy = sampleGroundYAt(r.x, r.z);
    const rGroup = new THREE.Group();
    rGroup.position.set(r.x, gy, r.z);
    rGroup.rotation.y = r.yaw;

    // Rampe en prisme triangulaire low-poly
    const hw = r.w * 0.5;
    const hl = r.len * 0.5;
    const h = r.h;
    const verts = new Float32Array([
      // Plan incliné
      -hw, 0.04, -hl,   hw, 0.04, -hl,   hw, h, hl,
      -hw, 0.04, -hl,   hw, h, hl,      -hw, h, hl,
      // Face arrière verticale
      -hw, 0, hl,       hw, 0, hl,       hw, h, hl,
      -hw, 0, hl,       hw, h, hl,      -hw, h, hl,
      // Côté gauche
      -hw, 0, -hl,     -hw, h, hl,      -hw, 0, hl,
      // Côté droit
      hw, 0, -hl,       hw, 0, hl,       hw, h, hl,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, rampBodyMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    rGroup.add(mesh);

    // Bordures néon roses
    const railGeo = new THREE.BoxGeometry(0.16, 0.14, Math.hypot(r.len, h));
    const slopeAng = Math.atan2(h, r.len);
    for (const sx of [-hw + 0.08, hw - 0.08]) {
      const rail = new THREE.Mesh(railGeo, rampNeonMat);
      rail.position.set(sx, h * 0.5 + 0.08, 0);
      rail.rotation.x = -slopeAng;
      rGroup.add(rail);
    }

    // 3 chevrons lumineux oranges sur la pente
    const chevGeo = new THREE.BoxGeometry(r.w * 0.55, 0.06, 0.45);
    for (let c = 0; c < 3; c++) {
      const t = (c + 1) / 4;
      const chev = new THREE.Mesh(chevGeo, rampChevronMat);
      chev.position.set(0, t * h + 0.05, -hl + t * r.len);
      chev.rotation.x = -slopeAng;
      rGroup.add(chev);
    }

    rGroup.matrixAutoUpdate = false;
    rGroup.updateMatrix();
    group.add(rGroup);

    ramps.push({
      ...r,
      gy,
      sinY: Math.sin(r.yaw),
      cosY: Math.cos(r.yaw),
      cooldown: 0,
    });
  }

  // État physique du saut 3D
  let airY = 0;
  let airVy = 0;
  let airSpin = 0;
  let activeStunt = null;

  // Indice de recherche GTA (0..5)
  let wantedLevel = 0;
  let wantedHeat = 0;
  let wantedDecayTimer = 0;

  // Radio Sanguinet FM
  let stationIdx = 0;
  let radioTimer = 6.0;
  let radioLineIdx = 0;

  const addHeat = (amount, reason = '') => {
    wantedHeat = Math.min(100, wantedHeat + amount);
    wantedDecayTimer = 0;
    const nextLvl = wantedHeat >= 85 ? 5 : wantedHeat >= 62 ? 4 : wantedHeat >= 40 ? 3 : wantedHeat >= 22 ? 2 : wantedHeat >= 8 ? 1 : 0;
    if (nextLvl > wantedLevel) {
      wantedLevel = nextLvl;
      onToast?.(WANTED_TITLES[wantedLevel]);
    } else if (reason && nextLvl > 0 && Math.random() < 0.25) {
      onToast?.(reason);
    }
  };

  const clearWanted = (msg = '🧼 Peinture neuve ! La Gendarmerie vous a oublié.') => {
    if (wantedLevel > 0 || wantedHeat > 0) {
      wantedLevel = 0;
      wantedHeat = 0;
      wantedDecayTimer = 0;
      onToast?.(msg);
    }
  };

  const cycleRadio = () => {
    stationIdx = (stationIdx + 1) % RADIO_STATIONS.length;
    const st = RADIO_STATIONS[stationIdx];
    radioTimer = 2.5;
    onToast?.(st.id === 'off' ? '📻 Radio éteinte' : `🎶 ${st.label} activée !`);
    return st;
  };

  const update = (dt, { playerX, playerZ, speed, heading, elapsedSec }) => {
    // 1. Pulse néon des tremplins
    const pulse = 1.35 + 0.55 * Math.sin(elapsedSec * 4.8);
    rampNeonMat.emissiveIntensity = pulse;
    rampChevronMat.emissiveIntensity = 1.2 + 0.6 * Math.cos(elapsedSec * 6.0);

    // 2. Détection tremplins + physique de saut
    let rampSurfaceH = 0;
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (r.cooldown > 0) r.cooldown -= dt;
      const dx = playerX - r.x;
      const dz = playerZ - r.z;
      if (dx * dx + dz * dz > 144) continue;
      // Coordonnées locales sur la rampe
      const lx = dx * r.cosY - dz * r.sinY;
      const lz = dx * r.sinY + dz * r.cosY;
      if (Math.abs(lx) <= r.w * 0.52 && Math.abs(lz) <= r.len * 0.52) {
        const t = THREE.MathUtils.clamp((lz + r.len * 0.5) / r.len, 0, 1);
        rampSurfaceH = Math.max(rampSurfaceH, t * r.h);
        // Décollage en haut de rampe !
        if (t > 0.78 && Math.abs(speed) > 12 && airY <= rampSurfaceH + 0.25 && r.cooldown <= 0) {
          r.cooldown = 2.5;
          airVy = Math.min(14.5, 5.8 + Math.abs(speed) * 0.26);
          airY = Math.max(airY, rampSurfaceH + 0.1);
          airSpin = (Math.random() > 0.5 ? 1 : -1) * 0.35;
          activeStunt = r;
          addHeat(10);
        }
      }
    }

    // Intégration gravité si en l'air ou sur rampe
    if (airY > rampSurfaceH || airVy > 0) {
      airVy -= 18.5 * dt;
      airY += airVy * dt;
      if (airY <= rampSurfaceH) {
        airY = rampSurfaceH;
        if (activeStunt && airVy < -3.5) {
          onCash?.(activeStunt.reward, activeStunt.name);
          onToast?.(`${activeStunt.name} · +${activeStunt.reward} € !`);
        }
        airVy = 0;
        airSpin = 0;
        activeStunt = null;
      }
    } else {
      airY = rampSurfaceH;
    }

    // 3. Excès de vitesse en plein bourg -> chaleur Gendarmerie
    if (Math.abs(speed) > 31 && playerX > 4450 && playerX < 5200 && playerZ > -550 && playerZ < 50) {
      addHeat(dt * 4.5);
    }

    // Décroissance calme de l'indice de recherche
    wantedDecayTimer += dt;
    if (wantedDecayTimer > 5.0 && wantedHeat > 0) {
      wantedHeat = Math.max(0, wantedHeat - dt * 5.2);
      const nextLvl = wantedHeat >= 85 ? 5 : wantedHeat >= 62 ? 4 : wantedHeat >= 40 ? 3 : wantedHeat >= 22 ? 2 : wantedHeat >= 8 ? 1 : 0;
      if (nextLvl < wantedLevel) {
        wantedLevel = nextLvl;
        if (wantedLevel === 0) onToast?.('🕊️ Indice de recherche dissipé. Sanguinet est calme.');
      }
    }

    // 4. Radio Sanguinet FM
    const st = RADIO_STATIONS[stationIdx];
    if (st.lines.length > 0) {
      radioTimer -= dt;
      if (radioTimer <= 0) {
        radioTimer = 14.5;
        onToast?.(st.lines[radioLineIdx % st.lines.length]);
        radioLineIdx++;
      }
    }

    return {
      airY,
      isAirborne: airY > rampSurfaceH + 0.18,
      pitchOffset: airVy * 0.025,
      rollOffset: airSpin * Math.sin(elapsedSec * 6),
      wantedLevel,
      stationLabel: st.label,
    };
  };

  return {
    group,
    ramps,
    update,
    addHeat,
    clearWanted,
    cycleRadio,
    getWantedLevel: () => wantedLevel,
    getStationLabel: () => RADIO_STATIONS[stationIdx].label,
  };
}
