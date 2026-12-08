// Placement géolocalisé dans la carte 3D des 36 décors patrimoniaux, équipements, villas,
// Espace Gemme, Conservatoire des Landes, La Gourgue, chasse/pêche et plages (models/sanguinet/*.glb).
// Emprises validées hors chaussée (roads_cycleways.json), recalées sur IGN BD TOPO (buildings.json),
// sanguinet_parks.json et le rivage métrique (sdf_5m_i16.bin).
import * as THREE from 'three';
import { loadSanguinetDecor } from './sanguinetDecors.js';
import { APP_SCOPE } from './appScope.js';

// Éléments hors périmètre de base (src/appScope.js) : embarcations légères, appelants d'oiseaux et accessoires superflus
const BOAT_DECOR_IDS = new Set(['pedalo', 'pirogue_hawaienne', 'rack_paddles_kayaks']);
const BIRD_DECOR_IDS = new Set(['appelants_canards']);
const SUPERFLUOUS_DECOR_IDS = new Set(['nasse_anguilles_piquets', 'filet_nasse_anguilles']);
const isOutOfScopeDecor = id => (
  (!APP_SCOPE.boats && BOAT_DECOR_IDS.has(id))
  || (!APP_SCOPE.birds && BIRD_DECOR_IDS.has(id))
  || (!APP_SCOPE.superfluousProps && SUPERFLUOUS_DECOR_IDS.has(id))
);

