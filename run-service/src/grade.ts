// Turns what the sandbox returned into the result the Learner sees.
import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import type { Challenge } from "@lgbg/content";
import { passes } from "./checks.ts";
import { readDiagnostics, type Diagnostic } from "./diagnostics.ts";
import { TIMEOUT_EXIT_CODES, type SandboxResult, type Step } from "./sandbox.ts";

export type RunStatus =
  | "passed" | "failed" | "shader_error" | "compile_error" | "timeout" | "out_of_memory" | "system_error";

export type RunResult = {
  status: RunStatus;
  /** PNG, base64. Several frames are below each other, in order, and one that was not drawn is transparent. */
  image: string | null;
  /** Only for a Challenge with several frames. `wrong` lists graded frames that were drawn, counted from 0. */
  frames: { drawn: number; expected: number; wrong: number[] } | null;
  steps: Step[];
  validationErrors: { id: string | null; message: string }[];
  /** Where the compile or shader errors are. Empty for every other status. */
  diagnostics: Diagnostic[];
  /** One for each thing that decides the grade. Empty when the program did not run to its end. */
  criteria: { id: "image" | "frames" | "validation" | "exit" | `check:${string}`; passed: boolean }[];
};

type ImageRules = NonNullable<Challenge["image"]>;

export const withoutGrade = (status: RunStatus, steps: Step[] = []): RunResult =>
  ({ status, image: null, frames: null, steps, validationErrors: [], diagnostics: [], criteria: [] });

export async function grade(challenge: Challenge, run: SandboxResult): Promise<RunResult> {
  if (run.outcome !== "finished") {
    if (run.outcome === "system_error") console.error("Run failed:", run.reason);
    return withoutGrade(run.outcome);
  }

  const { steps } = run;
  const last = steps[steps.length - 1];
  if (run.outOfMemory) return withoutGrade("out_of_memory", steps);
  if (TIMEOUT_EXIT_CODES.includes(last.exitCode)) return withoutGrade("timeout", steps);
  if (last.name !== "run") {
    const diagnostics = readDiagnostics(last.name, last.log, challenge.files.map((file) => file.name));
    return { ...withoutGrade(last.name === "shader" ? "shader_error" : "compile_error", steps), diagnostics };
  }

  const rules = challenge.image;
  const drawing = rules && readDrawing(run.frames.files, rules);
  const wrong = rules && drawing ? await findWrongFrames(challenge, rules, drawing) : [];
  const validationErrors = parseValidationReport(run.validationReport ?? "");
  const finishedCleanly = last.exitCode === 0;

  const criteria: RunResult["criteria"] = [];
  if (rules) criteria.push({ id: "image", passed: wrong.length === 0 });
  const frames = rules && rules.frames > 1 ? {
    drawn: run.frames.drawn, expected: rules.frames, wrong: wrong.filter((index) => index < run.frames.drawn),
  } : null;
  if (frames) criteria.push({ id: "frames", passed: frames.drawn === frames.expected });
  // The layers create their report when they load. Without it nothing was validated, so this must never pass.
  criteria.push({ id: "validation", passed: run.validationReport !== null && validationErrors.length === 0 });
  const { calls } = run;
  for (const check of challenge.checks) {
    criteria.push({ id: `check:${check.id}`, passed: calls !== null && passes(check, calls) });
  }
  // Only worth a line when it is the problem.
  if (!finishedCleanly) criteria.push({ id: "exit", passed: false });
  return {
    status: criteria.every((criterion) => criterion.passed) ? "passed" : "failed",
    image: rules && drawing?.some(Boolean) ? encodePng(drawing, rules) : null,
    frames,
    steps,
    validationErrors,
    diagnostics: [],
    criteria,
  };
}

/** RGBA pixels of each frame, or null for one that is missing. */
const readDrawing = (files: (Buffer | null)[], rules: ImageRules) => files.map((file) => file && decodePpm(file, rules));

/** Accepts only a binary PPM of exactly the size the Challenge asks for. */
function decodePpm(file: Buffer, { width, height }: ImageRules): Buffer | null {
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
  if (!file.subarray(0, header.length).equals(header)) return null;
  const rgb = file.subarray(header.length);
  if (rgb.length !== width * height * 3) return null;
  const rgba = Buffer.alloc(width * height * 4, 255);
  for (let i = 0; i < width * height; i++) rgb.copy(rgba, i * 4, i * 3, i * 3 + 3);
  return rgba;
}

/** The graded frames that are missing or differ from the sample. */
async function findWrongFrames(challenge: Challenge, rules: ImageRules, drawing: (Buffer | null)[]): Promise<number[]> {
  const { width, height, frames, gradedFrames, channelTolerance, maxDifferentRatio } = rules;
  const expected = PNG.sync.read(await readFile(challenge.expectedImagePath));
  if (expected.width !== width || expected.height !== height * frames) {
    throw new Error(`expected.png of ${challenge.id} does not have the size in challenge.json`);
  }
  const frameBytes = width * height * 4;
  return gradedFrames.filter((index) => {
    const actual = drawing[index];
    if (!actual) return true;
    const sample = expected.data.subarray(index * frameBytes, (index + 1) * frameBytes);
    let different = 0;
    for (let i = 0; i < frameBytes; i += 4) {
      if ([0, 1, 2].some((c) => Math.abs(actual[i + c] - sample[i + c]) > channelTolerance)) different++;
    }
    return different / (width * height) > maxDifferentRatio;
  });
}

function encodePng(drawing: (Buffer | null)[], { width, height }: ImageRules): string {
  const png = new PNG({ width, height: height * drawing.length });
  png.data.fill(0);
  drawing.forEach((frame, index) => frame?.copy(png.data, index * width * height * 4));
  return PNG.sync.write(png).toString("base64");
}

/** Every message starts with "Validation Error:". Unrecognised text still counts as an error. */
function parseValidationReport(report: string): RunResult["validationErrors"] {
  return report
    .split(/^(?=Validation Error:)/m)
    .map((message) => message.trim())
    .filter(Boolean)
    .map((message) => ({ id: message.match(/(?:VUID|SYNC-HAZARD|UNASSIGNED)-[\w-]+/)?.[0] ?? null, message }));
}
