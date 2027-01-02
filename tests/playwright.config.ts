import { defineConfig } from "@playwright/test";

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
    { name: "browser", testMatch: ["website.spec.ts", "lessons.spec.ts", "simulations.spec.ts", "editor.spec.ts", "login.spec.ts", "progress.spec.ts", "help.spec.ts"], use: { browserName: "chromium", baseURL: process.env.WEB_URL } },
    // On their own, because they start as many Runs as they can.
    { name: "queue", testMatch: "queue.spec.ts", dependencies: ["run-service", "browser"], fullyParallel: false, use: { browserName: "chromium", baseURL: "http://localhost:3004" } },
    { name: "cleanup", testMatch: "cleanup.spec.ts", dependencies: ["run-service", "browser", "queue"] },
  ],
});
