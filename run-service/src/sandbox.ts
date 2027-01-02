// Executes one Run in two single-use, locked-down containers. Data goes in and comes out over stdin/stdout.
//   1. "program" compiles and runs the Learner's code, and records its Vulkan calls.
//   2. "replay" repeats that recording with the validation layers on.
// The Learner's code can change anything the first container returns, so the image and the validation report
// are taken only from the second one, where that code never runs.
import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { buffer } from "node:stream/consumers";
import { promisify } from "node:util";
import { extract, pack } from "tar-stream";
import { readCalls, type VulkanCall } from "./checks.ts";

const IMAGE = process.env.RUN_IMAGE ?? "lgbg-run";
const TOTAL_LIMIT_MS = 30_000;
const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;
const MAX_LOG_CHARS = 64 * 1024;
// Tells the containers of this service apart from those of another copy on the same machine. The name must survive a
// restart, so that the new process can remove what the old one left.
const LABEL = `lgbg.run=${process.env.INSTANCE || hostname()}`;

// `timeout` exits with 124, or 137 when it had to send SIGKILL.
export const TIMEOUT_EXIT_CODES = [124, 137];

export type StepName = "shader" | "compile" | "run";
export type Step = { name: StepName; durationMs: number; exitCode: number; log: string };

/** What the Challenge expects the program to draw. */
export type FrameSize = { width: number; height: number; count: number; source: "copy" | "present" };
/** PPM files by frame, and how many frames there were, which can be more or fewer than the Challenge expects. */
export type Frames = { files: (Buffer | null)[]; drawn: number };

export type SandboxResult =
  | { outcome: "finished"; steps: Step[]; outOfMemory: boolean; frames: Frames; validationReport: string | null; calls: VulkanCall[] | null }
  | { outcome: "timeout" | "out_of_memory" }
  | { outcome: "system_error"; reason: string };

type ContainerMode = "program" | "replay";
type ContainerResult =
  | { outcome: "finished"; output: Map<string, Buffer> }
  | { outcome: "timeout" | "out_of_memory" }
  | { outcome: "system_error"; reason: string };

const containerArgs = (name: string, mode: ContainerMode, expected: FrameSize | null) => [
  "run", "--rm", "--interactive", "--name", name, "--label", LABEL, "--pull", "never", "--log-driver", "none",
  "--network", "none", "--read-only", "--user", "10001:10001",
  "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
  "--cpus", "2", "--memory", "1g", "--memory-swap", "1g", "--pids-limit", "128",
  "--tmpfs", "/work:rw,exec,nosuid,size=256m,mode=1777",
  // Separate, so filling /work cannot lose the report.
  "--tmpfs", "/work/out:rw,nosuid,noexec,size=32m,mode=1777",
  ...(expected ? ["--env", `LGBG_FRAMES=${expected.width} ${expected.height} ${expected.count} ${expected.source}`] : []),
  IMAGE, mode,
];

export async function runInSandbox(
  files: { name: string; source: string | Buffer }[], expected: FrameSize | null, signal: AbortSignal,
): Promise<SandboxResult> {
  const deadline = Date.now() + TOTAL_LIMIT_MS;
  const sources = pack();
  for (const file of files) sources.entry({ name: file.name }, file.source);
  sources.finalize();
  const program = await runContainer("program", null, await buffer(sources), deadline, signal);
  if (program.outcome !== "finished") return program;

  const steps = readSteps(program.output);
  const last = steps.at(-1);
  if (!last) return { outcome: "system_error", reason: "the container reported no steps" };
  const result = {
    outcome: "finished" as const, steps, outOfMemory: ranOutOfMemory(program.output), frames: { files: [], drawn: 0 }, validationReport: null, calls: null,
  };
  const recording = program.output.get("recording.gfxr");
  if (result.outOfMemory || last.name !== "run" || TIMEOUT_EXIT_CODES.includes(last.exitCode) || !recording) return result;

  const replay = await runContainer("replay", expected, recording, deadline, signal);
  if (replay.outcome !== "finished") return replay;
  if (ranOutOfMemory(replay.output)) return { ...result, outOfMemory: true };
  const replayStep = readSteps(replay.output)[0];
  if (!replayStep) return { outcome: "system_error", reason: "the replay reported no steps" };
  if (TIMEOUT_EXIT_CODES.includes(replayStep.exitCode)) return { outcome: "timeout" };
  // A program that crashed leaves an unfinished recording, so only a clean program makes this surprising.
  if (replayStep.exitCode !== 0 && last.exitCode === 0) console.error("Replay failed:", replayStep.exitCode, replayStep.log);
  return {
    ...result,
    frames: replayStep.exitCode === 0 ? readFrames(replay.output, expected?.count ?? 0) : result.frames,
    validationReport: readValidationReport(replay.output),
    calls: replay.output.has("calls.jsonl") ? readCalls(text(replay.output, "calls.jsonl")) : null,
  };
}

