import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// ============================================================================
// SCIENTIFIC DATA DICTIONARY
// ============================================================================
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

// ============================================================================
// SCENE, CAMERA, RENDERER & GROUPS SETUP
// ============================================================================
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

// ============================================================================
// CINEMATIC BLOOM POST-PROCESSING (EffectComposer + UnrealBloomPass)
// ============================================================================
const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.75,  // strength
    0.4,   // radius
    0.65   // threshold
);
const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 5.5;
controls.maxDistance = 65;
controls.target.set(0, 0, 0);

// Organized Scene Groups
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

// Simulation State
const state = {
    isSpinning: true,
    spinSpeed: 1.0,
    dopplerEnabled: true,
    bloomEnabled: true
};

// Shared soft radial glow texture generator
function createRadialGlowTexture(innerColor, midColor, outerColor) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createRadialGradient(
        size / 2, size / 2, 0,
        size / 2, size / 2, size / 2
    );
    gradient.addColorStop(0.0, innerColor);
    gradient.addColorStop(0.45, midColor);
    gradient.addColorStop(1.0, outerColor);

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
}

const particleTexture = createRadialGlowTexture(
    'rgba(255, 255, 255, 1.0)',
    'rgba(255, 180, 90, 0.55)',
    'rgba(255, 80, 20, 0.0)'
);

const jetParticleTexture = createRadialGlowTexture(
    'rgba(255, 255, 255, 1.0)',
    'rgba(130, 180, 255, 0.65)',
    'rgba(100, 60, 255, 0.0)'
);

// ============================================================================
// CORE SCENE CREATION FUNCTIONS
// ============================================================================
let lensedEinsteinRing = null;

