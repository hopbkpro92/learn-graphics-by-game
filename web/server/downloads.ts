// The Learner Renderer as projects for the Learner's own computer. Each one holds the Solutions of all Lessons before it,
// so it opens only with the last of them.
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { zipSync } from "fflate";
import type { Progress } from "./progress.ts";

const CONTENT = process.env.PROJECTS_DIR ?? "/app/content";

/** The Lessons that offer a download, and the folder that holds the project. */
const PROJECTS = { swapchain: "learner-renderer", "soft-shadows": "warehouse", smoke: "warehouse-fire" } as const;
export type DownloadLesson = keyof typeof PROJECTS;

export const hasDownload = (lesson: string): lesson is DownloadLesson => Object.hasOwn(PROJECTS, lesson);

/** Also when the Learner opened the Solution before. */
export const mayDownload = (progress: Map<string, Progress> | null, lesson: DownloadLesson) =>
  progress?.get(lesson)?.status.startsWith("passed") ?? false;

export async function zipProject(lesson: DownloadLesson) {
  const name = PROJECTS[lesson], directory = join(CONTENT, name);
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const paths = entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort();
  const files = await Promise.all(
    paths.map(async (path) => [`${name}/${relative(directory, path).split(sep).join("/")}`, new Uint8Array(await readFile(path))]),
  );
  return { fileName: `${name}.zip`, zip: zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer> };
}
