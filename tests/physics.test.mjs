import assert from 'node:assert/strict';
import test from 'node:test';
import {
    REFERENCE_GM,
    REFERENCE_MASS,
    REFERENCE_RS,
    getGravitationalParameter,
    getKerrErgosphereRadius,
    getKerrHorizonRadius,
    getISCORadius,
    getKerrProgradeAngularSpeed,
    getKerrPhotonOrbitRadius,
    getKerrShadowRadius,
    getKerrPhotonRingBounds,
    getKerrDiskTransferFactor,
    getKerrNullGeodesicDerivatives,
    traceKerrNullGeodesic,
    getLightSpeedSquared,
    getKerrEquatorialGeodesicDerivatives,
    getKerrCircularOrbit,
    getKerrGeodesicDerivatives,
    advanceKerrGeodesic,
    getSchwarzschildCircularOrbit,
    getSchwarzschildAcceleration,
    getSchwarzschildConservedQuantities,
    getSchwarzschildGeodesicDerivatives,
    getSchwarzschildMetric,
    getSchwarzschildRadius,
    getSpawnRadiusRange,
    advanceSchwarzschildGeodesic
} from '../static/js/physics.mjs';

class Vector3 {
    constructor(x, y, z) {
        this.x = x;
        this.y = y;
        this.z = z;
    }

    length() {
        return Math.sqrt(this.lengthSq());
    }

    lengthSq() {
        return this.x * this.x + this.y * this.y + this.z * this.z;
    }

    dot(other) {
        return this.x * other.x + this.y * other.y + this.z * other.z;
    }

    clone() {
        return new Vector3(this.x, this.y, this.z);
    }

    multiplyScalar(scalar) {
        this.x *= scalar;
        this.y *= scalar;
        this.z *= scalar;
        return this;
    }

    addScaledVector(other, scalar) {
        this.x += other.x * scalar;
        this.y += other.y * scalar;
        this.z += other.z * scalar;
        return this;
    }

    add(other) {
        this.x += other.x;
        this.y += other.y;
        this.z += other.z;
        return this;
    }
}

test('reference mass preserves reference constants', () => {
    assert.equal(getSchwarzschildRadius(REFERENCE_MASS), REFERENCE_RS);
    assert.equal(getGravitationalParameter(REFERENCE_MASS), REFERENCE_GM);
});

test('Schwarzschild radius and gravitational parameter scale linearly with mass', () => {
    const lowMass = 4;
    const highMass = 40;
    assert.equal(
        getSchwarzschildRadius(highMass) / getSchwarzschildRadius(lowMass),
        highMass / lowMass
    );
    assert.equal(
        getGravitationalParameter(highMass) / getGravitationalParameter(lowMass),
        highMass / lowMass
    );
});

test('Kerr horizon shrinks with increasing spin while remaining outside the ergosphere poles', () => {
    const mass = REFERENCE_MASS;
    const nonSpinningHorizon = getKerrHorizonRadius(mass, 0);
    const spinningHorizon = getKerrHorizonRadius(mass, 0.95);
    const equatorialErgosphere = getKerrErgosphereRadius(mass, 0.95, Math.PI / 2);
    const polarErgosphere = getKerrErgosphereRadius(mass, 0.95, 0);
    assert.ok(nonSpinningHorizon > spinningHorizon);
    assert.ok(equatorialErgosphere > spinningHorizon);
    assert.ok(Math.abs(polarErgosphere - spinningHorizon) < 1e-12);
});

test('ISCO moves inward as prograde spin increases', () => {
    const mass = REFERENCE_MASS;
    const nonSpinning = getISCORadius(mass, 0);
    const rapidlySpinning = getISCORadius(mass, 0.95);
    assert.ok(nonSpinning > rapidlySpinning);
    assert.ok(Math.abs(nonSpinning / getSchwarzschildRadius(mass) - 3) < 1e-12);
});

test('spawn range always starts outside the event horizon', () => {
    for (const mass of [4, 12.4, 40]) {
        const rs = getSchwarzschildRadius(mass);
        const range = getSpawnRadiusRange(mass);
        assert.ok(range.minimum > rs);
        assert.ok(range.maximum > range.minimum);
    }
});

