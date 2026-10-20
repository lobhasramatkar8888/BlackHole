import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
    REFERENCE_RS,
    getGravitationalParameter as calculateGravitationalParameter,
    getISCORadius as calculateISCORadius,
    getKerrErgosphereRadius,
    getKerrConservedQuantities,
    getKerrCircularOrbit,
    advanceKerrGeodesic,
    getKerrHorizonRadius,
    getKerrPhotonOrbitRadius,
    getKerrProgradeAngularSpeed,
    getKerrShadowRadius,
    getSchwarzschildCircularOrbit,
    advanceSchwarzschildGeodesic,
    getSchwarzschildConservedQuantities,
    getSchwarzschildRadius,
    getSpawnRadiusRange
} from './physics.mjs';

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
    return getSchwarzschildRadius(state.mass);
}

function getHorizonRadius() {
    return getKerrHorizonRadius(state.mass, state.spinParam);
}

const DISK_OUTER_RS = 14.5 / REFERENCE_RS;
const JET_MAX_HEIGHT_RS = 20.0 / REFERENCE_RS;
const GRID_MAX_RADIUS_RS = 22.0 / REFERENCE_RS;

function getGravitationalParameter() {
    return calculateGravitationalParameter(state.mass);
}

function getISCORadius() {
    return calculateISCORadius(state.mass, state.spinParam);
}

