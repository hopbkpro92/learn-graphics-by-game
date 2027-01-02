// Hints open one after another and the Solution after 3 Runs that did not pass. Until then the browser gets neither.
import { expect, test, type Page } from "@playwright/test";
import { loadChallenge } from "../../packages/content/src/index.ts";
import { solutionRegions } from "./challenges.ts";
import { logInAsNewLearner } from "./login.ts";

const LESSON = "/lessons/first-run";
const help = (page: Page) => page.getByRole("region", { name: "Khi bạn bị kẹt" });
const button = (page: Page, name: string) => help(page).getByRole("button", { name, exact: true });
const open = async (page: Page, what: unknown) =>
  (await page.request.post("/api/challenges/first-run/help", { data: { open: what } })).status();

async function runByApi(page: Page, regions: Record<string, string>, times = 1) {
  for (let i = 0; i < times; i++) {
    const response = await page.request.post("/api/runs", { data: { challengeId: "first-run", regions } });
    expect(response.status()).toBe(200);
    await response.body();
  }
}
const fail = (page: Page, times: number) => runByApi(page, { "clear-color": "oops" }, times);

/** A piece of each text, short enough to hold no code marks or characters that HTML escapes. */
async function secrets() {
  const { hints, solutionNote } = (await loadChallenge("first-run"))!;
  const piece = (text: string) => text.split("`").map((part) => part.trim()).sort((a, b) => b.length - a.length)[0].slice(0, 30);
  return { hints: hints.map(({ vi }) => piece(vi)), note: piece(solutionNote!.vi), code: (await solutionRegions("first-run"))["clear-color"].trim() };
}

/** Everything the server sends for the page: the HTML and what Next.js fetches to refresh it. */
async function sent(page: Page) {
  const html = await (await page.request.get(LESSON)).text();
  return html + (await (await page.request.get(LESSON, { headers: { RSC: "1" } })).text());
}

test("Hints open one by one, stay open, and are not sent before", async ({ page }) => {
  const { hints, note, code } = await secrets();
  await page.goto(LESSON);
  await button(page, "Mở Hint 1 trên 3").click();
  await expect(page.getByRole("dialog", { name: "Đăng nhập" })).toBeVisible();
  await page.getByRole("button", { name: "Để sau" }).click();
  await expect(help(page).getByRole("listitem")).toHaveCount(0);

  await logInAsNewLearner(page);
  await page.reload();
  for (let opened = 0; opened < hints.length; opened++) {
    const content = await sent(page);
    for (const [index, hint] of hints.entries()) expect(content.includes(hint), `Hint ${index + 1}, ${opened} open`).toBe(index < opened);
    expect(content).not.toContain(note);
    expect(content).not.toContain(code);
    await button(page, `Mở Hint ${opened + 1} trên 3`).click();
    await expect(help(page).getByRole("listitem")).toHaveCount(opened + 1);
    await expect(help(page).getByRole("listitem").nth(opened)).toContainText(hints[opened]);
  }
  await expect(help(page).getByRole("button", { name: /Hint/ })).toHaveCount(0);
  await page.reload();
  await expect(help(page).getByRole("listitem")).toHaveCount(3);
});

test("the server refuses what may not be opened yet", async ({ page }) => {
  expect(await open(page, 1)).toBe(401);
  await logInAsNewLearner(page);
  expect(await open(page, 2)).toBe(409);
  for (const wrong of [0, 4, 1.5, "1", null]) expect(await open(page, wrong), String(wrong)).toBe(400);
  expect(await open(page, 1)).toBe(200);
  expect(await open(page, 3)).toBe(409);
  expect(await open(page, 2)).toBe(200);
  expect(await open(page, 1)).toBe(200); // A second click closes nothing.
  await page.goto(LESSON);
  await expect(help(page).getByRole("listitem")).toHaveCount(2);

  expect(await open(page, "solution")).toBe(409);
  await fail(page, 2);
  expect(await open(page, "solution")).toBe(409);
  await page.reload();
  await expect(help(page)).toContainText("Solution mở được sau 1 lần Run chưa đạt nữa.");
  await expect(button(page, "Mở Solution")).toHaveCount(0);
  expect(await sent(page)).not.toContain((await secrets()).note);
});

test("opening the Solution warns first, and passing after it has its own mark", async ({ page }) => {
  const { note, code } = await secrets();
  await logInAsNewLearner(page);
  await fail(page, 3);
  await page.goto(LESSON);
  const warning = page.getByRole("dialog", { name: "Mở Solution" });

  await button(page, "Mở Solution").click();
  await expect(warning).toContainText("Đạt sau khi xem Solution");
  await warning.getByRole("button", { name: "Tự làm tiếp" }).click();
  await expect(warning).toBeHidden();
  expect(await sent(page)).not.toContain(note);

  await button(page, "Mở Solution").click();
  await warning.getByRole("button", { name: "Mở Solution" }).click();
  await expect(help(page)).toContainText(note);
  await expect(help(page).locator("pre")).toHaveText(code);
  await expect(button(page, "Mở Solution")).toHaveCount(0);

  await runByApi(page, await solutionRegions("first-run"));
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("link", { name: "Pipeline tổng quan" })).toContainText("Đạt sau khi xem Solution");
});

test("a Challenge that was passed first stays passed when the Solution is opened", async ({ page }) => {
  const { note } = await secrets();
  await logInAsNewLearner(page);
  await runByApi(page, await solutionRegions("first-run"));
  await page.goto(LESSON);
  await button(page, "Mở Solution").click(); // No warning: nothing changes.
  await expect(help(page)).toContainText(note);
  await runByApi(page, await solutionRegions("first-run"));
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("link", { name: "Pipeline tổng quan" })).toContainText("Đã đạt");
});

test("a Hint that was just opened is in view, also in a full column", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await logInAsNewLearner(page);
  await page.goto("/lessons/synchronization", { waitUntil: "networkidle" });
  for (const number of [1, 2]) {
    await help(page).getByRole("button", { name: `Mở Hint ${number} trên 3` }).click();
    await expect(help(page).locator(".hints li")).toHaveCount(number);
    await expect(help(page).locator(".hints li").last()).toBeInViewport({ ratio: 0.95 });
  }
});
