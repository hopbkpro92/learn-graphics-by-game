// Reading Lessons: the list, moving between them, Questions, and the two languages. Nobody is logged in.
import { expect, test, type Page } from "@playwright/test";
import { logInAsNewLearner } from "./login.ts";
import { listLessons, listMilestones, loadChallenge } from "../../packages/content/src/index.ts";

const VIETNAMESE = /[ạảấầẩẫậắằẳẵặẹẻẽếềểễệịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđ]/i;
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

test("Milestones follow each other on one path, each with its own goal, and one without Lessons is not shown", async ({ page }) => {
  const milestones = await listMilestones("vi");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(milestones.map(({ name, title }) => `${name}: ${title}`));
  expect(milestones.map(({ id }) => id)).toEqual(["a", "b", "c", "d", "test"]);
  const last = page.getByRole("region", { name: "Milestone T: kiểm thử" });
  await expect(last.getByText("Đích: test đạt")).toBeVisible();

  // Nothing is locked, and the Lesson says where it is.
  const { lessons } = milestones.at(-1)!;
  await last.getByRole("link", { name: lessons[1].title }).click();
  const before = milestones.slice(0, -1).flatMap((milestone) => milestone.lessons).length;
  await expect(page.locator(".lesson-number")).toHaveText(`Lesson ${before + 2}, thứ 2 trên ${lessons.length} trong Milestone T`);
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

test("someone who has not chosen a language reads English", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Learn Vulkan by drawing with it");
  await expect(page.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
});

test("every real Lesson is fully in English", async ({ page, context }) => {
  await context.clearCookies();
  const real = (await listLessons("en")).filter(({ number }) => number < 900);
  for (const { slug, locale, title } of real) {
    expect(locale, slug).toBe("en");
    const challenge = (await loadChallenge(slug))!;
    const texts = [...challenge.hints, challenge.solutionNote!, ...challenge.checks.map((check) => check.title)];
    if (challenge.passedNote) texts.push(challenge.passedNote);
    for (const text of texts) expect(text.en, `${slug}: ${text.vi}`).toBeTruthy();
    await page.goto(`/lessons/${slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByText(/not been translated/)).toHaveCount(0);
    await expect(page.getByRole("main")).not.toContainText(VIETNAMESE);
    const html = await page.content();
    for (const { en } of [...challenge.hints, challenge.solutionNote!]) expect(html, slug).not.toContain(en!.slice(0, 30));
  }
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
  await expect(page.locator(".output")).not.toContainText(VIETNAMESE);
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

test("a table in a Lesson is shown as a table", async ({ page }) => {
  await page.goto("/lessons/image-and-view");
  const table = page.getByRole("article").getByRole("table").first();
  await expect(table.getByRole("columnheader")).toHaveText(["Muốn làm gì", "Usage"]);
  await expect(table.getByRole("row")).toHaveCount(4);
});

test("an unknown Lesson is not found", async ({ page }) => {
  expect((await page.goto("/lessons/no-such-lesson"))!.status()).toBe(404);
});

test("the text is in the middle of a wide screen, and the task is next to the code", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const { slug, number } of await listLessons("vi")) {
    if (number >= 900) continue;
    await page.goto(`/lessons/${slug}`);
    const text = (await page.getByRole("article").boundingBox())!;
    expect(Math.abs(text.x - (await page.evaluate(() => document.documentElement.clientWidth) - text.x - text.width)), slug).toBeLessThan(2);

    // From one place the Learner sees the task, the code, the Run button and the sample image.
    await page.locator("#challenge").evaluate((element) => element.scrollIntoView());
    const task = page.getByRole("heading", { level: 2, name: /^Challenge: / });
    await expect(task, slug).toBeInViewport();
    await expect(page.getByRole("button", { name: "Run", exact: true }), slug).toBeInViewport({ ratio: 1 });
    const [left, code] = [(await task.boundingBox())!, (await page.locator(".file-body:visible").boundingBox())!];
    expect(left.x + left.width, slug).toBeLessThan(code.x);
    // Of several frames in one tall image, only one shows.
    const image = (await loadChallenge(slug))!.image;
    if (image) await expect(page.getByRole("img", { name: "Ảnh mẫu" }), slug).toBeInViewport({ ratio: 0.9 / image.frames });
  }
});

test("on a phone the Hints come after the code", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/lessons/slang-shaders");
  const top = async (name: string) => (await page.getByRole("region", { name, exact: true }).boundingBox())!.y;
  const task = (await page.getByRole("heading", { level: 2, name: /^Challenge: / }).boundingBox())!.y;
  expect(task).toBeLessThan(await top("Challenge"));
  expect(await top("Challenge")).toBeLessThan(await top("Khi bạn bị kẹt"));
});

test("a Lesson that opens with a black image tells the truth", async ({ page }) => {
  await logInAsNewLearner(page);
  await page.goto("/lessons/slang-shaders", { waitUntil: "networkidle" });
  await expect(page.getByRole("img", { name: "Ảnh hiện tại" })).toBeVisible();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  const isBlack = await page.getByRole("img", { name: "Ảnh kết quả của Run" }).evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const context = Object.assign(document.createElement("canvas"), { width: image.naturalWidth, height: image.naturalHeight }).getContext("2d")!;
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.naturalWidth, image.naturalHeight).data.every((value, index) => index % 4 === 3 || value === 0);
  });
  expect(isBlack).toBe(true);
});
