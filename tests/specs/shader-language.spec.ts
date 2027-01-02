// The Learner writes shaders in Slang or GLSL. Changing between them loses nothing, and either one passes a Challenge.
import { expect, test, type Page } from "@playwright/test";
import { solutionRegions } from "./challenges.ts";
import { logInAsNewLearner } from "./login.ts";

const SHADERS = "/lessons/slang-shaders";
const challenge = (page: Page) => page.getByRole("region", { name: "Challenge", exact: true });
const choose = (page: Page, name: string) => challenge(page).getByRole("group", { name: "Ngôn ngữ shader" }).getByRole("button", { name }).click();
const region = (page: Page, id: string) => page.getByLabel(`Vùng được sửa: ${id}`, { exact: true });

test("changing the shader language changes the text and the files, and is remembered", async ({ page, context }) => {
  await page.goto(SHADERS);
  const article = page.getByRole("article");
  await expect(article).toContainText("SV_VertexID");
  await expect(article).not.toContainText("gl_VertexIndex");
  await expect(page.getByRole("tab")).toHaveText([/^shader\.slang/, /^main\.cpp/]);

  await article.getByRole("button", { name: "GLSL" }).click(); // The one in the text does the same.
  await expect(page.getByRole("tab")).toHaveText([/^shader\.vert/, /^shader\.frag/, /^main\.cpp/]);
  await expect(page.getByRole("tab", { name: "shader.vert" })).toHaveAttribute("aria-selected", "true");
  await expect(region(page, "vertex-glsl")).toBeVisible();
  await expect(article).toContainText("gl_VertexIndex");
  await expect(article).not.toContainText(/SV_|lerp|float4/);

  const later = await context.newPage();
  await later.goto("/lessons/graphics-pipeline");
  await expect(later.getByRole("tab")).toHaveText([/^main\.cpp/, /^shader\.vert/, /^shader\.frag/]);
  await later.goto("/lessons/first-run"); // No shader, so nothing to choose.
  await expect(later.getByRole("group", { name: "Ngôn ngữ shader" })).toHaveCount(0);
});

test("each language keeps its own shader code, and both share the C++ code", async ({ page }) => {
  await page.goto("/lessons/triangle", { waitUntil: "networkidle" });
  await region(page, "first-barrier").fill("// my barrier");
  await page.getByRole("tab", { name: "shader.slang" }).click();
  await region(page, "fragment").fill("// my Slang");
  await choose(page, "GLSL");
  await page.getByRole("tab", { name: "shader.frag" }).click();
  await region(page, "fragment-glsl").fill("// my GLSL");
  await page.reload({ waitUntil: "networkidle" });
  await expect(region(page, "first-barrier")).toHaveValue("// my barrier");
  await page.getByRole("tab", { name: "shader.frag" }).click();
  await expect(region(page, "fragment-glsl")).toHaveValue("// my GLSL");

  // Resetting is about the files on the page.
  await page.getByRole("button", { name: "Đặt lại code" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Xóa code của tôi" }).click();
  await expect(region(page, "fragment-glsl")).toHaveValue(/vec4\(color, 1\)/);
  await choose(page, "Slang");
  await page.getByRole("tab", { name: "shader.slang" }).click();
  await expect(region(page, "fragment")).toHaveValue("// my Slang");
});

test("a Challenge passes with GLSL, and its Hints and Solution are about GLSL", async ({ page }) => {
  await logInAsNewLearner(page);
  await page.goto(SHADERS, { waitUntil: "networkidle" });
  await choose(page, "GLSL");
  await region(page, "vertex-glsl").fill("oops;");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator(".verdict.not-passed")).toBeVisible();
  await expect(page.getByRole("tab", { name: "shader.vert" })).toContainText("lỗi");
  await choose(page, "Slang");
  await expect(page.locator(".verdict")).toHaveCount(0); // That result was about the other code.
  await choose(page, "GLSL");

  for (const [id, code] of Object.entries(await solutionRegions("slang-shaders", "glsl"))) {
    await page.getByRole("tab", { name: id === "vertex-glsl" ? "shader.vert" : "shader.frag" }).click();
    await region(page, id).fill(code);
  }
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator(".verdict.passed")).toBeVisible();
  await expect(page.locator(".lesson-number")).toHaveText(/Đã đạt\.$/);

  for (const number of [1, 2, 3]) await page.getByRole("button", { name: `Mở Hint ${number} trên 3` }).click();
  await page.getByRole("button", { name: "Mở Solution" }).click();
  const help = page.getByRole("region", { name: "Khi bạn bị kẹt" });
  await expect(help.locator("figcaption")).toHaveCount(2);
  await expect(help).toContainText("mix(skyTop, skyBottom, uv.y)");
  await expect(help).not.toContainText(/lerp|float4/);
  await choose(page, "Slang");
  await expect(help).toContainText("lerp(skyTop, skyBottom, input.uv.y)");
  await expect(help).not.toContainText(/mix|vec4/);
});
