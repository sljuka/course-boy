// Copy of src/lib/app-links.ts (isShareCode, shareCodeFromText), to be
// replaced by @matko/course (SLJ-187).
//
// A course's or program's code: its key, as z-base-32 (52 characters, what
// Share shows) or hex (64).
const SHARE_CODE = /^(?:[ybndrfg8ejkmcpqxot1uwisza345h769]{52}|[0-9a-f]{64})$/;

const IMPORT_LINK = /^matko:\/\/import\/([^/?#]+)\/?(?:[?#].*)?$/i;

// The code in what was pasted or scanned: a code, or a share link
// (`matko://import/<code>`, SLJ-8). Null for anything else.
export function shareCodeFromText(text: string): string | null {
  const trimmed = text.trim();
  const link = IMPORT_LINK.exec(trimmed);
  let candidate = trimmed;
  if (link) {
    try {
      candidate = decodeURIComponent(link[1]);
    } catch {
      return null;
    }
  } else if (/^matko:/i.test(trimmed)) {
    return null;
  }
  const code = candidate.toLowerCase();
  return SHARE_CODE.test(code) ? code : null;
}
