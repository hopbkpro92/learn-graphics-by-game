// Reads Lessons and Challenges from content files. Shared by web (to show) and the Run service (to assemble).
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, parse } from "node:path";

export type Segment =
  | { kind: "fixed"; text: string }
  | { kind: "region"; id: string; text: string };

export type StarterFile = { name: string; segments: Segment[] };

export type Pattern = string | number | boolean | null | Pattern[] | ArgsPattern;
export type ArgsPattern = { [name: string]: Pattern };

/** A Vulkan call the program must make. Passes when between `min` and `max` successful calls match `args`. */
export type Check = { id: string; title: Localized; call: string; args: ArgsPattern; min: number; max: number };

export const SHADER_LANGUAGES = ["slang", "glsl"] as const;
export type ShaderLanguage = (typeof SHADER_LANGUAGES)[number];

export type Challenge = {
  id: string;
  /** The ones its shaders are written in, so that the Learner can choose. Empty without a shader. */
  shaderLanguages: ShaderLanguage[];
  /** A file without a region can be read by the Learner, but not changed. */
  files: StarterFile[];
  /** Names of image files the program finds next to its source files. */
  assets: string[];
  /** null when the program renders nothing. Then only `checks` and validation decide. */
  image: ImageRules | null;
  checks: Check[];
  /** From the gentlest to the most direct. Not for the browser until the Learner opens them, like the Solution. */
  hints: Localized[];
  /** Why the Solution works. */
  solutionNote: Localized | null;
  /** Said when the Learner passes, for a Challenge that deserves more than "Passed". */
  passedNote: Localized | null;
  /** With several frames, they are below each other in this image, in order. */
  expectedImagePath: string;
};

/** `source`: a frame is what the program copies into a buffer, or what it presents to a swapchain.
 * `gradedFrames` counts from 0. The sample shows the others too, but nothing compares them. */
export type ImageRules = {
  source: "copy" | "present"; width: number; height: number; frames: number; gradedFrames: number[]; channelTolerance: number; maxDifferentRatio: number;
};

export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
/** Vietnamese is written first, so the others may still be missing. */
export type Localized = { vi: string } & Partial<Record<Locale, string>>;

/** `locale` is the language the Lesson is actually in: Vietnamese while it has no translation. */
export type LessonSummary = { slug: string; number: number; milestone: string; title: string; locale: Locale };
/** `name` is the same in every language. `picture` is what the Learner will have drawn by the end. */
export type Milestone = { id: string; name: string; title: string; intro: string; goal: string; picture: "triangle" | "cube" | "warehouse" | "fire"; lessons: LessonSummary[] };
/** `task` is what the Learner has to do, from the heading "## Challenge: …" on. It is shown next to the code. */
export type Lesson = LessonSummary & { body: string; task: string; questions: Question[] };
export type Question = { text: string; choices: { text: string; correct: boolean; explanation: string }[] };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Files that several Challenges use, next to the Lessons. Not a slug, so it is never taken for a Lesson. */
const ASSETS = "_assets";
const ASSET_NAME = /^[a-z0-9-]+\.(png|jpg|glb)$/;
/** In GLSL, each of these that a Challenge has takes its part of the place of shader.slang: shader.vert, shader.frag, shader.comp. */
const SLANG_FILE = /\.slang$/;
const GLSL_ENDINGS = [".vert", ".frag", ".comp"];
const MAX_FRAME_BYTES = 11_000_000;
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

/** In the order Learners take them. */
export async function listLessons(locale: Locale): Promise<LessonSummary[]> {
  const lessons: LessonSummary[] = [];
  for (const dir of contentDirs()) {
    for (const slug of (await readdir(dir)).filter((name) => SLUG.test(name))) lessons.push(await readSummary(dir, slug, locale));
  }
  lessons.sort((a, b) => a.number - b.number);
  const repeated = lessons.find(({ number }, index) => number === lessons[index + 1]?.number);
  if (repeated) throw new Error(`Two Lessons have number ${repeated.number}`);
  return lessons;
}

