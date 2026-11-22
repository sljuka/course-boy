import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";

// What a student does now and then, and how far into it, frame by frame:
// shared by the humanoid students (student.tsx) and the round monster
// (round-monster.tsx).

// `present`: an arm out towards the board, as if pointing at it (the presenter).
export type StudentActionName = "cheer" | "encourage" | "present" | "wave";
// `key` changes to play the action again (e.g. every answer).
export type StudentAction = { key: number; name: StudentActionName };
export type Liveliness = { every: number; name: StudentActionName };

const ACTION_SECONDS: Record<StudentActionName, number> = { cheer: 1.4, encourage: 1.4, present: 2.8, wave: 1.8 };

const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(Math.max(p, 0), 1));
// Up quickly, held, and back down: 0 → 1 → 0 over an action.
export const envelope = (p: number) => ease(Math.min(p * 5, 1)) * ease(Math.min((1 - p) * 4, 1));

// A cheer's two little hops, in the scene's units; still, half way up.
export function hop(progress: number, moving: boolean): number {
  return moving ? 0.18 * envelope(progress) * Math.abs(Math.sin(progress * Math.PI * 2)) : 0.08;
}

// Call `step(t)` once a frame, `t` the scene's clock (0 when still): the action
// playing now and how far into it (0–1), or none. A new `action` starts at the
// next frame; with `liveliness`, the student also acts on its own now and then.
// Still, an action shows its peak.
export function useStudentAction({
  action,
  liveliness,
  moving,
  phase,
}: {
  action?: StudentAction;
  liveliness?: Liveliness;
  moving: boolean;
  phase: number;
}) {
  const invalidate = useThree((state) => state.invalidate);
  // The action playing and when it started (−1: at the next frame).
  const current = useRef<{ name: StudentActionName; start: number } | null>(null);
  const nextLively = useRef(phase * 3 + 2);

  useEffect(() => {
    if (action) current.current = { name: action.name, start: -1 };
    // A still scene draws only when asked: show the new pose.
    invalidate();
  }, [action, invalidate]);

  return (t: number): { name: StudentActionName | null; progress: number } => {
    if (moving && liveliness && !current.current && t > nextLively.current) {
      current.current = { name: liveliness.name, start: t };
      nextLively.current = t + liveliness.every;
    }
    if (!current.current) return { name: null, progress: 0 };
    if (current.current.start === -1) current.current.start = t;
    const progress = moving ? (t - current.current.start) / ACTION_SECONDS[current.current.name] : 0.3;
    if (progress <= 1) return { name: current.current.name, progress };
    current.current = null;
    return { name: null, progress: 0 };
  };
}
