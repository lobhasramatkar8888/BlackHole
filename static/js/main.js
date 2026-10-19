import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const SCIENCE_DATA = {
    'event-horizon': {
        title: 'Event Horizon',
        radius: '~ 1.0 Rₛ',
        description:
            'The Event Horizon is the causal gravitational boundary beyond which no electromagnetic signal or matter can escape. Once matter crosses this threshold, inward motion toward the singularity becomes inevitable and nothing can return to the outside universe.'
    },
    'photon-sphere': {
        title: 'Photon Sphere',
        radius: '~ 1.5 Rₛ',
        description:
            'The Photon Sphere is a relativistic shell where gravity is strong enough to bend light (photons) into circular orbital paths around the black hole. These orbits are dynamically unstable—any slight perturbation causes photons to either plunge inward or escape to infinity.'
    },
    'accretion-disk': {
        title: 'Accretion Disk',
        radius: '~ 2.6–10 Rₛ',
        description:
            'The Accretion Disk consists of superheated gas, plasma, and dust spiraling inward toward the black hole. Intense viscous friction, magnetic turbulence, compression, and relativistic orbital velocities heat the material to millions of degrees, emitting brilliant radiation across the spectrum.'
    },
    'relativistic-jets': {
        title: 'Relativistic Jets',
        radius: 'Polar Axis (> 20 Rₛ)',
        description:
            'Twisted magnetic field lines anchored in the spinning accretion disk and frame-dragged by the Kerr black hole launch collimated twin beams of ionized plasma from the poles at nearly the speed of light.'
    }
};

const container = document.getElementById('canvas-container');

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x05070d, 0.0045);

const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);
const DEFAULT_CAMERA_POS = new THREE.Vector3(0, 7.5, 22);
camera.position.copy(DEFAULT_CAMERA_POS);

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.75, 0.4, 0.65
);
const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 5.5;
controls.maxDistance = 120;
controls.target.set(0, 0, 0);

const holeGroup = new THREE.Group();
const diskGroup = new THREE.Group();
const jetsGroup = new THREE.Group();
const gridGroup = new THREE.Group();
const markerGroup = new THREE.Group();
const sandboxGroup = new THREE.Group();

scene.add(holeGroup);
scene.add(diskGroup);
scene.add(jetsGroup);
scene.add(gridGroup);
scene.add(markerGroup);
scene.add(sandboxGroup);

// Simulation State (Mass and Spin dynamically adjustable)
const state = {
    isSpinning: true,
    spinSpeed: 1.0,
    mass: 12.4,        // Solar masses
    spinParam: 0.82,   // a*
    lensingEnabled: true,
    cameraMode: 'manual' // 'manual', 'orbit', 'photon', 'plunge'
};

function getRs() {
    // Schwarzschild radius scales proportionally with mass
    return 2.12 * (state.mass / 12.4);
}

const REFERENCE_RS = 2.12;
const REFERENCE_GM = 28.0;
const DISK_INNER_RS = 3.6 / REFERENCE_RS;
const DISK_OUTER_RS = 14.5 / REFERENCE_RS;
const JET_MAX_HEIGHT_RS = 20.0 / REFERENCE_RS;
const GRID_MAX_RADIUS_RS = 22.0 / REFERENCE_RS;

function getGravitationalParameter() {
    return REFERENCE_GM * (state.mass / 12.4);
}

function updateZoomLimits() {
    controls.minDistance = Math.max(5.5, getRs() * 2.2);
}

function preserveMassFraming(previousRs) {
    if (state.cameraMode !== 'manual' || previousRs <= 0) return;

    const cameraOffset = camera.position.clone().sub(controls.target);
    const currentDistance = cameraOffset.length();
    const distanceScale = getRs() / previousRs;
    const nextDistance = THREE.MathUtils.clamp(
        currentDistance * distanceScale,
        controls.minDistance,
        controls.maxDistance
    );

    camera.position.copy(controls.target).add(cameraOffset.normalize().multiplyScalar(nextDistance));
    controls.update();
}

function createRadialGlowTexture(innerColor, midColor, outerColor) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0.0, innerColor);
    gradient.addColorStop(0.45, midColor);
    gradient.addColorStop(1.0, outerColor);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
}

const particleTexture = createRadialGlowTexture('rgba(255, 255, 255, 1.0)', 'rgba(255, 180, 90, 0.55)', 'rgba(255, 80, 20, 0.0)');
const jetParticleTexture = createRadialGlowTexture('rgba(255, 255, 255, 1.0)', 'rgba(130, 180, 255, 0.65)', 'rgba(100, 60, 255, 0.0)');

let lensedEinsteinRing = null;

