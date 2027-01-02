// The website through a real browser, with the whole system behind it.
import { expect, test, type Page } from "@playwright/test";
import { solutionRegions } from "./challenges.ts";
import { logInAsNewLearner } from "./login.ts";

/** Questions have a status of their own. */
const challengeStatus = (page: Page) => page.getByRole("region", { name: "Challenge" }).getByRole("status");

test.beforeEach(async ({ page }) => {
  await logInAsNewLearner(page);
  await page.goto("/lessons/first-run");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pipeline tổng quan và Run đầu tiên");
});

const region = "Vùng được sửa: clear-color";

test("the Learner sees not-yet for the Starter Code, edits the region, and passes", async ({ page }) => {
  await page.getByText("main.cpp", { exact: true }).evaluate((heading) => heading.scrollIntoView());
  await expect(page.getByLabel(region)).toBeInViewport(); // without scrolling inside the code
  await page.getByRole("button", { name: "Run" }).click();
  await expect(challengeStatus(page)).toHaveText("Chưa đạt");
  await expect(page.getByText("Chưa đạt: Ảnh khớp ảnh mẫu", { exact: true })).toBeVisible();
  await expect(page.getByText("Đạt: Không có lỗi validation", { exact: true })).toBeVisible();

  await page.getByLabel(region).fill((await solutionRegions("first-run"))["clear-color"]);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(challengeStatus(page)).toHaveText("Đạt");

  // The picture itself is the color the Challenge asks for.
  const image = page.getByRole("img", { name: "Ảnh kết quả của Run" });
  await expect(image).toBeVisible();
  const pixel = await image.evaluate(async (element: HTMLImageElement) => {
    await element.decode();
    const context = new OffscreenCanvas(element.naturalWidth, element.naturalHeight).getContext("2d")!;
    context.drawImage(element, 0, 0);
    return [element.naturalWidth, element.naturalHeight, ...context.getImageData(256, 256, 1, 1).data];
  });
  expect(pixel).toEqual([512, 512, 51, 102, 204, 255]);
});

test("passing the triangle Challenge says that the Milestone is reached", async ({ page }) => {
  await page.goto("/lessons/graphics-pipeline");
  const note = page.getByText("Đây là thành phẩm của Milestone A.");
  for (const [name, code] of Object.entries(await solutionRegions("graphics-pipeline"))) {
    await page.getByLabel(`Vùng được sửa: ${name}`).fill(code);
  }
  await expect(note).toHaveCount(0);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(challengeStatus(page)).toHaveText("Đạt");
  await expect(note).toBeVisible();
});

test("the right image with a validation error is not-yet, and the error is shown", async ({ page }) => {
  const solution = (await solutionRegions("first-run"))["clear-color"];
  // The render that follows does not wait for this layout transition. The final image is the same.
  const hazard = `
    barrier(cmd, image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_NONE, 0);`;
  await page.getByLabel(region).fill(solution + hazard);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(challengeStatus(page)).toHaveText("Chưa đạt");
  await expect(page.getByText("Đạt: Ảnh khớp ảnh mẫu", { exact: true })).toBeVisible();
  await expect(page.getByText("Chưa đạt: Không có lỗi validation", { exact: true })).toBeVisible();
  await expect(page.getByText("SYNC-HAZARD-WRITE-AFTER-WRITE").first()).toBeVisible();
});

test("a compile error is shown with the compiler's log", async ({ page }) => {
  await page.getByLabel(region).fill("VkClearColorValue clearColor = oops;");
  await page.getByRole("button", { name: "Run" }).click();
  await expect(challengeStatus(page)).toHaveText("Chưa đạt: lỗi biên dịch");
  await expect(page.getByText("'oops' was not declared").first()).toBeVisible();

  // The reported line is the line next to the code in the editor.
  const place = page.getByRole("button", { name: /^main\.cpp, dòng \d+$/ });
  const line = (await place.textContent())!.match(/\d+/)![0];
  const marked = page.locator(".line-number.error");
  await expect(marked).toHaveText(line);
  const [number, editor] = [await marked.boundingBox(), await page.getByLabel(region).boundingBox()];
  expect(Math.abs(number!.y - editor!.y)).toBeLessThan(6);
  await page.getByText("// Learner Renderer, step 1").scrollIntoViewIfNeeded();
  await page.locator(".file-body").evaluate((body) => (body.scrollTop = 0));
  await expect(marked).not.toBeInViewport();
  await place.click();
  await expect(marked).toBeInViewport();

  await page.getByLabel(region).fill("// fixed"); // The mark would now point at other code.
  await expect(marked).toHaveCount(0);
});

test("only the marked region can be edited", async ({ page }) => {
  await expect(page.getByText("int main() {")).toBeVisible();
  await expect(page.getByRole("region", { name: "Challenge" }).locator("textarea, input, [contenteditable]")).toHaveCount(1);
});

