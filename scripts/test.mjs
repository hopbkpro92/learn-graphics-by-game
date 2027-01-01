// Runs every test in its own Compose project, then removes that project. Extra arguments go to Playwright.
import { spawnSync } from "node:child_process";

const project = ["compose", "-p", "learn-graphics-test", "-f", "compose.yaml", "-f", "compose.test.yaml"];
const docker = (...args) => spawnSync("docker", [...project, ...args], { stdio: "inherit" }).status ?? 1;

const extra = process.argv.slice(2);
let status = docker("build");
if (status === 0) status = docker("run", "--rm", "tests", ...(extra.length ? ["npx", "playwright", "test", ...extra] : []));
if (status !== 0) docker("logs", "--tail", "50", "web", "run-service");
docker("down", "--volumes");
process.exit(status);