const docker = promisify(execFile);

async function listContainers(): Promise<string[]> {
  const { stdout } = await docker("docker", ["ps", "--all", "--quiet", "--filter", `label=${LABEL}`]);
  return stdout.split("\n").filter(Boolean);
}

/** How many containers of this service exist right now. */
export const countContainers = async () => (await listContainers()).length;

export async function removeContainers(): Promise<void> {
  const ids = await listContainers();
  // They may also be removing themselves right now, which is not a problem.
  if (ids.length > 0) await docker("docker", ["rm", "--force", ...ids]).catch((error) => console.error(error.message));
}

async function runContainer(
  mode: ContainerMode, expected: FrameSize | null, input: Buffer, deadline: number, signal: AbortSignal,
): Promise<ContainerResult> {
  const name = `lgbg-run-${randomUUID()}`;
  const docker = spawn("docker", containerArgs(name, mode, expected));

  let stopReason: "timeout" | "output_too_large" | "cancelled" | null = null;
  let killTimer: NodeJS.Timeout | undefined;
  const stop = (reason: NonNullable<typeof stopReason>) => {
    if (stopReason) return;
    stopReason = reason;
    const kill = () => execFile("docker", ["kill", name], () => {});
    kill();
    // The container may not exist yet, so repeat until the docker client exits.
    killTimer = setInterval(kill, 1000);
  };
  const onAbort = () => stop("cancelled");
  const limitTimer = setTimeout(() => stop("timeout"), Math.max(0, deadline - Date.now()));
  signal.addEventListener("abort", onAbort);
  if (signal.aborted) onAbort();

  const chunks: Buffer[] = [];
  let size = 0;
  docker.stdout.on("data", (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_OUTPUT_BYTES) stop("output_too_large");
    else chunks.push(chunk);
  });
  let stderr = "";
  docker.stderr.on("data", (chunk: Buffer) => {
    if (stderr.length < 4000) stderr += chunk;
  });

  docker.stdin.on("error", () => {}); // The container may exit before reading everything.
  docker.stdin.end(input);

  const exitCode = await new Promise<number | null>((resolve) => {
    docker.on("error", (error) => {
      stderr += error.message;
      resolve(null);
    });
    docker.on("close", resolve);
  });
  clearTimeout(limitTimer);
  clearInterval(killTimer);
  signal.removeEventListener("abort", onAbort);

  // `stopReason` is assigned in callbacks, which TypeScript's narrowing does not see.
  const stopped = stopReason as "timeout" | "output_too_large" | "cancelled" | null;
  if (stopped === "timeout") return { outcome: "timeout" };
  if (stopped) return { outcome: "system_error", reason: stopped };
  if (exitCode === 137) return { outcome: "out_of_memory" };
  if (exitCode !== 0) return { outcome: "system_error", reason: `container exited with ${exitCode}: ${stderr}` };
  return { outcome: "finished", output: await unpack(Buffer.concat(chunks)) };
}

async function unpack(tar: Buffer): Promise<Map<string, Buffer>> {
  const output = new Map<string, Buffer>();
  const entries = extract();
  entries.end(tar);
  for await (const entry of entries) {
    output.set(entry.header.name.replace(/^\.\//, ""), await buffer(entry));
  }
  return output;
}

const text = (output: Map<string, Buffer>, name: string) => output.get(name)?.toString("utf8") ?? "";

const ranOutOfMemory = (output: Map<string, Buffer>) => Number(text(output, "oom.txt").split(" ")[1]) > 0;

const readSteps = (output: Map<string, Buffer>): Step[] =>
  text(output, "steps.txt").split("\n").filter(Boolean).map((line) => {
    const [name, durationMs, exitCode] = line.split(" ");
    const log = text(output, `${name}.log`).slice(0, MAX_LOG_CHARS);
    return { name: name as StepName, durationMs: Number(durationMs), exitCode: Number(exitCode), log };
  });

const readFrames = (output: Map<string, Buffer>, count: number): Frames => ({
  files: Array.from({ length: count }, (_, index) => output.get(`frame${index}.ppm`) ?? null),
  drawn: Number(text(output, "frames.txt")),
});

/** There is one report per Vulkan instance. */
function readValidationReport(output: Map<string, Buffer>): string | null {
  const names = [...output.keys()].filter((name) => /^validation.*\.txt$/.test(name));
  return names.length ? names.map((name) => text(output, name)).join("\n") : null;
}
