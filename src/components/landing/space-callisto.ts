import { type Mesh, type MeshStandardMaterial, Quaternion, Vector3 } from "three";

// The view from Callisto (the landing-scene prototype). The ship floats near Jupiter's
// outermost big moon, so the banded planet is as far off as it is from
// Callisto: 26 of its radii, about 4.4° across. Io, Europa and Ganymede go
// round it at their true sizes and distances (space-moons.tsx), seen from a
// little above their orbits, so they trace thin ellipses instead of sliding
// along one line. The ship is in a low orbit round Callisto itself (the
// modelled moon): it fills the bottom of the view, its cratered horizon
// curving below the planet. The sun is as small as from Jupiter's
// distance: a point, only its glare round it (sunFromCallisto).

// How far off the planet is (its radii), and how far above its moons'
// orbits the view is (radians).
const DISTANCE = 26.3;
const ABOVE = (12 * Math.PI) / 180;
// Callisto: how far from the camera its centre is (metres), its radius as
// a share of that (so 2.45 of its radii, some 5,900 km, above the ground:
// it spans some 34° of sky), and its turn from the planet's direction
// (radians: to the left, and down). Only how big it looks is true: drawn
// far out, beyond the ship and in front of the planet, it keeps out of the
// near things' way.
const CALLISTO_AWAY = 220;
const CALLISTO_SHARE = 1 / 3.45;
const CALLISTO_TURN: [number, number] = [0.1, -0.56];

// Where things go in the view from Callisto: the planet, the tilt of its
// equator and its moons' orbits, and Callisto and its radius. From where
// the camera starts, the planet's place as modelled (in that direction),
// and its radius.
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
    callistoRadius: CALLISTO_AWAY * CALLISTO_SHARE,
    planet: from.clone().addScaledVector(towards, radius * DISTANCE),
    // Tipping the near side of the orbits down: seen from above them.
    tilt: new Quaternion().setFromAxisAngle(across, ABOVE),
  };
}

// How fast the ground drifts by below (radians per second), true to life:
// in orbit this high, round Callisto's weak pull, the ship goes round once
// in about 9 hours (2π·√(r³/GM), r = 5,800 km, GM = 7,179 km³/s²), so the
// craters creep past at some 0.66° a minute. Callisto's own spin, once in
// 16.7 days, is far too slow to see. (Drawn as Callisto turning under the
// camera, so Jupiter and the Sun stay in view.)
export const CALLISTO_DRIFT = (2 * Math.PI) / 32_600;

// Which way Callisto's pole points, seen in direction `away`: up, tipped
// halfway back, so that pole is behind its horizon and the other below
// the view. (A sphere's map pinches at its poles.)
export function callistoPole(away: Vector3) {
  const up = new Vector3(0, 1, 0);
  up.addScaledVector(away, -up.dot(away)).normalize();
  return up.add(away).normalize();
}

// Callisto's sunlit side stays bright out to its edge, as airless, dusty
// worlds do (the full Moon looks flat, not shaded like a ball): the dust
// throws light back towards where it came from. A plain material dims
// towards the edge, so its sunlight is raised there, up to LIMB times where
// the ground is seen at a slant. (Sunlight only: the night side stays dark.)
const LIMB = 2.4;
export function brightLimb(material: MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      float slant = 1.0 - saturate(dot(normal, geometryViewDir));
      reflectedLight.directDiffuse *= mix(1.0, ${LIMB.toFixed(2)}, pow(slant, 1.5));`,
    );
  };
  return material;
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
