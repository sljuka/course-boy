// Types for seeder-replies.cjs (SLJ-188): the parts of the app-and-seeder
// messages that sign nothing, used by the app's main process.

export type SeederKind = 'course' | 'program' | 'channel'

export type SeederStatus = {
  disk: { free: number | null; used: number | null; yours: number | null }
  items: Array<{ code: string; kind: SeederKind; since: number | null; state: 'fetching' | 'kept' | 'error'; version: string | null }>
  refused: Array<{ code: string; reason: string }>
  removed: Array<{ at: number | null; code: string }>
}

export type SeederResult = { reason: string | null; seq: number; status: 'ok' | 'ignored' | 'refused' }

export const KINDS: readonly SeederKind[]
export const RESULT_REASONS: readonly string[]
export const VERSION: number
// A course's, program's or channel's code (z-base-32, or hex) as hex, or null.
export function codeToHex(code: unknown): string | null
export function decodePairingCode(text: unknown): { seederKey: string; token: string } | null
export function encodePairingCode(seederKey: Uint8Array, token: Uint8Array): string
export function parseResult(frame: unknown): SeederResult | null
export function parseStatus(frame: unknown): SeederStatus | null
export function createResult(input: { reason?: string | null; seq: number; status: SeederResult['status'] }): unknown
export function createStatus(input: Partial<SeederStatus>): unknown
