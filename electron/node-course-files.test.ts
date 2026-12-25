import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterAll } from "vitest";

import { courseReaderContract } from "@znamo/course/course-reader.contract";

import { nodeCourseFiles } from "./node-course-files";

const folders: string[] = [];

afterAll(async () => {
  await Promise.all(folders.map((folder) => fs.rm(folder, { force: true, recursive: true })));
});

courseReaderContract("Node's fs", async (contents) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "znamo-course-files-"));
  folders.push(root);

  for (const [relativePath, text] of Object.entries(contents)) {
    const filePath = path.join(root, ...relativePath.split("/"));
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, text);
  }

  return { files: nodeCourseFiles, root };
});
