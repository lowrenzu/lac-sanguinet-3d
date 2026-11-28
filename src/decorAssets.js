// Chargement des modèles 3D de décor (public/models/*.glb) : partie facultative « Décors 3D ».
// Ne télécharge et n'analyse que les 103 modèles effectivement utilisés par src/lakeDecor.js (sur 121 dans le dossier),
// évitant le transfert de 18 variantes LOD1 de pirogues / doublons inutiles.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { getSharedDracoLoader } from './landmarks.js';

export const USED_DECOR_MODELS = [
  'ajonc_bruyere',
  'bain_de_soleil',
  'ballon_plage',
  'banc',
  'bitte_quai_bois',
  'borne_bois',
  'borne_incendie',
  'borne_services_ponton',
  'bouee_ba120',
  'bouee_baignade',
  'bouee_kite',
  'bouee_laterale_cone_jaune',
  'bouee_laterale_cone_vert',
  'bouee_laterale_cylindre_jaune',
  'bouee_laterale_cylindre_rouge',
  'bouee_sauvetage_support',
  'cabine_changement',
  'cale_mise_a_l_eau',
  'chandelle_calage',
  'characee_touffe_lod0',
  'characee_touffe_lod1',
  'chene_lod0',
  'chene_lod1',
  'cordon_bouees_module',
  'corps_mort_bouee',
  'digue_enrochement_a_lod0',
  'digue_enrochement_a_lod1',
  'digue_enrochement_b_lod0',
  'digue_enrochement_b_lod1',
  'douche_plage',
  'drapeau_baignade_vert',
  'echelle_ponton',
  'faux_cresson_de_thore',
  'feu_de_port_rouge',
  'feu_de_port_vert',
  'filet_volley_lod0',
  'fougere_aigle',
  'ganivelle_module',
  'isoete_de_bory',
  'jonc_bulbeux',
  'lagarosiphon_touffe_lod0',
  'lagarosiphon_touffe_lod1',
  'lampadaire_promenade',
  'lisse_bois_double_module',
  'lisse_bois_module',
  'littorelle_uniflore',
  'lobelie_dortmann_fleurie',
  'mobil_home',
  'palissade_bois_module',
  'panneau_information',
  'parasol_ouvert_bleu',
  'parasol_ouvert_ocre',
  'parasol_ouvert_rouge',
  'passerelle_acces',
  'passerelle_dune_module',
  'pelouse_isoetides_patch_a',
  'pelouse_isoetides_patch_b',
  'pelouse_isoetides_patch_c',
  'peuplier_ete_lod0',
  'peuplier_ete_lod1',
  'pieu_amarrage',
  'pin_maritime_a_lod0',
  'pin_maritime_a_lod1',
  'pin_maritime_b_lod0',
  'pin_maritime_b_lod1',
  'pin_maritime_c_lod0',
  'pin_maritime_c_lod1',
  'piquet_bois_a',
  'piquet_bois_b',
  'pirogue_galloromaine_pin_arrondie_lod0',
  'pirogue_n10_courte_pin_lod0',
  'pirogue_n1_medievale_chene_lod0',
  'pirogue_n20_bronze_chene_lod0',
  'pirogue_n22_bronze_chene_lod0',
  'pirogue_n23_pin_chevilles_lod0',
  'pirogue_n24_longue_pin_lod0',
  'pirogue_n5_fer_pin_lod0',
  'pirogue_n7_pin_lod0',
  'pirogue_n9_bronze_chene_lod0',
  'ponton_epine_module_lod0',
  'ponton_epine_module_lod1',
  'ponton_epine_tete',
  'ponton_fixe_module_lod0',
  'ponton_fixe_module_lod1',
  'ponton_flottant_doigt',
  'ponton_flottant_module_lod0',
  'ponton_flottant_module_lod1',
  'ponton_peche',
  'poste_secours',
  'poubelle',
  'quai_beton_module',
  'rack_velos',
  'remorque_bateau',
  'roseaux',
  'sagittaire_graminee_exotique',
  'serviette_plage_a',
  'serviette_plage_b',
  'serviette_plage_c',
  'souche',
  'table_pique_nique',
  'transat',
  'tronc_couche',
];

let cachedModelsPromise = null;

// Renvoie { nom: BufferGeometry } (mis en cache dans l'onglet). Un fichier illisible est ignoré.
export const loadDecorModels = (fetcher = url => fetchT(url, 'decor')) => {
  if (cachedModelsPromise) return cachedModelsPromise;
  cachedModelsPromise = (async () => {
    const loader = new GLTFLoader().setDRACOLoader(getSharedDracoLoader());
    const models = {};
    // Démarrer tous les téléchargements réseau en parallèle, mais répartir le décodage GLB
    // par lots de 6 avec cession de main au navigateur (et pause pendant l'intro) pour zéro blocage de trame.
    const rawBuffers = await Promise.all(USED_DECOR_MODELS.map(async n => {
      try {
        const buf = await fetcher(`/models/${n}.glb`).then(r => r.arrayBuffer());
        return [n, buf];
      } catch (e) {
        console.warn(`[décor] ${n} : illisible`, e);
        return null;
      }
    }));
    const BATCH = 6;
    for (let i = 0; i < rawBuffers.length; i += BATCH) {
      await waitUnpaused();
      const slice = rawBuffers.slice(i, i + BATCH);
      await Promise.all(slice.map(async entry => {
        if (!entry) return;
        const [n, buf] = entry;
        try {
          const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
          let mesh = null;
          gltf.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
          if (!mesh) return;
          mesh.geometry.computeBoundingBox();
          mesh.geometry.computeBoundingSphere();
          mesh.geometry.userData.shared = true;
          models[n] = mesh.geometry;
        } catch (e) {
          console.warn(`[décor] ${n} : illisible`, e);
        }
      }));
      if (i + BATCH < rawBuffers.length) {
        await new Promise(r => setTimeout(r, 0));
      }
    }
    return models;
  })();
  return cachedModelsPromise;
};
