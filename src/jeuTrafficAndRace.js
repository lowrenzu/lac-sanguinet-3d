// Living Sanguinet Drive 3D:
// 1. AI Traffic Cars gliding along Sanguinet's real road polylines (right-hand lane,
//    player yield braking, soft collision bounce, night headlights/taillights, radar feed).
// 2. GTA-style 7-Checkpoint Time-Trial Race ("Tour de Sanguinet") with glowing beacon,
//    pulsing ground ring, floating 3D GPS arrow above player car, and localStorage best time.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadNormalizedGLB, paintVehicleGLB } from './explorerVehicles.js';

const AI_GLB_SPECS = [
    { file: './models/car_ferrari_testarossa.glb', len: 4.45, facePlusZ: true },
    { file: './models/car_golf_r32.glb', len: 4.15, facePlusZ: true },
    { file: './models/explorer_car.glb', len: 4.48, facePlusZ: true },
    { file: './models/explorer_van.glb', len: 5.20, facePlusZ: true },
    { file: './models/car_mercedes_w202.glb', len: 4.49, facePlusZ: true },
    { file: './models/car_ferrari_308.glb', len: 4.23, facePlusZ: true },
    { file: './models/car_aston_vanquish.glb', len: 4.68, facePlusZ: true },
];

const AI_CAR_COLORS = [
    0xf4f5f7, // Blanc Perle
    0x274060, // Bleu Landes
    0x8f1d2c, // Bordeaux
    0x4d555e, // Gris Anthracite
    0x2f5a44, // Vert Pin
    0xd8c3a5, // Sable
    0x1b263b, // Bleu Nuit
    0xb5651d, // Ocre Cuivré
    0x6b7280, // Acier
    0x2a6f97, // Bleu Océan
];

function computePathMetrics(pts) {
    const cum = new Float32Array(pts.length);
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
        const dx = pts[i][0] - pts[i - 1][0];
        const dz = pts[i][1] - pts[i - 1][1];
        total += Math.hypot(dx, dz);
        cum[i] = total;
    }
    return { pts, cum, total };
}

function samplePolyline(metric, dist, out) {
    const { pts, cum, total } = metric;
    const d = Math.max(0, Math.min(total, dist));
    let lo = 0;
    let hi = pts.length - 1;
    while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= d) lo = mid;
        else hi = mid;
    }
    const segLen = Math.max(1e-4, cum[lo + 1] - cum[lo]);
    const t = (d - cum[lo]) / segLen;
    const x0 = pts[lo][0];
    const z0 = pts[lo][1];
    const x1 = pts[lo + 1][0];
    const z1 = pts[lo + 1][1];
    out.x = x0 + (x1 - x0) * t;
    out.z = z0 + (z1 - z0) * t;
    out.fx = (x1 - x0) / segLen;
    out.fz = (z1 - z0) / segLen;
}

