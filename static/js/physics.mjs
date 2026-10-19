export const REFERENCE_MASS = 12.4;
export const REFERENCE_RS = 2.12;
export const REFERENCE_GM = 28.0;

export function getSchwarzschildRadius(mass) {
    return REFERENCE_RS * (mass / REFERENCE_MASS);
}

export function getKerrHorizonRadius(mass, spinParam) {
    const gravitationalRadius = getSchwarzschildRadius(mass) / 2;
    const spin = Math.max(0, Math.min(spinParam, 0.999));
    return gravitationalRadius * (1 + Math.sqrt(1 - spin * spin));
}

export function getKerrErgosphereRadius(mass, spinParam, polarAngle = Math.PI / 2) {
    const gravitationalRadius = getSchwarzschildRadius(mass) / 2;
    const spin = Math.max(0, Math.min(spinParam, 0.999));
    return gravitationalRadius * (
        1 + Math.sqrt(1 - spin * spin * Math.cos(polarAngle) ** 2)
    );
}

export function getGravitationalParameter(mass) {
    return REFERENCE_GM * (mass / REFERENCE_MASS);
}

export function getLightSpeedSquared(mass) {
    return (2 * getGravitationalParameter(mass)) / getSchwarzschildRadius(mass);
}

export function getSchwarzschildMetric(mass, radius) {
    const rs = getSchwarzschildRadius(mass);
    const lapse = 1 - rs / Math.max(radius, rs * 1.000001);
    return {
        lapse,
        timeComponent: -lapse,
        radialComponent: 1 / lapse,
        angularComponent: radius * radius
    };
}

export function getSchwarzschildCircularOrbit(mass, radius) {
    const rs = getSchwarzschildRadius(mass);
    const geometricMass = rs / 2;
    const safeRadius = Math.max(radius, rs * 1.5);
    const lapse = 1 - rs / safeRadius;
    const coordinateAngularSpeed = Math.sqrt(
        geometricMass / Math.pow(safeRadius, 3)
    );
    const coordinateSpeed = safeRadius * coordinateAngularSpeed;
    const energy = lapse / Math.sqrt(Math.max(1 - 1.5 * rs / safeRadius, 1e-6));
    const angularMomentum = Math.sqrt(
        geometricMass * safeRadius * safeRadius /
        Math.max(safeRadius - 1.5 * rs, 1e-6)
    );
    return { coordinateAngularSpeed, coordinateSpeed, energy, angularMomentum };
}

export function getKerrProgradeAngularSpeed(mass, spinParam, radius) {
    const gravitationalRadius = getSchwarzschildRadius(mass) / 2;
    const spin = Math.max(0, Math.min(spinParam, 0.999));
    const safeRadius = Math.max(radius, getKerrHorizonRadius(mass, spin) * 1.001);
    const spinLength = spin * gravitationalRadius;
    return Math.sqrt(gravitationalRadius) /
        (Math.pow(safeRadius, 1.5) + spinLength * Math.sqrt(gravitationalRadius));
}

export function getKerrCircularOrbit(mass, spinParam, radius, direction = 1) {
    const geometricMass = getSchwarzschildRadius(mass) / 2;
    const spin = Math.max(0, Math.min(spinParam, 0.999));
    const orbitDirection = direction >= 0 ? 1 : -1;
    const spinLength = orbitDirection * spin * geometricMass;
    const horizon = getKerrHorizonRadius(mass, spin);
    const safeRadius = Math.max(radius, horizon * 1.01);
    const squareRootRadius = Math.sqrt(safeRadius);
    const squareRootMass = Math.sqrt(geometricMass);
    const denominatorTerm =
        Math.pow(safeRadius, 1.5) -
        3 * geometricMass * squareRootRadius +
        2 * spinLength * squareRootMass;
    const denominator = Math.pow(safeRadius, 0.75) *
        Math.sqrt(Math.max(denominatorTerm, 1e-9));
    const energy = (
        Math.pow(safeRadius, 1.5) -
        2 * geometricMass * squareRootRadius +
        spinLength * squareRootMass
    ) / denominator;
    const angularMomentum = orbitDirection * squareRootMass * (
        safeRadius * safeRadius -
        2 * spinLength * squareRootMass * squareRootRadius +
        spinLength * spinLength
    ) / denominator;
    const coordinateAngularSpeed = orbitDirection * Math.sqrt(geometricMass) /
        (Math.pow(safeRadius, 1.5) +
            spinLength * Math.sqrt(geometricMass));
    const timeVelocity = (
        Math.pow(safeRadius, 1.5) + spinLength * squareRootMass
    ) / denominator;

    return {
        radius: safeRadius,
        coordinateAngularSpeed,
        energy,
        angularMomentum,
        timeVelocity,
        angularVelocity: coordinateAngularSpeed * timeVelocity
    };
}

