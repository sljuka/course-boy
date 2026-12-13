import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { Cloud, Diameter, MoveHorizontal, Orbit, RotateCw, Shapes, Thermometer, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { type Camera, type Mesh, type Object3D, type PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";

import {
  formatCelsius,
  formatEarths,
  formatKm,
  formatLightTime,
  formatPeriod,
  SPACE_BODIES,
} from "@/components/landing/space-bodies";
import { type Hover, type HoverStore, LABELS, type SpaceLabel } from "@/components/landing/space-labels";
import { HologramCard, HologramFact, HologramFacts, HologramText, HologramTitle } from "@/components/ui/hologram-card";
import { HologramMarker } from "@/components/ui/hologram-marker";
import { Tooltip, TooltipContent } from "@/components/ui/tooltip";
import { isLocale } from "@/lib/i18n";

// The hover labels in the space scene (space-labels.ts): finding what's
// under the cursor, and the label shown beside it.

// How close the cursor must come to something small (pixels), and the parts
// of near things that hide nothing (the ship's window).
const NEAR = 10;
const SEE_THROUGH = new Set(["window_glass", "trawler_windows"]);
// The intro's content lies over the scene: over its text the cursor still
// finds what's behind, but not over its controls.
const CONTROLS =
  "a, button, input, label, select, textarea, [role='button'], [role='combobox'], [role='listbox'], [role='menu'], [role='option']";

const shown = (object: Object3D) => {
  for (let at: Object3D | null = object; at; at = at.parent) if (!at.visible) return false;
  return true;
};

// In the scene: finds what's under the cursor as it moves (not while
// dragging, nor over the intro's controls), and tells the store.
export function HoverLabels({ store }: { store: HoverStore }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const element = useThree((state) => state.gl.domElement);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const raycaster = rays();
    const pointer = new Vector2();
    const onMove = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const target = event.target instanceof Element ? event.target : null;
      const outside = x < 0 || y < 0 || x > rect.width || y > rect.height;
      if (event.buttons || outside || target?.closest(CONTROLS)) {
        store.set(undefined);
        return;
      }
      pointer.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const { blockers, labelled } = gather(scene);
      // How far the nearest near thing under the cursor is, if any: nothing
      // behind it counts.
      const blocked = blockedAt(raycaster, blockers);
      let best: { key: SpaceLabel; distance: number } | undefined;
      // Any disc the cursor is on or near (or on its marker), if nearer
      // than that.
      for (const disc of discs(labelled, camera, rect.width, rect.height)) {
        const reach = Math.max(disc.radius, NEAR, disc.radius < MARK_BELOW ? markSize(disc.radius) / 2 : 0);
        if (Math.hypot(disc.x - x, disc.y - y) > reach) continue;
        if (disc.front < blocked && (!best || disc.front < best.distance)) best = { distance: disc.front, key: disc.key };
      }
      store.set(best && { key: best.key, x: event.clientX, y: event.clientY });
    };
    const onLeave = () => store.set(undefined);
    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("pointerdown", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerdown", onLeave);
    };
  }, [camera, element, scene, store]);
  return null;
}

// The labelled things that are shown, and the near things that hide them.
function gather(scene: Object3D) {
  const blockers: Object3D[] = [];
  const labelled: Object3D[] = [];
  scene.traverse((object) => {
    if (!shown(object)) return;
    if (object.userData.blocksView) blockers.push(object);
    else if (object.userData.label) labelled.push(object);
  });
  return { blockers, labelled };
}

function rays() {
  const raycaster = new Raycaster();
  raycaster.params.Points = { threshold: 0 };
  raycaster.params.Line = { threshold: 0 };
  return raycaster;
}

// How far along the ray the nearest near thing is (skipping glass and hidden
// parts), or Infinity.
function blockedAt(raycaster: Raycaster, blockers: Object3D[]) {
  for (const hit of raycaster.intersectObjects(blockers, true)) {
    if (!shown(hit.object) || SEE_THROUGH.has(hit.object.name)) continue;
    return hit.distance;
  }
  return Infinity;
}

