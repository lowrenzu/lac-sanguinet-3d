// Point d'entrée asynchrone du moteur WebGPU + TSL pour Lac de Cazaux-Sanguinet 3D.
// Importé dynamiquement depuis `src/main.js` afin de garder `three-webgpu` hors du bundle initial WebGL2/jeu/musée.
import * as THREE from 'three/webgpu';

export { createGroundMaterialTSL, createLakebedMaterialTSL } from './lakeTerrainTSL.js';
export { createLakeWaterMaterialTSL } from './lakeWaterTSL.js';
export { createEnvironmentTSL } from './lakeEnvironmentTSL.js';
export { createLakePostTSL } from './lakePostTSL.js';
export { createDecorNodeMaterials, getSharedDecorNodeMats, upgradeDecorMeshesToTSL, withRestoredStdMaterials } from './decorTriplanarTSL.js';
export {
  createIgnBuildingsMaterialTSL,
  createGrassNodeMaterialTSL,
  createRoadSignMaterialTSL,
  enhanceRoofMaterialTSL,
  addCityWindTSL,
  createWorldPbrGroundMaterialTSL,
  createBeaurivageGroundMaterialTSL,
} from './lakeSceneUpgradeTSL.js';

export async function createWebgpuRenderer({
  antialias = true,
  powerPreference = 'high-performance',
} = {}) {
  const renderer = new THREE.WebGPURenderer({ antialias, powerPreference });
  await renderer.init();
  return {
    renderer,
    isWebGPU: Boolean(renderer.backend?.isWebGPUBackend),
  };
}
