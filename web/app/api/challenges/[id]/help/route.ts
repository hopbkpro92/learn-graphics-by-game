// POST { open: "solution" } or { open: 2 } for the second Hint. Only notes that it is open: the page then shows it.
import { loadChallenge } from "@lgbg/content";
import { isJson } from "../../../../../server/http.ts";
import { openHint, openSolution } from "../../../../../server/progress.ts";
import { currentLearner } from "../../../../../server/session.ts";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isJson(request)) return Response.json({ error: "Content-Type must be application/json" }, { status: 415 });
  const { open } = (await request.json().catch(() => null)) ?? {};
  try {
    const learner = await currentLearner();
    if (!learner) return Response.json({ error: "Log in first" }, { status: 401 });
    const challenge = await loadChallenge((await params).id);
    if (!challenge) return Response.json({ error: "No such Challenge" }, { status: 404 });
    const isHint = Number.isInteger(open) && open >= 1 && open <= challenge.hints.length;
    if (!isHint && open !== "solution") return Response.json({ error: "open must be a Hint's number or \"solution\"" }, { status: 400 });
    const opened = isHint ? await openHint(learner, challenge.id, open) : await openSolution(learner, challenge.id);
    return opened ? Response.json({}) : Response.json({ error: "Not yet" }, { status: 409 });
  } catch (error) {
    console.error("Cannot open the help:", error);
    return Response.json({ error: "The database is unreachable" }, { status: 502 });
  }
}