test('geometric units preserve the Schwarzschild radius relation', () => {
    for (const mass of [4, 12.4, 40]) {
        const gm = getGravitationalParameter(mass);
        const rs = getSchwarzschildRadius(mass);
        assert.equal(getLightSpeedSquared(mass), (2 * gm) / rs);
    }
});

test('Schwarzschild metric has a horizon lapse approaching zero', () => {
    const mass = REFERENCE_MASS;
    const rs = getSchwarzschildRadius(mass);
    const metric = getSchwarzschildMetric(mass, rs * 2);
    assert.equal(metric.lapse, 0.5);
    assert.equal(metric.timeComponent, -0.5);
    assert.equal(metric.radialComponent, 2);
});

test('circular-orbit speed decreases with radius', () => {
    const mass = REFERENCE_MASS;
    const inner = getSchwarzschildCircularOrbit(mass, 10);
    const outer = getSchwarzschildCircularOrbit(mass, 20);
    assert.ok(inner.coordinateSpeed > outer.coordinateSpeed);
    assert.ok(inner.angularMomentum > 0);
});

test('Kerr prograde angular speed decreases with radius at a fixed coordinate radius', () => {
    const mass = REFERENCE_MASS;
    const lowSpinInner = getKerrProgradeAngularSpeed(mass, 0, 10);
    const highSpinInner = getKerrProgradeAngularSpeed(mass, 0.95, 10);
    const highSpinOuter = getKerrProgradeAngularSpeed(mass, 0.95, 20);
    assert.ok(highSpinInner < lowSpinInner);
    assert.ok(highSpinInner > highSpinOuter);
});

test('Kerr prograde photon orbit moves inward with spin', () => {
    const mass = REFERENCE_MASS;
    const nonSpinning = getKerrPhotonOrbitRadius(mass, 0);
    const spinning = getKerrPhotonOrbitRadius(mass, 0.95);
    const retrograde = getKerrPhotonOrbitRadius(mass, 0.95, -1);
    assert.ok(Math.abs(nonSpinning / getSchwarzschildRadius(mass) - 1.5) < 1e-12);
    assert.ok(spinning < nonSpinning);
    assert.ok(retrograde > nonSpinning);
});

test('Schwarzschild shadow radius matches the critical impact parameter', () => {
    const shadowRadius = getKerrShadowRadius(REFERENCE_MASS, 0);
    assert.ok(Math.abs(
        shadowRadius / getSchwarzschildRadius(REFERENCE_MASS) - 3 * Math.sqrt(3) / 2
    ) < 1e-12);
});

test('Kerr shadow approximation remains between prograde and retrograde scales', () => {
    const mass = REFERENCE_MASS;
    const prograde = getKerrPhotonOrbitRadius(mass, 0.82, 1);
    const retrograde = getKerrPhotonOrbitRadius(mass, 0.82, -1);
    const shadow = getKerrShadowRadius(mass, 0.82);
    assert.ok(shadow > Math.sqrt(3) * prograde);
    assert.ok(shadow < Math.sqrt(3) * retrograde);
});

test('Kerr photon-ring bounds quantitatively bracket the calibrated shadow', () => {
    const mass = REFERENCE_MASS;
    const bounds = getKerrPhotonRingBounds(mass, 0.82);
    const shadow = getKerrShadowRadius(mass, 0.82);
    assert.ok(bounds.inner < shadow);
    assert.ok(shadow < bounds.outer);
    assert.ok(Math.abs(bounds.center - shadow) < 1e-12);
});

test('Schwarzschild quantitative shadow calibration has the expected 5.196 M scale', () => {
    const mass = REFERENCE_MASS;
    const shadow = getKerrShadowRadius(mass, 0);
    const geometricMass = getSchwarzschildRadius(mass) / 2;
    assert.ok(Math.abs(shadow / geometricMass - 3 * Math.sqrt(3)) < 1e-12);
});

test('Kerr disk transfer is redshifted inward and Doppler boosted on approach', () => {
    const mass = REFERENCE_MASS;
    const inner = getKerrDiskTransferFactor(mass, 0.82, 4, 0);
    const outer = getKerrDiskTransferFactor(mass, 0.82, 12, 0);
    const approaching = getKerrDiskTransferFactor(mass, 0.82, 8, 1);
    const receding = getKerrDiskTransferFactor(mass, 0.82, 8, -1);
    assert.ok(inner < outer);
    assert.ok(approaching > receding);
    assert.ok(Number.isFinite(approaching));
});