export function getKerrEquatorialGeodesicDerivatives(mass, spinParam, state) {
    const gravitationalMass = getSchwarzschildRadius(mass) / 2;
    const spin = Math.max(0, Math.min(spinParam, 0.999));
    const spinLength = spin * gravitationalMass;
    const horizon = getKerrHorizonRadius(mass, spin);
    const radius = Math.max(state.radius, horizon * 1.000001);
    const radiusSquared = radius * radius;
    const delta = Math.max(
        radiusSquared - 2 * gravitationalMass * radius + spinLength * spinLength,
        1e-9
    );
    const energy = state.energy;
    const angularMomentum = state.angularMomentum;
    const rawRadialPotential =
        (energy * (radiusSquared + spinLength * spinLength) -
            spinLength * angularMomentum) ** 2 -
        delta * (
            radiusSquared +
            (angularMomentum - spinLength * energy) ** 2
        );
    const radialPotential = Math.abs(rawRadialPotential) < 1e-10
        ? 0
        : Math.max(0, rawRadialPotential);
    const radialMagnitude = Math.sqrt(radialPotential) / radiusSquared;
    const radialDirection = state.radialDirection >= 0 ? 1 : -1;
    const radialMomentum = radialDirection * radialMagnitude;
    const radialTerm = (
        (radiusSquared + spinLength * spinLength) * energy -
        spinLength * angularMomentum
    ) / delta;

    return {
        radius: radialMomentum,
        angle: (
            angularMomentum - spinLength * energy +
            spinLength * radialTerm
        ) / radiusSquared,
        timeVelocity: (
            spinLength * (angularMomentum - spinLength * energy) +
            (radiusSquared + spinLength * spinLength) * radialTerm
        ) / radiusSquared,
        radialVelocity: 0,
        angularVelocity: 0,
        energy: 0,
        angularMomentum: 0,
        radialDirection: 0
    };
}

export function advanceKerrEquatorialGeodesic(
    mass,
    spinParam,
    state,
    properTimeStep
) {
    const derivative = getKerrEquatorialGeodesicDerivatives(
        mass,
        spinParam,
        state
    );
    const nextRadius = state.radius + derivative.radius * properTimeStep;
    const horizon = getKerrHorizonRadius(mass, spinParam);
    const safeRadius = Math.max(nextRadius, horizon * 1.000001);
    const nextState = {
        ...state,
        radius: safeRadius,
        angle: state.angle + derivative.angle * properTimeStep,
        radialVelocity: derivative.radius,
        angularVelocity: derivative.angle,
        timeVelocity: derivative.timeVelocity,
        radialDirection: state.radialDirection
    };
    if (nextState.radius <= horizon * 1.01) {
        nextState.radialDirection = -1;
    }
    return nextState;
}

export function getKerrConservedQuantities(state) {
    return {
        energy: state.energy,
        angularMomentum: state.angularMomentum,
        carterConstant: state.carterConstant || 0
    };
}

function clampPolarAngle(theta) {
    return Math.min(Math.max(theta, 1e-4), Math.PI - 1e-4);
}

