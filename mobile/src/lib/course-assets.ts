// A course's picture as the phone shows it: the exercise names it as
// `matko-asset://<course>/<file>` (the desktop's protocol), and on the phone
// the file is in the course's assets/ folder. Null for anything else, or a
// name that would leave the folder.
export function assetUri(url: string, assetsPath: string): string | null {
  const match = /^matko-asset:\/\/[^/]+\/([^/]+)$/.exec(url);
  if (!match) return null;
  const filename = decodeURIComponent(match[1]);
  if (filename === "" || filename === "." || filename === ".." || filename.includes("/")) return null;
  return `file://${encodeURI(`${assetsPath}/${filename}`)}`;
}
