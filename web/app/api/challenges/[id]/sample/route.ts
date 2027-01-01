// The sample image of a Challenge.
import { readFile } from "node:fs/promises";
import { loadChallenge } from "@lgbg/content";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const challenge = await loadChallenge((await params).id);
  if (!challenge?.image) return new Response(null, { status: 404 });
  return new Response(await readFile(challenge.expectedImagePath), { headers: { "content-type": "image/png" } });
}
