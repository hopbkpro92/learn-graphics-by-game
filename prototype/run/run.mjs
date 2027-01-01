// PROTOTYPE - throwaway. One Run: source files in, image + logs out, inside a locked-down container.
// Usage: node run.mjs [folder with main.cpp + shader.slang]
import { spawn, execFile } from "node:child_process";
import { mkdirSync, readFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const here = dirname(fileURLToPath(import.meta.url));
// bsdtar ships with Windows 10+; Git Bash's tar would misread "D:\..." as a remote host.
const TAR = process.platform === "win32" ? "C:\\Windows\\System32\\tar.exe" : "tar";
const HARD_LIMIT_MS = 30_000;
const MAX_OUTPUT = 20 * 1024 * 1024;

export async function run(srcDir, outDir) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const name = "run-proto-" + randomUUID();
  const started = Date.now();
  const box = spawn("docker", [
    "run", "--rm", "-i", "--name", name,
    "--network", "none", "--read-only", "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges", "--user", "10001:10001",
    "--pids-limit", "128", "--cpus", "2", "--memory", "1g", "--memory-swap", "1g",
    "--tmpfs", "/work:rw,exec,nosuid,size=256m,mode=1777",
    "--tmpfs", "/work/out:rw,nosuid,noexec,size=32m,mode=1777", // separate, so filling /work cannot lose the report
    "run-prototype",
  ]);
  const input = spawn(TAR, ["-cf", "-", "-C", srcDir, "main.cpp", "shader.slang"]);
  box.stdin.on("error", () => {});
  input.stdout.pipe(box.stdin);

  let killed = null;
  const kill = (why) => { killed ??= why; execFile("docker", ["kill", name], () => {}); };
  const timer = setTimeout(() => kill("hard-timeout"), HARD_LIMIT_MS);
  const chunks = []; let size = 0; let stderr = "";
  box.stdout.on("data", (c) => { size += c.length; if (size > MAX_OUTPUT) kill("output-too-large"); else chunks.push(c); });
  box.stderr.on("data", (c) => { if (stderr.length < 4000) stderr += c; });
  const exitCode = await new Promise((done) => box.on("close", done));
  clearTimeout(timer);
  const totalMs = Date.now() - started;

  if (size && !killed) await new Promise((done) => {
    const un = spawn(TAR, ["-xf", "-", "-C", outDir]);
    un.stdin.on("error", () => {});
    un.on("close", done);
    un.stdin.end(Buffer.concat(chunks));
  });
  const read = (f) => existsSync(join(outDir, f)) ? readFileSync(join(outDir, f), "utf8").trim() : "";
  const steps = read("steps.txt").split("\n").filter(Boolean).map((l) => {
    const [step, ms, rssKb, code] = l.split(" ");
    return { step, ms: +ms, rssMb: Math.round(+rssKb / 1024), code: +code };
  });
  return {
    status: killed ?? (read("status.txt") || `container-exit-${exitCode}`),
    totalMs, steps,
    peakMb: Math.round(+read("mem_peak.txt") / 1048576),
    image: existsSync(join(outDir, "frame.png")),
    vuids: [...new Set(read("validation.txt").match(/VUID-[\w-]+|SYNC-HAZARD-[\w-]+/g) ?? [])],
    validation: read("validation.txt"),
    logs: Object.fromEntries(steps.map((s) => [s.step, read(s.step + ".log")])),
    stderr,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const src = resolve(process.argv[2] ?? join(here, "starter"));
  console.log(JSON.stringify(await run(src, join(here, "out", "single")), null, 2));
}
