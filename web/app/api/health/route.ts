import { query } from "../../../server/db.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await query("SELECT 1");
    return Response.json({ ok: true });
  } catch (error) {
    console.error("PostgreSQL is unreachable:", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