// Each labelled thing in front of the camera as a disc on screen (pixels
// from the canvas's top left), and how far its front is.
function discs(labelled: Object3D[], camera: PerspectiveCamera, width: number, height: number) {
  const centre = new Vector3();
  const scale = new Vector3();
  const perPixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
  return labelled.flatMap((object) => {
    object.getWorldPosition(centre);
    const distance = centre.distanceTo(camera.position);
    const geometry = (object as Mesh).geometry;
    if (geometry && !geometry.boundingSphere) geometry.computeBoundingSphere();
    object.getWorldScale(scale);
    const size =
      object.userData.labelRadius ?? (geometry?.boundingSphere?.radius ?? 0) * Math.max(scale.x, scale.y, scale.z);
    const projected = centre.clone().project(camera);
    if (projected.z > 1) return [];
    return [
      {
        centre: centre.clone(),
        front: distance - size,
        key: object.userData.label as SpaceLabel,
        radius: size / (distance * perPixel),
        x: ((projected.x + 1) / 2) * width,
        y: ((1 - projected.y) / 2) * height,
      },
    ];
  });
}

// Discs smaller than this (radius, pixels) get a marker: the bigger ones
// are easy to find. MARK_PAD is the room round the disc, MARK_MIN the
// smallest box; behind a near thing, a marker hides (checked every
// MARK_RECHECK frames: a ray each).
const MARK_BELOW = 12;
const MARK_PAD = 5;
const MARK_MIN = 14;
const MARK_RECHECK = 10;
// Each marker (a small see-through cube) turns slowly, once in MARK_TURN
// seconds, each from its own angle, and tips back and forth out of the
// screen by up to MARK_TIP
// degrees, round two axes at their own paces (seconds), seen in
// perspective (still with motion off).
const MARK_TURN = 24;
const MARK_TIP = 50;
const MARK_TIP_PACES = [9, 13];
// A marker shows only while the cursor is near it: faint within MARK_NEAR
// pixels of its edge, bright within MARK_CLOSE (and while its card is open).
const MARK_NEAR = 40;
const MARK_CLOSE = 20;
const markSize = (radius: number) => Math.max(2 * radius + 2 * MARK_PAD, MARK_MIN);

export type MarkerElements = Map<SpaceLabel, HTMLElement>;

// In the scene: puts each small thing's marker round it, every frame, slowly
// turning, and shows it while the cursor is near.
export function HoverMarkerTracker({ elements, moving }: { elements: MarkerElements; moving: boolean }) {
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const state = useMemo(
    () => ({
      frame: 0,
      hidden: new Set<SpaceLabel>(),
      pointer: undefined as { x: number; y: number } | undefined,
      raycaster: rays(),
    }),
    [],
  );
  // Where the cursor is over the scene (none while dragging), and a frame
  // drawn for it when the scene stands still.
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      state.pointer = event.buttons ? undefined : { x: event.clientX - rect.left, y: event.clientY - rect.top };
      invalidate();
    };
    const onLeave = () => {
      state.pointer = undefined;
      invalidate();
    };
    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [element, invalidate, state]);
  useFrame(({ camera, clock, scene }) => {
    const t = moving ? clock.elapsedTime : 0;
    const { blockers, labelled } = gather(scene);
    const { clientHeight: height, clientWidth: width } = element;
    const recheck = state.frame++ % MARK_RECHECK === 0;
    const placed = new Set<SpaceLabel>();
    const close = new Set<SpaceLabel>();
    for (const disc of discs(labelled, camera as PerspectiveCamera, width, height)) {
      const marker = elements.get(disc.key);
      if (!marker || disc.radius >= MARK_BELOW || placed.has(disc.key)) continue;
      if (recheck) {
        if (behind(state.raycaster, camera, disc.centre, disc.front, blockers)) state.hidden.add(disc.key);
        else state.hidden.delete(disc.key);
      }
      if (state.hidden.has(disc.key)) continue;
      const size = markSize(disc.radius);
      if (disc.x < -size || disc.y < -size || disc.x > width + size || disc.y > height + size) continue;
      const { pointer } = state;
      const gap = pointer ? Math.max(Math.hypot(pointer.x - disc.x, pointer.y - disc.y) - size / 2, 0) : Infinity;
      if (gap > MARK_NEAR) continue;
      if (gap <= MARK_CLOSE) close.add(disc.key);
      marker.style.width = `${size}px`;
      marker.style.height = `${size}px`;
      marker.style.setProperty("--marker-depth", `${size / 2}px`);
      const own = LABELS.indexOf(disc.key);
      const angle = ((t / MARK_TURN) * 360 + own * 37) % 360;
      const [tipX, tipY] = MARK_TIP_PACES.map(
        (pace, axis) => MARK_TIP * Math.sin(((t + own * 1.7) / pace) * 2 * Math.PI + axis),
      );
      marker.style.transform =
        `translate(${disc.x - size / 2}px, ${disc.y - size / 2}px) perspective(${size * 4}px) ` +
        `rotateX(${tipX}deg) rotateY(${tipY}deg) rotate(${angle}deg)`;
      placed.add(disc.key);
    }
    for (const [key, marker] of elements) {
      marker.toggleAttribute("data-shown", placed.has(key));
      marker.toggleAttribute("data-close", close.has(key));
    }
  });
  return null;
}