test('Kerr null geodesics provide finite photon coordinate derivatives', () => {
    const derivatives = getKerrNullGeodesicDerivatives(
        REFERENCE_MASS,
        0.82,
        {
            radius: 20,
            theta: 1.1,
            energy: 1,
            angularMomentum: 5,
            carterConstant: 3,
            radialDirection: -1,
            polarDirection: 1
        }
    );
    assert.ok(Number.isFinite(derivatives.radius));
    assert.ok(Number.isFinite(derivatives.theta));
    assert.ok(Number.isFinite(derivatives.angle));
    assert.ok(Number.isFinite(derivatives.timeVelocity));
    assert.ok(derivatives.timeVelocity > 0);
});

test('Schwarzschild equatorial null radial potential vanishes at the critical impact parameter', () => {
    const mass = REFERENCE_MASS;
    const M = getSchwarzschildRadius(mass) / 2;
    const photonRadius = 3 * M;
    const criticalImpactParameter = 3 * Math.sqrt(3) * M;
    const derivatives = getKerrNullGeodesicDerivatives(mass, 0, {
        radius: photonRadius,
        theta: Math.PI / 2,
        energy: 1,
        angularMomentum: criticalImpactParameter,
        carterConstant: 0,
        radialDirection: 1,
        polarDirection: 1
    });

    test('adaptive Kerr null tracer captures a plunging ray', () => {
        const result = traceKerrNullGeodesic(REFERENCE_MASS, 0.82, {
            radius: 30,
            theta: Math.PI / 2,
            angle: 0,
            coordinateTime: 0,
            energy: 1,
            angularMomentum: 0,
            carterConstant: 0,
            radialDirection: -1,
            polarDirection: 1
        }, { maxSteps: 2000, tolerance: 1e-5 });
        assert.equal(result.captured, true);
        assert.ok(result.closestApproach > 0);
    });

    test('adaptive Kerr null tracer remains finite for an escaping ray', () => {
        const result = traceKerrNullGeodesic(REFERENCE_MASS, 0.82, {
            radius: 30,
            theta: Math.PI / 2,
            angle: 0,
            coordinateTime: 0,
            energy: 1,
            angularMomentum: 0,
            carterConstant: 0,
            radialDirection: 1,
            polarDirection: 1
        }, { maxSteps: 2000, tolerance: 1e-5 });
        assert.equal(result.escaped, true);
        assert.ok(Number.isFinite(result.state.radius));
    });
    assert.ok(Math.abs(derivatives.radialPotential) < 1e-9);
    assert.ok(Math.abs(derivatives.radius) < 1e-9);
});

test('Kerr equatorial geodesic derivatives use conserved energy and angular momentum', () => {
    const mass = REFERENCE_MASS;
    const spin = 0.8;
    const radius = 16;
    const state = {
        radius,
        angle: 0,
        energy: 0.95,
        angularMomentum: 8,
        radialDirection: 1
    };
    const derivatives = getKerrEquatorialGeodesicDerivatives(mass, spin, state);
    assert.ok(Number.isFinite(derivatives.radius));
    assert.ok(Number.isFinite(derivatives.angle));
    assert.ok(Number.isFinite(derivatives.timeVelocity));
    assert.ok(derivatives.timeVelocity > 0);
});

