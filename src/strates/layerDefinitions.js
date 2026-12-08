// Définitions pures des 10 calques / strates de l'application « Strates 3D · Lac & Sanguinet »
// (sans dépendance DOM/Three.js afin de rester testable unitairement sous Node).

export const STRATE_LAYERS = [
  {
    id: 'sol',
    order: 1,
    code: '01',
    label: 'Sol, Relief & Bathymétrie',
    shortLabel: 'Sol',
    description: 'MNT IGN LiDAR HD, bathymétrie 5 m/10 m, orthophotos IGN et tuiles PBR.',
    accent: '#c9a66b',
    editable: false,
    defaultVisible: true,
    explodeStep: 0,
  },
  {
    id: 'eau',
    order: 2,
    code: '02',
    label: 'Eau & Niveau du Lac',
    shortLabel: 'Eau',
    description: 'Surface animée du lac de Cazaux-Sanguinet et réglage du niveau NGF.',
    accent: '#59b5e6',
    editable: false,
    defaultVisible: true,
    explodeStep: 0.6,
  },
  {
    id: 'voirie',
    order: 3,
    code: '03',
    label: 'Voirie, Routes & Parcelles',
    shortLabel: 'Voirie',
    description: 'Routes, pistes cyclables, trottoirs, bordures béton et enrobés des quartiers.',
    accent: '#98a6b8',
    editable: true,
    defaultVisible: true,
    explodeStep: 1.4,
  },
  {
    id: 'herbe',
    order: 4,
    code: '04',
    label: 'Herbe & Prairies',
    shortLabel: 'Herbe',
    description: 'Prairies 3D animées au vent et touffes Blender HQ (graminées, trèfles, oyats).',
    accent: '#82c86b',
    editable: true,
    defaultVisible: true,
    explodeStep: 2.3,
  },
  {
    id: 'plantes',
    order: 5,
    code: '05',
    label: 'Plantes, Fleurs & Roselières',
    shortLabel: 'Plantes',
    description: 'Buissons, fougères aigles, bruyère, quenouilles et flore lacustre HQ.',
    accent: '#56c293',
    editable: true,
    defaultVisible: true,
    explodeStep: 3.2,
  },
  {
    id: 'arbres',
    order: 6,
    code: '06',
    label: 'Arbres & Forêt des Landes',
    shortLabel: 'Arbres',
    description: 'Pins maritimes et sylvestres, chênes, peupliers et boisements LiDAR/OSM HQ.',
    accent: '#3da873',
    editable: true,
    defaultVisible: true,
    explodeStep: 4.3,
  },
  {
    id: 'details',
    order: 7,
    code: '07',
    label: 'Détails, Plages & Nautisme',
    shortLabel: 'Détails',
    description: 'Rochers 4K Blender Cycles, souches, pontons, bouées, parasols et pirogues.',
    accent: '#d69e63',
    editable: true,
    defaultVisible: true,
    explodeStep: 5.5,
  },
  {
    id: 'mobilier',
    order: 8,
    code: '08',
    label: 'Mobilier Urbain & Signalisation',
    shortLabel: 'Mobilier',
    description: 'Kit voirie Sanguinet v2 (lampadaires, bancs, jardinières, panneaux) et 3DStreet.',
    accent: '#e0b35c',
    editable: true,
    defaultVisible: true,
    explodeStep: 6.7,
  },
  {
    id: 'batiments',
    order: 9,
    code: '09',
    label: 'Maisons, Quartiers & Bâtiments HQ',
    shortLabel: 'Bâtiments',
    description: 'Monuments HD, commerces, 8 quartiers Blender HQ et flotte de maisons landaises.',
    accent: '#e2886f',
    editable: true,
    defaultVisible: true,
    explodeStep: 8.1,
  },
  {
    id: 'vie',
    order: 10,
    code: '10',
    label: 'Vie, Véhicules & Bateaux HQ',
    shortLabel: 'Vie',
    description: 'Voitures Blender HQ, bateaux de plaisance, piétons et cyclistes animés.',
    accent: '#a795f0',
    editable: true,
    defaultVisible: true,
    explodeStep: 9.4,
  },
];

export const STRATE_IDS = STRATE_LAYERS.map(l => l.id);
export const STRATE_BY_ID = Object.fromEntries(STRATE_LAYERS.map(l => [l.id, l]));

export const STRATE_PRESETS = [
  {
    id: 'complet',
    label: 'Territoire complet',
    visible: STRATE_IDS,
    explode: 0,
  },
  {
    id: 'sol_seul',
    label: 'Socle nu',
    visible: ['sol', 'eau'],
    explode: 0,
  },
  {
    id: 'arbres_seuls',
    label: 'Arbres seuls',
    visible: ['arbres'],
    explode: 0,
  },
  {
    id: 'nature',
    label: 'Nature & Végétation',
    visible: ['sol', 'eau', 'herbe', 'plantes', 'arbres', 'details'],
    explode: 0,
  },
  {
    id: 'urbain',
    label: 'Bourg & Voirie',
    visible: ['sol', 'eau', 'voirie', 'mobilier', 'batiments', 'vie'],
    explode: 0,
  },
  {
    id: 'eclate',
    label: 'Coupe éclatée',
    visible: ['sol', 'eau', 'voirie', 'herbe', 'plantes', 'arbres', 'mobilier', 'batiments'],
    explode: 12,
  },
];

