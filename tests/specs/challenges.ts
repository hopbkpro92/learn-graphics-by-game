import { readdir, readFile } from "node:fs/promises";
import { parse } from "node:path";
import { loadChallenge, regionsOf } from "../../packages/content/src/index.ts";

export async function starterRegions(challengeId: string) {
  const challenge = await loadChallenge(challengeId);
  if (!challenge) throw new Error(`No Challenge ${challengeId}`);
  return regionsOf(challenge.files);
}

/** A Solution is one file per region, named after the region. */
export async function solutionRegions(challengeId: string): Promise<Record<string, string>> {
  const challenge = await loadChallenge(challengeId);
  if (!challenge) throw new Error(`No Challenge ${challengeId}`);
  const dir = new URL("solution/", `file://${challenge.expectedImagePath}`);
  const files = await readdir(dir);
  return Object.fromEntries(
    await Promise.all(files.map(async (file) => [parse(file).name, await readFile(new URL(file, dir), "utf8")])),
  );
}
