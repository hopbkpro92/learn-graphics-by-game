import { defineConfig } from "@playwright/test";

// The website opens in English. Most tests were written against the Vietnamese texts, so they start as someone who chose Vietnamese.
const choseVietnamese = {
  cookies: [{ name: "locale", value: "vi", domain: "localhost", path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" as const }],
  origins: [],
};

export default defineConfig({
  testDir: "specs",
  fullyParallel: true,
  // Each Run may use 2 CPUs and 1 GB, so this also bounds the load on the machine.
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  projects: [
    { name: "run-service", testMatch: ["run-service.spec.ts", "hostile.spec.ts"] },
    { name: "browser", testMatch: ["website.spec.ts", "lessons.spec.ts", "simulations.spec.ts", "editor.spec.ts", "login.spec.ts", "progress.spec.ts", "help.spec.ts", "download.spec.ts", "themes.spec.ts", "shader-language.spec.ts"], use: { browserName: "chromium", baseURL: process.env.WEB_URL, storageState: choseVietnamese } },
    // On their own, because they start as many Runs as they can.
    { name: "queue", testMatch: "queue.spec.ts", dependencies: ["run-service", "browser"], fullyParallel: false, use: { browserName: "chromium", baseURL: "http://localhost:3004", storageState: choseVietnamese } },
    { name: "cleanup", testMatch: "cleanup.spec.ts", dependencies: ["run-service", "browser", "queue"] },
  ],
});
