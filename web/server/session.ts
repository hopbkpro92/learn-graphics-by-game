// Who is logged in. The browser holds a random token; the database holds only its hash.
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { query } from "./db.ts";
import { loginMethod, type Identity } from "./login-method.ts";

const COOKIE = "session";
const LIFETIME_MS = Number(process.env.SESSION_HOURS || 12) * 60 * 60 * 1000;

export type Learner = { id: number; name: string };

const hash = (token: string) => createHash("sha256").update(token).digest();

export async function currentLearner(): Promise<Learner | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [learner] = await query<Learner>(
    "SELECT learner_id AS id, name FROM sessions WHERE token_hash = $1 AND expires_at > now()",
    [hash(token)],
  );
  return learner ?? null;
}

export async function startSession({ username, name }: Identity, secure: boolean): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + LIFETIME_MS);
  await query("DELETE FROM sessions WHERE expires_at <= now()");
  await query(
    `WITH learner AS (
       INSERT INTO learners (login_method, username) VALUES ($1, $2)
       ON CONFLICT (login_method, username) DO UPDATE SET username = excluded.username
       RETURNING id
     )
     INSERT INTO sessions (token_hash, learner_id, name, expires_at) SELECT $3, id, $4, $5 FROM learner`,
    [loginMethod.id, username, hash(token), name, expires],
  );
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure, expires, path: "/" });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  jar.delete(COOKIE);
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [hash(token)]);
}