function createBlackHole() {
    const Rs = getRs();
    const photonSphereRadius = Rs * 1.5;

    const horizonGeo = new THREE.SphereGeometry(Rs, 64, 64);
    const horizonMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    holeGroup.add(new THREE.Mesh(horizonGeo, horizonMat));

    const shadowHaloGeo = new THREE.SphereGeometry(Rs * 1.04, 48, 48);
    const shadowHaloMat = new THREE.MeshBasicMaterial({
        color: 0xff8c3b, transparent: true, opacity: 0.14, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false
    });
    holeGroup.add(new THREE.Mesh(shadowHaloGeo, shadowHaloMat));

    const photonTorusGeo = new THREE.TorusGeometry(photonSphereRadius, 0.045, 24, 128);
    const photonTorusMat = new THREE.MeshBasicMaterial({ color: 0xffc878, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false });
    const photonRing = new THREE.Mesh(photonTorusGeo, photonTorusMat);
    photonRing.rotation.x = Math.PI / 2;
    holeGroup.add(photonRing);

    const photonHaloGeo = new THREE.TorusGeometry(photonSphereRadius, 0.14, 16, 128);
    const photonHaloMat = new THREE.MeshBasicMaterial({ color: 0xff9138, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
    const photonHalo = new THREE.Mesh(photonHaloGeo, photonHaloMat);
    photonHalo.rotation.x = Math.PI / 2;
    holeGroup.add(photonHalo);

    const lensingGroup = new THREE.Group();
    const innerLensedGeo = new THREE.RingGeometry(Rs * 1.08, Rs * 1.38, 96);
    const innerLensedMat = new THREE.MeshBasicMaterial({ color: 0xffae52, side: THREE.DoubleSide, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false });
    lensingGroup.add(new THREE.Mesh(innerLensedGeo, innerLensedMat));

    const outerEinsteinGeo = new THREE.RingGeometry(photonSphereRadius * 0.96, photonSphereRadius * 1.08, 96);
    const outerEinsteinMat = new THREE.MeshBasicMaterial({ color: 0xffe0a3, side: THREE.DoubleSide, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
    lensingGroup.add(new THREE.Mesh(outerEinsteinGeo, outerEinsteinMat));

    lensedEinsteinRing = lensingGroup;
    holeGroup.add(lensingGroup);
}

let diskGeometryRef = null;
let diskBaseColors = null;
let diskAngles = null;
let diskRadii = null;
let diskHeights = null;

function createAccretionDisk() {
    const particleCount = 14000;
    const innerRadius = getRs() * DISK_INNER_RS;
    const outerRadius = getRs() * DISK_OUTER_RS;

    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    diskBaseColors = new Float32Array(particleCount * 3);
    diskAngles = new Float32Array(particleCount);
    diskRadii = new Float32Array(particleCount);
    diskHeights = new Float32Array(particleCount);

    const colorInner = new THREE.Color(0xfff3b0);
    const colorMid = new THREE.Color(0xff8c2b);
    const colorOuter = new THREE.Color(0xb8251e);

    for (let i = 0; i < particleCount; i++) {
        const t = Math.pow(Math.random(), 1.45);
        const radius = innerRadius + t * (outerRadius - innerRadius);
        const angle = Math.random() * Math.PI * 2;
        const verticalSpread = (0.08 + t * 0.42) * (Math.random() - 0.5);

        diskAngles[i] = angle;
        diskRadii[i] = radius;
        diskHeights[i] = verticalSpread;

        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 1] = verticalSpread;
        positions[i * 3 + 2] = Math.sin(angle) * radius;

        const particleColor = new THREE.Color();
        if (t < 0.35) {
            particleColor.lerpColors(colorInner, colorMid, t / 0.35);
        } else {
            particleColor.lerpColors(colorMid, colorOuter, (t - 0.35) / 0.65);
        }

        colors[i * 3] = particleColor.r;
        colors[i * 3 + 1] = particleColor.g;
        colors[i * 3 + 2] = particleColor.b;
        diskBaseColors[i * 3] = particleColor.r;
        diskBaseColors[i * 3 + 1] = particleColor.g;
        diskBaseColors[i * 3 + 2] = particleColor.b;
    }

    const diskGeometry = new THREE.BufferGeometry();
    diskGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    diskGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    diskGeometryRef = diskGeometry;

    const diskMaterial = new THREE.PointsMaterial({
        size: 0.21, map: particleTexture, vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false
    });

    const diskParticles = new THREE.Points(diskGeometry, diskMaterial);
    diskParticles.name = 'accretionParticles';
    diskGroup.add(diskParticles);
    diskGroup.rotation.z = 0.08;
}

function applyDopplerBeaming(rotationAngle) {
    if (!diskGeometryRef || !diskBaseColors) return;
    const colAttr = diskGeometryRef.attributes.color;
    const colArray = colAttr.array;
    const count = diskAngles.length;

    for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const currentAngle = diskAngles[i] - rotationAngle;
        const approachFactor = Math.cos(currentAngle);
        const speedWeight = Math.min(4.5 / diskRadii[i], 1.0);
        const boost = 1.0 + approachFactor * 0.48 * speedWeight;

        colArray[idx] = Math.min(diskBaseColors[idx] * boost * 1.15, 1.0);
        colArray[idx + 1] = Math.min(diskBaseColors[idx + 1] * Math.pow(boost, 1.25), 1.0);
        colArray[idx + 2] = Math.min(diskBaseColors[idx + 2] * Math.pow(boost, 1.8) + (approachFactor > 0 ? approachFactor * 0.18 * speedWeight : 0), 1.0);
    }

    colAttr.needsUpdate = true;
}

function updateAccretionDisk(delta) {
    if (!diskGeometryRef || !diskAngles || !diskRadii || !diskHeights) return;

    const positions = diskGeometryRef.attributes.position.array;
    const gravitationalParameter = getGravitationalParameter();
    const referenceRadius = REFERENCE_RS * DISK_INNER_RS;

    for (let i = 0; i < diskAngles.length; i++) {
        const radius = diskRadii[i];
        const angularSpeed = 0.48 * Math.sqrt(
            (gravitationalParameter / Math.pow(radius, 3)) /
            (REFERENCE_GM / Math.pow(referenceRadius, 3))
        );
        diskAngles[i] += angularSpeed * delta * state.spinSpeed;

        const idx = i * 3;
        positions[idx] = Math.cos(diskAngles[i]) * radius;
        positions[idx + 1] = diskHeights[i];
        positions[idx + 2] = Math.sin(diskAngles[i]) * radius;
    }

    diskGeometryRef.attributes.position.needsUpdate = true;
    applyDopplerBeaming(0);
}

let jetGeometryRef = null;
let jetSpeeds = null;

function createRelativisticJets() {
    const jetParticleCount = 4000;
    const maxJetHeight = getRs() * JET_MAX_HEIGHT_RS;
    const minJetHeight = getRs() * 1.014;

    const positions = new Float32Array(jetParticleCount * 3);
    const colors = new Float32Array(jetParticleCount * 3);
    jetSpeeds = new Float32Array(jetParticleCount);

    const coreColor = new THREE.Color(0xe6f2ff);
    const midColor = new THREE.Color(0x6b9fff);
    const tipColor = new THREE.Color(0x884dff);

    for (let i = 0; i < jetParticleCount; i++) {
        const direction = i % 2 === 0 ? 1 : -1;
        const heightNorm = Math.random();
        const y = direction * (minJetHeight + heightNorm * (maxJetHeight - minJetHeight));
        const maxConeRadius = 0.12 + Math.pow(heightNorm, 1.35) * 1.65;
        const r = Math.random() * maxConeRadius;
        const angle = Math.random() * Math.PI * 2;

        positions[i * 3] = Math.cos(angle) * r;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = Math.sin(angle) * r;
        jetSpeeds[i] = 8.0 + Math.random() * 10.0;

        const c = new THREE.Color();
        if (heightNorm < 0.3) c.lerpColors(coreColor, midColor, heightNorm / 0.3);
        else c.lerpColors(midColor, tipColor, (heightNorm - 0.3) / 0.7);

        const fade = 1.0 - Math.pow(heightNorm, 1.8) * 0.65;
        colors[i * 3] = c.r * fade;
        colors[i * 3 + 1] = c.g * fade;
        colors[i * 3 + 2] = c.b * fade;
    }

    const jetGeo = new THREE.BufferGeometry();
    jetGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    jetGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    jetGeometryRef = jetGeo;

    const jetMat = new THREE.PointsMaterial({
        size: 0.24, map: jetParticleTexture, vertexColors: true, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false
    });

    jetsGroup.add(new THREE.Points(jetGeo, jetMat));
    jetsGroup.rotation.z = 0.08;
}

function updateRelativisticJets(delta, spinMultiplier) {
    if (!jetGeometryRef || !jetsGroup.visible) return;
    const posAttr = jetGeometryRef.attributes.position;
    const array = posAttr.array;
    const minJetHeight = getRs();
    const maxJetHeight = getRs() * JET_MAX_HEIGHT_RS;

    for (let i = 0; i < jetSpeeds.length; i++) {
        const idx = i * 3;
        const currentY = array[idx + 1];
        const dir = currentY >= 0 ? 1 : -1;
        let nextAbsY = Math.abs(currentY) + jetSpeeds[i] * delta * Math.max(spinMultiplier, 0.25);
        const twistAngle = delta * 2.2 * dir * spinMultiplier;
        const x = array[idx];
        const z = array[idx + 2];
        array[idx] = x * Math.cos(twistAngle) - z * Math.sin(twistAngle);
        array[idx + 2] = x * Math.sin(twistAngle) + z * Math.cos(twistAngle);

        if (nextAbsY > maxJetHeight) {
            nextAbsY = minJetHeight + Math.random() * 0.8;
            const resetAngle = Math.random() * Math.PI * 2;
            const resetR = Math.random() * 0.14;
            array[idx] = Math.cos(resetAngle) * resetR;
            array[idx + 2] = Math.sin(resetAngle) * resetR;
        } else {
            const expansion = 1.0 + delta * 0.45;
            array[idx] *= expansion;
            array[idx + 2] *= expansion;
        }
        array[idx + 1] = dir * nextAbsY;
    }
    posAttr.needsUpdate = true;
}

let starfieldGeometryRef = null;
let starfieldBasePositions = null;

function createStarfield() {
    const starCount = 4500;
    const positions = new Float32Array(starCount * 3);
    const basePositions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const coolPalette = [
        new THREE.Color(0x9bb8ff), new THREE.Color(0xbfd4ff), new THREE.Color(0x8aa2d8), new THREE.Color(0xd6e2ff), new THREE.Color(0xa698d1)
    ];

    for (let i = 0; i < starCount; i++) {
        const radius = 75 + Math.random() * 185;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);

        const x = radius * Math.sin(phi) * Math.cos(theta);
        const y = radius * Math.sin(phi) * Math.sin(theta);
        const z = radius * Math.cos(phi);

        positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
        basePositions[i * 3] = x; basePositions[i * 3 + 1] = y; basePositions[i * 3 + 2] = z;

        const baseColor = coolPalette[Math.floor(Math.random() * coolPalette.length)];
        const dimFactor = 0.45 + Math.random() * 0.55;
        colors[i * 3] = baseColor.r * dimFactor;
        colors[i * 3 + 1] = baseColor.g * dimFactor;
        colors[i * 3 + 2] = baseColor.b * dimFactor;
    }

    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    starfieldGeometryRef = starGeometry;
    starfieldBasePositions = basePositions;

    const starMaterial = new THREE.PointsMaterial({ size: 0.45, vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false });
    scene.add(new THREE.Points(starGeometry, starMaterial));
}

// Feature 2: Gravitational Lensing Starfield Distortion
function updateGravitationalLensing() {
    if (!starfieldGeometryRef || !starfieldBasePositions) return;
    const posAttr = starfieldGeometryRef.attributes.position;
    const posArr = posAttr.array;
    const Rs = getRs();

    for (let i = 0; i < starfieldBasePositions.length / 3; i++) {
        const idx = i * 3;
        const bx = starfieldBasePositions[idx];
        const by = starfieldBasePositions[idx + 1];
        const bz = starfieldBasePositions[idx + 2];

        if (!state.lensingEnabled) {
            posArr[idx] = bx; posArr[idx + 1] = by; posArr[idx + 2] = bz;
            continue;
        }

        // Project star vector onto camera/plane to simulate deflection around the black hole center (0,0,0)
        const distSq = bx * bx + by * by + bz * bz;
        const dist = Math.sqrt(distSq);
        // Einstein Ring bending deflection factor proportional to mass (Rs)
        const deflection = (Rs * 6.5) / Math.max(dist, Rs * 1.1);

        // Deflect stars outward away from center simulating gravitational light bending
        const factor = 1.0 + deflection / dist;
        posArr[idx] = bx * factor;
        posArr[idx + 1] = by * factor;
        posArr[idx + 2] = bz * factor;
    }
    posAttr.needsUpdate = true;
}

function createSpacetimeGrid() {
    gridGroup.clear();
    const minRadius = getRs();
    const maxRadius = getRs() * GRID_MAX_RADIUS_RS;
    const circleCount = 14;
    const radialLines = 24;
    const circleSegments = 96;
    const Rs = getRs();

    function getGravityWarpY(r) {
        const safeR = Math.max(r, Rs);
        const maxFlamm = 2 * Math.sqrt(Rs * (maxRadius - Rs));
        return (2 * Math.sqrt(Rs * (safeR - Rs)) - maxFlamm) * 0.38 - 0.75;
    }

    function getFrameDragAngleOffset(r) {
        return (state.spinParam * 6.5) / Math.pow(r, 1.65);
    }

    const circleMaterial = new THREE.LineBasicMaterial({ color: 0x7b3fe4, transparent: true, opacity: 0.38 });
    const innerCircleMaterial = new THREE.LineBasicMaterial({ color: 0xd94e34, transparent: true, opacity: 0.55 });

    for (let c = 0; c < circleCount; c++) {
        const t = c / (circleCount - 1);
        const radius = minRadius + Math.pow(t, 1.25) * (maxRadius - minRadius);
        const y = getGravityWarpY(radius);

        const points = [];
        for (let s = 0; s <= circleSegments; s++) {
            const angle = (s / circleSegments) * Math.PI * 2;
            points.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
        }

        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const mat = c < 5 ? innerCircleMaterial : circleMaterial;
        gridGroup.add(new THREE.Line(geometry, mat));
    }

    const radialMaterial = new THREE.LineBasicMaterial({ color: 0x9b4d96, transparent: true, opacity: 0.42 });
    const radialSteps = 60;
    for (let rIdx = 0; rIdx < radialLines; rIdx++) {
        const baseAngle = (rIdx / radialLines) * Math.PI * 2;
        const points = [];

        for (let step = 0; step <= radialSteps; step++) {
            const t = step / radialSteps;
            const radius = minRadius + t * (maxRadius - minRadius);
            const y = getGravityWarpY(radius);
            const twistedAngle = baseAngle + getFrameDragAngleOffset(radius);

            points.push(new THREE.Vector3(Math.cos(twistedAngle) * radius, y, Math.sin(twistedAngle) * radius));
        }

        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        gridGroup.add(new THREE.Line(geometry, radialMaterial));
    }
}

const interactiveMarkerObjects = [];
const billboardRings = [];

function createScienceMarkers() {
    markerGroup.clear();
    interactiveMarkerObjects.length = 0;
    billboardRings.length = 0;

    const Rs = getRs();
    const markerConfigs = [
        { id: 'event-horizon', position: new THREE.Vector3(0, Rs * 1.06, 0), color: 0xff9138 },
        { id: 'photon-sphere', position: new THREE.Vector3(Rs * 1.5, 0.35, 0.4), color: 0xffc46b },
        { id: 'accretion-disk', position: new THREE.Vector3(-6.8 * (Rs / REFERENCE_RS), 0.45 * (Rs / REFERENCE_RS), 3.2 * (Rs / REFERENCE_RS)), color: 0xff5733 },
        { id: 'relativistic-jets', position: new THREE.Vector3(-0.65, Rs * 4.0, 0), color: 0x7b9eff }
    ];

    markerConfigs.forEach((cfg) => {
        const node = new THREE.Group();
        node.position.copy(cfg.position);
        node.userData = { markerId: cfg.id };

        const sphereGeo = new THREE.SphereGeometry(0.18, 24, 24);
        const sphereMat = new THREE.MeshBasicMaterial({ color: cfg.color });
        const coreSphere = new THREE.Mesh(sphereGeo, sphereMat);
        coreSphere.userData = { markerId: cfg.id };
        node.add(coreSphere);

        const hitGeo = new THREE.SphereGeometry(0.65, 16, 16);
        const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false });
        const hitSphere = new THREE.Mesh(hitGeo, hitMat);
        hitSphere.userData = { markerId: cfg.id };
        node.add(hitSphere);

        const ringGeo = new THREE.RingGeometry(0.32, 0.42, 32);
        const ringMat = new THREE.MeshBasicMaterial({ color: cfg.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.userData = { markerId: cfg.id };
        node.add(ringMesh);

        billboardRings.push(ringMesh);
        interactiveMarkerObjects.push(coreSphere, hitSphere, ringMesh);
        markerGroup.add(node);
    });
}

function rebuildBlackHoleScene() {
    holeGroup.clear();
    diskGroup.clear();
    jetsGroup.clear();
    createBlackHole();
    createAccretionDisk();
    createRelativisticJets();
    createSpacetimeGrid();
    createScienceMarkers();
}

// Feature 3: Gravitational Wave Chirp Audio Synthesizer
let audioCtx = null;
function playGravitationalWaveChirp() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const now = audioCtx.currentTime;
    const duration = 2.4;
    const osc = audioCtx.createOscillator();
    const subOsc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.type = 'sine';
    subOsc.type = 'triangle';
    osc.frequency.setValueAtTime(38, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + duration * 0.72);
    osc.frequency.exponentialRampToValueAtTime(480, now + duration * 0.94);
    osc.frequency.exponentialRampToValueAtTime(90, now + duration);

    subOsc.frequency.setValueAtTime(19, now);
    subOsc.frequency.exponentialRampToValueAtTime(240, now + duration * 0.94);

    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(0.18, now + duration * 0.7);
    gainNode.gain.exponentialRampToValueAtTime(0.42, now + duration * 0.94);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gainNode);
    subOsc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    osc.start(now); subOsc.start(now);
    osc.stop(now + duration); subOsc.stop(now + duration);
}