export function createAiTraffic(scene, { roadPaths = [], sampleGroundYAt, maxCars = 16 }) {
    const group = new THREE.Group();
    group.name = 'ai-traffic';
    scene.add(group);

    // Filter meaningful drivable roads inside Sanguinet
    const metrics = [];
    for (let i = 0; i < roadPaths.length; i++) {
        const p = roadPaths[i];
        if (!p || p.length < 2) continue;
        const m = computePathMetrics(p);
        if (m.total >= 95) metrics.push(m);
    }
    metrics.sort((a, b) => b.total - a.total);

    // 3 silhouettes sculptées (Berline, Citadine, SUV) extrudées avec biseaux + vernis clearcoat (0 allocation/frame)
    function makeProfileGeo(pts2d, width) {
        const sh = new THREE.Shape();
        sh.moveTo(pts2d[0][0], pts2d[0][1]);
        for (let i = 1; i < pts2d.length; i++) sh.lineTo(pts2d[i][0], pts2d[i][1]);
        sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, {
            depth: width,
            bevelEnabled: true,
            bevelThickness: 0.08,
            bevelSize: 0.06,
            bevelSegments: 2,
            curveSegments: 2,
        });
        // Extrude est dans le plan XY (X = longueur Z voiture, Y = hauteur), extrudé selon Z -> on pivote pour orienter +Z vers l'avant
        g.translate(0, 0, -width * 0.5);
        g.rotateY(-Math.PI / 2);
        g.computeVertexNormals();
        return g;
    }

    const bodyGeos = [
        // 0 : Coupé Sport Vice (capot plongeant, arrière fastback)
        makeProfileGeo([
            [-2.14, 0.26], [2.16, 0.26], [2.20, 0.58], [1.96, 0.80], [1.02, 0.92],
            [0.38, 1.32], [-0.94, 1.32], [-1.62, 0.92], [-2.10, 0.86], [-2.20, 0.54],
        ], 1.68),
        // 1 : Citadine compacte (arrière hayon dynamique)
        makeProfileGeo([
            [-1.88, 0.28], [1.92, 0.28], [1.96, 0.60], [1.74, 0.84], [0.96, 0.96],
            [0.36, 1.42], [-1.22, 1.40], [-1.76, 1.00], [-1.92, 0.62],
        ], 1.62),
        // 2 : Pick-up Surfeur des Landes (cabine haute + benne arrière)
        makeProfileGeo([
            [-2.24, 0.36], [2.20, 0.36], [2.26, 0.76], [2.08, 1.06], [1.14, 1.12],
            [0.54, 1.68], [-0.42, 1.68], [-0.52, 1.12], [-2.18, 1.12], [-2.26, 0.72],
        ], 1.78),
        // 3 : Van Combi Plage (silhouette arrondie surf van)
        makeProfileGeo([
            [-2.15, 0.32], [2.15, 0.32], [2.22, 0.86], [2.04, 1.48], [1.65, 1.82],
            [-1.85, 1.82], [-2.12, 1.36], [-2.20, 0.72],
        ], 1.76),
        // 4 : Berline Gendarmerie Sanguinet (patrouille rapide)
        makeProfileGeo([
            [-2.12, 0.28], [2.14, 0.28], [2.18, 0.62], [1.96, 0.84], [1.08, 0.96],
            [0.46, 1.40], [-0.88, 1.40], [-1.52, 0.98], [-2.08, 0.90], [-2.18, 0.58],
        ], 1.68),
    ];
    const glassGeos = [
        // Pare-brise + vitrages latéraux teintés
        makeProfileGeo([[0.90, 0.92], [0.38, 1.28], [-0.90, 1.28], [-1.48, 0.92]], 1.56),
        makeProfileGeo([[0.84, 0.96], [0.36, 1.37], [-1.18, 1.35], [-1.60, 1.00]], 1.50),
        makeProfileGeo([[1.02, 1.12], [0.54, 1.62], [-0.36, 1.62], [-0.44, 1.12]], 1.66),
        makeProfileGeo([[1.92, 1.08], [1.62, 1.70], [-1.72, 1.70], [-1.96, 1.18]], 1.64),
        makeProfileGeo([[0.94, 0.96], [0.46, 1.35], [-0.86, 1.35], [-1.38, 0.98]], 1.56),
    ];

    const bumperGeo = new THREE.BoxGeometry(1.78, 0.22, 0.16);
    const grilleGeo = new THREE.BoxGeometry(0.92, 0.20, 0.08);
    const plateGeo = new THREE.BoxGeometry(0.46, 0.11, 0.04);
    const spoilerGeo = new THREE.BoxGeometry(1.56, 0.08, 0.28);
    const roofRackGeo = new THREE.BoxGeometry(1.18, 0.06, 1.45);
    const surfboardGeo = new THREE.BoxGeometry(0.48, 0.06, 2.05);
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.235, 8);
    rimGeo.rotateZ(Math.PI / 2);
    const lightGeo = new THREE.BoxGeometry(0.36, 0.12, 0.08);
    const tailStripGeo = new THREE.BoxGeometry(1.48, 0.09, 0.07);
    const beaconGeo = new THREE.BoxGeometry(0.42, 0.11, 0.20);
    const shadowGeo = new THREE.PlaneGeometry(2.45, 4.95);
    shadowGeo.rotateX(-Math.PI / 2);

    const shadowCv = document.createElement('canvas');
    shadowCv.width = shadowCv.height = 64;
    const sCtx = shadowCv.getContext('2d');
    const sg = sCtx.createRadialGradient(32, 32, 6, 32, 32, 30);
    sg.addColorStop(0, 'rgba(3, 6, 12, 0.84)');
    sg.addColorStop(0.65, 'rgba(3, 6, 12, 0.44)');
    sg.addColorStop(1, 'rgba(3, 6, 12, 0)');
    sCtx.fillStyle = sg;
    sCtx.fillRect(0, 0, 64, 64);
    const shadowTex = new THREE.CanvasTexture(shadowCv);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x111c29,
        emissive: 0xffc88a,
        emissiveIntensity: 0.06,
        roughness: 0.12,
        metalness: 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.10,
    });
    const trimMat = new THREE.MeshStandardMaterial({
        color: 0x1b2026,
        roughness: 0.78,
        metalness: 0.18,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
        color: 0xd8e0e8,
        roughness: 0.22,
        metalness: 0.86,
    });
    const plateMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.5,
        metalness: 0.1,
    });
    const tireMat = new THREE.MeshStandardMaterial({
        color: 0x14171c,
        roughness: 0.9,
        metalness: 0.05,
    });
    const headLightMat = new THREE.MeshStandardMaterial({
        color: 0xfff8e4,
        emissive: 0xffe9b5,
        emissiveIntensity: 0.9,
        roughness: 0.15,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
        color: 0xdc1e28,
        emissive: 0xff1e28,
        emissiveIntensity: 0.85,
        roughness: 0.2,
    });
    const bodyMats = AI_CAR_COLORS.map((hex) => new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.26,
        metalness: 0.36,
        clearcoat: 1.0,
        clearcoatRoughness: 0.10,
    }));

    const policeBodyMat = new THREE.MeshPhysicalMaterial({
        color: 0x12326b,
        roughness: 0.24,
        metalness: 0.42,
        clearcoat: 1.0,
        clearcoatRoughness: 0.10,
    });
    const surfBoardMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        roughness: 0.35,
        metalness: 0.1,
    });
    const beaconBlueMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.8,
        roughness: 0.15,
    });
    const beaconRedMat = new THREE.MeshStandardMaterial({
        color: 0xf87171,
        emissive: 0xef4444,
        emissiveIntensity: 1.8,
        roughness: 0.15,
    });

    const cars = [];
    const radarPositions = [];
    const candidateCount = Math.min(metrics.length, 36);
    const spawnCount = candidateCount > 0 ? Math.min(maxCars, candidateCount * 2) : 0;

    // Pré-fusion des sous-pièces statiques par matériau pour chacun des 5 archétypes low-poly
    const bakePart = (geo, x, y, z) => {
        let g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.translate(x, y, z);
        return g;
    };
    const mergeParts = (list) => {
        const merged = mergeGeometries(list, false);
        for (let i = 0; i < list.length; i++) list[i].dispose();
        return merged;
    };
    const archetypeMerged = [0, 1, 2, 3, 4].map((shapeIdx) => {
        const isCompact = shapeIdx === 1;
        const isPickup = shapeIdx === 2;
        const isVan = shapeIdx === 3;
        const fZ = isCompact ? 1.94 : isPickup ? 2.24 : isVan ? 2.18 : 2.16;
        const rZ = isCompact ? -1.90 : isPickup ? -2.24 : isVan ? -2.16 : -2.14;
        const wheelZ = isCompact ? 1.18 : 1.32;
        const wheelX = (isPickup || isVan) ? 0.88 : 0.83;
        const hlY = isPickup ? 0.84 : isVan ? 0.74 : 0.66;
        const wheelOffsets = [
            [-wheelX, 0.33, wheelZ], [wheelX, 0.33, wheelZ],
            [-wheelX, 0.33, -wheelZ], [wheelX, 0.33, -wheelZ],
        ];
        const trimParts = [
            bakePart(bumperGeo, 0, 0.36, fZ - 0.02),
            bakePart(bumperGeo, 0, 0.36, rZ + 0.02),
        ];
        if (shapeIdx === 0) {
            trimParts.push(bakePart(spoilerGeo, 0, 1.00, rZ + 0.22));
        } else if (isVan) {
            trimParts.push(bakePart(roofRackGeo, 0, 1.86, -0.10));
        }
        return {
            trim: mergeParts(trimParts),
            chrome: mergeParts([
                bakePart(grilleGeo, 0, isPickup ? 0.76 : 0.58, fZ + 0.04),
                ...wheelOffsets.map(([wx, wy, wz]) => bakePart(rimGeo, wx, wy, wz)),
            ]),
            plates: mergeParts([
                bakePart(plateGeo, 0, 0.38, fZ + 0.08),
                bakePart(plateGeo, 0, 0.44, rZ - 0.07),
            ]),
            tires: mergeParts(wheelOffsets.map(([wx, wy, wz]) => bakePart(wheelGeo, wx, wy, wz))),
            headlights: mergeParts([
                bakePart(lightGeo, -0.62, hlY, fZ + 0.03),
                bakePart(lightGeo, 0.62, hlY, fZ + 0.03),
            ]),
            taillight: bakePart(tailStripGeo, 0, hlY + 0.06, rZ - 0.04),
        };
    });

    function buildCarMesh(colorIdx) {
        const root = new THREE.Group();
        const shapeIdx = colorIdx % bodyGeos.length;
        const isPolice = shapeIdx === 4;
        const bodyMat = isPolice ? policeBodyMat : bodyMats[colorIdx % bodyMats.length];
        const mArch = archetypeMerged[shapeIdx];

        const body = new THREE.Mesh(bodyGeos[shapeIdx], bodyMat);
        body.castShadow = true;
        body.receiveShadow = true;
        root.add(body);

        const glass = new THREE.Mesh(glassGeos[shapeIdx], glassMat);
        glass.scale.set(1.07, 1.0, 1.015);
        root.add(glass);

        const sh = new THREE.Mesh(shadowGeo, shadowMat);
        sh.position.set(0, 0.04, 0);
        root.add(sh);

        root.add(
            new THREE.Mesh(mArch.trim, trimMat),
            new THREE.Mesh(mArch.chrome, chromeMat),
            new THREE.Mesh(mArch.plates, plateMat),
            new THREE.Mesh(mArch.tires, tireMat),
            new THREE.Mesh(mArch.headlights, headLightMat),
            new THREE.Mesh(mArch.taillight, tailLightMat),
        );

        // Planche de surf sur le pick-up & le combi plage
        if (shapeIdx === 2 || shapeIdx === 3) {
            const sb = new THREE.Mesh(surfboardGeo, surfBoardMat);
            sb.position.set(0.18, shapeIdx === 3 ? 1.92 : 1.18, shapeIdx === 3 ? -0.1 : -1.25);
            sb.rotation.y = 0.06;
            root.add(sb);
        }
        // Gyrophare Gendarmerie de Sanguinet
        if (isPolice) {
            const bL = new THREE.Mesh(beaconGeo, beaconBlueMat);
            bL.position.set(-0.22, 1.47, -0.15);
            const bR = new THREE.Mesh(beaconGeo, beaconRedMat);
            bR.position.set(0.22, 1.47, -0.15);
            root.add(bL, bR);
        }

        // Gèle les matrices locales des 9 sous-pièces statiques fusionnées (zéro recalcul CPU/frame)
        for (let ci = 0; ci < root.children.length; ci++) {
            const ch = root.children[ci];
            ch.matrixAutoUpdate = false;
            ch.updateMatrix();
        }

        return { root };
    }

    const sampleOut = { x: 0, z: 0, fx: 0, fz: 1 };

    for (let i = 0; i < spawnCount; i++) {
        const pathIdx = i % candidateCount;
        const metric = metrics[pathIdx];
        const dir = i % 2 === 0 ? 1 : -1;
        const startRatio = ((i * 0.37) % 0.82) + 0.09;
        const dist = startRatio * metric.total;
        const cruiseSpeed = 8.8 + (i % 5) * 1.45; // 32–53 km/h

        const { root } = buildCarMesh(i);
        group.add(root);

        samplePolyline(metric, dist, sampleOut);
        const fx = sampleOut.fx * dir;
        const fz = sampleOut.fz * dir;
        const laneOff = 1.68;
        const cx = sampleOut.x - fz * laneOff;
        const cz = sampleOut.z + fx * laneOff;
        const yaw = Math.atan2(fx, fz);
        const cy = sampleGroundYAt(cx, cz);
        root.position.set(cx, cy, cz);
        root.rotation.y = yaw;

        cars.push({
            mesh: root,
            colorIdx: i,
            isPolice: (i % bodyGeos.length) === 4,
            metric,
            dist,
            dir,
            cruiseSpeed,
            speed: cruiseSpeed * 0.7,
            x: cx,
            z: cz,
            yaw,
            bumpCooldown: 0,
        });
        radarPositions.push({ x: cx, z: cz, yaw });
    }

    // Remplacement progressif par les vrais modèles GLB haute définition dès qu'ils sont chargés
    let trafficDisposed = false;
    Promise.all(AI_GLB_SPECS.map(s => loadNormalizedGLB(s.file, s.len, 0.0, s.facePlusZ).catch(() => null)))
        .then(models => {
            if (trafficDisposed) return;
            for (const c of cars) {
                const shapeIdx = c.colorIdx % bodyGeos.length;
                const specIdx = shapeIdx === 4 ? 4 : (c.colorIdx % AI_GLB_SPECS.length);
                const src = models[specIdx];
                if (!src) continue;
                const glb = src.clone(true);
                const paintHex = c.isPolice ? '#12326b' : `#${AI_CAR_COLORS[c.colorIdx % AI_CAR_COLORS.length].toString(16).padStart(6, '0')}`;
                paintVehicleGLB(glb, paintHex);
                // Conserve uniquement l'ombre au sol (+ gyrophares si Gendarmerie)
                const keep = c.mesh.children.filter((ch, idx) => idx === 2 || (c.isPolice && idx >= c.mesh.children.length - 2));
                for (const ch of [...c.mesh.children]) {
                    if (!keep.includes(ch)) c.mesh.remove(ch);
                }
                glb.matrixAutoUpdate = false;
                glb.updateMatrix();
                c.mesh.add(glb);
            }
        });

    const hitResult = { hit: false, pushX: 0, pushZ: 0 };

    let beaconClock = 0;
    function update(dt, playerPos, isNight) {
        beaconClock += dt;
        const flash = Math.sin(beaconClock * 14.0) > 0;
        beaconBlueMat.emissiveIntensity = flash ? 3.8 : 0.4;
        beaconRedMat.emissiveIntensity = flash ? 0.4 : 3.8;
        hitResult.hit = false;
        hitResult.pushX = 0;
        hitResult.pushZ = 0;

        headLightMat.emissiveIntensity = isNight ? 4.4 : 0.75;
        tailLightMat.emissiveIntensity = isNight ? 3.2 : 0.7;
        glassMat.emissiveIntensity = isNight ? 0.32 : 0.06;

        const laneOff = 1.68;
        const px = playerPos.x;
        const pz = playerPos.z;

        for (let i = 0; i < cars.length; i++) {
            const c = cars[i];
            if (c.bumpCooldown > 0) c.bumpCooldown -= dt;

            // Check distance to player for polite yielding & soft bounce
            const dxP = px - c.x;
            const dzP = pz - c.z;
            const dSqP = dxP * dxP + dzP * dzP;
            const fxCur = Math.sin(c.yaw);
            const fzCur = Math.cos(c.yaw);

            let targetSpeed = c.cruiseSpeed;
            if (dSqP < 240) { // within ~15.5 m
                const distP = Math.sqrt(dSqP);
                const forwardDot = (dxP * fxCur + dzP * fzCur) / Math.max(0.01, distP);
                if (forwardDot > 0.45 && distP < 14.5) {
                    targetSpeed = distP < 6.5 ? 0 : c.cruiseSpeed * ((distP - 6.5) / 8.0);
                }
                if (distP < 2.85 && c.bumpCooldown <= 0) {
                    c.bumpCooldown = 0.55;
                    c.speed = 0;
                    hitResult.hit = true;
                    const inv = 1 / Math.max(0.1, distP);
                    hitResult.pushX = dxP * inv;
                    hitResult.pushZ = dzP * inv;
                }
            }

            // Keep spacing behind other AI cars nearby
            for (let j = 0; j < cars.length; j++) {
                if (i === j) continue;
                const o = cars[j];
                const dxO = o.x - c.x;
                const dzO = o.z - c.z;
                const dSqO = dxO * dxO + dzO * dzO;
                if (dSqO < 121) { // < 11 m
                    const dO = Math.sqrt(dSqO);
                    const dot = (dxO * fxCur + dzO * fzCur) / Math.max(0.01, dO);
                    if (dot > 0.65) {
                        targetSpeed = Math.min(targetSpeed, dO < 6.2 ? 0 : o.speed * 0.85);
                    }
                }
            }

            const accelRate = targetSpeed < c.speed ? 14.0 : 4.5;
            c.speed += (targetSpeed - c.speed) * Math.min(1, dt * accelRate);

            c.dist += c.dir * c.speed * dt;
            if (c.dist >= c.metric.total - 2.0) {
                c.dist = c.metric.total - 2.0;
                c.dir = -1;
                c.speed *= 0.3;
            } else if (c.dist <= 2.0) {
                c.dist = 2.0;
                c.dir = 1;
                c.speed *= 0.3;
            }

            samplePolyline(c.metric, c.dist, sampleOut);
            const fx = sampleOut.fx * c.dir;
            const fz = sampleOut.fz * c.dir;
            const nx = sampleOut.x - fz * laneOff;
            const nz = sampleOut.z + fx * laneOff;
            const targetYaw = Math.atan2(fx, fz);

            // Smooth yaw interpolation (handles sharp polyline corners without jitter)
            let dYaw = targetYaw - c.yaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            c.yaw += dYaw * Math.min(1, dt * 7.5);

            c.x += (nx - c.x) * Math.min(1, dt * 10);
            c.z += (nz - c.z) * Math.min(1, dt * 10);

            const gy = sampleGroundYAt(c.x, c.z);
            c.mesh.position.set(c.x, gy, c.z);
            c.mesh.rotation.y = c.yaw;

            radarPositions[i].x = c.x;
            radarPositions[i].z = c.z;
            radarPositions[i].yaw = c.yaw;
        }

        return hitResult;
    }

    function getPositions() {
        return radarPositions;
    }

    function dispose() {
        trafficDisposed = true;
        scene.remove(group);
        for (const g of bodyGeos) g.dispose();
        for (const g of glassGeos) g.dispose();
        for (const a of archetypeMerged) {
            a.trim.dispose();
            a.chrome.dispose();
            a.plates.dispose();
            a.tires.dispose();
            a.headlights.dispose();
            a.taillight.dispose();
        }
        bumperGeo.dispose();
        grilleGeo.dispose();
        plateGeo.dispose();
        wheelGeo.dispose();
        rimGeo.dispose();
        lightGeo.dispose();
        tailStripGeo.dispose();
        shadowGeo.dispose();
        shadowTex.dispose();
        shadowMat.dispose();
        glassMat.dispose();
        trimMat.dispose();
        chromeMat.dispose();
        plateMat.dispose();
        tireMat.dispose();
        headLightMat.dispose();
        tailLightMat.dispose();
        for (const m of bodyMats) m.dispose();
    }

    return {
        group,
        count: cars.length,
        update,
        getPositions,
        dispose,
    };
}

