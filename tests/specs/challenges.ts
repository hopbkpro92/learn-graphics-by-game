import { loadChallenge, loadSolution, regionsOf } from "../../packages/content/src/index.ts";

async function load(challengeId: string) {
  const challenge = await loadChallenge(challengeId);
  if (!challenge) throw new Error(`No Challenge ${challengeId}`);
  return challenge;
}

export const starterRegions = async (challengeId: string) => regionsOf((await load(challengeId)).files);

export async function solutionRegions(challengeId: string): Promise<Record<string, string>> {
  return Object.fromEntries((await loadSolution(await load(challengeId))).map(({ region, code }) => [region, code]));
}