// Vues caméras double échelle (coordonnées monde IGN / lake.json : 1 unité = 1 m)
export const STRATE_CAMERAS = [
  {
    id: 'bourg',
    label: 'Cœur de bourg',
    subtitle: 'Place de la Mairie · Pharmacie · D652',
    pos: [4848, 86, -425],
    target: [4938, 6, -310],
  },
  {
    id: 'lac',
    label: 'Vue du lac',
    subtitle: 'Panorama Cazaux-Sanguinet complet',
    pos: [2650, 1480, -3450],
    target: [3420, 0, -950],
  },
  {
    id: 'eglise',
    label: 'Église & Rue du Lac',
    subtitle: 'Église Saint-Sauveur · Descente Beaurivage',
    pos: [5215, 62, -595],
    target: [5118, 8, -468],
  },
  {
    id: 'beaurivage',
    label: 'Port de Beaurivage',
    subtitle: 'Port HQ · Rives & végétation riveraine',
    pos: [4795, 78, -985],
    target: [4985, 2, -755],
  },
  {
    id: 'caton',
    label: 'Plage de Caton',
    subtitle: 'Sable · Roselières · Poste de secours',
    pos: [4610, 74, -1625],
    target: [4855, 2, -1420],
  },
  {
    id: 'grands_lacs',
    label: 'Av. des Grands Lacs',
    subtitle: 'Intermarché SUPER · Commerces · Le Sherlock',
    pos: [4465, 92, -255],
    target: [4695, 7, -125],
  },
  {
    id: 'pavillon',
    label: 'Quartier Pavillon',
    subtitle: 'Villas bord de lac & pinède',
    pos: [4010, 118, -1040],
    target: [4250, 4, -710],
  },
];

// Règles de routage fin pour ventiler les sous-meshes d'un GLB complexe (quartier, rue, port)
// dans le calque sémantique exact sans dupliquer la géométrie.
const RE_TREE = /(pine|pin_maritime|scoth_pine|oak|chene|peuplier|poplar|tree|arbre|trunk|tronc|bark|ecorce|crown|houppier|hornbeam|hazel|plane_tree|locust|canopy)/i;
const RE_PLANT = /(bush|buisson|hedge|haie|scrub|thicket|fern|fougere|cattail|roseau|reed|clover|ajonc|bruyere|shrub|lierre|massif|flower|fleur|jardiniere_veg|plant)/i;
const RE_GRASS = /(^grass\b|meadow|pelouse|lawn|turf|herbe|prairie|gazon|oyat|dune_grass)/i;
const RE_VOIRIE = /(asphalt|enrobe|tarmac|road|route|chaussee|pavers|pave|cobble|sidewalk|trottoir|kerb|bordure|curb|marking|marquage|road_paint|line_paint|crosswalk|passage_pieton|parking|gravel|gravier|roundabout|rond_point|ground|sol_rue|path|chemin|cycle)/i;
const RE_MOBILIER = /(lamp|lampadaire|street_light|bench|banc|bin|poubelle|trash|bollard|borne|barrier|barriere|sign|panneau|shelter|abribus|jardiniere|planter|pole|poteau|fence|cloture|rail|guardrail|rack|velos|totem|fuel|pump|pompe|hydrant|fountain|fontaine|monument)/i;
const RE_DETAILS = /(rock|rocher|boulder|stump|souche|driftwood|pontoon|ponton|pier|quai|dock|buoy|bouee|umbrella|parasol|transat|towel|serviette|volley|ganivelle|piquet|pile|pieu|beach_prop|tent|tente|cooler|glaciere|enrochement|digue)/i;
const RE_VIE = /(car_|voiture|vehicle|vehicule|boat|bateau|pedalo|pirogue|cyclist|pedestrian|pieton|stroller|bike|velo|trailer|remorque)/i;
const RE_BUILDING = /(wall|mur|facade|roof|toit|tuile|glass|vitr|window|fenetre|shutter|volet|door|porte|chimney|cheminee|plinth|soubassement|building|batiment|house|maison|villa|eglise|mairie|musee|pharmacie|sherlock|intermarche|commerce|garage|balcon|trim|fascia|gutter)/i;

/**
 * Classe un sous-mesh (par nom de mesh + nom de matériau + éventuel nom d'ancêtre)
 * dans l'un des 10 calques de l'application.
 */
export function classifyMeshToLayer(meshName = '', materialName = '', fallbackLayer = 'batiments') {
  const tag = `${meshName || ''} ${materialName || ''}`.trim();
  if (!tag) return fallbackLayer;

  // Priorité 1 : éléments dynamiques / vie
  if (RE_VIE.test(tag)) return 'vie';
  // Priorité 2 : mobilier urbain & signalisation
  if (RE_MOBILIER.test(tag)) return 'mobilier';
  // Priorité 3 : arbres vs plantes vs herbe (attention : éviter que « pine_humus » sol tombe en arbre)
  if (RE_TREE.test(tag) && !/(humus|ground|sol)/i.test(tag)) return 'arbres';
  if (RE_PLANT.test(tag)) return 'plantes';
  if (RE_GRASS.test(tag) && !/deadgrass_ground/i.test(tag)) return 'herbe';
  // Priorité 4 : détails nautiques / rochers / plage
  if (RE_DETAILS.test(tag)) return 'details';
  // Priorité 5 : voirie / surfaces au sol des rues & quartiers
  if (RE_VOIRIE.test(tag)) return 'voirie';
  // Priorité 6 : bâti explicite
  if (RE_BUILDING.test(tag)) return 'batiments';

  return fallbackLayer;
}