// =========================================================================
// 2. GTA Checkpoint Time-Trial Race :
//    - Circuit 'mairie' (par défaut) : Boucle Multi-Tours autour de la Mairie (~520 m, 6 balises sur asphalte,
//      arche Départ/Arrivée à damier devant le Café du Lac, chrono par tour, record localStorage & delta en direct)
//    - Circuit 'grand_tour' : Grand Tour de Sanguinet (7 balises)
// =========================================================================

const CIRCUIT_DEFS = {
    mairie: {
        id: 'mairie',
        title: 'TOUR DE LA MAIRIE',
        loop: true,
        storageKey: 'sanguinet-drive:mairie-best-lap-v1',
        captureRadius: 9.8,
        // Arche Départ/Arrivée exactement à cheval sur main[125] devant le Café du Lac (orientation vers la Pharmacie)
        arch: { x: 4948.3, z: -301.0, nextX: 4933.0, nextZ: -327.3 },
        checkpoints: [
            { name: '💊 Carrefour Pharmacie', x: 4933.0, z: -327.3 },
            { name: '🏦 Crédit Agricole · Cazaux', x: 4904.2, z: -376.2 },
            { name: '🌲 Virage Nord Mairie', x: 4874.6, z: -389.1 },
            { name: '🏛️ Parvis Ouest Mairie', x: 4835.3, z: -339.2 },
            { name: '🌳 Parc de la Mairie / Musée', x: 4916.3, z: -240.1 },
            { name: '🏁 Arrivée Tour · Café du Lac', x: 4948.3, z: -301.0 },
        ],
    },
    grand_tour: {
        id: 'grand_tour',
        title: 'GRAND TOUR SANGUINET',
        loop: false,
        storageKey: 'sanguinet-drive:best-time-v1',
        captureRadius: 10.0,
        arch: null,
        checkpoints: [
            { name: '🏛️ Musée du Lac', x: 4970, z: -228 },
            { name: '⛪ Église Saint-Sauveur', x: 5112, z: -472 },
            { name: '⛵ Port de Beau-Rivage', x: 4956, z: -725 },
            { name: '🏕️ Camping Les Oréades', x: 4910, z: -1015 },
            { name: '🌊 Halte du Pavillon', x: 4195, z: -670 },
            { name: '⚽ Stade de Sanguinet', x: 4260, z: -292 },
            { name: '☕ Arrivée · Café du Lac', x: 4950, z: -304 },
        ],
    },
};

