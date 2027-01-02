// The Run service contract. Only web calls it, over Compose's internal network.
//   POST /runs { challengeId, shaderLanguage?: "slang" | "glsl", regions: { [regionId]: code }, learner } -> one JSON object per line, as it happens:
//     { queued: place }   any number of times, 1 being next
//     { started: true }   once
//     { result: RunResult }   last
//     or, when the Run is not accepted, 4xx/503 { error, retryAfterSeconds? }
//     Closing the connection cancels the Run.
//   `learner` is any text that is the same for the same person. This service does not know who that is.
//   GET  /runs -> { containers }, the number of containers that exist right now
//   GET  /health
import { createServer, type IncomingMessage } from "node:http";
import { assemble, loadChallenge, readAssets, regionsOf, SHADER_LANGUAGES, type Challenge } from "@lgbg/content";
import { grade, withoutGrade } from "./grade.ts";
import { RunQueue, type Refusal } from "./queue.ts";
import { countContainers, removeContainers, runInSandbox } from "./sandbox.ts";

const MAX_BODY_BYTES = 256 * 1024;

const limit = (name: string, fallback: number) => {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be a whole number above 0`);
  return value;
};
const queue = new RunQueue({
  concurrent: limit("MAX_CONCURRENT_RUNS", 2),
  waiting: limit("MAX_WAITING_RUNS", 20),
  perLearnerPerMinute: limit("MAX_RUNS_PER_MINUTE", 10),
});
const REFUSAL_STATUS: Record<Refusal["reason"], number> = { already_running: 409, too_many_runs: 429, queue_full: 503 };

class RequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readRunRequest(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new RequestError(413, "Request is too large");
    chunks.push(chunk);
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "Body must be JSON");
  }
  const { challengeId, shaderLanguage = "slang", regions, learner } = (body ?? {}) as Record<string, unknown>;
  if (typeof challengeId !== "string") throw new RequestError(400, "challengeId must be a string");
  if (typeof learner !== "string" || !learner) throw new RequestError(400, "learner must be a string");
  const language = SHADER_LANGUAGES.find((known) => known === shaderLanguage);
  if (!language) throw new RequestError(400, `shaderLanguage must be one of: ${SHADER_LANGUAGES.join(", ")}`);
  const challenge = await loadChallenge(challengeId, language);
  if (!challenge) throw new RequestError(404, "Unknown Challenge");
  return { challenge, learner, regions: checkRegions(challenge, regions) };
}

function checkRegions(challenge: Challenge, regions: unknown): Record<string, string> {
  const expected = Object.keys(regionsOf(challenge.files)).sort();
  const isRecord = typeof regions === "object" && regions !== null && !Array.isArray(regions);
  if (
    !isRecord ||
    Object.keys(regions).sort().join() !== expected.join() ||
    Object.values(regions).some((code) => typeof code !== "string")
  ) {
    throw new RequestError(400, `regions must contain code for exactly: ${expected.join(", ")}`);
  }
  return regions as Record<string, string>;
}

const server = createServer(async (request, response) => {
  const reply = (status: number, body: object) =>
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

  if (request.method === "GET" && request.url === "/health") return reply(200, { ok: true });
  if (request.method === "GET" && request.url === "/runs") {
    return countContainers().then(
      (containers) => reply(200, { containers }),
      (error) => {
        console.error(error);
        reply(500, { error: "Docker is unreachable" });
      },
    );
  }
  if (request.method !== "POST" || request.url !== "/runs") return reply(404, { error: "Not found" });

  const cancelled = new AbortController();
  response.on("close", () => cancelled.abort());
  let accepted: Awaited<ReturnType<typeof readRunRequest>>;
  try {
    accepted = await readRunRequest(request);
  } catch (error) {
    if (error instanceof RequestError) return reply(error.status, { error: error.message });
    console.error(error);
    return reply(500, { error: "The Run could not be read" });
  }
  if (cancelled.signal.aborted) return;
  const { challenge, regions, learner } = accepted;
  const say = (line: object) => {
    if (!response.headersSent) response.writeHead(200, { "content-type": "application/x-ndjson" });
    response.write(`${JSON.stringify(line)}\n`);
  };
  const ticket = queue.enter(learner, (place) => say({ queued: place }));
  if ("reason" in ticket) {
    const { reason: error, ...details } = ticket;
    return reply(REFUSAL_STATUS[error], { error, ...details });
  }
  const gaveUp = new Promise<void>((resolve) => cancelled.signal.addEventListener("abort", () => resolve()));
  cancelled.signal.addEventListener("abort", ticket.cancel);
  try {
    await Promise.race([ticket.turn, gaveUp]);
    if (cancelled.signal.aborted) return;
    say({ started: true });
    const files = [...assemble(challenge.files, regions), ...(await readAssets(challenge))];
    const expected = challenge.image && { ...challenge.image, count: challenge.image.frames };
    const run = await runInSandbox(files, expected, cancelled.signal);
    say({ result: await grade(challenge, run) });
  } catch (error) {
    console.error(error);
    say({ result: withoutGrade("system_error") });
  } finally {
    ticket.finish();
    response.end();
  }
});

// Runs of a service that was stopped have nobody waiting for them, and nothing else would count them.
await removeContainers();
server.listen(Number(process.env.PORT ?? 4000), () => console.log("Run service is ready"));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close();
    removeContainers().finally(() => process.exit(0));
  });
}
