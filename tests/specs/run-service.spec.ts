// The Run service contract, with the real container, compiler, lavapipe and validation layers.
import { expect, test } from "@playwright/test";
import { assemble, listLessons, loadChallenge } from "../../packages/content/src/index.ts";
import { solutionRegions, starterRegions } from "./challenges.ts";
import { logOf, run, RUNS_URL, runTriangle } from "./runs.ts";

const IMAGE_PASSED = { id: "image", passed: true };
const VALIDATION_PASSED = { id: "validation", passed: true };
const VALIDATION_FAILED = { id: "validation", passed: false };
const ONE_DRAW_PASSED = { id: "check:one-draw", passed: true };

/** Where a text is in the file the Learner sees, counted from 1. */
async function lineOf(challengeId: string, regions: Record<string, string>, file: string, text: string) {
  const files = assemble((await loadChallenge(challengeId))!.files, regions);
  return files.find(({ name }) => name === file)!.source.split("\n").findIndex((line) => line.includes(text)) + 1;
}

for (const { slug: id } of await listLessons("vi")) {
  test(`${id}: the Solution passes`, async ({ request }) => {
    const challenge = (await loadChallenge(id))!;
    const result = await run(request, id, await solutionRegions(id));
    expect(result).toMatchObject({ status: "passed", validationErrors: [] });
    expect(result.criteria).toEqual(
      [...(challenge.image ? ["image"] : []), "validation", ...challenge.checks.map((check) => `check:${check.id}`)]
        .map((criterion) => ({ id: criterion, passed: true })),
    );
    if (challenge.image) expect(Buffer.from(result.image, "base64").subarray(1, 4).toString()).toBe("PNG");
    else expect(result.image).toBeNull();
  });

  test(`${id}: the Starter Code does not pass`, async ({ request }) => {
    expect((await run(request, id, await starterRegions(id))).status).toBe("failed");
  });
}

test.describe("grading", () => {
  test("a wrong image does not pass, even without validation errors", async ({ request }) => {
    const result = await run(request, "first-run", await starterRegions("first-run"));
    expect(result.validationErrors).toEqual([]);
    expect(result.criteria).toEqual([{ id: "image", passed: false }, { id: "validation", passed: true }]);
  });

  test("a missing barrier does not pass, even with the right image", async ({ request }) => {
    const result = await runTriangle(request, { "first-barrier": "" });
    expect(result.status).toBe("failed");
    expect(result.criteria).toEqual([IMAGE_PASSED, VALIDATION_FAILED, ONE_DRAW_PASSED]);
    expect(result.validationErrors[0].id).toMatch(/^VUID-/);
  });

  test("a sync hazard does not pass, even with the right image", async ({ request }) => {
    const correct = (await solutionRegions("triangle"))["second-barrier"];
    const waitsOnNothing = correct.replace(
      "VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT",
      "VK_PIPELINE_STAGE_2_NONE, 0",
    );
    expect(waitsOnNothing).not.toBe(correct);
    const result = await runTriangle(request, { "second-barrier": waitsOnNothing });
    expect(result.status).toBe("failed");
    expect(result.criteria).toEqual([IMAGE_PASSED, VALIDATION_FAILED, ONE_DRAW_PASSED]);
    expect(result.validationErrors[0].id).toMatch(/^SYNC-HAZARD-/);
  });

  test("a program that ends with an error does not pass", async ({ request }) => {
    const result = await runTriangle(request, { prelude: "struct AtExit { ~AtExit() { std::_Exit(3); } } atExit;" });
    expect(result.status).toBe("failed");
    expect(result.steps.at(-1)).toMatchObject({ name: "run", exitCode: 3 });
    expect(result.criteria).toEqual([IMAGE_PASSED, VALIDATION_PASSED, ONE_DRAW_PASSED, { id: "exit", passed: false }]);
  });

  const DRAWS: [string, string][] = [
    ["wrong arguments", "#define vkCmdDraw(cmd, vertices, instances, v, i) vkCmdDraw(cmd, vertices, 2, v, i)"],
    ["too many calls", "#define vkCmdDraw(...) vkCmdDraw(__VA_ARGS__); vkCmdDraw(__VA_ARGS__)"],
  ];
  for (const [name, prelude] of DRAWS) {
    test(`a check of the Challenge fails on ${name}, even with the right image`, async ({ request }) => {
      const result = await runTriangle(request, { prelude });
      expect(result.status).toBe("failed");
      expect(result.criteria).toEqual([IMAGE_PASSED, VALIDATION_PASSED, { id: "check:one-draw", passed: false }]);
    });
  }

  test("a Challenge without an image is graded by its checks", async ({ request }) => {
    const half = await run(request, "device", { ...(await starterRegions("device")), features: "f13.synchronization2 = VK_TRUE;" });
    expect(half.status).toBe("failed");
    expect(half.criteria).toEqual([
      VALIDATION_PASSED, { id: "check:features", passed: false }, { id: "check:image", passed: true },
    ]);
  });

  test("a program that stops early passes no check", async ({ request }) => {
    const result = await run(request, "device", { ...(await starterRegions("device")), features: "return 0;" });
    expect(result.status).toBe("failed");
    expect(result.criteria.filter(({ id, passed }: { id: string; passed: boolean }) => id.startsWith("check:") && passed)).toEqual([]);
  });
});