function makeArchBannerTexture() {
    const W = 512, H = 128;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');

    ctx.fillStyle = '#0a1426';
    ctx.fillRect(0, 0, W, H);

    // Damier noir & blanc en haut et en bas de la bannière
    const sq = 16;
    for (let x = 0; x < W; x += sq) {
        const even = ((x / sq) | 0) % 2 === 0;
        ctx.fillStyle = even ? '#f8fafc' : '#0f172a';
        ctx.fillRect(x, 0, sq, sq);
        ctx.fillStyle = even ? '#0f172a' : '#f8fafc';
        ctx.fillRect(x, H - sq, sq, sq);
    }

    // Liseré doré + texte haute visibilité
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, sq, W, 3);
    ctx.fillRect(0, H - sq - 3, W, 3);

    ctx.font = '900 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('CHRONO · TOUR DE LA MAIRIE', W / 2, H / 2 - 4);
    ctx.font = '700 15px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('DÉPART / ARRIVÉE  ·  BOUCLE MULTI-TOURS', W / 2, H / 2 + 26);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function buildStartFinishArch(sampleGroundYAt, archSpec) {
    const g = new THREE.Group();
    g.name = 'mairie-start-finish-arch';
    const gy = sampleGroundYAt(archSpec.x, archSpec.z);
    const yaw = Math.atan2(archSpec.nextX - archSpec.x, archSpec.nextZ - archSpec.z);
    g.position.set(archSpec.x, gy, archSpec.z);
    g.rotation.y = yaw;

    const spanHalf = 4.65; // piliers posés sur les trottoirs hors chaussée (route = 7,8 m)
    const archH = 5.1;

    const pillarGeo = new THREE.CylinderGeometry(0.18, 0.24, archH, 10);
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.65 });
    const trimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.55, 10);
    const trimMat = new THREE.MeshStandardMaterial({
        color: '#f97316', emissive: '#f97316', emissiveIntensity: 0.9, roughness: 0.3,
    });
    for (const sx of [-spanHalf, spanHalf]) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.position.set(sx, archH * 0.5, 0);
        p.castShadow = true;
        g.add(p);
        const t = new THREE.Mesh(trimGeo, trimMat);
        t.position.set(sx, archH - 0.55, 0);
        g.add(t);
    }

    const bannerTex = makeArchBannerTexture();
    const bannerGeo = new THREE.BoxGeometry(spanHalf * 2 + 0.5, 1.35, 0.28);
    const bannerSideMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5, metalness: 0.4 });
    const bannerFaceMat = new THREE.MeshStandardMaterial({
        map: bannerTex,
        emissive: '#ffffff',
        emissiveMap: bannerTex,
        emissiveIntensity: 0.42,
        roughness: 0.35,
    });
    const banner = new THREE.Mesh(bannerGeo, [
        bannerSideMat, bannerSideMat, bannerSideMat, bannerSideMat, bannerFaceMat, bannerFaceMat,
    ]);
    banner.position.set(0, archH - 0.25, 0);
    banner.castShadow = true;
    g.add(banner);

    // Ligne de chronométrage damier au sol sur l'asphalte
    const lineCv = document.createElement('canvas');
    lineCv.width = 256; lineCv.height = 64;
    const lCtx = lineCv.getContext('2d');
    for (let x = 0; x < 256; x += 16) {
        for (let y = 0; y < 64; y += 32) {
            const white = (((x / 16) + (y / 32)) | 0) % 2 === 0;
            lCtx.fillStyle = white ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)';
            lCtx.fillRect(x, y, 16, 32);
        }
    }
    const lineTex = new THREE.CanvasTexture(lineCv);
    lineTex.colorSpace = THREE.SRGBColorSpace;
    const lineGeo = new THREE.PlaneGeometry(7.2, 1.35);
    lineGeo.rotateX(-Math.PI / 2);
    const lineMat = new THREE.MeshBasicMaterial({
        map: lineTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    });
    const lineMesh = new THREE.Mesh(lineGeo, lineMat);
    lineMesh.position.y = 0.26;
    g.add(lineMesh);

    const dispose = () => {
        pillarGeo.dispose(); pillarMat.dispose();
        trimGeo.dispose(); trimMat.dispose();
        bannerGeo.dispose(); bannerSideMat.dispose(); bannerFaceMat.dispose(); bannerTex.dispose();
        lineGeo.dispose(); lineMat.dispose(); lineTex.dispose();
    };
    return { group: g, dispose };
}

