// The download. The page shows its link only to those who may have it, but the address is no secret, so this decides.
import { mayDownload, zipLearnerRenderer } from "../../../server/learner-renderer.ts";
import { progressOf } from "../../../server/progress.ts";
import { currentLearner } from "../../../server/session.ts";

export async function GET() {
  try {
    const learner = await currentLearner();
    if (!learner) return Response.json({ error: "Log in first" }, { status: 401 });
    if (!mayDownload(await progressOf(learner))) return Response.json({ error: "Pass the last Lesson first" }, { status: 403 });
  } catch (error) {
    console.error("Cannot check who may download:", error);
    return Response.json({ error: "The database is unreachable" }, { status: 502 });
  }
  return new Response(await zipLearnerRenderer(), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="learner-renderer.zip"',
      "cache-control": "private, no-store",
    },
  });
}
