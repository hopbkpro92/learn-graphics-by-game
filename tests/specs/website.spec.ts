// The website through a real browser, with the whole system behind it.
import { expect, test } from "@playwright/test";
import { solutionRegions } from "./challenges.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pipeline tổng quan và Run đầu tiên");
});

const region = "Vùng được sửa: clear-color";

test("the Learner sees not-yet for the Starter Code, edits the region, and passes", async ({ page }) => {
  await page.getByText("main.cpp", { exact: true }).evaluate((heading) => heading.scrollIntoView());
  await expect(page.getByLabel(region)).toBeInViewport(); // without scrolling inside the code
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByRole("status")).toHaveText("Chưa đạt");
  await expect(page.getByText("Ảnh chưa khớp ảnh mẫu", { exact: true })).toBeVisible();
  await expect(page.getByText("Không có lỗi validation", { exact: true })).toBeVisible();

  await page.getByLabel(region).fill((await solutionRegions("first-run"))["clear-color"]);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByRole("status")).toHaveText("Đạt");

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

test("the right image with a validation error is not-yet, and the error is shown", async ({ page }) => {
  const solution = (await solutionRegions("first-run"))["clear-color"];
  // The render that follows does not wait for this layout transition. The final image is the same.
  const hazard = `
    barrier(cmd, image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_NONE, 0);`;
  await page.getByLabel(region).fill(solution + hazard);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByRole("status")).toHaveText("Chưa đạt");
  await expect(page.getByText("Ảnh khớp ảnh mẫu", { exact: true })).toBeVisible();
  await expect(page.getByText("Có lỗi validation", { exact: true })).toBeVisible();
  await expect(page.getByText("SYNC-HAZARD-WRITE-AFTER-WRITE").first()).toBeVisible();
});

test("a compile error is shown with the compiler's log", async ({ page }) => {
  await page.getByLabel(region).fill("VkClearColorValue clearColor = oops;");
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByRole("status")).toHaveText("Chưa đạt: lỗi biên dịch");
  await expect(page.getByText("'oops' was not declared")).toBeVisible();
});

test("only the marked region can be edited", async ({ page }) => {
  await expect(page.getByText("int main() {")).toBeVisible();
  await expect(page.locator("textarea, input, [contenteditable]")).toHaveCount(1);
});
