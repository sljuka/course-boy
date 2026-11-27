import { lazy, Suspense, useMemo, useState } from "react";

import type { StudentAction, StudentClip } from "@/components/classroom/student";
import { canDraw3d, useWindowVisible } from "@/components/classroom/support";
import { ErrorBoundary } from "@/components/error-boundary";
import { useReduceMotion } from "@/lib/reduced-motion";

const ReactionScene = lazy(() => import("@/components/classroom/reaction-scene"));

const DANCES: StudentClip[] = [
  "hip-hop-dance-2",
  "salsa-dance",
  "breakdance-freeze",
  "jazz-dance-1",
  "hip-hop-dance-3",
  "jazz-dance-2",
  "breakdance-footwork",
  "hip-hop-dance-1",
];

export type ClassroomReactionKind = "idle" | "right" | "wrong";

// A student beside a practice test's exercise (the 3D prototype): dances once
// at a right answer, then eases back to her idle (also if the student moves
// on sooner) (a still cheer under Reduce motion), and encourages at a
// wrong one. `attempt` changes with every answer checked, so the same
// reaction plays again for the next one.
// Decorative (the test says right or wrong in words); not printed.
export function ClassroomReaction({ attempt, reaction }: { attempt: number; reaction: ClassroomReactionKind }) {
  const { reduce } = useReduceMotion();
  const visible = useWindowVisible();
  const [drawable] = useState(canDraw3d);
  // The same object until the next answer, or the animation would restart.
  const dancing = reaction === "right" && !reduce;
  const action = useMemo<StudentAction | undefined>(
    () => (reaction === "idle" || dancing ? undefined : { key: attempt, name: reaction === "right" ? "cheer" : "encourage" }),
    [attempt, dancing, reaction],
  );
  // The dances in turn, one per right answer.
  const hold: StudentClip | undefined = dancing ? DANCES[attempt % DANCES.length] : undefined;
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
          <ReactionScene action={action} hold={hold} moving={!reduce && visible} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
