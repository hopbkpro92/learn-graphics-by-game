import { isJson } from "../../../server/http.ts";
import { currentLearner } from "../../../server/session.ts";

// Passes a Run to the Run service. Web adds nothing: the Run service checks the input and owns the Starter Code.
const RUN_SERVICE_URL = process.env.RUN_SERVICE_URL ?? "http://run-service:4000";

export async function POST(request: Request) {
  if (!isJson(request)) return Response.json({ error: "Content-Type must be application/json" }, { status: 415 });
  const learner = await currentLearner();
  if (!learner) return Response.json({ error: "Log in first" }, { status: 401 });
  const { challengeId, regions } = (await request.json().catch(() => null)) ?? {};
  try {
    const response = await fetch(`${RUN_SERVICE_URL}/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ challengeId, regions, learner: String(learner.id) }),
      signal: request.signal,
    });
    // Passed on line by line. "no-transform" keeps Next.js from holding lines back to compress them.
    return new Response(response.body, {
      status: response.status,
      headers: { "content-type": response.headers.get("content-type")!, "cache-control": "no-store, no-transform" },
    });
  } catch (error) {
    if (!request.signal.aborted) console.error("Run service is unreachable:", error);
    return Response.json({ error: "Run service is unreachable" }, { status: 502 });
  }
}
