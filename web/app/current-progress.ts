import { progressOf, type Progress } from "../server/progress.ts";
import { currentLearner } from "../server/session.ts";

/** null when nobody is logged in. Also when the database is down, because reading must go on without it. */
export async function currentProgress(): Promise<Map<string, Progress> | null> {
  try {
    const learner = await currentLearner();
    return learner && (await progressOf(learner));
  } catch (error) {
    console.error("Cannot read the progress:", error);
    return null;
  }
}
