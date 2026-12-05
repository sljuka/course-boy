import { type Mesh, Quaternion, Vector3 } from "three";

// The view from Callisto (the landing-scene prototype, to compare with the
// usual one: V switches between them). The ship floats near Jupiter's
// outermost big moon, so the banded planet is as far off as it is from
// Callisto: 26 of its radii, about 4.4° across. Io, Europa and Ganymede go
// round it at their true sizes and distances (space-moons.tsx), seen from a
// little above their orbits, so they trace thin ellipses instead of sliding
// along one line. Callisto itself, the modelled moon, hangs nearer, below
// and to the left of the planet. The sun is as small as from Jupiter's
// distance: a point, only its glare round it (sunFromCallisto).
export type SpaceView = "near" | "callisto";

// How far off the planet is (its radii), and how far above its moons'
// orbits the view is (radians).
const DISTANCE = 26.3;
const ABOVE = (12 * Math.PI) / 180;
// Callisto: its radius (the planet's radii), how far from the camera it
// hangs (metres), and its turn from the planet's direction (radians: to
// the left, and up).
const CALLISTO_RADIUS = 0.0345;
const CALLISTO_AWAY = 47;
const CALLISTO_TURN: [number, number] = [0.17, -0.24];

// Where things go in the view from Callisto: the planet, the tilt of its
// equator and its moons' orbits, and Callisto and its radius. From where
// the camera starts, the planet's place in the usual view, and its radius.
export function callistoView(from: Vector3, planet: Vector3, radius: number) {
  const towards = planet.clone().sub(from).normalize();
  const up = new Vector3(0, 1, 0);
  // To the right of the planet, as seen.
  const across = towards.clone().cross(up).normalize();
  const callisto = towards
    .clone()
    .applyAxisAngle(up, CALLISTO_TURN[0])
    .applyAxisAngle(across, CALLISTO_TURN[1])
    .multiplyScalar(CALLISTO_AWAY)
    .add(from);
  return {
    callisto,
    callistoRadius: radius * CALLISTO_RADIUS,
    planet: from.clone().addScaledVector(towards, radius * DISTANCE),
    // Tipping the near side of the orbits down: seen from above them.
    tilt: new Quaternion().setFromAxisAngle(across, ABOVE),
  };
}

// A sphere's radius as drawn: its geometry's, times its scale. (Its
// bounding box would be bigger, turned with it.)
export function drawnRadius(sphere: Mesh) {
  if (!sphere.geometry.boundingSphere) sphere.geometry.computeBoundingSphere();
  const { x, y, z } = sphere.scale;
  return (sphere.geometry.boundingSphere?.radius ?? 0) * Math.max(x, y, z);
}

// The sun from Jupiter's distance (5.2 times Earth's): about 0.1° across,
// a dot a pixel or so wide, but blinding, so drawn as a white-hot point with
// a tight glare and faint rays, as cameras see it. Each as an angle
// across (radians): its disc, the glare, and the rays.
const SUN_DISC = (0.1 * Math.PI) / 180;
const SUN_GLARE = (1.1 * Math.PI) / 180;
const SUN_RAYS = (2.6 * Math.PI) / 180;
// (The glow picture's bright middle is about a quarter of it across.)
const GLOW_MIDDLE = 0.25;

// How big to draw the sun's sprites (metres), this far from the camera.
export function sunFromCallisto(distance: number) {
  return {
    disc: (distance * SUN_DISC) / GLOW_MIDDLE,
    glare: distance * SUN_GLARE,
    rays: distance * SUN_RAYS,
  };
}
