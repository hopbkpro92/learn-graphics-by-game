// The reader chooses how the site looks. Every theme must stay readable, and must not touch the pictures a Learner compares.
import { expect, test, type Page } from "@playwright/test";
import { solutionRegions } from "./challenges.ts";
import { logInAsNewLearner } from "./login.ts";

const themeOf = (page: Page) => page.locator("html").getAttribute("data-theme");

/** Every visible text whose contrast with what is behind it is below WCAG AA. */
function unreadableTexts(page: Page) {
  return page.evaluate(() => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (color: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return { rgb: [r, g, b], a };
    };
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const behind = (element: Element | null): number[] => {
      for (; element; element = element.parentElement) {
        const { rgb, a } = rgba(getComputedStyle(element).backgroundColor);
        if (a === 255) return rgb;
      }
      return [255, 255, 255];
    };
    const problems = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const element = walker.currentNode.parentElement!;
      const text = walker.currentNode.textContent!.trim();
      if (!text || element.closest("script, style, option") || !element.checkVisibility({ visibilityProperty: true })) continue;
      const style = getComputedStyle(element);
      let color = style.color;
      let back = behind(element);
      if (element instanceof SVGTextElement) {
        color = style.fill;
        const shape = element.parentElement!.querySelector(":scope > rect, :scope > circle");
        const fill = shape && !element.classList.contains("lane") ? getComputedStyle(shape).fill : "none";
        if (fill !== "none") back = rgba(fill).rgb;
      }
      const { rgb, a } = rgba(color);
      if (a === 0) continue; // The text area over its colored copy
      const [light, dark] = [luminance(rgb), luminance(back)].sort((x, y) => y - x);
      const ratio = (light + 0.05) / (dark + 0.05);
      const size = parseFloat(style.fontSize);
      const isOff = element.closest("[aria-disabled=true], :disabled"); // WCAG asks nothing of these, but they should not vanish.
      const needed = isOff || size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
      if (ratio < needed) problems.add(`${ratio.toFixed(2)} ${element.tagName.toLowerCase()}.${element.getAttribute("class") ?? ""} "${text.slice(0, 30)}"`);
    }
    return [...problems];
  });
}

test("the theme is light until the reader chooses, and the choice is remembered without losing code", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/lessons/triangle");
  expect(await themeOf(page)).toBe("light");
  await page.getByRole("tab", { name: "shader.slang" }).click();
  await page.getByLabel("Vùng được sửa: fragment").fill("return 1; // mine");

  const light = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.getByLabel("Giao diện").selectOption("Retro 8-bit");
  expect(await themeOf(page)).toBe("retro");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(light);
  await expect(page.getByLabel("Vùng được sửa: fragment")).toHaveValue("return 1; // mine");

  // Changing the language renders the page again, which must not bring the old theme back.
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByLabel("Theme")).toHaveValue("retro");
  expect(await themeOf(page)).toBe("retro");

  const later = await context.newPage();
  await later.goto("/");
  expect(await themeOf(later)).toBe("retro");
  await expect(later.getByLabel("Theme")).toHaveValue("retro");
});

test("an unknown theme falls back to light", async ({ page, context }) => {
  await context.addCookies([{ name: "theme", value: "\"><b>", domain: "localhost", path: "/" }]);
  await page.goto("/");
  expect(await themeOf(page)).toBe("light");
});

for (const theme of ["light", "dark", "retro"]) {
  test(`every text can be read in the ${theme} theme, also on a narrow screen`, async ({ page, context }) => {
    await context.addCookies([{ name: "theme", value: theme, domain: "localhost", path: "/" }]);
    // States fade into each other, and a color halfway says nothing.
    await page.emulateMedia({ reducedMotion: "reduce" });
    const check = async (where: string) => expect(await unreadableTexts(page), where).toEqual([]);

    await page.goto("/");
    await check("home, logged out");
    await page.goto("/lessons/synchronization", { waitUntil: "networkidle" });
    for (let step = 0; step < 5; step++) {
      await check(`Simulation, step ${step}`);
      await page.getByRole("button", { name: "Bước sau" }).press("Enter");
    }
    await page.locator(".simulation").getByRole("checkbox").uncheck();
    await check("Simulation, going wrong");
    const answers = page.locator(".question").first().getByRole("button");
    for (let index = 0; index < await answers.count(); index++) {
      await answers.nth(index).click();
      await check(`answer ${index}`);
    }
    await page.goto("/lessons/graphics-pipeline", { waitUntil: "networkidle" });
    await check("shader Lesson");
    await page.locator(".site-actions").getByRole("button", { name: "Đăng nhập" }).click();
    await check("login dialog");

    await logInAsNewLearner(page);
    await page.goto("/lessons/first-run", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.locator(".verdict.not-passed")).toBeVisible();
    await check("a Run that does not pass");
    for (const [region, code] of Object.entries(await solutionRegions("first-run"))) await page.getByLabel(`Vùng được sửa: ${region}`).fill(code);
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.locator(".verdict.passed")).toBeVisible();
    await check("a Run that passes");
    await page.goto("/");
    await expect(page.locator(".next")).toHaveCount(1);
    await check("home, with progress");

    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ["/", "/lessons/synchronization", "/lessons/triangle"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
    }
  });
}

test("the pictures of a Simulation and the sample image look the same in every theme", async ({ page }) => {
  await page.goto("/lessons/graphics-pipeline", { waitUntil: "networkidle" });
  const look = () => page.evaluate(() => [...document.querySelectorAll(".simulation svg *, .images .frame img")].map((element) => {
    const { fill, stroke, filter, opacity } = getComputedStyle(element);
    return [element.tagName, fill, stroke, filter, opacity].join();
  }));
  const before = await look();
  expect(before.length).toBeGreaterThan(10);
  for (const theme of ["dark", "retro"]) {
    await page.getByLabel("Giao diện").selectOption(theme);
    expect(await look(), theme).toEqual(before);
  }
});
