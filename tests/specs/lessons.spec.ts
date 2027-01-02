// Reading Lessons: the list, moving between them, Questions, and the two languages. Nobody is logged in.
import { expect, test, type Page } from "@playwright/test";
import { logInAsNewLearner } from "./login.ts";
import { listLessons } from "../../packages/content/src/index.ts";

const pathLinks = (page: Page) => page.getByRole("main").getByRole("list").getByRole("link");
const english = (page: Page) => page.getByRole("button", { name: "English" }).click();

test("the path shows every Lesson in order, and leads to them", async ({ page }) => {
  const lessons = await listLessons("vi");
  expect(lessons.map(({ number }) => number)).toEqual(lessons.map(({ number }) => number).toSorted((a, b) => a - b));
  await page.goto("/");
  await expect(pathLinks(page)).toHaveText(lessons.map(({ title }, index) => `${index + 1}${title}`));
  await page.getByRole("link", { name: lessons[0].title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(lessons[0].title);
});

test("the Learner moves through all Lessons and back without answering anything", async ({ page }) => {
  const lessons = await listLessons("vi");
  const heading = page.getByRole("heading", { level: 1 });
  await page.goto(`/lessons/${lessons[0].slug}`);
  await expect(page.getByRole("link", { name: /^Lesson trước/ })).toHaveCount(0);
  for (const { title } of lessons.slice(1)) {
    await page.getByRole("link", { name: /^Lesson sau/ }).click();
    await expect(heading).toHaveText(title);
  }
  await expect(page.getByRole("link", { name: /^Lesson sau/ })).toHaveCount(0);
  for (const { title } of lessons.slice(0, -1).reverse()) {
    await page.getByRole("link", { name: /^Lesson trước/ }).click();
    await expect(heading).toHaveText(title);
  }
  await page.getByRole("link", { name: "Con đường học" }).click();
  await expect(pathLinks(page)).toHaveCount(lessons.length);
});

test("an answer is judged and explained at once, and a wrong one blocks nothing", async ({ page }) => {
  await page.goto("/lessons/triangle");
  const question = page.getByRole("group", { name: "Tam giác có mấy đỉnh?" });
  await question.getByRole("button", { name: "Hai", exact: true }).click();
  await expect(question.getByRole("status")).toHaveText("Chưa đúng. Hai đỉnh chỉ tạo thành đoạn thẳng.");
  await expect(page.getByRole("link", { name: /^Lesson sau/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Run" })).toBeEnabled();

  await question.getByRole("button", { name: "Ba" }).press("Enter");
  await expect(question.getByRole("status")).toHaveText("Đúng. Ba đỉnh, ba cạnh.");
  await expect(question.getByRole("button", { name: "Ba" })).toHaveAttribute("aria-pressed", "true");
  await expect(question.getByRole("button", { name: "Hai", exact: true })).toHaveAttribute("aria-pressed", "false");
});

test("changing the language keeps the Lesson, the code and the answer, and is remembered", async ({ page, context }) => {
  await page.goto("/lessons/triangle");
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await page.getByRole("tab", { name: "shader.slang" }).click();
  await page.getByLabel("Vùng được sửa: fragment").fill("return 1; // mine");
  await page.getByRole("button", { name: "Ba", exact: true }).click();

  await english(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Test Challenge: triangle");
  expect(new URL(page.url()).pathname).toBe("/lessons/triangle");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByText("Only used by tests.")).toBeVisible();
  await expect(page.getByLabel("Editable region: fragment")).toHaveValue("return 1; // mine");
  await expect(page.getByRole("status")).toHaveText("Correct. Three vertices, three edges.");
  await expect(page.getByText(/not been translated/)).toHaveCount(0);

  const later = await context.newPage();
  await later.goto("/");
  await expect(later.getByRole("link", { name: "Test Challenge: triangle" })).toBeVisible();
  await later.getByRole("button", { name: "Tiếng Việt" }).click();
  await expect(later.getByRole("link", { name: "Challenge kiểm thử: tam giác" })).toBeVisible();
});

test("a Lesson without a translation shows the Vietnamese one and says so", async ({ page }) => {
  await page.goto("/lessons/device");
  await english(page);
  await expect(page.getByText(/This Lesson has not been translated yet/)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Challenge kiểm thử: chỉ tạo device");
  await expect(page.getByRole("article")).toHaveAttribute("lang", "vi");
  await expect(page.getByRole("button", { name: "Run" })).toBeVisible();
});

test("a Run is graded the same in English, and every part of the result is in English", async ({ page }) => {
  await logInAsNewLearner(page);
  await page.goto("/lessons/triangle");
  await english(page);
  await expect(page.getByRole("img", { name: "Sample image" })).toBeVisible();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.locator(".verdict")).toHaveText("Not passed yet");
  await expect(page.locator(".criteria li")).toHaveText([
    /The image matches the sample image$/,
    /No validation errors$/,
    "Passed: Draws the triangle with exactly one vkCmdDraw",
  ]);
  await expect(page.locator(".output")).not.toContainText(/[ạảấầẩẫậắằẳẵặẹẻẽếềểễệịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđ]/i);
});

test("every Lesson opens in both languages", async ({ page }) => {
  for (const locale of ["vi", "en"] as const) {
    await page.goto("/");
    await page.getByRole("button", { name: locale === "vi" ? "Tiếng Việt" : "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    for (const { slug, title } of await listLessons(locale)) {
      expect((await page.goto(`/lessons/${slug}`))!.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    }
  }
});

test("an unknown Lesson is not found", async ({ page }) => {
  expect((await page.goto("/lessons/no-such-lesson"))!.status()).toBe(404);
});
