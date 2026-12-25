import { useEffect, useState } from "react";

// A value read asynchronously (a course from disk) for a screen: undefined
// while it loads, then the value or the error. Reads again when `deps` change;
// a result that arrives after they changed is dropped.
export type Loaded<T> = { status: "loading" } | { status: "done"; value: T } | { status: "failed"; error: Error };

export function useLoaded<T>(load: () => Promise<T>, deps: readonly unknown[]): Loaded<T> {
  const [state, setState] = useState<Loaded<T>>({ status: "loading" });
  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    load().then(
      (value) => current && setState({ status: "done", value }),
      (error: unknown) => current && setState({ status: "failed", error: error instanceof Error ? error : new Error(String(error)) }),
    );
    return () => {
      current = false;
    };
    // `load` changes every render; `deps` say when to read again.
  }, deps);
  return state;
}