/** In the order Learners take them, each with its Lessons. One that has no Lessons yet is left out. */
export async function listMilestones(locale: Locale): Promise<Milestone[]> {
  type File = { id: string; name: string; title: Localized; intro: Localized; goal: Localized; picture: Milestone["picture"] }[];
  const known = (await Promise.all(contentDirs().map(async (dir) => JSON.parse(await readText(join(dir, "milestones.json"))) as File))).flat();
  const lessons = await listLessons(locale);
  const milestones = known.map(({ id, name, title, intro, goal, picture }) => ({
    id, name, picture,
    title: localize(title, locale, id),
    intro: localize(intro, locale, id),
    goal: localize(goal, locale, id),
    lessons: lessons.filter(({ milestone }) => milestone === id),
  }));
  // Catches an unknown or repeated Milestone, and Lessons whose numbers put them between those of another one.
  const grouped = milestones.flatMap((milestone) => milestone.lessons);
  if (grouped.length !== lessons.length || grouped.some(({ slug }, index) => slug !== lessons[index].slug)) {
    throw new Error("The Milestones in milestones.json and the numbers in lesson.json do not put the Lessons in the same order");
  }
  return milestones.filter((milestone) => milestone.lessons.length > 0);
}

/** A Lesson counts as translated once its text is. From then on everything else in it must be translated too. */
async function readSummary(parent: string, slug: string, wanted: Locale): Promise<LessonSummary> {
  const dir = join(parent, slug);
  const { number, milestone, title } = JSON.parse(await readText(join(dir, "lesson.json")));
  const locale = (await readdir(dir)).includes(`${wanted}.mdx`) ? wanted : "vi";
  return { slug, number, milestone, title: localize(title, locale, slug), locale };
}