function snapToNearestRoad(x, z, roadPaths) {
    if (!roadPaths || !roadPaths.length) return { x, z };
    let bestD2 = Infinity;
    let bx = x;
    let bz = z;
    for (let i = 0; i < roadPaths.length; i++) {
        const pts = roadPaths[i];
        for (let j = 0; j < pts.length; j++) {
            const dx = pts[j][0] - x;
            const dz = pts[j][1] - z;
            const d2 = dx * dx + dz * dz;
            if (d2 < bestD2) {
                bestD2 = d2;
                bx = pts[j][0];
                bz = pts[j][1];
            }
        }
    }
    return bestD2 < 55 * 55 ? { x: bx, z: bz } : { x, z };
}

function makeBeamAlphaTexture() {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.82, 'rgba(255,255,255,0.58)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    return tex;
}

export function formatRaceTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '--:--.-';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const d = Math.floor((sec * 10) % 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
}

export function formatRaceDelta(deltaSec) {
    if (!Number.isFinite(deltaSec)) return '';
    const sign = deltaSec <= 0 ? '-' : '+';
    return `${sign}${Math.abs(deltaSec).toFixed(1)}s`;
}

export function createCheckpointRace(scene, { roadPaths = [], sampleGroundYAt, onCheckpoint, onLapComplete, onFinish }) {
    // Prépare les 2 circuits avec coordonnées projetées sur la vraie chaussée
    const circuits = {};
    for (const [id, def] of Object.entries(CIRCUIT_DEFS)) {
        const cps = def.checkpoints.map((cp) => {
            const pt = id === 'mairie' ? { x: cp.x, z: cp.z } : snapToNearestRoad(cp.x, cp.z, roadPaths);
            return {
                name: cp.name,
                x: pt.x,
                z: pt.z,
                y: sampleGroundYAt(pt.x, pt.z),
            };
        });
        let savedBest = null;
        try {
            const v = Number(localStorage.getItem(def.storageKey));
            if (Number.isFinite(v) && v > 4) savedBest = v;
        } catch {
            // localStorage unavailable
        }
        circuits[id] = { ...def, checkpoints: cps, bestTime: savedBest };
    }

    // Arche Départ/Arrivée du Tour de la Mairie
    const mairieArch = buildStartFinishArch(sampleGroundYAt, CIRCUIT_DEFS.mairie.arch);
    mairieArch.group.visible = false;
    scene.add(mairieArch.group);

    // Beacon group at active checkpoint
    const beaconGroup = new THREE.Group();
    beaconGroup.name = 'race-checkpoint-beacon';
    beaconGroup.visible = false;
    scene.add(beaconGroup);

    const beamAlphaTex = makeBeamAlphaTexture();
    const beamGeo = new THREE.CylinderGeometry(4.4, 5.4, 46, 28, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        alphaMap: beamAlphaTex,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.y = 23;
    beaconGroup.add(beamMesh);

    const ringGeo = new THREE.RingGeometry(4.4, 6.1, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffc83d,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.28;
    beaconGroup.add(ringMesh);

    const outerRingGeo = new THREE.RingGeometry(6.4, 7.1, 36);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRingMat = new THREE.MeshBasicMaterial({
        color: 0x38e8ff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
    });
    const outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRingMesh.position.y = 0.26;
    beaconGroup.add(outerRingMesh);

    const diamondGeo = new THREE.OctahedronGeometry(1.15, 0);
    const diamondMat = new THREE.MeshStandardMaterial({
        color: 0xffe066,
        emissive: 0xff9f1c,
        emissiveIntensity: 1.6,
        roughness: 0.2,
        metalness: 0.5,
    });
    const diamondMesh = new THREE.Mesh(diamondGeo, diamondMat);
    diamondMesh.position.y = 4.6;
    beaconGroup.add(diamondMesh);

    // Floating 3D GPS directional arrow above player car (Crazy-Taxi / Forza high-contrast 3D chevron)
    const arrowGroup = new THREE.Group();
    arrowGroup.name = 'race-gps-arrow';
    arrowGroup.visible = false;
    scene.add(arrowGroup);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 1.05);
    arrowShape.lineTo(0.76, -0.05);
    arrowShape.lineTo(0.32, 0.06);
    arrowShape.lineTo(0.32, -0.82);
    arrowShape.lineTo(-0.32, -0.82);
    arrowShape.lineTo(-0.32, 0.06);
    arrowShape.lineTo(-0.76, -0.05);
    arrowShape.closePath();

    const arrowCoreGeo = new THREE.ExtrudeGeometry(arrowShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 2,
    });
    arrowCoreGeo.rotateX(Math.PI / 2);
    arrowCoreGeo.center();

    const arrowOutlineMat = new THREE.MeshBasicMaterial({ color: 0x09111f, side: THREE.BackSide });
    const arrowCoreMat = new THREE.MeshStandardMaterial({
        color: 0xffc300,
        emissive: 0xff8800,
        emissiveIntensity: 0.72,
        roughness: 0.28,
        metalness: 0.2,
    });
    const arrowEdgeGeo = new THREE.EdgesGeometry(arrowCoreGeo, 24);
    const arrowEdgeMat = new THREE.LineBasicMaterial({ color: 0xfff8cc, transparent: true, opacity: 0.9 });

    const compassRingGeo = new THREE.RingGeometry(0.95, 1.12, 32);
    compassRingGeo.rotateX(-Math.PI / 2);
    const compassRingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
    });
    const compassRing = new THREE.Mesh(compassRingGeo, compassRingMat);
    compassRing.position.y = -0.22;

    const arrowTilt = new THREE.Group();
    const arrowMesh = new THREE.Mesh(arrowCoreGeo, arrowCoreMat);
    const arrowOutline = new THREE.Mesh(arrowCoreGeo, arrowOutlineMat);
    arrowOutline.scale.setScalar(1.09);
    const arrowEdges = new THREE.LineSegments(arrowEdgeGeo, arrowEdgeMat);
    arrowTilt.add(arrowMesh, arrowOutline, arrowEdges, compassRing);
    arrowGroup.add(arrowTilt);

    let active = false;
    let activeCircuitId = 'mairie';
    let currentIdx = 0;
    let lap = 1;
    let elapsed = 0;
    let lastLap = null;
    let lastDelta = null;

    const getCur = () => circuits[activeCircuitId];

    const statusOut = {
        active: false,
        circuitId: 'mairie',
        title: CIRCUIT_DEFS.mairie.title,
        loop: true,
        lap: 1,
        index: 0,
        total: circuits.mairie.checkpoints.length,
        name: '',
        dist: 0,
        elapsed: 0,
        lastLap: null,
        lastDelta: null,
        bestTime: circuits.mairie.bestTime,
        targetX: 0,
        targetZ: 0,
        targetYaw: 0,
        checkpoints: circuits.mairie.checkpoints,
    };

    function placeBeacon(idx) {
        const c = getCur();
        const cp = c.checkpoints[idx];
        if (!cp) return;
        const isLast = idx === c.checkpoints.length - 1;
        beamMat.color.setHex(isLast ? 0x38ff9c : 0xffd166);
        ringMat.color.setHex(isLast ? 0x38ff9c : 0xffc83d);
        beaconGroup.position.set(cp.x, cp.y, cp.z);
    }

    function start(circuitId = 'mairie') {
        activeCircuitId = circuits[circuitId] ? circuitId : 'mairie';
        active = true;
        currentIdx = 0;
        lap = 1;
        elapsed = 0;
        lastLap = null;
        lastDelta = null;
        placeBeacon(0);
        beaconGroup.visible = true;
        arrowGroup.visible = true;
        mairieArch.group.visible = activeCircuitId === 'mairie';
    }

    function stop() {
        active = false;
        beaconGroup.visible = false;
        arrowGroup.visible = false;
        mairieArch.group.visible = false;
    }

    function toggle(circuitId = 'mairie') {
        if (active && activeCircuitId === circuitId) {
            stop();
            return false;
        }
        start(circuitId);
        return true;
    }

    function update(dt, playerPos, sec) {
        const c = getCur();
        statusOut.active = active;
        statusOut.circuitId = activeCircuitId;
        statusOut.title = c.title;
        statusOut.loop = c.loop;
        statusOut.lap = lap;
        statusOut.total = c.checkpoints.length;
        statusOut.bestTime = c.bestTime;
        statusOut.lastLap = lastLap;
        statusOut.lastDelta = lastDelta;
        statusOut.checkpoints = c.checkpoints;
        if (!active) return statusOut;

        elapsed += dt;
        const cp = c.checkpoints[currentIdx];
        const dx = cp.x - playerPos.x;
        const dz = cp.z - playerPos.z;
        const dist = Math.hypot(dx, dz);

        // Animate beacon & floating 3D GPS arrow
        const pulse = 1 + Math.sin(sec * 5.2) * 0.11;
        ringMesh.scale.set(pulse, 1, pulse);
        outerRingMesh.scale.set(1.0 + Math.cos(sec * 3.8) * 0.14, 1, 1.0 + Math.cos(sec * 3.8) * 0.14);
        diamondMesh.rotation.y = sec * 2.2;
        diamondMesh.position.y = 4.6 + Math.sin(sec * 3.4) * 0.55;

        const targetYaw = Math.atan2(dx, dz);
        arrowGroup.position.set(playerPos.x, playerPos.y + 2.38 + Math.sin(sec * 4.5) * 0.10, playerPos.z);
        arrowGroup.rotation.y = targetYaw;
        arrowTilt.rotation.x = 0.22;

        if (dist <= c.captureRadius) {
            const passedIdx = currentIdx;
            const passedName = cp.name;
            currentIdx += 1;
            if (currentIdx >= c.checkpoints.length) {
                const lapTime = elapsed;
                const prevBest = c.bestTime;
                const delta = prevBest !== null ? lapTime - prevBest : null;
                const isNewBest = prevBest === null || lapTime < prevBest;
                if (isNewBest) {
                    c.bestTime = lapTime;
                    try {
                        localStorage.setItem(c.storageKey, lapTime.toFixed(2));
                    } catch {
                        // ignore
                    }
                }
                if (c.loop) {
                    const completedLap = lap;
                    lastLap = lapTime;
                    lastDelta = delta;
                    lap += 1;
                    currentIdx = 0;
                    elapsed = 0;
                    placeBeacon(0);
                    if (onLapComplete) {
                        onLapComplete({
                            circuitId: activeCircuitId,
                            lap: completedLap,
                            lapTime,
                            bestTime: c.bestTime,
                            delta,
                            isNewBest,
                        });
                    }
                } else {
                    stop();
                    if (onFinish) onFinish({ circuitId: activeCircuitId, time: lapTime, bestTime: c.bestTime, isNewBest });
                    statusOut.active = false;
                    statusOut.elapsed = lapTime;
                    statusOut.bestTime = c.bestTime;
                    return statusOut;
                }
            } else {
                placeBeacon(currentIdx);
                if (onCheckpoint) {
                    onCheckpoint({
                        circuitId: activeCircuitId,
                        lap,
                        passedIdx,
                        passedName,
                        nextIdx: currentIdx,
                        nextName: c.checkpoints[currentIdx].name,
                        total: c.checkpoints.length,
                        elapsed,
                    });
                }
            }
        }

        const cur = c.checkpoints[currentIdx];
        statusOut.index = currentIdx;
        statusOut.name = cur.name;
        statusOut.dist = Math.hypot(cur.x - playerPos.x, cur.z - playerPos.z);
        statusOut.elapsed = elapsed;
        statusOut.bestTime = c.bestTime;
        statusOut.lastLap = lastLap;
        statusOut.lastDelta = lastDelta;
        statusOut.targetX = cur.x;
        statusOut.targetZ = cur.z;
        statusOut.targetYaw = Math.atan2(cur.x - playerPos.x, cur.z - playerPos.z);
        return statusOut;
    }

    function dispose() {
        scene.remove(beaconGroup);
        scene.remove(arrowGroup);
        scene.remove(mairieArch.group);
        mairieArch.dispose();
        beamGeo.dispose();
        beamMat.dispose();
        beamAlphaTex.dispose();
        ringGeo.dispose();
        ringMat.dispose();
        outerRingGeo.dispose();
        outerRingMat.dispose();
        diamondGeo.dispose();
        diamondMat.dispose();
        arrowCoreGeo.dispose();
        arrowCoreMat.dispose();
        arrowOutlineMat.dispose();
        arrowEdgeGeo.dispose();
        arrowEdgeMat.dispose();
        compassRingGeo.dispose();
        compassRingMat.dispose();
    }

    return {
        circuits,
        start,
        stop,
        toggle,
        isActive: () => active,
        getCircuitId: () => activeCircuitId,
        getBestTime: (id = activeCircuitId) => circuits[id]?.bestTime ?? null,
        update,
        dispose,
    };
}
