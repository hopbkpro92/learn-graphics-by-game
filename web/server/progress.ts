// How far a Learner is. Every function needs the Learner, and only their own session provides one, so nobody can ask
// about someone else. There is deliberately no function that lists several Learners.
import { query } from "./db.ts";
import type { Learner } from "./session.ts";

export type Progress = {
  status: "started" | "passed" | "passed_with_solution";
  /** Runs that did not pass. Failures of the system are not among them. */
  failedRuns: number;
  /** Hints are opened in order, so this also says which. */
  hintsOpened: number;
  solutionOpened: boolean;
};

const COLUMNS = `
  CASE WHEN passed IS NULL THEN 'started' WHEN passed = 'own' THEN 'passed' ELSE 'passed_with_solution' END AS status,
  failed_runs AS "failedRuns", hints_opened AS "hintsOpened", solution_opened AS "solutionOpened"`;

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

/** Returns whether the Hint is open now. Levels count from 1, and each needs the one before it. */
export async function openHint(learner: Learner, challengeId: string, level: number): Promise<boolean> {
  if (level === 1) {
    await query(
      `INSERT INTO progress (learner_id, challenge_id, hints_opened) VALUES ($1, $2, 1)
       ON CONFLICT (learner_id, challenge_id) DO UPDATE SET hints_opened = greatest(progress.hints_opened, 1)`,
      [learner.id, challengeId],
    );
    return true;
  }
  const rows = await query(
    `UPDATE progress SET hints_opened = greatest(hints_opened, $3)
     WHERE learner_id = $1 AND challenge_id = $2 AND hints_opened >= $3 - 1 RETURNING 1`,
    [learner.id, challengeId, level],
  );
  return rows.length > 0;
}

const SOLUTION_AFTER = Number(process.env.SOLUTION_AFTER_FAILED_RUNS || 3);
if (!Number.isInteger(SOLUTION_AFTER) || SOLUTION_AFTER < 0) {
  throw new Error("SOLUTION_AFTER_FAILED_RUNS must be a whole number, 0 or more");
}

/** How many more Runs must fail before the Solution can be opened. Whoever has passed has nothing left to wait for. */
export const runsUntilSolution = (progress: Progress | undefined) =>
  progress?.status.startsWith("passed") ? 0 : Math.max(0, SOLUTION_AFTER - (progress?.failedRuns ?? 0));

/** Returns whether the Solution is open now. It changes nothing for a Challenge that was already passed. */
export async function openSolution(learner: Learner, challengeId: string): Promise<boolean> {
  if (runsUntilSolution((await progressOf(learner)).get(challengeId)) > 0) return false;
  await query(
    `INSERT INTO progress (learner_id, challenge_id, solution_opened) VALUES ($1, $2, true)
     ON CONFLICT (learner_id, challenge_id) DO UPDATE SET solution_opened = true`,
    [learner.id, challengeId],
  );
  return true;
}
