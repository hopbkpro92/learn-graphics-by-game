// Measures the Runs on a server; see docs/deploy.md. It sends the Solution of every Lesson to this service, the same way the
// website does, and as many at once as MAX_CONCURRENT_RUNS allows. Learners who Run in the meantime have to wait longer.
//   docker compose … exec run-service node run-service/src/measure.ts
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import { listLessons, loadChallenge, loadSolution } from "@lgbg/content";

const URL = `http://127.0.0.1:${process.env.PORT ?? 4000}/runs`;
const atOnce = Number(process.env.MAX_CONCURRENT_RUNS || 2);
// A Run is stopped after 30 seconds. Above half of that, a busy moment could stop a correct one.
const TOO_SLOW_SECONDS = 15;

/** The most memory all containers of Runs used at the same time, in MB. Docker reports it about once a second. */
function watchMemory() {
  const stats = spawn("docker", ["stats", "--format", "{{.Name}} {{.MemUsage}}"], { stdio: ["ignore", "pipe", "ignore"] });
  const UNITS: Record<string, number> = { B: 1 / 1048576, KiB: 1 / 1024, MiB: 1, GiB: 1024 };
  const now = new Map<string, { megabytes: number; seen: number }>();
  let one = 0, all = 0;
  stats.on("error", () => {});
  createInterface({ input: stats.stdout }).on("line", (line) => {
    const match = line.match(/(lgbg-run-\S+) ([\d.]+)([KMG]?i?B)/);
    if (!match) return;
    now.set(match[1], { megabytes: Number(match[2]) * (UNITS[match[3]] ?? 0), seen: Date.now() });
    for (const [name, { seen }] of now) if (seen < Date.now() - 1500) now.delete(name);
    const used = [...now.values()].map(({ megabytes }) => megabytes);
    one = Math.max(one, ...used);
    all = Math.max(all, used.reduce((sum, megabytes) => sum + megabytes, 0));
  });
  return () => {
    stats.kill();
    return { one: Math.round(one), all: Math.round(all) };
  };
}

async function runSolution(lesson: string) {
  const challenge = (await loadChallenge(lesson))!;
  const regions = Object.fromEntries((await loadSolution(challenge)).map(({ region, code }) => [region, code]));
  const response = await fetch(URL, { method: "POST", body: JSON.stringify({ challengeId: lesson, regions, learner: `measure-${randomUUID()}` }) });
  let started = Date.now(), status = `HTTP ${response.status}`;
  for await (const line of createInterface({ input: Readable.fromWeb(response.body! as ReadableStream) })) {
    const message = JSON.parse(line);
    if (message.started) started = Date.now(); // Without the time in the queue
    if (message.result) status = message.result.status;
  }
  return { lesson, status, seconds: (Date.now() - started) / 1000 };
}

async function runAll(lessons: string[]) {
  const results: Awaited<ReturnType<typeof runSolution>>[] = [];
  const left = [...lessons];
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (let lesson = left.shift(); lesson; lesson = left.shift()) {
      const result = await runSolution(lesson);
      console.log(`${result.status === "passed" ? "ĐẠT      " : "CHƯA ĐẠT "} ${result.seconds.toFixed(1).padStart(5)} s  ${lesson}${result.status === "passed" ? "" : ` (${result.status})`}`);
      results.push(result);
    }
  }));
  return results;
}

const slowestOf = (results: { lesson: string; seconds: number }[]) => results.reduce((a, b) => (b.seconds > a.seconds ? b : a));

const stopWatching = watchMemory();
console.log(`Solution của mọi Lesson, ${atOnce} Run cùng lúc:`);
const results = await runAll((await listLessons("vi")).map(({ slug }) => slug));
const heaviest = slowestOf(results).lesson;
console.log(`\nLúc đông nhất: ${atOnce} Run của "${heaviest}" cùng lúc:`);
const busiest = await runAll(Array(atOnce).fill(heaviest));
const memory = stopWatching();

const slowest = slowestOf([...results, ...busiest]), failed = [...results, ...busiest].filter(({ status }) => status !== "passed");
console.log(`\nLâu nhất: ${slowest.seconds.toFixed(1)} s. RAM của một container: tối đa ${memory.one} MB, của mọi Run cùng lúc: ${memory.all} MB.`);
if (failed.length > 0) console.log(`${failed.length} Run CHƯA ĐẠT dù dùng Solution. Xem log của run-service trước khi mời người học.`);
else if (slowest.seconds > TOO_SLOW_SECONDS) console.log(`Hơn ${TOO_SLOW_SECONDS} s là quá chậm. Hãy giảm MAX_CONCURRENT_RUNS rồi đo lại.`);
else console.log(`MAX_CONCURRENT_RUNS=${atOnce} phù hợp với server này.`);
process.exitCode = failed.length > 0 || slowest.seconds > TOO_SLOW_SECONDS ? 1 : 0;
