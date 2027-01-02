import { randomUUID } from "node:crypto";
import { expect, type APIRequestContext } from "@playwright/test";
import { solutionRegions } from "./challenges.ts";

export const RUNS_URL = `${process.env.RUN_SERVICE_URL}/runs`;

export async function run(request: APIRequestContext, challengeId: string, regions: Record<string, string>, shaderLanguage?: string) {
  const response = await request.post(RUNS_URL, { data: { challengeId, shaderLanguage, regions, learner: randomUUID() }, timeout: 45_000 });
  expect(response.status()).toBe(200);
  return JSON.parse((await response.text()).trimEnd().split("\n").at(-1)!).result;
}

/** The fixture's Solution with some regions replaced. */
export async function runTriangle(request: APIRequestContext, changes: Record<string, string>) {
  return run(request, "triangle", { ...(await solutionRegions("triangle")), ...changes });
}

export const logOf = (result: { steps: { name: string; log: string }[] }, step: string) =>
  result.steps.find(({ name }) => name === step)?.log ?? "";
