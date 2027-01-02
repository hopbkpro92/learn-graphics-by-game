// Logging in with the fake directory. The website uses it encrypted here, as it must with a real one.
import { expect, test, type Page } from "@playwright/test";
import { logInAsNewLearner } from "./login.ts";

const AN = { username: "an", password: "fake-password-an" };
const code = (page: Page) => page.getByLabel("Vùng được sửa: clear-color");
const dialog = (page: Page) => page.getByRole("dialog", { name: "Đăng nhập" });

async function submit(page: Page, { username, password }: typeof AN) {
  await dialog(page).getByLabel("Tên đăng nhập").fill(username);
  await dialog(page).getByLabel("Mật khẩu").fill(password);
  await dialog(page).getByRole("button", { name: "Đăng nhập" }).click();
}

const runStatus = async (page: Page) =>
  (await page.request.post("/api/runs", { data: { challengeId: "no-such-challenge", regions: {} } })).status();

test("Run asks for a login, then goes on with the code the Learner wrote", async ({ page }) => {
  await page.goto("/lessons/first-run");
  await code(page).fill("VkClearColorValue clearColor = {{0.2f, 0.4f, 0.8f, 1.0f}}; // mine");
  await page.getByRole("button", { name: "Run" }).click();

  await submit(page, { ...AN, password: "wrong" });
  await expect(dialog(page).getByRole("alert")).toHaveText("Sai tên đăng nhập hoặc mật khẩu.");
  await submit(page, { ...AN, username: "nobody" });
  await expect(dialog(page).getByRole("alert")).toHaveText("Sai tên đăng nhập hoặc mật khẩu.");

  await submit(page, AN);
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator(".verdict")).toHaveText("Đạt");
  expect(new URL(page.url()).pathname).toBe("/lessons/first-run");
  await expect(code(page)).toHaveValue(/\/\/ mine$/);

  await page.reload();
  await expect(page.getByText("An (tài khoản test)")).toBeVisible();
  await expect(code(page)).toHaveValue(/\/\/ mine$/);
});

test("the Learner can decide not to log in, and keeps reading", async ({ page }) => {
  const runs: string[] = [];
  page.on("request", (request) => request.url().includes("/api/runs") && runs.push(request.url()));
  await page.goto("/lessons/first-run");
  await page.getByRole("button", { name: "Run" }).click();
  await dialog(page).getByLabel("Mật khẩu").fill("secret");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Run" })).toBeEnabled();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(dialog(page).getByLabel("Mật khẩu")).toHaveValue("");
  expect(runs).toEqual([]);
});

test("the server itself refuses a Run without a valid session", async ({ page, context }) => {
  expect(await runStatus(page)).toBe(401);
  await context.addCookies([{ name: "session", value: "made-up", url: "http://localhost:3000" }]);
  expect(await runStatus(page)).toBe(401);
  await logInAsNewLearner(page);
  expect(await runStatus(page)).toBe(404); // The Run service was asked.
});

test("logging out ends the session, not only the cookie", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await submit(page, { ...AN, username: " AN" }); // Directories ignore case, and so does the website.
  await expect(page.getByText("An (tài khoản test)")).toBeVisible();
  const [session] = (await context.cookies()).filter(({ name }) => name === "session");
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  expect(session.expires - Date.now() / 1000).toBeLessThanOrEqual(12 * 60 * 60);

  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("button", { name: "Đăng nhập" })).toBeVisible();
  expect((await context.cookies()).filter(({ name }) => name === "session")).toEqual([]);
  await context.addCookies([session]);
  expect(await runStatus(page)).toBe(401);
});

test("what is typed cannot change the question to the directory", async ({ request }) => {
  const attempts = [
    ["a*", AN.password], ["*", AN.password], ["an)(uid=*", AN.password], ["nobody)(|(uid=an)", AN.password],
    ["an\0", AN.password], ["\\61n", AN.password], ["", AN.password], ["an", ""], ["cn=reader,dc=example,dc=test", "fake-reader-password"],
  ];
  for (const [username, password] of attempts) {
    const response = await request.post("/api/login", { data: { username, password } });
    expect(response.status(), username).toBe(401);
  }
  // A form on another website can only send other content types.
  const form = await request.post("/api/login", { headers: { "content-type": "text/plain" }, data: JSON.stringify(AN) });
  expect(form.status()).toBe(415);
});

for (const [why, port] of [["would not be encrypted", 3001], ["does not answer", 3002]] as const) {
  test(`a directory that ${why} is the system's fault, not a wrong password`, async ({ page }) => {
    await page.goto(`http://localhost:${port}/lessons/first-run`);
    await page.getByRole("button", { name: "Run" }).click();
    await submit(page, AN);
    await expect(dialog(page).getByRole("alert")).toHaveText(/^Chưa kết nối được với hệ thống đăng nhập/);
    await expect(code(page)).toBeAttached(); // Reading goes on.
  });
}

test("a login expires, and Run asks for it again", async ({ page }) => {
  await page.goto("http://localhost:3003/lessons/first-run");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await submit(page, AN);
  await expect(page.getByText("An (tài khoản test)")).toBeVisible();
  await expect.poll(async () => (await page.request.post("http://localhost:3003/api/runs", { data: {} })).status()).toBe(401);
  await page.getByRole("button", { name: "Run" }).click();
  await expect(dialog(page)).toBeVisible();
});
