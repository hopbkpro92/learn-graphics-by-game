// The Run service contract, with the real container, compiler, lavapipe and validation layers.
import { expect, test, type APIRequestContext } from "@playwright/test";
import { assemble, listLessons, loadChallenge } from "../../packages/content/src/index.ts";
import { solutionRegions, starterRegions } from "./challenges.ts";
import { logOf, run, RUNS_URL, runTriangle } from "./runs.ts";

const IMAGE_PASSED = { id: "image", passed: true };
const VALIDATION_PASSED = { id: "validation", passed: true };
const VALIDATION_FAILED = { id: "validation", passed: false };
const ONE_DRAW_PASSED = { id: "check:one-draw", passed: true };

/** Where a text is in the file the Learner sees, counted from 1. */
async function lineOf(challengeId: string, regions: Record<string, string>, file: string, text: string, language?: "glsl") {
  const files = assemble((await loadChallenge(challengeId, language))!.files, regions);
  return files.find(({ name }) => name === file)!.source.split("\n").findIndex((line) => line.includes(text)) + 1;
}

for (const { slug: id } of await listLessons("vi")) {
  test(`${id}: the Solution passes`, async ({ request }) => {
    const challenge = (await loadChallenge(id))!;
    const result = await run(request, id, await solutionRegions(id));
    expect(result).toMatchObject({ status: "passed", validationErrors: [] });
    expect(result.criteria).toEqual(
      [...(challenge.image ? ["image"] : []), ...((challenge.image?.frames ?? 1) > 1 ? ["frames"] : []), "validation", ...challenge.checks.map((check) => `check:${check.id}`)]
        .map((criterion) => ({ id: criterion, passed: true })),
    );
    if (challenge.image) expect(Buffer.from(result.image, "base64").subarray(1, 4).toString()).toBe("PNG");
    else expect(result.image).toBeNull();
  });

  test(`${id}: the Starter Code does not pass`, async ({ request }) => {
    expect((await run(request, id, await starterRegions(id))).status).toBe("failed");
  });
}

for (const { slug: id } of await listLessons("vi")) {
  const { shaderLanguages } = (await loadChallenge(id))!;
  if (shaderLanguages.length === 0) continue;

  test(`${id}: the Solution passes with GLSL shaders, and the Starter Code does not`, async ({ request }) => {
    expect(shaderLanguages).toEqual(["slang", "glsl"]);
    const { files } = (await loadChallenge(id, "glsl"))!;
    expect(files.map(({ name }) => name)).not.toContain("shader.slang");
    const result = await run(request, id, await solutionRegions(id, "glsl"), "glsl");
    expect(result).toMatchObject({ status: "passed", validationErrors: [] });
    expect(logOf(result, "shader")).toBe(""); // The Learner would wonder about anything here.
    expect((await run(request, id, await starterRegions(id, "glsl"), "glsl")).status).toBe("failed");
  });
}

