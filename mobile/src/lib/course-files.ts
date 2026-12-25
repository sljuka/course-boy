import { Directory, File } from "expo-file-system";
import type { CourseFiles } from "@znamo/course/course-files";

// The phone's side of @znamo/course's CourseFiles (SLJ-187): the shared course
// reader asks for folders and text files by plain path ("/data/…/courses/x"),
// and expo-file-system wants file:// URIs. Read-only, like the interface.
function uri(path: string): string {
  return `file://${encodeURI(path)}`;
}

export const phoneCourseFiles: CourseFiles = {
  async list(path) {
    const directory = new Directory(uri(path));
    if (!directory.exists) return null;
    return directory.list().map((entry) => ({ kind: entry instanceof Directory ? "directory" : "file", name: entry.name }));
  },
  async readText(path) {
    const file = new File(uri(path));
    if (!file.exists) return null;
    return file.text();
  },
};
