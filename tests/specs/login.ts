// Accounts of the fake directory; see dev-ldap/. Every test that needs a login takes a Learner nobody else uses.
import { expect, test, type Page } from "@playwright/test";

const PER_WORKER = 100;
let used = 0;

export function newAccount() {
  if (used === PER_WORKER) throw new Error("Too many accounts for one worker");
  // workerIndex is new for every worker process, also for one that replaces a failed one.
  return { username: `learner-${test.info().workerIndex * PER_WORKER + used++}`, password: "fake-password" };
}

/** Without the dialog, which has its own tests. */
export async function logInAsNewLearner(page: Page) {
  const account = newAccount();
  const response = await page.request.post("/api/login", { data: account });
  expect(response.status()).toBe(200);
  return account;
}
