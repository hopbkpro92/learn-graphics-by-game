import { loadChallenge, loadSolution, regionsOf, type ShaderLanguage } from "../../packages/content/src/index.ts";

async function load(challengeId: string, language?: ShaderLanguage) {
  const challenge = await loadChallenge(challengeId, language);
  if (!challenge) throw new Error(`No Challenge ${challengeId}`);
  return challenge;
}

export const starterRegions = async (challengeId: string, language?: ShaderLanguage) => regionsOf((await load(challengeId, language)).files);

export async function solutionRegions(challengeId: string, language?: ShaderLanguage): Promise<Record<string, string>> {
  return Object.fromEntries((await loadSolution(await load(challengeId, language))).map(({ region, code }) => [region, code]));
}
