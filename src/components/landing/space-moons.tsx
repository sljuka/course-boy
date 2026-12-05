import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Box3,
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

import { drawnRadius, type SpaceView } from "@/components/landing/space-callisto";
import { glowTexture } from "@/components/landing/space-textures";

// The banded planet's moons (the landing-scene prototype), beside the one
// modelled in Blender. Like Jupiter's: four big ones on their own orbits,
// in the colours of Io, Europa, Ganymede and Callisto, the inner three
// keeping Jupiter's 1:2:4 rhythm, and a scatter of tiny ones further out,
// some going round the other way. Distances are pulled in (Jupiter's are
// 6–26 of its radii; here 1.5–4) so they stay near it on screen. Still with motion off.
//
// In the view from Callisto (space-callisto.ts) they're true to life
// instead: Io, Europa and Ganymede at their real sizes and distances (the
// modelled moon is Callisto, and the tiny ones are too small to see), each
// with a dot of light a few pixels across, so it shows even where it's
// smaller than a pixel.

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
// True to life, from Callisto: Io, Europa and Ganymede (radii of the planet:
// Jupiter's is 69,911 km), the 1:2:4 rhythm kept.
const TRUE = [
  { colour: BIG[0].colour, distance: 5.9, size: 0.026, speed: 0.04, tilt: 0.001 },
  { colour: BIG[1].colour, distance: 9.4, size: 0.0223, speed: 0.02, tilt: 0.008 },
  { colour: BIG[2].colour, distance: 15, size: 0.0377, speed: 0.01, tilt: 0.003 },
] as const;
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
  view: SpaceView;
};

export function PlanetMoons({
  centre,
  moving,
  planet,
  tilt,
  view,
}: {
  centre: Vector3;
  moving: boolean;
  planet: Object3D | undefined;
  tilt: Quaternion | undefined;
  view: SpaceView;
}) {
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const built = useMemo(() => {
    if (!planet) return undefined;
    // The planet's size: half its bounding box, which the pulled-in moons
    // were placed by, and its true radius as drawn, for the true ones.
    const size = new Box3().setFromObject(planet).getSize(new Vector3());
    const box = Math.max(size.x, size.y, size.z) / 2;
    const radius = drawnRadius(planet as Mesh);
    const group = new Group();
    const sphere = new SphereGeometry(1, 24, 12);
    const orbits: Orbit[] = [];
    const add = (colour: string, scale: number, orbit: Omit<Orbit, "mesh">) => {
      const unit = orbit.view === "callisto" ? radius : box;
      const mesh = new Mesh(sphere, new MeshStandardMaterial({ color: colour, roughness: 1 }));
      mesh.scale.setScalar(scale * unit);
      group.add(mesh);
      orbits.push({ ...orbit, distance: orbit.distance * unit, mesh });
    };
    BIG.forEach((moon, index) =>
      add(moon.colour, moon.size, { ...moon, node: index * 1.3, start: random(index) * Math.PI * 2, view: "near" }),
    );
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
        view: "near",
      });
    }
    TRUE.forEach((moon, index) =>
      add(moon.colour, moon.size, { ...moon, node: index * 1.3, start: random(index) * Math.PI * 2, view: "callisto" }),
    );
    // The true moons' dots, one per moon, in their colours.
    const dotGeometry = new BufferGeometry();
    dotGeometry.setAttribute("position", new BufferAttribute(new Float32Array(TRUE.length * 3), 3));
    const colours = new Float32Array(TRUE.length * 3);
    TRUE.forEach((moon, index) => {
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

  const temp = useMemo(() => ({ nodes: new Vector3(), point: new Vector3() }), []);
  useFrame(({ clock }) => {
    if (!built) return;
    const t = moving ? clock.elapsedTime : 0;
    built.group.position.copy(centre);
    // From Callisto, the orbits tip with the planet's equator.
    if (view === "callisto" && tilt) built.group.quaternion.copy(tilt);
    else built.group.quaternion.identity();
    built.dots.visible = view === "callisto";
    (built.dots.material as PointsMaterial).size = DOT_SIZE * pixelRatio;
    const dots = built.dots.geometry.getAttribute("position") as BufferAttribute;
    let dot = 0;
    for (const orbit of built.orbits) {
      orbit.mesh.visible = orbit.view === view;
      if (!orbit.mesh.visible) continue;
      const angle = orbit.start + t * orbit.speed;
      // Round the planet's equator, tipped by its tilt about its own line
      // of nodes.
      temp.nodes.set(Math.cos(orbit.node), 0, Math.sin(orbit.node));
      temp.point.set(Math.cos(angle) * orbit.distance, 0, Math.sin(angle) * orbit.distance);
      orbit.mesh.position.copy(temp.point.applyAxisAngle(temp.nodes, orbit.tilt));
      if (orbit.view === "callisto") dots.setXYZ(dot++, temp.point.x, temp.point.y, temp.point.z);
    }
    dots.needsUpdate = true;
  });

  return built ? <primitive object={built.group} /> : null;
}
