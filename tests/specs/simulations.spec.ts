// Simulations run in the browser alone. The pipeline one stands for all: they share the same frame.
import { expect, test, type Page } from "@playwright/test";
import { listLessons, loadChallenge } from "../../packages/content/src/index.ts";

const simulation = (page: Page) => page.getByRole("region", { name: "Một tam giác đi qua graphics pipeline" });

test("the Learner steps through the pipeline with the keyboard and sees the data change, without the server", async ({ page }) => {
  await page.goto("/lessons/first-run", { waitUntil: "networkidle" });
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  const stage = simulation(page);
  await expect(stage).toContainText("không chạy code Vulkan");
  const data = stage.locator(".data strong");
  const forward = stage.getByRole("button", { name: "Bước sau" });
  await forward.focus();
  const seen = [await data.textContent()];
  for (let step = 1; step < 6; step++) {
    await page.keyboard.press("Enter");
    await expect(data).not.toHaveText(seen.at(-1)!);
    seen.push(await data.textContent());
  }
  expect(seen[0]).toBe("3 đỉnh: vị trí và màu");
  expect(seen[5]).toMatch(/^256 pixel/);
  await page.keyboard.press("Enter"); // Nothing after the last step, and the focus stays.
  await expect(data).toHaveText(seen[5]!);
  await expect(forward).toBeFocused();

  await stage.getByRole("button", { name: "Bước trước" }).press("Enter");
  await expect(data).toHaveText(seen[4]!);
  await stage.getByRole("button", { name: "Rasterizer" }).press("Enter");
  await expect(data).toHaveText(seen[3]!);
  const count = Number.parseInt(seen[3]!);
  await expect(stage.locator('.fragment[opacity="1"]')).toHaveCount(count);

  const before = await stage.locator(".fragment").evaluateAll((all) => all.map((f) => `${f.getAttribute("x")},${f.getAttribute("y")}`));
  await stage.getByRole("slider").press("End");
  await expect(stage.getByRole("row", { name: /^A/ })).toContainText("14.4, 1.6");
  const after = await stage.locator(".fragment").evaluateAll((all) => all.map((f) => `${f.getAttribute("x")},${f.getAttribute("y")}`));
  expect(after).not.toEqual(before);
  expect(requests).toEqual([]);
});

test("a Simulation follows the chosen language and keeps its step", async ({ page }) => {
  await page.goto("/lessons/triangle");
  await simulation(page).getByRole("button", { name: "Rasterizer" }).click();
  await page.getByRole("button", { name: "English" }).click();
  const stage = page.getByRole("region", { name: "One triangle going through the graphics pipeline" });
  await expect(stage).toContainText("does not run any Vulkan code");
  await expect(stage.locator(".data strong")).toHaveText(/^\d+ fragments$/);
});

test("a Simulation fits a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/lessons/first-run");
  expect(await simulation(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

for (const { locale, note, next } of [
  { locale: "vi", note: "không chạy code Vulkan", next: "Bước sau" },
  { locale: "en", note: "does not run any Vulkan code", next: "Next step" },
] as const) {
  test(`every Simulation says it runs no Vulkan code, and fits a narrow screen at every step (${locale})`, async ({ page, context }) => {
    await context.addCookies([{ name: "locale", value: locale, domain: "localhost", path: "/" }]);
    await page.setViewportSize({ width: 320, height: 640 });
    for (const { slug } of (await listLessons(locale)).filter(({ number }) => number < 900)) {
      await page.goto(`/lessons/${slug}`, { waitUntil: "networkidle" });
      const stage = page.locator(".simulation");
      await expect(stage, slug).toContainText(note);
      const forward = stage.getByRole("button", { name: next });
      for (let step = 0; step < 6; step++) {
        expect(await stage.evaluate((element) => element.scrollWidth <= element.clientWidth), `${slug}, step ${step}`).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth), slug).toBe(320);
        await forward.press("Enter");
      }
    }
  });
}