// Interactive Test Particle Orbital Sandbox
const testParticles = [];
const maxTrailPoints = 90;

function spawnTestParticle() {
    const Rs = getRs();
    const minimumSpawnRadius = Math.max(5.5, Rs * 2.75);
    const maximumSpawnRadius = Math.max(minimumSpawnRadius + 7.0, Rs * 6.0);
    const r = minimumSpawnRadius + Math.random() * (maximumSpawnRadius - minimumSpawnRadius);
    const angle = Math.random() * Math.PI * 2;
    const pos = new THREE.Vector3(Math.cos(angle) * r, (Math.random() - 0.5) * 0.8, Math.sin(angle) * r);
    const GM = getGravitationalParameter();
    const circularSpeed = Math.sqrt(GM / r);
    const eccentricityFactor = 0.78 + Math.random() * 0.28;
    const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const vel = tangent.multiplyScalar(circularSpeed * eccentricityFactor);

    const sphereGeo = new THREE.SphereGeometry(0.16, 16, 16);
    const sphereMat = new THREE.MeshBasicMaterial({ color: 0x52f296 });
    const mesh = new THREE.Mesh(sphereGeo, sphereMat);
    mesh.position.copy(pos);
    sandboxGroup.add(mesh);

    const trailPositions = new Float32Array(maxTrailPoints * 3);
    for (let i = 0; i < maxTrailPoints; i++) {
        trailPositions[i * 3] = pos.x; trailPositions[i * 3 + 1] = pos.y; trailPositions[i * 3 + 2] = pos.z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({ color: 0x52f296, transparent: true, opacity: 0.65 });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    sandboxGroup.add(trailLine);

    testParticles.push({ mesh, trailLine, pos, vel, age: 0 });
}

function removeTestParticle(index) {
    const particle = testParticles[index];
    sandboxGroup.remove(particle.mesh);
    sandboxGroup.remove(particle.trailLine);
    particle.mesh.geometry.dispose();
    particle.mesh.material.dispose();
    particle.trailLine.geometry.dispose();
    particle.trailLine.material.dispose();
    testParticles.splice(index, 1);
}

function updateTestParticles(delta) {
    const dt = Math.min(delta, 0.05) * Math.max(state.spinSpeed, 0.35);
    const GM = getGravitationalParameter();
    const Rs = getRs();

    for (let i = testParticles.length - 1; i >= 0; i--) {
        const p = testParticles[i];
        p.age += dt;
        if (p.pos.length() <= Rs || p.pos.length() > 55 || p.age > 35) {
            removeTestParticle(i);
            continue;
        }

        const effectiveR = Math.max(p.pos.length() - Rs * 0.65, 0.8);
        const initialAcceleration = p.pos.clone().normalize().multiplyScalar(-GM / (effectiveR * effectiveR));
        p.vel.addScaledVector(initialAcceleration, dt * 0.5);
        p.pos.addScaledVector(p.vel, dt);

        if (p.pos.length() <= Rs || p.pos.length() > 55) {
            removeTestParticle(i);
            continue;
        }

        const nextEffectiveR = Math.max(p.pos.length() - Rs * 0.65, 0.8);
        const finalAcceleration = p.pos.clone().normalize().multiplyScalar(-GM / (nextEffectiveR * nextEffectiveR));
        p.vel.addScaledVector(finalAcceleration, dt * 0.5);
        p.mesh.position.copy(p.pos);

        const arr = p.trailLine.geometry.attributes.position.array;
        for (let k = maxTrailPoints - 1; k > 0; k--) {
            arr[k * 3] = arr[(k - 1) * 3];
            arr[k * 3 + 1] = arr[(k - 1) * 3 + 1];
            arr[k * 3 + 2] = arr[(k - 1) * 3 + 2];
        }
        arr[0] = p.pos.x; arr[1] = p.pos.y; arr[2] = p.pos.z;
        p.trailLine.geometry.attributes.position.needsUpdate = true;
    }
}

// UI & Raycasting Controllers
const hudOverlay = document.querySelector('.hud-overlay');
const hudToggleBtn = document.getElementById('hud-toggle-btn');
const scienceCard = document.getElementById('science-card');
const cardTitle = document.getElementById('card-title');
const cardRadius = document.getElementById('card-radius');
const cardDescription = document.getElementById('card-description');
const closeCardBtn = document.getElementById('close-card-btn');

function setHudVisibility(isVisible) {
    hudOverlay.classList.toggle('hud-hidden', !isVisible);
    hudToggleBtn.textContent = isVisible ? 'HIDE HUD' : 'SHOW HUD';
    hudToggleBtn.setAttribute('aria-expanded', String(isVisible));
    hudToggleBtn.setAttribute('aria-label', isVisible ? 'Hide interface panels' : 'Show interface panels');
}

hudToggleBtn.addEventListener('click', () => {
    setHudVisibility(hudOverlay.classList.contains('hud-hidden'));
});

window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setHudVisibility(hudOverlay.classList.contains('hud-hidden'));
    }
});