function createBlackHole() {
    const eventHorizonRadius = 2.12; //[cite: 2, 3, 4]
    const photonSphereRadius = eventHorizonRadius * 1.5; //[cite: 2, 3, 4]

    const horizonGeo = new THREE.SphereGeometry(eventHorizonRadius, 64, 64);
    const horizonMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    holeGroup.add(new THREE.Mesh(horizonGeo, horizonMat));

    const shadowHaloGeo = new THREE.SphereGeometry(eventHorizonRadius * 1.04, 48, 48);
    const shadowHaloMat = new THREE.MeshBasicMaterial({
        color: 0xff8c3b,
        transparent: true,
        opacity: 0.14,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    holeGroup.add(new THREE.Mesh(shadowHaloGeo, shadowHaloMat));

    const photonTorusGeo = new THREE.TorusGeometry(photonSphereRadius, 0.045, 24, 128);
    const photonTorusMat = new THREE.MeshBasicMaterial({
        color: 0xffc878,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    const photonRing = new THREE.Mesh(photonTorusGeo, photonTorusMat);
    photonRing.rotation.x = Math.PI / 2;
    holeGroup.add(photonRing);

    const photonHaloGeo = new THREE.TorusGeometry(photonSphereRadius, 0.14, 16, 128);
    const photonHaloMat = new THREE.MeshBasicMaterial({
        color: 0xff9138,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    const photonHalo = new THREE.Mesh(photonHaloGeo, photonHaloMat);
    photonHalo.rotation.x = Math.PI / 2;
    holeGroup.add(photonHalo);

    const lensingGroup = new THREE.Group();
    const innerLensedGeo = new THREE.RingGeometry(eventHorizonRadius * 1.08, eventHorizonRadius * 1.38, 96);
    const innerLensedMat = new THREE.MeshBasicMaterial({
        color: 0xffae52,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    lensingGroup.add(new THREE.Mesh(innerLensedGeo, innerLensedMat));

    const outerEinsteinGeo = new THREE.RingGeometry(photonSphereRadius * 0.96, photonSphereRadius * 1.08, 96);
    const outerEinsteinMat = new THREE.MeshBasicMaterial({
        color: 0xffe0a3,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    lensingGroup.add(new THREE.Mesh(outerEinsteinGeo, outerEinsteinMat));

    lensedEinsteinRing = lensingGroup;
    holeGroup.add(lensingGroup);
}

let diskGeometryRef = null;
let diskBaseColors = null;
let diskAngles = null;
let diskRadii = null;

function createAccretionDisk() {
    const particleCount = 14000;
    const innerRadius = 3.6;
    const outerRadius = 14.5;

    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    diskBaseColors = new Float32Array(particleCount * 3);
    diskAngles = new Float32Array(particleCount);
    diskRadii = new Float32Array(particleCount);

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
        size: 0.21,
        map: particleTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });

    const diskParticles = new THREE.Points(diskGeometry, diskMaterial);
    diskParticles.name = 'accretionParticles';
    diskGroup.add(diskParticles);

    const ringGeo = new THREE.RingGeometry(innerRadius * 0.95, outerRadius * 0.92, 96, 1);
    const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff6a1a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    const baseGlowRing = new THREE.Mesh(ringGeo, ringMat);
    baseGlowRing.rotation.x = Math.PI / 2;
    baseGlowRing.position.y = -0.05;
    diskGroup.add(baseGlowRing);

    diskGroup.rotation.z = 0.08;
}

// Doppler Beaming Physics
function applyDopplerBeaming(rotationAngle) {
    if (!diskGeometryRef || !diskBaseColors) return;
    const colAttr = diskGeometryRef.attributes.color;
    const colArray = colAttr.array;
    const count = diskAngles.length;

    for (let i = 0; i < count; i++) {
        const idx = i * 3;
        if (!state.dopplerEnabled) {
            colArray[idx] = diskBaseColors[idx];
            colArray[idx + 1] = diskBaseColors[idx + 1];
            colArray[idx + 2] = diskBaseColors[idx + 2];
            continue;
        }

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

let jetGeometryRef = null;
let jetSpeeds = null;

function createRelativisticJets() {
    const jetParticleCount = 4000;
    const maxJetHeight = 20.0;
    const minJetHeight = 2.15;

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
        if (heightNorm < 0.3) {
            c.lerpColors(coreColor, midColor, heightNorm / 0.3);
        } else {
            c.lerpColors(midColor, tipColor, (heightNorm - 0.3) / 0.7);
        }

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
        size: 0.24,
        map: jetParticleTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });

    jetsGroup.add(new THREE.Points(jetGeo, jetMat));
    jetsGroup.rotation.z = 0.08;
}

function updateRelativisticJets(delta, spinMultiplier) {
    if (!jetGeometryRef || !jetsGroup.visible) return;

    const posAttr = jetGeometryRef.attributes.position;
    const array = posAttr.array;
    const minJetHeight = 2.15;
    const maxJetHeight = 20.0;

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

function createStarfield() {
    const starCount = 4500;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const coolPalette = [
        new THREE.Color(0x9bb8ff),
        new THREE.Color(0xbfd4ff),
        new THREE.Color(0x8aa2d8),
        new THREE.Color(0xd6e2ff),
        new THREE.Color(0xa698d1)
    ];

    for (let i = 0; i < starCount; i++) {
        const radius = 75 + Math.random() * 185;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);

        positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = radius * Math.cos(phi);

        const baseColor = coolPalette[Math.floor(Math.random() * coolPalette.length)];
        const dimFactor = 0.45 + Math.random() * 0.55;

        colors[i * 3] = baseColor.r * dimFactor;
        colors[i * 3 + 1] = baseColor.g * dimFactor;
        colors[i * 3 + 2] = baseColor.b * dimFactor;
    }

    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMaterial = new THREE.PointsMaterial({
        size: 0.45,
        vertexColors: true,
        transparent: true,
        opacity: 0.75,
        depthWrite: false
    });

    scene.add(new THREE.Points(starGeometry, starMaterial));
}

/**
 * Spacetime Grid featuring Flamm's Paraboloid vertical dip 
 * + Kerr Lense-Thirring Frame-Dragging Azimuthal Vortex Twist
 */
function createSpacetimeGrid() {
    const minRadius = 2.15;
    const maxRadius = 22.0;
    const circleCount = 14;
    const radialLines = 24;
    const circleSegments = 96;
    const Rs = 2.12;
    const aStar = 0.82; //[cite: 2, 3, 4]

    function getGravityWarpY(r) {
        const safeR = Math.max(r, Rs);
        const maxFlamm = 2 * Math.sqrt(Rs * (maxRadius - Rs));
        return (2 * Math.sqrt(Rs * (safeR - Rs)) - maxFlamm) * 0.38 - 0.75;
    }

    function getFrameDragAngleOffset(r) {
        return (aStar * 6.5) / Math.pow(r, 1.65);
    }

    const circleMaterial = new THREE.LineBasicMaterial({
        color: 0x7b3fe4,
        transparent: true,
        opacity: 0.38
    });

    const innerCircleMaterial = new THREE.LineBasicMaterial({
        color: 0xd94e34,
        transparent: true,
        opacity: 0.55
    });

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

    const radialMaterial = new THREE.LineBasicMaterial({
        color: 0x9b4d96,
        transparent: true,
        opacity: 0.42
    });

    const radialSteps = 60;
    for (let rIdx = 0; rIdx < radialLines; rIdx++) {
        const baseAngle = (rIdx / radialLines) * Math.PI * 2;
        const points = [];

        for (let step = 0; step <= radialSteps; step++) {
            const t = step / radialSteps;
            const radius = minRadius + t * (maxRadius - minRadius);
            const y = getGravityWarpY(radius);
            const twistedAngle = baseAngle + getFrameDragAngleOffset(radius);

            points.push(
                new THREE.Vector3(
                    Math.cos(twistedAngle) * radius,
                    y,
                    Math.sin(twistedAngle) * radius
                )
            );
        }

        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        gridGroup.add(new THREE.Line(geometry, radialMaterial));
    }
}

const interactiveMarkerObjects = [];
const billboardRings = [];

function createScienceMarkers() {
    const markerConfigs = [
        { id: 'event-horizon', position: new THREE.Vector3(0, 2.25, 0), color: 0xff9138 },
        { id: 'photon-sphere', position: new THREE.Vector3(3.18, 0.35, 0.4), color: 0xffc46b },
        { id: 'accretion-disk', position: new THREE.Vector3(-6.8, 0.45, 3.2), color: 0xff5733 },
        { id: 'relativistic-jets', position: new THREE.Vector3(-0.65, 8.5, 0), color: 0x7b9eff }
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
        const ringMat = new THREE.MeshBasicMaterial({
            color: cfg.color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.userData = { markerId: cfg.id };
        node.add(ringMesh);

        billboardRings.push(ringMesh);
        interactiveMarkerObjects.push(coreSphere, hitSphere, ringMesh);
        markerGroup.add(node);
    });
}

// ============================================================================
// GRAVITATIONAL WAVE CHIRP SYNTHESIZER (WEB AUDIO API)
// ============================================================================
let audioCtx = null;

function playGravitationalWaveChirp() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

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

    osc.start(now);
    subOsc.start(now);
    osc.stop(now + duration);
    subOsc.stop(now + duration);
}

// ============================================================================
// INTERACTIVE TEST PARTICLE ORBITAL SANDBOX
// ============================================================================
const testParticles = [];
const maxTrailPoints = 90;

function spawnTestParticle() {
    const r = 5.5 + Math.random() * 7.0;
    const angle = Math.random() * Math.PI * 2;
    const pos = new THREE.Vector3(
        Math.cos(angle) * r,
        (Math.random() - 0.5) * 0.8,
        Math.sin(angle) * r
    );

    const GM = 28.0;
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
        trailPositions[i * 3] = pos.x;
        trailPositions[i * 3 + 1] = pos.y;
        trailPositions[i * 3 + 2] = pos.z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
        color: 0x52f296,
        transparent: true,
        opacity: 0.65
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    sandboxGroup.add(trailLine);

    testParticles.push({ mesh, trailLine, pos, vel, age: 0 });
}

function updateTestParticles(delta) {
    const dt = Math.min(delta, 0.05) * Math.max(state.spinSpeed, 0.35);
    const GM = 28.0;
    const Rs = 2.12;

    for (let i = testParticles.length - 1; i >= 0; i--) {
        const p = testParticles[i];
        p.age += dt;
        const r = p.pos.length();

        if (r <= Rs || r > 55 || p.age > 35) {
            sandboxGroup.remove(p.mesh);
            sandboxGroup.remove(p.trailLine);
            p.mesh.geometry.dispose();
            p.trailLine.geometry.dispose();
            testParticles.splice(i, 1);
            continue;
        }

        const effectiveR = Math.max(r - Rs * 0.65, 0.8);
        const accelMag = -GM / (effectiveR * effectiveR);
        const accel = p.pos.clone().normalize().multiplyScalar(accelMag);

        p.vel.addScaledVector(accel, dt);
        p.vel.multiplyScalar(1.0 - 0.015 * dt);
        p.pos.addScaledVector(p.vel, dt);

        p.mesh.position.copy(p.pos);

        const arr = p.trailLine.geometry.attributes.position.array;
        for (let k = maxTrailPoints - 1; k > 0; k--) {
            arr[k * 3] = arr[(k - 1) * 3];
            arr[k * 3 + 1] = arr[(k - 1) * 3 + 1];
            arr[k * 3 + 2] = arr[(k - 1) * 3 + 2];
        }
        arr[0] = p.pos.x;
        arr[1] = p.pos.y;
        arr[2] = p.pos.z;
        p.trailLine.geometry.attributes.position.needsUpdate = true;
    }
}

// ============================================================================
// UI CONTROLLERS & RAYCASTING
// ============================================================================
const scienceCard = document.getElementById('science-card');
const cardTitle = document.getElementById('card-title');
const cardRadius = document.getElementById('card-radius');
const cardDescription = document.getElementById('card-description');
const closeCardBtn = document.getElementById('close-card-btn');

function openInfoCard(markerId) {
    const info = SCIENCE_DATA[markerId];
    if (!info) return;
    cardTitle.textContent = info.title;
    cardRadius.textContent = info.radius;
    cardDescription.textContent = info.description;
    scienceCard.classList.remove('hidden');
}

function closeInfoCard() {
    scienceCard.classList.add('hidden');
}

closeCardBtn.addEventListener('click', closeInfoCard);

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeInfoCard();
});

document.querySelectorAll('.legend-item').forEach((item) => {
    item.addEventListener('click', () => {
        openInfoCard(item.getAttribute('data-target'));
    });
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
});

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

renderer.domElement.addEventListener('pointermove', (e) => {
    if (!markerGroup.visible) {
        renderer.domElement.style.cursor = 'grab';
        return;
    }
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    const intersects = raycaster.intersectObjects(interactiveMarkerObjects, false);
    renderer.domElement.style.cursor = intersects.length > 0 ? 'pointer' : 'grab';
});

const toggleSpinBtn = document.getElementById('toggle-spin-btn');
const resetViewBtn = document.getElementById('reset-view-btn');
const spawnParticleBtn = document.getElementById('spawn-particle-btn');
const chirpAudioBtn = document.getElementById('chirp-audio-btn');
const spinSlider = document.getElementById('spin-slider');
const spinValueDisplay = document.getElementById('spin-value-display');
const toggleDiskCheckbox = document.getElementById('toggle-disk');
const toggleGridCheckbox = document.getElementById('toggle-grid');
const toggleMarkersCheckbox = document.getElementById('toggle-markers');
const toggleJetsCheckbox = document.getElementById('toggle-jets');
const toggleDopplerCheckbox = document.getElementById('toggle-doppler');
const toggleBloomCheckbox = document.getElementById('toggle-bloom');

toggleSpinBtn.addEventListener('click', () => {
    state.isSpinning = !state.isSpinning;
    toggleSpinBtn.textContent = state.isSpinning ? 'PAUSE SPIN' : 'RESUME SPIN';
});

resetViewBtn.addEventListener('click', () => {
    camera.position.copy(DEFAULT_CAMERA_POS);
    controls.target.set(0, 0, 0);
    controls.update();
});

if (spawnParticleBtn) {
    spawnParticleBtn.addEventListener('click', spawnTestParticle);
}

if (chirpAudioBtn) {
    chirpAudioBtn.addEventListener('click', playGravitationalWaveChirp);
}

spinSlider.addEventListener('input', (e) => {
    state.spinSpeed = parseFloat(e.target.value);
    spinValueDisplay.textContent = `${state.spinSpeed.toFixed(2)}x`;
});

toggleDiskCheckbox.addEventListener('change', (e) => {
    diskGroup.visible = e.target.checked;
});

toggleGridCheckbox.addEventListener('change', (e) => {
    gridGroup.visible = e.target.checked;
});

toggleMarkersCheckbox.addEventListener('change', (e) => {
    markerGroup.visible = e.target.checked;
});

if (toggleJetsCheckbox) {
    toggleJetsCheckbox.addEventListener('change', (e) => {
        jetsGroup.visible = e.target.checked;
    });
}

if (toggleDopplerCheckbox) {
    toggleDopplerCheckbox.addEventListener('change', (e) => {
        state.dopplerEnabled = e.target.checked;
        const mainParticles = diskGroup.getObjectByName('accretionParticles');
        applyDopplerBeaming(mainParticles ? mainParticles.rotation.y : 0);
    });
}

if (toggleBloomCheckbox) {
    toggleBloomCheckbox.addEventListener('change', (e) => {
        state.bloomEnabled = e.target.checked;
    });
}

// ============================================================================
// INITIALIZE SCENE & ANIMATION LOOP
// ============================================================================
createStarfield();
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

function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta();
    elapsedTime += delta;

    frameCount++;
    fpsAccumulator += delta;
    if (fpsAccumulator >= 0.4) {
        const currentFps = Math.round(frameCount / fpsAccumulator);
        fpsCounterEl.textContent = Math.min(currentFps, 144);
        frameCount = 0;
        fpsAccumulator = 0;
    }

    if (state.isSpinning && state.spinSpeed > 0) {
        const mainParticles = diskGroup.getObjectByName('accretionParticles');
        if (mainParticles) {
            mainParticles.rotation.y += delta * 0.48 * state.spinSpeed;
            if (state.dopplerEnabled) {
                applyDopplerBeaming(mainParticles.rotation.y);
            }
        }
        gridGroup.rotation.y += delta * 0.05 * state.spinSpeed;

        updateRelativisticJets(delta, state.spinSpeed);
        updateTestParticles(delta);
    }

    if (lensedEinsteinRing) {
        lensedEinsteinRing.quaternion.copy(camera.quaternion);
    }

    billboardRings.forEach((ring, idx) => {
        ring.quaternion.copy(camera.quaternion);
        const scalePulse = 1.0 + 0.14 * Math.sin(elapsedTime * 3.2 + idx * 1.5);
        ring.scale.set(scalePulse, scalePulse, 1);
    });

    controls.update();

    if (state.bloomEnabled) {
        composer.render();
    } else {
        renderer.render(scene, camera);
    }
}

animate();

// ============================================================================
// WINDOW RESIZE HANDLER
// ============================================================================
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    composer.setSize(window.innerWidth, window.innerHeight);
});