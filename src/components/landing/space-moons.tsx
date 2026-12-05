import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Box3, Group, Mesh, MeshStandardMaterial, type Object3D, SphereGeometry, Vector3 } from "three";

// The banded planet's moons (the landing-scene prototype), beside the one
// modelled in Blender. Like Jupiter's: four big ones on their own orbits,
// in the colours of Io, Europa, Ganymede and Callisto, the inner three
// keeping Jupiter's 1:2:4 rhythm, and a scatter of tiny ones further out,
// some going round the other way. Distances are pulled in (Jupiter's are
// 6–26 of its radii; here 1.5–4) so they stay near it on screen. Still with motion off.

// The big ones: size and distance (in the planet's radii), colour, how fast
// round (radians per second) and how tilted their orbit is (radians).
const BIG = [
  { colour: "#e3c46a", distance: 1.55, size: 0.07, speed: 0.04, tilt: 0.02 },
  { colour: "#e8e0cf", distance: 1.95, size: 0.06, speed: 0.02, tilt: 0.05 },
  { colour: "#9b8f80", distance: 2.5, size: 0.1, speed: 0.01, tilt: 0.03 },
  { colour: "#5f564d", distance: 2.9, size: 0.08, speed: 0.0045, tilt: 0.06 },
] as const;
// The small ones: how many, how far (radii, nearest and furthest), how big,
// and the most their orbits tilt.
const SMALL = 14;
const SMALL_DISTANCE: [number, number] = [3.2, 3.9];
const SMALL_SIZE = 0.009;
const SMALL_TILT = 0.3;
const SMALL_COLOUR = "#8a8078";

// A fixed hash, so every launch has the same moons.
function random(seed: number) {
  const x = Math.sin(seed * 91.7 + 17.3) * 43758.5453;
  return x - Math.floor(x);
}

type Orbit = { mesh: Mesh; distance: number; speed: number; start: number; tilt: number; node: number };

export function PlanetMoons({ moving, planet }: { moving: boolean; planet: Object3D | undefined }) {
  const built = useMemo(() => {
    if (!planet) return undefined;
    // The planet's radius as drawn (scale included).
    const size = new Box3().setFromObject(planet).getSize(new Vector3());
    const radius = Math.max(size.x, size.y, size.z) / 2;
    const group = new Group();
    const sphere = new SphereGeometry(1, 24, 12);
    const orbits: Orbit[] = [];
    const add = (colour: string, scale: number, orbit: Omit<Orbit, "mesh">) => {
      const mesh = new Mesh(sphere, new MeshStandardMaterial({ color: colour, roughness: 1 }));
      mesh.scale.setScalar(scale * radius);
      group.add(mesh);
      orbits.push({ ...orbit, distance: orbit.distance * radius, mesh });
    };
    BIG.forEach((moon, index) => add(moon.colour, moon.size, { ...moon, node: index * 1.3, start: random(index) * Math.PI * 2 }));
    for (let index = 0; index < SMALL; index++) {
      const seed = 10 + index * 3;
      const distance = SMALL_DISTANCE[0] + (SMALL_DISTANCE[1] - SMALL_DISTANCE[0]) * random(seed);
      add(SMALL_COLOUR, SMALL_SIZE * (0.6 + random(seed + 1)), {
        distance,
        node: random(seed + 2) * Math.PI * 2,
        // Further out is slower; a third go the other way.
        speed: (0.012 / distance ** 1.5) * 8 * (random(seed + 1) < 0.33 ? -1 : 1),
        start: random(seed + 2) * Math.PI * 2,
        tilt: (random(seed + 3) * 2 - 1) * SMALL_TILT,
      });
    }
    return { group, orbits, sphere };
  }, [planet]);

  useEffect(
    () => () => {
      if (!built) return;
      built.sphere.dispose();
      built.orbits.forEach(({ mesh }) => (mesh.material as MeshStandardMaterial).dispose());
    },
    [built],
  );

  const temp = useMemo(() => ({ nodes: new Vector3(), point: new Vector3() }), []);
  useFrame(({ clock }) => {
    if (!built || !planet) return;
    const t = moving ? clock.elapsedTime : 0;
    planet.getWorldPosition(built.group.position);
    for (const orbit of built.orbits) {
      const angle = orbit.start + t * orbit.speed;
      // Round the planet's equator, tipped by its tilt about its own line
      // of nodes.
      temp.nodes.set(Math.cos(orbit.node), 0, Math.sin(orbit.node));
      temp.point.set(Math.cos(angle) * orbit.distance, 0, Math.sin(angle) * orbit.distance);
      orbit.mesh.position.copy(temp.point.applyAxisAngle(temp.nodes, orbit.tilt));
    }
  });

  return built ? <primitive object={built.group} /> : null;
}
