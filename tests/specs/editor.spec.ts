// Writing code for a Challenge: colors, files, saving, reset and the keyboard.
import { expect, test, type Page } from "@playwright/test";
import { logInAsNewLearner } from "./login.ts";
import { loadChallenge } from "../../packages/content/src/index.ts";

const fragment = (page: Page) => page.getByLabel("Vùng được sửa: fragment");
const tab = (page: Page, name: string) => page.getByRole("tab", { name });

test.beforeEach(({ page }) => page.goto("/lessons/triangle"));

test("the Learner reads the whole Starter Code, in color, and edits several regions in both files", async ({ page }) => {
  for (const { name, segments } of (await loadChallenge("triangle"))!.files) {
    await tab(page, name).click();
    const shown = page.getByRole("group", { name });
    await expect(shown).toBeVisible();
    const lines = await shown.locator(".code-line").evaluateAll((all) => all.map((line) => line.textContent!.replace(/\n$/, "")));
    expect(lines.join("\n")).toBe(segments.map(({ text }) => text).join("\n"));
  }
  await expect(page.locator(".tok-type", { hasText: /^float4$/ }).first()).toBeVisible();
  await page.getByRole("tablist").evaluate((tabs) => tabs.scrollIntoView());
  await expect(fragment(page)).toBeInViewport(); // without scrolling inside the code
  await expect(page.getByLabel("Vùng được sửa: prelude")).toBeHidden();
  await tab(page, "main.cpp").click();
  for (const region of ["prelude", "start", "first-barrier", "second-barrier"]) {
    await expect(page.getByLabel(`Vùng được sửa: ${region}`)).toBeEditable();
  }
});

test("the colored copy lies exactly under the text being edited", async ({ page }) => {
  await tab(page, "shader.slang").click();
  const lineHeight = (await page.locator(".code-line:visible").first().boundingBox())!.height;
  expect((await fragment(page).boundingBox())!.height).toBeCloseTo(lineHeight, 0); // one line of code, no empty one after it
  await fragment(page).fill(`return 1;\n${"x".repeat(200)}\n\n/* open\nstill a comment`);
  const [text, copy] = [(await fragment(page).boundingBox())!, (await page.locator(".editable:visible pre").boundingBox())!];
  expect(copy).toEqual(text);
  expect(await fragment(page).evaluate((area) => [area.scrollWidth <= area.clientWidth, area.scrollHeight <= area.clientHeight])).toEqual([true, true]);
  await expect(page.locator(".editable:visible .tok-comment")).toHaveText(["/* open", "still a comment"]);
});

test("a file can be open as a whole", async ({ page }) => {
  await page.goto("/lessons/device");
  await tab(page, "whole.slang").click();
  await expect(page.getByLabel("Vùng được sửa: whole")).toHaveValue(/^\[shader[\s\S]*computeMain\(\) \{\}$/);
});

test("code survives a reload, separately for each Challenge", async ({ page }) => {
  await tab(page, "shader.slang").click();
  await fragment(page).fill("return 1; // mine");
  await page.goto("/lessons/first-run");
  const color = page.getByLabel("Vùng được sửa: clear-color");
  await expect(color).toHaveValue(/0\.0f, 0\.0f, 0\.0f/);
  await color.fill("// also mine");
  await page.goto("/lessons/triangle");
  await tab(page, "shader.slang").click();
  await expect(fragment(page)).toHaveValue("return 1; // mine");
  await page.goto("/lessons/first-run");
  await expect(color).toHaveValue("// also mine");
});

test("damaged saved code does not break the page", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("code:triangle", '{"gone":"x","fragment":5'));
  await page.reload();
  await expect(page.getByRole("button", { name: "Run" })).toBeEnabled();
  await tab(page, "shader.slang").click();
  await expect(fragment(page)).toHaveValue("    return float4(v.color, 1.0);");
});

test("going back to the Starter Code asks first", async ({ page }) => {
  const reset = page.getByRole("button", { name: "Đặt lại code" });
  await expect(reset).toHaveAttribute("aria-disabled", "true");
  await tab(page, "shader.slang").click();
  await fragment(page).fill("// mine");
  await reset.click();
  await page.keyboard.press("Escape");
  await expect(fragment(page)).toHaveValue("// mine");
  await reset.click();
  await page.getByRole("button", { name: "Giữ lại" }).click();
  await expect(fragment(page)).toHaveValue("// mine");
  await reset.click();
  await page.getByRole("button", { name: "Xóa code của tôi" }).click();
  await expect(fragment(page)).toHaveValue("    return float4(v.color, 1.0);");
  await page.reload();
  await tab(page, "shader.slang").click();
  await expect(fragment(page)).toHaveValue("    return float4(v.color, 1.0);");
});

test("everything works from the keyboard, and Tab leaves the editor", async ({ page }) => {
  await tab(page, "main.cpp").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "shader.slang")).toBeFocused();
  await expect(tab(page, "shader.slang")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("group", { name: "shader.slang" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(fragment(page)).toBeFocused();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("x");
  await expect(fragment(page)).toHaveValue("    return float4(v.color, 1.0);\n    x");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Control+z");
  await expect(fragment(page)).toHaveValue("    return float4(v.color, 1.0);");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Run" })).toBeFocused();
});

test("an error in the other file is counted on its tab, and leads there", async ({ page }) => {
  await logInAsNewLearner(page);
  await page.reload();
  await tab(page, "shader.slang").click();
  await fragment(page).fill("return oops;");
  await tab(page, "main.cpp").click();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(tab(page, "shader.slang")).toContainText(/\d lỗi/);
  await page.getByRole("button", { name: /^shader\.slang, dòng \d+$/ }).first().click();
  await expect(page.locator(".line-number.error").first()).toBeInViewport();
});

test("a file without a region can only be read, and an error in it leads there", async ({ page }) => {
  await logInAsNewLearner(page);
  await page.goto("/lessons/upload");
  await expect(tab(page, "main.cpp")).toHaveAttribute("aria-selected", "true"); // where there is something to do
  await expect(tab(page, "main.cpp")).not.toContainText("chỉ đọc");
  await expect(tab(page, "helpers.h")).toContainText("chỉ đọc");
  await page.getByLabel("Vùng được sửa: second-write").fill("expectSuccess(std::vector<int>());");
  await page.getByRole("button", { name: "Run" }).click();
  await page.getByRole("button", { name: /^helpers\.h, dòng \d+$/ }).first().click();
  const helpers = page.getByRole("group", { name: "helpers.h" });
  await expect(helpers.locator(".line-number.error").first()).toBeInViewport();
  await expect(helpers).toContainText("template <class Result> void expectSuccess(Result result)");
  await expect(helpers.getByRole("textbox")).toHaveCount(0);
});

test("code can be written only once the page would keep it", async ({ page }) => {
  let start = () => {};
  const started = new Promise<void>((resolve) => (start = resolve));
  await page.route(/\.js(\?|$)/, async (route) => {
    await started;
    await route.continue();
  });
  await page.goto("/lessons/first-run", { waitUntil: "commit" });
  const code = page.getByLabel("Vùng được sửa: clear-color");
  await expect(code).toBeVisible();
  await expect(code).not.toBeEditable();
  start();
  await code.fill("// mine"); // Waits until it can.
  await expect(code).toHaveValue("// mine");
});
