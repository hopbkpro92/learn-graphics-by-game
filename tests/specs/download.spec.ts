// A project for the Learner's own computer holds the Solutions of every Lesson before it, so it opens with the last one.
import { expect, test, type Page } from "@playwright/test";
import { solutionRegions, starterRegions } from "./challenges.ts";
import { logInAsNewLearner } from "./login.ts";

const ADDRESS = "/api/downloads/swapchain";
const box = (page: Page) => page.getByRole("region", { name: "Chạy trên máy của bạn" });

async function runByApi(page: Page, challengeId: string, regions: Record<string, string>) {
  const response = await page.request.post("/api/runs", { data: { challengeId, regions } });
  return JSON.parse((await response.text()).trimEnd().split("\n").at(-1)!).progress.status;
}

test("the project can be downloaded after the last Lesson, and not before", async ({ page }) => {
  expect((await page.request.get(ADDRESS)).status()).toBe(401);
  await logInAsNewLearner(page);
  // Passing another Lesson does not open it, and neither does a Run that fails.
  expect(await runByApi(page, "first-run", await solutionRegions("first-run"))).toBe("passed");
  expect(await runByApi(page, "swapchain", await starterRegions("swapchain"))).toBe("started");
  const refused = await page.request.get(ADDRESS);
  expect(refused.status()).toBe(403);
  expect(refused.headers()["content-type"]).toContain("json");
  await page.goto("/lessons/swapchain");
  await expect(box(page)).toContainText("sau khi đạt Challenge này");
  await expect(box(page).getByRole("link")).toHaveCount(0);

  expect(await runByApi(page, "swapchain", await solutionRegions("swapchain"))).toBe("passed");
  await page.reload();
  const started = page.waitForEvent("download");
  await box(page).getByRole("link", { name: "Tải project" }).click();
  expect((await started).suggestedFilename()).toBe("learner-renderer.zip");
  const zip = await (await page.request.get(ADDRESS)).body();
  expect(zip.subarray(0, 2).toString()).toBe("PK");
  for (const file of ["CMakeLists.txt", "README.md", "README.vi.md", "crate.png", "src/main.cpp", "src/renderer.h", "shaders/shader.slang", "shaders/shader.vert", "shaders/shader.frag"]) {
    expect(zip.includes(`learner-renderer/${file}`), file).toBe(true);
  }
});

test("the warehouse opens with its own Lesson", async ({ page }) => {
  const address = "/api/downloads/soft-shadows";
  expect((await page.request.get(address)).status()).toBe(401);
  await logInAsNewLearner(page);
  // The first project does not open the second one
  expect(await runByApi(page, "swapchain", await solutionRegions("swapchain"))).toBe("passed");
  expect((await page.request.get(address)).status()).toBe(403);
  await page.goto("/lessons/soft-shadows");
  await expect(box(page)).toContainText("sau khi đạt Challenge này");

  expect(await runByApi(page, "soft-shadows", await solutionRegions("soft-shadows"))).toBe("passed");
  await page.reload();
  const started = page.waitForEvent("download");
  await box(page).getByRole("link", { name: "Tải project" }).click();
  expect((await started).suggestedFilename()).toBe("warehouse.zip");
  const zip = await (await page.request.get(address)).body();
  for (const file of ["CMakeLists.txt", "README.md", "README.vi.md", "barrel.glb", "barrel.png", "concrete.png", "crate.png", "src/main.cpp", "src/scene.h", "src/renderer.h", "shaders/shader.slang", "shaders/shader.vert", "shaders/shader.frag"]) {
    expect(zip.includes(`warehouse/${file}`), file).toBe(true);
  }
  expect((await page.request.get("/api/downloads/first-run")).status()).toBe(404);
});

test("the warehouse on fire opens with the last Lesson of its Milestone", async ({ page }) => {
  const address = "/api/downloads/smoke";
  await logInAsNewLearner(page);
  // The project of an earlier Milestone does not open this one
  expect(await runByApi(page, "soft-shadows", await solutionRegions("soft-shadows"))).toBe("passed");
  expect((await page.request.get(address)).status()).toBe(403);

  expect(await runByApi(page, "smoke", await solutionRegions("smoke"))).toBe("passed");
  await page.goto("/lessons/smoke");
  const started = page.waitForEvent("download");
  await box(page).getByRole("link", { name: "Tải project" }).click();
  expect((await started).suggestedFilename()).toBe("warehouse-fire.zip");
  const zip = await (await page.request.get(address)).body();
  for (const file of ["CMakeLists.txt", "README.md", "README.vi.md", "open-barrel.glb", "src/main.cpp", "src/renderer.h", "shaders/shader.slang", "shaders/particles.slang", "shaders/particles.comp", "shaders/smoke.slang", "shaders/smoke.frag"]) {
    expect(zip.includes(`warehouse-fire/${file}`), file).toBe(true);
  }
});

test("passing after opening the Solution opens the project too", async ({ page }) => {
  await logInAsNewLearner(page);
  const openSolution = async () => (await page.request.post("/api/challenges/swapchain/help", { data: { open: "solution" } })).status();
  for (let failed = 0; failed < 5 && (await openSolution()) !== 200; failed++) await runByApi(page, "swapchain", { ...(await starterRegions("swapchain")), "to-present": "oops" });
  expect(await openSolution()).toBe(200);
  expect((await page.request.get(ADDRESS)).status()).toBe(403);
  expect(await runByApi(page, "swapchain", await solutionRegions("swapchain"))).toBe("passed_with_solution");
  expect((await page.request.get(ADDRESS)).status()).toBe(200);
});