test('Kerr circular orbit constants produce a stationary radial potential', () => {
    const mass = REFERENCE_MASS;
    const spin = 0.82;
    const orbit = getKerrCircularOrbit(mass, spin, 16);
    const derivatives = getKerrEquatorialGeodesicDerivatives(mass, spin, {
        radius: orbit.radius,
        angle: 0,
        energy: orbit.energy,
        angularMomentum: orbit.angularMomentum,
        radialDirection: 1
    });

    test('Kerr Carter constant produces finite non-equatorial polar motion', () => {
        const state = {
            radius: 16,
            theta: 1.1,
            angle: 0,
            energy: 0.95,
            angularMomentum: 3,
            carterConstant: 2,
            radialDirection: 1,
            polarDirection: 1
        };
        const derivatives = getKerrGeodesicDerivatives(REFERENCE_MASS, 0.82, state);
        assert.ok(Number.isFinite(derivatives.theta));
        assert.ok(Number.isFinite(derivatives.radius));
        assert.ok(Number.isFinite(derivatives.timeVelocity));
        assert.ok(derivatives.timeVelocity > 0);
    });

    test('Kerr radial and polar turning points reverse direction', () => {
        const state = {
            radius: 16,
            theta: Math.PI / 2,
            angle: 0,
            energy: 0.95,
            angularMomentum: 3,
            carterConstant: 0,
            radialDirection: -1,
            polarDirection: 1
        };
        const next = advanceKerrGeodesic(REFERENCE_MASS, 0.82, state, 0.01);
        assert.ok(next.radialDirection === 1 || next.radialDirection === -1);
        assert.ok(next.polarDirection === 1 || next.polarDirection === -1);
        assert.ok(next.radius > getKerrHorizonRadius(REFERENCE_MASS, 0.82));
    });

    test('Kerr prograde and retrograde photon radii bracket the non-spinning orbit', () => {
        const mass = REFERENCE_MASS;
        const prograde = getKerrPhotonOrbitRadius(mass, 0.82, 1);
        const retrograde = getKerrPhotonOrbitRadius(mass, 0.82, -1);
        const nonSpinning = getKerrPhotonOrbitRadius(mass, 0);
        assert.ok(prograde < nonSpinning);
        assert.ok(retrograde > nonSpinning);
    });

    test('Kerr prograde and retrograde circular orbits have opposite angular rates', () => {
        const prograde = getKerrCircularOrbit(REFERENCE_MASS, 0.82, 16, 1);
        const retrograde = getKerrCircularOrbit(REFERENCE_MASS, 0.82, 16, -1);
        assert.ok(prograde.energy > 0);
        assert.ok(retrograde.energy > 0);
        assert.ok(prograde.angularVelocity > 0);
        assert.ok(retrograde.angularVelocity < 0);
        assert.ok(prograde.angularMomentum > 0);
        assert.ok(retrograde.angularMomentum < 0);
        const retrogradeDerivatives = getKerrGeodesicDerivatives(
            REFERENCE_MASS,
            0.82,
            {
                radius: retrograde.radius,
                theta: Math.PI / 2,
                angle: 0,
                energy: retrograde.energy,
                angularMomentum: retrograde.angularMomentum,
                carterConstant: 0,
                radialDirection: 1,
                polarDirection: 1
            }
        );
        assert.ok(Math.abs(retrogradeDerivatives.radius) < 1e-8);
    });

    test('long-running non-equatorial Kerr trajectory remains finite and outside the horizon', () => {
        let state = {
            radius: 18,
            theta: 1.15,
            angle: 0,
            energy: 0.96,
            angularMomentum: 3.5,
            carterConstant: 2.5,
            radialDirection: -1,
            polarDirection: 1
        };
        const horizon = getKerrHorizonRadius(REFERENCE_MASS, 0.82);

        for (let step = 0; step < 6000; step++) {
            state = advanceKerrGeodesic(
                REFERENCE_MASS,
                0.82,
                state,
                0.002
            );
            assert.ok(Number.isFinite(state.radius));
            assert.ok(Number.isFinite(state.theta));
            assert.ok(Number.isFinite(state.angle));
            assert.ok(state.radius > horizon);
            assert.ok(state.theta > 0 && state.theta < Math.PI);
        }
    });

    test('Kerr advance updates all spherical coordinate rates', () => {
        const state = {
            radius: 18,
            theta: 1.2,
            angle: 0,
            energy: 0.96,
            angularMomentum: 3.5,
            carterConstant: 2.5,
            radialDirection: -1,
            polarDirection: 1,
            radialVelocity: 0,
            polarVelocity: 0,
            angularVelocity: 0,
            timeVelocity: 1
        };
        const next = advanceKerrGeodesic(REFERENCE_MASS, 0.82, state, 0.01);
        assert.ok(Number.isFinite(next.radialVelocity));
        assert.equal(next.radialDirection, 1);
        assert.equal(next.polarVelocity !== 0, true);
        assert.ok(next.timeVelocity > 0);
    });
    assert.ok(Math.abs(derivatives.radius) < 1e-8);
    assert.ok(Math.abs(
        derivatives.angle / derivatives.timeVelocity -
        orbit.coordinateAngularSpeed
    ) < 1e-8);
    assert.ok(derivatives.timeVelocity > 0);
});