export function getKerrGeodesicDerivatives(mass, spinParam, state) {
    const M = getSchwarzschildRadius(mass) / 2;
    const spin = Math.max(0, Math.min(spinParam, 0.999));
    const a = spin * M;
    const horizon = getKerrHorizonRadius(mass, spin);
    const radius = Math.max(state.radius, horizon * 1.000001);
    const theta = clampPolarAngle(state.theta);
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    const sinSquared = Math.max(sinTheta * sinTheta, 1e-8);
    const radiusSquared = radius * radius;
    const delta = Math.max(
        radiusSquared - 2 * M * radius + a * a,
        1e-9
    );
    const sigma = radiusSquared + a * a * cosTheta * cosTheta;
    const energy = state.energy;
    const angularMomentum = state.angularMomentum;
    const carterConstant = Math.max(state.carterConstant || 0, 0);
    const p = energy * (radiusSquared + a * a) - a * angularMomentum;
    const radialPotential = p * p - delta * (
        radiusSquared + (angularMomentum - a * energy) ** 2 + carterConstant
    );
    const polarPotential = carterConstant -
        cosTheta * cosTheta * (
            a * a * (1 - energy * energy) +
            angularMomentum * angularMomentum / sinSquared
        );
    const radialMagnitude = Math.sqrt(
        Math.max(Math.abs(radialPotential) < 1e-9 ? 0 : radialPotential, 0)
    ) / sigma;
    const polarMagnitude = Math.sqrt(
        Math.max(Math.abs(polarPotential) < 1e-9 ? 0 : polarPotential, 0)
    ) / sigma;
    const radialDirection = state.radialDirection >= 0 ? 1 : -1;
    const polarDirection = state.polarDirection >= 0 ? 1 : -1;
    const radialTerm = p / delta;

    return {
        radius: radialDirection * radialMagnitude,
        theta: polarDirection * polarMagnitude,
        angle: (
            angularMomentum / sinSquared - a * energy + a * radialTerm
        ) / sigma,
        timeVelocity: (
            a * (angularMomentum - a * energy * sinSquared) +
            (radiusSquared + a * a) * radialTerm
        ) / sigma,
        radialPotential,
        polarPotential
    };
}

export function advanceKerrGeodesic(mass, spinParam, state, affineStep) {
    const derivative = getKerrGeodesicDerivatives(mass, spinParam, state);
    const nextRadius = state.radius + derivative.radius * affineStep;
    const nextTheta = state.theta + derivative.theta * affineStep;
    const horizon = getKerrHorizonRadius(mass, spinParam);
    const nextState = {
        ...state,
        radius: Math.max(nextRadius, horizon * 1.000001),
        theta: clampPolarAngle(nextTheta),
        angle: state.angle + derivative.angle * affineStep,
        radialVelocity: derivative.radius,
        polarVelocity: derivative.theta,
        angularVelocity: derivative.angle,
        timeVelocity: derivative.timeVelocity
    };

    if (derivative.radialPotential < 0 ||
        nextState.radius <= horizon * 1.000001) {
        nextState.radialDirection *= -1;
    }
    if (derivative.polarPotential < 0 ||
        nextState.theta <= 1e-4 ||
        nextState.theta >= Math.PI - 1e-4) {
        nextState.polarDirection *= -1;
    }
    return nextState;
}

export function getKerrPhotonOrbitRadius(mass, spinParam, direction = 1) {
    const gravitationalRadius = getSchwarzschildRadius(mass) / 2;
    const spin = Math.max(0, Math.min(spinParam, 0.999));
    const signedSpin = direction >= 0 ? spin : -spin;
    const angle = Math.acos(-signedSpin) / 3;
    return 2 * gravitationalRadius * (1 + Math.cos(2 * angle));
}

export function getKerrShadowRadius(mass, spinParam) {
    const progradePhotonRadius = getKerrPhotonOrbitRadius(mass, spinParam, 1);
    const retrogradePhotonRadius = getKerrPhotonOrbitRadius(mass, spinParam, -1);
    return Math.sqrt(3) * (
        progradePhotonRadius + retrogradePhotonRadius
    ) / 2;
}

