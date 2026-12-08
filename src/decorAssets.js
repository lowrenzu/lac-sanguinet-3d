// Chargement des modèles 3D de décor (public/models/*.glb) : partie facultative « Décors 3D ».
// Ne télécharge et n'analyse que les modèles effectivement utilisés par src/lakeDecor.js
// (arbres migrés vers ez-tree-core ; variantes LOD1 de pirogues & anciens arbres exclus du préchargement).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fetchT, waitUnpaused } from './dataLoader.js';
import { createSharedGltfLoader } from './landmarks.js';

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
  'pieu_amarrage',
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

const DECOR_PACK_URL = '/props_v2/sanguinet_decor_pack.glb';

function extractMergedDecorGeometry(rootNode) {
  rootNode.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootNode.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const parts = [];
  let hasColor = false;

  rootNode.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    if (o.geometry.attributes.color) hasColor = true;
    parts.push(o);
  });
  if (!parts.length) return null;

  const geos = parts.map(o => {
    const g = o.geometry.index ? o.geometry.clone() : o.geometry.clone();
    relMat.multiplyMatrices(invRoot, o.matrixWorld);
    g.applyMatrix4(relMat);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (hasColor && !g.getAttribute('color')) {
      const n = g.getAttribute('position').count;
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
    }
    return g;
  });

  // Harmoniser l'indexation si plusieurs sous-meshes mixent indexé et non-indexé
  let merged;
  if (geos.length === 1) {
    merged = geos[0];
  } else {
    const allIdx = geos.every(g => Boolean(g.index));
    const normGeos = allIdx ? geos : geos.map(g => (g.index ? g.toNonIndexed() : g));
    merged = mergeGeometries(normGeos, false);
    if (!merged) {
      merged = normGeos[0];
      for (let i = 1; i < normGeos.length; i++) normGeos[i].dispose();
    } else {
      for (const g of normGeos) g.dispose();
    }
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  merged.userData.shared = true;
  return merged;
}

let cachedModelsPromise = null;

// Renvoie { nom: BufferGeometry } (mis en cache dans l'onglet). Un fichier illisible est ignoré.
export const loadDecorModels = (fetcher = url => fetchT(url, 'decor')) => {
  if (cachedModelsPromise) return cachedModelsPromise;
  cachedModelsPromise = (async () => {
    const loader = createSharedGltfLoader();
    const models = {};
    const wanted = new Set(USED_DECOR_MODELS);

    // 1. Chargement groupé depuis le pack unique (/props_v2/sanguinet_decor_pack.glb) -> 1 requête HTTP
    try {
      const packRes = await fetcher(DECOR_PACK_URL);
      if (packRes && packRes.ok !== false) {
        const buf = await packRes.arrayBuffer();
        const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
        gltf.scene.updateMatrixWorld(true);
        const children = (gltf.scene.children || []).filter(c => wanted.has(c.name));
        const BATCH = 12;
        for (let i = 0; i < children.length; i += BATCH) {
          await waitUnpaused();
          for (const child of children.slice(i, i + BATCH)) {
            const geo = extractMergedDecorGeometry(child);
            if (geo) models[child.name] = geo;
          }
          if (i + BATCH < children.length) {
            await new Promise(r => setTimeout(r, 8));
          }
        }
      }
    } catch (e) {
      console.warn('[décor] pack groupé indisponible, repli unitaire :', e);
    }

    // 2. Repli unitaire pour tout modèle absent du pack
    const missingNames = USED_DECOR_MODELS.filter(n => !models[n]);
    if (!missingNames.length) return models;

    const rawBuffers = await Promise.all(missingNames.map(async n => {
      try {
        const buf = await fetcher(`/models/${n}.glb`).then(r => r.arrayBuffer());
        return [n, buf];
      } catch (e) {
        console.warn(`[décor] ${n} : illisible`, e);
        return null;
      }
    }));
    const BATCH = 2;
    for (let i = 0; i < rawBuffers.length; i += BATCH) {
      await waitUnpaused();
      const slice = rawBuffers.slice(i, i + BATCH);
      await Promise.all(slice.map(async entry => {
        if (!entry) return;
        const [n, buf] = entry;
        try {
          const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
          const geo = extractMergedDecorGeometry(gltf.scene);
          if (geo) models[n] = geo;
        } catch (e) {
          console.warn(`[décor] ${n} : illisible`, e);
        }
      }));
      if (i + BATCH < rawBuffers.length) {
        await new Promise(r => setTimeout(r, 12));
      }
    }
    return models;
  })();
  return cachedModelsPromise;
};
