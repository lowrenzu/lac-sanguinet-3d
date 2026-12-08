#!/usr/bin/env node
/**
 * Scanne public_v2/ (models/, props_v2/, houses_v2/, cars_v2/) et génère
 * public_v2/data/sanguinet_library_manifest.json recensant TOUS les assets 3D
 * uniques de Sanguinet et du Lac de Cazaux-Sanguinet (regroupant LOD0/LOD1/LOD2
 * et détaillant les archétypes des packs multi-modèles).
 *
 * Usage : node tools/build_sanguinet_library_manifest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public_v2');
const OUT_FILE = path.join(PUB, 'data', 'sanguinet_library_manifest.json');

// Lire le manifeste patrimonial de models/sanguinet/manifest.json pour enrichir labels/notes/dimensions
const sangMetaMap = new Map();
const sangManifestPath = path.join(PUB, 'models', 'sanguinet', 'manifest.json');
if (fs.existsSync(sangManifestPath)) {
  try {
    const arr = JSON.parse(fs.readFileSync(sangManifestPath, 'utf8'));
    for (const item of arr) {
      if (item?.id) sangMetaMap.set(item.id, item);
    }
  } catch {}
}

function walkGlbs(dir, relPrefix) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
    if (ent.isDirectory()) {
      out.push(...walkGlbs(full, rel));
    } else if (ent.name.toLowerCase().endsWith('.glb')) {
      const st = fs.statSync(full);
      out.push({ rel: rel.replace(/\\/g, '/'), bytes: st.size });
    }
  }
  return out;
}

const PRETTY_OVERRIDES = {
  eglise_saint_sauveur: 'Église Saint-Sauveur HD',
  mairie_sanguinet: 'Mairie de Sanguinet HD',
  musee_du_lac_sanguinet: 'Musée du Lac de Sanguinet HD',
  pharmacie_sanguinet: 'Pharmacie de Sanguinet HD',
  credit_agricole_sanguinet: 'Crédit Agricole Sanguinet HD',
  le_sherlock: 'Le Sherlock — Brasserie HD',
  intermarche_sanguinet: 'Intermarché SUPER Sanguinet',
  poste_secours_caton: 'Poste de secours — Plage de Caton',
  abribus_mairie_sanguinet: 'Abribus Place de la Mairie',
  rue_cafe_eglise: 'Rue Café du Lac → Église HD',
  rond_point_mairie: 'Rond-point & Parvis Mairie HD',
  rue_mairie_intermarche: 'Avenue Mairie → Intermarché HD',
  rue_eglise_lac: 'Descente Église → Lac HD',
  rue_grands_lacs: 'Avenue des Grands Lacs HD',
  port_beaurivage: 'Port de Beaurivage (complet)',
  port_beaurivage_port: 'Port de Beaurivage — Quais & Pontons',
  port_beaurivage_veg: 'Port de Beaurivage — Végétation',
  quartier_bourg_est: 'Quartier Bourg Est (Église & Gemme)',
  quartier_bourg_nord: 'Quartier Bourg Nord (Mairie Nord)',
  quartier_bourg_ouest: 'Quartier Bourg Ouest (Stade & Born)',
  quartier_pavillon_lac: 'Quartier Pavillon — Rives & Villas',
  quartier_caton_sud: 'Quartier Caton Sud — Plage & Bois',
  quartier_nord_est: 'Quartier Nord-Est — L’Arieste',
  quartier_nord_ouest: 'Quartier Nord-Ouest',
  quartier_estey_ouest: 'Quartier Estey Ouest',
  rock_beach_010: 'Rocher de plage 4K (Cycles)',
  rock_boulder_049: 'Bloc rocheux A 4K (Cycles)',
  rock_boulder_054: 'Bloc rocheux B 4K (Cycles)',
  car_sanguinet_cabrio: 'Sanguinet Cabriolet HQ',
  car_ferrari_testarossa: 'Ferrari Testarossa HQ',
  car_ferrari_308: 'Ferrari 308 GTS HQ',
  car_aston_vanquish: 'Aston Martin Vanquish HQ',
  car_mercedes_w202: 'Mercedes Classe C W202 HQ',
  car_golf_r32: 'Volkswagen Golf R32 HQ',
  car_golf_cart: 'Voiturette de golf HQ',
  car_vw_golf_r_variant: 'Volkswagen Golf R Variant 2025 HQ',
  car_vw_crafter_van: 'Volkswagen Crafter Van HQ',
  car_mercedes_ss_roadster: 'Mercedes-Benz SS Roadster Vintage HQ',
  explorer_car: 'Véhicule Explorer',
  explorer_roadster: 'Roadster Explorer',
  explorer_van: 'Van Explorer',
  explorer_boat: 'Bateau Explorer',
  bench: 'Banc bois 3DStreet',
  bin: 'Poubelle 3DStreet',
  bollard: 'Borne urbaine 3DStreet',
  cargo_bike: 'Vélo cargo 3DStreet',
  dutch_cycle: 'Vélo hollandais 3DStreet',
  dutch_cyclist_anim: 'Cycliste animé 3DStreet',
  food_trailer: 'Food-truck / Remorque 3DStreet',
  kid_cyclist_anim: 'Jeune cycliste animé 3DStreet',
  pedestrian_walk_anim: 'Piéton animé 3DStreet',
  stroller_walk_anim: 'Promeneur poussette animé 3DStreet',
  pirogue_n1_medievale_chene: 'Pirogue n°1 médiévale (chêne)',
  pirogue_n5_fer_pin: 'Pirogue n°5 Âge du Fer (pin)',
  pirogue_n7_pin: 'Pirogue n°7 (pin)',
  pirogue_n9_bronze_chene: 'Pirogue n°9 Âge du Bronze (chêne)',
  pirogue_n10_courte_pin: 'Pirogue n°10 courte (pin)',
  pirogue_n20_bronze_chene: 'Pirogue n°20 Âge du Bronze (chêne)',
  pirogue_n22_bronze_chene: 'Pirogue n°22 Âge du Bronze (chêne)',
  pirogue_n23_pin_chevilles: 'Pirogue n°23 à chevilles (pin)',
  pirogue_n24_longue_pin: 'Pirogue n°24 longue (pin)',
  pirogue_galloromaine_pin_arrondie: 'Pirogue gallo-romaine arrondie (pin)',
  table_pique_nique_hq: 'Table de pique-nique bois patiné (HQ)',
  lampadaire_parc_hq: 'Lampadaire de promenade fonte (HQ)',
  banc_bois_parc_hq: 'Banc de parc bois patiné (HQ)',
  ponton_bois_lac_hq: 'Estacade & ponton bois patiné (HQ)',
  enrochement_berge_lac_hq: 'Bloc d’enrochement alios de berge (HQ)',
  bois_flotte_plage_hq: 'Tronc de bois flotté patiné (HQ)',
  mobil_home: 'Chalet / Mobil-home pin des Landes (HQ)',
};

const FR_ACCENTS = [
  [/\bBarriere\b/g, 'Barrière'],
  [/\bPietonne\b/g, 'Piétonne'],
  [/\bPieton\b/g, 'Piéton'],
  [/\bBeton\b/g, 'Béton'],
  [/\bEtroite\b/g, 'Étroite'],
  [/\bIlot\b/g, 'Îlot'],
  [/\bJetee\b/g, 'Jetée'],
  [/\bAcces\b/g, 'Accès'],
  [/\bBruyere\b/g, 'Bruyère'],
  [/\bCharacee\b/g, 'Characée'],
  [/\bFougere\b/g, 'Fougère'],
  [/\bIsoete\b/g, 'Isoète'],
  [/\bIsoetides\b/g, 'Isoétides'],
  [/\bLobelie\b/g, 'Lobélie'],
  [/\bGraminee\b/g, 'Graminée'],
  [/\bBouee\b/g, 'Bouée'],
  [/\bBouees\b/g, 'Bouées'],
  [/\bLaterale\b/g, 'Latérale'],
  [/\bCone\b/g, 'Cône'],
  [/\bEchelle\b/g, 'Échelle'],
  [/\bEpine\b/g, 'Épine'],
  [/\bTete\b/g, 'Tête'],
  [/\bPeche\b/g, 'Pêche'],
  [/\bMetal\b/g, 'Métal'],
  [/\bJardiniere\b/g, 'Jardinière'],
  [/\bCreme\b/g, 'Crème'],
  [/\bCedez\b/g, 'Cédez-le'],
  [/\bVelos\b/g, 'Vélos'],
  [/\bCouche\b/g, 'Couché'],
  [/\bA\b/g, 'à'],
];

function prettifyName(stem) {
  if (PRETTY_OVERRIDES[stem]) return PRETTY_OVERRIDES[stem];
  let out = stem
    .replace(/_lod0$/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, m => m.toUpperCase())
    .replace(/\bD652\b/gi, 'D652')
    .replace(/\bBa120\b/gi, 'BA120')
    .replace(/\b2m\b/gi, '2 m')
    .replace(/\bL Eau\b/gi, 'l’eau');
  for (const [re, rep] of FR_ACCENTS) {
    // Préserver les lettres finales de variante (A, B, C) en majuscule
    if (rep === 'à') out = out.replace(/ A (?=[a-zà-ÿ])/gi, ' à ');
    else out = out.replace(re, rep);
  }
  return out;
}

function classifyAsset(rel, stem) {
  // Quartiers, Rues & Grands ensembles HQ (non posables unitairement)
  if (/(quartier_|^rue_|rond_point_mairie|port_beaurivage_port|port_beaurivage_veg|port_beaurivage$)/.test(stem)) {
    return { layer: 'batiments', family: 'Quartiers & Rues HQ', placeable: false };
  }

  // Voirie Sanguinet v2
  if (rel.startsWith('models/voirie_sanguinet/')) {
    if (/(bordure|ilot|passage_pieton|barriere)/.test(stem)) {
      return { layer: 'voirie', family: 'Kit Voirie v2', placeable: true };
    }
    return { layer: 'mobilier', family: 'Kit Voirie v2', placeable: true };
  }

  // Rochers 4K Blender Cycles
  if (rel.startsWith('models/rocks/')) {
    return { layer: 'details', family: 'Rochers 4K Cycles', placeable: true };
  }

  // 3DStreet
  if (rel.startsWith('props_v2/3dstreet/')) {
    if (/(anim|cycle|bike)/.test(stem)) return { layer: 'vie', family: '3DStreet Draco', placeable: true };
    return { layer: 'mobilier', family: '3DStreet Draco', placeable: true };
  }

  // 50 décors patrimoniaux Sanguinet
  if (rel.startsWith('models/sanguinet/')) {
    if (/(maison_|villa_|bergerie|grange|cabane_|ecuries|chateau_eau|city_stade|poste_ancienne|poulailler|four_a_pain|portail_)/.test(stem)) {
      return { layer: 'batiments', family: 'Patrimoine Sanguinet', placeable: true };
    }
    if (/(passerelle_)/.test(stem)) return { layer: 'voirie', family: 'Patrimoine Sanguinet', placeable: true };
    if (/(pin_gemme)/.test(stem)) return { layer: 'arbres', family: 'Patrimoine Sanguinet', placeable: true };
    if (/(pedalo|pirogue_hawaienne)/.test(stem)) return { layer: 'vie', family: 'Nautisme Sanguinet', placeable: true };
    if (/(fontaine_|monument_|gisant_|aire_jeux|agres_|skatepark|etal_marche|borne_sentier|panneau_sentier)/.test(stem)) {
      return { layer: 'mobilier', family: 'Patrimoine Sanguinet', placeable: true };
    }
    return { layer: 'details', family: 'Patrimoine Sanguinet', placeable: true };
  }

  // Archéologie · Pirogues (AVANT toute règle d'essence de bois pin/chêne !)
  if (/^pirogue_/.test(stem)) {
    return { layer: 'details', family: 'Archéologie · Pirogues', placeable: true };
  }

  // Véhicules & Bateaux
  if (/(^car_|^explorer_|baycruiser|small_motorboat|remorque_bateau)/.test(stem)) {
    return { layer: 'vie', family: stem.includes('boat') || stem.includes('cruiser') ? 'Nautisme HQ' : 'Voitures Blender HQ', placeable: true };
  }

  // Mobilier urbain & équipements (avant Monuments pour que abribus_mairie_sanguinet reste en mobilier)
  if (/(^abribus|banc|lampadaire|poubelle|borne_incendie|borne_services|borne_bois|panneau_|rack_velos|table_pique_nique|lisse_bois|palissade_bois|douche_plage)/.test(stem)) {
    return { layer: 'mobilier', family: 'Mobilier & Équipements', placeable: true };
  }

  // Monuments & Bâtiments HQ
  if (/(^eglise_|^mairie_|^musee_|^pharmacie_|^credit_agricole|^le_sherlock|^intermarche|^poste_secours|^pavillon_octogonal|^mobil_home|^cabine_changement)/.test(stem)) {
    return { layer: 'batiments', family: 'Monuments & Commerces HQ', placeable: true };
  }

  // Arbres autonomes (ancre de début pour ne jamais capturer un objet en chêne ou en pin)
  if (/^(pin_maritime|chene|peuplier)/.test(stem)) {
    return { layer: 'arbres', family: 'Arbres Blender HQ', placeable: true };
  }

  // Plantes & Flore aquatique/dunaire
  if (/(ajonc|fougere|roseaux|jonc_|littorelle|lobelie|isoete|faux_cresson|characee|lagarosiphon|pelouse_isoetides|sagittaire)/.test(stem)) {
    return { layer: 'plantes', family: 'Flore Lac & Landes', placeable: true };
  }

  // Voirie / passerelles / cales / quais
  if (/(cale_mise_a_l_eau|quai_beton|jetee_beton|passerelle_)/.test(stem)) {
    return { layer: 'voirie', family: 'Ports & Accès', placeable: true };
  }

  // Détails nautiques, plages & nature (bouées, pontons, parasols, souches)
  if (stem === 'ponton_bois_lac_hq') return { layer: 'batiments', family: 'Ports & Pontons HQ', placeable: true };
  if (/(bouee_|cordon_bouees|corps_mort|feu_de_port|bitte_quai|pieu_amarrage|ponton_|echelle_ponton|chandelle_calage)/.test(stem)) {
    return { layer: 'details', family: 'Ports & Balisage', placeable: true };
  }
  if (/(parasol|transat|serviette|bain_de_soleil|ballon_plage|filet_volley|drapeau_baignade)/.test(stem)) {
    return { layer: 'details', family: 'Plages & Loisirs', placeable: true };
  }
  if (/(digue_|ganivelle|piquet_|souche|tronc_couche)/.test(stem)) {
    return { layer: 'details', family: 'Nature & Berges', placeable: true };
  }
  if (stem === 'enrochement_berge_lac_hq') return { layer: 'details', family: 'Rochers & Galets HQ', placeable: true };

  return { layer: 'details', family: 'Décors du Lac', placeable: true };
}

// Archétypes extraits des 3 packs multi-modèles HQ
const PACK_ARCHETYPES = [
  // Pack Végétation HQ (props_v2/sanguinet_foliage_v2.glb)
  { node: 'Grass_Lush_Dense', label: 'Herbe dense (Pack HQ)', layer: 'herbe', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'Grass_Lush_Small', label: 'Herbe tendre (Pack HQ)', layer: 'herbe', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'Grass_A', label: 'Graminées A (Pack HQ)', layer: 'herbe', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'Grass_C', label: 'Graminées C (Pack HQ)', layer: 'herbe', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'WhiteClover_A', label: 'Trèfle blanc landais', layer: 'herbe', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'DuneGrass_A', label: 'Oyats & herbe dunaire', layer: 'herbe', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'DeadGrass_A', label: 'Molinie / laîche dorée', layer: 'herbe', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },

  // Pack Prairie 4K HQ · Verte (props_v2/herbes_prairie_4k_hq.glb — 17 touffes photogrammétriques Poly Haven)
  { node: 'PH_Grass_Large_A', label: 'Grande touffe de prairie A (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Large_B', label: 'Grande touffe de prairie B (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Large_C', label: 'Grande touffe de prairie C (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Mid_A', label: 'Touffe d’herbe moyenne A (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Mid_B', label: 'Touffe d’herbe moyenne B (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Mid_C', label: 'Touffe d’herbe moyenne C (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Small_A', label: 'Petite touffe d’herbe A (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Small_B', label: 'Petite touffe d’herbe B (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Tall_A', label: 'Hautes herbes de berge A (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Tall_B', label: 'Hautes herbes de berge B (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Tall_C', label: 'Hautes herbes de berge C (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Tiny_A', label: 'Jeune pousse d’herbe A (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Tiny_B', label: 'Jeune pousse d’herbe B (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Tiny_C', label: 'Jeune pousse d’herbe C (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Tiny_D', label: 'Touffe rase D (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Tiny_E', label: 'Touffe rase E (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_Grass_Tiny_F', label: 'Touffe rase F (4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Verte', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },

  // Pack Prairie 4K HQ · Sèche / Été landais (props_v2/herbes_prairie_4k_hq.glb — 11 touffes sèches & dunes)
  { node: 'PH_DryGrass_Large_A', label: 'Grande touffe sèche A (Été 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Large_B', label: 'Grande touffe sèche B (Été 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Large_C', label: 'Grande touffe sèche C (Été 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Mid_A', label: 'Touffe sèche moyenne A (Été 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Mid_B', label: 'Touffe sèche moyenne B (Été 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Mid_C', label: 'Touffe sèche moyenne C (Été 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Small_A', label: 'Petite touffe sèche A (Dune 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Small_B', label: 'Petite touffe sèche B (Dune 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Tall_A', label: 'Hautes herbes sèches A (Dune 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Tall_B', label: 'Hautes herbes sèches B (Dune 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },
  { node: 'PH_DryGrass_Tall_C', label: 'Hautes herbes sèches C (Dune 4K HQ)', layer: 'herbe', family: 'Prairie 4K HQ · Sèche', packUrl: '/props_v2/herbes_prairie_4k_hq.glb', foliage: true },

  // Pack Graminées, Fleurs & Laîches des Landes HQ (props_v2/herbes_landes_hq.glb — 15 archétypes)
  { node: 'Grass_B', label: 'Graminées B (Pack HQ)', layer: 'herbe', family: 'Graminées & Fleurs HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Grass_D', label: 'Graminées D (Pack HQ)', layer: 'herbe', family: 'Graminées & Fleurs HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Grass_E', label: 'Graminées E (Pack HQ)', layer: 'herbe', family: 'Graminées & Fleurs HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'WhiteClover_B', label: 'Trèfle blanc landais B (HQ)', layer: 'herbe', family: 'Graminées & Fleurs HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Senacio_A', label: 'Séneçon fleuri de prairie (HQ)', layer: 'herbe', family: 'Graminées & Fleurs HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Meadow_Green_Clump_A', label: 'Touffe prairie verte A (HQ)', layer: 'herbe', family: 'Graminées & Fleurs HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Meadow_Green_Clump_B', label: 'Touffe prairie verte haute B (HQ)', layer: 'herbe', family: 'Graminées & Fleurs HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Meadow_Green_Cluster', label: 'Massif d’herbe verte dense (HQ)', layer: 'herbe', family: 'Graminées & Fleurs HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Meadow_Green_Carpet', label: 'Tapis de prairie verte (HQ)', layer: 'herbe', family: 'Graminées & Fleurs HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Sedge_Dry_Clump_A', label: 'Laîche dorée à épis A (HQ)', layer: 'herbe', family: 'Laîches & Dunes HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Sedge_Dry_Clump_B', label: 'Laîche dorée haute B (HQ)', layer: 'herbe', family: 'Laîches & Dunes HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Sedge_Dry_Cluster', label: 'Massif de laîches dorées (HQ)', layer: 'herbe', family: 'Laîches & Dunes HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Sedge_Dry_Carpet', label: 'Nappe de joncs & laîches dorées (HQ)', layer: 'herbe', family: 'Laîches & Dunes HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'DuneGrass_Tall', label: 'Grand oyat dunaire en épis (HQ)', layer: 'herbe', family: 'Laîches & Dunes HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'DuneGrass_Sparse', label: 'Touffe d’oyats clairsemés (HQ)', layer: 'herbe', family: 'Laîches & Dunes HQ', packUrl: '/props_v2/herbes_landes_hq.glb', foliage: true },
  { node: 'Bush_A', label: 'Buisson bas (Pack HQ)', layer: 'plantes', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'Bush_C', label: 'Buisson dense (Pack HQ)', layer: 'plantes', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'Fern_A', label: 'Fougère sous-bois (Pack HQ)', layer: 'plantes', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'Cattail_A', label: 'Quenouilles de berge', layer: 'plantes', family: 'Pack Végétation HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'Scoth_Pine_B', label: 'Pin sylvestre haut B (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'Scoth_Pine_E', label: 'Jeune pin sylvestre E (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'Oak_B', label: 'Chêne pédonculé B (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: true },
  { node: 'DeadSnag_A', label: 'Chicot / arbre mort', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: false },
  { node: 'Rock_01', label: 'Rocher landais 01 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: false },
  { node: 'ShoreRock_A', label: 'Galet de berge A (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: false },
  { node: 'ShoreRock_B', label: 'Galet de berge B (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/sanguinet_foliage_v2.glb', foliage: false },

  // Pack Rochers & Galets de berge HQ (props_v2/rochers_berges_hq.glb — 16 rochers PBR)
  { node: 'Rock_02', label: 'Rocher landais 02 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'Rock_03', label: 'Rocher landais 03 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'Rock_04', label: 'Rocher landais 04 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'Rock_05', label: 'Rocher landais 05 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'Rock_06', label: 'Rocher landais 06 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'Rock_07', label: 'Rocher landais 07 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'Rock_08', label: 'Rocher landais 08 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'RockB_01', label: 'Bloc rocheux massif B1 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'RockB_02', label: 'Bloc rocheux massif B2 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'RockB_03', label: 'Bloc rocheux massif B3 (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'ShoreRock_C', label: 'Rocher de berge C (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'ShoreRock_D', label: 'Rocher de berge D (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'ShoreRock_E', label: 'Rocher de berge E (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'ShoreRock_F', label: 'Rocher de berge F (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'ShoreRock_G', label: 'Rocher de berge G (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },
  { node: 'ShoreRock_H', label: 'Rocher de berge H (HQ)', layer: 'details', family: 'Rochers & Galets HQ', packUrl: '/props_v2/rochers_berges_hq.glb', foliage: false },

  // Pack Rochers Minéraux & Moussus HQ (props_v2/rochers_moussus_hq.glb — 22 rochers PBR)
  { node: 'CliffRock_01', label: 'Rocher minéral 01 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_02', label: 'Rocher minéral 02 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_03', label: 'Rocher minéral 03 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_04', label: 'Rocher minéral 04 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_05', label: 'Rocher minéral 05 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_06', label: 'Rocher minéral 06 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_07', label: 'Rocher minéral 07 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_08', label: 'Rocher minéral 08 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_09', label: 'Rocher minéral 09 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_10', label: 'Rocher minéral 10 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'CliffRock_11', label: 'Rocher minéral 11 (HQ)', layer: 'details', family: 'Rochers Minéraux HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_01', label: 'Rocher moussu 01 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_02', label: 'Rocher moussu 02 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_03', label: 'Rocher moussu 03 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_04', label: 'Rocher moussu 04 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_05', label: 'Rocher moussu 05 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_06', label: 'Rocher moussu 06 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_07', label: 'Rocher moussu 07 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_08', label: 'Rocher moussu 08 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_09', label: 'Rocher moussu 09 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_10', label: 'Rocher moussu 10 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },
  { node: 'MossRock_11', label: 'Rocher moussu 11 (Sous-bois HQ)', layer: 'details', family: 'Rochers Moussus HQ', packUrl: '/props_v2/rochers_moussus_hq.glb', foliage: false },

  // Pack Forêt HQ · Été (props_v2/arbres_foret_ete_hq.glb — 22 arbres réalistes + 5 arbustes)
  { node: 'Gravel_Tall_Black_Pine_Summer', label: 'Pin noir géant (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Pine_Summer', label: 'Pin des Landes (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Black_Pine_Summer', label: 'Pin noir (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Plantation_Pine_Summer', label: 'Pin de plantation (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Oak_Summer', label: 'Chêne majestueux (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Birch_Summer', label: 'Bouleau blanc (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Beech_Summer', label: 'Hêtre commun (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Plane_Summer', label: 'Platane de place (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Poplar_Summer', label: 'Peuplier élancé (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Willow_Summer', label: 'Saule pleureur de berge (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Cypress_Summer', label: 'Cyprès vert (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Hedge_Cypress_Summer', label: 'Cyprès de haie (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Walnut_Summer', label: 'Noyer commun (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Locust_Summer', label: 'Robinier / faux-acacia (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Hornbeam_Summer', label: 'Charme commun (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Juniper_Summer', label: 'Genévrier (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Fruit_Tree_Summer', label: 'Arbre fruitier / verger (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Hazel_Summer', label: 'Noisetier touffu (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Sapling_Summer', label: 'Jeune baliveau feuillu (Été)', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Bare_Oak', label: 'Chêne d’hiver dénudé', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: false, naturalFoliage: true },
  { node: 'Gravel_Bare_Locust', label: 'Robinier d’hiver dénudé', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: false, naturalFoliage: true },
  { node: 'Gravel_Dead_Pine', label: 'Pin mort sec', layer: 'arbres', family: 'Forêt HQ · Été', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: false, naturalFoliage: true },
  { node: 'Gravel_Bush_Summer', label: 'Arbuste dense HQ (Été)', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Broom_Summer', label: 'Genêt à balais HQ', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Thicket_Summer', label: 'Fourré de sous-bois HQ', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Scrub_Summer', label: 'Broussaille landaise HQ', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Bramble_Summer', label: 'Roncier de lisière HQ', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_foret_ete_hq.glb', foliage: true, naturalFoliage: true },

  // Pack Forêt HQ · Automne & Printemps (props_v2/arbres_foret_automne_hq.glb — 12 arbres saisonniers)
  { node: 'Gravel_Oak_Autumn', label: 'Chêne doré (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Birch_Autumn', label: 'Bouleau doré (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Beech_Autumn', label: 'Hêtre cuivré (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Plane_Autumn', label: 'Platane roux (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Poplar_Autumn', label: 'Peuplier jaune (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Willow_Autumn', label: 'Saule pleureur (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Walnut_Autumn', label: 'Noyer mordoré (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Locust_Autumn', label: 'Robinier (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Hornbeam_Autumn', label: 'Charme ambré (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Fruit_Tree_Autumn', label: 'Fruitier (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Hazel_Autumn', label: 'Noisetier (Automne)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },
  { node: 'Gravel_Fruit_Tree_Spring', label: 'Arbre fruitier en fleurs (Printemps)', layer: 'arbres', family: 'Forêt HQ · Saisons', packUrl: '/props_v2/arbres_foret_automne_hq.glb', foliage: true, naturalFoliage: true },

  // Pack Conifères HQ LOD0 (props_v2/arbres_coniferes_hq.glb — 19 conifères réalistes)
  { node: 'Scoth_Pine_A', label: 'Pin sylvestre A (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Scoth_Pine_C', label: 'Pin sylvestre C (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Scoth_Pine_D', label: 'Pin sylvestre D (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Scoth_Pine_F', label: 'Grand pin sylvestre F (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Scoth_Pine_G', label: 'Pin sylvestre G (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Douglas_Fir_A', label: 'Sapin de Douglas A (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Douglas_Fir_B', label: 'Sapin de Douglas B (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Douglas_Fir_C', label: 'Sapin de Douglas C (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Douglas_Fir_D', label: 'Sapin de Douglas D (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Douglas_Fir_E', label: 'Sapin de Douglas E (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Douglas_Fir_F', label: 'Sapin de Douglas F (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Douglas_Fir_G', label: 'Jeune sapin de Douglas G (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Picea_Abies_A', label: 'Épicéa commun A (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Picea_Abies_B', label: 'Épicéa commun B (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Picea_Abies_C', label: 'Épicéa commun C (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Picea_Abies_D', label: 'Épicéa commun D (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Picea_Abies_E', label: 'Épicéa commun E (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Picea_Abies_F', label: 'Épicéa commun F (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },
  { node: 'Picea_Abies_G', label: 'Jeune épicéa G (HQ)', layer: 'arbres', family: 'Conifères HQ (LOD0)', packUrl: '/props_v2/arbres_coniferes_hq.glb', foliage: true },

  // Pack Feuillus HQ LOD0 (props_v2/arbres_feuillus_hq.glb — 13 feuillus + 4 buissons réalistes)
  { node: 'Oak_A', label: 'Grand chêne A (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Oak_C', label: 'Chêne C (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'OakBreakA', label: 'Chêne brisé A (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'OakBreakB', label: 'Chêne brisé B (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Birch_A', label: 'Bouleau argenté A (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Birch_B', label: 'Bouleau argenté B (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Birch_C', label: 'Jeune bouleau C (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Eucalyptus_A', label: 'Eucalyptus A (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Eucalyptus_B', label: 'Eucalyptus B (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Eucalyptus_C', label: 'Eucalyptus C (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Mate_A', label: 'Feuillu méridional A (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Mate_B', label: 'Feuillu méridional B (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Mate_C', label: 'Feuillu méridional C (HQ)', layer: 'arbres', family: 'Feuillus HQ (LOD0)', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Bush_B', label: 'Buisson B (HQ)', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Bush_D', label: 'Buisson D (HQ)', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Bush_E', label: 'Buisson E (HQ)', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },
  { node: 'Bush_F', label: 'Grand buisson F (HQ)', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_feuillus_hq.glb', foliage: true },

  // Pack Props Urbains HQ (props_v2/sanguinet_urban_props_v2.glb)
  { node: 'Gas_Pump', label: 'Pompe station-service 24/24', layer: 'mobilier', family: 'Pack Urbain HQ', packUrl: '/props_v2/sanguinet_urban_props_v2.glb' },
  { node: 'Gas_Guard_rail', label: 'Arceau protection pompe', layer: 'mobilier', family: 'Pack Urbain HQ', packUrl: '/props_v2/sanguinet_urban_props_v2.glb' },
  { node: 'FireExtinguisher', label: 'Extincteur station', layer: 'mobilier', family: 'Pack Urbain HQ', packUrl: '/props_v2/sanguinet_urban_props_v2.glb' },
  { node: 'Trash_Can', label: 'Poubelle métal (Pack HQ)', layer: 'mobilier', family: 'Pack Urbain HQ', packUrl: '/props_v2/sanguinet_urban_props_v2.glb' },
  { node: 'Trash_Bag', label: 'Sac poubelle', layer: 'details', family: 'Pack Urbain HQ', packUrl: '/props_v2/sanguinet_urban_props_v2.glb' },
  { node: 'Guardrail', label: 'Glissière routière (Pack HQ)', layer: 'voirie', family: 'Pack Urbain HQ', packUrl: '/props_v2/sanguinet_urban_props_v2.glb' },
  { node: 'Tent', label: 'Tente de bivouac', layer: 'details', family: 'Pack Urbain HQ', packUrl: '/props_v2/sanguinet_urban_props_v2.glb' },
  { node: 'IceBox', label: 'Glacière de plage', layer: 'details', family: 'Pack Urbain HQ', packUrl: '/props_v2/sanguinet_urban_props_v2.glb' },

  // Pack Maisons Landaises HQ (houses_v2/sanguinet_houses_lod1.glb)
  { houseIdx: 0, label: 'Villa Landaise Traditionnelle (R+0)', layer: 'batiments', family: 'Flotte Maisons Landaises HQ', packUrl: '/houses_v2/sanguinet_houses_lod1.glb' },
  { houseIdx: 1, label: 'Villa Côte d’Argent Contemporaine (R+0)', layer: 'batiments', family: 'Flotte Maisons Landaises HQ', packUrl: '/houses_v2/sanguinet_houses_lod1.glb' },
  { houseIdx: 2, label: 'Maison Forestière Pin des Landes (R+0)', layer: 'batiments', family: 'Flotte Maisons Landaises HQ', packUrl: '/houses_v2/sanguinet_houses_lod1.glb' },
  { houseIdx: 3, label: 'Maison de Bourg Landaise (R+1)', layer: 'batiments', family: 'Flotte Maisons Landaises HQ', packUrl: '/houses_v2/sanguinet_houses_lod1.glb' },
  { houseIdx: 4, label: 'Villa Arcachonnaise / Basque (R+1)', layer: 'batiments', family: 'Flotte Maisons Landaises HQ', packUrl: '/houses_v2/sanguinet_houses_lod1.glb' },
  { houseIdx: 5, label: 'Annexe / Garage / Cabanon Landais', layer: 'batiments', family: 'Flotte Maisons Landaises HQ', packUrl: '/houses_v2/sanguinet_houses_lod1.glb' },

  // Pack 03 Voirie · Routes & Trottoirs Modulaires HQ (props_v2/voirie_routes_hq.glb — 18 modules)
  { node: 'Road_01', label: 'Route droite asphaltée 01 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Road_02', label: 'Route marquée 02 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Road_04', label: 'Tronçon route 04 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Road_05', label: 'Carrefour / embranchement 05 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Road_06', label: 'Section chaussée 06 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_00', label: 'Dalle trottoir modulaire 00 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_01', label: 'Dalle trottoir modulaire 01 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_02', label: 'Dalle trottoir modulaire 02 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_03', label: 'Dalle trottoir modulaire 03 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_04', label: 'Dalle trottoir modulaire 04 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_05', label: 'Dalle trottoir modulaire 05 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_06', label: 'Dalle trottoir modulaire 06 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_07', label: 'Dalle trottoir modulaire 07 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_08', label: 'Dalle trottoir modulaire 08 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_09', label: 'Dalle trottoir modulaire 09 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_10', label: 'Dalle trottoir modulaire 10 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_11', label: 'Dalle trottoir modulaire 11 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },
  { node: 'Pavement_12', label: 'Dalle trottoir modulaire 12 (HQ)', layer: 'voirie', family: 'Routes & Trottoirs HQ', packUrl: '/props_v2/voirie_routes_hq.glb' },

  // Pack 05 Plantes & 06 Arbres · Forêt des Landes HQ (props_v2/arbres_foret_landes_hq.glb — 14 végétaux)
  { node: 'Landes_Feuillu_01', label: 'Grand feuillu forestier 01 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Landes_Feuillu_02', label: 'Grand feuillu forestier 02 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Landes_Feuillu_03', label: 'Jeune feuillu forestier 03 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Landes_Feuillu_04', label: 'Feuillu de lisière 04 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Landes_Feuillu_05', label: 'Chêne forestier large 05 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Landes_Feuillu_06', label: 'Grand arbre de futaie 06 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Landes_Feuillu_07', label: 'Feuillu étalé de clairière 07 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Landes_Pin_01', label: 'Pin forestier résineux 01 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Landes_Pin_02', label: 'Grand pin forestier 02 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Landes_Pin_03', label: 'Pin élancé de futaie 03 (HQ)', layer: 'arbres', family: 'Forêt des Landes HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Taillis_Forestier_A', label: 'Taillis forestier feuillu A (HQ)', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Taillis_Forestier_B', label: 'Taillis forestier dense B (HQ)', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Massif_SousBois_A', label: 'Massif de sous-bois A (HQ)', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },
  { node: 'Haie_SousBois_B', label: 'Haie basse de sous-bois B (HQ)', layer: 'plantes', family: 'Arbustes & Sous-bois HQ', packUrl: '/props_v2/arbres_foret_landes_hq.glb', foliage: true },

  // Pack 07 Détails · Camping, Bivouac & Bois Mort HQ (props_v2/details_camping_nature_hq.glb — 34 props)
  { node: 'Camp_Bonfire', label: 'Feu de camp & cercle de pierres (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_Lantern', label: 'Lanterne de bivouac (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_SleepingBag', label: 'Sac de couchage déployé (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_Cooker', label: 'Réchaud de camping (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_Bag', label: 'Sac de voyage / bivouac (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_Backpack_A', label: 'Sac à dos randonnée A (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_Backpack_B', label: 'Sac à dos randonnée B (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_Pan_A', label: 'Poêle de campement A (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_Pan_B', label: 'Poêle de campement B (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_ThermalBottle', label: 'Gourde thermos (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_IceBox_Cover', label: 'Couvercle de glacière (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_Bed_Folded', label: 'Lit de camp plié (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Camp_Shovel', label: 'Pelle de chantier / bivouac (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Woodcutter_Axe', label: 'Hache de bûcheron (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Firewood_Stack', label: 'Tas de bûches de chauffage (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Wood_Crate', label: 'Caisse en bois (HQ)', layer: 'details', family: 'Camping & Bivouac HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Station_Trash_Box', label: 'Carton de livraison (HQ)', layer: 'details', family: 'Pack Urbain HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Station_Trash_Pile', label: 'Tas de déchets / emballages (HQ)', layer: 'details', family: 'Pack Urbain HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Forest_Log_A', label: 'Tronc abattu forestier A (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Forest_Log_B', label: 'Tronc abattu forestier B (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Forest_Log_C', label: 'Grand tronc abattu C (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Forest_Log_Moss_A', label: 'Tronc couché moussu A (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Forest_Log_Moss_B', label: 'Grand tronc couché moussu B (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Forest_Stump_A', label: 'Large souche forestière A (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Forest_Stump_B', label: 'Souche coupée B (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Douglas_Log_01', label: 'Bois mort de Douglas 01 (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Douglas_Log_02', label: 'Bois mort de Douglas 02 (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Douglas_Log_03', label: 'Bois mort de Douglas 03 (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Spruce_Log_01', label: 'Bois mort d’épicéa 01 (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Spruce_Log_02', label: 'Bois mort d’épicéa 02 (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Spruce_Log_03', label: 'Bois mort d’épicéa 03 (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Pine_Log_01', label: 'Bois mort de pin sylvestre 01 (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Pine_Log_02', label: 'Bois mort de pin sylvestre 02 (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },
  { node: 'Pine_Log_03', label: 'Bois mort de pin sylvestre 03 (HQ)', layer: 'details', family: 'Bois Mort & Souches HQ', packUrl: '/props_v2/details_camping_nature_hq.glb' },

  // Pack 08 Mobilier · Éclairage, Signalisation & Mobilier Bois HQ (props_v2/mobilier_signalisation_hq.glb — 33 props)
  { node: 'Retro_Lamp_01', label: 'Plafonnier auvent 01 (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Retro_Lamp_02', label: 'Plafonnier auvent double 02 (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Retro_Lamp_03', label: 'Plafonnier auvent 03 (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Flag_Red', label: 'Oriflamme / drapeau rouge (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Flag_Yellow', label: 'Oriflamme / drapeau jaune (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Flag_Black', label: 'Oriflamme / drapeau noir (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Light_Sign', label: 'Enseigne lumineuse sur mât (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Number_Sign', label: 'Totem tarifaire station (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Gas_Pilar', label: 'Pilier métallique d’auvent (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Gas_Pump_Base', label: 'Îlot béton pompe carburant (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Gas_Pump_Handler', label: 'Pistolet distributeur carburant (HQ)', layer: 'mobilier', family: 'Éclairage & Station HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Tower_01', label: 'Portique / pylône routier (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Sign_01', label: 'Panneau routier 01 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Sign_02', label: 'Panneau routier 02 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Sign_03', label: 'Panneau routier 03 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Sign_04', label: 'Panneau routier 04 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Sign_05', label: 'Panneau routier 05 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Sign_06', label: 'Panneau routier 06 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Sign_07', label: 'Panneau routier 07 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Sign_08', label: 'Panneau routier 08 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Road_Sign_09', label: 'Panneau routier 09 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Station_Sign_01', label: 'Panneau parking / service 01 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Station_Sign_02', label: 'Panneau parking / service 02 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Station_Sign_03', label: 'Panneau parking / service 03 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Station_Sign_04', label: 'Panneau parking / service 04 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Station_Sign_05', label: 'Panneau parking / service 05 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Station_Sign_06', label: 'Panneau parking / service 06 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Station_Sign_07', label: 'Panneau parking / service 07 (HQ)', layer: 'mobilier', family: 'Signalisation Routière HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Wood_Table_Small', label: 'Table basse rustique bois (HQ)', layer: 'mobilier', family: 'Mobilier Bois & Refuge HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Wood_Table_Long', label: 'Grande table banquet bois (HQ)', layer: 'mobilier', family: 'Mobilier Bois & Refuge HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Wood_Chair', label: 'Chaise bois à dossier (HQ)', layer: 'mobilier', family: 'Mobilier Bois & Refuge HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Wood_Stool', label: 'Tabouret bois rond (HQ)', layer: 'mobilier', family: 'Mobilier Bois & Refuge HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },
  { node: 'Camp_Stove_Iron', label: 'Poêle fonte de refuge (HQ)', layer: 'mobilier', family: 'Mobilier Bois & Refuge HQ', packUrl: '/props_v2/mobilier_signalisation_hq.glb' },

  // Pack 09 Bâtiments · Kit Commerce, Chalet & Mirador HQ (props_v2/batiments_station_chalets_hq.glb — 18 éléments)
  { node: 'Chalet_Bois_Forestier', label: 'Halle / pavillon bois forestier (HQ)', layer: 'batiments', family: 'Chalets & Refuges HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Mirador_Tour_Bois', label: 'Tour de guet forestière bois (HQ)', layer: 'batiments', family: 'Chalets & Refuges HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Door_A', label: 'Module porte commerce A (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Door_B', label: 'Module porte commerce B (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Window_A', label: 'Module vitrine 4×3 m A (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Window_B', label: 'Module vitrine 4×3 m B (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Wall_2x3', label: 'Module mur 2×3 m (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Wall_4x3_A', label: 'Module mur 4×3 m A (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Wall_4x3_B', label: 'Module mur 4×3 m B (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Pillar', label: 'Pilier d’angle commerce (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Roof_Base_Center', label: 'Corniche toiture centre (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Roof_Base_Corner', label: 'Corniche toiture angle (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Roof_Center', label: 'Pan toiture commerce centre (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Roof_Corner', label: 'Pan toiture commerce angle (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Store_Roof_Top', label: 'Faîtage toiture commerce (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Canopy_Roof_Center', label: 'Module auvent station centre (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Canopy_Roof_Edge', label: 'Module auvent station bord (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },
  { node: 'Canopy_Roof_Corner', label: 'Module auvent station angle (HQ)', layer: 'batiments', family: 'Kit Commerce Modulaire HQ', packUrl: '/props_v2/batiments_station_chalets_hq.glb' },

  // Pack 09 Bâtiments · Cabanons & Cottages de Camping Landais HQ (props_v2/cabanons_camping_landes_hq.glb — 5 archétypes)
  { node: 'Cabanon_Bois_Landais', label: 'Cabanon / chalet pin des Landes (HQ)', layer: 'batiments', family: 'Cabanons & Cottages HQ', packUrl: '/props_v2/cabanons_camping_landes_hq.glb' },
  { node: 'Cottage_Oceane_Terrasse', label: 'Cabane Océane terrasse bois (HQ)', layer: 'batiments', family: 'Cabanons & Cottages HQ', packUrl: '/props_v2/cabanons_camping_landes_hq.glb' },
  { node: 'Paillote_Chaume_Landaise', label: 'Cottage Paillote toit de chaume (HQ)', layer: 'batiments', family: 'Cabanons & Cottages HQ', packUrl: '/props_v2/cabanons_camping_landes_hq.glb' },
  { node: 'Cottage_Premium_Solaire', label: 'Cottage Premium bois brûlé & solaire (HQ)', layer: 'batiments', family: 'Cabanons & Cottages HQ', packUrl: '/props_v2/cabanons_camping_landes_hq.glb' },
  { node: 'Cabanon_Rangement_Bois', label: 'Cabanon de jardin en pin (HQ)', layer: 'batiments', family: 'Cabanons & Cottages HQ', packUrl: '/props_v2/cabanons_camping_landes_hq.glb' },

  // Pack 10 Vie · Véhicules Rétro HQ (props_v2/vehicules_retro_hq.glb — 2 véhicules)
  { node: 'Retro_Sedan', label: 'Berline rétro forestière (HQ)', layer: 'vie', family: 'Voitures Blender HQ', packUrl: '/props_v2/vehicules_retro_hq.glb' },
  { node: 'Retro_Patrol', label: 'Véhicule patrouille rétro (HQ)', layer: 'vie', family: 'Voitures Blender HQ', packUrl: '/props_v2/vehicules_retro_hq.glb' },
];

const SKIP_STANDALONE = new Set([
  'props_v2/sanguinet_foliage_v2.glb',
  'props_v2/sanguinet_urban_props_v2.glb',
  'props_v2/arbres_foret_ete_hq.glb',
  'props_v2/arbres_foret_automne_hq.glb',
  'props_v2/arbres_coniferes_hq.glb',
  'props_v2/arbres_feuillus_hq.glb',
  'props_v2/herbes_prairie_4k_hq.glb',
  'props_v2/herbes_landes_hq.glb',
  'props_v2/rochers_berges_hq.glb',
  'props_v2/rochers_moussus_hq.glb',
  'props_v2/voirie_routes_hq.glb',
  'props_v2/mobilier_signalisation_hq.glb',
  'props_v2/details_camping_nature_hq.glb',
  'props_v2/batiments_station_chalets_hq.glb',
  'props_v2/cabanons_camping_landes_hq.glb',
  'props_v2/arbres_foret_landes_hq.glb',
  'props_v2/vehicules_retro_hq.glb',
  'props_v2/sanguinet_decor_pack.glb',
  'houses_v2/sanguinet_houses_lod1.glb',
  'models/sanguinet_cars_lod1.glb',
  'cars_v2/sanguinet_cars_lod1.glb',
  'models/port_beaurivage.glb', // ancien monolithe 5,5 Mo remplacé par port_beaurivage_port + port_beaurivage_veg
  // Anciens arbres low-poly (remplacés dans la bibliothèque par les 70 arbres réalistes HQ)
  'models/chene_lod0.glb', 'models/chene_lod1.glb',
  'models/pin_maritime_a_lod0.glb', 'models/pin_maritime_a_lod1.glb',
  'models/pin_maritime_b_lod0.glb', 'models/pin_maritime_b_lod1.glb',
  'models/pin_maritime_c_lod0.glb', 'models/pin_maritime_c_lod1.glb',
  'models/peuplier_ete_lod0.glb', 'models/peuplier_ete_lod1.glb',
  'models/peuplier_hiver_lod0.glb', 'models/peuplier_hiver_lod1.glb',
  // Anciennes variantes LOD1 voitures non purgées de KHR_materials_transmission (les LOD0 HQ restent cataloguées)
  'models/explorer_car_lod1.glb',
  'models/car_ferrari_testarossa_lod1.glb',
  'models/explorer_roadster_lod1.glb',
  'models/car_mercedes_w202_lod1.glb',
  'models/car_sanguinet_cabrio_lod1.glb',
]);

// Scanner tous les GLB autonomes et grouper les variantes _lod1/_lod2 avec leur base
const allFiles = [
  ...walkGlbs(path.join(PUB, 'models'), 'models'),
  ...walkGlbs(path.join(PUB, 'props_v2'), 'props_v2'),
];

const grouped = new Map();
for (const file of allFiles) {
  if (SKIP_STANDALONE.has(file.rel)) continue;
  // Exclure modèles intermédiaires non publiés (models/sherlock/, models/bateaux/)
  if (file.rel.startsWith('models/sherlock/') || file.rel.startsWith('models/bateaux/')) continue;

  const dir = path.posix.dirname(file.rel);
  const baseName = path.posix.basename(file.rel, '.glb');
  const lodMatch = baseName.match(/^(.*)_lod([0-9])$/i);
  const stem = lodMatch ? lodMatch[1] : baseName;
  const lodLevel = lodMatch ? Number(lodMatch[2]) : 0;
  const key = `${dir}/${stem}`;

  let entry = grouped.get(key);
  if (!entry) {
    entry = { key, dir, stem, lods: {} };
    grouped.set(key, entry);
  }
  entry.lods[lodLevel] = { url: `/${file.rel}`, bytes: file.bytes };
}

const items = [];

// 1. Ajouter tous les modèles GLB autonomes (LOD0 prioritaire)
for (const g of grouped.values()) {
  const bestLod = g.lods[0] ? 0 : Math.min(...Object.keys(g.lods).map(Number));
  const main = g.lods[bestLod];
  const isSangDecor = g.dir === 'models/sanguinet';
  const sangMeta = isSangDecor ? sangMetaMap.get(g.stem) : null;
  const cls = classifyAsset(`${g.dir}/${g.stem}.glb`, g.stem);

  const lodUrls = {};
  for (const [lvl, info] of Object.entries(g.lods)) {
    lodUrls[`lod${lvl}`] = { url: info.url, kb: Number((info.bytes / 1024).toFixed(1)) };
  }

  items.push({
    id: `${g.dir.replace(/\//g, '_')}_${g.stem}`,
    stem: g.stem,
    label: sangMeta?.label || prettifyName(g.stem),
    layer: cls.layer,
    family: cls.family,
    source: isSangDecor ? 'sanguinetDecor' : 'glb',
    decorId: isSangDecor ? g.stem : undefined,
    url: main.url,
    kb: Number((main.bytes / 1024).toFixed(1)),
    lods: lodUrls,
    placeable: cls.placeable,
    animated: /_anim$/i.test(g.stem),
    note: sangMeta?.note || undefined,
    dimensions_m: sangMeta?.dimensions_m || undefined,
    triangles: sangMeta?.triangles || undefined,
  });
}

// 2. Ajouter tous les archétypes individuels des 3 packs HQ
for (const p of PACK_ARCHETYPES) {
  const isHouse = typeof p.houseIdx === 'number';
  const packFile = path.join(PUB, p.packUrl.replace(/^\//, ''));
  const packBytes = fs.existsSync(packFile) ? fs.statSync(packFile).size : 0;
  items.push({
    id: isHouse ? `pack_house_${p.houseIdx}` : `pack_${p.node.toLowerCase()}`,
    stem: isHouse ? `House_${p.houseIdx}` : p.node,
    label: p.label,
    layer: p.layer,
    family: p.family,
    source: isHouse ? 'house' : 'pack',
    packUrl: p.packUrl,
    nodeName: p.node,
    houseIdx: p.houseIdx,
    foliage: Boolean(p.foliage),
    naturalFoliage: Boolean(p.naturalFoliage),
    url: p.packUrl,
    kb: Number((packBytes / 1024).toFixed(1)),
    lods: { lod0: { url: p.packUrl, kb: Number((packBytes / 1024).toFixed(1)) } },
    placeable: true,
    animated: false,
  });
}

const LAYER_ORDER = ['voirie', 'herbe', 'plantes', 'arbres', 'details', 'mobilier', 'batiments', 'vie'];
items.sort((a, b) => {
  const la = LAYER_ORDER.indexOf(a.layer);
  const lb = LAYER_ORDER.indexOf(b.layer);
  if (la !== lb) return la - lb;
  return a.label.localeCompare(b.label, 'fr');
});

const byLayer = {};
for (const it of items) byLayer[it.layer] = (byLayer[it.layer] || 0) + 1;

const manifest = {
  generatedAt: new Date().toISOString(),
  totalCount: items.length,
  byLayer,
  items,
};

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, JSON.stringify(manifest, null, 2), 'utf8');
console.log(`[Bibliothèque Sanguinet] ${items.length} assets uniques catalogués -> ${path.relative(ROOT, OUT_FILE)}`);
console.log('Répartition par calque :', byLayer);
