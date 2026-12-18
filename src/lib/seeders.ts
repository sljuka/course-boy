// "My seeders" (SLJ-188): what the window gets from main (electron/seeders.ts)
// through window.seeders. Shared by main, preload and the renderer.

export type SeederPairing = "pending" | "paired" | "failed";

// Something a seeder won't keep, for My seeders to list: its admin removed it
// (`reason` "not-allowed"), or it refused to (another of the seeder's reasons,
// e.g. "no-space"). Named by the teacher's course or program it is; both null
// if it's none of theirs any more.
export type SeederIssue = {
  at: string;
  courseId: string | null;
  programId: string | null;
  reason: string;
};

// One of the teacher's seeders, for Settings → My seeders.
export type SeederInfo = {
  addedAt: string;
  // What it won't keep and why, once per course and reason, oldest first.
  issues: SeederIssue[];
  // The seeder's key (hex): what Remove and Rename name it by.
  key: string;
  // How many of the teacher's codes it keeps in full.
  keptCount: number;
  name: string;
  online: boolean;
  pairing: SeederPairing;
  // Requests it refused, newest last: `code` (hex) is what was asked for, if
  // anything; `reason` is the seeder's (e.g. "not-allowed": its admin removed it).
  refused: Array<{ at: string; code: string | null; reason: string }>;
  // When its status last arrived (it's asked every minute while online).
  statusAt: string | null;
  // Requests not answered yet (sent when it's back online).
  waiting: number;
};

// How one seeder has a course or program, for its "Kept online by" line.
export type KeptOnlineBy = {
  name: string;
  online: boolean;
  // kept (with `version`), fetching, error, removed by the seeder's admin,
  // refused, or waiting (asked, not answered yet).
  state: "kept" | "fetching" | "error" | "removed" | "refused" | "waiting";
  statusAt: string | null;
  version: string | null;
};

// Why adding a seeder failed. Main starts the error's message with the code:
// Electron's IPC passes on only an error's message.
const SEEDER_ERROR_CODES = ["INVALID_CODE", "ALREADY_ADDED", "LOCKED"] as const;
export type SeederErrorCode = (typeof SEEDER_ERROR_CODES)[number];

export function seederErrorCode(error: Error): SeederErrorCode | null {
  return SEEDER_ERROR_CODES.find((code) => new RegExp(`\\b${code}:`).test(error.message)) ?? null;
}
