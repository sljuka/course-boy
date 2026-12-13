import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Points,
  PointsMaterial,
  type Quaternion,
  Vector3,
} from "three";

import { labelled, type SpaceLabel } from "@/components/landing/space-labels";
import { glowTexture } from "@/components/landing/space-textures";

// The other planets as seen from Jupiter's moons (the landing-scene
// prototype): all too far to show a disc, so
// each is a point of light, the brighter ones bigger. Mercury, Venus, Earth
// and Mars never stray far from the Sun from out here (at most 4°, 8°, 11°
// and 17°), so they sit near it along the ecliptic, the line the planets
// keep to; Saturn and Uranus can be anywhere along it, so they're placed
// where the view shows them. Neptune is too faint to see. Like the stars,
// they stay at infinity, moving with the camera.

// Each: how far from the Sun along the ecliptic (degrees, either way), how
// far off it (degrees), its colour, size (pixels) and brightness.
const PLANETS: {
  key: SpaceLabel;
  along: number;
  off: number;
  colour: string;
  size: number;
  bright: number;
}[] = [
  {
    along: 3.5,
    bright: 0.55,
    colour: "#d9cfc2",
    key: "mercury",
    off: 0.3,
    size: 2.5,
  },
  { along: -7, bright: 1, colour: "#fff6e0", key: "venus", off: -0.4, size: 5 },
  {
    along: 10,
    bright: 0.9,
    colour: "#9fc8ff",
    key: "earth",
    off: 0.2,
    size: 4,
  },
  {
    along: -16,
    bright: 0.75,
    colour: "#ff9d70",
    key: "mars",
    off: 0.8,
    size: 3,
  },
  {
    along: -29,
    bright: 0.9,
    colour: "#f2e0ad",
    key: "saturn",
    off: 1.2,
    size: 4.5,
  },
  {
    along: 24,
    bright: 0.45,
    colour: "#b1e6ea",
    key: "uranus",
    off: -0.6,
    size: 2.5,
  },
];
// How far out they're drawn (inside the stars).
const DISTANCE = 3500;
const DEGREE = Math.PI / 180;

export function SolarPlanets({
  from,
  sun,
  tilt,
}: {
  // Where the camera starts, the Sun, and the tilt of the ecliptic (the
  // moons' orbits keep to it).
  from: Vector3;
  sun: Vector3;
  tilt: Quaternion | undefined;
}) {
  const camera = useThree((state) => state.camera);
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const built = useMemo(() => {
    const group = new Group();
    const texture = glowTexture("#ffffff");
    const towards = sun.clone().sub(from).normalize();
    const pole = new Vector3(0, 1, 0);
    if (tilt) pole.applyQuaternion(tilt);
    const across = towards.clone().cross(pole).normalize();
    const lights = PLANETS.map(({ along, bright, colour, key, off, size }) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(new Float32Array(3), 3));
      const material = new PointsMaterial({
        blending: AdditiveBlending,
        color: new Color(colour).multiplyScalar(bright),
        depthWrite: false,
        map: texture,
        size,
        sizeAttenuation: false,
        toneMapped: false,
        transparent: true,
      });
      const point = new Points(geometry, material);
      point.frustumCulled = false;
      point.position
        .copy(towards)
        .applyAxisAngle(pole, along * DEGREE)
        .applyAxisAngle(across, off * DEGREE)
        .multiplyScalar(DISTANCE);
      labelled(point, key, 0);
      group.add(point);
      return { material, point, size };
    });
    return { group, lights, texture };
  }, [from, sun, tilt]);

  useEffect(
    () => () => {
      built.texture.dispose();
      built.lights.forEach(({ material, point }) => {
        point.geometry.dispose();
        material.dispose();
      });
    },
    [built],
  );

  useFrame(() => {
    built.group.position.copy(camera.position);
    built.lights.forEach(({ material, size }) => (material.size = size * pixelRatio));
  });

  return <primitive object={built.group} />;
}
