// Runs after every other test, so any container that still exists was left behind.
import { expect, test, type APIRequestContext } from "@playwright/test";
import { solutionRegions } from "./challenges.ts";
import { RUNS_URL } from "./runs.ts";

const countContainers = async (request: APIRequestContext) => (await (await request.get(RUNS_URL)).json()).containers;

test("no container is left behind by any Run, or by one that is cancelled", async ({ request }) => {
  await expect.poll(() => countContainers(request)).toBe(0);

  const regions = { ...(await solutionRegions("triangle")), start: "for (volatile int x = 0;; x = x + 1) {}" };
  const cancel = new AbortController();
  const response = fetch(RUNS_URL, {
    method: "POST", body: JSON.stringify({ challengeId: "triangle", regions, learner: "cancels" }), signal: cancel.signal,
  }).then((response) => response.text()).catch((error) => error.name);
  await expect.poll(() => countContainers(request)).toBe(1);
  cancel.abort();
  expect(await response).toBe("AbortError");
  // Well before the program's own time limit of 10 seconds.
  await expect.poll(() => countContainers(request), { timeout: 5000 }).toBe(0);
});