function updateZoomLimits() {
    controls.minDistance = Math.max(5.5, getHorizonRadius() * 2.2);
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

let shadowLensingMesh = null;

function createBlackHole() {
    const Rs = getRs();
    const horizonRadius = getHorizonRadius();
    const photonSphereRadius = getKerrPhotonOrbitRadius(state.mass, state.spinParam);

    const horizonGeo = new THREE.SphereGeometry(horizonRadius, 64, 64);
    const horizonMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    holeGroup.add(new THREE.Mesh(horizonGeo, horizonMat));

    const ergosphereRadius = getKerrErgosphereRadius(state.mass, state.spinParam);
    const ergosphereGeo = new THREE.TorusGeometry(ergosphereRadius, 0.035, 16, 128);
    const ergosphereMat = new THREE.MeshBasicMaterial({
        color: 0x7b9eff,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    const ergosphere = new THREE.Mesh(ergosphereGeo, ergosphereMat);
    ergosphere.rotation.x = Math.PI / 2;
    holeGroup.add(ergosphere);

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

    const shadowMaterial = new THREE.ShaderMaterial({
        uniforms: {
            shadowRadius: { value: getKerrShadowRadius(state.mass, state.spinParam) },
            photonRadius: { value: photonSphereRadius },
            horizonRadius: { value: horizonRadius },
            diskInnerRadius: { value: getISCORadius() },
            diskOuterRadius: { value: getRs() * DISK_OUTER_RS },
            spin: { value: state.spinParam },
            time: { value: 0 }
        },
        vertexShader: `
            varying vec2 vUv;
            varying vec3 vWorldPosition;
            void main() {
                vUv = uv;
                vec4 worldPosition = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPosition.xyz;
                gl_Position = projectionMatrix * viewMatrix * worldPosition;
            }
        `,
        fragmentShader: `
            uniform float shadowRadius;
            uniform float photonRadius;
            uniform float horizonRadius;
            uniform float diskInnerRadius;
            uniform float diskOuterRadius;
            uniform float spin;
            uniform float time;
            varying vec2 vUv;
            varying vec3 vWorldPosition;

            void main() {
                vec3 rayPosition = cameraPosition;
                vec3 rayDirection = normalize(vWorldPosition - cameraPosition);
                float geometricMass = horizonRadius * 0.5;
                float spinLength = spin * geometricMass;
                float rayEnergy = 1.0;
                vec3 initialAngularMomentum = cross(rayPosition, rayDirection);
                float angularMomentum = initialAngularMomentum.y;
                float totalAngularMomentumSquared = dot(initialAngularMomentum,
                    initialAngularMomentum);
                float carterConstant = max(
                    totalAngularMomentumSquared - angularMomentum * angularMomentum,
                    0.0
                );
                float radialDirection = dot(rayPosition, rayDirection) >= 0.0
                    ? -1.0
                    : 1.0;
                float polarDirection = rayDirection.y >= 0.0 ? 1.0 : -1.0;
                float baseStepSize = photonRadius * 0.1;
                float minimumRadius = 1e6;
                float diskRadiance = 0.0;
                float diskCrossings = 0.0;
                bool captured = false;

                for (int i = 0; i < 72; i++) {
                    float radius = length(rayPosition);
                    float theta = acos(clamp(rayPosition.y /
                        max(radius, 0.001), -1.0, 1.0));
                    float sinTheta = max(sin(theta), 0.001);
                    float cosTheta = cos(theta);
                    float radiusSquared = radius * radius;
                    float delta = max(
                        radiusSquared - 2.0 * geometricMass * radius +
                        spinLength * spinLength,
                        0.0001
                    );
                    float sigma = radiusSquared +
                        spinLength * spinLength * cosTheta * cosTheta;
                    float radialMomentum = rayEnergy *
                        (radiusSquared + spinLength * spinLength) -
                        spinLength * angularMomentum;
                    float radialPotential = radialMomentum * radialMomentum -
                        delta * (
                            (angularMomentum - spinLength * rayEnergy) *
                            (angularMomentum - spinLength * rayEnergy) +
                            carterConstant
                        );
                    float polarPotential = carterConstant -
                        cosTheta * cosTheta * (
                            spinLength * spinLength * rayEnergy * rayEnergy +
                            angularMomentum * angularMomentum /
                            max(sinTheta * sinTheta, 0.0001)
                        );
                    minimumRadius = min(minimumRadius, radius);
                    if (radius <= horizonRadius) {
                        captured = true;
                        break;
                    }

                    float potentialScale = clamp(
                        sqrt(abs(radialPotential)) /
                        max(radiusSquared, 0.001),
                        0.08,
                        1.0
                    );
                    float nearHorizonScale = smoothstep(
                        horizonRadius,
                        horizonRadius * 3.0,
                        radius
                    );
                    float stepSize = baseStepSize * mix(
                        0.22,
                        1.0,
                        potentialScale * nearHorizonScale
                    );
                    float radialRate = radialDirection *
                        sqrt(max(radialPotential, 0.0)) / sigma;
                    float polarRate = polarDirection *
                        sqrt(max(polarPotential, 0.0)) / sigma;
                    float azimuthRate = (
                        angularMomentum / max(sinTheta * sinTheta, 0.0001) -
                        spinLength * rayEnergy +
                        spinLength * radialMomentum / delta
                    ) / sigma;
                    float timeRate = (
                        spinLength * (
                            angularMomentum -
                            spinLength * rayEnergy * sinTheta * sinTheta
                        ) +
                        (radiusSquared + spinLength * spinLength) *
                        radialMomentum / delta
                    ) / sigma;
                    float cylindricalRadius = max(
                        length(rayPosition.xz),
                        0.001
                    );
                    vec3 radialBasis = rayPosition / max(radius, 0.001);
                    vec3 polarBasis = normalize(vec3(
                        cosTheta * rayPosition.x / cylindricalRadius,
                        -sinTheta,
                        cosTheta * rayPosition.z / cylindricalRadius
                    ));
                    vec3 tangentBasis = vec3(
                        -rayPosition.z / cylindricalRadius,
                        0.0,
                        rayPosition.x / cylindricalRadius
                    );
                    rayDirection = normalize(
                        radialBasis * radialRate +
                        polarBasis * polarRate +
                        tangentBasis * azimuthRate
                    );

                    float nextY = rayPosition.y + rayDirection.y * stepSize;
                    bool crossedDisk = rayPosition.y * nextY <= 0.0;
                    if (crossedDisk && radius > diskInnerRadius &&
                        radius < diskOuterRadius) {
                        float radialFade = 1.0 -
                            smoothstep(diskInnerRadius, diskOuterRadius, radius);
                        float orbitalSpeed = min(
                            radius * sqrt((0.5 * horizonRadius) /
                                max(radius * radius * radius, 0.001)),
                            0.92
                        );
                        vec3 diskTangent = normalize(vec3(
                            -rayPosition.z, 0.0, rayPosition.x
                        ));
                        float approach = dot(diskTangent, rayDirection);
                        float lapse = sqrt(max(
                            1.0 - horizonRadius / max(radius, horizonRadius * 1.001),
                            0.08
                        ));
                        float doppler = sqrt(max(
                            (1.0 + orbitalSpeed * approach) /
                            (1.0 - orbitalSpeed * approach),
                            0.08
                        ));
                        float transfer = lapse * doppler;
                        diskRadiance += radialFade * transfer * transfer *
                            (0.18 / (1.0 + diskCrossings * 0.35));
                        diskCrossings += 1.0;
                    }
                    rayPosition += rayDirection * stepSize;
                    if (radialPotential < 0.0) {
                        radialDirection *= -1.0;
                    }
                    if (polarPotential < 0.0) {
                        polarDirection *= -1.0;
                    }
                }

                float ringDistance = abs(minimumRadius - photonRadius);
                float photonGlow = exp(-ringDistance * ringDistance * 14.0);
                float asymmetry = 0.68 + 0.32 *
                    (0.5 + rayDirection.x * 0.5);
                vec3 glowColor = mix(
                    vec3(1.0, 0.24, 0.035),
                    vec3(1.0, 0.9, 0.5),
                    asymmetry
                );
                float accretionGlow = diskRadiance * (1.0 + asymmetry);
                if (captured || minimumRadius < shadowRadius) {
                    gl_FragColor = vec4(0.0, 0.0, 0.0, 0.96);
                } else {
                    float alpha = min(photonGlow * 0.42 + accretionGlow, 0.72);
                    gl_FragColor = vec4(glowColor * (photonGlow + accretionGlow), alpha);
                }
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });
    const shadowGeometry = new THREE.PlaneGeometry(photonSphereRadius * 2.5, photonSphereRadius * 2.5);
    shadowLensingMesh = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadowLensingMesh.position.set(0, 0, photonSphereRadius * 0.02);
    shadowLensingMesh.userData.shaderMaterial = shadowMaterial;
    holeGroup.add(shadowLensingMesh);
}

let diskGeometryRef = null;
let diskBaseColors = null;
let diskAngles = null;
let diskRadii = null;
let diskHeights = null;

function createAccretionDisk() {
    const particleCount = 14000;
    const innerRadius = getISCORadius();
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
    const horizonRadius = getHorizonRadius();

    for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const currentAngle = diskAngles[i] - rotationAngle;
        const approachFactor = Math.cos(currentAngle);
        const radius = diskRadii[i];
        const orbitalSpeed = Math.min(
            radius * getKerrProgradeAngularSpeed(state.mass, state.spinParam, radius),
            0.92
        );
        const gravitationalRedshift = Math.sqrt(
            Math.max(1 - horizonRadius / Math.max(radius, horizonRadius * 1.001), 0.08)
        );
        const dopplerFactor = Math.sqrt(
            Math.max((1 + orbitalSpeed * approachFactor) /
                (1 - orbitalSpeed * approachFactor), 0.08)
        );
        const boost = dopplerFactor * (0.45 + 0.55 * gravitationalRedshift);
        const redshiftedBlue = diskBaseColors[idx + 2] * gravitationalRedshift * 0.82;

        colArray[idx] = Math.min(diskBaseColors[idx] * boost * 1.15, 1.0);
        colArray[idx + 1] = Math.min(diskBaseColors[idx + 1] * Math.pow(boost, 1.25), 1.0);
        colArray[idx + 2] = Math.min(redshiftedBlue * Math.pow(boost, 1.8), 1.0);
    }

    colAttr.needsUpdate = true;
}

function updateAccretionDisk(delta) {
    if (!diskGeometryRef || !diskAngles || !diskRadii || !diskHeights) return;

    const positions = diskGeometryRef.attributes.position.array;
    for (let i = 0; i < diskAngles.length; i++) {
        const radius = diskRadii[i];
        const referenceAngularSpeed = getKerrProgradeAngularSpeed(12.4, 0, REFERENCE_RS * 3);
        const angularSpeed = 0.48 *
            getKerrProgradeAngularSpeed(state.mass, state.spinParam, radius) /
            referenceAngularSpeed;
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
        { id: 'photon-sphere', position: new THREE.Vector3(getKerrPhotonOrbitRadius(state.mass, state.spinParam), 0.35, 0.4), color: 0xffc46b },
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
    updateZoomLimits();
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
const maxTrailPoints = 420;

function spawnTestParticle() {
    const Rs = getRs();
    const spawnRange = getSpawnRadiusRange(state.mass, state.spinParam);
    const minimumSpawnRadius = spawnRange.minimum;
    const maximumSpawnRadius = spawnRange.maximum;
    const r = minimumSpawnRadius + Math.random() * (maximumSpawnRadius - minimumSpawnRadius);
    const angle = Math.random() * Math.PI * 2;
    const pos = new THREE.Vector3(Math.cos(angle) * r, (Math.random() - 0.5) * 0.8, Math.sin(angle) * r);
    const circularOrbit = getSchwarzschildCircularOrbit(state.mass, r);
    const circularSpeed = circularOrbit.coordinateSpeed;
    const eccentricityFactor = 0.78 + Math.random() * 0.28;
    const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const vel = tangent.multiplyScalar(circularSpeed * eccentricityFactor);
    const sphereGeo = new THREE.SphereGeometry(0.08, 16, 16);
    const sphereMat = new THREE.MeshBasicMaterial({ color: 0x52f296, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(sphereGeo, sphereMat);
    mesh.position.copy(pos);
    sandboxGroup.add(mesh);

    const trailPositions = new Float32Array(maxTrailPoints * 3);
    for (let i = 0; i < maxTrailPoints; i++) {
        trailPositions[i * 3] = pos.x; trailPositions[i * 3 + 1] = pos.y; trailPositions[i * 3 + 2] = pos.z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
        color: 0x8affbd,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    sandboxGroup.add(trailLine);

    const radius = pos.length();
    const initialAngularVelocity = (vel.z * pos.x - vel.x * pos.z) /
        Math.max(radius * radius, 1e-6);
    const initialRadialVelocity = (pos.x * vel.x + pos.z * vel.z) /
        Math.max(radius, 1e-6);
    const lapse = Math.max(1 - Rs / radius, 1e-4);
    const timeVelocity = Math.sqrt(
        (1 + initialRadialVelocity * initialRadialVelocity / lapse +
            radius * radius * initialAngularVelocity * initialAngularVelocity) / lapse
    );

    const geodesic = {
        radius,
        theta: Math.PI / 2 - Math.asin(Math.max(-0.95, Math.min(0.95, pos.y / radius))),
        angle: Math.atan2(pos.z, pos.x),
        radialVelocity: initialRadialVelocity * timeVelocity,
        angularVelocity: initialAngularVelocity * timeVelocity,
        timeVelocity,
        polarVelocity: 0,
        radialDirection: initialRadialVelocity >= 0 ? 1 : -1
    };
    const initialConserved = getSchwarzschildConservedQuantities(state.mass, geodesic);
    geodesic.energy = initialConserved.energy;
    geodesic.angularMomentum = initialConserved.angularMomentum;
    const kerrOrbit = state.spinParam > 0.001
        ? getKerrCircularOrbit(state.mass, state.spinParam, radius)
        : null;
    if (kerrOrbit) {
        geodesic.radialVelocity = 0;
        geodesic.angularVelocity = kerrOrbit.angularVelocity;
        geodesic.timeVelocity = kerrOrbit.timeVelocity;
        geodesic.polarVelocity = 0;
        geodesic.energy = kerrOrbit.energy;
        geodesic.angularMomentum = kerrOrbit.angularMomentum;
        geodesic.carterConstant = Math.abs(pos.y) > 0.01
            ? Math.pow(pos.y * kerrOrbit.angularMomentum / radius, 2)
            : 0;
        geodesic.polarDirection = pos.y >= 0 ? -1 : 1;
    }

    testParticles.push({
        mesh,
        trailLine,
        pos,
        vel,
        age: 0,
        initialEnergy: kerrOrbit ? kerrOrbit.energy : initialConserved.energy,
        initialAngularMomentum: kerrOrbit
            ? kerrOrbit.angularMomentum
            : initialConserved.angularMomentum,
        isKerr: state.spinParam > 0.001,
        geodesic,
        baseColor: new THREE.Color(0x52f296)
    });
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

function updateParticleDiagnostics() {
    const particle = testParticles[0];
    if (!particle) {
        return {
            speed: '--',
            energy: '--',
            angularMomentum: '--',
            energyDrift: '--',
            radialMotion: '--',
            orbitStatus: '--'
        };
    }

    const conserved = particle.isKerr
        ? getKerrConservedQuantities(particle.geodesic)
        : getSchwarzschildConservedQuantities(state.mass, particle.geodesic);
    const energy = conserved.energy;
    const angularMomentum = conserved.angularMomentum;
    const energyDrift = Math.abs(particle.initialEnergy) > 1e-6
        ? ((energy - particle.initialEnergy) / Math.abs(particle.initialEnergy)) * 100
        : 0;
    const radialVelocity = particle.geodesic.radialVelocity;
    const radialMotion = Math.abs(radialVelocity) < 1e-4
        ? 'TURNING'
        : radialVelocity < 0 ? 'INWARD' : 'OUTWARD';
    const orbitStatus = energy < 1
        ? 'BOUND'
        : 'ESCAPING';

    return {
        speed: particle.vel.length().toFixed(2),
        energy: energy.toFixed(2),
        angularMomentum: angularMomentum.toFixed(2),
        energyDrift: `${energyDrift >= 0 ? '+' : ''}${energyDrift.toFixed(1)}%`,
        radialMotion,
        orbitStatus
    };
}

function updateTestParticles(delta) {
    const dt = Math.min(delta, 0.05) * Math.max(state.spinSpeed, 0.35);
    const Rs = getRs();

    for (let i = testParticles.length - 1; i >= 0; i--) {
        const p = testParticles[i];
        p.age += dt;
        if (p.pos.length() <= getHorizonRadius() || p.pos.length() > 55 || p.age > 35) {
            removeTestParticle(i);
            continue;
        }

        const properTimeStep = dt / Math.max(p.geodesic.timeVelocity, 1);
        p.geodesic = p.isKerr
            ? advanceKerrGeodesic(
                state.mass,
                state.spinParam,
                p.geodesic,
                properTimeStep
            )
            : advanceSchwarzschildGeodesic(
                state.mass,
                p.geodesic,
                properTimeStep
            );

        if (p.geodesic.radius <= getHorizonRadius() || p.geodesic.radius > 55) {
            removeTestParticle(i);
            continue;
        }

        p.pos.set(
            Math.sin(p.geodesic.theta) * Math.cos(p.geodesic.angle) *
                p.geodesic.radius,
            Math.cos(p.geodesic.theta) * p.geodesic.radius,
            Math.sin(p.geodesic.theta) * Math.sin(p.geodesic.angle) *
                p.geodesic.radius
        );
        const sinTheta = Math.sin(p.geodesic.theta);
        const cosTheta = Math.cos(p.geodesic.theta);
        const sinAngle = Math.sin(p.geodesic.angle);
        const cosAngle = Math.cos(p.geodesic.angle);
        const radialVelocity = p.geodesic.radialVelocity;
        const polarVelocity = p.geodesic.polarVelocity || 0;
        const angularVelocity = p.geodesic.angularVelocity;
        p.vel.set(
            sinTheta * cosAngle * radialVelocity +
                p.geodesic.radius * cosTheta * cosAngle * polarVelocity -
                p.geodesic.radius * sinTheta * sinAngle * angularVelocity,
            cosTheta * radialVelocity -
                p.geodesic.radius * sinTheta * polarVelocity,
            sinTheta * sinAngle * radialVelocity +
                p.geodesic.radius * cosTheta * sinAngle * polarVelocity +
                p.geodesic.radius * sinTheta * cosAngle * angularVelocity
        );
        p.mesh.position.copy(p.pos);
        updateParticleRedshift(p, getHorizonRadius());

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

function updateParticleRedshift(particle, Rs) {
    const radiusRatio = THREE.MathUtils.clamp(Rs / particle.pos.length(), 0, 0.98);
    const redshiftFactor = Math.sqrt(1 - radiusRatio);
    const red = 1;
    const green = 0.32 + redshiftFactor * 0.68;
    const blue = 0.16 + redshiftFactor * 0.68;
    particle.mesh.material.color.setRGB(red, green, blue);
    particle.mesh.material.opacity = THREE.MathUtils.clamp(0.18 + redshiftFactor * 0.82, 0.18, 1);
    particle.trailLine.material.opacity = THREE.MathUtils.clamp(0.2 + redshiftFactor * 0.65, 0.2, 0.85);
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
    for (let i = testParticles.length - 1; i >= 0; i--) {
        if (testParticles[i].pos.length() <= getHorizonRadius()) removeTestParticle(i);
    }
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
const particleSpeedEl = document.getElementById('particle-speed');
const particleEnergyEl = document.getElementById('particle-energy');
const particleAngularMomentumEl = document.getElementById('particle-angular-momentum');
const particleEnergyDriftEl = document.getElementById('particle-energy-drift');
const particleRadialMotionEl = document.getElementById('particle-radial-motion');
const particleOrbitStatusEl = document.getElementById('particle-orbit-status');
const telemetryDilation = document.getElementById('telemetry-dilation');
const telemetryISCO = document.getElementById('telemetry-isco');
const telemetryPanel = document.querySelector('.telemetry-panel');

function updateLegendPosition() {
    if (!telemetryPanel) return;
    document.documentElement.style.setProperty(
        '--telemetry-bottom',
        `${telemetryPanel.getBoundingClientRect().bottom}px`
    );
}

window.addEventListener('resize', updateLegendPosition);
if (telemetryPanel && 'ResizeObserver' in window) {
    new ResizeObserver(updateLegendPosition).observe(telemetryPanel);
}
updateLegendPosition();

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
    telemetryISCO.textContent = `${(getISCORadius() / getRs()).toFixed(2)} r₉`;
    testParticleCountEl.textContent = String(testParticles.length);
    const diagnostics = updateParticleDiagnostics();
    particleSpeedEl.textContent = diagnostics.speed;
    particleEnergyEl.textContent = diagnostics.energy;
    particleAngularMomentumEl.textContent = diagnostics.angularMomentum;
    particleEnergyDriftEl.textContent = diagnostics.energyDrift;
    particleRadialMotionEl.textContent = diagnostics.radialMotion;
    particleOrbitStatusEl.textContent = diagnostics.orbitStatus;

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

    if (shadowLensingMesh) {
        shadowLensingMesh.quaternion.copy(camera.quaternion);
        shadowLensingMesh.userData.shaderMaterial.uniforms.time.value = elapsedTime;
    }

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