// PostgreSQL, with its tables brought up to date before the first query.
import { Pool, type QueryResultRow } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
pool.on("error", (error) => console.error("PostgreSQL connection lost:", error.message));

/** Each runs once, in order. Add to the end; never change one that has been released. */
const MIGRATIONS = [
  `CREATE TABLE learners (
     id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     login_method text NOT NULL,
     username text NOT NULL,
     UNIQUE (login_method, username)
   );
   CREATE TABLE sessions (
     token_hash bytea PRIMARY KEY,
     learner_id integer NOT NULL REFERENCES learners ON DELETE CASCADE,
     name text NOT NULL,
     expires_at timestamptz NOT NULL
   );`,
  // A row exists from the first Run or Hint on. "passed" says how: on the Learner's own, or after opening the Solution.
  `CREATE TABLE progress (
     learner_id integer NOT NULL REFERENCES learners ON DELETE CASCADE,
     challenge_id text NOT NULL,
     passed text CHECK (passed IN ('own', 'with_solution')),
     failed_runs integer NOT NULL DEFAULT 0,
     solution_opened boolean NOT NULL DEFAULT false,
     PRIMARY KEY (learner_id, challenge_id)
   );`,
  `ALTER TABLE progress ADD COLUMN hints_opened integer NOT NULL DEFAULT 0;`,
];

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(1)"); // Several web servers may start at once.
    await client.query("CREATE TABLE IF NOT EXISTS migrations (id integer PRIMARY KEY)");
    const { rows } = await client.query("SELECT count(*)::int AS done FROM migrations");
    for (let id = rows[0].done; id < MIGRATIONS.length; id++) {
      await client.query(MIGRATIONS[id]);
      await client.query("INSERT INTO migrations VALUES ($1)", [id]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

let migrated: Promise<void> | undefined;

export async function query<Row extends QueryResultRow>(sql: string, values: unknown[] = []): Promise<Row[]> {
  migrated ??= migrate().catch((error) => {
    migrated = undefined; // The next query tries again.
    throw error;
  });
  await migrated;
  return (await pool.query<Row>(sql, values)).rows;
}
