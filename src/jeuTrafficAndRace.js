// Living Sanguinet Drive 3D:
// 1. AI Traffic Cars gliding along Sanguinet's real road polylines (right-hand lane,
//    player yield braking, soft collision bounce, night headlights/taillights, radar feed).
// 2. GTA-style 7-Checkpoint Time-Trial Race ("Tour de Sanguinet") with glowing beacon,
//    pulsing ground ring, floating 3D GPS arrow above player car, and localStorage best time.

import * as THREE from 'three';
import { loadRealCarFleet } from './carFleetAssets.js';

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

function computePathMetrics(pts, kind = 'main') {
    const cum = new Float32Array(pts.length);
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
        const dx = pts[i][0] - pts[i - 1][0];
        const dz = pts[i][1] - pts[i - 1][1];
        total += Math.hypot(dx, dz);
        cum[i] = total;
    }
    const laneOff = kind === 'main' ? 1.82 : (kind === 'local' ? 1.38 : 1.72);
    const roadYOff = kind === 'main' ? 0.23 : (kind === 'local' ? 0.20 : 0.22);
    return { pts, cum, total, kind, laneOff, roadYOff };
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

export function createAiTraffic(scene, { roadPaths = [], sampleGroundYAt, maxCars = 10 }) {
    const group = new THREE.Group();
    group.name = 'ai-traffic';
    scene.add(group);

    // Filter meaningful drivable roads inside Sanguinet
    const metrics = [];
    for (let i = 0; i < roadPaths.length; i++) {
        const raw = roadPaths[i];
        const p = Array.isArray(raw) ? raw : raw?.pts;
        const kind = Array.isArray(raw) ? 'main' : (raw?.kind || 'main');
        if (!p || p.length < 2) continue;
        const m = computePathMetrics(p, kind);
        if (m.total >= 95) metrics.push(m);
    }
    metrics.sort((a, b) => b.total - a.total);

    // Flotte réelle LOD1 (/cars_v2/sanguinet_cars_lod1.glb) + ombre portée dynamique (0 allocation/frame)
    const beaconGeo = new THREE.BoxGeometry(0.42, 0.11, 0.20);
    const lightStripGeo = new THREE.BoxGeometry(0.28, 0.06, 0.05);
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
        polygonOffsetFactor: -8,
        polygonOffsetUnits: -8,
    });

    const headLightMat = new THREE.MeshStandardMaterial({
        color: 0xfff8e4,
        emissive: 0xfff0c8,
        emissiveIntensity: 1.35,
        roughness: 0.15,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
        color: 0xff3b3b,
        emissive: 0xff1e24,
        emissiveIntensity: 1.45,
        roughness: 0.18,
    });

    const bodyMats = AI_CAR_COLORS.map((hex) => new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.24,
        metalness: 0.42,
        envMapIntensity: 1.35,
    }));

    const policeBodyMat = new THREE.MeshStandardMaterial({
        color: 0x12326b,
        roughness: 0.22,
        metalness: 0.44,
        envMapIntensity: 1.35,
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
    let trafficDisposed = false;

    const shadowInst = spawnCount > 0 ? new THREE.InstancedMesh(shadowGeo, shadowMat, spawnCount) : null;
    if (shadowInst) {
        shadowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        shadowInst.frustumCulled = false;
        shadowInst.renderOrder = 8;
        group.add(shadowInst);
    }
    const shDummy = new THREE.Object3D();

    const carNodes = [];
    function buildCarMesh(colorIdx) {
        const root = new THREE.Group();
        root.rotation.order = 'YXZ';
        const isPolice = false;
        // Berline Mercedes W202 (arch 2) pour la Gendarmerie, sinon Golf R / R32 / W202 / Crafter / Sport
        const archOrder = [0, 1, 2, 3, 2, 0, 1, 2, 4, 5];
        const archIdx = archOrder[colorIdx % archOrder.length];
        carNodes.push({ root, colorIdx, isPolice, archIdx });
        return { root, isPolice };
    }

    loadRealCarFleet().then((fleet) => {
        if (trafficDisposed || !fleet || !fleet.archetypes.length) return;
        for (const item of carNodes) {
            const arch = fleet.archetypes[Math.min(item.archIdx, fleet.archetypes.length - 1)];
            const bodyMat = item.isPolice ? policeBodyMat : bodyMats[item.colorIdx % bodyMats.length];
            const body = new THREE.Mesh(arch.bodyGeo, bodyMat);
            body.castShadow = true;
            body.receiveShadow = true;
            body.matrixAutoUpdate = false;
            body.updateMatrix();
            const detail = new THREE.Mesh(arch.detailGeo, fleet.detailMat);
            detail.receiveShadow = true;
            detail.matrixAutoUpdate = false;
            detail.updateMatrix();
            item.root.add(body, detail);

            const halfL = (arch.length || 4.4) * 0.47;
            for (const sx of [-0.56, 0.56]) {
                const hl = new THREE.Mesh(lightStripGeo, headLightMat);
                hl.position.set(sx, 0.54, halfL);
                hl.matrixAutoUpdate = false;
                hl.updateMatrix();
                const tl = new THREE.Mesh(lightStripGeo, tailLightMat);
                tl.position.set(sx, 0.58, -halfL);
                tl.matrixAutoUpdate = false;
                tl.updateMatrix();
                item.root.add(hl, tl);
            }
            if (item.isPolice) {
                const bL = new THREE.Mesh(beaconGeo, beaconBlueMat);
                bL.position.set(-0.22, 1.47, -0.15);
                bL.matrixAutoUpdate = false;
                bL.updateMatrix();
                const bR = new THREE.Mesh(beaconGeo, beaconRedMat);
                bR.position.set(0.22, 1.47, -0.15);
                bR.matrixAutoUpdate = false;
                bR.updateMatrix();
                item.root.add(bL, bR);
            }
        }
    });

    const sampleOut = { x: 0, z: 0, fx: 0, fz: 1 };

    for (let i = 0; i < spawnCount; i++) {
        const pathIdx = i % candidateCount;
        const metric = metrics[pathIdx];
        const dir = i % 2 === 0 ? 1 : -1;
        const startRatio = ((i * 0.37) % 0.82) + 0.09;
        const dist = startRatio * metric.total;
        const cruiseSpeed = 8.8 + (i % 5) * 1.45; // 32–53 km/h

        const { root, isPolice } = buildCarMesh(i);
        group.add(root);

        samplePolyline(metric, dist, sampleOut);
        const fx = sampleOut.fx * dir;
        const fz = sampleOut.fz * dir;
        const cx = sampleOut.x - fz * metric.laneOff;
        const cz = sampleOut.z + fx * metric.laneOff;
        const yaw = Math.atan2(fx, fz);
        const gyFront = sampleGroundYAt(cx + fx * 1.4, cz + fz * 1.4);
        const gyRear = sampleGroundYAt(cx - fx * 1.4, cz - fz * 1.4);
        const cy = 0.5 * (gyFront + gyRear) + metric.roadYOff;
        const pitchX = Math.max(-0.22, Math.min(0.22, -Math.atan2(gyFront - gyRear, 2.8)));
        root.position.set(cx, cy, cz);
        root.rotation.set(pitchX, yaw, 0);
        if (shadowInst) {
            shDummy.position.set(cx, cy + 0.025, cz);
            shDummy.rotation.set(pitchX, yaw, 0);
            shDummy.updateMatrix();
            shadowInst.setMatrixAt(i, shDummy.matrix);
        }

        cars.push({
            mesh: root,
            colorIdx: i,
            isPolice,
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
    if (shadowInst) shadowInst.instanceMatrix.needsUpdate = true;

    const hitResult = { hit: false, pushX: 0, pushZ: 0 };

    let beaconClock = 0;
    function update(dt, playerPos, isNight) {
        beaconClock += dt;
        const flash = Math.sin(beaconClock * 14.0) > 0;
        beaconBlueMat.emissiveIntensity = flash ? 3.8 : 0.4;
        beaconRedMat.emissiveIntensity = flash ? 0.4 : 3.8;
        headLightMat.emissiveIntensity = isNight ? 4.2 : 1.35;
        tailLightMat.emissiveIntensity = isNight ? 3.4 : 1.45;
        hitResult.hit = false;
        hitResult.pushX = 0;
        hitResult.pushZ = 0;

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
            const nx = sampleOut.x - fz * c.metric.laneOff;
            const nz = sampleOut.z + fx * c.metric.laneOff;
            const targetYaw = Math.atan2(fx, fz);

            // Smooth yaw interpolation (handles sharp polyline corners without jitter)
            let dYaw = targetYaw - c.yaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            c.yaw += dYaw * Math.min(1, dt * 7.5);

            c.x += (nx - c.x) * Math.min(1, dt * 10);
            c.z += (nz - c.z) * Math.min(1, dt * 10);

            const dirX = Math.sin(c.yaw);
            const dirZ = Math.cos(c.yaw);
            const gyFront = sampleGroundYAt(c.x + dirX * 1.4, c.z + dirZ * 1.4);
            const gyRear = sampleGroundYAt(c.x - dirX * 1.4, c.z - dirZ * 1.4);
            const gy = 0.5 * (gyFront + gyRear) + c.metric.roadYOff;
            const pitchX = Math.max(-0.22, Math.min(0.22, -Math.atan2(gyFront - gyRear, 2.8)));
            c.mesh.position.set(c.x, gy, c.z);
            c.mesh.rotation.set(pitchX, c.yaw, 0);
            if (shadowInst) {
                shDummy.position.set(c.x, gy + 0.025, c.z);
                shDummy.rotation.set(pitchX, c.yaw, 0);
                shDummy.updateMatrix();
                shadowInst.setMatrixAt(i, shDummy.matrix);
            }

            radarPositions[i].x = c.x;
            radarPositions[i].z = c.z;
            radarPositions[i].yaw = c.yaw;
        }
        if (shadowInst) shadowInst.instanceMatrix.needsUpdate = true;

        return hitResult;
    }

    function getPositions() {
        return radarPositions;
    }

    function dispose() {
        trafficDisposed = true;
        scene.remove(group);
        beaconGeo.dispose();
        lightStripGeo.dispose();
        shadowGeo.dispose();
        shadowTex.dispose();
        shadowMat.dispose();
        shadowInst?.dispose?.();
        headLightMat.dispose();
        tailLightMat.dispose();
        policeBodyMat.dispose();
        beaconBlueMat.dispose();
        beaconRedMat.dispose();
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