// Whether a near thing is between the camera and a point.
function behind(raycaster: Raycaster, camera: Camera, point: Vector3, front: number, blockers: Object3D[]) {
  raycaster.set(camera.position, point.clone().sub(camera.position).normalize());
  return blockedAt(raycaster, blockers) < front;
}

// Outside the scene, under the intro: a marker for each labelled thing
// (placed by HoverMarkerTracker), bright while its card is open.
export function HoverMarkers({ elements, store }: { elements: MarkerElements; store: HoverStore }) {
  const hover = useSyncExternalStore(store.subscribe, store.get);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {LABELS.map((key) => (
        <HologramMarker
          data-active={hover?.key === key ? "" : undefined}
          key={key}
          ref={(marker) => {
            if (marker) elements.set(key, marker);
            else elements.delete(key);
          }}
        />
      ))}
    </div>
  );
}

// The label itself, beside the cursor (outside the scene): a small card with
// the thing's name, what it is, its size, how far it is (and, for a planet,
// how long the Sun's light takes to get there), its atmosphere (a star's
// surface temperature instead), and a sentence about it (space-bodies.ts). It moves to whichever side has room.
export function HoverLabel({ store }: { store: HoverStore }) {
  const hover = useSyncExternalStore(store.subscribe, store.get);
  // Kept while it fades out, where it was.
  const last = useRef<NonNullable<Hover> | undefined>(undefined);
  if (hover) last.current = hover;
  const at = last.current;
  const anchor = useMemo(
    () =>
      at && {
        getBoundingClientRect: () => DOMRect.fromRect({ height: 0, width: 0, x: at.x, y: at.y }),
      },
    [at],
  );
  return (
    <Tooltip open={Boolean(hover)}>
      <TooltipContent anchor={anchor} side="top" sideOffset={14} variant="hologram">
        {at && <BodyCard body={at.key} />}
      </TooltipContent>
    </Tooltip>
  );
}

function BodyCard({ body }: { body: SpaceLabel }) {
  const { i18n, t } = useTranslation();
  const locale = isLocale(i18n.resolvedLanguage) ? i18n.resolvedLanguage : "en";
  const { backwards, diameterKm, distanceKm, from, revolutionHours, rotationHours, surfaceC } = SPACE_BODIES[body];
  const rotation = formatPeriod(rotationHours, locale);
  const earths = formatEarths(diameterKm, locale);
  const diameter = formatKm(diameterKm, locale);
  return (
    <HologramCard data-testid="space-body-card">
      <HologramTitle>{t(`spaceScene.bodies.${body}.name`)}</HologramTitle>
      <HologramFacts>
        <HologramFact icon={Shapes} label={t("spaceScene.facts.type")}>
          {t(`spaceScene.bodies.${body}.type`)}
        </HologramFact>
        <HologramFact icon={Diameter} label={t("spaceScene.facts.diameter")}>
          {earths ? t("spaceScene.facts.diameterInEarths", { diameter, earths }) : diameter}
        </HologramFact>
        <HologramFact icon={MoveHorizontal} label={t(`spaceScene.facts.from.${from}`)}>
          {formatKm(distanceKm, locale)}
        </HologramFact>
        {from === "sun" && (
          <HologramFact icon={Zap} label={t("spaceScene.facts.light.sun")}>
            {formatLightTime(distanceKm, locale)}
          </HologramFact>
        )}
        {surfaceC === undefined ? (
          <HologramFact icon={Cloud} label={t("spaceScene.facts.atmosphere")}>
            {t(`spaceScene.bodies.${body}.atmosphere`)}
          </HologramFact>
        ) : (
          <HologramFact icon={Thermometer} label={t("spaceScene.facts.surface")}>
            {formatCelsius(surfaceC, locale)}
          </HologramFact>
        )}
        <HologramFact icon={RotateCw} label={t("spaceScene.facts.rotation")}>
          {backwards ? t("spaceScene.facts.backwards", { time: rotation }) : rotation}
        </HologramFact>
        <HologramFact icon={Orbit} label={t(`spaceScene.facts.revolution.${from === "earth" ? "galaxy" : from}`)}>
          {formatPeriod(revolutionHours, locale)}
        </HologramFact>
      </HologramFacts>
      <HologramText>{t(`spaceScene.bodies.${body}.about`)}</HologramText>
    </HologramCard>
  );
}