export async function loadLesson(slug: string, wanted: Locale): Promise<Lesson | null> {
  const dir = await findLessonDir(slug);
  if (!dir) return null;
  const summary = await readSummary(dirname(dir), slug, wanted);
  const body = await readText(join(dir, `${summary.locale}.mdx`));
  const questions = await readQuestions(dir, summary);
  if (body.includes("<Questions />") !== questions.length > 0) {
    throw new Error(`${slug}: questions.json and <Questions /> in ${summary.locale}.mdx need each other`);
  }
  const [text, task = "", ...more] = body.split(/^(?=## Challenge:)/m);
  if (more.length > 0) throw new Error(`${slug}: ${summary.locale}.mdx has more than one "## Challenge:"`);
  return { ...summary, body: text, task, questions };
}

async function readQuestions(dir: string, { slug, locale }: LessonSummary): Promise<Question[]> {
  if (!(await readdir(dir)).includes("questions.json")) return [];
  type Choice = { text: Localized; correct?: boolean; explanation: Localized };
  const questions: { text: Localized; choices: Choice[] }[] = JSON.parse(await readText(join(dir, "questions.json")));
  return questions.map(({ text, choices }) => {
    if (choices.filter(({ correct }) => correct).length !== 1) {
      throw new Error(`${slug}: "${text.vi}" must have exactly one correct choice`);
    }
    return {
      text: localize(text, locale, slug),
      choices: choices.map((choice) => ({
        text: localize(choice.text, locale, slug),
        correct: choice.correct ?? false,
        explanation: localize(choice.explanation, locale, slug),
      })),
    };
  });
}

export function localize(text: Localized, locale: Locale, where: string): string {
  const result = text?.[locale];
  if (!result) throw new Error(`${where}: no ${locale} text for ${JSON.stringify(text)}`);
  return result;
}

/** A Lesson has exactly one Challenge, so the Challenge id is the Lesson's slug. In `shaderLanguage` if it exists in it. */
export async function loadChallenge(id: string, shaderLanguage: ShaderLanguage = "slang"): Promise<Challenge | null> {
  const lessonDir = await findLessonDir(id);
  if (!lessonDir) return null;
  const dir = join(lessonDir, "challenge");
  const config = JSON.parse(await readText(join(dir, "challenge.json")));
  const shaderLanguages = readShaderLanguages(id, config);
  const glsl = shaderLanguage === "glsl" && shaderLanguages.includes("glsl") ? config.glsl : null;
  const starters = await readdir(join(dir, "starter"));
  const inGlsl = (name: string) => GLSL_ENDINGS.map((ending) => name.replace(SLANG_FILE, ending)).filter((file) => starters.includes(file));
  const names = (config.files as string[]).flatMap((name) => (glsl && SLANG_FILE.test(name) ? inGlsl(name) : [name]));
  const files = await Promise.all(
    names.map(async (name) => ({
      name,
      segments: parseStarter(await readText(join(dir, "starter", name))),
    })),
  );
  return {
    id,
    shaderLanguages,
    files,
    assets: readAssetNames(id, config.assets ?? []),
    image: config.image && readImageRules(id, config.image),
    checks: readChecks(id, config),
    hints: (config.hints ?? []).map((hint: Localized, index: number) => glsl?.hints?.[index] ?? hint),
    solutionNote: glsl?.solutionNote ?? config.solutionNote ?? null,
    passedNote: config.passedNote ?? null,
    expectedImagePath: join(dir, "expected.png"),
  };
}

/** One file per region, named after the region, in the order of the Starter Code. */
export async function loadSolution({ files, expectedImagePath }: Challenge): Promise<{ file: string; region: string; code: string }[]> {
  const dir = join(dirname(expectedImagePath), "solution");
  const names = new Map((await readdir(dir)).map((name) => [parse(name).name, name]));
  return Promise.all(
    files.flatMap((file) =>
      Object.keys(regionsOf([file])).map(async (region) => {
        const name = names.get(region);
        if (!name) throw new Error(`The Solution in ${dir} has nothing for region ${region}`);
        return { file: file.name, region, code: await readText(join(dir, name)) };
      }),
    ),
  );
}

/** "glsl" in challenge.json says that the Challenge has GLSL files too, and which texts differ for them. */
function readShaderLanguages(challengeId: string, { files, glsl, hints = [] }: { files: string[]; glsl?: { hints?: unknown[] }; hints?: unknown[] }): ShaderLanguage[] {
  const slang = files.some((name) => SLANG_FILE.test(name));
  if (glsl && !slang) throw new Error(`${challengeId}: "glsl" needs a .slang file that it replaces`);
  if (glsl?.hints && glsl.hints.length !== hints.length) throw new Error(`${challengeId}: "glsl" must have as many hints as the Challenge, with null for the same text`);
  return slang ? (glsl ? ["slang", "glsl"] : ["slang"]) : [];
}

function readImageRules(challengeId: string, config: Partial<ImageRules>): ImageRules {
  const { source = "copy", width, height, frames = 1, channelTolerance, maxDifferentRatio } = config;
  const gradedFrames = config.gradedFrames ?? Array.from({ length: frames }, (_, index) => index);
  if (!width || !height || channelTolerance === undefined || maxDifferentRatio === undefined) {
    throw new Error(`${challengeId}: "image" needs width, height, channelTolerance and maxDifferentRatio`);
  }
  if (source !== "copy" && source !== "present") throw new Error(`${challengeId}: unknown image source ${source}`);
  if (gradedFrames.length === 0 || gradedFrames.some((index) => !Number.isInteger(index) || index < 0 || index >= frames)) {
    throw new Error(`${challengeId}: gradedFrames must name frames from 0 to ${frames - 1}`);
  }
  // The replay returns uncompressed frames, through limits that protect the Run service.
  if (frames > 1 && width * height * 3 * frames > MAX_FRAME_BYTES) throw new Error(`${challengeId}: ${frames} frames of ${width}x${height} are too much`);
  return { source, width, height, frames, gradedFrames, channelTolerance, maxDifferentRatio };
}

function readAssetNames(challengeId: string, names: string[]): string[] {
  const wrong = names.find((name) => !ASSET_NAME.test(name));
  if (wrong) throw new Error(`${challengeId}: "${wrong}" is not a name like crate.png or barrel.glb`);
  return names;
}

export async function readAssets({ id, assets }: Challenge): Promise<{ name: string; source: Buffer }[]> {
  return Promise.all(
    assets.map(async (name) => {
      for (const dir of contentDirs()) {
        const source = await readFile(join(dir, ASSETS, name)).catch((error) => {
          if (error.code !== "ENOENT") throw error;
        });
        if (source) return { name, source };
      }
      throw new Error(`${id}: there is no ${name} in ${ASSETS}`);
    }),
  );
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
