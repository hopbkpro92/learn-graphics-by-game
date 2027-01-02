// Many Runs at once, against a Run service that allows 2 at a time, 2 waiting, and 3 per Learner per minute.
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { solutionRegions } from "./challenges.ts";
import { logInAsNewLearner } from "./login.ts";

const URL = `${process.env.RUN_SERVICE_LIMITS_URL}/runs`;
const ENDLESS = { start: "for (volatile int x = 0;; x = x + 1) {}" }; // Until the limit of 10 seconds.

const containers = async (): Promise<number> => (await (await fetch(URL)).json()).containers;

type Message = { queued?: number; started?: true; result?: { status: string } };
type Open = { status: number; messages: Message[]; error?: unknown; cancel: () => void };
const open: Open[] = [];

/** Starts a Run and returns as soon as the Run service has answered, while messages keep coming in. */
async function start(learner = randomUUID() as string, changes: Record<string, string> = ENDLESS): Promise<Open> {
  const regions = { ...(await solutionRegions("triangle")), ...changes };
  const abort = new AbortController();
  const response = await fetch(URL, {
    method: "POST", signal: abort.signal, body: JSON.stringify({ challengeId: "triangle", regions, learner }),
  });
  const run: Open = { status: response.status, messages: [], cancel: () => abort.abort() };
  open.push(run);
  if (!response.ok) return { ...run, error: await response.json() };
  (async () => {
    let text = "";
    for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
      const lines = (text += chunk).split("\n");
      text = lines.pop()!;
      run.messages.push(...lines.map((line) => JSON.parse(line)));
    }
  })().catch(() => {}); // Cancelled.
  await expect.poll(() => run.messages.length).toBeGreaterThan(0);
  return run;
}

test.describe.configure({ mode: "serial" });
test.afterEach(async () => {
  for (const run of open.splice(0)) run.cancel();
  await expect.poll(containers).toBe(0);
});

test("Runs beyond the limit wait in order, and cancelled ones make room", async () => {
  let most = 0;
  const watch = setInterval(async () => (most = Math.max(most, await containers())), 100);
  const [a, b] = [await start(), await start()];
  expect([a.messages, b.messages]).toEqual([[{ started: true }], [{ started: true }]]);
  const [c, d] = [await start(), await start(undefined, {})];
  expect([c.messages, d.messages]).toEqual([[{ queued: 1 }], [{ queued: 2 }]]);
  const refused = await start();
  expect(refused).toMatchObject({ status: 503, error: { error: "queue_full" } });
  await expect.poll(containers).toBe(2);

  c.cancel(); // While waiting.
  await expect.poll(() => d.messages).toEqual([{ queued: 2 }, { queued: 1 }]);
  a.cancel(); // While running.
  await expect.poll(() => d.messages.at(-1)?.result?.status, { timeout: 9000 }).toBe("passed");
  expect(d.messages.slice(0, 3)).toEqual([{ queued: 2 }, { queued: 1 }, { started: true }]);
  clearInterval(watch);
  expect(most).toBe(2);
});

test("a Learner has one Run at a time, and a few per minute", async () => {
  const learner = randomUUID();
  const first = await start(learner);
  expect(await start(learner)).toMatchObject({ status: 409, error: { error: "already_running" } });
  for (let i = 0; i < 2; i++) {
    open.at(i === 0 ? 0 : -1)!.cancel();
    await expect.poll(async () => (await start(learner)).status).toBe(200);
  }
  open.at(-1)!.cancel();
  await expect.poll(async () => (await start(learner)).status).toBe(429);
  const { error } = await start(learner) as { error: { retryAfterSeconds: number } };
  expect(error.retryAfterSeconds).toBeGreaterThan(0);
  expect(error.retryAfterSeconds).toBeLessThanOrEqual(60);
  expect((await start()).status).toBe(200); // Others are not affected.
  expect(first.status).toBe(200);
});

test("the Learner sees their place, can cancel, and closing the page leaves the queue", async ({ page, context }) => {
  await logInAsNewLearner(page);
  const [a] = [await start(), await start()];
  await page.goto("/lessons/first-run");
  const run = page.getByRole("button", { name: "Run", exact: true });
  const cancel = page.getByRole("button", { name: "Hủy Run" });

  await run.click();
  await expect(page.getByText("Vị trí của bạn trong hàng đợi: 1.")).toBeVisible();
  await cancel.click();
  await expect(page.getByText(/trong hàng đợi/)).toHaveCount(0);
  await expect(page.locator(".verdict")).toHaveCount(0);

  await run.click();
  await expect(page.getByText("Vị trí của bạn trong hàng đợi: 1.")).toBeVisible();
  a.cancel();
  await expect(page.locator(".verdict")).toHaveText("Chưa đạt");

  await start(); // Full again.
  await run.click();
  await expect(page.getByText("Vị trí của bạn trong hàng đợi: 1.")).toBeVisible();
  const other = await start();
  expect(other.messages).toEqual([{ queued: 2 }]);
  await page.close();
  await expect.poll(() => other.messages).toEqual([{ queued: 2 }, { queued: 1 }]);

  const later = await context.newPage();
  await later.goto("/lessons/first-run");
  await later.getByRole("button", { name: "Run", exact: true }).click();
  await expect(later.getByText(/^Bạn đã Run nhiều lần trong một phút\. Hãy thử lại sau \d+ giây\.$/)).toBeVisible();
});
