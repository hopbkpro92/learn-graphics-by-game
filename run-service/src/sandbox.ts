// Executes one Run in a single-use, locked-down container. Code goes in and results come out over stdin/stdout.
import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { buffer } from "node:stream/consumers";
import { extract, pack } from "tar-stream";

const IMAGE = process.env.RUN_IMAGE ?? "lgbg-run";
const TOTAL_LIMIT_MS = 30_000;
const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;

export type StepName = "shader" | "compile" | "run";
export type Step = { name: StepName; durationMs: number; exitCode: number; log: string };

export type SandboxResult =
  | { outcome: "finished"; steps: Step[]; outOfMemory: boolean; frame: Buffer | null; validationReport: string | null }
  | { outcome: "timeout" | "out_of_memory" }
  | { outcome: "system_error"; reason: string };

const containerArgs = (name: string) => [
  "run", "--rm", "--interactive", "--name", name, "--label", "lgbg.run", "--pull", "never", "--log-driver", "none",
  "--network", "none", "--read-only", "--user", "10001:10001",
  "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
  "--cpus", "2", "--memory", "1g", "--memory-swap", "1g", "--pids-limit", "128",
  "--tmpfs", "/work:rw,exec,nosuid,size=256m,mode=1777",
  // Separate, so filling /work cannot lose the report.
  "--tmpfs", "/work/out:rw,nosuid,noexec,size=32m,mode=1777",
  IMAGE,
];

export async function runInSandbox(files: { name: string; source: string }[], signal: AbortSignal): Promise<SandboxResult> {
  const name = `lgbg-run-${randomUUID()}`;
  const docker = spawn("docker", containerArgs(name));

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
  const limitTimer = setTimeout(() => stop("timeout"), TOTAL_LIMIT_MS);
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

  const input = pack();
  for (const file of files) input.entry({ name: file.name }, file.source);
  input.finalize();
  docker.stdin.on("error", () => {}); // The container may exit before reading everything.
  input.pipe(docker.stdin);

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
  return readOutput(Buffer.concat(chunks));
}

async function readOutput(tar: Buffer): Promise<SandboxResult> {
  const output = new Map<string, Buffer>();
  const entries = extract();
  entries.end(tar);
  for await (const entry of entries) {
    output.set(entry.header.name.replace(/^\.\//, ""), await buffer(entry));
  }
  const text = (name: string) => output.get(name)?.toString("utf8") ?? "";
  const steps = text("steps.txt").split("\n").filter(Boolean).map((line): Step => {
    const [name, durationMs, exitCode] = line.split(" ");
    // The validation layers announce their report file in the program's output; that is not the Learner's log.
    const log = text(`${name}.log`).replace(/^Validation Layer Info - Logging validation error to .*\n/m, "");
    return { name: name as StepName, durationMs: Number(durationMs), exitCode: Number(exitCode), log };
  });
  if (steps.length === 0) return { outcome: "system_error", reason: "the container reported no steps" };
  return {
    outcome: "finished",
    steps,
    outOfMemory: Number(text("oom.txt").split(" ")[1]) > 0,
    frame: output.get("frame.ppm") ?? null,
    validationReport: output.has("validation.txt") ? text("validation.txt") : null,
  };
}