export function getKerrPhotonRingBounds(mass, spinParam) {
    const prograde = Math.sqrt(3) *
        getKerrPhotonOrbitRadius(mass, spinParam, 1);
    const retrograde = Math.sqrt(3) *
        getKerrPhotonOrbitRadius(mass, spinParam, -1);
    return {
        inner: Math.min(prograde, retrograde),
        outer: Math.max(prograde, retrograde),
        center: (prograde + retrograde) / 2
    };
}

export function getKerrDiskTransferFactor(
    mass,
    spinParam,
    radius,
    approachFactor = 0
) {
    const horizon = getKerrHorizonRadius(mass, spinParam);
    const safeRadius = Math.max(radius, horizon * 1.001);
    const orbitalSpeed = Math.min(
        safeRadius * getKerrProgradeAngularSpeed(mass, spinParam, safeRadius),
        0.92
    );
    const lapse = Math.sqrt(Math.max(
        1 - horizon / safeRadius,
        0.08
    ));
    const doppler = Math.sqrt(Math.max(
        (1 + orbitalSpeed * Math.max(-1, Math.min(1, approachFactor))) /
        (1 - orbitalSpeed * Math.max(-1, Math.min(1, approachFactor))),
        0.08
    ));
    return lapse * doppler;
}

export function getKerrNullGeodesicDerivatives(mass, spinParam, state) {
    const M = getSchwarzschildRadius(mass) / 2;
    const spin = Math.max(0, Math.min(spinParam, 0.999));
    const a = spin * M;
    const horizon = getKerrHorizonRadius(mass, spin);
    const radius = Math.max(state.radius, horizon * 1.000001);
    const theta = Math.min(Math.max(state.theta, 1e-4), Math.PI - 1e-4);
    const sinSquared = Math.max(Math.sin(theta) ** 2, 1e-8);
    const radiusSquared = radius * radius;
    const cosSquared = Math.cos(theta) ** 2;
    const delta = Math.max(
        radiusSquared - 2 * M * radius + a * a,
        1e-9
    );
    const sigma = radiusSquared + a * a * cosSquared;
    const energy = state.energy;
    const angularMomentum = state.angularMomentum;
    const carterConstant = Math.max(state.carterConstant || 0, 0);
    const radialMomentum = energy * (radiusSquared + a * a) -
        a * angularMomentum;
    const radialPotential = radialMomentum * radialMomentum -
        delta * (
            (angularMomentum - a * energy) ** 2 + carterConstant
        );
    const polarPotential = carterConstant -
        cosSquared * (
            a * a * energy * energy +
            angularMomentum * angularMomentum / sinSquared
        );
    const radialMagnitude = Math.sqrt(Math.max(radialPotential, 0)) / sigma;
    const polarMagnitude = Math.sqrt(Math.max(polarPotential, 0)) / sigma;
    const radialTerm = radialMomentum / delta;

    return {
        radius: (state.radialDirection >= 0 ? 1 : -1) * radialMagnitude,
        theta: (state.polarDirection >= 0 ? 1 : -1) * polarMagnitude,
        angle: (
            angularMomentum / sinSquared - a * energy + a * radialTerm
        ) / sigma,
        timeVelocity: (
            a * (angularMomentum - a * energy * sinSquared) +
            (radiusSquared + a * a) * radialTerm
        ) / sigma,
        radialPotential,
        polarPotential
    };
}

function addNullState(base, derivative, scale) {
    return {
        radius: base.radius + derivative.radius * scale,
        theta: base.theta + derivative.theta * scale,
        angle: base.angle + derivative.angle * scale,
        coordinateTime: base.coordinateTime +
            derivative.timeVelocity * scale,
        energy: base.energy,
        angularMomentum: base.angularMomentum,
        carterConstant: base.carterConstant,
        radialDirection: base.radialDirection,
        polarDirection: base.polarDirection
    };
}