export const PATRIMOINE_CLUSTERS = [
  {
    id: 'bourg',
    cx: 4880, cz: -35, maxDist: 3800,
    items: [
      // Rue du Château d'Eau (hors enceinte du cimetière) & Portail aligné sur le mur SO du cimetière
      { id: 'chateau_eau',             x: 4994.0, z: -52.0,  yaw: 0.0,   r: 6.0 },
      { id: 'portail_cimetiere',       x: 4914.0, z: 5.5,    yaw: -0.88, r: 2.0 },
      // City-stade & Skate-park rue Nouvelle (emprises exactes sanguinet_parks.json[10..11])
      { id: 'city_stade',              x: 4903.8, z: 20.3,   yaw: -0.89, r: 9.0 },
      { id: 'skatepark_quarter',       x: 4873.5, z: -5.8,   yaw: -2.45, r: 3.0 },
      { id: 'skatepark_funbox',        x: 4879.0, z: -1.0,   yaw: -2.45, r: 3.0 },
      // Cabane en brande et mini plan d'eau au parc/giratoire Intermarché (sanguinet_parks.json[15])
      { id: 'cabane_brande_giratoire', x: 4604.0, z: -13.0,  yaw: 0.28,  r: 5.5 },
      // 5 bornes du sentier de découverte (QR codes) aux étapes clés du bourg
      { id: 'borne_sentier_decouverte', x: 4928.5, z: -304.0, yaw: 0.45,  r: 0.4 },
      { id: 'borne_sentier_decouverte', x: 5134.0, z: -76.0,  yaw: -0.95, r: 0.4 },
      { id: 'borne_sentier_decouverte', x: 4906.0, z: 7.5,   yaw: -0.88, r: 0.4 },
      { id: 'borne_sentier_decouverte', x: 4835.0, z: -49.0,  yaw: 2.35,  r: 0.4 },
      { id: 'borne_sentier_decouverte', x: 5148.0, z: -440.0, yaw: -1.05, r: 0.4 },
    ],
  },
  {
    id: 'maisons',
    cx: 4990, cz: -240, maxDist: 3800,
    items: [
      // Maisons remarquables du Sentier de découverte (emprises IGN remplacées via isSanguinetPatrimoineBuilding)
      { id: 'villa_ville_du_lac',   x: 4823.7, z: -51.2,  yaw: 2.40,  r: 6.5 }, // IGN 48237,-512
      { id: 'ecuries_ville_du_lac', x: 4826.7, z: -62.5,  yaw: 2.42,  r: 5.5 }, // IGN 48267,-625
      { id: 'poulailler_ancien',    x: 4836.0, z: -56.0,  yaw: 0.85,  r: 1.8 },
      { id: 'villa_la_renardiere',  x: 5165.1, z: -437.6, yaw: -1.05, r: 7.5 }, // IGN 51651,-4376 (Av. Côte d'Argent)
    ],
  },
  {
    id: 'espace_gemme',
    cx: 5148, cz: -52, maxDist: 3600,
    items: [
      // Espace Gemme (Avenue du Born / Allée des Gemmeurs — emprises IGN remplacées)
      { id: 'bergerie_espace_gemme',         x: 5137.1, z: -16.5, yaw: -0.97, r: 7.5 }, // IGN 51371,-165
      { id: 'maison_landaise_espace_gemme',  x: 5162.1, z: -32.5, yaw: -0.97, r: 7.0 }, // IGN 51621,-325
      { id: 'chaudiere_cuivre_distillation', x: 5143.0, z: -76.0, yaw: 0.61,  r: 2.0 },
      { id: 'alambic_terebenthine',          x: 5136.0, z: -82.0, yaw: 0.61,  r: 1.8 },
    ],
  },
  {
    id: 'conservatoire',
    cx: 5070, cz: 1295, maxDist: 3200,
    items: [
      // Airial du Conservatoire des Landes de Gascogne (clairière ouverte dans l'emprise terrain du lac)
      { id: 'maison_conservatoire_lesgor',     x: 5064.0, z: 1290.0, yaw: 0.35,  r: 5.8 },
      { id: 'grange_conservatoire',            x: 5078.0, z: 1298.0, yaw: -1.22, r: 5.2 },
      { id: 'four_a_pain_conservatoire',       x: 5069.0, z: 1303.0, yaw: 0.85,  r: 2.5 },
      { id: 'cabane_ostreicole_conservatoire', x: 5056.0, z: 1301.0, yaw: 0.35,  r: 2.8 },
      { id: 'ratelier_outils_gemmeur',         x: 5071.5, z: 1293.0, yaw: 0.35,  r: 1.2 },
      { id: 'barriques_resine',                x: 5073.5, z: 1295.5, yaw: 0.90,  r: 1.2 },
    ],
  },
  {
    id: 'gourgue',
    cx: 5126, cz: -566, maxDist: 3200,
    items: [
      // Sentier de la Gourgue (en amont de Port de Beaurivage HD, hors emprise port_beaurivage_port.glb)
      { id: 'passerelle_gourgue',        x: 5126.0, z: -568.0, yaw: 0.55,  r: 2.0 },
      { id: 'panneau_sentier_gourgue',   x: 5118.0, z: -572.0, yaw: -1.05, r: 0.8 },
      { id: 'fontaine_troisieme_source', x: 5132.0, z: -556.0, yaw: 2.10,  r: 2.4 },
    ],
  },
  {
    id: 'chasse_peche',
    cx: 3680, cz: -480, maxDist: 3600,
    items: [
      // Roselières & anse calme entre Port de l'Estey et Halte du Pavillon (calage rivage sdf_5m_i16)
      { id: 'poste_peche_handipeche',  x: 4020.0, z: -718.0, yaw: 1.65,  anchor: 'water', yOff: 0.06,  r: 3.5 },
      { id: 'ponton_roseliere',        x: 3860.0, z: -458.0, yaw: -2.39, anchor: 'water', yOff: 0.06,  r: 3.5 },
      { id: 'nasse_anguilles_piquets', x: 3740.0, z: -418.0, yaw: 0.80,  anchor: 'water', yOff: -0.22, r: 1.5 },
      { id: 'filet_nasse_anguilles',   x: 3740.0, z: -404.0, yaw: 2.84,  r: 1.8 },
      { id: 'tonne_chasse_bois',       x: 3610.0, z: -394.0, yaw: -2.63, r: 3.0 },
      { id: 'tonneau_affut_ancien',    x: 3510.0, z: -428.0, yaw: 2.87,  r: 1.6 },
      { id: 'tonne_chasse_camouflee',  x: 3410.0, z: -474.0, yaw: 3.08,  r: 3.4 },
      { id: 'appelants_canards',       x: 3410.0, z: -494.0, yaw: 3.09,  anchor: 'water', yOff: 0.02,  r: 0 },
    ],
  },
  {
    id: 'plages_loisirs',
    cx: 4480, cz: -850, maxDist: 3800,
    items: [
      // Parcours de santé avenue du Stade (Stade Roger Labat)
      { id: 'agres_parcours_sante', x: 4212.0, z: -326.0,  yaw: 2.37,  r: 2.5 },
      { id: 'agres_parcours_sante', x: 4236.0, z: -352.0,  yaw: 2.37,  r: 2.5 },
      // Plage de Caton & Plage du Pavillon (sable sec & bord d'eau calme)
      { id: 'rack_paddles_kayaks',  x: 4836.0, z: -1480.0, yaw: -0.82, r: 2.0 },
      { id: 'pedalo',               x: 4816.0, z: -1480.0, yaw: -0.95, anchor: 'water', yOff: 0.02, r: 0 },
      { id: 'rack_paddles_kayaks',  x: 4295.0, z: -694.0,  yaw: -2.81, r: 2.0 },
      { id: 'pirogue_hawaienne',    x: 4295.0, z: -708.0,  yaw: -2.59, anchor: 'water', yOff: 0.02, r: 0 },
    ],
  },
];

