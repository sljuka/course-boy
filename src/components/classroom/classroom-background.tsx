import { lazy, Suspense, useState } from "react";

import { canDraw3d, useWindowVisible } from "@/components/classroom/support";
import { ErrorBoundary } from "@/components/error-boundary";
import { useReduceMotion } from "@/lib/reduced-motion";

// Three.js comes in its own chunk, loaded only when a classroom is shown.
const IntroScene = lazy(() => import("@/components/classroom/intro-scene"));

// The intro screens' background (the 3D prototype): the classroom, filling
// whatever it's placed in, behind the intro's content. Decorative: hidden
// from screen readers and never focused; dragging on it turns the view.
// Without 3D, or if the scene fails, nothing is shown and the page looks as it
// did before. Not printed.
export function ClassroomBackground() {
  const { reduce } = useReduceMotion();
  const visible = useWindowVisible();
  const [drawable] = useState(canDraw3d);
  if (!drawable) return null;

  const moving = !reduce && visible;
  return (
    <div
      aria-hidden="true"
      // Draggable (intro-scene.tsx turns the camera); the intro's content sits
      // above it, so drags start only on the scene itself.
      className="absolute inset-0 cursor-grab active:cursor-grabbing print:hidden"
      data-motion={reduce ? "still" : "moving"}
      data-testid="classroom-background"
    >
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <IntroScene moving={moving} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
