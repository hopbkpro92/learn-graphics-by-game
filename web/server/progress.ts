// How far a Learner is. Every function needs the Learner, and only their own session provides one, so nobody can ask
// about someone else. There is deliberately no function that lists several Learners.
import { query } from "./db.ts";
import type { Learner } from "./session.ts";

export type Progress = {
  status: "started" | "passed" | "passed_with_solution";
  /** Runs that did not pass. Failures of the system are not among them. */
  failedRuns: number;
};

const COLUMNS = `
  CASE WHEN passed IS NULL THEN 'started' WHEN passed = 'own' THEN 'passed' ELSE 'passed_with_solution' END AS status,
  failed_runs AS "failedRuns"`;

/** By Challenge id. A Challenge that is missing has not been started. */
export async function progressOf(learner: Learner): Promise<Map<string, Progress>> {
  const rows = await query<Progress & { id: string }>(
    `SELECT challenge_id AS id, ${COLUMNS} FROM progress WHERE learner_id = $1`,
    [learner.id],
  );
  return new Map(rows.map(({ id, ...progress }) => [id, progress]));
}

/** A Challenge that was passed stays passed, whatever later Runs do. */
export async function recordRun(learner: Learner, challengeId: string, passed: boolean): Promise<Progress> {
  const [progress] = await query<Progress>(
    `INSERT INTO progress (learner_id, challenge_id, passed, failed_runs)
     VALUES ($1, $2, CASE WHEN $3 THEN 'own' END, CASE WHEN $3 THEN 0 ELSE 1 END)
     ON CONFLICT (learner_id, challenge_id) DO UPDATE SET
       passed = coalesce(progress.passed, CASE WHEN $3 THEN CASE WHEN progress.solution_opened THEN 'with_solution' ELSE 'own' END END),
       failed_runs = progress.failed_runs + excluded.failed_runs
     RETURNING ${COLUMNS}`,
    [learner.id, challengeId, passed],
  );
  return progress;
}
