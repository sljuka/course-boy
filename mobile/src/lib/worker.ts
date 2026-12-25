import { Directory, Paths } from "expo-file-system";
import { Worklet } from "react-native-bare-kit";
import RPC from "bare-rpc";

// The worker bundle: packages/p2p/src/main.cjs, packed by bare-pack
// (npm run bundle:worker).
import bundle from "../../worker/worker.bundle.mjs";

import { shareCodeFromText } from "@znamo/course/app-links";
import { foundCodeFromPeek } from "@znamo/course/found-code";
import protocol from "@znamo/p2p/protocol.json";
import type { FoundCode } from "@znamo/course/sharing";

import { documentPath } from "./paths";

// The P2P worker (@znamo/p2p), the same as the desktop's, running on the
// phone through Bare Kit (SLJ-20). One per app run, started on first use and kept for as long as
// the app runs, so imported courses keep seeding while it's open.

// The worker's command numbers, shared with the desktop and the seeder
// (contract 12 in docs/contracts.md).
const { IMPORT_COURSE: CMD_IMPORT_COURSE, PEEK_COURSE: CMD_PEEK_COURSE } = protocol.commands;

type Rpc = { request(command: number): { send(data: string): void; reply(encoding: string): Promise<string> } };

let rpc: Rpc | null = null;

function worker(): Rpc {
  if (rpc) return rpc;
  for (const name of ["p2p", "courses", "programs"]) new Directory(Paths.document, name).create({ idempotent: true });
  const worklet = new Worklet();
  worklet.start("/worker.bundle", bundle, ["--znamo-worker", `${documentPath()}/p2p`]);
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

// Finds a course among peers by its code (or znamo://import/<code> link),
// downloads it into courses/ and returns its id.
export async function importCourse(code: string): Promise<string> {
  const driveKey = shareCodeFromText(code) ?? code.trim();
  const root = documentPath();
  const result = await sendCommand<{ courseId: string }>(CMD_IMPORT_COURSE, {
    coursesRoot: `${root}/courses`,
    driveKey,
    programsRoot: `${root}/programs`,
    transferId: `import-${Date.now()}`,
  });
  return result.courseId;
}

// What a code is, read from those sharing it, without importing anything
// (the desktop's Import does the same first, SLJ-153): its title and
// description in each language, who published it, what importing would
// bring and the course's outline. Everything in it comes from a stranger's
// drive, so it's read through @znamo/course's foundCodeFromPeek, which keeps
// only well-formed fields and caps the texts.
export type FoundCourse = Extract<FoundCode, { status: "found" }> & { peers: number | null };

// Why a code couldn't be looked up: nobody sharing it is online, it isn't
// Znamo's, or something else went wrong.
export class PeekError extends Error {
  constructor(
    readonly code: "NOT_FOUND" | "NOT_ZNAMO" | "ERROR",
    message: string,
  ) {
    super(message);
  }
}

export async function peekCode(code: string): Promise<FoundCourse> {
  const request = worker().request(CMD_PEEK_COURSE);
  request.send(JSON.stringify({ driveKey: code, withContents: true }));
  const result = JSON.parse((await request.reply("utf-8")) || "{}");
  if (result.error) throw new PeekError(result.code ?? "ERROR", result.error);
  const found = foundCodeFromPeek(result);
  if (found.status !== "found") throw new PeekError("NOT_ZNAMO", "Not a Znamo code");
  // How many this phone reached who have it (SLJ-127).
  const peers = typeof result.peers === "number" && Number.isInteger(result.peers) && result.peers >= 0 ? result.peers : null;
  return { ...found, peers };
}
