import { Pool } from "pg";

export const dynamic = "force-dynamic";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
pool.on("error", (error) => console.error("PostgreSQL connection lost:", error.message));

export async function GET() {
  try {
    await pool.query("SELECT 1");
    return Response.json({ ok: true });
  } catch (error) {
    console.error("PostgreSQL is unreachable:", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
