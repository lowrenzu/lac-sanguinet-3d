// Catalogue structuré de tous les assets Blender HQ disponibles dans public_v2/,
// classés par calque cible (voirie, herbe, plantes, arbres, details, mobilier, batiments, vie).
// Gère le chargement partagé (Draco / Meshopt / KTX2), l'extraction LOD0 des packs multi-modèles,
// la normalisation au sol (min.y = 0) et le clonage léger pour la pose et le pinceau.
import * as THREE from 'three';
import { createSharedGltfLoader } from '../landmarks.js';
import { loadSanguinetDecor } from '../sanguinetDecors.js';
import { loadPack, FOLIAGE_PACK_URL, URBAN_PACK_URL } from '../retroWorldPropsV2.js';
import { HOUSE_FLEET_URL, getSharedHouseMaterials } from '../houseFleetAssets.js';
import { downgradePhysicalMaterials } from '../pbrTextures.js';

export const HQ_ASSET_CATALOG = [
  // ── 03 · VOIRIE ──────────────────────────────────────────────────────────────
  { id: 'voirie_bordure', layer: 'voirie', label: 'Bordure béton 2 m', family: 'Voirie HQ', source: 'glb', url: '/models/voirie_sanguinet/bordure_beton_module_2m.glb', defaultScale: 1, brush: false },
  { id: 'voirie_ilot', layer: 'voirie', label: 'Îlot trottoir 2 m', family: 'Voirie HQ', source: 'glb', url: '/models/voirie_sanguinet/ilot_trottoir_module_2m.glb', defaultScale: 1, brush: false },
  { id: 'voirie_passage', layer: 'voirie', label: 'Passage piéton', family: 'Voirie HQ', source: 'glb', url: '/models/voirie_sanguinet/passage_pieton_module.glb', defaultScale: 1, brush: false },
  { id: 'voirie_barriere_piet', layer: 'voirie', label: 'Barrière piétonne 2 m', family: 'Voirie HQ', source: 'glb', url: '/models/voirie_sanguinet/barriere_pietonne_module_2m.glb', defaultScale: 1, brush: false },
  { id: 'voirie_barriere_basse', layer: 'voirie', label: 'Barrière urbaine basse', family: 'Voirie HQ', source: 'glb', url: '/models/voirie_sanguinet/barriere_urbaine_basse.glb', defaultScale: 1, brush: false },
  { id: 'voirie_guardrail', layer: 'voirie', label: 'Glissière routière', family: 'Voirie HQ', source: 'pack', packUrl: URBAN_PACK_URL, nodeName: 'Guardrail', defaultScale: 1, brush: false },
  { id: 'voirie_road_01', layer: 'voirie', label: 'Route droite asphaltée (HQ)', family: 'Routes & Trottoirs HQ', source: 'pack', packUrl: '/props_v2/voirie_routes_hq.glb', nodeName: 'Road_01', defaultScale: 1, brush: false },
  { id: 'voirie_pavement_00', layer: 'voirie', label: 'Dalle trottoir modulaire (HQ)', family: 'Routes & Trottoirs HQ', source: 'pack', packUrl: '/props_v2/voirie_routes_hq.glb', nodeName: 'Pavement_00', defaultScale: 1, brush: false },

  // ── 04 · HERBE ───────────────────────────────────────────────────────────────
  { id: 'herbe_lush_dense', layer: 'herbe', label: 'Herbe dense (pack HQ)', family: 'Prairie HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Grass_Lush_Dense', foliage: true, defaultScale: 1.25, brush: true },
  { id: 'herbe_lush_small', layer: 'herbe', label: 'Herbe tendre (pack HQ)', family: 'Prairie HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Grass_Lush_Small', foliage: true, defaultScale: 1.2, brush: true },
  { id: 'herbe_grass_a', layer: 'herbe', label: 'Graminées A', family: 'Prairie HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Grass_A', foliage: true, defaultScale: 1.35, brush: true },
  { id: 'herbe_grass_c', layer: 'herbe', label: 'Graminées C', family: 'Prairie HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Grass_C', foliage: true, defaultScale: 1.35, brush: true },
  { id: 'herbe_clover', layer: 'herbe', label: 'Trèfle blanc landais', family: 'Prairie HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'WhiteClover_A', foliage: true, defaultScale: 1.4, brush: true },
  { id: 'herbe_dune', layer: 'herbe', label: 'Oyats & herbe dunaire', family: 'Dune HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'DuneGrass_A', foliage: true, defaultScale: 1.15, brush: true },
  { id: 'herbe_seche', layer: 'herbe', label: 'Molinie / laîche dorée', family: 'Lande HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'DeadGrass_A', foliage: true, defaultScale: 1.2, brush: true },
  { id: 'herbe_ph_large_a', layer: 'herbe', label: 'Grande touffe prairie A (4K HQ)', family: 'Prairie 4K HQ', source: 'pack', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', nodeName: 'PH_Grass_Large_A', foliage: true, defaultScale: 1.15, brush: true },
  { id: 'herbe_ph_tall_a', layer: 'herbe', label: 'Hautes herbes de berge A (4K HQ)', family: 'Prairie 4K HQ', source: 'pack', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', nodeName: 'PH_Grass_Tall_A', foliage: true, defaultScale: 1.1, brush: true },
  { id: 'herbe_ph_dry_large_a', layer: 'herbe', label: 'Grande touffe sèche (Été 4K HQ)', family: 'Prairie 4K HQ', source: 'pack', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', nodeName: 'PH_DryGrass_Large_A', foliage: true, defaultScale: 1.15, brush: true },
  { id: 'herbe_ph_dry_tall_a', layer: 'herbe', label: 'Hautes herbes sèches (Dune 4K HQ)', family: 'Dune HQ', source: 'pack', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', nodeName: 'PH_DryGrass_Tall_A', foliage: true, defaultScale: 1.1, brush: true },
  { id: 'herbe_senacio', layer: 'herbe', label: 'Séneçon fleuri de prairie (HQ)', family: 'Prairie HQ', source: 'pack', packUrl: '/props_v2/herbes_landes_hq.glb', nodeName: 'Senacio_A', foliage: true, defaultScale: 1.15, brush: true },
  { id: 'herbe_meadow_carpet', layer: 'herbe', label: 'Tapis de prairie verte (HQ)', family: 'Prairie HQ', source: 'pack', packUrl: '/props_v2/herbes_landes_hq.glb', nodeName: 'Meadow_Green_Carpet', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'herbe_sedge_cluster', layer: 'herbe', label: 'Massif de laîches dorées (HQ)', family: 'Lande HQ', source: 'pack', packUrl: '/props_v2/herbes_landes_hq.glb', nodeName: 'Sedge_Dry_Cluster', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'herbe_dune_tall', layer: 'herbe', label: 'Grand oyat dunaire en épis (HQ)', family: 'Dune HQ', source: 'pack', packUrl: '/props_v2/herbes_landes_hq.glb', nodeName: 'DuneGrass_Tall', foliage: true, defaultScale: 1.0, brush: true },

  // ── 05 · PLANTES & ROSELIÈRES ────────────────────────────────────────────────
  { id: 'plante_bush_a', layer: 'plantes', label: 'Buisson bas', family: 'Sous-bois HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Bush_A', foliage: true, defaultScale: 1.1, brush: true },
  { id: 'plante_bush_c', layer: 'plantes', label: 'Buisson dense', family: 'Sous-bois HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Bush_C', foliage: true, defaultScale: 1.05, brush: true },
  { id: 'plante_fern_a', layer: 'plantes', label: 'Fougère (pack HQ)', family: 'Sous-bois HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Fern_A', foliage: true, defaultScale: 1.25, brush: true },
  { id: 'plante_cattail', layer: 'plantes', label: 'Quenouilles de berge', family: 'Roselière HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Cattail_A', foliage: true, defaultScale: 1.15, brush: true },
  { id: 'plante_ajonc', layer: 'plantes', label: 'Ajonc & bruyère', family: 'Flore Landes', source: 'glb', url: '/models/ajonc_bruyere.glb', foliage: true, defaultScale: 1.1, brush: true },
  { id: 'plante_fougere', layer: 'plantes', label: 'Fougère aigle', family: 'Flore Landes', source: 'glb', url: '/models/fougere_aigle.glb', foliage: true, defaultScale: 1.15, brush: true },
  { id: 'plante_roseaux', layer: 'plantes', label: 'Touffe de roseaux', family: 'Roselière HQ', source: 'glb', url: '/models/roseaux.glb', foliage: true, defaultScale: 1.1, brush: true },
  { id: 'plante_lobelie', layer: 'plantes', label: 'Lobélie de Dortmann', family: 'Flore lacustre', source: 'glb', url: '/models/lobelie_dortmann_fleurie.glb', foliage: true, defaultScale: 1.3, brush: true },

  // ── 06 · ARBRES & FORÊT HQ ───────────────────────────────────────────────────
  { id: 'arbre_pin_b', layer: 'arbres', label: 'Pin sylvestre haut (HQ)', family: 'Conifères HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Scoth_Pine_B', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_pin_e', layer: 'arbres', label: 'Jeune pin sylvestre (HQ)', family: 'Conifères HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Scoth_Pine_E', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_pin_noir_geant', layer: 'arbres', label: 'Pin noir géant (HQ)', family: 'Forêt HQ · Été', source: 'pack', packUrl: '/props_v2/arbres_foret_ete_hq.glb', nodeName: 'Gravel_Tall_Black_Pine_Summer', foliage: true, naturalFoliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_douglas_a', layer: 'arbres', label: 'Sapin de Douglas A (HQ)', family: 'Conifères HQ', source: 'pack', packUrl: '/props_v2/arbres_coniferes_hq.glb', nodeName: 'Douglas_Fir_A', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_epicea_a', layer: 'arbres', label: 'Épicéa commun A (HQ)', family: 'Conifères HQ', source: 'pack', packUrl: '/props_v2/arbres_coniferes_hq.glb', nodeName: 'Picea_Abies_A', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_chene_b', layer: 'arbres', label: 'Chêne pédonculé (HQ)', family: 'Feuillus HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'Oak_B', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_chene_ete', layer: 'arbres', label: 'Chêne majestueux (Été)', family: 'Forêt HQ · Été', source: 'pack', packUrl: '/props_v2/arbres_foret_ete_hq.glb', nodeName: 'Gravel_Oak_Summer', foliage: true, naturalFoliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_chene_automne', layer: 'arbres', label: 'Chêne doré (Automne)', family: 'Forêt HQ · Saisons', source: 'pack', packUrl: '/props_v2/arbres_foret_automne_hq.glb', nodeName: 'Gravel_Oak_Autumn', foliage: true, naturalFoliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_saule_ete', layer: 'arbres', label: 'Saule pleureur de berge (HQ)', family: 'Forêt HQ · Été', source: 'pack', packUrl: '/props_v2/arbres_foret_ete_hq.glb', nodeName: 'Gravel_Willow_Summer', foliage: true, naturalFoliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_bouleau_a', layer: 'arbres', label: 'Bouleau argenté A (HQ)', family: 'Feuillus HQ', source: 'pack', packUrl: '/props_v2/arbres_feuillus_hq.glb', nodeName: 'Birch_A', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_platane_ete', layer: 'arbres', label: 'Platane de place (HQ)', family: 'Forêt HQ · Été', source: 'pack', packUrl: '/props_v2/arbres_foret_ete_hq.glb', nodeName: 'Gravel_Plane_Summer', foliage: true, naturalFoliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_cypres_ete', layer: 'arbres', label: 'Cyprès vert (HQ)', family: 'Forêt HQ · Été', source: 'pack', packUrl: '/props_v2/arbres_foret_ete_hq.glb', nodeName: 'Gravel_Cypress_Summer', foliage: true, naturalFoliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_eucalyptus_a', layer: 'arbres', label: 'Eucalyptus A (HQ)', family: 'Feuillus HQ', source: 'pack', packUrl: '/props_v2/arbres_feuillus_hq.glb', nodeName: 'Eucalyptus_A', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_pin_gemme', layer: 'arbres', label: 'Pin gemmé patrimonial', family: 'Patrimoine', source: 'sanguinetDecor', decorId: 'pin_gemme', defaultScale: 1.0, brush: false },
  { id: 'arbre_bois_mort', layer: 'arbres', label: 'Chicot / arbre mort', family: 'Berge HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'DeadSnag_A', defaultScale: 1.0, brush: true },
  { id: 'arbre_landes_pin_02', layer: 'arbres', label: 'Grand pin forestier 02 (HQ)', family: 'Forêt des Landes HQ', source: 'pack', packUrl: '/props_v2/arbres_foret_landes_hq.glb', nodeName: 'Landes_Pin_02', foliage: true, defaultScale: 1.0, brush: true },
  { id: 'arbre_landes_feuillu_02', layer: 'arbres', label: 'Grand feuillu forestier 02 (HQ)', family: 'Forêt des Landes HQ', source: 'pack', packUrl: '/props_v2/arbres_foret_landes_hq.glb', nodeName: 'Landes_Feuillu_02', foliage: true, defaultScale: 1.0, brush: true },

  // ── 07 · DÉTAILS NATURELS, PLAGES & NAUTISME ─────────────────────────────────
  { id: 'detail_rock_beach', layer: 'details', label: 'Rocher de plage 4K', family: 'Rochers Cycles', source: 'glb', url: '/models/rocks/rock_beach_010.glb', defaultScale: 1.0, brush: true },
  { id: 'detail_rock_049', layer: 'details', label: 'Bloc rocheux A 4K', family: 'Rochers Cycles', source: 'glb', url: '/models/rocks/rock_boulder_049.glb', defaultScale: 1.0, brush: true },
  { id: 'detail_rock_054', layer: 'details', label: 'Bloc rocheux B 4K', family: 'Rochers Cycles', source: 'glb', url: '/models/rocks/rock_boulder_054.glb', defaultScale: 1.0, brush: true },
  { id: 'det_enrochement_berge_hq', layer: 'details', label: 'Bloc d’enrochement alios/berge (HQ)', family: 'Rochers & Berges HQ', source: 'glb', url: '/props_v2/enrochement_berge_lac_hq.glb', defaultScale: 1.0, brush: true },
  { id: 'detail_shore_rock', layer: 'details', label: 'Galet de berge A', family: 'Rochers HQ', source: 'pack', packUrl: FOLIAGE_PACK_URL, nodeName: 'ShoreRock_A', defaultScale: 1.15, brush: true },
  { id: 'detail_shore_rock_g', layer: 'details', label: 'Rocher de berge G (HQ)', family: 'Rochers HQ', source: 'pack', packUrl: '/props_v2/rochers_berges_hq.glb', nodeName: 'ShoreRock_G', defaultScale: 1.0, brush: true },
  { id: 'detail_rock_massif_b1', layer: 'details', label: 'Bloc rocheux massif B1 (HQ)', family: 'Rochers HQ', source: 'pack', packUrl: '/props_v2/rochers_berges_hq.glb', nodeName: 'RockB_01', defaultScale: 1.0, brush: true },
  { id: 'detail_moss_rock_04', layer: 'details', label: 'Rocher moussu 04 (Sous-bois HQ)', family: 'Rochers Moussus HQ', source: 'pack', packUrl: '/props_v2/rochers_moussus_hq.glb', nodeName: 'MossRock_04', defaultScale: 1.0, brush: true },
  { id: 'detail_moss_rock_03', layer: 'details', label: 'Rocher moussu 03 (Sous-bois HQ)', family: 'Rochers Moussus HQ', source: 'pack', packUrl: '/props_v2/rochers_moussus_hq.glb', nodeName: 'MossRock_03', defaultScale: 1.0, brush: true },
  { id: 'detail_cliff_rock_04', layer: 'details', label: 'Rocher minéral 04 (HQ)', family: 'Rochers HQ', source: 'pack', packUrl: '/props_v2/rochers_moussus_hq.glb', nodeName: 'CliffRock_04', defaultScale: 1.0, brush: true },
  { id: 'detail_souche', layer: 'details', label: 'Souche de pin', family: 'Forêt', source: 'glb', url: '/models/souche.glb', defaultScale: 1.0, brush: true },
  { id: 'detail_tronc', layer: 'details', label: 'Tronc couché / bois flotté', family: 'Forêt', source: 'glb', url: '/models/tronc_couche.glb', defaultScale: 1.0, brush: true },
  { id: 'detail_ganivelle', layer: 'details', label: 'Ganivelle de dune', family: 'Plage', source: 'glb', url: '/models/ganivelle_module.glb', defaultScale: 1.0, brush: false },
  { id: 'detail_ponton_flottant', layer: 'details', label: 'Module ponton flottant', family: 'Nautisme', source: 'glb', url: '/models/ponton_flottant_module_lod0.glb', defaultScale: 1.0, brush: false },
  { id: 'detail_ponton_peche', layer: 'details', label: 'Ponton de pêche', family: 'Nautisme', source: 'glb', url: '/models/ponton_peche.glb', defaultScale: 1.0, brush: false },
  { id: 'detail_parasol_bleu', layer: 'details', label: 'Parasol plage bleu', family: 'Plage', source: 'glb', url: '/models/parasol_ouvert_bleu.glb', defaultScale: 1.0, brush: false },
  { id: 'detail_transat', layer: 'details', label: 'Transat de plage', family: 'Plage', source: 'glb', url: '/models/transat.glb', defaultScale: 1.0, brush: false },
  { id: 'detail_tente', layer: 'details', label: 'Tente de bivouac', family: 'Plage', source: 'pack', packUrl: URBAN_PACK_URL, nodeName: 'Tent', defaultScale: 1.0, brush: false },
  { id: 'detail_bonfire', layer: 'details', label: 'Feu de camp (HQ)', family: 'Camping HQ', source: 'pack', packUrl: '/props_v2/details_camping_nature_hq.glb', nodeName: 'Camp_Bonfire', defaultScale: 1.0, brush: false },
  { id: 'detail_log_moss', layer: 'details', label: 'Tronc couché moussu (HQ)', family: 'Forêt', source: 'pack', packUrl: '/props_v2/details_camping_nature_hq.glb', nodeName: 'Forest_Log_Moss_A', defaultScale: 1.0, brush: true },
  { id: 'nat_bois_flotte_plage_hq', layer: 'details', label: 'Tronc de bois flotté patiné (HQ)', family: 'Berges & Plages', source: 'glb', url: '/props_v2/bois_flotte_plage_hq.glb', defaultScale: 1.0, brush: true },
  { id: 'detail_pirogue', layer: 'details', label: 'Pirogue gallo-romaine', family: 'Archéologie', source: 'glb', url: '/models/pirogue_galloromaine_pin_arrondie_lod0.glb', defaultScale: 1.0, brush: false },
  { id: 'detail_tonne', layer: 'details', label: 'Tonne de chasse bois', family: 'Patrimoine', source: 'sanguinetDecor', decorId: 'tonne_chasse_bois', defaultScale: 1.0, brush: false },

  // ── 08 · MOBILIER URBAIN & SIGNALISATION HQ ──────────────────────────────────
  { id: 'mob_lamp_conique', layer: 'mobilier', label: 'Lampadaire conique blanc', family: 'Kit Voirie v2', source: 'glb', url: '/models/voirie_sanguinet/lampadaire_conique_blanc.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_lamp_double', layer: 'mobilier', label: 'Lampadaire double rue', family: 'Kit Voirie v2', source: 'glb', url: '/models/voirie_sanguinet/lampadaire_double_rue.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_banc_place', layer: 'mobilier', label: 'Banc métal de place', family: 'Kit Voirie v2', source: 'glb', url: '/models/voirie_sanguinet/banc_metal_place.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_jardiniere_cr', layer: 'mobilier', label: 'Jardinière conique crème', family: 'Kit Voirie v2', source: 'glb', url: '/models/voirie_sanguinet/jardiniere_conique_creme.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_jardiniere_gr', layer: 'mobilier', label: 'Jardinière conique grise', family: 'Kit Voirie v2', source: 'glb', url: '/models/voirie_sanguinet/jardiniere_conique_grise.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_poubelle', layer: 'mobilier', label: 'Poubelle urbaine', family: 'Kit Voirie v2', source: 'glb', url: '/models/voirie_sanguinet/poubelle_urbaine.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_tri_vert', layer: 'mobilier', label: 'Conteneur tri sélectif', family: 'Kit Voirie v2', source: 'glb', url: '/models/voirie_sanguinet/conteneur_tri_vert.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_panneau_d652', layer: 'mobilier', label: 'Panneau direction D652', family: 'Signalisation', source: 'glb', url: '/models/voirie_sanguinet/panneau_direction_d652.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_panneau_cedez', layer: 'mobilier', label: 'Panneau Cédez-le-passage', family: 'Signalisation', source: 'glb', url: '/models/voirie_sanguinet/panneau_cedez_passage.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_abribus', layer: 'mobilier', label: 'Abribus Mairie', family: 'Bourg HQ', source: 'glb', url: '/models/abribus_mairie_sanguinet.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_food_trailer', layer: 'mobilier', label: 'Food-truck / remorque', family: '3DStreet HQ', source: 'glb', url: '/props_v2/3dstreet/food_trailer.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_bench_3ds', layer: 'mobilier', label: 'Banc bois 3DStreet', family: '3DStreet HQ', source: 'glb', url: '/props_v2/3dstreet/bench.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_fontaine', layer: 'mobilier', label: 'Fontaine Saint-Basile', family: 'Patrimoine', source: 'sanguinetDecor', decorId: 'fontaine_saint_basile', defaultScale: 1.0, brush: false },
  { id: 'mob_etal_marche', layer: 'mobilier', label: 'Étal marché producteur', family: 'Bourg HQ', source: 'sanguinetDecor', decorId: 'etal_marche_producteur', defaultScale: 1.0, brush: false },
  { id: 'mob_pique_nique', layer: 'mobilier', label: 'Table de pique-nique bois (HQ)', family: 'Parcs', source: 'glb', url: '/props_v2/table_pique_nique_hq.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_banc_bois_parc_hq', layer: 'mobilier', label: 'Banc de parc bois patiné (HQ)', family: 'Parcs', source: 'glb', url: '/props_v2/banc_bois_parc_hq.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_lampadaire_parc_hq', layer: 'mobilier', label: 'Lampadaire de promenade (HQ)', family: 'Éclairage HQ', source: 'glb', url: '/props_v2/lampadaire_parc_hq.glb', defaultScale: 1.0, brush: false },
  { id: 'mob_retro_lamp_01', layer: 'mobilier', label: 'Plafonnier auvent 01 (HQ)', family: 'Éclairage HQ', source: 'pack', packUrl: '/props_v2/mobilier_signalisation_hq.glb', nodeName: 'Retro_Lamp_01', defaultScale: 1.0, brush: false },
  { id: 'mob_road_sign_01', layer: 'mobilier', label: 'Panneau routier 01 (HQ)', family: 'Signalisation', source: 'pack', packUrl: '/props_v2/mobilier_signalisation_hq.glb', nodeName: 'Road_Sign_01', defaultScale: 1.0, brush: false },

  // ── 09 · MAISONS & BÂTIMENTS HQ ──────────────────────────────────────────────
  { id: 'bat_house_0', layer: 'batiments', label: 'Villa Landaise Traditionnelle', family: 'Maisons HQ', source: 'house', houseIdx: 0, defaultScale: 1.0, brush: false },
  { id: 'bat_house_1', layer: 'batiments', label: 'Villa Côte d’Argent Contemporaine', family: 'Maisons HQ', source: 'house', houseIdx: 1, defaultScale: 1.0, brush: false },
  { id: 'bat_house_2', layer: 'batiments', label: 'Maison Forestière Pin des Landes', family: 'Maisons HQ', source: 'house', houseIdx: 2, defaultScale: 1.0, brush: false },
  { id: 'bat_house_3', layer: 'batiments', label: 'Maison de Bourg R+1', family: 'Maisons HQ', source: 'house', houseIdx: 3, defaultScale: 1.0, brush: false },
  { id: 'bat_house_4', layer: 'batiments', label: 'Villa Arcachonnaise / Basque', family: 'Maisons HQ', source: 'house', houseIdx: 4, defaultScale: 1.0, brush: false },
  { id: 'bat_house_5', layer: 'batiments', label: 'Annexe / Cabanon Landais', family: 'Maisons HQ', source: 'house', houseIdx: 5, defaultScale: 1.0, brush: false },
  { id: 'bat_mairie', layer: 'batiments', label: 'Mairie de Sanguinet HD', family: 'Monuments HQ', source: 'glb', url: '/models/mairie_sanguinet.glb', defaultScale: 1.0, brush: false },
  { id: 'bat_eglise', layer: 'batiments', label: 'Église Saint-Sauveur HD', family: 'Monuments HQ', source: 'glb', url: '/models/eglise_saint_sauveur.glb', defaultScale: 1.0, brush: false },
  { id: 'bat_musee', layer: 'batiments', label: 'Musée du Lac HD', family: 'Monuments HQ', source: 'glb', url: '/models/musee_du_lac_sanguinet.glb', defaultScale: 1.0, brush: false },
  { id: 'bat_pharmacie', layer: 'batiments', label: 'Pharmacie de Sanguinet HD', family: 'Commerces HQ', source: 'glb', url: '/models/pharmacie_sanguinet.glb', defaultScale: 1.0, brush: false },
  { id: 'bat_credit_agri', layer: 'batiments', label: 'Crédit Agricole HD', family: 'Commerces HQ', source: 'glb', url: '/models/credit_agricole_sanguinet.glb', defaultScale: 1.0, brush: false },
  { id: 'bat_sherlock', layer: 'batiments', label: 'Le Sherlock (Brasserie HD)', family: 'Commerces HQ', source: 'glb', url: '/models/le_sherlock.glb', defaultScale: 1.0, brush: false },
  { id: 'bat_poste_caton', layer: 'batiments', label: 'Poste de secours Caton', family: 'Lac HQ', source: 'glb', url: '/models/poste_secours_caton.glb', defaultScale: 1.0, brush: false },
  { id: 'bat_ponton_bois_hq', layer: 'batiments', label: 'Estacade & ponton bois patiné (HQ)', family: 'Lac HQ', source: 'glb', url: '/props_v2/ponton_bois_lac_hq.glb', defaultScale: 1.0, brush: false },
  { id: 'bat_maison_lillot', layer: 'batiments', label: 'Maison basco-landaise', family: 'Patrimoine', source: 'sanguinetDecor', decorId: 'maison_basco_landaise_lillot_a', defaultScale: 1.0, brush: false },
  { id: 'bat_villa_renardiere', layer: 'batiments', label: 'Villa La Renardière', family: 'Patrimoine', source: 'sanguinetDecor', decorId: 'villa_la_renardiere', defaultScale: 1.0, brush: false },
  { id: 'bat_cabane_ostrei', layer: 'batiments', label: 'Cabane ostréicole bois', family: 'Patrimoine', source: 'sanguinetDecor', decorId: 'cabane_ostreicole_conservatoire', defaultScale: 1.0, brush: false },
  { id: 'bat_chalet_bois', layer: 'batiments', label: 'Halle / pavillon bois forestier (HQ)', family: 'Chalets HQ', source: 'pack', packUrl: '/props_v2/batiments_station_chalets_hq.glb', nodeName: 'Chalet_Bois_Forestier', defaultScale: 1.0, brush: false },
  { id: 'bat_mirador_bois', layer: 'batiments', label: 'Tour de guet forestière (HQ)', family: 'Chalets HQ', source: 'pack', packUrl: '/props_v2/batiments_station_chalets_hq.glb', nodeName: 'Mirador_Tour_Bois', defaultScale: 1.0, brush: false },
  { id: 'bat_cabanon_bois_landais', layer: 'batiments', label: 'Cabanon / chalet pin des Landes (HQ)', family: 'Cabanons & Cottages HQ', source: 'pack', packUrl: '/props_v2/cabanons_camping_landes_hq.glb', nodeName: 'Cabanon_Bois_Landais', defaultScale: 1.0, brush: false },
  { id: 'bat_cottage_oceane', layer: 'batiments', label: 'Cabane Océane terrasse bois (HQ)', family: 'Cabanons & Cottages HQ', source: 'pack', packUrl: '/props_v2/cabanons_camping_landes_hq.glb', nodeName: 'Cottage_Oceane_Terrasse', defaultScale: 1.0, brush: false },
  { id: 'bat_paillote_chaume', layer: 'batiments', label: 'Cottage Paillote toit de chaume (HQ)', family: 'Cabanons & Cottages HQ', source: 'pack', packUrl: '/props_v2/cabanons_camping_landes_hq.glb', nodeName: 'Paillote_Chaume_Landaise', defaultScale: 1.0, brush: false },
  { id: 'bat_cottage_solaire', layer: 'batiments', label: 'Cottage Premium bois brûlé & solaire (HQ)', family: 'Cabanons & Cottages HQ', source: 'pack', packUrl: '/props_v2/cabanons_camping_landes_hq.glb', nodeName: 'Cottage_Premium_Solaire', defaultScale: 1.0, brush: false },
  { id: 'bat_cabanon_rangement', layer: 'batiments', label: 'Cabanon de jardin en pin (HQ)', family: 'Cabanons & Cottages HQ', source: 'pack', packUrl: '/props_v2/cabanons_camping_landes_hq.glb', nodeName: 'Cabanon_Rangement_Bois', defaultScale: 1.0, brush: false },

  // ── 10 · VIE, VÉHICULES & BATEAUX HQ ─────────────────────────────────────────
  { id: 'vie_cabrio', layer: 'vie', label: 'Sanguinet Cabriolet HQ', family: 'Voitures HQ', source: 'glb', url: '/models/car_sanguinet_cabrio.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_golf_r32', layer: 'vie', label: 'Golf R32 HQ', family: 'Voitures HQ', source: 'glb', url: '/models/car_golf_r32.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_mercedes', layer: 'vie', label: 'Mercedes W202 HQ', family: 'Voitures HQ', source: 'glb', url: '/models/car_mercedes_w202.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_ferrari_308', layer: 'vie', label: 'Ferrari 308 GTS HQ', family: 'Voitures HQ', source: 'glb', url: '/models/car_ferrari_308.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_golf_r_variant', layer: 'vie', label: 'VW Golf R Variant 2025 HQ', family: 'Voitures HQ', source: 'glb', url: '/models/car_vw_golf_r_variant.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_crafter_van', layer: 'vie', label: 'VW Crafter Van HQ', family: 'Voitures HQ', source: 'glb', url: '/models/car_vw_crafter_van.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_mercedes_ss', layer: 'vie', label: 'Mercedes SS Roadster HQ', family: 'Voitures HQ', source: 'glb', url: '/models/car_mercedes_ss_roadster.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_boat', layer: 'vie', label: 'Bateau Explorer HQ', family: 'Nautisme HQ', source: 'glb', url: '/models/explorer_boat.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_pedalo', layer: 'vie', label: 'Pédalo du lac', family: 'Nautisme HQ', source: 'sanguinetDecor', decorId: 'pedalo', defaultScale: 1.0, brush: false },
  { id: 'vie_velo', layer: 'vie', label: 'Vélo hollandais', family: '3DStreet HQ', source: 'glb', url: '/props_v2/3dstreet/dutch_cycle.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_cargo_bike', layer: 'vie', label: 'Vélo cargo', family: '3DStreet HQ', source: 'glb', url: '/props_v2/3dstreet/cargo_bike.glb', defaultScale: 1.0, brush: false },
  { id: 'vie_pieton', layer: 'vie', label: 'Piéton animé', family: 'Personnages HQ', source: 'glb', url: '/props_v2/3dstreet/pedestrian_walk_anim.glb', animated: true, defaultScale: 1.0, brush: false },
  { id: 'vie_cycliste', layer: 'vie', label: 'Cycliste animé', family: 'Personnages HQ', source: 'glb', url: '/props_v2/3dstreet/dutch_cyclist_anim.glb', animated: true, defaultScale: 1.0, brush: false },
];

export const HQ_ASSET_BY_ID = Object.fromEntries(HQ_ASSET_CATALOG.map(a => [a.id, a]));

function assetSignature(spec) {
  if (!spec) return '';
  if (spec.source === 'pack' && spec.packUrl && spec.nodeName) return `pack:${spec.packUrl}|${spec.nodeName}`;
  if (spec.source === 'house' && typeof spec.houseIdx === 'number') return `house:${spec.houseIdx}`;
  if (spec.source === 'sanguinetDecor' && spec.decorId) return `decor:${spec.decorId}`;
  if (spec.url) return `glb:${spec.url}`;
  return `id:${spec.id}`;
}

const EXISTING_SIGNATURES = new Set(HQ_ASSET_CATALOG.map(assetSignature));

function isBrushableItem(spec) {
  if (spec.layer === 'herbe' || spec.layer === 'plantes' || spec.layer === 'arbres') return true;
  if (spec.layer === 'details' && /rocher|galet|bois mort|souche/i.test(`${spec.family || ''} ${spec.label || ''}`)) return true;
  return false;
}

export function registerDynamicAsset(spec) {
  if (!spec?.id) return null;
  if (HQ_ASSET_BY_ID[spec.id]) return HQ_ASSET_BY_ID[spec.id];
  const normalized = {
    id: spec.id,
    layer: spec.layer || 'details',
    label: spec.label || spec.id,
    family: spec.family || 'Bibliothèque',
    source: spec.source || 'glb',
    url: spec.url,
    packUrl: spec.packUrl,
    nodeName: spec.nodeName,
    houseIdx: spec.houseIdx,
    decorId: spec.decorId,
    foliage: Boolean(spec.foliage),
    naturalFoliage: Boolean(spec.naturalFoliage),
    animated: Boolean(spec.animated),
    defaultScale: spec.defaultScale || 1.0,
    brush: isBrushableItem(spec),
  };
  HQ_ASSET_CATALOG.unshift(normalized);
  HQ_ASSET_BY_ID[normalized.id] = normalized;
  EXISTING_SIGNATURES.add(assetSignature(normalized));
  return normalized;
}

/**
 * Hydrate l'Atelier HQ avec l'ensemble des assets posables du manifeste de la Bibliothèque 3D
 * sans dupliquer les presets curatés déjà présents dans HQ_ASSET_CATALOG.
 */
export function hydrateCatalogFromManifest(manifestItems) {
  if (!Array.isArray(manifestItems)) return 0;
  let added = 0;
  for (const item of manifestItems) {
    if (!item?.id || item.placeable === false) continue;
    if (HQ_ASSET_BY_ID[item.id]) continue;
    const sig = assetSignature(item);
    if (EXISTING_SIGNATURES.has(sig)) continue;
    const normalized = {
      id: item.id,
      layer: item.layer || 'details',
      label: item.label || item.id,
      family: item.family || 'Bibliothèque',
      source: item.source || 'glb',
      url: item.url,
      packUrl: item.packUrl,
      nodeName: item.nodeName,
      houseIdx: item.houseIdx,
      decorId: item.decorId,
      foliage: Boolean(item.foliage),
      naturalFoliage: Boolean(item.naturalFoliage),
      animated: Boolean(item.animated),
      defaultScale: item.defaultScale || 1.0,
      brush: isBrushableItem(item),
    };
    HQ_ASSET_CATALOG.push(normalized);
    HQ_ASSET_BY_ID[normalized.id] = normalized;
    EXISTING_SIGNATURES.add(sig);
    added++;
  }
  return added;
}

export function getCatalogForLayer(layerId) {
  return HQ_ASSET_CATALOG.filter(a => a.layer === layerId);
}

const templatePromises = new Map();
let housePackPromise = null;

function tuneFoliageMaterials(root, naturalFoliage = false, calibratedGrass = false) {
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    if (!naturalFoliage && o.geometry?.attributes?.color) {
      o.geometry.deleteAttribute('color');
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!naturalFoliage) mat.vertexColors = false;
      const mn = (mat.name || '').toLowerCase();
      const isBark = /bark|trunk|wood|stem|break/i.test(mn);
      if (!isBark && (mat.map || mat.alphaTest > 0 || mat.transparent)) {
        mat.transparent = false;
        mat.alphaTest = Math.max(0.38, mat.alphaTest || 0.42);
        mat.side = THREE.DoubleSide;
        mat.depthWrite = true;
        mat.roughness = 0.82;
        mat.metalness = 0.0;
        if (calibratedGrass) mat.color?.setRGB?.(1.12, 1.12, 1.10);
        else if (naturalFoliage) mat.color?.setRGB?.(1.38, 1.38, 1.38);
        else if (mn === 'foliage_deadgrass') mat.color?.setRGB?.(1.45, 1.38, 1.15);
        else mat.color?.setRGB?.(1.35, 1.45, 1.24);
      } else if (isBark) {
        mat.roughness = 0.88;
        mat.metalness = 0.0;
        mat.color?.setRGB?.(1.18, 1.14, 1.10);
      }
      mat.needsUpdate = true;
    }
  });
}

function normalizeToGround(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) return root;
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  const minY = box.min.y;
  const wrapper = new THREE.Group();
  wrapper.name = root.name || 'HQAsset';
  root.position.x -= cx;
  root.position.y -= minY;
  root.position.z -= cz;
  wrapper.add(root);
  wrapper.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return wrapper;
}

function extractPackNodeLod0(packRoot, nodeName, isFoliage = false, naturalFoliage = false, calibratedGrass = false) {
  const child = packRoot.getObjectByName(nodeName);
  if (!child) throw new Error(`Archétype introuvable dans le pack : ${nodeName}`);
  child.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(child.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const group = new THREE.Group();
  group.name = nodeName;

  child.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    // Ignorer LOD1..3 & billboards rangés à côté du LOD0
    for (let a = o; a && a !== child; a = a.parent) {
      if (/LOD[1-9]/i.test(a.name || '')) return;
    }
    relMat.multiplyMatrices(invRoot, o.matrixWorld);
    const geo = o.geometry.clone();
    geo.applyMatrix4(relMat);
    if (!naturalFoliage && geo.attributes?.color) {
      geo.deleteAttribute('color');
    }
    const mat = Array.isArray(o.material)
      ? o.material.map(mm => (mm ? mm.clone() : new THREE.MeshStandardMaterial({ color: '#9aa49a', roughness: 0.85 })))
      : (o.material ? o.material.clone() : new THREE.MeshStandardMaterial({ color: '#9aa49a', roughness: 0.85 }));
    if (!naturalFoliage) {
      for (const mm of (Array.isArray(mat) ? mat : [mat])) mm.vertexColors = false;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = o.name || nodeName;
    group.add(mesh);
  });

  if (isFoliage) tuneFoliageMaterials(group, naturalFoliage, calibratedGrass);
  return normalizeToGround(group);
}

function loadHousePack() {
  if (!housePackPromise) {
    const loader = createSharedGltfLoader();
    housePackPromise = loader.loadAsync(HOUSE_FLEET_URL).then(gltf => gltf.scene || gltf.scenes?.[0]);
  }
  return housePackPromise;
}

async function extractHouseArchetype(houseIdx) {
  const pack = await loadHousePack();
  const mats = getSharedHouseMaterials(8);
  const prefix = `House_${houseIdx}_`;
  const group = new THREE.Group();
  group.name = `House_${houseIdx}`;
  const wallTint = new THREE.Color('#efe7d8');
  const roofTint = new THREE.Color('#b66a4c');
  const accentTint = new THREE.Color('#5a6d7e');

  pack.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.name.startsWith(prefix)) return;
    const part = o.name.slice(prefix.length);
    let mat = mats.trimMat;
    if (part === 'Wall') { mat = mats.wallMat.clone(); mat.color.copy(wallTint); }
    else if (part === 'Roof') { mat = mats.roofMat.clone(); mat.color.copy(roofTint); }
    else if (part === 'Accent') { mat = mats.accentMat.clone(); mat.color.copy(accentTint); }
    else if (part === 'Glass') { mat = mats.glassMat; }
    const m = new THREE.Mesh(o.geometry, mat);
    m.name = o.name;
    m.position.copy(o.position);
    m.quaternion.copy(o.quaternion);
    m.scale.copy(o.scale);
    group.add(m);
  });

  // Échelle réelle typique d'une maison landaise (~10 x 8 m)
  group.scale.set(10.5, 4.2, 8.2);
  return normalizeToGround(group);
}

export async function loadHQAssetTemplate(assetId) {
  const spec = HQ_ASSET_BY_ID[assetId];
  if (!spec) throw new Error(`Asset HQ inconnu : ${assetId}`);
  if (!templatePromises.has(assetId)) {
    const p = (async () => {
      if (spec.source === 'pack') {
        const packRoot = await loadPack(spec.packUrl);
        const calibratedGrass = /herbes_(prairie_4k|landes)_hq\.glb/i.test(spec.packUrl || '');
        return { root: extractPackNodeLod0(packRoot, spec.nodeName, Boolean(spec.foliage), Boolean(spec.naturalFoliage), calibratedGrass), animations: [] };
      }
      if (spec.source === 'house') {
        return { root: await extractHouseArchetype(spec.houseIdx), animations: [] };
      }
      if (spec.source === 'sanguinetDecor') {
        const decorObj = await loadSanguinetDecor(spec.decorId);
        return { root: normalizeToGround(decorObj), animations: [] };
      }
      const loader = createSharedGltfLoader();
      const gltf = await loader.loadAsync(spec.url);
      const sceneRoot = gltf.scene || gltf.scenes?.[0];
      if (!sceneRoot) throw new Error(`Scène vide : ${spec.url}`);
      downgradePhysicalMaterials(sceneRoot);
      if (spec.foliage) tuneFoliageMaterials(sceneRoot);
      return { root: normalizeToGround(sceneRoot), animations: gltf.animations || [] };
    })();
    templatePromises.set(assetId, p);
  }
  return templatePromises.get(assetId);
}

export async function instantiateHQAsset(assetId) {
  const spec = HQ_ASSET_BY_ID[assetId];
  const tpl = await loadHQAssetTemplate(assetId);
  let instance;
  if (spec.animated) {
    const { clone: cloneSkinned } = await import('three/addons/utils/SkeletonUtils.js');
    instance = cloneSkinned(tpl.root);
  } else {
    instance = tpl.root.clone(true);
  }
  instance.name = `UserHQ_${assetId}`;
  instance.userData.hqAssetId = assetId;
  instance.userData.hqLayerId = spec.layer;
  instance.userData.hqLabel = spec.label;
  instance.userData.isUserPlacedRoot = true;
  if (spec.defaultScale && spec.defaultScale !== 1) {
    instance.scale.setScalar(spec.defaultScale);
  }
  return { object: instance, animations: tpl.animations, spec };
}
