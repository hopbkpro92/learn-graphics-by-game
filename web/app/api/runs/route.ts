// Passes a Run to the Run service. Web adds nothing: the Run service checks the input and owns the Starter Code.
const RUN_SERVICE_URL = process.env.RUN_SERVICE_URL ?? "http://run-service:4000";

export async function POST(request: Request) {
  // Anything else could be sent here by another website without the browser asking first (CORS).
  if (request.headers.get("content-type") !== "application/json") {
    return Response.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }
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
