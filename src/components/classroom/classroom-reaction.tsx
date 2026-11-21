import { lazy, Suspense, useMemo, useState } from "react";

import type { CharacterAction } from "@/components/classroom/character";
import { canDraw3d, useWindowVisible } from "@/components/classroom/support";
import { ErrorBoundary } from "@/components/error-boundary";
import { useReduceMotion } from "@/lib/reduced-motion";

const ReactionScene = lazy(() => import("@/components/classroom/reaction-scene"));

export type ClassroomReactionKind = "idle" | "right" | "wrong";

// A student beside a practice test's exercise (the 3D prototype): cheers at a
// right answer and encourages at a wrong one. `attempt` changes with every
// answer checked, so the same reaction plays again for the next one.
// Decorative (the test says right or wrong in words); not printed.
export function ClassroomReaction({ attempt, reaction }: { attempt: number; reaction: ClassroomReactionKind }) {
  const { reduce } = useReduceMotion();
  const visible = useWindowVisible();
  const [drawable] = useState(canDraw3d);
  // The same object until the next answer, or the animation would restart.
  const action = useMemo<CharacterAction | undefined>(
    () => (reaction === "idle" ? undefined : { key: attempt, name: reaction === "right" ? "cheer" : "encourage" }),
    [attempt, reaction],
  );
  if (!drawable) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none size-44 shrink-0 print:hidden"
      data-motion={reduce ? "still" : "moving"}
      data-reaction={reaction}
      data-testid="classroom-reaction"
    >
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <ReactionScene action={action} moving={!reduce && visible} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
