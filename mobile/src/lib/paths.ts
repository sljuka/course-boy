import { Paths } from "expo-file-system";

// The app's documents folder as a plain path (the worker wants paths, not
// file:// URIs). Courses live in courses/, the P2P stores in p2p/.
export function documentPath(): string {
  return decodeURI(Paths.document.uri.replace(/^file:\/\//, "")).replace(/\/$/, "");
}
