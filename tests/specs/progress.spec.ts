// What a Learner has done is kept, on every browser, and only they can see it.
import { expect, test, type Page } from "@playwright/test";
import { solutionRegions, starterRegions } from "./challenges.ts";
import { logInAsNewLearner } from "./login.ts";

/** The Lesson's place on the path, with everything that is said about it. */
const lesson = (page: Page, title: string) => page.getByRole("main").getByRole("link", { name: title });
const FIRST = "Pipeline tổng quan và Run đầu tiên";
const DEVICE = "Challenge kiểm thử: chỉ tạo device";

async function runByApi(page: Page, regions: Record<string, string>, { challengeId = "first-run", site = "", ...extra } = {}) {
  const response = await page.request.post(`${site}/api/runs`, { data: { challengeId, regions, ...extra } });
  expect(response.status()).toBe(200);
  return JSON.parse((await response.text()).trimEnd().split("\n").at(-1)!);
}

test("the path shows what is not started, in progress and passed, also in another browser", async ({ page, browser }) => {
  await page.goto("/");
  await expect(lesson(page, FIRST)).toHaveText(`1${FIRST}`); // Nobody is logged in.
  const account = await logInAsNewLearner(page);
  await page.reload();
  await expect(lesson(page, FIRST)).toHaveText(`1${FIRST}Học tiếp ở đây`);

  await page.goto("/lessons/first-run");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator(".verdict")).toHaveText("Chưa đạt");
  await expect(page.locator(".lesson-number")).toHaveText(/Đang làm\.$/);
  await page.getByRole("link", { name: "Con đường học" }).click();
  await expect(lesson(page, FIRST)).toHaveText(`1${FIRST}Đang làm`);

  await runByApi(page, await solutionRegions("first-run"));
  const elsewhere = await (await browser.newContext()).newPage();
  expect((await elsewhere.request.post("http://localhost:3000/api/login", { data: account })).status()).toBe(200);
  await elsewhere.goto("http://localhost:3000/");
  await expect(lesson(elsewhere, FIRST)).toHaveText(`1${FIRST}Đã đạt`);
  await expect(elsewhere.locator(".next")).toHaveCount(1);
  await expect(lesson(elsewhere, DEVICE)).not.toContainText(/Đạt|Đang làm/);
});

test("a Challenge stays passed when a later Run does not pass", async ({ page }) => {
  await logInAsNewLearner(page);
  const solution = await solutionRegions("first-run");
  expect((await runByApi(page, solution)).progress).toMatchObject({ status: "passed", failedRuns: 0 });
  expect((await runByApi(page, await starterRegions("first-run"))).progress).toMatchObject({ status: "passed", failedRuns: 1 });
  await page.goto("/");
  await expect(lesson(page, FIRST)).toContainText("Đã đạt");
});

test("Runs that do not pass are counted, failures of the system are not", async ({ page }) => {
  await logInAsNewLearner(page);
  const broken = await runByApi(page, await starterRegions("first-run"), { site: "http://localhost:3002" });
  expect(broken).toMatchObject({ result: { status: "system_error" }, progress: null });
  await page.goto("/");
  await expect(lesson(page, FIRST)).not.toContainText("Đang làm");
  expect((await runByApi(page, { "clear-color": "oops" })).progress).toMatchObject({ status: "started", failedRuns: 1 });
  expect((await runByApi(page, await starterRegions("first-run"))).progress).toMatchObject({ status: "started", failedRuns: 2 });
});

test("no Learner can see or change the progress of another", async ({ page, browser }) => {
  await logInAsNewLearner(page);
  await runByApi(page, await starterRegions("first-run"));
  const other = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  await logInAsNewLearner(other);
  await other.goto("/");
  await expect(lesson(other, FIRST)).toContainText("Học tiếp ở đây");
  // Naming someone else changes nothing: the server takes the Learner from the session.
  for (const learner of ["1", "2", "3"]) await runByApi(other, { "clear-color": "oops" }, { learner } as object);
  expect((await runByApi(page, { "clear-color": "oops" })).progress.failedRuns).toBe(2);
  expect((await runByApi(other, { "clear-color": "oops" })).progress.failedRuns).toBe(4);
  for (const path of ["/api/progress", "/api/learners", "/api/progress/1"]) {
    expect((await other.request.get(path)).status()).toBe(404);
  }
  await other.request.delete("/api/login");
  await other.goto("/");
  await expect(lesson(other, FIRST)).toHaveText(`1${FIRST}`);
});
