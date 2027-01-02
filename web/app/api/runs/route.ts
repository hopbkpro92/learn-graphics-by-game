import { isJson } from "../../../server/http.ts";
import { currentLearner } from "../../../server/session.ts";

// Passes a Run to the Run service. Web adds nothing: the Run service checks the input and owns the Starter Code.
const RUN_SERVICE_URL = process.env.RUN_SERVICE_URL ?? "http://run-service:4000";

export async function POST(request: Request) {
  if (!isJson(request)) return Response.json({ error: "Content-Type must be application/json" }, { status: 415 });
  if (!(await currentLearner())) return Response.json({ error: "Log in first" }, { status: 401 });
  const { challengeId, regions } = (await request.json().catch(() => null)) ?? {};
  try {
    const response = await fetch(`${RUN_SERVICE_URL}/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ challengeId, regions }),
      signal: request.signal,
    });
    return Response.json(await response.json(), { status: response.status });
  } catch (error) {
    if (!request.signal.aborted) console.error("Run service is unreachable:", error);
    return Response.json({ error: "Run service is unreachable" }, { status: 502 });
  }
}
