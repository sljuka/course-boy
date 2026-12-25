import fs from "node:fs/promises";

import type { CourseFiles } from "@znamo/course/course-files";

// The desktop's `CourseFiles` (packages/course/src/course-files.ts): course
// reading through Node's fs. Paths are absolute.

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

export const nodeCourseFiles: CourseFiles = {
  async list(path) {
    try {
      const entries = await fs.readdir(path, { withFileTypes: true });

      return entries
        .filter((entry) => entry.isFile() || entry.isDirectory())
        .map((entry) => ({ kind: entry.isDirectory() ? "directory" : "file", name: entry.name }));
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  },
  async readText(path) {
    try {
      return await fs.readFile(path, "utf8");
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  },
};
