// The two things reading a course needs from a device's file system, so the
// same reading code runs on the desktop (Node's fs, electron/node-course-files.ts)
// and on the phone (expo-file-system). Read-only: writing a course is the
// desktop's alone.
//
// Paths are strings joined with "/" (`joinPath`). Each device's adapter turns
// them into its own: Node accepts "/" on every OS, also after a Windows drive.

export type CourseFileEntry = { kind: "directory" | "file"; name: string };

export type CourseFiles = {
  // The folder's files and folders (nothing else, such as links), or null if
  // there's no folder there.
  list(path: string): Promise<CourseFileEntry[] | null>;
  // The file's text (UTF-8), or null if there's no file there. Any other
  // failure throws.
  readText(path: string): Promise<string | null>;
};

export function joinPath(...parts: string[]): string {
  return parts
    .filter((part) => part !== "")
    .map((part, index) => (index === 0 ? part.replace(/\/+$/, "") : part.replace(/^\/+|\/+$/g, "")))
    .join("/");
}

// Files held in memory, by path ("course/draft/course.json" → its text): for
// tests, and as the reference the device adapters are checked against
// (course-reader.contract.ts).
export function memoryCourseFiles(contents: Record<string, string>): CourseFiles {
  const paths = Object.keys(contents);

  return {
    async list(path) {
      const prefix = `${path.replace(/\/+$/, "")}/`;
      const entries = new Map<string, CourseFileEntry["kind"]>();

      for (const filePath of paths) {
        if (!filePath.startsWith(prefix)) continue;
        const [name, ...deeper] = filePath.slice(prefix.length).split("/");
        entries.set(name, deeper.length > 0 ? "directory" : "file");
      }

      if (entries.size === 0) return null;
      return [...entries].map(([name, kind]) => ({ kind, name }));
    },
    async readText(path) {
      return Object.hasOwn(contents, path) ? contents[path] : null;
    },
  };
}