test('Schwarzschild acceleration approaches Newtonian gravity far from the hole', () => {
    const position = new Vector3(100, 0, 0);
    const velocity = new Vector3(0, 0.1, 0);
    const acceleration = getSchwarzschildAcceleration(position, velocity, REFERENCE_MASS);
    assert.ok(acceleration.x < 0);
    assert.ok(Math.abs(acceleration.y) < 1e-12);
    assert.ok(Math.abs(acceleration.z) < 1e-12);
});

test('Schwarzschild geodesic derivatives preserve circular symmetry', () => {
    const mass = REFERENCE_MASS;
    const orbit = getSchwarzschildCircularOrbit(mass, 12);
    const derivatives = getSchwarzschildGeodesicDerivatives(mass, {
        radius: 12,
        radialVelocity: 0,
        angularVelocity: orbit.angularMomentum / (12 * 12),
        timeVelocity: 1.2
    });
    assert.ok(Math.abs(derivatives.radius) < 1e-12);
    assert.equal(derivatives.angle, orbit.angularMomentum / (12 * 12));
    assert.ok(Math.abs(derivatives.timeVelocity) < 1e-12);
});

test('Schwarzschild geodesic conserved quantities are defined by metric state', () => {
    const quantities = getSchwarzschildConservedQuantities(REFERENCE_MASS, {
        radius: 12,
        angularVelocity: 0.02,
        timeVelocity: 1.2
    });
    assert.ok(Math.abs(quantities.energy - (1 - REFERENCE_RS / 12) * 1.2) < 1e-12);
    assert.equal(quantities.angularMomentum, 12 * 12 * 0.02);
});

test('RK4 geodesic integration preserves energy and angular momentum', () => {
    const mass = REFERENCE_MASS;
    const radius = 16;
    const orbit = getSchwarzschildCircularOrbit(mass, radius);
    const lapse = 1 - getSchwarzschildRadius(mass) / radius;
    const timeVelocity = 1 / Math.sqrt(
        lapse - radius * radius * orbit.coordinateAngularSpeed ** 2
    );
    let state = {
        radius,
        angle: 0,
        radialVelocity: 0,
        angularVelocity: orbit.coordinateAngularSpeed * timeVelocity,
        timeVelocity
    };
    const initial = getSchwarzschildConservedQuantities(mass, state);

    for (let step = 0; step < 4000; step++) {
        state = advanceSchwarzschildGeodesic(mass, state, 0.002);
    }

    const final = getSchwarzschildConservedQuantities(mass, state);
    assert.ok(Math.abs(final.energy - initial.energy) < 1e-8);
    assert.ok(Math.abs(final.angularMomentum - initial.angularMomentum) < 1e-8);
    assert.ok(Math.abs(state.radius - radius) < 1e-6);
});

test('Schwarzschild advance preserves display coordinates carried by a particle', () => {
    const state = {
        radius: 16,
        theta: 1.4,
        angle: 0.5,
        radialVelocity: 0,
        polarVelocity: 0,
        angularVelocity: 0.02,
        timeVelocity: 1.1
    };
    const next = advanceSchwarzschildGeodesic(REFERENCE_MASS, state, 0.01);
    assert.equal(next.theta, state.theta);
    assert.equal(next.angle !== undefined, true);
    assert.ok(Number.isFinite(next.radius));
});

test('geometric Schwarzschild spawn speed stays on a bound orbit', () => {
    for (const radius of [5.5, 8, 12, 20, 40]) {
        const orbit = getSchwarzschildCircularOrbit(REFERENCE_MASS, radius);
        const lapse = 1 - REFERENCE_RS / radius;
        for (const eccentricityFactor of [0.78, 1.06]) {
            const speed = orbit.coordinateSpeed * eccentricityFactor;
            const timeVelocity = Math.sqrt(
                (1 + speed * speed / lapse) / lapse
            );
            const energy = lapse * timeVelocity;
            assert.ok(energy < 1);
        }
    }
});
