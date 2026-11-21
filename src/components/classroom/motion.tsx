import { useEffect } from "react";
import { useThree } from "@react-three/fiber";

// How a classroom scene moves (the 3D prototype). The canvas renders on
// demand: `Ticker` asks for frames at a modest rate while the scene may
// move, and nothing at all while it's still (Reduce motion) or the window is
// hidden, so an idle intro costs next to nothing.

const FRAMES_PER_SECOND = 30;

// Inside a <Canvas frameloop="demand">: a frame every 1/30 s while `running`.
export function Ticker({ running }: { running: boolean }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!running) {
      // One more frame, so a scene that just stopped shows its still pose.
      invalidate();
      return;
    }
    const timer = window.setInterval(() => invalidate(), 1000 / FRAMES_PER_SECOND);
    return () => window.clearInterval(timer);
  }, [invalidate, running]);

  return null;
}
