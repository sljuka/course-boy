import { lazy, Suspense, useState } from "react";

import { canDraw3d, useWindowVisible } from "@/components/landing/space-support";
import { ErrorBoundary } from "@/components/error-boundary";
import { useReduceMotion } from "@/lib/reduced-motion";

// Three.js comes in its own chunk, loaded only when the scene is shown.
const SpaceScene = lazy(() => import("@/components/landing/space-scene"));

// The intro screens' background in space (the landing-scene prototype):
// the scene fills whatever it's placed in, behind the intro's content.
// Decorative: hidden from screen readers and never focused. Dragging on it
// turns the view all round, and the wheel zooms in a little (space-scene.tsx).
// Without 3D, or if the scene fails, nothing is shown. Not printed.
export function SpaceBackground() {
  const { reduce } = useReduceMotion();
  const visible = useWindowVisible();
  const [drawable] = useState(canDraw3d);
  if (!drawable) return null;

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 cursor-grab active:cursor-grabbing print:hidden"
      data-motion={reduce ? "still" : "moving"}
      data-testid="space-background"
    >
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <SpaceScene moving={!reduce && visible} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