function openInfoCard(markerId) {
    const info = SCIENCE_DATA[markerId];
    if (!info) return;
    cardTitle.textContent = info.title;
    cardRadius.textContent = info.radius;
    cardDescription.textContent = info.description;
    scienceCard.classList.remove('hidden');
}

function closeInfoCard() { scienceCard.classList.add('hidden'); }
closeCardBtn.addEventListener('click', closeInfoCard);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeInfoCard(); });

document.querySelectorAll('.legend-item').forEach((item) => {
    item.addEventListener('click', () => { openInfoCard(item.getAttribute('data-target')); });
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

renderer.domElement.addEventListener('pointerdown', (e) => { pointerDownPos = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => {
    const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (moveDist > 6 || !markerGroup.visible) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const intersects = raycaster.intersectObjects(interactiveMarkerObjects, false);
    if (intersects.length > 0) {
        const hitMarkerId = intersects[0].object.userData.markerId;
        if (hitMarkerId) openInfoCard(hitMarkerId);
    }
});

// UI Control bindings
const toggleSpinBtn = document.getElementById('toggle-spin-btn');
const resetViewBtn = document.getElementById('reset-view-btn');
const spawnParticleBtn = document.getElementById('spawn-particle-btn');
const chirpAudioBtn = document.getElementById('chirp-audio-btn');
const modeOrbitBtn = document.getElementById('mode-orbit-btn');
const modePhotonBtn = document.getElementById('mode-photon-btn');
const modePlungeBtn = document.getElementById('mode-plunge-btn');

const massSlider = document.getElementById('mass-slider');
const massDisplay = document.getElementById('mass-value-display');
const telemetryMass = document.getElementById('telemetry-mass');

const spinParamSlider = document.getElementById('spin-param-slider');
const spinParamDisplay = document.getElementById('spin-param-display');
const telemetrySpin = document.getElementById('telemetry-spin');

const spinSlider = document.getElementById('spin-slider');
const spinValueDisplay = document.getElementById('spin-value-display');
const toggleDiskCheckbox = document.getElementById('toggle-disk');
const toggleGridCheckbox = document.getElementById('toggle-grid');
const toggleMarkersCheckbox = document.getElementById('toggle-markers');
const toggleJetsCheckbox = document.getElementById('toggle-jets');
const toggleLensingCheckbox = document.getElementById('toggle-lensing');

toggleSpinBtn.addEventListener('click', () => {
    state.isSpinning = !state.isSpinning;
    toggleSpinBtn.textContent = state.isSpinning ? 'PAUSE SPIN' : 'RESUME SPIN';
});

resetViewBtn.addEventListener('click', () => {
    state.cameraMode = 'manual';
    camera.position.copy(DEFAULT_CAMERA_POS);
    controls.target.set(0, 0, 0);
    controls.update();
});

if (spawnParticleBtn) spawnParticleBtn.addEventListener('click', spawnTestParticle);
if (chirpAudioBtn) chirpAudioBtn.addEventListener('click', playGravitationalWaveChirp);

// Feature 4: Cinematic Tour Mode triggers
modeOrbitBtn.addEventListener('click', () => { state.cameraMode = 'orbit'; });
modePhotonBtn.addEventListener('click', () => { state.cameraMode = 'photon'; });
modePlungeBtn.addEventListener('click', () => { state.cameraMode = 'plunge'; });

massSlider.addEventListener('input', (e) => {
    const previousRs = getRs();
    state.mass = parseFloat(e.target.value);
    massDisplay.textContent = `${state.mass.toFixed(1)} M☉`;
    telemetryMass.textContent = state.mass.toFixed(1);
    updateZoomLimits();
    preserveMassFraming(previousRs);
    for (let i = testParticles.length - 1; i >= 0; i--) {
        if (testParticles[i].pos.length() <= getRs()) removeTestParticle(i);
    }
    rebuildBlackHoleScene();
});

spinParamSlider.addEventListener('input', (e) => {
    state.spinParam = parseFloat(e.target.value);
    spinParamDisplay.textContent = `${state.spinParam.toFixed(2)} a*`;
    telemetrySpin.textContent = state.spinParam.toFixed(2);
    rebuildBlackHoleScene();
});

spinSlider.addEventListener('input', (e) => {
    state.spinSpeed = parseFloat(e.target.value);
    spinValueDisplay.textContent = `${state.spinSpeed.toFixed(2)}x`;
});

toggleDiskCheckbox.addEventListener('change', (e) => { diskGroup.visible = e.target.checked; });
toggleGridCheckbox.addEventListener('change', (e) => { gridGroup.visible = e.target.checked; });
toggleMarkersCheckbox.addEventListener('change', (e) => { markerGroup.visible = e.target.checked; });
if (toggleJetsCheckbox) toggleJetsCheckbox.addEventListener('change', (e) => { jetsGroup.visible = e.target.checked; });
if (toggleLensingCheckbox) toggleLensingCheckbox.addEventListener('change', (e) => { state.lensingEnabled = e.target.checked; });

// Initialize scene
createStarfield();
updateZoomLimits();
createBlackHole();
createAccretionDisk();
createRelativisticJets();
createSpacetimeGrid();
createScienceMarkers();
applyDopplerBeaming(0);

const clock = new THREE.Clock();
let elapsedTime = 0;
let frameCount = 0;
let fpsAccumulator = 0;
const fpsCounterEl = document.getElementById('fps-counter');
const testParticleCountEl = document.getElementById('test-particle-count');
const telemetryDilation = document.getElementById('telemetry-dilation');

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    elapsedTime += delta;

    frameCount++;
    fpsAccumulator += delta;
    if (fpsAccumulator >= 0.4) {
        const currentFps = Math.round(frameCount / fpsAccumulator);
        fpsCounterEl.textContent = Math.min(currentFps, 144);
        frameCount = 0; fpsAccumulator = 0;
    }

    // Feature 3: Gravitational Time Dilation Calculation (t0 / tf = sqrt(1 - Rs/r))
    const camDist = camera.position.length();
    const Rs = getRs();
    const timeDilationFactor = Math.sqrt(Math.max(1.0 - Rs / Math.max(camDist, Rs * 1.01), 0.0001));
    telemetryDilation.textContent = timeDilationFactor.toFixed(3);
    testParticleCountEl.textContent = String(testParticles.length);

    // Feature 4: Cinematic Tour Flight Modes handler
    if (state.cameraMode !== 'manual') {
        const targetPos = new THREE.Vector3();
        const lookTarget = new THREE.Vector3(0, 0, 0);

        if (state.cameraMode === 'orbit') {
            const angle = elapsedTime * 0.4;
            targetPos.set(Math.cos(angle) * 18, 5.0, Math.sin(angle) * 18);
        } else if (state.cameraMode === 'photon') {
            const angle = elapsedTime * 0.7;
            const pRad = Rs * 1.5;
            targetPos.set(Math.cos(angle) * (pRad + 1.2), 0.8, Math.sin(angle) * (pRad + 1.2));
        } else if (state.cameraMode === 'plunge') {
            // Smoothly fly camera straight toward the event horizon
            const progress = (Math.sin(elapsedTime * 0.6) + 1) * 0.5; // oscillate near/through horizon
            targetPos.set(0, 0.4, THREE.MathUtils.lerp(18, Rs * 0.95, progress));
        }

        camera.position.lerp(targetPos, 0.05);
        controls.target.lerp(lookTarget, 0.05);
    }

    if (state.isSpinning && state.spinSpeed > 0) {
        const mainParticles = diskGroup.getObjectByName('accretionParticles');
        if (mainParticles) {
            updateAccretionDisk(delta);
        }
        gridGroup.rotation.y += delta * 0.05 * state.spinSpeed;
        updateRelativisticJets(delta, state.spinSpeed);
        updateTestParticles(delta);
    }

    updateGravitationalLensing();

    if (lensedEinsteinRing) lensedEinsteinRing.quaternion.copy(camera.quaternion);

    billboardRings.forEach((ring, idx) => {
        ring.quaternion.copy(camera.quaternion);
        const scalePulse = 1.0 + 0.14 * Math.sin(elapsedTime * 3.2 + idx * 1.5);
        ring.scale.set(scalePulse, scalePulse, 1);
    });

    controls.update();
    composer.render();
}

animate();

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    composer.setSize(window.innerWidth, window.innerHeight);
});