test("leaving out the barrier shows what goes wrong", async ({ page }) => {
  await page.goto("/lessons/barrier-and-layout", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  await stage.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(stage.locator(".data")).toContainText("Lỗi: không có");
  await stage.getByRole("checkbox").uncheck();
  await expect(stage.locator(".data")).toContainText("COLOR_ATTACHMENT_OPTIMAL");
  await expect(stage.locator(".data")).toContainText("copy đọc khi render chưa chắc ghi xong");
});

test("pipeline state changes what is drawn", async ({ page }) => {
  await page.goto("/lessons/graphics-pipeline", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const pixels = stage.locator(".fragment");
  const whole = await pixels.count();
  await stage.getByLabel("Viewport").selectOption({ index: 2 });
  expect(await pixels.count()).toBeLessThan(whole / 2);
  await stage.getByLabel("Topology").selectOption("POINT_LIST");
  await expect(pixels).toHaveCount(3);
  await stage.getByLabel("Color write mask").selectOption({ index: 2 });
  await expect(pixels).toHaveCount(0);
});

test("a wrong stride or offset changes what is read from the vertex buffer", async ({ page }) => {
  await page.goto("/lessons/vertex-buffer", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const color = stage.getByRole("row", { name: /^Màu/ });
  await expect(color).toContainText("1.0, 0.8, 0.2");
  await stage.getByLabel("Offset").selectOption({ label: "0" });
  await expect(color).toContainText("0.7, -0.7, 1.0");
  const whole = await stage.locator(".fragment").count();
  await stage.getByLabel("Chỉ số").selectOption({ label: "0, 1, 2" });
  expect(await stage.locator(".fragment").count()).toBeLessThan(whole);
  await stage.getByRole("combobox", { name: "Đỉnh" }).selectOption({ label: "3" });
  await stage.getByLabel("Stride").selectOption("24");
  await expect(stage).toContainText("ngoài buffer");
});

test("vertices that stay in CPU memory cost the GPU more in every frame", async ({ page }) => {
  await page.goto("/lessons/staging-buffer", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  await stage.getByLabel("Dung lượng các đỉnh").selectOption("100 MB");
  const time = stage.getByRole("row", { name: /^GPU đọc mỗi frame/ });
  await expect(time).toContainText("0.37 ms");
  await stage.getByLabel("Có barrier").uncheck();
  await expect(stage.locator(".box.failed, .box.later").last()).toContainText("chưa copy xong");
  await stage.getByLabel("Cách làm").selectOption({ index: 1 });
  await expect(time).toContainText("6.25 ms");
});

test("a camera farther away gives a larger w and a smaller house", async ({ page }) => {
  await page.goto("/lessons/matrices", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  await stage.getByRole("button", { name: "Trên ảnh" }).click();
  const w = async () => Number((await stage.getByRole("row", { name: /^Sau projection/ }).textContent())!.split("w = ")[1]);
  const pixel = async () => (await stage.getByRole("row", { name: /^Pixel/ }).textContent())!.replace("Pixel", "").split(", ").map(Number);
  const near = { w: await w(), pixel: await pixel() };
  await stage.getByLabel("Khoảng cách camera").press("End");
  const far = { w: await w(), pixel: await pixel() };
  expect(far.w).toBeGreaterThan(near.w);
  expect(Math.abs(far.pixel[0] - 8)).toBeLessThan(Math.abs(near.pixel[0] - 8));
  await stage.getByLabel("Đảo trục y").uncheck();
  const [, upsideDown] = await pixel();
  expect(upsideDown).toBeCloseTo(16 - far.pixel[1], 1);
});

test("with a depth buffer, the order of drawing does not matter", async ({ page }) => {
  await page.goto("/lessons/depth-buffer", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  await stage.getByRole("button", { name: "Tam giác thứ hai" }).click();
  const seen = () => stage.getByRole("row", { name: /^Pixel thấy được/ }).textContent();
  const turnOrder = (label: string) => stage.getByLabel("Thứ tự vẽ").selectOption({ label });
  const before = await seen();
  await turnOrder("Xanh rồi cam");
  expect(await seen()).toBe(before);
  await stage.getByLabel("Ghi depth").uncheck();
  const blueFirst = await seen();
  await turnOrder("Cam rồi xanh");
  expect(await seen()).not.toBe(blueFirst);
  await stage.getByLabel("Giá trị xóa depth").selectOption({ label: "0" });
  expect(await seen()).toContain("0 / 0");
});

test("the shader reads whatever buffer the bound descriptor set points to", async ({ page }) => {
  await page.goto("/lessons/descriptors", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  await stage.getByRole("button", { name: "Bind và vẽ" }).click();
  const house = () => stage.locator(".wire").evaluateAll((all) => all.map((line) => line.getAttribute("d")).join());
  const near = await house();
  await stage.getByLabel("Binding 0 trỏ tới").selectOption("Buffer của camera xa");
  expect(await house()).not.toBe(near);
  await stage.getByLabel("Set được bind trước khi vẽ").uncheck();
  await expect(stage.locator(".wire")).toHaveCount(0);
  await expect(stage.locator(".data strong")).toContainText("không có set nào được bind");
});

test("mipmaps bring the far floor closer to its real color", async ({ page }) => {
  await page.goto("/lessons/textures", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  await stage.getByRole("button", { name: "Vẽ mặt sàn" }).click();
  const error = async () => parseInt((await stage.getByRole("row", { name: /^Độ lệch/ }).locator("td").textContent())!);
  const withMipmaps = await error();
  await stage.getByLabel("Dùng mipmap").uncheck();
  expect(await error()).toBeGreaterThan(withMipmaps);
});

test("a second frame in flight saves time, and a third one only adds latency", async ({ page }) => {
  await page.goto("/lessons/frames-in-flight", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const measured = async (inFlight: string) => {
    await stage.getByRole("combobox", { name: "Frames in flight" }).selectOption({ label: inFlight });
    return Promise.all([/^Thời gian mỗi frame/, /^Độ trễ/].map(async (name) => parseInt((await stage.getByRole("row", { name }).locator("td").textContent())!)));
  };
  expect(await measured("1")).toEqual([16, 16]);
  expect(await measured("2")).toEqual([10, 20]);
  expect(await measured("3")).toEqual([10, 30]);
});

test("each present mode treats a fast GPU in its own way", async ({ page }) => {
  await page.goto("/lessons/swapchain", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const fact = async (name: RegExp) => parseInt((await stage.getByRole("row", { name }).locator("td").textContent())!);
  const facts = async (mode: string) => {
    await stage.getByRole("button", { name: mode }).click();
    return { dropped: (await fact(/^Frame bị bỏ/)) > 0, torn: (await fact(/^Lần xé hình/)) > 0, waited: (await fact(/^GPU chờ/)) > 0 };
  };
  expect(await facts("FIFO")).toEqual({ dropped: false, torn: false, waited: true });
  expect(await facts("MAILBOX")).toEqual({ dropped: true, torn: false, waited: false });
  expect(await facts("IMMEDIATE")).toEqual({ dropped: false, torn: true, waited: false });
});

test("instances need their own matrices, one for each instance and not for each vertex", async ({ page }) => {
  await page.goto("/lessons/instancing", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const draws = stage.getByRole("row", { name: /^Lệnh vẽ/ }).locator("td");
  const shapes = async () => new Set(await stage.locator(".wire").evaluateAll((paths) => paths.map((path) => path.getAttribute("d")))).size;
  await expect(draws).toHaveText("8");
  await stage.getByRole("button", { name: "Một lệnh, chung chỗ" }).click();
  await expect(draws).toHaveText("1");
  expect(await shapes()).toBe(1);
  await stage.getByRole("button", { name: "Thêm buffer ma trận" }).click();
  await expect(draws).toHaveText("1");
  expect(await shapes()).toBe(8);
  await stage.getByLabel("Input rate của buffer 1").selectOption({ label: "RATE_VERTEX" });
  await expect(stage.getByRole("row", { name: /^Nhà thứ 2/ })).toContainText("mỗi đỉnh một cái");
});

test("two keys at once move the camera further, unless the direction is normalized", async ({ page }) => {
  await page.goto("/lessons/camera", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  await stage.getByRole("button", { name: "Di chuyển" }).click();
  const distance = stage.getByRole("row", { name: /^Đi được/ }).locator("td");
  await expect(distance).toHaveText("2.50 m");
  await stage.getByLabel("Phím đang giữ").selectOption({ label: "W và D" });
  await expect(distance).toHaveText("3.54 m");
  await stage.getByLabel("Normalize hướng đi").check();
  await expect(distance).toHaveText("2.50 m");
});

test("a model shares vertices, except at sharp edges, and large numbers do not fit in 16 bits", async ({ page }) => {
  await page.goto("/lessons/loading-a-model", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const vertices = stage.getByRole("row", { name: /^Đỉnh trong buffer/ }).locator("td");
  await expect(vertices).toHaveText("144");
  await stage.getByRole("button", { name: "Dùng chung đỉnh" }).click();
  await expect(vertices).toHaveText("26");
  await stage.getByRole("button", { name: "Cạnh sắc" }).click();
  await expect(vertices).toHaveText("50");
  await stage.getByRole("button", { name: "16 hay 32 bit" }).click();
  await expect(stage.getByRole("row", { name: /^uint16_t/ })).toContainText("4464");
});

test("converting a color only once makes it too dark or too pale", async ({ page }) => {
  await page.goto("/lessons/srgb", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  await stage.getByRole("button", { name: "Ghi vào ảnh" }).click();
  const verdict = stage.getByRole("row", { name: /^So với ánh sáng thật/ }).locator("td");
  await expect(verdict).toHaveText("đúng");
  await stage.getByLabel("Texture là SRGB").uncheck();
  await expect(verdict).toHaveText("quá sáng");
  await stage.getByLabel("Texture là SRGB").check();
  await stage.getByLabel("Ảnh kết quả là SRGB").uncheck();
  await expect(verdict).toHaveText("quá tối");
});

test("light falls off with the angle and the squared distance", async ({ page }) => {
  await page.goto("/lessons/diffuse-light", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const arrives = stage.getByRole("row", { name: /^Ánh sáng tới/ }).locator("td");
  await stage.getByLabel("Góc của đèn").fill("60");
  await expect(arrives).toHaveText("50%");
  await stage.getByLabel("Góc của đèn").fill("100");
  await expect(arrives).toHaveText("0%");
  await stage.getByRole("button", { name: "Khoảng cách" }).click();
  await stage.getByLabel("Góc của đèn").fill("0");
  await stage.getByLabel("Khoảng cách").fill("2");
  await expect(arrives).toHaveText("25%");
  await stage.getByRole("button", { name: "Kéo giãn vật" }).click();
  const angle = stage.getByRole("row", { name: /^Góc với bề mặt/ }).locator("td");
  await expect(angle).not.toHaveText("90°");
  await stage.getByLabel("Co normal lại").check();
  await expect(angle).toHaveText("90°");
});

test("a highlight needs the eye on the other side of the normal, and the bytes have to match", async ({ page }) => {
  await page.goto("/lessons/specular", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const highlight = stage.getByRole("row", { name: /^Highlight/ }).locator("td");
  await stage.getByLabel("Góc của mắt").fill("40");
  await expect(highlight).toHaveText("100%");
  await stage.getByLabel("Góc của mắt").fill("-40");
  await expect(highlight).toHaveText("0%");
  await stage.getByRole("button", { name: "Byte trong buffer" }).click();
  const reads = stage.getByRole("row", { name: /^Shader đọc màu của đèn 0/ }).locator("td");
  await expect(reads).toHaveText("sai chỗ");
  await stage.getByLabel("alignas(16)").check();
  await expect(reads).toHaveText("đúng");
});

test("a point is in shadow when the shadow map holds a smaller depth", async ({ page }) => {
  await page.goto("/lessons/shadow-map", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  await stage.getByRole("button", { name: "So sánh" }).click();
  const verdict = stage.getByRole("row", { name: /^Điểm này/ }).locator("td");
  for (const [place, expected] of [["2", "được chiếu sáng"], ["8", "được chiếu sáng"], ["11", "trong bóng"]]) {
    await stage.getByLabel("Vị trí của điểm").fill(place);
    await expect(verdict).toHaveText(expected);
  }
});

test("a bias removes the stripes, and more places make the edge softer", async ({ page }) => {
  await page.goto("/lessons/soft-shadows", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const stripes = stage.getByRole("row", { name: /^Phần bị tối oan/ }).locator("td");
  await expect(stripes).toHaveText("50%");
  await stage.getByLabel("Depth bias").fill("0.5");
  await expect(stripes).toHaveText("0%");
  await stage.getByLabel("Độ dốc").fill("2");
  await expect(stripes).toHaveText("25%");
  await stage.getByRole("button", { name: "Mép bóng" }).click();
  const levels = stage.getByRole("row", { name: /^Số mức sáng/ }).locator("td");
  await expect(levels).toHaveText("2");
  await stage.getByLabel("Số chỗ được hỏi").selectOption({ label: "3 x 3" });
  await expect(levels).toHaveText("4");
});

test("enough workgroups cover the picture, and every thread knows its pixel", async ({ page }) => {
  await page.goto("/lessons/compute-shader", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const value = (name: RegExp) => stage.getByRole("row", { name }).locator("td");
  await expect(value(/^Phần ảnh đã tính/)).toHaveText("6%");
  await stage.getByLabel("Workgroup theo chiều ngang").fill("4");
  await stage.getByLabel("Workgroup theo chiều dọc").fill("4");
  await expect(value(/^Phần ảnh đã tính/)).toHaveText("100%");
  await expect(value(/^Thread chạy thừa/)).toHaveText("0");
  await stage.getByLabel("Workgroup theo chiều dọc").fill("5");
  await expect(value(/^Thread chạy thừa/)).toHaveText("64");
  await stage.getByRole("button", { name: "Một thread" }).click();
  await expect(value(/^Workgroup số/)).toHaveText("(1, 2)");
  await expect(value(/^Số trong workgroup/)).toHaveText("(2, 1)");
  await expect(value(/^Pixel/)).toHaveText("(6, 9)");
});

test("gravity slows a particle down, and both barriers are needed", async ({ page }) => {
  await page.goto("/lessons/moving-particles", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const value = (name: RegExp) => stage.getByRole("row", { name }).locator("td");
  await expect(value(/^Vận tốc lên trên/)).toHaveText("3,0 m/s");
  await stage.getByLabel("Số bước").fill("6");
  await expect(value(/^Vận tốc lên trên/)).toHaveText("0,0 m/s");
  await expect(value(/^Độ cao/)).toHaveText("1,5 m");
  await stage.getByRole("button", { name: "Chờ rồi mới vẽ" }).click();
  await expect(value(/^Kết quả/)).toHaveText("đúng");
  await stage.getByLabel("Barrier trước khi vẽ").uncheck();
  await expect(value(/^Kết quả/)).toHaveText("vẽ các hạt mới di chuyển một nửa");
  await expect(stage.locator(".box.failed")).not.toHaveCount(0);
});

test("a billboard stays wide, and colors only add up without depth writes", async ({ page }) => {
  await page.goto("/lessons/drawing-particles", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const value = (name: RegExp) => stage.getByRole("row", { name }).locator("td");
  await stage.getByLabel("Góc của camera").fill("60");
  await expect(value(/^Bề rộng nhìn thấy/)).toHaveText("100%");
  await stage.getByLabel("Billboard").uncheck();
  await expect(value(/^Bề rộng nhìn thấy/)).toHaveText("50%");
  await stage.getByRole("button", { name: "Cộng màu" }).click();
  await stage.getByLabel("Blending").check();
  await expect(value(/^Số tia góp màu/)).toHaveText("1");
  await stage.getByLabel("Ghi depth").uncheck();
  await expect(value(/^Số tia góp màu/)).toHaveText("3");
});

test("a fire goes out without rebirth", async ({ page }) => {
  await page.goto("/lessons/fire", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const value = (name: RegExp) => stage.getByRole("row", { name }).locator("td");
  await stage.getByLabel("Thời gian").fill("2");
  await expect(value(/^Hạt đang cháy/)).toHaveText("60 / 60");
  await stage.getByLabel("Tái sinh").uncheck();
  await expect(value(/^Hạt đang cháy/)).toHaveText("0 / 60");
  await stage.getByRole("button", { name: "Nhấp nháy" }).click();
  await expect(value(/^Độ sáng/)).toHaveText("1,11"); // 1 + 0.2 * sin(34)
});

test("smoke dims what was drawn before it, and fades out before it is cut off", async ({ page }) => {
  await page.goto("/lessons/smoke", { waitUntil: "networkidle" });
  const stage = page.locator(".simulation");
  const value = (name: RegExp) => stage.getByRole("row", { name }).locator("td");
  await expect(value(/^Ánh lửa còn lại/)).toHaveText("100%");
  await stage.getByLabel("Thứ tự vẽ").selectOption({ label: "Lửa, rồi khói" });
  await expect(value(/^Ánh lửa còn lại/)).toHaveText("30%");
  await stage.getByRole("button", { name: "Mép mềm" }).click();
  await expect(value(/^Khói tại đường cắt/)).toHaveText("100%");
  await stage.getByLabel("Khoảng mờ dần").fill("0.6");
  await expect(value(/^Khói tại đường cắt/)).toHaveText("0%");
});

test("a Simulation does not move when the Learner asked for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/lessons/first-run");
  await expect(simulation(page).locator(".fragment").first()).toHaveCSS("transition-duration", "0s");
});

test("every real Lesson has Questions, a Simulation, Hints and an explained Solution", async ({ page }) => {
  const real = (await listLessons("vi")).filter(({ number }) => number < 900);
  expect(real.length).toBeGreaterThan(0);
  for (const { slug } of real) {
    const challenge = (await loadChallenge(slug))!;
    expect(challenge.hints.length, slug).toBeGreaterThanOrEqual(2);
    expect(challenge.solutionNote?.vi, slug).toBeTruthy();
    await page.goto(`/lessons/${slug}`);
    await expect(page.locator(".simulation"), slug).not.toHaveCount(0);
    expect(await page.locator(".question").count(), slug).toBeGreaterThanOrEqual(2);
    // Neither may reach the browser before the Learner opens it.
    const html = await page.content();
    for (const { vi } of [...challenge.hints, challenge.solutionNote!]) expect(html, slug).not.toContain(vi.slice(0, 30));
  }
});
