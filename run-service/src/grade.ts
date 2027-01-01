// Turns what the sandbox returned into the result the Learner sees.
import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import type { Challenge } from "@lgbg/content";
import type { SandboxResult, Step } from "./sandbox.ts";

export type RunStatus =
  | "passed" | "failed" | "shader_error" | "compile_error" | "timeout" | "out_of_memory" | "system_error";

export type RunResult = {
  status: RunStatus;
  /** PNG, base64. */
  image: string | null;
  steps: Step[];
  validationErrors: { id: string | null; message: string }[];
  criteria: { id: "image" | "validation"; passed: boolean }[];
};

type Pixels = { width: number; height: number; rgba: Buffer };

const withoutGrade = (status: RunStatus, steps: Step[] = []): RunResult =>
  ({ status, image: null, steps, validationErrors: [], criteria: [] });

export async function grade(challenge: Challenge, run: SandboxResult): Promise<RunResult> {
  if (run.outcome !== "finished") {
    if (run.outcome === "system_error") console.error("Run failed:", run.reason);
    return withoutGrade(run.outcome);
  }

  const { steps } = run;
  const last = steps[steps.length - 1];
  if (run.outOfMemory) return withoutGrade("out_of_memory", steps);
  // `timeout` exits with 124, or 137 when it had to send SIGKILL.
  if (last.exitCode === 124 || last.exitCode === 137) return withoutGrade("timeout", steps);
  if (last.name === "shader") return withoutGrade("shader_error", steps);
  if (last.name === "compile") return withoutGrade("compile_error", steps);

  const pixels = run.frame && decodePpm(run.frame, challenge.image);
  const imageMatches = pixels !== null && (await matchesExpected(challenge, pixels));
  const validationErrors = parseValidationReport(run.validationReport ?? "");
  const finishedCleanly = last.exitCode === 0;

  // The layers create their report when they load. Without it nothing was validated, so this must never pass.
  if (finishedCleanly && imageMatches && run.validationReport === null) {
    console.error("Run failed: the validation layers wrote no report");
    return withoutGrade("system_error", steps);
  }

  const criteria: RunResult["criteria"] = [
    { id: "image", passed: imageMatches },
    { id: "validation", passed: run.validationReport !== null && validationErrors.length === 0 },
  ];
  return {
    status: finishedCleanly && criteria.every((criterion) => criterion.passed) ? "passed" : "failed",
    image: pixels && encodePng(pixels),
    steps,
    validationErrors,
    criteria,
  };
}

/** Accepts only a binary PPM of exactly the size the Challenge asks for. */
function decodePpm(file: Buffer, { width, height }: Challenge["image"]): Pixels | null {
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
  if (!file.subarray(0, header.length).equals(header)) return null;
  const rgb = file.subarray(header.length);
  if (rgb.length !== width * height * 3) return null;
  const rgba = Buffer.alloc(width * height * 4, 255);
  for (let i = 0; i < width * height; i++) rgb.copy(rgba, i * 4, i * 3, i * 3 + 3);
  return { width, height, rgba };
}

async function matchesExpected(challenge: Challenge, actual: Pixels): Promise<boolean> {
  const expected = PNG.sync.read(await readFile(challenge.expectedImagePath));
  if (expected.width !== actual.width || expected.height !== actual.height) {
    throw new Error(`expected.png of ${challenge.id} does not have the size in challenge.json`);
  }
  const { channelTolerance, maxDifferentRatio } = challenge.image;
  let different = 0;
  for (let i = 0; i < actual.rgba.length; i += 4) {
    if ([0, 1, 2].some((c) => Math.abs(actual.rgba[i + c] - expected.data[i + c]) > channelTolerance)) different++;
  }
  return different / (actual.width * actual.height) <= maxDifferentRatio;
}

function encodePng({ width, height, rgba }: Pixels): string {
  const png = new PNG({ width, height });
  rgba.copy(png.data);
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