export function createSanguinetPatrimoineDecors(scene, {
  sampleGroundYAt,
  getWaterY = () => 0,
  cullByDistance = null,
}) {
  const root = new THREE.Group();
  root.name = 'SanguinetPatrimoineDecorsHD';
  scene.add(root);

  let disposed = false;
  const placed = [];
  const colliders = [];

  const placeY = item => {
    const gy = sampleGroundYAt(item.x, item.z);
    if (item.anchor === 'water') {
      return Math.max(getWaterY(), gy) + (item.yOff || 0);
    }
    return gy + (item.yOff || 0.01);
  };

  const updateLayout = () => {
    for (const p of placed) {
      p.obj.position.y = placeY(p.item);
    }
  };

  for (const cl of PATRIMOINE_CLUSTERS) {
    for (const it of cl.items) {
      if (it.r > 0) colliders.push({ x: it.x, z: it.z, r: it.r, kind: 'building' });
    }
  }

  const ready = (async () => {
    // Précharge les modèles uniques une seule fois (sanguinetDecors.js met en cache chaque GLB)
    const uniqueIds = [...new Set(PATRIMOINE_CLUSTERS.flatMap(cl => cl.items.map(it => it.id)))].filter(id => !isOutOfScopeDecor(id));
    const cache = new Map();
    await Promise.all(uniqueIds.map(async id => {
      try {
        const grp = await loadSanguinetDecor(id);
        if (grp && !disposed) cache.set(id, grp);
      } catch (e) {
        console.warn(`[PatrimoineDecors] ${id} :`, e);
      }
    }));

    if (disposed) return;

    for (const cl of PATRIMOINE_CLUSTERS) {
      const grp = new THREE.Group();
      grp.name = `Patrimoine_${cl.id}`;
      root.add(grp);
      for (const item of cl.items) {
        const src = cache.get(item.id);
        if (!src) continue;
        const inst = src.clone(true);
        inst.position.set(item.x, placeY(item), item.z);
        inst.rotation.y = item.yaw || 0;
        grp.add(inst);
        placed.push({ obj: inst, item });
      }
      if (cullByDistance) cullByDistance(grp, cl.cx, cl.cz, cl.maxDist);
    }
  })();

  return {
    root,
    ready,
    colliders,
    updateLayout,
    dispose() {
      disposed = true;
      scene.remove(root);
    },
  };
}
