import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Points,
  PointsMaterial,
  type Quaternion,
  SphereGeometry,
  Vector3,
} from "three";

import { drawnRadius } from "@/components/landing/space-callisto";
import { labelled } from "@/components/landing/space-labels";
import { glowTexture } from "@/components/landing/space-textures";

// Jupiter's other big moons (the landing-scene prototype), seen from
// Callisto (space-callisto.ts): Io, Europa and Ganymede at their real sizes
// and distances (radii of the planet: Jupiter's is 69,911 km), keeping
// Jupiter's 1:2:4 rhythm, each with a dot of light a few pixels across, so
// it shows even where it's smaller than a pixel. (The modelled moon is
// Callisto; Jupiter's many small moons are too small to see.) Still with
// motion off.

// Each: size and distance (in the planet's radii), colour (Io's sulphur,
// Europa's ice, Ganymede's grey-brown), how long it takes to go round
// (days, its real orbit: so they move at their real speed, too slowly to
// see, Io about a degree every 7 minutes) and how tilted its orbit is
// (radians).
const MOONS = [
  { colour: "#e3c46a", distance: 5.9, key: "io", period: 1.769, size: 0.026, tilt: 0.001 },
  { colour: "#e8e0cf", distance: 9.4, key: "europa", period: 3.551, size: 0.0223, tilt: 0.008 },
  { colour: "#9b8f80", distance: 15, key: "ganymede", period: 7.155, size: 0.0377, tilt: 0.003 },
] as const;
const DAY = 24 * 60 * 60;
// After the other solid things (0), so they're hidden behind the planet,
// Callisto and the ship without hiding anything themselves.
const MOON_ORDER = 1;
// Their dots of light: how big (pixels across) and how bright.
const DOT_SIZE = 10;
const DOT_BRIGHTNESS = 1;

// A fixed hash, so every launch has the same moons.
function random(seed: number) {
  const x = Math.sin(seed * 91.7 + 17.3) * 43758.5453;
  return x - Math.floor(x);
}

type Orbit = {
  mesh: Mesh;
  distance: number;
  speed: number;
  start: number;
  tilt: number;
  node: number;
};

export function PlanetMoons({
  centre,
  moving,
  planet,
  tilt,
}: {
  centre: Vector3;
  moving: boolean;
  planet: Object3D | undefined;
  // The tilt of the planet's equator, which the orbits keep to.
  tilt: Quaternion | undefined;
}) {
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const built = useMemo(() => {
    if (!planet) return undefined;
    const radius = drawnRadius(planet as Mesh);
    const group = new Group();
    const sphere = new SphereGeometry(1, 24, 12);
    const orbits: Orbit[] = MOONS.map((moon, index) => {
      // Drawn after the scene's other solid things (MOON_ORDER), hidden by
      // them but leaving no depth of their own: so a moon never hides its
      // own dot. Out here the depth buffer can only tell apart a couple of
      // metres (Ganymede's far side is some 1,500 m off), as much as the
      // dot is in front of its moon, so the moon covered the dot on some
      // frames and not others, and it flickered.
      const mesh = new Mesh(sphere, new MeshStandardMaterial({ color: moon.colour, depthWrite: false, roughness: 1 }));
      mesh.renderOrder = MOON_ORDER;
      labelled(mesh, moon.key);
      mesh.scale.setScalar(moon.size * radius);
      group.add(mesh);
      return {
        distance: moon.distance * radius,
        mesh,
        node: index * 1.3,
        speed: (2 * Math.PI) / (moon.period * DAY),
        start: random(index) * Math.PI * 2,
        tilt: moon.tilt,
      };
    });
    // Their dots, one per moon, in their colours.
    const dotGeometry = new BufferGeometry();
    dotGeometry.setAttribute("position", new BufferAttribute(new Float32Array(MOONS.length * 3), 3));
    const colours = new Float32Array(MOONS.length * 3);
    MOONS.forEach((moon, index) => {
      // (Paler than the moon itself: a point of light.)
      const colour = new Color(moon.colour).lerp(new Color("#ffffff"), 0.5).convertSRGBToLinear().multiplyScalar(DOT_BRIGHTNESS);
      colours.set([colour.r, colour.g, colour.b], index * 3);
    });
    dotGeometry.setAttribute("color", new BufferAttribute(colours, 3));
    const dots = new Points(
      dotGeometry,
      new PointsMaterial({
        blending: AdditiveBlending,
        depthWrite: false,
        map: glowTexture("#ffffff"),
        sizeAttenuation: false,
        toneMapped: false,
        transparent: true,
        vertexColors: true,
      }),
    );
    dots.frustumCulled = false;
    group.add(dots);
    return { dots, group, orbits, sphere };
  }, [planet]);

  useEffect(
    () => () => {
      if (!built) return;
      built.sphere.dispose();
      built.orbits.forEach(({ mesh }) => (mesh.material as MeshStandardMaterial).dispose());
      built.dots.geometry.dispose();
      const material = built.dots.material as PointsMaterial;
      material.map?.dispose();
      material.dispose();
    },
    [built],
  );

  const temp = useMemo(() => ({ eye: new Vector3(), nodes: new Vector3(), point: new Vector3() }), []);
  useFrame(({ camera, clock }) => {
    if (!built) return;
    const t = moving ? clock.elapsedTime : 0;
    built.group.position.copy(centre);
    // The orbits tip with the planet's equator.
    if (tilt) built.group.quaternion.copy(tilt);
    (built.dots.material as PointsMaterial).size = DOT_SIZE * pixelRatio;
    const dots = built.dots.geometry.getAttribute("position") as BufferAttribute;
    built.group.updateMatrixWorld();
    temp.eye.copy(camera.position);
    built.group.worldToLocal(temp.eye);
    let dot = 0;
    for (const orbit of built.orbits) {
      const angle = orbit.start + t * orbit.speed;
      // Round the planet's equator, tipped by its tilt about its own line
      // of nodes.
      temp.nodes.set(Math.cos(orbit.node), 0, Math.sin(orbit.node));
      temp.point.set(Math.cos(angle) * orbit.distance, 0, Math.sin(angle) * orbit.distance);
      orbit.mesh.position.copy(temp.point.applyAxisAngle(temp.nodes, orbit.tilt));
      // Its dot just in front of it, towards the camera (where it's drawn
      // from; the moon doesn't hide it either way, MOON_ORDER).
      const radius = orbit.mesh.scale.x;
      temp.point.addScaledVector(temp.nodes.copy(temp.eye).sub(orbit.mesh.position).normalize(), radius * 2);
      dots.setXYZ(dot++, temp.point.x, temp.point.y, temp.point.z);
    }
    dots.needsUpdate = true;
  });

  return built ? <primitive object={built.group} /> : null;
}
