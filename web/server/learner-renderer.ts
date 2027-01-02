// The Learner Renderer as a project for the Learner's own computer. It holds the Solutions of all Lessons before it,
// so it opens only with the last one.
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { zipSync } from "fflate";
import type { Progress } from "./progress.ts";

const DIRECTORY = process.env.LEARNER_RENDERER_DIR ?? "/app/content/learner-renderer";

/** The Lesson that offers the download, and its Challenge. */
export const DOWNLOAD_LESSON = "swapchain";

/** Also when the Learner opened the Solution before. */
export const mayDownload = (progress: Map<string, Progress> | null) =>
  progress?.get(DOWNLOAD_LESSON)?.status.startsWith("passed") ?? false;

export async function zipLearnerRenderer(): Promise<Uint8Array<ArrayBuffer>> {
  const entries = await readdir(DIRECTORY, { recursive: true, withFileTypes: true });
  const paths = entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort();
  const files = await Promise.all(
    paths.map(async (path) => [`learner-renderer/${relative(DIRECTORY, path).split(sep).join("/")}`, new Uint8Array(await readFile(path))]),
  );
  return zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>;
}