test("the sample image is shown before the Run, and next to the result after it", async ({ page }) => {
  const sample = page.getByRole("img", { name: "Ảnh mẫu" });
  await expect(sample).toBeVisible();
  expect(await sample.evaluate((element: HTMLImageElement) => element.decode().then(() => element.naturalWidth))).toBe(512);
  await page.getByRole("button", { name: "Run" }).click();
  const actual = page.getByRole("img", { name: "Ảnh kết quả của Run" });
  await expect(actual).toBeVisible();
  const [left, right] = [(await actual.boundingBox())!, (await sample.boundingBox())!];
  expect(left.y).toBeCloseTo(right.y, 0);
  expect(left.width).toBeCloseTo(right.width, 0);
  expect(left.x + left.width).toBeLessThan(right.x);
});

test("what the program prints is shown", async ({ page }) => {
  await page.getByLabel(region).fill('VkClearColorValue clearColor = {};\nstd::printf("xin chao\\n");');
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByRole("heading", { name: "Log chương trình in ra" })).toBeVisible();
  await expect(page.locator("pre", { hasText: /^xin chao$/m })).toBeVisible();
});

test("each check of the Challenge is shown with its own result", async ({ page }) => {
  await page.goto("/lessons/device");
  await expect(page.getByRole("img")).toHaveCount(0);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(challengeStatus(page)).toHaveText("Chưa đạt");
  await expect(page.getByRole("listitem")).toHaveText([
    "Đạt: Không có lỗi validation",
    "Chưa đạt: Device bật synchronization2 và dynamicRendering",
    "Đạt: Image 64x64 dùng làm color attachment",
  ]);
});

test.describe("a Run that was stopped says why", () => {
  const cases: [string, string, string, RegExp][] = [
    ["too slow", "for (volatile int x = 0;; x = x + 1) {}", "Chưa đạt: chạy quá thời gian", /vòng lặp không kết thúc/],
    ["too much memory", "for (;;) { char* p = new char[16 << 20]; for (int i = 0; i < (16 << 20); i += 4096) p[i] = 1; }", "Chưa đạt: dùng quá bộ nhớ", /1 GB/],
  ];
  for (const [name, code, status, explanation] of cases) {
    test(name, async ({ page }) => {
      await page.getByLabel(region).fill(`VkClearColorValue clearColor = {};\n${code}`);
      await page.getByRole("button", { name: "Run" }).click();
      await expect(challengeStatus(page)).toHaveText(status);
      await expect(page.getByText(explanation)).toBeVisible();
    });
  }

  test("a failure of the system is not the Learner's fault", async ({ page }) => {
    await page.route("**/api/runs", (route) => route.fulfill({ status: 502, json: { error: "Run service is unreachable" } }));
    await page.getByRole("button", { name: "Run" }).click();
    await expect(challengeStatus(page)).toHaveText("Hệ thống gặp lỗi");
    await expect(page.getByText(/không phải do code của bạn/)).toBeVisible();
  });
});

test.describe("several frames", () => {
  const sample = (page: Page) => page.getByAltText("Ảnh mẫu");
  const slider = (page: Page) => page.getByRole("slider", { name: "Frame" });
  const shownPart = (page: Page, alt: string) => page.getByAltText(alt).evaluate((image) => image.style.transform);

  test("play, pause, and show the same one on both sides", async ({ page }) => {
    await logInAsNewLearner(page);
    await page.goto("/lessons/frames");
    await expect(slider(page)).not.toHaveValue("0"); // It plays by itself.
    await page.getByLabel("Vùng được sửa: count").fill("static const uint32_t FRAMES = 11;");
    await page.getByLabel("Vùng được sửa: window").fill("uint32_t at = frame == 4 || frame == 5 ? 0 : frame * 10;");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByText("Chương trình vẽ 11 frame, Challenge cần 12 frame.")).toBeVisible();
    await page.getByRole("button", { name: "Frame 4-5" }).click(); // Goes there and stops.
    await expect(slider(page)).toHaveValue("4");
    await expect(page.getByRole("button", { name: "Phát" })).toBeVisible();
    expect(await shownPart(page, "Ảnh kết quả của Run")).toBe(await shownPart(page, "Ảnh mẫu"));
    await slider(page).press("ArrowRight");
    await expect(slider(page)).toHaveValue("5");
    await page.getByRole("button", { name: "Phát" }).click();
    await expect(slider(page)).not.toHaveValue("5");
  });

  test("wait for the Learner who prefers less motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/lessons/frames");
    await expect(sample(page)).toBeVisible();
    await page.waitForTimeout(500);
    await expect(slider(page)).toHaveValue("0");
    await page.getByRole("button", { name: "Phát" }).click();
    await expect(slider(page)).not.toHaveValue("0");
  });

  test("a single image has no player", async ({ page }) => {
    await page.goto("/lessons/triangle");
    await expect(sample(page)).toBeVisible();
    await expect(slider(page)).toHaveCount(0);
  });
});