function advanceNullStateRK4(mass, spinParam, state, step) {
    const derivative = (value) =>
        getKerrNullGeodesicDerivatives(mass, spinParam, value);
    const k1 = derivative(state);
    const k2 = derivative(addNullState(state, k1, step / 2));
    const k3 = derivative(addNullState(state, k2, step / 2));
    const k4 = derivative(addNullState(state, k3, step));
    const next = addNullState(state, {
        radius: (k1.radius + 2 * k2.radius + 2 * k3.radius + k4.radius) / 6,
        theta: (k1.theta + 2 * k2.theta + 2 * k3.theta + k4.theta) / 6,
        angle: (k1.angle + 2 * k2.angle + 2 * k3.angle + k4.angle) / 6,
        timeVelocity: (
            k1.timeVelocity + 2 * k2.timeVelocity +
            2 * k3.timeVelocity + k4.timeVelocity
        ) / 6
    }, step);
    if (k1.radialPotential < 0) next.radialDirection *= -1;
    if (k1.polarPotential < 0) next.polarDirection *= -1;
    return next;
}

export function traceKerrNullGeodesic(
    mass,
    spinParam,
    initialState,
    options = {}
) {
    const horizon = getKerrHorizonRadius(mass, spinParam);
    const diskInnerRadius = options.diskInnerRadius || horizon * 2;
    const diskOuterRadius = options.diskOuterRadius || horizon * 12;
    const maxSteps = options.maxSteps || 12000;
    const tolerance = options.tolerance || 1e-6;
    const minStep = options.minStep || 1e-4;
    const maxStep = options.maxStep || 0.25;
    let state = { ...initialState };
    let step = options.initialStep || 0.08;
    let diskCrossings = 0;
    let closestApproach = state.radius;
    let escaped = false;
    let captured = false;

    for (let iteration = 0; iteration < maxSteps; iteration++) {
        closestApproach = Math.min(closestApproach, state.radius);
        if (state.radius <= horizon * 1.000001) {
            captured = true;
            break;
        }
        if (state.radius > (options.escapeRadius || 100) &&
            state.radialDirection > 0) {
            escaped = true;
            break;
        }

        const full = advanceNullStateRK4(mass, spinParam, state, step);
        const half = advanceNullStateRK4(
            mass,
            spinParam,
            advanceNullStateRK4(mass, spinParam, state, step / 2),
            step / 2
        );
        const error = Math.max(
            Math.abs(full.radius - half.radius),
            Math.abs(full.theta - half.theta),
            Math.abs(full.angle - half.angle)
        );
        if (error > tolerance && step > minStep) {
            step = Math.max(step / 2, minStep);
            continue;
        }

        const crossedDisk = (state.theta - Math.PI / 2) *
            (half.theta - Math.PI / 2) <= 0;
        if (crossedDisk && half.radius > diskInnerRadius &&
            half.radius < diskOuterRadius) {
            diskCrossings++;
        }
        state = half;
        if (error < tolerance / 8) step = Math.min(step * 1.5, maxStep);
    }

    return {
        state,
        captured,
        escaped,
        diskCrossings,
        closestApproach,
        steps: maxSteps
    };
}

export function getSchwarzschildGeodesicDerivatives(mass, state) {
    const rs = getSchwarzschildRadius(mass);
    const geometricMass = rs / 2;
    const radius = Math.max(state.radius, rs * 1.000001);
    const lapse = 1 - rs / radius;
    const radialVelocity = state.radialVelocity;
    const angularVelocity = state.angularVelocity;
    const timeVelocity = state.timeVelocity;

    return {
        radius: radialVelocity,
        angle: angularVelocity,
        radialVelocity:
            (-geometricMass / (radius * radius)) * lapse * timeVelocity * timeVelocity +
            (geometricMass / (radius * radius * lapse)) * radialVelocity * radialVelocity +
            (radius - rs) * angularVelocity * angularVelocity,
        angularVelocity: -2 * radialVelocity * angularVelocity / radius,
        timeVelocity: -2 * geometricMass * radialVelocity *
            timeVelocity / (radius * radius * lapse)
    };
}

