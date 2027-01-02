// Passes a Run to the Run service and its messages back, and notes the result in the Learner's progress. The Run
// service checks the input and owns the Starter Code.
import { isJson } from "../../../server/http.ts";
import { recordRun, type Progress } from "../../../server/progress.ts";
import { currentLearner, type Learner } from "../../../server/session.ts";

const RUN_SERVICE_URL = process.env.RUN_SERVICE_URL ?? "http://run-service:4000";

export async function POST(request: Request) {
  if (!isJson(request)) return Response.json({ error: "Content-Type must be application/json" }, { status: 415 });
  let learner: Learner | null;
  try {
    learner = await currentLearner();
  } catch (error) {
    console.error("Cannot read the session:", error);
    return Response.json({ error: "The database is unreachable" }, { status: 502 });
  }
  if (!learner) return Response.json({ error: "Log in first" }, { status: 401 });
  const { challengeId, shaderLanguage, regions } = (await request.json().catch(() => null)) ?? {};
  try {
    const response = await fetch(`${RUN_SERVICE_URL}/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ challengeId, shaderLanguage, regions, learner: String(learner.id) }),
      signal: request.signal,
    });
    if (!response.ok) return Response.json(await response.json(), { status: response.status });
    return new Response(response.body!.pipeThrough(addProgress(learner, challengeId)), {
      // "no-transform" keeps Next.js from holding lines back to compress them.
      headers: { "content-type": response.headers.get("content-type")!, "cache-control": "no-store, no-transform" },
    });
  } catch (error) {
    if (!request.signal.aborted) console.error("Run service is unreachable:", error);
    return Response.json({ error: "Run service is unreachable" }, { status: 502 });
  }
}

/** Turns the line { result } into { result, progress }, where null means that the progress could not be saved. */
function addProgress(learner: Learner, challengeId: string): ReadableWritablePair<Uint8Array, Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let rest = "";
  return new TransformStream<Uint8Array, Uint8Array>({
    async transform(chunk, controller) {
      const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const message = JSON.parse(line);
        if (message.result) message.progress = await save(message.result.status);
        controller.enqueue(encoder.encode(`${JSON.stringify(message)}\n`));
      }
    },
  });

  async function save(status: string): Promise<Progress | null> {
    if (status === "system_error") return null;
    try {
      return await recordRun(learner, challengeId, status === "passed");
    } catch (error) {
      console.error("Cannot save the progress:", error);
      return null;
    }
  }
}
