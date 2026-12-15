import { Directory, Paths } from "expo-file-system";
import { Worklet } from "react-native-bare-kit";
import RPC from "bare-rpc";

// The worker bundle: the desktop app's workers/main.cjs, packed by bare-pack
// (npm run bundle:worker).
import bundle from "../../worker/worker.bundle.mjs";

import { documentPath } from "./paths";

// The desktop app's P2P worker, unchanged, running on the phone through Bare
// Kit (SLJ-20). One per app run, started on first use and kept for as long as
// the app runs, so imported courses keep seeding while it's open.

// Copy of workers/protocol.json's importCourse number (contract 12 in
// docs/contracts.md), to be replaced by @matko/course (SLJ-187).
const CMD_IMPORT_COURSE = 3;

type Rpc = { request(command: number): { send(data: string): void; reply(encoding: string): Promise<string> } };

let rpc: Rpc | null = null;

function worker(): Rpc {
  if (rpc) return rpc;
  for (const name of ["p2p", "courses", "programs"]) new Directory(Paths.document, name).create({ idempotent: true });
  const worklet = new Worklet();
  worklet.start("/worker.bundle", bundle, ["--matko-worker", `${documentPath()}/p2p`]);
  // Bare Kit's IPC is a streamx Duplex; its typings differ from bare-stream's.
  rpc = new RPC(worklet.IPC as unknown as ConstructorParameters<typeof RPC>[0], () => {}) as unknown as Rpc;
  return rpc;
}

async function sendCommand<T>(command: number, payload: unknown): Promise<T> {
  const request = worker().request(command);
  request.send(JSON.stringify(payload));
  const result = JSON.parse((await request.reply("utf-8")) || "{}");
  if (result.error) throw new Error(result.error);
  return result as T;
}

// Starts the worker ahead of the first import, so it has joined the network
// by the time the student pastes a code.
export function startWorker(): void {
  worker();
}

// Finds a course among peers by its code (or matko://import/<code> link),
// downloads it into courses/ and returns its id.
export async function importCourse(code: string): Promise<string> {
  const driveKey = code.trim().replace(/^matko:\/\/import\//, "");
  const root = documentPath();
  const result = await sendCommand<{ courseId: string }>(CMD_IMPORT_COURSE, {
    coursesRoot: `${root}/courses`,
    driveKey,
    programsRoot: `${root}/programs`,
    transferId: `import-${Date.now()}`,
  });
  return result.courseId;
}
