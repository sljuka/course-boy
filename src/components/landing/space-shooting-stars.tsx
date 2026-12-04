import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Line, LineBasicMaterial, Vector3 } from "three";

// Shooting stars (the landing-scene prototype): now and then a faint
// yellow-white line flies right through the scene: it comes in at the edge
// of the sky's sphere, crosses in a straight line somewhere in view with a
// tail fading behind it, and goes out the other side, its tail following it
// out until nothing is left. None with motion off.

// The wait between two (seconds, shortest and longest).
const WAIT: [number, number] = [9, 22];
// The sphere it crosses (round where the camera is when it starts; inside
// the sky's), how fast it flies across (per second), and how long its tail
// is (same units).
const SPHERE = 2600;
const SPEED = 2230;
const TAIL = 420;
// It passes this far from the camera at its nearest (shortest and longest),
// somewhere up to SPREAD from straight ahead (radians, sideways and up or
// down).
const PASS: [number, number] = [500, 1600];
const SPREAD: [number, number] = [0.45, 0.25];
// How bright its head is, and its colour.
const BRIGHTNESS = 0.6;
const COLOUR = "#fff1c8";
// Points along the line: the tail fades from the head back.
const POINTS = 24;

type Streak = { entry: Vector3; along: Vector3; chord: number; start: number };

export function ShootingStars({ moving }: { moving: boolean }) {
  const camera = useThree((state) => state.camera);
  const line = useMemo(() => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(POINTS * 3), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(POINTS * 3), 3));
    const material = new LineBasicMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      transparent: true,
      vertexColors: true,
    });
    const object = new Line(geometry, material);
    object.frustumCulled = false;
    object.visible = false;
    return object;
  }, []);
  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as LineBasicMaterial).dispose();
    },
    [line],
  );

  const state = useMemo(
    () => ({
      colour: new Color(COLOUR).convertSRGBToLinear(),
      next: WAIT[0] / 2,
      streak: undefined as Streak | undefined,
      temp: { forward: new Vector3(), point: new Vector3(), right: new Vector3(), up: new Vector3() },
    }),
    [],
  );

  useFrame(({ clock }) => {
    if (!moving) {
      line.visible = false;
      return;
    }
    const t = clock.elapsedTime;
    const { temp } = state;
    // Time for the next: a straight path that passes in view, mostly
    // across and a little downwards, from one side of the sphere to the
    // other.
    if (!state.streak && t >= state.next) {
      camera.getWorldDirection(temp.forward);
      temp.right.crossVectors(temp.forward, new Vector3(0, 1, 0)).normalize();
      temp.up.crossVectors(temp.right, temp.forward).normalize();
      const sideways = (Math.random() * 2 - 1) * SPREAD[0];
      const upwards = (Math.random() * 2 - 1) * SPREAD[1] + 0.05;
      const near = PASS[0] + Math.random() * (PASS[1] - PASS[0]);
      // The nearest point, relative to the camera.
      const nearest = temp.forward
        .clone()
        .addScaledVector(temp.right, Math.tan(sideways))
        .addScaledVector(temp.up, Math.tan(upwards))
        .normalize()
        .multiplyScalar(near);
      const tilt = -0.15 - Math.random() * 0.45;
      const along = temp.right
        .clone()
        .multiplyScalar(Math.random() < 0.5 ? -1 : 1)
        .addScaledVector(temp.up, tilt)
        .addScaledVector(temp.forward, (Math.random() * 2 - 1) * 0.5)
        .normalize();
      // Where that line meets the sphere: half its chord either side of the
      // nearest point along it.
      const middle = nearest.clone().sub(along.clone().multiplyScalar(nearest.dot(along)));
      const half = Math.sqrt(Math.max(SPHERE ** 2 - middle.lengthSq(), 0));
      const entry = middle.addScaledVector(along, -half).add(camera.position);
      state.streak = { along, chord: half * 2, entry, start: t };
    }
    const { streak } = state;
    if (!streak) {
      line.visible = false;
      return;
    }
    // How far its head has flown; past the far side it stops there while
    // the tail follows it out.
    const flown = (t - streak.start) * SPEED;
    if (flown - TAIL > streak.chord) {
      state.streak = undefined;
      state.next = t + WAIT[0] + Math.random() * (WAIT[1] - WAIT[0]);
      line.visible = false;
      return;
    }
    const head = Math.min(flown, streak.chord);
    const tail = Math.max(flown - TAIL, 0);
    const positions = line.geometry.getAttribute("position") as BufferAttribute;
    const colours = line.geometry.getAttribute("color") as BufferAttribute;
    for (let index = 0; index < POINTS; index++) {
      // 0 the tail's end, 1 the head.
      const share = index / (POINTS - 1);
      const at = tail + (head - tail) * share;
      temp.point.copy(streak.entry).addScaledVector(streak.along, at);
      positions.setXYZ(index, temp.point.x, temp.point.y, temp.point.z);
      // Brightest at the head, fading back along the tail (as seen at its
      // full length, so it keeps fading as it shrinks out).
      const glow = BRIGHTNESS * Math.max(1 - (flown - at) / TAIL, 0) ** 1.5;
      colours.setXYZ(index, state.colour.r * glow, state.colour.g * glow, state.colour.b * glow);
    }
    positions.needsUpdate = true;
    colours.needsUpdate = true;
    line.visible = true;
  });

  return <primitive object={line} />;
}