test.describe("statuses", () => {
  test("a C++ error is a compile error with its log", async ({ request }) => {
    const result = await run(request, "first-run", { "clear-color": "VkClearColorValue clearColor = oops;" });
    expect(result).toMatchObject({ status: "compile_error", image: null });
    expect(logOf(result, "compile")).toContain("'oops' was not declared");
  });

  test("a C++ error points at the line the Learner sees", async ({ request }) => {
    const regions = { "clear-color": "VkClearColorValue clearColor = {};\n\n\n  int y = oops;" };
    const result = await run(request, "first-run", regions);
    expect(result.diagnostics).toEqual([
      { file: "main.cpp", line: await lineOf("first-run", regions, "main.cpp", "oops"), column: 11, message: expect.stringContaining("oops") },
    ]);
  });

  test("a shader error points at the line the Learner sees", async ({ request }) => {
    const regions = { ...(await solutionRegions("triangle")), fragment: "\n\nreturn oops;" };
    const result = await run(request, "triangle", regions);
    expect(result.diagnostics).toEqual([
      { file: "shader.slang", line: await lineOf("triangle", regions, "shader.slang", "oops"), column: 8, message: expect.stringContaining("oops") },
    ]);
  });

  test("a shader error is a shader error with its log", async ({ request }) => {
    const result = await runTriangle(request, { fragment: "return oops;" });
    expect(result).toMatchObject({ status: "shader_error", image: null });
    expect(logOf(result, "shader")).toContain("oops");
  });
});

test("a Run is locked down", async ({ request }) => {
  const result = await runTriangle(request, {
    prelude: `#include <string>
      #include <unistd.h>
      static void show(const char* path, const char* only = "") {
          std::ifstream file(path);
          for (std::string line; std::getline(file, line);)
              if (line.find(only) != std::string::npos) std::printf("%s|%s\\n", path, line.c_str());
      }`,
    start: `
      std::printf("uid|%d\\n", getuid());
      std::printf("write /usr|%s\\n", std::fopen("/usr/x", "w") ? "yes" : "no");
      std::printf("write /etc/run|%s\\n", std::fopen("/etc/run/vk_layer_settings.txt", "a") ? "yes" : "no");
      std::printf("docker socket|%s\\n", access("/var/run/docker.sock", F_OK) ? "no" : "yes");
      show("/proc/self/status", "CapEff"); show("/proc/self/status", "NoNewPrivs"); show("/proc/net/dev", ":");
      show("/sys/fs/cgroup/memory.max"); show("/sys/fs/cgroup/memory.swap.max");
      show("/sys/fs/cgroup/pids.max"); show("/sys/fs/cgroup/cpu.max");
      show("/proc/self/mountinfo", " / / "); show("/proc/self/mountinfo", " /work");
      return 0;`,
  });
  const log = logOf(result, "run");
  for (const line of [
    "uid|10001",
    "write /usr|no",
    "write /etc/run|no",
    "docker socket|no",
    "/proc/self/status|CapEff:\t0000000000000000",
    "/proc/self/status|NoNewPrivs:\t1",
    "/sys/fs/cgroup/memory.max|1073741824",
    "/sys/fs/cgroup/memory.swap.max|0",
    "/sys/fs/cgroup/pids.max|128",
    "/sys/fs/cgroup/cpu.max|200000 100000",
  ]) {
    expect(log).toContain(`${line}\n`);
  }
  const interfaces = [...log.matchAll(/^\/proc\/net\/dev\|\s*([^:\s]+):.*$/gm)].map((match) => match[1]);
  expect(interfaces.filter((name) => name === "eth0")).toEqual([]);
  expect(log).toMatch(/ \/work rw.* - tmpfs .*size=262144k/);
  expect(log).toMatch(/ \/work\/out rw.* - tmpfs .*size=32768k/);
});

test.describe("requests", () => {
  const cases: [string, number, object][] = [
    ["an unknown Challenge", 404, { challengeId: "no-such", regions: {} }],
    ["a path as Challenge id", 404, { challengeId: "../first-run", regions: {} }],
    ["no regions", 400, { challengeId: "first-run" }],
    ["a missing region", 400, { challengeId: "first-run", regions: {} }],
    ["code outside the regions", 400, { challengeId: "first-run", regions: { "clear-color": "", "main.cpp": "int main() {}" } }],
    ["a region that is not text", 400, { challengeId: "first-run", regions: { "clear-color": 1 } }],
    ["no Learner", 400, { challengeId: "first-run", regions: { "clear-color": "" }, learner: "" }],
    ["a huge region", 413, { challengeId: "first-run", regions: { "clear-color": "x".repeat(300_000) } }],
  ];
  for (const [name, status, data] of cases) {
    test(`${name} is refused with ${status}`, async ({ request }) => {
      expect((await request.post(RUNS_URL, { data: { learner: name, ...data } })).status()).toBe(status);
    });
  }
});
