# Black Hole Explorer

**Live demo:** [Explore Black Hole Explorer](https://blackhole-qepj.onrender.com/)

Black Hole Explorer is an interactive browser visualization for exploring black-hole geometry, accretion-disk motion, relativistic lensing, and test-particle trajectories. It combines a Flask server, a Three.js/WebGL front end, shared JavaScript physics helpers, and automated numerical tests.

The project is designed as an educational and visual physics laboratory. It uses relativistic equations and conserved quantities where practical, but it is not a complete general-relativistic magnetohydrodynamics simulation of real accretion-disk plasma.

## Preview

Animated simulation view with the HUD hidden:

![Black Hole Explorer simulation](./black-hole.gif)

## Features

### Interactive black-hole scene

- Three.js/WebGL rendering with a starfield and post-processing bloom.
- Schwarzschild-radius-scaled black-hole geometry.
- Kerr event horizon for spinning black holes.
- Kerr ergosphere visualization.
- Photon-sphere and photon-ring markers.
- Relativistic accretion-disk particle field.
- Relativistic jet visualization along the spin axis.
- Spacetime grid and science markers.
- Optional starfield lensing.
- Camera orbit, zoom, reset, and cinematic modes.

### Black-hole controls

The control panel provides:

- **Black hole mass:** adjustable from 4 to 40 solar masses.
- **Kerr spin parameter:** adjustable from 0 to 0.95.
- **Spin rate multiplier:** controls the visual rotation rate.
- **Accretion disk visibility.**
- **Spacetime grid visibility.**
- **Science marker visibility.**
- **Relativistic jet visibility.**
- **Starfield lensing visibility.**
- **Pause/resume spin.**
- **Reset camera view.**
- **Orbit, photon, and plunge camera modes.**
- **HUD visibility toggle**, also available with the `H` key.

### Test particles

The **SPAWN PARTICLE** control creates a diagnostic test particle and a trail. The particle:

1. Spawns at a random safe radius outside the current Kerr horizon.
2. Receives an orbital position and tangential initial velocity.
3. Uses Kerr geodesic motion when spin is enabled.
4. Uses Schwarzschild geodesic motion when spin is zero.
5. Uses a Carter constant estimate when it has a vertical offset.
6. Updates its three-dimensional spherical position every frame.
7. Changes color and opacity as it approaches the horizon.
8. Leaves a fading trail of recent positions.

Particles are removed when they:

- Reach the current event horizon.
- Move beyond the configured scene boundary.
- Exceed the diagnostic lifetime limit.
- Become enclosed by the conservative mass-change cleanup boundary.

Multiple particles can be spawned. The telemetry panel tracks the first particle in the internal particle list.

## Particle behavior after spawning

At the default spin of `0.82`, a spawned particle is initialized from Kerr circular-orbit constants. It begins with approximately zero radial velocity and moves primarily tangentially. Its small vertical offset gives the Kerr integrator a non-equatorial state.

At zero spin, the particle uses a Schwarzschild orbit initializer. The initial speed is derived from the geometric Schwarzschild circular-orbit speed rather than the scene-scale Newtonian gravitational parameter. A bounded eccentricity factor is applied, keeping the default spawn energy below `1` across the tested spawn-radius range.

An outward-moving particle is not necessarily escaping. A bound eccentric orbit naturally moves:

1. Inward toward periapsis.
2. Around the black hole.
3. Outward toward apoapsis.
4. Back inward after turning.

The live telemetry distinguishes:

- **RADIAL MOTION:** `INWARD`, `OUTWARD`, or `TURNING`.
- **ORBIT STATUS:** `BOUND` or `ESCAPING`.

For the current timelike test-particle model, energy below `1` is treated as bound. The visual trail alone should not be used to determine whether a particle is escaping.

## Changing the black-hole mass

Changing the mass slider changes the gravitational field immediately. Existing particles retain their current position and geodesic state, but future integration steps use the new mass.

This is an instantaneous mass-change experiment, not a slow physical accretion process. Consequently:

- An old circular orbit is no longer generally circular after a mass change.
- The trajectory can become eccentric.
- The particle may temporarily move outward.
- Increasing the mass enlarges the horizon and can remove particles that are now inside the new boundary.
- Decreasing the mass weakens the field at the same absolute scene position and can produce a wider or unbound trajectory.
- Newly spawned particles are initialized for the current mass and are not affected by the previous mass value.

The scene geometry, camera framing, disk scale, grid scale, markers, jets, and shader uniforms are rebuilt or updated when mass changes.

## Physics model

### Geometric units

The physics module uses geometric units for the geodesic calculations. The Schwarzschild radius is scaled from the project's reference values:

```text
REFERENCE_MASS = 12.4 solar masses
REFERENCE_RS   = 2.12 scene units
REFERENCE_GM   = 28.0 scene units
```

The geometric mass used by the relativistic equations is:

```text
M = R_s / 2
```

The scene-scale gravitational parameter is retained for visual scaling and compatibility with the existing scene, but it is not used as the relativistic Schwarzschild spawn speed.

### Schwarzschild motion

The Schwarzschild path includes:

- Schwarzschild metric helpers.
- Circular-orbit speed and conserved-quantity helpers.
- Schwarzschild geodesic derivatives.
- RK4 integration.
- Energy and angular-momentum diagnostics.
- State preservation for the display coordinates.

The Schwarzschild conserved quantities displayed by the application are based on the metric state:

```text
E = (1 - R_s / r) * t_dot
L = r^2 * phi_dot
```

### Kerr motion

The Kerr path includes:

- Spin-dependent horizon radius.
- Ergosphere radius.
- ISCO radius.
- Prograde and retrograde photon-orbit radii.
- Prograde and retrograde circular-orbit constants.
- Equatorial and non-equatorial geodesic derivatives.
- Carter constant support.
- Radial and polar potentials.
- Signed radial and polar turning-point handling.
- Three-dimensional spherical-to-Cartesian reconstruction.

Kerr motion is initialized with circular-orbit constants and an approximate Carter constant for the particle's vertical displacement. This is appropriate for a stable educational visualization, but it is not a full local-tetrad construction for arbitrary inclined physical orbits.

### Numerical integration

The massive-particle paths use RK4-style integration. The implementation preserves the state fields needed for:

- Radius.
- Polar angle.
- Azimuthal angle.
- Radial velocity.
- Polar velocity.
- Angular velocity.
- Coordinate-time velocity.
- Radial and polar direction signs.
- Conserved energy and angular momentum.
- Carter constant for Kerr states.

The tests verify finite trajectories, horizon safety, turning-point behavior, prograde/retrograde signs, and long-running conservation behavior.

## Ray tracing and lensing

The scene contains two ray-tracing paths:

### GPU visual shader

The live WebGL shader provides a bounded real-time approximation with:

- World-space camera rays.
- Horizon capture.
- Radial gravitational bending.
- Spin-dependent frame-dragging bias.
- Kerr radial and polar potential estimates.
- Disk-plane crossings.
- Multiple disk-crossing accumulation.
- Photon-ring accumulation.
- Ray-dependent redshift and Doppler transfer.
- Adaptive step sizing near the horizon and turning points.

The shader uses a fixed iteration budget to preserve interactive frame rates. It is intended for visual rendering rather than precision measurement.

### CPU reference tracer

The physics module also includes an adaptive CPU Kerr null-geodesic tracer. It uses RK4 step-doubling error estimates and reports:

- Whether a ray was captured.
- Whether it escaped.
- Disk-crossing count.
- Closest approach.
- Final ray state.
- Configured step count.

This reference path is used by automated tests and is more accurate than the real-time shader, but it is not the main live rendering path.

## Live telemetry

The HUD reports:

- Object class.
- Current black-hole mass.
- Spin parameter.
- Time-dilation estimate.
- ISCO radius.
- Frame rate.
- Test-particle count.
- Tracked particle speed.
- Orbit energy.
- Angular momentum.
- Energy drift.
- Radial motion.
- Orbit status.

The telemetry is diagnostic information for the first spawned particle. A value of `--` means no test particle is currently available to track.

## User interface layout

The interface contains:

- A top-left project introduction panel.
- A compact live telemetry panel.
- A scrollable simulation-controls panel.
- A bottom-right anatomy legend on desktop layouts.
- A marker inspection card.
- A centered HUD visibility toggle.

The telemetry and anatomy panels use responsive positioning. On desktop layouts, the anatomy legend remains at the bottom-right while its top edge is dynamically placed below the telemetry panel. On narrow screens, the panels use a stacked flow so the page can scroll instead of overlapping content.

## Project structure

```text
BlackHole/
├── app.py
├── requirements.txt
├── README.md
├── templates/
│   └── index.html
├── static/
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── main.js
│       └── physics.mjs
└── tests/
    └── physics.test.mjs
```

### Main files

- [`app.py`](./app.py): Minimal Flask server and root route.
- [`templates/index.html`](./templates/index.html): HUD markup, controls, telemetry fields, and legend.
- [`static/css/style.css`](./static/css/style.css): Responsive HUD layout, panels, controls, legend, and visual styling.
- [`static/js/main.js`](./static/js/main.js): Three.js scene, animation loop, shaders, UI event handlers, particle spawning, particle updates, and telemetry.
- [`static/js/physics.mjs`](./static/js/physics.mjs): Shared mass scaling, Schwarzschild helpers, Kerr helpers, geodesic derivatives, integrators, and ray-tracing reference functions.
- [`tests/physics.test.mjs`](./tests/physics.test.mjs): Node test suite for the physics helpers and trajectory behavior.

## Requirements

- Python 3.10 or newer recommended.
- Flask 3.0.3.
- Werkzeug 3.0.4.
- Node.js with native ES module and `node:test` support.
- A modern browser with WebGL support.

Three.js and its post-processing modules are loaded from the browser import map in the HTML template, so they are not installed through Python or npm in this repository.

## Setup

### Create or activate a Python environment

PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

If the virtual environment already exists:

```powershell
.\.venv\Scripts\Activate.ps1
```

### Start the application

```powershell
python app.py
```

Open:

```text
http://127.0.0.1:8081/
```

The Flask entrypoint listens on `0.0.0.0:8081`, and debug mode is enabled by the current development configuration.

## Testing

Run the physics test suite from the repository root:

```powershell
node --test tests\physics.test.mjs
```

The suite currently covers:

- Reference mass and scale relationships.
- Schwarzschild-radius scaling.
- Kerr horizon and ergosphere behavior.
- ISCO trends.
- Spawn-radius safety.
- Geometric-unit relationships.
- Schwarzschild metric behavior.
- Circular-orbit speed trends.
- Kerr photon-orbit trends.
- Shadow and photon-ring calibration.
- Disk transfer and Doppler trends.
- Finite Kerr null-geodesic derivatives.
- Null-ray capture and escape.
- Kerr conserved quantities.
- Carter-constant polar motion.
- Radial and polar turning points.
- Prograde and retrograde behavior.
- Long-running non-equatorial Kerr trajectories.
- Schwarzschild geodesic conservation.
- Display-coordinate preservation.
- Bound Schwarzschild spawn-speed ranges.

Additional lightweight checks:

```powershell
node --check static\js\main.js
git diff --check
```

## Known limitations

This project intentionally prioritizes interactive visualization and understandable diagnostics over a complete astrophysical solver.

- The visual accretion disk is not a fluid simulation.
- No pressure, viscosity, magnetic turbulence, radiation drag, collisions, or particle self-gravity are modeled.
- Spawned particles are independent test masses and are not coupled to the disk particle field.
- The mass slider changes the spacetime instantaneously.
- Kerr non-equatorial particle initialization uses an approximate Carter-constant estimate.
- The GPU shader is a bounded approximation and should not be treated as a precision ray-tracing instrument.
- Particle removal beyond radius 55 and after 35 simulation-time units are visualization bounds.
- Mass-change cleanup uses a conservative Schwarzschild-radius check, which can remove a particle before the smaller Kerr horizon would physically capture it.
- The current telemetry tracks only the first test particle even when several particles exist.
- Browser frame rate varies with screen size, device pixel ratio, GPU performance, shader workload, and visible effects.

## Interpreting the simulation correctly

The project should be read as a relativistic test-particle laboratory:

- `BOUND` means the current conserved-energy diagnostic is below the configured escape threshold.
- `OUTWARD` means the particle is currently increasing its radius; it may still be on a bound orbit.
- `TURNING` means the radial rate is near zero and the particle is near an orbital turning point.
- `ESCAPING` means the diagnostic energy is at or above the unbound threshold.
- A particle disappearing after a mass increase may have been enclosed by the expanded horizon rather than drifting away.
- A stable `+0.0%` energy drift indicates the numerical integration is preserving the tracked conserved quantity over the observed interval.

The visualization is therefore suitable for studying qualitative relativistic motion, orbit transitions, horizon scaling, lensing, and numerical conservation behavior.
