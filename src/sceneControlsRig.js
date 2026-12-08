// Contrôles caméra & scène unifiés (threejs-scenes + threejs-controls) :
// - Bornage souple de translation horizontal sur MapControls (décalage solidaire cible + caméra)
// - Plancher caméra adaptatif au relief réel IGN (dunes +25..45 m protégées, vues rasantes port autorisées)
// - Vitesse clavier proportionnelle à la distance caméra → cible
// - Densité FogExp2 adaptative à l'altitude et à la projection OrthographicCamera
import * as THREE from 'three';

/**
 * Contraint la cible Orbit/MapControls dans un rectangle [minX..maxX, minZ..maxZ]
 * tout en décalant la caméra exactement du même delta (zéro saut d'angle ni de zoom).
 */
export function clampControlTargetBounds(controls, camera, bounds) {
  if (!controls?.target || !camera?.position || !bounds) return false;
  const { minX, maxX, minZ, maxZ } = bounds;
  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) {
    return false;
  }
  const cx = THREE.MathUtils.clamp(controls.target.x, minX, maxX);
  const cz = THREE.MathUtils.clamp(controls.target.z, minZ, maxZ);
  const dx = cx - controls.target.x;
  const dz = cz - controls.target.z;
  if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) return false;
  controls.target.x = cx;
  controls.target.z = cz;
  camera.position.x += dx;
  camera.position.z += dz;
  return true;
}

/**
 * Calcule l'altitude minimale sûre de la caméra au-dessus de l'eau et du relief réel IGN.
 */
export function computeTerrainCameraFloorY(x, z, {
  sampleSurfaceYAt = null,
  getWaterY = () => 0,
  waterClearance = 3.0,
  landClearance = 2.5,
} = {}) {
  const waterY = typeof getWaterY === 'function' ? (getWaterY() ?? 0) : 0;
  const rawSurf = typeof sampleSurfaceYAt === 'function' ? sampleSurfaceYAt(x, z) : waterY;
  const surfY = Number.isFinite(rawSurf) ? rawSurf : waterY;
  return Math.max(waterY + waterClearance, surfY + landClearance);
}

/**
 * Adapte la vitesse de pan clavier à la distance caméra → cible pour un pilotage naturel à toute échelle.
 */
export function computeAdaptiveKeyPanSpeed(camDist, { minSpeed = 4, maxSpeed = 65 } = {}) {
  const d = Number(camDist) || 0;
  return THREE.MathUtils.clamp(d * 0.045, minSpeed, maxSpeed);
}

/**
 * Module la densité de FogExp2 selon l'altitude, le mode OrthographicCamera et le mode Lac seul.
 */
export function computeAdaptiveFogDensity(baseDensity, {
  camY = 50,
  isOrtho = false,
  isLakeOnly = false,
} = {}) {
  const base = Number(baseDensity) || 0;
  if (isLakeOnly || base <= 0) return 0;
  const y = Math.max(0, Number(camY) || 0);
  // Léger renfort atmosphérique près de l'horizon (+12 % sous 120 m, neutre dès 260 m)
  const grazeBoost = 1 + 0.12 * (1 - THREE.MathUtils.smoothstep(y, 120, 260));
  // Allègement progressif à très haute altitude (> 2 500 m) pour garder la carte lisible
  const highEase = 1 - 0.62 * THREE.MathUtils.smoothstep(y, 2500, 9500);
  const orthoScale = isOrtho ? 0.32 : 1.0;
  return base * grazeBoost * highEase * orthoScale;
}
