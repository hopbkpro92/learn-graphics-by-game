// The Run service contract. Only web calls it, over Compose's internal network.
//   POST /runs { challengeId, regions: { [regionId]: code } } -> 200 RunResult | 4xx { error }
//   GET  /runs -> { containers }, the number of containers that exist right now
//   GET  /health
import { createServer, type IncomingMessage } from "node:http";
import { assemble, loadChallenge, regionsOf, type Challenge } from "@lgbg/content";
import { grade, type RunResult } from "./grade.ts";
import { countContainers, runInSandbox } from "./sandbox.ts";

const MAX_BODY_BYTES = 256 * 1024;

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
  const { challengeId, regions } = (body ?? {}) as Record<string, unknown>;
  if (typeof challengeId !== "string") throw new RequestError(400, "challengeId must be a string");
  const challenge = await loadChallenge(challengeId);
  if (!challenge) throw new RequestError(404, "Unknown Challenge");
  return { challenge, regions: checkRegions(challenge, regions) };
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
  try {
    const { challenge, regions } = await readRunRequest(request);
    const run = await runInSandbox(assemble(challenge.files, regions), cancelled.signal);
    reply(200, await grade(challenge, run));
  } catch (error) {
    if (error instanceof RequestError) return reply(error.status, { error: error.message });
    console.error(error);
    const result: RunResult = { status: "system_error", image: null, steps: [], validationErrors: [], criteria: [] };
    reply(200, result);
  }
});

server.listen(Number(process.env.PORT ?? 4000), () => console.log("Run service is ready"));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));
