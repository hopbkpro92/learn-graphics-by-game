// Reads Lessons and Challenges from content files. Shared by web (to show) and the Run service (to assemble).
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export type Segment =
  | { kind: "fixed"; text: string }
  | { kind: "region"; id: string; text: string };

export type StarterFile = { name: string; segments: Segment[] };

export type Pattern = string | number | boolean | null | Pattern[] | ArgsPattern;
export type ArgsPattern = { [name: string]: Pattern };

/** A Vulkan call the program must make. Passes when between `min` and `max` successful calls match `args`. */
export type Check = { id: string; title: Record<Locale, string>; call: string; args: ArgsPattern; min: number; max: number };

export type Challenge = {
  id: string;
  files: StarterFile[];
  /** null when the program renders nothing. Then only `checks` and validation decide. */
  image: { width: number; height: number; channelTolerance: number; maxDifferentRatio: number } | null;
  checks: Check[];
  expectedImagePath: string;
};

export type Lesson = { slug: string; number: number; title: string; body: string };

export type Locale = "vi";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const REGION_START = /^\s*\/\/ >>> edit: ([a-z0-9-]+)\s*$/;
const REGION_END = /^\s*\/\/ <<< edit\s*$/;

// Several directories, separated by ":", so tests can add Challenges without touching the real content.
const contentDirs = () => (process.env.CONTENT_DIRS ?? "/app/content/lessons").split(":");

const readText = async (path: string) => (await readFile(path, "utf8")).replace(/\r\n/g, "\n");

async function findLessonDir(slug: string): Promise<string | null> {
  if (!SLUG.test(slug)) return null;
  for (const dir of contentDirs()) {
    if ((await readdir(dir)).includes(slug)) return join(dir, slug);
  }
  return null;
}

export async function listLessonSlugs(): Promise<string[]> {
  const lessons = [];
  for (const dir of contentDirs()) {
    for (const slug of await readdir(dir)) {
      const { number } = JSON.parse(await readText(join(dir, slug, "lesson.json")));
      lessons.push({ slug, number });
    }
  }
  return lessons.sort((a, b) => a.number - b.number).map((lesson) => lesson.slug);
}

export async function loadLesson(slug: string, locale: Locale): Promise<Lesson | null> {
  const dir = await findLessonDir(slug);
  if (!dir) return null;
  const meta = JSON.parse(await readText(join(dir, "lesson.json")));
  return {
    slug,
    number: meta.number,
    title: meta.title[locale],
    body: await readText(join(dir, `${locale}.mdx`)),
  };
}

/** A Lesson has exactly one Challenge, so the Challenge id is the Lesson's slug. */
export async function loadChallenge(id: string): Promise<Challenge | null> {
  const lessonDir = await findLessonDir(id);
  if (!lessonDir) return null;
  const dir = join(lessonDir, "challenge");
  const config = JSON.parse(await readText(join(dir, "challenge.json")));
  const files = await Promise.all(
    (config.files as string[]).map(async (name) => ({
      name,
      segments: parseStarter(await readText(join(dir, "starter", name))),
    })),
  );
  return { id, files, image: config.image, checks: readChecks(id, config), expectedImagePath: join(dir, "expected.png") };
}

function readChecks(challengeId: string, config: { image: unknown; checks?: Partial<Check>[] }): Check[] {
  const checks = (config.checks ?? []).map((check) => {
    if (!check.id || !check.title || !check.call?.startsWith("vk")) {
      throw new Error(`A check of ${challengeId} needs an id, a title and the name of a Vulkan call`);
    }
    const { id, title, call, args = {}, max = Infinity, min = max === 0 ? 0 : 1 } = check;
    return { id, title, call, args, min, max };
  });
  if (new Set(checks.map(({ id }) => id)).size < checks.length) throw new Error(`Two checks of ${challengeId} have the same id`);
  if (config.image === undefined) throw new Error(`${challengeId} must say what "image" it expects, or null`);
  if (config.image === null && checks.length === 0) throw new Error(`${challengeId} has neither an image nor checks`);
  return checks;
}

/** Marker lines stay in the fixed text, so line numbers match what the compiler reports. */
export function parseStarter(source: string): Segment[] {
  const segments: Segment[] = [];
  let lines: string[] = [];
  let region: string | null = null;
  for (const line of source.split("\n")) {
    const start = line.match(REGION_START);
    if (start) {
      if (region) throw new Error(`Region ${start[1]} starts inside region ${region}`);
      segments.push({ kind: "fixed", text: [...lines, line].join("\n") });
      region = start[1];
      lines = [];
    } else if (REGION_END.test(line)) {
      if (!region) throw new Error("Region ends before it starts");
      segments.push({ kind: "region", id: region, text: lines.join("\n") });
      region = null;
      lines = [line];
    } else {
      lines.push(line);
    }
  }
  if (region) throw new Error(`Region ${region} never ends`);
  segments.push({ kind: "fixed", text: lines.join("\n") });
  return segments;
}

export function regionsOf(files: StarterFile[]): Record<string, string> {
  return Object.fromEntries(
    files.flatMap((file) =>
      file.segments.flatMap((segment) => (segment.kind === "region" ? [[segment.id, segment.text]] : [])),
    ),
  );
}

/** Puts the Learner's regions into the Starter Code. Everything outside a region comes from the content files. */
export function assemble(files: StarterFile[], regions: Record<string, string>): { name: string; source: string }[] {
  return files.map((file) => ({
    name: file.name,
    source: file.segments
      .map((segment) => (segment.kind === "fixed" ? segment.text : regions[segment.id].replace(/\r\n?/g, "\n")))
      .join("\n"),
  }));
}
