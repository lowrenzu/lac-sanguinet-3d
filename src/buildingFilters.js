// Filtres légers d'emprises IGN remplacées par des modules 3D HD (chargés en différé sur index.html
// pour alléger le bundle initial et accélérer le premier rendu).

export const MUSEE_LAC_POS = { x: 4973.3, z: -212.8, yaw: Math.atan2(0.5221, 0.8526) };
export const LE_SHERLOCK_POS = { x: 4807.40, z: -122.76, yaw: -2.30432 };
export const PHARMACIE_POS = { x: 4944.0, z: -344.3, yaw: -1.039 };
export const RUE_EGLISE_CENTER = { x: 5040, z: -415 };
export const SANGUINET_VILLE_CENTER = { x: 4740, z: -175 };
export const SANGUINET_LAKESIDE_CENTER = { x: 4300, z: -820 };

export const isReplacedBuilding = b => b[0] === 42440 && b[1] === -2824;
export const isCatonKioskBuilding = b => b[0] === 48838 && b[1] === -14567;
export const isMuseeDuLacBuilding = b => b[0] === 49733 && b[1] === -2128;

const CAFE_KEYS = new Set(['49584,-3064', '49672,-3060']);
export const isCafeDuLacBuilding = b => CAFE_KEYS.has(`${b[0]},${b[1]}`);

const CLUB_KEYS = new Set(['27540,-50', '42444,-5271', '48573,-15030']);
export const isNauticalClubBuilding = b => CLUB_KEYS.has(`${b[0]},${b[1]}`);

const CENTER_KEYS = new Set([
  '51295,-4867', '49054,-3282', '49318,-2955', '49453,-3396',
  '49952,-3378', '49716,-3183', '49698,-2863',
]);
export const isSanguinetCenterBuilding = b => CENTER_KEYS.has(`${b[0]},${b[1]}`);

export const isOreadesBuilding = b => {
  const x = b[0] * 0.1;
  const z = b[1] * 0.1;
  return x >= 4615 && x <= 5020 && z >= -1880 && z <= -1625;
};

const RUE_GRANDS_LACS_KEYS = new Set([
  '48633,-2322', '48550,-2211', '48083,-1682', '47992,-1572', '47851,-1383',
  '47711,-1236', '47667,-1173', '47507,-1086', '47158,-1012', '47097,-721',
  '47090,-455', '46821,-237', '47714,-1662', '48948,-2168', '48862,-2017',
  '48784,-1868', '48962,-2002', '49178,-1901', '49085,-1692', '48864,-1626',
  '48666,-1125', '48089,-1154', '48153,-1040', '48204,-984', '48256,-929',
  '47925,-1003', '47834,-891', '47623,-656', '47524,-534', '47222,-183',
  '47262,-309', '47369,-238', '47708,-55',
]);
export const isRueGrandsLacsBuilding = b => RUE_GRANDS_LACS_KEYS.has(`${b[0]},${b[1]}`);

const EXTRA_CENTER_KEYS = new Set(['49390,-3552', '49182,-3807', '49187,-3828']);
export const isExtraCenterBuilding = b => EXTRA_CENTER_KEYS.has(`${b[0]},${b[1]}`);

const RUE_EGLISE_KEYS = new Set([
  '49733,-3629', '49942,-3847', '50086,-4009', '50223,-4142', '50373,-4272',
  '50570,-4491', '50882,-4777', '50980,-4952',
  '49952,-3378', '50014,-3463', '50212,-3571', '50440,-3746', '50626,-3945',
  '50991,-4365', '51348,-4552', '48151,-3143',
  '50330,-2641', '50220,-2673', '50440,-2608',
  '50391,-2838', '50281,-2871', '50501,-2806',
  '50888,-2610', '50778,-2642', '50998,-2577',
  '50809,-2849', '50699,-2882', '50920,-2817',
  '50602,-2290', '50492,-2322', '50712,-2257',
  '50967,-2371', '50857,-2403', '51077,-2338',
]);
export const isRueEgliseBuilding = b => RUE_EGLISE_KEYS.has(`${b[0]},${b[1]}`);

const VILLE_KEYS = new Set([
  '45683,-1017', '45312,-1372', '48619,-2679', '48453,-2525',
  '48140,-2108', '49682,-1534', '46808,-641',
]);
export const isSanguinetVilleBuilding = b => VILLE_KEYS.has(`${b[0]},${b[1]}`);

const LAKESIDE_KEYS = new Set([
  '48838,-14567', '42688,-6109', '42847,-5929', '50296,-6721', '26964,-243',
]);
export const isSanguinetLakesideBuilding = b => LAKESIDE_KEYS.has(`${b[0]},${b[1]}`);

const PLACE_MAIRIE_KEYS = new Set([
  '49533,-3912', '49507,-3956', '49650,-4025',
  '49789,-2758', '49855,-3075', '49904,-3017',
  '49987,-2839', '50016,-2757', '49861,-2574',
]);
export const isPlaceMairieBuilding = b => PLACE_MAIRIE_KEYS.has(`${b[0]},${b[1]}`);