/** Mistakes Learners are expected to make: what they change in the Solution, and what the grading says about it. */
const replace = (from: string, to: string) => (code: string) => code.replaceAll(from, to);
const without = (text: string) => (code: string) => code.split("\n").filter((line) => !line.includes(text)).join("\n");
type Mistake = {
  lesson: string; name: string; region: string; change: (code: string) => string;
  failed: string[]; validation?: string; log?: string; status?: string;
  /** Breaks the driver in a way that differs from Run to Run. What counts is that the explanation always comes. */
  mayCrash?: boolean;
};
const MISTAKES: Mistake[] = [
  { lesson: "device-and-queue", name: "any queue family will do", region: "queue-family", change: () => "return true;", failed: ["validation", "check:dynamic-rendering", "check:synchronization2", "exit"], log: "canDraw must return false for a queue family that supports only compute and transfer" },
  { lesson: "device-and-queue", name: "features not connected through pNext", region: "features", change: without("pNext"), failed: ["validation", "check:dynamic-rendering", "check:synchronization2"], validation: "VUID-vkQueueSubmit2-synchronization2-03866" },
  { lesson: "device-and-queue", name: "only one feature", region: "features", change: without("dynamicRendering"), failed: ["check:dynamic-rendering"] },
  { lesson: "image-and-view", name: "no memory bound", region: "bind", change: () => "", failed: ["validation", "check:bind"], validation: "VUID-VkImageViewCreateInfo-image-01020" },
  { lesson: "image-and-view", name: "image not meant for rendering", region: "image", change: replace("VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | ", ""), failed: ["validation", "check:usage"], validation: "VUID-VkImageViewCreateInfo-image-04441" },
  { lesson: "command-buffer", name: "never submitted", region: "submit", change: () => "", failed: ["image", "check:submit"] },
  { lesson: "command-buffer", name: "not waiting for the fence", region: "submit", change: without("vkWaitForFences"), failed: ["validation"], validation: "VUID-vkDestroyFence-fence-01120" },
  { lesson: "command-buffer", name: "a fence nobody signals", region: "submit", change: replace("&submit, fence", "&submit, VK_NULL_HANDLE"), failed: [], status: "timeout" },
  { lesson: "barrier-and-layout", name: "a barrier that waits for nothing", region: "barrier", change: (code) => replace("VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT", "VK_ACCESS_2_NONE")(replace("VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT", "VK_PIPELINE_STAGE_2_NONE")(code)), failed: ["validation"], validation: "SYNC-HAZARD-WRITE-AFTER-WRITE" },
  { lesson: "barrier-and-layout", name: "contents thrown away", region: "barrier", change: replace("oldLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL", "oldLayout = VK_IMAGE_LAYOUT_UNDEFINED"), failed: ["check:layouts"] },
  { lesson: "slang-shaders", name: "y goes up, as in OpenGL", region: "fragment", change: replace("skyTop, skyBottom", "skyBottom, skyTop"), failed: ["image"] },
  { lesson: "graphics-pipeline", name: "no color channel written", region: "color-target", change: () => "colorTarget.colorWriteMask = 0;", failed: ["image"] },
  { lesson: "graphics-pipeline", name: "formats left out, with the right image", region: "formats", change: () => "", failed: ["check:formats"] },
  { lesson: "synchronization", name: "nobody waits for the semaphore", region: "semaphore", change: without("copySubmit."), failed: ["validation", "check:wait"], validation: "SYNC-HAZARD-WRITE-AFTER-WRITE" },
  { lesson: "synchronization", name: "waiting at the wrong stage", region: "semaphore", change: replace("VK_PIPELINE_STAGE_2_COPY_BIT", "VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT"), failed: ["validation"], validation: "SYNC-HAZARD-WRITE-AFTER-WRITE" },
  { lesson: "vertex-buffer", name: "color read from the position", region: "attribute", change: replace("offsetof(Vertex, color)", "0"), failed: ["image"] },
  { lesson: "vertex-buffer", name: "the wrong index type", region: "draw", change: replace("UINT16", "UINT32"), failed: ["image", "validation"], validation: "VUID-vkCmdDrawIndexed-robustBufferAccess2-08798" },
  { lesson: "vertex-buffer", name: "the index buffer never filled", region: "fill", change: () => "", failed: ["image"] },
  { lesson: "staging-buffer", name: "nobody waits for the copies, with the right image", region: "barrier", change: () => "", failed: ["validation"], validation: "SYNC-HAZARD-READ-AFTER-WRITE" },
  { lesson: "staging-buffer", name: "a destination that was not declared", region: "buffers", change: (code) => code.replaceAll(" | VK_BUFFER_USAGE_TRANSFER_DST_BIT", ""), failed: ["validation", "check:destination"], validation: "VUID-vkCmdCopyBuffer-dstBuffer-00120" },
  { lesson: "staging-buffer", name: "indices copied from the start", region: "copy", change: replace("copyIndices{vertexBytes, 0", "copyIndices{0, 0"), failed: ["image"] },
  { lesson: "matrices", name: "upside down, as in OpenGL", region: "matrices", change: without("*= -1"), failed: ["image"] },
  { lesson: "matrices", name: "multiplied the wrong way round", region: "matrices", change: replace("projection * view * model", "model * view * projection"), failed: ["image"] },
  { lesson: "matrices", name: "pushed for a stage that does not read it", region: "push", change: replace("VERTEX", "FRAGMENT"), failed: ["image", "validation", "check:push"], validation: "VUID-vkCmdPushConstants-offset-01796" },
  { lesson: "depth-buffer", name: "depth cleared to the closest value", region: "attachment", change: replace("depth = 1.0f", "depth = 0.0f"), failed: ["image"] },
  { lesson: "depth-buffer", name: "depth tested but never written", region: "state", change: without("depthWriteEnable"), failed: ["image", "check:depth-test"] },
  { lesson: "descriptors", name: "a set that is never bound", region: "bind", change: () => "", failed: ["image", "validation", "check:bind"], validation: "VUID-vkCmdDrawIndexed-None-08600" },
  { lesson: "descriptors", name: "a set that points nowhere", region: "scene-set", change: without("vkUpdateDescriptorSets"), failed: ["image", "validation", "check:update"], validation: "VUID-vkCmdDrawIndexed-None-08114" },
  { lesson: "descriptors", name: "the wrong kind of descriptor, with the right image", region: "scene-set", change: replace("TYPE_UNIFORM_BUFFER", "TYPE_STORAGE_BUFFER"), failed: ["validation", "check:update"], validation: "VUID-VkWriteDescriptorSet-descriptorType-00319" },
  { lesson: "textures", name: "mipmaps the sampler may not use", region: "sampler", change: without("maxLod"), failed: ["image"] },
  { lesson: "textures", name: "the last mip level left as a destination", region: "mipmaps", change: without("texture.levels - 1"), failed: ["validation"], validation: "VUID-vkCmdDraw-None-09600" },
  { lesson: "frames-in-flight", name: "resources reused without a wait", region: "draw-frame", change: without("vkWaitForFences"), failed: ["validation", "check:wait"], validation: "VUID-vkBeginCommandBuffer-commandBuffer-00049", mayCrash: true },
  { lesson: "swapchain", name: "an image left in the layout for rendering", region: "to-present", change: () => "", failed: ["validation"], validation: "VUID-VkPresentInfoKHR-pImageIndices-01430" },
  { lesson: "swapchain", name: "presenting without waiting for the submit", region: "draw-and-present", change: replace("present.waitSemaphoreCount = 1", "present.waitSemaphoreCount = 0"), failed: ["validation", "check:present"], validation: "SYNC-HAZARD-PRESENT-AFTER-WRITE" },
  { lesson: "instancing", name: "one command for each crate, with the right image", region: "draw", change: replace("vkCmdDrawIndexed(cmd, mesh.indexCount, count, 0, 0, first);", "for (uint32_t i = 0; i < count; i++) vkCmdDrawIndexed(cmd, mesh.indexCount, 1, 0, 0, first + i);"), failed: ["check:one-draw"] },
  { lesson: "instancing", name: "the crates start at the matrix of the room", region: "draw", change: replace("0, 0, first", "0, 0, 0"), failed: ["image"] },
  { lesson: "instancing", name: "only one column of the matrix", region: "instance-input", change: replace("column < 4", "column < 1"), failed: ["image", "validation"], validation: "VUID-VkGraphicsPipelineCreateInfo-Input-07904" },
  { lesson: "camera", name: "faster on the diagonal", region: "update", change: replace("glm::normalize(direction)", "direction"), failed: ["image"] },
  { lesson: "camera", name: "a pitch without limits", region: "update", change: replace("glm::clamp(camera.pitch + input.look, -89.0f, 89.0f)", "camera.pitch + input.look"), failed: ["image"] },
  { lesson: "camera", name: "degrees taken for radians", region: "view", change: replace("glm::radians", ""), failed: ["image"] },
  { lesson: "loading-a-model", name: "indices read with the wrong type", region: "upload", change: replace("UINT32", "UINT16"), failed: ["image", "check:index-type"] },
  { lesson: "loading-a-model", name: "barrels with the texture of the crates", region: "draw-barrels", change: without("vkCmdBindDescriptorSets"), failed: ["image"] },
  { lesson: "srgb", name: "only the textures are converted", region: "formats", change: replace("TARGET_FORMAT = VK_FORMAT_R8G8B8A8_SRGB", "TARGET_FORMAT = VK_FORMAT_R8G8B8A8_UNORM"), failed: ["image", "check:target"] },
  { lesson: "srgb", name: "only the result is converted", region: "formats", change: replace("TEXTURE_FORMAT = VK_FORMAT_R8G8B8A8_SRGB", "TEXTURE_FORMAT = VK_FORMAT_R8G8B8A8_UNORM"), failed: ["image", "check:textures"] },
  { lesson: "srgb", name: "a color from the code that is not converted", region: "to-linear", change: () => "return color;", failed: ["image"] },
  { lesson: "diffuse-light", name: "normals that do not turn with the object", region: "normal", change: () => "output.normal = input.normal;", failed: ["image"] },
  { lesson: "diffuse-light", name: "normals that are stretched with the object", region: "normal", change: (code) => code.replace(/ \/ dot\([^)]*\)/g, ""), failed: ["image"] },
  { lesson: "diffuse-light", name: "light that does not fade with the distance", region: "light", change: replace(" / (distance * distance)", ""), failed: ["image"] },
  { lesson: "specular", name: "a struct that C++ packs differently from the shader", region: "light-struct", change: replace("alignas(16) ", ""), failed: ["image"] },
  { lesson: "specular", name: "a highlight in the color of the object", region: "light", change: replace("color * diffuse + highlight", "color * (diffuse + highlight)"), failed: ["image"] },
  { lesson: "specular", name: "only one lamp", region: "light", change: replace("i < LIGHT_COUNT", "i < 1"), failed: ["image"] },
  { lesson: "shadow-map", name: "no barrier before the map is read", region: "shadow-barrier", change: () => "", failed: ["validation"], validation: "VUID-VkDescriptorImageInfo-imageLayout-00344" },
  { lesson: "shadow-map", name: "a shadow map that may be thrown away", region: "shadow-pass", change: replace("STORE_OP_STORE", "STORE_OP_DONT_CARE"), failed: ["check:keep-depth"] },
  { lesson: "shadow-map", name: "no division by w", region: "lit", change: replace("clip.xyz / clip.w", "clip.xyz"), failed: ["image"] },
  { lesson: "soft-shadows", name: "no depth bias", region: "depth-bias", change: replace("2.0f, 0.0f, 3.0f", "0.0f, 0.0f, 0.0f"), failed: ["image"] },
  { lesson: "soft-shadows", name: "a sampler that does not blend", region: "shadow-sampler", change: replace("LINEAR", "NEAREST"), failed: ["image", "check:blend"] },
  { lesson: "soft-shadows", name: "only one place in the map", region: "soft", change: () => "return shadowMap.SampleCmpLevelZero(seen.xy * 0.5 + 0.5, seen.z);", failed: ["image"] },
  { lesson: "compute", name: "drawing while the compute shader still writes", region: "before-drawing", change: () => "", failed: ["validation"], validation: "SYNC-HAZARD-READ-AFTER-WRITE" },
  { lesson: "compute", name: "changing the buffer while the last frame still reads it", region: "after-last-frame", change: () => "", failed: ["validation"], validation: "SYNC-HAZARD-WRITE-AFTER-READ" },
  { lesson: "compute-shader", name: "too few workgroups", region: "dispatch", change: replace("W / 8, H / 8", "W / 16, H / 8"), failed: ["image", "check:groups"] },
  { lesson: "compute-shader", name: "one workgroup for each pixel", region: "dispatch", change: replace("W / 8, H / 8", "W, H"), failed: ["check:groups"] },
  { lesson: "compute-shader", name: "a glow that is not squared", region: "glow", change: without("glow *= glow"), failed: ["image"] },
  { lesson: "moving-particles", name: "a division that drops the last particles", region: "dispatch", change: replace("(COUNT + 63) / 64", "COUNT / 64"), failed: ["check:groups"] },
  { lesson: "moving-particles", name: "drawing while the particles still move", region: "barrier", change: () => "", failed: ["validation"], validation: "SYNC-HAZARD-READ-AFTER-WRITE" },
  { lesson: "moving-particles", name: "a barrier for the vertex shader, which does not read the buffer itself", region: "barrier", change: (code) => replace("VERTEX_INPUT", "VERTEX_SHADER")(replace("VERTEX_ATTRIBUTE_READ", "SHADER_STORAGE_READ")(code)), failed: ["validation"], validation: "SYNC-HAZARD-READ-AFTER-WRITE" },
  { lesson: "moving-particles", name: "moving with the velocity of a whole second", region: "move", change: replace("p.velocity * STEP", "p.velocity"), failed: ["image"] },
  { lesson: "drawing-particles", name: "sparks that hide each other", region: "blending", change: without("depthWriteEnable"), failed: ["image", "check:depth"] },
  { lesson: "drawing-particles", name: "sparks that replace what is behind them", region: "blending", change: without("colorTarget"), failed: ["image", "check:depth"] },
  { lesson: "drawing-particles", name: "a barrier for a vertex buffer that no longer exists", region: "barrier", change: (code) => replace("VERTEX_SHADER", "VERTEX_INPUT")(replace("SHADER_STORAGE_READ", "VERTEX_ATTRIBUTE_READ")(code)), failed: ["validation"], validation: "SYNC-HAZARD-READ-AFTER-WRITE" },
  { lesson: "drawing-particles", name: "a square that does not turn with the camera", region: "billboard", change: () => "corner += float3(output.corner, 0) * size * 2;", failed: ["image"] },
  { lesson: "fire", name: "particles that burn only once", region: "rebirth", change: () => "", failed: ["image"] },
  { lesson: "fire", name: "flames that do not fade", region: "look", change: replace(" * (1 - life)", ""), failed: ["image"] },
  { lesson: "fire", name: "a steady light", region: "flicker", change: () => "return color;", failed: ["image"] },
  { lesson: "smoke", name: "smoke that adds light, like fire", region: "smoke-blending", change: replace("ONE_MINUS_SRC_ALPHA", "ONE"), failed: ["image"] },
  { lesson: "smoke", name: "smoke that is cut off at the crates", region: "soft", change: () => "return 1;", failed: ["image"] },
  { lesson: "smoke", name: "reading the depth without a barrier, with the right image", region: "depth-barrier", change: () => "", failed: ["validation"], validation: "VUID-VkDescriptorImageInfo-imageLayout-00344" },
  { lesson: "smoke", name: "a depth barrier that forgets the shader", region: "depth-barrier", change: (code) => replace(" | VK_PIPELINE_STAGE_2_FRAGMENT_SHADER_BIT", "")(replace(" | VK_ACCESS_2_SHADER_SAMPLED_READ_BIT", "")(code)), failed: ["validation"], validation: "SYNC-HAZARD-READ-AFTER-WRITE" },
  { lesson: "swapchain", name: "waiting for the image in the wrong stage", region: "draw-and-present", change: replace("VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT", "VK_PIPELINE_STAGE_2_TRANSFER_BIT"), failed: ["validation"], validation: "SYNC-HAZARD-WRITE-AFTER-READ" },
];
for (const { lesson, name, region, change, failed, validation, log, status = "failed", mayCrash } of MISTAKES) {
  test(`${lesson}: ${name}`, async ({ request }) => {
    const solution = await solutionRegions(lesson);
    const changed = change(solution[region]);
    expect(changed).not.toBe(solution[region]);
    const result = await run(request, lesson, { ...solution, [region]: changed });
    expect(result.status).toBe(status);
    if (status === "failed") {
      const ids: string[] = result.criteria.filter(({ passed }: { passed: boolean }) => !passed).map(({ id }: { id: string }) => id);
      expect(ids.filter((id) => !mayCrash || id !== "exit")).toEqual(failed);
    }
    if (validation) expect(result.validationErrors.map(({ id }: { id: string }) => id)).toContain(validation);
    else if (status === "failed") expect(result.validationErrors).toEqual([]);
    if (log) expect(logOf(result, "run")).toContain(log);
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

test.describe("what the CPU writes reaches the graded image", () => {
  const MAP = "VK(vkMapMemory(device, uploadMemory, 0, VK_WHOLE_SIZE, 0, &mapped));";
  const UNMAP = "vkUnmapMemory(device, uploadMemory);";
  const SAVE = `static unsigned char pixels[SIZE * SIZE * 4]; paint(pixels);
    { std::ofstream out("pixels", std::ios::binary); out.write(reinterpret_cast<char*>(pixels), sizeof pixels); }`;
  const WAYS: [string, string, string][] = [
    ["from memory unmapped before the submit", "", `${MAP} paint(mapped); ${UNMAP}`],
    ["from memory that stays mapped", `${MAP} paint(mapped);`, ""],
    ["when it is written again between two submits", `${MAP} static_cast<char*>(mapped)[0] = 1;`, "paint(mapped);"],
    ["when it is mapped again between two submits", `${MAP} static_cast<char*>(mapped)[0] = 1; ${UNMAP}`, `${MAP} paint(mapped); ${UNMAP}`],
    // The kernel writes here, not the program. Learners do this to load a texture.
    ["when fread reads a file straight into it", `${SAVE} ${MAP}
      { std::FILE* in = std::fopen("pixels", "rb"); if (std::fread(mapped, 1, sizeof pixels, in) != sizeof pixels) return 1; std::fclose(in); }
      ${UNMAP}`, ""],
    ["when an ifstream reads a file straight into it", `${SAVE} ${MAP}
      { std::ifstream in("pixels", std::ios::binary); if (!in.read(static_cast<char*>(mapped), sizeof pixels)) return 1; }
      ${UNMAP}`, ""],
  ];
  for (const [name, first, second] of WAYS) {
    test(name, async ({ request }) => {
      const result = await run(request, "upload", { "first-write": first, "second-write": second });
      expect(result).toMatchObject({ status: "passed", validationErrors: [] });
    });
  }

  test("and the program can save the result straight from mapped memory", async ({ request }) => {
    const result = await run(request, "upload", { "first-write": `${MAP} paint(mapped); ${UNMAP}`, "second-write": `
      void* back; VK(vkMapMemory(device, readbackMemory, 0, VK_WHOLE_SIZE, 0, &back));
      static unsigned char wanted[SIZE * SIZE * 4], got[SIZE * SIZE * 4]; paint(wanted);
      { std::ofstream out("a", std::ios::binary); if (!out.write(static_cast<char*>(back), sizeof got)) return 1; }
      { std::ifstream in("a", std::ios::binary); in.read(reinterpret_cast<char*>(got), sizeof got); }
      vkUnmapMemory(device, readbackMemory);
      if (std::memcmp(wanted, got, sizeof got)) return 2;` });
    expect(result.steps.at(-1).exitCode).toBe(0);
    expect(result.status).toBe("passed");
  });
});

test.describe("what a Challenge gives the program", () => {
  test("an image file, a function to read it, and GLM", async ({ request }) => {
    const result = await run(request, "upload", { "first-write": "", "second-write": `
      if (loadImage("crate.png").width != 256) return 2;
      const glm::vec4 turned = glm::rotate(glm::mat4(1), glm::radians(90.0f), glm::vec3(0, 0, 1)) * glm::vec4(1, 0, 0, 1);
      if (glm::distance(turned, glm::vec4(0, 1, 0, 1)) > 0.001f) return 3;
      const Image pattern = loadImage("pattern.png"); // What the Challenge expects, so reading it wrong fails.
      VK(vkMapMemory(device, uploadMemory, 0, VK_WHOLE_SIZE, 0, &mapped));
      std::memcpy(mapped, pattern.pixels.data(), pattern.pixels.size());
      vkUnmapMemory(device, uploadMemory);` });
    expect(result).toMatchObject({ status: "passed", validationErrors: [] });
  });

  for (const open of [false, true]) test(`a 3D model and a function to read it: ${open ? "the open drum" : "the drum"}`, async ({ request }) => {
    const result = await run(request, "upload", { "first-write": "", "second-write": `
      const Model barrel = loadModel("${open ? "open-barrel" : "barrel"}.glb");
      if (barrel.vertices.empty() || barrel.indices.empty() || barrel.indices.size() / 3 > 10000) return 2;
      float top = 0;
      for (uint32_t index : barrel.indices) if (index >= barrel.vertices.size()) return 3;
      for (const ModelVertex& vertex : barrel.vertices) {
        top = std::max(top, vertex.position[1]);
        if (std::abs(glm::length(glm::make_vec3(vertex.normal)) - 1) > 0.001f) return 4;
        for (float value : vertex.uv) if (value < 0 || value > 1) return 5;
      }
      for (size_t i = 0; i < barrel.indices.size(); i += 3) { // The front of every triangle is on the side its normals point to.
        const ModelVertex* corner[3];
        for (size_t k = 0; k < 3; k++) corner[k] = &barrel.vertices[barrel.indices[i + k]];
        const glm::vec3 a = glm::make_vec3(corner[0]->position), b = glm::make_vec3(corner[1]->position), c = glm::make_vec3(corner[2]->position);
        for (const ModelVertex* vertex : corner) if (glm::dot(glm::cross(b - a, c - a), glm::make_vec3(vertex->normal)) <= 0) return 6;
      }
      if (std::abs(top - 1.2f) > 0.001f) return 7;
      const bool hollow = std::any_of(barrel.vertices.begin(), barrel.vertices.end(), [](const ModelVertex& vertex) { // The inside of the wall, near the bottom
        return std::abs(vertex.position[1] - 0.05f) < 0.001f && vertex.position[0] * vertex.normal[0] + vertex.position[2] * vertex.normal[2] < -0.1f; });
      if (hollow != ${open}) return 8;` });
    expect(result.steps.at(-1)).toMatchObject({ name: "run", exitCode: 0 });
  });

  test("a model that is missing or damaged is named", async ({ request }) => {
    for (const [code, message] of [
      ['loadModel("nothing.glb");', "can't open the file"],
      ['loadModel("crate.png");', "this is not a glTF file"],
      ['{ std::ifstream in("barrel.glb", std::ios::binary); std::string all((std::istreambuf_iterator<char>(in)), {}); std::ofstream("half.glb", std::ios::binary) << all.substr(0, all.size() / 2); } loadModel("half.glb");', 'loadModel("half.glb")'],
    ]) {
      const result = await run(request, "upload", { "first-write": "", "second-write": code });
      expect(result.status).toBe("failed");
      expect(logOf(result, "run")).toContain(message);
    }
  });

  test("a missing image file is named", async ({ request }) => {
    const result = await run(request, "upload", { "first-write": "", "second-write": 'loadImage("nothing.png");' });
    expect(result.status).toBe("failed");
    expect(logOf(result, "run")).toContain('loadImage("nothing.png")');
  });

  test("an error in a file the Learner cannot change is reported there", async ({ request }) => {
    const regions = { "first-write": "", "second-write": 'expectSuccess(std::vector<int>());' };
    const result = await run(request, "upload", regions);
    expect(result.status).toBe("compile_error");
    const line = await lineOf("upload", regions, "helpers.h", "result != VK_SUCCESS");
    expect(result.diagnostics[0]).toMatchObject({ file: "helpers.h", line });
  });

  test("which cannot be replaced by a request", async ({ request }) => {
    for (const name of ["helpers.h", "crate.png"]) {
      const data = { challengeId: "upload", learner: "someone", regions: { "first-write": "", "second-write": "", [name]: "" } };
      expect((await request.post(RUNS_URL, { data })).status()).toBe(400);
    }
  });
});

test.describe("a Challenge with several frames", () => {
  const COUNT = (count: number) => `static const uint32_t FRAMES = ${count};`;
  const runFrames = async (request: APIRequestContext, changes: Record<string, string>) =>
    run(request, "frames", { ...(await solutionRegions("frames")), ...changes });
  const sizeOf = (image: string) => {
    const png = Buffer.from(image, "base64");
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };

  test("returns every frame, and nothing extra for a single one", async ({ request }) => {
    const result = await runFrames(request, {});
    expect(result.frames).toEqual({ drawn: 12, expected: 12, wrong: [] });
    expect(sizeOf(result.image)).toEqual([128, 12 * 128]);
    const single = await runTriangle(request, {});
    expect(single.frames).toBeNull();
  });

  test("one wrong frame in the middle fails, and is named", async ({ request }) => {
    const result = await runFrames(request, { window: "uint32_t at = frame == 5 ? 0 : frame * 10;" });
    expect(result.status).toBe("failed");
    expect(result.frames.wrong).toEqual([5]);
    expect(result.criteria).toEqual([{ id: "image", passed: false }, { id: "frames", passed: true }, VALIDATION_PASSED]);
  });

  test("a frame that is not graded may differ", async ({ request }) => {
    const result = await runFrames(request, { window: "uint32_t at = frame == 2 ? 0 : frame * 10;" });
    expect(result.status).toBe("passed");
  });

  test("too few frames fail, and those that are there are not called wrong", async ({ request }) => {
    const result = await runFrames(request, { count: COUNT(5) });
    expect(result.status).toBe("failed");
    expect(result.frames).toEqual({ drawn: 5, expected: 12, wrong: [] });
    expect(result.criteria).toContainEqual({ id: "frames", passed: false });
  });

  test("far too many frames fail without filling anything up", async ({ request }) => {
    const result = await runFrames(request, { count: COUNT(1500), window: "uint32_t at = frame % 12 * 10;" });
    expect(result.status).toBe("failed");
    expect(result.frames).toEqual({ drawn: 1500, expected: 12, wrong: [] });
    expect(result.criteria).toContainEqual(VALIDATION_PASSED);
  });
});

test.describe("a Challenge that presents to a swapchain", () => {
  const runSwapchain = async (request: APIRequestContext, changes: Record<string, string>) =>
    run(request, "swapchain-colors", { ...(await solutionRegions("swapchain-colors")), ...changes });
  const WAIT_FOR_IMAGE = "submit.waitSemaphoreInfoCount = 1; submit.pWaitSemaphoreInfos = &wait;";
  const WAIT_FOR_DRAWING = "present.waitSemaphoreCount = 1; present.pWaitSemaphores = &drawn[index];";

  test("with red or blue first, the colors are right", async ({ request }) => {
    const result = await runSwapchain(request, { format: "VK_FORMAT_R8G8B8A8_UNORM;" });
    expect(result).toMatchObject({ status: "passed", frames: { drawn: 6, expected: 6, wrong: [] }, validationErrors: [] });
  });

  test("the image must be in the layout for presenting", async ({ request }) => {
    const result = await runSwapchain(request, { "to-present": "" });
    expect(result.status).toBe("failed");
    expect(result.validationErrors[0]?.id).toBe("VUID-VkPresentInfoKHR-pImageIndices-01430");
  });

  test("presenting must wait for the drawing", async ({ request }) => {
    const result = await runSwapchain(request, { waits: WAIT_FOR_IMAGE });
    expect(result.status).toBe("failed");
    expect(result.validationErrors[0]?.id).toBe("SYNC-HAZARD-PRESENT-AFTER-WRITE");
  });

  test("drawing must wait for the image", async ({ request }) => {
    const result = await runSwapchain(request, { waits: WAIT_FOR_DRAWING });
    expect(result.status).toBe("failed");
    expect(result.validationErrors[0]?.id).toBe("UNASSIGNED-VkPresentInfoKHR-pImageIndices-MissingAcquireWait");
  });

  test("a wrong frame is named", async ({ request }) => {
    const clearAgain = `if (frame == 3) {
      color.float32[0] = 0;
      vkCmdClearColorImage(cmd, images[index], VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, &color, 1, &b.subresourceRange);
    }`;
    const result = await runSwapchain(request, { "to-present": `${clearAgain} vkCmdPipelineBarrier2(cmd, &d);` });
    expect(result.status).toBe("failed");
    expect(result.frames.wrong).toEqual([3]);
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

  test("the shader Lesson points at a Slang syntax error", async ({ request }) => {
    const regions = { ...(await solutionRegions("slang-shaders")), fragment: "float3 sky = lerp(skyTop skyBottom, input.uv.y);\nreturn float4(sky, 1);" };
    const result = await run(request, "slang-shaders", regions);
    expect(result.status).toBe("shader_error");
    expect(result.diagnostics[0]).toMatchObject({ file: "shader.slang", line: await lineOf("slang-shaders", regions, "shader.slang", "skyTop skyBottom") });
  });

  test("errors in both GLSL files point at the lines the Learner sees", async ({ request }) => {
    const regions = { "vertex-glsl": "uv = corners[gl_VertexIndex];\ngl_Position = vec4(nope, 0, 1);", "fragment-glsl": "\ncolor = vec4(oops, 1);" };
    const result = await run(request, "slang-shaders", regions, "glsl");
    expect(result.status).toBe("shader_error");
    expect(result.diagnostics).toEqual([
      { file: "shader.vert", line: await lineOf("slang-shaders", regions, "shader.vert", "nope", "glsl"), column: 1, message: "'nope' : undeclared identifier" },
      { file: "shader.frag", line: await lineOf("slang-shaders", regions, "shader.frag", "oops", "glsl"), column: 1, message: "'oops' : undeclared identifier" },
    ]);
  });

  test("errors in a second shader file, with a compute shader, point at the lines the Learner sees", async ({ request }) => {
    const slang = { ...(await solutionRegions("compute")), grow: "bars[id.x] += oops;" };
    expect((await run(request, "compute", slang)).diagnostics).toEqual([
      { file: "grow.slang", line: await lineOf("compute", slang, "grow.slang", "oops"), column: 15, message: expect.stringContaining("oops") },
    ]);
    const glsl = { ...(await solutionRegions("compute", "glsl")), "grow-glsl": "\nbars[0] = uint(oops);" };
    expect((await run(request, "compute", glsl, "glsl")).diagnostics).toEqual([
      { file: "grow.comp", line: await lineOf("compute", glsl, "grow.comp", "oops", "glsl"), column: 1, message: "'oops' : undeclared identifier" },
    ]);
  });

  test("an unknown shader language is refused", async ({ request }) => {
    const response = await request.post(RUNS_URL, { data: { challengeId: "triangle", shaderLanguage: "hlsl", regions: {}, learner: "x" } });
    expect(response.status()).toBe(400);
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