export function advanceSchwarzschildGeodesic(mass, state, properTimeStep) {
    const addScaled = (base, derivative, scale) => ({
        radius: base.radius + derivative.radius * scale,
        angle: base.angle + derivative.angle * scale,
        radialVelocity: base.radialVelocity + derivative.radialVelocity * scale,
        angularVelocity: base.angularVelocity + derivative.angularVelocity * scale,
        timeVelocity: base.timeVelocity + derivative.timeVelocity * scale
    });

    const k1 = getSchwarzschildGeodesicDerivatives(mass, state);
    const k2 = getSchwarzschildGeodesicDerivatives(
        mass,
        addScaled(state, k1, properTimeStep / 2)
    );
    const k3 = getSchwarzschildGeodesicDerivatives(
        mass,
        addScaled(state, k2, properTimeStep / 2)
    );
    const k4 = getSchwarzschildGeodesicDerivatives(
        mass,
        addScaled(state, k3, properTimeStep)
    );

    return {
        ...state,
        radius: state.radius + properTimeStep *
            (k1.radius + 2 * k2.radius + 2 * k3.radius + k4.radius) / 6,
        angle: state.angle + properTimeStep *
            (k1.angle + 2 * k2.angle + 2 * k3.angle + k4.angle) / 6,
        radialVelocity: state.radialVelocity + properTimeStep *
            (k1.radialVelocity + 2 * k2.radialVelocity +
                2 * k3.radialVelocity + k4.radialVelocity) / 6,
        angularVelocity: state.angularVelocity + properTimeStep *
            (k1.angularVelocity + 2 * k2.angularVelocity +
                2 * k3.angularVelocity + k4.angularVelocity) / 6,
        timeVelocity: state.timeVelocity + properTimeStep *
            (k1.timeVelocity + 2 * k2.timeVelocity +
                2 * k3.timeVelocity + k4.timeVelocity) / 6
    };
}

export function getSchwarzschildConservedQuantities(mass, state) {
    const rs = getSchwarzschildRadius(mass);
    const radius = Math.max(state.radius, rs * 1.000001);
    const lapse = 1 - rs / radius;
    return {
        energy: lapse * state.timeVelocity,
        angularMomentum: radius * radius * state.angularVelocity
    };
}

export function getSchwarzschildPrecessionScale(mass, radius, angularMomentum) {
    const gm = getGravitationalParameter(mass);
    const cSquared = getLightSpeedSquared(mass);
    return (3 * gm * angularMomentum * angularMomentum) /
        (cSquared * Math.pow(Math.max(radius, 1e-6), 4));
}

export function getSchwarzschildAcceleration(position, velocity, mass) {
    const radius = Math.max(position.length(), 1e-6);
    const mu = getGravitationalParameter(mass);
    const cSquared = getLightSpeedSquared(mass);
    const velocitySquared = velocity.lengthSq();
    const radialVelocity = position.dot(velocity) / radius;
    const radialDirection = position.clone().multiplyScalar(1 / radius);
    const newtonian = position.clone().multiplyScalar(-mu / Math.pow(radius, 3));
    const correction = position.clone().multiplyScalar(
        -mu / Math.pow(radius, 3) *
        (velocitySquared - 4 * mu / radius) / cSquared
    );
    correction.addScaledVector(
        velocity,
        4 * mu * radialVelocity / (cSquared * radius * radius)
    );

    return newtonian.add(correction);
}

export function getISCORadius(mass, spinParam) {
    const spin = Math.max(0, Math.min(spinParam, 0.999));
    const spinSquared = spin * spin;
    const z1 = 1 + Math.cbrt(1 - spinSquared) * (
        Math.cbrt(1 + spin) + Math.cbrt(1 - spin)
    );
    const z2 = Math.sqrt(3 * spinSquared + z1 * z1);
    const rISCOInMassUnits = 3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
    return getSchwarzschildRadius(mass) * rISCOInMassUnits / 2;
}

export function getSpawnRadiusRange(mass, spinParam = 0.82) {
    const rs = getSchwarzschildRadius(mass);
    const minimum = Math.max(5.5, getKerrHorizonRadius(mass, spinParam) * 2.75);
    return {
        minimum,
        maximum: Math.max(minimum + 7, rs * 6)
    };
}
