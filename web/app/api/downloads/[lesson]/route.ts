// The downloads. The page shows a link only to those who may have it, but the address is no secret, so this decides.
import { hasDownload, mayDownload, zipProject } from "../../../../server/downloads.ts";
import { progressOf } from "../../../../server/progress.ts";
import { currentLearner } from "../../../../server/session.ts";

export async function GET(_request: Request, { params }: { params: Promise<{ lesson: string }> }) {
  const { lesson } = await params;
  if (!hasDownload(lesson)) return Response.json({ error: "This Lesson has no download" }, { status: 404 });
  try {
    const learner = await currentLearner();
    if (!learner) return Response.json({ error: "Log in first" }, { status: 401 });
    if (!mayDownload(await progressOf(learner), lesson)) return Response.json({ error: "Pass this Lesson first" }, { status: 403 });
  } catch (error) {
    console.error("Cannot check who may download:", error);
    return Response.json({ error: "The database is unreachable" }, { status: 502 });
  }
  const { fileName, zip } = await zipProject(lesson);
  return new Response(zip, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${fileName}"`,
      "cache-control": "private, no-store",
    },
  });
}
